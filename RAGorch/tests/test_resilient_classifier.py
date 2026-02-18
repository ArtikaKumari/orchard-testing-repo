"""Tests for the resilient classifier with multi-tier fallback."""
import asyncio
import json
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from RAGorch.models import PageClassification
from RAGorch.pipeline.resilient_classifier import (
    CLASSIFICATION_FAILED_WARNING,
    ClassificationAttempt,
    ResilientClassificationResult,
    ResilientClassifier,
)


@pytest.fixture
def mock_settings():
    """Create mock settings for testing."""
    settings = MagicMock()
    settings.vlm_model = "qwen/qwen-test"
    settings.vlm_fallback_model = "openai/gpt-5-mini"
    settings.openai_api_key = "test-key"
    settings.openai_vlm_model = "gpt-5-mini"
    settings.openai_base_url = "https://api.openai.com/v1"
    settings.classification_max_retries = 2
    settings.classification_timeout = 5.0  # Short timeout for tests
    settings.vlm_concurrency = 4
    return settings


@pytest.fixture
def mock_raster(tmp_path):
    """Create a mock raster file for testing."""
    raster = tmp_path / "raster.png"
    # Create a minimal PNG file (1x1 pixel)
    raster.write_bytes(
        b'\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01'
        b'\x00\x00\x00\x01\x08\x02\x00\x00\x00\x90wS\xde\x00'
        b'\x00\x00\x0cIDATx\x9cc\xf8\x0f\x00\x00\x01\x01\x00'
        b'\x05\x18\xd8N\x00\x00\x00\x00IEND\xaeB`\x82'
    )
    return raster


class TestResilientClassifier:
    """Test the ResilientClassifier class."""

    @pytest.mark.asyncio
    async def test_tier1_success(self, mock_settings, mock_raster):
        """Test successful classification on first tier."""
        with patch("RAGorch.pipeline.resilient_classifier.get_settings", return_value=mock_settings):
            with patch("RAGorch.pipeline.resilient_classifier.get_prompt", return_value="test prompt"):
                classifier = ResilientClassifier()
                
                # Mock the OpenRouter client to return success
                mock_response = json.dumps({
                    "label": "PRINT-TEXT",
                    "confidence": "0.95",
                    "notes": "Test notes"
                })
                classifier._openrouter_client._get_async_client = MagicMock()
                
                async def mock_classify(*args, **kwargs):
                    return mock_response
                
                classifier._openrouter_client_classify_with_model = AsyncMock(return_value=mock_response)
                
                result = await classifier.classify_with_fallback(
                    page_index=0,
                    raster_path=mock_raster,
                    text_preview="Test text",
                    job_id="test-job",
                )
                
                assert result.classification == PageClassification.PRINT_TEXT
                assert result.confidence == 0.95
                assert result.final_tier == "primary"
                assert result.classification_failed is False
                assert len(result.attempts) == 1
                assert result.attempts[0].tier == "primary"
                assert result.attempts[0].success is True

    @pytest.mark.asyncio
    async def test_tier1_fails_tier2_succeeds(self, mock_settings, mock_raster):
        """Test fallback to tier 2 when tier 1 fails."""
        with patch("RAGorch.pipeline.resilient_classifier.get_settings", return_value=mock_settings):
            with patch("RAGorch.pipeline.resilient_classifier.get_prompt", return_value="test prompt"):
                classifier = ResilientClassifier()
                
                call_count = 0
                
                async def mock_classify(model, *args, **kwargs):
                    nonlocal call_count
                    call_count += 1
                    if model == mock_settings.vlm_model:
                        raise asyncio.TimeoutError()
                    return json.dumps({
                        "label": "HANDWRITTEN",
                        "confidence": "0.85",
                        "notes": "Fallback success"
                    })
                
                classifier._openrouter_client_classify_with_model = AsyncMock(side_effect=mock_classify)
                
                result = await classifier.classify_with_fallback(
                    page_index=0,
                    raster_path=mock_raster,
                    job_id="test-job",
                )
                
                assert result.classification == PageClassification.HANDWRITTEN
                assert result.final_tier == "fallback_openrouter"
                assert result.classification_failed is False
                # Should have 2 failed attempts on tier 1, then 1 success on tier 2
                primary_attempts = [a for a in result.attempts if a.tier == "primary"]
                fallback_attempts = [a for a in result.attempts if a.tier == "fallback_openrouter"]
                assert len(primary_attempts) == 2  # max_retries
                assert all(not a.success for a in primary_attempts)
                assert len(fallback_attempts) >= 1
                assert any(a.success for a in fallback_attempts)

    @pytest.mark.asyncio
    async def test_all_tiers_fail_mechanical_fallback(self, mock_settings, mock_raster):
        """Test fallback to mechanical heuristic when all VLM tiers fail."""
        with patch("RAGorch.pipeline.resilient_classifier.get_settings", return_value=mock_settings):
            with patch("RAGorch.pipeline.resilient_classifier.get_prompt", return_value="test prompt"):
                classifier = ResilientClassifier()
                
                # Mock OpenAI client
                classifier._openai_client = MagicMock()
                classifier._openai_client.classify_page_async = AsyncMock(
                    side_effect=asyncio.TimeoutError()
                )
                
                # All calls fail
                classifier._openrouter_client_classify_with_model = AsyncMock(
                    side_effect=asyncio.TimeoutError()
                )
                
                result = await classifier.classify_with_fallback(
                    page_index=0,
                    raster_path=mock_raster,
                    job_id="test-job",
                )
                
                # Should fall back to mechanical heuristic
                assert result.classification == PageClassification.PRINT_TEXT
                assert result.final_tier == "mechanical_heuristic"
                assert result.classification_failed is True
                assert result.confidence == 0.3
                assert "classification_failed" in result.extra_metadata
                assert result.extra_metadata["classification_failed"] == "true"
                assert "classification_warning" in result.extra_metadata
                assert CLASSIFICATION_FAILED_WARNING in result.extra_metadata["classification_warning"]

    @pytest.mark.asyncio
    async def test_tier3_openai_fallback(self, mock_settings, mock_raster):
        """Test fallback to direct OpenAI when OpenRouter tiers fail."""
        with patch("RAGorch.pipeline.resilient_classifier.get_settings", return_value=mock_settings):
            with patch("RAGorch.pipeline.resilient_classifier.get_prompt", return_value="test prompt"):
                classifier = ResilientClassifier()
                
                # OpenRouter always fails
                classifier._openrouter_client_classify_with_model = AsyncMock(
                    side_effect=RuntimeError("OpenRouter down")
                )
                
                # OpenAI succeeds
                classifier._openai_client = MagicMock()
                classifier._openai_client.classify_page_async = AsyncMock(
                    return_value=json.dumps({
                        "label": "MIXED",
                        "confidence": "0.80",
                        "notes": "OpenAI fallback"
                    })
                )
                
                result = await classifier.classify_with_fallback(
                    page_index=0,
                    raster_path=mock_raster,
                    job_id="test-job",
                )
                
                assert result.classification == PageClassification.MIXED
                assert result.final_tier == "fallback_openai"
                assert result.classification_failed is False

    @pytest.mark.asyncio
    async def test_retry_backoff(self, mock_settings, mock_raster):
        """Test that retries use exponential backoff."""
        mock_settings.classification_max_retries = 2
        
        with patch("RAGorch.pipeline.resilient_classifier.get_settings", return_value=mock_settings):
            with patch("RAGorch.pipeline.resilient_classifier.get_prompt", return_value="test prompt"):
                with patch("asyncio.sleep", new_callable=AsyncMock) as mock_sleep:
                    classifier = ResilientClassifier()
                    
                    call_count = 0
                    
                    async def mock_classify(*args, **kwargs):
                        nonlocal call_count
                        call_count += 1
                        if call_count <= 2:  # First 2 calls fail
                            raise RuntimeError("Test error")
                        return json.dumps({
                            "label": "PRINT-TEXT",
                            "confidence": "0.90",
                            "notes": ""
                        })
                    
                    classifier._openrouter_client_classify_with_model = AsyncMock(side_effect=mock_classify)
                    
                    result = await classifier.classify_with_fallback(
                        page_index=0,
                        raster_path=mock_raster,
                        job_id="test-job",
                    )
                    
                    # Should have called sleep for backoff between retries
                    # First retry waits 1s, second would wait 2s but succeeds
                    assert mock_sleep.called

    @pytest.mark.asyncio
    async def test_attempt_tracking(self, mock_settings, mock_raster):
        """Test that all attempts are properly tracked."""
        with patch("RAGorch.pipeline.resilient_classifier.get_settings", return_value=mock_settings):
            with patch("RAGorch.pipeline.resilient_classifier.get_prompt", return_value="test prompt"):
                classifier = ResilientClassifier()
                
                call_count = 0
                
                async def mock_classify(model, *args, **kwargs):
                    nonlocal call_count
                    call_count += 1
                    if call_count <= 4:  # Fail first 4 calls (2 per tier)
                        raise RuntimeError(f"Error {call_count}")
                    return json.dumps({
                        "label": "GRAPHIC",
                        "confidence": "0.75",
                        "notes": ""
                    })
                
                classifier._openrouter_client_classify_with_model = AsyncMock(side_effect=mock_classify)
                classifier._openai_client = None  # Disable OpenAI tier
                
                result = await classifier.classify_with_fallback(
                    page_index=0,
                    raster_path=mock_raster,
                    job_id="test-job",
                )
                
                # Since OpenAI is disabled and both OpenRouter tiers fail,
                # should fall back to mechanical heuristic
                assert result.classification_failed is True
                assert result.final_tier == "mechanical_heuristic"
                
                # Should have tracked all failed attempts
                failed_attempts = [a for a in result.attempts if not a.success]
                assert len(failed_attempts) == 4  # 2 retries × 2 tiers
                
                # Each attempt should have error info
                for attempt in failed_attempts:
                    assert attempt.error is not None

    @pytest.mark.asyncio
    async def test_invalid_json_response(self, mock_settings, mock_raster):
        """Test handling of invalid JSON responses."""
        with patch("RAGorch.pipeline.resilient_classifier.get_settings", return_value=mock_settings):
            with patch("RAGorch.pipeline.resilient_classifier.get_prompt", return_value="test prompt"):
                classifier = ResilientClassifier()
                
                # Return invalid JSON
                classifier._openrouter_client_classify_with_model = AsyncMock(
                    return_value="not valid json"
                )
                classifier._openai_client = None
                
                result = await classifier.classify_with_fallback(
                    page_index=0,
                    raster_path=mock_raster,
                    job_id="test-job",
                )
                
                # Should fall back to mechanical heuristic
                assert result.classification_failed is True

    @pytest.mark.asyncio
    async def test_unknown_classification_label(self, mock_settings, mock_raster):
        """Test handling of unknown classification labels."""
        with patch("RAGorch.pipeline.resilient_classifier.get_settings", return_value=mock_settings):
            with patch("RAGorch.pipeline.resilient_classifier.get_prompt", return_value="test prompt"):
                classifier = ResilientClassifier()
                
                # Return unknown label
                classifier._openrouter_client_classify_with_model = AsyncMock(
                    return_value=json.dumps({
                        "label": "UNKNOWN-TYPE",
                        "confidence": "0.90",
                        "notes": ""
                    })
                )
                classifier._openai_client = None
                
                result = await classifier.classify_with_fallback(
                    page_index=0,
                    raster_path=mock_raster,
                    job_id="test-job",
                )
                
                # Should fall back to mechanical heuristic
                assert result.classification_failed is True


class TestClassificationAttempt:
    """Test the ClassificationAttempt dataclass."""

    def test_attempt_creation(self):
        """Test creating a classification attempt."""
        attempt = ClassificationAttempt(
            tier="primary",
            model="qwen/test-model",
            success=True,
            latency_ms=1500,
        )
        assert attempt.tier == "primary"
        assert attempt.model == "qwen/test-model"
        assert attempt.success is True
        assert attempt.latency_ms == 1500
        assert attempt.error is None

    def test_failed_attempt(self):
        """Test creating a failed attempt with error."""
        attempt = ClassificationAttempt(
            tier="fallback_openrouter",
            model="openai/gpt-5-mini",
            success=False,
            error="timeout after 60s",
            latency_ms=60000,
        )
        assert attempt.success is False
        assert attempt.error == "timeout after 60s"


class TestLabelNormalization:
    """Test classification label normalization for both legacy and new formats."""

    def test_normalize_legacy_labels(self):
        """Test that legacy uppercase labels are normalized."""
        from RAGorch.pipeline.resilient_classifier import ResilientClassifier

        assert ResilientClassifier._normalize_classification_label("PRINT-TEXT") == "print"
        assert ResilientClassifier._normalize_classification_label("PRINT_TEXT") == "print"
        assert ResilientClassifier._normalize_classification_label("HANDWRITTEN") == "handwritten"
        assert ResilientClassifier._normalize_classification_label("MIXED") == "mixed"
        assert ResilientClassifier._normalize_classification_label("GRAPHIC") == "graphics-only"
        assert ResilientClassifier._normalize_classification_label("GRAPHIC+TEXT") == "graphics+text"
        assert ResilientClassifier._normalize_classification_label("NONSENSE") == "nonsense"

    def test_normalize_new_labels(self):
        """Test that new lowercase labels pass through unchanged."""
        from RAGorch.pipeline.resilient_classifier import ResilientClassifier

        assert ResilientClassifier._normalize_classification_label("print") == "print"
        assert ResilientClassifier._normalize_classification_label("handwritten") == "handwritten"
        assert ResilientClassifier._normalize_classification_label("mixed") == "mixed"
        assert ResilientClassifier._normalize_classification_label("graphics-only") == "graphics-only"
        assert ResilientClassifier._normalize_classification_label("graphics+text") == "graphics+text"
        assert ResilientClassifier._normalize_classification_label("nonsense") == "nonsense"

    def test_normalize_with_whitespace(self):
        """Test that whitespace is handled."""
        from RAGorch.pipeline.resilient_classifier import ResilientClassifier

        assert ResilientClassifier._normalize_classification_label("  print  ") == "print"
        assert ResilientClassifier._normalize_classification_label("  PRINT-TEXT  ") == "print"


class TestResilientClassificationResult:
    """Test the ResilientClassificationResult dataclass."""

    def test_successful_result(self):
        """Test creating a successful classification result."""
        result = ResilientClassificationResult(
            classification=PageClassification.PRINT_TEXT,
            confidence=0.95,
            notes="High confidence",
            attempts=[
                ClassificationAttempt(
                    tier="primary",
                    model="qwen/test",
                    success=True,
                    latency_ms=500,
                )
            ],
            final_tier="primary",
            classification_failed=False,
        )
        assert result.classification == PageClassification.PRINT_TEXT
        assert result.final_tier == "primary"
        assert result.classification_failed is False
        assert len(result.attempts) == 1

    def test_fallback_result(self):
        """Test creating a result from mechanical fallback."""
        result = ResilientClassificationResult(
            classification=PageClassification.PRINT_TEXT,
            confidence=0.3,
            notes="Classification failed - falling back to PRINT_TEXT processing",
            attempts=[
                ClassificationAttempt(tier="primary", model="qwen/test", success=False, error="timeout"),
                ClassificationAttempt(tier="primary", model="qwen/test", success=False, error="timeout"),
                ClassificationAttempt(tier="mechanical_heuristic", model="none", success=True),
            ],
            final_tier="mechanical_heuristic",
            classification_failed=True,
            extra_metadata={
                "classification_failed": "true",
                "classification_warning": CLASSIFICATION_FAILED_WARNING,
            },
        )
        assert result.classification_failed is True
        assert "classification_failed" in result.extra_metadata
        assert result.confidence == 0.3

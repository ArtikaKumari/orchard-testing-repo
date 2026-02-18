"""Integration tests for the full pipeline.

Tests the complete pipeline flow from PDF to processed output,
ensuring all stages work together correctly.
"""
import pytest
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

from RAGorch.models import PageClassification, BoundingBox, TextFragment
from RAGorch.pipeline.content_extractor import _classify_for_routing, ContentExtractor
from RAGorch.pipeline.ocr_decision import decide_ocr_needed, OCRDecision
from RAGorch.pipeline.fallback import FallbackChain, FallbackResult, ModelPreference


class TestContentExtractionRouting:
    """Test content extraction routing based on classification."""

    def test_graphics_only_routes_to_description(self):
        """Graphics-only pages should get extended descriptions."""
        result = _classify_for_routing(PageClassification.GRAPHICS_ONLY)
        assert result == "extended_description"

    def test_print_routes_to_markdown(self):
        """Print pages should get markdown transcription."""
        result = _classify_for_routing(PageClassification.PRINT)
        assert result == "markdown"

    def test_handwritten_routes_to_markdown(self):
        """Handwritten pages should get markdown transcription."""
        result = _classify_for_routing(PageClassification.HANDWRITTEN)
        assert result == "markdown"

    def test_mixed_routes_to_markdown(self):
        """Mixed pages should get markdown transcription."""
        result = _classify_for_routing(PageClassification.MIXED)
        assert result == "markdown"

    def test_nonsense_routes_to_skip(self):
        """Nonsense pages should be skipped."""
        result = _classify_for_routing(PageClassification.NONSENSE)
        assert result == "skip"

    def test_graphics_text_routes_to_markdown(self):
        """Graphics+text pages should get markdown transcription."""
        result = _classify_for_routing(PageClassification.GRAPHICS_TEXT)
        assert result == "markdown"


class TestOCRDecisionIntegration:
    """Test OCR decision logic with realistic scenarios."""

    def test_clean_pdf_with_matching_text(self):
        """Clean PDF with matching mechanical and VLM text doesn't need OCR."""
        mechanical = """
        PATIENT RECORD
        Name: John Smith
        DOB: 15/03/1965
        Date of Service: 20/01/2024

        The patient presented with lower back pain following a fall at work.
        Physical examination revealed tenderness over L4-L5 region.
        """

        markdown = """
        # PATIENT RECORD

        **Name:** John Smith
        **DOB:** 15/03/1965
        **Date of Service:** 20/01/2024

        The patient presented with lower back pain following a fall at work.
        Physical examination revealed tenderness over L4-L5 region.
        """

        decision = decide_ocr_needed(
            page_index=0,
            mechanical_text=mechanical,
            markdown_text=markdown,
        )

        assert decision.needs_ocr is False
        assert decision.similarity_score > 0.7

    def test_scanned_pdf_no_text(self):
        """Scanned PDF with no mechanical text needs OCR."""
        decision = decide_ocr_needed(
            page_index=0,
            mechanical_text="",
            markdown_text="This is the actual content from the image.",
        )

        assert decision.needs_ocr is True
        assert "insufficient_chars" in decision.reason

    def test_corrupted_ocr_layer(self):
        """PDF with corrupted OCR layer needs re-OCR."""
        mechanical = """
        P@T13NT R3C0RD - G@RBL3D T3XT EXTR@CT10N
        N@m3: J0hn Sm1th - D0B: 15/03/1965
        D@t3 0f S3rv1c3: 20/01/2024 - M3D1C@L R3P0RT

        Th3 p@t13nt pr3s3nt3d w1th l0w3r b@ck p@1n f0ll0w1ng @ f@ll.
        Phys1c@l 3x@m1n@t10n r3v3@l3d t3nd3rn3ss 0v3r L4-L5 r3g10n.
        """

        markdown = """
        # PATIENT RECORD - MEDICAL DOCUMENTATION

        **Name:** John Smith - **DOB:** 15/03/1965
        **Date of Service:** 20/01/2024 - MEDICAL REPORT

        The patient presented with lower back pain following a fall.
        Physical examination revealed tenderness over L4-L5 region.
        """

        decision = decide_ocr_needed(
            page_index=0,
            mechanical_text=mechanical,
            markdown_text=markdown,
        )

        assert decision.needs_ocr is True
        assert decision.similarity_score < 0.6


class TestFallbackChainIntegration:
    """Test fallback chain behavior."""

    @pytest.mark.asyncio
    async def test_primary_success(self):
        """Chain succeeds on first model."""
        chain = FallbackChain(
            name="test",
            models=[
                ModelPreference("model-a", "provider-a", priority=1),
                ModelPreference("model-b", "provider-b", priority=2),
            ],
        )

        async def call_fn(model: str, provider: str) -> str:
            return "success"

        result = await chain.execute(call_fn, context={"test": True})

        assert result.success is True
        assert result.model_used == "model-a"
        assert result.attempts == 1

    @pytest.mark.asyncio
    async def test_fallback_to_secondary(self):
        """Chain falls back to second model on failure."""
        chain = FallbackChain(
            name="test",
            models=[
                ModelPreference("model-a", "provider-a", priority=1, max_retries=1),
                ModelPreference("model-b", "provider-b", priority=2, max_retries=1),
            ],
        )

        call_count = 0

        async def call_fn(model: str, provider: str) -> str:
            nonlocal call_count
            call_count += 1
            if model == "model-a":
                raise ValueError("Model A failed")
            return "success from B"

        result = await chain.execute(call_fn, context={})

        assert result.success is True
        assert result.model_used == "model-b"
        # With max_retries=1, model-a tries once, then model-b tries once
        assert result.attempts == 2
        assert call_count == 2

    @pytest.mark.asyncio
    async def test_all_models_fail(self):
        """Chain returns failure when all models fail."""
        chain = FallbackChain(
            name="test",
            models=[
                ModelPreference("model-a", "provider-a", priority=1, max_retries=1),
            ],
        )

        async def call_fn(model: str, provider: str) -> str:
            raise ValueError("All models failed")

        result = await chain.execute(call_fn, context={})

        assert result.success is False
        assert result.error is not None
        # Error message format is "All N models failed after M attempts"
        assert "failed" in result.error


class TestPipelineClassificationToOutput:
    """Test the flow from classification to correct output type."""

    def test_classification_determines_content_type(self):
        """Each classification should result in correct content type."""
        test_cases = [
            (PageClassification.PRINT, "markdown"),
            (PageClassification.HANDWRITTEN, "markdown"),
            (PageClassification.MIXED, "markdown"),
            (PageClassification.GRAPHICS_ONLY, "extended_description"),
            (PageClassification.GRAPHICS_TEXT, "markdown"),
            (PageClassification.NONSENSE, "skip"),
        ]

        for classification, expected in test_cases:
            result = _classify_for_routing(classification)
            assert result == expected, f"Expected {expected} for {classification}, got {result}"


class TestBoundingBoxNormalization:
    """Test that bounding boxes are correctly normalized."""

    def test_bbox_from_vlm_normalized(self):
        """VLM bounding boxes should be normalized to page coordinates."""
        from RAGorch.pipeline.vlm_ocr import _normalized_bbox_to_page_coords

        # VLM returns [x1, y1, x2, y2] in 0-1000 range
        bbox_normalized = (100, 200, 500, 300)  # Top-left quarter
        page_width = 612.0  # Letter width in points
        page_height = 792.0  # Letter height in points

        bbox = _normalized_bbox_to_page_coords(bbox_normalized, page_width, page_height)

        # 100/1000 * 612 = 61.2
        assert abs(bbox.x - 61.2) < 0.1
        # 200/1000 * 792 = 158.4
        assert abs(bbox.y - 158.4) < 0.1
        # (500-100)/1000 * 612 = 244.8
        assert abs(bbox.width - 244.8) < 0.1
        # (300-200)/1000 * 792 = 79.2
        assert abs(bbox.height - 79.2) < 0.1


class TestEmbeddingTextSelection:
    """Test embedding text selection based on content type."""

    def test_markdown_content_uses_markdown(self):
        """Markdown content type should use markdown for embedding."""
        from RAGorch.pipeline.embedder import get_embedding_text

        result = get_embedding_text(
            markdown="# Header\nThis is markdown content.",
            extended_description="This is a description.",
            content_type="markdown",
        )

        assert result == "# Header\nThis is markdown content."

    def test_extended_description_uses_description(self):
        """Extended description content type should use description for embedding."""
        from RAGorch.pipeline.embedder import get_embedding_text

        result = get_embedding_text(
            markdown="# Header\nThis is markdown content.",
            extended_description="This image shows a graph of patient outcomes.",
            content_type="extended_description",
        )

        assert result == "This image shows a graph of patient outcomes."

    def test_skipped_returns_empty(self):
        """Skipped content type should return empty string."""
        from RAGorch.pipeline.embedder import get_embedding_text

        result = get_embedding_text(
            markdown="Some markdown",
            extended_description="Some description",
            content_type="skipped",
        )

        assert result == ""

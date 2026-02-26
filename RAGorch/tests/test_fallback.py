"""Tests for fallback chain mechanism."""
import asyncio
import pytest

from RAGorch.pipeline.fallback import (
    FallbackChain,
    FallbackResult,
    ModelPreference,
    FailureReason,
    create_classification_chain,
    create_markdown_chain,
    create_vlm_ocr_chain,
)


class TestFallbackChain:
    """Tests for FallbackChain execution."""

    @pytest.mark.asyncio
    async def test_success_on_first_model(self):
        """First model succeeds."""
        chain = FallbackChain(
            models=[
                ModelPreference("model-1", "provider-1", priority=1),
                ModelPreference("model-2", "provider-2", priority=2),
            ],
            name="test",
        )

        async def call_fn(model: str, provider: str):
            return "success response"

        result = await chain.execute(call_fn)

        assert result.success
        assert result.result == "success response"
        assert result.model_used == "model-1"
        assert result.provider_used == "provider-1"
        assert result.attempts == 1
        assert len(result.failures) == 0

    @pytest.mark.asyncio
    async def test_fallback_to_second_model(self):
        """First model fails, second succeeds."""
        call_count = {"model-1": 0, "model-2": 0}

        chain = FallbackChain(
            models=[
                ModelPreference("model-1", "provider-1", priority=1, max_retries=1),
                ModelPreference("model-2", "provider-2", priority=2, max_retries=1),
            ],
            name="test",
        )

        async def call_fn(model: str, provider: str):
            call_count[model] += 1
            if model == "model-1":
                raise Exception("Model 1 failed")
            return "success from model 2"

        result = await chain.execute(call_fn)

        assert result.success
        assert result.result == "success from model 2"
        assert result.model_used == "model-2"
        assert result.attempts == 2
        assert len(result.failures) == 1
        assert result.failures[0]["model"] == "model-1"

    @pytest.mark.asyncio
    async def test_retry_within_model(self):
        """Model fails once then succeeds on retry."""
        attempt_count = 0

        chain = FallbackChain(
            models=[
                ModelPreference("model-1", "provider-1", priority=1, max_retries=3),
            ],
            name="test",
        )

        async def call_fn(model: str, provider: str):
            nonlocal attempt_count
            attempt_count += 1
            if attempt_count < 2:
                raise Exception("Transient failure")
            return "success after retry"

        result = await chain.execute(call_fn)

        assert result.success
        assert result.result == "success after retry"
        assert result.attempts == 2
        assert len(result.failures) == 1

    @pytest.mark.asyncio
    async def test_all_models_fail(self):
        """All models exhaust retries."""
        chain = FallbackChain(
            models=[
                ModelPreference("model-1", "provider-1", priority=1, max_retries=2),
                ModelPreference("model-2", "provider-2", priority=2, max_retries=2),
            ],
            name="test",
        )

        async def call_fn(model: str, provider: str):
            raise Exception(f"{model} failed")

        result = await chain.execute(call_fn)

        assert not result.success
        assert result.result is None
        assert result.attempts == 4  # 2 retries per model * 2 models
        assert len(result.failures) == 4
        assert "All 2 models failed" in result.error

    @pytest.mark.asyncio
    async def test_validation_function(self):
        """Validation function is applied to response."""
        chain = FallbackChain(
            models=[
                ModelPreference("model-1", "provider-1", priority=1),
            ],
            name="test",
        )

        async def call_fn(model: str, provider: str):
            return '{"value": 42}'

        def validate_fn(response: str):
            import json
            data = json.loads(response)
            return data["value"]

        result = await chain.execute(call_fn, validate_fn=validate_fn)

        assert result.success
        assert result.result == 42

    @pytest.mark.asyncio
    async def test_validation_failure_triggers_fallback(self):
        """Invalid response triggers fallback."""
        chain = FallbackChain(
            models=[
                ModelPreference("model-1", "provider-1", priority=1, max_retries=1),
                ModelPreference("model-2", "provider-2", priority=2, max_retries=1),
            ],
            name="test",
        )

        async def call_fn(model: str, provider: str):
            if model == "model-1":
                return "invalid json"
            return '{"value": 42}'

        def validate_fn(response: str):
            import json
            return json.loads(response)

        result = await chain.execute(call_fn, validate_fn=validate_fn)

        assert result.success
        assert result.model_used == "model-2"
        assert result.result == {"value": 42}
        assert len(result.failures) == 1
        assert result.failures[0]["reason"] == FailureReason.MALFORMED_OUTPUT.value

    @pytest.mark.asyncio
    async def test_empty_response_triggers_fallback(self):
        """Empty response triggers fallback."""
        chain = FallbackChain(
            models=[
                ModelPreference("model-1", "provider-1", priority=1, max_retries=1),
                ModelPreference("model-2", "provider-2", priority=2, max_retries=1),
            ],
            name="test",
        )

        async def call_fn(model: str, provider: str):
            if model == "model-1":
                return ""
            return "valid response"

        result = await chain.execute(call_fn)

        assert result.success
        assert result.model_used == "model-2"
        assert result.failures[0]["reason"] == FailureReason.EMPTY_RESPONSE.value

    @pytest.mark.asyncio
    async def test_timeout_triggers_fallback(self):
        """Timeout triggers fallback."""
        chain = FallbackChain(
            models=[
                ModelPreference("model-1", "provider-1", priority=1, max_retries=1, timeout=0.1),
                ModelPreference("model-2", "provider-2", priority=2, max_retries=1, timeout=1.0),
            ],
            name="test",
        )

        async def call_fn(model: str, provider: str):
            if model == "model-1":
                await asyncio.sleep(1.0)  # Longer than timeout
            return "success"

        result = await chain.execute(call_fn)

        assert result.success
        assert result.model_used == "model-2"
        assert result.failures[0]["reason"] == FailureReason.TIMEOUT.value

    @pytest.mark.asyncio
    async def test_rate_limit_detection(self):
        """Rate limit errors are correctly classified."""
        chain = FallbackChain(
            models=[
                ModelPreference("model-1", "provider-1", priority=1, max_retries=1),
                ModelPreference("model-2", "provider-2", priority=2, max_retries=1),
            ],
            name="test",
        )

        async def call_fn(model: str, provider: str):
            if model == "model-1":
                raise Exception("429 Rate limit exceeded")
            return "success"

        result = await chain.execute(call_fn)

        assert result.success
        assert result.failures[0]["reason"] == FailureReason.RATE_LIMIT.value

    @pytest.mark.asyncio
    async def test_context_logging(self):
        """Context is included in logging."""
        chain = FallbackChain(
            models=[
                ModelPreference("model-1", "provider-1", priority=1),
            ],
            name="test",
        )

        async def call_fn(model: str, provider: str):
            return "success"

        result = await chain.execute(
            call_fn,
            context={"page": 5, "job_id": "abc123"},
        )

        assert result.success

    @pytest.mark.asyncio
    async def test_model_priority_ordering(self):
        """Models are tried in priority order."""
        call_order = []

        chain = FallbackChain(
            models=[
                ModelPreference("model-c", "provider", priority=3, max_retries=1),
                ModelPreference("model-a", "provider", priority=1, max_retries=1),
                ModelPreference("model-b", "provider", priority=2, max_retries=1),
            ],
            name="test",
        )

        async def call_fn(model: str, provider: str):
            call_order.append(model)
            raise Exception("fail")

        await chain.execute(call_fn)

        # Should be sorted by priority: a, b, c
        assert call_order == ["model-a", "model-b", "model-c"]


class TestPreConfiguredChains:
    """Tests for pre-configured fallback chains."""

    def test_classification_chain_models(self):
        """Classification chain has expected models."""
        chain = create_classification_chain()
        models = [m.model_id for m in chain.models]

        assert len(models) == 3
        assert "qwen/qwen3-vl-8b-instruct" in models
        assert "qwen/qwen3-vl-32b-instruct" in models
        assert "google/gemini-3-flash-preview" in models

    def test_markdown_chain_models(self):
        """Markdown chain has expected models."""
        chain = create_markdown_chain()
        models = [m.model_id for m in chain.models]

        assert len(models) == 3
        assert "qwen/qwen3-vl-8b-instruct" in models
        assert "google/gemini-3-flash-preview" in models
        assert "gpt-5.1-mini" in models

    def test_vlm_ocr_chain_models(self):
        """VLM OCR chain has expected models."""
        chain = create_vlm_ocr_chain()
        models = [m.model_id for m in chain.models]

        assert len(models) == 3
        assert "qwen/qwen3-vl-32b-instruct" in models
        assert "google/gemini-3-flash-preview" in models
        assert "meta-llama/llama-4-maverick" in models


class TestFailureReason:
    """Tests for failure reason classification."""

    def test_rate_limit_patterns(self):
        """Various rate limit error patterns are detected."""
        from RAGorch.pipeline.fallback import _classify_exception

        assert _classify_exception(Exception("429 Too Many Requests")) == FailureReason.RATE_LIMIT
        assert _classify_exception(Exception("Rate limit exceeded")) == FailureReason.RATE_LIMIT
        assert _classify_exception(Exception("ratelimit hit")) == FailureReason.RATE_LIMIT

    def test_http_error_patterns(self):
        """HTTP error codes are detected."""
        from RAGorch.pipeline.fallback import _classify_exception

        assert _classify_exception(Exception("500 Internal Server Error")) == FailureReason.HTTP_ERROR
        assert _classify_exception(Exception("502 Bad Gateway")) == FailureReason.HTTP_ERROR
        assert _classify_exception(Exception("401 Unauthorized")) == FailureReason.HTTP_ERROR

    def test_timeout_patterns(self):
        """Timeout errors are detected."""
        from RAGorch.pipeline.fallback import _classify_exception

        assert _classify_exception(Exception("Request timed out")) == FailureReason.TIMEOUT
        assert _classify_exception(Exception("Connection timeout")) == FailureReason.TIMEOUT

    def test_parse_error_patterns(self):
        """Parse errors are detected."""
        from RAGorch.pipeline.fallback import _classify_exception

        assert _classify_exception(Exception("JSON decode error")) == FailureReason.PARSE_ERROR
        assert _classify_exception(Exception("Failed to parse response")) == FailureReason.PARSE_ERROR

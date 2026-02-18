"""Fallback chain mechanism for probabilistic VLM/API calls.

This module provides a unified way to handle fallback between multiple
model providers. Each probabilistic node (classification, markdown extraction,
OCR, embedding) can use a FallbackChain to automatically retry with
alternative models on failure.

Failure conditions that trigger fallback:
- HTTP errors (4xx, 5xx)
- Timeout errors
- Rate limit errors (429)
- Malformed output (unparseable response)
- Empty response
"""
from __future__ import annotations

import asyncio
from dataclasses import dataclass, field
from enum import Enum
from typing import Any, Callable, Dict, List, Optional, TypeVar, Generic, Awaitable

from loguru import logger


class FailureReason(str, Enum):
    """Reasons for model call failure."""
    HTTP_ERROR = "http_error"
    TIMEOUT = "timeout"
    RATE_LIMIT = "rate_limit"
    MALFORMED_OUTPUT = "malformed_output"
    EMPTY_RESPONSE = "empty_response"
    PARSE_ERROR = "parse_error"
    UNKNOWN = "unknown"


@dataclass
class ModelPreference:
    """A model in the fallback chain."""
    model_id: str
    provider: str  # "openrouter", "openai", "local"
    priority: int = 1  # Lower is higher priority
    timeout: float = 60.0  # Request timeout in seconds
    max_retries: int = 2  # Retries within this model before falling back


@dataclass
class FallbackResult:
    """Result from a fallback chain execution."""
    success: bool
    result: Any = None
    model_used: str = ""
    provider_used: str = ""
    attempts: int = 0
    failures: List[Dict[str, Any]] = field(default_factory=list)
    error: Optional[str] = None


T = TypeVar('T')


class FallbackChain(Generic[T]):
    """Execute a function with automatic fallback to alternative models.

    Usage:
        chain = FallbackChain[str](
            models=[
                ModelPreference("qwen/qwen3-vl-8b", "openrouter", priority=1),
                ModelPreference("google/gemini-3-flash", "openrouter", priority=2),
                ModelPreference("gpt-5-mini", "openai", priority=3),
            ],
            name="classification"
        )

        result = await chain.execute(
            call_fn=lambda model, provider: call_vlm(model, provider, prompt, image),
            validate_fn=lambda response: parse_classification(response)
        )
    """

    def __init__(
        self,
        models: List[ModelPreference],
        name: str = "fallback_chain",
    ):
        """Initialize fallback chain.

        Args:
            models: List of models in preference order
            name: Name for logging (e.g., "classification", "ocr")
        """
        self.models = sorted(models, key=lambda m: m.priority)
        self.name = name

    async def execute(
        self,
        call_fn: Callable[[str, str], Awaitable[Any]],
        validate_fn: Optional[Callable[[Any], T]] = None,
        context: Optional[Dict[str, Any]] = None,
    ) -> FallbackResult:
        """Execute with fallback.

        Args:
            call_fn: Async function that takes (model_id, provider) and returns raw response
            validate_fn: Optional function to validate/parse response. Raises on invalid.
            context: Optional context for logging (e.g., {"page": 1, "job_id": "xyz"})

        Returns:
            FallbackResult with success status, result, and metadata
        """
        context = context or {}
        context_str = ", ".join(f"{k}={v}" for k, v in context.items())
        if context_str:
            context_str = f" [{context_str}]"

        failures: List[Dict[str, Any]] = []
        total_attempts = 0

        for model in self.models:
            for retry in range(model.max_retries):
                total_attempts += 1
                attempt_num = retry + 1

                logger.debug(
                    "{}{}: trying {} ({}/{}) attempt {}/{}",
                    self.name, context_str, model.model_id,
                    self.models.index(model) + 1, len(self.models),
                    attempt_num, model.max_retries,
                )

                try:
                    # Execute the call with timeout
                    raw_response = await asyncio.wait_for(
                        call_fn(model.model_id, model.provider),
                        timeout=model.timeout,
                    )

                    # Check for empty response
                    if raw_response is None or (isinstance(raw_response, str) and not raw_response.strip()):
                        raise ValueError("Empty response from model")

                    # Validate/parse if provided
                    result = raw_response
                    if validate_fn is not None:
                        result = validate_fn(raw_response)

                    logger.info(
                        "{}{}: success with {} (attempt {})",
                        self.name, context_str, model.model_id, total_attempts,
                    )

                    return FallbackResult(
                        success=True,
                        result=result,
                        model_used=model.model_id,
                        provider_used=model.provider,
                        attempts=total_attempts,
                        failures=failures,
                    )

                except asyncio.TimeoutError:
                    failure = {
                        "model": model.model_id,
                        "provider": model.provider,
                        "attempt": attempt_num,
                        "reason": FailureReason.TIMEOUT.value,
                        "error": f"Timeout after {model.timeout}s",
                    }
                    failures.append(failure)
                    logger.warning(
                        "{}{}: timeout for {} (attempt {})",
                        self.name, context_str, model.model_id, attempt_num,
                    )

                except ValueError as e:
                    # Validation/parse errors
                    reason = FailureReason.EMPTY_RESPONSE if "empty" in str(e).lower() else FailureReason.MALFORMED_OUTPUT
                    failure = {
                        "model": model.model_id,
                        "provider": model.provider,
                        "attempt": attempt_num,
                        "reason": reason.value,
                        "error": str(e),
                    }
                    failures.append(failure)
                    logger.warning(
                        "{}{}: {} for {} (attempt {}): {}",
                        self.name, context_str, reason.value, model.model_id, attempt_num, e,
                    )

                except Exception as e:
                    # Determine failure reason from exception
                    reason = _classify_exception(e)
                    failure = {
                        "model": model.model_id,
                        "provider": model.provider,
                        "attempt": attempt_num,
                        "reason": reason.value,
                        "error": str(e),
                    }
                    failures.append(failure)
                    logger.warning(
                        "{}{}: {} for {} (attempt {}): {}",
                        self.name, context_str, reason.value, model.model_id, attempt_num, e,
                    )

                # Exponential backoff between retries within same model
                if retry < model.max_retries - 1:
                    backoff = 2 ** retry
                    await asyncio.sleep(backoff)

        # All models exhausted
        error_summary = f"All {len(self.models)} models failed after {total_attempts} attempts"
        logger.error("{}{}: {}", self.name, context_str, error_summary)

        return FallbackResult(
            success=False,
            result=None,
            model_used="",
            provider_used="",
            attempts=total_attempts,
            failures=failures,
            error=error_summary,
        )


def _classify_exception(exc: Exception) -> FailureReason:
    """Classify an exception into a failure reason."""
    exc_str = str(exc).lower()
    exc_type = type(exc).__name__.lower()

    if "429" in exc_str or "rate limit" in exc_str or "ratelimit" in exc_str:
        return FailureReason.RATE_LIMIT
    if "timeout" in exc_str or "timed out" in exc_str:
        return FailureReason.TIMEOUT
    if any(code in exc_str for code in ["400", "401", "403", "404", "500", "502", "503"]):
        return FailureReason.HTTP_ERROR
    if "json" in exc_str or "parse" in exc_str or "decode" in exc_str:
        return FailureReason.PARSE_ERROR
    if "http" in exc_type or "request" in exc_type:
        return FailureReason.HTTP_ERROR

    return FailureReason.UNKNOWN


# --- Pre-configured chains for pipeline nodes ---

def create_classification_chain() -> FallbackChain:
    """Create fallback chain for VLM classification."""
    from ..utils.settings_loader import get_ragorch_settings
    settings = get_ragorch_settings()
    
    return FallbackChain(
        models=[
            ModelPreference(settings.classification_model_primary, "openrouter", priority=1, timeout=60.0),
            ModelPreference(settings.classification_model_secondary, "openrouter", priority=2, timeout=90.0),
            ModelPreference(settings.classification_model_tertiary, "openrouter", priority=3, timeout=60.0),
        ],
        name="classification",
    )


def create_markdown_chain() -> FallbackChain:
    """Create fallback chain for VLM markdown extraction."""
    from ..utils.settings_loader import get_ragorch_settings
    settings = get_ragorch_settings()
    
    return FallbackChain(
        models=[
            ModelPreference(settings.markdown_model_primary, "openrouter", priority=1, timeout=90.0),
            ModelPreference(settings.markdown_model_secondary, "openrouter", priority=2, timeout=90.0),
            ModelPreference(settings.markdown_model_tertiary, "openai", priority=3, timeout=120.0),
        ],
        name="markdown",
    )


def create_extended_description_chain() -> FallbackChain:
    """Create fallback chain for VLM extended description (graphics-only pages)."""
    from ..utils.settings_loader import get_ragorch_settings
    settings = get_ragorch_settings()
    
    return FallbackChain(
        models=[
            ModelPreference(settings.description_model_primary, "openrouter", priority=1, timeout=60.0),
            ModelPreference(settings.description_model_secondary, "openai", priority=2, timeout=60.0),
            ModelPreference(settings.description_model_tertiary, "openrouter", priority=3, timeout=90.0),
        ],
        name="extended_description",
    )


def create_vlm_ocr_chain() -> FallbackChain:
    """Create fallback chain for VLM-based OCR."""
    from ..utils.settings_loader import get_ragorch_settings
    settings = get_ragorch_settings()
    
    return FallbackChain(
        models=[
            ModelPreference(settings.ocr_model_primary, "openrouter", priority=1, timeout=120.0),
            ModelPreference(settings.ocr_model_secondary, "openrouter", priority=2, timeout=90.0),
            ModelPreference(settings.ocr_model_tertiary, "openrouter", priority=3, timeout=120.0),
        ],
        name="vlm_ocr",
    )


def create_embedding_chain() -> FallbackChain:
    """Create fallback chain for embedding generation."""
    from ..utils.settings_loader import get_ragorch_settings
    settings = get_ragorch_settings()
    
    return FallbackChain(
        models=[
            ModelPreference(settings.embedding_model_primary, "openai", priority=1, timeout=30.0),
            ModelPreference(settings.embedding_model_secondary, "openrouter", priority=2, timeout=30.0),
        ],
        name="embedding",
    )


__all__ = [
    "FailureReason",
    "ModelPreference",
    "FallbackResult",
    "FallbackChain",
    "create_classification_chain",
    "create_markdown_chain",
    "create_extended_description_chain",
    "create_vlm_ocr_chain",
    "create_embedding_chain",
]

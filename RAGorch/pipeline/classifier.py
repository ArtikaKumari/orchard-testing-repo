"""Page classification using Qwen via OpenRouter with multi-tier fallback."""
from __future__ import annotations

import asyncio
import base64
import json
from dataclasses import dataclass, field
from pathlib import Path
from textwrap import dedent
from typing import Dict, List, Optional, Tuple

from loguru import logger

from ..config import get_settings
from ..models import BoundaryDecision, PageClassification
from ..utils.prompt_loader import get_prompt
from .openrouter_client import OpenRouterClient
from .resilient_classifier import (
    ClassificationAttempt,
    ResilientClassifier,
    ResilientClassificationResult,
)


@dataclass
class ClassificationInput:
    """Input for a single page classification."""
    page_index: int
    raster_path: Path
    text_preview: str | None = None
    job_id: str | None = None


@dataclass
class ClassificationResult:
    """Result of classifying a single page."""
    page_index: int
    classification: PageClassification
    confidence: float
    notes: str
    error: str | None = None
    # New fields for resilient classification
    attempts: List[ClassificationAttempt] = field(default_factory=list)
    final_tier: str = ""
    classification_failed: bool = False
    extra_metadata: Dict[str, str] = field(default_factory=dict)
    # Boundary detection fields
    boundary: Optional[BoundaryDecision] = None
    boundary_reasoning: str = ""


CLASSIFICATION_PROMPT = dedent(
    """
    You are analysing a single page from a scanned document. Using the provided
    page thumbnail, classify the dominant content type using ONLY one of the following labels:
    - PRINT-TEXT (mostly printed machine text)
    - HANDWRITTEN (mostly handwriting)
    - MIXED (structured forms, tables, or evenly mixed printed and handwritten content)
    - GRAPHIC (pure image, charts, scans with negligible text)
    - GRAPHIC+TEXT (image with significant text alongside or overlaid)
    - NONSENSE (blank pages, scribbles, noise)

    Important output rules:
    - Reply with strict JSON: {"label": "<label>", "confidence": "<0-1>", "notes": "<optional>"}
    - Respond with the JSON object only.
    - Do not include code fences (no ```), markdown, or any extra text.
    - Do not include comments or explanations outside the JSON.
    """
)


class PageClassifier:
    """
    Page classifier with multi-tier fallback strategy.
    
    Uses ResilientClassifier internally to provide:
    - Tier 1: Primary VLM model on OpenRouter (2 attempts)
    - Tier 2: Fallback VLM model on OpenRouter (2 attempts)
    - Tier 3: Direct OpenAI API (2 attempts)
    - Tier 4: Mechanical text heuristic (always PRINT_TEXT with warning)
    """

    def __init__(self) -> None:
        self.client = OpenRouterClient()
        self.settings = get_settings()
        self._resilient_classifier = ResilientClassifier()

    def classify(
        self,
        page_index: int,
        raster_path: Path,
        text_preview: str | None = None,
        job_id: str | None = None,
    ) -> Tuple[PageClassification, float, str]:
        """
        Synchronous classification (legacy support).
        
        Note: For production use, prefer classify_async() or classify_resilient_async()
        which use the multi-tier fallback strategy.
        """
        if not raster_path.exists():
            raise FileNotFoundError(f"Raster not found for page {page_index}: {raster_path}")

        image_b64 = base64.b64encode(raster_path.read_bytes()).decode("utf-8")
        extra_text = None
        if text_preview:
            trimmed = text_preview.strip()
            if len(trimmed) > 1000:
                trimmed = trimmed[:1000] + "..."
            extra_text = f"Extracted text preview:\n{trimmed}"

        context = f"page {page_index + 1}"
        if job_id:
            context = f"job {job_id} page {page_index + 1}"

        raw_response = self.client.classify_page(
            prompt=get_prompt("page_classification"),
            image_base64=image_b64,
            extra_text=extra_text,
            context=context,
        )

        return self._parse_response(raw_response)

    async def classify_async(
        self,
        page_index: int,
        raster_path: Path,
        text_preview: str | None = None,
        job_id: str | None = None,
    ) -> Tuple[PageClassification, float, str]:
        """
        Async classification (legacy signature for backward compatibility).
        
        Internally uses the resilient classifier with multi-tier fallback.
        Returns tuple for backward compatibility - use classify_resilient_async()
        to get full result with attempt history.
        """
        result = await self._resilient_classifier.classify_with_fallback(
            page_index=page_index,
            raster_path=raster_path,
            text_preview=text_preview,
            job_id=job_id,
        )
        return result.classification, result.confidence, result.notes

    async def classify_resilient_async(
        self,
        page_index: int,
        raster_path: Path,
        text_preview: str | None = None,
        job_id: str | None = None,
    ) -> ResilientClassificationResult:
        """
        Async classification with full result including attempt history.
        
        Returns ResilientClassificationResult with:
        - classification, confidence, notes (same as classify_async)
        - attempts: List of all classification attempts made
        - final_tier: Which tier succeeded ("primary", "fallback_openrouter", etc.)
        - classification_failed: True if fell back to mechanical heuristic
        - extra_metadata: Additional metadata including warnings if applicable
        """
        return await self._resilient_classifier.classify_with_fallback(
            page_index=page_index,
            raster_path=raster_path,
            text_preview=text_preview,
            job_id=job_id,
        )

    async def classify_batch(
        self,
        inputs: List[ClassificationInput],
        concurrency: int | None = None,
        timeout_per_page: float = 90.0,  # Ignored - resilient classifier handles timeouts
    ) -> List[ClassificationResult]:
        """
        Classify multiple pages in parallel with bounded concurrency.
        
        Uses resilient classifier internally - each page gets multi-tier
        fallback with retries. The timeout_per_page parameter is ignored
        as the resilient classifier handles timeouts internally.
        
        Args:
            inputs: List of ClassificationInput objects
            concurrency: Max concurrent VLM calls (defaults to settings.vlm_concurrency)
            timeout_per_page: DEPRECATED - ignored, kept for API compatibility
        
        Returns:
            List of ClassificationResult objects in the same order as inputs
        """
        if concurrency is None:
            concurrency = getattr(self.settings, "vlm_concurrency", 32)

        semaphore = asyncio.Semaphore(concurrency)

        async def classify_one(inp: ClassificationInput) -> ClassificationResult:
            async with semaphore:
                try:
                    result = await self._resilient_classifier.classify_with_fallback(
                        page_index=inp.page_index,
                        raster_path=inp.raster_path,
                        text_preview=inp.text_preview,
                        job_id=inp.job_id,
                    )
                    return ClassificationResult(
                        page_index=inp.page_index,
                        classification=result.classification,
                        confidence=result.confidence,
                        notes=result.notes,
                        error=None,
                        attempts=result.attempts,
                        final_tier=result.final_tier,
                        classification_failed=result.classification_failed,
                        extra_metadata=result.extra_metadata,
                    )
                except Exception as exc:
                    # This should rarely happen since resilient classifier
                    # catches most errors, but handle edge cases
                    logger.error(
                        "Classification failed unexpectedly for page {}: {}",
                        inp.page_index + 1,
                        exc,
                    )
                    return ClassificationResult(
                        page_index=inp.page_index,
                        classification=PageClassification.PRINT_TEXT,
                        confidence=0.0,
                        notes="Unexpected error - falling back to PRINT_TEXT",
                        error=str(exc),
                        classification_failed=True,
                        extra_metadata={
                            "classification_failed": "true",
                            "classification_warning": str(exc),
                        },
                    )

        tasks = [classify_one(inp) for inp in inputs]
        results = await asyncio.gather(*tasks)
        return list(results)

    async def close(self) -> None:
        """Clean up resources."""
        await self._resilient_classifier.close()

    @staticmethod
    def _parse_response(response_text: str) -> Tuple[PageClassification, float, str]:
        try:
            data = json.loads(response_text)
        except json.JSONDecodeError as exc:
            logger.error("Failed to decode classification response: %s", response_text)
            raise RuntimeError("Invalid classification response JSON") from exc

        label_str = str(data.get("label", "")).strip().upper()
        try:
            label = PageClassification(label_str)
        except ValueError as exc:
            raise RuntimeError(f"Unknown classification label: {label_str}") from exc

        confidence = float(data.get("confidence", 0.5))
        confidence = max(0.0, min(confidence, 1.0))
        notes = str(data.get("notes", "")).strip()
        return label, confidence, notes


__all__ = [
    "PageClassifier",
    "ClassificationInput",
    "ClassificationResult",
    "ClassificationAttempt",
    "ResilientClassificationResult",
]

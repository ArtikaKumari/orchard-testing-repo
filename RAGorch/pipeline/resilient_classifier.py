"""Resilient page classification with multi-tier fallback strategy."""
from __future__ import annotations

import asyncio
import base64
import json
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, List, Optional, Tuple

from loguru import logger

from ..config import get_settings
from ..models import BoundaryDecision, PageClassification
from ..utils.prompt_loader import get_prompt
from .openai_client import OpenAIDirectClient
from .openrouter_client import OpenRouterClient


@dataclass
class ClassificationAttempt:
    """Record of a single classification attempt."""
    tier: str  # "primary", "fallback_openrouter", "fallback_openai", "mechanical_heuristic"
    model: str
    success: bool
    error: Optional[str] = None
    latency_ms: int = 0


@dataclass
class ResilientClassificationResult:
    """Result of resilient classification with attempt history."""
    classification: PageClassification
    confidence: float
    notes: str
    attempts: List[ClassificationAttempt] = field(default_factory=list)
    final_tier: str = ""
    classification_failed: bool = False  # True if we fell back to mechanical heuristic
    extra_metadata: Dict[str, str] = field(default_factory=dict)
    # Boundary detection results (when enabled)
    boundary: Optional[BoundaryDecision] = None
    boundary_reasoning: str = ""


# Warning metadata for pages that failed VLM classification
CLASSIFICATION_FAILED_WARNING = (
    "This page failed VLM classification after multiple attempts. "
    "Content may be incompletely extracted or incorrectly processed."
)

# Additional prompt for boundary detection
BOUNDARY_DETECTION_PROMPT = """
ADDITIONAL TASK: Determine if this page STARTS A NEW DOCUMENT.

You are shown the PREVIOUS page and the CURRENT page. Ignore any pagination overlays 
(e.g., "104 of 147", "Ref: XXXXX", red stamps) - these are bundle stamps added by 
the bundle creator, not original document pagination.

NEW_DOCUMENT signals (page starts a new document):
- Different letterhead/logo than the previous page
- Salutation ("Dear...", "To Whom It May Concern")
- Document title or heading introducing new content
- Previous page ended with a signature or closing
- Fresh address block or "RE:" line

CONTINUATION signals (page continues the same document):
- Same letterhead/logo as the previous page
- Mid-paragraph or mid-sentence continuation
- Matching layout and formatting
- Internal page numbers like "Page 2" or "2 of 5" (within the document)

Add to your JSON response:
"boundary": "NEW_DOCUMENT" | "CONTINUATION" | "UNCERTAIN",
"boundary_reasoning": "Brief explanation of your decision"
"""


class ResilientClassifier:
    """
    Page classifier with multi-tier fallback strategy.
    
    Tiers:
    1. Primary model (Qwen3 VL) on OpenRouter - 2 attempts
    2. Fallback model (GPT-5-mini) on OpenRouter - 2 attempts
    3. Direct OpenAI (GPT-5-mini) - 2 attempts
    4. Mechanical text heuristic (always PRINT_TEXT with warning)
    """

    def __init__(self) -> None:
        self.settings = get_settings()
        self._openrouter_client = OpenRouterClient()
        self._openai_client: Optional[OpenAIDirectClient] = None
        
        # Lazy init OpenAI client only if API key is configured
        if self.settings.openai_api_key:
            self._openai_client = OpenAIDirectClient()

    async def classify_with_fallback(
        self,
        page_index: int,
        raster_path: Path,
        text_preview: Optional[str] = None,
        job_id: Optional[str] = None,
        # Boundary detection parameters (optional)
        detect_boundary: bool = False,
        prev_raster_path: Optional[Path] = None,
        prev_text_tail: Optional[str] = None,
    ) -> ResilientClassificationResult:
        """
        Classify a page using multi-tier fallback strategy.
        
        Args:
            page_index: Zero-based page index
            raster_path: Path to page raster image
            text_preview: Optional extracted text preview for context
            job_id: Optional job ID for logging context
            detect_boundary: If True, also detect document boundaries
            prev_raster_path: Path to previous page raster (for boundary detection)
            prev_text_tail: Last ~300 chars of previous page text (for boundary detection)
        
        Returns:
            ResilientClassificationResult with classification and attempt history
        """
        if not raster_path.exists():
            raise FileNotFoundError(f"Raster not found for page {page_index}: {raster_path}")

        # Prepare current page image and context
        image_b64 = base64.b64encode(raster_path.read_bytes()).decode("utf-8")
        
        # Prepare previous page image if boundary detection is enabled
        prev_image_b64: Optional[str] = None
        if detect_boundary and prev_raster_path and prev_raster_path.exists():
            prev_image_b64 = base64.b64encode(prev_raster_path.read_bytes()).decode("utf-8")
        
        # Build extra text context
        extra_text_parts = []
        
        # For boundary detection, include prev page tail and current page head
        if detect_boundary:
            if prev_text_tail:
                trimmed_prev = prev_text_tail.strip()
                if len(trimmed_prev) > 300:
                    trimmed_prev = "..." + trimmed_prev[-300:]
                extra_text_parts.append(f"PREVIOUS PAGE TEXT (last 300 chars):\n{trimmed_prev}")
            
            if text_preview:
                trimmed_current = text_preview.strip()
                if len(trimmed_current) > 500:
                    trimmed_current = trimmed_current[:500] + "..."
                extra_text_parts.append(f"CURRENT PAGE TEXT (first 500 chars):\n{trimmed_current}")
        else:
            # Standard text preview for classification only
            if text_preview:
                trimmed = text_preview.strip()
                if len(trimmed) > 1000:
                    trimmed = trimmed[:1000] + "..."
                extra_text_parts.append(f"Extracted text preview:\n{trimmed}")
        
        extra_text = "\n\n".join(extra_text_parts) if extra_text_parts else None

        context = f"page {page_index + 1}"
        if job_id:
            context = f"job {job_id} page {page_index + 1}"

        # Build prompt - add boundary detection if requested
        prompt = get_prompt("page_classification")
        if detect_boundary:
            prompt = prompt + BOUNDARY_DETECTION_PROMPT
        
        attempts: List[ClassificationAttempt] = []

        # Tier 1: Primary model on OpenRouter
        result = await self._try_tier(
            tier_name="primary",
            model=self.settings.vlm_model,
            prompt=prompt,
            image_b64=image_b64,
            prev_image_b64=prev_image_b64,
            extra_text=extra_text,
            context=context,
            attempts=attempts,
            use_openai=False,
            detect_boundary=detect_boundary,
        )
        if result:
            return result

        # Tier 2: Fallback model on OpenRouter
        result = await self._try_tier(
            tier_name="fallback_openrouter",
            model=self.settings.vlm_fallback_model,
            prompt=prompt,
            image_b64=image_b64,
            prev_image_b64=prev_image_b64,
            extra_text=extra_text,
            context=context,
            attempts=attempts,
            use_openai=False,
            detect_boundary=detect_boundary,
        )
        if result:
            return result

        # Tier 3: Direct OpenAI (if configured)
        if self._openai_client:
            result = await self._try_tier(
                tier_name="fallback_openai",
                model=self.settings.openai_vlm_model,
                prompt=prompt,
                image_b64=image_b64,
                prev_image_b64=prev_image_b64,
                extra_text=extra_text,
                context=context,
                attempts=attempts,
                use_openai=True,
                detect_boundary=detect_boundary,
            )
            if result:
                return result
        else:
            logger.warning(
                "{}: skipping OpenAI tier (no API key configured)",
                context,
            )

        # Tier 4: Mechanical heuristic fallback
        logger.warning(
            "{}: all VLM tiers exhausted, falling back to mechanical heuristic",
            context,
        )
        
        attempts.append(ClassificationAttempt(
            tier="mechanical_heuristic",
            model="none",
            success=True,
            latency_ms=0,
        ))

        return ResilientClassificationResult(
            classification=PageClassification.PRINT_TEXT,
            confidence=0.3,
            notes="Classification failed - falling back to PRINT_TEXT processing",
            attempts=attempts,
            final_tier="mechanical_heuristic",
            classification_failed=True,
            extra_metadata={
                "classification_failed": "true",
                "classification_warning": CLASSIFICATION_FAILED_WARNING,
            },
            # For boundary detection fallback, treat as UNCERTAIN
            boundary=BoundaryDecision.UNCERTAIN if detect_boundary else None,
            boundary_reasoning="Classification failed - boundary uncertain",
        )

    async def _try_tier(
        self,
        tier_name: str,
        model: str,
        prompt: str,
        image_b64: str,
        extra_text: Optional[str],
        context: str,
        attempts: List[ClassificationAttempt],
        use_openai: bool,
        prev_image_b64: Optional[str] = None,
        detect_boundary: bool = False,
    ) -> Optional[ResilientClassificationResult]:
        """
        Try classification with a specific tier, with retries.
        
        Returns ResilientClassificationResult on success, None on failure.
        """
        max_retries = self.settings.classification_max_retries
        timeout = self.settings.classification_timeout

        for attempt_num in range(1, max_retries + 1):
            start_time = time.monotonic()
            attempt = ClassificationAttempt(
                tier=tier_name,
                model=model,
                success=False,
            )

            try:
                logger.info(
                    "{}: tier={} model={} attempt={}/{} boundary={}",
                    context, tier_name, model, attempt_num, max_retries, detect_boundary,
                )

                # Make the API call with timeout
                raw_response = await asyncio.wait_for(
                    self._call_api(
                        model=model,
                        prompt=prompt,
                        image_b64=image_b64,
                        prev_image_b64=prev_image_b64,
                        extra_text=extra_text,
                        context=context,
                        use_openai=use_openai,
                    ),
                    timeout=timeout,
                )

                # Parse the response (with optional boundary extraction)
                classification, confidence, notes, boundary, boundary_reasoning = (
                    self._parse_response(raw_response, detect_boundary=detect_boundary)
                )

                attempt.success = True
                attempt.latency_ms = int((time.monotonic() - start_time) * 1000)
                attempts.append(attempt)

                log_msg = "{}: tier={} succeeded with {} (confidence={:.2f}) in {}ms"
                if detect_boundary and boundary:
                    log_msg = "{}: tier={} succeeded with {} (confidence={:.2f}) boundary={} in {}ms"
                    logger.info(
                        log_msg,
                        context, tier_name, classification.value, confidence, 
                        boundary.value if boundary else "N/A", attempt.latency_ms,
                    )
                else:
                    logger.info(
                        log_msg,
                        context, tier_name, classification.value, confidence, attempt.latency_ms,
                    )

                return ResilientClassificationResult(
                    classification=classification,
                    confidence=confidence,
                    notes=notes,
                    attempts=attempts,
                    final_tier=tier_name,
                    classification_failed=False,
                    boundary=boundary,
                    boundary_reasoning=boundary_reasoning,
                )

            except asyncio.TimeoutError:
                attempt.error = f"timeout after {timeout}s"
                attempt.latency_ms = int((time.monotonic() - start_time) * 1000)
                attempts.append(attempt)
                logger.warning(
                    "{}: tier={} attempt={} timed out after {}s",
                    context, tier_name, attempt_num, timeout,
                )

            except Exception as exc:
                attempt.error = str(exc)
                attempt.latency_ms = int((time.monotonic() - start_time) * 1000)
                attempts.append(attempt)
                logger.warning(
                    "{}: tier={} attempt={} failed: {}",
                    context, tier_name, attempt_num, exc,
                )

            # Exponential backoff before retry (1s, 2s)
            if attempt_num < max_retries:
                backoff = attempt_num
                logger.debug("{}: backing off {}s before retry", context, backoff)
                await asyncio.sleep(backoff)

        return None

    async def _call_api(
        self,
        model: str,
        prompt: str,
        image_b64: str,
        extra_text: Optional[str],
        context: str,
        use_openai: bool,
        prev_image_b64: Optional[str] = None,
    ) -> str:
        """Make the actual API call to either OpenRouter or OpenAI."""
        if use_openai:
            if not self._openai_client:
                raise RuntimeError("OpenAI client not initialized")
            # For OpenAI, we need to handle multiple images differently
            # For now, use the existing method which only supports single image
            # Boundary detection with multiple images goes through OpenRouter
            return await self._openai_client.classify_page_async(
                prompt=prompt,
                image_base64=image_b64,
                extra_text=extra_text,
                context=context,
            )
        else:
            # Use OpenRouter with specified model
            return await self._openrouter_client_classify_with_model(
                model=model,
                prompt=prompt,
                image_b64=image_b64,
                prev_image_b64=prev_image_b64,
                extra_text=extra_text,
                context=context,
            )

    async def _openrouter_client_classify_with_model(
        self,
        model: str,
        prompt: str,
        image_b64: str,
        extra_text: Optional[str],
        context: str,
        prev_image_b64: Optional[str] = None,
    ) -> str:
        """
        Call OpenRouter with a specific model (bypassing the default).
        
        This is needed because we want to try different models on OpenRouter
        without changing the global settings.
        
        Args:
            model: Model identifier for OpenRouter
            prompt: The classification prompt
            image_b64: Base64-encoded current page image
            extra_text: Additional text context
            context: Logging context string
            prev_image_b64: Optional base64-encoded previous page image (for boundary detection)
        """
        client = self._openrouter_client._get_async_client()
        
        content = [{"type": "input_text", "text": prompt}]
        if extra_text:
            content.append({"type": "input_text", "text": extra_text})
        
        # Add previous page image if provided (for boundary detection)
        if prev_image_b64:
            content.append({"type": "input_text", "text": "PREVIOUS PAGE IMAGE:"})
            content.append({
                "type": "input_image",
                "image_url": f"data:image/jpeg;base64,{prev_image_b64}",
                "detail": "auto",
            })
            content.append({"type": "input_text", "text": "CURRENT PAGE IMAGE:"})
        
        # Add current page image
        content.append({
            "type": "input_image",
            "image_url": f"data:image/jpeg;base64,{image_b64}",
            "detail": "auto",
        })

        payload = {
            "model": model,  # Use the specified model, not the default
            "input": [{"role": "user", "content": content}],
        }

        response = await client.post("/responses", json=payload)

        if response.status_code == 404:
            # Fall back to chat/completions endpoint
            payload_legacy = {
                "model": model,
                "messages": [{"role": "user", "content": content}],
            }
            response = await client.post("/chat/completions", json=payload_legacy)

        if response.status_code == 429:
            raise RuntimeError("rate limited")

        if response.status_code >= 400:
            raise RuntimeError(f"HTTP {response.status_code}: {response.text[:200]}")

        response.raise_for_status()
        data = response.json()

        # Extract text from response (same logic as OpenRouterClient)
        output_text = self._openrouter_client._extract_text_from_response(data)
        if output_text:
            return output_text

        raise RuntimeError("No text output in response")

    @staticmethod
    def _normalize_classification_label(label_str: str) -> str:
        """Normalize classification label to the canonical format.

        Handles both legacy uppercase labels and new lowercase labels.
        """
        # Map of legacy -> new format
        label_map = {
            # Legacy uppercase labels
            "PRINT-TEXT": "print",
            "PRINT_TEXT": "print",
            "HANDWRITTEN": "handwritten",
            "MIXED": "mixed",
            "GRAPHIC": "graphics-only",
            "GRAPHICS-ONLY": "graphics-only",
            "GRAPHIC+TEXT": "graphics+text",
            "GRAPHICS+TEXT": "graphics+text",
            "NONSENSE": "nonsense",
            # New lowercase labels (pass through)
            "print": "print",
            "handwritten": "handwritten",
            "mixed": "mixed",
            "graphics-only": "graphics-only",
            "graphics+text": "graphics+text",
            "nonsense": "nonsense",
        }
        normalized = label_str.strip()
        # Try exact match first
        if normalized in label_map:
            return label_map[normalized]
        # Try uppercase
        if normalized.upper() in label_map:
            return label_map[normalized.upper()]
        # Return as-is and let the enum handle the error
        return normalized

    @staticmethod
    def _parse_response(
        response_text: str,
        detect_boundary: bool = False,
    ) -> Tuple[PageClassification, float, str, Optional[BoundaryDecision], str]:
        """
        Parse the JSON classification response.

        Returns:
            Tuple of (classification, confidence, notes, boundary, boundary_reasoning)
            boundary and boundary_reasoning are only populated if detect_boundary is True
        """
        try:
            data = json.loads(response_text)
        except json.JSONDecodeError as exc:
            logger.error("Failed to decode classification response: %s", response_text[:200])
            raise RuntimeError("Invalid classification response JSON") from exc

        label_str = str(data.get("label", "")).strip()
        # Normalize to handle both legacy and new label formats
        normalized_label = ResilientClassifier._normalize_classification_label(label_str)
        try:
            label = PageClassification(normalized_label)
        except ValueError as exc:
            raise RuntimeError(f"Unknown classification label: {label_str} (normalized: {normalized_label})") from exc

        confidence = float(data.get("confidence", 0.5))
        confidence = max(0.0, min(confidence, 1.0))
        notes = str(data.get("notes", "")).strip()
        
        # Parse boundary decision if requested
        boundary: Optional[BoundaryDecision] = None
        boundary_reasoning: str = ""
        
        if detect_boundary:
            boundary_str = str(data.get("boundary", "")).strip().upper()
            if boundary_str:
                try:
                    boundary = BoundaryDecision(boundary_str)
                except ValueError:
                    # If boundary value is invalid, default to UNCERTAIN
                    logger.warning(
                        "Unknown boundary value '{}', defaulting to UNCERTAIN",
                        boundary_str,
                    )
                    boundary = BoundaryDecision.UNCERTAIN
            else:
                # No boundary in response, default to UNCERTAIN
                boundary = BoundaryDecision.UNCERTAIN
            
            boundary_reasoning = str(data.get("boundary_reasoning", "")).strip()
        
        return label, confidence, notes, boundary, boundary_reasoning

    async def close(self) -> None:
        """Clean up async clients."""
        await self._openrouter_client.close_async()
        if self._openai_client:
            await self._openai_client.close_async()


__all__ = [
    "ResilientClassifier",
    "ResilientClassificationResult",
    "ClassificationAttempt",
    "CLASSIFICATION_FAILED_WARNING",
    "BOUNDARY_DETECTION_PROMPT",
]

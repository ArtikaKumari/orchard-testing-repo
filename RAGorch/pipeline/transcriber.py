"""Handwriting and hybrid transcription via Qwen."""
from __future__ import annotations

import asyncio
import base64
from dataclasses import dataclass
from pathlib import Path
from textwrap import dedent
from typing import List

from loguru import logger

from ..config import get_settings
from ..models import PageClassification
from ..utils.prompt_loader import get_prompt
from .openrouter_client import OpenRouterClient


@dataclass
class TranscriptionInput:
    """Input for a single page transcription."""
    page_index: int
    classification: PageClassification
    image_path: Path
    mech_text: str | None = None
    job_id: str | None = None


@dataclass
class TranscriptionResult:
    """Result of transcribing a single page."""
    page_index: int
    text: str
    error: str | None = None


HANDWRITING_PROMPT = dedent(
    """
    Given an image of a single handwritten page, transcribe the handwriting faithfully.
    Preserve line breaks. If a word is unclear, use [?] to mark it. If most words on the page are unclear, or the page as a whole is illegible or completely nonsensical, return [Handwritten page illegible]. Return plain text only. For your information, this handwriting is almost certainly that of a doctor, nurse, or allied health professional.
    """
)

MIXED_PROMPT = dedent(
    """
    The attached page contains structured content (forms, tables, mixed layouts).
    Produce Markdown that captures the layout with headings, bullet lists, and tables
    as appropriate. Include both printed and handwritten elements. Keep the output
    concise but comprehensive, doing your best to preserve the content of the page. If a handwritten word is illegible, use [illegible] to make it.
    """
)

HYBRID_PROMPT = dedent(
    """
    The image contains graphics with meaningful overlaid text. Extract any real text
    visible in the image and summarise the visual content in 2-3 sentences. Return
    Markdown with a short summary followed by bullet points of extracted text snippets.
    """
)


class PageTranscriber:
    """Delegates transcription-style tasks to Qwen."""

    def __init__(self) -> None:
        self.client = OpenRouterClient()
        self.settings = get_settings()

    def run(
        self,
        classification: PageClassification,
        image_path: Path,
        mech_text: str | None = None,
        job_id: str | None = None,
        page_index: int | None = None,
    ) -> str:
        if not image_path.exists():
            raise FileNotFoundError(f"Transcription image missing: {image_path}")
        prompt = self._prompt_for_class(classification)
        payload_text = None
        if mech_text:
            trimmed = mech_text.strip()
            if len(trimmed) > 1200:
                trimmed = trimmed[:1200] + "..."
            payload_text = f"Mechanically extracted text (may be incomplete):\n{trimmed}"

        image_b64 = base64.b64encode(image_path.read_bytes()).decode("utf-8")
        context = None
        if page_index is not None:
            context = f"page {page_index + 1}"
            if job_id:
                context = f"job {job_id} {context}"

        if job_id is not None and page_index is not None:
            logger.info(
                "Job {} page {}: invoking OpenRouter with prompt {}",
                job_id,
                page_index + 1,
                classification.value,
            )

        operation = f"{classification.value} transcription"
        response = self.client.transcribe_handwriting(
            prompt=prompt,
            image_base64=image_b64,
            extra_text=payload_text,
            context=context,
            operation=operation,
        )
        return response.strip()

    async def run_async(
        self,
        classification: PageClassification,
        image_path: Path,
        mech_text: str | None = None,
        job_id: str | None = None,
        page_index: int | None = None,
    ) -> str:
        """Async version of run for parallel transcription."""
        if not image_path.exists():
            raise FileNotFoundError(f"Transcription image missing: {image_path}")

        prompt = self._prompt_for_class(classification)
        payload_text = None
        if mech_text:
            trimmed = mech_text.strip()
            if len(trimmed) > 1200:
                trimmed = trimmed[:1200] + "..."
            payload_text = f"Mechanically extracted text (may be incomplete):\n{trimmed}"

        image_b64 = base64.b64encode(image_path.read_bytes()).decode("utf-8")
        context = None
        if page_index is not None:
            context = f"page {page_index + 1}"
            if job_id:
                context = f"job {job_id} {context}"

        if job_id is not None and page_index is not None:
            logger.info(
                "Job {} page {}: invoking OpenRouter async with prompt {}",
                job_id,
                page_index + 1,
                classification.value,
            )

        operation = f"{classification.value} transcription"
        response = await self.client.transcribe_handwriting_async(
            prompt=prompt,
            image_base64=image_b64,
            extra_text=payload_text,
            context=context,
            operation=operation,
        )
        return response.strip()

    async def transcribe_batch(
        self,
        inputs: List[TranscriptionInput],
        concurrency: int | None = None,
    ) -> List[TranscriptionResult]:
        """
        Transcribe multiple pages in parallel with bounded concurrency.
        
        Args:
            inputs: List of TranscriptionInput objects
            concurrency: Max concurrent VLM calls (defaults to settings.vlm_concurrency)
        
        Returns:
            List of TranscriptionResult objects in the same order as inputs
        """
        if concurrency is None:
            concurrency = getattr(self.settings, "vlm_concurrency", 8)

        semaphore = asyncio.Semaphore(concurrency)

        async def transcribe_one(inp: TranscriptionInput) -> TranscriptionResult:
            async with semaphore:
                try:
                    text = await self.run_async(
                        classification=inp.classification,
                        image_path=inp.image_path,
                        mech_text=inp.mech_text,
                        job_id=inp.job_id,
                        page_index=inp.page_index,
                    )
                    return TranscriptionResult(
                        page_index=inp.page_index,
                        text=text,
                    )
                except Exception as exc:
                    logger.error("Transcription failed for page {}: {}", inp.page_index + 1, exc)
                    return TranscriptionResult(
                        page_index=inp.page_index,
                        text="",
                        error=str(exc),
                    )

        tasks = [transcribe_one(inp) for inp in inputs]
        results = await asyncio.gather(*tasks)
        return list(results)

    @staticmethod
    def _prompt_for_class(classification: PageClassification) -> str:
        """Get the appropriate prompt for a classification.

        Routing per spec:
        - print, handwritten, mixed, graphics+text -> VLM markdown extraction
        - graphics-only -> VLM extended description
        - nonsense -> should be skipped before calling transcriber
        """
        # Handle both new lowercase and legacy uppercase values
        label = classification.value.lower().replace("_", "-").replace(" ", "-")

        # Graphics-only -> extended description
        if label in ("graphics-only", "graphic"):
            return get_prompt("vlm_markdown_graphic")

        # Handwritten -> faithful transcription
        if label == "handwritten":
            return get_prompt("vlm_markdown_handwritten")

        # Mixed content -> structured markdown
        if label == "mixed":
            return get_prompt("vlm_markdown_mixed")

        # Graphics+text -> hybrid extraction
        if label in ("graphics+text", "graphic+text"):
            return get_prompt("vlm_markdown_graphic_text")

        # Print and default -> markdown extraction
        if label in ("print", "print-text"):
            return get_prompt("vlm_markdown_print")

        # Fallback for unknown labels
        return get_prompt("vlm_markdown_print")

    @staticmethod
    def should_skip(classification: PageClassification) -> bool:
        """Check if a classification should skip transcription entirely."""
        label = classification.value.lower()
        return label == "nonsense"

    @staticmethod
    def is_graphics_only(classification: PageClassification) -> bool:
        """Check if a classification is graphics-only (for extended description routing)."""
        label = classification.value.lower().replace("_", "-")
        return label in ("graphics-only", "graphic")


__all__ = ["PageTranscriber", "TranscriptionInput", "TranscriptionResult"]

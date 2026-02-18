"""Content extraction with routing based on page classification.

This module implements Stage 3 of the pipeline: content extraction.
It routes pages to the appropriate extraction path based on classification:

- graphics-only -> VLM extended description (2-4 sentences)
- nonsense -> skip (no extraction)
- all others -> VLM markdown extraction

The extracted content (markdown or description) is used for:
1. Embedding generation (semantic search over document corpus)
2. Agent reference during report generation
"""
from __future__ import annotations

import asyncio
import base64
from dataclasses import dataclass
from pathlib import Path
from typing import List, Optional

from loguru import logger

from ..config import get_settings
from ..models import PageClassification
from .fallback import FallbackChain, create_markdown_chain, create_extended_description_chain
from .openrouter_client import OpenRouterClient


@dataclass
class ContentExtractionInput:
    """Input for content extraction."""
    page_index: int
    classification: PageClassification
    image_path: Path
    mechanical_text: Optional[str] = None
    job_id: Optional[str] = None


@dataclass
class ContentExtractionResult:
    """Result of content extraction."""
    page_index: int
    content: str  # Markdown or extended description
    content_type: str  # "markdown", "extended_description", or "skipped"
    model_used: str = ""
    error: Optional[str] = None


# Prompts for content extraction
MARKDOWN_PROMPT = """Convert this document page to clean Markdown.

Rules:
- Preserve headings, lists, tables, and paragraph structure
- Include all visible text faithfully
- For handwritten text, transcribe as best you can; mark unclear words with [?]
- For mixed content (forms, tables), use appropriate Markdown formatting
- Output text content only, no commentary or meta-descriptions

Output Markdown:"""

EXTENDED_DESCRIPTION_PROMPT = """Describe this image in detail.

Include:
- Any text visible in the image
- Description of charts, diagrams, graphs, or visual elements
- Key information conveyed by the image

Keep your response to 2-4 sentences. Be specific and informative."""


def _classify_for_routing(classification: PageClassification) -> str:
    """Classify page for routing to extraction path.

    Returns:
        "skip" - page should not be processed
        "extended_description" - graphics-only, needs description
        "markdown" - all other text-bearing pages
    """
    label = classification.value.lower().replace("_", "-")

    if label == "nonsense":
        return "skip"
    if label in ("graphics-only", "graphic"):
        return "extended_description"
    # print, handwritten, mixed, graphics+text all get markdown
    return "markdown"


class ContentExtractor:
    """Extracts content from pages using appropriate VLM based on classification."""

    def __init__(self) -> None:
        self.settings = get_settings()
        self.client = OpenRouterClient()
        self._markdown_chain = create_markdown_chain()
        self._description_chain = create_extended_description_chain()

    async def extract(
        self,
        page_index: int,
        classification: PageClassification,
        image_path: Path,
        mechanical_text: Optional[str] = None,
        job_id: Optional[str] = None,
    ) -> ContentExtractionResult:
        """Extract content from a single page.

        Routes to appropriate extraction based on classification:
        - graphics-only -> extended description
        - nonsense -> skip
        - others -> markdown extraction
        """
        routing = _classify_for_routing(classification)
        context = {"page": page_index + 1, "job_id": job_id} if job_id else {"page": page_index + 1}

        if routing == "skip":
            logger.info("Job {} page {}: skipping content extraction (nonsense)", job_id, page_index + 1)
            return ContentExtractionResult(
                page_index=page_index,
                content="",
                content_type="skipped",
            )

        if not image_path.exists():
            return ContentExtractionResult(
                page_index=page_index,
                content="",
                content_type="error",
                error=f"Image not found: {image_path}",
            )

        # Encode image
        image_b64 = base64.b64encode(image_path.read_bytes()).decode("utf-8")

        if routing == "extended_description":
            return await self._extract_description(
                page_index, image_b64, context, job_id,
            )
        else:
            return await self._extract_markdown(
                page_index, image_b64, mechanical_text, context, job_id,
            )

    async def _extract_markdown(
        self,
        page_index: int,
        image_b64: str,
        mechanical_text: Optional[str],
        context: dict,
        job_id: Optional[str],
    ) -> ContentExtractionResult:
        """Extract markdown from a text-bearing page."""
        logger.info("Job {} page {}: extracting markdown", job_id, page_index + 1)

        async def call_fn(model: str, provider: str) -> str:
            return await self._call_vlm(
                model=model,
                provider=provider,
                prompt=MARKDOWN_PROMPT,
                image_b64=image_b64,
                extra_text=self._prepare_mechanical_context(mechanical_text),
            )

        result = await self._markdown_chain.execute(
            call_fn=call_fn,
            context=context,
        )

        if result.success:
            return ContentExtractionResult(
                page_index=page_index,
                content=result.result,
                content_type="markdown",
                model_used=result.model_used,
            )
        else:
            # Fallback to mechanical text if available
            if mechanical_text and mechanical_text.strip():
                logger.warning(
                    "Job {} page {}: markdown extraction failed, using mechanical text",
                    job_id, page_index + 1,
                )
                return ContentExtractionResult(
                    page_index=page_index,
                    content=mechanical_text,
                    content_type="markdown",
                    model_used="mechanical_fallback",
                    error=result.error,
                )
            return ContentExtractionResult(
                page_index=page_index,
                content="",
                content_type="error",
                error=result.error,
            )

    async def _extract_description(
        self,
        page_index: int,
        image_b64: str,
        context: dict,
        job_id: Optional[str],
    ) -> ContentExtractionResult:
        """Extract extended description from a graphics-only page."""
        logger.info("Job {} page {}: extracting extended description", job_id, page_index + 1)

        async def call_fn(model: str, provider: str) -> str:
            return await self._call_vlm(
                model=model,
                provider=provider,
                prompt=EXTENDED_DESCRIPTION_PROMPT,
                image_b64=image_b64,
            )

        result = await self._description_chain.execute(
            call_fn=call_fn,
            context=context,
        )

        if result.success:
            return ContentExtractionResult(
                page_index=page_index,
                content=result.result,
                content_type="extended_description",
                model_used=result.model_used,
            )
        else:
            return ContentExtractionResult(
                page_index=page_index,
                content="[Unable to describe image]",
                content_type="extended_description",
                model_used="",
                error=result.error,
            )

    async def _call_vlm(
        self,
        model: str,
        provider: str,
        prompt: str,
        image_b64: str,
        extra_text: Optional[str] = None,
    ) -> str:
        """Make a VLM call via OpenRouter."""
        # For now, use the existing OpenRouter client
        # In future, this could switch between providers
        return await self.client.transcribe_handwriting_async(
            prompt=prompt,
            image_base64=image_b64,
            extra_text=extra_text,
            context=f"model={model}",
        )

    @staticmethod
    def _prepare_mechanical_context(mechanical_text: Optional[str]) -> Optional[str]:
        """Prepare mechanical text as context for markdown extraction."""
        if not mechanical_text or not mechanical_text.strip():
            return None
        trimmed = mechanical_text.strip()
        if len(trimmed) > 1500:
            trimmed = trimmed[:1500] + "..."
        return f"Reference (mechanically extracted text, may be incomplete):\n{trimmed}"

    async def extract_batch(
        self,
        inputs: List[ContentExtractionInput],
        concurrency: Optional[int] = None,
    ) -> List[ContentExtractionResult]:
        """Extract content from multiple pages in parallel."""
        if concurrency is None:
            concurrency = self.settings.vlm_concurrency

        semaphore = asyncio.Semaphore(concurrency)

        async def extract_one(inp: ContentExtractionInput) -> ContentExtractionResult:
            async with semaphore:
                return await self.extract(
                    page_index=inp.page_index,
                    classification=inp.classification,
                    image_path=inp.image_path,
                    mechanical_text=inp.mechanical_text,
                    job_id=inp.job_id,
                )

        tasks = [extract_one(inp) for inp in inputs]
        results = await asyncio.gather(*tasks)
        return list(results)


__all__ = [
    "ContentExtractor",
    "ContentExtractionInput",
    "ContentExtractionResult",
]

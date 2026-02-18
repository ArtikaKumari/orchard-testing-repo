"""Document summarization for corpus indexing."""
from __future__ import annotations

import json
import re
from typing import List, Optional

from loguru import logger

from ..config import get_settings
from ..models import DateRange, DocumentSummary, PageAsset
from ..utils.prompt_loader import get_prompt
from .openrouter_client import OpenRouterClient


SUMMARIZE_PROMPT = """You are analysing a document that has been processed via OCR/transcription. Based on the extracted text provided, generate a structured summary.

DOCUMENT NAME: {document_name}
PAGE COUNT: {page_count}

EXTRACTED TEXT (concatenated from all pages):
---
{text_sample}
---

Analyse this document and respond with a JSON object containing:
{{
  "inferred_title": "Best guess at the document's title or a descriptive title if none found",
  "document_type": "One of: Medical Record, Prescription, Letter, Lab Results, Imaging Report, Specialist Report, Hospital Notes, Insurance Document, Legal Document, Other",
  "date_range": {{
    "earliest": "YYYY-MM-DD or null if no dates found",
    "latest": "YYYY-MM-DD or null if no dates found"  
  }},
  "key_topics": ["list", "of", "main", "topics", "conditions", "or", "treatments"],
  "summary": "2-3 sentence description of what this document contains and its significance"
}}

Respond ONLY with the JSON object, no other text.
"""


class DocumentSummarizer:
    """Generate structured summaries of processed documents for corpus indexing."""

    def __init__(self) -> None:
        self.settings = get_settings()
        self.client = OpenRouterClient()

    async def summarize(
        self,
        pages: List[PageAsset],
        document_name: str,
    ) -> Optional[DocumentSummary]:
        """
        Generate a structured summary from processed page assets.
        
        Returns None if summarization fails (non-fatal).
        """
        if not pages:
            logger.warning("No pages to summarize for document: {}", document_name)
            return None

        # Gather all text from pages
        all_text = self._collect_text(pages)
        if not all_text.strip():
            logger.warning("No text content to summarize for document: {}", document_name)
            return None

        # Truncate to reasonable size for VLM (roughly 8k tokens worth)
        text_sample = all_text[:32000]
        if len(all_text) > 32000:
            # Add indicator that content was truncated
            text_sample += "\n\n[... content truncated for summarization ...]"

        prompt = get_prompt("document_summarization").format(
            document_name=document_name,
            page_count=len(pages),
            text_sample=text_sample,
        )

        try:
            logger.info("Generating document summary for: {}", document_name)
            response = await self.client._responses_request_async(
                prompt=prompt,
                operation=f"document summarization ({document_name})",
            )
            
            summary = self._parse_summary_response(response, len(pages))
            if summary:
                logger.info(
                    "Document summary generated: type={}, topics={}",
                    summary.document_type,
                    summary.key_topics[:3],
                )
            return summary

        except Exception as exc:
            logger.error("Document summarization failed for {}: {}", document_name, exc)
            # Return a basic fallback summary rather than None
            return DocumentSummary(
                inferred_title=document_name,
                document_type="Other",
                date_range=None,
                key_topics=[],
                summary=f"Document containing {len(pages)} pages. Automatic summarization failed.",
                page_count=len(pages),
            )

    def _collect_text(self, pages: List[PageAsset]) -> str:
        """Collect all text content from pages."""
        texts: List[str] = []
        
        for page in pages:
            page_texts: List[str] = []
            
            # Prefer transcribed/OCR text over mechanical
            if page.text:
                page_texts.append(page.text)
            elif page.mechanical_text:
                page_texts.append(page.mechanical_text)
            
            # Include markdown if present (tables, structured content)
            if page.markdown:
                page_texts.append(page.markdown)
            
            # Include any summary from metadata (for graphic pages)
            if page.metadata.get("summary"):
                page_texts.append(f"[Page graphic summary: {page.metadata['summary']}]")
            
            if page_texts:
                texts.append(f"--- Page {page.page_index + 1} ---\n" + "\n".join(page_texts))
        
        return "\n\n".join(texts)

    def _parse_summary_response(self, response: str, page_count: int) -> Optional[DocumentSummary]:
        """Parse the VLM's JSON response into a DocumentSummary."""
        # Try to extract JSON from response (may have markdown code blocks)
        json_match = re.search(r'\{[\s\S]*\}', response)
        if not json_match:
            logger.warning("No JSON found in summary response: {}", response[:200])
            return None

        try:
            data = json.loads(json_match.group())
        except json.JSONDecodeError as exc:
            logger.warning("Failed to parse summary JSON: {} - {}", exc, response[:200])
            return None

        # Parse date range
        date_range = None
        if data.get("date_range"):
            dr = data["date_range"]
            if dr.get("earliest") or dr.get("latest"):
                date_range = DateRange(
                    earliest=dr.get("earliest") if dr.get("earliest") != "null" else None,
                    latest=dr.get("latest") if dr.get("latest") != "null" else None,
                )

        # Ensure key_topics is a list
        key_topics = data.get("key_topics", [])
        if isinstance(key_topics, str):
            key_topics = [key_topics]

        return DocumentSummary(
            inferred_title=data.get("inferred_title", "Untitled Document"),
            document_type=data.get("document_type", "Other"),
            date_range=date_range,
            key_topics=key_topics[:10],  # Limit to 10 topics
            summary=data.get("summary", "No summary available."),
            page_count=page_count,
        )


__all__ = ["DocumentSummarizer"]


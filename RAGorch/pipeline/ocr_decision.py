"""OCR decision logic with cross-validation.

This module implements Stage 4 of the pipeline: OCR decision.

Decision flow:
1. If mechanical extraction < CHAR_THRESHOLD (150) -> trigger OCR immediately
2. If mechanical extraction >= CHAR_THRESHOLD -> wait for markdown, then:
   a. Compute Jaccard similarity between mechanical and markdown
   b. If similarity < SIMILARITY_THRESHOLD (0.6) -> mechanical is suspect -> trigger OCR
   c. If similarity >= SIMILARITY_THRESHOLD -> mechanical is valid -> use it

This catches cases where:
- OCR'd PDFs have garbled text layers
- Text is embedded but spans have corrupted geometry
- Text appears valid but is actually garbage
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import List, Optional

from loguru import logger

from .cross_validator import jaccard_token_similarity, get_validation_details


# Configuration constants
CHAR_THRESHOLD = 150  # Min chars before skipping OCR consideration
SIMILARITY_THRESHOLD = 0.6  # Jaccard threshold for cross-validation


@dataclass
class OCRDecision:
    """Result of OCR decision for a page."""
    page_index: int
    needs_ocr: bool
    reason: str
    mechanical_chars: int
    similarity_score: Optional[float] = None
    validation_details: Optional[dict] = None


def decide_ocr_needed(
    page_index: int,
    mechanical_text: str,
    markdown_text: Optional[str] = None,
    char_threshold: int = CHAR_THRESHOLD,
    similarity_threshold: float = SIMILARITY_THRESHOLD,
) -> OCRDecision:
    """Decide whether OCR is needed for a page.

    Args:
        page_index: Zero-based page index
        mechanical_text: Text extracted mechanically from PDF
        markdown_text: VLM-generated markdown (may be None if not yet available)
        char_threshold: Minimum chars to consider mechanical extraction valid
        similarity_threshold: Minimum Jaccard similarity to trust mechanical text

    Returns:
        OCRDecision with the decision and reasoning
    """
    mechanical_chars = len(mechanical_text.strip()) if mechanical_text else 0

    # Case 1: Not enough mechanical text -> definitely need OCR
    if mechanical_chars < char_threshold:
        logger.debug(
            "Page {}: mechanical chars {} < threshold {} -> needs OCR",
            page_index + 1, mechanical_chars, char_threshold,
        )
        return OCRDecision(
            page_index=page_index,
            needs_ocr=True,
            reason=f"insufficient_chars ({mechanical_chars} < {char_threshold})",
            mechanical_chars=mechanical_chars,
        )

    # Case 2: Have mechanical text, but no markdown yet -> can't cross-validate
    if markdown_text is None or not markdown_text.strip():
        logger.debug(
            "Page {}: have {} mechanical chars but no markdown for validation",
            page_index + 1, mechanical_chars,
        )
        # Conservative: if we can't validate, trust mechanical for now
        # Real OCR decision will happen when markdown is available
        return OCRDecision(
            page_index=page_index,
            needs_ocr=False,
            reason="no_markdown_for_validation",
            mechanical_chars=mechanical_chars,
        )

    # Case 3: Have both mechanical and markdown -> cross-validate
    similarity = jaccard_token_similarity(mechanical_text, markdown_text)
    validation_details = get_validation_details(
        mechanical_text, markdown_text, similarity_threshold,
    )

    if similarity < similarity_threshold:
        logger.info(
            "Page {}: similarity {:.2f} < threshold {:.2f} -> mechanical suspect, needs OCR",
            page_index + 1, similarity, similarity_threshold,
        )
        return OCRDecision(
            page_index=page_index,
            needs_ocr=True,
            reason=f"low_similarity ({similarity:.2f} < {similarity_threshold})",
            mechanical_chars=mechanical_chars,
            similarity_score=similarity,
            validation_details=validation_details,
        )
    else:
        logger.debug(
            "Page {}: similarity {:.2f} >= threshold {:.2f} -> mechanical valid",
            page_index + 1, similarity, similarity_threshold,
        )
        return OCRDecision(
            page_index=page_index,
            needs_ocr=False,
            reason=f"valid_mechanical (similarity {similarity:.2f})",
            mechanical_chars=mechanical_chars,
            similarity_score=similarity,
            validation_details=validation_details,
        )


def batch_decide_ocr(
    pages_data: List[dict],
    char_threshold: int = CHAR_THRESHOLD,
    similarity_threshold: float = SIMILARITY_THRESHOLD,
) -> List[OCRDecision]:
    """Decide OCR needs for multiple pages.

    Args:
        pages_data: List of dicts with keys:
            - page_index: int
            - mechanical_text: str
            - markdown_text: Optional[str]
        char_threshold: Minimum chars to consider mechanical extraction valid
        similarity_threshold: Minimum Jaccard similarity to trust mechanical text

    Returns:
        List of OCRDecision objects
    """
    decisions = []
    for page in pages_data:
        decision = decide_ocr_needed(
            page_index=page["page_index"],
            mechanical_text=page.get("mechanical_text", ""),
            markdown_text=page.get("markdown_text"),
            char_threshold=char_threshold,
            similarity_threshold=similarity_threshold,
        )
        decisions.append(decision)

    # Summary logging
    needs_ocr_count = sum(1 for d in decisions if d.needs_ocr)
    logger.info(
        "OCR decision: {} of {} pages need OCR",
        needs_ocr_count, len(decisions),
    )

    return decisions


__all__ = [
    "OCRDecision",
    "decide_ocr_needed",
    "batch_decide_ocr",
    "CHAR_THRESHOLD",
    "SIMILARITY_THRESHOLD",
]

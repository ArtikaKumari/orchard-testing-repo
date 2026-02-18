"""Text-based validation of VLM boundary decisions.

This module provides heuristics to validate and potentially override
VLM boundary detection decisions based on extracted text patterns.

The validation is conservative:
- Text can promote CONTINUATION → NEW_DOCUMENT (text found signal VLM missed)
- Text cannot demote NEW_DOCUMENT → CONTINUATION (visual is stronger for letterheads)
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from typing import List, Optional, Tuple

from loguru import logger

from ..models import BoundaryDecision, PageAsset, PageBoundaryResult


@dataclass
class TextValidationResult:
    """Result of text-based boundary validation."""
    decision: Optional[BoundaryDecision]  # None means no clear signal
    signals: List[str]
    confidence: str  # "high", "medium", "low", "none"


# Patterns that suggest a NEW_DOCUMENT (first page)
NEW_DOCUMENT_PATTERNS = [
    # Salutations
    (r"(?i)^dear\s+[a-z]", "salutation_dear"),
    (r"(?i)to whom it may concern", "salutation_general"),
    (r"(?i)^attention:\s", "attention_line"),
    
    # Document headers
    (r"(?i)^re:\s", "re_line"),
    (r"(?i)^subject:\s", "subject_line"),
    (r"(?i)^report\s", "report_header"),
    (r"(?i)discharge\s+summary", "discharge_summary"),
    (r"(?i)admission\s+note", "admission_note"),
    (r"(?i)operation\s+report", "operation_report"),
    (r"(?i)consultation\s+report", "consultation_report"),
    (r"(?i)referral\s+letter", "referral_letter"),
    (r"(?i)medical\s+certificate", "medical_certificate"),
    (r"(?i)letter\s+of\s+instruction", "letter_of_instruction"),
    
    # Internal page 1 indicators (within the document, not bundle overlay)
    (r"(?i)page\s*1\s*(of|/)\s*\d+", "page_1_of_n"),
]

# Patterns that suggest CONTINUATION (not first page)
CONTINUATION_PATTERNS = [
    # Internal pagination > 1
    (r"(?i)page\s*([2-9]|[1-9]\d+)\s*(of|/)\s*\d+", "page_n_of_total"),
    (r"(?i)\.\.\.\s*continued", "continued_marker"),
    (r"(?i)continued\s+from", "continued_from"),
]


def _extract_first_line(text: str) -> str:
    """Extract the first non-empty line of text."""
    for line in text.split("\n"):
        stripped = line.strip()
        if stripped:
            return stripped
    return ""


def _extract_header_region(text: str, chars: int = 500) -> str:
    """Extract the top portion of text (likely header area)."""
    return text[:chars] if text else ""


def _extract_footer_region(text: str, chars: int = 200) -> str:
    """Extract the bottom portion of text (likely footer area)."""
    return text[-chars:] if text else ""


def _check_mid_sentence_continuation(
    prev_text: Optional[str],
    curr_text: Optional[str],
) -> bool:
    """
    Check if current page appears to continue mid-sentence from previous page.
    
    Signals:
    - Previous page doesn't end with sentence-ending punctuation
    - Current page starts with lowercase letter
    """
    if not prev_text or not curr_text:
        return False
    
    prev_stripped = prev_text.rstrip()
    curr_stripped = curr_text.lstrip()
    
    if not prev_stripped or not curr_stripped:
        return False
    
    # Check if previous page ends mid-sentence
    prev_last_char = prev_stripped[-1]
    ends_sentence = prev_last_char in '.!?:;"'
    
    # Check if current page starts with lowercase (continuation)
    first_word_match = re.match(r"^\s*([a-zA-Z]+)", curr_stripped)
    if first_word_match:
        first_word = first_word_match.group(1)
        starts_lowercase = first_word[0].islower()
        
        # Mid-sentence if prev doesn't end sentence AND curr starts lowercase
        if not ends_sentence and starts_lowercase:
            return True
    
    return False


def _check_header_similarity(
    prev_text: Optional[str],
    curr_text: Optional[str],
    threshold: int = 100,
) -> bool:
    """
    Check if the header regions of two pages are similar.
    
    High similarity suggests same document (continuation).
    """
    if not prev_text or not curr_text:
        return False
    
    prev_header = _extract_header_region(prev_text, threshold)
    curr_header = _extract_header_region(curr_text, threshold)
    
    # Normalize whitespace for comparison
    prev_normalized = " ".join(prev_header.split())
    curr_normalized = " ".join(curr_header.split())
    
    # Check if headers are similar (simple substring or equality check)
    # This catches cases like repeated letterheads
    if len(prev_normalized) > 50 and len(curr_normalized) > 50:
        # Compare first 50 chars after normalization
        return prev_normalized[:50] == curr_normalized[:50]
    
    return False


def validate_boundary_with_text(
    page_index: int,
    current_text: Optional[str],
    prev_text: Optional[str],
) -> TextValidationResult:
    """
    Validate a boundary decision using text heuristics.
    
    Args:
        page_index: Zero-based page index
        current_text: Text of the current page
        prev_text: Text of the previous page (None for first page)
    
    Returns:
        TextValidationResult with decision and signals found
    """
    signals: List[str] = []
    
    # First page is always NEW_DOCUMENT
    if page_index == 0:
        return TextValidationResult(
            decision=BoundaryDecision.NEW_DOCUMENT,
            signals=["first_page_of_bundle"],
            confidence="high",
        )
    
    if not current_text:
        return TextValidationResult(
            decision=None,
            signals=["no_text_available"],
            confidence="none",
        )
    
    # Check for NEW_DOCUMENT patterns
    header_text = _extract_header_region(current_text)
    new_doc_score = 0
    
    for pattern, signal_name in NEW_DOCUMENT_PATTERNS:
        if re.search(pattern, header_text):
            signals.append(f"new_doc:{signal_name}")
            new_doc_score += 1
    
    # Check for CONTINUATION patterns
    continuation_score = 0
    
    for pattern, signal_name in CONTINUATION_PATTERNS:
        # Check both header and footer for pagination
        if re.search(pattern, header_text) or re.search(pattern, _extract_footer_region(current_text)):
            signals.append(f"continuation:{signal_name}")
            continuation_score += 1
    
    # Check mid-sentence continuation
    if _check_mid_sentence_continuation(prev_text, current_text):
        signals.append("continuation:mid_sentence")
        continuation_score += 2  # Strong signal
    
    # Check header similarity
    if _check_header_similarity(prev_text, current_text):
        signals.append("continuation:similar_header")
        continuation_score += 1
    
    # Determine decision based on scores
    if new_doc_score > 0 and continuation_score == 0:
        return TextValidationResult(
            decision=BoundaryDecision.NEW_DOCUMENT,
            signals=signals,
            confidence="high" if new_doc_score >= 2 else "medium",
        )
    elif continuation_score > 0 and new_doc_score == 0:
        return TextValidationResult(
            decision=BoundaryDecision.CONTINUATION,
            signals=signals,
            confidence="high" if continuation_score >= 2 else "medium",
        )
    elif new_doc_score > 0 and continuation_score > 0:
        # Mixed signals - let VLM decide
        signals.append("mixed_signals")
        return TextValidationResult(
            decision=None,
            signals=signals,
            confidence="low",
        )
    else:
        # No clear signals
        return TextValidationResult(
            decision=None,
            signals=signals if signals else ["no_clear_signals"],
            confidence="none",
        )


def validate_all_boundaries(
    pages: List[PageAsset],
    vlm_boundaries: List[PageBoundaryResult],
) -> List[PageBoundaryResult]:
    """
    Validate all VLM boundary decisions using extracted text.
    
    This is the main entry point for text-based validation.
    
    Logic:
    - VLM says NEW_DOCUMENT, text confirms → keep NEW_DOCUMENT
    - VLM says NEW_DOCUMENT, text says CONTINUATION → keep NEW_DOCUMENT (visual stronger)
    - VLM says CONTINUATION, text says NEW_DOCUMENT → OVERRIDE to NEW_DOCUMENT
    - VLM says UNCERTAIN → use text decision if clear, else CONTINUATION
    
    Args:
        pages: List of processed page assets with extracted text
        vlm_boundaries: List of VLM boundary decisions
    
    Returns:
        Updated list of PageBoundaryResult with text validation applied
    """
    if len(pages) != len(vlm_boundaries):
        logger.error(
            "Mismatch between pages ({}) and boundaries ({})",
            len(pages), len(vlm_boundaries),
        )
        return vlm_boundaries
    
    # Build page text lookup
    page_texts = {p.page_index: (p.text or p.mechanical_text or "") for p in pages}
    
    validated: List[PageBoundaryResult] = []
    override_count = 0
    
    for boundary in vlm_boundaries:
        page_idx = boundary.page_index
        current_text = page_texts.get(page_idx, "")
        prev_text = page_texts.get(page_idx - 1, "") if page_idx > 0 else None
        
        # Run text validation
        text_result = validate_boundary_with_text(page_idx, current_text, prev_text)
        
        # Determine final boundary
        vlm_decision = boundary.boundary or BoundaryDecision.UNCERTAIN
        final_decision = vlm_decision
        
        if vlm_decision == BoundaryDecision.NEW_DOCUMENT:
            # VLM says NEW_DOCUMENT - keep it (visual is authoritative for letterheads)
            final_decision = BoundaryDecision.NEW_DOCUMENT
        
        elif vlm_decision == BoundaryDecision.CONTINUATION:
            # VLM says CONTINUATION - text can override if it found strong NEW_DOCUMENT signal
            if text_result.decision == BoundaryDecision.NEW_DOCUMENT and text_result.confidence in ("high", "medium"):
                final_decision = BoundaryDecision.NEW_DOCUMENT
                override_count += 1
                logger.info(
                    "Page {}: text validation overrode CONTINUATION → NEW_DOCUMENT (signals: {})",
                    page_idx + 1, text_result.signals,
                )
        
        elif vlm_decision == BoundaryDecision.UNCERTAIN:
            # VLM uncertain - use text decision if clear, else default to CONTINUATION
            if text_result.decision is not None and text_result.confidence in ("high", "medium"):
                final_decision = text_result.decision
            else:
                final_decision = BoundaryDecision.CONTINUATION
        
        validated.append(PageBoundaryResult(
            page_index=page_idx,
            boundary=vlm_decision,
            boundary_reasoning=boundary.boundary_reasoning,
            text_validation=text_result.decision,
            validation_signals=text_result.signals,
            final_boundary=final_decision,
        ))
    
    if override_count > 0:
        logger.info("Text validation overrode {} boundary decisions", override_count)
    
    return validated


@dataclass
class SubDocumentRange:
    """Represents a range of pages belonging to a single sub-document."""
    start_page: int  # 0-indexed, inclusive
    end_page: int    # 0-indexed, inclusive
    page_count: int


def assemble_sub_documents(
    validated_boundaries: List[PageBoundaryResult],
) -> List[SubDocumentRange]:
    """
    Group pages into sub-document ranges based on validated boundary decisions.
    
    Walks through the boundaries and starts a new sub-document whenever
    final_boundary is NEW_DOCUMENT.
    
    Args:
        validated_boundaries: List of validated boundary results, ordered by page_index
    
    Returns:
        List of SubDocumentRange objects representing each sub-document
    """
    if not validated_boundaries:
        return []
    
    # Sort by page index to ensure correct order
    sorted_boundaries = sorted(validated_boundaries, key=lambda b: b.page_index)
    
    sub_docs: List[SubDocumentRange] = []
    current_start: Optional[int] = None
    
    for boundary in sorted_boundaries:
        final = boundary.final_boundary or boundary.boundary or BoundaryDecision.CONTINUATION
        
        if final == BoundaryDecision.NEW_DOCUMENT:
            # Close previous sub-document if exists
            if current_start is not None:
                end_page = boundary.page_index - 1
                sub_docs.append(SubDocumentRange(
                    start_page=current_start,
                    end_page=end_page,
                    page_count=end_page - current_start + 1,
                ))
            # Start new sub-document
            current_start = boundary.page_index
    
    # Close the final sub-document
    if current_start is not None and sorted_boundaries:
        last_page = sorted_boundaries[-1].page_index
        sub_docs.append(SubDocumentRange(
            start_page=current_start,
            end_page=last_page,
            page_count=last_page - current_start + 1,
        ))
    
    logger.info(
        "Assembled {} sub-documents from {} pages",
        len(sub_docs), len(validated_boundaries),
    )
    
    return sub_docs


__all__ = [
    "TextValidationResult",
    "SubDocumentRange",
    "validate_boundary_with_text",
    "validate_all_boundaries",
    "assemble_sub_documents",
]

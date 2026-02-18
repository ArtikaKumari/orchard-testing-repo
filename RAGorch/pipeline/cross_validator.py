"""Cross-validation for mechanical extraction vs VLM markdown.

This module provides similarity metrics to detect corrupted mechanical
text extraction. The primary use case is identifying PDFs where:
1. Text extraction produces plausible character counts but garbage content
2. Embedded text layers have corrupted span geometry
3. OCR has been run previously but text is garbled

The cross-validator compares mechanical extraction against VLM markdown
using Jaccard token similarity. If similarity is below threshold,
mechanical extraction is suspect and OCR should be triggered.
"""
from __future__ import annotations

import re
import string
from typing import Set


def tokenize(text: str) -> Set[str]:
    """Tokenize text into a set of lowercase words.

    Tokenization approach:
    - Convert to lowercase
    - Remove punctuation
    - Split on whitespace
    - Filter out empty tokens and single characters
    - Return unique tokens as a set

    Args:
        text: Input text to tokenize

    Returns:
        Set of unique lowercase word tokens
    """
    if not text:
        return set()

    # Lowercase
    text = text.lower()

    # Remove punctuation (replace with space to preserve word boundaries)
    text = text.translate(str.maketrans(string.punctuation, ' ' * len(string.punctuation)))

    # Split on whitespace and filter
    tokens = set()
    for word in text.split():
        # Skip very short tokens (likely noise)
        if len(word) >= 2:
            tokens.add(word)

    return tokens


def jaccard_token_similarity(text_a: str, text_b: str) -> float:
    """Compute Jaccard similarity between two texts based on word tokens.

    Jaccard similarity = |A ∩ B| / |A ∪ B|

    Returns a value between 0.0 (no overlap) and 1.0 (identical token sets).

    This metric is used to compare mechanical extraction against VLM markdown
    to detect corrupted text layers in PDFs.

    Args:
        text_a: First text (typically mechanical extraction)
        text_b: Second text (typically VLM markdown)

    Returns:
        Similarity score between 0.0 and 1.0
    """
    tokens_a = tokenize(text_a)
    tokens_b = tokenize(text_b)

    # Handle edge cases
    if not tokens_a and not tokens_b:
        return 1.0  # Both empty = identical
    if not tokens_a or not tokens_b:
        return 0.0  # One empty, one not = no similarity

    intersection = tokens_a & tokens_b
    union = tokens_a | tokens_b

    return len(intersection) / len(union)


def is_mechanical_valid(
    mechanical_text: str,
    markdown_text: str,
    threshold: float = 0.6,
) -> bool:
    """Check if mechanical extraction appears valid by comparing to VLM markdown.

    Args:
        mechanical_text: Text from mechanical PDF extraction
        markdown_text: Text from VLM markdown generation
        threshold: Minimum Jaccard similarity to consider mechanical text valid

    Returns:
        True if mechanical extraction appears valid, False if suspect
    """
    similarity = jaccard_token_similarity(mechanical_text, markdown_text)
    return similarity >= threshold


def get_validation_details(
    mechanical_text: str,
    markdown_text: str,
    threshold: float = 0.6,
) -> dict:
    """Get detailed validation results for debugging/logging.

    Args:
        mechanical_text: Text from mechanical PDF extraction
        markdown_text: Text from VLM markdown generation
        threshold: Minimum Jaccard similarity to consider mechanical text valid

    Returns:
        Dictionary with validation details
    """
    tokens_mech = tokenize(mechanical_text)
    tokens_md = tokenize(markdown_text)

    intersection = tokens_mech & tokens_md
    union = tokens_mech | tokens_md

    similarity = len(intersection) / len(union) if union else 1.0

    return {
        "similarity": similarity,
        "threshold": threshold,
        "is_valid": similarity >= threshold,
        "mechanical_token_count": len(tokens_mech),
        "markdown_token_count": len(tokens_md),
        "shared_token_count": len(intersection),
        "union_token_count": len(union),
        # Sample of tokens unique to each source (for debugging)
        "mechanical_only_sample": list(tokens_mech - tokens_md)[:10],
        "markdown_only_sample": list(tokens_md - tokens_mech)[:10],
    }


__all__ = [
    "tokenize",
    "jaccard_token_similarity",
    "is_mechanical_valid",
    "get_validation_details",
]

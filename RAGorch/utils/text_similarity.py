"""Utilities for comparing extracted text."""
from __future__ import annotations

import re
from typing import Iterable, Set


_TOKEN_RE = re.compile(r"[A-Za-z0-9]+")


def _tokenize(text: str) -> Set[str]:
    """Tokenize text into a normalized set of tokens."""
    if not text:
        return set()
    return {token.lower() for token in _TOKEN_RE.findall(text)}


def jaccard_token_similarity(text_a: str, text_b: str) -> float:
    """Compute Jaccard similarity for two text inputs."""
    tokens_a = _tokenize(text_a)
    tokens_b = _tokenize(text_b)
    if not tokens_a and not tokens_b:
        return 1.0
    if not tokens_a or not tokens_b:
        return 0.0
    intersection = tokens_a & tokens_b
    union = tokens_a | tokens_b
    if not union:
        return 0.0
    return len(intersection) / len(union)


__all__ = ["jaccard_token_similarity"]

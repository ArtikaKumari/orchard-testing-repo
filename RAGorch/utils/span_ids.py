"""Helpers for deterministic span ID generation."""
from __future__ import annotations

import hashlib
import uuid
from collections import defaultdict


BASE62_ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"


def _encode_base62(value: int, length: int | None = None) -> str:
    if value < 0:
        raise ValueError("base62 encoding requires non-negative integers")
    if value == 0:
        encoded = "0"
    else:
        digits: list[str] = []
        base = len(BASE62_ALPHABET)
        while value > 0:
            value, remainder = divmod(value, base)
            digits.append(BASE62_ALPHABET[remainder])
        encoded = "".join(reversed(digits))
    if length is not None:
        if len(encoded) > length:
            raise ValueError("value exceeds allotted base62 length")
        encoded = encoded.rjust(length, "0")
    return encoded


def derive_doc_prefix(document_identifier: str | None) -> str:
    """Derive a 6-char prefix from a UUID string (fallback to hash).
    
    Uses modulo to guarantee the bucket fits in 6 base62 chars (max 62^6 - 1).
    """
    max_bucket = 62**6 - 1  # 56,800,235,583

    source = document_identifier or ""
    try:
        parsed = uuid.UUID(source)
        # Use the highest 36 bits for stability regardless of variant
        bucket = parsed.int >> (128 - 36)
    except (ValueError, AttributeError):
        digest = hashlib.sha1(source.encode("utf-8"), usedforsecurity=False).digest()
        bucket = int.from_bytes(digest[:5], "big") >> 4  # 40 bits -> drop 4 bits
    # Clamp to fit 6-char base62
    bucket = bucket % (max_bucket + 1)
    return _encode_base62(bucket, length=6)


def make_span_id(doc_prefix: str, page_index: int, span_index: int) -> str:
    page_component = _encode_base62(page_index + 1, length=3)
    span_component = _encode_base62(span_index, length=4)
    return f"{doc_prefix}{page_component}{span_component}"


class SpanIdGenerator:
    """Assign deterministic span IDs per page."""

    def __init__(self, document_identifier: str | None) -> None:
        self.doc_prefix = derive_doc_prefix(document_identifier)
        self._counters: defaultdict[int, int] = defaultdict(int)

    def next_for_page(self, page_index: int) -> str:
        counter = self._counters[page_index]
        self._counters[page_index] += 1
        return make_span_id(self.doc_prefix, page_index, counter)


__all__ = [
    "SpanIdGenerator",
    "derive_doc_prefix",
    "make_span_id",
]

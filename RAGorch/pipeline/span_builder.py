"""Utilities for compiling span inventories per page."""
from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Iterable, List

from ..models import BoundingBox, SpanOrigin, SpanRecord
from ..utils.span_ids import SpanIdGenerator


ASSET_TOKEN_PREFIX = "assetType:"
ORIGIN_PRIORITY = {
    SpanOrigin.MECHANICAL: 0,
    SpanOrigin.OCR: 1,
    SpanOrigin.VLM: 2,
}


@dataclass
class SpanCandidate:
    text: str
    origin: SpanOrigin
    bbox: BoundingBox | None = None
    confidence: float | None = None
    page_only: bool = False
    source_asset_id: str | None = None


class SpanAssembler:
    def __init__(self, generator: SpanIdGenerator) -> None:
        self.generator = generator

    def build_page(self, page_index: int, candidates: Iterable[SpanCandidate]) -> List[SpanRecord]:
        enumerated = [
            (idx, candidate)
            for idx, candidate in enumerate(candidates)
            if candidate.text.strip()
        ]
        ordered = sorted(
            enumerated,
            key=lambda item: _candidate_sort_key(item[1], item[0]),
        )
        spans: List[SpanRecord] = []
        for _, candidate in ordered:
            span_id = self.generator.next_for_page(page_index)
            spans.append(
                SpanRecord(
                    span_id=span_id,
                    page=page_index + 1,
                    origin=candidate.origin,
                    text=candidate.text.strip(),
                    bbox=candidate.bbox,
                    confidence=candidate.confidence,
                    page_only=candidate.page_only or candidate.bbox is None,
                    source_asset_id=candidate.source_asset_id,
                )
            )
        return spans


def asset_type_token(asset_type: str) -> str:
    return f"{ASSET_TOKEN_PREFIX}{asset_type}"


_BLOCK_SPLITTER = re.compile(r"\n\s*\n", re.MULTILINE)


def split_vlm_content(markup: str) -> List[str]:
    text = (markup or "").strip()
    if not text:
        return []
    segments: List[str] = []
    blocks = [block.strip() for block in _BLOCK_SPLITTER.split(text) if block.strip()]
    for block in blocks:
        lines = [line.strip() for line in block.splitlines() if line.strip()]
        if not lines:
            continue
        if all(line.startswith(("- ", "* ", "+ ")) for line in lines):
            segments.extend(line[2:].strip() for line in lines if len(line) > 2)
        else:
            segments.append("\n".join(lines))
    return segments


def _candidate_sort_key(candidate: SpanCandidate, index: int) -> tuple[float, float, int, str, int]:
    if candidate.bbox:
        y_value = candidate.bbox.y
        x_value = candidate.bbox.x
    else:
        y_value = -1e9
        x_value = float("inf")
    return (
        -y_value,
        x_value,
        ORIGIN_PRIORITY.get(candidate.origin, 99),
        candidate.text,
        index,
    )


__all__ = [
    "ASSET_TOKEN_PREFIX",
    "SpanAssembler",
    "SpanCandidate",
    "asset_type_token",
    "split_vlm_content",
]

"""Tests for span ID generation and ordering."""
from __future__ import annotations

import pytest

from RAGorch.models import BoundingBox, SpanOrigin
from RAGorch.pipeline.span_builder import SpanAssembler, SpanCandidate
from RAGorch.utils.bbox import normalize_pdf_bbox
from RAGorch.utils.span_ids import SpanIdGenerator, derive_doc_prefix


def test_doc_prefix_and_span_ids_are_deterministic() -> None:
    doc_id = "123e4567-e89b-12d3-a456-426614174000"
    prefix = derive_doc_prefix(doc_id)
    assert prefix == "5LPsJa"
    generator = SpanIdGenerator(doc_id)
    first = generator.next_for_page(0)
    second = generator.next_for_page(0)
    third = generator.next_for_page(1)
    assert first == "5LPsJa0010000"
    assert second == "5LPsJa0010001"
    assert third.startswith("5LPsJa002")


def test_span_ordering_prefers_geometric_flow() -> None:
    generator = SpanIdGenerator("123e4567-e89b-12d3-a456-426614174000")
    assembler = SpanAssembler(generator)
    candidates = [
        SpanCandidate(
            text="Top left",
            origin=SpanOrigin.MECHANICAL,
            bbox=BoundingBox(x=15.0, y=720.0, width=40.0, height=12.0),
        ),
        SpanCandidate(
            text="Top right",
            origin=SpanOrigin.MECHANICAL,
            bbox=BoundingBox(x=120.0, y=720.0, width=40.0, height=12.0),
        ),
        SpanCandidate(
            text="Middle (mechanical)",
            origin=SpanOrigin.MECHANICAL,
            bbox=BoundingBox(x=20.0, y=600.0, width=50.0, height=12.0),
        ),
        SpanCandidate(
            text="Middle (ocr)",
            origin=SpanOrigin.OCR,
            bbox=BoundingBox(x=25.0, y=600.0, width=45.0, height=12.0),
        ),
        SpanCandidate(
            text="No geometry",
            origin=SpanOrigin.VLM,
            page_only=True,
            source_asset_id="assetType:markdown",
        ),
    ]
    spans = assembler.build_page(0, candidates)
    assert [span.text for span in spans] == [
        "Top left",
        "Top right",
        "Middle (mechanical)",
        "Middle (ocr)",
        "No geometry",
    ]
    assert spans[-1].page_only is True
    assert spans[-1].bbox is None


def test_bounding_boxes_are_rounded_to_two_decimals() -> None:
    bbox = normalize_pdf_bbox((10.12345, 20.6789, 50.9876, 70.4321), page_height=792.0)
    assert bbox.x == pytest.approx(10.12)
    assert bbox.y == pytest.approx(20.68)
    assert bbox.width == pytest.approx(40.86)
    assert bbox.height == pytest.approx(49.75)

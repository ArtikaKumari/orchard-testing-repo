"""Helpers for normalising bounding boxes."""
from __future__ import annotations

from typing import Iterable

from ..models import BoundingBox


def _round(value: float, ndigits: int = 2) -> float:
    return round(float(value) + 1e-9, ndigits)


def normalize_pdf_bbox(coords: Iterable[float], page_height: float) -> BoundingBox:
    x0, y0, x1, y1 = map(float, coords)
    width = max(0.0, x1 - x0)
    height = max(0.0, y1 - y0)
    return BoundingBox(
        x=_round(x0),
        y=_round(y0),
        width=_round(width),
        height=_round(height),
    )


def normalize_image_bbox(
    coords: Iterable[float],
    image_size: tuple[int, int],
    page_size: tuple[float, float],
) -> BoundingBox:
    x0, y0, x1, y1 = map(float, coords)
    img_w, img_h = image_size
    page_w, page_h = page_size
    if img_w <= 0 or img_h <= 0:
        raise ValueError("Image dimensions must be positive")
    scale_x = page_w / float(img_w)
    scale_y = page_h / float(img_h)
    pdf_x0 = x0 * scale_x
    pdf_x1 = x1 * scale_x
    pdf_y0 = y0 * scale_y
    pdf_y1 = y1 * scale_y
    return normalize_pdf_bbox((pdf_x0, pdf_y0, pdf_x1, pdf_y1), page_h)


__all__ = ["normalize_pdf_bbox", "normalize_image_bbox"]

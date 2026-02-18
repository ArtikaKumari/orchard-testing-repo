"""PaddleOCR integration for printed text extraction."""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import List, Sequence

from loguru import logger
from paddleocr import PaddleOCR
from PIL import Image

from ..config import get_settings
from ..models import BoundingBox, TextFragment
from ..utils.bbox import normalize_image_bbox


@dataclass
class OCRResult:
    text: str
    fragments: List[TextFragment]


class OCRService:
    """Wrapper that lazily initialises PaddleOCR."""

    def __init__(self, lang: str = "en") -> None:
        settings = get_settings()
        self.lang = lang
        # Disable document preprocessor to preserve original image coordinates
        self._ocr = PaddleOCR(
            lang=lang,
            use_doc_orientation_classify=False,
            use_doc_unwarping=False,
        )

    def run(
        self,
        image_path: Path,
        *,
        page_width: float | None = None,
        page_height: float | None = None,
    ) -> OCRResult:
        if not image_path.exists():
            raise FileNotFoundError(f"OCR image missing: {image_path}")

        raw = self._ocr.ocr(image_path.as_posix())
        fragments: List[TextFragment] = []
        lines: List[str] = []
        image_dimensions: tuple[int, int] | None = None
        page_size: tuple[float, float] | None = None

        if page_width and page_height:
            with Image.open(image_path) as img:
                image_dimensions = img.size
            page_size = (float(page_width), float(page_height))
            logger.info(
                "OCR scaling context: image={}x{}, page={}x{}",
                image_dimensions[0], image_dimensions[1],
                page_size[0], page_size[1],
            )

        if not raw:
            logger.debug("PaddleOCR produced no output for {}", image_path)
            return OCRResult(text="", fragments=[])

        def add_fragment(text: str, poly: Sequence[Sequence[float]] | None, confidence: float | None) -> None:
            if not text:
                return
            if poly is not None:
                # Debug: log raw polygon structure for first few fragments
                if len(fragments) < 3:
                    logger.info(
                        "OCR poly raw: len={}, first_point={}, type={}",
                        len(poly) if hasattr(poly, "__len__") else -1,
                        poly[0] if hasattr(poly, "__getitem__") and len(poly) > 0 else "N/A",
                        type(poly[0]).__name__ if hasattr(poly, "__getitem__") and len(poly) > 0 else "N/A",
                    )
                xs = [float(pt[0]) for pt in poly]
                ys = [float(pt[1]) for pt in poly]
                if len(fragments) < 3:
                    logger.info("OCR xs={}, ys={}", xs, ys)
                coords = (min(xs), min(ys), max(xs), max(ys))
                if image_dimensions and page_size:
                    bbox = normalize_image_bbox(coords, image_dimensions, page_size)
                    if len(fragments) < 3:
                        logger.info("OCR coords={} → bbox={}", coords, bbox)
                else:
                    bbox = BoundingBox(x=0.0, y=0.0, width=0.0, height=0.0)
            else:
                bbox = BoundingBox(x=0.0, y=0.0, width=0.0, height=0.0)
            fragments.append(TextFragment(text=text, bbox=bbox))
            lines.append(text)
            if confidence is not None:
                logger.debug("OCR line: '{}' (conf={:.2f}) bbox={}", text, confidence, bbox)
            else:
                logger.debug("OCR line: '{}' bbox={}", text, bbox)

        first_item = raw[0]
        if isinstance(first_item, dict):
            # New PaddleOCR dict-based response
            logger.info("PaddleOCR dict keys: {}", list(first_item.keys()))
            
            # Check for preprocessing/crop info
            preproc = first_item.get("doc_preprocessor_res")
            if preproc:
                logger.info("PaddleOCR preprocessor result: {}", preproc)
            
            # Use explicit None checks - numpy arrays don't work with `or`
            rec_texts = first_item.get("rec_texts")
            if rec_texts is None:
                rec_texts = []
            rec_scores = first_item.get("rec_scores")
            if rec_scores is None:
                rec_scores = []
            dt_polys = first_item.get("dt_polys")
            if dt_polys is None:
                dt_polys = []
            rec_polys = first_item.get("rec_polys")
            if rec_polys is None:
                rec_polys = []
            rec_boxes = first_item.get("rec_boxes")
            if rec_boxes is None:
                rec_boxes = []

            # Debug: compare all polygon/box sources (use len() for numpy arrays)
            if len(dt_polys) > 0:
                logger.info("PaddleOCR dt_polys[0]: {}", repr(dt_polys[0]))
            if len(rec_polys) > 0:
                logger.info("PaddleOCR rec_polys[0]: {}", repr(rec_polys[0]))
            if len(rec_boxes) > 0:
                logger.info("PaddleOCR rec_boxes[0]: {}", repr(rec_boxes[0]))
            if len(rec_texts) > 0:
                logger.info("PaddleOCR text[0]: '{}'", rec_texts[0])

            # Use dt_polys (detection polygons) for bounding boxes
            polys_to_use = dt_polys if len(dt_polys) > 0 else rec_polys

            for idx, text in enumerate(rec_texts):
                score = rec_scores[idx] if idx < len(rec_scores) else None
                poly = polys_to_use[idx] if idx < len(polys_to_use) else None
                add_fragment(text, poly, score if score is not None else None)
        else:
            # Legacy tuple-based response
            for entry in raw:
                if not isinstance(entry, list):
                    continue
                for line in entry:
                    if not isinstance(line, (list, tuple)) or len(line) < 2:
                        continue
                    points = line[0]
                    payload = line[1]
                    text = None
                    confidence = None
                    if isinstance(payload, (list, tuple)):
                        if payload:
                            text = payload[0]
                        if len(payload) > 1:
                            confidence = payload[1]
                    elif isinstance(payload, dict):
                        text = payload.get("text")
                        confidence = payload.get("score")
                    add_fragment(text or "", points, confidence)

        combined = "\n".join(lines)
        return OCRResult(text=combined, fragments=fragments)


__all__ = ["OCRService", "OCRResult"]

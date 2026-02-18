"""MuPDF-powered text extraction utilities."""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import List, Tuple

import fitz  # PyMuPDF
from loguru import logger

from ..config import get_settings
from ..models import TextFragment
from ..utils.bbox import normalize_pdf_bbox


@dataclass
class ExtractedPage:
    page_index: int
    characters: int
    text_fragments: List[TextFragment]
    raw_text: str
    raster_path: Path | None = None
    width: float = 0.0
    height: float = 0.0


class PDFExtractor:
    """Handle low-level PDF page extraction using PyMuPDF."""

    def __init__(self, pdf_path: Path, job_dir: Path) -> None:
        self.pdf_path = pdf_path
        self.job_dir = job_dir
        self.settings = get_settings()
        self.document = fitz.open(pdf_path)

    def __enter__(self) -> "PDFExtractor":
        return self

    def __exit__(self, exc_type, exc_val, exc_tb) -> None:  # noqa: D401 - context manager contract
        self.document.close()

    def extract_page(self, page_index: int) -> ExtractedPage:
        """Extract text fragments and rasterise page."""

        page = self.document[page_index]
        text_page = page.get_textpage()
        json_repr = text_page.extractDICT()

        fragments: List[TextFragment] = []
        buffer: List[str] = []
        page_width = float(page.rect.width)
        page_height = float(page.rect.height)

        for block in json_repr.get("blocks", []):
            if block.get("type") != 0:
                continue
            for line in block.get("lines", []):
                for span in line.get("spans", []):
                    text = span.get("text", "").strip()
                    if not text:
                        continue
                    bbox = normalize_pdf_bbox(span["bbox"], page_height)
                    fragments.append(TextFragment(text=text, bbox=bbox))
                    buffer.append(text)

        raw_text = "\n".join(buffer).strip()
        char_count = len(raw_text)

        raster_path = self._render_raster(page, page_index)

        logger.debug(
            "Page %d extracted: chars=%d fragments=%d raster=%s",
            page_index + 1,
            char_count,
            len(fragments),
            raster_path,
        )

        return ExtractedPage(
            page_index=page_index,
            characters=char_count,
            text_fragments=fragments,
            raw_text=raw_text,
            raster_path=raster_path,
            width=page_width,
            height=page_height,
        )

    def ensure_raster(self, page_index: int) -> Path:
        """Create (or return cached) 100 DPI raster for the page."""

        raster_dir = self.job_dir / "raster"
        raster_dir.mkdir(parents=True, exist_ok=True)
        raster_path = raster_dir / f"page-{page_index+1:04d}.png"
        if raster_path.exists():
            return raster_path

        page = self.document[page_index]
        return self._render_raster(page, page_index)

    # ------------------------------------------------------------------
    # Internal helpers
    # ------------------------------------------------------------------

    def _render_raster(self, page: fitz.Page, page_index: int) -> Path:
        """Render a 100 DPI raster suitable for OCR and VLM processing."""

        output_dir = self.job_dir / "raster"
        output_dir.mkdir(parents=True, exist_ok=True)

        dpi = 100
        pixmap = page.get_pixmap(dpi=dpi, alpha=False)
        raster_path = output_dir / f"page-{page_index+1:04d}.png"
        pixmap.save(raster_path.as_posix())

        return raster_path


__all__ = ["PDFExtractor", "ExtractedPage"]

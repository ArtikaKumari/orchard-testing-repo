"""Office document conversion stub.

This module provides a stub interface for converting office documents
(docx, xlsx, pptx, etc.) to PDF for processing by the pipeline.

Current Status: STUB ONLY
The actual conversion requires LibreOffice headless to be installed.
This stub raises NotImplementedError for non-PDF inputs.

To implement full conversion:
1. Install LibreOffice headless: `apt-get install libreoffice-core`
2. Use subprocess to call: `libreoffice --headless --convert-to pdf <input>`
3. Capture output PDF path and return

Supported formats (when implemented):
- .docx, .doc (Word documents)
- .xlsx, .xls (Excel spreadsheets)
- .pptx, .ppt (PowerPoint presentations)
- .odt, .ods, .odp (LibreOffice formats)
- .rtf (Rich Text Format)
"""
from __future__ import annotations

from pathlib import Path
from typing import Optional


class ConversionError(Exception):
    """Raised when document conversion fails."""
    pass


class UnsupportedFormatError(Exception):
    """Raised when input format is not supported."""
    pass


SUPPORTED_EXTENSIONS = {
    ".pdf",  # Already PDF, no conversion needed
    ".docx", ".doc",  # Word
    ".xlsx", ".xls",  # Excel
    ".pptx", ".ppt",  # PowerPoint
    ".odt", ".ods", ".odp",  # LibreOffice
    ".rtf",  # Rich Text
}

IMAGE_EXTENSIONS = {
    ".png", ".jpg", ".jpeg", ".tiff", ".tif", ".bmp", ".webp", ".gif",
}


def is_pdf(file_path: Path) -> bool:
    """Check if file is a PDF."""
    return file_path.suffix.lower() == ".pdf"


def is_image(file_path: Path) -> bool:
    """Check if file is an image."""
    return file_path.suffix.lower() in IMAGE_EXTENSIONS


def is_supported(file_path: Path) -> bool:
    """Check if file format is supported for processing."""
    ext = file_path.suffix.lower()
    return ext in SUPPORTED_EXTENSIONS or ext in IMAGE_EXTENSIONS


def get_format_type(file_path: Path) -> str:
    """Determine the format type of a file.

    Returns:
        "pdf" - PDF document
        "image" - Raster image
        "office" - Office document (needs conversion)
        "unsupported" - Unknown format
    """
    ext = file_path.suffix.lower()

    if ext == ".pdf":
        return "pdf"
    if ext in IMAGE_EXTENSIONS:
        return "image"
    if ext in SUPPORTED_EXTENSIONS:
        return "office"
    return "unsupported"


def convert_to_pdf(
    input_path: Path,
    output_dir: Optional[Path] = None,
) -> Path:
    """Convert a document to PDF format.

    Args:
        input_path: Path to the input document
        output_dir: Directory for output PDF (default: same as input)

    Returns:
        Path to the converted PDF

    Raises:
        FileNotFoundError: If input file doesn't exist
        UnsupportedFormatError: If format is not supported
        NotImplementedError: If conversion is not yet implemented
    """
    if not input_path.exists():
        raise FileNotFoundError(f"Input file not found: {input_path}")

    ext = input_path.suffix.lower()

    if ext == ".pdf":
        # Already a PDF, return as-is
        return input_path

    if ext in IMAGE_EXTENSIONS:
        raise UnsupportedFormatError(
            f"Image files ({ext}) should be processed directly, not converted to PDF. "
            "Use the image processing path instead."
        )

    if ext not in SUPPORTED_EXTENSIONS:
        raise UnsupportedFormatError(
            f"Unsupported file format: {ext}. "
            f"Supported formats: {', '.join(sorted(SUPPORTED_EXTENSIONS))}"
        )

    # Office document conversion is not yet implemented
    raise NotImplementedError(
        f"Office document conversion ({ext} -> PDF) is not yet implemented. "
        "To enable conversion, install LibreOffice headless and implement "
        "the conversion logic using: "
        "`libreoffice --headless --convert-to pdf --outdir <output_dir> <input_path>`"
    )


__all__ = [
    "ConversionError",
    "UnsupportedFormatError",
    "SUPPORTED_EXTENSIONS",
    "IMAGE_EXTENSIONS",
    "is_pdf",
    "is_image",
    "is_supported",
    "get_format_type",
    "convert_to_pdf",
]

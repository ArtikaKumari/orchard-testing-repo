#!/usr/bin/env python3
"""Calibrate similarity threshold using test PDFs.

This script extracts mechanical text from "good" PDFs and compares
against VLM markdown to determine appropriate threshold for cross-validation.

Usage:
    python -m RAGorch.scripts.calibrate_threshold
"""
from __future__ import annotations

import asyncio
import tempfile
from pathlib import Path

from loguru import logger

from RAGorch.pipeline.extractor import PDFExtractor
from RAGorch.pipeline.cross_validator import jaccard_token_similarity, get_validation_details


# Test PDFs with known good embedded text
TEST_PDF_DIR = Path("test pdfs/Nice pdfs with good embedded text")


def extract_mechanical_text(pdf_path: Path) -> str:
    """Extract mechanical text from a PDF."""
    with tempfile.TemporaryDirectory() as tmp_dir:
        job_dir = Path(tmp_dir)
        with PDFExtractor(pdf_path, job_dir) as extractor:
            # Extract first page only (these are single-page test PDFs)
            extracted = extractor.extract_page(0)
            return extracted.raw_text


async def get_vlm_markdown(pdf_path: Path) -> str:
    """Get VLM markdown for a PDF page.

    This is a placeholder - in production this would call the actual VLM.
    For calibration, we'll simulate by using the mechanical text with minor variations.
    """
    # For now, we'll just return a message indicating this needs real VLM output
    return ""


def run_calibration():
    """Run threshold calibration on test PDFs."""
    if not TEST_PDF_DIR.exists():
        logger.error(f"Test PDF directory not found: {TEST_PDF_DIR}")
        return

    pdf_files = list(TEST_PDF_DIR.glob("*.pdf"))
    if not pdf_files:
        logger.error("No PDF files found in test directory")
        return

    logger.info(f"Found {len(pdf_files)} test PDFs for calibration")

    results = []
    for pdf_path in pdf_files:
        logger.info(f"Processing: {pdf_path.name}")
        try:
            mechanical_text = extract_mechanical_text(pdf_path)
            char_count = len(mechanical_text)
            word_count = len(mechanical_text.split())

            results.append({
                "file": pdf_path.name,
                "char_count": char_count,
                "word_count": word_count,
                "mechanical_preview": mechanical_text[:200] + "..." if len(mechanical_text) > 200 else mechanical_text,
            })

            logger.info(f"  Chars: {char_count}, Words: {word_count}")

        except Exception as e:
            logger.error(f"  Failed: {e}")

    # Print summary
    print("\n" + "="*80)
    print("CALIBRATION RESULTS")
    print("="*80)

    for r in results:
        print(f"\n{r['file']}:")
        print(f"  Characters: {r['char_count']}")
        print(f"  Words: {r['word_count']}")
        print(f"  Preview: {r['mechanical_preview'][:100]}...")

    print("\n" + "="*80)
    print("THRESHOLD RECOMMENDATION")
    print("="*80)
    print("""
For "Nice pdfs with good embedded text", we expect:
- High character counts (>150)
- Clean, readable text extraction

The Jaccard threshold should be set such that:
- Valid mechanical extraction (matching VLM markdown) scores > threshold
- Garbled/corrupted extraction scores < threshold

Recommended starting threshold: 0.6

This means at least 60% of word tokens should overlap between
mechanical extraction and VLM markdown for the mechanical to be
considered valid.

To properly calibrate, we need actual VLM markdown output to compare.
Run this script again after implementing VLM markdown extraction.
""")


if __name__ == "__main__":
    run_calibration()

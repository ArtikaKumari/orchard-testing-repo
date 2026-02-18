#!/usr/bin/env python3
"""OCR Evaluation Harness.

Compares PaddleOCR and VLM OCR on test PDFs to evaluate:
1. Text extraction quality (character count, word count)
2. Bounding box accuracy (IoU with ground truth if available)
3. Processing time
4. Model reliability (success rate, errors)

Usage:
    python -m RAGorch.scripts.evaluate_ocr
    python -m RAGorch.scripts.evaluate_ocr --pdf-dir "test pdfs/Printed pages needing OCR"
    python -m RAGorch.scripts.evaluate_ocr --output-dir results/ocr_eval
"""
from __future__ import annotations

import argparse
import asyncio
import json
import sys
import tempfile
import time
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Dict, List, Optional, Tuple

# Add project root to path
PROJECT_ROOT = Path(__file__).parent.parent.parent
sys.path.insert(0, str(PROJECT_ROOT))

from loguru import logger

from RAGorch.models import BoundingBox, TextFragment


@dataclass
class OCREvalResult:
    """Result of OCR evaluation for a single page."""
    pdf_path: str
    page_index: int
    backend: str
    model_used: Optional[str]
    success: bool
    error: Optional[str] = None
    text_length: int = 0
    word_count: int = 0
    fragment_count: int = 0
    processing_time_ms: float = 0.0
    sample_text: str = ""  # First 200 chars
    fragments: List[Dict] = field(default_factory=list)


@dataclass
class OCREvalSummary:
    """Summary of OCR evaluation across all pages."""
    total_pages: int = 0
    paddle_success: int = 0
    vlm_success: int = 0
    paddle_avg_chars: float = 0.0
    vlm_avg_chars: float = 0.0
    paddle_avg_time_ms: float = 0.0
    vlm_avg_time_ms: float = 0.0
    paddle_avg_fragments: float = 0.0
    vlm_avg_fragments: float = 0.0


def pdf_to_image(pdf_path: Path, output_dir: Path, dpi: int = 200) -> List[Tuple[Path, float, float]]:
    """Convert PDF pages to images and return paths with dimensions."""
    import fitz  # PyMuPDF

    doc = fitz.open(pdf_path)
    results = []

    for page_idx, page in enumerate(doc):
        # Get page dimensions in PDF points
        rect = page.rect
        page_width = rect.width
        page_height = rect.height

        # Render at specified DPI
        zoom = dpi / 72.0
        mat = fitz.Matrix(zoom, zoom)
        pix = page.get_pixmap(matrix=mat)

        # Save as PNG
        image_path = output_dir / f"{pdf_path.stem}_page_{page_idx}.png"
        pix.save(str(image_path))

        results.append((image_path, page_width, page_height))

    doc.close()
    return results


async def run_paddle_ocr(
    image_path: Path,
    page_width: float,
    page_height: float,
) -> OCREvalResult:
    """Run PaddleOCR on an image."""
    try:
        from RAGorch.pipeline.ocr_service import PaddleOCRBackend
        backend = PaddleOCRBackend()
    except ImportError as e:
        return OCREvalResult(
            pdf_path=str(image_path),
            page_index=0,
            backend="paddle",
            model_used=None,
            success=False,
            error=f"PaddleOCR not installed: {e}",
        )

    start = time.perf_counter()

    try:
        result = await backend.run_async(
            image_path=image_path,
            page_width=page_width,
            page_height=page_height,
        )
        elapsed_ms = (time.perf_counter() - start) * 1000

        return OCREvalResult(
            pdf_path=str(image_path),
            page_index=0,
            backend="paddle",
            model_used="PaddleOCR",
            success=True,
            text_length=len(result.text),
            word_count=len(result.text.split()),
            fragment_count=len(result.fragments),
            processing_time_ms=elapsed_ms,
            sample_text=result.text[:200] if result.text else "",
            fragments=[
                {
                    "text": f.text[:50],
                    "bbox": asdict(f.bbox) if f.bbox else None,
                }
                for f in result.fragments[:10]  # First 10 fragments
            ],
        )
    except Exception as e:
        elapsed_ms = (time.perf_counter() - start) * 1000
        return OCREvalResult(
            pdf_path=str(image_path),
            page_index=0,
            backend="paddle",
            model_used="PaddleOCR",
            success=False,
            error=str(e),
            processing_time_ms=elapsed_ms,
        )


async def run_vlm_ocr(
    image_path: Path,
    page_width: float,
    page_height: float,
) -> OCREvalResult:
    """Run VLM OCR on an image."""
    try:
        from RAGorch.pipeline.vlm_ocr import VLMOCRService
        service = VLMOCRService()
    except ImportError as e:
        return OCREvalResult(
            pdf_path=str(image_path),
            page_index=0,
            backend="vlm",
            model_used=None,
            success=False,
            error=f"VLM OCR dependencies not available: {e}",
        )

    start = time.perf_counter()

    try:
        result = await service.run(
            image_path=image_path,
            page_width=page_width,
            page_height=page_height,
        )
        elapsed_ms = (time.perf_counter() - start) * 1000

        # Debug: log raw response
        if result.raw_response and not result.text:
            logger.warning("VLM OCR raw response (no text extracted): {}", result.raw_response[:500])

        def bbox_to_dict(bbox):
            if bbox is None:
                return None
            if hasattr(bbox, "__dataclass_fields__"):
                return asdict(bbox)
            return {"x": bbox.x, "y": bbox.y, "width": bbox.width, "height": bbox.height}

        return OCREvalResult(
            pdf_path=str(image_path),
            page_index=0,
            backend="vlm",
            model_used=result.model_used,
            success=bool(result.text),
            text_length=len(result.text),
            word_count=len(result.text.split()) if result.text else 0,
            fragment_count=len(result.fragments),
            processing_time_ms=elapsed_ms,
            sample_text=result.text[:200] if result.text else "",
            fragments=[
                {
                    "text": f.text[:50],
                    "bbox": bbox_to_dict(f.bbox),
                }
                for f in result.fragments[:10]
            ],
        )
    except Exception as e:
        elapsed_ms = (time.perf_counter() - start) * 1000
        return OCREvalResult(
            pdf_path=str(image_path),
            page_index=0,
            backend="vlm",
            model_used=None,
            success=False,
            error=str(e),
            processing_time_ms=elapsed_ms,
        )


def compute_bbox_iou(box1: BoundingBox, box2: BoundingBox) -> float:
    """Compute Intersection over Union for two bounding boxes."""
    # Convert to x1, y1, x2, y2
    x1_1, y1_1 = box1.x, box1.y
    x2_1, y2_1 = box1.x + box1.width, box1.y + box1.height

    x1_2, y1_2 = box2.x, box2.y
    x2_2, y2_2 = box2.x + box2.width, box2.y + box2.height

    # Intersection
    xi1 = max(x1_1, x1_2)
    yi1 = max(y1_1, y1_2)
    xi2 = min(x2_1, x2_2)
    yi2 = min(y2_1, y2_2)

    if xi2 <= xi1 or yi2 <= yi1:
        return 0.0

    intersection = (xi2 - xi1) * (yi2 - yi1)

    # Union
    area1 = box1.width * box1.height
    area2 = box2.width * box2.height
    union = area1 + area2 - intersection

    if union <= 0:
        return 0.0

    return intersection / union


def print_comparison(paddle_result: OCREvalResult, vlm_result: OCREvalResult) -> None:
    """Print side-by-side comparison of OCR results."""
    print("\n" + "=" * 80)
    print(f"File: {Path(paddle_result.pdf_path).name}")
    print("=" * 80)

    print(f"\n{'Metric':<25} {'PaddleOCR':<25} {'VLM OCR':<25}")
    print("-" * 75)

    print(f"{'Success':<25} {str(paddle_result.success):<25} {str(vlm_result.success):<25}")
    print(f"{'Model':<25} {paddle_result.model_used or 'N/A':<25} {vlm_result.model_used or 'N/A':<25}")
    print(f"{'Characters':<25} {paddle_result.text_length:<25} {vlm_result.text_length:<25}")
    print(f"{'Words':<25} {paddle_result.word_count:<25} {vlm_result.word_count:<25}")
    print(f"{'Fragments':<25} {paddle_result.fragment_count:<25} {vlm_result.fragment_count:<25}")
    print(f"{'Time (ms)':<25} {paddle_result.processing_time_ms:.1f}{'':20} {vlm_result.processing_time_ms:.1f}")

    if paddle_result.error:
        print(f"\nPaddleOCR Error: {paddle_result.error}")
    if vlm_result.error:
        print(f"\nVLM OCR Error: {vlm_result.error}")

    print("\n--- Sample Text (PaddleOCR) ---")
    print(paddle_result.sample_text[:300] if paddle_result.sample_text else "(no text)")

    print("\n--- Sample Text (VLM OCR) ---")
    print(vlm_result.sample_text[:300] if vlm_result.sample_text else "(no text)")

    # Show first few fragments with bboxes
    if paddle_result.fragments:
        print("\n--- PaddleOCR Fragments (first 3) ---")
        for frag in paddle_result.fragments[:3]:
            bbox = frag.get("bbox", {})
            print(f"  '{frag['text']}' @ ({bbox.get('x', 0):.1f}, {bbox.get('y', 0):.1f})")

    if vlm_result.fragments:
        print("\n--- VLM OCR Fragments (first 3) ---")
        for frag in vlm_result.fragments[:3]:
            bbox = frag.get("bbox", {})
            print(f"  '{frag['text']}' @ ({bbox.get('x', 0):.1f}, {bbox.get('y', 0):.1f})")


def compute_summary(results: List[Tuple[OCREvalResult, OCREvalResult]]) -> OCREvalSummary:
    """Compute summary statistics from evaluation results."""
    summary = OCREvalSummary(total_pages=len(results))

    paddle_chars = []
    vlm_chars = []
    paddle_times = []
    vlm_times = []
    paddle_frags = []
    vlm_frags = []

    for paddle, vlm in results:
        if paddle.success:
            summary.paddle_success += 1
            paddle_chars.append(paddle.text_length)
            paddle_times.append(paddle.processing_time_ms)
            paddle_frags.append(paddle.fragment_count)

        if vlm.success:
            summary.vlm_success += 1
            vlm_chars.append(vlm.text_length)
            vlm_times.append(vlm.processing_time_ms)
            vlm_frags.append(vlm.fragment_count)

    if paddle_chars:
        summary.paddle_avg_chars = sum(paddle_chars) / len(paddle_chars)
        summary.paddle_avg_time_ms = sum(paddle_times) / len(paddle_times)
        summary.paddle_avg_fragments = sum(paddle_frags) / len(paddle_frags)

    if vlm_chars:
        summary.vlm_avg_chars = sum(vlm_chars) / len(vlm_chars)
        summary.vlm_avg_time_ms = sum(vlm_times) / len(vlm_times)
        summary.vlm_avg_fragments = sum(vlm_frags) / len(vlm_frags)

    return summary


def print_summary(summary: OCREvalSummary) -> None:
    """Print evaluation summary."""
    print("\n" + "=" * 80)
    print("EVALUATION SUMMARY")
    print("=" * 80)

    print(f"\nTotal pages evaluated: {summary.total_pages}")
    print(f"\n{'Metric':<30} {'PaddleOCR':<20} {'VLM OCR':<20}")
    print("-" * 70)
    print(f"{'Success rate':<30} {summary.paddle_success}/{summary.total_pages} ({100*summary.paddle_success/summary.total_pages:.0f}%){'':5} {summary.vlm_success}/{summary.total_pages} ({100*summary.vlm_success/summary.total_pages:.0f}%)")
    print(f"{'Avg characters':<30} {summary.paddle_avg_chars:.0f}{'':17} {summary.vlm_avg_chars:.0f}")
    print(f"{'Avg fragments':<30} {summary.paddle_avg_fragments:.1f}{'':17} {summary.vlm_avg_fragments:.1f}")
    print(f"{'Avg time (ms)':<30} {summary.paddle_avg_time_ms:.0f}{'':17} {summary.vlm_avg_time_ms:.0f}")


async def evaluate_pdf(
    pdf_path: Path,
    temp_dir: Path,
) -> List[Tuple[OCREvalResult, OCREvalResult]]:
    """Evaluate both OCR backends on all pages of a PDF."""
    results = []

    # Convert PDF to images
    logger.info("Converting PDF to images: {}", pdf_path.name)
    try:
        pages = pdf_to_image(pdf_path, temp_dir)
    except Exception as e:
        logger.error("Failed to convert PDF: {}", e)
        return results

    for image_path, page_width, page_height in pages:
        logger.info("Processing: {} ({}x{})", image_path.name, page_width, page_height)

        # Run both OCR backends
        paddle_result = await run_paddle_ocr(image_path, page_width, page_height)
        vlm_result = await run_vlm_ocr(image_path, page_width, page_height)

        # Update PDF path in results
        paddle_result.pdf_path = str(pdf_path)
        vlm_result.pdf_path = str(pdf_path)

        results.append((paddle_result, vlm_result))

        # Print comparison
        print_comparison(paddle_result, vlm_result)

    return results


async def main():
    parser = argparse.ArgumentParser(description="OCR Evaluation Harness")
    parser.add_argument(
        "--pdf-dir",
        type=str,
        default="test pdfs/Printed pages needing OCR",
        help="Directory containing test PDFs",
    )
    parser.add_argument(
        "--output-dir",
        type=str,
        default=None,
        help="Directory to save evaluation results (JSON)",
    )
    parser.add_argument(
        "--single",
        type=str,
        default=None,
        help="Evaluate a single PDF file",
    )
    args = parser.parse_args()

    # Configure logging
    logger.remove()
    logger.add(sys.stderr, level="INFO")

    # Find PDFs
    if args.single:
        pdf_files = [Path(args.single)]
    else:
        pdf_dir = PROJECT_ROOT / args.pdf_dir
        if not pdf_dir.exists():
            logger.error("PDF directory not found: {}", pdf_dir)
            sys.exit(1)
        pdf_files = sorted(pdf_dir.glob("*.pdf"))

    if not pdf_files:
        logger.error("No PDF files found")
        sys.exit(1)

    logger.info("Found {} PDF files to evaluate", len(pdf_files))

    all_results: List[Tuple[OCREvalResult, OCREvalResult]] = []

    with tempfile.TemporaryDirectory() as temp_dir:
        temp_path = Path(temp_dir)

        for pdf_path in pdf_files:
            results = await evaluate_pdf(pdf_path, temp_path)
            all_results.extend(results)

    # Compute and print summary
    if all_results:
        summary = compute_summary(all_results)
        print_summary(summary)

        # Save results if output directory specified
        if args.output_dir:
            output_dir = Path(args.output_dir)
            output_dir.mkdir(parents=True, exist_ok=True)

            results_file = output_dir / "ocr_evaluation.json"
            with open(results_file, "w") as f:
                json.dump(
                    {
                        "summary": asdict(summary),
                        "results": [
                            {
                                "paddle": asdict(p),
                                "vlm": asdict(v),
                            }
                            for p, v in all_results
                        ],
                    },
                    f,
                    indent=2,
                )
            logger.info("Results saved to {}", results_file)


if __name__ == "__main__":
    asyncio.run(main())

"""VLM-based OCR with bounding box output.

This module provides OCR capabilities using Vision Language Models (VLMs)
as an alternative to traditional OCR (PaddleOCR). Each VLM has different
response formats that are normalized to match the existing TextFragment/BoundingBox
format used throughout RAGorch.

Supported models:
- Qwen3-VL (primary): Best documented bbox support, [x1,y1,x2,y2] format
- Gemini 3 Flash (secondary): Object detection approach, [y_min,x_min,y_max,x_max] format
- Llama 4 Maverick (fallback): Limited bbox support, best for text-only extraction
"""
from __future__ import annotations

import asyncio
import json
import re
from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Tuple

from loguru import logger

from ..models import BoundingBox, TextFragment

PRIMARY_RETRY_DELAY_SECONDS = 15


@dataclass
class VLMOCRResult:
    """Result from VLM OCR processing."""
    text: str
    fragments: List[TextFragment]
    model_used: str
    raw_response: Optional[str] = None


# --- Prompt Templates ---

QWEN_OCR_PROMPT = """Detect all text in this image. Return a JSON array where each object includes the full text content and its geometry. Preserve the same text grouping you detect (do not split into smaller units).

Each object must include:
- text: the detected text (the actual content, not a placeholder)
- bbox_2d: bounding box as [x1, y1, x2, y2] in range [0, 1000]

Output example:
[
  {"text": "Example heading", "bbox_2d": [123, 45, 456, 78]},
  {"text": "Example paragraph line", "bbox_2d": [120, 90, 900, 130]}
]

Return only the JSON array, no other text."""

GEMINI_OCR_PROMPT = """Detect all text in this image. Return a JSON array where each object has:
- "text": the detected text
- "box_2d": bounding box as [y_min, x_min, y_max, x_max] in range [0, 1000]

Return only the JSON array, no other text."""

LLAMA_OCR_PROMPT = """Extract all text from this image with locations. For each text region provide:
- "text": the extracted text
- "bbox": approximate bounding box as [x1, y1, x2, y2] normalized 0-1000

Output as JSON array only, no other text."""


# --- Response Parsers ---

def _extract_json_from_response(response: str) -> Optional[Any]:
    """Extract JSON from a model response that may contain markdown or extra text."""
    # Try direct parse first
    try:
        return json.loads(response.strip())
    except json.JSONDecodeError:
        pass

    # Try to find JSON array in response
    # Look for [...] pattern
    array_match = re.search(r'\[[\s\S]*\]', response)
    if array_match:
        try:
            return json.loads(array_match.group())
        except json.JSONDecodeError:
            pass

    # Try to find JSON object in response
    # Look for {...} pattern
    obj_match = re.search(r'\{[\s\S]*\}', response)
    if obj_match:
        try:
            return json.loads(obj_match.group())
        except json.JSONDecodeError:
            pass

    # Try markdown code block
    code_block_match = re.search(r'```(?:json)?\s*([\s\S]*?)\s*```', response)
    if code_block_match:
        try:
            return json.loads(code_block_match.group(1))
        except json.JSONDecodeError:
            pass

    return None


def _normalized_bbox_to_page_coords(
    bbox_normalized: Tuple[float, float, float, float],
    page_width: float,
    page_height: float,
) -> BoundingBox:
    """Convert normalized [x1, y1, x2, y2] (0-1000) to BoundingBox in page coordinates."""
    x1, y1, x2, y2 = bbox_normalized

    # Scale from 0-1000 to page dimensions
    x1_page = (x1 / 1000) * page_width
    y1_page = (y1 / 1000) * page_height
    x2_page = (x2 / 1000) * page_width
    y2_page = (y2 / 1000) * page_height

    # Convert from corner coordinates to x, y, width, height (rounded for stability)
    return BoundingBox(
        x=round(x1_page, 1),
        y=round(y1_page, 1),
        width=round(max(0, x2_page - x1_page), 1),
        height=round(max(0, y2_page - y1_page), 1),
    )


def parse_qwen_ocr_response(
    response: str,
    page_width: float,
    page_height: float,
) -> List[TextFragment]:
    """Parse Qwen VLM OCR response into TextFragments.

    Qwen returns JSON with bbox_2d in [x1, y1, x2, y2] format, normalized 0-1000.

    Expected formats:
    1. Array of objects: [{"text": "...", "bbox_2d": [x1,y1,x2,y2]}, ...]
    2. Object with items: {"items": [{"text": "...", "bbox_2d": [...]}, ...]}
    3. Object with text_content: {"text_content": "...", "bbox_2d": [...]}
    """
    fragments: List[TextFragment] = []

    data = _extract_json_from_response(response)
    if data is None:
        logger.warning("Failed to parse Qwen OCR response as JSON")
        return fragments

    items: List[Dict[str, Any]] = []

    if isinstance(data, list):
        items = data
    elif isinstance(data, dict):
        if "items" in data:
            items = data["items"]
        elif "text" in data or "text_content" in data:
            items = [data]
        elif "words_info" in data:
            # Qwen-VL-OCR API format
            items = data["words_info"]

    for item in items:
        if not isinstance(item, dict):
            continue

        # Get text - try different field names
        text = item.get("text") or item.get("text_content") or item.get("line") or ""
        if not text.strip():
            continue

        # Get bbox - try different field names
        bbox_raw = item.get("bbox_2d") or item.get("bbox") or item.get("location")

        if bbox_raw and len(bbox_raw) >= 4:
            # Handle 4-point polygon format [x1,y1,x2,y2,x3,y3,x4,y4]
            if len(bbox_raw) == 8:
                # Take min/max of all points
                xs = [bbox_raw[i] for i in range(0, 8, 2)]
                ys = [bbox_raw[i] for i in range(1, 8, 2)]
                x1, y1, x2, y2 = min(xs), min(ys), max(xs), max(ys)
            else:
                x1, y1, x2, y2 = bbox_raw[0], bbox_raw[1], bbox_raw[2], bbox_raw[3]

            bbox = _normalized_bbox_to_page_coords(
                (float(x1), float(y1), float(x2), float(y2)),
                page_width,
                page_height,
            )
        else:
            # No bbox - use empty
            bbox = BoundingBox(x=0, y=0, width=0, height=0)

        fragments.append(TextFragment(text=text.strip(), bbox=bbox))

    return fragments


def parse_gemini_ocr_response(
    response: str,
    page_width: float,
    page_height: float,
) -> List[TextFragment]:
    """Parse Gemini VLM OCR response into TextFragments.

    Gemini returns box_2d in [y_min, x_min, y_max, x_max] format (y-first!), normalized 0-1000.

    Expected format: [{"text": "...", "box_2d": [y_min, x_min, y_max, x_max]}, ...]
    """
    fragments: List[TextFragment] = []

    data = _extract_json_from_response(response)
    if data is None:
        logger.warning("Failed to parse Gemini OCR response as JSON")
        return fragments

    items = data if isinstance(data, list) else [data]

    for item in items:
        if not isinstance(item, dict):
            continue

        text = item.get("text") or item.get("label") or ""
        if not text.strip():
            continue

        box_2d = item.get("box_2d") or item.get("bbox")

        if box_2d and len(box_2d) >= 4:
            # Gemini format: [y_min, x_min, y_max, x_max]
            y_min, x_min, y_max, x_max = box_2d[0], box_2d[1], box_2d[2], box_2d[3]

            # Convert to [x1, y1, x2, y2] format
            bbox = _normalized_bbox_to_page_coords(
                (float(x_min), float(y_min), float(x_max), float(y_max)),
                page_width,
                page_height,
            )
        else:
            bbox = BoundingBox(x=0, y=0, width=0, height=0)

        fragments.append(TextFragment(text=text.strip(), bbox=bbox))

    return fragments


def parse_llama_ocr_response(
    response: str,
    page_width: float,
    page_height: float,
) -> List[TextFragment]:
    """Parse Llama VLM OCR response into TextFragments.

    Llama's bbox format is undocumented and unreliable.
    We attempt to parse [x1, y1, x2, y2] format but bbox accuracy may be poor.

    Expected format: [{"text": "...", "bbox": [x1, y1, x2, y2]}, ...]
    """
    fragments: List[TextFragment] = []

    data = _extract_json_from_response(response)
    if data is None:
        logger.warning("Failed to parse Llama OCR response as JSON")
        # Llama fallback: just extract text without bbox
        # Try to get plain text from response
        clean_text = re.sub(r'```[\s\S]*?```', '', response)
        clean_text = re.sub(r'\[[\s\S]*?\]', '', clean_text)
        clean_text = clean_text.strip()
        if clean_text:
            fragments.append(TextFragment(
                text=clean_text,
                bbox=BoundingBox(x=0, y=0, width=0, height=0),
            ))
        return fragments

    items = data if isinstance(data, list) else [data]

    for item in items:
        if not isinstance(item, dict):
            continue

        text = item.get("text") or item.get("content") or ""
        if not text.strip():
            continue

        bbox_raw = item.get("bbox") or item.get("bounding_box") or item.get("box")

        if bbox_raw and len(bbox_raw) >= 4:
            # Assume [x1, y1, x2, y2] normalized 0-1000
            x1, y1, x2, y2 = bbox_raw[0], bbox_raw[1], bbox_raw[2], bbox_raw[3]
            bbox = _normalized_bbox_to_page_coords(
                (float(x1), float(y1), float(x2), float(y2)),
                page_width,
                page_height,
            )
        else:
            # Llama bboxes are unreliable - default to empty
            bbox = BoundingBox(x=0, y=0, width=0, height=0)

        fragments.append(TextFragment(text=text.strip(), bbox=bbox))

    return fragments


def get_ocr_prompt(model_id: str) -> str:
    """Get the appropriate OCR prompt for a given model."""
    from ..utils.prompt_loader import get_prompt
    
    model_lower = model_id.lower()

    if "qwen" in model_lower:
        return get_prompt("vlm_ocr_qwen")
    elif "gemini" in model_lower:
        return get_prompt("vlm_ocr_gemini")
    elif "llama" in model_lower:
        return get_prompt("vlm_ocr_llama")
    else:
        # Default to Qwen-style prompt
        return get_prompt("vlm_ocr_qwen")


def parse_ocr_response(
    response: str,
    model_id: str,
    page_width: float,
    page_height: float,
) -> List[TextFragment]:
    """Parse OCR response using the appropriate parser for the model."""
    model_lower = model_id.lower()

    if "qwen" in model_lower:
        return parse_qwen_ocr_response(response, page_width, page_height)
    elif "gemini" in model_lower:
        return parse_gemini_ocr_response(response, page_width, page_height)
    elif "llama" in model_lower:
        return parse_llama_ocr_response(response, page_width, page_height)
    else:
        # Default to Qwen parser
        logger.warning(f"Unknown model {model_id}, using Qwen parser")
        return parse_qwen_ocr_response(response, page_width, page_height)


def fragments_to_text(fragments: List[TextFragment]) -> str:
    """Combine fragments into a single text string."""
    return "\n".join(f.text for f in fragments if f.text.strip())


class VLMOCRService:
    """VLM-based OCR service as alternative to PaddleOCR.

    Uses a custom retry policy for OCR:
    - Primary model retries on empty spans and transport errors.
    - Secondary model only runs after primary fails its retries.
    """

    def __init__(self) -> None:
        from ..config import get_settings
        from .openrouter_client import OpenRouterClient

        self.settings = get_settings()
        self._client = OpenRouterClient()

    @staticmethod
    def _trigger_secondary_ocr_failure(job_id: Optional[str], page_index: Optional[int]) -> None:
        # TODO: decide how to handle repeated OCR failures (alert, metrics, etc.)
        logger.warning(
            "VLM OCR secondary model failed after retries (job_id={}, page={})",
            job_id,
            page_index + 1 if page_index is not None else None,
        )

    async def run(
        self,
        image_path: "Path",
        page_width: float,
        page_height: float,
        job_id: Optional[str] = None,
        page_index: Optional[int] = None,
    ) -> VLMOCRResult:
        """Run VLM OCR on an image.

        Args:
            image_path: Path to the image file
            page_width: Page width in PDF points (for bbox scaling)
            page_height: Page height in PDF points (for bbox scaling)
            job_id: Optional job ID for logging
            page_index: Optional page index for logging

        Returns:
            VLMOCRResult with text, fragments, and metadata
        """
        import base64
        from pathlib import Path

        if not image_path.exists():
            raise FileNotFoundError(f"VLM OCR image missing: {image_path}")

        image_b64 = base64.b64encode(image_path.read_bytes()).decode("utf-8")
        context = {"page": page_index + 1 if page_index is not None else 0}
        if job_id:
            context["job_id"] = job_id

        from ..utils.settings_loader import get_ragorch_settings

        runtime_settings = get_ragorch_settings()
        models = [
            (runtime_settings.ocr_model_primary, 3),
            (runtime_settings.ocr_model_secondary, 2),
        ]

        for model_index, (model, max_attempts) in enumerate(models):
            for attempt in range(1, max_attempts + 1):
                try:
                    prompt = get_ocr_prompt(model)
                    response = await self._client.transcribe_handwriting_async(
                        prompt=prompt,
                        image_base64=image_b64,
                        context=f"vlm_ocr model={model}",
                        operation="vlm ocr",
                        model=model,
                    )
                except Exception as exc:
                    logger.warning(
                        "VLM OCR error using {} attempt {}/{}: {}",
                        model,
                        attempt,
                        max_attempts,
                        exc,
                    )
                    if model_index == 0 and attempt < max_attempts:
                        await asyncio.sleep(PRIMARY_RETRY_DELAY_SECONDS)
                    continue

                fragments = parse_ocr_response(response, model, page_width, page_height)
                if not fragments:
                    logger.warning(
                        "VLM OCR empty spans using {} attempt {}/{}",
                        model,
                        attempt,
                        max_attempts,
                    )
                    if model_index == 0 and attempt < max_attempts:
                        await asyncio.sleep(PRIMARY_RETRY_DELAY_SECONDS)
                    continue

                text = fragments_to_text(fragments)
                logger.info(
                    "VLM OCR success: {} fragments, {} chars using {}",
                    len(fragments), len(text), model,
                )
                return VLMOCRResult(
                    text=text,
                    fragments=fragments,
                    model_used=model,
                    raw_response=response,
                )

            if model_index == 1:
                self._trigger_secondary_ocr_failure(job_id, page_index)

        logger.warning("VLM OCR failed after retries for all models")
        return VLMOCRResult(
            text="",
            fragments=[],
            model_used="",
            raw_response=None,
        )


__all__ = [
    "VLMOCRResult",
    "VLMOCRService",
    "QWEN_OCR_PROMPT",
    "GEMINI_OCR_PROMPT",
    "LLAMA_OCR_PROMPT",
    "parse_qwen_ocr_response",
    "parse_gemini_ocr_response",
    "parse_llama_ocr_response",
    "get_ocr_prompt",
    "parse_ocr_response",
    "fragments_to_text",
]

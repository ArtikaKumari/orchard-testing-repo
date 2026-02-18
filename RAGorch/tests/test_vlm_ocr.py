"""Tests for VLM OCR response parsers."""
import pytest

from RAGorch.pipeline.vlm_ocr import (
    parse_qwen_ocr_response,
    parse_gemini_ocr_response,
    parse_llama_ocr_response,
    parse_ocr_response,
    get_ocr_prompt,
    fragments_to_text,
    QWEN_OCR_PROMPT,
    GEMINI_OCR_PROMPT,
    LLAMA_OCR_PROMPT,
)


# Standard page dimensions for testing (letter size in points)
PAGE_WIDTH = 612.0
PAGE_HEIGHT = 792.0


class TestQwenParser:
    """Tests for Qwen OCR response parsing."""

    def test_parse_simple_array(self):
        """Parse a simple array of text items with bboxes."""
        response = '''[
            {"text": "Hello World", "bbox_2d": [100, 100, 300, 150]},
            {"text": "Second line", "bbox_2d": [100, 200, 400, 250]}
        ]'''

        fragments = parse_qwen_ocr_response(response, PAGE_WIDTH, PAGE_HEIGHT)

        assert len(fragments) == 2
        assert fragments[0].text == "Hello World"
        assert fragments[1].text == "Second line"

        # Check bbox conversion (100/1000 * 612 = 61.2)
        assert abs(fragments[0].bbox.x - 61.2) < 0.1
        assert abs(fragments[0].bbox.y - 79.2) < 0.1  # 100/1000 * 792

    def test_parse_text_content_field(self):
        """Parse response with text_content instead of text."""
        response = '''[
            {"text_content": "Alternative field", "bbox_2d": [0, 0, 500, 100]}
        ]'''

        fragments = parse_qwen_ocr_response(response, PAGE_WIDTH, PAGE_HEIGHT)

        assert len(fragments) == 1
        assert fragments[0].text == "Alternative field"

    def test_parse_line_field(self):
        """Parse response with line instead of text (Qwen real-world format)."""
        response = '''[
            {"line": "Client: John Doe", "bbox": [100, 50, 300, 70]},
            {"line": "Date: 2024-01-15", "bbox": [100, 80, 250, 100]}
        ]'''

        fragments = parse_qwen_ocr_response(response, PAGE_WIDTH, PAGE_HEIGHT)

        assert len(fragments) == 2
        assert fragments[0].text == "Client: John Doe"
        assert fragments[1].text == "Date: 2024-01-15"

    def test_parse_8point_polygon(self):
        """Parse response with 8-point polygon format."""
        # [x1,y1, x2,y2, x3,y3, x4,y4] representing a quadrilateral
        response = '''[
            {"text": "Polygon text", "location": [100, 50, 400, 50, 400, 100, 100, 100]}
        ]'''

        fragments = parse_qwen_ocr_response(response, PAGE_WIDTH, PAGE_HEIGHT)

        assert len(fragments) == 1
        # Should take bounding box of all points: min_x=100, min_y=50, max_x=400, max_y=100
        assert abs(fragments[0].bbox.x - 61.2) < 0.1  # 100/1000 * 612
        assert abs(fragments[0].bbox.y - 39.6) < 0.1  # 50/1000 * 792

    def test_parse_words_info_format(self):
        """Parse Qwen-VL-OCR API format with words_info."""
        response = '''{"words_info": [
            {"text": "API format", "bbox_2d": [200, 200, 600, 300]}
        ]}'''

        fragments = parse_qwen_ocr_response(response, PAGE_WIDTH, PAGE_HEIGHT)

        assert len(fragments) == 1
        assert fragments[0].text == "API format"

    def test_parse_markdown_wrapped(self):
        """Parse JSON wrapped in markdown code block."""
        response = '''```json
        [{"text": "In code block", "bbox_2d": [0, 0, 1000, 100]}]
        ```'''

        fragments = parse_qwen_ocr_response(response, PAGE_WIDTH, PAGE_HEIGHT)

        assert len(fragments) == 1
        assert fragments[0].text == "In code block"

    def test_skip_empty_text(self):
        """Skip items with empty text."""
        response = '''[
            {"text": "", "bbox_2d": [0, 0, 100, 100]},
            {"text": "   ", "bbox_2d": [0, 0, 100, 100]},
            {"text": "Valid", "bbox_2d": [0, 0, 100, 100]}
        ]'''

        fragments = parse_qwen_ocr_response(response, PAGE_WIDTH, PAGE_HEIGHT)

        assert len(fragments) == 1
        assert fragments[0].text == "Valid"

    def test_handle_missing_bbox(self):
        """Handle items without bbox gracefully."""
        response = '''[{"text": "No bbox here"}]'''

        fragments = parse_qwen_ocr_response(response, PAGE_WIDTH, PAGE_HEIGHT)

        assert len(fragments) == 1
        assert fragments[0].text == "No bbox here"
        assert fragments[0].bbox.x == 0
        assert fragments[0].bbox.width == 0

    def test_invalid_json(self):
        """Handle invalid JSON gracefully."""
        response = "This is not JSON at all"

        fragments = parse_qwen_ocr_response(response, PAGE_WIDTH, PAGE_HEIGHT)

        assert len(fragments) == 0


class TestGeminiParser:
    """Tests for Gemini OCR response parsing."""

    def test_parse_simple_array(self):
        """Parse Gemini format with y-first bbox."""
        # Gemini format: [y_min, x_min, y_max, x_max]
        response = '''[
            {"text": "Gemini text", "box_2d": [100, 200, 150, 400]}
        ]'''

        fragments = parse_gemini_ocr_response(response, PAGE_WIDTH, PAGE_HEIGHT)

        assert len(fragments) == 1
        assert fragments[0].text == "Gemini text"

        # y_min=100, x_min=200, y_max=150, x_max=400
        # x should be x_min/1000 * 612 = 122.4
        # y should be y_min/1000 * 792 = 79.2
        assert abs(fragments[0].bbox.x - 122.4) < 0.1
        assert abs(fragments[0].bbox.y - 79.2) < 0.1

    def test_parse_label_field(self):
        """Parse Gemini response using 'label' instead of 'text'."""
        response = '''[{"label": "Button text", "box_2d": [0, 0, 100, 200]}]'''

        fragments = parse_gemini_ocr_response(response, PAGE_WIDTH, PAGE_HEIGHT)

        assert len(fragments) == 1
        assert fragments[0].text == "Button text"

    def test_handle_invalid_response(self):
        """Handle non-JSON response."""
        response = "Sorry, I cannot process this image."

        fragments = parse_gemini_ocr_response(response, PAGE_WIDTH, PAGE_HEIGHT)

        assert len(fragments) == 0


class TestLlamaParser:
    """Tests for Llama OCR response parsing."""

    def test_parse_simple_array(self):
        """Parse Llama format."""
        response = '''[
            {"text": "Llama extracted", "bbox": [100, 100, 500, 150]}
        ]'''

        fragments = parse_llama_ocr_response(response, PAGE_WIDTH, PAGE_HEIGHT)

        assert len(fragments) == 1
        assert fragments[0].text == "Llama extracted"

    def test_fallback_text_extraction(self):
        """Extract plain text when JSON parsing fails."""
        response = "The image contains: Hello World\nSecond line of text"

        fragments = parse_llama_ocr_response(response, PAGE_WIDTH, PAGE_HEIGHT)

        # Should fall back to extracting the text without bbox
        assert len(fragments) == 1
        assert "Hello World" in fragments[0].text
        assert fragments[0].bbox.x == 0  # No bbox data

    def test_handle_missing_bbox(self):
        """Handle items without bbox - common for Llama."""
        response = '''[{"text": "No location data"}]'''

        fragments = parse_llama_ocr_response(response, PAGE_WIDTH, PAGE_HEIGHT)

        assert len(fragments) == 1
        assert fragments[0].text == "No location data"
        assert fragments[0].bbox.width == 0


class TestModelRouting:
    """Tests for model-specific routing functions."""

    def test_get_prompt_qwen(self):
        """Get Qwen prompt for Qwen model."""
        prompt = get_ocr_prompt("qwen/qwen3-vl-32b-instruct")
        assert prompt == QWEN_OCR_PROMPT

    def test_get_prompt_gemini(self):
        """Get Gemini prompt for Gemini model."""
        prompt = get_ocr_prompt("google/gemini-3-flash")
        assert prompt == GEMINI_OCR_PROMPT

    def test_get_prompt_llama(self):
        """Get Llama prompt for Llama model."""
        prompt = get_ocr_prompt("meta-llama/llama-4-maverick")
        assert prompt == LLAMA_OCR_PROMPT

    def test_get_prompt_unknown(self):
        """Default to Qwen prompt for unknown model."""
        prompt = get_ocr_prompt("unknown/model-name")
        assert prompt == QWEN_OCR_PROMPT

    def test_parse_routes_to_correct_parser(self):
        """parse_ocr_response routes to correct parser based on model."""
        qwen_response = '''[{"text": "Test", "bbox_2d": [0, 0, 100, 100]}]'''

        # Qwen model
        fragments = parse_ocr_response(qwen_response, "qwen/qwen3-vl-8b", PAGE_WIDTH, PAGE_HEIGHT)
        assert len(fragments) == 1

        # Gemini format response
        gemini_response = '''[{"text": "Test", "box_2d": [0, 0, 100, 100]}]'''
        fragments = parse_ocr_response(gemini_response, "google/gemini-3-flash", PAGE_WIDTH, PAGE_HEIGHT)
        assert len(fragments) == 1


class TestFragmentUtilities:
    """Tests for utility functions."""

    def test_fragments_to_text(self):
        """Combine fragments into text."""
        from RAGorch.models import BoundingBox, TextFragment

        fragments = [
            TextFragment(text="Line 1", bbox=BoundingBox(x=0, y=0, width=100, height=20)),
            TextFragment(text="Line 2", bbox=BoundingBox(x=0, y=30, width=100, height=20)),
            TextFragment(text="", bbox=BoundingBox(x=0, y=0, width=0, height=0)),  # Empty
        ]

        text = fragments_to_text(fragments)

        assert text == "Line 1\nLine 2"

    def test_fragments_to_text_empty(self):
        """Handle empty fragment list."""
        text = fragments_to_text([])
        assert text == ""


class TestBoundingBoxConversion:
    """Tests for coordinate conversion accuracy."""

    def test_full_page_bbox(self):
        """Bbox covering full page (0-1000) converts correctly."""
        response = '''[{"text": "Full page", "bbox_2d": [0, 0, 1000, 1000]}]'''

        fragments = parse_qwen_ocr_response(response, PAGE_WIDTH, PAGE_HEIGHT)

        assert abs(fragments[0].bbox.x - 0) < 0.1
        assert abs(fragments[0].bbox.y - 0) < 0.1
        assert abs(fragments[0].bbox.width - PAGE_WIDTH) < 0.1
        assert abs(fragments[0].bbox.height - PAGE_HEIGHT) < 0.1

    def test_centered_bbox(self):
        """Bbox in center of page."""
        # 250-750 is the middle 50% of the 0-1000 range
        response = '''[{"text": "Centered", "bbox_2d": [250, 250, 750, 750]}]'''

        fragments = parse_qwen_ocr_response(response, PAGE_WIDTH, PAGE_HEIGHT)

        expected_x = 0.25 * PAGE_WIDTH  # 153
        expected_y = 0.25 * PAGE_HEIGHT  # 198
        expected_w = 0.5 * PAGE_WIDTH  # 306
        expected_h = 0.5 * PAGE_HEIGHT  # 396

        assert abs(fragments[0].bbox.x - expected_x) < 0.1
        assert abs(fragments[0].bbox.y - expected_y) < 0.1
        assert abs(fragments[0].bbox.width - expected_w) < 0.1
        assert abs(fragments[0].bbox.height - expected_h) < 0.1

    def test_gemini_vs_qwen_coordinate_order(self):
        """Verify Gemini and Qwen produce same bbox for different input orders."""
        # Same visual region: x=100-400, y=200-300 (in 0-1000 space)
        # Qwen: [x1, y1, x2, y2] = [100, 200, 400, 300]
        # Gemini: [y_min, x_min, y_max, x_max] = [200, 100, 300, 400]

        qwen_response = '''[{"text": "Test", "bbox_2d": [100, 200, 400, 300]}]'''
        gemini_response = '''[{"text": "Test", "box_2d": [200, 100, 300, 400]}]'''

        qwen_fragments = parse_qwen_ocr_response(qwen_response, PAGE_WIDTH, PAGE_HEIGHT)
        gemini_fragments = parse_gemini_ocr_response(gemini_response, PAGE_WIDTH, PAGE_HEIGHT)

        # Both should produce the same bbox
        assert abs(qwen_fragments[0].bbox.x - gemini_fragments[0].bbox.x) < 0.1
        assert abs(qwen_fragments[0].bbox.y - gemini_fragments[0].bbox.y) < 0.1
        assert abs(qwen_fragments[0].bbox.width - gemini_fragments[0].bbox.width) < 0.1
        assert abs(qwen_fragments[0].bbox.height - gemini_fragments[0].bbox.height) < 0.1

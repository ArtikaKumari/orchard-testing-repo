"""Unit tests for streaming utility helpers used by main.py."""
from __future__ import annotations

from streaming_utils import (
    build_tool_result_preview,
    build_tool_status_message,
    extract_citations_from_tool_output,
    parse_tool_output,
)


def test_parse_tool_output_handles_multimodal_content_blocks() -> None:
    raw_output = [
        {
            "type": "text",
            "text": '{"success": true, "chunks": [{"document_id": "doc-1", "page": 3}]}',
        },
        {
            "type": "image_url",
            "image_url": {"url": "data:image/png;base64,abc"},
        },
    ]

    output = parse_tool_output(raw_output)

    assert output["success"] is True
    assert len(output["chunks"]) == 1
    assert output["chunks"][0]["document_id"] == "doc-1"


def test_build_tool_status_message_uses_tool_context() -> None:
    message = build_tool_status_message("keyword_search", {"query": "Dr Wong"})
    assert message == "Keyword search: Dr Wong..."


def test_extract_citations_from_tool_output_returns_page_level_citations() -> None:
    citations = extract_citations_from_tool_output(
        "search_documents",
        {
            "chunks": [
                {
                    "document_id": "doc-1",
                    "document_title": "Test Doc",
                    "page": 5,
                    "text": "Lorem ipsum dolor sit amet",
                },
                {
                    "document_id": "doc-2",
                    "page": None,
                },
            ]
        },
    )

    assert len(citations) == 1
    assert citations[0].document_id == "doc-1"
    assert citations[0].page_number == 5


def test_build_tool_result_preview_prefers_chunk_summary() -> None:
    preview = build_tool_result_preview({"chunks": [{}, {}]})
    assert preview == "Found 2 results"

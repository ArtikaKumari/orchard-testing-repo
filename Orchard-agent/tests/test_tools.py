"""Tests for agent tools, particularly keyword_search."""
from __future__ import annotations

import json

import pytest
from pytest_httpx import HTTPXMock

from agent.tools import keyword_search


def _parse_keyword_search_result(result):
    """Unpack keyword_search multimodal content blocks into payload + images."""
    assert isinstance(result, list)
    text_blocks = [block for block in result if block.get("type") == "text"]
    image_blocks = [block for block in result if block.get("type") == "image_url"]
    assert len(text_blocks) == 1
    payload = json.loads(text_blocks[0]["text"])
    return payload, image_blocks


class TestKeywordSearch:
    """Tests for the keyword_search tool."""

    def test_returns_exact_matches(self, httpx_mock: HTTPXMock) -> None:
        """Test that keyword search returns results from the backend (visual only)."""
        httpx_mock.add_response(
            method="POST",
            url="http://testserver/api/query/keyword-search",
            json={
                "query": "Dr Wong",
                "textChunks": [
                    {
                        "id": "chunk-1",
                        "document_id": "doc-123",
                        "text": "Dr Wong examined the patient on 15 March 2022.",
                        "document_title": "Medical Report",
                        "filename": "report.pdf",
                        "page_image": "base64encodedimage1",
                        "provenance": {
                            "pages": [5],
                            "spans": ["span-abc"],
                        },
                    },
                    {
                        "id": "chunk-2",
                        "document_id": "doc-123",
                        "text": "Referred by Dr Wong for specialist consultation.",
                        "document_title": "Medical Report",
                        "filename": "report.pdf",
                        "page_image": "base64encodedimage2",
                        "provenance": {
                            "pages": [12],
                            "spans": ["span-def"],
                        },
                    },
                ],
                "images": [],
            },
        )

        raw_result = keyword_search.invoke({
            "matter_id": "matter-456",
            "query": "Dr Wong",
        })
        result, image_blocks = _parse_keyword_search_result(raw_result)

        assert result["success"] is True
        assert result["query"] == "Dr Wong"
        assert result["result_count"] == 2
        assert len(result["chunks"]) == 2
        assert len(image_blocks) == 2

        # Verify first chunk structure - metadata only (text hidden from LLM payload)
        chunk = result["chunks"][0]
        assert chunk["document_id"] == "doc-123"
        assert chunk["document_title"] == "Medical Report"
        assert chunk["page"] == 5
        assert "spans" not in chunk
        assert "text" not in chunk

    def test_returns_correct_metadata(self, httpx_mock: HTTPXMock) -> None:
        """Test that results include document_id and page."""
        httpx_mock.add_response(
            method="POST",
            url="http://testserver/api/query/keyword-search",
            json={
                "query": "15 March 2022",
                "textChunks": [
                    {
                        "id": "chunk-1",
                        "document_id": "doc-789",
                        "text": "Admitted on 15 March 2022 with lower back pain.",
                        "document_title": "Admission Notes",
                        "provenance": {
                            "pages": [1, 2],
                            "spans": ["span-xyz", "span-123"],
                        },
                    },
                ],
                "images": [],
            },
        )

        raw_result = keyword_search.invoke({
            "matter_id": "matter-456",
            "query": "15 March 2022",
        })
        result, image_blocks = _parse_keyword_search_result(raw_result)

        assert result["success"] is True
        assert len(image_blocks) == 0
        chunk = result["chunks"][0]
        assert chunk["document_id"] == "doc-789"
        assert chunk["page"] == 1  # First page from array
        assert "spans" not in chunk

    def test_handles_no_matches(self, httpx_mock: HTTPXMock) -> None:
        """Test that empty results are returned gracefully (not an error)."""
        httpx_mock.add_response(
            method="POST",
            url="http://testserver/api/query/keyword-search",
            json={
                "query": "NonexistentTerm12345",
                "textChunks": [],
                "images": [],
            },
        )

        raw_result = keyword_search.invoke({
            "matter_id": "matter-456",
            "query": "NonexistentTerm12345",
        })
        result, image_blocks = _parse_keyword_search_result(raw_result)

        assert result["success"] is True
        assert result["result_count"] == 0
        assert result["chunks"] == []
        assert len(image_blocks) == 0

    def test_handles_backend_error(self, httpx_mock: HTTPXMock) -> None:
        """Test that backend errors are handled gracefully."""
        httpx_mock.add_response(
            method="POST",
            url="http://testserver/api/query/keyword-search",
            status_code=500,
            json={"error": "Internal server error"},
        )

        raw_result = keyword_search.invoke({
            "matter_id": "matter-456",
            "query": "Dr Wong",
        })
        result, image_blocks = _parse_keyword_search_result(raw_result)

        assert result["success"] is False
        assert "error" in result
        assert result["chunks"] == []
        assert len(image_blocks) == 0

    def test_handles_missing_provenance(self, httpx_mock: HTTPXMock) -> None:
        """Test handling of chunks with missing or incomplete provenance."""
        httpx_mock.add_response(
            method="POST",
            url="http://testserver/api/query/keyword-search",
            json={
                "query": "test",
                "textChunks": [
                    {
                        "id": "chunk-1",
                        "document_id": "doc-123",
                        "text": "Some text",
                        "document_title": "Report",
                        # No provenance field
                    },
                    {
                        "id": "chunk-2",
                        "document_id": "doc-456",
                        "text": "More text",
                        "filename": "other.pdf",  # Uses filename fallback
                        "provenance": {},  # Empty provenance
                    },
                ],
                "images": [],
            },
        )

        raw_result = keyword_search.invoke({
            "matter_id": "matter-456",
            "query": "test",
        })
        result, image_blocks = _parse_keyword_search_result(raw_result)

        assert result["success"] is True
        assert len(result["chunks"]) == 2
        assert len(image_blocks) == 0
        
        # First chunk has no provenance
        assert result["chunks"][0]["page"] is None
        assert "spans" not in result["chunks"][0]
        assert result["chunks"][0]["document_title"] == "Report"
        
        # Second chunk uses filename as fallback for title
        assert result["chunks"][1]["page"] is None
        assert result["chunks"][1]["document_title"] == "other.pdf"

    def test_passes_document_id_filter(self, httpx_mock: HTTPXMock) -> None:
        """Test that document_id is passed to the backend when specified."""
        httpx_mock.add_response(
            method="POST",
            url="http://testserver/api/query/keyword-search",
            json={
                "query": "test",
                "textChunks": [],
                "images": [],
            },
        )

        keyword_search.invoke({
            "matter_id": "matter-456",
            "query": "test",
            "document_id": "doc-specific",
            "limit": 50,
        })

        # Verify the request was made with correct parameters
        request = httpx_mock.get_request()
        body = json.loads(request.content)
        assert body["matterId"] == "matter-456"
        assert body["query"] == "test"
        assert body["documentId"] == "doc-specific"
        assert body["limit"] == 50
        assert body["includePageImages"] is True

    def test_default_limit(self, httpx_mock: HTTPXMock) -> None:
        """Test that default limit of 20 is used when not specified."""
        httpx_mock.add_response(
            method="POST",
            url="http://testserver/api/query/keyword-search",
            json={
                "query": "test",
                "textChunks": [],
                "images": [],
            },
        )

        keyword_search.invoke({
            "matter_id": "matter-456",
            "query": "test",
        })

        request = httpx_mock.get_request()
        body = json.loads(request.content)
        assert body["limit"] == 20
        assert body["includePageImages"] is True

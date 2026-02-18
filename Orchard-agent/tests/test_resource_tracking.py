"""Tests for retrieved resource tracking in the agent graph."""
import json
from unittest.mock import MagicMock

import pytest
from langchain_core.messages import ToolMessage

from agent.graph import AgentState


class TestAgentStateRetrievedResources:
    """Tests for retrieved_resources field in AgentState."""

    def test_agent_state_has_retrieved_resources_field(self):
        """AgentState should have retrieved_resources field."""
        state: AgentState = {
            "messages": [],
            "matter_id": "test-matter",
            "current_query": None,
            "search_attempts": 0,
            "last_search_results": None,
            "task_prompt": None,
            "retrieved_resources": [],
            "system_message": None,
        }

        assert "retrieved_resources" in state
        assert isinstance(state["retrieved_resources"], list)

    def test_agent_state_retrieved_resources_can_store_documents(self):
        """retrieved_resources should store document/page references."""
        state: AgentState = {
            "messages": [],
            "matter_id": "test-matter",
            "current_query": None,
            "search_attempts": 0,
            "last_search_results": None,
            "task_prompt": None,
            "retrieved_resources": [
                {
                    "document_id": "doc-123",
                    "page": 5,
                    "source": "search_documents",
                },
                {
                    "document_id": "doc-456",
                    "page": 10,
                    "source": "view_page",
                },
            ],
            "system_message": None,
        }

        assert len(state["retrieved_resources"]) == 2
        assert state["retrieved_resources"][0]["document_id"] == "doc-123"
        assert state["retrieved_resources"][1]["page"] == 10

    def test_agent_state_retrieved_resources_empty_by_default(self):
        """retrieved_resources should be initializable as empty list."""
        state: AgentState = {
            "messages": [],
            "matter_id": "test-matter",
            "current_query": None,
            "search_attempts": 0,
            "last_search_results": None,
            "task_prompt": None,
            "retrieved_resources": [],
            "system_message": None,
        }

        assert state["retrieved_resources"] == []


class TestExtractRetrievedResources:
    """Tests for extracting retrieved resources from tool results."""

    def test_extracts_resources_from_search_result_with_spans(self):
        """Extracts page-level resources from search_documents result."""
        from agent.graph import _extract_resources_from_tool_message

        tool_content = json.dumps({
            "success": True,
            "query": "test query",
            "result_count": 1,
            "chunks": [
                {
                    "text": "Full chunk text from the document...",
                    "document_id": "doc-123",
                    "document_title": "Admission Notes",
                    "page": 5,
                    "spans": [
                        {"span_id": "abc001", "text": "First span text"},
                        {"span_id": "abc002", "text": "Second span text"},
                    ],
                },
            ],
        })

        msg = ToolMessage(content=tool_content, tool_call_id="call-1")
        resources = _extract_resources_from_tool_message(msg)

        assert len(resources) == 1
        assert resources[0]["document_id"] == "doc-123"
        assert resources[0]["page"] == 5
        assert "text_preview" in resources[0]

    def test_extracts_resources_from_multiple_chunks_with_spans(self):
        """Extracts one resource per chunk."""
        from agent.graph import _extract_resources_from_tool_message

        tool_content = json.dumps({
            "success": True,
            "query": "test query",
            "result_count": 2,
            "chunks": [
                {
                    "text": "First chunk...",
                    "document_id": "doc-123",
                    "document_title": "Admission Notes",
                    "page": 5,
                    "spans": [
                        {"span_id": "span-5-1", "text": "Page 5 span 1"},
                    ],
                },
                {
                    "text": "Second chunk...",
                    "document_id": "doc-123",
                    "document_title": "Admission Notes",
                    "page": 6,
                    "spans": [
                        {"span_id": "span-6-1", "text": "Page 6 span 1"},
                        {"span_id": "span-6-2", "text": "Page 6 span 2"},
                    ],
                },
            ],
        })

        msg = ToolMessage(content=tool_content, tool_call_id="call-1")
        resources = _extract_resources_from_tool_message(msg)

        assert len(resources) == 2
        assert resources[0]["page"] == 5
        assert resources[1]["page"] == 6

    def test_fallback_to_page_level_when_no_spans(self):
        """Falls back to page-level resource when chunk has no spans."""
        from agent.graph import _extract_resources_from_tool_message

        tool_content = json.dumps({
            "success": True,
            "query": "test query",
            "result_count": 1,
            "chunks": [
                {
                    "text": "Chunk text without spans...",
                    "document_id": "doc-123",
                    "document_title": "Admission Notes",
                    "page": 5,
                    # No spans array
                },
            ],
        })

        msg = ToolMessage(content=tool_content, tool_call_id="call-1")
        resources = _extract_resources_from_tool_message(msg)

        assert len(resources) == 1
        assert resources[0]["document_id"] == "doc-123"
        assert resources[0]["page"] == 5
        assert "Chunk text" in resources[0]["text_preview"]

    def test_handles_non_search_result(self):
        """Ignores tool results without chunks."""
        from agent.graph import _extract_resources_from_tool_message

        tool_content = json.dumps({
            "success": True,
            "text": "Full page text here",
        })

        msg = ToolMessage(content=tool_content, tool_call_id="call-1")
        resources = _extract_resources_from_tool_message(msg)

        assert resources == []

    def test_handles_invalid_json(self):
        """Handles invalid JSON gracefully."""
        from agent.graph import _extract_resources_from_tool_message

        msg = ToolMessage(content="not valid json", tool_call_id="call-1")
        resources = _extract_resources_from_tool_message(msg)

        assert resources == []


class TestProcessToolResultsTracksResources:
    """Tests for process_tool_results tracking retrieved resources."""

    def test_deduplicates_resources_by_document_page_and_span(self):
        """Deduplicates resources by (document_id, page) tuple."""
        from agent.graph import _deduplicate_resources

        resources = [
            {"document_id": "doc-1", "page": 1, "text_preview": "First"},
            {"document_id": "doc-1", "page": 1, "text_preview": "Duplicate"},
            {"document_id": "doc-1", "page": 2, "text_preview": "Different page"},
            {"document_id": "doc-2", "page": 1, "text_preview": "Different doc"},
        ]

        unique = _deduplicate_resources(resources)

        assert len(unique) == 3
        # First occurrence should be kept
        assert unique[0]["text_preview"] == "First"
        assert unique[1]["text_preview"] == "Different page"
        assert unique[2]["text_preview"] == "Different doc"

    def test_deduplicates_page_level_resources_without_spans(self):
        """Deduplicates page-level resources."""
        from agent.graph import _deduplicate_resources

        resources = [
            {"document_id": "doc-1", "page": 1, "text_preview": "First"},
            {"document_id": "doc-1", "page": 1, "text_preview": "Duplicate"},
            {"document_id": "doc-1", "page": 2, "text_preview": "Different page"},
        ]

        unique = _deduplicate_resources(resources)

        assert len(unique) == 2
        assert unique[0]["text_preview"] == "First"
        assert unique[1]["text_preview"] == "Different page"

    def test_deduplicates_mixed_span_and_page_level_resources(self):
        """Handles mixed resources consistently."""
        from agent.graph import _deduplicate_resources

        resources = [
            {"document_id": "doc-1", "page": 1, "text_preview": "Span resource"},
            {"document_id": "doc-1", "page": 1, "text_preview": "Page resource"},
        ]

        unique = _deduplicate_resources(resources)

        assert len(unique) == 1

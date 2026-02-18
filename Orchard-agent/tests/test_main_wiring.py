"""Test that main.py correctly wires retrieved_resources for citation retrieval.

This test verifies that resources extracted from agent tool results
are properly included in prose_complete events for client-side citation retrieval.
"""
import json
from unittest.mock import MagicMock, patch

import pytest


@pytest.mark.asyncio
async def test_chat_endpoint_emits_prose_complete_with_resources():
    """Test that /chat endpoint extracts resources and emits them in prose_complete."""
    from main import app

    # Mock the agent graph to return tool results with chunks
    mock_graph = MagicMock()
    mock_events = [
        # Agent starts generating
        {"event": "on_chat_model_start", "name": "model"},
        # Agent calls search tool
        {"event": "on_tool_start", "name": "search_documents", "data": {"input": {"query": "test"}}},
        # Tool returns chunks without spans in metadata
        {
            "event": "on_tool_end",
            "name": "search_documents",
            "data": {
                "output": {
                    "chunks": [
                        {
                            "document_id": "doc1",
                            "document_title": "Test Doc",
                            "page": 5,
                            "text": "This is test content from the document.",
                        },
                        {
                            "document_id": "doc2",
                            "document_title": "Another Doc",
                            "page": 10,
                            "text": "More content here.",
                        },
                    ],
                }
            },
        },
        {
            "event": "on_chain_end",
            "name": "process_results",
            "data": {
                "output": {
                    "retrieved_resources": [
                        {"document_id": "doc1", "document_title": "Test Doc", "page": 5, "text_preview": "This is test content"},
                        {"document_id": "doc2", "document_title": "Another Doc", "page": 10, "text_preview": "More content"},
                    ],
                }
            },
        },
        # Agent generates response
        {"event": "on_chat_model_stream", "data": {"chunk": MagicMock(content="Test response")}},
        {"event": "on_chat_model_end"},
    ]

    async def mock_astream_events(state, version, **kwargs):
        for event in mock_events:
            yield event

    mock_graph.astream_events = mock_astream_events

    with patch("main.create_agent_graph", return_value=mock_graph):
        # Import here to get the patched app
        from fastapi.testclient import TestClient

        client = TestClient(app)

        # Make request
        response = client.post(
            "/chat",
            json={
                "messages": [{"role": "user", "content": "Test query"}],
                "matter_id": "test_matter",
                "model": "test_model",
            },
        )

        # Collect events
        events = []
        prose_complete_data = None
        for line in response.iter_lines():
            if line:
                line = line.decode("utf-8") if isinstance(line, bytes) else line
                if line.startswith("event: "):
                    event_type = line[7:].strip()
                    events.append(event_type)
                elif line.startswith("data: ") and "prose_complete" in events[-1:]:
                    prose_complete_data = json.loads(line[6:])

        # Verify prose_complete was emitted
        assert "prose_complete" in events, "Should emit prose_complete event"
        
        # Verify retrieved_resources are included
        assert prose_complete_data is not None, "prose_complete should have data"
        resources = prose_complete_data.get("retrieved_resources", [])
        assert len(resources) == 2, "Should have captured 2 resources"

        # Verify resource structure
        assert resources[0]["document_id"] == "doc1"
        assert resources[0]["page"] == 5
        assert "text_preview" in resources[0]

        assert resources[1]["document_id"] == "doc2"
        assert resources[1]["page"] == 10


@pytest.mark.asyncio
async def test_chat_endpoint_handles_no_resources():
    """Test that /chat endpoint works when agent retrieves no resources."""
    from main import app

    # Mock the agent graph to return no tool results
    mock_graph = MagicMock()
    mock_events = [
        # Agent generates response directly without tools
        {"event": "on_chat_model_stream", "data": {"chunk": MagicMock(content="Direct response")}},
        {"event": "on_chat_model_end"},
    ]

    async def mock_astream_events(state, version, **kwargs):
        for event in mock_events:
            yield event

    mock_graph.astream_events = mock_astream_events

    with patch("main.create_agent_graph", return_value=mock_graph):
        from fastapi.testclient import TestClient

        client = TestClient(app)

        # Make request
        response = client.post(
            "/chat",
            json={
                "messages": [{"role": "user", "content": "Test query"}],
                "matter_id": "test_matter",
                "model": "test_model",
            },
        )

        # Collect events
        events = []
        prose_complete_data = None
        for line in response.iter_lines():
            if line:
                line = line.decode("utf-8") if isinstance(line, bytes) else line
                if line.startswith("event: "):
                    event_type = line[7:].strip()
                    events.append(event_type)
                elif line.startswith("data: ") and "prose_complete" in events[-1:]:
                    prose_complete_data = json.loads(line[6:])

        # Verify prose_complete was emitted
        assert "prose_complete" in events, "Should emit prose_complete event"
        
        # Verify empty resources list
        assert prose_complete_data is not None
        resources = prose_complete_data.get("retrieved_resources", [])
        assert resources == [], "Should pass empty list when no resources retrieved"

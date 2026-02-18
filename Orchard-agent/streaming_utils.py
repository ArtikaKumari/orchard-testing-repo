"""Utilities for SSE payloads and tool event output parsing."""
from __future__ import annotations

import json
from typing import Any

from models import Citation


def make_sse_event(event: str, payload: dict[str, Any]) -> dict[str, str]:
    """Build a standard SSE payload shape used across streaming endpoints."""
    return {
        "event": event,
        "data": json.dumps(payload),
    }


def parse_tool_output(raw_output: Any) -> dict[str, Any]:
    """Normalize tool outputs to a dict for consistent downstream handling."""
    if hasattr(raw_output, "content"):
        return parse_tool_output(raw_output.content)

    if isinstance(raw_output, dict):
        return raw_output

    if isinstance(raw_output, list):
        for item in raw_output:
            if not isinstance(item, dict):
                continue
            if item.get("type") != "text":
                continue
            text = item.get("text")
            if isinstance(text, str):
                try:
                    return json.loads(text)
                except json.JSONDecodeError:
                    return {"text": text}
        return {}

    if isinstance(raw_output, str):
        try:
            return json.loads(raw_output)
        except json.JSONDecodeError:
            return {"text": raw_output}

    return {}


def build_tool_status_message(tool_name: str, tool_input: dict[str, Any]) -> str:
    """Return a user-facing status message for the currently running tool."""
    status_messages = {
        "get_corpus_index": "Checking available documents...",
        "search_documents": f"Searching: {tool_input.get('query', '')[:50]}...",
        "keyword_search": f"Keyword search: {tool_input.get('query', '')[:50]}...",
        "view_page": f"Viewing page {tool_input.get('page_number')}...",
        "get_page_text": f"Reading page {tool_input.get('page_number')}...",
    }
    return status_messages.get(tool_name, f"Running {tool_name}...")


def build_tool_result_preview(output: dict[str, Any]) -> str:
    """Build a concise preview string for tool results emitted to the client."""
    if "chunks" in output:
        return f"Found {len(output.get('chunks', []))} results"
    if "error" in output:
        return f"Error: {output['error']}"
    if "text" in output:
        return f"Retrieved {len(output.get('text', ''))} characters"
    return ""


def extract_citations_from_tool_output(tool_name: str, output: dict[str, Any]) -> list[Citation]:
    """Extract lightweight page-level citations from search tool outputs."""
    if tool_name not in ("search_documents", "keyword_search"):
        return []

    citations: list[Citation] = []
    chunks = output.get("chunks", [])
    if not isinstance(chunks, list):
        return []

    for chunk in chunks:
        if not isinstance(chunk, dict):
            continue

        document_id = chunk.get("document_id")
        page = chunk.get("page")
        if not document_id or not page:
            continue

        citations.append(Citation(
            document_id=document_id,
            document_title=chunk.get("document_title"),
            page_number=page,
            span_id=None,
            text_snippet=(chunk.get("text", "") or "")[:100],
        ))

    return citations

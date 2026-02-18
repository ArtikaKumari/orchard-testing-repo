"""Pydantic schemas for API requests and responses."""
from __future__ import annotations

from enum import Enum
from typing import Any, Dict, List, Literal, Optional, Union

from pydantic import BaseModel, Field


class ChatMessage(BaseModel):
    """A message in the chat conversation."""
    role: Literal["user", "assistant", "system"]
    content: str


class PageRange(BaseModel):
    """Page range for sub-document filtering."""
    documentId: str
    startPage: int  # 0-indexed
    endPage: int    # 0-indexed


class ChatRequest(BaseModel):
    """Request body for the /chat endpoint."""
    messages: List[ChatMessage]
    matter_id: str
    model: Optional[str] = None  # Override default model
    mode: Optional[Literal["sheldon", "facts"]] = None  # Sheldon uses native citations
    task_prompt: Optional[str] = None  # Task-specific system prompt to merge with base prompt
    document_ids: Optional[List[str]] = None  # Limit search to specific documents (if None, search all in matter)
    page_ranges: Optional[List[PageRange]] = None  # Sub-document filtering by page ranges
    task_settings: Optional[Dict[str, Any]] = None  # Sheldon preset task config: {searchQueries, maxPages}
    use_reasoning: bool = False  # Enable extended thinking
    # Server-authoritative persistence: client creates placeholder message and provides IDs
    thread_id: Optional[str] = None  # Thread ID for the message to update
    message_id: Optional[str] = None  # Message ID to update with response content


class Citation(BaseModel):
    """A citation reference to a document location."""
    document_id: str
    document_title: Optional[str] = None
    page_number: int
    span_id: Optional[str] = None
    text_snippet: Optional[str] = None


class ToolCallEvent(BaseModel):
    """Streamed event when a tool is called."""
    event: Literal["tool_call"] = "tool_call"
    tool_name: str
    tool_input: Dict[str, Any]
    call_id: str


class ToolResultEvent(BaseModel):
    """Streamed event when a tool returns results."""
    event: Literal["tool_result"] = "tool_result"
    call_id: str
    result_preview: Optional[str] = None  # Truncated preview of results


class TokenEvent(BaseModel):
    """Streamed event for text tokens."""
    event: Literal["token"] = "token"
    token: str


class StatusEvent(BaseModel):
    """Streamed event for status updates."""
    event: Literal["status"] = "status"
    status: str  # e.g., "searching", "grading", "generating"
    message: Optional[str] = None


class ErrorEvent(BaseModel):
    """Streamed event for errors."""
    event: Literal["error"] = "error"
    error: str
    recoverable: bool = False


class DoneEvent(BaseModel):
    """Streamed event indicating completion."""
    event: Literal["done"] = "done"
    citations: List[Citation] = Field(default_factory=list)


class RetrievedResource(BaseModel):
    """A retrieved resource from document search."""
    document_id: str
    document_title: Optional[str] = None
    page: int
    span_id: Optional[str] = None
    text_preview: str = ""
    page_image: Optional[str] = None  # Base64 raster
    embedding: Optional[List[float]] = None  # Text embedding for re-ranking
    spans: Optional[List[Dict[str, Any]]] = None  # List of spans for VLM lookup


class CitationRequest(BaseModel):
    """Request body for the /citations endpoint."""
    prose: str
    retrieved_resources: List[RetrievedResource]
    model: Optional[str] = None  # Override default model
    granularity: Literal["sentence", "paragraph"] = "sentence"
    mode: Optional[Literal["simple", "sheldon", "fact"]] = None
    thread_id: Optional[str] = None
    message_id: Optional[str] = None


class ProseGenerationRequest(BaseModel):
    """Request body for the /generate-prose endpoint."""
    facts: List[str]  # List of fact texts to compose into prose
    section_code: str  # Section code to look up the prose prompt (e.g., "summary", "chronology")
    section_name: str  # Display name for context (e.g., "Summary", "Chronology")
    prose_prompt: Optional[str] = None  # Override prompt (if None, fetched from DB by section_code)
    model: Optional[str] = None  # Override default model


class ProseCompleteEvent(BaseModel):
    """Streamed when prose generation is complete, citation retrieval starting."""
    event: Literal["prose_complete"] = "prose_complete"
    prose: str  # Full prose text for citation retrieval


StreamEvent = Union[
    ToolCallEvent,
    ToolResultEvent,
    TokenEvent,
    StatusEvent,
    ErrorEvent,
    DoneEvent,
    ProseCompleteEvent,
]


class FactQueryRequest(BaseModel):
    """Request body for fact-query extraction."""
    fact_query_id: str
    matter_id: str
    model: Optional[str] = None


class FactExtractionCompleteEvent(BaseModel):
    """Streamed when fact extraction completes."""
    event: Literal["fact_extraction_complete"] = "fact_extraction_complete"
    query_code: str
    facts: List[Dict[str, Any]]
    not_found: Optional[str] = None


class LOIExtractionRequest(BaseModel):
    """Request body for LOI extraction."""
    document_id: str
    model: Optional[str] = None


__all__ = [
    "ChatMessage",
    "ChatRequest",
    "Citation",
    "CitationRequest",
    "ProseGenerationRequest",
    "RetrievedResource",
    "ToolCallEvent",
    "ToolResultEvent",
    "TokenEvent",
    "StatusEvent",
    "ErrorEvent",
    "DoneEvent",
    "StreamEvent",
    "ProseCompleteEvent",
    "FactQueryRequest",
    "FactExtractionCompleteEvent",
    "LOIExtractionRequest",
]


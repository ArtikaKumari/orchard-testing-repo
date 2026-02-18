"""Tool definitions for the Orchard agent."""
from __future__ import annotations

import contextvars
from typing import Any, Dict, List, Optional

import httpx
from langchain_core.tools import tool
from loguru import logger

from config import get_settings


# Context variable for allowed document IDs (set per request to restrict search scope)
_allowed_document_ids: contextvars.ContextVar[Optional[List[str]]] = contextvars.ContextVar(
    '_allowed_document_ids', default=None
)

# Context variable for allowed page ranges (sub-document filtering)
# Each range is {document_id: str, start_page: int, end_page: int} where pages are 0-indexed
_allowed_page_ranges: contextvars.ContextVar[Optional[List[Dict[str, Any]]]] = contextvars.ContextVar(
    '_allowed_page_ranges', default=None
)

# Context variable for stashed search results (hidden from LLM, used by system)
_stashed_search_results: contextvars.ContextVar[Optional[List[Dict[str, Any]]]] = contextvars.ContextVar(
    '_stashed_search_results', default=None
)


def set_allowed_document_ids(ids: Optional[List[str]]) -> None:
    """Set the allowed document IDs for the current request context."""
    _allowed_document_ids.set(ids)


def get_allowed_document_ids() -> Optional[List[str]]:
    """Get the allowed document IDs for the current request context."""
    return _allowed_document_ids.get()


def set_allowed_page_ranges(ranges: Optional[List[Dict[str, Any]]]) -> None:
    """Set allowed page ranges for sub-document filtering.
    
    Each range should be: {documentId: str, startPage: int, endPage: int}
    Pages are 0-indexed.
    """
    _allowed_page_ranges.set(ranges)


def get_allowed_page_ranges() -> Optional[List[Dict[str, Any]]]:
    """Get allowed page ranges for the current request context."""
    return _allowed_page_ranges.get()


def get_stashed_search_results() -> Optional[List[Dict[str, Any]]]:
    """Get stashed search results for the current request context."""
    return _stashed_search_results.get()


def clear_stashed_search_results() -> None:
    """Clear stashed search results."""
    _stashed_search_results.set(None)


def _is_page_in_allowed_ranges(doc_id: str, page_num: int) -> bool:
    """Check if a page falls within the allowed page ranges.
    
    Args:
        doc_id: Document ID
        page_num: Page number (1-indexed as returned by provenance)
        
    Returns:
        True if no ranges set (allow all), or if page is within an allowed range
    """
    ranges = get_allowed_page_ranges()
    if not ranges:
        return True  # No filtering
    
    # Convert to 0-indexed for comparison with sub_document ranges
    page_idx = page_num - 1 if page_num else -1
    
    for r in ranges:
        if r.get("documentId") == doc_id:
            start = r.get("startPage", 0)
            end = r.get("endPage", float("inf"))
            if start <= page_idx <= end:
                return True
    
    return False


def _get_backend_client() -> httpx.Client:
    """Get a configured HTTP client for the Orchard backend."""
    settings = get_settings()
    return httpx.Client(
        base_url=settings.orchard_server_url,
        timeout=30.0,
    )


@tool
def get_corpus_index(matter_id: str) -> List[Dict[str, Any]]:
    """Get summaries of all documents in a matter, including sub-document breakdown.
    
    Use this first to understand what documents are available before searching.
    Returns a list of document summaries including title, type, page count,
    and a breakdown of sub-documents within each bundle.
    
    Args:
        matter_id: The ID of the matter to get documents for
        
    Returns:
        List of document summaries with id, title, filename, status, page_count,
        and sub_documents list for each bundle
    """
    try:
        with _get_backend_client() as client:
            response = client.get(
                "/documents",
                params={"matterId": matter_id, "status": "ragorch-complete"},
            )
            response.raise_for_status()
            documents = response.json()
            
            # Transform to corpus index format
            index = []
            for doc in documents:
                metadata = doc.get("metadata") or {}
                doc_entry = {
                    "id": doc["id"],
                    "filename": doc.get("filename", "Unknown"),
                    "title": doc.get("title", doc.get("filename", "Untitled")),
                    "status": doc.get("status"),
                    "category": doc.get("categoryName", "Unknown"),
                    "page_count": int(doc.get("pageCount", 0)),
                    "created_at": doc.get("createdAt"),
                    "sub_documents": [],
                }
                
                # Fetch sub-documents for this document
                try:
                    sub_docs_response = client.get(f"/documents/{doc['id']}/sub-documents")
                    if sub_docs_response.status_code == 200:
                        sub_docs_data = sub_docs_response.json()
                        sub_docs = sub_docs_data.get("subDocuments", [])
                        
                        # Transform sub-documents to a compact format for the agent
                        doc_entry["sub_documents"] = [
                            {
                                "id": sd.get("subDocId"),
                                "title": sd.get("inferredTitle"),
                                "type": sd.get("subtype"),
                                "category": sd.get("category"),
                                "specialty": sd.get("specialty"),
                                "practitioner": sd.get("practitioner"),
                                "pages": f"{sd.get('startPage', 0) + 1}-{sd.get('endPage', 0) + 1}",
                                "date": sd.get("documentDate"),
                            }
                            for sd in sub_docs
                        ]
                except httpx.HTTPError:
                    # Sub-documents not available, continue without them
                    pass
                
                index.append(doc_entry)
            
            total_sub_docs = sum(len(d.get("sub_documents", [])) for d in index)
            logger.info(
                "Corpus index retrieved: {} documents, {} sub-documents",
                len(index), total_sub_docs,
            )
            return index
            
    except httpx.HTTPError as exc:
        logger.error("Failed to get corpus index: {}", exc)
        return [{"error": f"Failed to retrieve document index: {exc}"}]


@tool
def search_documents(
    query: str,
    document_id: Optional[str] = None,
    top_k: int = 5,
) -> List[Dict[str, Any]]:
    """Search for relevant passages across documents using semantic search.

    Args:
        query: The search query - be specific about what you're looking for
        document_id: Optional - search only within a specific document
        top_k: Number of passages to retrieve (default 5)

    Returns:
        List of content blocks with search results and page images for VLM
    """
    import json
    allowed_docs = get_allowed_document_ids()

    try:
        with _get_backend_client() as client:
            payload = {
                "query": query,
                "topK": top_k,
                "includeImages": False,
                "includePageImages": True,
            }
            if document_id:
                payload["documentId"] = document_id

            response = client.post("/query/search", json=payload)
            response.raise_for_status()
            data = response.json()

            # Transform chunks into a more useful format
            chunks = []
            page_images = []  # Collect images separately
            full_resources = []

            for chunk in data.get("textChunks", []):
                doc_id = chunk.get("document_id")

                # Filter by allowed document IDs if set
                if allowed_docs and doc_id not in allowed_docs:
                    continue

                pages = chunk.get("provenance", {}).get("pages", [])
                page_num = pages[0] if pages else None

                # Filter by allowed page ranges (sub-document filtering)
                if not _is_page_in_allowed_ranges(doc_id, page_num):
                    continue

                # Build sub-document context if available
                sub_doc = None
                if chunk.get("sub_doc_id"):
                    # Calculate position within sub-document (1-indexed for display)
                    page_in_subdoc = None
                    if page_num is not None and chunk.get("sub_doc_start_page") is not None:
                        page_in_subdoc = (page_num - 1) - chunk.get("sub_doc_start_page") + 1

                    sub_doc = {
                        "title": chunk.get("sub_doc_title"),
                        "type": chunk.get("sub_doc_subtype"),
                        "category": chunk.get("sub_doc_category"),
                        "specialty": chunk.get("sub_doc_specialty"),
                        "practitioner": chunk.get("sub_doc_practitioner"),
                        "date": chunk.get("sub_doc_date"),
                        "page_in_subdoc": page_in_subdoc,
                        "subdoc_pages": chunk.get("sub_doc_page_count"),
                    }

                # Metadata for text content
                chunk_entry = {
                    "document_id": doc_id,
                    "document_title": chunk.get("document_title") or chunk.get("filename"),
                    "page": page_num,
                    "total_pages": chunk.get("total_pages"),
                    "similarity": chunk.get("similarity", 0),
                }

                if sub_doc:
                    chunk_entry["sub_document"] = sub_doc

                chunks.append(chunk_entry)

                # Collect page image if available
                page_image = chunk.get("page_image")
                if page_image:
                    page_images.append(page_image)

                # Full resource for System (page-level only for history)
                full_resources.append({
                    "document_id": doc_id,
                    "document_title": chunk.get("document_title"),
                    "page": page_num,
                })

            # Stash full resources for the graph to pick up
            _stashed_search_results.set(full_resources)

            logger.info(
                "Search completed: query='{}', results={}, images={}, filtered_by_docs={}",
                query[:50],
                len(chunks),
                len(page_images),
                bool(allowed_docs),
            )

            # Build multimodal content blocks for VLM
            content: List[Dict[str, Any]] = [
                {
                    "type": "text",
                    "text": json.dumps({
                        "success": True,
                        "query": query,
                        "result_count": len(chunks),
                        "chunks": chunks,
                    }),
                }
            ]

            # Add images as proper content blocks
            for img in page_images:
                content.append({
                    "type": "image_url",
                    "image_url": {"url": f"data:image/png;base64,{img}"}
                })

            return content

    except httpx.HTTPError as exc:
        logger.error("Search failed: {}", exc)
        return [
            {
                "type": "text",
                "text": json.dumps({
                    "success": False,
                    "query": query,
                    "error": str(exc),
                    "chunks": [],
                }),
            }
        ]


@tool
def keyword_search(
    matter_id: str,
    query: str,
    document_id: Optional[str] = None,
    limit: int = 20,
) -> List[Dict[str, Any]]:
    """Search for exact text matches across documents (case-insensitive).

    Use this for specific terms that need exact matching rather than semantic similarity:
    - Names: "Dr Wong", "Royal Melbourne Hospital"
    - Dates: "15 March 2022", "15/03/2022"
    - Medical codes: "C6", "L4-L5"
    - Specific phrases that must appear verbatim

    Note: Uses substring matching, so "Wong" matches "Dr Wong said..."
    but also "Wrongful". Use specific, longer terms for precision.

    Args:
        matter_id: The ID of the matter (required - search is scoped to this matter only)
        query: The exact text to search for
        document_id: Optional - search only within a specific document
        limit: Maximum results to return (default 20, max 100)

    Returns:
        List of content blocks with search results and page images for VLM
    """
    import json
    allowed_docs = get_allowed_document_ids()

    try:
        with _get_backend_client() as client:
            payload = {
                "query": query,
                "matterId": matter_id,
                "limit": limit,
                "includePageImages": True,
            }
            if document_id:
                payload["documentId"] = document_id

            response = client.post("/query/keyword-search", json=payload)
            response.raise_for_status()
            data = response.json()

            chunks = []
            page_images = []

            for chunk in data.get("textChunks", []):
                doc_id = chunk.get("document_id")

                # Filter by allowed document IDs if set
                if allowed_docs and doc_id not in allowed_docs:
                    continue

                pages = chunk.get("provenance", {}).get("pages", [])
                page_num = pages[0] if pages else None

                # Filter by allowed page ranges (sub-document filtering)
                if not _is_page_in_allowed_ranges(doc_id, page_num):
                    continue

                # Build sub-document context if available
                sub_doc = None
                if chunk.get("sub_doc_id"):
                    page_in_subdoc = None
                    if page_num is not None and chunk.get("sub_doc_start_page") is not None:
                        page_in_subdoc = (page_num - 1) - chunk.get("sub_doc_start_page") + 1

                    sub_doc = {
                        "title": chunk.get("sub_doc_title"),
                        "type": chunk.get("sub_doc_subtype"),
                        "category": chunk.get("sub_doc_category"),
                        "specialty": chunk.get("sub_doc_specialty"),
                        "practitioner": chunk.get("sub_doc_practitioner"),
                        "date": chunk.get("sub_doc_date"),
                        "page_in_subdoc": page_in_subdoc,
                        "subdoc_pages": chunk.get("sub_doc_page_count"),
                    }

                chunk_entry = {
                    "document_id": doc_id,
                    "document_title": chunk.get("document_title") or chunk.get("filename"),
                    "page": page_num,
                    "total_pages": chunk.get("total_pages"),
                }

                if sub_doc:
                    chunk_entry["sub_document"] = sub_doc

                chunks.append(chunk_entry)

                # Collect page image if available
                page_image = chunk.get("page_image")
                if page_image:
                    page_images.append(page_image)

            logger.info(
                "Keyword search completed: query='{}', results={}, images={}, filtered_by_docs={}",
                query[:50],
                len(chunks),
                len(page_images),
                bool(allowed_docs),
            )

            # Build multimodal content blocks for VLM
            content: List[Dict[str, Any]] = [
                {
                    "type": "text",
                    "text": json.dumps({
                        "success": True,
                        "query": query,
                        "result_count": len(chunks),
                        "chunks": chunks,
                    }),
                }
            ]

            for img in page_images:
                content.append({
                    "type": "image_url",
                    "image_url": {"url": f"data:image/png;base64,{img}"}
                })

            return content

    except httpx.HTTPError as exc:
        logger.error("Keyword search failed: {}", exc)
        return [
            {
                "type": "text",
                "text": json.dumps({
                    "success": False,
                    "query": query,
                    "error": str(exc),
                    "chunks": [],
                }),
            }
        ]


@tool
def view_page(document_id: str, page_number: int) -> List[Dict[str, Any]]:
    """Get a page image for visual analysis.

    Use this when you need to see charts, handwriting, tables, or visual layout
    that might not be captured well in the text extraction.

    Args:
        document_id: The ID of the document
        page_number: The page number (1-indexed)

    Returns:
        List of content blocks with page metadata and image for VLM
    """
    import json
    try:
        with _get_backend_client() as client:
            response = client.post(
                "/spans/pages",
                json={"pages": [{"documentId": document_id, "page": page_number}]},
            )
            response.raise_for_status()
            data = response.json()
            pages = data.get("pages", [])
            page_asset = pages[0] if pages else None
            page_image = page_asset.get("pageImage") if page_asset else None

            if not page_image:
                return [
                    {
                        "type": "text",
                        "text": json.dumps({
                            "success": False,
                            "document_id": document_id,
                            "page_number": page_number,
                            "error": "Page image not available",
                        }),
                    }
                ]

            logger.info(
                "Page image retrieved: doc={}, page={}",
                document_id,
                page_number,
            )

            return [
                {
                    "type": "text",
                    "text": json.dumps({
                        "success": True,
                        "document_id": document_id,
                        "page_number": page_number,
                    }),
                },
                {
                    "type": "image_url",
                    "image_url": {"url": f"data:image/png;base64,{page_image}"}
                }
            ]

    except httpx.HTTPError as exc:
        logger.error("Failed to get page image: {}", exc)
        return [
            {
                "type": "text",
                "text": json.dumps({
                    "success": False,
                    "document_id": document_id,
                    "page_number": page_number,
                    "error": str(exc),
                }),
            }
        ]


@tool
def get_page_text(document_id: str, page_number: int) -> Dict[str, Any]:
    """Get the full text content of a specific page.
    
    Use this when you need the complete text from a page rather than
    just the search-matched snippets.
    
    Args:
        document_id: The ID of the document
        page_number: The page number (1-indexed)
        
    Returns:
        Dictionary with the page text content
    """
    try:
        with _get_backend_client() as client:
            response = client.get(
                f"/documents/{document_id}/pages/{page_number}",
            )
            response.raise_for_status()
            data = response.json()
            
            logger.info(
                "Page text retrieved: doc={}, page={}",
                document_id,
                page_number,
            )
            
            return {
                "success": True,
                "document_id": document_id,
                "page_number": page_number,
                "text": data.get("text", ""),
                "markdown": data.get("markdown"),
            }
            
    except httpx.HTTPError as exc:
        logger.error("Failed to get page text: {}", exc)
        return {
            "success": False,
            "document_id": document_id,
            "page_number": page_number,
            "error": str(exc),
        }


# List of all tools for the agent
AGENT_TOOLS = [
    get_corpus_index,
    search_documents,
    keyword_search,
    view_page,
]

# Sheldon search phase — no view_page (generation step fetches spans directly)
SHELDON_SEARCH_TOOLS = [
    get_corpus_index,
    search_documents,
    keyword_search,
]


__all__ = [
    "get_corpus_index",
    "search_documents",
    "keyword_search",
    "view_page",
    "AGENT_TOOLS",
    "set_allowed_document_ids",
    "get_allowed_document_ids",
    "set_allowed_page_ranges",
    "get_allowed_page_ranges",
]


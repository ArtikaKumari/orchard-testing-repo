"""Server-side orchestrated fact extraction pipeline.

This module replaces the agentic approach with a structured pipeline:
1. Parse search terms from fact-query
2. Run all searches server-side (no rasters, just page references)
3. Deduplicate and rank pages
4. Fetch rasters only for top N pages
5. Single LLM call with extraction prompt + rasters
6. Parse structured response
"""
from __future__ import annotations

import asyncio
from dataclasses import dataclass
from typing import Any, Dict, List, Optional

import httpx
from langchain_core.messages import HumanMessage
from loguru import logger

from config import get_settings
from agent.llm_client import get_llm_client
from agent.fact_query import FactQuery, FactExtractionResult, RetrievedPage, parse_fact_extraction_response


@dataclass
class PageReference:
    """A reference to a specific page in a document."""
    document_id: str
    page: int
    document_title: Optional[str] = None
    similarity: float = 0.0


@dataclass
class PageWithRaster(PageReference):
    """A page reference with its raster image."""
    raster_base64: Optional[str] = None


async def run_semantic_searches(
    search_terms: List[str],
    matter_id: str,
    top_k_per_search: int = 5,
) -> List[PageReference]:
    """Run semantic searches and return page references (no rasters).

    Args:
        search_terms: List of semantic search queries
        matter_id: Matter ID to scope the search (used to filter documents)
        top_k_per_search: Number of results per search

    Returns:
        List of PageReference objects
    """
    settings = get_settings()
    pages: List[PageReference] = []

    async with httpx.AsyncClient(timeout=30.0) as client:
        # First get documents for this matter to filter results
        docs_response = await client.get(
            f"{settings.orchard_server_url}/documents",
            params={"matterId": matter_id, "status": "ragorch-complete"},
        )
        docs_response.raise_for_status()
        documents = docs_response.json()
        doc_ids = {doc["id"] for doc in documents}
        doc_titles = {doc["id"]: doc.get("title", doc.get("filename", "Unknown")) for doc in documents}

        if not doc_ids:
            logger.warning("No documents found for matter {}", matter_id)
            return []

        # Run searches in parallel
        async def search_one(query: str) -> List[PageReference]:
            try:
                response = await client.post(
                    f"{settings.orchard_server_url}/query/search",
                    json={
                        "query": query,
                        "topK": top_k_per_search,
                        "includeImages": False,
                        "includePageImages": False,  # No rasters
                    },
                )
                response.raise_for_status()
                data = response.json()

                results = []
                for chunk in data.get("textChunks", []):
                    doc_id = chunk.get("document_id")
                    if doc_id not in doc_ids:
                        continue
                    page_num = chunk.get("provenance", {}).get("pages", [None])[0]
                    if page_num is None:
                        continue
                    results.append(PageReference(
                        document_id=doc_id,
                        page=page_num,
                        document_title=doc_titles.get(doc_id),
                        similarity=chunk.get("similarity", 0.0),
                    ))
                return results
            except Exception as exc:
                logger.warning("Semantic search failed for '{}': {}", query[:30], exc)
                return []

        tasks = [search_one(term) for term in search_terms]
        results = await asyncio.gather(*tasks)

        for result in results:
            pages.extend(result)

    logger.info("Semantic searches returned {} total page references", len(pages))
    return pages


async def run_keyword_searches(
    search_terms: List[str],
    matter_id: str,
    limit_per_search: int = 10,
) -> List[PageReference]:
    """Run keyword searches and return page references (no rasters).

    Args:
        search_terms: List of keyword search queries
        matter_id: Matter ID to scope the search
        limit_per_search: Number of results per search

    Returns:
        List of PageReference objects
    """
    settings = get_settings()
    pages: List[PageReference] = []

    async with httpx.AsyncClient(timeout=30.0) as client:
        async def search_one(query: str) -> List[PageReference]:
            try:
                response = await client.post(
                    f"{settings.orchard_server_url}/query/keyword-search",
                    json={
                        "query": query,
                        "matterId": matter_id,
                        "limit": limit_per_search,
                        "includePageImages": False,  # No rasters
                    },
                )
                response.raise_for_status()
                data = response.json()

                results = []
                for chunk in data.get("textChunks", []):
                    doc_id = chunk.get("document_id")
                    page_num = chunk.get("provenance", {}).get("pages", [None])[0]
                    if page_num is None:
                        continue
                    results.append(PageReference(
                        document_id=doc_id,
                        page=page_num,
                        document_title=chunk.get("document_title"),
                        similarity=0.5,  # Keyword matches don't have similarity scores
                    ))
                return results
            except Exception as exc:
                logger.warning("Keyword search failed for '{}': {}", query[:30], exc)
                return []

        tasks = [search_one(term) for term in search_terms]
        results = await asyncio.gather(*tasks)

        for result in results:
            pages.extend(result)

    logger.info("Keyword searches returned {} total page references", len(pages))
    return pages


def deduplicate_pages(pages: List[PageReference]) -> List[PageReference]:
    """Deduplicate pages, keeping the one with highest similarity for each (doc, page) pair."""
    seen: Dict[tuple, PageReference] = {}

    for page in pages:
        key = (page.document_id, page.page)
        if key not in seen or page.similarity > seen[key].similarity:
            seen[key] = page

    result = list(seen.values())
    logger.info("Deduplicated {} pages to {} unique pages", len(pages), len(result))
    return result


async def rank_pages(
    pages: List[PageReference],
    query_text: str,
    top_k: int = 15,
) -> List[PageReference]:
    """Rank pages by relevance to the query using the page-rank endpoint.

    Args:
        pages: List of page references to rank
        query_text: The question to rank against
        top_k: Number of top pages to return

    Returns:
        Top K pages sorted by relevance
    """
    if not pages:
        return []

    settings = get_settings()

    # Prepare candidates for the ranking endpoint
    candidates = [
        {"document_id": p.document_id, "page": p.page}
        for p in pages
    ]

    async with httpx.AsyncClient(timeout=30.0) as client:
        try:
            response = await client.post(
                f"{settings.orchard_server_url}/query/page-rank",
                json={
                    "queryText": query_text,
                    "pageCandidates": candidates,
                    "topK": top_k,
                },
            )
            response.raise_for_status()
            data = response.json()

            # Build lookup for document titles
            title_lookup = {(p.document_id, p.page): p.document_title for p in pages}

            ranked = []
            for item in data.get("pages", []):
                doc_id = item.get("documentId")
                page = item.get("page")
                score = item.get("score", 0.0)
                ranked.append(PageReference(
                    document_id=doc_id,
                    page=page,
                    document_title=title_lookup.get((doc_id, page)),
                    similarity=score,
                ))

            logger.info("Ranked {} pages, returning top {}", len(candidates), len(ranked))
            return ranked

        except Exception as exc:
            logger.warning("Page ranking failed, falling back to similarity sort: {}", exc)
            # Fallback: sort by original similarity
            sorted_pages = sorted(pages, key=lambda p: p.similarity, reverse=True)
            return sorted_pages[:top_k]


async def fetch_page_rasters(
    pages: List[PageReference],
) -> List[PageWithRaster]:
    """Fetch raster images for the given pages using batch endpoint.

    Args:
        pages: List of page references

    Returns:
        List of PageWithRaster objects with raster data
    """
    if not pages:
        return []

    settings = get_settings()

    # Build request payload
    page_requests = [
        {"document_id": p.document_id, "page": p.page}
        for p in pages
    ]

    async with httpx.AsyncClient(timeout=120.0) as client:
        try:
            response = await client.post(
                f"{settings.orchard_server_url}/documents/page-rasters",
                json={"pages": page_requests},
            )
            response.raise_for_status()
            data = response.json()

            # Build lookup for document titles
            title_lookup = {(p.document_id, p.page): p.document_title for p in pages}
            sim_lookup = {(p.document_id, p.page): p.similarity for p in pages}

            results = []
            for item in data.get("pages", []):
                doc_id = item.get("document_id")
                page_num = item.get("page")
                raster = item.get("raster")

                results.append(PageWithRaster(
                    document_id=doc_id,
                    page=page_num,
                    document_title=title_lookup.get((doc_id, page_num)),
                    similarity=sim_lookup.get((doc_id, page_num), 0.0),
                    raster_base64=raster,
                ))

            # Filter out pages without rasters
            with_rasters = [r for r in results if r.raster_base64]
            logger.info("Fetched rasters for {} of {} pages", len(with_rasters), len(pages))
            return with_rasters

        except Exception as exc:
            logger.error("Failed to fetch page rasters: {}", exc)
            return []


def build_extraction_prompt(fact_query: FactQuery, matter_id: str) -> str:
    """Build the extraction prompt (text portion only)."""
    # Use the prompt template but strip the search instructions
    # since we've already done the searching
    prompt = f"""## Fact Extraction: {fact_query.question}

### Context
You are extracting facts from medicolegal documents. The relevant pages have been retrieved and are shown as images below.

### Task
Review ALL the page images carefully and extract facts that answer this question:
**{fact_query.question}**

### Response Format
Return your findings as JSON:

```json
{{
  "facts": [
    {{
      "statement": "Complete, self-contained sentence stating a single fact",
      "confidence": "high|medium|low"
    }}
  ],
  "not_found": "Description of what was sought but not found" | null
}}
```

### Extraction Guidelines
- Each statement must be independently citable and self-contained
- Use specific names, dates, and details exactly as found in the documents
- Do not infer or assume beyond documented information
- If information is absent from the provided pages, report that in not_found
- Use formal language suitable for medicolegal reports
- Extract ALL relevant facts from the pages, not just the first one found

### Important
- Review EVERY page image provided
- Facts should be complete sentences that can stand alone
- If the same information appears in multiple pages, extract it once with the most complete version
"""
    return prompt


def build_multimodal_message(
    prompt: str,
    pages: List[PageWithRaster],
) -> HumanMessage:
    """Build a multimodal message with text prompt and page images."""
    content = [{"type": "text", "text": prompt}]

    for page in pages:
        if page.raster_base64:
            # Add page context
            page_label = f"Page {page.page}"
            if page.document_title:
                page_label = f"{page.document_title} - {page_label}"

            content.append({
                "type": "text",
                "text": f"\n---\n**{page_label}**\n"
            })
            content.append({
                "type": "image_url",
                "image_url": {
                    "url": f"data:image/png;base64,{page.raster_base64}",
                    "detail": "high",
                }
            })

    return HumanMessage(content=content)


async def extract_facts_pipeline(
    fact_query: FactQuery,
    matter_id: str,
    model: Optional[str] = None,
    max_pages: int = 12,
    top_k_per_search: int = 5,
) -> FactExtractionResult:
    """Run the full fact extraction pipeline.

    Args:
        fact_query: The fact-query definition
        matter_id: Matter ID to extract facts from
        model: Optional model override
        max_pages: Maximum pages to send to LLM
        top_k_per_search: Results per individual search

    Returns:
        FactExtractionResult with extracted facts
    """
    # 1. Parse search terms
    search_terms = fact_query.search_terms or {}
    semantic_terms = search_terms.get("semantic", [])
    keyword_terms = search_terms.get("keyword", [])

    logger.info(
        "Starting extraction for '{}': {} semantic terms, {} keyword terms",
        fact_query.query_code,
        len(semantic_terms),
        len(keyword_terms),
    )

    # 2. Run searches in parallel (no rasters)
    semantic_task = run_semantic_searches(semantic_terms, matter_id, top_k_per_search)
    keyword_task = run_keyword_searches(keyword_terms, matter_id, top_k_per_search)

    semantic_pages, keyword_pages = await asyncio.gather(semantic_task, keyword_task)
    all_pages = semantic_pages + keyword_pages

    if not all_pages:
        logger.warning("No pages found for query '{}'", fact_query.query_code)
        return FactExtractionResult(
            facts=[],
            not_found=f"No relevant pages found in the corpus for: {fact_query.question}",
        )

    # 3. Deduplicate
    unique_pages = deduplicate_pages(all_pages)

    # 4. Rank pages by question relevance
    ranked_pages = await rank_pages(unique_pages, fact_query.question, max_pages)

    # 5. Fetch rasters for top pages
    pages_with_rasters = await fetch_page_rasters(ranked_pages)

    if not pages_with_rasters:
        logger.warning("No rasters available for query '{}'", fact_query.query_code)
        return FactExtractionResult(
            facts=[],
            not_found=f"Found {len(ranked_pages)} relevant pages but could not load their images.",
        )

    # 6. Build prompt and multimodal message
    prompt = build_extraction_prompt(fact_query, matter_id)
    message = build_multimodal_message(prompt, pages_with_rasters)

    logger.info(
        "Sending {} pages to LLM for extraction (query: {})",
        len(pages_with_rasters),
        fact_query.query_code,
    )

    # 7. Call LLM
    llm_client = get_llm_client()
    model_instance = llm_client.model

    # Override model if specified
    if model:
        from langchain_openai import ChatOpenAI
        settings = get_settings()
        model_instance = ChatOpenAI(
            model=model,
            openai_api_key=settings.openrouter_api_key,
            openai_api_base=settings.openrouter_base_url,
            temperature=0,
            max_retries=2,
            request_timeout=120,
        )

    try:
        response = await model_instance.ainvoke([message])
        response_text = response.content
    except Exception as exc:
        logger.error("LLM call failed for '{}': {}", fact_query.query_code, exc)
        return FactExtractionResult(
            facts=[],
            not_found=f"LLM extraction failed: {exc}",
        )

    # 8. Parse response
    result = parse_fact_extraction_response(response_text)

    # 9. Attach retrieved pages to result
    retrieved_pages = [
        RetrievedPage(
            document_id=p.document_id,
            page=p.page,
            document_title=p.document_title,
        )
        for p in ranked_pages
    ]

    logger.info(
        "Extraction complete for '{}': {} facts, {} pages, not_found={}",
        fact_query.query_code,
        len(result.facts),
        len(retrieved_pages),
        bool(result.not_found),
    )

    return FactExtractionResult(
        facts=result.facts,
        not_found=result.not_found,
        retrieved_pages=retrieved_pages,
    )

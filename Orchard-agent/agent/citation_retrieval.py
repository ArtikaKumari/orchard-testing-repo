"""Citation retrieval using Page-Level RAG and VLM."""
from __future__ import annotations

import json
import re
import asyncio
from typing import Any, AsyncGenerator, List, Dict, Optional, Literal

import httpx
from langchain_openai import ChatOpenAI
from langchain_core.messages import HumanMessage
from loguru import logger

from agent.utils.sentence_splitter import split_into_sentences, split_into_paragraphs, Sentence
from agent.prompt_loader import get_prompt
from config import get_settings
from models.schemas import RetrievedResource


def _build_span_lookup(pages: List[RetrievedResource]) -> str:
    """Build span lookup table for citation prompt."""
    lines: List[str] = []
    for p in pages:
        if p.spans:
            for span in p.spans:  # type: ignore
                sid = span.get("span_id") or span.get("spanId")
                stext = span.get("text", "").strip()
                if sid and stext:
                    lines.append(f"[{sid}] {stext}")
    return "\n".join(lines)


def build_vlm_citation_prompt(
    segment: str,
    pages: List[RetrievedResource],
    prompt_template: str,
) -> List[Dict[str, Any]]:
    """Build VLM prompt with page images and span candidates."""

    # Build span lookup and render template
    span_lookup = _build_span_lookup(pages)
    rendered = prompt_template.replace("{segment}", segment).replace("{span_lookup}", span_lookup)

    content: List[Dict[str, Any]] = [
        {
            "type": "text",
            "text": rendered,
        }
    ]

    # Add images
    for p in pages:
        if p.page_image:
            content.append({
                "type": "image_url",
                "image_url": {
                    "url": f"data:image/png;base64,{p.page_image}"
                }
            })

    return content


def _is_heading_like(text: str) -> bool:
    """Heuristic to skip headings for citation retrieval."""
    stripped = text.strip()
    if not stripped:
        return True
    if stripped.startswith("#"):
        return True
    if stripped.endswith(":") and len(stripped) <= 80:
        return True
    if len(stripped) <= 60 and re.fullmatch(r"[A-Z0-9\s\-:()\/]+", stripped):
        return True
    if re.match(r"^\d+(\.\d+)*\.?\s+[A-Z].*", stripped) and len(stripped) <= 80:
        return True
    return False


def _build_sheldon_span_lookup(pages: List[RetrievedResource]) -> str:
    """Build span lookup table grouped by page (no document IDs)."""
    lines: List[str] = []
    for idx, page in enumerate(pages, start=1):
        lines.append(f"PAGE {idx}")
        spans = page.spans or []
        for span in spans:  # type: ignore
            span_id = span.get("span_id") or span.get("spanId")
            span_text = span.get("text", "").strip()
            if span_id and span_text:
                lines.append(f"[{span_id}] {span_text}")
        lines.append("")  # blank line between pages
    return "\n".join(lines).strip()


def build_sheldon_citation_prompt(
    paragraph: str,
    pages: List[RetrievedResource],
    prompt_template: str,
) -> List[Dict[str, Any]]:
    """Build Sheldon Mode VLM prompt with page images and span lookup."""
    lookup_text = _build_sheldon_span_lookup(pages)
    rendered = prompt_template.replace("{paragraph}", paragraph).replace("{span_lookup}", lookup_text)

    content: List[Dict[str, Any]] = [
        {
            "type": "text",
            "text": rendered,
        }
    ]

    for page in pages:
        if page.page_image:
            content.append({
                "type": "image_url",
                "image_url": {
                    "url": f"data:image/png;base64,{page.page_image}"
                }
            })

    return content


async def fetch_thread_pages(thread_id: str) -> list[dict[str, Any]]:
    """Fetch aggregated retrieved pages for a thread."""
    settings = get_settings()
    url = f"{settings.orchard_server_url}/chat/threads/{thread_id}/retrieved-pages"
    async with httpx.AsyncClient(timeout=30.0) as client:
        response = await client.get(url, params={"limit": 200})
        response.raise_for_status()
        data = response.json()
    return data.get("pages", [])


async def rank_pages_for_query(
    query_text: str,
    candidates: list[dict[str, Any]],
    top_k: int,
    client: httpx.AsyncClient | None = None,
) -> list[dict[str, Any]]:
    """Rank candidate pages using the server-side page-rank endpoint."""
    settings = get_settings()
    url = f"{settings.orchard_server_url}/query/page-rank"
    if client is None:
        async with httpx.AsyncClient(timeout=30.0) as session:
            response = await session.post(url, json={
                "queryText": query_text,
                "pageCandidates": candidates,
                "topK": top_k,
            })
            response.raise_for_status()
            data = response.json()
    else:
        response = await client.post(url, json={
            "queryText": query_text,
            "pageCandidates": candidates,
            "topK": top_k,
        })
        response.raise_for_status()
        data = response.json()

    ranked = data.get("pages", [])
    if not ranked:
        return []

    # Merge document titles from candidates for convenience
    title_map = {
        f"{item.get('documentId')}:{item.get('page')}": item.get("documentTitle")
        for item in candidates
    }
    return [
        {
            "documentId": row.get("documentId"),
            "page": row.get("page"),
            "documentTitle": title_map.get(f"{row.get('documentId')}:{row.get('page')}"),
        }
        for row in ranked
        if row.get("documentId") and row.get("page")
    ]


async def fetch_page_assets(
    pages: list[dict[str, Any]],
    client: httpx.AsyncClient,
) -> list[dict[str, Any]]:
    """Fetch page images and spans for the provided pages."""
    settings = get_settings()
    url = f"{settings.orchard_server_url}/spans/pages"
    response = await client.post(url, json={"pages": pages})
    response.raise_for_status()
    data = response.json()
    return data.get("pages", [])


def _parse_span_ids_from_response(response_text: str) -> list[str]:
    """Parse span IDs from VLM response.

    Expected format: paragraph text with [[span:SPAN_ID_1,SPAN_ID_2]] citations inline.
    The prompt asks VLM to insert citations like [[span:span-001,span-002]] after sentences.
    """
    if not response_text or not response_text.strip():
        return []

    # Match [[span:id1,id2,...]] pattern from Sheldon prompt
    span_pattern = r'\[\[span:([^\]]+)\]\]'
    matches = re.findall(span_pattern, response_text)

    # Extract individual span IDs from comma-separated lists
    span_ids = []
    for match in matches:
        for span_id in match.split(','):
            cleaned = span_id.strip()
            if cleaned:
                span_ids.append(cleaned)

    if span_ids:
        return span_ids

    # Fallback: try bare [span-xxx] format (single brackets)
    fallback_pattern = r'\[(span-[^\]]+)\]'
    fallback_matches = re.findall(fallback_pattern, response_text)
    if fallback_matches:
        return [m.strip() for m in fallback_matches if m.strip()]

    return []


async def process_paragraph_sheldon(
    paragraph: Sentence,
    llm: ChatOpenAI,
    loop: asyncio.AbstractEventLoop,
    prompt_template: str,
    thread_pages: list[dict[str, Any]],
    client: httpx.AsyncClient,
    semaphore: asyncio.Semaphore,
    top_k: int = 10,
) -> dict[str, Any]:
    """Process a paragraph to find supporting span IDs.
    
    Returns structured data with original paragraph text and list of span IDs.
    """
    if not thread_pages:
        logger.warning("No thread pages available for paragraph {}", paragraph.id)
        return {"index": paragraph.id, "text": paragraph.text, "spanIds": []}

    try:
        async with semaphore:
            ranked_pages = await rank_pages_for_query(paragraph.text, thread_pages, top_k, client=client)
            if not ranked_pages:
                return {"index": paragraph.id, "text": paragraph.text, "spanIds": []}

            assets = await fetch_page_assets(ranked_pages, client)
            if not assets:
                return {"index": paragraph.id, "text": paragraph.text, "spanIds": []}

            retrieved_pages = [
                RetrievedResource(
                    document_id=page["documentId"],
                    document_title=page.get("documentTitle"),
                    page=page["page"],
                    page_image=page.get("pageImage"),
                    spans=[
                        {
                            "span_id": span.get("spanId"),
                            "text": span.get("text", ""),
                        }
                        for span in page.get("spans", [])
                    ],
                )
                for page in assets
            ]

            content = build_sheldon_citation_prompt(paragraph.text, retrieved_pages, prompt_template)
            message = HumanMessage(content=content)
            response = await llm.ainvoke([message])
            content_str = response.content

        if isinstance(content_str, str) and content_str.strip():
            span_ids = _parse_span_ids_from_response(content_str)
            logger.info("Sheldon paragraph {} got {} span IDs", paragraph.id, len(span_ids))
            return {"index": paragraph.id, "text": paragraph.text, "spanIds": span_ids}
    except Exception as e:
        logger.error("Sheldon VLM call failed for paragraph {}: {}", paragraph.id, e)

    return {"index": paragraph.id, "text": paragraph.text, "spanIds": []}


async def process_segment(
    segment: dict,
    resources: list[RetrievedResource],
    llm: ChatOpenAI,
    loop: asyncio.AbstractEventLoop,
    client: httpx.AsyncClient,
    prompt_template: str,
) -> dict[str, Any] | None:
    """Process a single text segment (sentence or paragraph) to find citations."""
    logger.info("Processing segment {}: '{}'", segment.get("id"), segment.get("text", "")[:80])

    candidates = [
        {
            "documentId": r.document_id,
            "documentTitle": r.document_title,
            "page": r.page,
        }
        for r in resources
        if r.document_id and r.page
    ]
    logger.info("Built {} candidates from {} resources", len(candidates), len(resources))

    if not candidates:
        logger.warning("No candidate pages found for segment {}", segment.get("id"))
        return None

    ranked_pages = await rank_pages_for_query(segment["text"], candidates, top_k=3, client=client)
    logger.info("Ranked pages result: {} pages", len(ranked_pages) if ranked_pages else 0)

    if not ranked_pages:
        logger.warning("No ranked pages found for segment {}", segment.get("id"))
        return None

    assets = await fetch_page_assets(ranked_pages, client)
    logger.info("Fetched assets: {} pages with data", len(assets) if assets else 0)

    if not assets:
        logger.warning("No page assets found for segment {}", segment.get("id"))
        return None

    top_pages = [
        RetrievedResource(
            document_id=page["documentId"],
            document_title=page.get("documentTitle"),
            page=page["page"],
            page_image=page.get("pageImage"),
            spans=[
                {
                    "span_id": span.get("spanId"),
                    "text": span.get("text", ""),
                }
                for span in page.get("spans", [])
            ],
        )
        for page in assets
    ]

    # 3. Call VLM
    try:
        # Construct message manually for VLM
        content = build_vlm_citation_prompt(segment["text"], top_pages, prompt_template)
        message = HumanMessage(content=content)
        
        response = await llm.ainvoke([message])
        content_str = response.content
        
        logger.info(f"VLM Response: {content_str[:200]}...")
        
        # Parse JSON
        json_match = re.search(r'\{[\s\S]*\}', str(content_str))
        if json_match:
            json_str = json_match.group(0)
            data = json.loads(json_str)
            evidence_ids = data.get("evidence", [])
            logger.info("Parsed evidence IDs: {}", evidence_ids)

            # Map back to citation object
            refs = []
            seen_pages = set()
            
            for pid in evidence_ids:
                # Find which page this span belongs to
                for p in top_pages:
                    # Check if span is in p.spans
                    if hasattr(p, "spans") and p.spans: # type: ignore
                        for s in p.spans: # type: ignore
                            if s.get("span_id") == pid:
                                # Found it
                                key = (p.document_id, p.page)
                                if key not in seen_pages:
                                    refs.append({
                                        "document_id": p.document_id,
                                        "document_title": p.document_title,
                                        "page": p.page,
                                        "span_ids": [pid] # Start list
                                    })
                                    seen_pages.add(key)
                                else:
                                    # Append to existing ref
                                    for ref in refs:
                                        if ref["document_id"] == p.document_id and ref["page"] == p.page:
                                            if pid not in ref["span_ids"]:
                                                ref["span_ids"].append(pid)
                                            break
            
            logger.info("Mapped {} evidence IDs to {} refs", len(evidence_ids), len(refs))

            if refs:
                return {
                    "sentence_index": segment["index"],
                    "sentence_text": segment["text"],
                    "refs": refs
                }
            elif evidence_ids:
                # Log available spans for debugging
                available_spans = []
                for p in top_pages:
                    if p.spans:
                        for s in p.spans:  # type: ignore
                            available_spans.append(s.get("span_id"))
                logger.warning("Evidence IDs {} not found in available spans: {}", evidence_ids, available_spans[:20])

    except Exception as e:
        logger.error(f"VLM call failed for segment {segment['id']}: {e}")
        
    return None


async def retrieve_citations(
    prose: str,
    retrieved_resources: list[RetrievedResource],
    model: str | None = None,
    granularity: Literal["sentence", "paragraph"] = "sentence",
) -> AsyncGenerator[dict[str, Any], None]:
    """Run citation retrieval on prose using retrieved resources.
    
    Args:
        prose: The text to find citations for
        retrieved_resources: List of resources (pages) to search within
        model: Optional model override
        granularity: "sentence" (default) or "paragraph" level citations
    """
    unit_name = "paragraphs" if granularity == "paragraph" else "sentences"
    yield {"type": "status", "message": f"Analyzing {unit_name}..."}

    if not prose.strip() or not retrieved_resources:
        yield {"type": "done", "citations": []}
        return

    # DEBUG: Inspect resources
    if retrieved_resources:
        first = retrieved_resources[0]
        logger.info(f"First resource: doc={first.document_id}, page={first.page}, has_embedding={bool(first.embedding)}, embedding_type={type(first.embedding)}")
        if first.embedding:
            logger.info(f"Embedding sample: {first.embedding[:5]}")

    try:
        # Step 1: Split prose into segments (sentences or paragraphs)
        if granularity == "paragraph":
            split_result = split_into_paragraphs(prose)
        else:
            split_result = split_into_sentences(prose)
            
        segments = [{"id": s.id, "text": s.text, "index": i} for i, s in enumerate(split_result)]

        if not segments:
            yield {"type": "done", "citations": []}
            return

        logger.info("Split prose into {} {}", len(segments), unit_name)

        # Load prompt template from database
        prompt_template = get_prompt("citation_retrieval")

        # Setup LLM
        settings = get_settings()
        llm = ChatOpenAI(
            model=model or settings.default_model,
            openai_api_base=settings.openrouter_base_url,
            openai_api_key=settings.openrouter_api_key,
            temperature=0,
            max_tokens=1000,
        )

        loop = asyncio.get_running_loop()
        tasks = []

        async with httpx.AsyncClient(timeout=30.0) as client:
            # Process segments in parallel
            for s in segments:
                tasks.append(process_segment(s, retrieved_resources, llm, loop, client, prompt_template))

            results = await asyncio.gather(*tasks)
        
        valid_citations = [r for r in results if r is not None]
        
        yield {"type": "done", "citations": valid_citations}

    except Exception as e:
        logger.exception("Citation retrieval error: {}", e)
        yield {"type": "error", "error": str(e)}


async def retrieve_sheldon_citations(
    prose: str,
    retrieved_resources: list[RetrievedResource],
    model: str | None = None,
    thread_id: str | None = None,
) -> AsyncGenerator[dict[str, Any], None]:
    """Run Sheldon Mode citation retrieval on prose.
    
    Returns structured paragraph data with span IDs instead of annotated prose.
    """
    yield {"type": "status", "message": "Analyzing paragraphs..."}

    if not prose.strip():
        yield {"type": "done", "sheldon_paragraphs": []}
        return

    settings = get_settings()

    try:
        thread_pages = []
        if thread_id:
            thread_pages = await fetch_thread_pages(thread_id)

        if not thread_pages and retrieved_resources:
            thread_pages = [
                {
                    "documentId": r.document_id,
                    "documentTitle": r.document_title,
                    "page": r.page,
                }
                for r in retrieved_resources
            ]

        if not thread_pages:
            yield {"type": "done", "sheldon_paragraphs": []}
            return

        paragraphs = split_into_paragraphs(prose)
        if not paragraphs:
            yield {"type": "done", "sheldon_paragraphs": []}
            return

        prompt_template = get_prompt("sheldon_citation_retrieval")

        max_concurrency = min(8, len(paragraphs)) if paragraphs else 1
        llm = ChatOpenAI(
            model=model or settings.default_model,
            openai_api_base=settings.openrouter_base_url,
            openai_api_key=settings.openrouter_api_key,
            temperature=0,
            max_tokens=1200,
        )

        loop = asyncio.get_running_loop()
        semaphore = asyncio.Semaphore(max_concurrency)
        tasks: List[asyncio.Task] = []
        # Store structured results: { paragraph_id: { text, spanIds } }
        results: Dict[str, dict[str, Any]] = {}

        async with httpx.AsyncClient(timeout=30.0) as client:
            for idx, paragraph in enumerate(paragraphs):
                if _is_heading_like(paragraph.text):
                    # Headings get no citations
                    results[paragraph.id] = {
                        "index": idx,
                        "text": paragraph.text,
                        "spanIds": [],
                    }
                    continue
                tasks.append(asyncio.create_task(
                    process_paragraph_sheldon(
                        paragraph,
                        llm,
                        loop,
                        prompt_template,
                        thread_pages,
                        client,
                        semaphore,
                        top_k=10,
                    )
                ))

            if tasks:
                for result in await asyncio.gather(*tasks, return_exceptions=True):
                    if isinstance(result, Exception):
                        logger.error("Sheldon paragraph task failed: {}", result)
                        continue
                    if result and isinstance(result, dict):
                        results[result["index"]] = result

        # Build ordered list of paragraphs with their span IDs
        sheldon_paragraphs = []
        for idx, p in enumerate(paragraphs):
            entry = results.get(p.id, {"index": idx, "text": p.text, "spanIds": []})
            # Ensure index is the ordered position
            entry["index"] = idx
            sheldon_paragraphs.append(entry)

        yield {"type": "done", "sheldon_paragraphs": sheldon_paragraphs}

    except Exception as e:
        logger.exception("Sheldon citation retrieval error: {}", e)
        yield {"type": "error", "error": str(e)}


async def retrieve_fact_citations(
    fact_text: str,
    pages: list[dict[str, Any]],
    model: str | None = None,
) -> AsyncGenerator[dict[str, Any], None]:
    """Simple citation retrieval for facts.

    Takes fact text and a list of pages (document_id, page, document_title),
    fetches page assets, calls VLM, returns citations.
    """
    yield {"type": "status", "message": "Fetching page data..."}

    if not fact_text.strip() or not pages:
        yield {"type": "done", "citations": []}
        return

    settings = get_settings()
    prompt_template = get_prompt("citation_retrieval")

    try:
        async with httpx.AsyncClient(timeout=60.0) as client:
            # Fetch page assets (images + spans)
            assets = await fetch_page_assets(pages, client)

            if not assets:
                logger.warning("No page assets returned for fact citation")
                yield {"type": "done", "citations": []}
                return

            logger.info("Fetched {} page assets for fact citation", len(assets))

            # Build resources with spans
            resources = [
                RetrievedResource(
                    document_id=page["documentId"],
                    document_title=page.get("documentTitle"),
                    page=page["page"],
                    page_image=page.get("pageImage"),
                    spans=[
                        {"span_id": s.get("spanId"), "text": s.get("text", "")}
                        for s in page.get("spans", [])
                    ],
                )
                for page in assets
            ]

            # Build prompt
            content = build_vlm_citation_prompt(fact_text, resources, prompt_template)

            yield {"type": "status", "message": "Analyzing sources..."}

            # Call VLM
            llm = ChatOpenAI(
                model=model or settings.default_model,
                openai_api_base=settings.openrouter_base_url,
                openai_api_key=settings.openrouter_api_key,
                temperature=0,
                max_tokens=500,
            )

            message = HumanMessage(content=content)
            response = await llm.ainvoke([message])
            content_str = str(response.content)

            logger.info("VLM response: {}", content_str[:300])

            # Parse JSON
            json_match = re.search(r'\{[\s\S]*\}', content_str)
            if not json_match:
                logger.warning("No JSON found in VLM response")
                yield {"type": "done", "citations": []}
                return

            data = json.loads(json_match.group(0))
            evidence_ids = data.get("evidence", [])
            logger.info("Evidence IDs from VLM: {}", evidence_ids)

            # Map span IDs to page references
            refs = []
            for span_id in evidence_ids:
                for r in resources:
                    if r.spans:
                        for s in r.spans:  # type: ignore
                            if s.get("span_id") == span_id:
                                refs.append({
                                    "document_id": r.document_id,
                                    "document_title": r.document_title,
                                    "page": r.page,
                                    "span_ids": [span_id],
                                })
                                break

            logger.info("Mapped to {} citation refs", len(refs))

            # Return as single citation object (fact = one sentence)
            if refs:
                yield {
                    "type": "done",
                    "citations": [{
                        "sentence_index": 0,
                        "sentence_text": fact_text,
                        "refs": refs,
                    }],
                }
            else:
                yield {"type": "done", "citations": []}

    except Exception as e:
        logger.exception("Fact citation retrieval failed: {}", e)
        yield {"type": "error", "error": str(e)}


__all__ = [
    "retrieve_citations",
    "retrieve_sheldon_citations",
    "retrieve_fact_citations",
]

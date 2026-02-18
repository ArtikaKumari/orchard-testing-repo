"""Cited prose generation using Anthropic's native citation feature.

This module handles the generation phase of Sheldon mode:
1. Fetches spans for retrieved pages
2. Builds custom content document blocks (one block per span)
3. Calls the Anthropic API with citations enabled
4. Maps content_block_location citations to span IDs
5. Streams tokens and emits structured citation data
"""
from __future__ import annotations

from collections import defaultdict
from typing import Any, AsyncGenerator

import httpx
from loguru import logger

from agent.prompt_loader import get_prompt
from config import get_settings

try:
    import anthropic
except ModuleNotFoundError:  # pragma: no cover - exercised in envs without Anthropic SDK
    anthropic = None


async def fetch_spans_for_pages(
    pages: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """Fetch spans for a list of pages from Orchard-server.

    Args:
        pages: List of {document_id, page} dicts.

    Returns:
        List of page dicts with spans: [{documentId, page, spans: [{spanId, text}]}]
    """
    settings = get_settings()
    url = f"{settings.orchard_server_url}/spans/pages"

    request_pages = [
        {"documentId": p["document_id"], "page": p["page"]}
        for p in pages
    ]

    async with httpx.AsyncClient(timeout=30.0) as client:
        response = await client.post(url, json={"pages": request_pages})
        response.raise_for_status()
        return response.json().get("pages", [])


def build_document_blocks(
    page_assets: list[dict[str, Any]],
) -> tuple[list[dict[str, Any]], dict[tuple[int, int], dict[str, Any]]]:
    """Build Anthropic custom content document blocks from page assets.

    Groups spans by source document. Each span becomes one content block
    within its document, enabling block-index-based citation mapping.

    Args:
        page_assets: Pages with spans from fetch_spans_for_pages.

    Returns:
        Tuple of:
        - documents: List of Anthropic document content blocks
        - block_map: {(doc_index, block_index): {spanId, documentId, page}}
    """
    # Group pages by document
    docs: dict[str, list[dict[str, Any]]] = defaultdict(list)
    doc_titles: dict[str, str] = {}

    for page in page_assets:
        doc_id = page.get("documentId", "")
        docs[doc_id].append(page)
        if page.get("documentTitle"):
            doc_titles[doc_id] = page["documentTitle"]

    documents = []
    block_map: dict[tuple[int, int], dict[str, Any]] = {}

    for doc_idx, (doc_id, pages) in enumerate(docs.items()):
        content_blocks = []

        # Sort pages by page number for coherent reading order
        pages.sort(key=lambda p: p.get("page", 0))

        for page in pages:
            page_num = page.get("page", 0)
            for span in page.get("spans", []):
                span_text = span.get("text", "").strip()
                if not span_text:
                    continue

                block_idx = len(content_blocks)
                content_blocks.append({"type": "text", "text": span_text})
                block_map[(doc_idx, block_idx)] = {
                    "spanId": span.get("spanId", ""),
                    "documentId": doc_id,
                    "page": page_num,
                }

        if not content_blocks:
            continue

        title = doc_titles.get(doc_id, f"Document {doc_id[:8]}")
        documents.append({
            "type": "document",
            "source": {
                "type": "content",
                "content": content_blocks,
            },
            "title": title,
            "citations": {"enabled": True},
        })

    logger.info(
        "Built {} document blocks with {} total spans across {} documents",
        sum(len(d["source"]["content"]) for d in documents),
        len(block_map),
        len(documents),
    )

    # Diagnostic: log page distribution in block_map
    page_ranges: dict[int, tuple[int, int]] = {}  # page -> (min_block_idx, max_block_idx)
    for (d_idx, b_idx), info in sorted(block_map.items()):
        p = info["page"]
        if p not in page_ranges:
            page_ranges[p] = (b_idx, b_idx)
        else:
            page_ranges[p] = (page_ranges[p][0], b_idx)
    for p in sorted(page_ranges):
        lo, hi = page_ranges[p]
        logger.debug("  block_map: page {} → block indices {}-{}", p, lo, hi)

    return documents, block_map


def map_citations_to_spans(
    citations: list[Any],
    block_map: dict[tuple[int, int], dict[str, Any]],
) -> list[dict[str, Any]]:
    """Map Anthropic content_block_location citations to span IDs.

    Args:
        citations: List of citation objects from the Anthropic response.
        block_map: Mapping from (doc_index, block_index) to span info.

    Returns:
        List of {citedText, documentId, documentTitle, page, spanIds} dicts.
    """
    mapped = []
    block_map_max = max((b for _, b in block_map.keys()), default=-1) if block_map else -1
    logger.info(
        "Mapping {} citations against block_map with {} entries (max block_idx={})",
        len(citations), len(block_map), block_map_max,
    )

    for i, citation in enumerate(citations):
        cit_type = getattr(citation, "type", "unknown")
        doc_idx = getattr(citation, "document_index", None)
        cited_text = getattr(citation, "cited_text", "")

        # Log raw citation for first 5 + any that fail to map
        if i < 5:
            logger.info(
                "  Citation[{}]: type={}, doc_idx={}, attrs={}",
                i, cit_type, doc_idx,
                {k: getattr(citation, k, None) for k in [
                    "start_block_index", "end_block_index",
                    "start_char_index", "end_char_index",
                    "start_page_number", "end_page_number",
                ]},
            )

        if cit_type != "content_block_location":
            logger.warning(
                "  Citation[{}]: unexpected type '{}', expected 'content_block_location'",
                i, cit_type,
            )

        # Collect all span IDs across the cited block range
        span_ids = []
        doc_id = None
        page = None

        start = getattr(citation, "start_block_index", None)
        end = getattr(citation, "end_block_index", None)

        if start is None or end is None:
            logger.warning(
                "  Citation[{}]: missing block indices (start={}, end={}), type={}",
                i, start, end, cit_type,
            )
            continue

        for block_idx in range(start, end):
            key = (doc_idx, block_idx)
            info = block_map.get(key)
            if info:
                span_ids.append(info["spanId"])
                if doc_id is None:
                    doc_id = info["documentId"]
                    page = info["page"]

        if span_ids:
            if i < 5:
                logger.info(
                    "  Citation[{}]: blocks {}-{} → page {}, {} spans",
                    i, start, end, page, len(span_ids),
                )
            mapped.append({
                "citedText": cited_text,
                "documentId": doc_id,
                "page": page,
                "spanIds": span_ids,
            })
        else:
            logger.warning(
                "  Citation[{}]: doc_idx={} blocks {}-{} not found in block_map (cited: '{}...')",
                i, doc_idx, start, end, cited_text[:60],
            )

    # Summary: page distribution of mapped citations
    page_counts: dict[int, int] = {}
    for m in mapped:
        p = m.get("page")
        page_counts[p] = page_counts.get(p, 0) + 1
    logger.info("Citation page distribution: {}", dict(sorted(page_counts.items())))

    return mapped


async def generate_with_citations(
    task_prompt: str,
    retrieved_resources: list[dict[str, Any]],
    model: str | None = None,
    matter_id: str | None = None,
    max_pages: int = 30,
    use_reasoning: bool = False,
    user_query: str = "",
    has_loi: bool = False,
) -> AsyncGenerator[dict[str, Any], None]:
    """Generate cited prose using Anthropic's native citation feature.

    Yields SSE-compatible event dicts:
    - {"type": "status", "message": "..."}
    - {"type": "token", "token": "..."}
    - {"type": "sheldon_complete", "cited_blocks": [...], "full_text": "..."}
    - {"type": "error", "error": "..."}

    Args:
        task_prompt: The task-specific system prompt (from DB).
        retrieved_resources: Page-level resources from the search phase.
        model: Anthropic model ID for generation.
        matter_id: Current matter ID for context.
    """
    settings = get_settings()
    gen_model = model or settings.sheldon_default_model

    if anthropic is None:
        logger.error("Anthropic SDK is not installed; cannot run cited generation")
        yield {
            "type": "error",
            "error": "Anthropic SDK is not installed on Orchard-agent. Install the 'anthropic' package to enable cited generation.",
        }
        return

    yield {"type": "status", "message": "Fetching source material for cited generation..."}

    # 1. Deduplicate and cap pages
    seen: set[tuple[str, int]] = set()
    unique_resources: list[dict[str, Any]] = []
    for r in retrieved_resources:
        key = (r.get("document_id", ""), r.get("page", 0))
        if key not in seen:
            seen.add(key)
            unique_resources.append(r)

    if len(unique_resources) > max_pages:
        logger.warning(
            "Capping pages: {} unique → {} max",
            len(unique_resources), max_pages,
        )
        unique_resources = unique_resources[:max_pages]

    logger.info(
        "Resources: {} raw → {} unique pages (cap {})",
        len(retrieved_resources), len(unique_resources), max_pages,
    )

    # 2. Fetch spans for retrieved pages
    try:
        page_assets = await fetch_spans_for_pages(unique_resources)
    except Exception as exc:
        logger.error("Failed to fetch spans: {}", exc)
        yield {"type": "error", "error": f"Failed to fetch source spans: {exc}"}
        return

    if not page_assets:
        yield {"type": "error", "error": "No source material found for generation"}
        return

    # 2. Build document blocks and span mapping
    documents, block_map = build_document_blocks(page_assets)

    if not documents:
        yield {"type": "error", "error": "No usable spans in source material"}
        return

    logger.info(
        "Generating with {} documents, {} spans, model={}",
        len(documents), len(block_map), gen_model,
    )
    yield {"type": "status", "message": "Generating response..."}

    # 3. Build the API request
    loi_note = "\n\nNote: The first document provided is the Letter of Instruction from the instructing solicitor. It contains the claimant's details, the nature of the claim, and the specific questions you are asked to address. Use it to orient your response." if has_loi else ""

    if user_query:
        instruction_text = f"User's request: {user_query}\n\nBased on the above source documents, answer the user's request. Cite your sources throughout — the citation system will handle formatting.{loi_note}"
    else:
        instruction_text = f"Based on the above source documents, complete the task described in the system instructions. Cite your sources throughout — the citation system will handle formatting.{loi_note}"

    user_content = [
        *documents,
        {
            "type": "text",
            "text": instruction_text,
        },
    ]

    # 4. Compose system prompt from layers
    try:
        sheldon_system = get_prompt("sheldon_system_prompt")
        style_guide = get_prompt("mml_style_guide")
        full_system = f"{sheldon_system}\n\n{style_guide}"
        if task_prompt:
            full_system += f"\n\n{task_prompt}"
    except KeyError:
        logger.warning("Sheldon shared prompts not found, falling back to task_prompt only")
        full_system = task_prompt

    # 5. Call Anthropic (non-streaming to guarantee citations are returned)
    client = anthropic.AsyncAnthropic(api_key=settings.anthropic_api_key)

    api_kwargs: dict[str, Any] = {}
    if use_reasoning:
        api_kwargs["thinking"] = {"type": "enabled", "budget_tokens": 10000}
        api_kwargs["max_tokens"] = 20000
    else:
        api_kwargs["max_tokens"] = 8192

    try:
        response = await client.messages.create(
            model=gen_model,
            system=full_system,
            messages=[{"role": "user", "content": user_content}],
            **api_kwargs,
        )

        # 5. Process response blocks and extract citations
        full_text = ""
        all_cited_blocks: list[dict[str, Any]] = []

        for block in response.content:
            if block.type != "text":
                continue

            full_text += block.text
            block_data: dict[str, Any] = {"text": block.text}

            if hasattr(block, "citations") and block.citations:
                mapped = map_citations_to_spans(block.citations, block_map)
                if mapped:
                    block_data["citations"] = mapped
                else:
                    logger.warning(
                        "Block had {} citations but none mapped to spans",
                        len(block.citations),
                    )

            all_cited_blocks.append(block_data)

        # Count citations
        total_citations = sum(
            len(b.get("citations", [])) for b in all_cited_blocks
        )
        blocks_with_cites = sum(1 for b in all_cited_blocks if b.get("citations"))
        logger.info(
            "Generation complete: {} chars, {} blocks ({} with citations), {} total citations",
            len(full_text), len(all_cited_blocks), blocks_with_cites, total_citations,
        )

        # Yield the full text as a single token event (for UI display during generation)
        yield {"type": "token", "token": full_text}

        yield {
            "type": "sheldon_complete",
            "cited_blocks": all_cited_blocks,
            "full_text": full_text,
        }

    except Exception as exc:
        if isinstance(exc, anthropic.APIError):
            logger.error("Anthropic API error: {}", exc)
            yield {"type": "error", "error": f"Anthropic API error: {exc.message}"}
            return
        logger.error("Generation error: {}", exc)
        yield {"type": "error", "error": str(exc)}

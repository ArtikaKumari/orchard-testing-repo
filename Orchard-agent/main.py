"""FastAPI entrypoint for the Orchard-agent service."""
from __future__ import annotations

import asyncio
import sys
from contextlib import asynccontextmanager
from typing import Any, AsyncGenerator, Optional

import httpx
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from langchain_core.messages import AIMessage, HumanMessage
from loguru import logger
from sse_starlette.sse import EventSourceResponse

from config import get_settings
from models import ChatRequest, Citation, CitationRequest, ProseGenerationRequest, FactQueryRequest, LOIExtractionRequest
from agent.graph import create_agent_graph, AgentState
from agent.prompt_loader import load_prompts, refresh_prompts, get_cached_prompts
from agent.citation_retrieval import retrieve_citations, retrieve_sheldon_citations, retrieve_fact_citations
from agent.cited_generation import generate_with_citations
from agent.tools import set_allowed_document_ids, set_allowed_page_ranges
from agent.orchard_client import get_orchard_client
from agent.fact_query import (
    FactQuery,
)
from streaming_utils import (
    build_tool_result_preview,
    build_tool_status_message,
    extract_citations_from_tool_output,
    make_sse_event,
    parse_tool_output,
)

# Configure logging
settings = get_settings()
logger.remove()
logger.add(
    sys.stderr,
    level="DEBUG" if settings.enable_debug else "INFO",
    colorize=True,
    format="<green>{time:HH:mm:ss}</green> | <level>{level: <8}</level> | <cyan>{name}</cyan>:<cyan>{function}</cyan> - <level>{message}</level>",
)

@asynccontextmanager
async def lifespan(_: FastAPI):
    """Load prompts from server when the app starts."""
    logger.info("Loading prompts from server...")
    await load_prompts()
    yield


# Create FastAPI app
app = FastAPI(
    title="Orchard Agent",
    version="1.0.0",
    description="LangGraph-powered document intelligence agent",
    lifespan=lifespan,
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Configure appropriately for production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health_check() -> JSONResponse:
    """Health check endpoint."""
    return JSONResponse({
        "status": "ok",
        "service": "orchard-agent",
        "model": settings.default_model,
    })


@app.post("/prompts/refresh")
async def prompts_refresh() -> JSONResponse:
    """Reload prompts from the server without restarting."""
    await refresh_prompts()
    return JSONResponse({
        "status": "ok",
        "prompts_loaded": len(get_cached_prompts()),
    })


@app.get("/prompts")
def prompts_list() -> JSONResponse:
    """List currently cached prompts (for debugging)."""
    cached = get_cached_prompts()
    return JSONResponse({
        "prompts": [
            {"name": name, "length": len(content)}
            for name, content in cached.items()
        ]
    })


@app.post("/chat")
async def chat(request: ChatRequest):
    """
    Stream agent responses via Server-Sent Events.
    
    The agent runs as a background task, allowing it to complete even if
    the client disconnects. When thread_id and message_id are provided,
    the agent persists results directly to the database.
    
    Events:
    - status: Agent status updates (searching, generating, etc.)
    - tool_call: When a tool is being called
    - tool_result: Summary of tool results
    - token: Text tokens as they're generated
    - prose_complete: When prose generation is done (client handles citation retrieval)
    - done: Final event with citations
    - error: Error events
    """
    # Create a queue for streaming events to the client
    event_queue: asyncio.Queue[Optional[dict]] = asyncio.Queue()

    async def emit(event: str, payload: dict[str, Any]) -> None:
        await event_queue.put(make_sse_event(event, payload))
    
    # Get the orchard client for server-side persistence
    orchard_client = get_orchard_client()

    async def _fetch_loi_pages(matter_id: str) -> tuple[list[dict[str, Any]], str | None]:
        """Fetch all pages from the matter's canonical Letter of Instruction.

        Returns (loi_resources, loi_document_id) — empty list if no LOI set.
        """
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.get(
                    f"{settings.orchard_server_url}/query/matter-loi/{matter_id}",
                )
                resp.raise_for_status()
                data = resp.json()

            loi_doc_id = data.get("loiDocumentId")
            if not loi_doc_id:
                logger.info("No canonical LOI for matter {}", matter_id)
                return [], None

            loi_title = data.get("loiTitle", "Letter of Instruction")

            # Get all chunks for the LOI document to find its pages
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.post(
                    f"{settings.orchard_server_url}/query/search",
                    json={
                        "query": "letter of instruction",
                        "documentId": loi_doc_id,
                        "topK": 100,
                        "includeImages": False,
                        "includePageImages": False,
                    },
                )
                resp.raise_for_status()
                chunks = resp.json().get("textChunks", [])

            # Extract unique pages
            seen_pages: set[int] = set()
            loi_resources: list[dict[str, Any]] = []
            for chunk in chunks:
                for page in chunk.get("provenance", {}).get("pages", []):
                    if page not in seen_pages:
                        seen_pages.add(page)
                        loi_resources.append({
                            "document_id": loi_doc_id,
                            "document_title": loi_title,
                            "page": page,
                            "text_preview": "Letter of Instruction",
                        })

            loi_resources.sort(key=lambda r: r["page"])
            logger.info("LOI: {} pages from document {}", len(loi_resources), loi_doc_id[:8])
            return loi_resources, loi_doc_id

        except Exception as exc:
            logger.warning("Failed to fetch LOI pages: {}", exc)
            return [], None

    async def _run_deterministic_search(
        search_queries: list[str],
        matter_id: str,
        max_pages: int = 30,
        min_similarity: float = 0.3,
    ) -> list[dict[str, Any]]:
        """Run deterministic (preset) search: fixed queries, no LLM agent loop.

        Calls the Orchard server search API for each query, deduplicates,
        filters, and returns page-level resources in the same format as
        the LangGraph agent's retrieved_resources.
        """
        await emit("status", {"status": "searching", "message": f"Running {len(search_queries)} preset searches..."})

        all_chunks: list[dict[str, Any]] = []

        async with httpx.AsyncClient(timeout=30.0) as client:
            for i, query in enumerate(search_queries):
                await emit("status", {
                    "status": "searching",
                    "message": f"Search {i + 1}/{len(search_queries)}: {query[:80]}",
                })
                try:
                    resp = await client.post(
                        f"{settings.orchard_server_url}/query/search",
                        json={
                            "matterId": matter_id,
                            "query": query,
                            "topK": 10,
                            "includeImages": False,
                            "includePageImages": False,
                        },
                    )
                    resp.raise_for_status()
                    chunks = resp.json().get("textChunks", [])
                    logger.info("Query {}/{} '{}' → {} chunks", i + 1, len(search_queries), query[:60], len(chunks))
                    all_chunks.extend(chunks)
                except Exception as exc:
                    logger.error("Search query failed '{}': {}", query[:60], exc)

        # Filter by allowed document IDs if set
        if request.document_ids:
            allowed = set(request.document_ids)
            all_chunks = [c for c in all_chunks if c.get("document_id") in allowed]

        # Deduplicate by (document_id, page), keeping highest similarity
        best: dict[tuple[str, int], dict[str, Any]] = {}
        for chunk in all_chunks:
            doc_id = chunk.get("document_id", "")
            pages = chunk.get("provenance", {}).get("pages", [])
            similarity = chunk.get("similarity") or 0.0
            for page in pages:
                key = (doc_id, page)
                existing_sim = best[key].get("similarity") or 0.0 if key in best else 0.0
                if key not in best or similarity > existing_sim:
                    best[key] = {**chunk, "_page": page, "similarity": similarity}

        # Filter by min similarity, sort descending, cap
        deduped = [v for v in best.values() if (v.get("similarity") or 0.0) >= min_similarity]
        deduped.sort(key=lambda c: c.get("similarity") or 0.0, reverse=True)
        deduped = deduped[:max_pages]

        logger.info(
            "Deterministic search: {} total chunks → {} unique pages (min_sim={}, max={})",
            len(all_chunks), len(deduped), min_similarity, max_pages,
        )

        # Emit search_results SSE event (grouped by document)
        doc_groups: dict[str, dict[str, Any]] = {}
        for chunk in deduped:
            doc_id = chunk.get("document_id", "")
            if doc_id not in doc_groups:
                doc_groups[doc_id] = {
                    "title": chunk.get("document_title", ""),
                    "documentId": doc_id,
                    "pages": [],
                }
            doc_groups[doc_id]["pages"].append(chunk["_page"])

        await emit("search_results", {
            "total_pages": len(deduped),
            "documents": list(doc_groups.values()),
        })

        # Convert to retrieved_resources format
        retrieved: list[dict[str, Any]] = []
        for chunk in deduped:
            retrieved.append({
                "document_id": chunk.get("document_id", ""),
                "document_title": chunk.get("document_title", ""),
                "page": chunk["_page"],
                "text_preview": chunk.get("filename", ""),
            })

        await emit("status", {"status": "search_complete", "message": f"Found {len(retrieved)} pages across {len(doc_groups)} documents"})
        return retrieved

    async def _run_search_phase(is_sheldon: bool) -> tuple[str, list[dict[str, Any]]]:
        """Run the LangGraph search agent. Returns (final_response, retrieved_resources).

        In Sheldon mode: suppresses token streaming (search only).
        In other modes: streams tokens normally.
        """
        search_model = settings.sheldon_search_model if is_sheldon else None

        graph = create_agent_graph(search_model, sheldon_search=is_sheldon)

        # Convert messages to LangChain format
        lc_messages = []
        for msg in request.messages:
            if msg.role == "user":
                lc_messages.append(HumanMessage(content=msg.content))
            elif msg.role == "assistant":
                lc_messages.append(AIMessage(content=msg.content))

        # For Sheldon mode, override the system prompt for search-only behaviour
        from agent.prompt_loader import get_prompt as _get_prompt
        search_task_prompt = request.task_prompt
        if is_sheldon:
            try:
                search_task_prompt = _get_prompt("sheldon_search_prompt")
                # Append the original task prompt as context for what to search for
                if request.task_prompt:
                    search_task_prompt += f"\n\n## What You Are Searching For\n\n{request.task_prompt}"
            except KeyError:
                pass  # Fall back to the regular task prompt

        initial_state: AgentState = {
            "messages": lc_messages,
            "matter_id": request.matter_id,
            "current_query": None,
            "search_attempts": 0,
            "last_search_results": None,
            "task_prompt": search_task_prompt,
            "retrieved_resources": [],
            "system_message": None,
        }

        citations: list[Citation] = []
        final_response = ""
        retrieved_resources: list[dict[str, Any]] = []

        # Each agent loop visits ~3 nodes; set recursion_limit high enough for max_agent_steps
        run_config = {"recursion_limit": settings.max_agent_steps * 4 + 10}
        async for event in graph.astream_events(initial_state, version="v2", config=run_config):
            event_type = event.get("event")

            if event_type not in ("on_chain_start", "on_chain_end", "on_chain_stream"):
                logger.debug("SSE event: {} (name={})", event_type, event.get("name", ""))

            if event_type == "on_chat_model_start":
                logger.info("Model starting: {}", event.get("name", "unknown"))
                if is_sheldon:
                    await emit("status", {"status": "thinking", "message": "Searching documents..."})
                else:
                    await emit("status", {"status": "thinking", "message": "Agent is reasoning..."})

            elif event_type == "on_chat_model_stream":
                chunk = event.get("data", {}).get("chunk")
                if chunk and hasattr(chunk, "content") and chunk.content:
                    # ChatAnthropic returns content as a list of blocks; normalise to str
                    token_text = chunk.content
                    if isinstance(token_text, list):
                        token_text = "".join(
                            c.get("text", "") if isinstance(c, dict) else str(c)
                            for c in token_text
                        )
                    if token_text:
                        if not is_sheldon:
                            await emit("token", {"token": token_text})
                        final_response += token_text

            elif event_type == "on_chat_model_end":
                logger.info("Model finished. Response length: {} chars", len(final_response))

            elif event_type == "on_tool_start":
                tool_name = event.get("name", "unknown")
                tool_input = event.get("data", {}).get("input", {})
                run_id = event.get("run_id", "")

                await emit("tool_call", {
                    "tool_name": tool_name,
                    "tool_input": tool_input,
                    "call_id": run_id,
                })
                await emit("status", {
                    "status": "tool_running",
                    "message": build_tool_status_message(tool_name, tool_input),
                })

            elif event_type == "on_chain_end":
                if event.get("name") == "process_results":
                    output = event.get("data", {}).get("output")
                    if output and "retrieved_resources" in output:
                        retrieved_resources = output["retrieved_resources"]
                        logger.info("Updated retrieved_resources: {} items", len(retrieved_resources))

            elif event_type == "on_tool_end":
                tool_name = event.get("name", "unknown")
                raw_output = event.get("data", {}).get("output")
                run_id = event.get("run_id", "")

                output = parse_tool_output(raw_output)
                citations.extend(extract_citations_from_tool_output(tool_name, output))

                preview = build_tool_result_preview(output)
                await emit("tool_result", {
                    "call_id": run_id,
                    "result_preview": preview,
                })

        return final_response, retrieved_resources

    async def run_agent_background_task():
        """Run the agent in the background, pushing events to the queue.

        This task continues running even if the client disconnects.
        When thread_id/message_id are provided, it persists results to the DB.
        """
        try:
            # Set allowed document IDs to restrict search scope (if specified)
            logger.info("Request document_ids: {}", request.document_ids)
            set_allowed_document_ids(request.document_ids)

            if request.page_ranges:
                page_ranges_dict = [
                    {"documentId": pr.documentId, "startPage": pr.startPage, "endPage": pr.endPage}
                    for pr in request.page_ranges
                ]
                logger.info("Request page_ranges: {} ranges", len(page_ranges_dict))
                set_allowed_page_ranges(page_ranges_dict)
            else:
                set_allowed_page_ranges(None)

            await emit("status", {"status": "starting", "message": "Agent starting..."})

            is_sheldon = request.mode == "sheldon"
            is_preset = is_sheldon and request.task_settings and request.task_settings.get("searchQueries")

            # --- Phase 1: Search ---
            final_response = ""
            if is_preset:
                preset_queries = request.task_settings["searchQueries"]
                preset_max_pages = request.task_settings.get("maxPages", 30)
                retrieved_resources = await _run_deterministic_search(
                    search_queries=preset_queries,
                    matter_id=request.matter_id,
                    max_pages=preset_max_pages,
                )
            else:
                final_response, retrieved_resources = await _run_search_phase(is_sheldon)

            if is_sheldon:
                # --- Phase 2: Cited generation (Sheldon only) ---
                logger.info("Sheldon search complete, {} resources found. Starting cited generation.", len(retrieved_resources))
                await emit("status", {"status": "generating", "message": "Preparing cited generation..."})

                # Always include the full LOI if the matter has one
                loi_pages, loi_doc_id = await _fetch_loi_pages(request.matter_id)
                if loi_pages:
                    # Remove any LOI pages that search already found (avoid duplicates)
                    loi_page_keys = {(r["document_id"], r["page"]) for r in loi_pages}
                    filtered_resources = [r for r in retrieved_resources if (r.get("document_id"), r.get("page")) not in loi_page_keys]
                    retrieved_resources = loi_pages + filtered_resources
                    logger.info("Prepended {} LOI pages (total now {})", len(loi_pages), len(retrieved_resources))

                gen_full_text = ""
                cited_blocks: list[dict[str, Any]] = []

                gen_max_pages = request.task_settings.get("maxPages", 30) if request.task_settings else 30

                # Extract the user's actual query for freeform questions
                user_query = ""
                if not is_preset and request.messages:
                    for msg in reversed(request.messages):
                        if msg.role == "user":
                            user_query = msg.content
                            break

                async for update in generate_with_citations(
                    task_prompt=request.task_prompt or "",
                    retrieved_resources=retrieved_resources,
                    model=request.model,
                    matter_id=request.matter_id,
                    max_pages=gen_max_pages,
                    use_reasoning=request.use_reasoning,
                    user_query=user_query,
                    has_loi=bool(loi_pages),
                ):
                    update_type = update.get("type")

                    if update_type == "status":
                        await emit("status", {"status": "generating", "message": update["message"]})
                    elif update_type == "token":
                        await emit("token", {"token": update["token"]})
                        gen_full_text += update["token"]
                    elif update_type == "sheldon_complete":
                        cited_blocks = update.get("cited_blocks", [])
                        gen_full_text = update.get("full_text", gen_full_text)
                    elif update_type == "error":
                        await emit("error", {"error": update["error"], "recoverable": False})
                        return

                # Persist and emit
                if gen_full_text.strip():
                    if request.thread_id and request.message_id:
                        try:
                            await orchard_client.update_message(
                                thread_id=request.thread_id,
                                message_id=request.message_id,
                                content=gen_full_text,
                                metadata={
                                    "status": "complete",
                                    "citedBlocks": cited_blocks,
                                    "retrieved_resources": retrieved_resources,
                                },
                            )
                        except Exception as persist_err:
                            logger.error("Failed to persist Sheldon result to DB: {}", persist_err)

                    await emit("sheldon_complete", {
                        "cited_blocks": cited_blocks,
                        "full_text": gen_full_text,
                        "retrieved_resources": retrieved_resources,
                    })
                    logger.info("Sheldon generation complete: {} chars, {} blocks", len(gen_full_text), len(cited_blocks))

            else:
                # --- Non-Sheldon: emit prose_complete as before ---
                if final_response.strip():
                    logger.info("Emitting prose_complete with {} retrieved resources", len(retrieved_resources))

                    if request.thread_id and request.message_id:
                        try:
                            await orchard_client.update_message(
                                thread_id=request.thread_id,
                                message_id=request.message_id,
                                content=final_response,
                                metadata={"status": "prose_complete", "retrieved_resources": retrieved_resources},
                            )
                        except Exception as persist_err:
                            logger.error("Failed to persist prose to DB: {}", persist_err)

                    await emit("prose_complete", {
                        "prose": final_response,
                        "retrieved_resources": retrieved_resources,
                    })
                    logger.info("Prose complete ({} chars), client will handle citation retrieval", len(final_response))

            # Send final done event
            await emit("done", {"citations": []})

        except Exception as exc:
            logger.exception("Agent error: {}", exc)
            if request.thread_id and request.message_id:
                try:
                    await orchard_client.update_message(
                        thread_id=request.thread_id,
                        message_id=request.message_id,
                        metadata={"status": "error", "error": str(exc)},
                    )
                except Exception as persist_err:
                    logger.error("Failed to persist error to DB: {}", persist_err)

            await emit("error", {
                "error": str(exc),
                "recoverable": False,
            })
        finally:
            await event_queue.put(None)
    
    # Start the background task
    background_task = asyncio.create_task(run_agent_background_task())
    
    async def event_generator() -> AsyncGenerator[dict, None]:
        """Consume events from the queue and yield to SSE response."""
        try:
            while True:
                event = await event_queue.get()
                if event is None:
                    # End of stream signal
                    break
                yield event
        except asyncio.CancelledError:
            # Client disconnected - the background task continues running
            logger.info("Client disconnected, background task continues...")
            raise
    
    return EventSourceResponse(event_generator())


@app.post("/citations")
async def get_citations(request: CitationRequest):
    """
    Run citation retrieval on prose (Simple Mode).

    Takes prose text and a list of retrieved materials, returns citations
    mapping sentences to their supporting evidence. This is a simpler
    alternative to the full /verify endpoint.

    Events:
    - status: Current stage
    - done: Citations found
    - error: Error events
    """
    async def event_generator() -> AsyncGenerator[dict, None]:
        try:
            orchard_client = get_orchard_client()
            if request.mode == "sheldon":
                updates = retrieve_sheldon_citations(
                    prose=request.prose,
                    retrieved_resources=request.retrieved_resources,
                    model=request.model,
                    thread_id=request.thread_id,
                )
            elif request.mode == "fact":
                # Simple fact citation - just needs pages, fetches assets itself
                pages = [
                    {
                        "documentId": r.document_id,
                        "documentTitle": r.document_title,
                        "page": r.page,
                    }
                    for r in request.retrieved_resources
                ]
                updates = retrieve_fact_citations(
                    fact_text=request.prose,
                    pages=pages,
                    model=request.model,
                )
            else:
                updates = retrieve_citations(
                    prose=request.prose,
                    retrieved_resources=request.retrieved_resources,
                    model=request.model,
                    granularity=request.granularity,
                )

            async for update in updates:
                event_type = update.get("type", "status")

                if event_type == "status":
                    yield make_sse_event("status", {"message": update.get("message")})
                elif event_type == "done":
                    if request.thread_id and request.message_id:
                        try:
                            metadata_patch = {}
                            if update.get("sheldon_paragraphs") is not None:
                                metadata_patch["sheldonParagraphs"] = update.get("sheldon_paragraphs")
                            elif update.get("citations") is not None:
                                metadata_patch["simpleCitations"] = update.get("citations", [])
                            if metadata_patch:
                                await orchard_client.update_message(
                                    thread_id=request.thread_id,
                                    message_id=request.message_id,
                                    metadata=metadata_patch,
                                )
                        except Exception as persist_err:
                            logger.error("Failed to persist citation metadata: {}", persist_err)
                    yield make_sse_event("done", {
                        "citations": update.get("citations", []),
                        "sheldon_paragraphs": update.get("sheldon_paragraphs"),
                    })
                elif event_type == "error":
                    yield make_sse_event("error", {"error": update.get("error")})

        except Exception as exc:
            logger.error("Citation retrieval error: {}", exc)
            yield make_sse_event("error", {"error": str(exc)})

    return EventSourceResponse(event_generator())


@app.post("/extract-facts")
async def extract_facts(request: FactQueryRequest):
    """
    Run fact extraction for a single fact-query using server-side orchestrated pipeline.

    This endpoint:
    1. Fetches the fact-query definition
    2. Runs all searches server-side (deduplicates, ranks)
    3. Fetches rasters only for top N pages
    4. Makes a single LLM call for extraction
    5. Returns structured facts

    Events:
    - status: Current extraction stage
    - fact_extraction_complete: Final result with extracted facts
    - error: Error events
    """
    from agent.fact_extraction_pipeline import extract_facts_pipeline

    async def event_generator() -> AsyncGenerator[dict, None]:
        try:
            # Fetch fact-query definition from server
            yield make_sse_event("status", {"status": "fetching", "message": "Loading query definition..."})

            async with httpx.AsyncClient() as client:
                response = await client.get(
                    f"{settings.orchard_server_url}/fact-queries/{request.fact_query_id}",
                    timeout=10.0,
                )
                if response.status_code != 200:
                    raise HTTPException(
                        status_code=response.status_code,
                        detail=f"Failed to fetch fact-query: {response.text}",
                    )
                fact_query_data = response.json()

            # Parse into FactQuery model
            fact_query = FactQuery(**fact_query_data)

            yield make_sse_event("status", {
                "status": "preparing",
                "message": f"Preparing: {fact_query.question[:50]}...",
                "query_code": fact_query.query_code,
            })

            yield make_sse_event("status", {"status": "searching", "message": "Searching and ranking pages..."})

            # Run the server-side orchestrated pipeline
            result = await extract_facts_pipeline(
                fact_query=fact_query,
                matter_id=request.matter_id,
                model=request.model,
                max_pages=12,
                top_k_per_search=5,
            )

            yield make_sse_event("status", {"status": "complete", "message": "Extraction complete"})

            # Send the final result
            yield make_sse_event("fact_extraction_complete", {
                "query_code": fact_query.query_code,
                "facts": [f.model_dump() for f in result.facts],
                "not_found": result.not_found,
                "retrieved_pages": [p.model_dump() for p in result.retrieved_pages],
            })

        except HTTPException as exc:
            logger.error("Fact extraction HTTP error: {}", exc.detail)
            yield make_sse_event("error", {"error": exc.detail, "recoverable": False})
        except Exception as exc:
            logger.exception("Fact extraction error: {}", exc)
            yield make_sse_event("error", {"error": str(exc), "recoverable": False})

    return EventSourceResponse(event_generator())


@app.post("/generate-prose")
async def generate_prose(request: ProseGenerationRequest) -> JSONResponse:
    """
    Generate prose from facts using section-specific prompts.

    This endpoint composes verified facts into prose suitable for a
    specific report section. The prompt can be provided directly or
    fetched from the database by section_code.

    Returns:
        JSONResponse with generated prose.
    """
    try:
        # Get the prose prompt
        prose_prompt = request.prose_prompt
        if not prose_prompt:
            # Fetch from server by section code
            orchard_client = get_orchard_client()
            prose_prompt = await orchard_client.get_prompt("section", request.section_code)

            if not prose_prompt:
                # Fallback to generic prompt
                logger.warning(
                    "No prose prompt found for section '{}', using fallback",
                    request.section_code
                )
                prose_prompt = f"""You are a medical-legal report writer. Compose the following verified facts into clear, professional prose suitable for the "{request.section_name}" section of a medicolegal report.

Guidelines:
- Write in third person, past tense
- Use professional, clinical language
- Present information logically
- Do not add information not present in the facts

FACTS:
{{facts}}

Write the {request.section_name} section now:"""

        # Format facts list
        facts_formatted = "\n".join(f"- {fact}" for fact in request.facts)

        # Replace placeholder
        final_prompt = prose_prompt.replace("{facts}", facts_formatted)

        # Get model
        model = request.model or settings.default_model
        logger.info(
            "Generating prose for section '{}' with {} facts using model {}",
            request.section_code,
            len(request.facts),
            model
        )

        # Call LLM via OpenRouter
        async with httpx.AsyncClient(timeout=60.0) as client:
            response = await client.post(
                "https://openrouter.ai/api/v1/chat/completions",
                headers={
                    "Content-Type": "application/json",
                    "Authorization": f"Bearer {settings.openrouter_api_key}",
                    "HTTP-Referer": "https://orchard.app",
                },
                json={
                    "model": model,
                    "messages": [{"role": "user", "content": final_prompt}],
                    "temperature": 0.3,
                    "max_tokens": 2000,
                },
            )
            response.raise_for_status()
            data = response.json()

        generated_prose = data.get("choices", [{}])[0].get("message", {}).get("content", "")

        if not generated_prose:
            raise HTTPException(status_code=500, detail="No prose generated")

        logger.info(
            "Generated {} chars of prose for section '{}'",
            len(generated_prose),
            request.section_code
        )

        return JSONResponse({
            "prose": generated_prose,
            "section_code": request.section_code,
            "fact_count": len(request.facts),
        })

    except httpx.HTTPStatusError as exc:
        logger.error("OpenRouter API error: {}", exc.response.text)
        raise HTTPException(status_code=502, detail="Failed to generate prose from LLM")
    except Exception as exc:
        logger.exception("Prose generation error: {}", exc)
        raise HTTPException(status_code=500, detail=str(exc))


@app.post("/extract-loi")
async def extract_loi(request: LOIExtractionRequest) -> JSONResponse:
    """
    Extract structured data from an LOI document.

    Takes a document ID, fetches all page rasters, runs a single multimodal
    LLM call to extract claimant details, solicitor details, questions,
    index to brief, template recommendation, and date of instruction.

    Returns structured JSON (not SSE).
    """
    from agent.loi_extraction_pipeline import extract_loi_data

    try:
        result = await extract_loi_data(
            document_id=request.document_id,
            model=request.model,
        )

        return JSONResponse({
            "extraction": result.to_dict(),
            "field_map": result.to_field_map(),
        })

    except Exception as exc:
        logger.exception("LOI extraction error: {}", exc)
        raise HTTPException(status_code=500, detail=str(exc))


@app.get("/models")
def list_models() -> JSONResponse:
    """List available models."""
    return JSONResponse({
        "models": [
            {"id": "claude-sonnet-4-5-20250929", "name": "Balanced", "provider": "anthropic"},
            {"id": "claude-opus-4-6", "name": "Quality", "provider": "anthropic"},
            {"id": "claude-haiku-4-5-20251001", "name": "Fast", "provider": "anthropic"},
        ],
        "default": settings.sheldon_default_model,
    })


if __name__ == "__main__":
    import uvicorn
    
    uvicorn.run(
        "Orchard-agent.main:app",
        host=settings.service_host,
        port=settings.service_port,
        reload=settings.enable_debug,
        log_level="debug" if settings.enable_debug else "info",
    )

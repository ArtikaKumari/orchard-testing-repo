"""LangGraph state machine for the Orchard agent."""
from __future__ import annotations

import json
from typing import Annotated, Any, Dict, List, Literal, Optional, Sequence, TypedDict

from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, SystemMessage, ToolMessage
from langchain_openai import ChatOpenAI
from langgraph.graph import END, StateGraph
from langgraph.graph.message import add_messages
from langgraph.prebuilt import ToolNode
from loguru import logger

from config import get_settings
from agent.prompt_loader import get_prompt
from agent.tools import AGENT_TOOLS, SHELDON_SEARCH_TOOLS, get_stashed_search_results, clear_stashed_search_results


def _extract_resources_from_tool_message(msg: ToolMessage) -> List[Dict[str, Any]]:
    """Extract retrieved resource info from a tool message.

    Parses tool results from search_documents, keyword_search, and view_page tools
    to track what documents/pages the agent has accessed. Stores page-level
    resources only (no spans).

    Args:
        msg: A ToolMessage from tool execution

    Returns:
        List of resource dicts with document_id, document_title, page, text_preview
    """
    resources: List[Dict[str, Any]] = []

    def _parse_result(result: Any) -> None:
        if not isinstance(result, dict):
            return

        # search_documents / keyword_search payloads
        if "chunks" in result:
            for chunk in result.get("chunks", []):
                if not chunk.get("document_id"):
                    continue
                resources.append({
                    "document_id": chunk.get("document_id"),
                    "document_title": chunk.get("document_title"),
                    "page": chunk.get("page"),
                    "text_preview": (chunk.get("text", "") or "")[:200],
                })
            return

        # view_page payloads
        if result.get("document_id") and result.get("page_number"):
            resources.append({
                "document_id": result.get("document_id"),
                "document_title": result.get("document_title"),
                "page": result.get("page_number"),
                "text_preview": "",
            })

    try:
        content = msg.content

        if isinstance(content, str):
            _parse_result(json.loads(content))
            return resources

        if isinstance(content, dict):
            _parse_result(content)
            return resources

        if isinstance(content, list):
            for item in content:
                if not isinstance(item, dict):
                    continue
                if item.get("type") != "text":
                    continue
                text = item.get("text")
                if isinstance(text, str):
                    try:
                        _parse_result(json.loads(text))
                    except json.JSONDecodeError:
                        continue

    except (json.JSONDecodeError, TypeError, AttributeError):
        pass

    return resources


def _deduplicate_resources(resources: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Deduplicate resources by (document_id, page) tuple.

    Preserves order, keeping first occurrence of each unique combination.

    Args:
        resources: List of resource dicts

    Returns:
        Deduplicated list
    """
    seen: set = set()
    unique: List[Dict[str, Any]] = []

    for r in resources:
        key = (r.get("document_id"), r.get("page"))
        if key not in seen:
            seen.add(key)
            unique.append(r)

    return unique


class AgentState(TypedDict):
    """State for the agent graph."""
    messages: Annotated[Sequence[BaseMessage], add_messages]
    matter_id: str
    current_query: Optional[str]
    search_attempts: int
    last_search_results: Optional[Dict[str, Any]]
    task_prompt: Optional[str]  # Task-specific system prompt to merge with base prompt
    retrieved_resources: List[Dict[str, Any]]  # Track what agent retrieves for citation scoping
    system_message: Optional[SystemMessage]  # Cached system message - built once per request


def create_model(model_name: Optional[str] = None):
    """Create a chat model instance via OpenRouter.

    Args:
        model_name: Model identifier. Defaults to settings.default_model.
    """
    settings = get_settings()

    return ChatOpenAI(
        model=model_name or settings.default_model,
        openai_api_key=settings.openrouter_api_key,
        openai_api_base=settings.openrouter_base_url,
        default_headers={
            "HTTP-Referer": "orchard-ai",
            "X-Title": "Orchard Agent",
        },
        streaming=True,
        request_timeout=120,  # 2 minute timeout for LLM calls
        model_kwargs={
            "extra_body": {
                "provider": {
                    "require_parameters": True
                }
            }
        },
    )


def create_agent_graph(model_name: Optional[str] = None, sheldon_search: bool = False) -> StateGraph:
    """
    Create the LangGraph agent for document intelligence.

    The graph implements:
    1. generate_or_search: LLM decides whether to use tools or respond
    2. execute_tools: Run tool calls against Orchard-server
    3. check_results: Evaluate if we should continue or respond
    4. final_generate: Force a response when max steps reached
    """
    settings = get_settings()
    tools = SHELDON_SEARCH_TOOLS if sheldon_search else AGENT_TOOLS
    model = create_model(model_name)
    model_with_tools = model.bind_tools(tools)

    # Tool execution node
    tool_node = ToolNode(tools)
    
    def build_system_message(state: AgentState) -> SystemMessage:
        """Build the system message with task and matter context.
        
        This should only be called once per request - the result is cached
        in state["system_message"] for subsequent iterations.
        """
        matter_id = state.get("matter_id", "")
        task_prompt = state.get("task_prompt")
        
        if sheldon_search:
            try:
                system_content = get_prompt("sheldon_system_prompt")
            except KeyError:
                system_content = get_prompt("system_prompt")
        else:
            system_content = get_prompt("system_prompt")
        
        if task_prompt:
            system_content += f"\n\n## Task Instructions\n\n{task_prompt}"
        
        system_content += f"\n\n## Current Context\n\nYou are working with matter_id: `{matter_id}`\nALWAYS use this exact matter_id when calling tools like get_corpus_index or search_documents."
        
        return SystemMessage(content=system_content)
    
    def get_or_build_system_message(state: AgentState) -> tuple[SystemMessage, bool]:
        """Get cached system message or build it if not present.
        
        Returns:
            Tuple of (system_message, was_newly_built)
        """
        cached = state.get("system_message")
        if cached is not None:
            return cached, False
        return build_system_message(state), True
    
    def generate_or_search(state: AgentState) -> Dict[str, Any]:
        """
        Main reasoning node - decides whether to use tools or respond.
        """
        messages = list(state["messages"])
        system_msg, newly_built = get_or_build_system_message(state)
        
        # Prepend system message if not already present
        if not messages or not isinstance(messages[0], SystemMessage):
            messages = [system_msg] + messages
        elif newly_built:
            # Only replace if we just built a new one (first iteration)
            messages[0] = system_msg
        # Otherwise, keep existing system message from previous iteration
        
        # Invoke the model with tools
        response = model_with_tools.invoke(messages)
        
        # Track the current query for potential rewrites
        current_query = None
        if response.tool_calls:
            for tc in response.tool_calls:
                if tc["name"] == "search_documents":
                    current_query = tc["args"].get("query")
                    break
        
        result: Dict[str, Any] = {
            "messages": [response],
            "current_query": current_query,
        }
        
        # Cache the system message if we just built it
        if newly_built:
            result["system_message"] = system_msg
            logger.debug("Built and cached system message ({} chars)", len(system_msg.content))
        
        return result
    
    def final_generate(state: AgentState) -> Dict[str, Any]:
        """
        Force a final response when max steps reached.
        Called without tools to ensure the model produces an answer.
        """
        messages = list(state["messages"])
        system_msg, newly_built = get_or_build_system_message(state)
        
        # Create a modified system message with the "force response" instruction
        final_instruction = "\n\n## IMPORTANT: You have gathered enough context. You MUST now provide your final answer based on the information you have collected. Do NOT call any more tools."
        final_system_msg = SystemMessage(content=system_msg.content + final_instruction)
        
        # Prepend system message if not already present
        if not messages or not isinstance(messages[0], SystemMessage):
            messages = [final_system_msg] + messages
        else:
            messages[0] = final_system_msg
        
        logger.info("final_generate: forcing response after {} search attempts", state.get("search_attempts", 0))
        
        # Invoke WITHOUT tools to force a response
        response = model.invoke(messages)
        
        logger.info("final_generate: got response with {} characters", len(response.content) if response.content else 0)
        
        result: Dict[str, Any] = {
            "messages": [response],
        }
        
        # Cache the system message if we just built it (unlikely path, but be consistent)
        if newly_built:
            result["system_message"] = system_msg
        
        return result
    
    def should_continue(state: AgentState) -> Literal["tools", "end"]:
        """
        Determine if we should execute tools or end.
        """
        messages = state["messages"]
        last_message = messages[-1]
        
        # If the model made tool calls, execute them
        if isinstance(last_message, AIMessage) and last_message.tool_calls:
            return "tools"
        
        # Otherwise, we're done
        return "end"
    
    def process_tool_results(state: AgentState) -> Dict[str, Any]:
        """
        Process tool results and track retrieved resources.

        Counts every pass through this node as one "tool round" toward the
        max-steps limit, regardless of which tools were called.
        """
        messages = state["messages"]
        tool_rounds = state.get("search_attempts", 0) + 1  # Increment every round
        existing_resources = list(state.get("retrieved_resources", []))

        new_resources: List[Dict[str, Any]] = []

        # Check stash from search_documents (side channel for visual/embedding data)
        stashed = get_stashed_search_results()
        if stashed:
            logger.info("Found {} stashed resources from search_documents", len(stashed))
            for item in stashed:
                new_resources.append({
                    "document_id": item["document_id"],
                    "document_title": item["document_title"],
                    "page": item["page"],
                    "text_preview": item.get("text", "")[:200],
                })
            clear_stashed_search_results()

        for msg in messages:
            if isinstance(msg, ToolMessage):
                if msg.name == "search_documents" and stashed:
                    continue
                extracted = _extract_resources_from_tool_message(msg)
                new_resources.extend(extracted)

        # Combine and deduplicate resources
        all_resources = existing_resources + new_resources
        unique_resources = _deduplicate_resources(all_resources)

        logger.info(
            "Tool round {}/{}: {} resources tracked ({} new, {} unique pages)",
            tool_rounds, settings.max_agent_steps,
            len(all_resources), len(new_resources), len(unique_resources),
        )

        return {
            "search_attempts": tool_rounds,
            "last_search_results": None,
            "retrieved_resources": unique_resources,
        }
    
    def should_retry_search(state: AgentState) -> Literal["generate", "final_generate"]:
        """
        Check if we should retry with a different query or force final response.
        """
        search_attempts = state.get("search_attempts", 0)
        max_attempts = settings.max_agent_steps
        
        logger.info("should_retry_search: search_attempts={}, max_attempts={}", search_attempts, max_attempts)
        
        if search_attempts >= max_attempts:
            logger.warning("Max search attempts reached: {} - forcing final response", search_attempts)
            return "final_generate"
        
        return "generate"
    
    # Build the graph
    workflow = StateGraph(AgentState)
    
    # Add nodes
    workflow.add_node("generate", generate_or_search)
    workflow.add_node("tools", tool_node)
    workflow.add_node("process_results", process_tool_results)
    workflow.add_node("final_generate", final_generate)
    
    # Set entry point
    workflow.set_entry_point("generate")
    
    # Add edges
    workflow.add_conditional_edges(
        "generate",
        should_continue,
        {
            "tools": "tools",
            "end": END,
        },
    )
    
    workflow.add_edge("tools", "process_results")
    
    workflow.add_conditional_edges(
        "process_results",
        should_retry_search,
        {
            "generate": "generate",
            "final_generate": "final_generate",
        },
    )
    
    # final_generate always ends
    workflow.add_edge("final_generate", END)
    
    return workflow.compile()


__all__ = ["create_agent_graph", "AgentState"]


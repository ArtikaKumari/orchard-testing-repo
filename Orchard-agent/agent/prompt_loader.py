"""Prompt loader for fetching prompts from Orchard Server.

Prompts are loaded from the database via the server API and cached in memory.
This allows prompts to be edited via the UI without code changes.
"""
from __future__ import annotations

import httpx
from loguru import logger

from config import get_settings

# In-memory cache of prompts
_prompt_cache: dict[str, str] = {}
_cache_loaded: bool = False


async def load_prompts() -> None:
    """Load all agent prompts from the server into cache.
    
    Called on startup to populate the cache. Prompts are then
    available synchronously via get_prompt().
    """
    global _prompt_cache, _cache_loaded
    
    settings = get_settings()
    url = f"{settings.orchard_server_url}/prompts?service=agent"
    
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(url)
            response.raise_for_status()
            data = response.json()
            
            prompts = data.get("prompts", [])
            for prompt in prompts:
                name = prompt.get("name")
                content = prompt.get("content")
                if name and content:
                    _prompt_cache[name] = content
                    logger.debug("Loaded prompt: {}", name)
            
            _cache_loaded = True
            logger.info("Loaded {} prompts from server", len(prompts))
            
    except httpx.HTTPError as e:
        logger.warning("Failed to load prompts from server: {}", e)
        logger.info("Using fallback prompts from code")
        _load_fallback_prompts()
    except Exception as e:
        logger.error("Unexpected error loading prompts: {}", e)
        _load_fallback_prompts()


# Fallback prompt for citation retrieval (Simple Mode)
# Uses {segment} for the text to cite and {span_lookup} for the evidence spans
FALLBACK_CITATION_RETRIEVAL = """You are a citation expert. Your task is to identify the specific text spans in the provided document pages that support the following text segment.

SEGMENT:
"{segment}"

INSTRUCTIONS:
1. Review the provided page images.
2. Identify any text spans that directly support the segment.
3. Return the exact span IDs for those matches.
4. If no evidence is found, return an empty list.

CANDIDATE SPANS (Lookup Table):
{span_lookup}

Return JSON: {{"evidence": ["span_id_1", "span_id_2"]}}"""

# Fallback prompt for Sheldon Mode citation retrieval
FALLBACK_SHELDON_CITATION_RETRIEVAL = """You are a citation expert. Your task is to add inline span citations to a paragraph.

PARAGRAPH:
{paragraph}

EVIDENCE SPANS (grouped by page):
{span_lookup}

INSTRUCTIONS:
- For each sentence in the paragraph, find supporting evidence spans.
- Use spans from no more than 3 different pages per sentence.
- Prefer citing clusters of spans when multiple adjacent spans support a sentence.
- Insert inline citations immediately after the sentence using this format:
  [[span:SPAN_ID_1,SPAN_ID_2]]
- Only include span IDs (no document IDs or page numbers).
- If a sentence has no support, leave it without a citation.

Return the paragraph with inline citations only, no extra commentary."""


def _load_fallback_prompts() -> None:
    """Load hardcoded fallback prompts if server is unavailable."""
    global _prompt_cache, _cache_loaded
    
    # Import here to avoid circular imports
    from .prompts import (
        SYSTEM_PROMPT as FALLBACK_SYSTEM,
        SHELDON_SEARCH_PROMPT as FALLBACK_SHELDON_SEARCH,
    )

    from .loi_extraction_pipeline import FALLBACK_LOI_PROMPT

    _prompt_cache = {
        "system_prompt": FALLBACK_SYSTEM,
        "citation_retrieval": FALLBACK_CITATION_RETRIEVAL,
        "sheldon_citation_retrieval": FALLBACK_SHELDON_CITATION_RETRIEVAL,
        "sheldon_search_prompt": FALLBACK_SHELDON_SEARCH,
        "loi_extraction": FALLBACK_LOI_PROMPT,
    }
    _cache_loaded = True
    logger.info("Loaded {} fallback prompts", len(_prompt_cache))


def get_prompt(name: str) -> str:
    """Get a prompt by name from the cache.
    
    Args:
        name: The prompt name (e.g., "system_prompt", "claim_extraction")
        
    Returns:
        The prompt content string
        
    Raises:
        KeyError: If the prompt is not found in cache
    """
    if not _cache_loaded:
        logger.warning("Prompts not loaded, using sync fallback for: {}", name)
        _load_fallback_prompts()
    
    if name not in _prompt_cache:
        raise KeyError(f"Prompt not found: {name}")
    
    return _prompt_cache[name]


async def refresh_prompts() -> None:
    """Reload all prompts from the server.
    
    Call this to pick up changes made via the UI without restarting.
    """
    global _prompt_cache, _cache_loaded
    _prompt_cache = {}
    _cache_loaded = False
    await load_prompts()


def get_cached_prompts() -> dict[str, str]:
    """Get all cached prompts (for debugging/inspection)."""
    return dict(_prompt_cache)


__all__ = [
    "load_prompts",
    "get_prompt",
    "refresh_prompts",
    "get_cached_prompts",
]

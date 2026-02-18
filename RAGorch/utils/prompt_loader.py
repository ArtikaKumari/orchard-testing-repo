"""Prompt loader for fetching prompts from Orchard Server.

Prompts are loaded from the database via the server API and cached in memory.
This allows prompts to be edited via the UI without code changes.
"""
from __future__ import annotations

import asyncio
import httpx
from loguru import logger

from ..config import get_settings

# In-memory cache of prompts
_prompt_cache: dict[str, str] = {}
_cache_loaded: bool = False


async def load_prompts() -> None:
    """Load all RAGorch prompts from the server into cache.
    
    Called on startup to populate the cache. Prompts are then
    available synchronously via get_prompt().
    """
    global _prompt_cache, _cache_loaded
    
    settings = get_settings()
    url = f"{settings.orchard_server_url}/prompts?service=ragorch"
    
    max_attempts = 5
    for attempt in range(1, max_attempts + 1):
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
                return
                
        except httpx.HTTPError as e:
            logger.warning(
                "Failed to load prompts from server (attempt {}/{}): {}",
                attempt,
                max_attempts,
                e,
            )
            if attempt < max_attempts:
                await asyncio.sleep(1 * attempt)
                continue
            logger.info("Using fallback prompts from code")
            _load_fallback_prompts()
            return
        except Exception as e:
            logger.error("Unexpected error loading prompts: {}", e)
            _load_fallback_prompts()
            return


def _load_fallback_prompts() -> None:
    """Load hardcoded fallback prompts if server is unavailable."""
    global _prompt_cache, _cache_loaded
    
    # Import here to avoid circular imports
    from ..pipeline.classifier import CLASSIFICATION_PROMPT as FALLBACK_CLASSIFICATION
    from ..pipeline.transcriber import (
        HANDWRITING_PROMPT as FALLBACK_HANDWRITING,
        MIXED_PROMPT as FALLBACK_MIXED,
        HYBRID_PROMPT as FALLBACK_HYBRID,
    )
    from ..pipeline.summarizer import SUMMARIZE_PROMPT as FALLBACK_SUMMARIZE
    from ..pipeline.vlm_ocr import (
        QWEN_OCR_PROMPT as FALLBACK_VLM_OCR_QWEN,
        GEMINI_OCR_PROMPT as FALLBACK_VLM_OCR_GEMINI,
        LLAMA_OCR_PROMPT as FALLBACK_VLM_OCR_LLAMA,
    )
    
    _prompt_cache = {
        "page_classification": FALLBACK_CLASSIFICATION,
        "vlm_markdown_print": (
            "Convert this document page to clean Markdown. "
            "Preserve headings, lists, and paragraph structure. "
            "Output the text content only, no commentary."
        ),
        "vlm_markdown_handwritten": FALLBACK_HANDWRITING,
        "vlm_markdown_mixed": FALLBACK_MIXED,
        "vlm_markdown_graphic_text": FALLBACK_HYBRID,
        "vlm_markdown_graphic": (
            "Describe this image in detail. Include any text visible in the image. "
            "Explain charts, diagrams, or visual elements. Output 2-4 sentences."
        ),
        "document_summarization": FALLBACK_SUMMARIZE,
        "vlm_ocr_qwen": FALLBACK_VLM_OCR_QWEN,
        "vlm_ocr_gemini": FALLBACK_VLM_OCR_GEMINI,
        "vlm_ocr_llama": FALLBACK_VLM_OCR_LLAMA,
    }
    _cache_loaded = True
    logger.info("Loaded {} fallback prompts", len(_prompt_cache))


def get_prompt(name: str) -> str:
    """Get a prompt by name from the cache.
    
    Args:
        name: The prompt name (e.g., "page_classification", "handwriting_transcription")
        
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

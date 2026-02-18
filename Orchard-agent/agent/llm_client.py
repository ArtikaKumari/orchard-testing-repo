"""Shared LLM client module for the Orchard agent.

This module provides a singleton LLM client to avoid the overhead of
creating new client instances for each operation. It also provides
batching utilities for efficient LLM calls.
"""
from __future__ import annotations

import asyncio
from functools import lru_cache
from typing import Any, Dict, List, Optional, TypeVar

from langchain_openai import ChatOpenAI
from loguru import logger

from config import get_settings


T = TypeVar("T")


class LLMClient:
    """Singleton LLM client with connection reuse and batching support.

    Use get_llm_client() to get the shared instance.
    """

    _instance: Optional["LLMClient"] = None

    def __init__(self) -> None:
        """Initialize the LLM client. Use get_llm_client() instead."""
        settings = get_settings()

        # Single model instance - uses the configured default
        self._model = ChatOpenAI(
            model=settings.default_model,
            openai_api_key=settings.openrouter_api_key,
            openai_api_base=settings.openrouter_base_url,
            temperature=0,
            max_retries=3,
            request_timeout=60,
            model_kwargs={
                "extra_body": {
                    "provider": {
                        "require_parameters": True
                    }
                }
            },
        )

        # Default concurrency limit
        self._semaphore = asyncio.Semaphore(10)

        logger.info(
            "LLM client initialized with model={}",
            settings.default_model,
        )

    @property
    def model(self) -> ChatOpenAI:
        """Get the model instance."""
        return self._model

    def get_model(self, use_fast: bool = False) -> ChatOpenAI:
        """Get the model instance.

        Args:
            use_fast: Ignored - uses configured default model

        Returns:
            The ChatOpenAI instance
        """
        return self._model

    async def invoke(
        self,
        prompt: str,
        use_fast: bool = False,
    ) -> str:
        """Invoke the LLM with automatic concurrency limiting.

        Args:
            prompt: The prompt to send
            use_fast: If True, use the fast model

        Returns:
            The response content as a string
        """
        model = self.get_model(use_fast)
        async with self._semaphore:
            response = await model.ainvoke(prompt)
            return response.content.strip()

    async def invoke_batch(
        self,
        prompts: List[str],
        use_fast: bool = False,
        max_concurrency: int = 10,
    ) -> List[str]:
        """Invoke the LLM on multiple prompts concurrently.

        Args:
            prompts: List of prompts to process
            use_fast: If True, use the fast model
            max_concurrency: Maximum concurrent requests

        Returns:
            List of response contents in the same order as prompts
        """
        if not prompts:
            return []

        model = self.get_model(use_fast)
        semaphore = asyncio.Semaphore(max_concurrency)

        async def _invoke_one(prompt: str, index: int) -> tuple[int, str]:
            async with semaphore:
                try:
                    response = await model.ainvoke(prompt)
                    return index, response.content.strip()
                except Exception as exc:
                    logger.warning("Batch invoke failed for prompt {}: {}", index, exc)
                    return index, ""

        tasks = [_invoke_one(p, i) for i, p in enumerate(prompts)]
        results = await asyncio.gather(*tasks)

        # Sort by original index to maintain order
        results_sorted = sorted(results, key=lambda x: x[0])
        return [r[1] for r in results_sorted]


def get_llm_client() -> LLMClient:
    """Get the shared LLM client singleton.

    Returns:
        The shared LLMClient instance
    """
    if LLMClient._instance is None:
        LLMClient._instance = LLMClient()
    return LLMClient._instance


def reset_llm_client() -> None:
    """Reset the LLM client singleton (mainly for testing)."""
    LLMClient._instance = None


__all__ = [
    "LLMClient",
    "get_llm_client",
    "reset_llm_client",
]

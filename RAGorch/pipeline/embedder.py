"""Text embedding service using OpenRouter or OpenAI.

Per the pipeline spec:
- Embeddings are computed over VLM-generated markdown (text pages) or
  extended description (graphics-only pages)
- Embeddings are used for semantic search in the agent
- Retrieval returns page rasters, not text
"""
from __future__ import annotations

import asyncio
from typing import List, Optional

import httpx
from loguru import logger

from ..config import get_settings
from .fallback import FallbackChain, create_embedding_chain


def get_embedding_text(
    markdown: Optional[str],
    extended_description: Optional[str],
    content_type: str,
) -> str:
    """Get the text to embed based on content type.

    Args:
        markdown: VLM-generated markdown (for text pages)
        extended_description: VLM-generated description (for graphics-only)
        content_type: "markdown", "extended_description", or "skipped"

    Returns:
        Text to embed, or empty string if nothing to embed
    """
    if content_type == "skipped":
        return ""
    if content_type == "extended_description":
        return extended_description or ""
    # Default to markdown for text pages
    return markdown or ""


class TextEmbedder:
    """Generate text embeddings via OpenRouter API."""

    def __init__(self) -> None:
        self.settings = get_settings()

    def _create_async_client(self) -> httpx.AsyncClient:
        """Create a new async HTTP client for embeddings."""
        api_key = self.settings.text_embedding_api_key or self.settings.openrouter_api_key
        return httpx.AsyncClient(
            base_url="https://openrouter.ai/api/v1",
            timeout=httpx.Timeout(connect=30.0, read=120.0, write=30.0, pool=30.0),
            headers={
                "Authorization": f"Bearer {api_key}",
                "HTTP-Referer": "orchard-ai",
                "X-Title": "Orchard RAGorch Embeddings",
            },
        )

    async def embed_texts(
        self,
        texts: List[str],
        batch_size: int = 100,
    ) -> List[List[float]]:
        """
        Generate embeddings for a list of texts.
        
        Args:
            texts: List of text strings to embed
            batch_size: Number of texts per API call (default 100)
        
        Returns:
            List of embedding vectors (each is a list of floats), aligned with input texts
        """
        if not texts:
            return []

        model = self.settings.text_embedding_model
        all_embeddings: List[List[float]] = []

        async with self._create_async_client() as client:
            # Process in batches
            for i in range(0, len(texts), batch_size):
                batch = texts[i : i + batch_size]
                batch_num = i // batch_size + 1
                total_batches = (len(texts) + batch_size - 1) // batch_size
                
                logger.info(
                    "Embedding batch {}/{} ({} texts)",
                    batch_num,
                    total_batches,
                    len(batch),
                )
                
                try:
                    batch_embeddings = await self._embed_batch(client, model, batch)
                    all_embeddings.extend(batch_embeddings)
                except Exception as exc:
                    logger.error("Embedding batch {} failed: {}", batch_num, exc)
                    # Fill with None/empty for failed batch to maintain alignment
                    all_embeddings.extend([[] for _ in batch])
        
        return all_embeddings

    async def _embed_batch(
        self,
        client: httpx.AsyncClient,
        model: str,
        texts: List[str],
    ) -> List[List[float]]:
        """Embed a single batch of texts."""
        # Filter out empty texts but track indices for alignment
        non_empty_texts = []
        non_empty_indices = []
        for idx, text in enumerate(texts):
            if text and text.strip():
                non_empty_texts.append(text)
                non_empty_indices.append(idx)
        
        if not non_empty_texts:
            return [[] for _ in texts]
        
        payload = {
            "model": model,
            "input": non_empty_texts,
            "encoding_format": "float",
        }
        
        max_attempts = 3
        for attempt in range(1, max_attempts + 1):
            try:
                response = await client.post("/embeddings", json=payload)
                
                if response.status_code == 429:
                    wait_time = 2 ** attempt
                    logger.warning("Rate limited, waiting {}s", wait_time)
                    await asyncio.sleep(wait_time)
                    continue
                
                response.raise_for_status()
                data = response.json()
                
                # Extract embeddings from response
                embedding_data = data.get("data", [])
                
                # Build result list maintaining original indices
                result: List[List[float]] = [[] for _ in texts]
                for item in embedding_data:
                    original_idx = non_empty_indices[item["index"]]
                    result[original_idx] = item["embedding"]
                
                return result
                
            except httpx.HTTPError as exc:
                logger.warning(
                    "Embedding request failed (attempt {}/{}): {}",
                    attempt, max_attempts, exc,
                )
                if attempt < max_attempts:
                    await asyncio.sleep(attempt)
                    continue
                raise
        
        raise RuntimeError("Embedding request exhausted retries")

    async def close(self) -> None:
        """Close the HTTP client."""
        return


__all__ = ["TextEmbedder", "get_embedding_text"]

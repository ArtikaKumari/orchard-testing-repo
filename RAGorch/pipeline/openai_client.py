"""Direct OpenAI client for vision API calls (fallback provider)."""
from __future__ import annotations

import asyncio
import json
from typing import Any, Dict, List, Optional

import httpx
from loguru import logger

from ..config import get_settings


class OpenAIDirectClient:
    """
    Async client for direct OpenAI API calls with vision support.
    
    Used as Tier 3 fallback when OpenRouter is unavailable.
    Mirrors the interface of OpenRouterClient for easy swapping.
    """

    def __init__(self) -> None:
        self.settings = get_settings()
        self._base_url = self.settings.openai_base_url.rstrip("/")
        self._api_key = self.settings.openai_api_key
        self._model = self.settings.openai_vlm_model
        self._async_client: Optional[httpx.AsyncClient] = None
        self._async_client_loop: Optional[asyncio.AbstractEventLoop] = None

    def _get_async_client(self) -> httpx.AsyncClient:
        """Get or create async client for the current event loop."""
        try:
            current_loop = asyncio.get_running_loop()
        except RuntimeError:
            current_loop = None

        if self._async_client is None or (
            current_loop is not None
            and self._async_client_loop != current_loop
        ):
            timeout = httpx.Timeout(
                connect=30.0,
                read=self.settings.classification_timeout,
                write=30.0,
                pool=30.0,
            )
            self._async_client = httpx.AsyncClient(
                base_url=self._base_url,
                timeout=timeout,
                headers={
                    "Authorization": f"Bearer {self._api_key}",
                    "Content-Type": "application/json",
                },
            )
            self._async_client_loop = current_loop

        return self._async_client

    async def close_async(self) -> None:
        """Close the async client if it was created."""
        if self._async_client is not None:
            await self._async_client.aclose()
            self._async_client = None
            self._async_client_loop = None

    async def classify_page_async(
        self,
        prompt: str,
        image_base64: Optional[str] = None,
        extra_text: Optional[str] = None,
        context: Optional[str] = None,
    ) -> str:
        """
        Run a classification prompt via OpenAI's chat completions API.
        
        Args:
            prompt: The system/user prompt for classification
            image_base64: Base64-encoded image data
            extra_text: Additional text context (e.g., extracted text preview)
            context: Human-readable context for logging (e.g., "job X page Y")
        
        Returns:
            Raw response text from the model
        
        Raises:
            RuntimeError: If the API call fails or returns no content
        """
        if not self._api_key:
            raise RuntimeError("OpenAI API key not configured (OPENAI_API_KEY)")

        operation = "OpenAI classification"
        if context:
            operation = f"{operation} ({context})"

        client = self._get_async_client()

        # Build message content
        content: List[Dict[str, Any]] = [{"type": "text", "text": prompt}]

        if extra_text:
            content.append({"type": "text", "text": extra_text})

        if image_base64:
            content.append({
                "type": "image_url",
                "image_url": {
                    "url": f"data:image/png;base64,{image_base64}",
                    "detail": "auto",
                },
            })

        payload = {
            "model": self._model,
            "messages": [{"role": "user", "content": content}],
            "max_tokens": 500,
        }

        try:
            logger.info("{}: calling OpenAI direct", operation)
            response = await client.post("/chat/completions", json=payload)

            if response.status_code == 429:
                logger.warning("{}: rate limited by OpenAI", operation)
                raise RuntimeError(f"{operation}: rate limited")

            if response.status_code >= 400:
                logger.error(
                    "%s failed (%s): %s",
                    operation,
                    response.status_code,
                    response.text[:500],
                )
                response.raise_for_status()

            data = response.json()
            logger.debug("OpenAI response: %s", json.dumps(data, indent=2)[:1000])

            # Extract text from response
            choices = data.get("choices", [])
            if choices:
                message = choices[0].get("message", {})
                text = message.get("content", "").strip()
                if text:
                    return text

            raise RuntimeError(f"{operation}: no content in response")

        except httpx.HTTPError as exc:
            logger.exception("%s failed: %s", operation, exc)
            raise RuntimeError(f"{operation} failed: {exc}") from exc


__all__ = ["OpenAIDirectClient"]

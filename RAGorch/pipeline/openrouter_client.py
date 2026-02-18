"""Thin client for interacting with OpenRouter's Responses API."""
from __future__ import annotations

import asyncio
import json
import time
from typing import Any, Dict, List, Optional

import httpx
from loguru import logger

from ..config import get_settings


class OpenRouterClient:
    """Helper around OpenRouter Responses endpoint with sync and async support."""

    def __init__(self) -> None:
        self.settings = get_settings()
        self._base_url = str(self.settings.openrouter_base_url).rsplit("/responses", 1)[0]
        self._headers = {
            "Authorization": f"Bearer {self.settings.openrouter_api_key}",
            "HTTP-Referer": "orchard-ai",  # best practice for OpenRouter
            "X-Title": "Orchard RAGorch",
        }
        self._client = httpx.Client(
            base_url=self._base_url,
            timeout=self.settings.request_timeout,
            headers=self._headers,
        )
        self._async_client: Optional[httpx.AsyncClient] = None
        self._async_client_loop: Optional[asyncio.AbstractEventLoop] = None

    def _get_async_client(self) -> httpx.AsyncClient:
        """
        Get or create async client for the current event loop.
        
        IMPORTANT: httpx.AsyncClient is bound to the event loop it was created on.
        Since we use asyncio.run() multiple times (which creates new loops each time),
        we must detect loop changes and recreate the client.
        """
        try:
            current_loop = asyncio.get_running_loop()
        except RuntimeError:
            current_loop = None

        # Check if we need a new client (first time, or loop changed)
        if self._async_client is None or (
            current_loop is not None and 
            hasattr(self, '_async_client_loop') and 
            self._async_client_loop != current_loop
        ):
            # Close old client if it exists (best effort, may fail if loop is dead)
            if self._async_client is not None:
                try:
                    # Can't await here, just abandon the old client
                    pass
                except Exception:
                    pass
            
            # Configure connection pool for high concurrency
            limits = httpx.Limits(
                max_connections=20,
                max_keepalive_connections=10,
                keepalive_expiry=30.0,
            )
            # Explicit timeout configuration for async - httpx.Timeout is more reliable
            # than a simple float for async operations
            timeout = httpx.Timeout(
                connect=30.0,  # Time to establish connection
                read=self.settings.request_timeout,  # Time to receive response
                write=30.0,  # Time to send request
                pool=30.0,  # Time to acquire connection from pool
            )
            self._async_client = httpx.AsyncClient(
                base_url=self._base_url,
                timeout=timeout,
                headers=self._headers,
                limits=limits,
            )
            self._async_client_loop = current_loop
            
        return self._async_client

    async def close_async(self) -> None:
        """Close the async client if it was created."""
        if self._async_client is not None:
            await self._async_client.aclose()
            self._async_client = None
            self._async_client_loop = None

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    def classify_page(
        self,
        prompt: str,
        image_base64: Optional[str] = None,
        extra_text: Optional[str] = None,
        context: Optional[str] = None,
    ) -> str:
        """Run a classification prompt and return the raw response text."""

        operation = "page classification"
        if context:
            operation = f"{operation} ({context})"

        response = self._responses_request(
            prompt=prompt,
            image_base64=image_base64,
            extra_text=extra_text,
            operation=operation,
        )
        return response

    def transcribe_handwriting(
        self,
        prompt: str,
        image_base64: Optional[str] = None,
        extra_text: Optional[str] = None,
        context: Optional[str] = None,
        operation: Optional[str] = None,
        model: Optional[str] = None,
    ) -> str:
        op_label = operation or "handwriting transcription"
        if context:
            op_label = f"{op_label} ({context})"
        return self._responses_request(
            prompt=prompt,
            image_base64=image_base64,
            extra_text=extra_text,
            operation=op_label,
            model=model,
        )

    # ------------------------------------------------------------------
    # Async Public API
    # ------------------------------------------------------------------

    async def classify_page_async(
        self,
        prompt: str,
        image_base64: Optional[str] = None,
        extra_text: Optional[str] = None,
        context: Optional[str] = None,
    ) -> str:
        """Async version of classify_page for batched operations."""
        operation = "page classification"
        if context:
            operation = f"{operation} ({context})"
        return await self._responses_request_async(
            prompt=prompt,
            image_base64=image_base64,
            extra_text=extra_text,
            operation=operation,
        )

    async def transcribe_handwriting_async(
        self,
        prompt: str,
        image_base64: Optional[str] = None,
        extra_text: Optional[str] = None,
        context: Optional[str] = None,
        operation: Optional[str] = None,
        model: Optional[str] = None,
    ) -> str:
        """Async version of transcribe_handwriting for batched operations."""
        op_label = operation or "handwriting transcription"
        if context:
            op_label = f"{op_label} ({context})"
        return await self._responses_request_async(
            prompt=prompt,
            image_base64=image_base64,
            extra_text=extra_text,
            operation=op_label,
            model=model,
        )

    # ------------------------------------------------------------------
    # Internal plumbing
    # ------------------------------------------------------------------

    def _responses_request(
        self,
        prompt: str,
        image_base64: Optional[str] = None,
        extra_text: Optional[str] = None,
        operation: str = "OpenRouter request",
        model: Optional[str] = None,
    ) -> str:
        """Send a request to OpenRouter's Responses endpoint."""

        content: List[Dict[str, Any]] = [
            {
                "type": "input_text",
                "text": prompt,
            }
        ]

        if extra_text:
            content.append({"type": "input_text", "text": extra_text})

        if image_base64:
            data_url = f"data:image/png;base64,{image_base64}"
            content.append(
                {
                    "type": "input_image",
                    "image_url": data_url,
                    "detail": "auto",
                }
            )

        payload: Dict[str, Any] = {
            "model": model or self.settings.vlm_model,
            "input": [
                {
                    "role": "user",
                    "content": content,
                }
            ],
        }

        max_attempts = 3
        for attempt in range(1, max_attempts + 1):
            try:
                logger.info("{}: attempt {}/{}", operation, attempt, max_attempts)
                # Prefer the new Responses endpoint; fall back to chat if necessary
                url_suffix = "/responses"
                response = self._client.post(url_suffix, json=payload)
                if response.status_code == 404:
                    logger.warning(
                        "Responses endpoint not found, falling back to chat/completions"
                    )
                    payload_legacy = {
                        "model": model or self.settings.vlm_model,
                        "messages": [
                            {
                                "role": "user",
                                "content": content,
                            }
                        ],
                    }
                    response = self._client.post("/chat/completions", json=payload_legacy)
                if response.status_code >= 400:
                    logger.error(
                        "%s failed (%s): %s", operation, response.status_code, response.text
                    )
                response.raise_for_status()
            except httpx.HTTPError as exc:  # pragma: no cover - network errors
                logger.exception("%s failed: %s", operation, exc)
                raise

            try:
                data = response.json()
            except json.JSONDecodeError as exc:
                body_preview = response.text[:500].strip()
                logger.warning(
                    "%s returned non-JSON body on attempt %s/%s: %s",
                    operation,
                    attempt,
                    max_attempts,
                    body_preview or "<empty>",
                )
                if attempt < max_attempts:
                    time.sleep(1 * attempt)
                    continue
                raise RuntimeError(f"{operation} returned an unreadable response") from exc

            logger.debug("OpenRouter raw response: %s", json.dumps(data, indent=2)[:2000])

            output_text = self._extract_text_from_response(data)
            if output_text:
                return output_text

            logger.warning(
                "%s yielded no text output on attempt %s/%s", operation, attempt, max_attempts
            )
            if attempt < max_attempts:
                time.sleep(1 * attempt)
                continue
            raise RuntimeError(f"{operation} returned no text output")

    async def _responses_request_async(
        self,
        prompt: str,
        image_base64: Optional[str] = None,
        extra_text: Optional[str] = None,
        operation: str = "OpenRouter request",
        model: Optional[str] = None,
    ) -> str:
        """Async version of _responses_request for parallel VLM calls."""
        client = self._get_async_client()

        content: List[Dict[str, Any]] = [{"type": "input_text", "text": prompt}]
        if extra_text:
            content.append({"type": "input_text", "text": extra_text})
        if image_base64:
            data_url = f"data:image/png;base64,{image_base64}"
            content.append({"type": "input_image", "image_url": data_url, "detail": "auto"})

        payload: Dict[str, Any] = {
            "model": model or self.settings.vlm_model,
            "input": [{"role": "user", "content": content}],
        }

        max_attempts = 3
        for attempt in range(1, max_attempts + 1):
            try:
                logger.info("{}: attempt {}/{}", operation, attempt, max_attempts)
                response = await client.post("/responses", json=payload)

                if response.status_code == 404:
                    logger.warning("Responses endpoint not found, falling back to chat/completions")
                    payload_legacy = {
                        "model": model or self.settings.vlm_model,
                        "messages": [{"role": "user", "content": content}],
                    }
                    response = await client.post("/chat/completions", json=payload_legacy)

                if response.status_code == 429:
                    # Rate limited - exponential backoff
                    wait_time = 2 ** attempt
                    logger.warning("{}: rate limited, waiting {}s", operation, wait_time)
                    await asyncio.sleep(wait_time)
                    continue

                if response.status_code >= 400:
                    logger.error("%s failed (%s): %s", operation, response.status_code, response.text)
                response.raise_for_status()

            except httpx.HTTPError as exc:
                logger.exception("%s failed: %s", operation, exc)
                if attempt < max_attempts:
                    await asyncio.sleep(1 * attempt)
                    continue
                raise

            try:
                data = response.json()
            except json.JSONDecodeError as exc:
                body_preview = response.text[:500].strip()
                logger.warning(
                    "%s returned non-JSON on attempt %s/%s: %s",
                    operation, attempt, max_attempts, body_preview or "<empty>",
                )
                if attempt < max_attempts:
                    await asyncio.sleep(1 * attempt)
                    continue
                raise RuntimeError(f"{operation} returned unreadable response") from exc

            logger.debug("OpenRouter async response: %s", json.dumps(data, indent=2)[:2000])
            output_text = self._extract_text_from_response(data)
            if output_text:
                return output_text

            logger.warning("%s yielded no text on attempt %s/%s", operation, attempt, max_attempts)
            if attempt < max_attempts:
                await asyncio.sleep(1 * attempt)
                continue
            raise RuntimeError(f"{operation} returned no text output")

        raise RuntimeError(f"{operation} exhausted retries")

    @staticmethod
    def _extract_text_from_response(payload: Dict[str, Any]) -> str:
        """Handle both Responses and chat-completion payloads."""

        if "output" in payload:
            outputs = payload.get("output", [])
            texts: List[str] = []
            for item in outputs:
                item_type = item.get("type")
                if item_type == "output_text":
                    texts.append(item.get("text", ""))
                    continue
                if item_type == "message":
                    for segment in item.get("content", []):
                        if segment.get("type") == "output_text":
                            texts.append(segment.get("text", ""))
            if texts:
                joined = "\n".join(filter(None, texts)).strip()
                if joined:
                    return joined

        if "choices" in payload:
            choices = payload.get("choices", [])
            for choice in choices:
                message = choice.get("message") or {}
                if isinstance(message, dict):
                    return message.get("content", "").strip()

        return ""


__all__ = ["OpenRouterClient"]

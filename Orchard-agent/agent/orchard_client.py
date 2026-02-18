"""Client for the Orchard-agent to communicate with Orchard-server.

This module provides a client for the agent to persist chat messages
directly to the database via the server API, enabling background
processing that survives client disconnections.
"""
from __future__ import annotations

from typing import Any, Dict, Optional

import httpx
from loguru import logger

from config import get_settings


class OrchardClient:
    """HTTP client for communicating with Orchard-server.

    This client allows the agent to update chat messages directly,
    enabling persistence even when the browser client disconnects.
    """

    def __init__(self, base_url: Optional[str] = None, timeout: float = 30.0):
        """Initialize the Orchard client.

        Args:
            base_url: Base URL for the Orchard server API.
                      Defaults to settings.orchard_server_url.
            timeout: Request timeout in seconds.
        """
        settings = get_settings()
        self.base_url = (base_url or settings.orchard_server_url).rstrip("/")
        self.timeout = timeout
        logger.info("OrchardClient initialized with base_url={}", self.base_url)

    async def update_message(
        self,
        thread_id: str,
        message_id: str,
        content: Optional[str] = None,
        verification: Optional[Dict[str, Any]] = None,
        metadata: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """Update a chat message in the database.

        This method is used by the agent to persist:
        - Content updates (as tokens are generated)
        - Verification results (when verification completes)
        - Additional metadata

        Args:
            thread_id: The thread ID containing the message.
            message_id: The message ID to update.
            content: Updated message content (optional).
            verification: Verification results to store (optional).
            metadata: Additional metadata to merge (optional).

        Returns:
            The updated message record from the server.

        Raises:
            httpx.HTTPStatusError: If the server returns an error status.
            httpx.RequestError: If the request fails (network error, timeout).
        """
        url = f"{self.base_url}/chat/threads/{thread_id}/messages/{message_id}"

        # Build payload with only provided fields
        payload: Dict[str, Any] = {}
        if content is not None:
            payload["content"] = content
        if verification is not None:
            payload["verification"] = verification
        if metadata is not None:
            payload["metadata"] = metadata

        if not payload:
            logger.warning("update_message called with no updates for message {}", message_id)
            return {}

        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                response = await client.patch(url, json=payload)
                response.raise_for_status()
                result = response.json()
                logger.debug(
                    "Updated message {}: content_len={}, has_verification={}",
                    message_id,
                    len(content) if content else 0,
                    verification is not None,
                )
                return result
        except httpx.HTTPStatusError as exc:
            logger.error(
                "Failed to update message {} (HTTP {}): {}",
                message_id,
                exc.response.status_code,
                exc.response.text,
            )
            raise
        except httpx.RequestError as exc:
            logger.error(
                "Network error updating message {}: {}",
                message_id,
                str(exc),
            )
            raise

    async def health_check(self) -> bool:
        """Check if the Orchard server is reachable.

        Returns:
            True if the server responds, False otherwise.
        """
        url = f"{self.base_url}/health"
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                response = await client.get(url)
                return response.status_code == 200
        except httpx.RequestError:
            return False

    async def get_prompt(self, service: str, name: str) -> Optional[str]:
        """Fetch a prompt from the server by service and name.

        Args:
            service: The service identifier (e.g., 'section', 'agent').
            name: The prompt name (e.g., 'summary', 'chronology').

        Returns:
            The prompt content if found, None otherwise.
        """
        url = f"{self.base_url}/prompts/{service}/{name}"
        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                response = await client.get(url)
                if response.status_code == 404:
                    logger.warning("Prompt not found: service={}, name={}", service, name)
                    return None
                response.raise_for_status()
                data = response.json()
                prompt = data.get("prompt", {})
                return prompt.get("content")
        except httpx.HTTPStatusError as exc:
            logger.error(
                "Failed to fetch prompt {}/{} (HTTP {}): {}",
                service,
                name,
                exc.response.status_code,
                exc.response.text,
            )
            return None
        except httpx.RequestError as exc:
            logger.error(
                "Network error fetching prompt {}/{}: {}",
                service,
                name,
                str(exc),
            )
            return None


# Singleton instance for reuse
_client_instance: Optional[OrchardClient] = None


def get_orchard_client() -> OrchardClient:
    """Get the shared OrchardClient instance.

    Returns:
        The shared OrchardClient singleton.
    """
    global _client_instance
    if _client_instance is None:
        _client_instance = OrchardClient()
    return _client_instance


def reset_orchard_client() -> None:
    """Reset the OrchardClient singleton (mainly for testing)."""
    global _client_instance
    _client_instance = None


__all__ = [
    "OrchardClient",
    "get_orchard_client",
    "reset_orchard_client",
]

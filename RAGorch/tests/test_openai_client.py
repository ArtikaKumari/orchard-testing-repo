"""Tests for the OpenAI direct client."""
import json
from unittest.mock import AsyncMock, MagicMock, patch

import httpx
import pytest

from RAGorch.pipeline.openai_client import OpenAIDirectClient


@pytest.fixture
def mock_settings():
    """Create mock settings for testing."""
    settings = MagicMock()
    settings.openai_api_key = "test-api-key"
    settings.openai_vlm_model = "gpt-5-mini"
    settings.openai_base_url = "https://api.openai.com/v1"
    settings.classification_timeout = 60.0
    return settings


class TestOpenAIDirectClient:
    """Test the OpenAIDirectClient class."""

    @pytest.mark.asyncio
    async def test_classify_page_success(self, mock_settings):
        """Test successful classification via OpenAI."""
        with patch("RAGorch.pipeline.openai_client.get_settings", return_value=mock_settings):
            client = OpenAIDirectClient()
            
            # Mock the HTTP response
            mock_response = MagicMock()
            mock_response.status_code = 200
            mock_response.json.return_value = {
                "choices": [
                    {
                        "message": {
                            "content": json.dumps({
                                "label": "PRINT-TEXT",
                                "confidence": "0.95",
                                "notes": "Test"
                            })
                        }
                    }
                ]
            }
            
            mock_client = AsyncMock()
            mock_client.post = AsyncMock(return_value=mock_response)
            
            with patch.object(client, "_get_async_client", return_value=mock_client):
                result = await client.classify_page_async(
                    prompt="Test prompt",
                    image_base64="dGVzdA==",
                    extra_text="Extra context",
                    context="test page 1",
                )
                
                # Should return the content from the response
                assert "PRINT-TEXT" in result
                
                # Verify the request was made correctly
                mock_client.post.assert_called_once()
                call_args = mock_client.post.call_args
                assert call_args[0][0] == "/chat/completions"
                payload = call_args[1]["json"]
                assert payload["model"] == "gpt-5-mini"
                assert len(payload["messages"]) == 1
                assert payload["messages"][0]["role"] == "user"

    @pytest.mark.asyncio
    async def test_classify_page_no_api_key(self, mock_settings):
        """Test error when API key is not configured."""
        mock_settings.openai_api_key = None
        
        with patch("RAGorch.pipeline.openai_client.get_settings", return_value=mock_settings):
            client = OpenAIDirectClient()
            client._api_key = None
            
            with pytest.raises(RuntimeError, match="OpenAI API key not configured"):
                await client.classify_page_async(
                    prompt="Test prompt",
                    context="test",
                )

    @pytest.mark.asyncio
    async def test_classify_page_rate_limited(self, mock_settings):
        """Test handling of rate limiting."""
        with patch("RAGorch.pipeline.openai_client.get_settings", return_value=mock_settings):
            client = OpenAIDirectClient()
            
            mock_response = MagicMock()
            mock_response.status_code = 429
            mock_response.text = "Rate limited"
            
            mock_client = AsyncMock()
            mock_client.post = AsyncMock(return_value=mock_response)
            
            with patch.object(client, "_get_async_client", return_value=mock_client):
                with pytest.raises(RuntimeError, match="rate limited"):
                    await client.classify_page_async(
                        prompt="Test prompt",
                        context="test",
                    )

    @pytest.mark.asyncio
    async def test_classify_page_http_error(self, mock_settings):
        """Test handling of HTTP errors."""
        with patch("RAGorch.pipeline.openai_client.get_settings", return_value=mock_settings):
            client = OpenAIDirectClient()
            
            mock_response = MagicMock()
            mock_response.status_code = 500
            mock_response.text = "Internal server error"
            mock_response.raise_for_status.side_effect = httpx.HTTPStatusError(
                "Server error",
                request=MagicMock(),
                response=mock_response,
            )
            
            mock_client = AsyncMock()
            mock_client.post = AsyncMock(return_value=mock_response)
            
            with patch.object(client, "_get_async_client", return_value=mock_client):
                with pytest.raises(RuntimeError):
                    await client.classify_page_async(
                        prompt="Test prompt",
                        context="test",
                    )

    @pytest.mark.asyncio
    async def test_classify_page_empty_response(self, mock_settings):
        """Test handling of empty response."""
        with patch("RAGorch.pipeline.openai_client.get_settings", return_value=mock_settings):
            client = OpenAIDirectClient()
            
            mock_response = MagicMock()
            mock_response.status_code = 200
            mock_response.json.return_value = {"choices": []}
            
            mock_client = AsyncMock()
            mock_client.post = AsyncMock(return_value=mock_response)
            
            with patch.object(client, "_get_async_client", return_value=mock_client):
                with pytest.raises(RuntimeError, match="no content"):
                    await client.classify_page_async(
                        prompt="Test prompt",
                        context="test",
                    )

    @pytest.mark.asyncio
    async def test_message_content_building(self, mock_settings):
        """Test that message content is built correctly with images."""
        with patch("RAGorch.pipeline.openai_client.get_settings", return_value=mock_settings):
            client = OpenAIDirectClient()
            
            mock_response = MagicMock()
            mock_response.status_code = 200
            mock_response.json.return_value = {
                "choices": [{"message": {"content": "test response"}}]
            }
            
            mock_client = AsyncMock()
            mock_client.post = AsyncMock(return_value=mock_response)
            
            with patch.object(client, "_get_async_client", return_value=mock_client):
                await client.classify_page_async(
                    prompt="Main prompt",
                    image_base64="aW1hZ2VkYXRh",
                    extra_text="Additional text",
                    context="test",
                )
                
                call_args = mock_client.post.call_args
                payload = call_args[1]["json"]
                content = payload["messages"][0]["content"]
                
                # Should have 3 content items: prompt, extra_text, image
                assert len(content) == 3
                assert content[0]["type"] == "text"
                assert content[0]["text"] == "Main prompt"
                assert content[1]["type"] == "text"
                assert content[1]["text"] == "Additional text"
                assert content[2]["type"] == "image_url"
                assert "data:image/png;base64,aW1hZ2VkYXRh" in content[2]["image_url"]["url"]

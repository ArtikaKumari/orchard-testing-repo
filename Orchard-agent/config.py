"""Configuration management for the Orchard-agent service."""
from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Environment-driven configuration for the agent service."""

    # OpenRouter API (used by Facts mode)
    openrouter_api_key: str = Field(..., alias="OPENROUTER_API_KEY")
    openrouter_base_url: str = Field(
        "https://openrouter.ai/api/v1", alias="OPENROUTER_BASE_URL"
    )
    default_model: str = Field(
        "x-ai/grok-4.1-fast", alias="ORCHARD_DEFAULT_MODEL"
    )

    # Sheldon mode
    # Search phase: OpenRouter (uses openrouter_api_key)
    # Generation phase: Anthropic direct (uses anthropic_api_key)
    anthropic_api_key: str = Field("", alias="ANTHROPIC_API_KEY")
    sheldon_search_model: str = Field(
        "x-ai/grok-4.1-fast", alias="SHELDON_SEARCH_MODEL"
    )
    sheldon_default_model: str = Field(
        "claude-sonnet-4-5-20250929", alias="SHELDON_DEFAULT_MODEL"
    )

    # Backend connection
    orchard_server_url: str = Field(
        "http://localhost:3000/api", alias="ORCHARD_SERVER_URL"
    )

    # Service settings
    service_host: str = Field("0.0.0.0", alias="ORCHARD_HOST")
    service_port: int = Field(8001, alias="ORCHARD_PORT")
    enable_debug: bool = Field(False, alias="ORCHARD_DEBUG")

    # Agent settings
    max_agent_steps: int = Field(10, alias="ORCHARD_MAX_STEPS")
    search_top_k: int = Field(5, alias="ORCHARD_SEARCH_TOP_K")

    model_config = SettingsConfigDict(
        env_file=Path(".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()


__all__ = ["Settings", "get_settings"]


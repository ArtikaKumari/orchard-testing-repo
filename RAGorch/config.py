"""Configuration management for the RAGorch service."""
from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Optional

from pydantic import Field, HttpUrl
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Environment-driven configuration for the service."""

    openrouter_api_key: str = Field(..., alias="OPENROUTER_API_KEY")
    openrouter_base_url: HttpUrl = Field(
        "https://openrouter.ai/api/v1/responses", alias="OPENROUTER_BASE_URL"
    )
    vlm_model: str = Field("qwen/qwen3-vl-8b-instruct", alias="VLM_MODEL")

    # Classification retry and fallback configuration
    classification_max_retries: int = Field(2, ge=1, alias="RAGORCH_CLASSIFICATION_RETRIES")
    classification_timeout: float = Field(60.0, alias="RAGORCH_CLASSIFICATION_TIMEOUT")
    
    # Fallback model (OpenRouter) - GPT-5-mini
    vlm_fallback_model: str = Field("openai/gpt-5-mini", alias="VLM_FALLBACK_MODEL")
    
    # Direct OpenAI fallback - same model, different provider for redundancy
    openai_api_key: Optional[str] = Field(default=None, alias="OPENAI_API_KEY")
    openai_vlm_model: str = Field("gpt-5-mini", alias="OPENAI_VLM_MODEL")
    openai_base_url: str = Field("https://api.openai.com/v1", alias="OPENAI_BASE_URL")

    storage_root: Path = Field(Path("/tmp/ragorch"), alias="RAGORCH_STORAGE_ROOT")
    worker_threads: int = Field(2, ge=1, alias="RAGORCH_WORKER_THREADS")
    char_threshold: int = Field(150, ge=1, alias="RAGORCH_CHAR_THRESHOLD")
    thumbnail_width: int = Field(612, ge=64, alias="RAGORCH_THUMBNAIL_WIDTH")
    callback_timeout: float = Field(10.0, alias="RAGORCH_CALLBACK_TIMEOUT")
    request_timeout: float = Field(120.0, alias="RAGORCH_REQUEST_TIMEOUT")

    # Concurrency settings for parallelism
    vlm_concurrency: int = Field(32, ge=1, alias="RAGORCH_VLM_CONCURRENCY")
    ocr_concurrency: int = Field(10, ge=1, alias="RAGORCH_OCR_CONCURRENCY")
    max_queue_size: int = Field(100, ge=1, alias="RAGORCH_MAX_QUEUE_SIZE")

    # OCR backend selection: "paddle" (default, PaddleOCR) or "vlm" (VLM-based OCR)
    ocr_backend: str = Field("vlm", alias="RAGORCH_OCR_BACKEND")
    
    # Text embedding settings (for semantic search)
    text_embedding_api_key: Optional[str] = Field(default=None, alias="TEXT_EMBEDDING_API_KEY")
    text_embedding_model: str = Field(
        "openai/text-embedding-3-small", alias="TEXT_EMBEDDING_MODEL"
    )
    text_embedding_dimension: int = Field(1536, alias="TEXT_EMBEDDING_DIMENSION")

    enable_debug_logging: bool = Field(False, alias="RAGORCH_DEBUG")
    service_host: str = Field("0.0.0.0", alias="RAGORCH_HOST")
    service_port: int = Field(8002, alias="RAGORCH_PORT")

    node_callback_base_url: Optional[HttpUrl] = Field(
        default=None, alias="ORCHARD_SERVER_CALLBACK_URL"
    )
    
    # Orchard server URL for fetching prompts
    orchard_server_url: str = Field(
        "http://localhost:3000/api", alias="ORCHARD_SERVER_URL"
    )

    # Model selection for fallback chains
    classification_model_primary: str = Field("qwen/qwen3-vl-8b-instruct", alias="RAGORCH_CLASSIFICATION_MODEL_PRIMARY")
    classification_model_secondary: str = Field("qwen/qwen3-vl-32b-instruct", alias="RAGORCH_CLASSIFICATION_MODEL_SECONDARY")
    classification_model_tertiary: str = Field("google/gemini-3-flash", alias="RAGORCH_CLASSIFICATION_MODEL_TERTIARY")

    markdown_model_primary: str = Field("qwen/qwen3-vl-8b-instruct", alias="RAGORCH_MARKDOWN_MODEL_PRIMARY")
    markdown_model_secondary: str = Field("google/gemini-3-flash", alias="RAGORCH_MARKDOWN_MODEL_SECONDARY")
    markdown_model_tertiary: str = Field("gpt-5.1-mini", alias="RAGORCH_MARKDOWN_MODEL_TERTIARY")

    description_model_primary: str = Field("google/gemini-3-flash", alias="RAGORCH_DESCRIPTION_MODEL_PRIMARY")
    description_model_secondary: str = Field("gpt-5.2-mini", alias="RAGORCH_DESCRIPTION_MODEL_SECONDARY")
    description_model_tertiary: str = Field("qwen/qwen3-vl-32b-instruct", alias="RAGORCH_DESCRIPTION_MODEL_TERTIARY")

    ocr_model_primary: str = Field("qwen/qwen3-vl-32b-instruct", alias="RAGORCH_OCR_MODEL_PRIMARY")
    ocr_model_secondary: str = Field("google/gemini-3-flash", alias="RAGORCH_OCR_MODEL_SECONDARY")
    ocr_model_tertiary: str = Field("meta-llama/llama-4-maverick", alias="RAGORCH_OCR_MODEL_TERTIARY")

    embedding_model_primary: str = Field("text-embedding-3-small", alias="RAGORCH_EMBEDDING_MODEL_PRIMARY")
    embedding_model_secondary: str = Field("openai/text-embedding-3-small", alias="RAGORCH_EMBEDDING_MODEL_SECONDARY")

    model_config = SettingsConfigDict(
        env_file=Path(".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    def ensure_storage_dirs(self) -> None:
        """Create the directories used to persist intermediate artefacts."""

        self.storage_root.mkdir(parents=True, exist_ok=True)
        (self.storage_root / "jobs").mkdir(parents=True, exist_ok=True)
        (self.storage_root / "logs").mkdir(parents=True, exist_ok=True)


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    settings.ensure_storage_dirs()
    return settings


__all__ = ["Settings", "get_settings"]

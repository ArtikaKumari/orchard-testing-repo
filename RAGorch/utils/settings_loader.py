"""Load RAGorch settings from Orchard server.

These settings mirror the RAGorch management page and override env defaults
at runtime (e.g., OCR backend and model fallback chains).
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Optional

import asyncio
import httpx
from loguru import logger

from ..config import get_settings


@dataclass(frozen=True)
class RuntimeSettings:
    """Runtime settings sourced from Orchard server (or defaults)."""
    char_threshold: int
    similarity_threshold: float
    ocr_backend: str
    classification_model_primary: str
    classification_model_secondary: str
    classification_model_tertiary: str
    markdown_model_primary: str
    markdown_model_secondary: str
    markdown_model_tertiary: str
    description_model_primary: str
    description_model_secondary: str
    description_model_tertiary: str
    ocr_model_primary: str
    ocr_model_secondary: str
    ocr_model_tertiary: str
    embedding_model_primary: str
    embedding_model_secondary: str


_settings_cache: Optional[RuntimeSettings] = None
_cache_loaded: bool = False
_MODEL_ALIASES = {
    "google/gemini-3-flash": "google/gemini-3-flash-preview",
}


def _canonical_model_id(model_id: str) -> str:
    """Resolve legacy model IDs to currently supported IDs."""
    value = (model_id or "").strip()
    return _MODEL_ALIASES.get(value, value)


def _defaults_from_env() -> RuntimeSettings:
    settings = get_settings()
    from ..pipeline.ocr_decision import SIMILARITY_THRESHOLD
    return RuntimeSettings(
        char_threshold=settings.char_threshold,
        similarity_threshold=SIMILARITY_THRESHOLD,
        ocr_backend=settings.ocr_backend,
        classification_model_primary=_canonical_model_id(settings.classification_model_primary),
        classification_model_secondary=_canonical_model_id(settings.classification_model_secondary),
        classification_model_tertiary=_canonical_model_id(settings.classification_model_tertiary),
        markdown_model_primary=_canonical_model_id(settings.markdown_model_primary),
        markdown_model_secondary=_canonical_model_id(settings.markdown_model_secondary),
        markdown_model_tertiary=_canonical_model_id(settings.markdown_model_tertiary),
        description_model_primary=_canonical_model_id(settings.description_model_primary),
        description_model_secondary=_canonical_model_id(settings.description_model_secondary),
        description_model_tertiary=_canonical_model_id(settings.description_model_tertiary),
        ocr_model_primary=_canonical_model_id(settings.ocr_model_primary),
        ocr_model_secondary=_canonical_model_id(settings.ocr_model_secondary),
        ocr_model_tertiary=_canonical_model_id(settings.ocr_model_tertiary),
        embedding_model_primary=_canonical_model_id(settings.embedding_model_primary),
        embedding_model_secondary=_canonical_model_id(settings.embedding_model_secondary),
    )


def _normalize_settings(payload: dict) -> RuntimeSettings:
    defaults = _defaults_from_env()
    return RuntimeSettings(
        char_threshold=int(payload.get("charThreshold") or defaults.char_threshold),
        similarity_threshold=float(payload.get("similarityThreshold") or defaults.similarity_threshold),
        ocr_backend=str(payload.get("ocrBackend") or defaults.ocr_backend),
        classification_model_primary=_canonical_model_id(str(payload.get("classificationModelPrimary") or defaults.classification_model_primary)),
        classification_model_secondary=_canonical_model_id(str(payload.get("classificationModelSecondary") or defaults.classification_model_secondary)),
        classification_model_tertiary=_canonical_model_id(str(payload.get("classificationModelTertiary") or defaults.classification_model_tertiary)),
        markdown_model_primary=_canonical_model_id(str(payload.get("markdownModelPrimary") or defaults.markdown_model_primary)),
        markdown_model_secondary=_canonical_model_id(str(payload.get("markdownModelSecondary") or defaults.markdown_model_secondary)),
        markdown_model_tertiary=_canonical_model_id(str(payload.get("markdownModelTertiary") or defaults.markdown_model_tertiary)),
        description_model_primary=_canonical_model_id(str(payload.get("descriptionModelPrimary") or defaults.description_model_primary)),
        description_model_secondary=_canonical_model_id(str(payload.get("descriptionModelSecondary") or defaults.description_model_secondary)),
        description_model_tertiary=_canonical_model_id(str(payload.get("descriptionModelTertiary") or defaults.description_model_tertiary)),
        ocr_model_primary=_canonical_model_id(str(payload.get("ocrModelPrimary") or defaults.ocr_model_primary)),
        ocr_model_secondary=_canonical_model_id(str(payload.get("ocrModelSecondary") or defaults.ocr_model_secondary)),
        ocr_model_tertiary=_canonical_model_id(str(payload.get("ocrModelTertiary") or defaults.ocr_model_tertiary)),
        embedding_model_primary=_canonical_model_id(str(payload.get("embeddingModelPrimary") or defaults.embedding_model_primary)),
        embedding_model_secondary=_canonical_model_id(str(payload.get("embeddingModelSecondary") or defaults.embedding_model_secondary)),
    )


async def load_ragorch_settings() -> None:
    """Load settings from Orchard server into cache."""
    global _settings_cache, _cache_loaded

    settings = get_settings()
    url = f"{settings.orchard_server_url}/admin/ragorch"

    max_attempts = 5
    for attempt in range(1, max_attempts + 1):
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.get(url)
                response.raise_for_status()
                data = response.json() or {}
                server_settings = data.get("settings", {})
                _settings_cache = _normalize_settings(server_settings)
                _cache_loaded = True
                logger.info("Loaded RAGorch settings from server")
                return
        except httpx.HTTPError as exc:
            logger.warning(
                "Failed to load RAGorch settings from server (attempt {}/{}): {}",
                attempt,
                max_attempts,
                exc,
            )
            if attempt < max_attempts:
                await asyncio.sleep(1 * attempt)
                continue
            _settings_cache = _defaults_from_env()
            _cache_loaded = True
            logger.info("Using fallback RAGorch settings from env")
            return
        except Exception as exc:  # pragma: no cover - unexpected
            logger.error("Unexpected error loading RAGorch settings: {}", exc)
            _settings_cache = _defaults_from_env()
            _cache_loaded = True
            return


def get_ragorch_settings() -> RuntimeSettings:
    """Get cached runtime settings (falls back to env defaults)."""
    global _settings_cache, _cache_loaded
    if not _cache_loaded or _settings_cache is None:
        _settings_cache = _defaults_from_env()
        _cache_loaded = True
    return _settings_cache


async def refresh_ragorch_settings() -> None:
    """Reload runtime settings from server."""
    global _settings_cache, _cache_loaded
    _settings_cache = None
    _cache_loaded = False
    await load_ragorch_settings()


__all__ = [
    "RuntimeSettings",
    "load_ragorch_settings",
    "refresh_ragorch_settings",
    "get_ragorch_settings",
]

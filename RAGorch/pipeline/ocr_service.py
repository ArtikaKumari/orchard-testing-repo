"""Unified OCR service with configurable backend.

This module provides a unified interface for OCR that can route to either:
- PaddleOCR (default, synchronous)
- VLM-based OCR (experimental, async)

The backend is selected via the RAGORCH_OCR_BACKEND environment variable.
"""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import List, Optional, Protocol, Union

from loguru import logger

from ..config import get_settings
from ..models import TextFragment


@dataclass
class UnifiedOCRResult:
    """Unified result from any OCR backend."""
    text: str
    fragments: List[TextFragment]
    backend_used: str
    model_used: Optional[str] = None


class OCRBackend(Protocol):
    """Protocol for OCR backends."""

    async def run_async(
        self,
        image_path: Path,
        page_width: float,
        page_height: float,
        job_id: Optional[str] = None,
        page_index: Optional[int] = None,
    ) -> UnifiedOCRResult:
        """Run OCR on an image asynchronously."""
        ...


class PaddleOCRBackend:
    """PaddleOCR backend wrapper (sync internally, async wrapper)."""

    def __init__(self) -> None:
        from .ocr import OCRService
        self._service = OCRService()

    async def run_async(
        self,
        image_path: Path,
        page_width: float,
        page_height: float,
        job_id: Optional[str] = None,
        page_index: Optional[int] = None,
    ) -> UnifiedOCRResult:
        """Run PaddleOCR (synchronous under the hood)."""
        import asyncio

        # Run sync OCR in thread pool to not block event loop
        loop = asyncio.get_event_loop()
        result = await loop.run_in_executor(
            None,
            lambda: self._service.run(
                image_path,
                page_width=page_width,
                page_height=page_height,
            ),
        )

        return UnifiedOCRResult(
            text=result.text,
            fragments=result.fragments,
            backend_used="paddle",
            model_used="PaddleOCR",
        )


class VLMOCRBackend:
    """VLM-based OCR backend."""

    def __init__(self) -> None:
        from .vlm_ocr import VLMOCRService
        self._service = VLMOCRService()

    async def run_async(
        self,
        image_path: Path,
        page_width: float,
        page_height: float,
        job_id: Optional[str] = None,
        page_index: Optional[int] = None,
    ) -> UnifiedOCRResult:
        """Run VLM OCR."""
        result = await self._service.run(
            image_path=image_path,
            page_width=page_width,
            page_height=page_height,
            job_id=job_id,
            page_index=page_index,
        )

        return UnifiedOCRResult(
            text=result.text,
            fragments=result.fragments,
            backend_used="vlm",
            model_used=result.model_used,
        )


class UnifiedOCRService:
    """Unified OCR service that routes to configured backend.

    Usage:
        service = UnifiedOCRService()
        result = await service.run(image_path, page_width, page_height)
    """

    def __init__(self, backend: Optional[str] = None) -> None:
        """Initialize with specified or configured backend.

        Args:
            backend: "paddle" or "vlm". If None, uses config setting.
        """
        from ..utils.settings_loader import get_ragorch_settings
        settings = get_ragorch_settings()
        self._backend_name = backend or settings.ocr_backend

        if self._backend_name == "vlm":
            self._backend: OCRBackend = VLMOCRBackend()
            logger.info("OCR service initialized with VLM backend")
        else:
            self._backend = PaddleOCRBackend()
            logger.info("OCR service initialized with PaddleOCR backend")

    @property
    def backend_name(self) -> str:
        """Return the name of the active backend."""
        return self._backend_name

    async def run(
        self,
        image_path: Path,
        page_width: float,
        page_height: float,
        job_id: Optional[str] = None,
        page_index: Optional[int] = None,
    ) -> UnifiedOCRResult:
        """Run OCR using the configured backend.

        Args:
            image_path: Path to the image file
            page_width: Page width in PDF points (for bbox scaling)
            page_height: Page height in PDF points (for bbox scaling)
            job_id: Optional job ID for logging
            page_index: Optional page index for logging

        Returns:
            UnifiedOCRResult with text, fragments, and backend info
        """
        log_context = f"page={page_index + 1 if page_index is not None else '?'}"
        if job_id:
            log_context = f"job={job_id} {log_context}"

        logger.debug("OCR starting ({}) backend={}", log_context, self._backend_name)

        result = await self._backend.run_async(
            image_path=image_path,
            page_width=page_width,
            page_height=page_height,
            job_id=job_id,
            page_index=page_index,
        )

        logger.info(
            "OCR complete ({}): {} chars, {} fragments using {}",
            log_context,
            len(result.text),
            len(result.fragments),
            result.backend_used,
        )

        return result


def get_ocr_service(backend: Optional[str] = None) -> UnifiedOCRService:
    """Factory function to get an OCR service instance.

    Args:
        backend: "paddle" or "vlm". If None, uses config setting.

    Returns:
        Configured UnifiedOCRService instance
    """
    return UnifiedOCRService(backend=backend)


__all__ = [
    "UnifiedOCRResult",
    "UnifiedOCRService",
    "PaddleOCRBackend",
    "VLMOCRBackend",
    "get_ocr_service",
]

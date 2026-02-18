"""FastAPI entrypoint for the RAGorch orchestration service."""
from __future__ import annotations

import json
import sys
import uuid
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from loguru import logger
from pydantic import BaseModel

from .config import get_settings
from .models import ErrorResponse, JobStatus, JobStatusResponse, ProcessOptions, SubmitJobResponse
from .pipeline.orchestrator import PipelineOrchestrator
from .utils.prompt_loader import load_prompts, refresh_prompts, get_cached_prompts
from .utils.settings_loader import (
    load_ragorch_settings,
    refresh_ragorch_settings,
    get_ragorch_settings,
)


# Response models for queue endpoints
class QueueStatsResponse(BaseModel):
    """Queue statistics."""
    queued_count: int
    active_count: int
    completed_count: int
    failed_count: int
    total_processed: int
    worker_count: int
    max_queue_size: int


class QueueJobItem(BaseModel):
    """A job in the queue list."""
    job_id: str
    status: str
    stage: str
    progress: float
    message: Optional[str]
    document_name: Optional[str]
    matter_id: Optional[str]
    created_at: datetime
    updated_at: datetime


class QueueActiveItem(BaseModel):
    """An actively processing job."""
    job_id: str
    document_name: str
    queued_at: datetime
    matter_id: Optional[str]


class QueueListResponse(BaseModel):
    """Response for queue listing."""
    jobs: List[QueueJobItem]
    total: int


class QueueActiveResponse(BaseModel):
    """Response for active jobs listing."""
    active: List[QueueActiveItem]
    count: int

settings = get_settings()
logger.remove()
logger.add(
    sys.stderr,
    level="DEBUG" if settings.enable_debug_logging else "INFO",
    colorize=False,
    enqueue=False,
)
orchestrator = PipelineOrchestrator()
app = FastAPI(title="RAGorch", version="0.1.0", description="Alternative orchestration pipeline")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"]
    ,
    allow_headers=["*"],
)


@app.on_event("startup")
async def _startup_event() -> None:
    logger.info("Loading prompts from server...")
    await load_prompts()
    logger.info("Loading RAGorch settings from server...")
    await load_ragorch_settings()


@app.on_event("shutdown")
def _shutdown_event() -> None:
    logger.info("Shutting down RAGorch service")
    orchestrator.shutdown()


@app.get("/health")
def health_check() -> JSONResponse:
    return JSONResponse(
        {
            "status": "ok",
            "storage_root": str(settings.storage_root),
            "vlm_model": settings.vlm_model,
        }
    )


@app.post("/prompts/refresh")
async def prompts_refresh() -> JSONResponse:
    """Reload prompts from the server without restarting."""
    await refresh_prompts()
    return JSONResponse({
        "status": "ok",
        "prompts_loaded": len(get_cached_prompts()),
    })


@app.post("/settings/refresh")
async def settings_refresh() -> JSONResponse:
    """Reload RAGorch settings from the server without restarting."""
    await refresh_ragorch_settings()
    current = get_ragorch_settings()
    return JSONResponse({
        "status": "ok",
        "ocrBackend": current.ocr_backend,
        "models": {
            "classificationPrimary": current.classification_model_primary,
            "markdownPrimary": current.markdown_model_primary,
            "descriptionPrimary": current.description_model_primary,
            "ocrPrimary": current.ocr_model_primary,
            "embeddingPrimary": current.embedding_model_primary,
        },
    })


@app.get("/settings")
def settings_list() -> JSONResponse:
    """List currently cached RAGorch settings (for debugging)."""
    current = get_ragorch_settings()
    return JSONResponse({
        "ocrBackend": current.ocr_backend,
        "classificationModelPrimary": current.classification_model_primary,
        "classificationModelSecondary": current.classification_model_secondary,
        "classificationModelTertiary": current.classification_model_tertiary,
        "markdownModelPrimary": current.markdown_model_primary,
        "markdownModelSecondary": current.markdown_model_secondary,
        "markdownModelTertiary": current.markdown_model_tertiary,
        "descriptionModelPrimary": current.description_model_primary,
        "descriptionModelSecondary": current.description_model_secondary,
        "descriptionModelTertiary": current.description_model_tertiary,
        "ocrModelPrimary": current.ocr_model_primary,
        "ocrModelSecondary": current.ocr_model_secondary,
        "ocrModelTertiary": current.ocr_model_tertiary,
        "embeddingModelPrimary": current.embedding_model_primary,
        "embeddingModelSecondary": current.embedding_model_secondary,
    })


@app.get("/prompts")
def prompts_list() -> JSONResponse:
    """List currently cached prompts (for debugging)."""
    cached = get_cached_prompts()
    return JSONResponse({
        "prompts": [
            {"name": name, "length": len(content)}
            for name, content in cached.items()
        ]
    })


@app.post(
    "/process",
    response_model=SubmitJobResponse,
    responses={400: {"model": ErrorResponse}},
)
async def process_document(
    file: UploadFile = File(...),
    callback_url: Optional[str] = Form(default=None),
    metadata: Optional[str] = Form(default=None),
    max_pages: Optional[int] = Form(default=None),
) -> SubmitJobResponse:
    if file.content_type not in {"application/pdf", "application/octet-stream"}:
        raise HTTPException(status_code=400, detail="Only PDF uploads are supported")

    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")

    metadata_dict = {}
    if metadata:
        try:
            metadata_dict = json.loads(metadata)
            if not isinstance(metadata_dict, dict):
                raise ValueError("metadata must be a JSON object")
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=f"Invalid metadata: {exc}") from exc

    temp_dir = settings.storage_root / "uploads"
    temp_dir.mkdir(parents=True, exist_ok=True)
    temp_path = temp_dir / f"upload-{uuid.uuid4()}.pdf"
    temp_path.write_bytes(raw_bytes)

    options = ProcessOptions(
        callback_url=callback_url,
        job_metadata=metadata_dict,
        max_pages=max_pages,
    )

    try:
        response = orchestrator.enqueue(temp_path, file.filename or "document.pdf", options)
    finally:
        try:
            temp_path.unlink(missing_ok=True)
        except Exception:  # pragma: no cover - best effort cleanup
            logger.warning("Failed to remove temp file %s", temp_path)

    return response


@app.get("/jobs/{job_id}/status", response_model=JobStatusResponse)
def job_status(job_id: str) -> JobStatusResponse:
    try:
        return orchestrator.status(job_id)
    except KeyError:
        raise HTTPException(status_code=404, detail="Job not found")


@app.get("/jobs/{job_id}/result")
def job_result(job_id: str):
    try:
        result = orchestrator.result(job_id)
        return result.model_dump()
    except KeyError:
        raise HTTPException(status_code=404, detail="Job not ready or not found")


# ------------------------------------------------------------------
# Queue Visibility Endpoints
# ------------------------------------------------------------------

@app.get("/queue", response_model=QueueListResponse)
def list_queue() -> QueueListResponse:
    """
    List all jobs in the system with their current status.
    Useful for the Processing Queue UI page.
    """
    jobs = orchestrator.list_jobs()
    
    items: List[QueueJobItem] = []
    for job in jobs:
        # Extract document name and matter_id from metadata
        document_name = job.metadata.get("document_name")
        matter_id = job.metadata.get("matter_id")
        
        items.append(QueueJobItem(
            job_id=job.job_id,
            status=job.status.value,
            stage=job.stage.value,
            progress=job.progress,
            message=job.message,
            document_name=document_name,
            matter_id=matter_id,
            created_at=job.created_at,
            updated_at=job.updated_at,
        ))
    
    # Sort by created_at descending (most recent first)
    items.sort(key=lambda x: x.created_at, reverse=True)
    
    return QueueListResponse(jobs=items, total=len(items))


@app.get("/queue/active", response_model=QueueActiveResponse)
def list_active_jobs() -> QueueActiveResponse:
    """
    List jobs currently being processed by workers.
    """
    active_jobs = orchestrator.get_active_jobs()
    
    items: List[QueueActiveItem] = []
    for queued_job in active_jobs:
        # Try to get matter_id from options metadata
        matter_id = queued_job.options.job_metadata.get("matter_id") if queued_job.options.job_metadata else None
        
        items.append(QueueActiveItem(
            job_id=queued_job.job_id,
            document_name=queued_job.document_name,
            queued_at=queued_job.queued_at,
            matter_id=matter_id,
        ))
    
    return QueueActiveResponse(active=items, count=len(items))


@app.get("/queue/stats", response_model=QueueStatsResponse)
def queue_stats() -> QueueStatsResponse:
    """
    Get queue statistics including depth, worker count, and processing stats.
    """
    stats = orchestrator.get_queue_stats()
    
    if stats is None:
        # Queue not enabled, return zeros
        return QueueStatsResponse(
            queued_count=0,
            active_count=0,
            completed_count=0,
            failed_count=0,
            total_processed=0,
            worker_count=0,
            max_queue_size=0,
        )
    
    return QueueStatsResponse(
        queued_count=stats.queued_count,
        active_count=stats.active_count,
        completed_count=stats.completed_count,
        failed_count=stats.failed_count,
        total_processed=stats.total_processed,
        worker_count=stats.worker_count,
        max_queue_size=stats.max_queue_size,
    )


__all__ = ["app"]


if __name__ == "__main__":  # pragma: no cover
    import uvicorn

    uvicorn.run(
        "RAGorch.main:app",
        host=settings.service_host,
        port=settings.service_port,
        reload=False,
        log_level="info",
    )

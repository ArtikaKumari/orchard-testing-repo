"""Pydantic models shared across the service."""
from __future__ import annotations

from datetime import datetime
from enum import Enum
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field, HttpUrl


class BoundingBox(BaseModel):
    """Normalised rectangle (x/y measured from the top-left corner in PDF points)."""

    x: float
    y: float
    width: float
    height: float


class TextFragment(BaseModel):
    """Represents a fragment of extracted text with spatial metadata."""

    text: str
    bbox: BoundingBox


class SpanOrigin(str, Enum):
    MECHANICAL = "mechanical"
    OCR = "ocr"
    VLM = "vlm"


class SpanRecord(BaseModel):
    span_id: str
    page: int
    origin: SpanOrigin
    text: str
    bbox: Optional[BoundingBox] = None
    confidence: Optional[float] = None
    page_only: bool = False
    source_asset_id: Optional[str] = None


class PageClassification(str, Enum):
    """Page classification labels from VLM classifier.

    Labels per the pipeline spec:
    - print: Primarily printed text
    - handwritten: Primarily handwritten text
    - mixed: Mix of printed and handwritten text
    - graphics_only: Graphics/images without text
    - graphics_text: Graphics with embedded text (charts, diagrams with labels)
    - nonsense: Blank, corrupted, or unprocessable pages
    """
    # New spec-aligned labels
    PRINT = "print"
    HANDWRITTEN = "handwritten"
    MIXED = "mixed"
    GRAPHICS_ONLY = "graphics-only"
    GRAPHICS_TEXT = "graphics+text"
    NONSENSE = "nonsense"

    # Legacy aliases for backwards compatibility during migration
    PRINT_TEXT = "print"  # Alias for PRINT
    GRAPHIC = "graphics-only"  # Alias for GRAPHICS_ONLY
    GRAPHIC_TEXT = "graphics+text"  # Alias for GRAPHICS_TEXT


class PageAsset(BaseModel):
    page_index: int = Field(..., ge=0)
    classification: PageClassification
    text: Optional[str] = None
    fragments: List[TextFragment] = Field(default_factory=list)
    mechanical_text: Optional[str] = None
    mechanical_fragments: List[TextFragment] = Field(default_factory=list)
    markdown: Optional[str] = None
    image_path: Optional[str] = None
    metadata: Dict[str, Any] = Field(default_factory=dict)
    spans: List[SpanRecord] = Field(default_factory=list)
    text_embedding: Optional[List[float]] = None  # Pre-computed embedding for semantic search


class JobStage(str, Enum):
    """Pipeline stages per the overhaul spec.

    Stages:
    1. EXTRACTING: Parallel rasterization + mechanical extraction
    2. CLASSIFYING: VLM classification of page types
    3. CONTENT_EXTRACTING: VLM markdown or extended description
    4. OCR_DECIDING: Cross-validation + conditional OCR
    5. EMBEDDING: Generate embeddings from markdown/description
    6. COMPLETE: Job finished successfully
    """
    RECEIVED = "received"
    EXTRACTING = "extracting"  # Stage 1: Parallel raster + mechanical
    CLASSIFYING = "classifying"  # Stage 2: VLM classification
    CONTENT_EXTRACTING = "content_extracting"  # Stage 3: VLM markdown/description
    OCR_DECIDING = "ocr_deciding"  # Stage 4: Cross-validation + OCR
    EMBEDDING = "embedding"  # Stage 5: Generate embeddings
    COMPLETE = "complete"
    ERROR = "error"

    # Legacy stages (for backwards compatibility during migration)
    OCR = "ocr"  # Merged into OCR_DECIDING
    TRANSCRIBING = "transcribing"  # Merged into CONTENT_EXTRACTING
    AGGREGATING = "aggregating"  # Removed
    SEGMENTING = "segmenting"  # Archived (subdocument detection)


class JobStatus(str, Enum):
    QUEUED = "queued"
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"


class JobRecord(BaseModel):
    job_id: str
    status: JobStatus
    stage: JobStage = JobStage.RECEIVED
    progress: float = 0.0
    message: Optional[str] = None
    callback_url: Optional[HttpUrl] = None
    metadata: Dict[str, Any] = Field(default_factory=dict)
    created_at: datetime
    updated_at: datetime
    error: Optional[str] = None
    result: Optional["PipelineResult"] = None


class JobStatusResponse(BaseModel):
    job_id: str
    status: JobStatus
    stage: JobStage
    progress: float
    message: Optional[str]
    created_at: datetime
    updated_at: datetime
    error: Optional[str]
    metadata: Dict[str, Any] = Field(default_factory=dict)


class SubmitJobResponse(BaseModel):
    job_id: str
    status: JobStatus


class CallbackPayload(BaseModel):
    """Structure sent back to the Node server for progress updates."""

    job_id: str
    stage: JobStage
    progress: float
    message: Optional[str] = None
    data: Optional[Dict[str, object]] = None


class DateRange(BaseModel):
    """Represents a date range found in a document."""
    earliest: Optional[str] = None  # ISO date string
    latest: Optional[str] = None    # ISO date string


class DocumentSummary(BaseModel):
    """Structured summary of a processed document for corpus indexing."""
    inferred_title: str
    document_type: str  # e.g., "Medical Record", "Prescription", "Letter", "Lab Results"
    date_range: Optional[DateRange] = None
    key_topics: List[str] = Field(default_factory=list)
    summary: str  # 2-3 sentence description
    page_count: int


# --- Bundle Segmentation Models ---


class BoundaryDecision(str, Enum):
    """Decision about whether a page starts a new document."""
    NEW_DOCUMENT = "NEW_DOCUMENT"
    CONTINUATION = "CONTINUATION"
    UNCERTAIN = "UNCERTAIN"


class PageBoundaryResult(BaseModel):
    """Result of boundary detection for a single page."""
    page_index: int
    boundary: BoundaryDecision
    boundary_reasoning: str
    # Validation results (populated after text-based validation)
    text_validation: Optional[BoundaryDecision] = None
    validation_signals: List[str] = Field(default_factory=list)
    final_boundary: Optional[BoundaryDecision] = None  # After validation


class SubDocument(BaseModel):
    """A logical document within a multi-document bundle."""
    sub_doc_id: str
    start_page: int  # 0-indexed
    end_page: int    # 0-indexed, inclusive
    page_count: int
    
    # Classification (hierarchical)
    category: str        # CLINICAL_RECORDS, DIAGNOSTIC, etc.
    doc_type: str        # HOSPITAL, RADIOLOGY, etc.
    subtype: str         # discharge_summary, radiologist_report, etc.
    specialty: Optional[str] = None      # orthopaedic_surgery, psychiatry, etc.
    practitioner: Optional[str] = None   # Dr Name
    
    # Metadata
    inferred_title: str
    document_date: Optional[str] = None  # ISO date string YYYY-MM-DD
    summary: str


class BundleIndex(BaseModel):
    """Index of all sub-documents within a processed PDF bundle."""
    sub_documents: List[SubDocument] = Field(default_factory=list)
    total_pages: int
    uncertain_boundaries: List[int] = Field(default_factory=list)  # Pages where VLM said UNCERTAIN
    validation_overrides: List[int] = Field(default_factory=list)  # Pages where text validation disagreed


class PipelineResult(BaseModel):
    job_id: str
    document_name: str
    num_pages: int
    pages: List[PageAsset]
    completed_at: datetime
    document_summary: Optional[DocumentSummary] = None
    bundle_index: Optional[BundleIndex] = None  # Sub-document segmentation results


class ErrorResponse(BaseModel):
    error: str
    detail: Optional[str] = None


class ProcessOptions(BaseModel):
    callback_url: Optional[HttpUrl] = None
    job_metadata: Dict[str, Any] = Field(default_factory=dict)
    max_pages: Optional[int] = Field(default=None, ge=1)
    enable_debug_assets: Optional[bool] = Field(default=False)


__all__ = [
    "BoundingBox",
    "TextFragment",
    "SpanOrigin",
    "SpanRecord",
    "PageClassification",
    "PageAsset",
    "JobStage",
    "JobStatus",
    "JobRecord",
    "JobStatusResponse",
    "SubmitJobResponse",
    "CallbackPayload",
    "DateRange",
    "DocumentSummary",
    "BoundaryDecision",
    "PageBoundaryResult",
    "SubDocument",
    "BundleIndex",
    "PipelineResult",
    "ErrorResponse",
    "ProcessOptions",
]

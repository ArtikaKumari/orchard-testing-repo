"""High-level orchestration for the RAGorch pipeline."""
from __future__ import annotations

import asyncio
import threading
import uuid
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Dict, List, Optional

import httpx
from loguru import logger

from ..config import get_settings
from ..models import (
    BoundaryDecision,
    BundleIndex,
    CallbackPayload,
    JobRecord,
    JobStage,
    JobStatus,
    JobStatusResponse,
    PageAsset,
    PageBoundaryResult,
    PageClassification,
    PipelineResult,
    ProcessOptions,
    SpanOrigin,
    SubDocument,
    SubmitJobResponse,
    TextFragment,
)
# NOTE: boundary_validator and sub_doc_classifier have been archived
# See RAGorch/_archived/subdocument/README.md for reintegration instructions
from .classifier import ClassificationInput, ClassificationResult, PageClassifier
from .embedder import TextEmbedder
from .extractor import ExtractedPage, PDFExtractor
from .span_builder import SpanAssembler, SpanCandidate, asset_type_token
from ..utils.span_ids import SpanIdGenerator
from ..utils.text_similarity import jaccard_token_similarity
from .transcriber import PageTranscriber, TranscriptionInput, TranscriptionResult
from .queue import JobQueue, QueuedJob, QueueStats
from .summarizer import DocumentSummarizer


@dataclass
class PageContext:
    """Holds extraction data and classification result for a page."""
    extracted: ExtractedPage
    classification: PageClassification
    confidence: float
    notes: str
    classification_error: Optional[str] = None
    # New fields for resilient classification
    final_tier: str = ""
    classification_failed: bool = False
    extra_metadata: Optional[Dict[str, str]] = None
    # Boundary detection fields
    boundary: Optional["BoundaryDecision"] = None
    boundary_reasoning: str = ""


class PipelineOrchestrator:
    """Coordinates extraction, classification, OCR, and summarisation with parallel VLM calls."""

    def __init__(self, use_queue: bool = True) -> None:
        self.settings = get_settings()
        self.jobs: Dict[str, JobRecord] = {}
        self.lock = threading.Lock()
        self.http_client = httpx.Client(timeout=self.settings.callback_timeout)

        # Heavy initialisations
        from .ocr_service import get_ocr_service
        self.classifier = PageClassifier()
        self.ocr_service = get_ocr_service()
        self.transcriber = PageTranscriber()
        self.summarizer = DocumentSummarizer()
        self.embedder = TextEmbedder()
        # NOTE: SubDocumentClassifier has been archived - see RAGorch/_archived/subdocument/

        # Semaphore for limiting concurrent OCR (CPU-bound)
        self._ocr_semaphore = asyncio.Semaphore(self.settings.ocr_concurrency)

        # Job queue for bounded worker pool
        self._use_queue = use_queue
        self._job_queue: Optional[JobQueue] = None
        if use_queue:
            self._job_queue = JobQueue(
                process_fn=self._process_job,
                get_job_fn=lambda jid: self.jobs.get(jid),
                update_job_fn=self._update_job,
            )
            self._job_queue.start()

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    def enqueue(self, pdf_path: Path, document_name: str, options: ProcessOptions) -> SubmitJobResponse:
        job_id = str(uuid.uuid4())
        logger.info("Enqueuing job {} ({})", job_id, document_name)

        job_dir = self.settings.storage_root / "jobs" / job_id
        job_dir.mkdir(parents=True, exist_ok=True)
        stored_pdf = job_dir / "input.pdf"
        stored_pdf.write_bytes(pdf_path.read_bytes())

        now = datetime.utcnow()
        callback_url = None
        if options.callback_url:
            callback_url = str(options.callback_url)
        elif self.settings.node_callback_base_url:
            callback_url = str(self.settings.node_callback_base_url)

        job_record = JobRecord(
            job_id=job_id,
            status=JobStatus.QUEUED,
            stage=JobStage.RECEIVED,
            progress=0.0,
            message="Job received",
            callback_url=callback_url,
            metadata=options.job_metadata,
            created_at=now,
            updated_at=now,
            result=None,
        )

        with self.lock:
            self.jobs[job_id] = job_record

        if self._job_queue is not None:
            # Use the bounded worker pool
            queued_job = QueuedJob(
                job_id=job_id,
                pdf_path=stored_pdf,
                document_name=document_name,
                options=options,
                job_dir=job_dir,
            )
            if not self._job_queue.enqueue(queued_job):
                # Queue is full
                self._update_job(
                    job_id,
                    status=JobStatus.FAILED,
                    stage=JobStage.ERROR,
                    error="Queue is full",
                    message="Queue is full, please try again later",
                )
                raise RuntimeError("Job queue is full")
        else:
            # Fallback to direct thread spawn (legacy mode)
            worker = threading.Thread(
                target=self._process_job,
                args=(job_id, stored_pdf, document_name, options, job_dir),
                daemon=True,
                name=f"ragorch-job-{job_id}",
            )
            worker.start()

        return SubmitJobResponse(job_id=job_id, status=job_record.status)

    def status(self, job_id: str) -> JobStatusResponse:
        with self.lock:
            job = self.jobs.get(job_id)
            if not job:
                raise KeyError(job_id)
            return JobStatusResponse(
                job_id=job.job_id,
                status=job.status,
                stage=job.stage,
                progress=job.progress,
                message=job.message,
                created_at=job.created_at,
                updated_at=job.updated_at,
                error=job.error,
                metadata=job.metadata,
            )

    def result(self, job_id: str) -> PipelineResult:
        with self.lock:
            job = self.jobs.get(job_id)
            if not job or not job.result:
                raise KeyError(job_id)
            return job.result

    def list_jobs(self) -> List[JobRecord]:
        """Return all jobs for queue visibility."""
        with self.lock:
            return list(self.jobs.values())

    def get_queue_stats(self) -> Optional[QueueStats]:
        """Get queue statistics if queue is enabled."""
        if self._job_queue is None:
            return None
        return self._job_queue.get_stats()

    def get_active_jobs(self) -> List[QueuedJob]:
        """Get list of currently processing jobs."""
        if self._job_queue is None:
            return []
        return self._job_queue.get_active_jobs()

    def shutdown(self) -> None:
        """Gracefully shutdown the orchestrator."""
        if self._job_queue is not None:
            self._job_queue.stop()
        self.http_client.close()

    # ------------------------------------------------------------------
    # Internal: Main Job Processing (Three-Phase Pipeline)
    # ------------------------------------------------------------------

    def _process_job(
        self,
        job_id: str,
        pdf_path: Path,
        document_name: str,
        options: ProcessOptions,
        job_dir: Path,
    ) -> None:
        """
        Process a document in three phases:
        1. EXTRACT: Sequential PyMuPDF extraction
        2. CLASSIFY: Parallel VLM classification
        3. PROCESS: Per-page OCR/transcription with bounded concurrency
        """
        logger.info("Job {} started (parallel pipeline)", job_id)
        try:
            document_identifier = None
            if options.job_metadata:
                document_identifier = options.job_metadata.get("document_id")
            span_generator = SpanIdGenerator(document_identifier or job_id)
            span_assembler = SpanAssembler(span_generator)

            self._update_job(
                job_id,
                stage=JobStage.EXTRACTING,
                status=JobStatus.PROCESSING,
                message="Starting extraction",
            )

            with PDFExtractor(pdf_path, job_dir) as extractor:
                total_pages = extractor.document.page_count
                if options.max_pages:
                    total_pages = min(total_pages, options.max_pages)

                if total_pages == 0:
                    raise ValueError("PDF contains no pages")

                # PHASE 1: Extract all pages sequentially
                extracted_pages: List[ExtractedPage] = []
                for page_index in range(total_pages):
                    self._update_job(
                        job_id,
                        stage=JobStage.EXTRACTING,
                        progress=self._progress_phase(page_index, total_pages, 0.0, 0.2),
                        message=f"Extracting page {page_index + 1}/{total_pages}",
                        data={"page": page_index},
                    )
                    extracted = extractor.extract_page(page_index)
                    extracted_pages.append(extracted)
                    logger.info(
                        "Job {} page {}: extracted {} mechanical characters",
                        job_id,
                        page_index + 1,
                        extracted.characters,
                    )

                # PHASE 2: Classify all pages in parallel
                self._update_job(
                    job_id,
                    stage=JobStage.CLASSIFYING,
                    progress=20.0,
                    message=f"Classifying {total_pages} pages in parallel",
                )

                page_contexts = asyncio.run(
                    self._classify_all_pages(job_id, extracted_pages)
                )

                for ctx in page_contexts:
                    if ctx.classification_error:
                        logger.warning(
                            "Job {} page {}: classification error - {}",
                            job_id,
                            ctx.extracted.page_index + 1,
                            ctx.classification_error,
                        )
                    else:
                        logger.info(
                            "Job {} page {} classified as {} (confidence {:.2f})",
                            job_id,
                            ctx.extracted.page_index + 1,
                            ctx.classification.value,
                            ctx.confidence,
                        )

                self._update_job(
                    job_id,
                    stage=JobStage.CLASSIFYING,
                    progress=40.0,
                    message=f"Classification complete for {total_pages} pages",
                )

                # PHASE 3: Process pages (OCR/transcription) - parallelise VLM, serialise OCR
                pages: List[PageAsset] = asyncio.run(
                    self._process_all_pages(
                        job_id,
                        extractor,
                        page_contexts,
                        span_assembler,
                    )
                )

            # PHASE 4: Generate embeddings for all page texts
            self._update_job(
                job_id,
                stage=JobStage.EMBEDDING,
                progress=90.0,
                message=f"Generating embeddings for {len(pages)} pages",
            )
            
            pages = asyncio.run(self._embed_pages(job_id, pages))

            # PHASE 5: Generate document summary for corpus indexing
            self._update_job(
                job_id,
                stage=JobStage.AGGREGATING,
                progress=92.0,
                message="Generating document summary",
            )
            
            document_summary = asyncio.run(
                self.summarizer.summarize(pages, document_name)
            )

            # NOTE: Bundle segmentation (PHASE 6) has been archived
            # See RAGorch/_archived/subdocument/README.md for reintegration instructions
            bundle_index = None

            result = PipelineResult(
                job_id=job_id,
                document_name=document_name,
                num_pages=len(pages),
                pages=pages,
                completed_at=datetime.utcnow(),
                document_summary=document_summary,
                bundle_index=bundle_index,
            )

            self._finalise_success(job_id, result)

        except Exception as exc:
            logger.exception("Job {} failed", job_id)
            self._finalise_failure(job_id, str(exc))

    async def _classify_all_pages(
        self,
        job_id: str,
        extracted_pages: List[ExtractedPage],
    ) -> List[PageContext]:
        """
        Run parallel VLM classification for all pages with incremental progress reporting.
        
        Also performs boundary detection to identify sub-document boundaries.
        Uses resilient classifier which handles retries and fallbacks internally.
        No outer timeout needed - resilient classifier manages timeouts per tier.
        """
        total_pages = len(extracted_pages)
        semaphore = asyncio.Semaphore(self.settings.vlm_concurrency)
        
        # Build a lookup for quick access to pages by index
        pages_by_index: Dict[int, ExtractedPage] = {ep.page_index: ep for ep in extracted_pages}
        
        async def classify_one(ep: ExtractedPage) -> ClassificationResult:
            async with semaphore:
                # Get previous page info for boundary detection (if not first page)
                prev_raster_path = None
                prev_text_tail = None
                detect_boundary = False
                
                if detect_boundary:
                    prev_ep = pages_by_index.get(ep.page_index - 1)
                    if prev_ep:
                        prev_raster_path = prev_ep.raster_path
                        # Get last 300 chars of previous page text
                        if prev_ep.raw_text:
                            prev_text_tail = prev_ep.raw_text[-300:] if len(prev_ep.raw_text) > 300 else prev_ep.raw_text
                
                # Use the resilient classifier with boundary detection
                result = await self.classifier._resilient_classifier.classify_with_fallback(
                    page_index=ep.page_index,
                    raster_path=ep.raster_path,
                    text_preview=ep.raw_text,
                    job_id=job_id,
                    # Boundary detection parameters
                    detect_boundary=detect_boundary,
                    prev_raster_path=prev_raster_path,
                    prev_text_tail=prev_text_tail,
                )
                return ClassificationResult(
                    page_index=ep.page_index,
                    classification=result.classification,
                    confidence=result.confidence,
                    notes=result.notes,
                    error=None,
                    attempts=result.attempts,
                    final_tier=result.final_tier,
                    classification_failed=result.classification_failed,
                    extra_metadata=result.extra_metadata,
                    # Boundary detection results
                    boundary=result.boundary,
                    boundary_reasoning=result.boundary_reasoning,
                )

        # Create tasks for all pages
        tasks = {asyncio.create_task(classify_one(ep)): ep for ep in extracted_pages}
        results: Dict[int, ClassificationResult] = {}
        completed_count = 0
        progress_interval = max(1, total_pages // 10)  # Report every ~10% of pages
        
        # Track tier usage for logging
        tier_counts: Dict[str, int] = {}
        failed_count = 0
        boundary_counts: Dict[str, int] = {"NEW_DOCUMENT": 0, "CONTINUATION": 0, "UNCERTAIN": 0}
        
        # Process as they complete for incremental progress
        for coro in asyncio.as_completed(tasks.keys()):
            result = await coro
            results[result.page_index] = result
            completed_count += 1
            
            # Track tier usage
            if result.final_tier:
                tier_counts[result.final_tier] = tier_counts.get(result.final_tier, 0) + 1
            if result.classification_failed:
                failed_count += 1
            
            # Track boundary decisions
            if result.boundary:
                boundary_counts[result.boundary.value] = boundary_counts.get(result.boundary.value, 0) + 1
            
            # Report progress every N pages (20% -> 40% range for classification)
            if completed_count % progress_interval == 0 or completed_count == total_pages:
                progress = 20.0 + (completed_count / total_pages) * 20.0
                self._update_job(
                    job_id,
                    stage=JobStage.CLASSIFYING,
                    progress=progress,
                    message=f"Classified {completed_count}/{total_pages} pages",
                )

        # Log tier usage statistics
        if tier_counts:
            tier_summary = ", ".join(f"{tier}={count}" for tier, count in sorted(tier_counts.items()))
            logger.info(
                "Job {}: classification tier usage: {} (failed_fallback={})",
                job_id, tier_summary, failed_count,
            )
        
        # Log boundary detection statistics
        new_docs = boundary_counts.get("NEW_DOCUMENT", 0) + 1  # +1 for first page
        logger.info(
            "Job {}: boundary detection: {} sub-documents detected (NEW={}, CONTINUATION={}, UNCERTAIN={})",
            job_id, new_docs, boundary_counts.get("NEW_DOCUMENT", 0),
            boundary_counts.get("CONTINUATION", 0), boundary_counts.get("UNCERTAIN", 0),
        )

        # Build PageContext list matching extracted_pages order
        contexts: List[PageContext] = []
        for ep in extracted_pages:
            cr = results.get(ep.page_index)
            if cr is None:
                contexts.append(PageContext(
                    extracted=ep,
                    classification=PageClassification.PRINT_TEXT,
                    confidence=0.0,
                    notes="",
                    classification_error="Missing classification result",
                    classification_failed=True,
                    extra_metadata={
                        "classification_failed": "true",
                        "classification_warning": "Missing classification result",
                    },
                    # First page is always NEW_DOCUMENT, others UNCERTAIN when missing
                    boundary=BoundaryDecision.NEW_DOCUMENT if ep.page_index == 0 else BoundaryDecision.UNCERTAIN,
                    boundary_reasoning="Missing classification result",
                ))
            else:
                # First page is always NEW_DOCUMENT regardless of VLM response
                boundary = cr.boundary
                boundary_reasoning = cr.boundary_reasoning
                if ep.page_index == 0:
                    boundary = BoundaryDecision.NEW_DOCUMENT
                    boundary_reasoning = "First page of bundle"
                
                contexts.append(PageContext(
                    extracted=ep,
                    classification=cr.classification,
                    confidence=cr.confidence,
                    notes=cr.notes,
                    classification_error=cr.error,
                    final_tier=cr.final_tier,
                    classification_failed=cr.classification_failed,
                    extra_metadata=cr.extra_metadata,
                    boundary=boundary,
                    boundary_reasoning=boundary_reasoning,
                ))

        return contexts

    async def _embed_pages(
        self,
        job_id: str,
        pages: List[PageAsset],
    ) -> List[PageAsset]:
        """Generate embeddings for all pages with text content."""
        # Collect texts to embed (use primary text, falling back to mechanical_text)
        texts_to_embed: List[str] = []
        page_indices: List[int] = []
        
        for page in pages:
            text = page.text or page.mechanical_text or ""
            if text.strip():
                texts_to_embed.append(text)
                page_indices.append(page.page_index)
        
        if not texts_to_embed:
            logger.info("Job {}: no text to embed", job_id)
            return pages
        
        logger.info(
            "Job {}: embedding {} pages with text",
            job_id,
            len(texts_to_embed),
        )
        
        try:
            embeddings = await self.embedder.embed_texts(texts_to_embed)
            
            # Map embeddings back to pages
            embedding_map = dict(zip(page_indices, embeddings))
            
            for page in pages:
                embedding = embedding_map.get(page.page_index)
                if embedding:
                    page.text_embedding = embedding
            
            logger.info(
                "Job {}: successfully embedded {} pages",
                job_id,
                len([p for p in pages if p.text_embedding]),
            )
        except Exception as exc:
            logger.error("Job {}: embedding failed: {}", job_id, exc)
            # Continue without embeddings - server can fall back to computing them
        
        return pages

    # NOTE: _segment_bundle method has been archived
    # See RAGorch/_archived/subdocument/README.md for the original implementation

    async def _process_all_pages(
        self,
        job_id: str,
        extractor: PDFExtractor,
        page_contexts: List[PageContext],
        span_assembler: SpanAssembler,
    ) -> List[PageAsset]:
        """
        Process all pages with bounded concurrency.
        OCR is CPU-bound (limited), VLM transcription is I/O-bound (parallel).
        """
        total_pages = len(page_contexts)
        
        # Use shared OCR semaphore
        vlm_semaphore = asyncio.Semaphore(self.settings.vlm_concurrency)

        async def process_one(ctx: PageContext) -> PageAsset:
            page_index = ctx.extracted.page_index
            page_number = page_index + 1
            
            # Update progress (approximate - processing is ~40-100% of job)
            progress = 40 + (page_index / total_pages) * 55
            self._update_job(
                job_id,
                stage=JobStage.TRANSCRIBING,
                progress=progress,
                message=f"Processing page {page_number}/{total_pages} ({ctx.classification.value})",
                data={"page": page_index, "classification": ctx.classification.value},
            )

            return await self._process_single_page(
                job_id=job_id,
                extractor=extractor,
                ctx=ctx,
                span_assembler=span_assembler,
                ocr_semaphore=self._ocr_semaphore,
                vlm_semaphore=vlm_semaphore,
            )

        # Process pages concurrently (semaphores control actual parallelism)
        tasks = [process_one(ctx) for ctx in page_contexts]
        results = await asyncio.gather(*tasks, return_exceptions=True)

        # Handle any exceptions
        pages: List[PageAsset] = []
        for i, result in enumerate(results):
            if isinstance(result, Exception):
                ctx = page_contexts[i]
                logger.error(
                    "Job {} page {}: processing failed: {}",
                    job_id,
                    ctx.extracted.page_index + 1,
                    result,
                )
                # Create fallback asset
                pages.append(PageAsset(
                    page_index=ctx.extracted.page_index,
                    classification=ctx.classification,
                    text=ctx.extracted.raw_text,
                    fragments=list(ctx.extracted.text_fragments),
                    mechanical_text=ctx.extracted.raw_text,
                    mechanical_fragments=list(ctx.extracted.text_fragments),
                    metadata={"errors": [str(result)]},
                ))
            else:
                pages.append(result)

        # Sort by page index to ensure correct order
        pages.sort(key=lambda p: p.page_index)
        return pages

    async def _process_single_page(
        self,
        job_id: str,
        extractor: PDFExtractor,
        ctx: PageContext,
        span_assembler: SpanAssembler,
        ocr_semaphore: asyncio.Semaphore,
        vlm_semaphore: asyncio.Semaphore,
    ) -> PageAsset:
        """Process a single page based on its classification."""
        extracted = ctx.extracted
        classification = ctx.classification
        page_number = extracted.page_index + 1
        span_candidates: List[SpanCandidate] = []

        # Build initial metadata
        initial_metadata = {
            "classification_confidence": f"{ctx.confidence:.2f}",
            "classification_notes": ctx.notes,
            "char_count": str(extracted.characters),
        }
        
        # Add tier info if available
        if ctx.final_tier:
            initial_metadata["classification_tier"] = ctx.final_tier
        
        # Merge any extra metadata from classification (e.g., warning flags)
        if ctx.extra_metadata:
            initial_metadata.update(ctx.extra_metadata)

        asset = PageAsset(
            page_index=extracted.page_index,
            classification=classification,
            text=None,
            fragments=[],
            mechanical_text=extracted.raw_text,
            mechanical_fragments=list(extracted.text_fragments),
            markdown=None,
            metadata=initial_metadata,
        )

        try:
            if classification == PageClassification.NONSENSE:
                asset.metadata["discarded"] = "true"
                asset.mechanical_text = ""
                asset.mechanical_fragments = []
            else:
                from ..utils.settings_loader import get_ragorch_settings

                runtime_settings = get_ragorch_settings()
                char_threshold = runtime_settings.char_threshold
                similarity_threshold = runtime_settings.similarity_threshold

                raster_path = self._require_raster(extractor, extracted)
                asset.image_path = str(raster_path)

                async with vlm_semaphore:
                    markdown = await self.transcriber.run_async(
                        classification=classification,
                        image_path=raster_path,
                        mech_text=extracted.raw_text,
                        job_id=job_id,
                        page_index=extracted.page_index,
                    )
                logger.info(
                    "Job {} page {}: VLM markdown returned {} characters",
                    job_id, page_number, len(markdown),
                )
                asset.markdown = markdown

                def add_span_candidates(
                    fragments: List[TextFragment],
                    origin: SpanOrigin,
                    source_asset: str,
                ) -> None:
                    for fragment in fragments:
                        if fragment.text.strip():
                            span_candidates.append(
                                SpanCandidate(
                                    text=fragment.text,
                                    origin=origin,
                                    bbox=fragment.bbox,
                                    source_asset_id=asset_type_token(source_asset),
                                )
                            )

                if classification == PageClassification.PRINT_TEXT:
                    if extracted.characters < char_threshold:
                        logger.info(
                            "Job {} page {}: mechanical chars {} < threshold {} -> OCR",
                            job_id, page_number, extracted.characters, char_threshold,
                        )
                        async with ocr_semaphore:
                            ocr_result = await self.ocr_service.run(
                                raster_path,
                                page_width=extracted.width,
                                page_height=extracted.height,
                                job_id=job_id,
                                page_index=extracted.page_index,
                            )
                        logger.info(
                            "Job {} page {}: OCR produced {} characters",
                            job_id, page_number, len(ocr_result.text or ""),
                        )
                        asset.text = ocr_result.text
                        asset.fragments = ocr_result.fragments
                        asset.mechanical_text = ""
                        asset.mechanical_fragments = []
                        add_span_candidates(ocr_result.fragments, SpanOrigin.OCR, "vlm-fragments")
                    else:
                        similarity = jaccard_token_similarity(extracted.raw_text, markdown)
                        asset.metadata["similarity_score"] = f"{similarity:.4f}"
                        asset.metadata["similarity_threshold"] = f"{similarity_threshold:.2f}"
                        if similarity < similarity_threshold:
                            logger.info(
                                "Job {} page {}: similarity {:.2f} < {:.2f} -> OCR",
                                job_id, page_number, similarity, similarity_threshold,
                            )
                            async with ocr_semaphore:
                                ocr_result = await self.ocr_service.run(
                                    raster_path,
                                    page_width=extracted.width,
                                    page_height=extracted.height,
                                    job_id=job_id,
                                    page_index=extracted.page_index,
                                )
                            logger.info(
                                "Job {} page {}: OCR produced {} characters",
                                job_id, page_number, len(ocr_result.text or ""),
                            )
                            asset.text = ocr_result.text
                            asset.fragments = ocr_result.fragments
                            asset.mechanical_text = ""
                            asset.mechanical_fragments = []
                            add_span_candidates(ocr_result.fragments, SpanOrigin.OCR, "vlm-fragments")
                        else:
                            logger.info(
                                "Job {} page {}: similarity {:.2f} >= {:.2f} -> mechanical OK",
                                job_id, page_number, similarity, similarity_threshold,
                            )
                            asset.text = extracted.raw_text
                            asset.fragments = list(extracted.text_fragments)
                            add_span_candidates(list(extracted.text_fragments), SpanOrigin.MECHANICAL, "mechanical-fragments")
                else:
                    if extracted.characters < char_threshold:
                        asset.mechanical_text = ""
                        asset.mechanical_fragments = []
                    else:
                        asset.fragments = list(extracted.text_fragments)
                        add_span_candidates(list(extracted.text_fragments), SpanOrigin.MECHANICAL, "mechanical-fragments")
                    if classification == PageClassification.GRAPHIC:
                        asset.metadata["summary"] = markdown

        except Exception as exc:
            logger.error(
                "Job {} page {}: failed during {} processing: {}",
                job_id, page_number, classification.value, exc,
            )
            errors = asset.metadata.get("errors", [])
            errors.append(str(exc))
            asset.metadata["errors"] = errors

        # Build spans for this page
        asset.spans = span_assembler.build_page(extracted.page_index, span_candidates)
        return asset

    # ------------------------------------------------------------------
    # Job Lifecycle Helpers
    # ------------------------------------------------------------------

    def _finalise_success(self, job_id: str, result: PipelineResult) -> None:
        self._update_job(
            job_id,
            stage=JobStage.COMPLETE,
            status=JobStatus.COMPLETED,
            progress=100.0,
            message="Job completed",
            result=result,
        )
        logger.info("Job {} completed", job_id)

    def _finalise_failure(self, job_id: str, error_message: str) -> None:
        self._update_job(
            job_id,
            stage=JobStage.ERROR,
            status=JobStatus.FAILED,
            message="Job failed",
            error=error_message,
        )
        logger.error("Job {} failed: {}", job_id, error_message)

    def _update_job(
        self,
        job_id: str,
        stage: Optional[JobStage] = None,
        progress: Optional[float] = None,
        status: Optional[JobStatus] = None,
        message: Optional[str] = None,
        error: Optional[str] = None,
        data: Optional[Dict[str, object]] = None,
        result: Optional[PipelineResult] = None,
    ) -> None:
        with self.lock:
            job = self.jobs[job_id]
            if status:
                job.status = status
            if stage:
                job.stage = stage
            if progress is not None:
                job.progress = round(progress, 2)
            if message:
                job.message = message
            if error:
                job.error = error
            if result:
                job.result = result
            job.updated_at = datetime.utcnow()
            callback_url = job.callback_url
            job_metadata = dict(job.metadata)

        if callback_url and stage:
            callback_url_str = str(callback_url)
            callback_data = job_metadata
            if data:
                callback_data.update(data)
            payload = CallbackPayload(
                job_id=job_id,
                stage=stage,
                progress=job.progress,
                message=message,
                data=callback_data or None,
            )
            self._send_callback(callback_url_str, payload)

    def _send_callback(self, url: str, payload: CallbackPayload) -> None:
        try:
            response = self.http_client.post(url, json=payload.model_dump())
            response.raise_for_status()
            logger.debug(
                "Callback to {} succeeded for job {} stage {}",
                url,
                payload.job_id,
                payload.stage,
            )
        except httpx.HTTPError as exc:
            logger.warning("Failed to send callback to {}: {}", url, exc)

    # ------------------------------------------------------------------
    # Utility Methods
    # ------------------------------------------------------------------

    @staticmethod
    def _require_raster(extractor: PDFExtractor, extracted: ExtractedPage) -> Path:
        if extracted.raster_path and extracted.raster_path.exists():
            return extracted.raster_path
        raster_path = extractor.ensure_raster(extracted.page_index)
        extracted.raster_path = raster_path
        return raster_path

    @staticmethod
    def _progress_phase(
        current: int,
        total: int,
        phase_start: float,
        phase_end: float,
    ) -> float:
        """Calculate progress within a phase (0-100 scale)."""
        if total <= 0:
            return phase_start * 100
        phase_range = phase_end - phase_start
        within_phase = (current / total) * phase_range
        return (phase_start + within_phase) * 100

    @staticmethod
    def _progress(page_index: int, total_pages: int, stage_fraction: float) -> float:
        """Legacy progress calculation for compatibility."""
        if total_pages <= 0:
            return 0.0
        per_page = 1 / total_pages
        value = (page_index + stage_fraction) * per_page * 100
        return max(0.0, min(value, 100.0))


@contextmanager
def orchestrator_context() -> PipelineOrchestrator:
    orchestrator = PipelineOrchestrator()
    try:
        yield orchestrator
    finally:
        orchestrator.shutdown()


__all__ = ["PipelineOrchestrator", "orchestrator_context", "QueueStats", "QueuedJob"]

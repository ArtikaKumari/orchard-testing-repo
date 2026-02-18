"""Job queue management with bounded worker pool."""
from __future__ import annotations

import asyncio
import threading
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Callable, Dict, List, Optional
from queue import Queue, Empty

from loguru import logger

from ..config import get_settings
from ..models import JobRecord, JobStage, JobStatus, ProcessOptions


@dataclass
class QueuedJob:
    """A job waiting in the queue."""
    job_id: str
    pdf_path: Path
    document_name: str
    options: ProcessOptions
    job_dir: Path
    queued_at: datetime = field(default_factory=datetime.utcnow)


@dataclass
class QueueStats:
    """Statistics about the job queue."""
    queued_count: int
    active_count: int
    completed_count: int
    failed_count: int
    total_processed: int
    worker_count: int
    max_queue_size: int


class JobQueue:
    """
    Thread-safe job queue with bounded worker pool.
    
    Instead of spawning a thread per job, jobs are placed in a FIFO queue
    and processed by a fixed number of worker threads.
    """

    def __init__(
        self,
        process_fn: Callable[[str, Path, str, ProcessOptions, Path], None],
        get_job_fn: Callable[[str], Optional[JobRecord]],
        update_job_fn: Callable[..., None],
    ) -> None:
        """
        Args:
            process_fn: The function to call to process a job (typically _process_job)
            get_job_fn: Function to get a job record by ID
            update_job_fn: Function to update job status
        """
        self.settings = get_settings()
        self._queue: Queue[QueuedJob] = Queue(maxsize=self.settings.max_queue_size)
        self._process_fn = process_fn
        self._get_job_fn = get_job_fn
        self._update_job_fn = update_job_fn
        
        # Track active jobs
        self._active_jobs: Dict[str, QueuedJob] = {}
        self._active_lock = threading.Lock()
        
        # Statistics
        self._completed_count = 0
        self._failed_count = 0
        self._stats_lock = threading.Lock()
        
        # Worker threads
        self._workers: List[threading.Thread] = []
        self._shutdown_event = threading.Event()
        self._started = False

    def start(self) -> None:
        """Start the worker threads."""
        if self._started:
            return
        
        worker_count = self.settings.worker_threads
        logger.info("Starting job queue with {} workers", worker_count)
        
        for i in range(worker_count):
            worker = threading.Thread(
                target=self._worker_loop,
                daemon=True,
                name=f"ragorch-worker-{i}",
            )
            worker.start()
            self._workers.append(worker)
        
        self._started = True

    def stop(self, timeout: float = 30.0) -> None:
        """Signal workers to stop and wait for them to finish."""
        logger.info("Stopping job queue...")
        self._shutdown_event.set()
        
        for worker in self._workers:
            worker.join(timeout=timeout / len(self._workers) if self._workers else timeout)
        
        self._workers.clear()
        self._started = False
        logger.info("Job queue stopped")

    def enqueue(self, job: QueuedJob) -> bool:
        """
        Add a job to the queue.
        
        Returns:
            True if job was queued, False if queue is full.
        """
        try:
            self._queue.put_nowait(job)
            logger.info(
                "Job {} queued (position ~{})",
                job.job_id,
                self._queue.qsize(),
            )
            return True
        except Exception:
            logger.warning("Queue full, rejecting job {}", job.job_id)
            return False

    def get_queue_position(self, job_id: str) -> Optional[int]:
        """
        Get approximate position of a job in the queue.
        Returns None if job is not queued (may be active or completed).
        
        Note: This is approximate as the queue is constantly being modified.
        """
        # Check if active
        with self._active_lock:
            if job_id in self._active_jobs:
                return 0  # Currently processing
        
        # Approximate position based on queue snapshot
        # We can't iterate Queue safely, so return size as worst case
        return None

    def is_active(self, job_id: str) -> bool:
        """Check if a job is currently being processed."""
        with self._active_lock:
            return job_id in self._active_jobs

    def get_stats(self) -> QueueStats:
        """Get current queue statistics."""
        with self._active_lock:
            active_count = len(self._active_jobs)
        
        with self._stats_lock:
            completed = self._completed_count
            failed = self._failed_count
        
        return QueueStats(
            queued_count=self._queue.qsize(),
            active_count=active_count,
            completed_count=completed,
            failed_count=failed,
            total_processed=completed + failed,
            worker_count=len(self._workers),
            max_queue_size=self.settings.max_queue_size,
        )

    def get_active_jobs(self) -> List[QueuedJob]:
        """Get list of currently processing jobs."""
        with self._active_lock:
            return list(self._active_jobs.values())

    def _worker_loop(self) -> None:
        """Main loop for worker threads."""
        thread_name = threading.current_thread().name
        logger.info("Worker {} started", thread_name)
        
        while not self._shutdown_event.is_set():
            try:
                # Wait for a job with timeout to allow checking shutdown
                try:
                    queued_job = self._queue.get(timeout=1.0)
                except Empty:
                    continue
                
                job_id = queued_job.job_id
                
                # Mark as active
                with self._active_lock:
                    self._active_jobs[job_id] = queued_job
                
                logger.info(
                    "Worker {} processing job {} ({})",
                    thread_name,
                    job_id,
                    queued_job.document_name,
                )
                
                # Update job status to processing
                self._update_job_fn(
                    job_id,
                    status=JobStatus.PROCESSING,
                    stage=JobStage.EXTRACTING,
                    message="Processing started",
                )
                
                success = False
                try:
                    self._process_fn(
                        job_id,
                        queued_job.pdf_path,
                        queued_job.document_name,
                        queued_job.options,
                        queued_job.job_dir,
                    )
                    success = True
                except Exception as exc:
                    logger.exception(
                        "Worker {} job {} failed: {}",
                        thread_name,
                        job_id,
                        exc,
                    )
                finally:
                    # Remove from active
                    with self._active_lock:
                        self._active_jobs.pop(job_id, None)
                    
                    # Update stats
                    with self._stats_lock:
                        if success:
                            self._completed_count += 1
                        else:
                            self._failed_count += 1
                    
                    self._queue.task_done()
                
            except Exception as exc:
                logger.exception("Worker {} unexpected error: {}", thread_name, exc)
        
        logger.info("Worker {} stopped", thread_name)


__all__ = ["JobQueue", "QueuedJob", "QueueStats"]









"""Sub-document classification for medicolegal bundles.

Classifies each sub-document within a bundle using the document taxonomy.
"""
from __future__ import annotations

import asyncio
import base64
import json
import re
from pathlib import Path
from typing import Dict, List, Optional

from loguru import logger

from ..config import get_settings
from ..models import PageAsset, SubDocument
from .boundary_validator import SubDocumentRange
from .openrouter_client import OpenRouterClient
from .taxonomy import (
    ADMINISTRATIVE_SUBTYPES,
    CLINICAL_ALLIED_HEALTH_SUBTYPES,
    CLINICAL_HOSPITAL_SUBTYPES,
    CLINICAL_OUTPATIENT_SUBTYPES,
    CORRESPONDENCE_SUBTYPES,
    DIAGNOSTIC_OTHER_SUBTYPES,
    DIAGNOSTIC_PATHOLOGY_SUBTYPES,
    DIAGNOSTIC_RADIOLOGY_SUBTYPES,
    LEGAL_SUBTYPES,
    get_all_specialties,
    get_display_name,
    validate_classification,
)


# Classification prompt template
CLASSIFICATION_PROMPT = """You are classifying a sub-document extracted from a medicolegal bundle.
This document spans pages {start_page} to {end_page} ({page_count} pages).

[First page image attached]

Text sample from this sub-document:
---
{text_sample}
---

Classify this document using the following taxonomy:

CATEGORY options: CLINICAL_RECORDS, DIAGNOSTIC, CORRESPONDENCE, LEGAL, ADMINISTRATIVE

For CLINICAL_RECORDS:
 - doc_type: HOSPITAL, OUTPATIENT, ALLIED_HEALTH
 - HOSPITAL subtypes: admission_record, discharge_summary, progress_notes, operation_report, emergency_record
 - OUTPATIENT subtypes: consultation_notes, follow_up_notes, progress_report, treatment_record
 - ALLIED_HEALTH subtypes: physiotherapy, psychology, occupational_therapy, other

For DIAGNOSTIC:
 - doc_type: RADIOLOGY, PATHOLOGY, OTHER_INVESTIGATIONS  
 - RADIOLOGY subtypes: radiologist_report, imaging_only, xray, ct, mri, ultrasound
 - PATHOLOGY subtypes: blood_test, histology, microbiology
 - OTHER_INVESTIGATIONS subtypes: ecg, nerve_conduction, sleep_study, other

For CORRESPONDENCE:
 - doc_type: CORRESPONDENCE
 - subtypes: referral_letter, gp_letter, specialist_letter, hospital_letter, insurance_correspondence, legal_correspondence, other

For LEGAL:
 - doc_type: LEGAL
 - subtypes: letter_of_instruction, ime, other_ml_report, treating_doctor_report, witness_statement, medical_certificate, court_document, other

For ADMINISTRATIVE:
 - doc_type: ADMINISTRATIVE
 - subtypes: consent_form, insurance_claim, cover_sheet, identification, other

SPECIALTY (required for: OUTPATIENT, specialist_letter, ime, other_ml_report, treating_doctor_report):
  Options: orthopaedic_surgery, psychiatry, neurology, general_practice, pain_medicine,
           rehabilitation_medicine, rheumatology, neurosurgery, cardiology, gastroenterology,
           respiratory_medicine, oncology, ophthalmology, ent, dermatology, urology,
           obstetrics_gynaecology, paediatrics, geriatrics, emergency_medicine, anaesthetics,
           radiology, pathology, other

PRACTITIONER: Extract the doctor/practitioner name if visible (e.g., "Dr A. Smith")

Respond with JSON only:
{{
  "category": "CLINICAL_RECORDS" | "DIAGNOSTIC" | "CORRESPONDENCE" | "LEGAL" | "ADMINISTRATIVE",
  "doc_type": "HOSPITAL" | "OUTPATIENT" | "RADIOLOGY" | etc.,
  "subtype": "discharge_summary" | "radiologist_report" | etc.,
  "specialty": "orthopaedic_surgery" | null,
  "practitioner": "Dr Name" | null,
  "inferred_title": "Human readable title for this document",
  "document_date": "YYYY-MM-DD" | null,
  "summary": "1-2 sentence description of this document"
}}"""


# Fallback classification when VLM fails
FALLBACK_CLASSIFICATION = {
    "category": "ADMINISTRATIVE",
    "doc_type": "ADMINISTRATIVE",
    "subtype": "other",
    "specialty": None,
    "practitioner": None,
}


class SubDocumentClassifier:
    """Classifies sub-documents using VLM and the document taxonomy."""
    
    def __init__(self) -> None:
        self.settings = get_settings()
        self.client = OpenRouterClient()
    
    async def classify_sub_document(
        self,
        sub_doc_range: SubDocumentRange,
        pages: List[PageAsset],
        job_id: Optional[str] = None,
    ) -> SubDocument:
        """
        Classify a single sub-document.
        
        Args:
            sub_doc_range: The page range for this sub-document
            pages: All page assets (we'll extract the relevant ones)
            job_id: Optional job ID for logging
        
        Returns:
            SubDocument with classification and metadata
        """
        # Find pages in this range
        sub_doc_pages = [
            p for p in pages 
            if sub_doc_range.start_page <= p.page_index <= sub_doc_range.end_page
        ]
        
        if not sub_doc_pages:
            logger.warning(
                "No pages found for sub-document range {}-{}",
                sub_doc_range.start_page, sub_doc_range.end_page,
            )
            return self._create_fallback_sub_document(sub_doc_range)
        
        # Get first page for thumbnail
        first_page = min(sub_doc_pages, key=lambda p: p.page_index)
        
        # Get thumbnail path
        thumbnail_path = None
        if first_page.thumbnail_path:
            thumbnail_path = Path(first_page.thumbnail_path)
        
        # Collect text sample (first 2000 chars from all pages in range)
        text_parts = []
        char_count = 0
        for page in sorted(sub_doc_pages, key=lambda p: p.page_index):
            page_text = page.text or page.mechanical_text or ""
            if page_text:
                remaining = 2000 - char_count
                if remaining > 0:
                    text_parts.append(page_text[:remaining])
                    char_count += min(len(page_text), remaining)
                if char_count >= 2000:
                    break
        
        text_sample = "\n\n".join(text_parts)
        if not text_sample:
            text_sample = "[No text extracted from this document]"
        
        # Build prompt
        prompt = CLASSIFICATION_PROMPT.format(
            start_page=sub_doc_range.start_page + 1,  # 1-indexed for display
            end_page=sub_doc_range.end_page + 1,
            page_count=sub_doc_range.page_count,
            text_sample=text_sample,
        )
        
        context = f"sub-doc pages {sub_doc_range.start_page + 1}-{sub_doc_range.end_page + 1}"
        if job_id:
            context = f"job {job_id} {context}"
        
        try:
            # Make VLM call
            response = await self._call_vlm(prompt, thumbnail_path, context)
            
            # Parse response
            classification = self._parse_classification_response(response)
            
            # Validate classification
            warnings = validate_classification(
                classification["category"],
                classification["doc_type"],
                classification["subtype"],
                classification.get("specialty"),
            )
            if warnings:
                logger.warning("{}: classification warnings: {}", context, warnings)
            
            # Generate sub_doc_id
            sub_doc_id = f"subdoc-{sub_doc_range.start_page + 1:04d}"
            
            # Generate display title if not provided
            inferred_title = classification.get("inferred_title", "")
            if not inferred_title:
                inferred_title = get_display_name(
                    classification["subtype"],
                    classification.get("specialty"),
                    classification.get("practitioner"),
                )
            
            return SubDocument(
                sub_doc_id=sub_doc_id,
                start_page=sub_doc_range.start_page,
                end_page=sub_doc_range.end_page,
                page_count=sub_doc_range.page_count,
                category=classification["category"],
                doc_type=classification["doc_type"],
                subtype=classification["subtype"],
                specialty=classification.get("specialty"),
                practitioner=classification.get("practitioner"),
                inferred_title=inferred_title,
                document_date=classification.get("document_date"),
                summary=classification.get("summary", ""),
            )
            
        except Exception as exc:
            logger.error("{}: classification failed: {}", context, exc)
            return self._create_fallback_sub_document(sub_doc_range)
    
    async def classify_all_sub_documents(
        self,
        sub_doc_ranges: List[SubDocumentRange],
        pages: List[PageAsset],
        job_id: Optional[str] = None,
        concurrency: int = 8,
    ) -> List[SubDocument]:
        """
        Classify all sub-documents in parallel.
        
        Args:
            sub_doc_ranges: List of sub-document ranges
            pages: All page assets
            job_id: Optional job ID for logging
            concurrency: Max concurrent VLM calls
        
        Returns:
            List of classified SubDocument objects
        """
        if not sub_doc_ranges:
            return []
        
        semaphore = asyncio.Semaphore(concurrency)
        
        async def classify_one(idx: int, range_: SubDocumentRange) -> tuple[int, SubDocument]:
            async with semaphore:
                sub_doc = await self.classify_sub_document(range_, pages, job_id)
                return idx, sub_doc
        
        # Create tasks
        tasks = [
            asyncio.create_task(classify_one(i, r))
            for i, r in enumerate(sub_doc_ranges)
        ]
        
        # Gather results
        results = await asyncio.gather(*tasks, return_exceptions=True)
        
        # Build ordered list
        sub_docs: List[Optional[SubDocument]] = [None] * len(sub_doc_ranges)
        
        for result in results:
            if isinstance(result, Exception):
                logger.error("Sub-document classification task failed: {}", result)
                continue
            idx, sub_doc = result
            sub_docs[idx] = sub_doc
        
        # Fill in any None values with fallback
        final_sub_docs: List[SubDocument] = []
        for i, sub_doc in enumerate(sub_docs):
            if sub_doc is None:
                final_sub_docs.append(self._create_fallback_sub_document(sub_doc_ranges[i]))
            else:
                final_sub_docs.append(sub_doc)
        
        logger.info(
            "Classified {} sub-documents for job {}",
            len(final_sub_docs), job_id or "unknown",
        )
        
        return final_sub_docs
    
    async def _call_vlm(
        self,
        prompt: str,
        thumbnail_path: Optional[Path],
        context: str,
    ) -> str:
        """Make VLM API call for classification."""
        client = self.client._get_async_client()
        
        content = [{"type": "input_text", "text": prompt}]
        
        # Add image if available
        if thumbnail_path and thumbnail_path.exists():
            image_b64 = base64.b64encode(thumbnail_path.read_bytes()).decode("utf-8")
            content.append({
                "type": "input_image",
                "image_url": f"data:image/jpeg;base64,{image_b64}",
                "detail": "auto",
            })
        
        payload = {
            "model": self.settings.vlm_model,
            "input": [{"role": "user", "content": content}],
        }
        
        response = await client.post("/responses", json=payload)
        
        if response.status_code == 404:
            # Fall back to chat/completions
            payload_legacy = {
                "model": self.settings.vlm_model,
                "messages": [{"role": "user", "content": content}],
            }
            response = await client.post("/chat/completions", json=payload_legacy)
        
        if response.status_code >= 400:
            raise RuntimeError(f"VLM API error: HTTP {response.status_code}")
        
        response.raise_for_status()
        data = response.json()
        
        output_text = self.client._extract_text_from_response(data)
        if output_text:
            return output_text
        
        raise RuntimeError("No text output in VLM response")
    
    def _parse_classification_response(self, response: str) -> Dict:
        """Parse the JSON classification response from VLM."""
        # Try to extract JSON from response (may have markdown code blocks)
        json_match = re.search(r'\{[\s\S]*\}', response)
        if not json_match:
            raise RuntimeError(f"No JSON found in response: {response[:200]}")
        
        try:
            data = json.loads(json_match.group())
        except json.JSONDecodeError as exc:
            raise RuntimeError(f"Invalid JSON in response: {exc}")
        
        # Validate required fields
        required = ["category", "doc_type", "subtype"]
        for field in required:
            if field not in data:
                raise RuntimeError(f"Missing required field: {field}")
        
        # Normalize values
        data["category"] = str(data["category"]).upper()
        data["doc_type"] = str(data["doc_type"]).upper()
        data["subtype"] = str(data["subtype"]).lower().replace(" ", "_").replace("-", "_")
        
        # Normalize optional fields
        if data.get("specialty"):
            data["specialty"] = str(data["specialty"]).lower().replace(" ", "_").replace("-", "_")
        else:
            data["specialty"] = None
        
        if not data.get("practitioner"):
            data["practitioner"] = None
        
        if not data.get("document_date"):
            data["document_date"] = None
        
        return data
    
    def _create_fallback_sub_document(self, sub_doc_range: SubDocumentRange) -> SubDocument:
        """Create a fallback sub-document when classification fails."""
        return SubDocument(
            sub_doc_id=f"subdoc-{sub_doc_range.start_page + 1:04d}",
            start_page=sub_doc_range.start_page,
            end_page=sub_doc_range.end_page,
            page_count=sub_doc_range.page_count,
            category=FALLBACK_CLASSIFICATION["category"],
            doc_type=FALLBACK_CLASSIFICATION["doc_type"],
            subtype=FALLBACK_CLASSIFICATION["subtype"],
            specialty=None,
            practitioner=None,
            inferred_title=f"Document (pages {sub_doc_range.start_page + 1}-{sub_doc_range.end_page + 1})",
            document_date=None,
            summary="Classification failed - document type unknown",
        )
    
    async def close(self) -> None:
        """Clean up resources."""
        await self.client.close_async()


__all__ = [
    "SubDocumentClassifier",
    "CLASSIFICATION_PROMPT",
]

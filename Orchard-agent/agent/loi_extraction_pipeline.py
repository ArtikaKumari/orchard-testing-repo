"""LOI (Letter of Instruction) extraction pipeline.

Extracts structured matter details from an LOI document:
- Claimant details (name, DOB, occupation, etc.)
- Solicitor details (name, firm, address, reference)
- Questions posed to the expert
- Index to the brief (enclosed documents list)
- Date of the LOI (= date of instruction)
- Recommended report template

Uses the same pattern as fact_extraction_pipeline.py:
fetch page rasters → single multimodal LLM call → parse structured JSON.
"""
from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional

import httpx
from langchain_core.messages import HumanMessage
from langchain_openai import ChatOpenAI
from loguru import logger

from config import get_settings


VALID_TEMPLATES = [
    "mlr-ime",
    "mlr-med-neg",
    "mlr-re-exam",
    "mlr-tac-jme",
    "mlr-supplementary",
]


@dataclass
class LOIExtractionResult:
    """Structured extraction result from an LOI document."""
    claimant_title: Optional[str] = None
    claimant_first_name: Optional[str] = None
    claimant_last_name: Optional[str] = None
    claimant_dob: Optional[str] = None
    claimant_age: Optional[str] = None
    claimant_occupation: Optional[str] = None
    claimant_employer: Optional[str] = None
    claimant_hand_dominance: Optional[str] = None
    claimant_address: Optional[str] = None

    solicitor_name: Optional[str] = None
    solicitor_firm: Optional[str] = None
    solicitor_address: Optional[str] = None
    solicitor_reference: Optional[str] = None
    solicitor_email: Optional[str] = None

    date_of_loi: Optional[str] = None  # = date of instruction
    questions: List[str] = field(default_factory=list)
    index_to_brief: Optional[str] = None  # verbatim string from LOI
    recommended_template: Optional[str] = None
    additional_notes: Optional[str] = None

    def to_field_map(self) -> Dict[str, str]:
        """Map extraction result to report field codes and values.

        Only includes fields that have non-null values.
        """
        mapping = {
            "claimant_title": self.claimant_title,
            "claimant_name": self.claimant_first_name,
            "claimant_last_name": self.claimant_last_name,
            "dob": self.claimant_dob,
            "age": self.claimant_age,
            "occupation": self.claimant_occupation,
            "employer": self.claimant_employer,
            "hand_dominance": self.claimant_hand_dominance,
            "lawyer_name": self.solicitor_name,
            "law_firm": self.solicitor_firm,
            "law_firm_address": self.solicitor_address,
            "lawyers_reference": self.solicitor_reference,
        }
        # Questions stored as JSON array in the question_list field
        if self.questions:
            mapping["questions"] = json.dumps(self.questions)
        # Index to brief stored as verbatim text in the index field
        if self.index_to_brief:
            mapping["index"] = self.index_to_brief
        # Additional notes (deadlines, fee limits, special instructions)
        if self.additional_notes:
            mapping["important"] = self.additional_notes

        return {k: v for k, v in mapping.items() if v is not None}

    def to_dict(self) -> Dict[str, Any]:
        """Serialise to dict for JSON storage."""
        return {
            "claimant": {
                "title": self.claimant_title,
                "first_name": self.claimant_first_name,
                "last_name": self.claimant_last_name,
                "dob": self.claimant_dob,
                "age": self.claimant_age,
                "occupation": self.claimant_occupation,
                "employer": self.claimant_employer,
                "hand_dominance": self.claimant_hand_dominance,
                "address": self.claimant_address,
            },
            "solicitor": {
                "name": self.solicitor_name,
                "firm": self.solicitor_firm,
                "address": self.solicitor_address,
                "reference": self.solicitor_reference,
                "email": self.solicitor_email,
            },
            "date_of_loi": self.date_of_loi,
            "questions": self.questions,
            "index_to_brief": self.index_to_brief,
            "recommended_template": self.recommended_template,
            "additional_notes": self.additional_notes,
        }


FALLBACK_LOI_PROMPT = (
    "Extract claimant details, solicitor details, questions, index to brief, "
    "recommended template, and additional notes from this LOI. "
    "Return as JSON with keys: claimant, solicitor, date_of_loi, questions, "
    "index_to_brief, recommended_template, additional_notes."
)


def _get_loi_prompt() -> str:
    """Fetch the LOI extraction prompt from the prompt cache (loaded from DB)."""
    from agent.prompt_loader import get_prompt
    return get_prompt("loi_extraction")


@dataclass
class PageRaster:
    """A page with its raster image for the LLM call."""
    page_number: int
    raster_base64: str


async def fetch_document_page_rasters(document_id: str) -> List[PageRaster]:
    """Fetch all page rasters for a document.

    Returns pages sorted by page number, each with base64-encoded raster image.
    """
    settings = get_settings()

    async with httpx.AsyncClient(timeout=30.0) as client:
        # Get page count from document metadata
        doc_response = await client.get(
            f"{settings.orchard_server_url}/documents/{document_id}",
        )
        doc_response.raise_for_status()
        doc_data = doc_response.json()
        metadata = doc_data.get("metadata") or {}
        page_count = (
            (metadata.get("totals") or {}).get("pages")
            or (metadata.get("ragorch") or {}).get("numPages")
            or 0
        )

        if page_count == 0:
            logger.warning("Document {} has no pages (metadata: {})", document_id, metadata.keys())
            return []

    # Build page list (1-indexed)
    page_requests = [
        {"document_id": document_id, "page": p}
        for p in range(1, page_count + 1)
    ]

    async with httpx.AsyncClient(timeout=120.0) as client:
        response = await client.post(
            f"{settings.orchard_server_url}/documents/page-rasters",
            json={"pages": page_requests},
        )
        response.raise_for_status()
        data = response.json()

        pages = []
        for item in data.get("pages", []):
            raster = item.get("raster")
            if raster:
                pages.append(PageRaster(
                    page_number=item.get("page", 0),
                    raster_base64=raster,
                ))

        pages.sort(key=lambda p: p.page_number)
        logger.info("Fetched {} rasters for document {}", len(pages), document_id)
        return pages


def build_multimodal_message(pages: List[PageRaster], prompt: str) -> HumanMessage:
    """Build a multimodal message with the extraction prompt and all page images."""
    content: List[Dict[str, Any]] = [{"type": "text", "text": prompt}]

    for page in pages:
        content.append({
            "type": "text",
            "text": f"\n---\n**Page {page.page_number}**\n",
        })
        content.append({
            "type": "image_url",
            "image_url": {
                "url": f"data:image/png;base64,{page.raster_base64}",
                "detail": "high",
            },
        })

    return HumanMessage(content=content)


def _parse_index_to_brief(raw: Any) -> Optional[str]:
    """Normalise index_to_brief from the LLM — may be a string or a list."""
    if raw is None:
        return None
    if isinstance(raw, str):
        return raw or None
    if isinstance(raw, list):
        return "\n".join(str(item) for item in raw) or None
    return str(raw) or None


def parse_loi_response(response_text: str) -> LOIExtractionResult:
    """Parse the LLM's JSON response into an LOIExtractionResult."""
    # Strip markdown code fences if present
    text = response_text.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)

    try:
        data = json.loads(text)
    except json.JSONDecodeError as exc:
        logger.error("Failed to parse LOI extraction response as JSON: {}", exc)
        logger.debug("Raw response: {}", response_text[:500])
        return LOIExtractionResult()

    claimant = data.get("claimant", {}) or {}
    solicitor = data.get("solicitor", {}) or {}

    template = data.get("recommended_template")
    if template and template not in VALID_TEMPLATES:
        logger.warning("Invalid template recommendation '{}', defaulting to mlr-ime", template)
        template = "mlr-ime"

    return LOIExtractionResult(
        claimant_title=claimant.get("title"),
        claimant_first_name=claimant.get("first_name"),
        claimant_last_name=claimant.get("last_name"),
        claimant_dob=claimant.get("dob"),
        claimant_age=str(claimant["age"]) if claimant.get("age") is not None else None,
        claimant_occupation=claimant.get("occupation"),
        claimant_employer=claimant.get("employer"),
        claimant_hand_dominance=claimant.get("hand_dominance"),
        claimant_address=claimant.get("address"),
        solicitor_name=solicitor.get("name"),
        solicitor_firm=solicitor.get("firm"),
        solicitor_address=solicitor.get("address"),
        solicitor_reference=solicitor.get("reference"),
        solicitor_email=solicitor.get("email"),
        date_of_loi=data.get("date_of_loi"),
        questions=data.get("questions") or [],
        index_to_brief=_parse_index_to_brief(data.get("index_to_brief")),
        recommended_template=template,
        additional_notes=data.get("additional_notes"),
    )


async def extract_loi_data(
    document_id: str,
    model: Optional[str] = None,
) -> LOIExtractionResult:
    """Run LOI extraction on a document.

    Fetches all page rasters, sends them with the extraction prompt
    to the LLM, and parses the structured response.

    Args:
        document_id: The document to extract from
        model: Optional model override (defaults to configured default)

    Returns:
        LOIExtractionResult with extracted data
    """
    # 1. Fetch page rasters
    pages = await fetch_document_page_rasters(document_id)

    if not pages:
        logger.warning("No page rasters available for LOI document {}", document_id)
        return LOIExtractionResult()

    logger.info(
        "Starting LOI extraction for document {} ({} pages)",
        document_id,
        len(pages),
    )

    # 2. Load prompt from DB and build multimodal message
    prompt = _get_loi_prompt()
    message = build_multimodal_message(pages, prompt)

    # 3. Call LLM
    settings = get_settings()
    model_name = model or settings.default_model

    model_instance = ChatOpenAI(
        model=model_name,
        openai_api_key=settings.openrouter_api_key,
        openai_api_base=settings.openrouter_base_url,
        temperature=0,
        max_retries=2,
        request_timeout=120,
    )

    try:
        response = await model_instance.ainvoke([message])
        response_text = response.content
    except Exception as exc:
        logger.error("LLM call failed for LOI extraction on {}: {}", document_id, exc)
        raise

    # 4. Parse response
    result = parse_loi_response(response_text)

    logger.info(
        "LOI extraction complete for {}: claimant={} {}, solicitor={}, "
        "template={}, {} questions, index={}",
        document_id,
        result.claimant_first_name,
        result.claimant_last_name,
        result.solicitor_name,
        result.recommended_template,
        len(result.questions),
        "yes" if result.index_to_brief else "no",
    )

    return result

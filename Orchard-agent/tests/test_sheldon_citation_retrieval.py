"""Tests for Sheldon Mode citation retrieval helpers."""
from agent.citation_retrieval import (
    _is_heading_like,
    _build_sheldon_span_lookup,
    _parse_span_ids_from_response,
    build_sheldon_citation_prompt,
)
from models.schemas import RetrievedResource


def test_is_heading_like_detects_headings():
    assert _is_heading_like("# Summary")
    assert _is_heading_like("INTRODUCTION")
    assert _is_heading_like("Findings:")
    assert _is_heading_like("1. Background")
    assert not _is_heading_like("The patient reported lower back pain.")


def test_build_sheldon_span_lookup_groups_pages():
    resources = [
        RetrievedResource(
            document_id="doc-1",
            page=1,
            spans=[{"span_id": "span-1", "text": "First span"}],
        ),
        RetrievedResource(
            document_id="doc-1",
            page=2,
            spans=[{"span_id": "span-2", "text": "Second span"}],
        ),
    ]

    lookup = _build_sheldon_span_lookup(resources)
    assert "PAGE 1" in lookup
    assert "[span-1] First span" in lookup
    assert "PAGE 2" in lookup
    assert "[span-2] Second span" in lookup


def test_build_sheldon_citation_prompt_includes_images():
    resources = [
        RetrievedResource(
            document_id="doc-1",
            page=1,
            page_image="BASE64PNG",
            spans=[{"span_id": "span-1", "text": "Span text"}],
        ),
    ]
    prompt = build_sheldon_citation_prompt(
        paragraph="Test paragraph.",
        pages=resources,
        prompt_template="PARAGRAPH:\n{paragraph}\n\n{span_lookup}",
    )

    assert prompt[0]["type"] == "text"
    assert "Test paragraph." in prompt[0]["text"]
    assert "[span-1] Span text" in prompt[0]["text"]
    assert any(item.get("type") == "image_url" for item in prompt)


def test_parse_span_ids_extracts_from_sheldon_format():
    """Test parsing [[span:id1,id2]] format from VLM response."""
    response = (
        "The patient presented with injuries. [[span:span-001,span-002]] "
        "Treatment was provided. [[span:span-003]]"
    )
    span_ids = _parse_span_ids_from_response(response)
    assert span_ids == ["span-001", "span-002", "span-003"]


def test_parse_span_ids_handles_empty_response():
    assert _parse_span_ids_from_response("") == []
    assert _parse_span_ids_from_response("   ") == []
    assert _parse_span_ids_from_response(None) == []


def test_parse_span_ids_handles_no_citations():
    response = "The patient presented with injuries but no citations found."
    assert _parse_span_ids_from_response(response) == []


def test_parse_span_ids_fallback_single_brackets():
    """Test fallback to [span-xxx] format if [[span:...]] not found."""
    response = "Some text [span-001] more text [span-002]"
    span_ids = _parse_span_ids_from_response(response)
    assert span_ids == ["span-001", "span-002"]

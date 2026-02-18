"""Tests for citation retrieval prompt helpers."""
from agent.citation_retrieval import build_vlm_citation_prompt, build_sheldon_citation_prompt
from models.schemas import RetrievedResource


def test_build_vlm_citation_prompt_includes_spans_and_images():
    resources = [
        RetrievedResource(
            document_id="doc-1",
            document_title="Test Doc",
            page=1,
            page_image="BASE64PNG",
            spans=[
                {"span_id": "span-1", "text": "First span"},
                {"spanId": "span-2", "text": "Second span"},
            ],
        ),
    ]

    template = "SEGMENT:\n{segment}\n\nSPANS:\n{span_lookup}"
    prompt = build_vlm_citation_prompt("Test segment", resources, template)

    assert prompt[0]["type"] == "text"
    assert "[span-1] First span" in prompt[0]["text"]
    assert "[span-2] Second span" in prompt[0]["text"]
    assert any(item.get("type") == "image_url" for item in prompt)


def test_build_sheldon_citation_prompt_renders_lookup():
    resources = [
        RetrievedResource(
            document_id="doc-1",
            document_title="Test Doc",
            page=2,
            spans=[{"span_id": "span-3", "text": "Third span"}],
        ),
    ]

    prompt = build_sheldon_citation_prompt(
        paragraph="Paragraph text.",
        pages=resources,
        prompt_template="PARAGRAPH:\n{paragraph}\n\n{span_lookup}",
    )

    assert prompt[0]["type"] == "text"
    assert "Paragraph text." in prompt[0]["text"]
    assert "[span-3] Third span" in prompt[0]["text"]

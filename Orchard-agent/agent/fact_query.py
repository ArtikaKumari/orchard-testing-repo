"""Fact-query processing for deterministic fact extraction.

This module provides:
- FactExtractionResult schema for agent responses
- Prompt building from fact-query definitions
- Response parsing to extract structured facts
"""
from __future__ import annotations

import json
import re
from typing import Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field
from loguru import logger


class ExtractedFact(BaseModel):
    """A single extracted fact from the corpus."""
    statement: str = Field(description="Complete, self-contained sentence stating the fact")
    confidence: Literal["high", "medium", "low"] = Field(
        description="Confidence in the accuracy of this fact based on source clarity"
    )


class RetrievedPage(BaseModel):
    """A page reference from document search."""
    document_id: str
    page: int
    document_title: Optional[str] = None


class FactExtractionResult(BaseModel):
    """Result of a fact extraction query."""
    facts: List[ExtractedFact] = Field(default_factory=list)
    not_found: Optional[str] = Field(
        default=None,
        description="Description of what was sought but not found"
    )
    retrieved_pages: List[RetrievedPage] = Field(
        default_factory=list,
        description="Pages that were searched during extraction"
    )


class FactQuery(BaseModel):
    """A fact-query definition from the database."""
    id: str
    section_code: str = Field(alias="sectionCode")
    query_code: str = Field(alias="queryCode")
    display_order: int = Field(alias="displayOrder")
    question: str
    search_terms: Dict[str, List[str]] = Field(alias="searchTerms")
    prompt_template: str = Field(alias="promptTemplate")
    output_guidance: Optional[str] = Field(default=None, alias="outputGuidance")
    active: bool = True

    model_config = ConfigDict(populate_by_name=True)


def build_fact_query_prompt(fact_query: FactQuery, matter_id: str) -> str:
    """Build the complete agent task prompt from a fact-query definition.

    The prompt_template from the database already contains the full structure.
    We just need to substitute any placeholders.

    Args:
        fact_query: The fact-query definition
        matter_id: The matter ID for keyword searches

    Returns:
        The complete prompt string ready for the agent
    """
    prompt = fact_query.prompt_template

    # Replace common placeholders
    prompt = prompt.replace("{matter_id}", matter_id)
    prompt = prompt.replace("<matter_id>", matter_id)

    # Replace search term lists if using template syntax
    semantic_terms = fact_query.search_terms.get("semantic", [])
    keyword_terms = fact_query.search_terms.get("keyword", [])

    # Format as bullet list for {semantic_terms}
    if "{semantic_terms}" in prompt:
        semantic_list = "\n".join(f"- {term}" for term in semantic_terms)
        prompt = prompt.replace("{semantic_terms}", semantic_list)

    if "{keyword_terms}" in prompt:
        keyword_list = "\n".join(f"- {term}" for term in keyword_terms)
        prompt = prompt.replace("{keyword_terms}", keyword_list)

    # Format as comma-separated for inline usage
    if "{semantic_terms_inline}" in prompt:
        prompt = prompt.replace("{semantic_terms_inline}", ", ".join(f'"{t}"' for t in semantic_terms))

    if "{keyword_terms_inline}" in prompt:
        prompt = prompt.replace("{keyword_terms_inline}", ", ".join(f'"{t}"' for t in keyword_terms))

    return prompt


def parse_fact_extraction_response(response: str) -> FactExtractionResult:
    """Extract FactExtractionResult from agent response.

    The agent may return:
    1. A JSON code block with the result
    2. Raw JSON
    3. Prose containing JSON

    Args:
        response: The raw agent response text

    Returns:
        Parsed FactExtractionResult (empty if parsing fails)
    """
    # Try to find JSON in code block first
    code_block_pattern = r"```(?:json)?\s*\n?([\s\S]*?)\n?```"
    matches = re.findall(code_block_pattern, response)

    for match in matches:
        result = _try_parse_json(match.strip())
        if result is not None:
            return result

    # More permissive pattern for nested objects
    start = response.find('{"facts"')
    if start == -1:
        start = response.find('{ "facts"')

    if start != -1:
        # Find matching closing brace
        depth = 0
        end = start
        for i, char in enumerate(response[start:]):
            if char == '{':
                depth += 1
            elif char == '}':
                depth -= 1
                if depth == 0:
                    end = start + i + 1
                    break

        json_str = response[start:end]
        result = _try_parse_json(json_str)
        if result is not None:
            return result

    # Last resort: try the whole response as JSON
    result = _try_parse_json(response.strip())
    if result is not None:
        return result

    # Failed to parse - return empty result
    logger.warning("Could not parse fact extraction response as JSON")
    return FactExtractionResult(
        facts=[],
        not_found="Failed to parse agent response"
    )


def _try_parse_json(text: str) -> Optional[FactExtractionResult]:
    """Attempt to parse text as FactExtractionResult JSON."""
    try:
        data = json.loads(text)

        # Handle both direct result and nested formats
        if isinstance(data, dict):
            # If it has a 'result' wrapper, unwrap it
            if "result" in data and "facts" in data["result"]:
                data = data["result"]

            # Parse into our model
            return FactExtractionResult(**data)

    except (json.JSONDecodeError, ValueError, TypeError) as e:
        logger.debug("JSON parse attempt failed: {}", e)
        return None

    return None


def validate_fact_extraction_result(result: FactExtractionResult) -> List[str]:
    """Validate a fact extraction result and return any issues.

    Args:
        result: The result to validate

    Returns:
        List of validation issue descriptions (empty if valid)
    """
    issues = []

    for i, fact in enumerate(result.facts):
        # Check statement is not empty
        if not fact.statement.strip():
            issues.append(f"Fact {i+1}: Empty statement")

        # Check statement ends with proper punctuation
        if fact.statement.strip() and fact.statement.strip()[-1] not in ".!?":
            issues.append(f"Fact {i+1}: Statement should end with punctuation")

        # Check reasonable length (not too short or absurdly long)
        if len(fact.statement) < 10:
            issues.append(f"Fact {i+1}: Statement too short ({len(fact.statement)} chars)")
        elif len(fact.statement) > 1000:
            issues.append(f"Fact {i+1}: Statement very long ({len(fact.statement)} chars)")

    # Check not_found is meaningful if present
    if result.not_found and len(result.not_found.strip()) < 5:
        issues.append("not_found field is too short to be meaningful")

    return issues


__all__ = [
    "ExtractedFact",
    "FactExtractionResult",
    "FactQuery",
    "RetrievedPage",
    "build_fact_query_prompt",
    "parse_fact_extraction_response",
    "validate_fact_extraction_result",
]

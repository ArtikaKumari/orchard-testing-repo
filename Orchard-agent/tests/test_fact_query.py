"""Tests for fact_query module."""
import pytest

from agent.fact_query import (
    ExtractedFact,
    FactExtractionResult,
    FactQuery,
    build_fact_query_prompt,
    parse_fact_extraction_response,
    validate_fact_extraction_result,
)


class TestFactExtractionResult:
    """Tests for FactExtractionResult parsing."""

    def test_parses_valid_json(self):
        """Should parse well-formed JSON."""
        response = '''```json
{
  "facts": [
    {"statement": "The claimant is John Smith.", "confidence": "high"}
  ],
  "not_found": null
}
```'''
        result = parse_fact_extraction_response(response)
        assert len(result.facts) == 1
        assert result.facts[0].statement == "The claimant is John Smith."
        assert result.facts[0].confidence == "high"
        assert result.not_found is None

    def test_parses_multiple_facts(self):
        """Should parse multiple facts."""
        response = '''```json
{
  "facts": [
    {"statement": "The claimant is married.", "confidence": "high"},
    {"statement": "His wife's name is Susan.", "confidence": "medium"}
  ],
  "not_found": "No information about previous marriages."
}
```'''
        result = parse_fact_extraction_response(response)
        assert len(result.facts) == 2
        assert result.not_found == "No information about previous marriages."

    def test_parses_json_without_code_block(self):
        """Should parse raw JSON without markdown code block."""
        response = '''{"facts": [{"statement": "Test fact.", "confidence": "low"}], "not_found": null}'''
        result = parse_fact_extraction_response(response)
        assert len(result.facts) == 1
        assert result.facts[0].confidence == "low"

    def test_parses_json_embedded_in_prose(self):
        """Should extract JSON from surrounding prose."""
        response = '''Based on my search, here are the results:

{"facts": [{"statement": "The claimant was born on 15/03/1975.", "confidence": "high"}], "not_found": null}

I found this information in the medical records.'''
        result = parse_fact_extraction_response(response)
        assert len(result.facts) == 1
        assert "15/03/1975" in result.facts[0].statement

    def test_returns_empty_on_invalid_json(self):
        """Should return empty result when JSON is invalid."""
        response = "This is not valid JSON at all."
        result = parse_fact_extraction_response(response)
        assert len(result.facts) == 0
        assert result.not_found is not None

    def test_handles_empty_facts_array(self):
        """Should handle empty facts array."""
        response = '''{"facts": [], "not_found": "No relevant information found."}'''
        result = parse_fact_extraction_response(response)
        assert len(result.facts) == 0
        assert result.not_found == "No relevant information found."


class TestFactQueryPromptBuilding:
    """Tests for prompt building from fact-query definitions."""

    @pytest.fixture
    def sample_fact_query(self) -> FactQuery:
        return FactQuery(
            id="test-id",
            sectionCode="claimant_background",
            queryCode="marital_status",
            displayOrder=1,
            question="What is the claimant's marital status?",
            searchTerms={"semantic": ["wife", "husband", "spouse"], "keyword": ["Mrs"]},
            promptTemplate="Search for {semantic_terms_inline} in matter <matter_id>.",
            outputGuidance="Use complete sentences.",
        )

    def test_substitutes_matter_id(self, sample_fact_query):
        """Should substitute matter_id placeholder."""
        prompt = build_fact_query_prompt(sample_fact_query, "abc-123")
        assert "abc-123" in prompt
        assert "<matter_id>" not in prompt

    def test_substitutes_semantic_terms_inline(self, sample_fact_query):
        """Should substitute semantic terms inline."""
        prompt = build_fact_query_prompt(sample_fact_query, "matter-1")
        assert '"wife"' in prompt
        assert '"husband"' in prompt
        assert '"spouse"' in prompt

    def test_substitutes_semantic_terms_list(self):
        """Should substitute semantic terms as bullet list."""
        query = FactQuery(
            id="test",
            sectionCode="test",
            queryCode="test",
            displayOrder=1,
            question="Test?",
            searchTerms={"semantic": ["term1", "term2"], "keyword": []},
            promptTemplate="Searches:\n{semantic_terms}",
        )
        prompt = build_fact_query_prompt(query, "matter-1")
        assert "- term1" in prompt
        assert "- term2" in prompt


class TestValidation:
    """Tests for fact extraction result validation."""

    def test_valid_result_has_no_issues(self):
        """Should return empty list for valid result."""
        result = FactExtractionResult(
            facts=[ExtractedFact(statement="The claimant is 47 years old.", confidence="high")],
            not_found=None,
        )
        issues = validate_fact_extraction_result(result)
        assert len(issues) == 0

    def test_catches_empty_statement(self):
        """Should flag empty statements."""
        result = FactExtractionResult(
            facts=[ExtractedFact(statement="", confidence="high")],
            not_found=None,
        )
        issues = validate_fact_extraction_result(result)
        assert any("Empty statement" in issue for issue in issues)

    def test_catches_missing_punctuation(self):
        """Should flag statements without ending punctuation."""
        result = FactExtractionResult(
            facts=[ExtractedFact(statement="The claimant is married", confidence="high")],
            not_found=None,
        )
        issues = validate_fact_extraction_result(result)
        assert any("punctuation" in issue for issue in issues)

    def test_catches_very_short_statement(self):
        """Should flag statements that are too short."""
        result = FactExtractionResult(
            facts=[ExtractedFact(statement="Yes.", confidence="high")],
            not_found=None,
        )
        issues = validate_fact_extraction_result(result)
        assert any("too short" in issue for issue in issues)

    def test_catches_short_not_found(self):
        """Should flag not_found that's too short to be meaningful."""
        result = FactExtractionResult(
            facts=[],
            not_found="N/A",
        )
        issues = validate_fact_extraction_result(result)
        assert any("not_found" in issue for issue in issues)

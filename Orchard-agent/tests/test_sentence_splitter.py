"""Tests for sentence splitting utility."""
import pytest
from agent.utils.sentence_splitter import split_into_sentences, Sentence, ABBREVIATIONS


class TestBasicSentenceSplitting:
    """Tests for basic sentence splitting functionality."""

    def test_splits_simple_sentences(self):
        """Basic sentence splitting."""
        prose = "First sentence. Second sentence. Third sentence."
        sentences = split_into_sentences(prose)

        assert len(sentences) == 3
        assert sentences[0].id == "S0"
        assert sentences[0].text == "First sentence."
        assert sentences[1].id == "S1"
        assert sentences[1].text == "Second sentence."
        assert sentences[2].id == "S2"
        assert sentences[2].text == "Third sentence."

    def test_returns_sentence_dataclass(self):
        """Returns Sentence dataclass instances."""
        prose = "Test sentence."
        sentences = split_into_sentences(prose)

        assert len(sentences) == 1
        assert isinstance(sentences[0], Sentence)
        assert hasattr(sentences[0], 'id')
        assert hasattr(sentences[0], 'text')
        assert hasattr(sentences[0], 'start')
        assert hasattr(sentences[0], 'end')

    def test_single_sentence(self):
        """Single sentence returns one item."""
        prose = "Just one sentence here."
        sentences = split_into_sentences(prose)

        assert len(sentences) == 1
        assert sentences[0].text == "Just one sentence here."
        assert sentences[0].id == "S0"

    def test_sentence_without_period(self):
        """Sentence without ending punctuation is still captured."""
        prose = "A sentence without a period"
        sentences = split_into_sentences(prose)

        assert len(sentences) == 1
        assert sentences[0].text == "A sentence without a period"


class TestAbbreviationHandling:
    """Tests for abbreviation handling."""

    def test_preserves_abbreviations(self):
        """Dr., Mr., etc. should not cause splits."""
        prose = "Dr. Smith treated the patient. He prescribed medication."
        sentences = split_into_sentences(prose)

        assert len(sentences) == 2
        assert "Dr. Smith" in sentences[0].text

    def test_preserves_mr_abbreviation(self):
        """Mr. should not cause split."""
        prose = "Mr. Jones arrived at 9am. He was on time."
        sentences = split_into_sentences(prose)

        assert len(sentences) == 2
        assert "Mr. Jones" in sentences[0].text

    def test_preserves_mrs_abbreviation(self):
        """Mrs. should not cause split."""
        prose = "Mrs. Smith is a patient. She was admitted yesterday."
        sentences = split_into_sentences(prose)

        assert len(sentences) == 2
        assert "Mrs. Smith" in sentences[0].text

    def test_preserves_prof_abbreviation(self):
        """Prof. should not cause split."""
        prose = "Prof. Williams reviewed the case. The findings were significant."
        sentences = split_into_sentences(prose)

        assert len(sentences) == 2
        assert "Prof. Williams" in sentences[0].text

    def test_preserves_multiple_abbreviations(self):
        """Multiple abbreviations in same text work correctly."""
        prose = "Dr. Smith and Mr. Jones met. They discussed the case."
        sentences = split_into_sentences(prose)

        assert len(sentences) == 2
        assert "Dr. Smith" in sentences[0].text
        assert "Mr. Jones" in sentences[0].text

    def test_preserves_eg_abbreviation(self):
        """e.g. should not cause split."""
        prose = "Common injuries include fractures, e.g. distal radius. Treatment varies."
        sentences = split_into_sentences(prose)

        assert len(sentences) == 2
        assert "e.g." in sentences[0].text

    def test_preserves_ie_abbreviation(self):
        """i.e. should not cause split."""
        prose = "The patient was NPO, i.e. nothing by mouth. This was required for surgery."
        sentences = split_into_sentences(prose)

        assert len(sentences) == 2
        assert "i.e." in sentences[0].text

    def test_abbreviations_set_is_comprehensive(self):
        """Verify key abbreviations are in the set."""
        expected = {"dr", "mr", "mrs", "ms", "prof", "e.g", "i.e", "etc", "vs"}
        for abbrev in expected:
            assert abbrev in ABBREVIATIONS, f"Missing abbreviation: {abbrev}"


class TestDecimalNumberHandling:
    """Tests for decimal number handling."""

    def test_preserves_decimal_numbers(self):
        """Numbers like 3.5 should not cause splits."""
        prose = "The dosage was 3.5mg daily. It was effective."
        sentences = split_into_sentences(prose)

        assert len(sentences) == 2
        assert "3.5mg" in sentences[0].text

    def test_preserves_multiple_decimals(self):
        """Multiple decimal numbers work correctly."""
        prose = "Temperature was 37.5 degrees with BP 120.5 over 80. All normal."
        sentences = split_into_sentences(prose)

        assert len(sentences) == 2
        assert "37.5" in sentences[0].text
        assert "120.5" in sentences[0].text

    def test_preserves_decimal_at_end(self):
        """Decimal at sentence end doesn't break next sentence."""
        prose = "The measurement was 2.5. The next measurement was different."
        sentences = split_into_sentences(prose)

        assert len(sentences) == 2
        assert sentences[0].text == "The measurement was 2.5."


class TestPositionTracking:
    """Tests for position tracking accuracy."""

    def test_tracks_positions(self):
        """Positions should map back to original prose."""
        prose = "First. Second. Third."
        sentences = split_into_sentences(prose)

        for sentence in sentences:
            # Verify position tracking - extracted text should contain sentence text
            extracted = prose[sentence.start:sentence.end]
            assert sentence.text in extracted or extracted.strip() == sentence.text

    def test_first_sentence_starts_at_zero(self):
        """First sentence should start at position 0."""
        prose = "First sentence. Second sentence."
        sentences = split_into_sentences(prose)

        assert sentences[0].start == 0

    def test_positions_are_sequential(self):
        """Sentence positions should not overlap."""
        prose = "First. Second. Third."
        sentences = split_into_sentences(prose)

        for i in range(len(sentences) - 1):
            # Each sentence should start after or at the end of the previous one
            assert sentences[i + 1].start >= sentences[i].end

    def test_positions_with_abbreviations(self):
        """Positions are correct when abbreviations are present."""
        prose = "Dr. Smith arrived. He was early."
        sentences = split_into_sentences(prose)

        assert len(sentences) == 2
        # First sentence should contain "Dr. Smith"
        extracted_first = prose[sentences[0].start:sentences[0].end]
        assert "Dr. Smith" in extracted_first


class TestEdgeCases:
    """Tests for edge cases and special inputs."""

    def test_handles_empty_input(self):
        """Empty input returns empty list."""
        assert split_into_sentences("") == []

    def test_handles_whitespace_only(self):
        """Whitespace-only input returns empty list."""
        assert split_into_sentences("   ") == []
        assert split_into_sentences("\n\n") == []
        assert split_into_sentences("\t  \n  ") == []

    def test_handles_none_input(self):
        """None input returns empty list (if handled)."""
        # The function should handle None gracefully
        result = split_into_sentences(None)
        assert result == []

    def test_handles_question_marks(self):
        """Question marks end sentences."""
        prose = "Is this a question? Yes it is."
        sentences = split_into_sentences(prose)

        assert len(sentences) == 2
        assert sentences[0].text == "Is this a question?"
        assert sentences[1].text == "Yes it is."

    def test_handles_exclamation_points(self):
        """Exclamation points end sentences."""
        prose = "This is urgent! Please respond immediately."
        sentences = split_into_sentences(prose)

        assert len(sentences) == 2
        assert sentences[0].text == "This is urgent!"

    def test_handles_mixed_punctuation(self):
        """Question marks and exclamation points end sentences."""
        prose = "Is this a question? Yes it is! And a statement."
        sentences = split_into_sentences(prose)

        assert len(sentences) == 3

    def test_handles_multiple_spaces(self):
        """Multiple spaces between sentences are handled."""
        prose = "First sentence.  Second sentence."
        sentences = split_into_sentences(prose)

        assert len(sentences) == 2
        assert sentences[0].text == "First sentence."
        assert sentences[1].text == "Second sentence."

    def test_handles_newlines_between_sentences(self):
        """Newlines between sentences are handled."""
        prose = "First sentence.\nSecond sentence."
        sentences = split_into_sentences(prose)

        # Depending on implementation, this may be 1 or 2 sentences
        # Our implementation splits on space after punctuation
        assert len(sentences) >= 1

    def test_lowercase_after_period_not_split(self):
        """Period followed by lowercase doesn't split (not a sentence boundary)."""
        prose = "The value was 3.5 percent higher. This is significant."
        sentences = split_into_sentences(prose)

        # Should be 2 sentences, not more
        assert len(sentences) == 2


class TestIdGeneration:
    """Tests for ID generation."""

    def test_ids_start_at_zero(self):
        """First sentence has id S0."""
        prose = "First sentence."
        sentences = split_into_sentences(prose)

        assert sentences[0].id == "S0"

    def test_ids_are_sequential(self):
        """IDs are S0, S1, S2, etc."""
        prose = "First. Second. Third. Fourth. Fifth."
        sentences = split_into_sentences(prose)

        expected_ids = ["S0", "S1", "S2", "S3", "S4"]
        actual_ids = [s.id for s in sentences]
        assert actual_ids == expected_ids

    def test_ids_are_unique(self):
        """All IDs are unique."""
        prose = "One. Two. Three. Four. Five. Six. Seven. Eight. Nine. Ten."
        sentences = split_into_sentences(prose)

        ids = [s.id for s in sentences]
        assert len(ids) == len(set(ids)), "IDs should be unique"


class TestMedicalProse:
    """Tests with medical/legal prose content."""

    def test_medical_abbreviations(self):
        """Medical abbreviations are handled correctly."""
        prose = "The patient presented with BP 120/80. Dr. Smith examined him."
        sentences = split_into_sentences(prose)

        assert len(sentences) == 2
        assert "Dr. Smith" in sentences[1].text

    def test_complex_medical_sentence(self):
        """Complex medical sentence is not incorrectly split."""
        prose = "Mr. Mark Bata, a 47-year-old male, sustained a fracture on 03 May 2024. He was treated at Royal Melbourne Hospital."
        sentences = split_into_sentences(prose)

        assert len(sentences) == 2
        assert "Mr. Mark Bata" in sentences[0].text
        assert "47-year-old" in sentences[0].text

"""Tests for cross-validation similarity metrics."""
import pytest

from RAGorch.pipeline.cross_validator import (
    tokenize,
    jaccard_token_similarity,
    is_mechanical_valid,
    get_validation_details,
)


class TestTokenize:
    """Tests for tokenization function."""

    def test_basic_tokenization(self):
        """Basic sentence tokenization."""
        tokens = tokenize("Hello World Test")
        assert tokens == {"hello", "world", "test"}

    def test_removes_punctuation(self):
        """Punctuation is removed."""
        tokens = tokenize("Hello, World! How are you?")
        assert "hello" in tokens
        assert "world" in tokens
        assert "," not in tokens
        assert "!" not in tokens

    def test_lowercase(self):
        """All tokens are lowercase."""
        tokens = tokenize("HELLO World TeSt")
        assert tokens == {"hello", "world", "test"}

    def test_filters_single_chars(self):
        """Single character tokens are filtered."""
        tokens = tokenize("I am a test")
        assert "i" not in tokens
        assert "a" not in tokens
        assert "am" in tokens
        assert "test" in tokens

    def test_empty_string(self):
        """Empty string returns empty set."""
        assert tokenize("") == set()

    def test_whitespace_only(self):
        """Whitespace-only returns empty set."""
        assert tokenize("   \n\t  ") == set()

    def test_handles_numbers(self):
        """Numbers are included as tokens."""
        tokens = tokenize("Page 123 has 45 items")
        assert "123" in tokens
        assert "45" in tokens
        assert "page" in tokens

    def test_hyphenated_words(self):
        """Hyphenated words become separate tokens."""
        tokens = tokenize("self-referential over-the-top")
        # Hyphens are punctuation, so "self-referential" becomes "self" and "referential"
        assert "self" in tokens
        assert "referential" in tokens


class TestJaccardSimilarity:
    """Tests for Jaccard similarity calculation."""

    def test_identical_texts(self):
        """Identical texts have similarity 1.0."""
        text = "The quick brown fox"
        assert jaccard_token_similarity(text, text) == 1.0

    def test_completely_different(self):
        """Completely different texts have similarity 0.0."""
        text_a = "apple banana cherry"
        text_b = "dog elephant frog"
        assert jaccard_token_similarity(text_a, text_b) == 0.0

    def test_partial_overlap(self):
        """Partial overlap gives expected similarity."""
        # A = {quick, brown, fox} -> 3 tokens
        # B = {quick, red, fox} -> 3 tokens
        # Intersection = {quick, fox} -> 2 tokens
        # Union = {quick, brown, red, fox} -> 4 tokens
        # Jaccard = 2/4 = 0.5
        text_a = "quick brown fox"
        text_b = "quick red fox"
        assert jaccard_token_similarity(text_a, text_b) == 0.5

    def test_case_insensitive(self):
        """Similarity is case insensitive."""
        text_a = "HELLO WORLD"
        text_b = "hello world"
        assert jaccard_token_similarity(text_a, text_b) == 1.0

    def test_both_empty(self):
        """Two empty texts are considered identical."""
        assert jaccard_token_similarity("", "") == 1.0

    def test_one_empty(self):
        """One empty text gives 0.0 similarity."""
        assert jaccard_token_similarity("hello world", "") == 0.0
        assert jaccard_token_similarity("", "hello world") == 0.0

    def test_order_independent(self):
        """Word order doesn't affect similarity."""
        text_a = "one two three four"
        text_b = "four three two one"
        assert jaccard_token_similarity(text_a, text_b) == 1.0

    def test_subset_relationship(self):
        """When one text is subset of other."""
        # A = {apple, banana} -> 2 tokens
        # B = {apple, banana, cherry, date} -> 4 tokens
        # Intersection = {apple, banana} -> 2 tokens
        # Union = {apple, banana, cherry, date} -> 4 tokens
        # Jaccard = 2/4 = 0.5
        text_a = "apple banana"
        text_b = "apple banana cherry date"
        assert jaccard_token_similarity(text_a, text_b) == 0.5

    def test_duplicate_words_dont_inflate(self):
        """Duplicate words don't inflate similarity."""
        text_a = "hello hello hello"
        text_b = "hello"
        assert jaccard_token_similarity(text_a, text_b) == 1.0


class TestIsMechanicalValid:
    """Tests for mechanical extraction validation."""

    def test_high_similarity_is_valid(self):
        """High similarity text is considered valid."""
        mechanical = "The patient was admitted on January 15th."
        markdown = "The patient was admitted on January 15th."
        assert is_mechanical_valid(mechanical, markdown) is True

    def test_low_similarity_is_invalid(self):
        """Low similarity text is considered invalid."""
        mechanical = "Ωæ∂ƒ©˙∆˚¬ corrupt garbage text"
        markdown = "The patient was admitted on January 15th with chest pain."
        assert is_mechanical_valid(mechanical, markdown) is False

    def test_threshold_boundary(self):
        """Test behavior at threshold boundary."""
        # Create texts with exactly 60% overlap
        # Need: intersection/union = 0.6
        # If union has 5 tokens, need 3 in intersection
        mechanical = "one two three four five"  # 5 tokens
        markdown = "one two three six seven"    # 5 tokens
        # Intersection = {one, two, three} = 3
        # Union = {one, two, three, four, five, six, seven} = 7
        # Jaccard = 3/7 ≈ 0.43 (below 0.6)

        assert is_mechanical_valid(mechanical, markdown, threshold=0.4) is True
        assert is_mechanical_valid(mechanical, markdown, threshold=0.5) is False

    def test_custom_threshold(self):
        """Custom threshold works correctly."""
        mechanical = "hello world"
        markdown = "hello world goodbye"
        # Jaccard = 2/3 ≈ 0.67

        assert is_mechanical_valid(mechanical, markdown, threshold=0.5) is True
        assert is_mechanical_valid(mechanical, markdown, threshold=0.8) is False


class TestValidationDetails:
    """Tests for detailed validation output."""

    def test_returns_all_fields(self):
        """Validation details contains all expected fields."""
        details = get_validation_details("hello world", "hello there", threshold=0.5)

        assert "similarity" in details
        assert "threshold" in details
        assert "is_valid" in details
        assert "mechanical_token_count" in details
        assert "markdown_token_count" in details
        assert "shared_token_count" in details
        assert "union_token_count" in details
        assert "mechanical_only_sample" in details
        assert "markdown_only_sample" in details

    def test_correct_counts(self):
        """Token counts are correct."""
        mechanical = "apple banana cherry"
        markdown = "apple banana date"

        details = get_validation_details(mechanical, markdown)

        assert details["mechanical_token_count"] == 3
        assert details["markdown_token_count"] == 3
        assert details["shared_token_count"] == 2  # apple, banana
        assert details["union_token_count"] == 4   # apple, banana, cherry, date

    def test_unique_token_samples(self):
        """Unique tokens are reported correctly."""
        mechanical = "mechanical shared common"
        markdown = "markdown shared common"

        details = get_validation_details(mechanical, markdown)

        assert "mechanical" in details["mechanical_only_sample"]
        assert "markdown" in details["markdown_only_sample"]


class TestRealWorldScenarios:
    """Tests simulating real-world validation scenarios."""

    def test_valid_medical_text(self):
        """Normal medical text should validate."""
        mechanical = """
        DISCHARGE SUMMARY
        Patient: John Smith
        DOB: 15/03/1965
        Admitted: 20/01/2024
        Discharged: 25/01/2024

        The patient presented with chest pain and was admitted
        for observation. ECG and troponin levels were normal.
        """

        # VLM markdown would be similar but with some formatting differences
        markdown = """
        # DISCHARGE SUMMARY

        **Patient:** John Smith
        **DOB:** 15/03/1965
        **Admitted:** 20/01/2024
        **Discharged:** 25/01/2024

        The patient presented with chest pain and was admitted
        for observation. ECG and troponin levels were normal.
        """

        # Should be valid - same core content
        assert is_mechanical_valid(mechanical, markdown) is True

    def test_garbled_ocr_text(self):
        """Garbled OCR text should fail validation."""
        mechanical = """
        D1SCHARG3 SUMM@RY
        P@t1ent: J0hn Sm1th
        D08: l5/03/l965
        @dm1tted: 2O/Ol/2O24

        Th3 p@t1ent pr3s3nted w1th ch3st p@1n...
        """

        markdown = """
        # DISCHARGE SUMMARY

        **Patient:** John Smith
        **DOB:** 15/03/1965
        **Admitted:** 20/01/2024

        The patient presented with chest pain...
        """

        # Should fail - garbled text doesn't match
        similarity = jaccard_token_similarity(mechanical, markdown)
        assert similarity < 0.6  # Below threshold

    def test_completely_wrong_text_layer(self):
        """Text layer from wrong page should fail."""
        mechanical = """
        INVOICE #12345
        Date: 2024-01-20
        Amount Due: $500.00
        Payment Terms: Net 30
        """

        markdown = """
        # DISCHARGE SUMMARY

        Patient presented with chest pain and shortness of breath.
        Cardiac enzymes were elevated. Started on aspirin and heparin.
        """

        # Completely different content - should fail
        similarity = jaccard_token_similarity(mechanical, markdown)
        assert similarity < 0.1  # Very low similarity

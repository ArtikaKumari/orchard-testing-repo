"""Tests for OCR decision logic."""
import pytest

from RAGorch.pipeline.ocr_decision import (
    decide_ocr_needed,
    batch_decide_ocr,
    OCRDecision,
    CHAR_THRESHOLD,
    SIMILARITY_THRESHOLD,
)


class TestDecideOCRNeeded:
    """Tests for the decide_ocr_needed function."""

    def test_empty_mechanical_needs_ocr(self):
        """Empty mechanical text needs OCR."""
        decision = decide_ocr_needed(page_index=0, mechanical_text="")

        assert decision.needs_ocr is True
        assert "insufficient_chars" in decision.reason
        assert decision.mechanical_chars == 0

    def test_short_mechanical_needs_ocr(self):
        """Short mechanical text (< threshold) needs OCR."""
        short_text = "Hello world"  # < 150 chars
        decision = decide_ocr_needed(page_index=0, mechanical_text=short_text)

        assert decision.needs_ocr is True
        assert "insufficient_chars" in decision.reason
        assert decision.mechanical_chars == len(short_text)

    def test_threshold_boundary(self):
        """Test behavior at the char threshold boundary."""
        # Just under threshold
        text_under = "x" * (CHAR_THRESHOLD - 1)
        decision_under = decide_ocr_needed(page_index=0, mechanical_text=text_under)
        assert decision_under.needs_ocr is True

        # Exactly at threshold - still needs OCR (< not <=)
        text_at = "x" * CHAR_THRESHOLD
        decision_at = decide_ocr_needed(page_index=0, mechanical_text=text_at)
        assert decision_at.needs_ocr is False  # >= threshold without markdown

    def test_long_mechanical_no_markdown(self):
        """Long mechanical text without markdown can't be validated."""
        long_text = "x" * 500
        decision = decide_ocr_needed(page_index=0, mechanical_text=long_text)

        assert decision.needs_ocr is False  # Conservative: trust mechanical
        assert "no_markdown_for_validation" in decision.reason

    def test_valid_mechanical_high_similarity(self):
        """High similarity between mechanical and markdown -> no OCR needed."""
        # Needs to be longer than CHAR_THRESHOLD (150) for cross-validation
        mechanical = """The patient was admitted on January 15th with chest pain.
        He was evaluated by the cardiology team. ECG showed no abnormalities.
        Troponin levels were within normal limits. The patient was discharged
        with follow-up scheduled in two weeks."""
        markdown = """The patient was admitted on January 15th with chest pain.
        He was evaluated by the cardiology team. ECG showed no abnormalities.
        Troponin levels were within normal limits. The patient was discharged
        with follow-up scheduled in two weeks."""

        decision = decide_ocr_needed(
            page_index=0,
            mechanical_text=mechanical,
            markdown_text=markdown,
        )

        assert decision.needs_ocr is False
        assert "valid_mechanical" in decision.reason
        assert decision.similarity_score is not None
        assert decision.similarity_score > 0.9

    def test_suspect_mechanical_low_similarity(self):
        """Low similarity -> mechanical is suspect -> needs OCR."""
        # Needs to be longer than CHAR_THRESHOLD (150) for cross-validation
        mechanical = """Th3 p@t1ent w@s @dm1tted w1th g@rbl3d t3xt on J@nu@ry f1ft33nth.
        H3 w@s 3v@lu@t3d by th3 c@rd10l0gy t3@m. 3CG sh0w3d n0 @bn0rm@l1t13s.
        Tr0p0n1n l3v3ls w3r3 w1th1n n0rm@l l1m1ts. Th3 p@t13nt w@s d1sch@rg3d."""
        markdown = """The patient was admitted with chest pain and shortness of breath.
        He was evaluated by the cardiology team who performed an ECG.
        Troponin levels were checked and found to be normal. Discharged home."""

        decision = decide_ocr_needed(
            page_index=0,
            mechanical_text=mechanical,
            markdown_text=markdown,
        )

        assert decision.needs_ocr is True
        assert "low_similarity" in decision.reason
        assert decision.similarity_score is not None
        assert decision.similarity_score < SIMILARITY_THRESHOLD

    def test_partial_overlap_near_threshold(self):
        """Test behavior near similarity threshold."""
        # Create texts with ~60% overlap
        mechanical = "apple banana cherry date elderberry fig grape"
        markdown = "apple banana cherry kiwi lemon mango orange"
        # Shared: apple, banana, cherry (3)
        # Union: apple, banana, cherry, date, elderberry, fig, grape, kiwi, lemon, mango, orange (11)
        # Jaccard = 3/11 ≈ 0.27

        decision = decide_ocr_needed(
            page_index=0,
            mechanical_text=mechanical,
            markdown_text=markdown,
            similarity_threshold=0.3,  # Just above actual similarity
        )

        assert decision.needs_ocr is True

    def test_custom_thresholds(self):
        """Custom thresholds are respected."""
        text = "x" * 100  # Below default but above custom

        decision = decide_ocr_needed(
            page_index=0,
            mechanical_text=text,
            char_threshold=50,  # Custom lower threshold
        )

        assert decision.needs_ocr is False

    def test_validation_details_included(self):
        """Validation details are included when cross-validation happens."""
        # Needs to be longer than CHAR_THRESHOLD for cross-validation
        mechanical = "hello world test " * 20  # 340 chars
        markdown = "hello world example " * 20  # 400 chars

        decision = decide_ocr_needed(
            page_index=0,
            mechanical_text=mechanical,
            markdown_text=markdown,
        )

        assert decision.validation_details is not None
        assert "similarity" in decision.validation_details
        assert "mechanical_token_count" in decision.validation_details
        assert "markdown_token_count" in decision.validation_details


class TestBatchDecideOCR:
    """Tests for batch OCR decision."""

    def test_batch_processing(self):
        """Process multiple pages in batch."""
        pages = [
            {"page_index": 0, "mechanical_text": "short"},  # Needs OCR
            {"page_index": 1, "mechanical_text": "x" * 200, "markdown_text": "x" * 200},  # Valid
            {"page_index": 2, "mechanical_text": "garbage", "markdown_text": "real content"},  # Needs OCR
        ]

        decisions = batch_decide_ocr(pages)

        assert len(decisions) == 3
        assert decisions[0].needs_ocr is True  # Short text
        assert decisions[1].needs_ocr is False  # Valid mechanical
        assert decisions[2].needs_ocr is True  # Low similarity

    def test_empty_batch(self):
        """Empty batch returns empty list."""
        decisions = batch_decide_ocr([])
        assert decisions == []

    def test_preserves_page_indices(self):
        """Page indices are preserved in results."""
        pages = [
            {"page_index": 5, "mechanical_text": "test"},
            {"page_index": 10, "mechanical_text": "test"},
        ]

        decisions = batch_decide_ocr(pages)

        assert decisions[0].page_index == 5
        assert decisions[1].page_index == 10


class TestOCRDecisionDataclass:
    """Tests for OCRDecision dataclass."""

    def test_minimal_decision(self):
        """Create minimal decision."""
        decision = OCRDecision(
            page_index=0,
            needs_ocr=True,
            reason="test",
            mechanical_chars=50,
        )

        assert decision.page_index == 0
        assert decision.needs_ocr is True
        assert decision.similarity_score is None

    def test_full_decision(self):
        """Create decision with all fields."""
        decision = OCRDecision(
            page_index=3,
            needs_ocr=False,
            reason="valid_mechanical",
            mechanical_chars=500,
            similarity_score=0.85,
            validation_details={"foo": "bar"},
        )

        assert decision.page_index == 3
        assert decision.needs_ocr is False
        assert decision.similarity_score == 0.85
        assert decision.validation_details == {"foo": "bar"}


class TestRealWorldScenarios:
    """Tests with realistic document scenarios."""

    def test_clean_pdf_with_good_text(self):
        """Clean PDF with embedded text should not need OCR."""
        mechanical = """
        DISCHARGE SUMMARY

        Patient: John Smith
        DOB: 15/03/1965
        Admitted: 20/01/2024
        Discharged: 25/01/2024

        The patient presented with chest pain and was admitted for observation.
        ECG and troponin levels were normal. Discharged with follow-up in 2 weeks.
        """

        markdown = """
        # DISCHARGE SUMMARY

        **Patient:** John Smith
        **DOB:** 15/03/1965
        **Admitted:** 20/01/2024
        **Discharged:** 25/01/2024

        The patient presented with chest pain and was admitted for observation.
        ECG and troponin levels were normal. Discharged with follow-up in 2 weeks.
        """

        decision = decide_ocr_needed(
            page_index=0,
            mechanical_text=mechanical,
            markdown_text=markdown,
        )

        assert decision.needs_ocr is False
        assert decision.similarity_score is not None
        assert decision.similarity_score > 0.8

    def test_scanned_pdf_no_text_layer(self):
        """Scanned PDF with no text layer needs OCR."""
        mechanical = ""
        markdown = "The patient was admitted with acute appendicitis."

        decision = decide_ocr_needed(
            page_index=0,
            mechanical_text=mechanical,
            markdown_text=markdown,
        )

        assert decision.needs_ocr is True
        assert "insufficient_chars" in decision.reason

    def test_corrupted_ocr_text(self):
        """PDF with corrupted OCR text layer needs re-OCR."""
        # Simulated OCR artifacts: l->1, e->3, a->@, etc.
        # Needs to be longer than CHAR_THRESHOLD
        mechanical = """
        D1SCH@RG3 SUMM@RY - M3D1C@L R3P0RT

        P@t13nt: J0hn Sm1th - @dm1tt3d f0r 3v@lu@t10n @nd tr3@tm3nt
        D0B: 15/03/1965 - Pr3s3nt1ng c0mpl@1nt: Ch3st p@1n @nd sh0rtn3ss 0f br3@th

        Th3 p@t13nt w@s @dm1tt3d @nd 3v@lu@t3d by th3 c@rd10l0gy t3@m.
        """

        markdown = """
        # DISCHARGE SUMMARY - MEDICAL REPORT

        **Patient:** John Smith - admitted for evaluation and treatment
        **DOB:** 15/03/1965 - Presenting complaint: Chest pain and shortness of breath

        The patient was admitted and evaluated by the cardiology team.
        """

        decision = decide_ocr_needed(
            page_index=0,
            mechanical_text=mechanical,
            markdown_text=markdown,
        )

        assert decision.needs_ocr is True
        assert decision.similarity_score < SIMILARITY_THRESHOLD

    def test_text_from_wrong_page(self):
        """Text layer from wrong page (common in bundles) needs OCR."""
        # Needs to be longer than CHAR_THRESHOLD
        mechanical = """
        INVOICE #12345 - BILLING STATEMENT
        Date: 2024-01-20
        Amount Due: $500.00
        Payment Terms: Net 30

        This invoice is for services rendered during the month of January.
        Please remit payment within 30 days to avoid late fees.
        """

        markdown = """
        # RADIOLOGY REPORT - IMAGING RESULTS

        Patient presented for chest X-ray. No acute findings noted.
        Heart size is normal. Lungs are clear bilaterally.
        No pleural effusion or pneumothorax identified.
        """

        decision = decide_ocr_needed(
            page_index=0,
            mechanical_text=mechanical,
            markdown_text=markdown,
        )

        assert decision.needs_ocr is True
        assert decision.similarity_score < 0.2  # Very low overlap

"""Sentence splitting utilities for prose analysis.

This module provides a shared sentence splitting function that can be used
by multiple components of the pipeline, including claim extraction and
citation retrieval.
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from typing import List

from loguru import logger


@dataclass
class Sentence:
    """A sentence or paragraph with position tracking.

    Attributes:
        id: Identifier (e.g., "S0", "S1", "P0", "P1")
        text: The text (stripped of leading/trailing whitespace)
        start: Character position start in original prose
        end: Character position end in original prose
    """
    id: str
    text: str
    start: int
    end: int


# Common abbreviations that shouldn't trigger sentence splits
ABBREVIATIONS = {
    "dr", "mr", "mrs", "ms", "prof", "sr", "jr", "vs", "etc", "inc", "ltd",
    "corp", "dept", "est", "approx", "vol", "no", "fig", "ed", "eds",
    "e.g", "i.e", "viz", "cf", "et al", "ph.d", "m.d", "b.a", "m.a",
}


def split_into_sentences(prose: str) -> List[Sentence]:
    """Split prose into sentences with position tracking.

    Uses regex-based splitting with handling for common edge cases:
    - Abbreviations (Dr., Mr., etc.)
    - Decimal numbers (3.5)
    - Markdown headers (lines starting with #)
    - Paragraph breaks (double newlines)

    Args:
        prose: The input prose text

    Returns:
        List of Sentence objects with IDs and positions
    """
    if prose is None or not prose or not prose.strip():
        return []

    sentences: List[Sentence] = []
    
    # First, split on paragraph breaks (double newlines) to separate logical blocks
    # This ensures headers and paragraphs are separated before sentence splitting
    paragraphs = re.split(r'\n\s*\n', prose)
    
    current_pos = 0
    sentence_index = 0
    
    for para in paragraphs:
        if not para.strip():
            # Skip empty paragraphs but advance position
            current_pos = prose.find(para, current_pos) + len(para) if para else current_pos
            continue
        
        # Find the paragraph's position in original prose
        para_start = prose.find(para.strip(), current_pos)
        if para_start == -1:
            para_start = current_pos
        
        # Check if this is a markdown header (starts with #)
        stripped_para = para.strip()
        if stripped_para.startswith('#'):
            # Treat entire header as one "sentence" 
            sentence = Sentence(
                id=f"S{sentence_index}",
                text=stripped_para,
                start=para_start,
                end=para_start + len(stripped_para),
            )
            sentences.append(sentence)
            sentence_index += 1
            current_pos = para_start + len(para)
            continue
        
        # For regular paragraphs, apply sentence splitting
        protected = para
        abbrev_pattern = re.compile(
            r'\b(' + '|'.join(re.escape(a) for a in ABBREVIATIONS) + r')\.',
            re.IGNORECASE
        )
        protected = abbrev_pattern.sub(r'\1<PERIOD>', protected)

        # Protect decimal numbers
        protected = re.sub(r'(\d)\.(\d)', r'\1<DECIMAL>\2', protected)

        # Split on sentence-ending punctuation followed by space+uppercase or end
        pattern = r'(?<=[.!?])\s+(?=[A-Z])|(?<=[.!?])$'
        parts = re.split(pattern, protected)

        for part in parts:
            if not part.strip():
                continue

            # Restore protected periods and decimals
            restored = part.replace('<PERIOD>', '.').replace('<DECIMAL>', '.')

            # Find actual position in original prose
            start = prose.find(restored.strip(), para_start)
            if start == -1:
                start = prose.find(restored.strip(), current_pos)
            if start == -1:
                logger.warning(
                    "Could not find sentence position for '{}', using fallback position {}",
                    restored[:50],
                    current_pos
                )
                start = current_pos

            end = start + len(restored.strip())

            sentence = Sentence(
                id=f"S{sentence_index}",
                text=restored.strip(),
                start=start,
                end=end,
            )
            sentences.append(sentence)
            para_start = end  # Move para_start forward for next sentence in same paragraph
            sentence_index += 1

        current_pos = para_start

    return sentences


def split_into_paragraphs(prose: str) -> List[Sentence]:
    """Split prose into paragraphs with position tracking.
    
    Splits on double newlines. Each paragraph is treated as a "sentence" unit
    for citation retrieval purposes.

    Args:
        prose: The input prose text

    Returns:
        List of Sentence objects (representing paragraphs) with IDs and positions
    """
    if prose is None or not prose or not prose.strip():
        return []

    paragraphs: List[Sentence] = []
    
    # Split on paragraph breaks (double newlines)
    raw_paragraphs = re.split(r'\n\s*\n', prose)
    
    current_pos = 0
    para_index = 0
    
    for para in raw_paragraphs:
        if not para.strip():
            # Skip empty paragraphs but advance position
            current_pos = prose.find(para, current_pos) + len(para) if para else current_pos
            continue
        
        # Find the paragraph's position in original prose
        start = prose.find(para.strip(), current_pos)
        if start == -1:
            start = current_pos
            
        end = start + len(para.strip())
        
        paragraph = Sentence(
            id=f"P{para_index}",
            text=para.strip(),
            start=start,
            end=end,
        )
        paragraphs.append(paragraph)
        
        current_pos = end
        para_index += 1
        
    return paragraphs


__all__ = ["Sentence", "split_into_sentences", "split_into_paragraphs", "ABBREVIATIONS"]

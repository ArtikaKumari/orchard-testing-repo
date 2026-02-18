-- 021_update_citation_retrieval_prompt.sql
-- Update citation retrieval prompt to match the actual working format used in code.
-- This simpler format sends sentence IDs and evidence IDs for efficient matching.

BEGIN;

UPDATE prompts
SET content = $PROMPT$Match sentences to supporting evidence.

SENTENCES:
{sentences_text}

EVIDENCE SPANS:
{evidence_text}

TASK: For each sentence, list the evidence IDs that directly support it.
- Only cite evidence that specifically supports the sentence's claims
- A sentence may have 0, 1, or multiple supporting evidence spans
- Return empty array if no evidence supports the sentence

Return JSON only, no other text:
{"citations": [{"sentence": "S0", "evidence": ["E0", "E1"]}, ...]}$PROMPT$,
    description = 'Matches prose sentences to supporting evidence spans (Simple Mode citation retrieval)',
    updated_at = NOW()
WHERE service = 'agent' AND name = 'citation_retrieval';

COMMIT;

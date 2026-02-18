-- 015_reasoning_distillation_prompt.sql
-- Add prompt for reasoning distillation node.
-- Distills claim evidence into concise human-readable notes for expert review.

BEGIN;

INSERT INTO prompts (service, name, description, content) VALUES
('agent', 'reasoning_distillation', 'Distills claim evidence into concise human-readable notes',
$PROMPT$Distill the evidence for this claim into a brief, human-readable note (1-3 sentences).

CLAIM: {claim}

CLASSIFICATION: {classification}

CITATIONS:
{citations}

CONTRADICTIONS:
{contradictions}

CONCERNS:
{concerns}

Write a concise summary that helps an expert quickly understand:
- What evidence supports the claim and how strongly
- Any concerns or discrepancies noted
- Any contradicting evidence found
- Whether this is an inferential claim requiring expert judgment

Be specific but brief. The expert's time is valuable.

Respond with ONLY a JSON object:
{{
    "reasoning_notes": "Your 1-3 sentence summary"
}}

JSON:$PROMPT$)

ON CONFLICT (service, name) DO NOTHING;

COMMIT;

-- 011_citation_evaluation_prompt.sql
-- Add citation evaluation prompt for the citation search node.

BEGIN;

INSERT INTO prompts (service, name, description, content) VALUES
('agent', 'citation_evaluation', 'Evaluates whether evidence supports a claim',
$PROMPT$Evaluate whether this evidence supports the given claim.

CLAIM: {claim}

EVIDENCE: {evidence}

Analyze whether the evidence text actually supports, partially supports, or does not support the claim.

Consider:
- Does the evidence directly state what the claim asserts?
- Are the facts (dates, names, numbers, conditions) consistent?
- Is the evidence about the same person/event as the claim?

Respond with ONLY a JSON object:
{{
    "verdict": "SUPPORTS" | "PARTIAL" | "DOES_NOT_SUPPORT",
    "confidence": 0.0-1.0,
    "reasoning": "Brief explanation"
}}

JSON:$PROMPT$)

ON CONFLICT (service, name) DO NOTHING;

COMMIT;

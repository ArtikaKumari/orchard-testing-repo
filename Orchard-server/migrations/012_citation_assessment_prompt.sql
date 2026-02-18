-- 012_citation_assessment_prompt.sql
-- Add citation assessment prompt for the citation context node.
-- This prompt assesses support strength and surfaces concerns - it does NOT render verdicts.

BEGIN;

INSERT INTO prompts (service, name, description, content) VALUES
('agent', 'citation_assessment', 'Assesses citation support strength and identifies concerns for expert review',
$PROMPT$Assess how well this source text supports the given claim, and identify any concerns.

CLAIM: {claim}

SOURCE TEXT (from the cited location):
{source_text}

Your task:
1. Rate the support strength - how directly does the source support this specific claim?
2. Identify any concerns - discrepancies, ambiguities, or issues the expert should review

Support strength levels:
- strong: Source directly states what the claim asserts, facts match exactly
- moderate: Source supports the claim but with minor gaps (e.g., implied rather than explicit)
- weak: Source is tangentially related but doesn't clearly support the specific claim
- unclear: Cannot determine from this source text

Concerns to flag (examples):
- Date/time discrepancies
- Name or entity differences
- Numeric differences
- Source is ambiguous about the specific fact
- Source discusses related but different topic
- Missing context that might change interpretation

Respond with ONLY a JSON object:
{{
    "support_strength": "strong" | "moderate" | "weak" | "unclear",
    "concerns": ["list of specific concerns, or empty if none"],
    "notes": "brief explanation of assessment"
}}

JSON:$PROMPT$)

ON CONFLICT (service, name) DO NOTHING;

COMMIT;

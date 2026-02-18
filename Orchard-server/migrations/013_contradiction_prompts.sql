-- 013_contradiction_prompts.sql
-- Add prompts for contradiction search node.
-- These prompts help identify evidence that contradicts claims for expert review.

BEGIN;

-- Prompt for generating search queries to find contradicting evidence
INSERT INTO prompts (service, name, description, content) VALUES
('agent', 'contradiction_generation', 'Generates search queries to find contradicting evidence',
$PROMPT$Generate search queries to find evidence that might CONTRADICT this claim.

CLAIM: {claim}

Think about what would make this claim wrong or inconsistent:
- Different dates for the same event
- Different numbers/values for the same measurement
- Different names or entities involved
- Conflicting facts about the same subject

Generate 2-3 short search queries that would find contradicting evidence. Each query should focus on finding evidence that says something DIFFERENT from the claim.

For example, if the claim is "Patient was admitted on 15 March 2024":
- Search for other admission dates mentioned
- Search for mentions of the event with different dates

Respond with ONLY a JSON object:
{{
    "queries": ["query1", "query2", "query3"],
    "reasoning": "brief explanation of what contradictions we're looking for"
}}

JSON:$PROMPT$)

ON CONFLICT (service, name) DO NOTHING;

-- Prompt for evaluating whether evidence contradicts a claim
INSERT INTO prompts (service, name, description, content) VALUES
('agent', 'contradiction_evaluation', 'Evaluates whether evidence contradicts a claim',
$PROMPT$Evaluate whether this evidence CONTRADICTS the given claim.

CLAIM: {claim}

EVIDENCE: {evidence}

Determine if the evidence says something that conflicts with, differs from, or contradicts the claim.

Contradiction types:
- date_mismatch: Different date for the same event
- numeric_difference: Different number/value for the same measurement
- entity_conflict: Different names, places, or entities involved
- factual_conflict: Different facts about the same subject

Important:
- Only report a contradiction if the evidence is about THE SAME subject/event as the claim
- Different information about different events is NOT a contradiction
- Be specific about what exactly differs

Respond with ONLY a JSON object:
{{
    "is_contradiction": true | false,
    "contradiction_type": "date_mismatch" | "numeric_difference" | "entity_conflict" | "factual_conflict" | null,
    "explanation": "What specifically differs between claim and evidence",
    "confidence": 0.0-1.0
}}

JSON:$PROMPT$)

ON CONFLICT (service, name) DO NOTHING;

COMMIT;

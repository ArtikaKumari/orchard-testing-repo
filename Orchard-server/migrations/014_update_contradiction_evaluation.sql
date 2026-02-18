-- 014_update_contradiction_evaluation.sql
-- Simplify contradiction evaluation prompt - focus on explanation, remove confidence score.
-- A concise explanation is more valuable than an arbitrary LLM-generated confidence number.

BEGIN;

UPDATE prompts 
SET content = $PROMPT$Evaluate whether this evidence CONTRADICTS the given claim.

CLAIM: {claim}

EVIDENCE: {evidence}

Determine if the evidence says something that conflicts with the claim.

Important:
- Only report a contradiction if the evidence is about THE SAME subject/event as the claim
- Different information about different events is NOT a contradiction

If it IS a contradiction, classify the type:
- date_mismatch: Different date for the same event
- numeric_difference: Different number/value for the same measurement
- entity_conflict: Different names, places, or entities involved
- factual_conflict: Different facts about the same subject

Respond with ONLY a JSON object:
{{
    "is_contradiction": true | false,
    "contradiction_type": "date_mismatch" | "numeric_difference" | "entity_conflict" | "factual_conflict" | null,
    "explanation": "One sentence explaining why this is or is not a contradiction"
}}

JSON:$PROMPT$,
    updated_at = NOW()
WHERE service = 'agent' AND name = 'contradiction_evaluation';

COMMIT;

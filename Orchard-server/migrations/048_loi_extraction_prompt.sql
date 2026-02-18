-- Migration 048: Add LOI extraction prompt and remove dead prompts

BEGIN;

-- Add LOI extraction prompt to the prompts table (service=agent)
INSERT INTO prompts (service, name, description, content) VALUES
('agent', 'loi_extraction', 'Extracts structured data (claimant, solicitor, questions, index to brief, template recommendation) from a Letter of Instruction', $$## LOI (Letter of Instruction) Extraction

You are extracting structured information from a Letter of Instruction (LOI) sent to a medicolegal expert. The page images below are the full LOI document.

### Task
Review ALL pages and extract the following information. Return your response as JSON only.

### Response Format

```json
{
  "claimant": {
    "title": "Mr/Mrs/Ms/Miss/Mx or null",
    "first_name": "First/given name",
    "last_name": "Surname/family name",
    "dob": "YYYY-MM-DD or null",
    "occupation": "Occupation or null",
    "employer": "Employer name or null",
    "hand_dominance": "right or left or ambidextrous or null",
    "address": "Address or null"
  },
  "solicitor": {
    "name": "Solicitor/lawyer name",
    "firm": "Law firm name",
    "address": "Firm address or null",
    "reference": "Matter/file reference number or null",
    "email": "Email or null"
  },
  "date_of_loi": "YYYY-MM-DD — the date printed on the LOI letter itself",
  "questions": [
    "Question 1 exactly as written in the LOI",
    "Question 2 exactly as written in the LOI"
  ],
  "index_to_brief": [
    "Document 1 as listed in the brief index",
    "Document 2 as listed in the brief index"
  ],
  "recommended_template": "one of: mlr-ime | mlr-med-neg | mlr-re-exam | mlr-tac-jme | mlr-supplementary",
  "additional_notes": "Any special instructions, deadlines, fee arrangements, or other relevant context"
}
```

### Extraction Guidelines
- Extract information **exactly as written** — do not infer or interpret
- For dates, convert to YYYY-MM-DD format
- The "date_of_loi" is the date on the letter itself (this becomes the date of instruction)
- Questions should be extracted **verbatim** from the LOI
- The index to the brief is the list of enclosed/attached documents referenced in or appended to the LOI
- If a field is not found in the document, use null (not empty string)
- Hand dominance is rarely mentioned in LOIs — only extract if explicitly stated

### Template Recommendation
Choose the most appropriate template based on the nature of the referral:
- **mlr-ime**: Independent medical examination — the default for personal injury, WorkCover, motor accident, slip-and-fall. Most common type.
- **mlr-med-neg**: Medical negligence assessment — when the LOI asks about standard of care, breach of duty, or whether treatment was appropriate
- **mlr-re-exam**: Re-examination — when the claimant has been previously examined and this is a follow-up or updated assessment
- **mlr-tac-jme**: TAC (Transport Accident Commission) or joint medical examination
- **mlr-supplementary**: Supplementary report — when the LOI requests additional opinions on an existing report, or asks supplementary questions
- Default to **mlr-ime** if uncertain

### Important
- Review EVERY page image carefully. Information is often spread across multiple pages.
- The questions section is particularly important — extract ALL questions posed.
- Return ONLY the JSON object, no other text.$$)
ON CONFLICT (service, name) DO NOTHING;

-- Remove dead prompts no longer referenced in code
DELETE FROM prompts WHERE service = 'agent' AND name = 'grading_prompt';
DELETE FROM prompts WHERE service = 'agent' AND name = 'rewrite_prompt';

COMMIT;

-- Migration 049: Update LOI extraction prompt — allow inference, flexible terminology, verbatim index

BEGIN;

UPDATE prompts
SET content = $PROMPT$## LOI (Letter of Instruction) Extraction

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
    "age": "Integer age or null — calculate from DOB and the date of the LOI if not stated explicitly",
    "occupation": "Occupation or null",
    "employer": "Employer name or null",
    "hand_dominance": "right or left or ambidextrous or null",
    "address": "Address or null"
  },
  "solicitor": {
    "name": "Name of the instructing solicitor/lawyer/person responsible",
    "firm": "Law firm or organisation name",
    "address": "Firm address or null",
    "reference": "Matter/file reference number or null",
    "email": "Email or null"
  },
  "date_of_loi": "YYYY-MM-DD — the date printed on the LOI letter itself",
  "questions": [
    "Question 1 exactly as written in the LOI",
    "Question 2 exactly as written in the LOI"
  ],
  "index_to_brief": "The full list of enclosed/attached documents, copied verbatim from the LOI in its original format (including numbering, bullet points, indentation, etc.)",
  "recommended_template": "one of: mlr-ime | mlr-med-neg | mlr-re-exam | mlr-tac-jme | mlr-supplementary",
  "additional_notes": "Any special instructions, deadlines, fee arrangements, or other relevant context"
}
```

### Extraction Guidelines

**Be helpful, not rigid.** The goal is to populate matter details accurately. Use common sense and make reasonable inferences where the information allows it:

- If the claimant's date of birth is given but age is not, calculate their age as at the date of the LOI.
- If dates are given in natural language (e.g. "15 March 2024"), convert to YYYY-MM-DD format.
- If the LOI refers to the "Person Responsible", "Instructing Lawyer", "Principal", "Senior Associate", or similar, treat them as the solicitor.
- If there are multiple solicitor names (e.g. partner and associate), use the one who signed or is listed as the primary contact.
- If a field is not mentioned and cannot be reasonably inferred, use null (not empty string).

**Verbatim fields:**
- Questions should be extracted **exactly as written** in the LOI — do not rephrase, summarise, or combine.
- The index to the brief (list of enclosed documents) must be copied **verbatim** as a single string, preserving the original list format — numbering, bullet points, indentation, and document descriptions exactly as they appear. Do not restructure, reorder, or normalise this list.

**Terminology:**
- "Solicitor" / "Lawyer" / "Person Responsible" / "Instructing Party" all map to the solicitor fields.
- "Plaintiff" / "Claimant" / "Injured Party" / "Applicant" / "Worker" all map to the claimant fields.
- Hand dominance is rarely mentioned — only extract if explicitly stated.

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
- Return ONLY the JSON object, no other text.$PROMPT$,
    updated_at = NOW()
WHERE service = 'agent' AND name = 'loi_extraction';

COMMIT;

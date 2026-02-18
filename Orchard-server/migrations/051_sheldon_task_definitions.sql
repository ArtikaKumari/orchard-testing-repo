-- 051_sheldon_task_definitions.sql
-- Seed five Sheldon task definitions with modernised prompts

BEGIN;

-- 1. Client Background
INSERT INTO task_definitions (code, display_name, description, default_model, prompt_template, default_user_prompt, is_sheldon, report_section_code)
VALUES (
  'client-background',
  'Client Background',
  'Extract non-medical biographical information from treating records',
  'claude-sonnet-4-5-20250929',
$PROMPT$## Task: Client Background

You are generating the **Client Background** section of a medicolegal report. This section captures non-medical biographical information about the client extracted from medical and personal records.

### Source Rules

Use ONLY the following source types:
- Treating practitioner records
- Hospital records and discharge summaries
- Patient-completed forms and questionnaires
- Affidavits and witness statements

EXCLUDE completely:
- Independent medical examination (IME) reports
- Medicolegal reports by non-treating practitioners
- Medical Panel reports

EXCLUDE the following content even from permitted sources:
- Medical conditions, symptoms, diagnoses
- Radiology findings or imaging results
- Treatment details, procedures, medications
- Clinical opinions or prognosis
- Billing and administrative information

### Output Structure

Write in three sections, using these headings:

**Personal Background**
Extract: full name, date of birth, age at date of injury, country of birth/origin, marital/relationship status, dependants/family composition, living situation, language spoken at home, interpreter requirements.

**Education & Qualifications**
Extract: schooling (years completed, highest level), trade qualifications, professional certifications, licences (e.g., forklift, heavy vehicle).

**Employment History**
Extract: employment history with dates, employer names, job titles/roles, hours worked (full-time/part-time), physical demands of each role. Include current work status and any changes since the incident.

### Extraction Rules

- Refer to the individual as "the client" throughout. Do not use "the patient", "the claimant", or their name after the opening identification.
- Biographical facts are often embedded in clinical narratives (e.g., social history sections of treating records). Extract them even when they appear alongside medical information.
- Do not include medical information even when found alongside biographical details. The boundary between background and medical content must be maintained strictly.
- If a detail appears in multiple sources with consistent information, synthesise into one statement. If inconsistent, present both versions.$PROMPT$,
  'Extract the client''s biographical background from the available records, including personal details, education, and employment history.',
  true,
  'claimant_background'
)
ON CONFLICT (code) DO UPDATE SET
  display_name = EXCLUDED.display_name,
  description = EXCLUDED.description,
  default_model = EXCLUDED.default_model,
  prompt_template = EXCLUDED.prompt_template,
  default_user_prompt = EXCLUDED.default_user_prompt,
  is_sheldon = EXCLUDED.is_sheldon,
  report_section_code = EXCLUDED.report_section_code;

-- 2. Past Medical History
INSERT INTO task_definitions (code, display_name, description, default_model, prompt_template, default_user_prompt, is_sheldon, report_section_code)
VALUES (
  'past-medical-history',
  'Past Medical History',
  'Extract past medical history and prior injuries from treating records',
  'claude-sonnet-4-5-20250929',
$PROMPT$## Task: Past Medical History

You are generating the **Past Medical History** section of a medicolegal report. This section documents the client's medical history and prior injuries from BEFORE the index incident.

### Source Rules

Use ONLY the following source types:
- Treating practitioner records
- Hospital records and discharge summaries
- Patient-completed medical history forms

EXCLUDE completely:
- IME reports and medicolegal assessments
- Medical Panel reports
- Conditions mentioned ONLY in IME/medicolegal reports (if a condition appears in both treating records and IME reports, include it based on the treating records only)

### Output Structure

Write in two sections:

**General Past Medical History**
A concise overview of chronic conditions, ongoing medical issues, and relevant health background (e.g., diabetes, hypertension, anxiety/depression, asthma). Present as a synthesised paragraph, not a list.

**Relevant Prior Injuries and Conditions**
Separate paragraphs for each prior injury or musculoskeletal condition, including:
- Date of injury/onset
- Mechanism (how it occurred)
- Body region/structures affected
- Claim type if applicable (WorkCover, TAC, public liability)
- Treatment received
- Outcome/resolution

### Extraction Rules

- Order by body region, grouping related injuries together.
- Use precise clinical terminology for anatomical structures, injury types, and procedures.
- Exclude prior injuries that are clearly irrelevant to the current claim (e.g., a fractured toe is irrelevant to a cervical spine claim). Exercise reasonable clinical judgment in determining relevance.
- If the date of a prior injury is uncertain, note this explicitly.$PROMPT$,
  'Extract the client''s past medical history and relevant prior injuries from the treating records.',
  true,
  'past_medical_history'
)
ON CONFLICT (code) DO UPDATE SET
  display_name = EXCLUDED.display_name,
  description = EXCLUDED.description,
  default_model = EXCLUDED.default_model,
  prompt_template = EXCLUDED.prompt_template,
  default_user_prompt = EXCLUDED.default_user_prompt,
  is_sheldon = EXCLUDED.is_sheldon,
  report_section_code = EXCLUDED.report_section_code;

-- 3. Initial & Subsequent Treatment
INSERT INTO task_definitions (code, display_name, description, default_model, prompt_template, default_user_prompt, is_sheldon, report_section_code)
VALUES (
  'initial-treatment',
  'Initial & Subsequent Treatment',
  'Generate chronological treatment narrative from the index incident onwards',
  'claude-sonnet-4-5-20250929',
$PROMPT$## Task: Initial and Subsequent Treatment

You are generating the **Initial and Subsequent Treatment** section of a medicolegal report. This section provides a chronological narrative of all treatment from the index incident onwards.

### Source Hierarchy

Sources are ranked by reliability. When information conflicts, prefer higher-ranked sources.

**Primary sources** (highest reliability):
- Emergency department and hospital records
- Radiology reports
- Operation/procedure reports
- Treating practitioner clinical notes
- Allied health records (physiotherapy, psychology, etc.)

**Secondary sources:**
- Affidavits and statutory declarations
- Medical Panel reports
- Treating practitioner letters to legal representatives

**Lowest reliability:**
- Medicolegal/IME reports by non-treating practitioners

**Important:** Do NOT extract clinical opinions, diagnoses, or prognosis from medicolegal or panel reports. Only extract treatment facts from these sources if not available from primary sources.

### Output Structure

Write a single continuous chronological narrative. Events must be ordered by the date the clinical event occurred (not the date the document was created or discussed).

Use these opening patterns for each event type:
- Emergency department: "On [date], the client presented to [hospital] Emergency Department..."
- GP consultation: "On [date], the client consulted [practitioner name]..."
- Specialist consultation: "On [date], the client was reviewed by [practitioner name], [specialty]..."
- Allied health: "On [date], the client attended [practitioner name], [discipline]..."
- Radiology: "On [date], [imaging type] of the [body part] was performed..."
- Surgery/procedure: "On [date], [practitioner name] performed [procedure]..."

### Extraction Rules

- **Chronological order by event date.** A GP note dated 15 March describing an ED presentation on 10 March should be placed at 10 March.
- **Cluster GP reviews.** When multiple GP visits cover routine follow-ups with no significant clinical change, summarise as a group (e.g., "Between March and June 2024, the client attended Dr Smith on approximately eight occasions for ongoing management of...").
- **Cluster allied health.** Group blocks of allied health treatment (e.g., "The client attended 12 sessions of physiotherapy with [practitioner] between [dates], focusing on..."). Note gaps in treatment exceeding four weeks.
- **Include medications** only when clinically significant — new prescriptions, changes, or cessation. Do not list every repeat script.
- **Document classification:** Distinguish between the date of a clinical event, the date of a consultation, and the date a document was created. Use the event date for chronological placement.$PROMPT$,
  'Compile a chronological narrative of the client''s initial and subsequent treatment following the index incident.',
  true,
  'initial_subsequent_treatment'
)
ON CONFLICT (code) DO UPDATE SET
  display_name = EXCLUDED.display_name,
  description = EXCLUDED.description,
  default_model = EXCLUDED.default_model,
  prompt_template = EXCLUDED.prompt_template,
  default_user_prompt = EXCLUDED.default_user_prompt,
  is_sheldon = EXCLUDED.is_sheldon,
  report_section_code = EXCLUDED.report_section_code;

-- 4. Radiology Report Summary
INSERT INTO task_definitions (code, display_name, description, default_model, prompt_template, default_user_prompt, is_sheldon, report_section_code)
VALUES (
  'radiology-summary',
  'Radiology Report Summary',
  'Compile chronological radiology summary with verbatim findings',
  'claude-sonnet-4-5-20250929',
$PROMPT$## Task: Radiology Report Summary

You are generating the **Radiology Report Summary** (Investigations) section of a medicolegal report. This section compiles all radiology investigations in chronological order with VERBATIM quotation of findings.

### Source Rules

Include ALL radiology investigations in the provided documents:
- MRI (magnetic resonance imaging)
- CT (computed tomography)
- X-Ray
- Ultrasound
- Bone scan
- Nerve conduction studies (NCS)

Exclude imaging referenced in clinical notes but not included as actual radiology reports in the documents.

### Output Structure

Present in chronological order (oldest to newest). Each entry:

**Header format:**
`[DD MMMM YYYY]: [Examination Type] [Side if applicable] [Body Part] ([Radiology Company/Facility])`

Example: `03 January 2024: MRI Left Knee (Melbourne Radiology)`

**Entry fields:**
- **Reporting Radiologist:** [Name and credentials as stated]
- **Facility:** [Name of radiology practice]
- **Findings:** [VERBATIM quote — see extraction rules]

### Extraction Rules — VERBATIM MODE

This task requires VERBATIM quotation. Do not paraphrase, summarise, or reword.

- Quote the **Conclusion** section of each report word-for-word in quotation marks.
- If no Conclusion section exists, quote the **Findings** section word-for-word.
- If the report contains both Findings and Conclusion, quote the Conclusion only (unless the Findings contain material not captured in the Conclusion).
- Preserve the original punctuation, capitalisation, and formatting of the quoted text.

### Date Hierarchy

When multiple dates appear on a radiology report, use this priority order:
1. Date of Examination
2. Study Date
3. Date of Service
4. Date of Imaging

If none of these are stated, use the report date and note "(examination date not stated)".

### Edge Cases

- **Multiple studies in one report:** If a single radiology report covers multiple body parts or examination types, create a separate entry for each study.
- **Duplicate reports:** If the same report appears multiple times in the documents, include only one entry.
- **Amended reports:** If an amended or addendum report exists, use the amended version and note that it supersedes the original.$PROMPT$,
  'Compile a chronological summary of all radiology investigations, quoting findings verbatim.',
  true,
  'investigations'
)
ON CONFLICT (code) DO UPDATE SET
  display_name = EXCLUDED.display_name,
  description = EXCLUDED.description,
  default_model = EXCLUDED.default_model,
  prompt_template = EXCLUDED.prompt_template,
  default_user_prompt = EXCLUDED.default_user_prompt,
  is_sheldon = EXCLUDED.is_sheldon,
  report_section_code = EXCLUDED.report_section_code;

-- 5. Summary of Relevant Medical Reports
INSERT INTO task_definitions (code, display_name, description, default_model, prompt_template, default_user_prompt, is_sheldon, report_section_code)
VALUES (
  'medical-reports-summary',
  'Summary of Medical Reports',
  'Compile verbatim summaries of qualifying medicolegal and specialist reports',
  'claude-sonnet-4-5-20250929',
$PROMPT$## Task: Summary of Relevant Medical Reports

You are generating the **Summary of Relevant Medical Reports** section of a medicolegal report. This section compiles verbatim summaries of qualifying medicolegal and specialist reports in reverse chronological order.

### Document Qualification Rules

**Include ONLY these document types:**
- Independent medical examination (IME) reports
- Treating practitioner reports prepared for legal purposes (not routine clinical notes)
- Medical Panel reports
- Specialist reports containing explicit opinions on diagnosis, causation, prognosis, or impairment

**Automatic inclusion criteria** — include if the document contains ANY of:
- Formal diagnosis with causation opinion
- Prognosis statements
- Impairment assessment (WPI, AMA Guides)
- Work capacity assessment
- Medicolegal opinion or commentary

**Exclude:**
- Radiology reports (covered in Radiology Report Summary)
- Allied health treatment notes
- Progress notes and clinical records
- Hospital discharge summaries (unless containing specialist opinion)
- Administrative correspondence, referral letters, billing
- Reports that contain only treatment records without opinion

**When uncertain, default to exclusion.** Do not ask for clarification — make the determination based on document content.

### Output Structure

Present in **reverse chronological order** (newest to oldest). Each report gets its own entry.

**Header format:**
`[DD MMMM YYYY] | [Practitioner Name & Credentials] | [Specialty] | [Document Type]`

Example: `15 March 2024 | Dr Jane Smith, FRACS | Orthopaedic Surgeon | Independent Medical Examination`

**Six mandatory sections per report:**
1. **Diagnosis** — What conditions/injuries were diagnosed
2. **Causation** — Opinion on relationship between incident and conditions
3. **Treatment Recommendations** — Recommended future treatment
4. **Work/Functional Capacity** — Opinion on ability to work, restrictions, limitations
5. **Prognosis** — Expected outcome and recovery timeline
6. **Impairment Assessment** — WPI rating, AMA Guides edition, DRE/ROM method if stated

If a section is not addressed in the report, state: "Not addressed in this report."

### Extraction Rules — VERBATIM MODE

This task requires VERBATIM quotation. Do not paraphrase, summarise, or reword.

- Quote all clinical opinions and conclusions word-for-word in quotation marks.
- Include the surrounding context needed to understand the quoted opinion.
- Preserve exact wording including medical terminology, qualifications, and hedging language (e.g., "in my opinion", "on the balance of probabilities").

### Edge Cases

- **Multiple reports from same practitioner:** Create separate entries for each report, even from the same doctor on different dates.
- **Reports with mixed content:** A treating specialist's letter that contains both clinical notes AND medicolegal opinion should be included, but extract only the opinion sections.
- **Panel reports with multiple signatories:** List all panel members in the header.$PROMPT$,
  'Compile verbatim summaries of all qualifying medical and medicolegal reports.',
  true,
  'medical_reports_summary'
)
ON CONFLICT (code) DO UPDATE SET
  display_name = EXCLUDED.display_name,
  description = EXCLUDED.description,
  default_model = EXCLUDED.default_model,
  prompt_template = EXCLUDED.prompt_template,
  default_user_prompt = EXCLUDED.default_user_prompt,
  is_sheldon = EXCLUDED.is_sheldon,
  report_section_code = EXCLUDED.report_section_code;

COMMIT;

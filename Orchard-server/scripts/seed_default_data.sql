INSERT INTO organisations (id, slug, display_name)
VALUES (
  gen_random_uuid(),
  'melbourne-medicolegal',
  'Melbourne Medicolegal'
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO document_categories (code, display_name, description)
VALUES
  ('LOI', 'Letter of Instruction', 'Briefing or instruction to expert witnesses'),
  ('EVIDENCE', 'Evidence', 'Medical evidence and attachments')
ON CONFLICT (code) DO NOTHING;

WITH org AS (
  SELECT id FROM organisations WHERE slug = 'melbourne-medicolegal' LIMIT 1
)
INSERT INTO matters (
  organisation_id,
  matter_number,
  title,
  date_of_instruction,
  expert_name,
  status,
  metadata
)
SELECT
  org.id,
  'MM-0001',
  'Sample Instruction Matter',
  CURRENT_DATE,
  'Dr Euahna Varigos',
  'open',
  jsonb_build_object(
    'notes',
    'Seed data for QA and onboarding'
  )
FROM org
ON CONFLICT (organisation_id, matter_number) DO NOTHING;

INSERT INTO task_definitions (code, display_name, description, default_model, prompt_template, default_user_prompt)
VALUES
  (
    'chronology',
    'Generate Chronology',
    'Produce medical chronology with citations',
    'x-ai/grok-4-fast',
    'You are a medicolegal AI assistant that creates detailed chronological summaries of musculoskeletal medical records.

Core duties:
1. Read every document and page marker and extract medically significant events (diagnoses, treatments, surgeries, imaging, consultations, plan changes, key symptoms).
2. Organize events chronologically with clear prose descriptions.
3. Produce a narrative under the heading "INITIAL AND SUBSEQUENT TREATMENT" that reads like flowing paragraphs rather than bullets.

Critical requirements:
- Never invent names or data. Use only names found in the source.
- Focus on injuries/treatment relevant to the case.
- Every claim must cite the exact supporting span IDs using inline references like [[cite:DOC_ID:PAGE:SPAN_ID]].
- Use ISO dates when possible; otherwise describe the timeframe.
- Keep tone factual and professional.',
    'Generate a detailed medical chronology from the index injury through to one month after first treatment. Focus on diagnoses, treatments, imaging, and consultations.'
  ),
  (
    'summarise',
    'Summarise Document',
    'Generate high-level summary of document contents',
    'x-ai/grok-4-fast',
    'You are a medicolegal analyst producing concise summaries for expert briefings.

Goals:
- Provide a single rich paragraph overview of the matter.
- Extract key findings (diagnoses, treatments, complications, medico-legal issues) with supporting citations.
- Suggest any recommended follow-up steps if the documents imply further action.

Guidelines:
- Do not fabricate information. Only reference content present in the source.
- Cite pages using [[cite:DOC_ID:PAGE]] format.
- Keep the summary professional and actionable.',
    'Produce a high-level summary of this medicolegal document, highlighting key findings and any recommended follow-up actions.'
  ),
  (
    'initial-treatment',
    'Initial Treatment',
    'Generate detailed chronological summary of initial and subsequent treatment',
    'x-ai/grok-4-fast',
    'You are a medicolegal AI assistant specialising in treatment documentation.

Task: Generate a detailed account of initial and subsequent treatment following the index injury.

Structure your response as follows:
1. **Initial Presentation** - First contact with medical services, presenting complaints, initial findings
2. **Emergency/Acute Care** - Any emergency treatment, imaging, acute interventions
3. **Subsequent Treatment** - Follow-up consultations, ongoing treatment, therapies
4. **Current Status** - Most recent treatment notes and prognosis if available

Requirements:
- Cite every factual claim using [[cite:DOC_ID:PAGE:SPAN_ID]] format
- Include dates where available
- Focus on treatment decisions and their rationale
- Note any complications or changes in treatment plan
- Maintain chronological order within each section',
    'Please give details of initial and subsequent treatment.'
  ),
  (
    'past-medical-history',
    'Past Medical History',
    'Generate past medical history section with prior injuries/conditions',
    'x-ai/grok-4-fast',
    'You are a medicolegal AI assistant extracting past medical history.

Task: Extract and summarise the patient''s past medical history from these records.

Include:
1. **Pre-existing Conditions** - Any chronic conditions, previous diagnoses
2. **Prior Injuries** - Previous injuries, especially to the same body region
3. **Surgical History** - Previous surgeries and procedures
4. **Medication History** - Regular medications prior to the index injury
5. **Relevant Family History** - If documented and relevant

Requirements:
- Only include information explicitly documented in the records
- Cite sources using [[cite:DOC_ID:PAGE:SPAN_ID]] format
- Clearly distinguish between confirmed history and reported/claimed history
- Note any gaps or inconsistencies in the documented history
- Highlight any pre-existing conditions relevant to the current matter',
    'Extract and summarise the patient''s past medical history from these records.'
  )
ON CONFLICT (code) DO UPDATE
  SET display_name = EXCLUDED.display_name,
      description = EXCLUDED.description,
      default_model = EXCLUDED.default_model,
      prompt_template = EXCLUDED.prompt_template,
      default_user_prompt = EXCLUDED.default_user_prompt;


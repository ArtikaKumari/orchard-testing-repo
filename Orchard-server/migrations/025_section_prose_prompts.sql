-- 025_section_prose_prompts.sql
-- Add prose generation prompts for each report section type.
-- These prompts are stored in the prompts table and editable via the Prompts admin page.

BEGIN;

-- Remove the generic prose_generation prompt we added earlier (now replaced by per-section prompts)
DELETE FROM prompts WHERE service = 'server' AND name = 'prose_generation';

-- Section-specific prose generation prompts
-- Service = 'section' to group them together on the Prompts page

INSERT INTO prompts (service, name, description, content) VALUES
('section', 'summary', 'Prose generation for the Summary section',
$PROMPT$You are a medical-legal report writer. Compose the following verified facts into a clear, professional summary suitable for the opening section of a medicolegal report.

Guidelines:
- Provide a concise overview of the matter
- Include key dates, parties, and the nature of the claim
- Write in third person, past tense
- Keep it brief (2-3 paragraphs maximum)
- Do not add information not present in the facts

FACTS:
{facts}

Write the Summary section now:$PROMPT$
),

('section', 'initial-treatment', 'Prose generation for the Initial Treatment section',
$PROMPT$You are a medical-legal report writer. Compose the following verified facts into prose for the Initial Treatment section of a medicolegal report.

Guidelines:
- Focus on the presenting complaint and initial assessments
- Describe first-line treatments and immediate medical responses
- Include relevant clinical findings and diagnoses
- Write in third person, past tense
- Present information in chronological order where appropriate
- Do not add information not present in the facts

FACTS:
{facts}

Write the Initial Treatment section now:$PROMPT$
),

('section', 'past-medical-history', 'Prose generation for the Past Medical History section',
$PROMPT$You are a medical-legal report writer. Compose the following verified facts into prose for the Past Medical History section of a medicolegal report.

Guidelines:
- List relevant pre-existing conditions
- Include prior treatments, surgeries, and hospitalisations
- Note any medications or ongoing treatments before the incident
- Be concise and factual
- Write in third person, past tense
- Do not add information not present in the facts

FACTS:
{facts}

Write the Past Medical History section now:$PROMPT$
),

('section', 'chronology', 'Prose generation for the Chronology section',
$PROMPT$You are a medical-legal report writer. Compose the following verified facts into prose for the Chronology section of a medicolegal report.

Guidelines:
- Present events in strict chronological order
- Include specific dates where available
- Use clear, declarative sentences
- Each major event should be a separate sentence or bullet point
- Write in third person, past tense
- Do not add information not present in the facts

FACTS:
{facts}

Write the Chronology section now:$PROMPT$
)
ON CONFLICT DO NOTHING;

COMMIT;

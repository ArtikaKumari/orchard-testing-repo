-- 024_prose_generation_prompt.sql
-- Add prose generation prompt for report section prose composition.
-- This prompt is used when generating prose from accepted facts in a report section.

BEGIN;

INSERT INTO prompts (service, name, description, content) VALUES
('server', 'prose_generation', 'Generates prose for report sections from verified facts',
$PROMPT$You are a medical-legal report writer. Your task is to compose the following verified facts into clear, professional prose suitable for a "{section_name}" section of a medicolegal report.

Guidelines:
- Write in third person
- Use professional, clinical language
- Present facts chronologically where appropriate
- Do not add information not present in the facts
- Do not include citations or references
- Write in complete paragraphs
- Maintain factual accuracy - every statement must be traceable to the provided facts

FACTS:
{facts_list}

Write the prose for the "{section_name}" section now:$PROMPT$
);

COMMIT;

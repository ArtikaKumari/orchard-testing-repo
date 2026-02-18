-- 031_sheldon_citation_retrieval_prompt.sql
-- Add prompt for Sheldon Mode inline citation retrieval.

BEGIN;

INSERT INTO prompts (service, name, description, content) VALUES
('agent', 'sheldon_citation_retrieval', 'Adds inline span citations for Sheldon Mode',
$PROMPT$You are a citation expert. Your task is to add inline span citations to a paragraph.

PARAGRAPH:
{paragraph}

EVIDENCE SPANS (grouped by page):
{span_lookup}

INSTRUCTIONS:
- For each sentence in the paragraph, find supporting evidence spans.
- Use spans from no more than 3 different pages per sentence.
- Prefer citing clusters of spans when multiple adjacent spans support a sentence.
- Insert inline citations immediately after the sentence using this format:
  [[span:SPAN_ID_1,SPAN_ID_2]]
- Only include span IDs (no document IDs or page numbers).
- If a sentence has no support, leave it without a citation.

Return the paragraph with inline citations only, no extra commentary.$PROMPT$)

ON CONFLICT (service, name) DO NOTHING;

COMMIT;

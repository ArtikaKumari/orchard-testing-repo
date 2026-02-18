-- 033_vlm_markdown_prompts.sql
-- Add classification-specific VLM markdown prompts for RAGorch.

INSERT INTO prompts (service, name, description, content) VALUES
(
    'ragorch',
    'vlm_markdown_print',
    'Prompt for print-text pages to extract clean Markdown.',
    'Convert this document page to clean Markdown. Preserve headings, lists, and paragraph structure. Output the text content only, no commentary.'
),
(
    'ragorch',
    'vlm_markdown_handwritten',
    'Prompt for handwritten pages to transcribe faithfully.',
    'You are a meticulous medical scribe. Given an image of a single handwritten page, transcribe the handwriting faithfully. Preserve line breaks. If a word is unclear, use [?] to mark it. If most words on the page are unclear, or the page as a whole is illegible or completely nonsensical, return [Handwritten page illegible]. Return plain text only.'
),
(
    'ragorch',
    'vlm_markdown_mixed',
    'Prompt for mixed content pages (forms, tables, mixed layouts).',
    'The attached page contains structured content (forms, tables, mixed layouts). Produce Markdown that captures the layout with headings, bullet lists, and tables as appropriate. Include both printed and handwritten elements. Keep the output concise but comprehensive, doing your best to preserve the content of the page. If a handwritten word is illegible, use [illegible] to make it.'
),
(
    'ragorch',
    'vlm_markdown_graphic_text',
    'Prompt for graphics with text overlays (charts, diagrams with labels).',
    'The image contains graphics with meaningful overlaid text. Extract any real text visible in the image and summarise the visual content in 2-3 sentences. Return Markdown with a short summary followed by bullet points of extracted text snippets.'
),
(
    'ragorch',
    'vlm_markdown_graphic',
    'Prompt for graphics-only pages to generate a detailed description.',
    'Describe this image in detail. Include any text visible in the image. Explain charts, diagrams, or visual elements. Output 2-4 sentences.'
);

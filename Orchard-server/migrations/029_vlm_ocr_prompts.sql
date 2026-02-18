-- 029_vlm_ocr_prompts.sql
-- Add prompts for VLM OCR.
-- These prompts are stored in the prompts table and editable via the RAGorch Management page.

INSERT INTO prompts (service, name, description, content) VALUES
(
    'ragorch',
    'vlm_ocr_qwen',
    'Prompt for Qwen-based VLM OCR (e.g. Qwen2-VL-72B, Qwen2.5-VL-72B)',
    'Spot all the text in the image with line-level, and output in JSON format.'
),
(
    'ragorch',
    'vlm_ocr_gemini',
    'Prompt for Gemini-based VLM OCR (e.g. Gemini 1.5 Flash, Gemini 2.0 Flash)',
    'Detect all text in this image. Return a JSON array where each object has:
- "text": the detected text
- "box_2d": bounding box as [y_min, x_min, y_max, x_max] in range [0, 1000]

Return only the JSON array, no other text.'
),
(
    'ragorch',
    'vlm_ocr_llama',
    'Prompt for Llama-based VLM OCR (e.g. Llama 3.2 11B/90B)',
    'Extract all text from this image with locations. For each text region provide:
- "text": the extracted text
- "bbox": approximate bounding box as [x1, y1, x2, y2] normalized 0-1000

Output as JSON array only, no other text.'
);

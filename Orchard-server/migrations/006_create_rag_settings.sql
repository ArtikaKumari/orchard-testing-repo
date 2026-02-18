CREATE TABLE IF NOT EXISTS rag_settings (
  id SERIAL PRIMARY KEY,
  char_threshold INTEGER NOT NULL DEFAULT 150,
  thumbnail_width INTEGER NOT NULL DEFAULT 320,
  ocr_raster_dpi INTEGER NOT NULL DEFAULT 120,
  enable_debug_logging BOOLEAN NOT NULL DEFAULT FALSE,
  worker_threads INTEGER NOT NULL DEFAULT 2,
  callback_timeout INTEGER NOT NULL DEFAULT 30,
  request_timeout INTEGER NOT NULL DEFAULT 120,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO rag_settings (
  char_threshold,
  thumbnail_width,
  ocr_raster_dpi,
  enable_debug_logging,
  worker_threads,
  callback_timeout,
  request_timeout
)
SELECT 150, 320, 120, FALSE, 2, 30, 120
WHERE NOT EXISTS (SELECT 1 FROM rag_settings);


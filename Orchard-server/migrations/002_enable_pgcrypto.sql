-- 002_enable_pgcrypto.sql
-- Ensure pgcrypto extension exists for existing databases

CREATE EXTENSION IF NOT EXISTS pgcrypto;

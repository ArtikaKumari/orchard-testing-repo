#!/usr/bin/env bash
set -euo pipefail

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "DATABASE_URL environment variable is required"
  exit 1
fi

echo "Dropping public schema..."
psql "$DATABASE_URL" <<'SQL'
DROP SCHEMA public CASCADE;
CREATE SCHEMA public;
GRANT ALL ON SCHEMA public TO public;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'postgres') THEN
    EXECUTE 'GRANT ALL ON SCHEMA public TO postgres';
  END IF;
END;
$$;
SQL

cd "$(dirname "$0")/.."

if compgen -G "./bootstrap/*.sql" > /dev/null; then
  echo "Applying bootstrap baseline..."
  for bootstrap_sql in ./bootstrap/*.sql; do
    echo "Applying ${bootstrap_sql}..."
    psql "$DATABASE_URL" -f "${bootstrap_sql}"
  done
else
  echo "Bootstrap files not found; running full migration chain..."
  npm run migrate

  if [[ -f "./scripts/seed_default_data.sql" ]]; then
    echo "Seeding default data..."
    psql "$DATABASE_URL" -f "./scripts/seed_default_data.sql"
  fi
fi

echo "Applying any migrations added after the baseline..."
npm run migrate

echo "Database reset complete."

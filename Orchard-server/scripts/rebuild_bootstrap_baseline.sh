#!/usr/bin/env bash
set -euo pipefail

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "DATABASE_URL environment variable is required"
  exit 1
fi

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
BOOTSTRAP_DIR="${ROOT_DIR}/bootstrap"
MIGRATIONS_DIR="${ROOT_DIR}/migrations"

mkdir -p "${BOOTSTRAP_DIR}"

echo "Exporting baseline schema..."
pg_dump "${DATABASE_URL}" \
  --schema-only \
  --no-owner \
  --no-privileges \
  > "${BOOTSTRAP_DIR}/001_baseline_schema.sql"

# Remove pg_dump session guard commands for broad psql compatibility.
sed -i.bak '/^\\restrict /d;/^\\unrestrict /d' "${BOOTSTRAP_DIR}/001_baseline_schema.sql"
rm -f "${BOOTSTRAP_DIR}/001_baseline_schema.sql.bak"

echo "Exporting reference/config seed data..."
pg_dump "${DATABASE_URL}" \
  --data-only \
  --column-inserts \
  --no-owner \
  --no-privileges \
  -t organisations \
  -t document_categories \
  -t prompts \
  -t task_definitions \
  -t fact_queries \
  -t rag_settings \
  -t report_templates \
  -t template_field_definitions \
  > "${BOOTSTRAP_DIR}/002_baseline_seed_reference_data.sql"

sed -i.bak '/^\\restrict /d;/^\\unrestrict /d' "${BOOTSTRAP_DIR}/002_baseline_seed_reference_data.sql"
rm -f "${BOOTSTRAP_DIR}/002_baseline_seed_reference_data.sql.bak"

echo "Rebuilding schema_migrations seed..."
{
  echo "-- 003_seed_schema_migrations.sql"
  echo "-- Marks historical migrations as applied for baseline-initialized databases."
  echo
  echo "INSERT INTO schema_migrations (filename, applied_at) VALUES"
  ls "${MIGRATIONS_DIR}"/*.sql | xargs -n1 basename | sort | awk 'BEGIN{first=1} {if(!first) printf(",\n"); first=0; printf("  (\047%s\047, NOW())", $0)} END{printf("\n")}'
  echo "ON CONFLICT (filename) DO NOTHING;"
} > "${BOOTSTRAP_DIR}/003_seed_schema_migrations.sql"

echo "Baseline bootstrap files refreshed in ${BOOTSTRAP_DIR}"

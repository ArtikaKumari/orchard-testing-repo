#!/usr/bin/env bash
set -euo pipefail

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "DATABASE_URL environment variable is required"
  exit 1
fi

cd "$(dirname "$0")/.."

for migration in migrations/*.sql; do
  echo "Applying ${migration}..."
  psql "$DATABASE_URL" -f "$migration"
done

echo "All migrations applied."


#!/usr/bin/env bash
# Wipe the self-hosted Convex database and start it fresh.
#
# Kept across the reset:
# - CONVEX_SELF_HOSTED_ADMIN_KEY in .env.local: the key is derived from
#   INSTANCE_NAME + INSTANCE_SECRET in docker/.env, which do not change.
# - Deployment env vars (`convex env`, e.g. Convex Auth JWT keys): they live in
#   the database, so they are saved before the wipe and restored after.
# - Ollama model weights (only the Convex and Postgres volumes are removed).
set -euo pipefail

cd "$(dirname "$0")/.."

compose=(docker compose -f docker/docker-compose.yml)
project=pentry-convex
env_backup="$(mktemp)"
trap 'rm -f "$env_backup"' EXIT

if "${compose[@]}" ps --status running --services 2>/dev/null | grep -qx backend; then
  echo "Saving Convex env vars..."
  bunx convex env list --include-values >"$env_backup" || true
fi

echo "Stopping containers..."
"${compose[@]}" down

echo "Removing database volumes..."
docker volume rm -f "${project}_convex-data" "${project}_postgres-data"

echo "Starting fresh database..."
"${compose[@]}" up -d --wait backend

if grep -q '=' "$env_backup"; then
  echo "Restoring Convex env vars..."
  bunx convex env set --force --from-file "$env_backup"
fi

echo "Pushing functions and schema..."
bunx convex dev --once

"${compose[@]}" up -d
echo "Done."

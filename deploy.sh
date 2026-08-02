#!/usr/bin/env bash
# Pull-and-restart deploy for the Machine Observatory (no CI/CD pipeline by
# design). Run on the box from the repo root:
#   ./deploy.sh
# The frontend is deployed separately to Cloudflare (see docs/deploy/hetzner.md).
set -euo pipefail

cd "$(dirname "$0")"
COMPOSE="docker compose -f docker-compose.prod.yml"

if [ ! -f .env ]; then
  echo "ERROR: .env missing — copy .env.prod.example to .env and fill it in." >&2
  exit 1
fi

echo "→ pulling latest"
git pull --ff-only

echo "→ building images"
$COMPOSE build

echo "→ (re)starting services"
$COMPOSE up -d --remove-orphans

echo "→ status"
$COMPOSE ps

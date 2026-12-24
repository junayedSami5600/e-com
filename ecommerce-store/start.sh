#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
[ -f .env ] && [ -d dist ] || { echo "Run first: bash install.sh"; exit 1; }
set -a; . ./.env; set +a
exec node server/index.js

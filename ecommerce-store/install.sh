#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
command -v node >/dev/null && [ "$(node -p 'process.versions.node.split(".")[0]')" -ge 18 ] || { echo "Install Node.js 18 or newer first."; exit 1; }
if [ ! -f .env ]; then
  rand() { node -p "require('crypto').randomBytes($1).toString('hex')"; }
  PASS=$(rand 6)
  umask 077
  printf 'PORT=3001\nADMIN_EMAIL=admin@example.com\nADMIN_PASSWORD=%s\nSESSION_SECRET=%s\nDATA_DIR=./data\n' "$PASS" "$(rand 32)" > .env
  echo "Admin login: admin@example.com / $PASS  (saved in .env)"
fi
npm ci
npm run build
echo "Installed. Now run: bash start.sh"

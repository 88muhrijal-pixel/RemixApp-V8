#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "[ERROR] Node.js belum terpasang."
  echo "Silakan pasang Node.js LTS (v20.19+ atau v22) dari https://nodejs.org/"
  exit 1
fi

exec node scripts/launch.mjs "$@"

#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "[ERROR] Node.js belum terpasang di Mac ini."
  echo "Silakan pasang Node.js LTS (v20.19+ atau v22) dari https://nodejs.org/ atau melalui Homebrew: brew install node"
  read -r -p "Tekan Enter untuk menutup..."
  exit 1
fi

node scripts/launch.mjs "$@" || {
  echo ""
  echo "[ERROR] Aplikasi berhenti dengan kesalahan."
  read -r -p "Tekan Enter untuk menutup..."
  exit 1
}

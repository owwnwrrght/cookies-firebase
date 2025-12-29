#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WEBSITE_DIST="${ROOT_DIR}/../cookies-website/dist"
PUBLIC_DIR="${ROOT_DIR}/firebase/public"

if [[ ! -d "${WEBSITE_DIST}" ]]; then
  echo "Missing website build at ${WEBSITE_DIST}."
  echo "Run: (cd ../cookies-website && npm run build)"
  exit 1
fi

if ! command -v rsync >/dev/null 2>&1; then
  echo "rsync is required to sync hosting assets."
  exit 1
fi

mkdir -p "${PUBLIC_DIR}"
rsync -a --delete "${WEBSITE_DIST}/" "${PUBLIC_DIR}/"

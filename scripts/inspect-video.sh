#!/usr/bin/env bash
# Inspect the original footage and regenerate the media manifest, contact
# sheet and key frames. The source file is never modified.
set -euo pipefail
cd "$(dirname "$0")/.."
node pipelines/inspect/inspect.mjs
echo
echo "Manifest : output/reports/media-manifest.json"
echo "Sheet    : output/reports/contact-sheet.jpg"
echo "Frames   : assets/generated/"

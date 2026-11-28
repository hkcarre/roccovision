#!/usr/bin/env bash
# Render the cinematic video end to end: subtitles, audio, site build, frame
# capture, encode, QA. Requires FFmpeg and a local Chrome.
set -euo pipefail
cd "$(dirname "$0")/.."

echo "==> Subtitles"
node pipelines/narration/subtitles.mjs

echo "==> Narration and score"
node pipelines/narration/synthesize.mjs

echo "==> Static site"
pnpm --filter @roccovision/web build

echo "==> Serving the export for capture"
npx serve apps/web/out -l 4321 --no-clipboard >/dev/null 2>&1 &
SERVER_PID=$!
trap 'kill "$SERVER_PID" 2>/dev/null || true' EXIT

until curl -sf http://localhost:4321 >/dev/null; do sleep 1; done

echo "==> Capturing frames"
node pipelines/render/capture.mjs --url=http://localhost:4321/render

echo "==> Encoding"
node pipelines/render/encode.mjs

echo "==> Validating"
node pipelines/validate/validate.mjs

echo
echo "Film: output/video/roccovision-vertical.mp4"

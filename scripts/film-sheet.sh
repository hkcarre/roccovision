#!/usr/bin/env bash
# Extract a contact sheet from a delivered film, for visual review.
#   scripts/film-sheet.sh output/video/roccovision-vertical.mp4 output/reports/film-sheet.png
set -euo pipefail
IN="${1:-output/video/roccovision-vertical.mp4}"
OUT="${2:-output/reports/film-sheet.png}"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

i=0
for t in 1 4 8 12 16 19 24 29 34 39 45 51; do
  ffmpeg -v error -ss "$t" -i "$IN" -frames:v 1 -q:v 3 "$TMP/$(printf '%02d' $i).jpg"
  i=$((i+1))
done

ARGS=()
FILTER=""
n=0
for f in "$TMP"/*.jpg; do
  ARGS+=(-i "$f")
  FILTER="${FILTER}[${n}:v]scale=200:-1[s${n}];"
  n=$((n+1))
done
REFS=""
for ((j=0;j<n;j++)); do REFS="${REFS}[s${j}]"; done
ffmpeg -v error -y "${ARGS[@]}" -filter_complex "${FILTER}${REFS}hstack=inputs=${n}" -frames:v 1 "$OUT"
echo "$OUT"

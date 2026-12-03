#!/usr/bin/env bash
# End-to-end demo: HTML slides become PNGs, PNGs become an MP4.
# Run from anywhere: bash examples/demo/demo.sh

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$REPO_ROOT"

OUT="out/demo"
SLIDES="$OUT/slides"

rm -rf "$OUT"
mkdir -p "$SLIDES"

for slide in 01 02 03; do
  node bin/render-asset.mjs "examples/demo/slide-$slide.html" "$SLIDES/$slide.png" \
    --width 1080 --height 1920
done

bash bin/render-video.sh --images "$SLIDES" --out "$OUT/reel.mp4" \
  --seconds 2 --size 1080x1920

echo
echo "Demo complete:"
echo "  slides: $SLIDES"
echo "  video:  $OUT/reel.mp4"

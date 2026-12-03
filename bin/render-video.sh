#!/usr/bin/env bash
# Build an MP4 from a folder of still images, optionally with audio and burned-in subtitles.
# No npm dependencies. Works with any agent or model that can run a shell command.

set -euo pipefail

usage() {
  cat <<'EOF'
render-video — images to MP4

Usage:
  render-video --images <dir> --out <file.mp4> [options]

Options:
  --seconds <n>   Seconds per image. Default 3.
  --size <WxH>    Output size. Default 1080x1920 (vertical).
  --fps <n>       Frame rate. Default 30.
  --audio <file>  Optional audio track. Video is cut to the shorter of the two.
  --srt <file>    Optional subtitle file, burned into the video.
  -h, --help      Show this help.

Example:
  render-video --images slides/ --out out/reel.mp4 --seconds 2.5 \
    --audio music.mp3 --srt captions.srt
EOF
}

fail() {
  echo "render-video: $*" >&2
  exit 1
}

IMAGES=""
OUT=""
SECONDS_PER_IMAGE="3"
SIZE="1080x1920"
FPS="30"
AUDIO=""
SRT=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --images) IMAGES="${2:-}"; shift 2 ;;
    --out) OUT="${2:-}"; shift 2 ;;
    --seconds) SECONDS_PER_IMAGE="${2:-}"; shift 2 ;;
    --size) SIZE="${2:-}"; shift 2 ;;
    --fps) FPS="${2:-}"; shift 2 ;;
    --audio) AUDIO="${2:-}"; shift 2 ;;
    --srt) SRT="${2:-}"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) fail "unknown option: $1" ;;
  esac
done

[[ -n "$IMAGES" ]] || fail "--images is required"
[[ -n "$OUT" ]] || fail "--out is required"
[[ -d "$IMAGES" ]] || fail "image folder not found: $IMAGES"
[[ "$SIZE" =~ ^[0-9]+x[0-9]+$ ]] || fail "--size must look like 1080x1920"
command -v ffmpeg >/dev/null 2>&1 || fail "ffmpeg not found. Install it first."
command -v ffprobe >/dev/null 2>&1 || fail "ffprobe not found. Install ffmpeg."

if [[ -n "$AUDIO" && ! -f "$AUDIO" ]]; then fail "audio not found: $AUDIO"; fi
if [[ -n "$SRT" && ! -f "$SRT" ]]; then fail "subtitle not found: $SRT"; fi

WIDTH="${SIZE%x*}"
HEIGHT="${SIZE#*x}"

FILES=()
while IFS= read -r file; do
  FILES+=("$file")
done < <(find "$IMAGES" -maxdepth 1 -type f \
  \( -iname '*.png' -o -iname '*.jpg' -o -iname '*.jpeg' \) | sort)

[[ ${#FILES[@]} -gt 0 ]] || fail "no png or jpg files in $IMAGES"

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

ABSOLUTE_FILES=()
for file in "${FILES[@]}"; do
  ABSOLUTE_FILES+=("$(cd "$(dirname "$file")" && pwd)/$(basename "$file")")
done

: > "$TMP_DIR/list.txt"
for absolute in "${ABSOLUTE_FILES[@]}"; do
  printf "file '%s'\nduration %s\n" "$absolute" "$SECONDS_PER_IMAGE" >> "$TMP_DIR/list.txt"
done

OUT_DIR="$(dirname "$OUT")"
mkdir -p "$OUT_DIR"
OUT_ABS="$(cd "$OUT_DIR" && pwd)/$(basename "$OUT")"

FILTER="scale=${WIDTH}:${HEIGHT}:force_original_aspect_ratio=decrease"
FILTER+=",pad=${WIDTH}:${HEIGHT}:(ow-iw)/2:(oh-ih)/2:color=black"
FILTER+=",setsar=1,fps=${FPS}"

if [[ -n "$SRT" ]]; then
  if ! ffmpeg -hide_banner -filters 2>/dev/null | grep -q ' subtitles '; then
    fail "this ffmpeg build has no 'subtitles' filter (libass is missing). Use per-slide text in the HTML, or install an ffmpeg build that includes libass."
  fi
  cp "$SRT" "$TMP_DIR/subs.srt"
  FILTER+=",subtitles=filename=subs.srt"
fi

ARGS=(-y -loglevel error -f concat -safe 0 -i list.txt)

if [[ -n "$AUDIO" ]]; then
  AUDIO_ABS="$(cd "$(dirname "$AUDIO")" && pwd)/$(basename "$AUDIO")"
  ARGS+=(-i "$AUDIO_ABS")
fi

ARGS+=(-vf "$FILTER" -c:v libx264 -preset medium -crf 20 -pix_fmt yuv420p -movflags +faststart)

if [[ -n "$AUDIO" ]]; then
  ARGS+=(-c:a aac -b:a 128k -shortest)
fi

ARGS+=("$OUT_ABS")

( cd "$TMP_DIR" && ffmpeg "${ARGS[@]}" )

[[ -f "$OUT_ABS" ]] || fail "ffmpeg did not write $OUT_ABS"

DURATION="$(ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1 "$OUT_ABS")"

EXPECTED="$(awk -v count="${#ABSOLUTE_FILES[@]}" -v seconds="$SECONDS_PER_IMAGE" \
  'BEGIN { printf "%.3f", count * seconds }')"

if [[ -n "$AUDIO" ]]; then
  AUDIO_DURATION="$(ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1 "$AUDIO")"
  EXPECTED="$(awk -v video="$EXPECTED" -v audio="$AUDIO_DURATION" \
    'BEGIN { printf "%.3f", (audio + 0 < video + 0) ? audio : video }')"
fi

if awk -v actual="$DURATION" -v expected="$EXPECTED" 'BEGIN {
  delta = actual - expected;
  if (delta < 0) delta = -delta;
  limit = expected * 0.1;
  if (limit < 0.5) limit = 0.5;
  exit !(delta > limit);
}'; then
  fail "video is ${DURATION}s, expected about ${EXPECTED}s. Check the image list and ffmpeg output."
fi

echo "rendered $OUT_ABS (${WIDTH}x${HEIGHT}, ${DURATION}s)"

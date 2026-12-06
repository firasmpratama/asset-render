# Changelog

## 0.2.2 — 2026-12-06

### Changed

- Separate limits: images 8 MB, video 50 MB, cover image 8 MB.

## 0.2.1 — 2026-12-06

### Fixed

- The 8 MB limit now applies to output as well as input. A larger output is rejected with a clear message and removed before it reaches the destination.

## 0.2.0 — 2026-12-06

### Added

- JPEG, WebP, and PDF output in `render-asset`. Format follows the extension, or `--format` in batch mode.
- `--data` replaces `{{key}}` placeholders from a JSON file.
- `--batch` renders every `.html` file in a folder.
- `--allow-network` opts in to external requests. Network is blocked by default.
- `--fit cover` crops instead of padding, for full-bleed video frames.
- `--cover` extracts a cover frame from the rendered video.
- Subtitle fallback: when ffmpeg has no libass, cues are rendered as transparent overlays.
- `--timeout` for Chrome and ffmpeg.
- 8 MB input limit for every input file.
- `package.json` with `asset-render` and `asset-render-video` bin entries.
- `CONTRIBUTING.md`, this changelog, and a CI badge.

### Changed

- Chrome runs with an isolated profile per invocation, so parallel runs do not collide.
- Videos are assembled with `concat` filters instead of the concat demuxer.
- README and Indonesian guide document the new options and limits.

### Fixed

- Single-image video produced 0.1 s instead of the requested duration.
- A non-image directory named like an image was treated as an input.
- A wrong output extension left a stray file behind.
- Failed duration checks left a broken video on disk.

## 0.1.0 — 2026-12-04

- First public version: HTML to PNG, images to MP4, demo, docs in English and Indonesian.

# Changelog

## 0.1.0 — 2026-12-06

First public release.

### Tools

- `render-asset`: HTML to PNG, JPEG, WebP, or PDF at an exact size.
- `render-video`: still images to H.264 MP4, with audio, subtitles, and cover frame.
- `--data` template placeholders and `--batch` rendering.
- `--fit contain` or `cover`.

### Limits and safety

- Images: 8 MB input and output.
- Video: 50 MB input and output.
- Cover image: 8 MB.
- Network blocked by default.
- Timeout and isolated Chrome profile per run.
- Staged outputs: a failed run leaves no partial file.

### Distribution

- Published to npm as `asset-render`.
- Run from GitHub without cloning: `npx github:firasmpratama/asset-render`.
- Demo, agent prompt, and documentation in English and Indonesian.
- CI on Ubuntu and Windows.

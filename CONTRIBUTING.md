# Contributing

Small, dependency-free tools. Keep them that way.

## Requirements

- Node.js 18 or newer
- Google Chrome or Chromium
- ffmpeg and ffprobe

## Run the checks before opening a pull request

```bash
node scripts/check-docs.mjs
node scripts/selftest.mjs
node examples/demo/demo.mjs
```

All three must pass. The selftest skips WebP when ffmpeg cannot encode it, and skips the
libass subtitle path when the local build has no `subtitles` filter. A skip is not a pass:
say which paths were skipped in the pull request.

## Rules

1. No new npm dependencies. If a feature needs one, explain why in an issue first.
2. Keep both CLIs working on macOS, Linux, and Windows. No bash-only code in `bin/`.
3. Every new behavior needs a case in `scripts/selftest.mjs`.
4. Every new option needs a row in both README files and in `docs/id/panduan.md`.
5. Test fixtures go under `out/`, which is ignored by Git.
6. Do not commit generated images or videos.

## Commit messages

Conventional Commits, English, imperative mood. Example:

```
feat: add webp output to render-asset
```

## Reporting a bug

Include the command, the expected result, the actual result, the operating system, and the
Node and ffmpeg versions.

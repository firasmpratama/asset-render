# Plan — language and documentation tooling

Status: **implemented**. Decisions 1 to 3 are decided. Decision 4 is resolved by this commit.

## Purpose

Decide the remaining technical choices before changing code. The repo has two render commands and a documentation set in two languages. The open questions are the runtime for the renderer and the language of the documentation check.

## Current state (uncommitted)

| Change | Status |
| --- | --- |
| Diagram and poster files split into `.en` and `.id` variants | done |
| Six images rendered: architecture, flow, preview, each EN and ID | done |
| References in `README.md`, `README.id.md`, `docs/id/panduan.md` updated | done |
| Old unnamed PNGs deleted | done |
| Accent color set to amber family | done |
| `render-video.sh` ported to `render-video.mjs` | done |
| Demo ported to Node | done |
| CI matrix for Ubuntu and Windows | done, not pushed |
| Documentation check script | done |
| CLI selftest with edge cases | done |
| Commit | not made |

Run `git status` to inspect before deciding.

## Decision 1 — runtime for both render commands (Windows in scope)

Windows is a target. That removes bash from both commands, not just `render-asset`.
The old `render-video.sh` used `find`, `mktemp`, and `awk`, which are not available in a native
Windows shell.

| Option | What the user installs | Strength | Weakness |
| --- | --- | --- | --- |
| Node.js | Node 18+ | one runtime for both commands; `render-asset` is already Node and tested; native Windows support | one runtime to install |
| Go | nothing, one binary per OS | best install experience: download `.exe`, no runtime | full rewrite of both commands; needs a build and release pipeline |
| Python | Python 3 | cross-platform | one runtime; weaker story for distributing a CLI on Windows |
| PHP | PHP 8+ | familiar to this team | worst install story for public Windows users |
| Bash | WSL or Git Bash | zero runtime on macOS and Linux | not native on Windows; eliminated by this decision |

Recommendation: **Node.js**.

- `render-asset` is already Node and verified. Porting the old bash script to Node gives one
  runtime and one language.
- Windows is supported natively, no WSL.
- The README already lists Node 18+ as a requirement, so the public contract does not change.
- Go would be nicer for end users, but it means rewriting both tools and maintaining release
  binaries for three platforms before the tool has any users.

If you choose Go, say so before implementation; it changes this plan significantly.

## Decision 2 — runtime for the docs check script

Follow Decision 1 for consistency. If Node wins, the check script is Node. One runtime for
everything keeps the install instructions short.

What it must check:

1. Every image and local link in `README.md`, `README.id.md`, and `docs/id/panduan.md` points to a file that exists.
2. Every English document references English assets, and every Indonesian document references Indonesian assets.
3. Every diagram PNG has a matching HTML source.

## Decision 3 — accent color (decided)

Designer proposed teal `#007F8B`. Marketing proposed amber `#E0A33E`. Measured WCAG contrast:

| Pair | Ratio | Use |
| --- | --- | --- |
| Amber `#E0A33E` on `#F7F6F2` | 2.05 | fails, not used |
| Amber `#9A5B00` on `#F7F6F2` | 5.02 | passes for small text |
| Amber `#E0A33E` on `#0F1B2D` | 7.80 | passes for small text |
| Teal `#007F8B` on `#F7F6F2` | 4.40 | just below the 4.5 small-text threshold |

Decision: one hue family, two tones.

- Light surfaces: `#9A5B00`
- Dark surfaces: `#E0A33E`
- Logo switches accent by `prefers-color-scheme`

Reason: keeps the amber that stands out against GitHub's blue-gray, meets AA for small text on both themes, and keeps the designer's light/dark approach.

## Blocker — CI

CI on commit `497f3ab` failed.

| Field | Value |
| --- | --- |
| Job | `demo` |
| Step | Run the end-to-end demo |
| Error | `render-video: ffmpeg not found. Install it first.` |
| Cause | The Ubuntu runner image does not provide `ffmpeg` in `PATH` |
| Fix | Add `sudo apt-get update && sudo apt-get install -y ffmpeg` before the demo step |
| Status | Written in the workflow, not pushed |

Chrome worked on the runner, so `CHROME_NO_SANDBOX=1` is correct.

## Decision 4 — the uncommitted rename

Two options:

1. Commit the rename and language split as one commit, then handle decisions 1 and 2 separately.
2. Revert everything, decide first, then redo in one pass.

Recommendation: option 1. The rename is coherent and verified on its own; the language question is a separate change.

## Verification before saying done

1. The docs check script passes.
2. `node examples/demo/demo.mjs` produces three PNGs and one MP4.
3. CI run is green, not queued.
4. `git status` is clean.
5. No document references an asset that does not exist.

## Out of scope

- New features for the render tools.
- The launch post.
- Repo avatar.

## Approval

- [x] Decision 1: runtime Node.js
- [x] Decision 2: runtime Node.js
- [x] Decision 3: accent color
- [x] Decision 4: commit
- [x] Plan approved, implementation may start

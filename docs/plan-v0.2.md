# Plan — v0.2 reliability and gaps

Status: **approved by Firas in chat**. Owner for every task: **lead**.

## Tujuan

Close the risks and gaps listed in the review: process hangs, profile isolation, input
limits, network access, output formats, fit mode, template data, batch rendering, cover
frame, PDF, packaging, release, CI badge, and contribution docs.

Hard limit from Firas: images are capped at **8 MB**, video at **50 MB**.

## Di luar cakupan

- AI video generation.
- A visual editor like Canva.
- A subtitle timing editor.

## Keputusan

| # | Keputusan | Pilihan | Keputusan | Status |
| --- | --- | --- | --- | --- |
| 1 | Size cap | 8 MB / 50 MB | images 8 MB, video 50 MB, cover 8 MB | decided |
| 2 | Network default | allow or deny | deny, opt in with `--allow-network` | decided |
| 3 | Owner | lead or agent | lead | decided |
| 4 | WebP support | require encoder or fail clearly | fail clearly when the encoder is missing | decided |

## Pekerjaan dan pemilik

| # | Pekerjaan | Pemilik | Verifikasi |
| --- | --- | --- | --- |
| 1 | Process timeout for Chrome and ffmpeg | lead | selftest with a slow fake Chrome exits with a timeout error |
| 2 | Isolated Chrome profile per run | lead | two renders in parallel both succeed |
| 3 | 8 MB input limit | lead | a 9 MB input is rejected |
| 4 | Offline by default | lead | external image is not fetched; `--allow-network` opt-in |
| 5 | JPEG output | lead | selftest produces a valid JPEG |
| 6 | WebP output | lead | produced when the encoder exists, clear error otherwise |
| 7 | PDF output | lead | PDF file with a non-zero size |
| 8 | `--fit cover` for video | lead | output dimensions match and content fills the frame |
| 9 | `--data` template variables | lead | placeholder replaced in the rendered image |
| 10 | `--batch` directory rendering | lead | two HTML files produce two images |
| 11 | `--cover` frame extraction | lead | JPEG frame exists and opens |
| 12 | Subtitle fallback without libass | lead | `--srt` succeeds on this machine |
| 13 | `package.json` and bin entries | lead | `node bin/render-asset.mjs --help` works from a clean shell |
| 14 | CHANGELOG, CONTRIBUTING, CI badge | lead | docs check passes, badge resolves |
| 15 | Release `v0.2.0` | lead | `gh release view v0.2.0` returns the release |

## Risiko

- WebP may be untestable on this machine. The test skips, the feature still ships with a
  clear error.
- Subtitle fallback renders one transparent PNG per cue, so a long subtitle file is slower
  than libass. Document the cost.
- Offline by default can break HTML that loads remote fonts. Document `--allow-network`.

## Persetujuan

- [x] Keputusan yang memblokir sudah dijawab
- [x] Setiap pekerjaan punya pemilik
- [x] Setiap pekerjaan punya cara verifikasi
- [x] Rencana disetujui, implementasi boleh mulai

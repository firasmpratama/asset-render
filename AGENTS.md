# Agent instructions — asset-render

This repository provides two commands that produce real asset files. Any agent or model can use them. They are not tied to one editor or one framework.

## Commands

```bash
node bin/render-asset.mjs <input.html> <output> [--width N] [--height N] [--scale N]
node bin/render-asset.mjs <input.html> <output> --data data.json
node bin/render-asset.mjs --batch <dir> --out-dir <dir> --format png|jpg|webp|pdf
node bin/render-video.mjs --images <dir> --out <file.mp4> [--seconds N] [--size WxH] [--fit contain|cover] [--audio file] [--srt file] [--cover file]
```

Output format for `render-asset` comes from the extension: `.png`, `.jpg`, `.webp`, `.pdf`.

## Rules

1. **Never ask the image generator to render text.** Generate the background image only, then place the text in HTML. Image models misspell words.
2. **Create the HTML before calling `render-asset`.** The tool does not design anything. It renders what you provide.
3. **Match the output size to the placement.** Story and Reels are 1080x1920. Feed posts are 1080x1080. Do not render at one size and crop later.
4. **Keep text inside the safe area.** Leave at least 5 percent margin on every side.
5. **Check the text at final size.** A headline that looks fine at 1080px may be unreadable at 300px.
6. **Do not claim a file exists unless the command printed `rendered`.** Verify with the output path.
7. **Audio and subtitles are inputs, not outputs.** This tool cannot create music, voice-over, or narration.
8. **Video is assembled from stills.** It cannot film, and it cannot edit real footage intelligently.
9. **Every input file must be at most 8 MB.** The command rejects larger files.
10. **Network is blocked by default.** Pass `--allow-network` only when the HTML needs remote fonts or images, and only for HTML you trust.
11. **WebP needs an ffmpeg build with libwebp.** If the command fails on WebP, use PNG or JPEG.

## Failure handling

| Symptom | Cause | Fix |
| --- | --- | --- |
| `Chrome not found` | Chrome not installed or in a non-standard path | Set `CHROME_BIN` or pass `--chrome` |
| `Chrome timed out` | Page needs more time, or a script hangs | Increase `--timeout` |
| Output is blank | HTML has no background or content at the viewport size | Check `width` and `height` in CSS |
| Fonts look wrong | The font is not installed, or network is blocked | Use a system font, embed the font, or pass `--allow-network` |
| `ffmpeg not found` | ffmpeg missing | Install ffmpeg |
| `cannot encode WebP` | ffmpeg lacks libwebp | Use PNG or JPEG |
| `input is X MB` | File above 8 MB | Compress or resize the input |
| Video is one frame | Only one image, or all durations are zero | Check `--seconds` and the image folder |

## Output contract per asset

Report, in this order:

1. Output path.
2. Pixel size or duration.
3. The copy used, verbatim.
4. What still needs a human: brand files, legal review, or approval.

## Scope

- Static images: posters, banners, ad creatives, thumbnails, deck visuals.
- Documents: single-page PDF from HTML.
- Video: slideshows, text-driven promos, subtitled clips, social media loops.
- Not in scope: product interface design, copywriting strategy, filmed footage, AI video generation.

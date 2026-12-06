# Copy-paste prompt for any agent

Give this block to any model that can write files and run shell commands. Replace the placeholder. No tool-specific syntax is used.

---

You have a local CLI called `asset-render`. Use it to produce the final asset files.

Repository path: `<PATH_TO_ASSET_RENDER>`

## Task

Produce: `<WHAT_YOU_NEED>`

## Commands

```bash
# Image or PDF. Format follows the extension: .png .jpg .webp .pdf
node <PATH_TO_ASSET_RENDER>/bin/render-asset.mjs <input.html> <output> \
  --width <W> --height <H>

# Fill {{key}} placeholders from a JSON object
node <PATH_TO_ASSET_RENDER>/bin/render-asset.mjs <input.html> <output> --data data.json

# Render every .html in a folder
node <PATH_TO_ASSET_RENDER>/bin/render-asset.mjs --batch <dir> --out-dir <dir> --format png

# Video from still images
node <PATH_TO_ASSET_RENDER>/bin/render-video.mjs \
  --images <dir> --out <file.mp4> --seconds <N> --size <WxH> \
  --fit contain|cover --audio music.mp3 --srt captions.srt --cover cover.jpg
```

## Rules

1. Write the HTML first. The tool renders; it does not design.
2. Put every word in the HTML. Never ask an image model to draw text.
3. Match the HTML size to the output size. Do not crop later.
4. Keep text at least 5 percent away from every edge.
5. Sort video slides by filename: `01.png`, `02.png`, `03.png`.
6. Check the printed line. Success looks like `rendered <path> (<size>)`.
7. If the command failed, do not claim the file exists.
8. Audio and subtitles are inputs. You cannot generate music, voice-over, or narration.
9. Every input file must be at most 8 MB.
10. Network is blocked by default. Pass `--allow-network` only for trusted HTML that needs remote assets.
11. Use `--fit cover` for full-bleed social video. Use `contain` when nothing may be cropped.

## Report back

1. Output path.
2. Pixel size or duration.
3. The exact text used in the asset.
4. Anything a human still has to approve.

---

## Why a prompt and not a plugin

The tool is two shell commands. Any agent that can run commands can use it: this does not depend on OpenAI, Anthropic, OpenCode, Claude Code, or any other client. A plugin would tie the tool to one client and add a dependency that has to be maintained.

If the agent cannot run shell commands, it cannot use this tool. That is the only requirement.

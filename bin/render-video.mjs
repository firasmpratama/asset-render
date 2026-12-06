#!/usr/bin/env node
// Build an MP4 from a folder of still images, optionally with audio and subtitles.
// Cross-platform. Requires ffmpeg and ffprobe on PATH.

import { execFileSync } from "node:child_process";
import {
  closeSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
const MAX_COVER_BYTES = 8 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 600_000;
const HERE = dirname(fileURLToPath(import.meta.url));

const HELP = `render-video — images to MP4

Usage:
  render-video --images <dir> --out <file.mp4> [options]

Options:
  --seconds <n>     Seconds per image. Default 3.
  --size <WxH>      Output size. Default 1080x1920. Must be even numbers.
  --fps <n>         Frame rate. Default 30.
  --fit <mode>      contain (pad) or cover (crop). Default contain.
  --audio <file>    Optional audio track. Cut to the shorter of the two.
  --srt <file>      Subtitle file. Burned in with libass, or overlaid when libass is missing.
  --cover <file>    Extract a cover frame as .jpg or .png.
  --timeout <ms>    ffmpeg timeout. Default 600000.
  -h, --help        Show this help.

Limits:
  Video inputs and the video output must be at most 50 MB. The cover image must be at most 8 MB.

Example:
  render-video --images slides/ --out out/reel.mp4 --seconds 2.5 --fit cover
`;

class CliError extends Error {}

function fail(message) {
  throw new CliError(message);
}

function runLogged(command, args, { cwd, timeout, logPath }) {
  const fd = openSync(logPath, "w");
  try {
    execFileSync(command, args, { cwd, stdio: ["ignore", "ignore", fd], timeout });
    return { ok: true, detail: "" };
  } catch (error) {
    let detail = "";
    try {
      detail = readFileSync(logPath, "utf8").trim();
    } catch {
      detail = "";
    }
    return { ok: false, error, detail };
  } finally {
    closeSync(fd);
  }
}

function usage(code) {
  const stream = code === 0 ? console.log : console.error;
  stream(HELP);
  process.exit(code);
}

function parseArgs(argv) {
  const options = {
    images: null,
    out: null,
    seconds: 3,
    size: "1080x1920",
    fps: 30,
    fit: "contain",
    audio: null,
    srt: null,
    cover: null,
    timeout: DEFAULT_TIMEOUT_MS,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") usage(0);

    const keys = {
      "--images": "images",
      "--out": "out",
      "--seconds": "seconds",
      "--size": "size",
      "--fps": "fps",
      "--fit": "fit",
      "--audio": "audio",
      "--srt": "srt",
      "--cover": "cover",
      "--timeout": "timeout",
    };

    const key = keys[arg];
    if (!key) fail(`unknown option: ${arg}`);
    const value = argv[i + 1];
    if (value === undefined) fail(`missing value for ${arg}`);

    options[key] = ["seconds", "fps", "timeout"].includes(key) ? Number(value) : value;
    i += 1;
  }

  if (!options.images) fail("--images is required");
  if (!options.out) fail("--out is required");
  if (!Number.isFinite(options.seconds) || options.seconds <= 0) fail("invalid --seconds");
  if (!Number.isFinite(options.fps) || options.fps <= 0) fail("invalid --fps");
  if (!Number.isFinite(options.timeout) || options.timeout <= 0) fail("invalid --timeout");
  if (!["contain", "cover"].includes(options.fit)) fail("--fit must be contain or cover");

  const size = /^(\d+)x(\d+)$/.exec(options.size);
  if (!size) fail("--size must look like 1080x1920");

  const width = Number(size[1]);
  const height = Number(size[2]);

  if (width <= 0 || height <= 0) fail("--size must be positive");
  if (width % 2 !== 0 || height % 2 !== 0) {
    fail("--size must use even numbers, because H.264 with yuv420p requires it");
  }

  options.width = width;
  options.height = height;

  return options;
}

function checkSize(file) {
  const stats = statSync(file);
  if (stats.size > MAX_VIDEO_BYTES) {
    const megabytes = (stats.size / 1024 / 1024).toFixed(1);
    fail(`input is ${megabytes} MB, above the 50 MB limit: ${file}`);
  }
}

function requireTool(name) {
  try {
    execFileSync(name, ["-version"], { stdio: "ignore" });
  } catch {
    fail(`${name} not found. Install ffmpeg and make sure it is on PATH.`);
  }
}

function listImages(folder) {
  const allowed = new Set([".png", ".jpg", ".jpeg"]);
  const files = readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isFile() && allowed.has(extname(entry.name).toLowerCase()))
    .map((entry) => entry.name)
    .sort();

  if (files.length === 0) fail(`no png or jpg files in ${folder}`);

  const paths = files.map((name) => resolve(folder, name));
  for (const path of paths) {
    if (/[\r\n]/.test(path)) fail(`paths may not contain line breaks: ${JSON.stringify(path)}`);
    checkSize(path);
  }

  return paths;
}

function probeDuration(file) {
  const output = execFileSync("ffprobe", [
    "-v", "error",
    "-show_entries", "format=duration",
    "-of", "default=nw=1:nk=1",
    file,
  ]);

  const duration = Number(String(output).trim());
  if (!Number.isFinite(duration)) fail(`could not read the duration of ${file}`);
  return duration;
}

function hasSubtitlesFilter() {
  try {
    const output = execFileSync("ffmpeg", ["-hide_banner", "-filters"], {
      stdio: ["ignore", "pipe", "ignore"],
    });
    return /\ssubtitles\s/.test(String(output));
  } catch {
    return false;
  }
}

function toSeconds(stamp) {
  const match = /^(\d+):(\d{2}):(\d{2})[,.](\d{3})$/.exec(stamp.trim());
  if (!match) return null;
  const [, h, m, s, ms] = match;
  return Number(h) * 3600 + Number(m) * 60 + Number(s) + Number(ms) / 1000;
}

function parseSrt(file) {
  const content = readFileSync(file, "utf8").replace(/^\uFEFF/, "");
  const blocks = content.split(/\r?\n\r?\n/);
  const cues = [];

  for (const block of blocks) {
    const lines = block.split(/\r?\n/).filter((line) => line.trim() !== "");
    if (lines.length < 2) continue;

    const timeLine = lines.find((line) => line.includes("-->"));
    if (!timeLine) continue;

    const [startRaw, endRaw] = timeLine.split("-->");
    const start = toSeconds(startRaw);
    const end = toSeconds((endRaw ?? "").trim().split(/\s+/)[0]);
    if (start === null || end === null || end <= start) continue;

    const text = lines.slice(lines.indexOf(timeLine) + 1).join("\n");
    if (!text.trim()) continue;

    cues.push({ start, end, text });
  }

  return cues;
}

function escapeHtml(text) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\n/g, "<br>");
}

function renderCues(cues, options, workDir) {
  const paths = [];
  const font = Math.max(24, Math.round(options.width * 0.045));

  for (let index = 0; index < cues.length; index += 1) {
    const cue = cues[index];
    const html = `<!doctype html><html><head><meta charset="utf-8"><style>
      html, body { margin: 0; width: ${options.width}px; height: ${options.height}px; background: transparent; }
      .cap {
        position: absolute; left: 8%; right: 8%; bottom: 10%;
        font-family: -apple-system, "Helvetica Neue", Arial, sans-serif;
        font-size: ${font}px; line-height: 1.25; font-weight: 700;
        color: #fff; text-align: center;
        text-shadow: 0 2px 8px rgba(0,0,0,.95), 0 0 3px rgba(0,0,0,.95);
      }
    </style></head><body><div class="cap">${escapeHtml(cue.text)}</div></body></html>`;

    const htmlPath = join(workDir, `cue-${index}.html`);
    const pngPath = join(workDir, `cue-${index}.png`);
    writeFileSync(htmlPath, html);

    try {
      execFileSync(
        process.execPath,
        [
          join(HERE, "render-asset.mjs"),
          htmlPath,
          pngPath,
          "--width", String(options.width),
          "--height", String(options.height),
          "--transparent",
          "--timeout", String(options.timeout),
        ],
        { stdio: ["ignore", "ignore", "pipe"] },
      );
    } catch (error) {
      const detail = error.stderr ? String(error.stderr).trim() : error.message;
      fail(`failed to render subtitle cue ${index + 1}:\n${detail}`);
    }

    paths.push({ path: pngPath, start: cue.start, end: cue.end });
  }

  return paths;
}

function baseFilter(options) {
  const { width, height, fps, fit } = options;

  if (fit === "cover") {
    return (
      `scale=${width}:${height}:force_original_aspect_ratio=increase,` +
      `crop=${width}:${height},setsar=1,fps=${fps}`
    );
  }

  return (
    `scale=${width}:${height}:force_original_aspect_ratio=decrease,` +
    `pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=black,` +
    `setsar=1,fps=${fps}`
  );
}

function buildArgs(options, images, cues, useLibass) {
  const { seconds, audio, srt } = options;
  const filterBase = baseFilter(options);

  const args = ["-y", "-loglevel", "error"];

  for (const image of images) {
    args.push("-loop", "1", "-t", String(seconds), "-i", image);
  }

  if (audio) args.push("-i", resolve(audio));

  const cueInputStart = images.length + (audio ? 1 : 0);
  if (cues.length > 0) {
    for (const cue of cues) args.push("-i", cue.path);
  }

  const chains = images.map((_, index) => `[${index}:v]${filterBase}[v${index}]`);
  let filter;

  if (images.length === 1) {
    filter = `[0:v]${filterBase}[vbase]`;
  } else {
    const inputs = images.map((_, index) => `[v${index}]`).join("");
    filter =
      `${chains.join(";")};` +
      `${inputs}concat=n=${images.length}:v=1:a=0[vbase]`;
  }

  if (useLibass && srt) {
    filter += `;[vbase]subtitles=filename=subs.srt[vout]`;
  } else if (cues.length > 0) {
    let current = "vbase";
    cues.forEach((cue, index) => {
      const next = `vover${index}`;
      filter +=
        `;[${current}][${cueInputStart + index}:v]` +
        `overlay=0:0:enable='between(t,${cue.start},${cue.end})'[${next}]`;
      current = next;
    });
    filter += `;[${current}]null[vout]`;
  } else {
    filter += `;[vbase]null[vout]`;
  }

  args.push("-filter_complex", filter, "-map", "[vout]");

  if (audio) {
    args.push("-map", `${images.length}:a`, "-c:a", "aac", "-b:a", "128k", "-shortest");
  }

  args.push("-c:v", "libx264", "-preset", "medium", "-crf", "20");
  args.push("-pix_fmt", "yuv420p", "-movflags", "+faststart");

  return args;
}

function extractCover(videoPath, coverPath, timeout) {
  const format = extname(coverPath).toLowerCase();
  if (![".jpg", ".jpeg", ".png"].includes(format)) {
    fail("--cover must end in .jpg or .png");
  }

  mkdirSync(dirname(coverPath), { recursive: true });

  const staged = join(
    dirname(coverPath),
    `.render-video-cover-${process.pid}-${Date.now()}${format === ".png" ? ".png" : ".jpg"}`,
  );
  const logPath = join(dirname(coverPath), `.render-video-cover-${process.pid}.log`);

  try {
    const args = ["-y", "-loglevel", "error", "-i", videoPath, "-frames:v", "1"];
    if (format !== ".png") args.push("-q:v", "2");
    args.push(staged);

    const result = runLogged("ffmpeg", args, { timeout, logPath });
    if (!result.ok) {
      fail(`failed to extract the cover frame:\n${result.detail || result.error.message}`);
    }

    if (!existsSync(staged)) fail(`ffmpeg did not write the cover frame: ${coverPath}`);

    const coverSize = statSync(staged).size;
    if (coverSize > MAX_COVER_BYTES) {
      const megabytes = (coverSize / 1024 / 1024).toFixed(1);
      fail(
        `cover is ${megabytes} MB, above the 8 MB limit. ` +
          "Use a smaller --size or a lower quality. Nothing was written.",
      );
    }

    renameSync(staged, coverPath);
    console.log(`cover  ${coverPath}`);
  } finally {
    rmSync(staged, { force: true });
    rmSync(logPath, { force: true });
  }
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  requireTool("ffmpeg");
  requireTool("ffprobe");

  const imagesFolder = resolve(options.images);
  if (!existsSync(imagesFolder)) fail(`image folder not found: ${imagesFolder}`);

  if (options.audio) {
    const path = resolve(options.audio);
    if (!existsSync(path)) fail(`audio not found: ${options.audio}`);
    checkSize(path);
  }

  if (options.srt) {
    const path = resolve(options.srt);
    if (!existsSync(path)) fail(`subtitle not found: ${options.srt}`);
    checkSize(path);
  }

  const images = listImages(imagesFolder);
  const outPath = resolve(options.out);
  mkdirSync(dirname(outPath), { recursive: true });

  const stagedOut = join(
    dirname(outPath),
    `.render-video-${process.pid}-${Date.now()}${extname(outPath) || ".mp4"}`,
  );

  const useLibass = options.srt ? hasSubtitlesFilter() : false;
  let cues = [];

  if (options.srt && !useLibass) {
    cues = parseSrt(resolve(options.srt));
    if (cues.length === 0) fail("subtitle file has no readable cues");
  }

  const tempDir = mkdtempSync(join(tmpdir(), "render-video-"));

  try {
    let cueImages = [];
    if (cues.length > 0) cueImages = renderCues(cues, { ...options, timeout: options.timeout }, tempDir);

    if (useLibass) copyFileSync(resolve(options.srt), join(tempDir, "subs.srt"));

    const args = buildArgs(options, images, cueImages, useLibass);
    args.push(stagedOut);

    const result = runLogged("ffmpeg", args, {
      cwd: tempDir,
      timeout: options.timeout,
      logPath: join(tempDir, "ffmpeg.log"),
    });

    if (!result.ok) {
      if (result.error.signal === "SIGTERM" || result.error.code === "ETIMEDOUT") {
        fail(`ffmpeg timed out after ${options.timeout} ms. Increase --timeout.`);
      }
      fail(`ffmpeg failed:\n${result.detail || result.error.message}`);
    }

    if (!existsSync(stagedOut)) fail(`ffmpeg did not write ${outPath}`);

    const actual = probeDuration(stagedOut);
    let expected = images.length * options.seconds;

    if (options.audio) {
      const audioDuration = probeDuration(resolve(options.audio));
      expected = Math.min(expected, audioDuration);
    }

    const delta = Math.abs(actual - expected);
    const limit = Math.max(2 / options.fps, expected * 0.05);

    if (delta > limit) {
      fail(
        `video is ${actual.toFixed(3)}s, expected about ${expected.toFixed(3)}s. ` +
          "Check the image list and ffmpeg output.",
      );
    }

    const outputSize = statSync(stagedOut).size;
    if (outputSize > MAX_VIDEO_BYTES) {
      const megabytes = (outputSize / 1024 / 1024).toFixed(1);
      fail(
        `output is ${megabytes} MB, above the 50 MB limit. ` +
          "Shorten the video or lower --size. Nothing was written.",
      );
    }

    renameSync(stagedOut, outPath);

    console.log(
      `rendered ${outPath} (${options.width}x${options.height}, ${actual.toFixed(3)}s)`,
    );

    if (options.cover) {
      extractCover(outPath, resolve(options.cover), options.timeout);
    }
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
    rmSync(stagedOut, { force: true });
  }
}

try {
  main();
} catch (error) {
  if (error instanceof CliError) {
    console.error(`render-video: ${error.message}`);
    process.exit(1);
  }
  throw error;
}

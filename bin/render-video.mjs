#!/usr/bin/env node
// Build an MP4 from a folder of still images, optionally with audio and burned-in subtitles.
// Cross-platform: uses Node's own fs, os, and child_process. Requires ffmpeg and ffprobe on PATH.

import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, extname, join, resolve } from "node:path";

const HELP = `render-video — images to MP4

Usage:
  render-video --images <dir> --out <file.mp4> [options]

Options:
  --seconds <n>   Seconds per image. Default 3.
  --size <WxH>    Output size. Default 1080x1920. Must be even numbers.
  --fps <n>       Frame rate. Default 30.
  --audio <file>  Optional audio track. Video is cut to the shorter of the two.
  --srt <file>    Optional subtitle file, burned in. Requires ffmpeg with libass.
  -h, --help      Show this help.

Example:
  render-video --images slides/ --out out/reel.mp4 --seconds 2.5 --audio music.mp3
`;

class CliError extends Error {}

function fail(message) {
  throw new CliError(message);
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
    audio: null,
    srt: null,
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
      "--audio": "audio",
      "--srt": "srt",
    };

    const key = keys[arg];
    if (!key) fail(`unknown option: ${arg}`);
    const value = argv[i + 1];
    if (value === undefined) fail(`missing value for ${arg}`);

    options[key] = ["seconds", "fps"].includes(key) ? Number(value) : value;
    i += 1;
  }

  if (!options.images) fail("--images is required");
  if (!options.out) fail("--out is required");
  if (!Number.isFinite(options.seconds) || options.seconds <= 0) fail("invalid --seconds");
  if (!Number.isFinite(options.fps) || options.fps <= 0) fail("invalid --fps");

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
  return files.map((name) => resolve(folder, name));
}

function assertSafePath(file) {
  if (/[\r\n]/.test(file)) {
    fail(`paths may not contain line breaks: ${JSON.stringify(file)}`);
  }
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

function buildArgs(options, images) {
  const { width, height, fps, seconds, audio, srt } = options;

  const base =
    `scale=${width}:${height}:force_original_aspect_ratio=decrease,` +
    `pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=black,` +
    `setsar=1,fps=${fps}`;

  const args = ["-y", "-loglevel", "error"];

  for (const image of images) {
    args.push("-loop", "1", "-t", String(seconds), "-i", image);
  }

  if (audio) args.push("-i", resolve(audio));

  const subtitles = srt ? ",subtitles=filename=subs.srt" : "";
  let filter;

  if (images.length === 1) {
    filter = `[0:v]${base}${subtitles}[vout]`;
  } else {
    const chains = images.map((_, index) => `[${index}:v]${base}[v${index}]`);
    const inputs = images.map((_, index) => `[v${index}]`).join("");
    const concat = `${inputs}concat=n=${images.length}:v=1:a=0[vcat]`;
    filter = `${chains.join(";")};${concat}`;
    filter += srt ? `;[vcat]subtitles=filename=subs.srt[vout]` : `;[vcat]null[vout]`;
  }

  args.push("-filter_complex", filter, "-map", "[vout]");

  if (audio) {
    args.push("-map", `${images.length}:a`, "-c:a", "aac", "-b:a", "128k", "-shortest");
  }

  args.push("-c:v", "libx264", "-preset", "medium", "-crf", "20");
  args.push("-pix_fmt", "yuv420p", "-movflags", "+faststart");

  return args;
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  requireTool("ffmpeg");
  requireTool("ffprobe");

  const imagesFolder = resolve(options.images);
  if (!existsSync(imagesFolder)) fail(`image folder not found: ${imagesFolder}`);

  if (options.audio && !existsSync(resolve(options.audio))) {
    fail(`audio not found: ${options.audio}`);
  }
  if (options.srt && !existsSync(resolve(options.srt))) {
    fail(`subtitle not found: ${options.srt}`);
  }

  if (options.srt && !hasSubtitlesFilter()) {
    fail(
      "this ffmpeg build has no 'subtitles' filter (libass is missing). " +
        "Use per-slide text in the HTML, or install an ffmpeg build that includes libass.",
    );
  }

  const images = listImages(imagesFolder);
  for (const image of images) assertSafePath(image);

  const outPath = resolve(options.out);
  assertSafePath(outPath);
  mkdirSync(dirname(outPath), { recursive: true });

  const tempDir = mkdtempSync(join(tmpdir(), "render-video-"));

  try {
    if (options.srt) copyFileSync(resolve(options.srt), join(tempDir, "subs.srt"));

    const args = buildArgs(options, images);
    args.push(outPath);

    try {
      execFileSync("ffmpeg", args, { cwd: tempDir, stdio: ["ignore", "ignore", "pipe"] });
    } catch (error) {
      const detail = error.stderr ? String(error.stderr).trim() : error.message;
      fail(`ffmpeg failed:\n${detail}`);
    }

    if (!existsSync(outPath)) fail(`ffmpeg did not write ${outPath}`);

    const actual = probeDuration(outPath);
    let expected = images.length * options.seconds;

    if (options.audio) {
      const audioDuration = probeDuration(resolve(options.audio));
      expected = Math.min(expected, audioDuration);
    }

    const delta = Math.abs(actual - expected);
    const limit = Math.max(2 / options.fps, expected * 0.05);

    if (delta > limit) {
      rmSync(outPath, { force: true });
      fail(
        `video is ${actual.toFixed(3)}s, expected about ${expected.toFixed(3)}s. ` +
          "Check the image list and ffmpeg output.",
      );
    }

    console.log(
      `rendered ${outPath} (${options.width}x${options.height}, ${actual.toFixed(3)}s)`,
    );
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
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

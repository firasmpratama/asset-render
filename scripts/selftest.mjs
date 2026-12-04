#!/usr/bin/env node
// Regression checks for the two CLIs. Runs offline, uses only local Chrome and ffmpeg.
// Exit code 0 means every case behaved as expected.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync, copyFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const workDir = join(repoRoot, "out", "selftest");

rmSync(workDir, { recursive: true, force: true });
mkdirSync(workDir, { recursive: true });

const failures = [];

function run(command, args, options = {}) {
  try {
    const output = execFileSync(command, args, {
      cwd: repoRoot,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      ...options,
    });
    return { code: 0, output: String(output), error: "" };
  } catch (error) {
    return {
      code: typeof error.status === "number" ? error.status : 1,
      output: String(error.stdout ?? ""),
      error: String(error.stderr ?? ""),
    };
  }
}

function check(name, condition, detail) {
  if (condition) {
    console.log(`ok   ${name}`);
  } else {
    console.log(`FAIL ${name}: ${detail}`);
    failures.push(name);
  }
}

function probeDuration(file) {
  const result = run("ffprobe", [
    "-v", "error",
    "-show_entries", "format=duration",
    "-of", "default=nw=1:nk=1",
    file,
  ]);
  return Number(result.output.trim());
}

function renderSlides(html, count) {
  const folder = join(workDir, "slides");
  mkdirSync(folder, { recursive: true });

  for (let i = 0; i < count; i += 1) {
    const out = join(folder, `${String(i + 1).padStart(2, "0")}.png`);
    const result = run(process.execPath, [
      join(repoRoot, "bin", "render-asset.mjs"),
      join(repoRoot, html),
      out,
      "--width",
      "320",
      "--height",
      "180",
    ]);
    if (result.code !== 0) throw new Error(`render-asset failed: ${result.error}`);
  }

  return folder;
}

// 1. Docs checker
const docs = run(process.execPath, [join(repoRoot, "scripts", "check-docs.mjs")]);
check("docs check passes", docs.code === 0, docs.error || docs.output);

// 2. Single image produces a full-length video
const oneSlideDir = renderSlides("examples/poster.en.html", 1);
const singleOut = join(workDir, "single.mp4");
const single = run(process.execPath, [
  join(repoRoot, "bin", "render-video.mjs"),
  "--images", oneSlideDir,
  "--out", singleOut,
  "--seconds", "2",
  "--size", "320x180",
]);
check("single image exits 0", single.code === 0, single.error);
check("single image produces a file", existsSync(singleOut), "file missing");

if (existsSync(singleOut)) {
  const duration = probeDuration(singleOut);
  check("single image lasts 2 seconds", Math.abs(duration - 2) < 0.1, `${duration}s`);
}

// 3. Empty folder fails
const emptyDir = join(workDir, "empty");
mkdirSync(emptyDir, { recursive: true });
const empty = run(process.execPath, [
  join(repoRoot, "bin", "render-video.mjs"),
  "--images", emptyDir,
  "--out", join(workDir, "empty.mp4"),
]);
check("empty folder fails", empty.code !== 0, "expected a non-zero exit code");

// 4. Invalid size fails
const badSize = run(process.execPath, [
  join(repoRoot, "bin", "render-video.mjs"),
  "--images", oneSlideDir,
  "--out", join(workDir, "bad-size.mp4"),
  "--size", "bad",
]);
check("invalid size fails", badSize.code !== 0, "expected a non-zero exit code");

// 5. Odd size fails
const oddSize = run(process.execPath, [
  join(repoRoot, "bin", "render-video.mjs"),
  "--images", oneSlideDir,
  "--out", join(workDir, "odd-size.mp4"),
  "--size", "321x181",
]);
check("odd size fails", oddSize.code !== 0, "expected a non-zero exit code");

// 6. Missing --images fails
const missingImages = run(process.execPath, [
  join(repoRoot, "bin", "render-video.mjs"),
  "--out", join(workDir, "missing.mp4"),
]);
check("missing --images fails", missingImages.code !== 0, "expected a non-zero exit code");

// 7. render-asset rejects a non-png output and leaves no file
const jpgOut = join(workDir, "wrong.jpg");
const jpg = run(process.execPath, [
  join(repoRoot, "bin", "render-asset.mjs"),
  join(repoRoot, "examples", "poster.en.html"),
  jpgOut,
  "--width", "320",
  "--height", "180",
]);
check("non-png output fails", jpg.code !== 0, "expected a non-zero exit code");
check("non-png output leaves no file", !existsSync(jpgOut), "partial file left behind");

// 8. Paths with spaces work
const spaceDir = join(workDir, "folder with space");
mkdirSync(spaceDir, { recursive: true });
const spaceOut = join(spaceDir, "image with space.png");
const spaced = run(process.execPath, [
  join(repoRoot, "bin", "render-asset.mjs"),
  join(repoRoot, "examples", "poster.en.html"),
  spaceOut,
  "--width", "320",
  "--height", "180",
]);
check("paths with spaces work", spaced.code === 0 && existsSync(spaceOut), spaced.error);

// 9. Audio shorter than the video is respected
const threeSlidesDir = renderSlides("examples/poster.en.html", 3);
const audioFile = join(workDir, "tone.m4a");
const audio = run("ffmpeg", [
  "-y", "-loglevel", "error",
  "-f", "lavfi", "-i", "sine=frequency=440:duration=1",
  "-c:a", "aac", audioFile,
]);
check("test audio created", audio.code === 0 && existsSync(audioFile), audio.error);

const audioOut = join(workDir, "short-audio.mp4");
const withAudio = run(process.execPath, [
  join(repoRoot, "bin", "render-video.mjs"),
  "--images", threeSlidesDir,
  "--out", audioOut,
  "--seconds", "1",
  "--size", "320x180",
  "--audio", audioFile,
]);
check("short audio exits 0", withAudio.code === 0, withAudio.error);

if (existsSync(audioOut)) {
  const duration = probeDuration(audioOut);
  check("short audio cuts the video", Math.abs(duration - 1) < 0.15, `${duration}s`);
}

// 10. Three images without audio keep the full duration
const multiOut = join(workDir, "three.mp4");
const multi = run(process.execPath, [
  join(repoRoot, "bin", "render-video.mjs"),
  "--images", threeSlidesDir,
  "--out", multiOut,
  "--seconds", "1",
  "--size", "320x180",
]);
check("three images exit 0", multi.code === 0, multi.error);

if (existsSync(multiOut)) {
  const duration = probeDuration(multiOut);
  check("three images last 3 seconds", Math.abs(duration - 3) < 0.15, `${duration}s`);
}

// 11. Subtitles, only when the local ffmpeg has libass
const filters = run("ffmpeg", ["-hide_banner", "-filters"]);
if (/\ssubtitles\s/.test(filters.output)) {
  const srtFile = join(workDir, "subs.srt");
  writeFileSync(srtFile, "1\n00:00:00,000 --> 00:00:00,500\nTest\n");
  const srtOut = join(workDir, "subtitled.mp4");
  const subtitled = run(process.execPath, [
    join(repoRoot, "bin", "render-video.mjs"),
    "--images", oneSlideDir,
    "--out", srtOut,
    "--seconds", "2",
    "--size", "320x180",
    "--srt", srtFile,
  ]);
  check("subtitles exit 0", subtitled.code === 0, subtitled.error);

  const srtMultiOut = join(workDir, "subtitled-multi.mp4");
  const srtMulti = run(process.execPath, [
    join(repoRoot, "bin", "render-video.mjs"),
    "--images", threeSlidesDir,
    "--out", srtMultiOut,
    "--seconds", "1",
    "--size", "320x180",
    "--srt", srtFile,
  ]);
  check("subtitles with multiple images exit 0", srtMulti.code === 0, srtMulti.error);
} else {
  console.log("skip subtitles test: this ffmpeg build has no libass");
}

// 12. A directory named like an image is ignored
const trapDir = join(workDir, "trap");
mkdirSync(trapDir, { recursive: true });
copyFileSync(join(oneSlideDir, "01.png"), join(trapDir, "01.png"));
mkdirSync(join(trapDir, "trap.jpg"), { recursive: true });

const trapOut = join(workDir, "trap.mp4");
const trap = run(process.execPath, [
  join(repoRoot, "bin", "render-video.mjs"),
  "--images", trapDir,
  "--out", trapOut,
  "--seconds", "1",
  "--size", "320x180",
]);
check("directory named like an image is ignored", trap.code === 0, trap.error);

console.log("");

if (failures.length > 0) {
  console.error(`Selftest failed: ${failures.length} case(s).`);
  process.exit(1);
}

console.log("Selftest passed.");

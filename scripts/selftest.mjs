#!/usr/bin/env node
// Regression checks for the two CLIs. Runs offline, uses only local Chrome and ffmpeg.
// Exit code 0 means every case behaved as expected.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync, copyFileSync, readFileSync, chmodSync, readdirSync, truncateSync } from "node:fs";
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
const badOut = join(workDir, "wrong.gif");
const jpg = run(process.execPath, [
  join(repoRoot, "bin", "render-asset.mjs"),
  join(repoRoot, "examples", "poster.en.html"),
  badOut,
  "--width", "320",
  "--height", "180",
]);
check("unsupported output fails", jpg.code !== 0, "expected a non-zero exit code");
check("unsupported output leaves no file", !existsSync(badOut), "partial file left behind");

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

// 13. JPEG and PDF output
const poster = join(repoRoot, "examples", "poster.en.html");
const renderAsset = join(repoRoot, "bin", "render-asset.mjs");
const renderVideo = join(repoRoot, "bin", "render-video.mjs");

const jpgFile = join(workDir, "poster.jpg");
const jpgRender = run(process.execPath, [
  renderAsset, poster, jpgFile, "--width", "320", "--height", "180",
]);
check("jpeg output exits 0", jpgRender.code === 0, jpgRender.error);
if (existsSync(jpgFile)) {
  const head = readFileSync(jpgFile).subarray(0, 2);
  check("jpeg header is valid", head[0] === 0xff && head[1] === 0xd8, "not a JPEG");
}

const pdfFile = join(workDir, "poster.pdf");
const pdfRender = run(process.execPath, [
  renderAsset, poster, pdfFile, "--width", "320", "--height", "180",
]);
check("pdf output exits 0", pdfRender.code === 0, pdfRender.error);
if (existsSync(pdfFile)) {
  const head = readFileSync(pdfFile).subarray(0, 4).toString("ascii");
  check("pdf header is valid", head === "%PDF", "not a PDF");
}

// 14. Template data replaces placeholders
const tplFile = join(workDir, "template.html");
writeFileSync(
  tplFile,
  '<html><body style="margin:0;width:320px;height:180px">{{title}}</body></html>',
);
const dataFile = join(workDir, "data.json");
writeFileSync(dataFile, JSON.stringify({ title: "Hello" }));
const dataOut = join(workDir, "data.png");
const dataRun = run(process.execPath, [
  renderAsset, tplFile, dataOut, "--width", "320", "--height", "180", "--data", dataFile,
]);
check("template data exits 0", dataRun.code === 0, dataRun.error);

// 15. Batch rendering
const batchOut = join(workDir, "batch");
const batch = run(process.execPath, [
  renderAsset, "--batch", join(repoRoot, "examples", "demo"),
  "--out-dir", batchOut, "--format", "jpg",
]);
check("batch exits 0", batch.code === 0, batch.error);
check(
  "batch produced three files",
  ["slide-01.jpg", "slide-02.jpg", "slide-03.jpg"].every((name) =>
    existsSync(join(batchOut, name)),
  ),
  "missing batch output",
);

// 16. 8 MB input limit
const bigHtml = join(workDir, "big.html");
writeFileSync(bigHtml, `<html><body>${"x".repeat(9 * 1024 * 1024)}</body></html>`);
const big = run(process.execPath, [
  renderAsset, bigHtml, join(workDir, "big.png"),
]);
check("9 MB input is rejected", big.code !== 0, "expected a non-zero exit code");

// 17. Chrome timeout
if (process.platform !== "win32") {
  const fakeChrome = join(workDir, "fake-chrome.sh");
  writeFileSync(fakeChrome, "#!/bin/bash\nsleep 10\n");
  chmodSync(fakeChrome, 0o755);
  const timeout = run(process.execPath, [
    renderAsset, poster, join(workDir, "timeout.png"),
    "--chrome", fakeChrome, "--timeout", "500",
  ]);
  check("chrome timeout fails fast", timeout.code !== 0, "expected a non-zero exit code");
}

// 18. Cover fit and cover frame
const fitOut = join(workDir, "fit.mp4");
const coverFile = join(workDir, "cover.jpg");
const fit = run(process.execPath, [
  renderVideo, "--images", threeSlidesDir, "--out", fitOut,
  "--seconds", "1", "--size", "320x180", "--fit", "cover", "--cover", coverFile,
]);
check("cover fit exits 0", fit.code === 0, fit.error);
check("cover frame exists", existsSync(coverFile), "cover frame missing");

// 19. Subtitle fallback works without libass
const srtFile2 = join(workDir, "cues.srt");
writeFileSync(
  srtFile2,
  "1\n00:00:00,000 --> 00:00:00,800\nHalo\n\n2\n00:00:00,800 --> 00:00:01,600\nDunia\n",
);
const subOut = join(workDir, "subtitled.mp4");
const sub = run(process.execPath, [
  renderVideo, "--images", oneSlideDir, "--out", subOut,
  "--seconds", "2", "--size", "320x180", "--srt", srtFile2,
]);
check("subtitle fallback exits 0", sub.code === 0, sub.error);

const subAudioOut = join(workDir, "subtitled-audio.mp4");
const subAudio = run(process.execPath, [
  renderVideo, "--images", threeSlidesDir, "--out", subAudioOut,
  "--seconds", "1", "--size", "320x180", "--srt", srtFile2, "--audio", audioFile,
]);
check(
  "subtitle with multiple images and audio exits 0",
  subAudio.code === 0,
  subAudio.error,
);

// 19b. --format is rejected outside batch mode
const formatFlag = run(process.execPath, [
  renderAsset, poster, join(workDir, "format-flag.png"), "--format", "jpg",
]);
check("--format without --batch is rejected", formatFlag.code !== 0, "expected failure");

// 19c. No staging files left behind
const stray = readdirSync(workDir).filter((name) => name.startsWith(".render-asset-"));
check("no staging files left behind", stray.length === 0, stray.join(", "));

// 20. Output above 8 MB is rejected and removed
const noiseHtml = join(workDir, "noise.html");
writeFileSync(
  noiseHtml,
  `<html><head><style>html,body{margin:0;width:2500px;height:2500px;overflow:hidden}canvas{display:block}</style></head><body><canvas id="c" width="2500" height="2500"></canvas><script>
  const ctx=document.getElementById('c').getContext('2d');
  const img=ctx.createImageData(2500,2500);
  for(let i=0;i<img.data.length;i+=4){const v=Math.random()*255;img.data[i]=v;img.data[i+1]=v;img.data[i+2]=v;img.data[i+3]=255;}
  ctx.putImageData(img,0,0);
  </script></body></html>`,
);
const bigOutput = join(workDir, "too-big.png");
const bigOutputRun = run(process.execPath, [
  renderAsset, noiseHtml, bigOutput, "--width", "2500", "--height", "2500", "--timeout", "60000",
]);
check("output above 8 MB is rejected", bigOutputRun.code !== 0, "expected failure");
check("rejected output leaves no file", !existsSync(bigOutput), "partial file left behind");

// 21. Video input above 50 MB is rejected
const bigVideoDir = join(workDir, "big-video");
mkdirSync(bigVideoDir, { recursive: true });
const bigVideoPng = join(bigVideoDir, "01.png");
writeFileSync(bigVideoPng, "");
truncateSync(bigVideoPng, 51 * 1024 * 1024);

const bigVideoInput = run(process.execPath, [
  renderVideo, "--images", bigVideoDir, "--out", join(workDir, "big-input.mp4"),
]);
check("video input above 50 MB is rejected", bigVideoInput.code !== 0, "expected failure");

// 22. Video output above 50 MB is rejected
if (process.platform !== "win32") {
  const realFfmpeg = String(
    execFileSync("which", ["ffmpeg"], { encoding: "utf8" }),
  ).trim();
  const fakeBin = join(workDir, "fakebin");
  mkdirSync(fakeBin, { recursive: true });
  const fakeFfmpeg = join(fakeBin, "ffmpeg");
  writeFileSync(
    fakeFfmpeg,
    `#!/bin/bash
"${realFfmpeg}" "$@"
status=$?
last="\${@: -1}"
if [ $status -eq 0 ] && [ -f "$last" ] && [[ "$last" == *.mp4 ]]; then
  dd if=/dev/zero of="$last" bs=1048576 count=0 seek=51 2>/dev/null
fi
exit $status
`,
  );
  chmodSync(fakeFfmpeg, 0o755);

  const bigOutputPath = join(workDir, "big-output.mp4");
  const bigVideoOutput = run(
    process.execPath,
    [
      renderVideo, "--images", oneSlideDir, "--out", bigOutputPath,
      "--seconds", "1", "--size", "320x180",
    ],
    { env: { ...process.env, PATH: `${fakeBin}:${process.env.PATH}` } },
  );

  check("video output above 50 MB is rejected", bigVideoOutput.code !== 0, "expected failure");
  check("rejected video output leaves no file", !existsSync(bigOutputPath), "file left behind");
}

// 23. WebP, only when ffmpeg can encode it
const encoders = run("ffmpeg", ["-hide_banner", "-encoders"]);
if (/\slibwebp\s/.test(encoders.output)) {
  const webpFile = join(workDir, "poster.webp");
  const webp = run(process.execPath, [
    renderAsset, poster, webpFile, "--width", "320", "--height", "180",
  ]);
  check("webp output exits 0", webp.code === 0, webp.error);
} else {
  console.log("skip webp test: this ffmpeg build cannot encode WebP");
}

console.log("");

if (failures.length > 0) {
  console.error(`Selftest failed: ${failures.length} case(s).`);
  process.exit(1);
}

console.log("Selftest passed.");

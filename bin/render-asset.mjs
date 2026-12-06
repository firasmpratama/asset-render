#!/usr/bin/env node
// Render an HTML file to PNG, JPEG, WebP, or PDF using headless Chrome.
// No npm dependencies. Requires Chrome. JPEG and WebP need ffmpeg with the right encoder.

import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  closeSync,
  mkdtempSync,
  openSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, extname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const MAX_BYTES = 8 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 120_000;

const HELP = `render-asset — HTML to image or PDF

Usage:
  render-asset <input.html> <output> [options]
  render-asset --batch <dir> --out-dir <dir> [options]

Output format comes from the extension: .png, .jpg, .webp, .pdf.
With --batch, use --format.

Options:
  --width <px>        Viewport width. Default 1080.
  --height <px>       Viewport height. Default 1080.
  --scale <n>         Device scale factor. Default 1. Use 2 for retina.
  --transparent       Transparent background (PNG only).
  --background <hex>  Background color, 6 or 8 hex digits.
  --data <file>       JSON file. Replaces {{key}} placeholders in the HTML.
  --format <fmt>      png, jpg, webp, or pdf. Batch mode only.
  --batch <dir>       Render every .html file in the directory.
  --out-dir <dir>     Output directory for batch mode.
  --allow-network     Allow external network requests. Off by default.
  --timeout <ms>      Chrome timeout. Default 120000.
  --chrome <path>     Chrome binary. Default: auto-detect.
  -h, --help          Show this help.

Limits:
  Every input and output file must be at most 8 MB.

Env:
  CHROME_BIN          Chrome binary path.
  CHROME_NO_SANDBOX   Set to 1 in CI or containers.

Example:
  render-asset poster.html out/poster.png --width 1080 --height 1080
  render-asset --batch slides/ --out-dir out/slides --format jpg
`;

const CHROME_CANDIDATES = [
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/snap/bin/chromium",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
];

const FORMAT_EXTENSIONS = {
  png: ".png",
  jpg: ".jpg",
  webp: ".webp",
  pdf: ".pdf",
};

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

function findChrome(explicit) {
  if (explicit) {
    if (!existsSync(explicit)) fail(`Chrome not found at ${explicit}`);
    return explicit;
  }
  if (process.env.CHROME_BIN) {
    if (!existsSync(process.env.CHROME_BIN)) {
      fail(`CHROME_BIN points to a missing file: ${process.env.CHROME_BIN}`);
    }
    return process.env.CHROME_BIN;
  }
  for (const candidate of CHROME_CANDIDATES) {
    if (existsSync(candidate)) return candidate;
  }
  fail("Chrome not found. Install Chrome, or set CHROME_BIN, or pass --chrome <path>.");
}

function parseArgs(argv) {
  const options = {
    input: null,
    output: null,
    batch: null,
    outDir: null,
    format: null,
    data: null,
    width: 1080,
    height: 1080,
    scale: 1,
    transparent: false,
    background: null,
    chrome: null,
    allowNetwork: false,
    timeout: DEFAULT_TIMEOUT_MS,
  };

  const positional = [];
  let formatSet = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") usage(0);
    if (arg === "--transparent") {
      options.transparent = true;
      continue;
    }
    if (arg === "--allow-network") {
      options.allowNetwork = true;
      continue;
    }

    const withValue = {
      "--width": "width",
      "--height": "height",
      "--scale": "scale",
      "--background": "background",
      "--chrome": "chrome",
      "--data": "data",
      "--format": "format",
      "--batch": "batch",
      "--out-dir": "outDir",
      "--timeout": "timeout",
    };

    if (arg === "--format") formatSet = true;

    const key = withValue[arg];
    if (key) {
      const value = argv[i + 1];
      if (value === undefined) fail(`missing value for ${arg}`);
      options[key] = ["width", "height", "scale", "timeout"].includes(key)
        ? Number(value)
        : value;
      i += 1;
      continue;
    }

    if (arg.startsWith("--")) fail(`unknown option: ${arg}`);
    positional.push(arg);
  }

  if (options.batch) {
    if (!options.outDir) fail("--out-dir is required with --batch");
    if (!options.format) options.format = "png";
    if (!FORMAT_EXTENSIONS[options.format]) {
      fail(`unknown --format: ${options.format}`);
    }
  } else {
    if (positional.length !== 2) usage(2);
    if (formatSet) {
      fail("--format is only for batch mode. Name the output .png, .jpg, .webp, or .pdf.");
    }
    options.input = positional[0];
    options.output = positional[1];
    if (!options.format) {
      const ext = extname(options.output).toLowerCase();
      if (ext === ".png") options.format = "png";
      else if (ext === ".jpg" || ext === ".jpeg") options.format = "jpg";
      else if (ext === ".webp") options.format = "webp";
      else if (ext === ".pdf") options.format = "pdf";
      else fail(`output must end in .png, .jpg, .webp, or .pdf: ${options.output}`);
    }
  }

  if (!Number.isFinite(options.width) || options.width <= 0) fail("invalid --width");
  if (!Number.isFinite(options.height) || options.height <= 0) fail("invalid --height");
  if (!Number.isFinite(options.scale) || options.scale <= 0) fail("invalid --scale");
  if (!Number.isFinite(options.timeout) || options.timeout <= 0) fail("invalid --timeout");
  if (options.format === "pdf" && options.transparent) {
    fail("--transparent is not supported for PDF");
  }

  return options;
}

function checkInputSize(file) {
  const stats = statSync(file);
  if (stats.size > MAX_BYTES) {
    const megabytes = (stats.size / 1024 / 1024).toFixed(1);
    fail(`input is ${megabytes} MB, above the 8 MB limit: ${file}`);
  }
}

function loadData(file) {
  if (!file) return null;
  const path = resolve(file);
  if (!existsSync(path)) fail(`data file not found: ${path}`);
  checkInputSize(path);

  let parsed;
  try {
    parsed = JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    fail(`data file is not valid JSON: ${error.message}`);
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    fail("data file must contain a JSON object");
  }

  return parsed;
}

function applyData(html, data) {
  if (!data) return html;
  return html.replace(/\{\{\s*([\w.-]+)\s*\}\}/g, (match, key) => {
    if (!(key in data)) return match;
    return String(data[key]);
  });
}

function validateOutput(file, format) {
  const header = readFileSync(file).subarray(0, 24);

  if (format === "png") {
    if (header.toString("ascii", 1, 4) !== "PNG") return null;
    return { width: header.readUInt32BE(16), height: header.readUInt32BE(20) };
  }
  if (format === "jpg") {
    return header[0] === 0xff && header[1] === 0xd8 ? {} : null;
  }
  if (format === "webp") {
    return header.toString("ascii", 0, 4) === "RIFF" &&
      header.toString("ascii", 8, 12) === "WEBP"
      ? {}
      : null;
  }
  if (format === "pdf") {
    return header.toString("ascii", 0, 4) === "%PDF" ? {} : null;
  }
  return null;
}

function ffmpegHasEncoder(name) {
  try {
    const output = execFileSync("ffmpeg", ["-hide_banner", "-encoders"], {
      stdio: ["ignore", "pipe", "ignore"],
    });
    return new RegExp(`\\s${name}\\s`).test(String(output));
  } catch {
    return false;
  }
}

function convertImage(source, target, format) {
  try {
    execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
  } catch {
    fail(`${format.toUpperCase()} output needs ffmpeg on PATH.`);
  }

  const args = ["-y", "-loglevel", "error", "-i", source];

  if (format === "jpg") {
    args.push("-q:v", "2");
  } else {
    if (!ffmpegHasEncoder("libwebp")) {
      fail("this ffmpeg build cannot encode WebP (libwebp missing). Use PNG or JPEG.");
    }
    args.push("-c:v", "libwebp", "-quality", "85");
  }

  args.push(target);

  try {
    execFileSync("ffmpeg", args, { stdio: ["ignore", "ignore", "pipe"] });
  } catch (error) {
    const detail = error.stderr ? String(error.stderr).trim() : error.message;
    fail(`ffmpeg conversion failed:\n${detail}`);
  }
}

function chromeFlags(options, profileDir, target, inputPath) {
  const flags = [
    "--headless=new",
    "--disable-gpu",
    "--hide-scrollbars",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-extensions",
    "--virtual-time-budget=3000",
    `--user-data-dir=${profileDir}`,
  ];

  if (process.env.CHROME_NO_SANDBOX === "1") flags.push("--no-sandbox");
  if (!options.allowNetwork) flags.push("--host-resolver-rules=MAP * ~NOTFOUND");

  if (options.format === "pdf") {
    flags.push(`--print-to-pdf=${target}`, "--no-pdf-header-footer");
  } else {
    flags.push(
      `--window-size=${options.width},${options.height}`,
      `--force-device-scale-factor=${options.scale}`,
    );
    if (options.transparent) flags.push("--default-background-color=00000000");
    else if (options.background) {
      flags.push(`--default-background-color=${options.background.replace("#", "")}`);
    }
    flags.push(`--screenshot=${target}`);
  }

  flags.push(pathToFileURL(inputPath).href);
  return flags;
}

function renderOne(options, chrome, data) {
  const inputPath = resolve(options.input);
  if (!existsSync(inputPath)) fail(`input not found: ${inputPath}`);
  checkInputSize(inputPath);

  const outputPath = resolve(options.output);
  mkdirSync(dirname(outputPath), { recursive: true });

  const workDir = mkdtempSync(join(tmpdir(), "render-asset-"));
  const stagedPath = join(
    dirname(outputPath),
    `.render-asset-${process.pid}-${Date.now()}${FORMAT_EXTENSIONS[options.format]}`,
  );

  try {
    const profileDir = join(workDir, "profile");
    mkdirSync(profileDir, { recursive: true });

    let htmlPath = inputPath;
    if (data) {
      const html = applyData(readFileSync(inputPath, "utf8"), data);
      htmlPath = join(workDir, "input.html");
      writeFileSync(htmlPath, html);
    }

    const needsConverter = options.format === "jpg" || options.format === "webp";
    const chromeTarget = needsConverter ? join(workDir, "render.png") : stagedPath;

    const result = runLogged(
      chrome,
      chromeFlags(options, profileDir, chromeTarget, htmlPath),
      { timeout: options.timeout, logPath: join(workDir, "chrome.log") },
    );

    if (!result.ok) {
      if (result.error.signal === "SIGTERM" || result.error.code === "ETIMEDOUT") {
        fail(`Chrome timed out after ${options.timeout} ms. Increase --timeout.`);
      }
      fail(`Chrome failed:\n${result.detail || result.error.message}`);
    }

    if (!existsSync(chromeTarget)) fail(`Chrome did not write ${chromeTarget}`);

    if (needsConverter) convertImage(chromeTarget, stagedPath, options.format);

    const details = validateOutput(stagedPath, options.format);
    if (!details) {
      fail(`${outputPath} is not a valid ${options.format.toUpperCase()}. Nothing was written.`);
    }

    const outputSize = statSync(stagedPath).size;
    if (outputSize > MAX_BYTES) {
      const megabytes = (outputSize / 1024 / 1024).toFixed(1);
      fail(
        `output is ${megabytes} MB, above the 8 MB limit. ` +
          "Reduce --width, --height, or --scale, or use JPEG. Nothing was written.",
      );
    }

    renameSync(stagedPath, outputPath);

    const size = details.width ? `${details.width}x${details.height}` : options.format;
    console.log(`rendered ${outputPath} (${size})`);
  } finally {
    rmSync(workDir, { recursive: true, force: true });
    rmSync(stagedPath, { force: true });
  }
}

function renderBatch(options, chrome, data) {
  const batchDir = resolve(options.batch);
  if (!existsSync(batchDir)) fail(`batch folder not found: ${batchDir}`);

  const outDir = resolve(options.outDir);
  mkdirSync(outDir, { recursive: true });

  const files = readdirSync(batchDir)
    .filter((name) => extname(name).toLowerCase() === ".html")
    .sort();

  if (files.length === 0) fail(`no .html files in ${batchDir}`);

  for (const name of files) {
    const input = join(batchDir, name);
    const output = join(
      outDir,
      basename(name, extname(name)) + FORMAT_EXTENSIONS[options.format],
    );
    renderOne({ ...options, input, output }, chrome, data);
  }
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  const chrome = findChrome(options.chrome);
  const data = loadData(options.data);

  if (options.batch) renderBatch(options, chrome, data);
  else renderOne(options, chrome, data);
}

try {
  main();
} catch (error) {
  if (error instanceof CliError) {
    console.error(`render-asset: ${error.message}`);
    process.exit(1);
  }
  throw error;
}

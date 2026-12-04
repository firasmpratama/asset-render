#!/usr/bin/env node
// Render an HTML file to a PNG using headless Chrome.
// No npm dependencies. Works with any agent or model that can run a shell command.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { dirname, extname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const HELP = `render-asset — HTML to PNG

Usage:
  render-asset <input.html> <output.png> [options]

Options:
  --width <px>        Viewport width. Default 1080.
  --height <px>       Viewport height. Default 1080.
  --scale <n>         Device scale factor. Default 1. Use 2 for retina output.
  --transparent       Transparent background instead of white.
  --background <hex>  Background color, 6 or 8 hex digits.
  --chrome <path>     Chrome binary. Default: auto-detect.
  -h, --help          Show this help.

Env:
  CHROME_BIN          Chrome binary path, used when --chrome is absent.

Example:
  render-asset poster.html out/poster.png --width 1080 --height 1080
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

function fail(message) {
  console.error(`render-asset: ${message}`);
  process.exit(1);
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
  fail(
    "Chrome not found. Install Chrome, or set CHROME_BIN, or pass --chrome <path>.",
  );
}

function pngSize(file) {
  const bytes = readFileSync(file).subarray(0, 24);
  const isPng = bytes.length >= 24 && bytes.toString("ascii", 1, 4) === "PNG";
  if (!isPng) return null;
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

function parseArgs(argv) {
  const positional = [];
  const options = {
    width: 1080,
    height: 1080,
    scale: 1,
    transparent: false,
    background: null,
    chrome: null,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];

    if (arg === "-h" || arg === "--help") usage(0);
    if (arg === "--transparent") {
      options.transparent = true;
      continue;
    }

    const withValue = {
      "--width": "width",
      "--height": "height",
      "--scale": "scale",
      "--background": "background",
      "--chrome": "chrome",
    };

    if (withValue[arg]) {
      const value = argv[i + 1];
      if (value === undefined) fail(`missing value for ${arg}`);
      options[withValue[arg]] =
        withValue[arg] === "chrome" || withValue[arg] === "background"
          ? value
          : Number(value);
      i += 1;
      continue;
    }

    if (arg.startsWith("--")) fail(`unknown option: ${arg}`);
    positional.push(arg);
  }

  if (positional.length !== 2) usage(2);
  if (!Number.isFinite(options.width) || options.width <= 0) fail("invalid --width");
  if (!Number.isFinite(options.height) || options.height <= 0) fail("invalid --height");
  if (!Number.isFinite(options.scale) || options.scale <= 0) fail("invalid --scale");

  return { input: positional[0], output: positional[1], options };
}

function main() {
  const { input, output, options } = parseArgs(process.argv.slice(2));

  const inputPath = resolve(input);
  if (!existsSync(inputPath)) fail(`input not found: ${inputPath}`);

  const outputPath = resolve(output);
  if (extname(outputPath).toLowerCase() !== ".png") {
    fail(`output must end in .png: ${outputPath}`);
  }
  mkdirSync(dirname(outputPath), { recursive: true });

  const chrome = findChrome(options.chrome);
  const flags = [
    "--headless=new",
    "--disable-gpu",
    "--hide-scrollbars",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-extensions",
    "--virtual-time-budget=3000",
    `--window-size=${options.width},${options.height}`,
    `--force-device-scale-factor=${options.scale}`,
    `--screenshot=${outputPath}`,
    pathToFileURL(inputPath).href,
  ];

  if (options.transparent) flags.unshift("--default-background-color=00000000");
  else if (options.background) {
    flags.unshift(`--default-background-color=${options.background.replace("#", "")}`);
  }

  if (process.env.CHROME_NO_SANDBOX === "1") {
    flags.unshift("--no-sandbox");
  }

  try {
    execFileSync(chrome, flags, { stdio: ["ignore", "ignore", "pipe"] });
  } catch (error) {
    const detail = error.stderr ? error.stderr.toString().trim() : error.message;
    fail(`Chrome failed:\n${detail}`);
  }

  if (!existsSync(outputPath)) fail(`Chrome did not write ${outputPath}`);
  const size = pngSize(outputPath);
  if (!size) {
    rmSync(outputPath, { force: true });
    fail(`${outputPath} is not a valid PNG. The file was removed.`);
  }

  console.log(`rendered ${outputPath} (${size.width}x${size.height})`);
}

main();

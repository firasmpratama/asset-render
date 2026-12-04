#!/usr/bin/env node
// End-to-end demo: HTML slides become PNGs, PNGs become an MP4.
// Cross-platform. Run with: node examples/demo/demo.mjs

import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const outDir = join(repoRoot, "out", "demo");
const slidesDir = join(outDir, "slides");

rmSync(outDir, { recursive: true, force: true });
mkdirSync(slidesDir, { recursive: true });

const slideNames = ["01", "02", "03"];

for (const name of slideNames) {
  execFileSync(
    process.execPath,
    [
      join(repoRoot, "bin", "render-asset.mjs"),
      join(repoRoot, "examples", "demo", `slide-${name}.html`),
      join(slidesDir, `${name}.png`),
      "--width",
      "1080",
      "--height",
      "1920",
    ],
    { stdio: "inherit" },
  );
}

execFileSync(
  process.execPath,
  [
    join(repoRoot, "bin", "render-video.mjs"),
    "--images",
    slidesDir,
    "--out",
    join(outDir, "reel.mp4"),
    "--seconds",
    "2",
    "--size",
    "1080x1920",
  ],
  { stdio: "inherit" },
);

console.log("");
console.log("Demo complete:");
console.log(`  slides: ${slidesDir}`);
console.log(`  video:  ${join(outDir, "reel.mp4")}`);

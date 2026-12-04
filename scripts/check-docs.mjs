#!/usr/bin/env node
// Verify that every image and local link in the docs points to a file that exists,
// that English docs use English assets and Indonesian docs use Indonesian assets,
// and that every diagram PNG has a matching HTML source.

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const docs = ["README.md", "README.id.md", "docs/id/panduan.md", "AGENTS.md"];

const languageRules = [
  { file: "README.md", forbid: /\.id\.(png|html)/ },
  { file: "README.id.md", forbid: /\.en\.(png|html)/ },
  { file: "docs/id/panduan.md", forbid: /\.en\.(png|html)/ },
];

const errors = [];

function targetsIn(text) {
  const targets = [];
  const markdownLink = /!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
  const htmlImage = /<img[^>]+src="([^"]+)"/g;

  for (const match of text.matchAll(markdownLink)) targets.push(match[1]);
  for (const match of text.matchAll(htmlImage)) targets.push(match[1]);

  return targets;
}

function isExternal(target) {
  return /^(https?:|mailto:|#)/.test(target);
}

for (const doc of docs) {
  const docPath = join(repoRoot, doc);
  if (!existsSync(docPath)) {
    errors.push(`${doc}: file is missing`);
    continue;
  }

  const text = readFileSync(docPath, "utf8");
  const base = dirname(docPath);

  for (const target of targetsIn(text)) {
    if (isExternal(target)) continue;

    const clean = target.split("#")[0];
    if (!clean) continue;

    const resolved = resolve(base, clean);
    if (!existsSync(resolved)) {
      errors.push(`${doc}: references "${target}" but the file does not exist`);
    }
  }
}

for (const rule of languageRules) {
  const path = join(repoRoot, rule.file);
  if (!existsSync(path)) continue;

  const text = readFileSync(path, "utf8");
  for (const target of targetsIn(text)) {
    if (rule.forbid.test(target)) {
      errors.push(`${rule.file}: references "${target}" which belongs to the other language`);
    }
  }
}

const diagramsDir = join(repoRoot, "docs", "diagrams");
if (existsSync(diagramsDir)) {
  for (const name of readdirSync(diagramsDir)) {
    if (!name.endsWith(".png")) continue;

    const html = name.replace(/\.png$/, ".html");
    if (!existsSync(join(diagramsDir, html))) {
      errors.push(`docs/diagrams/${name}: missing source ${html}`);
    }

    let pair = null;
    if (name.includes(".en.")) pair = name.replace(".en.", ".id.");
    if (name.includes(".id.")) pair = name.replace(".id.", ".en.");
    if (pair && !existsSync(join(diagramsDir, pair))) {
      errors.push(`docs/diagrams/${name}: missing pair ${pair}`);
    }
  }
}

for (const name of ["docs/preview.en.png", "docs/preview.id.png"]) {
  if (!existsSync(join(repoRoot, name))) errors.push(`${name}: missing`);
}

if (errors.length > 0) {
  console.error("Docs check failed:");
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

console.log(`Docs check passed: ${docs.length} documents, ${errors.length} problems.`);

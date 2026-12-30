"use strict";

const fs = require("node:fs");
const path = require("node:path");

const rootDir = path.resolve(__dirname, "..");
const distDir = path.join(rootDir, "dist");

const staticFiles = [
  "index.html",
  "styles.css",
  "app.js",
  "favicon.svg"
];

function build() {
  fs.rmSync(distDir, { recursive: true, force: true });
  fs.mkdirSync(distDir, { recursive: true });

  const copied = [];

  for (const file of staticFiles) {
    const srcPath = path.join(rootDir, file);
    if (!fs.existsSync(srcPath)) {
      if (file === "index.html") {
        throw new Error(`Fichier requis introuvable : ${file}`);
      }
      continue;
    }

    const destPath = path.join(distDir, file);
    fs.copyFileSync(srcPath, destPath);
    copied.push(file);
  }

  console.log(
    JSON.stringify({
      event: "build_complete",
      outputDir: "dist",
      files: copied
    })
  );
}

build();
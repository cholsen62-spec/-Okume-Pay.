const fs = require("node:fs/promises");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const output = path.join(root, "dist");

const files = [
  "index.html",
  "404.html",
  "payment.html",
  "privacy.html",
  "terms.html",
  "styles.css",
  "app.js",
  "payment.js",
  "favicon.svg",
];

async function copyIfExists(src, dest) {
  try {
    await fs.copyFile(src, dest);
  } catch (err) {
    if (err.code !== "ENOENT") throw err;
  }
}

async function build() {
  await fs.rm(output, { recursive: true, force: true });
  await fs.mkdir(output, { recursive: true });

  for (const file of files) {
    const fromPublic = path.join(root, "public", file);
    const fromRoot = path.join(root, file);
    const dest = path.join(output, file);

    // Priorité à public/<file> s'il existe, sinon <file> à la racine
    try {
      await fs.access(fromPublic);
      await fs.copyFile(fromPublic, dest);
    } catch {
      await copyIfExists(fromRoot, dest);
    }
  }
}

build().catch((error) => {
  console.error("Failed to build the static site:", error);
  process.exitCode = 1;
});
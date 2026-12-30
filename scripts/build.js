const fs = require("node:fs/promises");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const output = path.join(root, "dist");
const files = ["index.html", "styles.css", "app.js", "public/favicon.svg"];

async function build() {
  await fs.rm(output, { recursive: true, force: true });
  await fs.mkdir(output, { recursive: true });

  for (const file of files) {
    const target = file.startsWith("public/")
      ? path.join(output, file.slice("public/".length))
      : path.join(output, file);
    await fs.copyFile(path.join(root, file), target);
  }
}

build().catch((error) => {
  console.error("Failed to build the static site:", error);
  process.exitCode = 1;
});

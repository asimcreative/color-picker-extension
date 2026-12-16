'use strict';

// Renders the toolbar and store icons from assets/icon.svg, and the social
// preview image for the demo page from assets/og.svg.
// Usage: npm run icons

const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');

const root = path.resolve(__dirname, '..');
const source = path.join(root, 'assets', 'icon.svg');
const outDir = path.join(root, 'extension', 'icons');
const sizes = [16, 32, 48, 128];

async function main() {
  const svg = fs.readFileSync(source);
  fs.mkdirSync(outDir, { recursive: true });
  for (const size of sizes) {
    const file = path.join(outDir, `icon-${size}.png`);
    await sharp(svg, { density: Math.max(72, Math.ceil((72 * size) / 128) * 4) })
      .resize(size, size)
      .png({ compressionLevel: 9 })
      .toFile(file);
    console.log(`wrote ${path.relative(root, file)}`);
  }
  const og = path.join(root, 'assets', 'og.png');
  await sharp(fs.readFileSync(path.join(root, 'assets', 'og.svg')))
    .resize(1200, 630)
    .png({ compressionLevel: 9, palette: true })
    .toFile(og);
  console.log(`wrote ${path.relative(root, og)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

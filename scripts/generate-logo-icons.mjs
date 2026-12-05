// Builds every logo asset from scripts/logo-source.png (the medal, transparent, 512 px):
//   - src/assets/logo.png        logo shown inside the app
//   - public/icons/*.png         PWA icons, Apple touch icon, favicons and favicon.ico
// Run: node scripts/generate-logo-icons.mjs
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { fileURLToPath } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const originalPath = path.join(root, 'scripts', 'logo-source.png');
const icons = path.join(root, 'public', 'icons');
const TRANSPARENT = { r: 0, g: 0, b: 0, alpha: 0 };

// The original render is dark. These lift the shadows (the navy disc) without blowing out
// the bronze. Tune and re-run: `shadows` 0-60 (more = lighter), `brightness` 1 = unchanged,
// `saturation` 1 = unchanged. Set `shadows: 0, brightness: 1, saturation: 1` for the original.
const ADJUST = { shadows: 38, brightness: 1.15, saturation: 1.1 };

// Adjusted copy of the medal (the transparent corners stay transparent)
const original = await sharp(originalPath).png().toBuffer();
const lifted = await sharp(original)
  .linear(1, ADJUST.shadows)
  .modulate({ brightness: ADJUST.brightness, saturation: ADJUST.saturation })
  .png()
  .toBuffer();
const source = await sharp(lifted).composite([{ input: original, blend: 'dest-in' }]).png().toBuffer();

const medal = (size, scale = 1) =>
  sharp(source).resize(Math.round(size * scale), Math.round(size * scale), { fit: 'contain', background: TRANSPARENT });

/** Medal centered on a square canvas, optionally on a solid background. */
async function canvas(size, scale, background = TRANSPARENT) {
  const inner = await medal(size, scale).png().toBuffer();
  return sharp({ create: { width: size, height: size, channels: 4, background } })
    .composite([{ input: inner, gravity: 'center' }])
    .png();
}

// Navy of the medal, for the maskable icon background
const sample = await sharp(source).extract({ left: 215, top: 112, width: 80, height: 40 }).png().toBuffer();
const { channels } = await sharp(sample).stats();
const navy = { r: Math.round(channels[0].mean), g: Math.round(channels[1].mean), b: Math.round(channels[2].mean), alpha: 1 };

// In-app logo (shown at 38-96 px, so 320 px is plenty on high-density screens)
await medal(320).png({ palette: true, quality: 90, compressionLevel: 9 }).toFile(path.join(root, 'src', 'assets', 'logo.png'));

// Regular icons: transparent, medal almost edge to edge
for (const size of [72, 96, 128, 144, 152, 192, 384, 512]) {
  await (await canvas(size, 0.96)).toFile(path.join(icons, `icon-${size}x${size}.png`));
}
// Maskable: Android crops to a circle/squircle, so keep the medal inside the safe zone
await (await canvas(512, 0.68, navy)).toFile(path.join(icons, 'maskable-icon.png'));
// iOS fills transparency with black, so it gets a solid background
await (await canvas(180, 0.9, { r: 255, g: 255, b: 255, alpha: 1 })).toFile(path.join(icons, 'apple-touch-icon.png'));

// Favicons
const fav = {};
for (const size of [16, 32, 48]) fav[size] = await (await canvas(size, 1)).toBuffer();
fs.writeFileSync(path.join(icons, 'favicon-16x16.png'), fav[16]);
fs.writeFileSync(path.join(icons, 'favicon-32x32.png'), fav[32]);

// favicon.ico with PNG-compressed images (16, 32, 48)
const sizes = [16, 32, 48];
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(sizes.length, 4);
let offset = 6 + 16 * sizes.length;
const entries = [];
for (const s of sizes) {
  const e = Buffer.alloc(16);
  e.writeUInt8(s, 0); e.writeUInt8(s, 1); e.writeUInt8(0, 2); e.writeUInt8(0, 3);
  e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6);
  e.writeUInt32LE(fav[s].length, 8); e.writeUInt32LE(offset, 12);
  offset += fav[s].length;
  entries.push(e);
}
fs.writeFileSync(path.join(icons, 'favicon.ico'), Buffer.concat([header, ...entries, ...sizes.map((s) => fav[s])]));

console.log('Logo assets generated. Maskable background:', navy);
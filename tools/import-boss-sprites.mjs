import fs from 'fs';
import path from 'path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const sharp = createRequire(import.meta.url)(path.join(__dirname, 'node_modules/sharp'));
const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '_art-manifest.json'), 'utf8'));
const srcDir = path.join(process.env.USERPROFILE || '', '.cursor/projects/c-Users-proje-Eldoria-Online/assets');

const AURA = [
  [90, 140, 50], [200, 180, 140], [240, 120, 40], [60, 110, 70], [140, 200, 230],
  [220, 200, 160], [180, 160, 120], [255, 140, 40], [180, 120, 255], [150, 100, 255]
];

function outline(buf, w, h) {
  const src = Buffer.from(buf);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (src[i + 3] > 24) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      if (src[(ny * w + nx) * 4 + 3] > 50) {
        buf[i] = 8; buf[i + 1] = 6; buf[i + 2] = 8; buf[i + 3] = 255;
        break;
      }
    }
  }
}

async function convert(i) {
  const input = path.join(srcDir, `boss${i}.jpg`);
  const dest = path.join(root, manifest.bosses[String(i)]);
  const size = 64;
  const { data, info } = await sharp(input)
    .ensureAlpha()
    .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 }, kernel: sharp.kernel.lanczos3 })
    .modulate({ brightness: 0.92, saturation: 1.15 })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const buf = Buffer.from(data);
  for (let p = 0; p < buf.length; p += 4) {
    const r = buf[p], g = buf[p + 1], b = buf[p + 2], a = buf[p + 3];
    const lum = (r + g + b) / 3;
    if (a < 18 || lum < 10) { buf[p + 3] = 0; continue; }
    // soft posterize (keep richness)
    buf[p] = Math.round(r / 12) * 12;
    buf[p + 1] = Math.round(g / 12) * 12;
    buf[p + 2] = Math.round(b / 12) * 12;
    buf[p + 3] = 255;
  }
  outline(buf, info.width, info.height);
  const aura = AURA[i];
  const cx = size / 2, cy = size / 2;
  for (let a = 0; a < Math.PI * 2; a += 0.11) {
    if ((Math.sin(a * 6 + i) + 1) / 2 < 0.35) continue;
    const x = Math.round(cx + Math.cos(a) * (size * 0.46));
    const y = Math.round(cy + Math.sin(a) * (size * 0.46));
    if (x < 0 || y < 0 || x >= size || y >= size) continue;
    const p = (y * size + x) * 4;
    if (buf[p + 3] < 12) {
      buf[p] = aura[0]; buf[p + 1] = aura[1]; buf[p + 2] = aura[2]; buf[p + 3] = 210;
    }
  }
  // spark accents
  for (const [x, y] of [[cx, 6], [10, 18], [size - 10, 18]]) {
    const xi = Math.round(x), yi = Math.round(y);
    const p = (yi * size + xi) * 4;
    buf[p] = Math.min(255, aura[0] + 40); buf[p + 1] = Math.min(255, aura[1] + 40); buf[p + 2] = Math.min(255, aura[2] + 40); buf[p + 3] = 255;
  }
  await sharp(buf, { raw: { width: size, height: size, channels: 4 } })
    .resize(96, 96, { kernel: sharp.kernel.nearest })
    .png()
    .toFile(dest);
  console.log('boss', i, '→', path.basename(dest));
}

for (let i = 0; i < 10; i++) await convert(i);
console.log('ok');

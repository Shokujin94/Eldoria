/**
 * 1) Regrade itens/monstros/materiais/relíquias para dark fantasy + detalhe por tier
 * 2) Importa bosses AI → PNG 96×96 pixelado com alpha
 *
 * Não apaga silhuetas: parte do PNG atual (mesmo se procedural) e reforça.
 * Preferir git history se precisar da arte prévia; aqui sobrescreve destino final.
 */
import fs from 'fs';
import path from 'path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const sharp = createRequire(import.meta.url)(path.join(__dirname, 'node_modules/sharp'));
const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '_art-manifest.json'), 'utf8'));

const bossSrcDir = path.join(process.env.USERPROFILE || '', '.cursor/projects/c-Users-proje-Eldoria-Online/assets');

const PALETTE = [
  [10, 8, 9], [32, 28, 30], [58, 52, 48], [90, 78, 68], [140, 128, 112],
  [74, 28, 22], [120, 48, 32], [168, 72, 40], [90, 16, 24], [150, 36, 44],
  [170, 150, 110], [220, 200, 160], [120, 90, 36], [200, 160, 70], [240, 210, 130],
  [40, 28, 70], [90, 60, 160], [160, 120, 255], [180, 70, 28], [240, 140, 50],
  [36, 50, 28], [70, 100, 48], [28, 50, 70], [70, 120, 150], [160, 210, 230]
];

function quantize(r, g, b) {
  let best = PALETTE[0], d0 = 1e9;
  for (const p of PALETTE) {
    const d = (p[0] - r) ** 2 + (p[1] - g) ** 2 + (p[2] - b) ** 2;
    if (d < d0) { d0 = d; best = p; }
  }
  return best;
}

async function loadRgba(file) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: Buffer.from(data), w: info.width, h: info.height };
}

function outlineBoost(buf, w, h) {
  const src = Buffer.from(buf);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (src[i + 3] > 20) continue;
    let near = false;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      if (src[((ny * w + nx) * 4) + 3] > 40) { near = true; break; }
    }
    if (near) { buf[i] = 10; buf[i + 1] = 8; buf[i + 2] = 9; buf[i + 3] = 255; }
  }
}

function darkGrade(buf) {
  for (let i = 0; i < buf.length; i += 4) {
    if (buf[i + 3] < 8) continue;
    let r = buf[i], g = buf[i + 1], b = buf[i + 2];
    // crush blacks, warm midtones, desaturate greens that read "cute"
    r = Math.round(r * 0.92 + 8);
    g = Math.round(g * 0.82);
    b = Math.round(b * 0.78 + 6);
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    if (max - min < 28 && g > r && g > b) { // olive slime → sickly
      r = Math.round(r * 0.7 + 20); g = Math.round(g * 0.65); b = Math.round(b * 0.55);
    }
    const [qr, qg, qb] = quantize(Math.min(255, r), Math.min(255, g), Math.min(255, b));
    buf[i] = qr; buf[i + 1] = qg; buf[i + 2] = qb;
  }
}

function addTierOrnament(buf, w, h, tier) {
  if (tier < 3) return;
  const cx = Math.floor(w / 2), cy = Math.floor(h / 2);
  const color = tier >= 8 ? [123, 92, 255] : tier >= 6 ? [240, 140, 50] : [200, 160, 70];
  const rad = Math.floor(Math.min(w, h) * (0.38 + tier * 0.015));
  for (let a = 0; a < Math.PI * 2; a += 0.18) {
    if ((Math.sin(a * 5 + tier) + 1) / 2 < 0.45) continue;
    const x = Math.round(cx + Math.cos(a) * rad);
    const y = Math.round(cy + Math.sin(a) * rad * 0.9);
    if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1) continue;
    const i = (y * w + x) * 4;
    if (buf[i + 3] < 10) {
      buf[i] = color[0]; buf[i + 1] = color[1]; buf[i + 2] = color[2]; buf[i + 3] = 200;
    } else {
      buf[i] = Math.min(255, Math.round(buf[i] * 0.55 + color[0] * 0.45));
      buf[i + 1] = Math.min(255, Math.round(buf[i + 1] * 0.55 + color[1] * 0.45));
      buf[i + 2] = Math.min(255, Math.round(buf[i + 2] * 0.55 + color[2] * 0.45));
    }
  }
  if (tier >= 7) {
    for (const [x, y] of [[cx - 6, cy - 8], [cx + 5, cy - 6], [cx, cy - 10]]) {
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const i = (y * w + x) * 4;
      buf[i] = 240; buf[i + 1] = 210; buf[i + 2] = 130; buf[i + 3] = 255;
    }
  }
}

function addBloodSpecks(buf, w, h, seed) {
  let s = seed >>> 0;
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 0xffffffff; };
  for (let n = 0; n < 6; n++) {
    const x = 4 + Math.floor(rnd() * (w - 8));
    const y = 4 + Math.floor(rnd() * (h - 8));
    const i = (y * w + x) * 4;
    if (buf[i + 3] < 40) continue;
    buf[i] = 90; buf[i + 1] = 16; buf[i + 2] = 24;
  }
}

async function save96(buf, w, h, dest) {
  // nearest to 48 then up to 96 for crisp pixel clusters when source is soft
  const mid = await sharp(buf, { raw: { width: w, height: h, channels: 4 } })
    .resize(48, 48, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 }, kernel: sharp.kernel.lanczos3 })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const m = Buffer.from(mid.data);
  darkGrade(m);
  outlineBoost(m, mid.info.width, mid.info.height);
  await sharp(m, { raw: { width: mid.info.width, height: mid.info.height, channels: 4 } })
    .resize(96, 96, { kernel: sharp.kernel.nearest })
    .png()
    .toFile(dest);
}

async function enrichFile(rel, { tier = 0, blood = false } = {}) {
  const file = path.join(root, rel);
  if (!fs.existsSync(file)) return;
  let { data, w, h } = await loadRgba(file);
  // if already tiny procedural (~opaque few pixels), skip heavy downscale loss: pad/center rebuild path
  darkGrade(data);
  outlineBoost(data, w, h);
  addTierOrnament(data, w, h, tier);
  if (blood) addBloodSpecks(data, w, h, [...rel].reduce((a, c) => a + c.charCodeAt(0), 0));
  await save96(data, w, h, file);
}

async function importBoss(i) {
  const src = path.join(bossSrcDir, `boss${i}.jpg`);
  if (!fs.existsSync(src)) throw new Error('missing boss src ' + src);
  const dest = path.join(root, manifest.bosses[String(i)]);
  const { data, info } = await sharp(src)
    .ensureAlpha()
    .resize(48, 48, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 }, kernel: sharp.kernel.lanczos3 })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const buf = Buffer.from(data);
  for (let p = 0; p < buf.length; p += 4) {
    const r = buf[p], g = buf[p + 1], b = buf[p + 2];
    const lum = (r + g + b) / 3;
    if (buf[p + 3] < 16 || lum < 12) { buf[p + 3] = 0; continue; }
    const [qr, qg, qb] = quantize(r, g, b);
    buf[p] = qr; buf[p + 1] = qg; buf[p + 2] = qb; buf[p + 3] = 255;
  }
  outlineBoost(buf, info.width, info.height);
  // unique aura by zone
  const aura = [
    [70, 100, 48], [170, 150, 110], [240, 140, 50], [36, 50, 28], [160, 210, 230],
    [220, 200, 160], [140, 128, 112], [240, 140, 50], [160, 120, 255], [123, 92, 255]
  ][i];
  const cx = 24, cy = 24;
  for (let a = 0; a < Math.PI * 2; a += 0.14) {
    const x = Math.round(cx + Math.cos(a) * 21);
    const y = Math.round(cy + Math.sin(a) * 21);
    if (x < 0 || y < 0 || x >= 48 || y >= 48) continue;
    const p = (y * 48 + x) * 4;
    if (buf[p + 3] < 10) { buf[p] = aura[0]; buf[p + 1] = aura[1]; buf[p + 2] = aura[2]; buf[p + 3] = 180; }
  }
  await sharp(buf, { raw: { width: 48, height: 48, channels: 4 } })
    .resize(96, 96, { kernel: sharp.kernel.nearest })
    .png()
    .toFile(dest);
  console.log('boss', i, '→', manifest.bosses[String(i)]);
}

let n = 0;
for (const g of manifest.gear) {
  const tier = Number(g.key.split(':')[1] || 0);
  await enrichFile(g.src, { tier, blood: tier >= 5 });
  n++;
}
for (const [z, row] of manifest.monsters.entries()) {
  for (const src of row) {
    await enrichFile(src, { tier: z, blood: true });
    n++;
  }
}
for (const src of Object.values(manifest.relics)) {
  await enrichFile(src, { tier: 8 });
  n++;
}
for (const [key, src] of Object.entries(manifest.materials)) {
  const z = Number(key.split(':')[1] || 0);
  await enrichFile(src, { tier: z });
  n++;
}
for (let i = 0; i < 10; i++) await importBoss(i);
console.log('enriched', n, '+ bosses 10');

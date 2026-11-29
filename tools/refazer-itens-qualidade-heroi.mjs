/**
 * Refaz sprites de gear com qualidade alinhada aos heróis.
 * Fonte: folhas 3×3 geradas (estilo personagem) + fixes pontuais.
 * Derivados: 10 tiers por peça via grade de metal/ornamento.
 * Descarta PNGs de gear antigos após reapontar o catálogo.
 */
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const sharp = createRequire(import.meta.url)(path.join(__dirname, 'node_modules/sharp'));
const OUT = 96;
const SRC = path.join(root, 'assets/images/gear-source');
const IMG = path.join(root, 'assets/images');
const ART = path.join(root, 'js/52-scene-art.js');

const SLOTS = ['weapon', 'head', 'armor', 'offhand', 'hands', 'legs', 'feet', 'ring', 'accessory'];
const CLASSES = ['war', 'ranger', 'mage', 'cleric'];
const SHEETS = {
  war: 'gear-sheet-war.jpg',
  ranger: 'gear-sheet-ranger.jpg',
  mage: 'gear-sheet-mage.jpg',
  cleric: 'gear-sheet-cleric.jpg'
};

function hashName(buf) {
  return crypto.createHash('sha1').update(buf).digest('hex').slice(0, 20) + '.png';
}

async function loadRgba(file) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: Buffer.from(data), w: info.width, h: info.height };
}

function isBg(r, g, b, a) {
  if (a < 12) return true;
  const max = Math.max(r, g, b);
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return max < 28 && lum < 22;
}

function killBg(data) {
  for (let i = 0; i < data.length; i += 4) {
    if (isBg(data[i], data[i + 1], data[i + 2], data[i + 3])) {
      data[i] = data[i + 1] = data[i + 2] = data[i + 3] = 0;
    }
  }
}

function findBlobs(data, w, h) {
  const seen = new Uint8Array(w * h);
  const blobs = [];
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i0 = y * w + x;
    if (seen[i0] || data[i0 * 4 + 3] < 20) continue;
    const q = [i0];
    seen[i0] = 1;
    let minX = x, maxX = x, minY = y, maxY = y, n = 0;
    while (q.length) {
      const i = q.pop();
      const px = i % w, py = (i / w) | 0;
      n++;
      if (px < minX) minX = px; if (px > maxX) maxX = px;
      if (py < minY) minY = py; if (py > maxY) maxY = py;
      for (const [dx, dy] of dirs) {
        const nx = px + dx, ny = py + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const ni = ny * w + nx;
        if (seen[ni] || data[ni * 4 + 3] < 20) continue;
        seen[ni] = 1;
        q.push(ni);
      }
    }
    if (n < 180) continue;
    blobs.push({ minX, maxX, minY, maxY, n, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 });
  }
  return blobs;
}

function pickNine(blobs, w, h) {
  // Prefer largest blobs, then sort into 3×3 reading order.
  const sorted = [...blobs].sort((a, b) => b.n - a.n).slice(0, 12);
  if (sorted.length < 9) throw new Error(`só ${sorted.length} blobs`);
  const top9 = sorted.slice(0, 9).sort((a, b) => a.cy - b.cy || a.cx - b.cx);
  const rows = [[], [], []];
  for (const b of top9) {
    const row = Math.min(2, Math.floor((b.cy / h) * 3));
    rows[row].push(b);
  }
  // Rebalance if uneven
  const flat = top9.slice().sort((a, b) => a.cy - b.cy || a.cx - b.cx);
  const byRow = [[], [], []];
  for (let i = 0; i < 9; i++) byRow[Math.floor(i / 3)].push(flat[i]);
  // Actually: cluster by Y into 3 bands
  const ys = flat.map(b => b.cy).sort((a, b) => a - b);
  const yCuts = [(ys[2] + ys[3]) / 2, (ys[5] + ys[6]) / 2];
  const bands = [[], [], []];
  for (const b of flat) {
    const band = b.cy < yCuts[0] ? 0 : b.cy < yCuts[1] ? 1 : 2;
    bands[band].push(b);
  }
  const out = [];
  for (const band of bands) {
    band.sort((a, b) => a.cx - b.cx);
    if (band.length !== 3) {
      // fallback: use byRow
      return byRow.flatMap(r => r.sort((a, b) => a.cx - b.cx));
    }
    out.push(...band);
  }
  return out;
}

async function cropBlob(data, w, h, blob) {
  const pad = 4;
  const x0 = Math.max(0, blob.minX - pad);
  const y0 = Math.max(0, blob.minY - pad);
  const x1 = Math.min(w - 1, blob.maxX + pad);
  const y1 = Math.min(h - 1, blob.maxY + pad);
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1;
  const raw = Buffer.alloc(cw * ch * 4);
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    const si = ((y0 + y) * w + (x0 + x)) * 4;
    const di = (y * cw + x) * 4;
    raw[di] = data[si]; raw[di + 1] = data[si + 1]; raw[di + 2] = data[si + 2]; raw[di + 3] = data[si + 3];
  }
  // Fit into OUT×OUT with NN, keep aspect, center
  const scale = Math.min((OUT - 8) / cw, (OUT - 8) / ch);
  const nw = Math.max(1, Math.round(cw * scale));
  const nh = Math.max(1, Math.round(ch * scale));
  const resized = await sharp(raw, { raw: { width: cw, height: ch, channels: 4 } })
    .resize(nw, nh, { kernel: sharp.kernel.nearest })
    .raw()
    .toBuffer();
  const canvas = Buffer.alloc(OUT * OUT * 4);
  const ox = ((OUT - nw) / 2) | 0, oy = ((OUT - nh) / 2) | 0;
  for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
    const si = (y * nw + x) * 4;
    if (resized[si + 3] < 8) continue;
    const di = ((oy + y) * OUT + (ox + x)) * 4;
    canvas[di] = resized[si];
    canvas[di + 1] = resized[si + 1];
    canvas[di + 2] = resized[si + 2];
    canvas[di + 3] = resized[si + 3];
  }
  outline(canvas, OUT, OUT);
  return canvas;
}

function outline(buf, w, h) {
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

function tierGrade(src, tier) {
  const buf = Buffer.from(src);
  const glow = tier >= 8
    ? [123, 92, 255]
    : tier >= 6
      ? [240, 140, 50]
      : tier >= 3
        ? [200, 160, 70]
        : null;
  const metalBoost = 1 + tier * 0.018;
  const warm = tier * 1.2;
  for (let i = 0; i < buf.length; i += 4) {
    if (buf[i + 3] < 8) continue;
    let r = buf[i], g = buf[i + 1], b = buf[i + 2];
    // crush mid-brights toward cold iron, then warm with tier
    r = Math.min(255, Math.round(r * metalBoost + warm));
    g = Math.min(255, Math.round(g * (0.97 + tier * 0.004)));
    b = Math.min(255, Math.round(b * (0.95 + (tier >= 8 ? 0.08 : 0))));
    if (tier >= 5) {
      const spark = ((i / 4) * 17 + tier * 31) % 97;
      if (spark < 2 + tier) {
        r = Math.min(255, r + 40); g = Math.min(255, g + 28); b = Math.min(255, b + 10);
      }
    }
    buf[i] = r; buf[i + 1] = g; buf[i + 2] = b;
  }
  if (glow && tier >= 3) {
    const cx = OUT / 2, cy = OUT / 2;
    const rad = 28 + tier;
    for (let y = 0; y < OUT; y++) for (let x = 0; x < OUT; x++) {
      const i = (y * OUT + x) * 4;
      if (buf[i + 3] > 20) continue;
      const d = Math.hypot(x - cx, y - cy);
      if (d > rad || d < rad - 4) continue;
      // sparse arc ornament
      const ang = Math.atan2(y - cy, x - cx);
      if ((Math.sin(ang * (3 + (tier % 3)) + tier) + 1) / 2 < 0.55) continue;
      const a = Math.round(90 + tier * 8);
      buf[i] = glow[0]; buf[i + 1] = glow[1]; buf[i + 2] = glow[2]; buf[i + 3] = a;
    }
  }
  outline(buf, OUT, OUT);
  return buf;
}

async function encodePng(raw) {
  return sharp(raw, { raw: { width: OUT, height: OUT, channels: 4 } }).png().toBuffer();
}

async function sliceSheet(file) {
  // Grade fixa 3×3: mais estável que blobs (objetos aninhados/assinados trocam de ordem).
  const { data, w, h } = await loadRgba(file);
  killBg(data);
  const cells = [];
  const cw = Math.floor(w / 3), ch = Math.floor(h / 3);
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const x0 = col * cw, y0 = row * ch;
      const x1 = col === 2 ? w - 1 : x0 + cw - 1;
      const y1 = row === 2 ? h - 1 : y0 + ch - 1;
      // Blob dominante dentro da célula
      const cellW = x1 - x0 + 1, cellH = y1 - y0 + 1;
      const cell = Buffer.alloc(cellW * cellH * 4);
      for (let y = 0; y < cellH; y++) for (let x = 0; x < cellW; x++) {
        const si = ((y0 + y) * w + (x0 + x)) * 4;
        const di = (y * cellW + x) * 4;
        cell[di] = data[si]; cell[di + 1] = data[si + 1]; cell[di + 2] = data[si + 2]; cell[di + 3] = data[si + 3];
      }
      const blobs = findBlobs(cell, cellW, cellH).sort((a, b) => b.n - a.n);
      if (!blobs.length) throw new Error(`${path.basename(file)} célula vazia ${row},${col}`);
      // Ajusta blob para coords da célula
      const b = blobs[0];
      cells.push(await cropBlob(cell, cellW, cellH, b));
    }
  }
  return cells;
}

async function slicePair(file) {
  const { data, w, h } = await loadRgba(file);
  killBg(data);
  const blobs = findBlobs(data, w, h).sort((a, b) => a.cx - b.cx || b.n - a.n);
  const top = blobs.filter(b => b.n > 200).sort((a, b) => a.cx - b.cx);
  if (!top.length) throw new Error('fix vazio: ' + file);
  const cells = [];
  for (const b of top.slice(0, 2)) cells.push(await cropBlob(data, w, h, b));
  return cells;
}

async function sliceOne(file) {
  const { data, w, h } = await loadRgba(file);
  killBg(data);
  const blobs = findBlobs(data, w, h).sort((a, b) => b.n - a.n);
  if (!blobs.length) throw new Error('fix vazio: ' + file);
  return cropBlob(data, w, h, blobs[0]);
}

async function main() {
  const bases = {}; // class -> slot -> raw 96 rgba
  for (const cls of CLASSES) {
    const cells = await sliceSheet(path.join(SRC, SHEETS[cls]));
    bases[cls] = Object.fromEntries(SLOTS.map((sl, i) => [sl, cells[i]]));
    console.log('sliced', cls, SLOTS.map((sl, i) => `${sl}:${cells[i] ? 'ok' : '?'}`).join(' '));
  }

  // Fixes pontuais (folhas erraram pés/anel/cajado em alguns packs)
  const warFix = await slicePair(path.join(SRC, 'gear-fix-war.jpg'));
  if (warFix[0]) bases.war.feet = warFix[0];
  bases.war.ring = await sliceOne(path.join(SRC, 'gear-fix-war-ring.jpg'));
  bases.cleric.feet = await sliceOne(path.join(SRC, 'gear-fix-cleric.jpg'));
  bases.mage.weapon = await sliceOne(path.join(SRC, 'gear-fix-mage-staff.jpg'));
  console.log('applied feet/ring/staff fixes');

  // Preview debug dumps
  const dbg = path.join(SRC, 'preview');
  fs.mkdirSync(dbg, { recursive: true });
  for (const cls of CLASSES) {
    for (const sl of SLOTS) {
      const png = await encodePng(bases[cls][sl]);
      fs.writeFileSync(path.join(dbg, `${cls}-${sl}.png`), png);
    }
  }

  const art = fs.readFileSync(ART, 'utf8');
  const gear = [...art.matchAll(/"([^"]+)":\{"name":"([^"]+)","src":"([^"]+)"\}/g)].map(m => ({
    key: m[1], name: m[2], src: m[3], full: m[0]
  }));
  const oldGearSrcs = new Set(gear.map(g => g.src.replace(/^\.\//, '')));
  // Remove lote anterior deste pipeline (hashes ainda referenciados) antes de regravar
  for (const src of oldGearSrcs) {
    const abs = path.join(root, src);
    if (fs.existsSync(abs)) fs.unlinkSync(abs);
  }
  console.log('removed previous gear files', oldGearSrcs.size);

  const replacements = new Map();
  let written = 0;
  for (const g of gear) {
    const [cls, tierStr, slot] = g.key.split(':');
    const tier = Number(tierStr);
    const base = bases[cls]?.[slot];
    if (!base) throw new Error('base ausente: ' + g.key);
    const graded = tierGrade(base, tier);
    const png = await encodePng(graded);
    const fname = hashName(Buffer.concat([Buffer.from(g.key), png]));
    const rel = 'assets/images/' + fname;
    fs.writeFileSync(path.join(IMG, fname), png);
    replacements.set(g.key, { name: g.name, src: rel, old: g.src });
    written++;
  }

  // Rewrite gear block in scene-art: replace each src for known keys
  let next = art;
  for (const [key, v] of replacements) {
    const re = new RegExp(`("${key.replace(/:/g, '\\:')}"\\:\\{"name":"[^"]+","src":")[^"]+("\\})`);
    if (!re.test(next)) throw new Error('não achou key no art: ' + key);
    next = next.replace(re, `$1${v.src}$2`);
  }
  fs.writeFileSync(ART, next);

  // Collect still-referenced images
  const still = new Set();
  for (const m of next.matchAll(/assets\/images\/[a-z0-9]+\.png/g)) still.add(m[0]);

  let deleted = 0;
  for (const src of oldGearSrcs) {
    if (still.has(src)) continue;
    const abs = path.join(root, src);
    if (fs.existsSync(abs)) {
      fs.unlinkSync(abs);
      deleted++;
    }
  }

  console.log(JSON.stringify({ written, deleted, still: still.size, preview: dbg }, null, 2));
}

main().catch(e => { console.error(e); process.exit(1); });

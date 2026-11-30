/**
 * Refaz monstros (50), bosses (10) e materiais (50) no visual dos heróis.
 * Fontes: assets/images/creature-source/
 * Descarta PNGs antigos após reapontar js/52-scene-art.js
 */
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { OUT, killBg, fitToCanvas, encodePng } from './lib-sprite-polish.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const sharp = createRequire(import.meta.url)(path.join(__dirname, 'node_modules/sharp'));
const SRC = path.join(root, 'assets/images/creature-source');
const IMG = path.join(root, 'assets/images');
const ART = path.join(root, 'js/52-scene-art.js');

const MAT_ORDER = ['mob', 'mining', 'wood', 'herb', 'boss'];

function hashName(buf) {
  return crypto.createHash('sha1').update(buf).digest('hex').slice(0, 20) + '.png';
}

async function loadRgba(file) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: Buffer.from(data), w: info.width, h: info.height };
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
    if (n < 120) continue;
    blobs.push({ minX, maxX, minY, maxY, n, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 });
  }
  return blobs;
}

function opaqueBBox(data, w, h) {
  let minX = w, minY = h, maxX = 0, maxY = 0, n = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (data[(y * w + x) * 4 + 3] < 20) continue;
    n++;
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
  }
  if (n < 40) return null;
  return { minX, maxX, minY, maxY, n, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
}

async function cropBlob(data, w, h, blob) {
  const pad = 8;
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
  return fitToCanvas(raw, cw, ch, { padFit: 6 });
}

/** Grade 1×N fixa (monstros em fila) — mais estável que blobs em folhas com fill sólido. */
async function sliceRow(file, n) {
  const { data, w, h } = await loadRgba(file);
  killBg(data, w, h);
  const cells = [];
  const cw = Math.floor(w / n);
  for (let col = 0; col < n; col++) {
    const x0 = col * cw;
    const x1 = col === n - 1 ? w - 1 : x0 + cw - 1;
    const y0 = 0, y1 = h - 1;
    const cellW = x1 - x0 + 1, cellH = y1 - y0 + 1;
    const cell = Buffer.alloc(cellW * cellH * 4);
    for (let y = 0; y < cellH; y++) for (let x = 0; x < cellW; x++) {
      const si = ((y0 + y) * w + (x0 + x)) * 4;
      const di = (y * cellW + x) * 4;
      cell[di] = data[si]; cell[di + 1] = data[si + 1]; cell[di + 2] = data[si + 2]; cell[di + 3] = data[si + 3];
    }
    // Bbox opaco total: criaturas multipartidas (cajado + corpo) não perdem pedaços.
    const box = opaqueBBox(cell, cellW, cellH);
    if (!box) throw new Error(`${path.basename(file)} célula vazia col=${col}`);
    cells.push(await cropBlob(cell, cellW, cellH, box));
  }
  return cells;
}

/** Grade 2×5 fixa (materiais). */
async function sliceGrid2x5(file) {
  const { data, w, h } = await loadRgba(file);
  killBg(data, w, h);
  const cells = [];
  const cw = Math.floor(w / 5), ch = Math.floor(h / 2);
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 5; col++) {
      const x0 = col * cw, y0 = row * ch;
      const x1 = col === 4 ? w - 1 : x0 + cw - 1;
      const y1 = row === 1 ? h - 1 : y0 + ch - 1;
      const cellW = x1 - x0 + 1, cellH = y1 - y0 + 1;
      const cell = Buffer.alloc(cellW * cellH * 4);
      for (let y = 0; y < cellH; y++) for (let x = 0; x < cellW; x++) {
        const si = ((y0 + y) * w + (x0 + x)) * 4;
        const di = (y * cellW + x) * 4;
        cell[di] = data[si]; cell[di + 1] = data[si + 1]; cell[di + 2] = data[si + 2]; cell[di + 3] = data[si + 3];
      }
      const box = opaqueBBox(cell, cellW, cellH);
      if (!box) throw new Error(`${path.basename(file)} célula vazia ${row},${col}`);
      cells.push(await cropBlob(cell, cellW, cellH, box));
    }
  }
  return cells;
}

async function writeCell(key, raw, map) {
  const png = await encodePng(raw);
  const fname = hashName(Buffer.concat([Buffer.from(key), png]));
  const rel = 'assets/images/' + fname;
  fs.writeFileSync(path.join(IMG, fname), png);
  map.set(key, rel);
  return rel;
}

function replaceQuotedSrc(art, oldSrc, newSrc) {
  const needle = `"${oldSrc}"`;
  const next = `"${newSrc}"`;
  if (!art.includes(needle)) {
    // try without path quirks
    throw new Error('src não encontrado no art: ' + oldSrc);
  }
  return art.split(needle).join(next);
}

async function main() {
  const dbg = path.join(SRC, 'preview');
  fs.mkdirSync(dbg, { recursive: true });

  const monsters = [];
  for (let z = 0; z < 10; z++) {
    const cells = await sliceRow(path.join(SRC, `monsters-z${z}.jpg`), 5);
    monsters[z] = cells;
    for (let i = 0; i < 5; i++) {
      try {
        fs.writeFileSync(path.join(dbg, `mon-${z}-${i}.png`), await encodePng(cells[i]));
      } catch (e) {
        console.warn('preview skip', `mon-${z}-${i}`, e.code || e.message);
      }
    }
    console.log('monsters zone', z, 'ok');
  }

  const bosses = [];
  {
    // Prefer solos (mais detalhe); fallback para folhas 0–4 / 5–9
    let sheetA = null, sheetB = null;
    for (let z = 0; z < 10; z++) {
      const soloJpg = path.join(SRC, `boss-solo-${z}.jpg`);
      const soloPng = path.join(SRC, `boss-solo-${z}.png`);
      const solo = fs.existsSync(soloJpg) ? soloJpg : (fs.existsSync(soloPng) ? soloPng : null);
      if (solo) {
        const { data, w, h } = await loadRgba(solo);
        killBg(data, w, h);
        const box = opaqueBBox(data, w, h);
        if (!box) throw new Error('boss solo vazio: ' + solo);
        bosses[z] = await cropBlob(data, w, h, box);
        console.log('boss solo', z, path.basename(solo));
      } else {
        if (z < 5) {
          if (!sheetA) sheetA = await sliceRow(path.join(SRC, 'bosses-0-4.jpg'), 5);
          bosses[z] = sheetA[z];
        } else {
          if (!sheetB) sheetB = await sliceRow(path.join(SRC, 'bosses-5-9.jpg'), 5);
          bosses[z] = sheetB[z - 5];
        }
        console.log('boss sheet', z);
      }
    }
    for (let z = 0; z < 10; z++) {
      try { fs.writeFileSync(path.join(dbg, `boss-${z}.png`), await encodePng(bosses[z])); }
      catch (e) { console.warn('preview skip', `boss-${z}`, e.code || e.message); }
    }
    console.log('bosses ok');
  }

  const materials = {}; // key -> raw
  for (const [file, z0] of [['mats-z0-1.jpg', 0], ['mats-z2-3.jpg', 2], ['mats-z4-5.jpg', 4], ['mats-z6-7.jpg', 6], ['mats-z8-9.jpg', 8]]) {
    const cells = await sliceGrid2x5(path.join(SRC, file));
    for (let row = 0; row < 2; row++) {
      const z = z0 + row;
      for (let col = 0; col < 5; col++) {
        const kind = MAT_ORDER[col];
        const key = `${kind}:${z}`;
        materials[key] = cells[row * 5 + col];
        try { fs.writeFileSync(path.join(dbg, `mat-${kind}-${z}.png`), await encodePng(materials[key])); }
        catch (e) { console.warn('preview skip', `mat-${kind}-${z}`, e.code || e.message); }
      }
    }
    console.log('materials', file, 'ok');
  }

  let art = fs.readFileSync(ART, 'utf8');
  const monMatch = art.match(/"monsters":(\[\[.*?\]\])/s);
  const bossMatch = art.match(/"boss":(\{[^}]+\})/);
  const matMatch = art.match(/"materials":(\{[^}]+\})/);
  if (!monMatch || !bossMatch || !matMatch) throw new Error('blocos art não encontrados');

  const oldMon = JSON.parse(monMatch[1]);
  const oldBoss = JSON.parse(bossMatch[1]);
  const oldMat = JSON.parse(matMatch[1]);
  const oldSrcs = new Set([...oldMon.flat(), ...Object.values(oldBoss), ...Object.values(oldMat)]);

  // Apaga lote antigo antes de regravar
  for (const src of oldSrcs) {
    const abs = path.join(root, src);
    if (fs.existsSync(abs)) fs.unlinkSync(abs);
  }
  console.log('removed old', oldSrcs.size);

  const newMon = [];
  for (let z = 0; z < 10; z++) {
    newMon[z] = [];
    for (let i = 0; i < 5; i++) {
      const png = await encodePng(monsters[z][i]);
      const fname = hashName(Buffer.concat([Buffer.from(`mon:${z}:${i}`), png]));
      fs.writeFileSync(path.join(IMG, fname), png);
      newMon[z][i] = 'assets/images/' + fname;
    }
  }

  const newBoss = {};
  for (let z = 0; z < 10; z++) {
    const png = await encodePng(bosses[z]);
    const fname = hashName(Buffer.concat([Buffer.from(`boss:${z}`), png]));
    fs.writeFileSync(path.join(IMG, fname), png);
    newBoss[String(z)] = 'assets/images/' + fname;
  }

  const newMat = {};
  for (const [key, raw] of Object.entries(materials)) {
    const png = await encodePng(raw);
    const fname = hashName(Buffer.concat([Buffer.from(key), png]));
    fs.writeFileSync(path.join(IMG, fname), png);
    newMat[key] = 'assets/images/' + fname;
  }

  // Preserve material key order from original object as much as possible
  const matOrdered = {};
  for (const k of Object.keys(oldMat)) {
    if (!newMat[k]) throw new Error('material faltando: ' + k);
    matOrdered[k] = newMat[k];
  }

  art = art.replace(monMatch[0], `"monsters":${JSON.stringify(newMon)}`);
  art = art.replace(bossMatch[0], `"boss":${JSON.stringify(newBoss)}`);
  art = art.replace(matMatch[0], `"materials":${JSON.stringify(matOrdered)}`);
  fs.writeFileSync(ART, art);

  console.log(JSON.stringify({
    monsters: newMon.flat().length,
    bosses: Object.keys(newBoss).length,
    materials: Object.keys(matOrdered).length,
    preview: dbg
  }, null, 2));
}

main().catch(e => { console.error(e); process.exit(1); });

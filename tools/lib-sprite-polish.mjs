/**
 * Pós-processamento 96×96 — silhueta SÓLIDA (sem furo / alpha “incompleto”).
 */
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const sharp = createRequire(import.meta.url)(path.join(__dirname, 'node_modules/sharp'));

export const OUT = 96;

export function isBg(r, g, b, a) {
  if (a < 40) return true;
  return Math.max(r, g, b) < 14;
}

/**
 * Fundo: só preto ABSOLUTO / alpha baixo ligados à borda.
 * Limiar frouxo furava metal/sombra escura (JPEG) e gerava “sprite incompleta”.
 */
export function killBg(data, w, h) {
  const pureBg = (p) => {
    if (data[p + 3] < 30) return true;
    return data[p] <= 6 && data[p + 1] <= 6 && data[p + 2] <= 6;
  };
  if (w == null || h == null) {
    for (let i = 0; i < data.length; i += 4) {
      if (pureBg(i)) data[i] = data[i + 1] = data[i + 2] = data[i + 3] = 0;
    }
    return;
  }
  const n = w * h;
  const mark = new Uint8Array(n);
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const q = [];
  for (let x = 0; x < w; x++) q.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) q.push(y * w, y * w + (w - 1));
  while (q.length) {
    const i = q.pop();
    if (mark[i] || !pureBg(i * 4)) continue;
    mark[i] = 1;
    const px = i % w, py = (i / w) | 0;
    for (const [dx, dy] of dirs) {
      const nx = px + dx, ny = py + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      q.push(ny * w + nx);
    }
  }
  for (let i = 0; i < n; i++) {
    if (!mark[i]) continue;
    const p = i * 4;
    data[p] = data[p + 1] = data[p + 2] = data[p + 3] = 0;
  }
  // JPEG “quase preto” no fundo (não puro) — só se ainda ligado à borda e muito escuro
  const soft = new Uint8Array(n);
  const q2 = [];
  for (let x = 0; x < w; x++) {
    if (!mark[x]) q2.push(x);
    if (!mark[(h - 1) * w + x]) q2.push((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    if (!mark[y * w]) q2.push(y * w);
    if (!mark[y * w + w - 1]) q2.push(y * w + w - 1);
  }
  while (q2.length) {
    const i = q2.pop();
    if (soft[i] || mark[i]) continue;
    const p = i * 4;
    const mx = Math.max(data[p], data[p + 1], data[p + 2]);
    // só cinza bem escuro sem croma (fundo JPEG), nunca marrom/metal
    const chroma = Math.max(data[p], data[p + 1], data[p + 2]) - Math.min(data[p], data[p + 1], data[p + 2]);
    if (data[p + 3] >= 30 && (mx > 14 || chroma > 8)) continue;
    soft[i] = 1;
    const px = i % w, py = (i / w) | 0;
    for (const [dx, dy] of dirs) {
      const nx = px + dx, ny = py + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      q2.push(ny * w + nx);
    }
  }
  for (let i = 0; i < n; i++) {
    if (!soft[i]) continue;
    const p = i * 4;
    data[p] = data[p + 1] = data[p + 2] = data[p + 3] = 0;
  }
}

export function hardenAlpha(data, thresh = 80) {
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < thresh) {
      data[i] = data[i + 1] = data[i + 2] = data[i + 3] = 0;
    } else {
      data[i + 3] = 255;
    }
  }
}

function maskOf(data, w, h) {
  const m = new Uint8Array(w * h);
  for (let i = 0; i < m.length; i++) m[i] = data[i * 4 + 3] >= 128 ? 1 : 0;
  return m;
}

function dilate(mask, w, h) {
  const out = new Uint8Array(mask.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let on = 0;
    for (let dy = -1; dy <= 1 && !on; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      if (mask[ny * w + nx]) { on = 1; break; }
    }
    out[y * w + x] = on;
  }
  return out;
}

function erode(mask, w, h) {
  const out = new Uint8Array(mask.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let on = 1;
    for (let dy = -1; dy <= 1 && on; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) { on = 0; break; }
      if (!mask[ny * w + nx]) { on = 0; break; }
    }
    out[y * w + x] = on;
  }
  return out;
}

/** Fecha furinhos: dilata N vezes e erode N vezes. */
function morphClose(mask, w, h, radius = 2) {
  let m = mask;
  for (let i = 0; i < radius; i++) m = dilate(m, w, h);
  for (let i = 0; i < radius; i++) m = erode(m, w, h);
  return m;
}

/** Marca exterior (transparente ligado à borda); o resto opaco vira “corpo”. */
function exteriorMask(mask, w, h) {
  const n = w * h;
  const ext = new Uint8Array(n);
  const q = [];
  for (let x = 0; x < w; x++) {
    if (!mask[x]) q.push(x);
    if (!mask[(h - 1) * w + x]) q.push((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    if (!mask[y * w]) q.push(y * w);
    if (!mask[y * w + w - 1]) q.push(y * w + w - 1);
  }
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  while (q.length) {
    const i = q.pop();
    if (ext[i]) continue;
    ext[i] = 1;
    const px = i % w, py = (i / w) | 0;
    for (const [dx, dy] of dirs) {
      const nx = px + dx, ny = py + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const ni = ny * w + nx;
      if (ext[ni] || mask[ni]) continue;
      q.push(ni);
    }
  }
  return ext;
}

function sampleNeighbor(data, w, h, x, y) {
  let r = 0, g = 0, b = 0, c = 0;
  for (let rad = 1; rad <= 6 && !c; rad++) {
    for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const p = (ny * w + nx) * 4;
      if (data[p + 3] < 128) continue;
      r += data[p]; g += data[p + 1]; b += data[p + 2]; c++;
    }
  }
  if (!c) return [42, 36, 32];
  return [(r / c) | 0, (g / c) | 0, (b / c) | 0];
}

/** Median 3×3 só em pixels opacos — remove sal-e-pimenta (parece furo). */
export function medianDenoise(data, w, h) {
  const src = Buffer.from(data);
  const dirs = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) dirs.push([dx, dy]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (src[i + 3] < 128) continue;
    const rs = [], gs = [], bs = [];
    for (const [dx, dy] of dirs) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const p = (ny * w + nx) * 4;
      if (src[p + 3] < 128) continue;
      rs.push(src[p]); gs.push(src[p + 1]); bs.push(src[p + 2]);
    }
    if (rs.length < 3) continue;
    rs.sort((a, b) => a - b);
    gs.sort((a, b) => a - b);
    bs.sort((a, b) => a - b);
    const m = (rs.length / 2) | 0;
    data[i] = rs[m]; data[i + 1] = gs[m]; data[i + 2] = bs[m]; data[i + 3] = 255;
  }
}

/**
 * Solidifica: fecha máscara ANTES do flood (senão dither vaza o fundo para dentro),
 * preenche buracos, pinta pixels novos.
 */
export function solidify(data, w, h, { closeRadius = 3 } = {}) {
  hardenAlpha(data, 64);
  let mask = maskOf(data, w, h);
  // dilata primeiro para selar checkerboard/dither, depois fecha
  for (let i = 0; i < Math.max(1, closeRadius - 1); i++) mask = dilate(mask, w, h);
  mask = morphClose(mask, w, h, closeRadius);
  const ext = exteriorMask(mask, w, h);
  // corpo = tudo que não é exterior
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    const p = i * 4;
    if (!ext[i]) {
      // deve ser opaco
      if (data[p + 3] < 128) {
        const [r, g, b] = sampleNeighbor(data, w, h, x, y);
        data[p] = r; data[p + 1] = g; data[p + 2] = b;
      }
      data[p + 3] = 255;
    } else {
      data[p] = data[p + 1] = data[p + 2] = data[p + 3] = 0;
    }
  }
}

/** Remove só poeira minúscula (não quebra galhos/pernas). */
export function removeDust(data, w, h, minPixels = 10) {
  const n = w * h;
  const seen = new Uint8Array(n);
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i0 = y * w + x;
    if (seen[i0] || data[i0 * 4 + 3] < 128) continue;
    const q = [i0];
    seen[i0] = 1;
    const cells = [i0];
    while (q.length) {
      const i = q.pop();
      const px = i % w, py = (i / w) | 0;
      for (const [dx, dy] of dirs) {
        const nx = px + dx, ny = py + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const ni = ny * w + nx;
        if (seen[ni] || data[ni * 4 + 3] < 128) continue;
        seen[ni] = 1;
        q.push(ni);
        cells.push(ni);
      }
    }
    if (cells.length < minPixels) {
      for (const i of cells) {
        const p = i * 4;
        data[p] = data[p + 1] = data[p + 2] = data[p + 3] = 0;
      }
    }
  }
}

export function outline(buf, w = OUT, h = OUT) {
  const src = Buffer.from(buf);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (src[i + 3] > 128) continue;
    let near = false;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      if (src[((ny * w + nx) * 4) + 3] > 128) { near = true; break; }
    }
    if (near) {
      buf[i] = 10; buf[i + 1] = 8; buf[i + 2] = 9; buf[i + 3] = 255;
    }
  }
}

export function quantizeOpaque(data, levels = 16) {
  const step = 255 / (levels - 1);
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    data[i] = Math.round(data[i] / step) * step;
    data[i + 1] = Math.round(data[i + 1] / step) * step;
    data[i + 2] = Math.round(data[i + 2] / step) * step;
    data[i + 3] = 255;
  }
}

/**
 * Underpaint: pixels opacos muito escuros viram “furo” no combate escuro.
 * Eleva o piso de luminância misturando com a cor mediana do corpo.
 */
export function underpaintBody(data, w, h, { floorLum = 48 } = {}) {
  const samples = [];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    const lum = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    if (lum >= 40 && lum <= 160) samples.push([data[i], data[i + 1], data[i + 2], lum]);
  }
  let br = 70, bg = 58, bb = 50;
  if (samples.length) {
    samples.sort((a, b) => a[3] - b[3]);
    const m = samples[(samples.length / 2) | 0];
    br = Math.max(48, Math.round(m[0] * 0.75));
    bg = Math.max(42, Math.round(m[1] * 0.75));
    bb = Math.max(38, Math.round(m[2] * 0.75));
  }
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    const lum = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    if (lum >= floorLum) continue;
    // quanto mais escuro, mais puxa para o piso do corpo
    const t = 1 - lum / floorLum;
    const mix = 0.55 + t * 0.4;
    data[i] = Math.round(data[i] * (1 - mix) + br * mix);
    data[i + 1] = Math.round(data[i + 1] * (1 - mix) + bg * mix);
    data[i + 2] = Math.round(data[i + 2] * (1 - mix) + bb * mix);
    data[i + 3] = 255;
  }
}

export async function fitToCanvas(raw, cw, ch, { padFit = 6, closeRadius = 4 } = {}) {
  // eleva “quase preto” de JPEG antes de solidificar (evita lace)
  for (let i = 0; i < raw.length; i += 4) {
    if (raw[i + 3] < 40) continue;
    const mx = Math.max(raw[i], raw[i + 1], raw[i + 2]);
    if (mx > 0 && mx < 20) {
      raw[i] = Math.max(raw[i], 34);
      raw[i + 1] = Math.max(raw[i + 1], 30);
      raw[i + 2] = Math.max(raw[i + 2], 28);
      raw[i + 3] = 255;
    }
  }
  hardenAlpha(raw, 48);
  solidify(raw, cw, ch, { closeRadius });
  medianDenoise(raw, cw, ch);
  underpaintBody(raw, cw, ch, { floorLum: 64 });
  removeDust(raw, cw, ch, 16);

  const scale = Math.min((OUT - padFit) / cw, (OUT - padFit) / ch);
  const nw = Math.max(1, Math.round(cw * scale));
  const nh = Math.max(1, Math.round(ch * scale));

  const resized = await sharp(raw, { raw: { width: cw, height: ch, channels: 4 } })
    .resize(nw, nh, { kernel: sharp.kernel.nearest })
    .ensureAlpha()
    .raw()
    .toBuffer();

  const canvas = Buffer.alloc(OUT * OUT * 4);
  const ox = ((OUT - nw) / 2) | 0;
  const oy = ((OUT - nh) / 2) | 0;
  for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
    const si = (y * nw + x) * 4;
    if (resized[si + 3] < 128) continue;
    const di = ((oy + y) * OUT + (ox + x)) * 4;
    canvas[di] = resized[si];
    canvas[di + 1] = resized[si + 1];
    canvas[di + 2] = resized[si + 2];
    canvas[di + 3] = 255;
  }

  solidify(canvas, OUT, OUT, { closeRadius: 2 });
  medianDenoise(canvas, OUT, OUT);
  underpaintBody(canvas, OUT, OUT, { floorLum: 68 });
  removeDust(canvas, OUT, OUT, 10);
  quantizeOpaque(canvas, 10);
  underpaintBody(canvas, OUT, OUT, { floorLum: 60 });
  // contorno por último — único lugar permitido ficar bem escuro
  outline(canvas);
  hardenAlpha(canvas, 128);
  return canvas;
}

export async function encodePng(raw, size = OUT) {
  return sharp(raw, { raw: { width: size, height: size, channels: 4 } }).png().toBuffer();
}

// compat com imports antigos
export function despill(data) { hardenAlpha(data, 80); }
export function refineColors() {}
export function rimLight() {}

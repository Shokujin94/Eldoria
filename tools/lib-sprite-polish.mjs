/**
 * Pós-processamento 96×96 — preserva detalhe; aonde haveria transparência,
 * preenche com cores escuras do tema (não vira blob sólido).
 */
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const sharp = createRequire(import.meta.url)(path.join(__dirname, 'node_modules/sharp'));

export const OUT = 96;
/** Preenchimento escuro padrão (void / ferro gasto). */
export const DARK_FILL = [34, 28, 26];

export function isBg(r, g, b, a) {
  if (a < 28) return true;
  return r <= 6 && g <= 6 && b <= 6;
}

/** Remove só fundo preto absoluto ligado à borda. */
export function killBg(data, w, h) {
  const pure = (p) => data[p + 3] < 28 || (data[p] <= 6 && data[p + 1] <= 6 && data[p + 2] <= 6);
  if (w == null || h == null) {
    for (let i = 0; i < data.length; i += 4) {
      if (pure(i)) data[i] = data[i + 1] = data[i + 2] = data[i + 3] = 0;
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
    if (mark[i] || !pure(i * 4)) continue;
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
}

function dilateMask(mask, w, h, times = 1) {
  let cur = mask;
  const dirs = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) dirs.push([dx, dy]);
  for (let t = 0; t < times; t++) {
    const next = new Uint8Array(cur.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let on = 0;
      for (const [dx, dy] of dirs) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        if (cur[ny * w + nx]) { on = 1; break; }
      }
      next[y * w + x] = on;
    }
    cur = next;
  }
  return cur;
}

function sampleDark(data, w, h, x, y) {
  let r = 0, g = 0, b = 0, c = 0;
  for (let rad = 1; rad <= 4 && c < 4; rad++) {
    for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const p = (ny * w + nx) * 4;
      if (data[p + 3] < 160) continue;
      const lum = 0.2126 * data[p] + 0.7152 * data[p + 1] + 0.0722 * data[p + 2];
      // prefere vizinhos escuros/médios (não highlight)
      if (lum > 140) continue;
      r += data[p]; g += data[p + 1]; b += data[p + 2]; c++;
    }
  }
  if (!c) return DARK_FILL.slice();
  // escurece um pouco o sample para ler como “sombra de preenchimento”
  return [
    Math.max(DARK_FILL[0], Math.round((r / c) * 0.72)),
    Math.max(DARK_FILL[1], Math.round((g / c) * 0.72)),
    Math.max(DARK_FILL[2], Math.round((b / c) * 0.72))
  ];
}

function erodeMask(mask, w, h, times = 1) {
  let cur = mask;
  for (let t = 0; t < times; t++) {
    const next = new Uint8Array(cur.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let on = 1;
      for (let dy = -1; dy <= 1 && on; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) { on = 0; break; }
        if (!cur[ny * w + nx]) { on = 0; break; }
      }
      next[y * w + x] = on;
    }
    cur = next;
  }
  return cur;
}

/**
 * Onde seria transparente (furo / dither) DENTRO da silhueta → cor escura.
 * Morph-close só define a região a preencher; cores opacas existentes ficam.
 */
export function fillHolesWithDark(data, w, h) {
  const n = w * h;
  const opaque = new Uint8Array(n);
  for (let i = 0; i < n; i++) opaque[i] = data[i * 4 + 3] >= 120 ? 1 : 0;

  // fecha checkerboard: dilata 3, erode 2 (preenche furos sem inchamento forte)
  let closed = dilateMask(opaque, w, h, 3);
  closed = erodeMask(closed, w, h, 2);

  // também: pixels transparentes com ≥2 vizinhos opacos (fecha residual)
  const neighborFill = new Uint8Array(n);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    if (opaque[i]) continue;
    let nOp = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      if (opaque[(y + dy) * w + (x + dx)]) nOp++;
    }
    if (nOp >= 2) neighborFill[i] = 1;
  }

  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    const p = i * 4;
    const shouldFill = (closed[i] || neighborFill[i]) && data[p + 3] < 220;
    if (shouldFill) {
      const [r, g, b] = sampleDark(data, w, h, x, y);
      data[p] = r; data[p + 1] = g; data[p + 2] = b; data[p + 3] = 255;
      continue;
    }
    if (data[p + 3] >= 120) {
      data[p + 3] = 255;
      // quase-preto no interior (lê como furo no combate) → eleva para dark fill
      const lum = 0.2126 * data[p] + 0.7152 * data[p + 1] + 0.0722 * data[p + 2];
      if (closed[i] && lum < 14) {
        data[p] = DARK_FILL[0];
        data[p + 1] = DARK_FILL[1];
        data[p + 2] = DARK_FILL[2];
      }
    } else {
      data[p] = data[p + 1] = data[p + 2] = data[p + 3] = 0;
    }
  }

  // 2ª passagem vizinhos (propaga fill no dither)
  for (let pass = 0; pass < 2; pass++) {
    const snap = Buffer.from(data);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const p = i * 4;
      if (snap[p + 3] >= 200) continue;
      let nOp = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        if (snap[((y + dy) * w + (x + dx)) * 4 + 3] >= 200) nOp++;
      }
      if (nOp >= 3) {
        const [r, g, b] = sampleDark(snap, w, h, x, y);
        data[p] = r; data[p + 1] = g; data[p + 2] = b; data[p + 3] = 255;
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

export function hardenAlpha(data, thresh = 128) {
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < thresh) {
      data[i] = data[i + 1] = data[i + 2] = data[i + 3] = 0;
    } else {
      data[i + 3] = 255;
    }
  }
}

export async function fitToCanvas(raw, cw, ch, { padFit = 8 } = {}) {
  fillHolesWithDark(raw, cw, ch);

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
    if (resized[si + 3] < 40) continue;
    const di = ((oy + y) * OUT + (ox + x)) * 4;
    canvas[di] = resized[si];
    canvas[di + 1] = resized[si + 1];
    canvas[di + 2] = resized[si + 2];
    canvas[di + 3] = resized[si + 3];
  }

  fillHolesWithDark(canvas, OUT, OUT);
  outline(canvas);
  hardenAlpha(canvas, 128);
  return canvas;
}

export async function encodePng(raw, size = OUT) {
  return sharp(raw, { raw: { width: size, height: size, channels: 4 } }).png().toBuffer();
}

// compat imports legados nos scripts
export function despill(data, w, h) { fillHolesWithDark(data, w || OUT, h || OUT); }
export function refineColors() {}
export function rimLight() {}
export function solidify(data, w, h) { fillHolesWithDark(data, w, h); }
export function underpaintBody() {}
export function medianDenoise() {}
export function quantizeOpaque() {}
export function removeDust() {}

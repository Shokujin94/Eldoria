/**
 * Pós-processamento compartilhado — refino de sprites 96×96.
 * Preserva silhueta legível em image-rendering:pixelated.
 */
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const sharp = createRequire(import.meta.url)(path.join(__dirname, 'node_modules/sharp'));

export const OUT = 96;

export function isBg(r, g, b, a) {
  if (a < 12) return true;
  const max = Math.max(r, g, b);
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // fundo preto / cinza quase preto de geração
  return max < 32 && lum < 24;
}

export function killBg(data) {
  for (let i = 0; i < data.length; i += 4) {
    if (isBg(data[i], data[i + 1], data[i + 2], data[i + 3])) {
      data[i] = data[i + 1] = data[i + 2] = data[i + 3] = 0;
    }
  }
}

/** Remove franja cinza/semi-transparente na borda do alpha. */
export function despill(data, w, h) {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    const a = data[i + 3];
    if (a === 0 || a >= 240) continue;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    // semi-pixels escuros de anti-alias do fundo → corta
    if (lum < 40 && a < 160) {
      data[i + 3] = 0;
      continue;
    }
    // reforça alpha médio para evitar glow sujo
    if (a > 80 && a < 200 && lum > 35) data[i + 3] = Math.min(255, a + 40);
  }
}

export function outline(buf, w = OUT, h = OUT) {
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
    if (near) {
      buf[i] = 10; buf[i + 1] = 8; buf[i + 2] = 9; buf[i + 3] = 255;
    }
  }
}

/** Micro-rim claro no interior da silhueta (lida como volume). */
export function rimLight(buf, w = OUT, h = OUT) {
  const src = Buffer.from(buf);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = (y * w + x) * 4;
    if (src[i + 3] < 40) continue;
    // pixel interior com vizinho vazio à esquerda/acima → highlight
    const leftA = src[((y * w + (x - 1)) * 4) + 3];
    const upA = src[(((y - 1) * w + x) * 4) + 3];
    if (leftA < 20 || upA < 20) {
      buf[i] = Math.min(255, buf[i] + 22);
      buf[i + 1] = Math.min(255, buf[i + 1] + 18);
      buf[i + 2] = Math.min(255, buf[i + 2] + 14);
    }
  }
}

/** Contraste local suave + saturação controlada. */
export function refineColors(buf) {
  for (let i = 0; i < buf.length; i += 4) {
    if (buf[i + 3] < 8) continue;
    let r = buf[i], g = buf[i + 1], b = buf[i + 2];
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    // S-curve leve
    const t = lum / 255;
    const s = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    const target = s * 255;
    const d = (target - lum) * 0.35;
    r = Math.max(0, Math.min(255, r + d));
    g = Math.max(0, Math.min(255, g + d));
    b = Math.max(0, Math.min(255, b + d));
    // puxa saturação um pouco nos meios-tons (materiais legíveis)
    const ml = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (ml > 28 && ml < 200) {
      const sat = 1.08;
      r = Math.max(0, Math.min(255, ml + (r - ml) * sat));
      g = Math.max(0, Math.min(255, ml + (g - ml) * sat));
      b = Math.max(0, Math.min(255, ml + (b - ml) * sat));
    }
    buf[i] = Math.round(r);
    buf[i + 1] = Math.round(g);
    buf[i + 2] = Math.round(b);
  }
}

/**
 * Encaixa blob em OUT×OUT com lanczos + unsharp (mais refino que nearest puro).
 */
export async function fitToCanvas(raw, cw, ch, { padFit = 8 } = {}) {
  despill(raw, cw, ch);
  const scale = Math.min((OUT - padFit) / cw, (OUT - padFit) / ch);
  const nw = Math.max(1, Math.round(cw * scale));
  const nh = Math.max(1, Math.round(ch * scale));
  // Upscale intermediário se a célula for pequena demais — preserva microdetalhe
  let pipeline = sharp(raw, { raw: { width: cw, height: ch, channels: 4 } });
  if (Math.max(cw, ch) < OUT * 1.2) {
    const mid = Math.max(OUT * 2, Math.max(cw, ch) * 2);
    const ms = Math.min(mid / cw, mid / ch);
    const mw = Math.max(1, Math.round(cw * ms));
    const mh = Math.max(1, Math.round(ch * ms));
    pipeline = pipeline.resize(mw, mh, { kernel: sharp.kernel.lanczos3 });
  }
  const resized = await pipeline
    .resize(nw, nh, { kernel: sharp.kernel.lanczos3 })
    .sharpen({ sigma: 0.7, m1: 0.6, m2: 2.2 })
    .ensureAlpha()
    .raw()
    .toBuffer();
  const canvas = Buffer.alloc(OUT * OUT * 4);
  const ox = ((OUT - nw) / 2) | 0;
  const oy = ((OUT - nh) / 2) | 0;
  for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
    const si = (y * nw + x) * 4;
    if (resized[si + 3] < 10) continue;
    const di = ((oy + y) * OUT + (ox + x)) * 4;
    canvas[di] = resized[si];
    canvas[di + 1] = resized[si + 1];
    canvas[di + 2] = resized[si + 2];
    canvas[di + 3] = resized[si + 3];
  }
  despill(canvas, OUT, OUT);
  refineColors(canvas);
  rimLight(canvas);
  outline(canvas);
  return canvas;
}

export async function encodePng(raw, size = OUT) {
  return sharp(raw, { raw: { width: size, height: size, channels: 4 } }).png().toBuffer();
}

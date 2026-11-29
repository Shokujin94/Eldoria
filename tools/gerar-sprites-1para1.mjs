/**
 * Regenera sprites 96×96 do zero (lógica 48×48 ×2 NN).
 * Famílias: gear (360), monstros (50), materiais (50), relíquias (10).
 * Bosses: preservados (já importados com arte dedicada).
 */
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import crypto from 'crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const SIZE = 48;
const SCALE = 2;
const OUT = SIZE * SCALE;

const s = fs.readFileSync(path.join(root, 'js/52-scene-art.js'), 'utf8');
const gear = [...s.matchAll(/"([^"]+)":\{"name":"([^"]+)","src":"([^"]+)"\}/g)].map(m => ({
  key: m[1], name: m[2], src: m[3]
}));
const monsters = JSON.parse(s.match(/"monsters":(\[\[.*?\]\])/s)[1]);
const relics = JSON.parse(s.match(/\.relic=(\{[^}]+\})/)[1]);
const materials = JSON.parse(s.match(/"materials":(\{[^}]+\})/)[1]);

const hex = (h) => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
};
const rgba = (r, g, b, a = 255) => [r, g, b, a];
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

const P = {
  void: hex('#0a0809'),
  iron0: hex('#1e2024'), iron1: hex('#3a3e46'), iron2: hex('#6a707a'), iron3: hex('#a8aeb8'), iron4: hex('#d8dde4'),
  rust0: hex('#2a120c'), rust1: hex('#5a2818'), rust2: hex('#8a3c22'), rust3: hex('#c86838'),
  blood0: hex('#1a080c'), blood1: hex('#4a1018'), blood2: hex('#8a2030'), blood3: hex('#c04050'),
  bone0: hex('#6a5a40'), bone1: hex('#a89068'), bone2: hex('#d4c49a'), bone3: hex('#f0e6c8'),
  gold0: hex('#3a2810'), gold1: hex('#6a4a1c'), gold2: hex('#a87830'), gold3: hex('#e0b858'), gold4: hex('#f8e8a8'),
  ether0: hex('#120c20'), ether1: hex('#2a1c48'), ether2: hex('#5a3c98'), ether3: hex('#8a68e0'), ether4: hex('#c8b0ff'),
  ember0: hex('#2a1008'), ember1: hex('#8a3818'), ember2: hex('#d06028'), ember3: hex('#f0a040'), ember4: hex('#ffe0a0'),
  moss0: hex('#101808'), moss1: hex('#284018'), moss2: hex('#4a6830'), moss3: hex('#88a850'),
  ice0: hex('#0c1820'), ice1: hex('#284860'), ice2: hex('#5890b0'), ice3: hex('#a8d8f0'),
  ash0: hex('#141210'), ash1: hex('#3a3228'), ash2: hex('#6a5a48'), ash3: hex('#a89070')
};

const TIER_GLOW = [
  P.moss3, P.bone2, P.ash3, P.moss2, P.ice3,
  P.bone3, P.gold3, P.ember3, P.ether3, P.ether4
];
const ZONE = [
  { fill: P.moss1, mid: P.moss2, accent: P.moss3, glow: P.gold3 },
  { fill: P.bone0, mid: P.bone1, accent: P.bone2, glow: P.blood2 },
  { fill: P.ash1, mid: P.ember1, accent: P.ember2, glow: P.ember3 },
  { fill: P.moss0, mid: P.moss1, accent: hex('#3a6840'), glow: P.ice2 },
  { fill: P.ice0, mid: P.ice1, accent: P.ice2, glow: P.ice3 },
  { fill: P.bone0, mid: P.ash1, accent: P.bone1, glow: P.gold2 },
  { fill: P.iron1, mid: P.iron2, accent: P.iron3, glow: P.gold3 },
  { fill: P.ember0, mid: P.ember1, accent: P.ember2, glow: P.ember4 },
  { fill: P.ether0, mid: P.ether1, accent: P.ether2, glow: P.ether4 },
  { fill: P.void, mid: P.ether1, accent: P.ether2, glow: P.ether4 }
];

function canvas() { return new Uint8ClampedArray(SIZE * SIZE * 4); }
function set(px, x, y, c) {
  if (!c || x < 0 || y < 0 || x >= SIZE || y >= SIZE || c[3] === 0) return;
  const i = (y * SIZE + x) * 4;
  if (c[3] >= 250 || px[i + 3] === 0) {
    px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = c[3];
  } else {
    const a = c[3] / 255, oa = px[i + 3] / 255, out = a + oa * (1 - a);
    px[i] = Math.round((c[0] * a + px[i] * oa * (1 - a)) / out);
    px[i + 1] = Math.round((c[1] * a + px[i + 1] * oa * (1 - a)) / out);
    px[i + 2] = Math.round((c[2] * a + px[i + 2] * oa * (1 - a)) / out);
    px[i + 3] = Math.round(out * 255);
  }
}
function get(px, x, y) {
  if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return null;
  const i = (y * SIZE + x) * 4;
  return px[i + 3] ? [px[i], px[i + 1], px[i + 2], px[i + 3]] : null;
}
function rect(px, x, y, w, h, c) {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) set(px, x + i, y + j, c);
}
function ellipse(px, cx, cy, rx, ry, c) {
  for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) {
    if ((x * x) / (rx * rx || 1) + (y * y) / (ry * ry || 1) <= 1) set(px, cx + x, cy + y, c);
  }
}
function line(px, x0, y0, x1, y1, c, thick = 1) {
  let dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1;
  let dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1;
  let err = dx + dy, x = x0, y = y0;
  for (;;) {
    for (let t = 0; t < thick; t++) set(px, x, y + t - Math.floor(thick / 2), c);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
}
function outline(px) {
  const src = px.slice();
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    if (get(src, x, y)) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]]) {
      if (get(src, x + dx, y + dy)) { set(px, x, y, P.void); break; }
    }
  }
}
function shade(px, seed) {
  let s = seed >>> 0;
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return (s >>> 8) / 0xffffff; };
  for (let y = 1; y < SIZE - 1; y++) for (let x = 1; x < SIZE - 1; x++) {
    const c = get(px, x, y);
    if (!c) continue;
    if (rnd() > 0.88) set(px, x, y, mix(c, P.void, 0.18));
    else if (rnd() > 0.93) set(px, x, y, mix(c, rgba(255, 255, 255, 255), 0.12));
  }
}
function spark(px, x, y, c) {
  set(px, x, y, c);
  set(px, x + 1, y, mix(c, rgba(255, 255, 255, 200), 0.45));
  set(px, x, y - 1, mix(c, rgba(255, 255, 255, 160), 0.35));
  set(px, x - 1, y, [...c.slice(0, 3), 140]);
}
function aura(px, cx, cy, r, c, dens = 0.5) {
  for (let a = 0; a < Math.PI * 2; a += 0.09) {
    if ((Math.sin(a * 6 + r) + 1) / 2 < dens) continue;
    const x = Math.round(cx + Math.cos(a) * r);
    const y = Math.round(cy + Math.sin(a) * r * 0.95);
    set(px, x, y, [...c.slice(0, 3), 170]);
  }
}
function hash(str) {
  return crypto.createHash('md5').update(str).digest().readUInt32LE(0);
}

/* ---- PNG ---- */
const CRC_T = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_T[(c ^ buf[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function encodePng(px) {
  const w = OUT, h = OUT;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    const row = y * (w * 4 + 1);
    raw[row] = 0;
    const sy = Math.floor(y / SCALE);
    for (let x = 0; x < w; x++) {
      const sx = Math.floor(x / SCALE);
      const i = (sy * SIZE + sx) * 4;
      const o = row + 1 + x * 4;
      raw[o] = px[i]; raw[o + 1] = px[i + 1]; raw[o + 2] = px[i + 2]; raw[o + 3] = px[i + 3];
    }
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const typeB = Buffer.from(type);
    const crcB = Buffer.alloc(4); crcB.writeUInt32BE(crc32(Buffer.concat([typeB, data])));
    return Buffer.concat([len, typeB, data, crcB]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', compressed),
    chunk('IEND', Buffer.alloc(0))
  ]);
}
function write(rel, px) {
  fs.writeFileSync(path.join(root, rel), encodePng(px));
}

/* ---- GEAR ---- */
function metal(tier) {
  if (tier >= 8) return { dark: P.ether1, mid: P.iron2, light: P.ether3, tip: P.ether4 };
  if (tier >= 6) return { dark: P.ember0, mid: P.iron2, light: P.gold3, tip: P.ember3 };
  if (tier >= 3) return { dark: P.iron0, mid: P.iron1, light: P.iron3, tip: P.gold2 };
  return { dark: P.iron0, mid: P.iron1, light: P.iron2, tip: P.iron3 };
}

function drawSword(px, tier, glow) {
  const m = metal(tier);
  // blade
  for (let y = 4; y < 30; y++) {
    const taper = Math.max(0, Math.floor((y - 4) / 12));
    rect(px, 22 - taper, y, 5 + taper * 0, m.mid);
    set(px, 21 - taper, y, m.dark);
    set(px, 26, y, m.light);
  }
  rect(px, 22, 3, 3, 2, m.tip);
  set(px, 23, 2, m.light);
  // fuller + chips
  for (let y = 8; y < 26; y += 2) set(px, 23, y, mix(m.dark, m.mid, 0.4));
  if (tier >= 2) for (let i = 0; i < 3; i++) set(px, 21, 10 + i * 5, P.blood1);
  // guard
  rect(px, 16, 29, 16, 3, P.gold1);
  rect(px, 17, 28, 14, 1, P.gold2);
  rect(px, 15, 30, 3, 2, P.gold0); rect(px, 30, 30, 3, 2, P.gold0);
  // grip + pommel
  rect(px, 22, 32, 4, 9, P.rust1);
  for (let y = 33; y < 40; y += 2) rect(px, 22, y, 4, 1, P.rust0);
  rect(px, 20, 41, 8, 3, P.gold2);
  ellipse(px, 24, 42, 3, 2, P.gold3);
  if (tier >= 4) { spark(px, 23, 8, glow); rect(px, 22, 14, 1, 8, glow); }
  if (tier >= 7) { aura(px, 24, 16, 14, glow, 0.35); spark(px, 20, 12, glow); }
  if (tier >= 9) { aura(px, 24, 16, 18, glow, 0.25); spark(px, 26, 6, P.ether4); }
}

function drawBow(px, tier, glow) {
  const wood = mix(P.ash2, TIER_GLOW[tier], 0.15);
  for (let i = 0; i < 18; i++) {
    const bend = Math.floor(Math.sin(i / 17 * Math.PI) * 3);
    set(px, 14 + bend, 8 + i, wood);
    set(px, 15 + bend, 8 + i, P.ash3);
    set(px, 33 - bend, 8 + i, wood);
    set(px, 32 - bend, 8 + i, P.ash3);
  }
  line(px, 15, 8, 32, 8, P.bone1);
  line(px, 15, 25, 32, 25, P.bone1);
  line(px, 23, 10, 23, 24, mix(P.bone2, glow, 0.25), 1);
  ellipse(px, 24, 17, 3, 3, P.gold1);
  set(px, 24, 17, glow);
  if (tier >= 4) { spark(px, 16, 12, glow); spark(px, 31, 12, glow); }
  if (tier >= 7) aura(px, 24, 17, 16, glow, 0.3);
}

function drawStaff(px, tier, glow) {
  rect(px, 22, 14, 4, 28, P.ash1);
  rect(px, 23, 14, 2, 28, P.ash2);
  for (let y = 18; y < 40; y += 4) set(px, 22, y, glow);
  ellipse(px, 24, 10, 8, 8, mix(P.ether1, glow, 0.4));
  ellipse(px, 24, 10, 5, 5, glow);
  ellipse(px, 24, 10, 2, 2, P.ether4);
  spark(px, 24, 7, P.ether4);
  if (tier >= 3) aura(px, 24, 10, 11, glow, 0.45);
  if (tier >= 6) { aura(px, 24, 10, 15, glow, 0.3); spark(px, 18, 12, glow); }
  if (tier >= 9) { aura(px, 24, 10, 19, P.ether4, 0.22); rect(px, 21, 20, 6, 1, glow); }
}

function drawMace(px, tier, glow) {
  rect(px, 22, 22, 4, 20, P.ash1);
  rect(px, 23, 22, 2, 20, P.ash2);
  ellipse(px, 24, 14, 11, 10, P.iron1);
  ellipse(px, 24, 14, 8, 7, P.iron2);
  ellipse(px, 24, 14, 4, 3, mix(P.iron3, glow, 0.3));
  for (const [dx, dy] of [[-9, 0], [9, 0], [0, -8], [0, 8], [-6, -5], [6, -5], [-6, 5], [6, 5], [-7, 3], [7, 3]]) {
    ellipse(px, 24 + dx, 14 + dy, 2, 2, P.iron3);
  }
  if (tier >= 4) spark(px, 24, 12, glow);
  if (tier >= 7) aura(px, 24, 14, 15, glow, 0.35);
}

function drawScythe(px, tier, glow) {
  // necro weapon flavour when class uses foice via mage art path — still draw scythe-like for high tiers
  rect(px, 28, 10, 3, 30, P.ash1);
  for (let i = 0; i < 14; i++) {
    set(px, 27 - i, 10 + Math.floor(i / 2), P.iron2);
    set(px, 26 - i, 11 + Math.floor(i / 2), P.iron3);
  }
  set(px, 14, 16, P.iron4);
  if (tier >= 5) spark(px, 18, 13, glow);
  if (tier >= 8) aura(px, 22, 16, 14, glow, 0.3);
}

function drawHelmet(px, tier, glow, cls) {
  const m = metal(tier);
  ellipse(px, 24, 22, 14, 12, m.dark);
  ellipse(px, 24, 20, 12, 11, m.mid);
  rect(px, 12, 22, 24, 12, m.mid);
  rect(px, 14, 26, 20, 4, P.void);
  set(px, 18, 27, glow); set(px, 29, 27, glow);
  if (cls === 'ranger' || cls === 'mage') {
    rect(px, 12, 10, 24, 8, mix(P.ash1, glow, 0.1));
    rect(px, 18, 6, 12, 6, P.ash0);
  } else if (cls === 'cleric') {
    rect(px, 20, 4, 8, 10, P.gold2);
    rect(px, 16, 8, 16, 3, P.gold1);
    set(px, 24, 6, glow);
  } else {
    rect(px, 20, 6, 8, 8, m.light);
    rect(px, 22, 4, 4, 4, m.tip);
  }
  if (tier >= 4) { rect(px, 22, 18, 4, 3, glow); spark(px, 24, 12, glow); }
  if (tier >= 8) aura(px, 24, 20, 18, glow, 0.28);
}

function drawArmor(px, tier, glow, cls) {
  const soft = cls === 'mage' || cls === 'cleric';
  const body = soft ? mix(P.ether0, P.ash1, 0.5) : P.iron1;
  const plate = soft ? mix(P.ether1, glow, 0.2) : P.iron2;
  rect(px, 12, 12, 24, 28, body);
  rect(px, 14, 14, 20, 24, plate);
  rect(px, 8, 14, 6, 10, body); rect(px, 34, 14, 6, 10, body);
  rect(px, 20, 16, 8, 14, mix(P.iron3, glow, 0.2));
  line(px, 14, 18, 20, 28, P.iron0);
  line(px, 33, 18, 27, 28, P.iron0);
  if (tier >= 3) { rect(px, 22, 20, 4, 6, glow); spark(px, 24, 16, glow); }
  if (tier >= 6) { rect(px, 16, 34, 16, 2, glow); aura(px, 24, 24, 16, glow, 0.22); }
  if (tier >= 9) aura(px, 24, 24, 20, glow, 0.2);
}

function drawShield(px, tier, glow) {
  ellipse(px, 24, 24, 15, 18, P.iron1);
  ellipse(px, 24, 24, 12, 15, P.iron2);
  rect(px, 22, 8, 4, 32, P.gold1);
  rect(px, 10, 22, 28, 4, P.gold1);
  ellipse(px, 24, 24, 5, 5, mix(P.gold2, glow, 0.35));
  spark(px, 24, 22, glow);
  if (tier >= 5) aura(px, 24, 24, 18, glow, 0.3);
  if (tier >= 8) { spark(px, 16, 16, glow); spark(px, 32, 16, glow); }
}

function drawOffhand(px, tier, glow, cls) {
  if (cls === 'mage') {
    ellipse(px, 24, 24, 12, 12, mix(P.ether1, glow, 0.45));
    ellipse(px, 24, 24, 7, 7, glow);
    ellipse(px, 24, 24, 3, 3, P.ether4);
    spark(px, 24, 18, P.ether4);
    if (tier >= 6) aura(px, 24, 24, 16, glow, 0.4);
  } else if (cls === 'ranger') {
    rect(px, 16, 10, 16, 28, P.ash1);
    rect(px, 18, 12, 12, 24, P.ash2);
    for (let i = 0; i < 7; i++) {
      set(px, 20, 14 + i * 3, glow);
      set(px, 27, 15 + i * 3, P.bone1);
      line(px, 21, 14 + i * 3, 26, 14 + i * 3, P.bone0);
    }
  } else if (cls === 'cleric') {
    ellipse(px, 24, 24, 11, 14, P.gold0);
    ellipse(px, 24, 24, 7, 10, mix(P.gold2, glow, 0.25));
    spark(px, 24, 16, glow);
    if (tier >= 5) aura(px, 24, 24, 15, glow, 0.35);
  } else drawShield(px, tier, glow);
}

function drawGloves(px, tier, glow) {
  ellipse(px, 16, 26, 8, 11, P.iron1);
  ellipse(px, 32, 26, 8, 11, P.iron1);
  ellipse(px, 16, 26, 5, 8, P.iron2);
  ellipse(px, 32, 26, 5, 8, P.iron2);
  rect(px, 10, 16, 10, 6, P.rust1);
  rect(px, 28, 16, 10, 6, P.rust1);
  for (let i = 0; i < 3; i++) {
    set(px, 13 + i * 2, 34, P.iron3);
    set(px, 29 + i * 2, 34, P.iron3);
  }
  if (tier >= 4) { set(px, 16, 24, glow); set(px, 32, 24, glow); }
  if (tier >= 7) spark(px, 24, 18, glow);
}

function drawLegs(px, tier, glow) {
  rect(px, 14, 10, 8, 30, P.iron1);
  rect(px, 26, 10, 8, 30, P.iron1);
  rect(px, 15, 12, 6, 26, P.iron2);
  rect(px, 27, 12, 6, 26, P.iron2);
  rect(px, 12, 10, 24, 5, P.iron0);
  rect(px, 15, 22, 6, 2, glow);
  rect(px, 27, 22, 6, 2, glow);
  if (tier >= 5) spark(px, 24, 14, glow);
  if (tier >= 8) aura(px, 24, 24, 14, glow, 0.2);
}

function drawBoots(px, tier, glow) {
  rect(px, 10, 22, 12, 14, P.iron1);
  rect(px, 26, 22, 12, 14, P.iron1);
  rect(px, 8, 32, 16, 8, P.iron0);
  rect(px, 24, 32, 16, 8, P.iron0);
  rect(px, 12, 18, 8, 6, P.rust1);
  rect(px, 28, 18, 8, 6, P.rust1);
  if (tier >= 4) { set(px, 16, 26, glow); set(px, 32, 26, glow); }
  if (tier >= 8) aura(px, 24, 30, 14, glow, 0.22);
}

function drawRing(px, tier, glow) {
  for (let y = 12; y <= 36; y++) for (let x = 12; x <= 36; x++) {
    const d = Math.hypot(x - 24, y - 24);
    if (d >= 8 && d <= 12) set(px, x, y, mix(P.gold1, P.gold3, (d - 8) / 4));
  }
  ellipse(px, 24, 14, 5, 5, glow);
  spark(px, 24, 12, mix(glow, rgba(255, 255, 255, 255), 0.5));
  if (tier >= 5) { set(px, 12, 24, glow); set(px, 36, 24, glow); }
  if (tier >= 8) aura(px, 24, 24, 16, glow, 0.4);
}

function drawAmulet(px, tier, glow) {
  line(px, 24, 6, 14, 20, P.gold2, 2);
  line(px, 24, 6, 34, 20, P.gold2, 2);
  ellipse(px, 24, 30, 11, 12, P.iron1);
  ellipse(px, 24, 30, 8, 9, mix(P.ether1, glow, 0.35));
  ellipse(px, 24, 30, 4, 4, glow);
  spark(px, 24, 24, P.gold4);
  if (tier >= 6) aura(px, 24, 30, 15, glow, 0.45);
  if (tier >= 9) { spark(px, 18, 26, glow); spark(px, 30, 26, glow); }
}

function drawItem(key) {
  const px = canvas();
  const [cls, tierStr, slot] = key.split(':');
  const tier = Number(tierStr);
  const glow = TIER_GLOW[tier] || P.gold3;
  if (slot === 'weapon') {
    if (cls === 'ranger') drawBow(px, tier, glow);
    else if (cls === 'mage') drawStaff(px, tier, glow);
    else if (cls === 'cleric') drawMace(px, tier, glow);
    else drawSword(px, tier, glow);
  } else if (slot === 'head') drawHelmet(px, tier, glow, cls);
  else if (slot === 'armor') drawArmor(px, tier, glow, cls);
  else if (slot === 'offhand') drawOffhand(px, tier, glow, cls);
  else if (slot === 'hands') drawGloves(px, tier, glow);
  else if (slot === 'legs') drawLegs(px, tier, glow);
  else if (slot === 'feet') drawBoots(px, tier, glow);
  else if (slot === 'ring') drawRing(px, tier, glow);
  else if (slot === 'accessory') drawAmulet(px, tier, glow);
  shade(px, hash(key));
  outline(px);
  return px;
}

/* ---- MONSTERS ---- */
const KINDS = [
  ['slime', 'wolf', 'spider', 'boar', 'wraith'],
  ['skeleton', 'bat', 'ghoul', 'cultist', 'knight'],
  ['golem', 'drake', 'imp', 'sting', 'vulcan'],
  ['leech', 'hound', 'mire', 'bloated', 'witch'],
  ['crystal', 'frostwolf', 'frostbat', 'jotun', 'breathless'],
  ['ribspider', 'urnhound', 'sacristan', 'carver', 'ashkeeper'],
  ['watch', 'ironhound', 'crossbow', 'hollow', 'chaplain'],
  ['worm', 'brassbeast', 'flagellant', 'colossus', 'salamander'],
  ['crawler', 'moonwolf', 'seer', 'executioner', 'seraph'],
  ['abysslime', 'tricephal', 'voidspider', 'gategiant', 'prophet']
];

function drawMonster(z, index) {
  const px = canvas();
  const t = ZONE[z];
  const kind = KINDS[z][index];
  const seed = hash(kind + z);

  if (kind.includes('slime') || kind === 'mire' || kind === 'bloated' || kind === 'abysslime') {
    ellipse(px, 24, 32, 18, 12, t.fill);
    ellipse(px, 24, 24, 15, 15, mix(t.fill, t.mid, 0.5));
    ellipse(px, 18, 20, 4, 4, P.bone1);
    ellipse(px, 30, 28, 3, 3, P.bone0);
    set(px, 18, 18, P.void); set(px, 28, 20, P.void);
    rect(px, 20, 26, 6, 2, P.blood1);
    if (z >= 4) spark(px, 24, 14, t.glow);
  } else if (kind.includes('wolf') || kind.includes('hound') || kind === 'boar' || kind === 'brassbeast') {
    ellipse(px, 22, 28, 16, 11, t.fill);
    ellipse(px, 34, 20, 9, 8, mix(t.fill, t.accent, 0.35));
    rect(px, 10, 24, 6, 5, t.fill);
    set(px, 38, 18, P.void); set(px, 39, 17, t.glow);
    rect(px, 28, 10, 3, 7, t.accent);
    rect(px, 36, 12, 3, 5, t.accent);
    if (kind === 'boar') { rect(px, 40, 20, 5, 2, P.bone2); rect(px, 40, 24, 5, 2, P.bone2); }
    rect(px, 14, 36, 4, 7, P.iron0); rect(px, 26, 36, 4, 7, P.iron0);
  } else if (kind.includes('spider') || kind === 'sting' || kind === 'voidspider' || kind === 'ribspider') {
    ellipse(px, 24, 24, 10, 9, t.fill);
    ellipse(px, 24, 24, 6, 5, t.accent);
    for (let i = 0; i < 4; i++) {
      line(px, 24, 24, 6 + i, 14 + i * 5, P.iron0, 2);
      line(px, 24, 24, 42 - i, 14 + i * 5, P.iron0, 2);
    }
    set(px, 20, 22, t.glow); set(px, 28, 22, t.glow);
  } else if (kind.includes('skeleton') || kind === 'hollow' || kind === 'carver' || kind === 'executioner') {
    ellipse(px, 24, 12, 8, 8, P.bone2);
    rect(px, 20, 18, 8, 16, P.bone1);
    rect(px, 14, 20, 5, 12, P.bone0); rect(px, 29, 20, 5, 12, P.bone0);
    set(px, 21, 12, P.void); set(px, 27, 12, P.void);
    rect(px, 22, 16, 4, 2, P.blood2);
    if (kind === 'executioner') {
      rect(px, 34, 8, 3, 22, P.iron2);
      rect(px, 30, 8, 10, 5, P.iron1);
    }
  } else if (kind.includes('bat') || kind === 'imp' || kind === 'seraph' || kind === 'crawler') {
    ellipse(px, 24, 24, 7, 7, t.fill);
    for (let i = 0; i < 12; i++) {
      set(px, 10 + i, 20 - Math.abs(i - 4), t.accent);
      set(px, 26 + i, 20 - Math.abs(i - 5), t.accent);
    }
    set(px, 21, 23, t.glow); set(px, 27, 23, t.glow);
    if (kind === 'seraph') { aura(px, 24, 24, 16, t.glow, 0.45); rect(px, 22, 8, 4, 6, P.gold3); }
  } else if (kind === 'golem' || kind === 'colossus' || kind === 'jotun' || kind === 'gategiant' || kind === 'vulcan') {
    rect(px, 14, 10, 20, 26, t.fill);
    rect(px, 16, 12, 16, 22, t.accent);
    rect(px, 8, 14, 7, 16, t.fill); rect(px, 33, 14, 7, 16, t.fill);
    rect(px, 16, 36, 6, 8, t.fill); rect(px, 26, 36, 6, 8, t.fill);
    set(px, 19, 18, t.glow); set(px, 28, 18, t.glow);
    if (z >= 7) spark(px, 24, 24, t.glow);
  } else if (kind === 'drake' || kind === 'salamander' || kind === 'worm' || kind === 'tricephal') {
    ellipse(px, 20, 28, 14, 10, t.fill);
    ellipse(px, 34, 18, 9, 8, mix(t.fill, t.accent, 0.4));
    rect(px, 40, 16, 6, 3, t.accent);
    set(px, 36, 16, t.glow);
    if (kind === 'tricephal') {
      ellipse(px, 14, 14, 6, 6, t.fill);
      ellipse(px, 24, 10, 6, 6, t.fill);
      ellipse(px, 34, 14, 6, 6, t.fill);
      set(px, 14, 14, t.glow); set(px, 24, 10, t.glow); set(px, 34, 14, t.glow);
    }
  } else {
    ellipse(px, 24, 12, 7, 7, mix(P.bone1, t.fill, 0.3));
    rect(px, 16, 18, 16, 20, t.fill);
    rect(px, 12, 20, 5, 12, t.accent); rect(px, 31, 20, 5, 12, t.accent);
    rect(px, 18, 38, 5, 6, P.iron0); rect(px, 25, 38, 5, 6, P.iron0);
    set(px, 21, 12, P.void); set(px, 27, 12, t.glow);
    if (kind.includes('knight') || kind === 'watch' || kind === 'chaplain') {
      rect(px, 18, 6, 12, 5, P.iron2);
      rect(px, 34, 16, 3, 16, P.iron1);
    }
    if (kind === 'witch' || kind === 'seer' || kind === 'prophet' || kind === 'sacristan') {
      rect(px, 14, 4, 20, 6, P.ether0);
      spark(px, 24, 6, t.glow);
    }
  }
  if (z >= 5) aura(px, 24, 24, 18, t.glow, 0.15);
  shade(px, seed);
  outline(px);
  return px;
}

function drawMaterial(kind, z) {
  const px = canvas();
  const t = ZONE[z];
  if (kind === 'mining') {
    ellipse(px, 24, 28, 14, 12, P.iron1);
    ellipse(px, 20, 20, 8, 8, t.accent);
    spark(px, 20, 16, t.glow);
  } else if (kind === 'wood') {
    rect(px, 18, 10, 12, 28, P.ash1);
    rect(px, 20, 12, 8, 24, mix(P.ash2, t.fill, 0.3));
    for (let i = 0; i < 5; i++) set(px, 21 + (i % 2), 14 + i * 5, P.ash0);
  } else if (kind === 'herb') {
    line(px, 24, 40, 24, 14, P.moss2, 2);
    ellipse(px, 16, 16, 6, 6, t.accent);
    ellipse(px, 32, 20, 6, 6, t.fill);
    ellipse(px, 24, 10, 5, 5, t.glow);
  } else if (kind === 'mob') {
    ellipse(px, 24, 24, 12, 12, t.fill);
    ellipse(px, 24, 24, 6, 6, t.accent);
    spark(px, 24, 18, t.glow);
  } else if (kind === 'boss') {
    ellipse(px, 24, 24, 14, 14, mix(t.fill, P.gold0, 0.3));
    ellipse(px, 24, 24, 7, 7, t.glow);
    aura(px, 24, 24, 16, t.glow, 0.5);
    spark(px, 24, 16, P.gold4);
  }
  outline(px);
  return px;
}

function drawRelic(z) {
  const px = canvas();
  const t = ZONE[z];
  ellipse(px, 24, 24, 14, 16, P.iron1);
  ellipse(px, 24, 24, 10, 12, mix(P.gold0, t.accent, 0.4));
  rect(px, 21, 10, 6, 28, P.gold2);
  ellipse(px, 24, 24, 4, 4, t.glow);
  aura(px, 24, 24, 18, t.glow, 0.5);
  spark(px, 24, 14, P.gold4);
  outline(px);
  return px;
}

let n = 0;
for (const g of gear) { write(g.src, drawItem(g.key)); n++; }
monsters.forEach((row, z) => row.forEach((src, i) => { write(src, drawMonster(z, i)); n++; }));
for (const [z, src] of Object.entries(relics)) { write(src, drawRelic(Number(z))); n++; }
for (const [key, src] of Object.entries(materials)) {
  const [kind, z] = key.split(':');
  write(src, drawMaterial(kind, Number(z)));
  n++;
}
console.log('sprites 1:1 written', n, '(bosses preserved)');

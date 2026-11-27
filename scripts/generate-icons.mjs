// Renders the brand mark (dashed fit-dial arc + centre dot) to PNG icons for
// the Chrome extension, without any dependency: supersampled rasteriser +
// minimal PNG encoder (zlib from Node core).
// Usage: node scripts/generate-icons.mjs
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "extension", "icons");
mkdirSync(outDir, { recursive: true });

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const BG = hex("#0d1330");
const BORDER = hex("#2a3360");
const MINT = hex("#5eead4");
const IRIS = hex("#a78bfa");
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/** Colour (rgba 0-255) of the 40x40 design at point (x, y). */
function sample(x, y) {
  // Rounded square 1..39, radius 12
  const r = 12;
  const cx = Math.min(Math.max(x, 1 + r), 39 - r);
  const cy = Math.min(Math.max(y, 1 + r), 39 - r);
  const d = Math.hypot(x - cx, y - cy);
  if (x < 1 || x > 39 || y < 1 || y > 39 || d > r) return null;
  let col = d > r - 1.2 || x < 2.2 || x > 37.8 || y < 2.2 || y > 37.8 ? BORDER : BG;

  // Dashed arc: radius 11 around (20,20), 300° opening at the bottom, 10 dashes.
  const dx = x - 20;
  const dy = y - 20;
  const dist = Math.hypot(dx, dy);
  if (Math.abs(dist - 11) <= 1.8) {
    let ang = (Math.atan2(dx, -dy) * 180) / Math.PI; // 0 = top, clockwise
    const start = -150;
    let rel = ang - start;
    if (rel < 0) rel += 360;
    if (rel <= 300) {
      const seg = 300 / 10;
      const within = (rel % seg) / seg;
      if (within < 0.72) col = mix(MINT, IRIS, Math.min(1, Math.max(0, (x + y - 10) / 50)));
    }
  }
  if (dist <= 3.9) col = MINT;
  return col;
}

function render(size) {
  const ss = 4; // supersampling
  const px = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      let rr = 0, gg = 0, bb = 0, aa = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const x = ((i + (sx + 0.5) / ss) / size) * 40;
          const y = ((j + (sy + 0.5) / ss) / size) * 40;
          const c = sample(x, y);
          if (c) {
            rr += c[0];
            gg += c[1];
            bb += c[2];
            aa += 1;
          }
        }
      }
      const o = (j * size + i) * 4;
      const n = ss * ss;
      px[o] = aa ? Math.round(rr / aa) : 0;
      px[o + 1] = aa ? Math.round(gg / aa) : 0;
      px[o + 2] = aa ? Math.round(bb / aa) : 0;
      px[o + 3] = Math.round((aa / n) * 255);
    }
  }
  return px;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    Buffer.from(rgba.buffer, y * size * 4, size * 4).copy(raw, y * (size * 4 + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

for (const size of [16, 32, 48, 128]) {
  writeFileSync(join(outDir, `icon${size}.png`), png(size, render(size)));
  console.log(`extension/icons/icon${size}.png`);
}

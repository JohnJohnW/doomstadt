// Generates web/favicon.png (32x32) from first principles: an original,
// angular mask in the house palette. No third-party artwork, no binary
// assets of unknown origin in the repository. Run: node scripts/make-favicon.mjs

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const SIZE = 32;
const px = new Uint8Array(SIZE * SIZE * 4); // RGBA, transparent by default

const INK = [0x1c, 0x1b, 0x17, 255];
const GREEN = [0x1d, 0x4a, 0x38, 255];
const PAPER = [0xf5, 0xf2, 0xea, 255];

function fillRect(x, y, w, h, [r, g, b, a]) {
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) {
      const i = (yy * SIZE + xx) * 4;
      px[i] = r;
      px[i + 1] = g;
      px[i + 2] = b;
      px[i + 3] = a;
    }
  }
}

// The mask: ink outline, green face plate, paper eye slits and mouth grille,
// riveted corners. Chunky geometry so it still reads at 16 pixels.
fillRect(5, 2, 22, 28, INK);     // outline
fillRect(6, 3, 20, 26, GREEN);   // plate
fillRect(9, 10, 6, 4, PAPER);    // left eye slit
fillRect(17, 10, 6, 4, PAPER);   // right eye slit
fillRect(10, 20, 12, 2, PAPER);  // mouth grille, upper
fillRect(10, 24, 12, 2, PAPER);  // mouth grille, lower
fillRect(7, 4, 2, 2, INK);       // rivets
fillRect(23, 4, 2, 2, INK);
fillRect(7, 26, 2, 2, INK);
fillRect(23, 26, 2, 2, INK);

// ---- Minimal PNG encoder (RGBA, no filtering) ----

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0);
ihdr.writeUInt32BE(SIZE, 4);
ihdr[8] = 8;  // bit depth
ihdr[9] = 6;  // colour type RGBA
// bytes 10-12: compression, filter, interlace, all zero

const raw = Buffer.alloc(SIZE * (1 + SIZE * 4));
for (let y = 0; y < SIZE; y++) {
  raw[y * (1 + SIZE * 4)] = 0; // filter: none
  Buffer.from(px.buffer, y * SIZE * 4, SIZE * 4).copy(raw, y * (1 + SIZE * 4) + 1);
}

const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk("IHDR", ihdr),
  chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);

const out = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "web", "favicon.png");
fs.writeFileSync(out, png);
console.log(`Wrote ${out} (${png.length} bytes). The mask holds.`);

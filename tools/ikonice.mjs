// Pravi public/icon-192.png i icon-512.png (isti znak kao public/icon.svg) bez spoljnih paketa.
import fs from "node:fs";
import zlib from "node:zlib";
import path from "node:path";
import { fileURLToPath } from "node:url";

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");
fs.mkdirSync(OUT, { recursive: true });

function png(size) {
  const px = Buffer.alloc(size * size * 4);
  const s = size / 32;
  // [x, y, w, h, r, color[rgba]] u koordinatama 32x32, unutar tamne pločice
  const rects = [
    [7, 6, 8.5, 12, 2.6, [245, 245, 247, 255]],
    [17.5, 6, 8.5, 7.5, 2.6, [10, 132, 255, 255]],
    [17.5, 15, 8.5, 11, 2.6, [140, 140, 146, 255]],
    [7, 19.5, 8.5, 6.5, 2.2, [140, 140, 146, 255]],
  ];
  const inside = (x, y, [rx, ry, rw, rh, rr]) => {
    if (x < rx || y < ry || x > rx + rw || y > ry + rh) return false;
    const cx = Math.max(rx + rr, Math.min(x, rx + rw - rr)), cy = Math.max(ry + rr, Math.min(y, ry + rh - rr));
    return (x - cx) ** 2 + (y - cy) ** 2 <= rr * rr;
  };
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    let c = [0, 0, 0, 255];
    // 2x2 supersampling za mekše ivice
    const acc = [0, 0, 0];
    for (const [ox, oy] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) {
      const x = (i + ox) / s, y = (j + oy) / s;
      let col = [18, 18, 20];
      for (const r of rects) if (inside(x, y, r)) col = r[5];
      acc[0] += col[0]; acc[1] += col[1]; acc[2] += col[2];
    }
    c = [acc[0] / 4, acc[1] / 4, acc[2] / 4, 255];
    px.set(c.map(Math.round), (j * size + i) * 4);
  }
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let j = 0; j < size; j++) { raw[j * (size * 4 + 1)] = 0; px.copy(raw, j * (size * 4 + 1) + 1, j * size * 4, (j + 1) * size * 4); }
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
for (const n of [192, 512]) fs.writeFileSync(path.join(OUT, `icon-${n}.png`), png(n));
console.log("ok");

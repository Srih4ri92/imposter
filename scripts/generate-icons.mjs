// Generates valid PNG app icons (192, 512, apple-touch-icon) with zero external dependencies.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '..', 'public', 'icons');
fs.mkdirSync(OUT_DIR, { recursive: true });

const CRC_TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const typeAndData = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(typeAndData));
  return Buffer.concat([len, typeAndData, crc]);
}

function makePng(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const s = size / 512;
  const inMask = (x, y) => {
    // Approximate mask shape in 512-space
    if (y < 140 || y > 350) return false;
    const halfWidth = y < 176 ? 160 : 160 - ((y - 176) / 174) * 12;
    return Math.abs(x - 256) <= halfWidth - (y > 260 ? ((y - 260) / 90) ** 2 * 55 : 0);
  };
  const inEye = (x, y, cx) => ((x - cx) / 38) ** 2 + ((y - 228) / 44) ** 2 <= 1;
  const inPupil = (x, y, cx) => ((x - cx) / 12) ** 2 + ((y - 216) / 14) ** 2 <= 1;

  for (let py = 0; py < size; py++) {
    const rowStart = py * (size * 4 + 1);
    raw[rowStart] = 0; // filter type none
    for (let px = 0; px < size; px++) {
      const x = (px + 0.5) / s;
      const y = (py + 0.5) / s;
      // Background #0B0E1A
      let [r, g, b] = [11, 14, 26];

      // Rounded border ring
      const dx = Math.abs(x - 256);
      const dy = Math.abs(y - 256);
      const onBorder =
        (dx > 224 && dx < 240 && dy < 216) ||
        (dy > 224 && dy < 240 && dx < 216) ||
        ((dx > 208 && dy > 208) && Math.hypot(dx - 208, dy - 208) > 24 && Math.hypot(dx - 208, dy - 208) < 40 && dx < 240 && dy < 240);
      if (onBorder) [r, g, b] = [168, 85, 247];

      // Mask body
      if (inMask(x, y)) [r, g, b] = [168, 85, 247];
      // Eyes
      if (inEye(x, y, 192) || inEye(x, y, 320)) [r, g, b] = [11, 14, 26];
      if (inPupil(x, y, 202) || inPupil(x, y, 330)) [r, g, b] = [34, 211, 238];

      const idx = rowStart + 1 + px * 4;
      raw[idx] = r;
      raw[idx + 1] = g;
      raw[idx + 2] = b;
      raw[idx + 3] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const size of [192, 512, 180]) {
  const fileName = size === 180 ? 'apple-touch-icon.png' : `icon-${size}.png`;
  fs.writeFileSync(path.join(OUT_DIR, fileName), makePng(size));
}
console.log('Generated PNG icons in public/icons');

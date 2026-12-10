import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import type { RgbaPixelBuffer } from "@/engine/stage/articulatedPixelRig";

/**
 * Pure Node RGBA PNG decoder for verifying articulated rig invariants directly
 * against the real shipped 64-bit sprites in `public/art/sprites/`.
 */
export function decodeShippedRgbaPng(relativePath: string): RgbaPixelBuffer {
  const buf = readFileSync(relativePath);
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const colorType = buf[25];
  if (colorType !== 6) {
    throw new Error(`Expected 8-bit RGBA PNG (colorType 6), got ${colorType} for ${relativePath}`);
  }

  let offset = 8;
  const idats: Buffer[] = [];
  while (offset < buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.toString("ascii", offset + 4, offset + 8);
    if (type === "IDAT") {
      idats.push(buf.subarray(offset + 8, offset + 8 + length));
    }
    offset += 12 + length;
  }

  const raw = inflateSync(Buffer.concat(idats));
  const bpp = 4;
  const stride = width * bpp;
  const recon = Buffer.alloc(height * stride);

  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)]!;
    const rowIn = y * (stride + 1) + 1;
    const rowOut = y * stride;
    for (let x = 0; x < stride; x += 1) {
      const val = raw[rowIn + x]!;
      const a = x >= bpp ? recon[rowOut + x - bpp]! : 0;
      const b = y > 0 ? recon[rowOut - stride + x]! : 0;
      const c = x >= bpp && y > 0 ? recon[rowOut - stride + x - bpp]! : 0;
      let out = val;
      if (filter === 1) {
        out = (val + a) & 255;
      } else if (filter === 2) {
        out = (val + b) & 255;
      } else if (filter === 3) {
        out = (val + ((a + b) >> 1)) & 255;
      } else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        out = (val + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255;
      }
      recon[rowOut + x] = out;
    }
  }

  return {
    width,
    height,
    data: new Uint8ClampedArray(recon),
  };
}

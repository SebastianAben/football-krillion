import { PixelBuffer } from "./pixelArtFactory";
import { BAYER_4X4 } from "./stagePalette";

/** Rows of aurora drawn above the backdrop picture. */
export const SKY_GLOW_HEIGHT = 60;
const LEVELS = 7;
/** Rays turn from green to this dull mauve before they go out, like the ones inside the picture. */
const MAUVE = [40, 36, 36] as const;
/** The brightest channel of the picture's own aurora on its top row, over the sky. */
const FULL = 84;
const hash = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

/**
 * The aurora runs off the top of the backdrop picture, so a camera that looks higher showed it cut in a
 * straight line. This carries it on: rays that start in the colour of the picture's top rows and fade
 * into the plain sky.
 */
export function buildSkyGlow(backdrop: PixelBuffer, sky: readonly [number, number, number]): PixelBuffer {
  const w = backdrop.width;
  const glow = Array.from({ length: w }, (_, x) => {
    const sum = [0, 0, 0];
    for (let dx = -4; dx <= 4; dx += 1)
      for (let y = 0; y < 3; y += 1) {
        const at = (y * w + Math.max(0, Math.min(w - 1, x + dx))) * 4;
        for (let k = 0; k < 3; k += 1) sum[k]! += backdrop.data[at + k]!;
      }
    const over = sum.map((v, k) => Math.max(0, v / 27 - sky[k]!));
    return Math.max(...over) < 8 ? null : over;
  });
  const out = new PixelBuffer(w, SKY_GLOW_HEIGHT);
  for (let x = 0, ray = 0, end = 0, reach = 0; x < w; x += 1) {
    if (x === end) {
      end += 11 + Math.floor(hash(ray) * 16);
      reach = SKY_GLOW_HEIGHT * (0.62 + 0.38 * hash(ray + 50));
      ray += 1;
    }
    const over = glow[x];
    if (!over) continue;
    const strength = Math.max(...over) / FULL;
    for (let h = 0; h < reach; h += 1) {
      const u = h / reach,
        dither = (BAYER_4X4[h % 4]![x % 4]! + 0.5) / 16 - 0.5,
        fade = Math.min(LEVELS, Math.round((1 - u) ** 1.4 * LEVELS + dither)) / LEVELS;
      if (fade <= 0) continue;
      const mauve = Math.min(1, u * 1.3) * 0.75,
        at = ((SKY_GLOW_HEIGHT - 1 - h) * w + x) * 4;
      for (let k = 0; k < 3; k += 1)
        out.data[at + k] = Math.round(sky[k]! + (over[k]! * (1 - mauve) + MAUVE[k]! * strength * mauve) * fade);
      out.data[at + 3] = 255;
    }
  }
  return out;
}

/**
 * PB05c S5 hybrid FX art as `PixelBuffer` builders (spec §1.2: the only builders the hybrid look
 * used from the lab Prototype B `ChunkyRigAtlas`; the Prototype B rig itself is never imported by
 * production). Same pixels as the lab: 4-neighbour #0E1528 outline, Option A FX palette.
 *
 * Texture upload stays with the renderer (one `toTexture()` per built buffer, destroyed with it).
 */
import { PixelBuffer } from "../pixelArtFactory";
import { hexToRgb } from "../stagePalette";

const OUTLINE_HEX = "#0E1528";
const FX = {
  shadow: "#102320",
  white: "#F9F9F6",
  gold: "#FBD65D",
  orange: "#FF7A2F",
  flash: "#FAFAE0",
  flashCore: "#ECA82C",
} as const;

/** Bang icon heights the squad sampler asks for (`iconSizePx`): 5 (pop), 9 (peak), 7 (settle). */
export const HYBRID_BANG_ICON_SIZES = [5, 9, 7] as const;
export type HybridBangIconSize = (typeof HYBRID_BANG_ICON_SIZES)[number];

/** Ball shadow widths per hybrid ball size (lab `shadowBallBySize`). */
export const HYBRID_BALL_SHADOW_DIMS: Readonly<Record<5 | 7 | 9 | 12 | 16, readonly [w: number, h: number]>> = {
  16: [10, 4],
  12: [8, 3],
  9: [6, 2],
  7: [5, 2],
  5: [4, 2],
};

function addOutline4(buf: PixelBuffer): void {
  const { width, height, data } = buf;
  const targets: number[] = [];
  const rgb = hexToRgb(OUTLINE_HEX);
  const opaque = (x: number, y: number) => (data[(y * width + x) * 4 + 3] ?? 0) >= 128;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (opaque(x, y)) continue;
      if ((y > 0 && opaque(x, y - 1)) || (y + 1 < height && opaque(x, y + 1)) ||
          (x > 0 && opaque(x - 1, y)) || (x + 1 < width && opaque(x + 1, y))) {
        targets.push((y * width + x) * 4);
      }
    }
  }
  for (const idx of targets) {
    data[idx] = rgb.r;
    data[idx + 1] = rgb.g;
    data[idx + 2] = rgb.b;
    data[idx + 3] = 255;
  }
}

/** "!" shock icon, `heightPx` tall glyph inside a 2 px outline margin. */
export function buildHybridBangIcon(heightPx: number): PixelBuffer {
  const w = Math.max(5, Math.round(heightPx * 0.7));
  const buf = new PixelBuffer(w + 4, heightPx + 8);
  const cx = Math.floor(buf.width / 2);
  const barH = Math.max(2, heightPx - 3);
  buf.fillRect(cx - 1, 2, 2, barH, FX.gold);
  buf.fillRect(cx - 1, 2 + barH + 1, 2, 2, FX.orange);
  addOutline4(buf);
  return buf;
}

/** Three orbiting dazed stars (phase 0..2). */
export function buildHybridDazedStars(phase: number): PixelBuffer {
  const buf = new PixelBuffer(22, 10);
  const offsets = [
    [3 + phase * 2, 4],
    [10, 2 + (phase % 2)],
    [17 - phase * 2, 5],
  ] as const;
  for (const [sx, sy] of offsets) {
    buf.fillRect(sx - 1, sy, 3, 1, FX.gold);
    buf.fillRect(sx, sy - 1, 1, 3, FX.gold);
    buf.setPixel(sx, sy, FX.white);
  }
  addOutline4(buf);
  return buf;
}

/** 12 px 4-point boot flash with a gold core (16x16 cell, centre 8/8). */
export function buildHybridBootFlash(): PixelBuffer {
  const buf = new PixelBuffer(16, 16);
  const c = 8;
  buf.fillRect(c - 6, c - 1, 12, 2, FX.flash);
  buf.fillRect(c - 1, c - 6, 2, 12, FX.flash);
  buf.fillRect(c - 3, c - 3, 6, 6, FX.flashCore);
  buf.fillRect(c - 2, c - 2, 4, 4, FX.flash);
  return buf;
}

/** Contact-shadow ellipse (alpha 150), 1 px transparent margin. */
export function buildHybridShadowEllipse(w: number, h: number): PixelBuffer {
  const buf = new PixelBuffer(w + 2, h + 2);
  const cx = (w + 2) / 2;
  const cy = (h + 2) / 2;
  for (let y = 0; y < buf.height; y += 1) {
    for (let x = 0; x < buf.width; x += 1) {
      const dx = (x + 0.5 - cx) / (w / 2);
      const dy = (y + 0.5 - cy) / (h / 2);
      if (dx * dx + dy * dy <= 1) buf.setPixel(x, y, FX.shadow, 150);
    }
  }
  return buf;
}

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

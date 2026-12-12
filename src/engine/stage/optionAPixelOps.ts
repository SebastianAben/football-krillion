import { PixelBuffer } from "./pixelArtFactory";
import { BAYER_4X4, hexToRgb } from "./stagePalette";

export const OPTION_A_OUTLINE_HEX = "#0E1528" as const;

export const OPTION_A_JERSEY_CORAL_RAMPS = [
  "#541A28",
  "#B42C1D",
  "#E84C3D",
  "#F49A6A",
] as const;

export const OPTION_A_SOCK_CORAL_RAMPS = [
  "#541A29",
  "#B42C1E",
  "#E84C3E",
  "#F49A6B",
] as const;

export const OPTION_A_SHORTS_NAVY_RAMPS = [
  "#0E0E1A",
  "#1B1E3E",
  "#293A5F",
  "#476886",
] as const;

export const OPTION_A_SKIN_RAMPS = [
  "#8E4D48",
  "#BF785B",
  "#D2B08C",
  "#E6DEC8",
] as const;

export const OPTION_A_HAIR_RAMPS = [
  "#120D0D",
  "#231915",
  "#3A2B22",
  "#584838",
] as const;

export const OPTION_A_SOCK_WHITE_RAMPS = [
  "#7B8296",
  "#BFC6CE",
  "#EAECEB",
  "#F9F9F6",
] as const;

export const OPTION_A_BOOTS_DARK_RAMPS = [
  "#0B0B0E",
  "#1F222D",
  "#384047",
  "#5A656E",
] as const;

export const OPTION_A_COLLAR_TRIM_RAMPS = [
  "#8A8E9E",
  "#DEDBC4",
  "#F4F2E8",
  "#FFFFFF",
] as const;

export const OPTION_A_BEAR_FUR_RAMPS = [
  "#4A2A22",
  "#6E3F2A",
  "#94603A",
  "#D2B47E",
] as const;

export const OPTION_A_BEAR_MUZZLE_RAMPS = [
  "#6E3F2A",
  "#94603A",
  "#B58A55",
  "#D2B47E",
] as const;

export const OPTION_A_BEAR_NOSE_CLAW_RAMPS = [
  "#1A1014",
  "#2A1A1C",
  "#3E2826",
  "#5D423A",
] as const;

export const OPTION_A_SMEAR_RAMPS = [
  "#FAFAE0",
  "#ECA82C",
  "#B7701F",
  "#CF7842",
] as const;

/**
 * Complete §2.2 indexed palette for Striker & Bear Option A sheets.
 * Every opaque pixel in `striker-option-a-sheet.png` and `bear-option-a-sheet.png`
 * MUST be in this exact set.
 */
export const OPTION_A_STRIKER_PALETTE_HEXES: ReadonlySet<string> = new Set([
  OPTION_A_OUTLINE_HEX,
  ...OPTION_A_JERSEY_CORAL_RAMPS,
  ...OPTION_A_SOCK_CORAL_RAMPS,
  ...OPTION_A_SHORTS_NAVY_RAMPS,
  ...OPTION_A_SKIN_RAMPS,
  ...OPTION_A_HAIR_RAMPS,
  ...OPTION_A_SOCK_WHITE_RAMPS,
  ...OPTION_A_BOOTS_DARK_RAMPS,
  ...OPTION_A_COLLAR_TRIM_RAMPS,
  ...OPTION_A_BEAR_FUR_RAMPS,
  ...OPTION_A_BEAR_MUZZLE_RAMPS,
  ...OPTION_A_BEAR_NOSE_CLAW_RAMPS,
  ...OPTION_A_SMEAR_RAMPS,
]);

export function packRgbKey(r: number, g: number, b: number): number {
  return ((r & 255) << 16) | ((g & 255) << 8) | (b & 255);
}

export function hexToPackedRgb(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  return packRgbKey(r, g, b);
}

export function packedRgbToHex(packed: number): string {
  const r = (packed >> 16) & 255;
  const g = (packed >> 8) & 255;
  const b = packed & 255;
  return `#${r.toString(16).padStart(2, "0")}${g
    .toString(16)
    .padStart(2, "0")}${b.toString(16).padStart(2, "0")}`.toUpperCase();
}

export const OPTION_A_JERSEY_CORAL_PACKED_INDEX: ReadonlyMap<number, 0 | 1 | 2 | 3> = new Map(
  OPTION_A_JERSEY_CORAL_RAMPS.map((hex, i) => [hexToPackedRgb(hex), i as 0 | 1 | 2 | 3])
);

export const OPTION_A_SOCK_CORAL_PACKED_INDEX: ReadonlyMap<number, 0 | 1 | 2 | 3> = new Map(
  OPTION_A_SOCK_CORAL_RAMPS.map((hex, i) => [hexToPackedRgb(hex), i as 0 | 1 | 2 | 3])
);

export const OPTION_A_STRIKER_PALETTE_PACKED: ReadonlySet<number> = new Set(
  [...OPTION_A_STRIKER_PALETTE_HEXES].map(hexToPackedRgb)
);

const OUTLINE_RGB = hexToRgb(OPTION_A_OUTLINE_HEX);

export interface OpaqueBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly hasPixels: boolean;
}

export function measureOpaqueBounds(buf: PixelBuffer): OpaqueBounds {
  let minX = buf.width;
  let maxX = -1;
  let minY = buf.height;
  let maxY = -1;
  for (let y = 0; y < buf.height; y += 1) {
    for (let x = 0; x < buf.width; x += 1) {
      const a = buf.data[(y * buf.width + x) * 4 + 3] ?? 0;
      if (a >= 128) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return {
    minX,
    maxX,
    minY,
    maxY,
    hasPixels: maxX >= minX && maxY >= minY,
  };
}

function isExactOutlineRgb(r: number, g: number, b: number): boolean {
  return r === OUTLINE_RGB.r && g === OUTLINE_RGB.g && b === OUTLINE_RGB.b;
}

/**
 * Strips exterior `#0E1528` pixels touching transparency and re-applies a
 * uniform 1px 4-neighbor `#0E1528` outline with strict binary alpha `{0, 255}`.
 */
export function cleanAndReapplyOutline(buf: PixelBuffer): void {
  const w = buf.width;
  const h = buf.height;
  const data = buf.data;

  // Step 1: Strip exterior outline pixels touching transparency
  const toClear: number[] = [];
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const idx = (y * w + x) * 4;
      if ((data[idx + 3] ?? 0) < 128) continue;
      if (!isExactOutlineRgb(data[idx]!, data[idx + 1]!, data[idx + 2]!)) continue;
      const touchesEmpty =
        x === 0 ||
        x === w - 1 ||
        y === 0 ||
        y === h - 1 ||
        (data[(y * w + (x - 1)) * 4 + 3] ?? 0) < 128 ||
        (data[(y * w + (x + 1)) * 4 + 3] ?? 0) < 128 ||
        (data[((y - 1) * w + x) * 4 + 3] ?? 0) < 128 ||
        (data[((y + 1) * w + x) * 4 + 3] ?? 0) < 128;
      if (touchesEmpty) {
        toClear.push(idx);
      }
    }
  }
  for (const idx of toClear) {
    data[idx] = 0;
    data[idx + 1] = 0;
    data[idx + 2] = 0;
    data[idx + 3] = 0;
  }

  // Step 2: Re-apply exact 1px 4-neighbor `#0E1528` exterior outline
  const outlineTargets: number[] = [];
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const idx = (y * w + x) * 4;
      if ((data[idx + 3] ?? 0) >= 128) continue;
      const hasNeighbor =
        (x > 0 && (data[(y * w + (x - 1)) * 4 + 3] ?? 0) >= 128) ||
        (x < w - 1 && (data[(y * w + (x + 1)) * 4 + 3] ?? 0) >= 128) ||
        (y > 0 && (data[((y - 1) * w + x) * 4 + 3] ?? 0) >= 128) ||
        (y < h - 1 && (data[((y + 1) * w + x) * 4 + 3] ?? 0) >= 128);
      if (hasNeighbor) {
        outlineTargets.push(idx);
      }
    }
  }
  for (const idx of outlineTargets) {
    data[idx] = OUTLINE_RGB.r;
    data[idx + 1] = OUTLINE_RGB.g;
    data[idx + 2] = OUTLINE_RGB.b;
    data[idx + 3] = 255;
  }
}

/**
 * Nearest-neighbor 2D pixel squash & stretch anchored at the sprite's bottom feet row.
 */
export function applyPixelSquashAnchored(
  src: PixelBuffer,
  deltaW: number,
  deltaH: number
): PixelBuffer {
  if (deltaW === 0 && deltaH === 0) {
    return src.clone();
  }
  const bounds = measureOpaqueBounds(src);
  if (!bounds.hasPixels) {
    return src.clone();
  }

  const srcW = bounds.maxX - bounds.minX + 1;
  const srcH = bounds.maxY - bounds.minY + 1;
  const dstW = Math.max(8, srcW + deltaW);
  const dstH = Math.max(8, srcH + deltaH);

  const cx = (bounds.minX + bounds.maxX) * 0.5;
  const dstMinX = Math.round(cx - dstW * 0.5);
  const dstMinY = bounds.maxY - dstH + 1;

  const out = new PixelBuffer(src.width, src.height);
  for (let dy = 0; dy < dstH; dy += 1) {
    const sy = bounds.minY + Math.min(srcH - 1, Math.floor((dy * srcH) / dstH));
    const py = dstMinY + dy;
    if (py < 0 || py >= out.height) continue;
    for (let dx = 0; dx < dstW; dx += 1) {
      const sx = bounds.minX + Math.min(srcW - 1, Math.floor((dx * srcW) / dstW));
      const px = dstMinX + dx;
      if (px < 0 || px >= out.width) continue;
      const si = (sy * src.width + sx) * 4;
      if ((src.data[si + 3] ?? 0) < 128) continue;
      const di = (py * out.width + px) * 4;
      out.data[di] = src.data[si]!;
      out.data[di + 1] = src.data[si + 1]!;
      out.data[di + 2] = src.data[si + 2]!;
      out.data[di + 3] = 255;
    }
  }
  return out;
}

/**
 * Composites a Bayer-dithered motion ghost strictly behind the main 2D keyframe.
 */
export function compositeGhostBehind(
  target: PixelBuffer,
  ghost: PixelBuffer,
  tintHex: string,
  bayerThreshold: number
): void {
  const tint = hexToRgb(tintHex);
  const w = target.width;
  const h = target.height;
  for (let y = 0; y < h; y += 1) {
    const bRow = BAYER_4X4[y % 4]!;
    for (let x = 0; x < w; x += 1) {
      const idx = (y * w + x) * 4;
      if ((target.data[idx + 3] ?? 0) >= 128) continue;
      if ((ghost.data[idx + 3] ?? 0) < 128) continue;
      if (bRow[x % 4]! >= bayerThreshold) continue;
      target.data[idx] = tint.r;
      target.data[idx + 1] = tint.g;
      target.data[idx + 2] = tint.b;
      target.data[idx + 3] = 255;
    }
  }
}

export interface SmearCrescentPalette {
  readonly leadHex: string;
  readonly midHex: string;
  readonly tailHex: string;
}

export const DEFAULT_PRODUCTION_SMEAR_PALETTE: SmearCrescentPalette = {
  leadHex: "#FAFAE0",
  midHex: "#ECA82C",
  tailHex: "#B7701F",
} as const;

/**
 * Draws a crisp 2D pixel-art curved anime crescent smear arc around `(cx, cy)`.
 * Uses production smear palette (`#FAFAE0`, `#ECA82C`, `#B7701F`) by default
 * so no smear pixel is ever kit-recolored (spec §1.1 step 7).
 */
export function drawPixelSmearCrescent(
  buf: PixelBuffer,
  cx: number,
  cy: number,
  radius: number,
  startDeg: number,
  endDeg: number,
  maxThicknessPx: number,
  palette: SmearCrescentPalette = DEFAULT_PRODUCTION_SMEAR_PALETTE,
  options: { readonly behindOnly?: boolean } = {}
): void {
  const steps = 44;
  const behindOnly = options.behindOnly === true;
  for (let i = 0; i <= steps; i += 1) {
    const u = i / steps;
    const ang = ((startDeg + (endDeg - startDeg) * u) * Math.PI) / 180;
    const thickness = Math.max(1, Math.round(Math.sin(u * Math.PI) * maxThicknessPx));
    const px = cx + Math.cos(ang) * radius;
    const py = cy + Math.sin(ang) * radius;

    const hex =
      u > 0.72 ? palette.leadHex : u > 0.42 ? palette.midHex : palette.tailHex;

    for (let t = -thickness; t <= thickness; t += 1) {
      const rx = Math.round(px + Math.cos(ang) * t * 0.7);
      const ry = Math.round(py + Math.sin(ang) * t * 0.7);
      if (u < 0.28 && BAYER_4X4[Math.abs(ry) % 4]![Math.abs(rx) % 4]! >= 10) {
        continue;
      }
      if (behindOnly && buf.hasPixel(rx, ry)) {
        continue;
      }
      buf.setPixel(rx, ry, hex);
    }
  }
}

/**
 * Generates the 2-tone (+ mid orange accent) 33ms anime impact flash variant
 * of a recolored 2D frame (spec §4.1: luma > 145 `#FAFAE0`, > 90 `#FF7A2F`, else `#0E1528`).
 */
export function buildImpactFlashBuffer(src: PixelBuffer): PixelBuffer {
  const out = new PixelBuffer(src.width, src.height);
  const dark = hexToRgb("#0E1528");
  const bright = hexToRgb("#FAFAE0");
  const accent = hexToRgb("#FF7A2F");

  for (let y = 0; y < src.height; y += 1) {
    for (let x = 0; x < src.width; x += 1) {
      const idx = (y * src.width + x) * 4;
      if ((src.data[idx + 3] ?? 0) < 128) continue;
      const r = src.data[idx]!;
      const g = src.data[idx + 1]!;
      const b = src.data[idx + 2]!;
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      const col = luma > 145 ? bright : luma > 90 ? accent : dark;
      out.data[idx] = col.r;
      out.data[idx + 1] = col.g;
      out.data[idx + 2] = col.b;
      out.data[idx + 3] = 255;
    }
  }
  return out;
}

/**
 * Builds the fixed-palette wrap ribbon overlay sprite (`TAIL` / `TAIL⇄`, spec §4.1).
 * Centered inside a padded buffer with `(pivotX, pivotY)` at the contact point.
 */
export function buildWrapTailOverlayBuffer(
  size: number,
  options: {
    readonly radius?: number;
    readonly mirrored?: boolean;
  } = {}
): {
  readonly buffer: PixelBuffer;
  readonly anchorX: number;
  readonly anchorY: number;
} {
  const buf = new PixelBuffer(size, size);
  const pivotX = Math.floor(size / 2);
  const pivotY = Math.floor(size / 2);
  const rMain = options.radius ?? 24;
  const rSub = Math.max(8, Math.round(rMain * 0.75));
  const tMain = rMain <= 16 ? 3 : 4;
  const tSub = rMain <= 16 ? 2 : 2;

  drawPixelSmearCrescent(buf, pivotX - 8, pivotY + 4, rMain, 15, 138, tMain);
  drawPixelSmearCrescent(buf, pivotX - 10, pivotY + 2, rSub, 25, 125, tSub);
  cleanAndReapplyOutline(buf);

  if (options.mirrored) {
    const flipped = flipPixelBufferHorizontal(buf);
    return {
      buffer: flipped,
      anchorX: size - 1 - pivotX,
      anchorY: pivotY,
    };
  }
  return {
    buffer: buf,
    anchorX: pivotX,
    anchorY: pivotY,
  };
}

/**
 * Pure pixel-level horizontal mirror (never fractional scale or flipped digits).
 */
export function flipPixelBufferHorizontal(src: PixelBuffer): PixelBuffer {
  const out = new PixelBuffer(src.width, src.height);
  const w = src.width;
  const h = src.height;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const si = (y * w + x) * 4;
      const a = src.data[si + 3] ?? 0;
      if (a === 0) continue;
      const di = (y * w + (w - 1 - x)) * 4;
      out.data[di] = src.data[si]!;
      out.data[di + 1] = src.data[si + 1]!;
      out.data[di + 2] = src.data[si + 2]!;
      out.data[di + 3] = a;
    }
  }
  return out;
}

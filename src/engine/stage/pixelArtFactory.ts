import { buildSkyGlow } from "./skyGlow";
import { CanvasSource, Texture, TextureSource } from "pixi.js";
import type { ThemeId } from "@/contracts/game";
import type { ModularSpriteRigSpec } from "@/contracts/skins";
import {
  KEEPER_POSE_CYCLES,
  PADDED_BEAR_CANVAS,
  PADDED_KEEPER_CANVAS,
  PADDED_STRIKER_CANVAS,
  composeArticulatedPoseWithMeta,
  getStrikerPoseCyclesForRig,
  segmentActorBuffer,
  validatePoseAngleLimits,
  type ArticulatedPoseSpec,
  type ComposedPoseMeta,
  type RgbaPixelBuffer,
} from "./articulatedPixelRig";
import { BACKVIEW_STAGE_ASSETS } from "./assetManifest";
import {
  type BackViewNetGrid,
  type BackViewNetLatticeState,
} from "./netLattice";
import {
  BOX_HALF_W_M,
  BOX_Z_M,
  CENTER_CIRCLE_R_M,
  GOAL_DEPTH_M,
  GOAL_HALF_WIDTH_M,
  GOAL_HEIGHT_M,
  HALFWAY_Z_M,
  HORIZON_Y,
  KEEPER_SIZE_BUCKETS,
  MOW_STRIPE_Z_M,
  NEAR_PLANE_M,
  PENALTY_ARC_R_M,
  PENALTY_SPOT_Z_M,
  PITCH_HALF_WIDTH_M,
  projectPitch,
  SIX_YARD_HALF_W_M,
  SIX_YARD_Z_M,
  VIEWPORT_HEIGHT,
  VIEWPORT_WIDTH,
  type BackViewCamera,
  type BallSizePx,
  type KeeperSizeBucket,
  type PitchPoint,
} from "./pitchProjection";
import {
  BAYER_4X4,
  CHRISTMAS_RAMPS,
  MATCHDAY_RAMPS,
  buildHueShiftedKitRamp,
  hexToRgb,
} from "./stagePalette";

export const STAGE_LOGICAL_WIDTH = VIEWPORT_WIDTH; // 640
export const STAGE_LOGICAL_HEIGHT = VIEWPORT_HEIGHT; // 360

export const BACKVIEW_PITCH_HEIGHT = VIEWPORT_HEIGHT - HORIZON_Y; // 184 (y = 176..359)
export const BACKVIEW_GOAL_CANVAS_Y = 148;
export const BACKVIEW_GOAL_CANVAS_HEIGHT = 192; // covers y = 148..339

export const BACKVIEW_STRIKER_CELL_WIDTH = BACKVIEW_STAGE_ASSETS.striker.frameWidth; // 96
export const BACKVIEW_STRIKER_CELL_HEIGHT = BACKVIEW_STAGE_ASSETS.striker.frameHeight; // 128
export const BACKVIEW_STRIKER_FEET_Y = BACKVIEW_STAGE_ASSETS.striker.anchor.y; // 124

export const BACKVIEW_BEAR_CELL_WIDTH = BACKVIEW_STAGE_ASSETS.bear.frameWidth; // 112
export const BACKVIEW_BEAR_CELL_HEIGHT = BACKVIEW_STAGE_ASSETS.bear.frameHeight; // 128
export const BACKVIEW_BEAR_FEET_Y = BACKVIEW_STAGE_ASSETS.bear.anchor.y; // 124

export const BACKVIEW_BALL_SIZES: readonly BallSizePx[] = [
  16, 12, 9, 7, 5,
] as const;

export interface KeeperBucketCellSpec {
  readonly bucket: KeeperSizeBucket;
  readonly cellW: number;
  readonly cellH: number;
  readonly feetY: number;
  readonly shadowW: number;
  readonly shadowH: number;
}

/**
 * Exact 6 discrete front-view goalkeeper LOD cells & feet anchors (spec §2.7).
 * Zero runtime fractional sprite scaling — sprites stay strictly at scale ±1.
 */
export const BACKVIEW_KEEPER_BUCKET_SPECS: Readonly<
  Record<KeeperSizeBucket, KeeperBucketCellSpec>
> = {
  14: { bucket: 14, cellW: 24, cellH: 18, feetY: 17, shadowW: 10, shadowH: 2 },
  20: { bucket: 20, cellW: 32, cellH: 24, feetY: 23, shadowW: 14, shadowH: 2 },
  30: { bucket: 30, cellW: 48, cellH: 36, feetY: 34, shadowW: 20, shadowH: 3 },
  44: { bucket: 44, cellW: 64, cellH: 52, feetY: 49, shadowW: 28, shadowH: 4 },
  68: { bucket: 68, cellW: 96, cellH: 80, feetY: 76, shadowW: 40, shadowH: 5 },
  96: { bucket: 96, cellW: 128, cellH: 112, feetY: 108, shadowW: 52, shadowH: 6 },
} as const;

/**
 * Bold 7x9 pixel back-number glyphs (2px strokes, spec §5.2).
 */
export const PIXEL_FONT_7X9: Readonly<Record<string, readonly string[]>> = {
  "0": [
    ".#####.",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    ".#####.",
  ],
  "1": [
    "...##..",
    "..###..",
    ".####..",
    "...##..",
    "...##..",
    "...##..",
    "...##..",
    "...##..",
    ".######",
  ],
  "2": [
    ".#####.",
    "##...##",
    ".....##",
    "....##.",
    "...##..",
    "..##...",
    ".##....",
    "##.....",
    "#######",
  ],
  "3": [
    ".#####.",
    "##...##",
    ".....##",
    "..####.",
    ".....##",
    ".....##",
    ".....##",
    "##...##",
    ".#####.",
  ],
  "4": [
    "....##.",
    "...###.",
    "..####.",
    ".##.##.",
    "##..##.",
    "#######",
    "....##.",
    "....##.",
    "....##.",
  ],
  "5": [
    "#######",
    "##.....",
    "##.....",
    "######.",
    ".....##",
    ".....##",
    ".....##",
    "##...##",
    ".#####.",
  ],
  "6": [
    "..####.",
    ".##....",
    "##.....",
    "######.",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    ".#####.",
  ],
  "7": [
    "#######",
    ".....##",
    "....##.",
    "....##.",
    "...##..",
    "...##..",
    "..##...",
    "..##...",
    "..##...",
  ],
  "8": [
    ".#####.",
    "##...##",
    "##...##",
    ".#####.",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    ".#####.",
  ],
  "9": [
    ".#####.",
    "##...##",
    "##...##",
    "##...##",
    ".######",
    ".....##",
    ".....##",
    "....##.",
    ".####..",
  ],
};

/**
 * 3x5 crisp bitmap glyphs for perimeter LED boards.
 */
const PIXEL_FONT_3X5: Readonly<Record<string, readonly string[]>> = {
  "0": ["111", "101", "101", "101", "111"],
  "1": ["010", "110", "010", "010", "111"],
  "2": ["111", "001", "111", "100", "111"],
  "3": ["111", "001", "111", "001", "111"],
  "4": ["101", "101", "111", "001", "001"],
  "5": ["111", "100", "111", "001", "111"],
  "6": ["111", "100", "111", "101", "111"],
  "7": ["111", "001", "010", "010", "010"],
  "8": ["111", "101", "111", "101", "111"],
  "9": ["111", "101", "111", "001", "111"],
  A: ["010", "101", "111", "101", "101"],
  B: ["110", "101", "110", "101", "110"],
  C: ["011", "100", "100", "100", "011"],
  D: ["110", "101", "101", "101", "110"],
  E: ["111", "100", "110", "100", "111"],
  F: ["111", "100", "110", "100", "100"],
  G: ["011", "100", "101", "101", "011"],
  H: ["101", "101", "111", "101", "101"],
  I: ["111", "010", "010", "010", "111"],
  J: ["001", "001", "001", "101", "010"],
  K: ["101", "101", "110", "101", "101"],
  L: ["100", "100", "100", "100", "111"],
  M: ["101", "111", "111", "101", "101"],
  N: ["110", "101", "101", "101", "101"],
  O: ["010", "101", "101", "101", "010"],
  P: ["110", "101", "110", "100", "100"],
  Q: ["010", "101", "101", "011", "001"],
  R: ["110", "101", "110", "101", "101"],
  S: ["011", "100", "010", "001", "110"],
  T: ["111", "010", "010", "010", "010"],
  U: ["101", "101", "101", "101", "111"],
  V: ["101", "101", "101", "101", "010"],
  W: ["101", "101", "111", "111", "101"],
  X: ["101", "101", "010", "101", "101"],
  Y: ["101", "101", "010", "010", "010"],
  Z: ["111", "001", "010", "100", "111"],
  "!": ["010", "010", "010", "000", "010"],
  "*": ["000", "101", "010", "101", "000"],
  " ": ["000", "000", "000", "000", "000"],
};

/**
 * Condensed 6×9 digits for a foreshortened shirt back (chest yawed away from the camera).
 * Hand-authored from PIXEL_FONT_7X9 with the same 2 px strokes, one column narrower.
 */
export const PIXEL_FONT_6X9_CONDENSED: Readonly<Record<string, readonly string[]>> = {
  "0": [".####.", "##..##", "##..##", "##..##", "##..##", "##..##", "##..##", "##..##", ".####."],
  "1": ["..##..", ".###..", "####..", "..##..", "..##..", "..##..", "..##..", "..##..", "######"],
  "2": [".####.", "##..##", "....##", "...##.", "..##..", ".##...", "##....", "##....", "######"],
  "3": [".####.", "##..##", "....##", "..###.", "....##", "....##", "....##", "##..##", ".####."],
  "4": ["...##.", "..###.", ".####.", "##.##.", "##.##.", "######", "...##.", "...##.", "...##."],
  "5": ["######", "##....", "##....", "#####.", "....##", "....##", "....##", "##..##", ".####."],
  "6": ["..###.", ".##...", "##....", "#####.", "##..##", "##..##", "##..##", "##..##", ".####."],
  "7": ["######", "....##", "...##.", "...##.", "..##..", "..##..", ".##...", ".##...", ".##..."],
  "8": [".####.", "##..##", "##..##", ".####.", "##..##", "##..##", "##..##", "##..##", ".####."],
  "9": [".####.", "##..##", "##..##", "##..##", ".#####", "....##", "....##", "...##.", ".###.."],
};

/** Bold 5×7 digits (2 px stems) for the small striker art (`strikerSmall.ts`). */
export const PIXEL_FONT_5X7_BOLD: Readonly<Record<string, readonly string[]>> = {
  "0": [".###.", "##.##", "##.##", "##.##", "##.##", "##.##", ".###."],
  "1": [".##..", "###..", ".##..", ".##..", ".##..", ".##..", "####."],
  "2": ["####.", "...##", "...##", ".###.", "##...", "##...", "#####"],
  "3": ["####.", "...##", "...##", ".###.", "...##", "...##", "####."],
  "4": ["##.##", "##.##", "##.##", "#####", "...##", "...##", "...##"],
  "5": ["#####", "##...", "##...", "####.", "...##", "...##", "####."],
  "6": [".###.", "##...", "##...", "####.", "##.##", "##.##", ".###."],
  "7": ["#####", "...##", "...##", "..##.", "..##.", ".##..", ".##.."],
  "8": [".###.", "##.##", "##.##", ".###.", "##.##", "##.##", ".###."],
  "9": [".###.", "##.##", "##.##", ".####", "...##", "...##", ".###."],
};

/** Condensed 4×7 digits for a foreshortened back on the small striker art. */
export const PIXEL_FONT_4X7_CONDENSED: Readonly<Record<string, readonly string[]>> = {
  "0": [".##.", "#.##", "#.##", "#.##", "#.##", "#.##", ".##."],
  "1": [".##.", "###.", ".##.", ".##.", ".##.", ".##.", "####"],
  "2": ["###.", "..##", "..##", ".##.", "##..", "##..", "####"],
  "3": ["###.", "..##", "..##", ".##.", "..##", "..##", "###."],
  "4": ["#.##", "#.##", "#.##", "####", "..##", "..##", "..##"],
  "5": ["####", "##..", "##..", "###.", "..##", "..##", "###."],
  "6": [".###", "##..", "##..", "###.", "##.#", "##.#", ".##."],
  "7": ["####", "..##", "..##", ".##.", ".##.", ".##.", ".##."],
  "8": [".##.", "#.##", "#.##", ".##.", "#.##", "#.##", ".##."],
  "9": [".##.", "#.##", "#.##", ".###", "..##", "..##", "###."],
};

export interface StampPixelDigitsOptions {
  /** Use the 5×7 / 4×7 fonts (small striker art). */
  readonly small?: boolean;
  /** Use the condensed font of the size (foreshortened back). */
  readonly narrow?: boolean;
  /** Shift the top four glyph rows by ±1 px so the number leans with a rolled torso. */
  readonly shear?: -1 | 0 | 1;
  /**
   * Decal clip: only pixels for which this returns true are written (ink and outline alike), so
   * whatever is in front of the shirt back occludes the number instead of being painted over.
   */
  readonly clip?: (x: number, y: number) => boolean;
}

/** Glyph rows (from the top) that lean by `shear` px; the lower rows stay planted. */
const DIGIT_SHEAR_ROWS = 4;

export function stampPixelDigits7x9Outlined(
  buf: RgbaPixelBuffer,
  cx: number,
  topY: number,
  digits: string,
  inkHex: string,
  outlineHex: string,
  options: StampPixelDigitsOptions = {}
): void {
  const clean = digits.replace(/[^0-9]/g, "").slice(0, 2);
  if (clean.length === 0) {
    return;
  }
  const font = options.small
    ? options.narrow ? PIXEL_FONT_4X7_CONDENSED : PIXEL_FONT_5X7_BOLD
    : options.narrow ? PIXEL_FONT_6X9_CONDENSED : PIXEL_FONT_7X9;
  const shear = options.shear ?? 0;
  const clip = options.clip;
  const digitW = (options.small ? 5 : 7) - (options.narrow ? 1 : 0);
  const digitH = options.small ? 7 : 9;
  const gap = 1;
  const totalW = clean.length * digitW + Math.max(0, clean.length - 1) * gap;
  const startX = Math.round(cx - totalW / 2);
  const startY = Math.round(topY);

  // Glyph mask with one spare column each side for the optional shear.
  const maskW = totalW + 2;
  const mask = new Uint8Array(maskW * digitH);
  for (let i = 0; i < clean.length; i += 1) {
    const glyph = font[clean[i] ?? "0"];
    if (!glyph) {
      continue;
    }
    const ox = i * (digitW + gap);
    for (let gy = 0; gy < digitH; gy += 1) {
      const row = glyph[gy]!;
      const shift = gy < DIGIT_SHEAR_ROWS ? shear : 0;
      for (let gx = 0; gx < digitW; gx += 1) {
        if (row[gx] === "#") {
          mask[gy * maskW + (1 + ox + gx + shift)] = 1;
        }
      }
    }
  }
  const originX = startX - 1;

  const ink = hexToRgb(inkHex);
  const outline = hexToRgb(outlineHex);
  const writePx = (px: number, py: number, r: number, g: number, b: number) => {
    if (px < 0 || px >= buf.width || py < 0 || py >= buf.height) {
      return;
    }
    if (clip && !clip(px, py)) {
      return;
    }
    const idx = (py * buf.width + px) * 4;
    buf.data[idx] = r;
    buf.data[idx + 1] = g;
    buf.data[idx + 2] = b;
    buf.data[idx + 3] = 255;
  };
  const isInk = (gx: number, gy: number): boolean =>
    gx >= 0 && gx < maskW && gy >= 0 && gy < digitH && mask[gy * maskW + gx] === 1;

  // 1. 1px contrast outline around every ink pixel (8-neighbor crisp border)
  for (let gy = -1; gy <= digitH; gy += 1) {
    for (let gx = -1; gx <= maskW; gx += 1) {
      if (isInk(gx, gy)) {
        continue;
      }
      let touchesInk = false;
      for (let ny = -1; ny <= 1 && !touchesInk; ny += 1) {
        for (let nx = -1; nx <= 1; nx += 1) {
          if (isInk(gx + nx, gy + ny)) {
            touchesInk = true;
            break;
          }
        }
      }
      if (touchesInk) {
        writePx(originX + gx, startY + gy, outline.r, outline.g, outline.b);
      }
    }
  }

  // 2. Crisp bold 2px-stroke ink pass
  for (let gy = 0; gy < digitH; gy += 1) {
    for (let gx = 0; gx < maskW; gx += 1) {
      if (mask[gy * maskW + gx] === 1) {
        writePx(originX + gx, startY + gy, ink.r, ink.g, ink.b);
      }
    }
  }
}

export class PixelBuffer {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;

  constructor(width: number, height: number, initialData?: Uint8ClampedArray) {
    this.width = width;
    this.height = height;
    this.data = initialData
      ? new Uint8ClampedArray(initialData)
      : new Uint8ClampedArray(width * height * 4);
  }

  clone(): PixelBuffer {
    return new PixelBuffer(this.width, this.height, this.data);
  }

  clear(): void {
    this.data.fill(0);
  }

  setRgba(x: number, y: number, r: number, g: number, b: number, a = 255): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= this.width || iy < 0 || iy >= this.height) {
      return;
    }
    const idx = (iy * this.width + ix) * 4;
    this.data[idx] = r;
    this.data[idx + 1] = g;
    this.data[idx + 2] = b;
    this.data[idx + 3] = a;
  }

  getRgba(x: number, y: number): readonly [number, number, number, number] {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= this.width || iy < 0 || iy >= this.height) {
      return [0, 0, 0, 0];
    }
    const idx = (iy * this.width + ix) * 4;
    return [
      this.data[idx] ?? 0,
      this.data[idx + 1] ?? 0,
      this.data[idx + 2] ?? 0,
      this.data[idx + 3] ?? 0,
    ];
  }

  setPixel(x: number, y: number, hex: string, alpha: number = 255): void {
    const { r, g, b } = hexToRgb(hex);
    this.setRgba(x, y, r, g, b, alpha);
  }

  hasPixel(x: number, y: number): boolean {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= this.width || iy < 0 || iy >= this.height) {
      return false;
    }
    return (this.data[(iy * this.width + ix) * 4 + 3] ?? 0) > 0;
  }

  fillRect(
    x: number,
    y: number,
    w: number,
    h: number,
    hex: string,
    alpha: number = 255
  ): void {
    const x0 = Math.round(x);
    const y0 = Math.round(y);
    const x1 = x0 + Math.round(w);
    const y1 = y0 + Math.round(h);
    const { r, g, b } = hexToRgb(hex);
    for (let py = y0; py < y1; py += 1) {
      if (py < 0 || py >= this.height) {
        continue;
      }
      for (let px = x0; px < x1; px += 1) {
        if (px < 0 || px >= this.width) {
          continue;
        }
        const idx = (py * this.width + px) * 4;
        this.data[idx] = r;
        this.data[idx + 1] = g;
        this.data[idx + 2] = b;
        this.data[idx + 3] = alpha;
      }
    }
  }

  fillEllipse(
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    hex: string,
    alpha: number = 255
  ): void {
    const minX = Math.floor(cx - rx);
    const maxX = Math.ceil(cx + rx);
    const minY = Math.floor(cy - ry);
    const maxY = Math.ceil(cy + ry);
    const { r, g, b } = hexToRgb(hex);
    for (let py = minY; py <= maxY; py += 1) {
      for (let px = minX; px <= maxX; px += 1) {
        const dx = (px - cx) / Math.max(0.5, rx);
        const dy = (py - cy) / Math.max(0.5, ry);
        if (dx * dx + dy * dy <= 1) {
          this.setRgba(px, py, r, g, b, alpha);
        }
      }
    }
  }

  drawLine(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    hex: string,
    thickness: number = 1,
    alpha: number = 255
  ): void {
    let ix0 = Math.round(x0);
    let iy0 = Math.round(y0);
    const ix1 = Math.round(x1);
    const iy1 = Math.round(y1);
    const dx = Math.abs(ix1 - ix0);
    const sx = ix0 < ix1 ? 1 : -1;
    const dy = -Math.abs(iy1 - iy0);
    const sy = iy0 < iy1 ? 1 : -1;
    let err = dx + dy;
    const { r, g, b } = hexToRgb(hex);

    while (true) {
      if (thickness <= 1) {
        this.setRgba(ix0, iy0, r, g, b, alpha);
      } else {
        this.fillRect(ix0, iy0, thickness, thickness, hex, alpha);
      }
      if (ix0 === ix1 && iy0 === iy1) {
        break;
      }
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        ix0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        iy0 += sy;
      }
    }
  }

  blitFrom(
    src: PixelBuffer,
    srcX: number,
    srcY: number,
    srcW: number,
    srcH: number,
    dstX: number,
    dstY: number,
    flipX = false
  ): void {
    for (let y = 0; y < srcH; y += 1) {
      const sy = srcY + y;
      const dy = dstY + y;
      if (sy < 0 || sy >= src.height || dy < 0 || dy >= this.height) {
        continue;
      }
      for (let x = 0; x < srcW; x += 1) {
        const sx = flipX ? srcX + (srcW - 1 - x) : srcX + x;
        const dx = dstX + x;
        if (sx < 0 || sx >= src.width || dx < 0 || dx >= this.width) {
          continue;
        }
        const si = (sy * src.width + sx) * 4;
        const a = src.data[si + 3] ?? 0;
        if (a === 0) {
          continue;
        }
        const di = (dy * this.width + dx) * 4;
        this.data[di] = src.data[si]!;
        this.data[di + 1] = src.data[si + 1]!;
        this.data[di + 2] = src.data[si + 2]!;
        this.data[di + 3] = a;
      }
    }
  }

  drawPixelText3x5(x: number, y: number, text: string, hex: string): number {
    let cursorX = Math.round(x);
    const upper = text.toUpperCase();
    for (let i = 0; i < upper.length; i += 1) {
      const ch = upper[i] ?? " ";
      const glyph = PIXEL_FONT_3X5[ch] ?? PIXEL_FONT_3X5[" "]!;
      for (let gy = 0; gy < glyph.length; gy += 1) {
        const row = glyph[gy]!;
        for (let gx = 0; gx < row.length; gx += 1) {
          if (row[gx] === "1") {
            this.setPixel(cursorX + gx, y + gy, hex);
          }
        }
      }
      cursorX += 4;
    }
    return cursorX - Math.round(x);
  }

  /**
   * Stamps bold 7x9 back-view jersey numbers with a crisp 1px contrast outline
   * (spec §2.8 & §5.2: 2 digits + 1px gap = 15x9; with 1px outline = 17x11).
   */
  drawPixelDigits7x9Outlined(
    cx: number,
    topY: number,
    digits: string,
    inkHex: string,
    outlineHex: string
  ): void {
    stampPixelDigits7x9Outlined(this, cx, topY, digits, inkHex, outlineHex);
  }

  toCanvas(): HTMLCanvasElement {
    const canvas = document.createElement("canvas");
    canvas.width = this.width;
    canvas.height = this.height;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.imageSmoothingEnabled = false;
      const imageData = ctx.createImageData(this.width, this.height);
      imageData.data.set(this.data);
      ctx.putImageData(imageData, 0, 0);
    }
    return canvas;
  }

  toTexture(): Texture {
    const source = new CanvasSource({
      resource: this.toCanvas(),
      scaleMode: "nearest",
      resolution: 1,
    });
    return new Texture({ source });
  }
}

export interface LoadedStageArtSources {
  readonly matchdayBackdrop: PixelBuffer | null;
  readonly christmasBackdrop: PixelBuffer | null;
  readonly strikerBackview: PixelBuffer | null;
  readonly bearBackview: PixelBuffer | null;
  readonly keeperFrontview: PixelBuffer | null;
}

/**
 * Mirrored columns outside both sides of every full-width picture. Camera shake moves the world
 * sideways, and where the window shows all 640 columns that used to bare the canvas behind it.
 * The sprites carry the same pivot, so column 0 stays at x 0.
 */
export const STAGE_EDGE_PAD = 8;

export interface DynamicPixelSurface {
  /** Mirrored columns on each side of `buf` in the canvas. */
  readonly edgePad: number;
  readonly canvas: HTMLCanvasElement;
  readonly buf: PixelBuffer;
  readonly texture: Texture;
  readonly ctx: CanvasRenderingContext2D | null;
  readonly imageData: ImageData | null;
}

export interface DynamicBackViewGoalTextures {
  readonly back: DynamicPixelSurface;
  readonly front: DynamicPixelSurface;
}

export interface BallLodTextureSet {
  readonly sizePx: BallSizePx;
  readonly roll: readonly Texture[];
  readonly squashH: Texture;
  readonly squashV: Texture;
  readonly knuckleA: Texture;
  readonly knuckleB: Texture;
  readonly glowPink: Texture;
  readonly shadow: Texture;
}

export interface BackViewBallTextureAtlas {
  readonly bySize: Readonly<Record<BallSizePx, BallLodTextureSet>>;
}

export interface KeeperShadowBucketSet {
  readonly spec: KeeperBucketCellSpec;
  readonly shadow: Texture;
  readonly shadowMid: Texture;
  readonly shadowSmall: Texture;
}

export interface BackViewKeeperShadowAtlas {
  readonly byBucket: Readonly<Record<KeeperSizeBucket, KeeperShadowBucketSet>>;
}

export interface KeeperBucketTextureSet extends KeeperShadowBucketSet {
  readonly ready: readonly Texture[];
  readonly set: Texture;
  readonly rush: readonly Texture[];
  readonly diveLowLeft: readonly Texture[];
  readonly diveLowRight: readonly Texture[];
  readonly diveHighLeft: readonly Texture[];
  readonly diveHighRight: readonly Texture[];
  readonly diveFallLowLeft: Texture;
  readonly diveFallLowRight: Texture;
  readonly diveFallHighLeft: Texture;
  readonly diveFallHighRight: Texture;
  readonly diveLandLowLeft: Texture;
  readonly diveLandLowRight: Texture;
  readonly diveLandHighLeft: Texture;
  readonly diveLandHighRight: Texture;
  readonly saveLeft: Texture;
  readonly saveRight: Texture;
  readonly parry: Texture;
  readonly beatenLeft: readonly Texture[];
  readonly beatenRight: readonly Texture[];
  readonly recover: Texture;
}

export interface BackViewKeeperAtlas {
  readonly byBucket: Readonly<Record<KeeperSizeBucket, KeeperBucketTextureSet>>;
}

export interface StrikerRigTextures {
  readonly isBear: boolean;
  readonly cellWidth: number;
  readonly cellHeight: number;
  readonly anchorX: number;
  readonly anchorY: number;
  readonly feetY: number;
  readonly frameMeta: ReadonlyMap<Texture, ComposedPoseMeta>;
  readonly idle: readonly Texture[];
  readonly run: readonly Texture[];
  readonly runMirrored: readonly Texture[];
  readonly windup: readonly Texture[];
  readonly windupMirrored: readonly Texture[];
  readonly strike: readonly Texture[];
  readonly strikeMirrored: readonly Texture[];
  readonly sidefoot: readonly Texture[];
  readonly sidefootMirrored: readonly Texture[];
  readonly chestControl: readonly Texture[];
  readonly volley: readonly Texture[];
  readonly volleyMirrored: readonly Texture[];
  readonly trivela: readonly Texture[];
  readonly trivelaMirrored: readonly Texture[];
  readonly rabona: readonly Texture[];
  readonly rabonaMirrored: readonly Texture[];
  readonly leanBack: readonly Texture[];
  readonly headerDive: readonly Texture[];
  readonly headerDiveMirrored: readonly Texture[];
  readonly acrobatic: readonly Texture[];
  readonly acrobaticMirrored: readonly Texture[];
  readonly auraCharge: readonly Texture[];
  readonly celebrateRise: readonly Texture[];
  readonly celebrateRun: readonly Texture[];
  readonly celebrateFront: readonly Texture[];
  readonly dejectedFront: readonly Texture[];
  readonly walkFront: readonly Texture[];
}

export interface StadiumThemeTextures {
  readonly backdrop: Texture;
  readonly skyTopHex: string;
  /** Aurora that carries on above the backdrop (null when nothing reaches its top edge). */
  readonly skyGlow: Texture | null;
  pitch: DynamicPixelSurface;
  readonly goal: DynamicBackViewGoalTextures;
  readonly auroraFlash: Texture | null;
  readonly ledPulseScreamer: Texture;
  readonly ledPulseHalfField: Texture;
  readonly ball: BackViewBallTextureAtlas;
  readonly strikerShadowHuman: Texture;
  readonly strikerShadowBear: Texture;
  readonly strikerShadowsHuman: readonly [Texture, Texture, Texture];
  readonly strikerShadowsBear: readonly [Texture, Texture, Texture];
  /** Grounded contact shadows of the small striker art (hybrid #3, `strikerSmall.ts`). */
  readonly strikerShadowsSmall: { readonly striker: Texture; readonly bear: Texture };
  readonly keeperShadows: BackViewKeeperShadowAtlas;
  readonly keeper: BackViewKeeperAtlas | null;
  readonly snowFar: Texture;
  readonly snowMid: Texture;
  readonly snowNear: Texture;
  readonly snowPuff: readonly Texture[];
  readonly snowPuffSmall: readonly Texture[];
  readonly postSpark: readonly Texture[];
  /** Santa's sleigh, two gallop frames. */
  readonly sleigh: readonly [Texture, Texture];
}

async function loadImageToPixelBuffer(
  src: string,
  expectedWidth: number,
  expectedHeight: number
): Promise<PixelBuffer | null> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return null;
  }

  return new Promise<PixelBuffer | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => {
      try {
        const w = img.naturalWidth || expectedWidth;
        const h = img.naturalHeight || expectedHeight;
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, 0, 0, w, h);
        const imageData = ctx.getImageData(0, 0, w, h);
        resolve(new PixelBuffer(w, h, imageData.data));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export interface LoadStageArtSourcesOptions {
  /**
   * When false (e.g. Option A sprite sheets already loaded), only the two stadium
   * backdrops are fetched and the 3 unused legacy actor PNGs are skipped.
   */
  readonly includeLegacyActors?: boolean;
}

/**
 * Loads quantized 64-bit Back-View PNG assets from `public/art/`
 * with `TextureSource.defaultOptions.scaleMode = "nearest"` strictly set first.
 */
export async function loadRealStageArtSources(
  options: LoadStageArtSourcesOptions = {}
): Promise<LoadedStageArtSources> {
  TextureSource.defaultOptions.scaleMode = "nearest";

  const includeLegacyActors = options.includeLegacyActors !== false;
  const { backdrops, striker, bear, keeper } = BACKVIEW_STAGE_ASSETS;
  const [
    matchdayBackdrop,
    christmasBackdrop,
    strikerBackview,
    bearBackview,
    keeperFrontview,
  ] = await Promise.all([
    loadImageToPixelBuffer(
      backdrops.matchday.path,
      backdrops.matchday.width,
      backdrops.matchday.height
    ),
    loadImageToPixelBuffer(
      backdrops.christmas.path,
      backdrops.christmas.width,
      backdrops.christmas.height
    ),
    includeLegacyActors
      ? loadImageToPixelBuffer(
          striker.path,
          striker.frameWidth,
          striker.frameHeight
        )
      : Promise.resolve(null),
    includeLegacyActors
      ? loadImageToPixelBuffer(bear.path, bear.frameWidth, bear.frameHeight)
      : Promise.resolve(null),
    includeLegacyActors
      ? loadImageToPixelBuffer(
          keeper.path,
          keeper.frameWidth,
          keeper.frameHeight
        )
      : Promise.resolve(null),
  ]);

  return {
    matchdayBackdrop,
    christmasBackdrop,
    strikerBackview,
    bearBackview,
    keeperFrontview,
  };
}

/**
 * Enforces strict binary alpha `{0, 255}` on an actor buffer (spec B-5).
 */
export function enforceBinaryAlpha(buf: PixelBuffer): void {
  const data = buf.data;
  for (let i = 3; i < data.length; i += 4) {
    data[i] = (data[i] ?? 0) >= 128 ? 255 : 0;
  }
}

export function isBearRig(rig: ModularSpriteRigSpec | null): boolean {
  if (!rig) {
    return false;
  }
  return (
    rig.headMascotLayer === "bear_grizzly" ||
    rig.headMascotLayer.includes("bear") ||
    rig.bodyLayer.includes("animal")
  );
}

/**
 * Empirically verified coral-red jersey & sock detector for BOTH `striker-backview.png`
 * and `bear-backview.png`:
 * - Matches all coral jersey/sock tones (`r - g >= 96 && g - b <= 6 && r > b`, plus deep
 *   crimson folds `r - g >= 65 && g - b <= -2 && r > b`)
 * - Strictly excludes ALL grizzly brown fur (which always has `g - b >= 12`, `r - g <= 72`),
 *   bear ears/arms/tail, human skin (`g - b >= 8`, `r - g <= 95`), dark navy shorts, and boots!
 */
export function isBackViewCoralJerseyPixel(
  y: number,
  r: number,
  g: number,
  b: number
): boolean {
  if (y < 23) {
    return false;
  }
  if (r - g >= 96 && g - b <= 6 && r > b) {
    return true;
  }
  if (r - g >= 65 && g - b <= -2 && r > b) {
    return true;
  }
  return false;
}

function resolveLuminanceIsLight(hex: string): boolean {
  const { r, g, b } = hexToRgb(hex);
  return 0.299 * r + 0.587 * g + 0.114 * b > 170;
}

export function resolveBackNumberColors(rig: ModularSpriteRigSpec): {
  readonly inkHex: string;
  readonly outlineHex: string;
} {
  const isStriped =
    rig.jerseyLayer.includes("stripe") || rig.jerseyLayer.includes("blaugrana");
  const primaryLight = resolveLuminanceIsLight(rig.jerseyPrimaryHex);
  const secondaryLight = resolveLuminanceIsLight(rig.jerseySecondaryHex);

  // Dark navy ink with crisp light border on pale/Argentina-striped kits;
  // Crisp white ink with bold dark outline on saturated/dark kits (Bear #10, Imp #7, Wildcat #19)
  if (primaryLight || (isStriped && secondaryLight)) {
    return { inkHex: "#151929", outlineHex: "#F9F9F6" };
  }
  return { inkHex: "#F9F9F6", outlineHex: "#151929" };
}

function stampBackNumberOnBuffer(
  buf: PixelBuffer,
  rig: ModularSpriteRigSpec | null,
  isBear: boolean,
  offsetX = 0,
  offsetY = 0
): void {
  if (!rig || rig.jerseyNumber === null) {
    return;
  }
  const { inkHex, outlineHex } = resolveBackNumberColors(rig);
  const cx = Math.floor(buf.width / 2) + offsetX;
  const topY = (buf.height >= 128 ? (isBear ? 41 : 42) : 39) + offsetY;
  buf.drawPixelDigits7x9Outlined(
    cx,
    topY,
    String(rig.jerseyNumber),
    inkHex,
    outlineHex
  );
}

/**
 * Generates a crisp nearest-neighbor kit-recolored copy of either `bear-backview.png`
 * (keeping grizzly fur, ears, paws, and stubby tail untouched!) or `striker-backview.png`
 * (keeping hair and skin untouched!), supporting vertical stripes and stamping a bold
 * outlined 7x9 back number with strict binary alpha `{0, 255}`.
 */
export function recolorStrikerFromPng(
  base: PixelBuffer,
  rig: ModularSpriteRigSpec | null,
  options: { readonly includeBackNumber?: boolean; readonly forceBear?: boolean } = {}
): PixelBuffer {
  const out = base.clone();
  enforceBinaryAlpha(out);

  const isBear = options.forceBear ?? isBearRig(rig);
  const includeBackNumber = options.includeBackNumber ?? true;

  if (rig) {
    const primaryRamp = buildHueShiftedKitRamp(rig.jerseyPrimaryHex);
    const secondaryRamp = buildHueShiftedKitRamp(rig.jerseySecondaryHex);
    const primaryRgb = primaryRamp.map(hexToRgb);
    const secondaryRgb = secondaryRamp.map(hexToRgb);

    const isStriped =
      rig.jerseyLayer.includes("stripe") ||
      rig.jerseyLayer.includes("blaugrana");
    const centerX = Math.floor(out.width / 2);

    for (let y = 0; y < out.height; y += 1) {
      for (let x = 0; x < out.width; x += 1) {
        const [r, g, b, a] = out.getRgba(x, y);
        if (a < 128) {
          continue;
        }
        if (!isBackViewCoralJerseyPixel(y, r, g, b)) {
          continue;
        }
        // Source coral luminance ranges ~85 (#952D3F/#B73639) .. ~142 (#F34D4D/#EF5F64)
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const norm = Math.max(0, Math.min(1, (lum - 76) / 72));
        const rampIdx =
          norm < 0.16
            ? 0
            : norm < 0.38
              ? 1
              : norm < 0.72
                ? 2
                : norm < 0.9
                  ? 3
                  : 4;

        // Apply vertical stripes only on torso jersey (never shorts or socks)
        const useSecondary =
          isStriped &&
          y >= 24 &&
          y <= 73 &&
          (((Math.floor((x - centerX) / 4) % 2) + 2) % 2) === 1;
        const target = (useSecondary ? secondaryRgb : primaryRgb)[rampIdx]!;
        out.setRgba(x, y, target.r, target.g, target.b, 255);
      }
    }

    // Subtle mascot crown cues ONLY for non-bear mascots (real bear uses full bear-backview.png!)
    if (!isBear) {
      const headLayer = rig.headMascotLayer;
      if (headLayer.includes("imp") || headLayer.includes("devil")) {
        out.fillRect(centerX - 6, 7, 2, 5, "#F3E6C8");
        out.fillRect(centerX - 7, 5, 2, 3, "#EE4B4B");
        out.setPixel(centerX - 8, 4, "#FFC83D");
        out.fillRect(centerX + 4, 7, 2, 5, "#F3E6C8");
        out.fillRect(centerX + 5, 5, 2, 3, "#EE4B4B");
        out.setPixel(centerX + 7, 4, "#FFC83D");
      } else if (headLayer.includes("wildcat") || headLayer.includes("cat")) {
        out.fillRect(centerX - 7, 8, 4, 5, "#D4882A");
        out.fillRect(centerX - 6, 6, 2, 2, "#F0B64C");
        out.setPixel(centerX - 6, 5, "#F7E5B8");
        out.fillRect(centerX - 6, 9, 2, 3, "#6A3E14");
        out.fillRect(centerX + 3, 8, 4, 5, "#D4882A");
        out.fillRect(centerX + 4, 6, 2, 2, "#F0B64C");
        out.setPixel(centerX + 5, 5, "#F7E5B8");
        out.fillRect(centerX + 4, 9, 2, 3, "#6A3E14");
      }
    }

    // Optional rarity FX micro-sparks (binary alpha, cleanly clear of torso center)
    if (rig.fxLayer === "fx_epic_spark") {
      out.fillRect(centerX - 24, 30, 2, 2, "#B886FF");
      out.setPixel(centerX + 22, 28, "#D4B5FF");
    } else if (rig.fxLayer === "fx_legendary_gold_trail") {
      out.fillRect(centerX - 26, 32, 2, 2, "#FFB627");
      out.setPixel(centerX + 24, 26, "#FFC83D");
      out.setPixel(centerX - 22, 108, "#FFB627");
    } else if (rig.fxLayer === "fx_mythic_prism") {
      out.fillRect(centerX - 26, 28, 2, 2, "#FF8AE2");
      out.fillRect(centerX + 24, 26, 2, 2, "#38CFE8");
      out.setPixel(centerX - 24, 64, "#8BE04E");
      out.setPixel(centerX + 25, 66, "#FFC83D");
      out.setPixel(centerX, 3, "#B886FF");
    }

    if (includeBackNumber) {
      stampBackNumberOnBuffer(out, rig, isBear, 0, 0);
    }
  }

  enforceBinaryAlpha(out);
  return out;
}

function buildFallbackBackViewStriker(
  width: number,
  height: number,
  primaryHex: string,
  isBear: boolean
): PixelBuffer {
  const buf = new PixelBuffer(width, height);
  const cx = Math.floor(width / 2);
  if (isBear) {
    buf.fillEllipse(cx - 8, 12, 4, 4, "#6E3F2A");
    buf.fillEllipse(cx + 8, 12, 4, 4, "#6E3F2A");
    buf.fillEllipse(cx, 18, 12, 11, "#895D3E");
    buf.fillRect(cx - 18, 28, 36, 42, primaryHex);
    buf.fillRect(cx - 32, 34, 14, 42, "#573124");
    buf.fillRect(cx + 18, 34, 14, 42, "#573124");
    buf.fillRect(cx - 16, 70, 32, 18, "#2E3D5C");
    buf.fillEllipse(cx, 72, 4, 4, "#6E3F2A");
    buf.fillRect(cx - 14, 88, 10, 32, primaryHex);
    buf.fillRect(cx + 4, 88, 10, 32, primaryHex);
  } else {
    buf.fillEllipse(cx, 18, 8, 9, "#232740");
    buf.fillRect(cx - 13, 28, 26, 44, primaryHex);
    buf.fillRect(cx - 26, 34, 11, 38, "#E4AC91");
    buf.fillRect(cx + 15, 34, 11, 38, "#E4AC91");
    buf.fillRect(cx - 12, 72, 24, 16, "#2E3B5D");
    buf.fillRect(cx - 11, 88, 8, 32, primaryHex);
    buf.fillRect(cx + 3, 88, 8, 32, primaryHex);
  }
  return buf;
}

function rgbaBufferToTexture(buf: RgbaPixelBuffer): Texture {
  const pb = new PixelBuffer(buf.width, buf.height, buf.data);
  enforceBinaryAlpha(pb);
  return pb.toTexture();
}

/**
 * Builds all articulated multi-frame Back-View & reaction pose textures for the equipped striker rig.
 * - Selects `bear-backview.png` (112x128) for Bear skins (`body_animal_stout` / `bear_grizzly`)
 * - Selects `striker-backview.png` (96x128) for human / non-bear skins
 * - Recolors the base sprite first, segments into 6 overlapping anatomical parts, then composes
 *   fluid multi-frame cycles using inverse-mapped nearest-neighbor rotation + strict binary alpha!
 * - Stamps unflipped, upright bold 7x9 back numbers cleanly onto the rotated torso center!
 */
export function buildStrikerRigTextures(
  rig: ModularSpriteRigSpec | null,
  artSources: Pick<LoadedStageArtSources, "strikerBackview" | "bearBackview">
): StrikerRigTextures {
  const isBear = isBearRig(rig);
  const rigKind = isBear ? "bear" : "striker";
  const srcWidth = isBear
    ? BACKVIEW_BEAR_CELL_WIDTH
    : BACKVIEW_STRIKER_CELL_WIDTH;
  const srcHeight = isBear
    ? BACKVIEW_BEAR_CELL_HEIGHT
    : BACKVIEW_STRIKER_CELL_HEIGHT;
  const pad = isBear ? PADDED_BEAR_CANVAS : PADDED_STRIKER_CANVAS;

  const rawSource =
    (isBear ? artSources.bearBackview : artSources.strikerBackview) ??
    buildFallbackBackViewStriker(
      srcWidth,
      srcHeight,
      rig?.jerseyPrimaryHex ?? "#EB5C5F",
      isBear
    );

  // 1. Recolor blank jersey first so we can stamp unflipped 7x9 numbers per articulated pose
  const blankRecolored = recolorStrikerFromPng(rawSource, rig, {
    includeBackNumber: false,
    forceBear: isBear,
  });

  // 2. Segment into 6 overlapping anatomical parts + limb sub-parts with shorts-hem isolation
  const segments = segmentActorBuffer(blankRecolored, rigKind);
  const cycles = getStrikerPoseCyclesForRig(rigKind);

  const backNumberColors =
    rig && rig.jerseyNumber !== null ? resolveBackNumberColors(rig) : null;
  const backNumberDigits =
    rig && rig.jerseyNumber !== null ? String(rig.jerseyNumber) : "";

  const stampBackNumber =
    backNumberColors && backNumberDigits.length > 0
      ? (out: RgbaPixelBuffer, centerX: number, centerY: number) => {
          stampPixelDigits7x9Outlined(
            out,
            centerX,
            centerY - 4,
            backNumberDigits,
            backNumberColors.inkHex,
            backNumberColors.outlineHex
          );
        }
      : undefined;

  const frameMeta = new Map<Texture, ComposedPoseMeta>();
  const isDev = process.env.NODE_ENV !== "production";

  const buildPose = (pose: ArticulatedPoseSpec): Texture => {
    if (isDev) {
      const limitErrs = validatePoseAngleLimits(pose, rigKind);
      if (limitErrs.length > 0) {
        console.warn(`[PB04 rig bake] Angle limit warning: ${limitErrs.join("; ")}`);
      }
    }
    const { buffer, meta } = composeArticulatedPoseWithMeta(segments, pose, {
      outWidth: pad.width,
      outHeight: pad.height,
      canvasOffsetX: pad.offsetX,
      canvasOffsetY: pad.offsetY,
      stampBackNumber,
      fillInteriorPinholes: true,
      autoGround: true,
    });
    const tex = rgbaBufferToTexture(buffer);
    frameMeta.set(tex, meta);
    return tex;
  };

  const buildCycle = (
    poses: readonly ArticulatedPoseSpec[],
    override?: Partial<ArticulatedPoseSpec>
  ): readonly Texture[] =>
    poses.map((pose) => buildPose(override ? { ...pose, ...override } : pose));

  return {
    isBear,
    cellWidth: pad.width,
    cellHeight: pad.height,
    anchorX: pad.anchorX,
    anchorY: pad.anchorY,
    feetY: pad.anchorY,
    frameMeta,
    idle: buildCycle(cycles.idle),
    run: buildCycle(cycles.run),
    runMirrored: buildCycle(cycles.run, { flipX: true }),
    windup: buildCycle(cycles.windup),
    windupMirrored: buildCycle(cycles.windup, { flipX: true }),
    strike: buildCycle(cycles.strike),
    strikeMirrored: buildCycle(cycles.strike, { flipX: true }),
    sidefoot: buildCycle(cycles.sidefoot),
    sidefootMirrored: buildCycle(cycles.sidefoot, { flipX: true }),
    chestControl: buildCycle(cycles.chestControl),
    volley: buildCycle(cycles.volley),
    volleyMirrored: buildCycle(cycles.volley, { flipX: true }),
    trivela: buildCycle(cycles.trivela),
    trivelaMirrored: buildCycle(cycles.trivela, { flipX: true }),
    rabona: buildCycle(cycles.rabona),
    // Mirrored left-footed rabona: body flipped horizontally, back number stamped UNFLIPPED!
    rabonaMirrored: buildCycle(cycles.rabona, { flipX: true }),
    leanBack: buildCycle(cycles.leanBack),
    headerDive: buildCycle(cycles.headerDive),
    headerDiveMirrored: buildCycle(cycles.headerDive, { flipX: true }),
    acrobatic: buildCycle(cycles.acrobatic),
    acrobaticMirrored: buildCycle(cycles.acrobatic, { flipX: true }),
    auraCharge: buildCycle(cycles.auraCharge),
    celebrateRise: buildCycle(cycles.celebrateRise),
    celebrateRun: buildCycle(cycles.celebrateRun),
    celebrateFront: buildCycle(cycles.celebrate),
    dejectedFront: buildCycle(cycles.dejected),
    walkFront: buildCycle(cycles.walkFront),
  };
}

/**
 * Nearest-neighbor resamples a full-resolution articulated goalkeeper pose buffer
 * into a discrete LOD bucket cell with strict binary alpha `{0, 255}`, consistent
 * uniform scale across every pose in the bucket, and exact feet alignment.
 */
function resampleKeeperPoseToBucket(
  src: RgbaPixelBuffer,
  spec: KeeperBucketCellSpec,
  refCenterX: number,
  refFeetY: number,
  standingFigH: number
): PixelBuffer {
  const out = new PixelBuffer(spec.cellW, spec.cellH);
  const targetFigH = Math.min(spec.feetY - 1, spec.bucket);
  const scale = targetFigH / Math.max(1, standingFigH);
  const invScale = 1 / scale;
  const dstCenterX = spec.cellW / 2;

  for (let dy = 0; dy < spec.cellH; dy += 1) {
    const sy = Math.round(refFeetY + (dy - spec.feetY) * invScale);
    if (sy < 0 || sy >= src.height) {
      continue;
    }
    for (let dx = 0; dx < spec.cellW; dx += 1) {
      const sx = Math.round(refCenterX + (dx - dstCenterX) * invScale);
      if (sx < 0 || sx >= src.width) {
        continue;
      }
      const si = (sy * src.width + sx) * 4;
      if ((src.data[si + 3] ?? 0) >= 128) {
        out.setRgba(dx, dy, src.data[si]!, src.data[si + 1]!, src.data[si + 2]!, 255);
      }
    }
  }
  enforceBinaryAlpha(out);
  return out;
}

function buildFallbackKeeperFrontview(): PixelBuffer {
  const buf = new PixelBuffer(96, 96);
  buf.fillEllipse(48, 20, 7, 8, "#E6BBA0");
  buf.fillRect(36, 28, 24, 28, MATCHDAY_RAMPS.keeper_kit_teal[2]);
  buf.fillRect(20, 34, 16, 12, MATCHDAY_RAMPS.keeper_kit_teal[2]);
  buf.fillRect(60, 34, 16, 12, MATCHDAY_RAMPS.keeper_kit_teal[2]);
  buf.fillRect(14, 42, 8, 10, MATCHDAY_RAMPS.keeper_gloves[1]);
  buf.fillRect(74, 42, 8, 10, MATCHDAY_RAMPS.keeper_gloves[1]);
  buf.fillRect(34, 56, 28, 14, "#32333A");
  buf.fillRect(30, 70, 9, 22, MATCHDAY_RAMPS.keeper_kit_teal[2]);
  buf.fillRect(57, 70, 9, 22, MATCHDAY_RAMPS.keeper_kit_teal[2]);
  return buf;
}

interface FullResKeeperPoseBuffers {
  readonly refCenterX: number;
  readonly refFeetY: number;
  readonly standingFigH: number;
  readonly ready: readonly RgbaPixelBuffer[];
  readonly set: RgbaPixelBuffer;
  readonly rush: readonly RgbaPixelBuffer[];
  readonly diveLowLeft: readonly RgbaPixelBuffer[];
  readonly diveLowRight: readonly RgbaPixelBuffer[];
  readonly diveHighLeft: readonly RgbaPixelBuffer[];
  readonly diveHighRight: readonly RgbaPixelBuffer[];
  readonly diveFallLowLeft: RgbaPixelBuffer;
  readonly diveFallLowRight: RgbaPixelBuffer;
  readonly diveFallHighLeft: RgbaPixelBuffer;
  readonly diveFallHighRight: RgbaPixelBuffer;
  readonly diveLandLowLeft: RgbaPixelBuffer;
  readonly diveLandLowRight: RgbaPixelBuffer;
  readonly diveLandHighLeft: RgbaPixelBuffer;
  readonly diveLandHighRight: RgbaPixelBuffer;
  readonly saveLeft: RgbaPixelBuffer;
  readonly saveRight: RgbaPixelBuffer;
  readonly parry: RgbaPixelBuffer;
  readonly beatenLeft: readonly RgbaPixelBuffer[];
  readonly beatenRight: readonly RgbaPixelBuffer[];
  readonly recover: RgbaPixelBuffer;
}

function buildFullResArticulatedKeeperPoses(
  src: PixelBuffer
): FullResKeeperPoseBuffers {
  const segments = segmentActorBuffer(src, "keeper");
  const workW = PADDED_KEEPER_CANVAS.width;
  const workH = PADDED_KEEPER_CANVAS.height;
  const canvasOffsetX = PADDED_KEEPER_CANVAS.offsetX;
  const canvasOffsetY = PADDED_KEEPER_CANVAS.offsetY;

  // Measure standing opaque vertical span from source so all buckets keep exact feet anchor
  let minY = src.height;
  let maxY = 0;
  for (let y = 0; y < src.height; y += 1) {
    for (let x = 0; x < src.width; x += 1) {
      if ((src.data[(y * src.width + x) * 4 + 3] ?? 0) >= 128) {
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  const standingFigH = Math.max(1, maxY - minY + 1);
  const refCenterX = segments.bodyPivot.x + canvasOffsetX;
  const refFeetY = segments.feetY + canvasOffsetY;

  const compose = (pose: ArticulatedPoseSpec): RgbaPixelBuffer =>
    composeArticulatedPoseWithMeta(segments, pose, {
      outWidth: workW,
      outHeight: workH,
      canvasOffsetX,
      canvasOffsetY,
      fillInteriorPinholes: true,
      autoGround: true,
    }).buffer;

  return {
    refCenterX,
    refFeetY,
    standingFigH,
    ready: KEEPER_POSE_CYCLES.ready.map(compose),
    set: compose(KEEPER_POSE_CYCLES.set[0]!),
    rush: KEEPER_POSE_CYCLES.rush.map(compose),
    diveLowLeft: KEEPER_POSE_CYCLES.diveLowLeft.map(compose),
    diveLowRight: KEEPER_POSE_CYCLES.diveLowRight.map(compose),
    diveHighLeft: KEEPER_POSE_CYCLES.diveHighLeft.map(compose),
    diveHighRight: KEEPER_POSE_CYCLES.diveHighRight.map(compose),
    diveFallLowLeft: compose(KEEPER_POSE_CYCLES.diveFallLowLeft[0]!),
    diveFallLowRight: compose(KEEPER_POSE_CYCLES.diveFallLowRight[0]!),
    diveFallHighLeft: compose(KEEPER_POSE_CYCLES.diveFallHighLeft[0]!),
    diveFallHighRight: compose(KEEPER_POSE_CYCLES.diveFallHighRight[0]!),
    diveLandLowLeft: compose(KEEPER_POSE_CYCLES.diveLandLowLeft[0]!),
    diveLandLowRight: compose(KEEPER_POSE_CYCLES.diveLandLowRight[0]!),
    diveLandHighLeft: compose(KEEPER_POSE_CYCLES.diveLandHighLeft[0]!),
    diveLandHighRight: compose(KEEPER_POSE_CYCLES.diveLandHighRight[0]!),
    saveLeft: compose(KEEPER_POSE_CYCLES.saveLeft[0]!),
    saveRight: compose(KEEPER_POSE_CYCLES.saveRight[0]!),
    parry: compose(KEEPER_POSE_CYCLES.parry[0]!),
    beatenLeft: KEEPER_POSE_CYCLES.beatenLeft.map(compose),
    beatenRight: KEEPER_POSE_CYCLES.beatenRight.map(compose),
    recover: compose(KEEPER_POSE_CYCLES.recover[0]!),
  };
}

function buildKeeperShadowBucketSet(
  spec: KeeperBucketCellSpec,
  shadowHex: string
): KeeperShadowBucketSet {
  const midW = Math.max(4, Math.round(spec.shadowW * 0.75));
  const smallW = Math.max(4, Math.round(spec.shadowW * 0.5));
  const midH = Math.max(2, Math.round(spec.shadowH * 0.8));
  const smallH = Math.max(2, Math.round(spec.shadowH * 0.65));

  return {
    spec,
    shadow: buildContactShadowTexture(spec.shadowW, spec.shadowH, shadowHex),
    shadowMid: buildContactShadowTexture(midW, midH, shadowHex),
    shadowSmall: buildContactShadowTexture(smallW, smallH, shadowHex),
  };
}

function buildBackViewKeeperShadowAtlas(
  shadowHex: string
): BackViewKeeperShadowAtlas {
  const byBucket = {} as Record<KeeperSizeBucket, KeeperShadowBucketSet>;
  for (const bucket of KEEPER_SIZE_BUCKETS) {
    byBucket[bucket] = buildKeeperShadowBucketSet(
      BACKVIEW_KEEPER_BUCKET_SPECS[bucket],
      shadowHex
    );
  }
  return { byBucket };
}

function buildKeeperBucketTextureSet(
  fullPoses: FullResKeeperPoseBuffers,
  shadows: KeeperShadowBucketSet
): KeeperBucketTextureSet {
  const spec = shadows.spec;
  const bake = (buf: RgbaPixelBuffer): Texture =>
    resampleKeeperPoseToBucket(
      buf,
      spec,
      fullPoses.refCenterX,
      fullPoses.refFeetY,
      fullPoses.standingFigH
    ).toTexture();

  const bakeCycle = (bufs: readonly RgbaPixelBuffer[]): readonly Texture[] =>
    bufs.map(bake);

  return {
    spec,
    ready: bakeCycle(fullPoses.ready),
    set: bake(fullPoses.set),
    rush: bakeCycle(fullPoses.rush),
    diveLowLeft: bakeCycle(fullPoses.diveLowLeft),
    diveLowRight: bakeCycle(fullPoses.diveLowRight),
    diveHighLeft: bakeCycle(fullPoses.diveHighLeft),
    diveHighRight: bakeCycle(fullPoses.diveHighRight),
    diveFallLowLeft: bake(fullPoses.diveFallLowLeft),
    diveFallLowRight: bake(fullPoses.diveFallLowRight),
    diveFallHighLeft: bake(fullPoses.diveFallHighLeft),
    diveFallHighRight: bake(fullPoses.diveFallHighRight),
    diveLandLowLeft: bake(fullPoses.diveLandLowLeft),
    diveLandLowRight: bake(fullPoses.diveLandLowRight),
    diveLandHighLeft: bake(fullPoses.diveLandHighLeft),
    diveLandHighRight: bake(fullPoses.diveLandHighRight),
    saveLeft: bake(fullPoses.saveLeft),
    saveRight: bake(fullPoses.saveRight),
    parry: bake(fullPoses.parry),
    beatenLeft: bakeCycle(fullPoses.beatenLeft),
    beatenRight: bakeCycle(fullPoses.beatenRight),
    recover: bake(fullPoses.recover),
    shadow: shadows.shadow,
    shadowMid: shadows.shadowMid,
    shadowSmall: shadows.shadowSmall,
  };
}

function buildBackViewKeeperAtlas(
  keeperPng: PixelBuffer | null,
  keeperShadows: BackViewKeeperShadowAtlas
): BackViewKeeperAtlas {
  const src = (keeperPng ?? buildFallbackKeeperFrontview()).clone();
  enforceBinaryAlpha(src);
  const fullPoses = buildFullResArticulatedKeeperPoses(src);

  const byBucket = {} as Record<KeeperSizeBucket, KeeperBucketTextureSet>;
  for (const bucket of KEEPER_SIZE_BUCKETS) {
    byBucket[bucket] = buildKeeperBucketTextureSet(
      fullPoses,
      keeperShadows.byBucket[bucket]
    );
  }
  return { byBucket };
}

/**
 * Builds the 640x176 Back-View stadium backdrop texture directly from the real
 * quantized PNG (board bottom strictly at y = 175) plus its top sky hex for
 * vertical downward parallax fill (y = 0..2).
 */
function buildBackViewBackdropTexture(
  theme: ThemeId,
  backdropPng: PixelBuffer | null
): { readonly texture: Texture; readonly skyTopHex: string; readonly skyGlow: Texture | null } {
  const buf = new PixelBuffer(STAGE_LOGICAL_WIDTH, HORIZON_Y);
  if (backdropPng) {
    const copyW = Math.min(STAGE_LOGICAL_WIDTH, backdropPng.width);
    const copyH = Math.min(HORIZON_Y, backdropPng.height);
    buf.blitFrom(backdropPng, 0, 0, copyW, copyH, 0, 0);
    const [r, g, b] = backdropPng.getRgba(Math.floor(copyW / 2), 0);
    const skyTopHex = `#${r.toString(16).padStart(2, "0")}${g
      .toString(16)
      .padStart(2, "0")}${b.toString(16).padStart(2, "0")}`.toUpperCase();
    return { texture: toEdgePaddedTexture(buf), skyTopHex, skyGlow: theme === "christmas" ? toEdgePaddedTexture(buildSkyGlow(buf, [r, g, b])) : null };
  }

  // Headless fallback
  const sky =
    theme === "christmas"
      ? CHRISTMAS_RAMPS.xmas_night_sky
      : MATCHDAY_RAMPS.night_sky;
  buf.fillRect(0, 0, STAGE_LOGICAL_WIDTH, 88, sky[1]);
  buf.fillRect(0, 88, STAGE_LOGICAL_WIDTH, 74, MATCHDAY_RAMPS.stand_concrete[1]);
  buf.fillRect(0, 162, STAGE_LOGICAL_WIDTH, 14, MATCHDAY_RAMPS.led_board_off[0]);
  return { texture: toEdgePaddedTexture(buf), skyTopHex: sky[1], skyGlow: null };
}

export function createDynamicPixelSurface(
  width: number,
  height: number,
  edgePad = 0
): DynamicPixelSurface {
  const buf = new PixelBuffer(width, height);
  const canvas = document.createElement("canvas");
  canvas.width = width + edgePad * 2;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  let imageData: ImageData | null = null;
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    imageData = ctx.createImageData(canvas.width, height);
    ctx.putImageData(imageData, 0, 0);
  }
  const texture = new Texture({
    source: new CanvasSource({
      resource: canvas,
      scaleMode: "nearest",
      resolution: 1,
    }),
  });
  return { edgePad, canvas, buf, texture, ctx, imageData };
}

export function flushPixelSurface(surface: DynamicPixelSurface): void {
  const { ctx, imageData } = surface;
  if (!ctx || !imageData) {
    return;
  }
  if (surface.edgePad === 0) imageData.data.set(surface.buf.data);
  else copyWithMirroredEdges(surface.buf, imageData.data, surface.edgePad);
  ctx.putImageData(imageData, 0, 0);
  surface.texture.source.update();
}

function copyWithMirroredEdges(src: PixelBuffer, out: Uint8ClampedArray, pad: number): void {
  const w = src.width;
  const from = new Uint32Array(src.data.buffer, src.data.byteOffset, w * src.height);
  const to = new Uint32Array(out.buffer, out.byteOffset, (w + pad * 2) * src.height);
  for (let y = 0; y < src.height; y += 1) {
    const s = y * w;
    const d = y * (w + pad * 2) + pad;
    to.set(from.subarray(s, s + w), d);
    for (let i = 0; i < pad; i += 1) {
      to[d - 1 - i] = from[s + i]!;
      to[d + w + i] = from[s + w - 1 - i]!;
    }
  }
}

/** A still full-width picture with the mirrored columns of `STAGE_EDGE_PAD`. */
function toEdgePaddedTexture(src: PixelBuffer): Texture {
  const out = new PixelBuffer(src.width + STAGE_EDGE_PAD * 2, src.height);
  copyWithMirroredEdges(src, out.data, STAGE_EDGE_PAD);
  return out.toTexture();
}

// ============================================================================
// Dynamic 3D-Projected Perspective Pitch Renderer (y = 176..359, spec §2.3-2.5)
// ============================================================================

interface FloodlightShaftQuad {
  readonly zFar: number;
  readonly zNear: number;
  readonly xFarL: number;
  readonly xFarR: number;
  readonly xNearL: number;
  readonly xNearR: number;
}

const BACKVIEW_FLOODLIGHT_SHAFTS: readonly FloodlightShaftQuad[] = [
  // Key shaft from left floodlight tower (spec §2.5)
  { zFar: 4, zNear: 24, xFarL: -6.2, xFarR: -4.0, xNearL: -2.4, xNearR: 0.6 },
  // Fill shaft from right floodlight tower (spec §2.5)
  { zFar: -2, zNear: 7, xFarL: 2.6, xFarR: 4.4, xNearL: -0.2, xNearR: 1.6 },
] as const;

function clipSegmentToNearPlane(
  a: PitchPoint,
  b: PitchPoint,
  camZ: number
): readonly [PitchPoint, PitchPoint] | null {
  const maxZ = camZ - NEAR_PLANE_M;
  const aIn = a.zM <= maxZ;
  const bIn = b.zM <= maxZ;
  if (!aIn && !bIn) {
    return null;
  }
  if (aIn && bIn) {
    return [a, b];
  }
  const t = (maxZ - a.zM) / (b.zM - a.zM);
  const clipped: PitchPoint = {
    xM: a.xM + (b.xM - a.xM) * t,
    yM: a.yM + (b.yM - a.yM) * t,
    zM: maxZ,
  };
  return aIn ? [a, clipped] : [clipped, b];
}

function resolveChalkHex(depthM: number): string {
  return depthM <= 30
    ? MATCHDAY_RAMPS.pitch_line_chalk[2]
    : MATCHDAY_RAMPS.pitch_line_chalk[1];
}

function drawProjectedPitchSegment(
  buf: PixelBuffer,
  a: PitchPoint,
  b: PitchPoint,
  cam: Pick<BackViewCamera, "camX" | "camY" | "camZ" | "focalLength" | "horizonY">,
  theme: ThemeId,
  options: { readonly thickenNear?: boolean } = {}
): void {
  const clipped = clipSegmentToNearPlane(a, b, cam.camZ);
  if (!clipped) {
    return;
  }
  const [p0, p1] = clipped;
  const s0 = projectPitch(p0, cam);
  const s1 = projectPitch(p1, cam);
  if (!s0.visible || !s1.visible) {
    return;
  }
  const y0 = s0.screenY - HORIZON_Y;
  const y1 = s1.screenY - HORIZON_Y;
  if ((y0 < 0 && y1 < 0) || (y0 >= buf.height && y1 >= buf.height)) {
    return;
  }

  const midDepth = (s0.depthM + s1.depthM) * 0.5;
  const hex = resolveChalkHex(midDepth);
  if (theme === "christmas" && y0 === y1) {
    buf.drawLine(
      s0.screenX,
      y0 + 1,
      s1.screenX,
      y1 + 1,
      CHRISTMAS_RAMPS.xmas_snow_pitch[1],
      1
    );
  }
  buf.drawLine(s0.screenX, y0, s1.screenX, y1, hex, 1);

  if (options.thickenNear && Math.min(s0.depthM, s1.depthM) <= 16 && y0 !== y1) {
    buf.drawLine(
      s0.screenX + 1,
      y0,
      s1.screenX + 1,
      y1,
      MATCHDAY_RAMPS.pitch_line_chalk[1],
      1
    );
  }
}

function drawProjectedArc3D(
  buf: PixelBuffer,
  centerXM: number,
  centerZM: number,
  radiusM: number,
  minZM: number | null,
  cam: Pick<BackViewCamera, "camX" | "camY" | "camZ" | "focalLength" | "horizonY">,
  theme: ThemeId
): void {
  const stepDeg = 2;
  let prev: PitchPoint | null = null;
  for (let deg = 0; deg <= 360; deg += stepDeg) {
    const rad = (deg * Math.PI) / 180;
    const xM = centerXM + Math.cos(rad) * radiusM;
    const zM = centerZM + Math.sin(rad) * radiusM;
    if (minZM !== null && zM < minZM) {
      prev = null;
      continue;
    }
    const cur: PitchPoint = { xM, yM: 0, zM };
    if (prev) {
      drawProjectedPitchSegment(buf, prev, cur, cam, theme);
    }
    prev = cur;
  }
}

function drawProjectedSpot(
  buf: PixelBuffer,
  xM: number,
  zM: number,
  cam: Pick<BackViewCamera, "camX" | "camY" | "camZ" | "focalLength" | "horizonY">,
  theme: ThemeId
): void {
  const p = projectPitch({ xM, yM: 0, zM }, cam);
  if (!p.visible) {
    return;
  }
  const localY = p.screenY - HORIZON_Y;
  if (localY < 0 || localY >= buf.height) {
    return;
  }
  const w = p.scale < 12 ? 2 : p.scale < 25 ? 3 : 4;
  const h = p.scale < 25 ? 1 : 2;
  const sx = p.screenX - Math.floor(w / 2);
  const sy = localY - Math.floor(h / 2);
  if (theme === "christmas") {
    buf.fillRect(sx, sy + h, w, 1, CHRISTMAS_RAMPS.xmas_snow_pitch[1]);
  }
  buf.fillRect(sx, sy, w, h, resolveChalkHex(p.depthM));
}

/**
 * Pure 3D perspective pitch scanline & chalk-line renderer into a 640x184 PixelBuffer
 * (rows y = 176..359). Unit-testable without DOM canvas!
 */
/**
 * PB05c S5 opt-in options for the hybrid variable-horizon pitch buffer. Omitted = the production
 * buffer exactly as before (origin `HORIZON_Y`, opaque apron above the horizon, built-in lines).
 */
export interface BackViewPitchBufferOptions {
  /** Screen row of buffer row 0 (hybrid: the smallest preset horizon). */
  readonly originY?: number;
  /** Rows above this screen row stay fully transparent (the backdrop shows through). */
  readonly transparentAboveY?: number;
  /** Skip the built-in chalk lines (the hybrid draws near-plane-clipped markings instead). */
  readonly skipMarkings?: boolean;
  readonly highCamera?: boolean;
}

export function renderBackViewPitchBuffer(
  buf: PixelBuffer,
  theme: ThemeId,
  cam: Pick<
    BackViewCamera,
    "camX" | "camY" | "camZ" | "focalLength" | "horizonY" | "backdropOffsetY"
  >,
  options: BackViewPitchBufferOptions = {}
): void {
  const originY = options.originY ?? HORIZON_Y;
  const transparentAboveY = options.transparentAboveY ?? -Infinity;
  const isWinter = theme === "christmas";
  const apronRgb = hexToRgb(
    isWinter ? CHRISTMAS_RAMPS.xmas_snow_pitch[1] : MATCHDAY_RAMPS.turf[1]
  );
  const stripeARgb = hexToRgb(
    isWinter ? CHRISTMAS_RAMPS.xmas_snow_pitch[2] : MATCHDAY_RAMPS.turf[2]
  );
  const stripeBRgb = hexToRgb(
    isWinter ? CHRISTMAS_RAMPS.xmas_snow_pitch[3] : MATCHDAY_RAMPS.turf[3]
  );
  const litARgb = hexToRgb(isWinter ? "#A9C4C3" : "#438D36");
  const litBRgb = hexToRgb(isWinter ? "#D0DFD2" : "#62A141");
  const trampledRgb = hexToRgb(CHRISTMAS_RAMPS.xmas_snow_pitch[1]);

  const kConst = cam.focalLength * cam.camY; // 1160
  const width = buf.width;
  const height = buf.height;
  const px = new Uint32Array(buf.data.buffer, buf.data.byteOffset, width * height);
  const pack = ({ r, g, b }: ReturnType<typeof hexToRgb>): number =>
    new Uint32Array(new Uint8ClampedArray([r, g, b, 255]).buffer)[0]!;
  const [apron, stripeA, stripeB, litA, litB, trampled] = [
    apronRgb, stripeARgb, stripeBRgb, litARgb, litBRgb, trampledRgb,
  ].map(pack) as [number, number, number, number, number, number];

  // 1. Scanline mowing stripes, apron, trampled winter goalmouth, and diagonal floodlight shafts
  for (let localY = 0; localY < height; localY += 1) {
    const row = localY * width;
    const screenY = originY + localY;
    const dy = screenY - cam.horizonY;

    if (screenY < transparentAboveY) {
      px.fill(0, row, row + width);
      continue;
    }

    // Whole row in the apron colour first; the pitch is painted over it in spans.
    px.fill(apron, row, row + width);
    if (dy <= 0) {
      continue;
    }

    const depthM = kConst / dy;
    const zM = cam.camZ - depthM;
    const bandHeightRows = (kConst * MOW_STRIPE_Z_M) / (depthM * depthM);
    const isApronDepth = zM < -MOW_STRIPE_Z_M || bandHeightRows < 2;
    if (isApronDepth) {
      continue;
    }
    const stripeParity = ((Math.floor(zM / MOW_STRIPE_Z_M) % 2) + 2) % 2;

    const pxPerM = dy / cam.camY;
    const leftTouchX = Math.round(
      VIEWPORT_WIDTH / 2 + (-PITCH_HALF_WIDTH_M - cam.camX) * pxPerM
    );
    const rightTouchX = Math.round(
      VIEWPORT_WIDTH / 2 + (PITCH_HALF_WIDTH_M - cam.camX) * pxPerM
    );

    // Precompute active floodlight shaft screen-X spans for this row
    let shaft0L = 1;
    let shaft0R = -1;
    let shaft1L = 1;
    let shaft1R = -1;
    const s0 = BACKVIEW_FLOODLIGHT_SHAFTS[0]!;
    if (!options.highCamera && zM >= s0.zFar && zM <= s0.zNear) {
      const t = (zM - s0.zFar) / (s0.zNear - s0.zFar);
      const xl = s0.xFarL + (s0.xNearL - s0.xFarL) * t;
      const xr = s0.xFarR + (s0.xNearR - s0.xFarR) * t;
      shaft0L = Math.round(VIEWPORT_WIDTH / 2 + (xl - cam.camX) * pxPerM);
      shaft0R = Math.round(VIEWPORT_WIDTH / 2 + (xr - cam.camX) * pxPerM);
    }
    const s1 = BACKVIEW_FLOODLIGHT_SHAFTS[1]!;
    if (!options.highCamera && zM >= s1.zFar && zM <= s1.zNear) {
      const t = (zM - s1.zFar) / (s1.zNear - s1.zFar);
      const xl = s1.xFarL + (s1.xNearL - s1.xFarL) * t;
      const xr = s1.xFarR + (s1.xNearR - s1.xFarR) * t;
      shaft1L = Math.round(VIEWPORT_WIDTH / 2 + (xl - cam.camX) * pxPerM);
      shaft1R = Math.round(VIEWPORT_WIDTH / 2 + (xr - cam.camX) * pxPerM);
    }

    // Christmas subtle trampled snow patch in the goalmouth (zM in [0, 5.5], |xM| <= 5)
    const inTrampledZ = isWinter && zM >= 0 && zM <= SIX_YARD_Z_M;
    const trampledL = inTrampledZ
      ? Math.round(VIEWPORT_WIDTH / 2 + (-5 - cam.camX) * pxPerM)
      : 1;
    const trampledR = inTrampledZ
      ? Math.round(VIEWPORT_WIDTH / 2 + (5 - cam.camX) * pxPerM)
      : -1;

    const bayerRow = BAYER_4X4[screenY % 4]!;
    const lo = Math.max(0, leftTouchX);
    const hi = Math.min(width - 1, rightTouchX);
    if (hi < lo) {
      continue;
    }
    px.fill(stripeParity === 0 ? stripeA : stripeB, row + lo, row + hi + 1);

    // Later spans win: trampled snow under the floodlight shafts. Edge pixels are dithered.
    const span = (from: number, to: number, solidFrom: number, solidTo: number, colour: number): void => {
      const x1 = Math.min(hi, to);
      for (let x = Math.max(lo, from); x <= x1; x += 1) {
        if ((x >= solidFrom && x <= solidTo) || bayerRow[x % 4]! < 8) px[row + x] = colour;
      }
    };
    if (inTrampledZ) span(trampledL, trampledR, trampledL + 2, trampledR - 2, trampled);
    const lit = stripeParity === 0 ? litA : litB;
    span(shaft0L, shaft0R, shaft0L, shaft0R - 2, lit);
    span(shaft1L, shaft1R, shaft1L, shaft1R - 2, lit);
  }

  if (options.skipMarkings) {
    return;
  }

  // 2. Crisp 1px projected white chalk lines using `projectPitch()` with crowding guard (§2.4)
  const occupiedHorizRows: number[] = [];
  const tryDrawHorizontalLine = (
    zM: number,
    halfWidthM: number,
    alwaysDraw = false
  ): boolean => {
    const center = projectPitch({ xM: 0, yM: 0, zM }, cam);
    if (!center.visible) {
      return false;
    }
    const localY = center.screenY - HORIZON_Y;
    if (localY < 0 || localY >= height) {
      return false;
    }
    if (
      !alwaysDraw &&
      occupiedHorizRows.some((usedRow) => Math.abs(usedRow - localY) < 2)
    ) {
      return false;
    }
    const left = projectPitch({ xM: -halfWidthM, yM: 0, zM }, cam);
    const right = projectPitch({ xM: halfWidthM, yM: 0, zM }, cam);
    const x0 = Math.max(0, Math.min(width - 1, left.screenX));
    const x1 = Math.max(0, Math.min(width - 1, right.screenX));
    const chalk = resolveChalkHex(center.depthM);
    const nearWeight = (kConst * 0.12) / (center.depthM * center.depthM) >= 1.5;

    if (isWinter) {
      buf.drawLine(
        x0,
        localY + (nearWeight ? 2 : 1),
        x1,
        localY + (nearWeight ? 2 : 1),
        CHRISTMAS_RAMPS.xmas_snow_pitch[1],
        1
      );
    }
    buf.drawLine(x0, localY, x1, localY, chalk, 1);
    if (nearWeight && localY + 1 < height) {
      buf.drawLine(x0, localY + 1, x1, localY + 1, chalk, 1);
    }
    occupiedHorizRows.push(localY);
    return true;
  };

  // Priority order per spec §2.4: goal line > 18-yd > 6-yd > halfway > D > center circle > spots
  tryDrawHorizontalLine(0, PITCH_HALF_WIDTH_M, true);
  tryDrawHorizontalLine(BOX_Z_M, BOX_HALF_W_M);
  tryDrawHorizontalLine(SIX_YARD_Z_M, SIX_YARD_HALF_W_M);
  tryDrawHorizontalLine(HALFWAY_Z_M, PITCH_HALF_WIDTH_M);

  // Receding box sides (18-yard box & 6-yard box) + touchlines
  for (const sideSign of [-1, 1] as const) {
    drawProjectedPitchSegment(
      buf,
      { xM: sideSign * BOX_HALF_W_M, yM: 0, zM: 0 },
      { xM: sideSign * BOX_HALF_W_M, yM: 0, zM: BOX_Z_M },
      cam,
      theme,
      { thickenNear: true }
    );
    drawProjectedPitchSegment(
      buf,
      { xM: sideSign * SIX_YARD_HALF_W_M, yM: 0, zM: 0 },
      { xM: sideSign * SIX_YARD_HALF_W_M, yM: 0, zM: SIX_YARD_Z_M },
      cam,
      theme,
      { thickenNear: true }
    );
    drawProjectedPitchSegment(
      buf,
      { xM: sideSign * PITCH_HALF_WIDTH_M, yM: 0, zM: 0 },
      { xM: sideSign * PITCH_HALF_WIDTH_M, yM: 0, zM: HALFWAY_Z_M + 10 },
      cam,
      theme
    );
  }

  // Penalty Arc D (only zM >= 16.5 around (0, 11), r = 9.15m)
  drawProjectedArc3D(
    buf,
    0,
    PENALTY_SPOT_Z_M,
    PENALTY_ARC_R_M,
    BOX_Z_M,
    cam,
    theme
  );

  // Center Circle (around (0, 52.5), r = 9.15m) & Center Spot
  drawProjectedArc3D(buf, 0, HALFWAY_Z_M, CENTER_CIRCLE_R_M, null, cam, theme);
  drawProjectedSpot(buf, 0, HALFWAY_Z_M, cam, theme);

  // Penalty Spot (0, 11.0)
  drawProjectedSpot(buf, 0, PENALTY_SPOT_Z_M, cam, theme);
}

export function renderBackViewPitch3D(
  surface: DynamicPixelSurface,
  theme: ThemeId,
  cam: Pick<
    BackViewCamera,
    "camX" | "camY" | "camZ" | "focalLength" | "horizonY" | "backdropOffsetY"
  >
): void {
  renderBackViewPitchBuffer(surface.buf, theme, cam);
  flushPixelSurface(surface);
}

// ============================================================================
// Front-View 3D-Projected Goalpost + Damped-Spring Pixel Net (spec §2.6)
// ============================================================================

function fillBayerQuad(
  buf: PixelBuffer,
  tl: readonly [number, number],
  tr: readonly [number, number],
  bl: readonly [number, number],
  br: readonly [number, number],
  hex: string
): void {
  const minY = Math.max(0, Math.floor(Math.min(tl[1], tr[1], bl[1], br[1])));
  const maxY = Math.min(
    buf.height - 1,
    Math.ceil(Math.max(tl[1], tr[1], bl[1], br[1]))
  );
  const { r, g, b } = hexToRgb(hex);
  const hSpan = Math.max(1, maxY - minY);

  for (let y = minY; y <= maxY; y += 1) {
    const v = (y - minY) / hSpan;
    const xL = Math.round(tl[0] + (bl[0] - tl[0]) * v);
    const xR = Math.round(tr[0] + (br[0] - tr[0]) * v);
    const startX = Math.max(0, Math.min(xL, xR));
    const endX = Math.min(buf.width - 1, Math.max(xL, xR));
    const bayerRow = BAYER_4X4[y % 4]!;
    for (let x = startX; x <= endX; x += 1) {
      if (bayerRow[x % 4]! < 4) {
        buf.setRgba(x, y, r, g, b, 220);
      }
    }
  }
}

function drawBackViewNetGrid(
  buf: PixelBuffer,
  grid: BackViewNetGrid,
  cam: Pick<BackViewCamera, "camX" | "camY" | "camZ" | "focalLength" | "horizonY">,
  horizHex: string,
  vertHex: string,
  originY: number,
  strideCols: number,
  strideRows: number
): void {
  const { cols, rows, nodes } = grid;
  const projX = new Int16Array(nodes.length);
  const projY = new Int16Array(nodes.length);
  const projVis = new Uint8Array(nodes.length);

  for (let i = 0; i < nodes.length; i += 1) {
    const node = nodes[i]!;
    const p = projectPitch({ xM: node.xM, yM: node.yM, zM: node.zM }, cam);
    if (p.visible) {
      projX[i] = p.screenX + Math.round(node.dxPx);
      projY[i] = p.screenY - originY + Math.round(node.dyPx);
      projVis[i] = 1;
    }
  }

  // Horizontal strands
  for (let r = 0; r < rows; r += strideRows) {
    for (let c = 0; c < cols - 1; c += 1) {
      const i0 = r * cols + c;
      const i1 = r * cols + c + 1;
      if (projVis[i0] && projVis[i1]) {
        buf.drawLine(
          projX[i0]!,
          projY[i0]!,
          projX[i1]!,
          projY[i1]!,
          horizHex,
          1,
          215
        );
      }
    }
  }

  // Vertical strands
  for (let c = 0; c < cols; c += strideCols) {
    for (let r = 0; r < rows - 1; r += 1) {
      const i0 = r * cols + c;
      const i1 = (r + 1) * cols + c;
      if (projVis[i0] && projVis[i1]) {
        buf.drawLine(
          projX[i0]!,
          projY[i0]!,
          projX[i1]!,
          projY[i1]!,
          vertHex,
          1,
          215
        );
      }
    }
  }
}

/**
 * Pure Back-View 3D goalpost + damped-spring pixel net renderer into `backBuf` and `frontBuf`
 * (covering screen rows `BACKVIEW_GOAL_CANVAS_Y .. BACKVIEW_GOAL_CANVAS_Y + BACKVIEW_GOAL_CANVAS_HEIGHT - 1`).
 *
 * Flush invariant (§1.5 #1): Left & right front posts run from the crossbar top row down to
 * `projectPitch({ xM: ±3.66, yM: 0, zM: 0 }, cam).screenY` INCLUSIVE at every camera distance!
 */
export function renderBackViewGoalBuffers(
  backBuf: PixelBuffer,
  frontBuf: PixelBuffer,
  lattice: BackViewNetLatticeState,
  theme: ThemeId,
  cam: Pick<BackViewCamera, "camX" | "camY" | "camZ" | "focalLength" | "horizonY">,
  rattleX = 0,
  rattleY = 0,
  scene = false
): void {
  backBuf.clear();
  frontBuf.clear();

  const originY = scene ? 0 : BACKVIEW_GOAL_CANVAS_Y;
  const hw = GOAL_HALF_WIDTH_M;
  const h = GOAL_HEIGHT_M;
  const d = GOAL_DEPTH_M;

  const frontLBase = projectPitch({ xM: -hw, yM: 0, zM: 0 }, cam);
  const frontRBase = projectPitch({ xM: hw, yM: 0, zM: 0 }, cam);
  const frontLTop = projectPitch({ xM: -hw, yM: h, zM: 0 }, cam);
  const frontRTop = projectPitch({ xM: hw, yM: h, zM: 0 }, cam);
  const backLBase = projectPitch({ xM: -hw, yM: 0, zM: -d }, cam);
  const backRBase = projectPitch({ xM: hw, yM: 0, zM: -d }, cam);
  const backLTop = projectPitch({ xM: -hw, yM: h, zM: -d }, cam);
  const backRTop = projectPitch({ xM: hw, yM: h, zM: -d }, cam);

  if (!frontLBase.visible || !frontRBase.visible || !frontLTop.visible) {
    return;
  }

  const net = MATCHDAY_RAMPS.goal_net;
  const white = MATCHDAY_RAMPS.goal_frame_white;
  const crimson = CHRISTMAS_RAMPS.xmas_candy_crimson;
  const isWinter = theme === "christmas";

  // 1. Back Layer: Net lattice (or 25% Bayer tint at long range >33m) + rear stanchions
  const nodeSpacingPx = (scene ? cam.focalLength/4 : 100) / Math.max(1, cam.camZ);
  if (nodeSpacingPx < 3.0) {
    // Spec §2.6.3 far fallback: static 25% Bayer tint, zero sub-3px moiré flicker
    if (backLTop.visible && backRTop.visible && backLBase.visible && backRBase.visible) {
      fillBayerQuad(
        backBuf,
        [backLTop.screenX, backLTop.screenY - originY],
        [backRTop.screenX, backRTop.screenY - originY],
        [backLBase.screenX, backLBase.screenY - originY],
        [backRBase.screenX, backRBase.screenY - originY],
        net[0]
      );
      fillBayerQuad(
        backBuf,
        [frontLTop.screenX, frontLTop.screenY - originY],
        [backLTop.screenX, backLTop.screenY - originY],
        [frontLBase.screenX, frontLBase.screenY - originY],
        [backLBase.screenX, backLBase.screenY - originY],
        net[0]
      );
      fillBayerQuad(
        backBuf,
        [backRTop.screenX, backRTop.screenY - originY],
        [frontRTop.screenX, frontRTop.screenY - originY],
        [backRBase.screenX, backRBase.screenY - originY],
        [frontRBase.screenX, frontRBase.screenY - originY],
        net[0]
      );
    }
  } else {
    // Crisp 1px Bresenham damped-spring pixel net mesh
    const stride = nodeSpacingPx < 5.5 ? 2 : 1;
    drawBackViewNetGrid(
      backBuf,
      lattice.backWall,
      cam,
      net[1],
      net[1],
      originY,
      stride,
      stride
    );
    drawBackViewNetGrid(
      backBuf,
      lattice.leftSide,
      cam,
      net[0],
      net[0],
      originY,
      stride,
      stride
    );
    drawBackViewNetGrid(
      backBuf,
      lattice.rightSide,
      cam,
      net[0],
      net[0],
      originY,
      stride,
      stride
    );
    drawBackViewNetGrid(
      backBuf,
      lattice.roof,
      cam,
      net[2],
      net[1],
      originY,
      stride,
      stride
    );
  }

  // Rear support stanchions & ground/roof frame bars (1px, behind scored balls)
  const rearBarHex = isWinter ? crimson[2] : white[1];
  if (backLBase.visible && backRBase.visible && backLTop.visible && backRTop.visible) {
    backBuf.drawLine(
      backLTop.screenX,
      backLTop.screenY - originY,
      backLBase.screenX,
      backLBase.screenY - originY,
      rearBarHex,
      1
    );
    backBuf.drawLine(
      backRTop.screenX,
      backRTop.screenY - originY,
      backRBase.screenX,
      backRBase.screenY - originY,
      rearBarHex,
      1
    );
    backBuf.drawLine(
      backLTop.screenX,
      backLTop.screenY - originY,
      backRTop.screenX,
      backRTop.screenY - originY,
      rearBarHex,
      1
    );
    backBuf.drawLine(
      backLBase.screenX,
      backLBase.screenY - originY,
      backRBase.screenX,
      backRBase.screenY - originY,
      white[0],
      1
    );
    backBuf.drawLine(
      frontLBase.screenX,
      frontLBase.screenY - originY,
      backLBase.screenX,
      backLBase.screenY - originY,
      white[0],
      1
    );
    backBuf.drawLine(
      frontRBase.screenX,
      frontRBase.screenY - originY,
      backRBase.screenX,
      backRBase.screenY - originY,
      white[0],
      1
    );
    backBuf.drawLine(
      frontLTop.screenX,
      frontLTop.screenY - originY,
      backLTop.screenX,
      backLTop.screenY - originY,
      rearBarHex,
      1
    );
    backBuf.drawLine(
      frontRTop.screenX,
      frontRTop.screenY - originY,
      backRTop.screenX,
      backRTop.screenY - originY,
      rearBarHex,
      1
    );
  }

  // 2. Front Layer: Left Post, Right Post, Crossbar (100% flush with goal-line row!)
  const w = Math.max(1, Math.round((scene ? cam.focalLength*0.12 : 48) / Math.max(1, cam.camZ)));
  const bandPx = Math.max(2, Math.round(0.25 * frontLBase.scale));
  const postBaseY = frontLBase.screenY - originY + rattleY;
  const barBottomY = frontLTop.screenY - originY + rattleY;
  const barTopY = barBottomY - w + 1;

  const leftInnerX = frontLBase.screenX + rattleX;
  const leftOuterX = leftInnerX - w + 1;
  const rightInnerX = frontRBase.screenX + rattleX;
  const rightOuterX = rightInnerX + w - 1;

  const shadowHex = isWinter
    ? CHRISTMAS_RAMPS.xmas_snow_pitch[0]
    : MATCHDAY_RAMPS.turf[0];

  // Left post: columns [leftOuterX .. leftInnerX], rows [barTopY .. postBaseY] INCLUSIVE!
  for (let y = barTopY; y <= postBaseY; y += 1) {
    for (let dx = 0; dx < w; dx += 1) {
      const px = leftOuterX + dx;
      const spiralOffset = w >= 3 ? dx : 0;
      const isCandyCrimson =
        isWinter && Math.floor((y + spiralOffset) / bandPx) % 2 === 0;
      const ramp = isCandyCrimson ? crimson : white;
      const col =
        w === 1 ? ramp[3] : dx === 0 ? ramp[3] : dx === w - 1 ? ramp[1] : ramp[2];
      frontBuf.setPixel(px, y, col);
    }
  }

  // Right post: columns [rightInnerX .. rightOuterX], rows [barTopY .. postBaseY] INCLUSIVE!
  for (let y = barTopY; y <= postBaseY; y += 1) {
    for (let dx = 0; dx < w; dx += 1) {
      const px = rightInnerX + dx;
      const spiralOffset = w >= 3 ? dx : 0;
      const isCandyCrimson =
        isWinter && Math.floor((y + spiralOffset) / bandPx) % 2 === 0;
      const ramp = isCandyCrimson ? crimson : white;
      const col =
        w === 1 ? ramp[3] : dx === 0 ? ramp[3] : dx === w - 1 ? ramp[1] : ramp[2];
      frontBuf.setPixel(px, y, col);
    }
  }

  // Crossbar: columns [leftOuterX .. rightOuterX], rows [barTopY .. barBottomY]
  for (let x = leftOuterX; x <= rightOuterX; x += 1) {
    for (let dy = 0; dy < w; dy += 1) {
      const py = barTopY + dy;
      const spiralOffset = w >= 3 ? dy : 0;
      const isCandyCrimson =
        isWinter && Math.floor((x + spiralOffset) / bandPx) % 2 === 0;
      const ramp = isCandyCrimson ? crimson : white;
      const col =
        w === 1 ? ramp[3] : dy === 0 ? ramp[3] : dy === w - 1 ? ramp[1] : ramp[2];
      frontBuf.setPixel(x, py, col);
    }
  }

  // 1px turf contact shadow directly under each post base (never overwriting goal-line row)
  frontBuf.fillRect(leftOuterX, postBaseY + 1, w, 1, shadowHex, 200);
  frontBuf.fillRect(rightInnerX, postBaseY + 1, w, 1, shadowHex, 200);
}

export function renderBackViewGoal3D(
  goalTextures: DynamicBackViewGoalTextures,
  lattice: BackViewNetLatticeState,
  theme: ThemeId,
  cam: Pick<BackViewCamera, "camX" | "camY" | "camZ" | "focalLength" | "horizonY">,
  rattleX = 0,
  rattleY = 0,
  scene = false
): void {
  renderBackViewGoalBuffers(
    goalTextures.back.buf,
    goalTextures.front.buf,
    lattice,
    theme,
    cam,
    rattleX,
    rattleY,
    scene
  );
  flushPixelSurface(goalTextures.back);
  flushPixelSurface(goalTextures.front);
  lattice.dirty = false;
}

// ============================================================================
// 5 Discrete Depth-Scaled Pixel Footballs (16 / 12 / 9 / 7 / 5 px, spec §2.10)
// ============================================================================

function buildBallFrame(
  theme: ThemeId,
  diameter: BallSizePx,
  options: {
    readonly rxScale?: number;
    readonly ryScale?: number;
    readonly rotStep?: number;
    readonly knuckleVariant?: "a" | "b";
    readonly pinkGlow?: boolean;
  } = {}
): Texture {
  // Cell slightly padded so squashed frames never clip; always even for clean center anchor
  const cell = Math.max(8, Math.ceil((diameter + 4) / 2) * 2);
  const buf = new PixelBuffer(cell, cell);
  const cx = (cell - 1) / 2;
  const cy = (cell - 1) / 2;
  const rx = (diameter / 2) * (options.rxScale ?? 1);
  const ry = (diameter / 2) * (options.ryScale ?? 1);
  const rotAngle = ((options.rotStep ?? 0) * Math.PI) / 4;

  const isWinter = theme === "christmas";
  const classic = MATCHDAY_RAMPS.ball_classic;
  const hivis = CHRISTMAS_RAMPS.xmas_hivis_ball;
  const outlineHex = options.pinkGlow
    ? "#9E2578"
    : isWinter
      ? "#9C2B0C" // Mandatory winter selout (spec §2.10 / B-7)
      : "#2B2D3E";

  const panelA = [Math.cos(rotAngle) * rx * 0.42, Math.sin(rotAngle) * ry * 0.42];
  const panelB = [
    Math.cos(rotAngle + 2.15) * rx * 0.55,
    Math.sin(rotAngle + 2.15) * ry * 0.55,
  ];
  const panelC = [
    Math.cos(rotAngle + 4.25) * rx * 0.55,
    Math.sin(rotAngle + 4.25) * ry * 0.55,
  ];

  const insideMask = new Uint8Array(cell * cell);
  for (let y = 0; y < cell; y += 1) {
    for (let x = 0; x < cell; x += 1) {
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      if (nx * nx + ny * ny <= 1.0) {
        insideMask[y * cell + x] = 1;
      }
    }
  }

  for (let y = 0; y < cell; y += 1) {
    for (let x = 0; x < cell; x += 1) {
      if (!insideMask[y * cell + x]) {
        continue;
      }
      const isEdge =
        x === 0 ||
        y === 0 ||
        x === cell - 1 ||
        y === cell - 1 ||
        !insideMask[y * cell + (x - 1)] ||
        !insideMask[y * cell + (x + 1)] ||
        !insideMask[(y - 1) * cell + x] ||
        !insideMask[(y + 1) * cell + x];
      if (isEdge) {
        buf.setPixel(x, y, outlineHex);
        continue;
      }

      const dx = x - cx;
      const dy = y - cy;
      const light = (-dx / rx) * 0.55 + (-dy / ry) * 0.65;

      if (options.pinkGlow) {
        const hex =
          light > 0.3 ? "#FAFAE0" : light > -0.15 ? "#FF8AE2" : "#FF5FC8";
        buf.setPixel(x, y, hex);
        continue;
      }

      let isDarkPanel = false;
      if (options.knuckleVariant === "a") {
        isDarkPanel = Math.hypot(dx, dy) < rx * 0.36;
      } else if (options.knuckleVariant === "b") {
        isDarkPanel = Math.abs(dx) < 1.0 && Math.abs(dy) < ry * 0.6;
      } else if (diameter >= 7) {
        const dA = Math.hypot(dx - panelA[0]!, dy - panelA[1]!);
        const dB = Math.hypot(dx - panelB[0]!, dy - panelB[1]!);
        const dC = Math.hypot(dx - panelC[0]!, dy - panelC[1]!);
        isDarkPanel = dA < rx * 0.34 || dB < rx * 0.28 || dC < rx * 0.28;
      } else {
        // Crisp 5px two-step spinning glint
        isDarkPanel =
          (options.rotStep ?? 0) % 2 === 1 && Math.abs(dx) < 0.8 && Math.abs(dy) < 0.8;
      }

      if (isWinter) {
        if (isDarkPanel) {
          buf.setPixel(x, y, light > 0.2 ? hivis[1] : hivis[0]);
        } else {
          const hex =
            light > 0.42
              ? hivis[4]
              : light > 0.05
                ? hivis[3]
                : light > -0.35
                  ? hivis[2]
                  : hivis[1];
          buf.setPixel(x, y, hex);
        }
      } else {
        if (isDarkPanel) {
          buf.setPixel(x, y, light > 0.25 ? classic[1] : classic[0]);
        } else {
          const hex =
            light > 0.38 ? classic[3] : light > -0.1 ? classic[2] : classic[1];
          buf.setPixel(x, y, hex);
        }
      }
    }
  }

  return buf.toTexture();
}

function buildBackViewBallAtlas(
  theme: ThemeId,
  shadowHex: string
): BackViewBallTextureAtlas {
  const bySize = {} as Record<BallSizePx, BallLodTextureSet>;
  for (const sizePx of BACKVIEW_BALL_SIZES) {
    const rollCount = sizePx === 5 ? 2 : 8;
    const roll = Array.from({ length: rollCount }, (_, step) =>
      buildBallFrame(theme, sizePx, { rotStep: step })
    );
    const hasSquash = sizePx >= 9;
    bySize[sizePx] = {
      sizePx,
      roll,
      squashH: hasSquash
        ? buildBallFrame(theme, sizePx, {
            rxScale: 1.18,
            ryScale: 0.82,
            rotStep: 0,
          })
        : roll[0]!,
      squashV: hasSquash
        ? buildBallFrame(theme, sizePx, {
            rxScale: 0.82,
            ryScale: 1.18,
            rotStep: 1,
          })
        : roll[0]!,
      knuckleA: buildBallFrame(theme, sizePx, { knuckleVariant: "a" }),
      knuckleB: buildBallFrame(theme, sizePx, { knuckleVariant: "b" }),
      glowPink: buildBallFrame(theme, sizePx, { pinkGlow: true }),
      shadow: buildContactShadowTexture(
        Math.max(4, sizePx),
        sizePx >= 12 ? 3 : 2,
        shadowHex
      ),
    };
  }
  return { bySize };
}

// ============================================================================
// PB05c hybrid far-ball LOD (owner feedback 20 Dec 2026: "as the ball gets farther away it just
// looks like a blue dot"). The near-ball atlas above is untouched.
//
// Same opaque footprint as the near-ball art (5 -> 6x6, 7 -> 8x8: a disc of diameter d in
// an even cell covers d + 1 px), so the ball is not drawn any larger. What changes is the
// readability at 1x: a #0E1528 outline (the hybrid FX outline) that separates the ball from the
// light roof band, a near-white core that separates it from the dark crowd, one highlight pixel,
// one or two panel pixels so it reads as a football, not a dot, and a soft bottom-right shade.
// Spin moves the panel pixel; it never darkens the whole centre.
// ============================================================================

/** Far buckets drawn with this art (larger buckets keep the atlas above). */
export const HYBRID_FAR_BALL_SIZES = [5, 7] as const;
export type HybridFarBallSize = (typeof HYBRID_FAR_BALL_SIZES)[number];

/** Opaque footprint (px) of each ball bucket as drawn: a disc of diameter d covers d + 1 px (16 -> 16). */
export const BALL_FOOTPRINT_PX: Readonly<Record<BallSizePx, number>> = { 16: 16, 12: 12, 9: 10, 7: 8, 5: 6 };

/** Width (px) of the hybrid far ball's light core, inside the outline. */
export const HYBRID_FAR_BALL_CORE_PX: Readonly<Record<HybridFarBallSize, number>> = { 5: 4, 7: 6 };

export const HYBRID_FAR_BALL_OUTLINE_HEX = "#0E1528";

export type HybridFarBallVariant = "roll" | "knuckleA" | "knuckleB";

interface HybridBallInk {
  readonly outline: string;
  readonly body: string;
  readonly highlight: string;
  readonly shade: string;
  readonly panel: string;
  readonly panelSoft: string;
}

function hybridBallInk(theme: ThemeId): HybridBallInk {
  if (theme === "christmas") {
    const hivis = CHRISTMAS_RAMPS.xmas_hivis_ball;
    // Mandatory winter selout (spec §2.10 / B-7) kept as the outline.
    return { outline: "#9C2B0C", body: hivis[3], highlight: hivis[4], shade: hivis[2], panel: hivis[0], panelSoft: hivis[2] };
  }
  const classic = MATCHDAY_RAMPS.ball_classic;
  return { outline: HYBRID_FAR_BALL_OUTLINE_HEX, body: classic[3], highlight: "#FFFFFF", shade: classic[2], panel: "#2B2D3E", panelSoft: classic[1] };
}

/**
 * Footprint maps, top-left lit. `O` outline, `H` highlight, `W` core, `S` shade, `.` empty.
 * Panel pixels are stamped on top per frame.
 */
const HYBRID_FAR_BALL_MAPS: Readonly<Record<HybridFarBallSize, readonly string[]>> = {
  5: [
    ".OOOO.",
    "OHWWWO",
    "OWWWWO",
    "OWWWSO",
    "OWWSSO",
    ".OOOO.",
  ],
  7: [
    "..OOOO..",
    ".OHHWWO.",
    "OHWWWWWO",
    "OWWWWWWO",
    "OWWWWWSO",
    "OWWWWSSO",
    ".OWSSSO.",
    "..OOOO..",
  ],
};

/** Panel pixel positions (footprint coords) per roll frame: a single panel orbiting the centre. */
const HYBRID_FAR_BALL_ROLL_PANELS: Readonly<Record<HybridFarBallSize, ReadonlyArray<ReadonlyArray<readonly [x: number, y: number, soft?: true]>>>> = {
  5: [
    [[2, 3]],
    [[3, 2]],
  ],
  7: [
    [[3, 3], [5, 5, true]],
    [[4, 3], [2, 5, true]],
    [[4, 4], [2, 2, true]],
    [[3, 4], [5, 2, true]],
  ],
};

const HYBRID_FAR_BALL_KNUCKLE_PANELS: Readonly<Record<HybridFarBallSize, Record<"knuckleA" | "knuckleB", ReadonlyArray<readonly [x: number, y: number, soft?: true]>>>> = {
  5: { knuckleA: [[2, 2], [3, 3]], knuckleB: [[3, 2], [2, 3]] },
  7: { knuckleA: [[3, 3], [4, 3], [3, 4], [4, 4, true]], knuckleB: [[4, 3], [4, 4], [3, 3, true]] },
};

/** Roll frames per far bucket (the host indexes them with `spinStep % length`, like the near atlas). */
export const HYBRID_FAR_BALL_ROLL_FRAMES: Readonly<Record<HybridFarBallSize, number>> = { 5: 2, 7: 4 };

/**
 * One hybrid far-ball frame as a `PixelBuffer`: an even cell (footprint + 2 px margin) so the host's
 * 0.5 anchor stays on whole pixels, footprint centred.
 */
export function buildHybridFarBallBuffer(
  theme: ThemeId,
  sizePx: HybridFarBallSize,
  variant: HybridFarBallVariant,
  frame = 0
): PixelBuffer {
  const map = HYBRID_FAR_BALL_MAPS[sizePx];
  const footprint = map.length;
  const cell = footprint + 2;
  const off = 1;
  const ink = hybridBallInk(theme);
  const buf = new PixelBuffer(cell, cell);
  const hexFor: Record<string, string> = { O: ink.outline, H: ink.highlight, W: ink.body, S: ink.shade };
  for (let y = 0; y < footprint; y += 1) {
    for (let x = 0; x < footprint; x += 1) {
      const hex = hexFor[map[y]![x]!];
      if (hex) buf.setPixel(off + x, off + y, hex);
    }
  }
  const rolls = HYBRID_FAR_BALL_ROLL_PANELS[sizePx];
  const panels = variant === "roll"
    ? rolls[((frame % rolls.length) + rolls.length) % rolls.length]!
    : HYBRID_FAR_BALL_KNUCKLE_PANELS[sizePx][variant];
  for (const [x, y, soft] of panels) {
    buf.setPixel(off + x, off + y, soft ? ink.panelSoft : ink.panel);
  }
  return buf;
}

export interface HybridFarBallTextureSet {
  readonly sizePx: HybridFarBallSize;
  readonly roll: readonly Texture[];
  readonly knuckleA: Texture;
  readonly knuckleB: Texture;
}

export type HybridFarBallTextures = Readonly<Record<HybridFarBallSize, HybridFarBallTextureSet>>;

/** Builds the hybrid far-ball textures for a theme (6 + 8 tiny textures; the host destroys them). */
export function buildHybridFarBallTextures(theme: ThemeId): HybridFarBallTextures {
  const set = (sizePx: HybridFarBallSize): HybridFarBallTextureSet => ({
    sizePx,
    roll: Array.from({ length: HYBRID_FAR_BALL_ROLL_FRAMES[sizePx] }, (_, frame) =>
      buildHybridFarBallBuffer(theme, sizePx, "roll", frame).toTexture()),
    knuckleA: buildHybridFarBallBuffer(theme, sizePx, "knuckleA").toTexture(),
    knuckleB: buildHybridFarBallBuffer(theme, sizePx, "knuckleB").toTexture(),
  });
  return { 5: set(5), 7: set(7) };
}

export function destroyHybridFarBallTextures(textures: HybridFarBallTextures | null): void {
  if (!textures) return;
  for (const size of HYBRID_FAR_BALL_SIZES) {
    const set = textures[size];
    for (const texture of [...set.roll, set.knuckleA, set.knuckleB]) texture.destroy(true);
  }
}

// ============================================================================
// Overlays & FX Textures (Aurora, LED boards, Snow, Snow Puffs, Sparks, Sleigh)
// ============================================================================

function buildContactShadowTexture(
  width: number,
  height: number,
  hex: string
): Texture {
  const buf = new PixelBuffer(width, height);
  buf.fillEllipse(
    (width - 1) / 2,
    (height - 1) / 2,
    width / 2 - 0.3,
    height / 2 - 0.2,
    hex,
    210
  );
  return buf.toTexture();
}

function buildAuroraFlashOverlay(): Texture {
  const buf = new PixelBuffer(STAGE_LOGICAL_WIDTH, 88);
  const g = CHRISTMAS_RAMPS.xmas_aurora_green;
  const v = CHRISTMAS_RAMPS.xmas_aurora_violet_tail;
  for (let x = 0; x < STAGE_LOGICAL_WIDTH; x += 1) {
    const wave =
      Math.sin((x / STAGE_LOGICAL_WIDTH) * Math.PI * 4) * 8 +
      Math.cos((x / STAGE_LOGICAL_WIDTH) * Math.PI * 2 + 0.8) * 5;
    const topY = Math.max(2, Math.round(16 + wave));
    const botY = Math.min(82, topY + 26);
    for (let y = topY; y <= botY; y += 1) {
      const rel = y - topY;
      const bayer = BAYER_4X4[y % 4]![x % 4]!;
      if (rel <= 2 && bayer >= 8) {
        continue;
      }
      if (botY - y <= 2 && bayer >= 8) {
        continue;
      }
      const hex = rel <= 7 ? v[2] : rel <= 16 ? g[3] : g[4];
      buf.setPixel(x, y, hex, 190);
    }
  }
  return toEdgePaddedTexture(buf);
}

/** The perimeter boards with `text` running round all of them, one copy centred behind the goal. */
export function buildLedPulseBanner(
  text: string,
  colorHex: string,
  look: { readonly bgHex?: string; readonly bgAlpha?: number; readonly rimHex?: string } = {}
): Texture {
  const width = STAGE_LOGICAL_WIDTH + STAGE_EDGE_PAD * 2;
  const buf = new PixelBuffer(width, 14);
  const rim = look.rimHex ?? colorHex;
  buf.fillRect(0, 0, width, 14, look.bgHex ?? "#0F121C", look.bgAlpha ?? 230);
  buf.fillRect(0, 0, width, 1, rim, 255);
  buf.fillRect(0, 13, width, 1, rim, 255);
  const phrase = `${text} * `;
  const step = phrase.length * 4;
  const centred = Math.round(width / 2 - (text.length * 4 - 1) / 2);
  for (let x = (centred % step) - step; x < width; x += step) buf.drawPixelText3x5(x, 4, phrase, colorHex);
  return buf.toTexture();
}

function buildSnowflakeTexture(size: number, hex: string): Texture {
  const buf = new PixelBuffer(size, size);
  buf.fillRect(0, 0, size, size, hex);
  return buf.toTexture();
}

function buildSnowPuffTextures(small = false): readonly Texture[] {
  const snow = CHRISTMAS_RAMPS.xmas_snow_pitch;
  const alphas = [220, 180, 120, 70] as const;
  const w = small ? 8 : 16;
  const h = small ? 6 : 12;
  const cx = w / 2;
  return [0, 1, 2, 3].map((frame) => {
    const buf = new PixelBuffer(w, h);
    const spread = (small ? 1 : 2) + frame * (small ? 1 : 2);
    const a = alphas[frame]!;
    const r = small ? 1.5 : 3;
    const ry = small ? 1 : 2;
    buf.fillEllipse(cx - spread * 0.5, h - 2 - frame * 0.5, r, ry, snow[4], a);
    buf.fillEllipse(cx + spread * 0.5, h - 2 - frame * 0.5, r, ry, snow[5], a);
    buf.fillEllipse(cx, h - 3 - frame * 0.5, r, ry, snow[3], a);
    return buf.toTexture();
  });
}

function buildPostSparkTextures(): readonly Texture[] {
  const white = MATCHDAY_RAMPS.goal_frame_white;
  const gold = MATCHDAY_RAMPS.floodlight_beam;
  return [0, 1, 2, 3].map((frame) => {
    const buf = new PixelBuffer(8, 8);
    const r = frame + 1;
    buf.setPixel(4, 4, gold[4]);
    buf.setPixel(4 - r, 4, white[3]);
    buf.setPixel(4 + r, 4, white[3]);
    buf.setPixel(4, 4 - r, gold[3]);
    buf.setPixel(4, 4 + r, white[2]);
    if (frame < 3) {
      buf.setPixel(4 - Math.max(1, r - 1), 4 - Math.max(1, r - 1), gold[2]);
      buf.setPixel(4 + Math.max(1, r - 1), 4 + Math.max(1, r - 1), white[2]);
    }
    return buf.toTexture();
  });
}

const REINDEER_BODY = [
  ".t.t...........",
  ".tt.t..........",
  "..ttt..........",
  "..bbb..........",
  "nbbbbb.........",
  "bbbbbbb......w.",
  "....bbbbbbbbbb.",
  "....bbbbbbbbbb.",
  "....bbbbbbbbbb.",
  "....sbbbbbbss..",
];
const REINDEER_LEGS = [
  ["...ss.s...s.ss.", "..ss..s...s..ss", ".s....s..s....s"],
  ["....ss.....ss..", "...ss.....ss...", "....s......s..."],
];
const SANTA_SLEIGH = [
  "..........rrr.........",
  ".........rrrrr........",
  "........wwwwwwr.......",
  "........ffffw.w.......",
  "........fwwwww........",
  ".......rwwwwwrr..gg...",
  "......rrrwwwrrr.gggg..",
  ".....wwrrrrrrrrgggggg.",
  "y....wwrrrrrrrrgggggg.",
  "yy...eeeeeeeeeeeeeeey.",
  ".ee.eeeeeeeeeeeeeeeee.",
  ".eeeeeeeeeeeeeeeeeee..",
  "..yyyyyyyyyyyyyyyyyy..",
  "...eeeeeeeeeeeeeeee...",
  "....y.....y.....y.....",
  "y...y.....y.....y...y.",
  ".yyyyyyyyyyyyyyyyyyyy.",
];

/**
 * Santa flies in front of the dark stands as often as in front of the sky, so he is lit art with a
 * dark outline: a plain silhouette is lost there.
 */
function buildSleighTextures(): readonly [Texture, Texture] {
  const ink: Readonly<Record<string, string>> = {
    t: "#E0C08A",
    b: "#B0743C",
    s: "#7A4A26",
    n: CHRISTMAS_RAMPS.xmas_fairy_crimson[0],
    w: CHRISTMAS_RAMPS.xmas_snowflake[2],
    r: CHRISTMAS_RAMPS.xmas_candy_crimson[2],
    f: "#F0B48C",
    g: "#C98A3C",
    e: CHRISTMAS_RAMPS.xmas_pine_tree[3],
    y: CHRISTMAS_RAMPS.xmas_fairy_gold[0],
  };
  const frame = (beat: 0 | 1): Texture => {
    const buf = new PixelBuffer(82, 22);
    const stamp = (rows: readonly string[], x0: number, y0: number) =>
      rows.forEach((row, y) =>
        [...row].forEach((key, x) => {
          if (ink[key]) buf.setPixel(x0 + x, y0 + y, ink[key]);
        })
      );
    stamp([...REINDEER_BODY, ...REINDEER_LEGS[beat]!], 1, 4 + beat);
    stamp([...REINDEER_BODY, ...REINDEER_LEGS[1 - beat]!].map((row) => row.replace("n", "s")), 18, 5 - beat);
    stamp(SANTA_SLEIGH, 38, 2);
    const outline: [number, number][] = [];
    for (let y = 0; y < buf.height; y += 1)
      for (let x = 0; x < 62; x += 1)
        if (!buf.hasPixel(x, y) && (buf.hasPixel(x - 1, y) || buf.hasPixel(x + 1, y) || buf.hasPixel(x, y - 1) || buf.hasPixel(x, y + 1)))
          outline.push([x, y]);
    for (const [x, y] of outline) buf.setPixel(x, y, CHRISTMAS_RAMPS.xmas_pine_tree[0]);
    // Reins, and the glitter the runners leave behind.
    buf.drawLine(7, 10 + beat, 22, 13 - beat, CHRISTMAS_RAMPS.xmas_fairy_gold[0]);
    buf.drawLine(24, 11 - beat, 43, 9, CHRISTMAS_RAMPS.xmas_fairy_gold[0]);
    for (const [x, y, big] of [[63, 17, 1], [66, 13, 0], [69, 18, 1], [73, 15, 0], [77, 18, 0], [80, 14, 0]] as const) {
      const at = x + beat * 2;
      buf.fillRect(at - 1, y - beat, big ? 2 : 1, big ? 2 : 1, CHRISTMAS_RAMPS.xmas_fairy_gold[(x + beat) % 2]!);
    }
    return buf.toTexture();
  };
  return [frame(0), frame(1)];
}

export interface BuildStadiumThemeTexturesOptions {
  /**
   * When false (Option A keeper atlas is active), only the 18 keeper contact-shadow
   * textures are built and the legacy articulated keeper pose atlas is skipped.
   */
  readonly includeLegacyKeeperAtlas?: boolean;
  /** Optional extended pitch height (>= BACKVIEW_PITCH_HEIGHT) for PB05a bottom overscan. */
  readonly pitchHeight?: number;
}

export function buildStadiumThemeTextures(
  theme: ThemeId,
  artSources: LoadedStageArtSources,
  options: BuildStadiumThemeTexturesOptions = {}
): StadiumThemeTextures {
  const includeLegacyKeeperAtlas = options.includeLegacyKeeperAtlas !== false;
  const bgPng =
    theme === "christmas"
      ? artSources.christmasBackdrop
      : artSources.matchdayBackdrop;
  const { texture: backdrop, skyTopHex, skyGlow } = buildBackViewBackdropTexture(
    theme,
    bgPng
  );
  const shadowHex =
    theme === "christmas"
      ? CHRISTMAS_RAMPS.xmas_snow_pitch[0]
      : MATCHDAY_RAMPS.turf[0];

  const strikerShadowsHuman: readonly [Texture, Texture, Texture] = [
    buildContactShadowTexture(34, 5, shadowHex),
    buildContactShadowTexture(26, 4, shadowHex),
    buildContactShadowTexture(18, 3, shadowHex),
  ];
  const strikerShadowsBear: readonly [Texture, Texture, Texture] = [
    buildContactShadowTexture(46, 6, shadowHex),
    buildContactShadowTexture(36, 5, shadowHex),
    buildContactShadowTexture(26, 4, shadowHex),
  ];
  const strikerShadowsSmall = {
    striker: buildContactShadowTexture(25, 4, shadowHex),
    bear: buildContactShadowTexture(33, 4, shadowHex),
  };
  const keeperShadows = buildBackViewKeeperShadowAtlas(shadowHex);

  return {
    backdrop,
    skyTopHex,
    skyGlow,
    pitch: createDynamicPixelSurface(
      STAGE_LOGICAL_WIDTH,
      Math.max(BACKVIEW_PITCH_HEIGHT, options.pitchHeight ?? BACKVIEW_PITCH_HEIGHT),
      STAGE_EDGE_PAD
    ),
    goal: {
      back: createDynamicPixelSurface(
        STAGE_LOGICAL_WIDTH,
        BACKVIEW_GOAL_CANVAS_HEIGHT
      ),
      front: createDynamicPixelSurface(
        STAGE_LOGICAL_WIDTH,
        BACKVIEW_GOAL_CANVAS_HEIGHT
      ),
    },
    auroraFlash: theme === "christmas" ? buildAuroraFlashOverlay() : null,
    ledPulseScreamer: buildLedPulseBanner("SCREAMER!", "#FF7A2F"),
    ledPulseHalfField: buildLedPulseBanner("HALF FIELD SHOT!", "#FF5FC8"),
    ball: buildBackViewBallAtlas(theme, shadowHex),
    strikerShadowHuman: strikerShadowsHuman[0],
    strikerShadowBear: strikerShadowsBear[0],
    strikerShadowsHuman,
    strikerShadowsBear,
    strikerShadowsSmall,
    keeperShadows,
    keeper: includeLegacyKeeperAtlas
      ? buildBackViewKeeperAtlas(artSources.keeperFrontview, keeperShadows)
      : null,
    snowFar: buildSnowflakeTexture(1, CHRISTMAS_RAMPS.xmas_snowflake[0]),
    snowMid: buildSnowflakeTexture(1, CHRISTMAS_RAMPS.xmas_snowflake[1]),
    snowNear: buildSnowflakeTexture(2, CHRISTMAS_RAMPS.xmas_snowflake[2]),
    snowPuff: buildSnowPuffTextures(false),
    snowPuffSmall: buildSnowPuffTextures(true),
    postSpark: buildPostSparkTextures(),
    sleigh: buildSleighTextures(),
  };
}

export function destroyStadiumThemeTextures(
  textures: StadiumThemeTextures | null
): void {
  if (!textures) {
    return;
  }
  const unique = new Set<Texture>();
  const push = (t: Texture | null | undefined) => {
    if (t) unique.add(t);
  };

  push(textures.backdrop);
  push(textures.skyGlow);
  push(textures.pitch.texture);
  push(textures.goal.back.texture);
  push(textures.goal.front.texture);
  push(textures.auroraFlash);
  push(textures.ledPulseScreamer);
  push(textures.ledPulseHalfField);
  push(textures.strikerShadowHuman);
  push(textures.strikerShadowBear);
  for (const t of textures.strikerShadowsHuman) push(t);
  for (const t of textures.strikerShadowsBear) push(t);
  push(textures.strikerShadowsSmall.striker);
  push(textures.strikerShadowsSmall.bear);
  push(textures.snowFar);
  push(textures.snowMid);
  push(textures.snowNear);
  for (const t of textures.sleigh) push(t);

  for (const t of textures.snowPuff) push(t);
  for (const t of textures.snowPuffSmall) push(t);
  for (const t of textures.postSpark) push(t);

  for (const sizePx of BACKVIEW_BALL_SIZES) {
    const lod = textures.ball.bySize[sizePx];
    for (const t of lod.roll) push(t);
    push(lod.squashH);
    push(lod.squashV);
    push(lod.knuckleA);
    push(lod.knuckleB);
    push(lod.glowPink);
    push(lod.shadow);
  }

  for (const bucket of KEEPER_SIZE_BUCKETS) {
    const ks = textures.keeperShadows.byBucket[bucket];
    push(ks.shadow);
    push(ks.shadowMid);
    push(ks.shadowSmall);
  }

  if (textures.keeper) {
    for (const bucket of KEEPER_SIZE_BUCKETS) {
      const k = textures.keeper.byBucket[bucket];
      for (const t of k.ready) push(t);
      push(k.set);
      for (const t of k.rush) push(t);
      for (const t of k.diveLowLeft) push(t);
      for (const t of k.diveLowRight) push(t);
      for (const t of k.diveHighLeft) push(t);
      for (const t of k.diveHighRight) push(t);
      push(k.diveFallLowLeft);
      push(k.diveFallLowRight);
      push(k.diveFallHighLeft);
      push(k.diveFallHighRight);
      push(k.diveLandLowLeft);
      push(k.diveLandLowRight);
      push(k.diveLandHighLeft);
      push(k.diveLandHighRight);
      push(k.saveLeft);
      push(k.saveRight);
      push(k.parry);
      for (const t of k.beatenLeft) push(t);
      for (const t of k.beatenRight) push(t);
      push(k.recover);
      push(k.shadow);
      push(k.shadowMid);
      push(k.shadowSmall);
    }
  }

  for (const tex of unique) {
    tex.destroy(true);
  }
}

export function destroyStrikerRigTextures(
  textures: StrikerRigTextures | null
): void {
  if (!textures) {
    return;
  }
  const unique = new Set<Texture>();
  const pushAll = (list: readonly Texture[]) => {
    for (const t of list) unique.add(t);
  };
  pushAll(textures.idle);
  pushAll(textures.run);
  pushAll(textures.runMirrored);
  pushAll(textures.windup);
  pushAll(textures.windupMirrored);
  pushAll(textures.strike);
  pushAll(textures.strikeMirrored);
  pushAll(textures.sidefoot);
  pushAll(textures.sidefootMirrored);
  pushAll(textures.chestControl);
  pushAll(textures.volley);
  pushAll(textures.volleyMirrored);
  pushAll(textures.trivela);
  pushAll(textures.trivelaMirrored);
  pushAll(textures.rabona);
  pushAll(textures.rabonaMirrored);
  pushAll(textures.leanBack);
  pushAll(textures.headerDive);
  pushAll(textures.headerDiveMirrored);
  pushAll(textures.acrobatic);
  pushAll(textures.acrobaticMirrored);
  pushAll(textures.auraCharge);
  pushAll(textures.celebrateRise);
  pushAll(textures.celebrateRun);
  pushAll(textures.celebrateFront);
  pushAll(textures.dejectedFront);
  pushAll(textures.walkFront);
  for (const tex of unique) {
    tex.destroy(true);
  }
}

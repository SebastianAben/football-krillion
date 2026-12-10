import { CanvasSource, Texture } from "pixi.js";
import type { ThemeId } from "@/contracts/game";
import type { ModularSpriteRigSpec } from "@/contracts/skins";
import {
  BAYER_4X4,
  CHRISTMAS_RAMPS,
  MATCHDAY_RAMPS,
  buildHueShiftedKitRamp,
  hexToRgb,
} from "./stagePalette";
import { createSeededRng } from "./stageState";

export const STAGE_LOGICAL_WIDTH = 320;
export const STAGE_LOGICAL_HEIGHT = 180;

/**
 * 3x5 pixel bitmap glyphs for LED perimeter boards & jersey numbers.
 * Crisp integer pixels only — never anti-aliased canvas text.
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
  "-": ["000", "000", "111", "000", "000"],
  " ": ["000", "000", "000", "000", "000"],
};

export class PixelBuffer {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.data = new Uint8ClampedArray(width * height * 4);
  }

  setPixel(x: number, y: number, hex: string, alpha: number = 255): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= this.width || iy < 0 || iy >= this.height) {
      return;
    }
    const { r, g, b } = hexToRgb(hex);
    const idx = (iy * this.width + ix) * 4;
    this.data[idx] = r;
    this.data[idx + 1] = g;
    this.data[idx + 2] = b;
    this.data[idx + 3] = alpha;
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
    for (let py = y0; py < y1; py += 1) {
      for (let px = x0; px < x1; px += 1) {
        this.setPixel(px, py, hex, alpha);
      }
    }
  }

  fillBayerBand(
    x: number,
    y: number,
    w: number,
    h: number,
    hexA: string,
    hexB: string,
    ratioB: number = 0.5
  ): void {
    const x0 = Math.round(x);
    const y0 = Math.round(y);
    const x1 = x0 + Math.round(w);
    const y1 = y0 + Math.round(h);
    const threshold = ratioB * 16;
    for (let py = y0; py < y1; py += 1) {
      const row = BAYER_4X4[((py % 4) + 4) % 4]!;
      for (let px = x0; px < x1; px += 1) {
        const bayerVal = row[((px % 4) + 4) % 4]!;
        this.setPixel(px, py, bayerVal < threshold ? hexB : hexA);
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
    for (let py = minY; py <= maxY; py += 1) {
      for (let px = minX; px <= maxX; px += 1) {
        const dx = (px - cx) / Math.max(0.5, rx);
        const dy = (py - cy) / Math.max(0.5, ry);
        if (dx * dx + dy * dy <= 1) {
          this.setPixel(px, py, hex, alpha);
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
    thickness: number = 1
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

    while (true) {
      if (thickness <= 1) {
        this.setPixel(ix0, iy0, hex);
      } else {
        this.fillRect(ix0, iy0, thickness, thickness, hex);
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

  drawPixelText(x: number, y: number, text: string, hex: string): number {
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
   * Generates a 1px selective outline (selout): lit side (top/left) uses litHex,
   * shadow side (bottom/right) uses shadowHex. Never pure black.
   */
  applySelectiveOutline(litHex: string, shadowHex: string): void {
    const toOutline: Array<{ x: number; y: number; lit: boolean }> = [];
    for (let y = 1; y < this.height - 1; y += 1) {
      for (let x = 1; x < this.width - 1; x += 1) {
        if (this.hasPixel(x, y)) {
          continue;
        }
        const hasRight = this.hasPixel(x + 1, y);
        const hasBottom = this.hasPixel(x, y + 1);
        const hasLeft = this.hasPixel(x - 1, y);
        const hasTop = this.hasPixel(x, y - 1);
        if (hasRight || hasBottom || hasLeft || hasTop) {
          // Top-left key light: outline pixels on upper/left edge get litHex
          const isLitSide = (hasRight || hasBottom) && !(hasLeft && hasTop);
          toOutline.push({ x, y, lit: isLitSide });
        }
      }
    }
    for (const px of toOutline) {
      this.setPixel(px.x, px.y, px.lit ? litHex : shadowHex);
    }
  }

  /**
   * Builds a vertically flipped wet-turf reflection (max 10px tall,
   * row-alternating mask, zero alpha) per docs/design-system.md §4.6.
   */
  createWetReflectionBuffer(
    feetY: number,
    reflectionHex: string,
    maxRows: number = 10
  ): PixelBuffer {
    const out = new PixelBuffer(this.width, maxRows);
    for (let row = 0; row < maxRows; row += 1) {
      if (row % 2 === 1) {
        continue; // row-alternating mask
      }
      const srcY = feetY - row - 1;
      if (srcY < 0 || srcY >= this.height) {
        continue;
      }
      for (let x = 0; x < this.width; x += 1) {
        if (this.hasPixel(x, srcY)) {
          out.setPixel(x, row, reflectionHex);
        }
      }
    }
    return out;
  }

  toTexture(): Texture {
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
    const source = new CanvasSource({
      resource: canvas,
      scaleMode: "nearest",
      resolution: 1,
    });
    return new Texture({ source });
  }
}

export interface StadiumThemeTextures {
  readonly sky: Texture;
  readonly aurora: Texture | null;
  readonly auroraBright: Texture | null;
  readonly towersA: Texture;
  readonly towersB: Texture;
  readonly standsA: Texture;
  readonly standsB: Texture;
  readonly ledCasing: Texture;
  readonly ledStrip: Texture;
  readonly ledStripWidth: number;
  readonly pitch: Texture;
  readonly goalBackNet: Texture;
  readonly goalFrontFrame: Texture;
  readonly floodlightCones: Texture;
  readonly ball: Texture;
  readonly contactShadowSmall: Texture;
  readonly contactShadowActor: Texture;
  readonly keeperIdleA: Texture;
  readonly keeperIdleB: Texture;
  readonly keeperDive: Texture;
  readonly keeperReflection: Texture;
  readonly snowFar: Texture;
  readonly snowMid: Texture;
  readonly snowNear: Texture;
}

export interface StrikerRigTextures {
  readonly idleA: Texture;
  readonly idleB: Texture;
  readonly kick: Texture;
  readonly celebrate: Texture;
  readonly reflection: Texture;
}

function buildSkyTexture(theme: ThemeId): Texture {
  const buf = new PixelBuffer(STAGE_LOGICAL_WIDTH, 44);
  const ramp =
    theme === "christmas"
      ? CHRISTMAS_RAMPS.xmas_night_sky
      : MATCHDAY_RAMPS.night_sky;

  // 5 horizontal bands with <=2px Bayer 4x4 transition strips
  buf.fillRect(0, 0, STAGE_LOGICAL_WIDTH, 9, ramp[0]);
  buf.fillBayerBand(0, 9, STAGE_LOGICAL_WIDTH, 2, ramp[0], ramp[1], 0.5);
  buf.fillRect(0, 11, STAGE_LOGICAL_WIDTH, 8, ramp[1]);
  buf.fillBayerBand(0, 19, STAGE_LOGICAL_WIDTH, 2, ramp[1], ramp[2], 0.5);
  buf.fillRect(0, 21, STAGE_LOGICAL_WIDTH, 8, ramp[2]);
  buf.fillBayerBand(0, 29, STAGE_LOGICAL_WIDTH, 2, ramp[2], ramp[3], 0.5);
  buf.fillRect(0, 31, STAGE_LOGICAL_WIDTH, 7, ramp[3]);
  buf.fillBayerBand(0, 38, STAGE_LOGICAL_WIDTH, 2, ramp[3], ramp[4], 0.5);
  buf.fillRect(0, 40, STAGE_LOGICAL_WIDTH, 4, ramp[4]);

  // Deterministic <= 20 lone star pixels in upper sky
  const rng = createSeededRng(theme === "christmas" ? 1225 : 6410);
  const starColors =
    theme === "christmas"
      ? [CHRISTMAS_RAMPS.xmas_snowflake[1], CHRISTMAS_RAMPS.xmas_snowflake[2]]
      : [MATCHDAY_RAMPS.floodlight_beam[3], MATCHDAY_RAMPS.goal_frame_white[3]];
  const starCount = 18;
  for (let i = 0; i < starCount; i += 1) {
    const sx = 24 + Math.floor(rng() * (STAGE_LOGICAL_WIDTH - 48));
    const sy = 2 + Math.floor(rng() * 24);
    const col = starColors[i % starColors.length]!;
    buf.setPixel(sx, sy, col);
  }

  return buf.toTexture();
}

function buildAuroraTexture(bright: boolean): Texture {
  const width = STAGE_LOGICAL_WIDTH;
  const height = 34; // y 4..37
  const buf = new PixelBuffer(width, height);
  const g = CHRISTMAS_RAMPS.xmas_aurora_green;
  const v = CHRISTMAS_RAMPS.xmas_aurora_violet_tail;
  const shift = bright ? 1 : 0;

  for (let x = 0; x < width; x += 1) {
    const waveA = Math.sin((x / width) * Math.PI * 4) * 5;
    const waveB = Math.cos((x / width) * Math.PI * 2 + 1.1) * 3;
    const centerY = Math.round(16 + waveA + waveB);
    const curtainH = Math.round(10 + Math.sin((x / width) * Math.PI * 6) * 3);
    const topY = Math.max(0, centerY - Math.floor(curtainH / 2));
    const bottomY = Math.min(height - 1, topY + curtainH);

    for (let y = topY; y <= bottomY; y += 1) {
      const rel = y - topY;
      const bayer = BAYER_4X4[y % 4]![x % 4]!;
      // Top & bottom 2px Bayer edges
      if (rel <= 1) {
        if (bayer < 9) {
          buf.setPixel(x, y, v[Math.min(2, 1 + shift)]!);
        }
        continue;
      }
      if (bottomY - y <= 1) {
        if (bayer < 8) {
          buf.setPixel(x, y, g[Math.min(4, 0 + shift)]!);
        }
        continue;
      }
      if (rel <= 3) {
        buf.setPixel(x, y, v[Math.min(2, 2)]!);
      } else if (rel <= 6) {
        buf.setPixel(x, y, g[Math.min(4, 2 + shift)]!);
      } else {
        buf.setPixel(x, y, g[Math.min(4, 3 + shift)]!);
      }
    }
  }
  return buf.toTexture();
}

function drawFloodlightTower(
  buf: PixelBuffer,
  baseX: number,
  isLeft: boolean
): void {
  const c = MATCHDAY_RAMPS.stand_concrete;
  const f = MATCHDAY_RAMPS.floodlight_beam;

  // Steel truss mast (x..x+12, y 14..60)
  const mastX = baseX + 4;
  buf.fillRect(mastX, 16, 4, 44, c[1]);
  buf.fillRect(mastX, 16, 1, 44, c[3]); // top-left key light edge
  buf.fillRect(mastX + 3, 16, 1, 44, c[0]); // shadow edge

  // Cross-bracing struts
  for (let y = 18; y < 56; y += 6) {
    buf.drawLine(mastX - 1, y, mastX + 4, y + 4, c[2]);
    buf.drawLine(mastX + 4, y, mastX - 1, y + 4, c[1]);
  }

  // Lamp bank head (x 8..20 or 300..312, y 4..15)
  const headX = baseX;
  buf.fillRect(headX, 4, 13, 12, c[0]);
  buf.fillRect(headX + 1, 5, 11, 10, c[2]);
  buf.fillRect(headX, 4, 13, 1, c[4]); // lit roof lip

  // Emissive lamp grid (3 rows x 3 bulbs)
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 3; col += 1) {
      const lx = headX + 2 + col * 3 + (isLeft ? 0 : 0);
      const ly = 6 + row * 3;
      buf.fillRect(lx, ly, 2, 2, f[3]);
      buf.setPixel(lx, ly, f[4]); // brightest core
    }
  }
}

function buildTowersAndRoofTexture(theme: ThemeId, fairyPhase: 0 | 1): Texture {
  const buf = new PixelBuffer(STAGE_LOGICAL_WIDTH, 62);
  const c = MATCHDAY_RAMPS.stand_concrete;

  // Stand roof fascia silhouette across y 35..44
  buf.fillRect(20, 36, STAGE_LOGICAL_WIDTH - 40, 8, c[0]);
  buf.fillRect(22, 37, STAGE_LOGICAL_WIDTH - 44, 5, c[1]);
  buf.fillRect(22, 37, STAGE_LOGICAL_WIDTH - 44, 1, c[3]); // top roof edge highlight
  buf.fillRect(20, 43, STAGE_LOGICAL_WIDTH - 40, 1, c[2]);

  // Roof support trusses
  for (let x = 36; x < STAGE_LOGICAL_WIDTH - 36; x += 28) {
    buf.fillRect(x, 38, 2, 6, c[2]);
    buf.setPixel(x, 38, c[4]);
  }

  // Left & Right floodlight towers at x 8..20 and x 300..312
  drawFloodlightTower(buf, 8, true);
  drawFloodlightTower(buf, 300, false);

  // Christmas fairy lights along stand roof edge (1px every 6px, fixed order gold->crimson->pine->frost)
  if (theme === "christmas") {
    const bulbs = [
      CHRISTMAS_RAMPS.xmas_fairy_gold,
      CHRISTMAS_RAMPS.xmas_fairy_crimson,
      CHRISTMAS_RAMPS.xmas_fairy_pine,
      CHRISTMAS_RAMPS.xmas_fairy_frost,
    ] as const;
    let idx = 0;
    for (let x = 24; x < STAGE_LOGICAL_WIDTH - 22; x += 6) {
      const ramp = bulbs[idx % bulbs.length]!;
      const lit = (idx + fairyPhase) % 2 === 0 ? 1 : 0;
      buf.setPixel(x, 43, ramp[lit]!);
      idx += 1;
    }
  }

  return buf.toTexture();
}

function drawChristmasTree(buf: PixelBuffer, cx: number, baseY: number): void {
  const p = CHRISTMAS_RAMPS.xmas_pine_tree;
  // Trunk
  buf.fillRect(cx - 1, baseY - 2, 3, 3, MATCHDAY_RAMPS.hair_dark[1]);

  // 4 layered triangular tiers
  const tiers = [
    { y: baseY - 5, halfW: 6, h: 4 },
    { y: baseY - 9, halfW: 5, h: 4 },
    { y: baseY - 13, halfW: 4, h: 4 },
    { y: baseY - 16, halfW: 2, h: 3 },
  ];
  for (const tier of tiers) {
    for (let dy = 0; dy < tier.h; dy += 1) {
      const w = Math.max(1, tier.halfW - Math.floor((tier.h - 1 - dy) * 0.9));
      for (let dx = -w; dx <= w; dx += 1) {
        const tone = dx < 0 ? p[3] : dx === 0 ? p[2] : dx < w ? p[1] : p[0];
        buf.setPixel(cx + dx, tier.y + dy, tone);
      }
    }
  }
  // Festive star & ornaments
  buf.setPixel(cx, baseY - 18, CHRISTMAS_RAMPS.xmas_fairy_gold[1]);
  buf.setPixel(cx, baseY - 17, CHRISTMAS_RAMPS.xmas_fairy_gold[0]);
  buf.setPixel(cx - 2, baseY - 11, CHRISTMAS_RAMPS.xmas_fairy_crimson[1]);
  buf.setPixel(cx + 2, baseY - 8, CHRISTMAS_RAMPS.xmas_fairy_frost[1]);
  buf.setPixel(cx - 3, baseY - 5, CHRISTMAS_RAMPS.xmas_fairy_gold[1]);
  buf.setPixel(cx + 3, baseY - 4, CHRISTMAS_RAMPS.xmas_fairy_crimson[0]);
}

function buildStandsTexture(theme: ThemeId, bobFrame: 0 | 1): Texture {
  const buf = new PixelBuffer(STAGE_LOGICAL_WIDTH, 40); // y 44..83
  const c = MATCHDAY_RAMPS.stand_concrete;
  const cool = MATCHDAY_RAMPS.crowd_cool;
  const coral = MATCHDAY_RAMPS.crowd_home_coral;

  // Upper concrete deck (local y 0..23)
  buf.fillRect(0, 0, STAGE_LOGICAL_WIDTH, 24, c[1]);
  // Concrete seating step rows
  for (let row = 0; row < 6; row += 1) {
    const ry = row * 4;
    buf.fillRect(0, ry, STAGE_LOGICAL_WIDTH, 1, c[2]);
    buf.fillRect(0, ry + 3, STAGE_LOGICAL_WIDTH, 1, c[0]);
  }

  // Tier fascia divider between upper and lower stands (local y 22..25)
  buf.fillRect(0, 22, STAGE_LOGICAL_WIDTH, 3, c[3]);
  buf.fillRect(0, 22, STAGE_LOGICAL_WIDTH, 1, c[4]);
  buf.fillRect(0, 24, STAGE_LOGICAL_WIDTH, 1, c[0]);

  // Lower concrete deck (local y 25..39)
  buf.fillRect(0, 25, STAGE_LOGICAL_WIDTH, 15, c[1]);
  for (let row = 0; row < 4; row += 1) {
    const ry = 25 + row * 4;
    buf.fillRect(0, ry, STAGE_LOGICAL_WIDTH, 1, c[2]);
  }

  // Concrete aisle stairways
  for (const ax of [52, 128, 192, 268]) {
    buf.fillRect(ax, 0, 5, 22, c[2]);
    buf.fillRect(ax + 1, 0, 3, 22, c[3]);
    buf.fillRect(ax, 25, 5, 15, c[2]);
    buf.fillRect(ax + 1, 25, 3, 15, c[3]);
  }

  // Seeded crowd clusters (70% calm cool tones / 30% warm accent clusters, never stamped repeats)
  const rng = createSeededRng(90210);
  const drawCrowdRow = (rowY: number, density: number) => {
    for (let x = 6; x < STAGE_LOGICAL_WIDTH - 6; x += 3) {
      // Leave aisle stairways clear
      if (
        (x >= 50 && x <= 57) ||
        (x >= 126 && x <= 133) ||
        (x >= 190 && x <= 197) ||
        (x >= 266 && x <= 273)
      ) {
        continue;
      }
      if (rng() > density) {
        continue;
      }
      const isAccent = rng() < 0.28;
      const shouldBob = bobFrame === 1 && rng() < 0.22;
      const yOff = shouldBob ? -1 : 0;
      const shirtColor = isAccent
        ? coral[1 + Math.floor(rng() * 3)]!
        : cool[1 + Math.floor(rng() * 3)]!;
      const headColor = isAccent
        ? MATCHDAY_RAMPS.skin_tone_a[2]
        : cool[2 + Math.floor(rng() * 2)]!;

      // 2x3 silhouette cluster
      buf.fillRect(x, rowY + yOff, 2, 2, shirtColor);
      buf.setPixel(x, rowY - 1 + yOff, headColor);
    }
  };

  for (let r = 0; r < 5; r += 1) {
    drawCrowdRow(3 + r * 4, 0.72);
  }
  for (let r = 0; r < 3; r += 1) {
    drawCrowdRow(28 + r * 4, 0.8);
  }

  // Christmas trees at stand corners (P2)
  if (theme === "christmas") {
    drawChristmasTree(buf, 30, 38);
    drawChristmasTree(buf, 290, 38);
  }

  return buf.toTexture();
}

function buildLedBoards(theme: ThemeId): {
  casing: Texture;
  strip: Texture;
  stripWidth: number;
} {
  const casing = new PixelBuffer(STAGE_LOGICAL_WIDTH, 12); // y 84..95
  const bc = MATCHDAY_RAMPS.board_casing;
  const off = MATCHDAY_RAMPS.led_board_off;

  casing.fillRect(0, 0, STAGE_LOGICAL_WIDTH, 1, bc[2]);
  casing.fillRect(0, 1, STAGE_LOGICAL_WIDTH, 10, off[0]);
  casing.fillRect(0, 11, STAGE_LOGICAL_WIDTH, 1, bc[0]);

  // Subtle vertical LED panel seams every 32px
  for (let x = 0; x < STAGE_LOGICAL_WIDTH; x += 32) {
    casing.fillRect(x, 1, 1, 10, bc[1]);
  }

  // Christmas fairy lights along board top edge
  if (theme === "christmas") {
    const bulbs = [
      CHRISTMAS_RAMPS.xmas_fairy_frost[1],
      CHRISTMAS_RAMPS.xmas_fairy_gold[1],
      CHRISTMAS_RAMPS.xmas_fairy_crimson[1],
      CHRISTMAS_RAMPS.xmas_fairy_pine[1],
    ] as const;
    let i = 0;
    for (let x = 4; x < STAGE_LOGICAL_WIDTH; x += 12) {
      casing.setPixel(x, 0, bulbs[i % bulbs.length]!);
      i += 1;
    }
  }

  const phrase =
    theme === "christmas"
      ? "WINTER KRILLION * BOXING DAY CLASSICS * "
      : "FOOTBALL KRILLION * ONE IN A KRILLION * ";
  const stripWidth = phrase.length * 4;
  const strip = new PixelBuffer(stripWidth * 2, 8);
  const accentA =
    theme === "christmas"
      ? CHRISTMAS_RAMPS.xmas_fairy_gold[1]
      : MATCHDAY_RAMPS.floodlight_beam[2];
  const accentB =
    theme === "christmas"
      ? CHRISTMAS_RAMPS.xmas_fairy_frost[1]
      : "#2FD27F";

  for (let copy = 0; copy < 2; copy += 1) {
    const startX = copy * stripWidth;
    const parts = phrase.split("*");
    let cursor = startX + 2;
    for (let p = 0; p < parts.length; p += 1) {
      const seg = parts[p]!;
      const col = p % 2 === 0 ? accentA : accentB;
      cursor += strip.drawPixelText(cursor, 2, seg, col);
      if (p < parts.length - 1) {
        cursor += strip.drawPixelText(cursor, 2, "*", "#FF7A6B");
      }
    }
  }

  return {
    casing: casing.toTexture(),
    strip: strip.toTexture(),
    stripWidth,
  };
}

function buildPitchTexture(theme: ThemeId): Texture {
  const height = 84; // y 96..179
  const buf = new PixelBuffer(STAGE_LOGICAL_WIDTH, height);
  const turf = MATCHDAY_RAMPS.turf;
  const snow = CHRISTMAS_RAMPS.xmas_snow_pitch;
  const chalk = MATCHDAY_RAMPS.pitch_line_chalk;

  // Far perimeter apron (local y 0..3 -> stage y 96..99)
  buf.fillRect(
    0,
    0,
    STAGE_LOGICAL_WIDTH,
    4,
    theme === "christmas" ? snow[1] : turf[1]
  );

  // Orthographic vertical mowing stripes (16px wide) + baked floodlight light pools (+1 step)
  const poolCenters = [
    { cx: 112, cy: 48, rx: 68, ry: 28 },
    { cx: 238, cy: 46, rx: 64, ry: 26 },
  ];

  for (let y = 4; y < height; y += 1) {
    const bayerRow = BAYER_4X4[y % 4]!;
    for (let x = 0; x < STAGE_LOGICAL_WIDTH; x += 1) {
      const stripe = Math.floor(x / 16) % 2;
      let inPool = false;

      for (const pool of poolCenters) {
        const dx = (x - pool.cx) / pool.rx;
        const dy = (y - pool.cy) / pool.ry;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist <= 0.92) {
          inPool = true;
          break;
        }
        if (dist <= 1.0) {
          const bayerVal = bayerRow[x % 4]!;
          if (bayerVal < 8) {
            inPool = true;
            break;
          }
        }
      }

      if (theme === "christmas") {
        const baseStep = stripe === 0 ? 3 : 4;
        const step = Math.min(5, baseStep + (inPool ? 1 : 0));
        buf.setPixel(x, y, snow[step]!);
      } else {
        const baseStep = stripe === 0 ? 2 : 3;
        const step = Math.min(5, baseStep + (inPool ? 1 : 0));
        buf.setPixel(x, y, turf[step]!);
      }
    }
  }

  // In Winter Krillion, turf steps 1-2 peek through in goalmouth & striker footprints
  if (theme === "christmas") {
    const rng = createSeededRng(1224);
    for (let i = 0; i < 42; i += 1) {
      const gx = 250 + Math.floor(rng() * 24);
      const gy = 46 + Math.floor(rng() * 14);
      buf.fillRect(gx, gy, 2, 1, i % 2 === 0 ? turf[1] : turf[2]);
    }
    for (let i = 0; i < 16; i += 1) {
      const sx = 142 + Math.floor(rng() * 24);
      const sy = 56 + Math.floor(rng() * 10);
      buf.fillRect(sx, sy, 2, 1, turf[1]);
    }
  }

  // Chalk lines (1px crisp pixel lines)
  // Far touchline at stage y = 100 (local y = 4)
  buf.fillRect(0, 4, STAGE_LOGICAL_WIDTH, 1, chalk[1]);

  // Oblique goal line through (262, 150) [local y=54] & (276, 140) [local y=44]
  buf.drawLine(250, 62, 294, 30, chalk[2]);
  // Extend goal line to bottom edge
  buf.drawLine(250, 62, 226, 83, chalk[1]);

  // Penalty box front edge at x = 196 (local y 26..76)
  buf.drawLine(196, 26, 178, 74, chalk[2]);
  // Top penalty box line connecting to goal line
  buf.drawLine(196, 26, 294, 26, chalk[1]);
  // Bottom penalty box line connecting toward goal line
  buf.drawLine(178, 74, 236, 74, chalk[1]);

  // 6-yard box outline
  buf.drawLine(238, 36, 228, 62, chalk[1]);
  buf.drawLine(238, 36, 286, 36, chalk[1]);
  buf.drawLine(228, 62, 250, 62, chalk[1]);

  // Penalty spot at stage (214, 152) -> local (214, 56)
  buf.fillRect(213, 55, 3, 2, chalk[2]);

  // Subtle penalty arc on left of penalty box
  for (let dy = -12; dy <= 12; dy += 1) {
    const dx = Math.round(Math.sqrt(Math.max(0, 144 - dy * dy)) * 0.45);
    buf.setPixel(187 - dx, 50 + dy, chalk[1]);
  }

  return buf.toTexture();
}

function drawCandyOrWhitePost(
  buf: PixelBuffer,
  x: number,
  yStart: number,
  yEnd: number,
  width: number,
  theme: ThemeId
): void {
  const white = MATCHDAY_RAMPS.goal_frame_white;
  const crimson = CHRISTMAS_RAMPS.xmas_candy_crimson;

  for (let y = yStart; y <= yEnd; y += 1) {
    for (let dx = 0; dx < width; dx += 1) {
      const px = x + dx;
      if (theme === "christmas") {
        // 3px diagonal (45 deg) candy-cane stripes alternating crimson & white
        const band = Math.floor((px + y) / 3) % 2;
        if (band === 0) {
          const col = dx === 0 ? crimson[3] : dx === width - 1 ? crimson[0] : crimson[2];
          buf.setPixel(px, y, col);
        } else {
          const col = dx === 0 ? white[3] : dx === width - 1 ? white[0] : white[2];
          buf.setPixel(px, y, col);
        }
      } else {
        const col = dx === 0 ? white[3] : dx === width - 1 ? white[0] : white[2];
        buf.setPixel(px, y, col);
      }
    }
  }
}

function drawCandyOrWhiteCrossbar(
  buf: PixelBuffer,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  theme: ThemeId
): void {
  const white = MATCHDAY_RAMPS.goal_frame_white;
  const crimson = CHRISTMAS_RAMPS.xmas_candy_crimson;
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));

  for (let i = 0; i <= steps; i += 1) {
    const t = steps === 0 ? 0 : i / steps;
    const px = Math.round(x0 + (x1 - x0) * t);
    const py = Math.round(y0 + (y1 - y0) * t);
    for (let dy = 0; dy < 3; dy += 1) {
      if (theme === "christmas") {
        const band = Math.floor((px + py + dy) / 3) % 2;
        buf.setPixel(
          px,
          py + dy,
          band === 0
            ? dy === 0
              ? crimson[3]
              : dy === 2
                ? crimson[0]
                : crimson[2]
            : dy === 0
              ? white[3]
              : dy === 2
                ? white[0]
                : white[2]
        );
      } else {
        buf.setPixel(
          px,
          py + dy,
          dy === 0 ? white[3] : dy === 2 ? white[0] : white[2]
        );
      }
    }
  }
}

function buildGoalTextures(theme: ThemeId): {
  backNet: Texture;
  frontFrame: Texture;
} {
  // Oblique 3/4 goalpost geometry per docs/design-system.md §4.4:
  // Front post base (262, 150), crossbar height 52px -> front top (262, 98)
  // Back post offset (+14, -10) -> back base (276, 140), back top (276, 88)
  // Net extends back (+22, 0) behind posts with 1px mesh every 3px
  const backBuf = new PixelBuffer(STAGE_LOGICAL_WIDTH, STAGE_LOGICAL_HEIGHT);
  const frontBuf = new PixelBuffer(STAGE_LOGICAL_WIDTH, STAGE_LOGICAL_HEIGHT);
  const net = MATCHDAY_RAMPS.goal_net;

  const frontBaseX = 262;
  const frontBaseY = 150;
  const frontTopY = frontBaseY - 52; // 98
  const backBaseX = frontBaseX + 14; // 276
  const backBaseY = frontBaseY - 10; // 140
  const backTopY = frontTopY - 10; // 88
  const netDepth = 22;

  // Back wall mesh (behind far post & spanning to rear stanchions)
  for (let y = backTopY + 2; y <= frontBaseY; y += 3) {
    const frac = (y - backTopY) / (frontBaseY - backTopY);
    const xLeft = Math.round(backBaseX + (frontBaseX - backBaseX) * Math.min(1, frac * 0.15));
    const xRight = backBaseX + netDepth - Math.round(frac * 3);
    backBuf.drawLine(xLeft, y, xRight, y, net[0]);
  }
  for (let x = backBaseX; x <= backBaseX + netDepth; x += 3) {
    const colTop = backTopY + Math.round(((x - backBaseX) / netDepth) * 4);
    const colBottom = backBaseY + Math.round(((x - backBaseX) / netDepth) * 8);
    backBuf.drawLine(x, colTop, x, colBottom, net[1]);
  }

  // Top roof net mesh between front crossbar and rear top bar
  for (let step = 0; step <= netDepth; step += 3) {
    backBuf.drawLine(
      frontBaseX + step,
      frontTopY + Math.round(step * 0.18),
      backBaseX + step,
      backTopY + Math.round(step * 0.18),
      net[1]
    );
  }

  // Rear net support stanchions
  backBuf.drawLine(
    backBaseX + netDepth,
    backTopY + 4,
    backBaseX + netDepth,
    backBaseY + 2,
    net[2]
  );
  backBuf.drawLine(
    frontBaseX + netDepth,
    frontTopY + 4,
    frontBaseX + netDepth,
    frontBaseY,
    net[2]
  );
  backBuf.drawLine(
    frontBaseX + netDepth,
    frontBaseY,
    backBaseX + netDepth,
    backBaseY + 2,
    net[1]
  );

  // Far/back mouth post (drawn behind keeper/ball)
  drawCandyOrWhitePost(backBuf, backBaseX, backTopY, backBaseY, 3, theme);

  // Near side net mesh (between front post and near rear stanchion, drawn on front layer)
  for (let y = frontTopY + 3; y <= frontBaseY; y += 3) {
    frontBuf.drawLine(frontBaseX + 2, y, frontBaseX + netDepth, y, net[1]);
  }
  for (let x = frontBaseX + 3; x <= frontBaseX + netDepth; x += 3) {
    const topY = frontTopY + Math.round(((x - frontBaseX) / netDepth) * 4);
    frontBuf.drawLine(x, topY, x, frontBaseY, net[0]);
  }

  // Front post & crossbar (drawn in front of actors/ball so goals go cleanly into net)
  drawCandyOrWhitePost(frontBuf, frontBaseX, frontTopY, frontBaseY, 3, theme);
  drawCandyOrWhiteCrossbar(
    frontBuf,
    frontBaseX,
    frontTopY,
    backBaseX,
    backTopY,
    theme
  );

  return {
    backNet: backBuf.toTexture(),
    frontFrame: frontBuf.toTexture(),
  };
}

function buildFloodlightConesTexture(): Texture {
  const buf = new PixelBuffer(STAGE_LOGICAL_WIDTH, STAGE_LOGICAL_HEIGHT);
  const beam = MATCHDAY_RAMPS.floodlight_beam;

  const cones = [
    // Two cones from upper-left tower (x=14, y=10)
    { ox: 14, oy: 10, tx: 106, ty: 150, halfSpread: 38 },
    { ox: 16, oy: 12, tx: 174, ty: 138, halfSpread: 30 },
    // Two cones from upper-right tower (x=306, y=10)
    { ox: 306, oy: 10, tx: 224, ty: 146, halfSpread: 36 },
    { ox: 304, oy: 12, tx: 168, ty: 136, halfSpread: 26 },
  ];

  for (let y = 10; y < 164; y += 1) {
    const bayerRow = BAYER_4X4[y % 4]!;
    for (let x = 0; x < STAGE_LOGICAL_WIDTH; x += 1) {
      let bestBand = 0;

      for (const cone of cones) {
        if (y < cone.oy || y > cone.ty) {
          continue;
        }
        const t = (y - cone.oy) / Math.max(1, cone.ty - cone.oy);
        const centerX = cone.ox + (cone.tx - cone.ox) * t;
        const radius = 5 + cone.halfSpread * t;
        const dist = Math.abs(x - centerX);
        if (dist > radius) {
          continue;
        }
        const norm = dist / radius;
        // 3 discrete bands (steps 1..3) with 2px Bayer edges (zero smooth gradients)
        if (norm < 0.42) {
          bestBand = Math.max(bestBand, 3);
        } else if (norm < 0.72) {
          bestBand = Math.max(bestBand, 2);
        } else if (radius - dist > 2) {
          bestBand = Math.max(bestBand, 1);
        } else if (bayerRow[x % 4]! < 8) {
          bestBand = Math.max(bestBand, 1);
        }
      }

      if (bestBand > 0) {
        buf.setPixel(x, y, beam[bestBand]!);
      }
    }
  }

  return buf.toTexture();
}

function buildBallTexture(theme: ThemeId): Texture {
  const buf = new PixelBuffer(6, 6);
  if (theme === "christmas") {
    // 6x6 Hi-Vis Orange ball with 1px shadow-step selout (#9C2B0C) for 5.52:1 on snow
    const b = CHRISTMAS_RAMPS.xmas_hivis_ball;
    const shape = [
      "..11..",
      ".1431.",
      "133211",
      "122211",
      ".1111.",
      "..11..",
    ];
    for (let y = 0; y < 6; y += 1) {
      for (let x = 0; x < 6; x += 1) {
        const ch = shape[y]![x]!;
        if (ch !== ".") {
          buf.setPixel(x, y, b[Number(ch)]!);
        }
      }
    }
  } else {
    // 6x6 Classic football with highlight (#F1F3F3) and dark panel seams (#58586A)
    const b = MATCHDAY_RAMPS.ball_classic;
    const shape = [
      "..22..",
      ".3320.",
      "330221",
      "222101",
      ".1011.",
      "..00..",
    ];
    for (let y = 0; y < 6; y += 1) {
      for (let x = 0; x < 6; x += 1) {
        const ch = shape[y]![x]!;
        if (ch !== ".") {
          buf.setPixel(x, y, b[Number(ch)]!);
        }
      }
    }
  }
  return buf.toTexture();
}

function buildContactShadowTexture(
  width: number,
  height: number,
  hex: string
): Texture {
  const buf = new PixelBuffer(width, height);
  buf.fillEllipse(
    (width - 1) / 2,
    (height - 1) / 2,
    width / 2 - 0.5,
    height / 2 - 0.5,
    hex
  );
  return buf.toTexture();
}

function buildSnowflakeTexture(size: number, hex: string): Texture {
  const buf = new PixelBuffer(size, size);
  buf.fillRect(0, 0, size, size, hex);
  return buf.toTexture();
}

function buildGoalkeeperBuffer(pose: "idleA" | "idleB" | "dive"): PixelBuffer {
  // 64x64 cell, feet anchor (32, 60), facing LEFT toward striker
  const buf = new PixelBuffer(64, 64);
  const kit = MATCHDAY_RAMPS.keeper_kit_teal;
  const gloves = MATCHDAY_RAMPS.keeper_gloves;
  const shorts = MATCHDAY_RAMPS.striker_shorts_navy;
  const skin = MATCHDAY_RAMPS.skin_tone_b;
  const hair = MATCHDAY_RAMPS.hair_dark;
  const boots = MATCHDAY_RAMPS.boots_dark;

  if (pose === "dive") {
    // Stretched diving save horizontally toward upper-left
    buf.fillRect(14, 34, 8, 5, gloves[1]); // lead glove
    buf.fillRect(14, 34, 4, 2, gloves[2]);
    buf.fillRect(22, 35, 10, 5, kit[2]); // outstretched arm
    buf.fillRect(22, 35, 10, 1, kit[3]);
    buf.fillRect(30, 36, 13, 10, kit[2]); // torso horizontal
    buf.fillRect(30, 36, 13, 3, kit[3]);
    buf.fillRect(30, 44, 13, 2, kit[1]);
    buf.fillRect(43, 38, 8, 8, shorts[2]); // shorts
    buf.fillRect(51, 40, 7, 4, skin[2]); // trailing legs
    buf.fillRect(56, 39, 4, 5, boots[2]); // boots
    // Head
    buf.fillRect(25, 29, 8, 8, skin[2]);
    buf.fillRect(25, 29, 4, 3, skin[3]);
    buf.fillRect(26, 28, 8, 3, hair[1]);
    buf.setPixel(27, 33, hair[0]); // eye
    buf.applySelectiveOutline(kit[2], kit[0]);
    return buf;
  }

  const crouch = pose === "idleB" ? 1 : 0;
  const y0 = 17 + crouch; // 43-44px tall standing figure ending at y=60

  // Head (facing left)
  buf.fillRect(28, y0, 9, 10, skin[2]);
  buf.fillRect(28, y0, 4, 5, skin[3]); // key light
  buf.fillRect(35, y0 + 2, 2, 8, skin[1]); // shadow side
  buf.fillRect(28, y0 - 1, 10, 4, hair[1]);
  buf.fillRect(29, y0 - 1, 5, 1, hair[2]);
  buf.setPixel(30, y0 + 5, hair[0]); // eye
  buf.setPixel(29, y0 + 7, skin[0]); // brow/nose shadow

  // Long-sleeve teal keeper jersey (torso 13px)
  const torsoY = y0 + 11;
  buf.fillRect(26, torsoY, 13, 13, kit[2]);
  buf.fillRect(26, torsoY, 5, 12, kit[3]); // top-left key light
  buf.fillRect(37, torsoY, 2, 13, kit[1]); // shadow
  buf.fillRect(38, torsoY + 1, 1, 11, kit[3]); // 1px right rim light

  // Ready-stance arms & gold keeper gloves extended left
  buf.fillRect(20, torsoY + 2, 6, 4, kit[3]);
  buf.fillRect(16, torsoY + 1, 5, 5, gloves[1]);
  buf.fillRect(16, torsoY + 1, 2, 2, gloves[2]);
  buf.fillRect(23, torsoY + 7, 5, 4, kit[2]);
  buf.fillRect(19, torsoY + 7, 5, 4, gloves[1]);
  buf.fillRect(19, torsoY + 7, 2, 2, gloves[2]);

  // Shorts
  const shortsY = torsoY + 13;
  buf.fillRect(26, shortsY, 13, 7, shorts[2]);
  buf.fillRect(26, shortsY, 5, 7, shorts[3]);
  buf.fillRect(36, shortsY, 3, 7, shorts[1]);

  // Legs + socks + boots ending cleanly at y=60
  const legY = shortsY + 7;
  const legH = 60 - legY - 3;
  buf.fillRect(27, legY, 4, legH, kit[2]);
  buf.fillRect(27, legY, 2, legH, kit[3]);
  buf.fillRect(34, legY, 4, legH, kit[1]);
  buf.fillRect(25, 57, 6, 3, boots[2]);
  buf.fillRect(33, 57, 6, 3, boots[1]);

  buf.applySelectiveOutline(kit[2], kit[0]);
  return buf;
}

function resolveSkinLuminanceIsLight(hex: string): boolean {
  const { r, g, b } = hexToRgb(hex);
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  return lum > 175;
}

function drawStrikerHead(
  buf: PixelBuffer,
  headLayer: string,
  cx: number,
  topY: number
): void {
  if (headLayer.includes("bear")) {
    // Generic Animal: Bear (stout rounded ears, warm fur ramp, cream snout)
    const furDark = "#4A2A1A";
    const furMid = "#8B5432";
    const furLit = "#B87A4B";
    const muzzle = "#E6C79C";
    // Ears
    buf.fillRect(cx - 6, topY - 2, 4, 4, furMid);
    buf.fillRect(cx - 5, topY - 1, 2, 2, furDark);
    buf.fillRect(cx + 2, topY - 2, 4, 4, furMid);
    buf.fillRect(cx + 3, topY - 1, 2, 2, furDark);
    // Head
    buf.fillRect(cx - 6, topY, 12, 11, furMid);
    buf.fillRect(cx - 6, topY, 5, 9, furLit);
    buf.fillRect(cx + 4, topY + 2, 2, 9, furDark);
    // Snout facing right
    buf.fillRect(cx + 1, topY + 5, 6, 5, muzzle);
    buf.fillRect(cx + 5, topY + 5, 2, 2, "#1A1412"); // nose
    buf.setPixel(cx + 2, topY + 3, "#1A1412"); // eye
    buf.setPixel(cx + 2, topY + 2, "#F9F9F6"); // eye glint
    return;
  }

  if (headLayer.includes("imp") || headLayer.includes("devil")) {
    // Team Entity: Crimson Imp / Red Devil (horns, crimson ramp, glowing gold eyes)
    const impDark = "#540E1C";
    const impMid = "#C81E2B";
    const impLit = "#EE4B4B";
    const horn = "#F3E6C8";
    // Curved horns
    buf.fillRect(cx - 5, topY - 4, 2, 4, horn);
    buf.setPixel(cx - 6, topY - 5, horn);
    buf.fillRect(cx + 2, topY - 4, 2, 4, horn);
    buf.setPixel(cx + 3, topY - 5, horn);
    // Pointed face
    buf.fillRect(cx - 5, topY, 10, 11, impMid);
    buf.fillRect(cx - 5, topY, 4, 8, impLit);
    buf.fillRect(cx + 3, topY + 2, 2, 9, impDark);
    // Glowing gold eyes & smirk
    buf.fillRect(cx + 1, topY + 4, 2, 2, "#FFC83D");
    buf.fillRect(cx + 1, topY + 8, 4, 1, "#F9F9F6");
    return;
  }

  if (headLayer.includes("wildcat") || headLayer.includes("cat")) {
    // Mascot Crossover: Wildcat (pointed ears, tabby stripes, whiskers, fierce eyes)
    const catDark = "#6A3E14";
    const catMid = "#D4882A";
    const catLit = "#F0B64C";
    const cream = "#F7E5B8";
    // Pointed ears
    buf.fillRect(cx - 5, topY - 3, 3, 4, catMid);
    buf.setPixel(cx - 4, topY - 4, catLit);
    buf.fillRect(cx + 2, topY - 3, 3, 4, catMid);
    buf.setPixel(cx + 3, topY - 4, catLit);
    // Head + stripes
    buf.fillRect(cx - 5, topY, 11, 11, catMid);
    buf.fillRect(cx - 5, topY, 4, 8, catLit);
    buf.fillRect(cx - 3, topY + 1, 2, 2, catDark);
    buf.fillRect(cx, topY + 1, 2, 2, catDark);
    // Cream cheeks & snout
    buf.fillRect(cx, topY + 6, 6, 4, cream);
    buf.setPixel(cx + 5, topY + 6, "#C84B4B"); // pink nose
    // Fierce emerald/gold eye + whiskers
    buf.fillRect(cx + 2, topY + 4, 2, 2, "#38CFE8");
    buf.setPixel(cx + 3, topY + 4, "#120D0D");
    buf.setPixel(cx + 6, topY + 7, "#F9F9F6");
    buf.setPixel(cx + 6, topY + 9, "#F9F9F6");
    return;
  }

  // Default / Direct Player: athletic human head facing right
  const skin = MATCHDAY_RAMPS.skin_tone_a;
  const hair = MATCHDAY_RAMPS.hair_dark;
  buf.fillRect(cx - 4, topY + 1, 9, 10, skin[2]);
  buf.fillRect(cx - 4, topY + 1, 4, 6, skin[3]); // key light
  buf.fillRect(cx + 3, topY + 3, 2, 8, skin[1]);
  // Styled hair swept forward
  buf.fillRect(cx - 5, topY - 1, 10, 4, hair[1]);
  buf.fillRect(cx - 4, topY - 1, 5, 1, hair[2]);
  buf.fillRect(cx - 5, topY + 2, 2, 4, hair[0]);
  // Eye + jaw detail
  buf.setPixel(cx + 2, topY + 5, hair[0]);
  buf.setPixel(cx + 3, topY + 8, skin[0]);
}

function buildStrikerBuffer(
  rig: ModularSpriteRigSpec | null,
  pose: "idleA" | "idleB" | "kick" | "celebrate"
): PixelBuffer {
  // 64x64 cell, feet anchor (32, 60), facing RIGHT toward goal
  const buf = new PixelBuffer(64, 64);

  const primaryRamp = rig
    ? buildHueShiftedKitRamp(rig.jerseyPrimaryHex)
    : MATCHDAY_RAMPS.striker_kit_coral;
  const secondaryHex = rig ? rig.jerseySecondaryHex : "#F9F9F6";
  const shorts = MATCHDAY_RAMPS.striker_shorts_navy;
  const boots = MATCHDAY_RAMPS.boots_dark;
  const skin = MATCHDAY_RAMPS.skin_tone_a;

  const isStout = rig?.bodyLayer.includes("stout") ?? false;
  const isStriped =
    (rig?.jerseyLayer.includes("stripe") ?? false) ||
    (rig?.jerseyLayer.includes("blaugrana") ?? false);
  const headLayer = rig?.headMascotLayer ?? "head_human_playmaker";
  const isImp = headLayer.includes("imp");
  const isWildcat = headLayer.includes("wildcat");

  const bob = pose === "idleB" ? 1 : pose === "celebrate" ? -2 : 0;
  const leanX = pose === "kick" ? 3 : 0;
  const cx = 32 + leanX;
  const headTopY = 17 + bob;
  const torsoY = headTopY + 11;
  const torsoW = isStout ? 15 : 13;
  const torsoX = cx - Math.floor(torsoW / 2);

  // Mascot tail behind torso (team_entity imp or mascot wildcat)
  if (isImp) {
    buf.drawLine(torsoX - 1, torsoY + 12, torsoX - 7, torsoY + 7, "#C81E2B");
    buf.fillRect(torsoX - 9, torsoY + 5, 3, 3, "#EE4B4B");
  } else if (isWildcat) {
    buf.drawLine(torsoX - 1, torsoY + 12, torsoX - 7, torsoY + 8, "#D4882A");
    buf.fillRect(torsoX - 8, torsoY + 7, 2, 2, "#6A3E14");
  }

  // Torso / Jersey (13px tall)
  for (let y = 0; y < 13; y += 1) {
    for (let x = 0; x < torsoW; x += 1) {
      const stripeCol = isStriped && Math.floor(x / 3) % 2 === 1;
      let col: string;
      if (stripeCol) {
        col = secondaryHex;
      } else if (x < 4) {
        col = primaryRamp[3]; // top-left key light
      } else if (x >= torsoW - 2) {
        col = primaryRamp[1]; // shadow
      } else {
        col = primaryRamp[2];
      }
      buf.setPixel(torsoX + x, torsoY + y, col);
    }
  }
  // Collar trim & 1px right rim light
  buf.fillRect(torsoX + 2, torsoY, torsoW - 4, 2, secondaryHex);
  buf.fillRect(torsoX + torsoW - 1, torsoY + 1, 1, 11, primaryRamp[4]);

  // Arms
  if (pose === "celebrate") {
    // Both arms raised high!
    buf.fillRect(torsoX - 3, torsoY - 7, 3, 9, primaryRamp[3]);
    buf.fillRect(torsoX - 3, torsoY - 9, 3, 3, skin[3]);
    buf.fillRect(torsoX + torsoW, torsoY - 7, 3, 9, primaryRamp[2]);
    buf.fillRect(torsoX + torsoW, torsoY - 9, 3, 3, skin[2]);
  } else if (pose === "kick") {
    // Dynamic strike balance arms
    buf.fillRect(torsoX - 5, torsoY + 1, 5, 4, primaryRamp[3]);
    buf.fillRect(torsoX - 6, torsoY + 3, 3, 3, skin[2]);
    buf.fillRect(torsoX + torsoW, torsoY + 3, 5, 4, primaryRamp[2]);
    buf.fillRect(torsoX + torsoW + 4, torsoY + 4, 3, 3, skin[2]);
  } else {
    buf.fillRect(torsoX - 3, torsoY + 2, 3, 8, primaryRamp[3]);
    buf.fillRect(torsoX - 3, torsoY + 10, 3, 3, skin[2]);
    buf.fillRect(torsoX + torsoW, torsoY + 2, 3, 8, primaryRamp[1]);
    buf.fillRect(torsoX + torsoW, torsoY + 10, 3, 3, skin[1]);
  }

  // Shorts
  const shortsY = torsoY + 13;
  buf.fillRect(torsoX, shortsY, torsoW, 7, shorts[2]);
  buf.fillRect(torsoX, shortsY, 4, 7, shorts[3]);
  buf.fillRect(torsoX + torsoW - 3, shortsY, 3, 7, shorts[1]);

  // Legs, socks & boots
  const legY = shortsY + 7;
  if (pose === "kick") {
    // Planted left leg + swinging right strike boot forward
    buf.fillRect(cx - 5, legY, 4, 57 - legY, primaryRamp[2]);
    buf.fillRect(cx - 6, 57, 6, 3, boots[2]);
    // Swinging strike leg extended right
    buf.drawLine(cx + 1, legY, cx + 11, legY + 5, skin[2], 3);
    buf.fillRect(cx + 10, legY + 4, 6, 4, boots[2]);
    buf.fillRect(cx + 13, legY + 4, 3, 2, secondaryHex);
  } else {
    const footY = pose === "celebrate" ? 55 : 57;
    const legH = Math.max(4, footY - legY);
    buf.fillRect(cx - 5, legY, 4, legH, skin[2]);
    buf.fillRect(cx - 5, legY + Math.floor(legH / 2), 4, Math.ceil(legH / 2), primaryRamp[2]);
    buf.fillRect(cx + 1, legY, 4, legH, skin[1]);
    buf.fillRect(cx + 1, legY + Math.floor(legH / 2), 4, Math.ceil(legH / 2), primaryRamp[1]);
    buf.fillRect(cx - 5, footY, 6, 3, boots[2]);
    buf.fillRect(cx + 1, footY, 6, 3, boots[1]);
  }

  // Head / Mascot (overlaps neck by 1px so no seam opens)
  drawStrikerHead(buf, headLayer, cx, headTopY);

  // Jersey Number layer (3x5 crisp digits, drawn unmirrored)
  const jerseyNum = rig?.jerseyNumber ?? 10;
  const numText = String(jerseyNum);
  const inkHex = resolveSkinLuminanceIsLight(
    rig ? rig.jerseyPrimaryHex : MATCHDAY_RAMPS.striker_kit_coral[2]
  )
    ? "#0E0E1A"
    : MATCHDAY_RAMPS.jersey_number_ink[2];
  const numW = numText.length * 4 - 1;
  buf.drawPixelText(cx - Math.floor(numW / 2), torsoY + 4, numText, inkHex);

  // Selective outline (never pure black)
  buf.applySelectiveOutline(primaryRamp[2], primaryRamp[0]);

  // Optional rarity FX micro-accents (Epic / Legendary / Mythic)
  if (rig?.fxLayer === "fx_epic_spark") {
    buf.setPixel(torsoX - 4, torsoY - 1, "#B886FF");
    buf.setPixel(torsoX + torsoW + 3, torsoY + 1, "#B886FF");
  } else if (rig?.fxLayer === "fx_legendary_gold_trail") {
    buf.fillRect(torsoX - 5, torsoY + 1, 2, 2, "#FFB627");
    buf.setPixel(torsoX + torsoW + 4, torsoY - 1, "#FFC83D");
    buf.setPixel(cx - 7, 56, "#FFB627");
  } else if (rig?.fxLayer === "fx_mythic_prism") {
    const prism = ["#FF8AE2", "#FFC83D", "#8BE04E", "#38CFE8", "#B886FF"];
    buf.setPixel(torsoX - 5, torsoY - 2, prism[0]!);
    buf.setPixel(torsoX + torsoW + 4, torsoY - 1, prism[1]!);
    buf.setPixel(torsoX - 6, torsoY + 7, prism[2]!);
    buf.setPixel(torsoX + torsoW + 5, torsoY + 8, prism[3]!);
    buf.setPixel(cx, headTopY - 6, prism[4]!);
  }

  return buf;
}

export function buildStadiumThemeTextures(
  theme: ThemeId
): StadiumThemeTextures {
  const led = buildLedBoards(theme);
  const goal = buildGoalTextures(theme);
  const shadowHex =
    theme === "christmas"
      ? CHRISTMAS_RAMPS.xmas_snow_pitch[0]
      : MATCHDAY_RAMPS.turf[0];
  const reflectionHex = MATCHDAY_RAMPS.turf[4];

  const keeperIdleABuf = buildGoalkeeperBuffer("idleA");
  const keeperIdleBBuf = buildGoalkeeperBuffer("idleB");
  const keeperDiveBuf = buildGoalkeeperBuffer("dive");
  const keeperReflBuf = keeperIdleABuf.createWetReflectionBuffer(
    60,
    reflectionHex,
    10
  );

  return {
    sky: buildSkyTexture(theme),
    aurora: theme === "christmas" ? buildAuroraTexture(false) : null,
    auroraBright: theme === "christmas" ? buildAuroraTexture(true) : null,
    towersA: buildTowersAndRoofTexture(theme, 0),
    towersB: buildTowersAndRoofTexture(theme, 1),
    standsA: buildStandsTexture(theme, 0),
    standsB: buildStandsTexture(theme, 1),
    ledCasing: led.casing,
    ledStrip: led.strip,
    ledStripWidth: led.stripWidth,
    pitch: buildPitchTexture(theme),
    goalBackNet: goal.backNet,
    goalFrontFrame: goal.frontFrame,
    floodlightCones: buildFloodlightConesTexture(),
    ball: buildBallTexture(theme),
    contactShadowSmall: buildContactShadowTexture(8, 2, shadowHex),
    contactShadowActor: buildContactShadowTexture(18, 3, shadowHex),
    keeperIdleA: keeperIdleABuf.toTexture(),
    keeperIdleB: keeperIdleBBuf.toTexture(),
    keeperDive: keeperDiveBuf.toTexture(),
    keeperReflection: keeperReflBuf.toTexture(),
    snowFar: buildSnowflakeTexture(1, CHRISTMAS_RAMPS.xmas_snowflake[0]),
    snowMid: buildSnowflakeTexture(1, CHRISTMAS_RAMPS.xmas_snowflake[1]),
    snowNear: buildSnowflakeTexture(2, CHRISTMAS_RAMPS.xmas_snowflake[2]),
  };
}

export function buildStrikerRigTextures(
  rig: ModularSpriteRigSpec | null
): StrikerRigTextures {
  const idleABuf = buildStrikerBuffer(rig, "idleA");
  const idleBBuf = buildStrikerBuffer(rig, "idleB");
  const kickBuf = buildStrikerBuffer(rig, "kick");
  const celebrateBuf = buildStrikerBuffer(rig, "celebrate");
  const reflectionBuf = idleABuf.createWetReflectionBuffer(
    60,
    MATCHDAY_RAMPS.turf[4],
    10
  );

  return {
    idleA: idleABuf.toTexture(),
    idleB: idleBBuf.toTexture(),
    kick: kickBuf.toTexture(),
    celebrate: celebrateBuf.toTexture(),
    reflection: reflectionBuf.toTexture(),
  };
}

export function buildSparkTexture(hex: string, size: number = 2): Texture {
  const buf = new PixelBuffer(size, size);
  buf.fillRect(0, 0, size, size, hex);
  return buf.toTexture();
}

export function destroyStadiumThemeTextures(
  textures: StadiumThemeTextures | null
): void {
  if (!textures) {
    return;
  }
  const list: Array<Texture | null> = [
    textures.sky,
    textures.aurora,
    textures.auroraBright,
    textures.towersA,
    textures.towersB,
    textures.standsA,
    textures.standsB,
    textures.ledCasing,
    textures.ledStrip,
    textures.pitch,
    textures.goalBackNet,
    textures.goalFrontFrame,
    textures.floodlightCones,
    textures.ball,
    textures.contactShadowSmall,
    textures.contactShadowActor,
    textures.keeperIdleA,
    textures.keeperIdleB,
    textures.keeperDive,
    textures.keeperReflection,
    textures.snowFar,
    textures.snowMid,
    textures.snowNear,
  ];
  for (const tex of list) {
    tex?.destroy(true);
  }
}

export function destroyStrikerRigTextures(
  textures: StrikerRigTextures | null
): void {
  if (!textures) {
    return;
  }
  textures.idleA.destroy(true);
  textures.idleB.destroy(true);
  textures.kick.destroy(true);
  textures.celebrate.destroy(true);
  textures.reflection.destroy(true);
}

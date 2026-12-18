import { describe, expect, it } from "vitest";
import {
  computeStageCoverFit,
  resolveStageLayoutInsets,
  STAGE_PROTECTED_RECT,
} from "@/engine/stage/fitStage";

interface FitFixture {
  readonly label: string;
  readonly width: number;
  readonly height: number;
  readonly dpr: number;
  readonly mode: "integer" | "sharp";
  readonly cssScale: number;
  readonly kBuf: number;
  readonly winX: number;
  readonly winY: number;
  readonly winW: number;
  readonly winH: number;
  readonly bannerK: 2 | 3 | 4;
  readonly p2: boolean;
  readonly p3: boolean;
  readonly pillarbox?: boolean;
}

const SPEC_FIXTURES: readonly FitFixture[] = [
  {
    label: "1280×800 @1",
    width: 1280,
    height: 800,
    dpr: 1,
    mode: "integer",
    cssScale: 2,
    kBuf: 1,
    winX: 0,
    winY: 23,
    winW: 640,
    winH: 400,
    bannerK: 4,
    p2: true,
    p3: true,
  },
  {
    label: "1280×800 @2",
    width: 1280,
    height: 800,
    dpr: 2,
    mode: "integer",
    cssScale: 2,
    kBuf: 1,
    winX: 0,
    winY: 23,
    winW: 640,
    winH: 400,
    bannerK: 4,
    p2: true,
    p3: true,
  },
  {
    label: "1440×900 @1",
    width: 1440,
    height: 900,
    dpr: 1,
    mode: "integer",
    cssScale: 3,
    kBuf: 1,
    winX: 80,
    winY: 88,
    winW: 480,
    winH: 300,
    bannerK: 4,
    p2: true,
    p3: true,
  },
  {
    label: "1440×900 @2",
    width: 1440,
    height: 900,
    dpr: 2,
    mode: "integer",
    cssScale: 2.5,
    kBuf: 1,
    winX: 32,
    winY: 34,
    winW: 576,
    winH: 360,
    bannerK: 4,
    p2: true,
    p3: true,
  },
  {
    label: "1920×1080 @1",
    width: 1920,
    height: 1080,
    dpr: 1,
    mode: "integer",
    cssScale: 3,
    kBuf: 1,
    winX: 0,
    winY: 28,
    winW: 640,
    winH: 360,
    bannerK: 4,
    p2: true,
    p3: true,
  },
  {
    label: "1920×1080 @2",
    width: 1920,
    height: 1080,
    dpr: 2,
    mode: "integer",
    cssScale: 3,
    kBuf: 1,
    winX: 0,
    winY: 28,
    winW: 640,
    winH: 360,
    bannerK: 4,
    p2: true,
    p3: true,
  },
  {
    label: "2560×1080 @1",
    width: 2560,
    height: 1080,
    dpr: 1,
    mode: "integer",
    cssScale: 4,
    kBuf: 1,
    winX: 0,
    winY: 110,
    winW: 640,
    winH: 270,
    bannerK: 4,
    p2: true,
    p3: true,
  },
  {
    label: "3440×1440 @1",
    width: 3440,
    height: 1440,
    dpr: 1,
    mode: "sharp",
    cssScale: 5.375,
    kBuf: 6,
    winX: 0,
    winY: 106,
    winW: 640,
    winH: 268,
    bannerK: 4,
    p2: true,
    p3: true,
  },
  {
    label: "5120×1440 @1 (32:9)",
    width: 5120,
    height: 1440,
    dpr: 1,
    mode: "integer",
    cssScale: 6,
    kBuf: 1,
    winX: 0,
    winY: 132,
    winW: 640,
    winH: 240,
    bannerK: 2,
    p2: true,
    p3: true,
    pillarbox: true,
  },
  {
    label: "1024×768 @2",
    width: 1024,
    height: 768,
    dpr: 2,
    mode: "integer",
    cssScale: 2,
    kBuf: 1,
    winX: 64,
    winY: 39,
    winW: 512,
    winH: 384,
    bannerK: 4,
    p2: true,
    p3: true,
  },
  {
    label: "1180×820 @2 (tablet land.)",
    width: 1180,
    height: 820,
    dpr: 2,
    mode: "integer",
    cssScale: 2,
    kBuf: 1,
    winX: 25,
    winY: 13,
    winW: 590,
    winH: 410,
    bannerK: 4,
    p2: true,
    p3: true,
  },
  {
    label: "820×1180 @2 (tablet port.)",
    width: 820,
    height: 1180,
    dpr: 2,
    mode: "integer",
    cssScale: 2,
    kBuf: 1,
    winX: 115,
    winY: 63,
    winW: 410,
    winH: 590,
    bannerK: 4,
    p2: true,
    p3: true,
  },
  {
    label: "768×1024 @2",
    width: 768,
    height: 1024,
    dpr: 2,
    mode: "integer",
    cssScale: 2,
    kBuf: 1,
    winX: 128,
    winY: 63,
    winW: 384,
    winH: 512,
    bannerK: 4,
    p2: true,
    p3: true,
  },
  {
    label: "844×390 @3 (phone land.)",
    width: 844,
    height: 390,
    dpr: 3,
    mode: "sharp",
    cssScale: 1.31875,
    kBuf: 4,
    winX: 0,
    winY: 121,
    winW: 640,
    winH: 296,
    bannerK: 2,
    p2: false,
    p3: false,
  },
  {
    label: "390×844 @3",
    width: 390,
    height: 844,
    dpr: 3,
    mode: "integer",
    cssScale: 4 / 3,
    kBuf: 1,
    winX: 174,
    winY: 62,
    winW: 293,
    winH: 633,
    bannerK: 2,
    p2: true,
    p3: true,
  },
  {
    label: "360×640 @2",
    width: 360,
    height: 640,
    dpr: 2,
    mode: "sharp",
    cssScale: 360 / 304,
    kBuf: 3,
    winX: 168,
    winY: 50,
    winW: 304,
    winH: 540,
    bannerK: 2,
    p2: true,
    p3: true,
  },
  {
    label: "360×640 @3",
    width: 360,
    height: 640,
    dpr: 3,
    mode: "sharp",
    cssScale: 360 / 304,
    kBuf: 4,
    winX: 168,
    winY: 50,
    winW: 304,
    winH: 540,
    bannerK: 2,
    p2: true,
    p3: true,
  },
  {
    label: "430×932 @3",
    width: 430,
    height: 932,
    dpr: 3,
    mode: "integer",
    cssScale: 4 / 3,
    kBuf: 1,
    winX: 159,
    winY: 46,
    winW: 323,
    winH: 699,
    bannerK: 3,
    p2: true,
    p3: true,
  },
  {
    label: "375×667 @2",
    width: 375,
    height: 667,
    dpr: 2,
    mode: "sharp",
    cssScale: 375 / 304,
    kBuf: 3,
    winX: 168,
    winY: 55,
    winW: 304,
    winH: 541,
    bannerK: 2,
    p2: true,
    p3: true,
  },
];

describe("computeStageCoverFit (PB05a V-FS1)", () => {
  for (const fx of SPEC_FIXTURES) {
    it(`matches spec §2.7 invariants for ${fx.label}`, () => {
      const insets = resolveStageLayoutInsets(fx.width, fx.height, 0, 0);
      const fit = computeStageCoverFit({
        viewportWidth: fx.width,
        viewportHeight: fx.height,
        dpr: fx.dpr,
        insets,
      });

      expect(fit.mode).toBe(fx.mode);
      expect(Math.abs(fit.cssScale - fx.cssScale)).toBeLessThan(0.002);
      expect(fit.scaleFactor).toBe(fx.kBuf);
      expect(Math.abs(fit.window.x - fx.winX)).toBeLessThanOrEqual(1);
      expect(Math.abs(fit.window.y - fx.winY)).toBeLessThanOrEqual(1);
      expect(Math.abs(fit.window.width - fx.winW)).toBeLessThanOrEqual(2);
      expect(Math.abs(fit.window.height - fx.winH)).toBeLessThanOrEqual(2);
      expect(fit.bannerK).toBe(fx.bannerK);
      expect(fit.constraints.p2).toBe(fx.p2);
      expect(fit.constraints.p3).toBe(fx.p3);

      // PAR contained inside window
      expect(fit.window.x).toBeLessThanOrEqual(STAGE_PROTECTED_RECT.left);
      expect(fit.window.x + fit.window.width).toBeGreaterThanOrEqual(
        STAGE_PROTECTED_RECT.right
      );
      expect(fit.window.y).toBeLessThanOrEqual(STAGE_PROTECTED_RECT.top);
      expect(fit.window.y + fit.window.height).toBeGreaterThanOrEqual(
        STAGE_PROTECTED_RECT.bottom
      );

      // P1 hard constraints
      expect(fit.anchors.y160).toBeGreaterThanOrEqual(insets.hudBottom + 4 - 0.5);
      expect(fit.anchors.y356).toBeLessThanOrEqual(
        fx.height - insets.pillReserve + 0.5
      );

      // Backbuffer budget
      expect(fit.backbufferWidth).toBeLessThanOrEqual(4096);

      // Pillarbox only on 32:9
      if (fx.pillarbox) {
        expect(fit.pillarboxCss).toBeGreaterThan(0);
      } else {
        expect(fit.pillarboxCss).toBe(0);
      }
    });
  }
});

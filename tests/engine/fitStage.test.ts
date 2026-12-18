import { describe, expect, it } from "vitest";
import {
  computeIntegerStageFit,
  computeStageFit,
  fitStageCanvas,
  isTextInputFocused,
} from "@/engine/stage/fitStage";

describe("computeStageFit", () => {
  // The stage boxes and displayed dimensions come from PB04 spec §4.1.
  it.each([
    ["360×780 Android", 360, 265, 3, "sharp", 2, 360, 203],
    ["360×800 Android", 360, 272, 2, "integer", 1, 320, 180],
    ["390×844 iPhone", 390, 287, 3, "sharp", 2, 390, 219],
    ["412×915 Pixel", 412, 311, 2.625, "sharp", 2, 412, 232],
    ["430×932 iPhone Max", 430, 317, 3, "integer", 2, 427, 240],
    ["768×1024 iPad", 720, 461, 2, "integer", 2, 640, 360],
    ["1024×768 iPad landscape", 592, 656, 2, "sharp", 2, 592, 333],
    ["1280×720 laptop", 848, 608, 1, "integer", 1, 640, 360],
    ["1366×768 laptop", 934, 656, 1, "integer", 1, 640, 360],
    ["1440×900 MacBook", 948, 788, 2, "sharp", 3, 948, 533],
    ["1920×1080 desktop", 1428, 968, 1, "integer", 2, 1280, 720],
    ["2560×1440 desktop", 2068, 1328, 1, "integer", 3, 1920, 1080],
  ] as const)("%s fits the spec's stage box", (_, width, height, dpr, mode, k, cssWidth, cssHeight) => {
    const fit = computeStageFit(width, height, dpr);
    const backbufferScale = mode === "sharp" ? k : 1;
    expect(fit).toMatchObject({
      mode,
      scaleFactor: k,
      integerScale: k,
      backbufferWidth: 640 * backbufferScale,
      backbufferHeight: 360 * backbufferScale,
    });
    const displayScale = mode === "sharp"
      ? Math.min(width * dpr / 640, height * dpr / 360)
      : k;
    // The table rounds CSS dimensions before the device-pixel floor in §4.2.
    expect(Math.round(640 * displayScale / dpr)).toBe(cssWidth);
    expect(Math.round(360 * displayScale / dpr)).toBe(cssHeight);
    expect(fit.deviceWidth).toBe(Math.floor(640 * displayScale));
    expect(fit.deviceHeight).toBe(Math.floor(360 * displayScale));
    expect(fit.deviceWidth / dpr).toBe(fit.cssWidth);
    expect(fit.deviceHeight / dpr).toBe(fit.cssHeight);
    expect(fit.widthCoverageRatio).toBeCloseTo(fit.cssWidth / width);
    expect(fit.marginLeftCss * dpr).toBeCloseTo(Math.round((width * dpr - fit.deviceWidth) / 2));
    expect(fit.marginTopCss * dpr).toBeCloseTo(Math.round((height * dpr - fit.deviceHeight) / 2));
  });

  it("uses height-limited scale to choose the mode", () => {
    expect(computeStageFit(1500, 180, 2)).toMatchObject({
      mode: "integer",
      scaleFactor: 1,
      cssWidth: 320,
      cssHeight: 180,
    });
  });

  it("contains the 1× buffer when the box is smaller than the logical viewport", () => {
    expect(computeStageFit(260, 140, 1)).toMatchObject({
      mode: "sharp",
      scaleFactor: 1,
      backbufferWidth: 640,
      backbufferHeight: 360,
      cssWidth: 248,
      cssHeight: 140,
      marginLeftCss: 6,
      marginTopCss: 0,
    });
  });

  it("keeps compatibility fields and custom logical dimensions", () => {
    const fit = computeIntegerStageFit(360, 265, 3, 320, 180);
    expect(fit).toEqual(computeStageFit(360, 265, 3, 320, 180));
    expect(fit).toMatchObject({ scale: 3, logicalWidth: 320, logicalHeight: 180, dpr: 3 });
  });
});

describe("fitStageCanvas", () => {
  it("applies crisp integer or sharp presentation styles", () => {
    const canvas = document.createElement("canvas");
    const fit = fitStageCanvas(canvas, { width: 948, height: 788 }, { dpr: 2 });
    expect(fit?.mode).toBe("sharp");
    expect(canvas.style.width).toBe("948px");
    expect(canvas.style.height).toBe("533px");
    expect(canvas.style.imageRendering).toBe("auto");

    expect(fitStageCanvas(canvas, { width: 848, height: 608 }, { dpr: 1 })?.mode).toBe("integer");
    expect(canvas.style.width).toBe("640px");
    expect(canvas.style.height).toBe("360px");
    expect(canvas.style.imageRendering).toBe("pixelated");
  });

  it.each(["input", "textarea"])("freezes dimensions and mode while a %s owns focus", (tag) => {
    const canvas = document.createElement("canvas");
    fitStageCanvas(canvas, { width: 848, height: 608 }, { dpr: 1 });
    const before = canvas.style.cssText;
    const input = document.body.appendChild(document.createElement(tag));
    input.focus();

    try {
      expect(isTextInputFocused(document)).toBe(true);
      expect(fitStageCanvas(canvas, { width: 948, height: 788 }, { dpr: 2 })).toBeNull();
      expect(canvas.style.cssText).toBe(before);
    } finally {
      input.remove();
    }

    expect(fitStageCanvas(canvas, { width: 948, height: 788 }, { dpr: 2 })?.mode).toBe("sharp");
  });
});

describe("prefersSoftKeyboard", () => {
  it("is false for fine-pointer desktops and without matchMedia", async () => {
    const { prefersSoftKeyboard } = await import("@/engine/stage/fitStage");
    expect(prefersSoftKeyboard(undefined)).toBe(false);
    const fine = { matchMedia: () => ({ matches: false }) } as unknown as Window;
    expect(prefersSoftKeyboard(fine)).toBe(false);
    const coarse = { matchMedia: (q: string) => ({ matches: q === "(pointer: coarse)" }) } as unknown as Window;
    expect(prefersSoftKeyboard(coarse)).toBe(true);
  });
});

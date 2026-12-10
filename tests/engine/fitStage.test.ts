import { describe, expect, it } from "vitest";
import {
  computeIntegerStageFit,
  fitStageCanvas,
  isTextInputFocused,
} from "@/engine/stage/fitStage";

describe("computeIntegerStageFit (320x180 integer-only scaling)", () => {
  it("matches all reference viewport fits from docs/design-system.md §4.2", () => {
    // 360x780 Android @3 -> stage box 360x265 -> x3 = 320x180 CSS
    const android3 = computeIntegerStageFit(360, 265, 3);
    expect(android3.scale).toBe(3);
    expect(android3.cssWidth).toBe(320);
    expect(android3.cssHeight).toBe(180);
    expect(android3.deviceWidth).toBe(960);
    expect(android3.deviceHeight).toBe(540);

    // 360x800 Android @2 -> stage box 360x272 -> x2 = 320x180 CSS
    const android2 = computeIntegerStageFit(360, 272, 2);
    expect(android2.scale).toBe(2);
    expect(android2.cssWidth).toBe(320);
    expect(android2.cssHeight).toBe(180);

    // 390x844 iPhone @3 -> stage box 390x287 -> x3 = 320x180 CSS
    const iphone3 = computeIntegerStageFit(390, 287, 3);
    expect(iphone3.scale).toBe(3);
    expect(iphone3.cssWidth).toBe(320);
    expect(iphone3.cssHeight).toBe(180);

    // 768x1024 iPad @2 -> stage box 720x461 -> x4 = 640x360 CSS
    const ipad2 = computeIntegerStageFit(720, 461, 2);
    expect(ipad2.scale).toBe(4);
    expect(ipad2.cssWidth).toBe(640);
    expect(ipad2.cssHeight).toBe(360);

    // 1280x720 laptop @1 -> stage box 848x608 -> x2 = 640x360 CSS
    const laptop1280 = computeIntegerStageFit(848, 608, 1);
    expect(laptop1280.scale).toBe(2);
    expect(laptop1280.cssWidth).toBe(640);
    expect(laptop1280.cssHeight).toBe(360);

    // 1440x900 MacBook @2 -> stage box 948x788 -> x5 = 800x450 CSS
    const macbook1440 = computeIntegerStageFit(948, 788, 2);
    expect(macbook1440.scale).toBe(5);
    expect(macbook1440.cssWidth).toBe(800);
    expect(macbook1440.cssHeight).toBe(450);

    // 1920x1080 @1 -> stage box 1428x968 -> x4 = 1280x720 CSS
    const desktop1080 = computeIntegerStageFit(1428, 968, 1);
    expect(desktop1080.scale).toBe(4);
    expect(desktop1080.cssWidth).toBe(1280);
    expect(desktop1080.cssHeight).toBe(720);
  });

  it("falls back to integer scale n = 1 when stage box is smaller than 320x180", () => {
    const tiny = computeIntegerStageFit(260, 140, 1);
    expect(tiny.scale).toBe(1);
    expect(tiny.deviceWidth).toBe(320);
    expect(tiny.deviceHeight).toBe(180);
    expect(tiny.cssWidth).toBe(320);
    expect(tiny.cssHeight).toBe(180);
    expect(tiny.marginLeftCss).toBe(0);
    expect(tiny.marginTopCss).toBe(0);
  });

  it("snaps margins to whole physical device pixels", () => {
    // 390 * 3 = 1170 dev px; 1170 - 960 = 210 dev px -> left = 105 dev px -> 35 CSS px
    const fit = computeIntegerStageFit(390, 287, 3);
    expect(Math.round(fit.marginLeftCss * fit.dpr)).toBe(105);
    expect(fit.marginLeftCss).toBe(35);
  });
});

describe("fitStageCanvas keyboard-focus resize freeze", () => {
  it("applies snapped CSS dimensions when no text input is focused", () => {
    const canvas = document.createElement("canvas");
    const result = fitStageCanvas(
      canvas,
      { width: 948, height: 788 },
      { dpr: 2, freezeIfInputFocused: true }
    );
    expect(result).not.toBeNull();
    expect(result?.scale).toBe(5);
    expect(canvas.style.width).toBe("800px");
    expect(canvas.style.height).toBe("450px");
  });

  it("freezes resizing while a text input or textarea is focused", () => {
    const canvas = document.createElement("canvas");
    canvas.style.width = "320px";
    canvas.style.height = "180px";

    const input = document.createElement("input");
    input.type = "text";
    document.body.appendChild(input);
    input.focus();

    expect(isTextInputFocused(document)).toBe(true);

    const frozen = fitStageCanvas(
      canvas,
      { width: 948, height: 788 },
      { dpr: 2, freezeIfInputFocused: true }
    );
    expect(frozen).toBeNull();
    expect(canvas.style.width).toBe("320px");
    expect(canvas.style.height).toBe("180px");

    input.blur();
    document.body.removeChild(input);
  });
});

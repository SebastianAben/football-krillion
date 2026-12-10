import { DEFAULT_STAGE_VIEWPORT_CONFIG } from "@/contracts/stage";

export interface StageFitResult {
  readonly scale: number;
  readonly logicalWidth: number;
  readonly logicalHeight: number;
  readonly deviceWidth: number;
  readonly deviceHeight: number;
  readonly cssWidth: number;
  readonly cssHeight: number;
  readonly marginLeftCss: number;
  readonly marginTopCss: number;
  readonly dpr: number;
}

/**
 * Pure whole-number device-pixel integer fitting per docs/design-system.md §§4.2-4.3.
 * Guarantees every art pixel maps to an exact N x N physical device-pixel block
 * with zero fractional scaling or blur.
 */
export function computeIntegerStageFit(
  boxWidth: number,
  boxHeight: number,
  dpr: number,
  logicalWidth: number = DEFAULT_STAGE_VIEWPORT_CONFIG.logicalWidth,
  logicalHeight: number = DEFAULT_STAGE_VIEWPORT_CONFIG.logicalHeight
): StageFitResult {
  const safeDpr = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
  const safeBoxW = Number.isFinite(boxWidth) && boxWidth > 0 ? boxWidth : 0;
  const safeBoxH = Number.isFinite(boxHeight) && boxHeight > 0 ? boxHeight : 0;

  const boxDeviceW = safeBoxW * safeDpr;
  const boxDeviceH = safeBoxH * safeDpr;

  const maxScaleW = Math.floor(boxDeviceW / logicalWidth);
  const maxScaleH = Math.floor(boxDeviceH / logicalHeight);
  const scale = Math.max(1, Math.min(maxScaleW, maxScaleH));

  const deviceWidth = logicalWidth * scale;
  const deviceHeight = logicalHeight * scale;
  const cssWidth = deviceWidth / safeDpr;
  const cssHeight = deviceHeight / safeDpr;

  const rawLeftDev = Math.round((boxDeviceW - deviceWidth) / 2);
  const rawTopDev = Math.round((boxDeviceH - deviceHeight) / 2);

  const marginLeftCss = Math.max(0, rawLeftDev) / safeDpr;
  const marginTopCss = Math.max(0, rawTopDev) / safeDpr;

  return {
    scale,
    logicalWidth,
    logicalHeight,
    deviceWidth,
    deviceHeight,
    cssWidth,
    cssHeight,
    marginLeftCss,
    marginTopCss,
    dpr: safeDpr,
  };
}

const NON_TEXT_INPUT_TYPES = new Set([
  "button",
  "checkbox",
  "color",
  "file",
  "hidden",
  "image",
  "radio",
  "range",
  "reset",
  "submit",
]);

/**
 * Detects whether a text-entry control currently owns focus so we freeze stage
 * scale N while a mobile soft keyboard is open (docs/design-system.md §4.2).
 */
export function isTextInputFocused(
  doc: Document | undefined = typeof document !== "undefined"
    ? document
    : undefined
): boolean {
  if (!doc) {
    return false;
  }
  const active = doc.activeElement;
  if (!active || !(active instanceof HTMLElement)) {
    return false;
  }
  const tag = active.tagName.toUpperCase();
  if (tag === "TEXTAREA") {
    return true;
  }
  if (tag === "INPUT") {
    const inputType = (active.getAttribute("type") ?? "text").toLowerCase();
    return !NON_TEXT_INPUT_TYPES.has(inputType);
  }
  return active.isContentEditable;
}

export interface FitStageCanvasOptions {
  readonly dpr?: number;
  readonly logicalWidth?: number;
  readonly logicalHeight?: number;
  readonly freezeIfInputFocused?: boolean;
  readonly doc?: Document;
}

/**
 * Applies integer-fitted CSS dimensions and device-pixel-snapped margins to a
 * PixiJS stage canvas. Returns null when frozen due to focused text input.
 */
export function fitStageCanvas(
  canvas: HTMLCanvasElement,
  box: Pick<DOMRect, "width" | "height">,
  options: FitStageCanvasOptions = {}
): StageFitResult | null {
  const {
    dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1,
    logicalWidth = DEFAULT_STAGE_VIEWPORT_CONFIG.logicalWidth,
    logicalHeight = DEFAULT_STAGE_VIEWPORT_CONFIG.logicalHeight,
    freezeIfInputFocused = true,
    doc,
  } = options;

  if (freezeIfInputFocused && isTextInputFocused(doc)) {
    return null;
  }

  const fit = computeIntegerStageFit(
    box.width,
    box.height,
    dpr,
    logicalWidth,
    logicalHeight
  );

  canvas.style.width = `${fit.cssWidth}px`;
  canvas.style.height = `${fit.cssHeight}px`;
  canvas.style.marginLeft = `${fit.marginLeftCss}px`;
  canvas.style.marginTop = `${fit.marginTopCss}px`;

  return fit;
}

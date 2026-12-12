import {
  DEFAULT_STAGE_VIEWPORT_CONFIG,
  type StageScaleMode,
} from "@/contracts/stage";

const SHARP_MIN_DPR = 2;
const INTEGER_MIN_FILL = 0.85;

export interface StageFitResult {
  readonly mode: StageScaleMode;
  readonly scaleFactor: number;
  readonly integerScale: number;
  /** Compatibility field for the shell’s scale readout. */
  readonly scale: number;
  readonly backbufferWidth: number;
  readonly backbufferHeight: number;
  readonly widthCoverageRatio: number;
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

/** Computes nearest-neighbor presentation and the optional browser downsample. */
export function computeStageFit(
  boxWidth: number,
  boxHeight: number,
  dpr: number,
  logicalWidth = DEFAULT_STAGE_VIEWPORT_CONFIG.logicalWidth,
  logicalHeight = DEFAULT_STAGE_VIEWPORT_CONFIG.logicalHeight,
): StageFitResult {
  const safeDpr = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
  const safeBoxW = Number.isFinite(boxWidth) && boxWidth > 0 ? boxWidth : 0;
  const safeBoxH = Number.isFinite(boxHeight) && boxHeight > 0 ? boxHeight : 0;

  const boxDeviceW = safeBoxW * safeDpr;
  const boxDeviceH = safeBoxH * safeDpr;
  const exactScale = Math.min(boxDeviceW / logicalWidth, boxDeviceH / logicalHeight);
  const integerFit = Math.max(1, Math.floor(exactScale));
  const sharp =
    exactScale < 1 ||
    (safeDpr >= SHARP_MIN_DPR && integerFit / exactScale < INTEGER_MIN_FILL);
  const scaleFactor = sharp ? Math.max(1, Math.ceil(exactScale)) : integerFit;
  const deviceWidth = sharp ? Math.floor(logicalWidth * exactScale) : logicalWidth * integerFit;
  const deviceHeight = sharp ? Math.floor(logicalHeight * exactScale) : logicalHeight * integerFit;

  return {
    mode: sharp ? "sharp" : "integer",
    scaleFactor,
    integerScale: scaleFactor,
    scale: scaleFactor,
    backbufferWidth: sharp ? logicalWidth * scaleFactor : logicalWidth,
    backbufferHeight: sharp ? logicalHeight * scaleFactor : logicalHeight,
    logicalWidth,
    logicalHeight,
    deviceWidth,
    deviceHeight,
    cssWidth: deviceWidth / safeDpr,
    cssHeight: deviceHeight / safeDpr,
    marginLeftCss: Math.round((boxDeviceW - deviceWidth) / 2) / safeDpr,
    marginTopCss: Math.round((boxDeviceH - deviceHeight) / 2) / safeDpr,
    widthCoverageRatio: boxDeviceW > 0 ? deviceWidth / boxDeviceW : 0,
    dpr: safeDpr,
  };
}

export const computeIntegerStageFit = computeStageFit;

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
 * fitting while a mobile soft keyboard is open.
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
 * Applies fitted CSS dimensions and device-pixel-snapped margins to a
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

  const fit = computeStageFit(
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
  canvas.style.imageRendering = fit.mode === "sharp" ? "auto" : "pixelated";

  return fit;
}

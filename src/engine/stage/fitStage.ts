import {
  DEFAULT_STAGE_VIEWPORT_CONFIG,
  type StageCoverFitAnchors,
  type StageLayoutInsets,
  type StageScaleMode,
  type StageViewportWindow,
} from "@/contracts/stage";

const SHARP_MIN_DPR = 2;
const INTEGER_MIN_FILL = 0.85;
const MAX_SHARP_BACKBUFFER_WIDTH = 4096;
const MAX_SHARP_PRESCALE = 6;
const PILLARBOX_SLIVER_CSS_PX = 4;

/** Protected Action Rect (PAR): always visible in the full-screen stage (PB05a §2.1). */
export const STAGE_PROTECTED_RECT = {
  left: 184,
  right: 456,
  top: 160,
  bottom: 356,
  width: 272,
  height: 196,
} as const;

/** Answering Protect Rect (APR): idle goal mouth + keeper feet (PB05a §2.1). */
export const STAGE_ANSWERING_RECT = {
  left: 256,
  right: 384,
  top: 178,
  bottom: 230,
  width: 128,
  height: 52,
} as const;

/** Gimmick Safe Rect (GSR): forward contract for PB05b NPC gimmicks (PB05a §2.1). */
export const STAGE_GIMMICK_SAFE_RECT = {
  left: 96,
  right: 544,
  top: 64,
  bottom: 356,
  width: 448,
  height: 292,
} as const;

export const STAGE_BANNER_HEIGHTS: Readonly<Record<2 | 3 | 4, number>> = {
  2: 70,
  3: 92,
  4: 114,
} as const;

export type StageLayoutBreakpoint = "base" | "md" | "lg" | "xl";

export function resolveStageLayoutBreakpoint(
  viewportWidth: number,
  viewportHeight: number
): StageLayoutBreakpoint {
  if (viewportWidth > viewportHeight && viewportHeight < 560) {
    return "base";
  }
  if (viewportWidth >= 1440) {
    return "xl";
  }
  if (viewportWidth >= 1024) {
    return "lg";
  }
  if (viewportWidth >= 768) {
    return "md";
  }
  return "base";
}

/**
 * Resolves breakpoint layout insets mirroring CSS tokens in globals.css (PB05a §2.2).
 */
export function resolveStageLayoutInsets(
  viewportWidth: number,
  viewportHeight: number,
  safeTop = 0,
  safeBottom = 0
): StageLayoutInsets {
  const bp = resolveStageLayoutBreakpoint(viewportWidth, viewportHeight);
  if (bp === "base") {
    return {
      hudBottom: safeTop + 48,
      hudCompactBottom: safeTop + 40,
      pillReserve: safeBottom + 12 + 60 + 8,
      dockReserve: safeBottom + 12 + 236,
      bannerHeights: STAGE_BANNER_HEIGHTS,
    };
  }
  if (bp === "md") {
    return {
      hudBottom: safeTop + 12 + 56,
      hudCompactBottom: safeTop + 12 + 40,
      pillReserve: safeBottom + 16 + 64 + 8,
      dockReserve: safeBottom + 16 + 224,
      bannerHeights: STAGE_BANNER_HEIGHTS,
    };
  }
  if (bp === "lg") {
    return {
      hudBottom: safeTop + 12 + 56,
      hudCompactBottom: safeTop + 12 + 40,
      pillReserve: safeBottom + 24 + 64 + 8,
      dockReserve: safeBottom + 24 + 216,
      bannerHeights: STAGE_BANNER_HEIGHTS,
    };
  }
  return {
    hudBottom: safeTop + 16 + 56,
    hudCompactBottom: safeTop + 16 + 40,
    pillReserve: safeBottom + 24 + 64 + 8,
    dockReserve: safeBottom + 24 + 216,
    bannerHeights: STAGE_BANNER_HEIGHTS,
  };
}

export interface StageCoverFitInput {
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly dpr: number;
  readonly insets: StageLayoutInsets;
  readonly logicalWidth?: number;
  readonly logicalHeight?: number;
}

export interface StageCoverFitResult extends StageFitResult {
  readonly window: StageViewportWindow;
  readonly cssScale: number;
  readonly devicePerArtPx: number;
  readonly pillarboxCss: number;
  readonly bannerK: 2 | 3 | 4;
  readonly constraints: {
    readonly p2: boolean;
    readonly p3: boolean;
  };
  readonly anchors: StageCoverFitAnchors;
}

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

/**
 * True when the device most likely uses an on-screen keyboard (touch-first,
 * coarse pointer). Desktop browsers keep a fixed viewport while an input is
 * focused, so freezing the fit there only leaves a stale canvas size.
 */
export function prefersSoftKeyboard(
  win: Window | undefined = typeof window !== "undefined" ? window : undefined
): boolean {
  if (!win || typeof win.matchMedia !== "function") {
    return false;
  }
  return win.matchMedia("(pointer: coarse)").matches;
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

function maxBannerKForVisibleWidth(visibleWidthCss: number): 2 | 3 | 4 {
  if (!Number.isFinite(visibleWidthCss) || visibleWidthCss <= 0) {
    return 2;
  }
  const inset = visibleWidthCss < 640 ? 8 : 16;
  const padding = 16;
  const budget = visibleWidthCss - 2 * inset - 2 * padding;
  const rawK = Math.floor((budget - 4) / 124);
  if (rawK >= 4) {
    return 4;
  }
  if (rawK <= 2) {
    return 2;
  }
  return 3;
}

interface CoverCandidateEval {
  readonly mode: StageScaleMode;
  readonly s: number;
  readonly D: number;
  readonly kBuf: number;
  readonly pillarbox: boolean;
  readonly y0: number;
  readonly bannerK: 2 | 3 | 4;
  readonly p2: boolean;
  readonly p2Full: boolean;
  readonly p3: boolean;
  readonly score: number;
  readonly window: StageViewportWindow;
  readonly x0: number;
}

function evaluateCoverCandidate(
  mode: StageScaleMode,
  s: number,
  D: number,
  W: number,
  H: number,
  dpr: number,
  logicalWidth: number,
  insets: StageLayoutInsets,
  landscape: boolean,
  isPhone: boolean,
  sCover: number
): CoverCandidateEval {
  const pillarbox = s < sCover - 1e-6;
  const visibleWidthCss = Math.min(W, logicalWidth * s);
  const maxK = maxBannerKForVisibleWidth(visibleWidthCss);
  const minRows = isPhone ? 2 : 3;

  const p1Top = insets.hudBottom + 4 - STAGE_PROTECTED_RECT.top * s;
  const p1Bottom = H - insets.pillReserve - STAGE_PROTECTED_RECT.bottom * s;
  const p3Bound =
    H - insets.dockReserve - 6 - (minRows * 44 + 8) - STAGE_ANSWERING_RECT.bottom * s;

  let bannerK: 2 | 3 | 4 = 2;
  let p2 = false;
  let lower = p1Top;

  const kOrder: readonly (2 | 3 | 4)[] =
    maxK === 4 ? [4, 3, 2] : maxK === 3 ? [3, 2] : [2];

  for (const k of kOrder) {
    const p2Bound =
      insets.hudBottom + 8 + insets.bannerHeights[k] + 4 - STAGE_PROTECTED_RECT.top * s;
    if (p2Bound <= p1Bottom + 1e-6) {
      bannerK = k;
      p2 = true;
      lower = Math.max(p1Top, p2Bound);
      break;
    }
  }

  const p2Full = p2 && bannerK === maxK;
  const p3 = lower <= p3Bound + 1e-6;
  const upperP3 = Math.min(p1Bottom, p3Bound, 0);
  const y0Raw = !landscape ? lower : upperP3 >= lower ? upperP3 : lower;
  const y0 = Math.round(y0Raw * dpr) / dpr;

  const x0 = (W - logicalWidth * s) / 2;
  const winX = pillarbox ? 0 : Math.max(0, Math.floor(-x0 / s));
  const winRight = pillarbox
    ? logicalWidth
    : Math.min(logicalWidth, Math.ceil((W - x0) / s));
  const winW = Math.max(1, winRight - winX);
  const winY = Math.floor(-y0 / s);
  const winBottom = Math.ceil((H - y0) / s);
  const winH = Math.max(1, winBottom - winY);

  let kBuf = 1;
  if (mode === "sharp") {
    const rawK = Math.min(MAX_SHARP_PRESCALE, Math.max(1, Math.ceil(D)));
    const maxAllowedK = Math.max(1, Math.floor(MAX_SHARP_BACKBUFFER_WIDTH / winW));
    kBuf = Math.min(rawK, maxAllowedK);
  }

  const score = p2Full && p3 ? 4 : p2 && p3 ? 3 : p2 ? 2 : 1;

  return {
    mode,
    s,
    D,
    kBuf,
    pillarbox,
    y0,
    bannerK,
    p2,
    p2Full,
    p3,
    score,
    window: { x: winX, y: winY, width: winW, height: winH },
    x0,
  };
}

/**
 * Full-screen PAR-driven stage fit for PB05a (`100vw × 100dvh`).
 * Keeps the Protected Action Rect (PAR) between the top HUD and reveal pill,
 * prefers crisp integer device scales, and crops sides / extends pitch overscan.
 */
export function computeStageCoverFit(
  input: StageCoverFitInput
): StageCoverFitResult {
  const logicalWidth =
    input.logicalWidth ?? DEFAULT_STAGE_VIEWPORT_CONFIG.logicalWidth;
  const logicalHeight =
    input.logicalHeight ?? DEFAULT_STAGE_VIEWPORT_CONFIG.logicalHeight;
  const safeDpr = Number.isFinite(input.dpr) && input.dpr > 0 ? input.dpr : 1;
  const W =
    Number.isFinite(input.viewportWidth) && input.viewportWidth > 0
      ? input.viewportWidth
      : logicalWidth;
  const H =
    Number.isFinite(input.viewportHeight) && input.viewportHeight > 0
      ? input.viewportHeight
      : logicalHeight;
  const { insets } = input;

  const landscape = W >= H;
  const isPhone = W < 768 || (W > H && H < 560);

  const sCover = W / logicalWidth;
  const parAvailH = Math.max(
    1,
    H - insets.hudBottom - 4 - insets.pillReserve
  );
  const sMax = Math.min(
    W / (STAGE_PROTECTED_RECT.width + 16),
    parAvailH / STAGE_PROTECTED_RECT.height
  );

  const vTarget = landscape
    ? logicalWidth
    : Math.max(304, Math.min(448, W * 0.55));
  let s0 = Math.min(Math.max(sCover, W / vTarget), sMax);
  if (s0 < sCover && (sCover - s0) * logicalWidth <= PILLARBOX_SLIVER_CSS_PX) {
    s0 = sCover;
  }

  const D0 = s0 * safeDpr;
  const isPillar0 = s0 < sCover - 1e-6;
  const candidates: Array<{ mode: StageScaleMode; s: number; D: number }> = [];
  const seenD = new Set<string>();
  const pushCandidate = (mode: StageScaleMode, s: number, D: number) => {
    const key = `${mode}:${D.toFixed(6)}`;
    if (!seenD.has(key) && s > 0) {
      seenD.add(key);
      candidates.push({ mode, s, D });
    }
  };

  // 1. Exact integer D
  const nearestD = Math.round(D0);
  if (nearestD >= 1 && Math.abs(D0 - nearestD) < 1e-6) {
    pushCandidate("integer", nearestD / safeDpr, nearestD);
  }

  // 2. Landscape, no pillarbox: ceil(D) integer if within 1.15x or visible width >= 464
  if (landscape && !isPillar0) {
    const ceilD = Math.ceil(D0);
    const sCeil = ceilD / safeDpr;
    if (
      ceilD >= 1 &&
      sCeil <= sMax + 1e-6 &&
      (ceilD / D0 <= 1.15 + 1e-6 || W / sCeil >= 464 - 1e-6)
    ) {
      pushCandidate("integer", sCeil, ceilD);
    }
  }

  // 3. Portrait or pillarbox: floor(D) integer then ceil(D) integer
  if (!landscape || isPillar0) {
    const floorD = Math.floor(D0);
    const sFloor = floorD / safeDpr;
    if (
      floorD >= 1 &&
      floorD / D0 >= INTEGER_MIN_FILL - 1e-6 &&
      (isPillar0 || sFloor >= sCover - 1e-6) &&
      sFloor <= sMax + 1e-6
    ) {
      pushCandidate("integer", sFloor, floorD);
    }
    const ceilD = Math.ceil(D0);
    const sCeil = ceilD / safeDpr;
    if (
      ceilD >= 1 &&
      ceilD / D0 <= 1.15 + 1e-6 &&
      sCeil <= sMax + 1e-6
    ) {
      pushCandidate("integer", sCeil, ceilD);
    }
  }

  // 4. Always last: sharp at exact D0
  pushCandidate("sharp", s0, D0);

  let best: CoverCandidateEval | null = null;
  for (const cand of candidates) {
    const evaluated = evaluateCoverCandidate(
      cand.mode,
      cand.s,
      cand.D,
      W,
      H,
      safeDpr,
      logicalWidth,
      insets,
      landscape,
      isPhone,
      sCover
    );
    if (!best || evaluated.score > best.score) {
      best = evaluated;
    }
  }

  const chosen = best!;
  const { window: win, s, D, kBuf, mode, y0, x0, pillarbox } = chosen;
  const cssWidth = win.width * s;
  const cssHeight = win.height * s;
  const deviceWidth = Math.round(cssWidth * safeDpr);
  const deviceHeight = Math.round(cssHeight * safeDpr);
  const marginLeftCss = Math.round((x0 + win.x * s) * safeDpr) / safeDpr;
  const marginTopCss = Math.round((y0 + win.y * s) * safeDpr) / safeDpr;
  const pillarboxCss = pillarbox ? Math.max(0, (W - logicalWidth * s) / 2) : 0;

  const anchorY = (row: number) => y0 + row * s;

  return {
    mode,
    scaleFactor: kBuf,
    integerScale: kBuf,
    scale: kBuf,
    backbufferWidth: mode === "sharp" ? win.width * kBuf : win.width,
    backbufferHeight: mode === "sharp" ? win.height * kBuf : win.height,
    widthCoverageRatio: W > 0 ? Math.min(1, (logicalWidth * s) / W) : 0,
    logicalWidth,
    logicalHeight,
    deviceWidth,
    deviceHeight,
    cssWidth,
    cssHeight,
    marginLeftCss,
    marginTopCss,
    dpr: safeDpr,
    window: win,
    cssScale: s,
    devicePerArtPx: D,
    pillarboxCss,
    bannerK: chosen.bannerK,
    constraints: {
      p2: chosen.p2,
      p3: chosen.p3,
    },
    anchors: {
      y160: anchorY(160),
      y176: anchorY(176),
      y178: anchorY(178),
      y183: anchorY(183),
      y222: anchorY(222),
      y230: anchorY(230),
      y333: anchorY(333),
      y356: anchorY(356),
      parLeftX: x0 + STAGE_PROTECTED_RECT.left * s,
      parRightX: x0 + STAGE_PROTECTED_RECT.right * s,
    },
  };
}

export function applyStageCoverFit(
  canvas: HTMLCanvasElement,
  fit: StageCoverFitResult
): void {
  canvas.style.position = "absolute";
  canvas.style.left = `${fit.marginLeftCss}px`;
  canvas.style.top = `${fit.marginTopCss}px`;
  canvas.style.marginLeft = "0px";
  canvas.style.marginTop = "0px";
  canvas.style.width = `${fit.cssWidth}px`;
  canvas.style.height = `${fit.cssHeight}px`;
  canvas.style.imageRendering = fit.mode === "sharp" ? "auto" : "pixelated";
}

export interface FitStageCoverCanvasOptions {
  readonly dpr?: number;
  readonly insets: StageLayoutInsets;
  readonly logicalWidth?: number;
  readonly logicalHeight?: number;
  readonly freezeIfInputFocused?: boolean;
  readonly doc?: Document;
}

export function fitStageCoverCanvas(
  canvas: HTMLCanvasElement,
  box: Pick<DOMRect, "width" | "height">,
  options: FitStageCoverCanvasOptions
): StageCoverFitResult | null {
  const {
    dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1,
    insets,
    logicalWidth = DEFAULT_STAGE_VIEWPORT_CONFIG.logicalWidth,
    logicalHeight = DEFAULT_STAGE_VIEWPORT_CONFIG.logicalHeight,
    freezeIfInputFocused = true,
    doc,
  } = options;

  if (freezeIfInputFocused && isTextInputFocused(doc)) {
    return null;
  }

  const fit = computeStageCoverFit({
    viewportWidth: box.width,
    viewportHeight: box.height,
    dpr,
    insets,
    logicalWidth,
    logicalHeight,
  });

  applyStageCoverFit(canvas, fit);
  return fit;
}

import { PixelBuffer } from "@/engine/stage/pixelArtFactory";
import { projectPitch } from "@/engine/stage/pitchProjection";
import { BAYER_4X4, hexToRgb } from "@/engine/stage/stagePalette";
import {
  evaluateCameraAtTime,
  evaluateGroundPosAtTime,
  evaluateLabSample,
  evaluatePoseAtTime,
  type LabChoreographySample,
} from "./labChoreography";
import type { OptionBThreeRigEngine } from "./optionBThreeRig";
import {
  LAB_DURATION_MS,
  LAB_LOGICAL_HEIGHT,
  LAB_LOGICAL_WIDTH,
  type LabActionId,
  type LabSkinId,
} from "./types";

export const OPTION_A_SHARED_LIFT_PX_PER_M = 51.948;

export type OptionAFrameId =
  | "C1"
  | "C2"
  | "C3"
  | "C4"
  | "C5"
  | "C6"
  | "K1"
  | "K2"
  | "K3"
  | "K4";

export interface OptionAFrameSpec {
  readonly id: OptionAFrameId;
  readonly index: number;
  readonly label: string;
  readonly startMs: number;
  readonly endMs: number;
  readonly keyTimeMs: number;
  readonly squashDeltaH: number;
  readonly squashDeltaW: number;
  readonly smearKind: "none" | "curler_downswing" | "bicycle_scissor";
  readonly hasWrapTailOverlay: boolean;
  readonly hasImpactFlashWindow: boolean;
}

export const CURLER_OPTION_A_FRAMES: readonly OptionAFrameSpec[] = [
  {
    id: "C1",
    index: 0,
    label: "C1 Approach",
    startMs: 0,
    endMs: 200,
    keyTimeMs: 90,
    squashDeltaH: 0,
    squashDeltaW: 0,
    smearKind: "none",
    hasWrapTailOverlay: false,
    hasImpactFlashWindow: false,
  },
  {
    id: "C2",
    index: 1,
    label: "C2 Plant & Windup",
    startMs: 200,
    endMs: 470,
    keyTimeMs: 420,
    squashDeltaH: -3,
    squashDeltaW: 2,
    smearKind: "none",
    hasWrapTailOverlay: false,
    hasImpactFlashWindow: false,
  },
  {
    id: "C3",
    index: 2,
    label: "C3 Downswing SMEAR",
    startMs: 470,
    endMs: 550,
    keyTimeMs: 515,
    squashDeltaH: 0,
    squashDeltaW: 0,
    smearKind: "curler_downswing",
    hasWrapTailOverlay: false,
    hasImpactFlashWindow: false,
  },
  {
    id: "C4",
    index: 3,
    label: "C4 Contact",
    startMs: 550,
    endMs: 600,
    keyTimeMs: 550,
    squashDeltaH: 0,
    squashDeltaW: 0,
    smearKind: "none",
    hasWrapTailOverlay: false,
    hasImpactFlashWindow: false,
  },
  {
    id: "C5",
    index: 4,
    label: "C5 Wrap Follow",
    startMs: 600,
    endMs: 1150,
    keyTimeMs: 750,
    squashDeltaH: 0,
    squashDeltaW: 0,
    smearKind: "none",
    hasWrapTailOverlay: true,
    hasImpactFlashWindow: false,
  },
  {
    id: "C6",
    index: 5,
    label: "C6 Point Celebrate",
    startMs: 1150,
    endMs: LAB_DURATION_MS + 1,
    keyTimeMs: 1300,
    squashDeltaH: 0,
    squashDeltaW: 0,
    smearKind: "none",
    hasWrapTailOverlay: false,
    hasImpactFlashWindow: false,
  },
] as const;

export const BICYCLE_OPTION_A_FRAMES: readonly OptionAFrameSpec[] = [
  {
    id: "K1",
    index: 0,
    label: "K1 Crouch Load",
    startMs: 0,
    endMs: 560,
    keyTimeMs: 450,
    squashDeltaH: -4,
    squashDeltaW: 2,
    smearKind: "none",
    hasWrapTailOverlay: false,
    hasImpactFlashWindow: false,
  },
  {
    id: "K2",
    index: 1,
    label: "K2 Scissor SMEAR",
    startMs: 560,
    endMs: 800,
    keyTimeMs: 720,
    squashDeltaH: 0,
    squashDeltaW: 0,
    smearKind: "bicycle_scissor",
    hasWrapTailOverlay: false,
    hasImpactFlashWindow: false,
  },
  {
    id: "K3",
    index: 2,
    label: "K3 Overhead Contact",
    startMs: 800,
    endMs: 1133,
    keyTimeMs: 800,
    squashDeltaH: 0,
    squashDeltaW: 0,
    smearKind: "none",
    hasWrapTailOverlay: false,
    hasImpactFlashWindow: true,
  },
  {
    id: "K4",
    index: 3,
    label: "K4 Landed Arms Up",
    startMs: 1133,
    endMs: LAB_DURATION_MS + 1,
    keyTimeMs: 1700,
    squashDeltaH: 0,
    squashDeltaW: 0,
    smearKind: "none",
    hasWrapTailOverlay: false,
    hasImpactFlashWindow: false,
  },
] as const;

export function getOptionAFramesForAction(
  action: LabActionId
): readonly OptionAFrameSpec[] {
  return action === "curler" ? CURLER_OPTION_A_FRAMES : BICYCLE_OPTION_A_FRAMES;
}

/**
 * Pure frame selector covering all 6 Curler (`C1..C6`) and 4 Bicycle (`K1..K4`) frames.
 */
export function selectOptionAFrameSpec(
  action: LabActionId,
  tMs: number
): OptionAFrameSpec {
  const frames = getOptionAFramesForAction(action);
  const clamped = Math.max(0, Math.min(LAB_DURATION_MS, tMs));
  for (const frame of frames) {
    if (clamped >= frame.startMs && clamped < frame.endMs) {
      return frame;
    }
  }
  return frames[frames.length - 1]!;
}

/**
 * Exact Shared Lift Rule: `round(51.948 * (pelvisY_B(t) - pelvisY_B(frameKeyTime)))`
 * so Option A and Option B share identical vertical flight/landing curves!
 */
export function computeOptionASharedLiftPx(
  action: LabActionId,
  skin: LabSkinId,
  effectivePoseTimeMs: number,
  frameKeyTimeMs: number,
  reducedMotion: boolean
): number {
  const poseNow = evaluatePoseAtTime(action, effectivePoseTimeMs, skin, reducedMotion);
  const poseKey = evaluatePoseAtTime(action, frameKeyTimeMs, skin, reducedMotion);
  return Math.round(
    OPTION_A_SHARED_LIFT_PX_PER_M * (poseNow.pelvisDy - poseKey.pelvisDy)
  );
}

// ============================================================================
// Baked 2D Pixel-Art Sprite Sheet Engine (External PNG first, Baked Fallback)
// ============================================================================

const OUTLINE_HEX = "#0E1528";
const OUTLINE_RGB = hexToRgb(OUTLINE_HEX);

export interface BakedOptionAFrame {
  readonly spec: OptionAFrameSpec;
  readonly canvas: HTMLCanvasElement;
  readonly flashCanvas: HTMLCanvasElement | null;
  readonly wrapTailCanvas: HTMLCanvasElement | null;
  readonly keyAnchorScreenX: number;
  readonly keyAnchorScreenY: number;
  readonly keyScale: number;
  readonly pixelHeight: number;
  readonly baseFeetRowPx: number;
}

export interface OptionASpriteSheetSet {
  readonly action: LabActionId;
  readonly skin: LabSkinId;
  readonly usingExternalSpriteSheet: boolean;
  readonly frames: Readonly<Record<OptionAFrameId, BakedOptionAFrame>>;
}

function measureOpaqueBounds(buf: PixelBuffer): {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  hasPixels: boolean;
} {
  let minX = buf.width;
  let maxX = -1;
  let minY = buf.height;
  let maxY = -1;
  for (let y = 0; y < buf.height; y += 1) {
    for (let x = 0; x < buf.width; x += 1) {
      const a = buf.data[(y * buf.width + x) * 4 + 3] ?? 0;
      if (a > 127) {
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

function isOutlineColor(r: number, g: number, b: number): boolean {
  return (
    Math.abs(r - OUTLINE_RGB.r) <= 4 &&
    Math.abs(g - OUTLINE_RGB.g) <= 4 &&
    Math.abs(b - OUTLINE_RGB.b) <= 4
  );
}

/**
 * Strips any frayed outer outline pixels and re-applies a clean, uniform 1px
 * 4-neighbor `#0E1528` outline so every pixel stays crisp with zero edge crawl.
 */
function cleanAndReapplyOutline(buf: PixelBuffer): void {
  const w = buf.width;
  const h = buf.height;
  const data = buf.data;

  // Step 1: Remove exterior `#0E1528` pixels touching transparency so squash/smear won't double outlines
  const toClear: number[] = [];
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const idx = (y * w + x) * 4;
      if ((data[idx + 3] ?? 0) < 128) continue;
      if (!isOutlineColor(data[idx]!, data[idx + 1]!, data[idx + 2]!)) continue;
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
  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      const idx = (y * w + x) * 4;
      if ((data[idx + 3] ?? 0) >= 128) continue;
      const hasNeighbor =
        (data[(y * w + (x - 1)) * 4 + 3] ?? 0) >= 128 ||
        (data[(y * w + (x + 1)) * 4 + 3] ?? 0) >= 128 ||
        (data[((y - 1) * w + x) * 4 + 3] ?? 0) >= 128 ||
        (data[((y + 1) * w + x) * 4 + 3] ?? 0) >= 128;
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
function applyPixelSquashAnchored(
  src: PixelBuffer,
  deltaW: number,
  deltaH: number
): PixelBuffer {
  if (deltaW === 0 && deltaH === 0) {
    return src;
  }
  const bounds = measureOpaqueBounds(src);
  if (!bounds.hasPixels) {
    return src;
  }

  const srcW = bounds.maxX - bounds.minX + 1;
  const srcH = bounds.maxY - bounds.minY + 1;
  const dstW = Math.max(8, srcW + deltaW);
  const dstH = Math.max(8, srcH + deltaH);

  const cx = (bounds.minX + bounds.maxX) * 0.5;
  const dstMinX = Math.round(cx - dstW * 0.5);
  const dstMinY = bounds.maxY - dstH + 1; // feet stay locked to bounds.maxY!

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
 * Composites a Bayer-dithered motion ghost underneath the main 2D keyframe for anime smear craft.
 */
function compositeGhostBehind(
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
      // Only paint behind main pose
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

/**
 * Draws a crisp hand-crafted 2D pixel-art curved anime crescent smear arc around a pivot.
 */
function drawPixelSmearCrescent(
  buf: PixelBuffer,
  cx: number,
  cy: number,
  radius: number,
  startDeg: number,
  endDeg: number,
  maxThicknessPx: number
): void {
  const steps = 44;
  for (let i = 0; i <= steps; i += 1) {
    const u = i / steps; // 0 = tail, 1 = leading white-gold edge
    const ang = ((startDeg + (endDeg - startDeg) * u) * Math.PI) / 180;
    const thickness = Math.max(1, Math.round(Math.sin(u * Math.PI) * maxThicknessPx));
    const px = cx + Math.cos(ang) * radius;
    const py = cy + Math.sin(ang) * radius;

    const hex =
      u > 0.72 ? "#FAFAE0" : u > 0.42 ? "#ECA82C" : "#E84C3D";

    for (let t = -thickness; t <= thickness; t += 1) {
      const rx = Math.round(px + Math.cos(ang) * t * 0.7);
      const ry = Math.round(py + Math.sin(ang) * t * 0.7);
      // Bayer taper near tail so crescent feathers crisply in 64-bit style
      if (u < 0.28 && BAYER_4X4[Math.abs(ry) % 4]![Math.abs(rx) % 4]! >= 10) {
        continue;
      }
      buf.setPixel(rx, ry, hex);
    }
  }
}

/**
 * Generates a high-contrast 2-tone anime impact flash version of a baked 2D frame (`K3` 900..933ms).
 */
function buildImpactFlashCanvas(src: PixelBuffer): HTMLCanvasElement {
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
  return out.toCanvas();
}

/**
 * Builds the `smear_tail_curler` pixel-art wrap ribbon overlay for `C5`.
 */
function buildCurlerWrapTailCanvas(bootX: number, bootY: number): HTMLCanvasElement {
  const buf = new PixelBuffer(LAB_LOGICAL_WIDTH, LAB_LOGICAL_HEIGHT);
  drawPixelSmearCrescent(buf, bootX - 8, bootY + 4, 24, 15, 138, 4);
  drawPixelSmearCrescent(buf, bootX - 10, bootY + 2, 18, 25, 125, 2);
  cleanAndReapplyOutline(buf);
  return buf.toCanvas();
}

function renderRigBufferAtTime(
  engine: OptionBThreeRigEngine,
  action: LabActionId,
  skin: LabSkinId,
  timeMs: number
): {
  readonly buf: PixelBuffer;
  readonly bootX: number;
  readonly bootY: number;
  readonly anchorX: number;
  readonly anchorY: number;
  readonly scale: number;
} {
  const sample = evaluateLabSample({
    action,
    skin,
    timeMs,
    durationMs: LAB_DURATION_MS,
    playing: false,
    loop: false,
    speed: 1,
    cadence: "smooth_60",
    dollyCamera: false,
    reducedMotion: false,
    blinkOverlay: false,
  });

  const metrics = engine.renderSample(sample, {
    includeSmear: false,
    includeImpactFlash: false,
  });
  const rgba = engine.readRenderedRgbaTopDown();
  const buf = new PixelBuffer(LAB_LOGICAL_WIDTH, LAB_LOGICAL_HEIGHT, rgba);
  const proj = projectPitch(
    { xM: sample.groundPos.xM, yM: 0, zM: sample.groundPos.zM },
    sample.camera
  );

  return {
    buf,
    bootX: metrics.bootScreenX,
    bootY: metrics.bootScreenY,
    anchorX: proj.screenX,
    anchorY: proj.screenY,
    scale: proj.scale,
  };
}

async function tryLoadExternalSpriteSheet(
  action: LabActionId,
  skin: LabSkinId
): Promise<HTMLImageElement | null> {
  if (typeof window === "undefined" || typeof Image === "undefined") {
    return null;
  }
  const url = `/art/lab/option-a-${action}-${skin}.png`;
  return new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img.naturalWidth > 0 ? img : null);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function sliceExternalSpriteSheet(
  img: HTMLImageElement,
  action: LabActionId,
  skin: LabSkinId
): OptionASpriteSheetSet {
  const specs = getOptionAFramesForAction(action);
  const cellW = Math.floor(img.naturalWidth / specs.length);
  const cellH = img.naturalHeight;
  const frames = {} as Record<OptionAFrameId, BakedOptionAFrame>;

  for (const spec of specs) {
    const cam = evaluateCameraAtTime(action, spec.keyTimeMs, false, false);
    const ground = evaluateGroundPosAtTime(action, spec.keyTimeMs);
    const proj = projectPitch({ xM: ground.xM, yM: 0, zM: ground.zM }, cam);

    const canvas = document.createElement("canvas");
    canvas.width = LAB_LOGICAL_WIDTH;
    canvas.height = LAB_LOGICAL_HEIGHT;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.imageSmoothingEnabled = false;
      const drawX = Math.round(proj.screenX - cellW * 0.5);
      const drawY = Math.round(proj.screenY - cellH + 4);
      ctx.drawImage(
        img,
        spec.index * cellW,
        0,
        cellW,
        cellH,
        drawX,
        drawY,
        cellW,
        cellH
      );
    }

    const imageData = ctx?.getImageData(0, 0, LAB_LOGICAL_WIDTH, LAB_LOGICAL_HEIGHT);
    const buf = new PixelBuffer(
      LAB_LOGICAL_WIDTH,
      LAB_LOGICAL_HEIGHT,
      imageData?.data
    );
    const bounds = measureOpaqueBounds(buf);

    frames[spec.id] = {
      spec,
      canvas,
      flashCanvas: spec.hasImpactFlashWindow ? buildImpactFlashCanvas(buf) : null,
      wrapTailCanvas: spec.hasWrapTailOverlay
        ? buildCurlerWrapTailCanvas(proj.screenX + 14, proj.screenY - 22)
        : null,
      keyAnchorScreenX: proj.screenX,
      keyAnchorScreenY: proj.screenY,
      keyScale: proj.scale,
      pixelHeight: bounds.hasPixels ? bounds.maxY - bounds.minY + 1 : 96,
      baseFeetRowPx: bounds.hasPixels ? bounds.maxY : proj.screenY,
    };
  }

  return {
    action,
    skin,
    usingExternalSpriteSheet: true,
    frames,
  };
}

function bakeOptionASpriteSheetFromRig(
  engine: OptionBThreeRigEngine,
  action: LabActionId,
  skin: LabSkinId
): OptionASpriteSheetSet {
  const specs = getOptionAFramesForAction(action);
  const frames = {} as Record<OptionAFrameId, BakedOptionAFrame>;

  for (const spec of specs) {
    const main = renderRigBufferAtTime(engine, action, skin, spec.keyTimeMs);
    let working = main.buf;

    // 1. Authentic 2D pixel squash & stretch on anticipation frames (C2, K1)
    if (spec.squashDeltaW !== 0 || spec.squashDeltaH !== 0) {
      working = applyPixelSquashAnchored(working, spec.squashDeltaW, spec.squashDeltaH);
    }

    // 2. Hand-drawn 2D multi-ghost anime smear fan on C3 & K2
    if (spec.smearKind === "curler_downswing") {
      const ghostNear = renderRigBufferAtTime(
        engine,
        action,
        skin,
        Math.max(0, spec.keyTimeMs - 26)
      );
      const ghostFar = renderRigBufferAtTime(
        engine,
        action,
        skin,
        Math.max(0, spec.keyTimeMs - 56)
      );
      compositeGhostBehind(working, ghostNear.buf, "#ECA82C", 11);
      compositeGhostBehind(working, ghostFar.buf, "#CF7842", 7);
      // Curved sweeping anime crescent + white-gold speed arc around kicking boot
      drawPixelSmearCrescent(working, main.bootX - 4, main.bootY - 4, 22, -40, 125, 4);
      drawPixelSmearCrescent(working, main.bootX - 2, main.bootY - 6, 16, -25, 110, 2);
    } else if (spec.smearKind === "bicycle_scissor") {
      const ghostNear = renderRigBufferAtTime(
        engine,
        action,
        skin,
        Math.max(0, spec.keyTimeMs - 34)
      );
      const ghostFar = renderRigBufferAtTime(
        engine,
        action,
        skin,
        Math.max(0, spec.keyTimeMs - 68)
      );
      compositeGhostBehind(working, ghostNear.buf, "#ECA82C", 11);
      compositeGhostBehind(working, ghostFar.buf, "#E84C3D", 7);
      // Crossing 2D overhead scissor smear arcs!
      const centerX = main.anchorX;
      const centerY = main.anchorY - 64;
      drawPixelSmearCrescent(working, centerX, centerY, 34, -150, -15, 4);
      drawPixelSmearCrescent(working, centerX + 4, centerY + 6, 26, 20, 155, 3);
    }

    // 3. Re-apply crisp 1px #0E1528 exterior outline (zero 3D crawl!)
    cleanAndReapplyOutline(working);

    const bounds = measureOpaqueBounds(working);
    const canvas = working.toCanvas();

    frames[spec.id] = {
      spec,
      canvas,
      flashCanvas: spec.hasImpactFlashWindow ? buildImpactFlashCanvas(working) : null,
      wrapTailCanvas: spec.hasWrapTailOverlay
        ? buildCurlerWrapTailCanvas(main.bootX, main.bootY)
        : null,
      keyAnchorScreenX: main.anchorX,
      keyAnchorScreenY: main.anchorY,
      keyScale: main.scale,
      pixelHeight: bounds.hasPixels ? bounds.maxY - bounds.minY + 1 : 96,
      baseFeetRowPx: bounds.hasPixels ? bounds.maxY : main.anchorY,
    };
  }

  return {
    action,
    skin,
    usingExternalSpriteSheet: false,
    frames,
  };
}

// Module-level cache keyed by `${action}:${skin}` so Option A bakes only ONCE per combo
const spriteSheetCache = new Map<string, Promise<OptionASpriteSheetSet>>();

export function getOrBuildOptionASpriteSheet(
  action: LabActionId,
  skin: LabSkinId,
  engine: OptionBThreeRigEngine
): Promise<OptionASpriteSheetSet> {
  const key = `${action}:${skin}`;
  const existing = spriteSheetCache.get(key);
  if (existing) {
    return existing;
  }

  const promise = (async () => {
    const externalImg = await tryLoadExternalSpriteSheet(action, skin);
    if (externalImg) {
      return sliceExternalSpriteSheet(externalImg, action, skin);
    }
    return bakeOptionASpriteSheetFromRig(engine, action, skin);
  })();

  spriteSheetCache.set(key, promise);
  return promise;
}

export interface OptionADrawResult {
  readonly frameLabel: string;
  readonly usingExternalSpriteSheet: boolean;
  readonly strikerPixelHeight: number;
  readonly feetRowPx: number;
}

/**
 * Draws the active Option A 2D keyframe sprite onto the 640x360 Matchday stage canvas
 * with the exact Shared Lift Rule and projected horizontal alignment.
 */
export function drawOptionAFrameToContext(
  ctx: CanvasRenderingContext2D,
  sheet: OptionASpriteSheetSet,
  sample: LabChoreographySample
): OptionADrawResult {
  const spec = selectOptionAFrameSpec(sample.action, sample.effectivePoseTimeMs);
  const frame = sheet.frames[spec.id];

  const projNow = projectPitch(
    { xM: sample.groundPos.xM, yM: 0, zM: sample.groundPos.zM },
    sample.camera
  );

  const dxPx = Math.round(projNow.screenX - frame.keyAnchorScreenX);
  const liftPx = computeOptionASharedLiftPx(
    sample.action,
    sample.skin,
    sample.effectivePoseTimeMs,
    spec.keyTimeMs,
    sample.camera.reducedMotion
  );
  // Anchor ground shift (e.g. if camera dollies) + exact Shared Lift Rule upward (-liftPx)
  const groundDyPx = Math.round(projNow.screenY - frame.keyAnchorScreenY);
  const dyPx = groundDyPx - liftPx;

  const scaleRatio =
    frame.keyScale > 0.01 ? projNow.scale / frame.keyScale : 1;
  const useImpactFlash =
    spec.hasImpactFlashWindow &&
    sample.pose.impactFlashActive &&
    frame.flashCanvas !== null;
  const sourceCanvas = useImpactFlash ? frame.flashCanvas! : frame.canvas;

  const showWrapTail =
    spec.hasWrapTailOverlay &&
    frame.wrapTailCanvas !== null &&
    !sample.camera.reducedMotion &&
    sample.timeMs >= 600 &&
    sample.timeMs <= 780;

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  if (Math.abs(scaleRatio - 1) > 0.04) {
    // When camera dollies in/out (e.g. Bicycle dolly 37.3 -> 18.0), scale cleanly around ground anchor
    ctx.translate(projNow.screenX, projNow.screenY - liftPx);
    ctx.scale(scaleRatio, scaleRatio);
    ctx.translate(-frame.keyAnchorScreenX, -frame.keyAnchorScreenY);
    if (showWrapTail) {
      ctx.drawImage(frame.wrapTailCanvas!, 0, 0);
    }
    ctx.drawImage(sourceCanvas, 0, 0);
  } else {
    if (showWrapTail) {
      ctx.drawImage(frame.wrapTailCanvas!, dxPx, dyPx);
    }
    ctx.drawImage(sourceCanvas, dxPx, dyPx);
  }

  ctx.restore();

  const measuredHeight = Math.max(1, Math.round(frame.pixelHeight * scaleRatio));
  const measuredFeetRow = Math.round(
    projNow.screenY - liftPx + (frame.baseFeetRowPx - frame.keyAnchorScreenY) * scaleRatio
  );

  return {
    frameLabel: useImpactFlash ? `${spec.label} [FLASH]` : spec.label,
    usingExternalSpriteSheet: sheet.usingExternalSpriteSheet,
    strikerPixelHeight: measuredHeight,
    feetRowPx: measuredFeetRow,
  };
}

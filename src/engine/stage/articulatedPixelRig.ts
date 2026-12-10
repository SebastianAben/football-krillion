export type ArticulatedRigKind = "striker" | "bear" | "keeper";

export type ArticulatedPartName =
  | "head"
  | "torso"
  | "leftArm"
  | "rightArm"
  | "leftLeg"
  | "rightLeg";

export type PoseSupportMode = "left" | "right" | "both" | "air" | "body";

export interface RgbaPixelBuffer {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
}

export interface Pivot2D {
  readonly x: number;
  readonly y: number;
}

export interface PixelBBox {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

export interface BlitBoundsStats {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  bottomMinX: number;
  bottomMaxX: number;
  hasPixels: boolean;
  /** Optional sub-region (e.g., boot rows) bounds tracked during shin blit. */
  bootMinYThreshold?: number;
  bootMinX: number;
  bootMinY: number;
  bootMaxX: number;
  bootMaxY: number;
  hasBootPixels: boolean;
}

export interface ComposedPoseMeta {
  readonly groundDy: number;
  readonly support: PoseSupportMode;
  readonly airOffsetPx: number;
  /** Shadow centre x relative to anchorX: support boot(s)' bottom-row centre; pelvis x when airborne. */
  readonly groundContactDx: number;
  /** Kicking-boot bbox centre relative to (anchorX, anchorY), or null. */
  readonly kickBoot: { readonly dx: number; readonly dy: number } | null;
  /** Left-boot bbox centre relative to (anchorX, anchorY), or null. */
  readonly leftBoot: { readonly dx: number; readonly dy: number } | null;
  /** Head bbox in final output canvas (after shift & flip), or null. */
  readonly headBBox: PixelBBox | null;
  /** Pelvis/torso center Y in final output canvas (after shift). */
  readonly pelvisCenterY: number;
  /** Overall opaque bounding box in final output canvas (after shift & flip). */
  readonly bbox: PixelBBox;
  /** Left and right forearm tip positions in final output canvas (after shift & flip). */
  readonly leftForearmTip: Pivot2D | null;
  readonly rightForearmTip: Pivot2D | null;
}

export interface ArticulatedPartMask {
  readonly name: ArticulatedPartName;
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
  readonly hasPixels: boolean;
}

export interface ArticulatedPartSegments {
  readonly kind: ArticulatedRigKind;
  readonly width: number;
  readonly height: number;
  readonly waistPivot: Pivot2D;
  readonly bodyPivot: Pivot2D;
  readonly headPivot: Pivot2D;
  readonly leftShoulderPivot: Pivot2D;
  readonly rightShoulderPivot: Pivot2D;
  readonly leftElbowPivot: Pivot2D;
  readonly rightElbowPivot: Pivot2D;
  readonly leftHipPivot: Pivot2D;
  readonly rightHipPivot: Pivot2D;
  readonly leftKneePivot: Pivot2D;
  readonly rightKneePivot: Pivot2D;
  readonly backNumberAnchor: Pivot2D;
  readonly feetY: number;
  /** Detected or fallback shorts split and hem rows (source coords). */
  readonly crotchY: number;
  readonly hemYLeft: number;
  readonly hemYRight: number;
  readonly shortsPalette: ReadonlySet<string>;
  /** Perspective rise coefficients K(joint) for pitch foreshortening (§2.2.2). */
  readonly kThigh: number;
  readonly kShin: number;
  readonly kUpperArm: number;
  readonly kForearm: number;
  /** Source Y threshold marking the boot region of the shins. */
  readonly bootMinY: number;
  readonly parts: Readonly<Record<ArticulatedPartName, ArticulatedPartMask>>;
  readonly subParts: {
    readonly leftUpperArm: ArticulatedPartMask;
    readonly leftForearm: ArticulatedPartMask;
    readonly rightUpperArm: ArticulatedPartMask;
    readonly rightForearm: ArticulatedPartMask;
    readonly leftThigh: ArticulatedPartMask;
    readonly leftShin: ArticulatedPartMask;
    readonly rightThigh: ArticulatedPartMask;
    readonly rightShin: ArticulatedPartMask;
  };
}

export interface ArticulatedPoseSpec {
  /** Whole-body clockwise rotation in degrees (screen space: +x right, +y down). */
  readonly bodyAngleDeg?: number;
  readonly bodyOffsetX?: number;
  readonly bodyOffsetY?: number;
  /** Torso lean around waist pivot in degrees. */
  readonly torsoLeanDeg?: number;
  readonly torsoOffsetX?: number;
  readonly torsoOffsetY?: number;
  /** Head tilt around neck pivot in degrees. */
  readonly headTiltDeg?: number;
  readonly headOffsetX?: number;
  readonly headOffsetY?: number;
  /** Left arm rotation around shoulder pivot (+deg swings outward-left / overhead). */
  readonly leftArmDeg?: number;
  /** Optional left forearm bend around elbow pivot. */
  readonly leftForearmDeg?: number;
  readonly leftArmOffsetX?: number;
  readonly leftArmOffsetY?: number;
  /** Right arm rotation around shoulder pivot (-deg swings outward-right / overhead). */
  readonly rightArmDeg?: number;
  /** Optional right forearm bend around elbow pivot. */
  readonly rightForearmDeg?: number;
  readonly rightArmOffsetX?: number;
  readonly rightArmOffsetY?: number;
  /** Left leg rotation around hip pivot (+deg swings left/outward, -deg crosses inward). */
  readonly leftLegDeg?: number;
  /** Optional left shin bend around knee pivot. */
  readonly leftKneeDeg?: number;
  readonly leftLegOffsetX?: number;
  readonly leftLegOffsetY?: number;
  /** Right leg rotation around hip pivot (-deg swings right/outward, +deg crosses inward). */
  readonly rightLegDeg?: number;
  /** Optional right shin bend around knee pivot. */
  readonly rightKneeDeg?: number;
  readonly rightLegOffsetX?: number;
  readonly rightLegOffsetY?: number;
  /** Sagittal pitch of a segment from straight-down, degrees (+ toward goal, - toward camera). */
  readonly leftThighPitchDeg?: number;
  readonly leftShinPitchDeg?: number;
  readonly rightThighPitchDeg?: number;
  readonly rightShinPitchDeg?: number;
  readonly leftUpperArmPitchDeg?: number;
  readonly leftForearmPitchDeg?: number;
  readonly rightUpperArmPitchDeg?: number;
  readonly rightForearmPitchDeg?: number;
  /** Grounding contract (§2.3). */
  readonly support?: PoseSupportMode;
  readonly airOffsetPx?: number;
  /** Horizontally mirrors the pose before stamping any unflipped back number. */
  readonly flipX?: boolean;
  /** Custom back-to-front paint order of the 6 anatomical parts (manual override, e.g., keeper). */
  readonly zOrder?: readonly ArticulatedPartName[];
  /** Rabona override: right leg paints before left leg (behind plant leg), both before torso. */
  readonly rabonaBehind?: boolean;
  /** Whether to omit the back number (e.g. |bodyAngle| >= 45° rolled poses). */
  readonly hideBackNumber?: boolean;
  /** Category flag for angle-limit assertion exemptions (celebrate, dejected, acrobatic, header). */
  readonly angleLimitCategory?: "normal" | "celebrate" | "dejected" | "acrobatic" | "header";
}

export interface ComposePoseOptions {
  /** Optional custom output buffer width (defaults to source width). */
  readonly outWidth?: number;
  /** Optional custom output buffer height (defaults to source height). */
  readonly outHeight?: number;
  /** Optional X shift placing source coordinates into output canvas. */
  readonly canvasOffsetX?: number;
  /** Optional Y shift placing source coordinates into output canvas. */
  readonly canvasOffsetY?: number;
  /** Optional callback to stamp crisp unflipped back digits at rotated torso center. */
  readonly stampBackNumber?: (
    out: RgbaPixelBuffer,
    centerX: number,
    centerY: number
  ) => void;
  /** Fill 4-connected 1px transparent interior pinholes using exact neighbor palette color. */
  readonly fillInteriorPinholes?: boolean;
  /** Enable auto-grounding to anchorY - 1 - airOffsetPx (default true). */
  readonly autoGround?: boolean;
  /** Enforce dev-mode bake-time grounding clamp error (|groundDy| > 8 for non-body support). */
  readonly strictGrounding?: boolean;
}

/** Padded pose canvas constants (§2.2.4) so 0 of 86 frames clip at canvas edges. */
export const PADDED_STRIKER_CANVAS = {
  width: 144,
  height: 176,
  offsetX: 24,
  offsetY: 40,
  anchorX: 72,
  anchorY: 164,
} as const;

export const PADDED_BEAR_CANVAS = {
  width: 160,
  height: 176,
  offsetX: 24,
  offsetY: 40,
  anchorX: 80,
  anchorY: 164,
} as const;

export const PADDED_KEEPER_CANVAS = {
  width: 144,
  height: 124,
  offsetX: 24,
  offsetY: 20,
  anchorX: 71,
  anchorY: 112,
} as const;

const RIG_CAMERA_HEIGHT_M = 2.9;
const RIG_STRIKER_CAM_GAP_M = 7.7;
const RIG_STRIKER_PX_PER_M = 400 / RIG_STRIKER_CAM_GAP_M;

interface RigAnatomyProfile {
  readonly refW: number;
  readonly refH: number;
  readonly feetY: number;
  readonly centerX: number;
  readonly waistPivot: Pivot2D;
  readonly bodyPivot: Pivot2D;
  readonly headPivot: Pivot2D;
  readonly headMaxY: number;
  readonly torsoMinY: number;
  readonly torsoMaxY: number;
  readonly fallbackCrotchY: number;
  readonly fallbackHemY: number;
  readonly leftShoulderPivot: Pivot2D;
  readonly rightShoulderPivot: Pivot2D;
  readonly leftElbowPivot: Pivot2D;
  readonly rightElbowPivot: Pivot2D;
  readonly armMinY: number;
  readonly armMaxY: number;
  readonly armpitY: number;
  readonly armLeftCutAtArmpit: number;
  readonly armRightCutAtArmpit: number;
  readonly armCutSlope: number;
  readonly shoulderCapRadius: number;
  readonly leftHipPivot: Pivot2D;
  readonly rightHipPivot: Pivot2D;
  readonly leftKneePivot: Pivot2D;
  readonly rightKneePivot: Pivot2D;
  readonly legMinY: number;
  readonly hipOverlapPx: number;
  readonly bootMinY: number;
  readonly backNumberAnchor: Pivot2D;
}

const RIG_PROFILES: Readonly<Record<ArticulatedRigKind, RigAnatomyProfile>> = {
  striker: {
    refW: 96,
    refH: 128,
    feetY: 124,
    centerX: 48,
    waistPivot: { x: 48, y: 66 },
    bodyPivot: { x: 48, y: 68 },
    headPivot: { x: 48, y: 28 },
    headMaxY: 30,
    torsoMinY: 28,
    torsoMaxY: 86,
    fallbackCrotchY: 78,
    fallbackHemY: 86,
    leftShoulderPivot: { x: 34, y: 36 },
    rightShoulderPivot: { x: 61, y: 36 },
    leftElbowPivot: { x: 26, y: 54 },
    rightElbowPivot: { x: 69, y: 54 },
    armMinY: 31,
    armMaxY: 78,
    armpitY: 46,
    armLeftCutAtArmpit: 34,
    armRightCutAtArmpit: 61,
    armCutSlope: 0.25,
    shoulderCapRadius: 3.5,
    leftHipPivot: { x: 37, y: 78 },
    rightHipPivot: { x: 58, y: 78 },
    leftKneePivot: { x: 31, y: 98 },
    rightKneePivot: { x: 64, y: 98 },
    legMinY: 84,
    hipOverlapPx: 2,
    bootMinY: 115,
    backNumberAnchor: { x: 48, y: 46 },
  },
  bear: {
    refW: 112,
    refH: 128,
    feetY: 124,
    centerX: 56,
    waistPivot: { x: 56, y: 70 },
    bodyPivot: { x: 56, y: 72 },
    headPivot: { x: 56, y: 27 },
    headMaxY: 29,
    torsoMinY: 27,
    torsoMaxY: 93,
    fallbackCrotchY: 85,
    fallbackHemY: 92,
    leftShoulderPivot: { x: 36, y: 38 },
    rightShoulderPivot: { x: 75, y: 38 },
    leftElbowPivot: { x: 28, y: 58 },
    rightElbowPivot: { x: 83, y: 58 },
    armMinY: 31,
    armMaxY: 82,
    armpitY: 53,
    armLeftCutAtArmpit: 36,
    armRightCutAtArmpit: 75,
    armCutSlope: 0.12,
    shoulderCapRadius: 3.5,
    leftHipPivot: { x: 44, y: 86 },
    rightHipPivot: { x: 68, y: 86 },
    leftKneePivot: { x: 40, y: 102 },
    rightKneePivot: { x: 72, y: 102 },
    legMinY: 90,
    hipOverlapPx: 2,
    bootMinY: 115,
    backNumberAnchor: { x: 56, y: 45 },
  },
  keeper: {
    refW: 96,
    refH: 96,
    feetY: 92,
    centerX: 47,
    waistPivot: { x: 47, y: 50 },
    bodyPivot: { x: 47, y: 52 },
    headPivot: { x: 47, y: 24 },
    headMaxY: 25,
    torsoMinY: 24,
    torsoMaxY: 59,
    fallbackCrotchY: 59,
    fallbackHemY: 60,
    leftShoulderPivot: { x: 34, y: 30 },
    rightShoulderPivot: { x: 60, y: 30 },
    leftElbowPivot: { x: 26, y: 42 },
    rightElbowPivot: { x: 68, y: 42 },
    armMinY: 25,
    armMaxY: 58,
    armpitY: 35,
    armLeftCutAtArmpit: 35,
    armRightCutAtArmpit: 59,
    armCutSlope: 0.45,
    shoulderCapRadius: 4,
    leftHipPivot: { x: 35, y: 60 },
    rightHipPivot: { x: 59, y: 60 },
    leftKneePivot: { x: 29, y: 74 },
    rightKneePivot: { x: 65, y: 74 },
    legMinY: 60,
    hipOverlapPx: 3,
    bootMinY: 85,
    backNumberAnchor: { x: 47, y: 38 },
  },
};

export const DEFAULT_Z_ORDER: readonly ArticulatedPartName[] = [
  "leftLeg",
  "rightLeg",
  "leftArm",
  "rightArm",
  "torso",
  "head",
] as const;

const DEG_TO_RAD = Math.PI / 180;

function degToRad(deg: number): number {
  return deg * DEG_TO_RAD;
}

/**
 * Computes signed vertical foreshortening scale for a limb pitched in depth (§2.2.2).
 * Never upscales (|s| <= 1, zero mixels) and never collapses below 0.2 (no 0-px slivers).
 */
export function pitchScaleY(pitchDeg: number, k: number): number {
  const p = degToRad(pitchDeg);
  let s = Math.cos(p) - k * Math.sin(p);
  s = Math.max(-1, Math.min(1, s));
  if (Math.abs(s) < 0.2) {
    s = s < 0 ? -0.2 : 0.2;
  }
  return s;
}

function createEmptyStats(bootMinYThreshold?: number): BlitBoundsStats {
  return {
    minX: Number.POSITIVE_INFINITY,
    minY: Number.POSITIVE_INFINITY,
    maxX: Number.NEGATIVE_INFINITY,
    maxY: Number.NEGATIVE_INFINITY,
    bottomMinX: Number.POSITIVE_INFINITY,
    bottomMaxX: Number.NEGATIVE_INFINITY,
    hasPixels: false,
    bootMinYThreshold,
    bootMinX: Number.POSITIVE_INFINITY,
    bootMinY: Number.POSITIVE_INFINITY,
    bootMaxX: Number.NEGATIVE_INFINITY,
    bootMaxY: Number.NEGATIVE_INFINITY,
    hasBootPixels: false,
  };
}

function recordStatPixel(
  stats: BlitBoundsStats | undefined,
  dx: number,
  dy: number,
  sy: number
): void {
  if (!stats) {
    return;
  }
  stats.hasPixels = true;
  if (dx < stats.minX) stats.minX = dx;
  if (dx > stats.maxX) stats.maxX = dx;
  if (dy < stats.minY) stats.minY = dy;
  if (dy > stats.maxY) {
    stats.maxY = dy;
    stats.bottomMinX = dx;
    stats.bottomMaxX = dx;
  } else if (dy === stats.maxY) {
    if (dx < stats.bottomMinX) stats.bottomMinX = dx;
    if (dx > stats.bottomMaxX) stats.bottomMaxX = dx;
  }
  if (stats.bootMinYThreshold !== undefined && sy >= stats.bootMinYThreshold) {
    stats.hasBootPixels = true;
    if (dx < stats.bootMinX) stats.bootMinX = dx;
    if (dx > stats.bootMaxX) stats.bootMaxX = dx;
    if (dy < stats.bootMinY) stats.bootMinY = dy;
    if (dy > stats.bootMaxY) stats.bootMaxY = dy;
  }
}

function mergeStats(a: BlitBoundsStats, b: BlitBoundsStats): BlitBoundsStats {
  const out = createEmptyStats();
  for (const s of [a, b]) {
    if (!s.hasPixels) continue;
    out.hasPixels = true;
    if (s.minX < out.minX) out.minX = s.minX;
    if (s.maxX > out.maxX) out.maxX = s.maxX;
    if (s.minY < out.minY) out.minY = s.minY;
    if (s.maxY > out.maxY) {
      out.maxY = s.maxY;
      out.bottomMinX = s.bottomMinX;
      out.bottomMaxX = s.bottomMaxX;
    } else if (s.maxY === out.maxY) {
      if (s.bottomMinX < out.bottomMinX) out.bottomMinX = s.bottomMinX;
      if (s.bottomMaxX > out.bottomMaxX) out.bottomMaxX = s.bottomMaxX;
    }
    if (s.hasBootPixels) {
      out.hasBootPixels = true;
      if (s.bootMinX < out.bootMinX) out.bootMinX = s.bootMinX;
      if (s.bootMaxX > out.bootMaxX) out.bootMaxX = s.bootMaxX;
      if (s.bootMinY < out.bootMinY) out.bootMinY = s.bootMinY;
      if (s.bootMaxY > out.bootMaxY) out.bootMaxY = s.bootMaxY;
    }
  }
  return out;
}

function createMutablePart(
  name: ArticulatedPartName,
  width: number,
  height: number
): {
  readonly name: ArticulatedPartName;
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  hasPixels: boolean;
} {
  return {
    name,
    width,
    height,
    data: new Uint8ClampedArray(width * height * 4),
    minX: width,
    minY: height,
    maxX: -1,
    maxY: -1,
    hasPixels: false,
  };
}

function writePartPixel(
  part: ReturnType<typeof createMutablePart>,
  x: number,
  y: number,
  r: number,
  g: number,
  b: number
): void {
  const idx = (y * part.width + x) * 4;
  part.data[idx] = r;
  part.data[idx + 1] = g;
  part.data[idx + 2] = b;
  part.data[idx + 3] = 255;
  if (x < part.minX) part.minX = x;
  if (x > part.maxX) part.maxX = x;
  if (y < part.minY) part.minY = y;
  if (y > part.maxY) part.maxY = y;
  part.hasPixels = true;
}

function finalizePart(
  part: ReturnType<typeof createMutablePart>
): ArticulatedPartMask {
  return {
    name: part.name,
    width: part.width,
    height: part.height,
    data: part.data,
    minX: part.hasPixels ? part.minX : 0,
    minY: part.hasPixels ? part.minY : 0,
    maxX: part.hasPixels ? part.maxX : 0,
    maxY: part.hasPixels ? part.maxY : 0,
    hasPixels: part.hasPixels,
  };
}

function splitLimbPart(
  limb: ArticulatedPartMask,
  splitY: number,
  overlapPx: number
): {
  readonly upper: ArticulatedPartMask;
  readonly lower: ArticulatedPartMask;
} {
  const upper = createMutablePart(limb.name, limb.width, limb.height);
  const lower = createMutablePart(limb.name, limb.width, limb.height);
  if (!limb.hasPixels) {
    return { upper: finalizePart(upper), lower: finalizePart(lower) };
  }

  for (let y = limb.minY; y <= limb.maxY; y += 1) {
    for (let x = limb.minX; x <= limb.maxX; x += 1) {
      const idx = (y * limb.width + x) * 4;
      if ((limb.data[idx + 3] ?? 0) < 128) {
        continue;
      }
      const r = limb.data[idx]!;
      const g = limb.data[idx + 1]!;
      const b = limb.data[idx + 2]!;
      if (y <= splitY + overlapPx) {
        writePartPixel(upper, x, y, r, g, b);
      }
      if (y >= splitY - overlapPx) {
        writePartPixel(lower, x, y, r, g, b);
      }
    }
  }

  return { upper: finalizePart(upper), lower: finalizePart(lower) };
}

function scalePivot(p: Pivot2D, sx: number, sy: number): Pivot2D {
  return {
    x: Math.round(p.x * sx),
    y: Math.round(p.y * sy),
  };
}

function rgbKey(r: number, g: number, b: number): string {
  return `${r},${g},${b}`;
}

function detectShortsHem(
  src: RgbaPixelBuffer,
  kind: ArticulatedRigKind,
  waistY: number,
  centerX: number,
  leftHipX: number,
  rightHipX: number,
  leftArmCutX: (y: number) => number,
  rightArmCutX: (y: number) => number,
  fallbackCrotchY: number,
  fallbackHemY: number
): {
  readonly crotchY: number;
  readonly hemYLeft: number;
  readonly hemYRight: number;
  readonly shortsPalette: Set<string>;
} {
  const shortsPalette = new Set<string>();
  if (kind === "keeper") {
    return {
      crotchY: fallbackCrotchY,
      hemYLeft: fallbackHemY,
      hemYRight: fallbackHemY,
      shortsPalette,
    };
  }

  // 1. Find crotchY: first row >= waistY where opaque span inside hip band splits into 2 runs
  let crotchY = -1;
  const searchMinX = Math.max(0, leftHipX - 10);
  const searchMaxX = Math.min(src.width - 1, rightHipX + 10);
  for (let y = waistY; y < src.height - 10; y += 1) {
    let runs = 0;
    let inRun = false;
    const minX = Math.max(searchMinX, Math.ceil(leftArmCutX(y)) + 1);
    const maxX = Math.min(searchMaxX, Math.floor(rightArmCutX(y)) - 1);
    for (let x = minX; x <= maxX; x += 1) {
      const op = (src.data[(y * src.width + x) * 4 + 3] ?? 0) >= 128;
      if (op && !inRun) {
        runs += 1;
        inRun = true;
      } else if (!op) {
        inRun = false;
      }
    }
    const centerTransparent = (src.data[(y * src.width + centerX) * 4 + 3] ?? 0) < 128;
    if (runs >= 2 && centerTransparent) {
      crotchY = y;
      break;
    }
  }
  if (crotchY < 0 || crotchY > fallbackCrotchY + 8) {
    crotchY = fallbackCrotchY;
  }

  // 2. Sample shortsPalette strictly inside torso band (excluding hanging forearms) in [crotchY - 4, crotchY - 1]
  for (let y = Math.max(waistY, crotchY - 4); y <= crotchY - 1; y += 1) {
    const minX = Math.max(
      Math.max(0, leftHipX - 12),
      Math.ceil(leftArmCutX(y)) + 1
    );
    const maxX = Math.min(
      Math.min(src.width - 1, rightHipX + 12),
      Math.floor(rightArmCutX(y)) - 1
    );
    for (let x = minX; x <= maxX; x += 1) {
      const i = (y * src.width + x) * 4;
      if ((src.data[i + 3] ?? 0) < 128) continue;
      shortsPalette.add(rgbKey(src.data[i]!, src.data[i + 1]!, src.data[i + 2]!));
    }
  }

  // 3. Find hemY per leg: first row >= crotchY where < 50% of leg band's opaque pixels are in shortsPalette
  const findLegHem = (xStart: number, xEnd: number): number => {
    for (let y = crotchY; y < Math.min(src.height, crotchY + 18); y += 1) {
      let total = 0;
      let inShorts = 0;
      for (let x = xStart; x <= xEnd; x += 1) {
        const i = (y * src.width + x) * 4;
        if ((src.data[i + 3] ?? 0) < 128) continue;
        total += 1;
        if (shortsPalette.has(rgbKey(src.data[i]!, src.data[i + 1]!, src.data[i + 2]!))) {
          inShorts += 1;
        }
      }
      if (total > 0 && inShorts / total < 0.5) {
        return y;
      }
    }
    return fallbackHemY;
  };

  let hemYLeft = findLegHem(Math.max(0, leftHipX - 12), centerX - 1);
  let hemYRight = findLegHem(centerX, Math.min(src.width - 1, rightHipX + 12));

  // Guard against degenerate detection (e.g., flat uniform color buffers)
  if (hemYLeft <= crotchY) hemYLeft = fallbackHemY;
  if (hemYRight <= crotchY) hemYRight = fallbackHemY;

  return { crotchY, hemYLeft, hemYRight, shortsPalette };
}

/**
 * Segments a 64-bit actor pixel buffer (striker, bear, or keeper) into 6 clean
 * anatomical pixel parts + upper/lower limb sub-parts.
 * For striker & bear (§2.2.3): shorts belong completely to the torso/pelvis segment,
 * legs begin under the shorts hem with a 2px skin/fur overlap cap tucked behind the torso,
 * and perspective foreshortening coefficients K(joint) are precomputed from camera geometry.
 */
export function segmentActorBuffer(
  src: RgbaPixelBuffer,
  kind: ArticulatedRigKind
): ArticulatedPartSegments {
  const prof = RIG_PROFILES[kind];
  const sx = src.width / prof.refW;
  const sy = src.height / prof.refH;

  const centerX = Math.round(prof.centerX * sx);
  const headMaxY = Math.round(prof.headMaxY * sy);
  const torsoMinY = Math.round(prof.torsoMinY * sy);
  const armMinY = Math.round(prof.armMinY * sy);
  const armMaxY = Math.round(prof.armMaxY * sy);
  const armpitY = Math.round(prof.armpitY * sy);
  const armLeftAtArmpit = prof.armLeftCutAtArmpit * sx;
  const armRightAtArmpit = prof.armRightCutAtArmpit * sx;
  const armSlope = prof.armCutSlope * (sx / sy);
  const shoulderCapR = prof.shoulderCapRadius * Math.max(sx, sy);

  const waistPivot = scalePivot(prof.waistPivot, sx, sy);
  const bodyPivot = scalePivot(prof.bodyPivot, sx, sy);
  const headPivot = scalePivot(prof.headPivot, sx, sy);
  const leftShoulderPivot = scalePivot(prof.leftShoulderPivot, sx, sy);
  const rightShoulderPivot = scalePivot(prof.rightShoulderPivot, sx, sy);
  const leftElbowPivot = scalePivot(prof.leftElbowPivot, sx, sy);
  const rightElbowPivot = scalePivot(prof.rightElbowPivot, sx, sy);
  const leftHipPivot = scalePivot(prof.leftHipPivot, sx, sy);
  const rightHipPivot = scalePivot(prof.rightHipPivot, sx, sy);
  const leftKneePivot = scalePivot(prof.leftKneePivot, sx, sy);
  const rightKneePivot = scalePivot(prof.rightKneePivot, sx, sy);
  const feetY = Math.round(prof.feetY * sy);
  const bootMinY = Math.round(prof.bootMinY * sy);

  const leftArmCutX = (y: number): number =>
    y <= armpitY ? armLeftAtArmpit : armLeftAtArmpit - (y - armpitY) * armSlope;
  const rightArmCutX = (y: number): number =>
    y <= armpitY ? armRightAtArmpit : armRightAtArmpit + (y - armpitY) * armSlope;

  const fallbackCrotchY = Math.round(prof.fallbackCrotchY * sy);
  const fallbackHemY = Math.round(prof.fallbackHemY * sy);

  const { crotchY, hemYLeft, hemYRight, shortsPalette } = detectShortsHem(
    src,
    kind,
    waistPivot.y,
    centerX,
    leftHipPivot.x,
    rightHipPivot.x,
    leftArmCutX,
    rightArmCutX,
    fallbackCrotchY,
    fallbackHemY
  );

  const maxHemY = Math.max(hemYLeft, hemYRight);
  const torsoMaxY =
    kind === "keeper" ? Math.round(prof.torsoMaxY * sy) : maxHemY;
  const keeperLegMinY = Math.round(prof.legMinY * sy);
  const keeperHipOverlap = Math.max(2, Math.round(prof.hipOverlapPx * sy));

  const head = createMutablePart("head", src.width, src.height);
  const torso = createMutablePart("torso", src.width, src.height);
  const leftArm = createMutablePart("leftArm", src.width, src.height);
  const rightArm = createMutablePart("rightArm", src.width, src.height);
  const leftLeg = createMutablePart("leftLeg", src.width, src.height);
  const rightLeg = createMutablePart("rightLeg", src.width, src.height);

  const shoulderOverlapPx = Math.max(2, Math.round(2 * sx));

  for (let y = 0; y < src.height; y += 1) {
    const lCut = leftArmCutX(y);
    const rCut = rightArmCutX(y);

    for (let x = 0; x < src.width; x += 1) {
      const idx = (y * src.width + x) * 4;
      if ((src.data[idx + 3] ?? 0) < 128) {
        continue;
      }
      const r = src.data[idx]!;
      const g = src.data[idx + 1]!;
      const b = src.data[idx + 2]!;
      const key = rgbKey(r, g, b);

      // 1. Head + Neck (with 2px overlap into upper collar)
      if (y <= headMaxY) {
        writePartPixel(head, x, y, r, g, b);
      }

      // 2. Left & Right Arms (sloped armpit-to-shorts gap + rounded shoulder joint cap)
      const inLeftShoulderCap =
        y >= armMinY &&
        y <= armpitY &&
        Math.hypot(x - leftShoulderPivot.x, y - leftShoulderPivot.y) <=
          shoulderCapR;
      const inRightShoulderCap =
        y >= armMinY &&
        y <= armpitY &&
        Math.hypot(x - rightShoulderPivot.x, y - rightShoulderPivot.y) <=
          shoulderCapR;

      const isLeftArm =
        y >= armMinY && y <= armMaxY && (x <= lCut || inLeftShoulderCap);
      const isRightArm =
        y >= armMinY && y <= armMaxY && (x >= rCut || inRightShoulderCap);

      if (isLeftArm) {
        writePartPixel(leftArm, x, y, r, g, b);
      }
      if (isRightArm) {
        writePartPixel(rightArm, x, y, r, g, b);
      }

      // 3. Torso + Full Shorts Pelvis (§2.2.3: no isLowerLegEdge cuff trim!)
      if (y >= torsoMinY && y <= torsoMaxY) {
        const torsoMinX =
          y <= armpitY ? armLeftAtArmpit - shoulderOverlapPx : lCut;
        const torsoMaxX =
          y <= armpitY ? armRightAtArmpit + shoulderOverlapPx : rCut;
        if (x >= torsoMinX && x <= torsoMaxX) {
          if (kind === "keeper" || y < crotchY) {
            writePartPixel(torso, x, y, r, g, b);
          } else {
            // Below crotchY: torso keeps all shorts-fabric pixels cleanly up to maxHemY
            const isShortsPx = shortsPalette.has(key);
            if (isShortsPx || y < Math.min(hemYLeft, hemYRight) - 2) {
              if (isShortsPx) {
                writePartPixel(torso, x, y, r, g, b);
              }
            }
          }
        }
      }

      // 4. Left & Right Legs
      if (kind === "keeper") {
        if (y >= keeperLegMinY - keeperHipOverlap) {
          const outsideLeftHand = y > armMaxY || x > lCut;
          const outsideRightHand = y > armMaxY || x < rCut;
          if (x < centerX && outsideLeftHand) {
            writePartPixel(leftLeg, x, y, r, g, b);
          } else if (x >= centerX && outsideRightHand) {
            writePartPixel(rightLeg, x, y, r, g, b);
          }
        }
      } else {
        // Striker & Bear (§2.2.3): legs never contain shorts-palette chunks above the hem!
        const outsideLeftHand = y > armMaxY || x > lCut;
        const outsideRightHand = y > armMaxY || x < rCut;
        if (y >= crotchY) {
          const legHem = x < centerX ? hemYLeft : hemYRight;
          const isShortsInTransition =
            y <= legHem + 1 && shortsPalette.has(key);
          if (!isShortsInTransition) {
            if (x < centerX && outsideLeftHand) {
              writePartPixel(leftLeg, x, y, r, g, b);
            } else if (x >= centerX && outsideRightHand) {
              writePartPixel(rightLeg, x, y, r, g, b);
            }
          }
        }
      }
    }
  }

  // For striker & bear: extend each leg column's topmost non-shorts pixel upward by 2px
  // tucked behind the torso's shorts hem so rotating/pitching thighs never expose a gap
  // AND zero shorts-palette pixels ever exist on the leg mask!
  if (kind !== "keeper") {
    const overlapRows = Math.max(2, Math.round(2 * sy));
    const extendThighCap = (
      leg: ReturnType<typeof createMutablePart>,
      xMin: number,
      xMax: number
    ): void => {
      for (let x = xMin; x <= xMax; x += 1) {
        let topY = -1;
        for (let y = crotchY; y < src.height; y += 1) {
          if ((leg.data[(y * leg.width + x) * 4 + 3] ?? 0) >= 128) {
            topY = y;
            break;
          }
        }
        if (topY < 0) continue;
        const si = (topY * leg.width + x) * 4;
        const r = leg.data[si]!;
        const g = leg.data[si + 1]!;
        const b = leg.data[si + 2]!;
        for (let dy = 1; dy <= overlapRows; dy += 1) {
          const ty = topY - dy;
          if (ty < crotchY - 2) break;
          // Stay strictly within source silhouette so no stray edge pixel peeks outside shorts
          if ((src.data[(ty * src.width + x) * 4 + 3] ?? 0) >= 128) {
            writePartPixel(leg, x, ty, r, g, b);
          }
        }
      }
    };
    extendThighCap(leftLeg, 0, centerX - 1);
    extendThighCap(rightLeg, centerX, src.width - 1);
  }

  const parts: Record<ArticulatedPartName, ArticulatedPartMask> = {
    head: finalizePart(head),
    torso: finalizePart(torso),
    leftArm: finalizePart(leftArm),
    rightArm: finalizePart(rightArm),
    leftLeg: finalizePart(leftLeg),
    rightLeg: finalizePart(rightLeg),
  };

  const elbowOverlap = Math.max(2, Math.round(2 * sy));
  const kneeOverlap = Math.max(2, Math.round(2 * sy));

  const leftArmSplit = splitLimbPart(
    parts.leftArm,
    leftElbowPivot.y,
    elbowOverlap
  );
  const rightArmSplit = splitLimbPart(
    parts.rightArm,
    rightElbowPivot.y,
    elbowOverlap
  );
  const leftLegSplit = splitLimbPart(parts.leftLeg, leftKneePivot.y, kneeOverlap);
  const rightLegSplit = splitLimbPart(
    parts.rightLeg,
    rightKneePivot.y,
    kneeOverlap
  );

  const calcK = (pivotY: number): number => {
    if (kind === "keeper") return 0;
    const jointHeightM = (feetY - pivotY) / (RIG_STRIKER_PX_PER_M * sy);
    return (RIG_CAMERA_HEIGHT_M - jointHeightM) / RIG_STRIKER_CAM_GAP_M;
  };

  return {
    kind,
    width: src.width,
    height: src.height,
    waistPivot,
    bodyPivot,
    headPivot,
    leftShoulderPivot,
    rightShoulderPivot,
    leftElbowPivot,
    rightElbowPivot,
    leftHipPivot,
    rightHipPivot,
    leftKneePivot,
    rightKneePivot,
    backNumberAnchor: scalePivot(prof.backNumberAnchor, sx, sy),
    feetY,
    crotchY,
    hemYLeft,
    hemYRight,
    shortsPalette,
    kThigh: calcK(leftHipPivot.y),
    kShin: calcK(leftKneePivot.y),
    kUpperArm: calcK(leftShoulderPivot.y),
    kForearm: calcK(leftElbowPivot.y),
    bootMinY,
    parts,
    subParts: {
      leftUpperArm: leftArmSplit.upper,
      leftForearm: leftArmSplit.lower,
      rightUpperArm: rightArmSplit.upper,
      rightForearm: rightArmSplit.lower,
      leftThigh: leftLegSplit.upper,
      leftShin: leftLegSplit.lower,
      rightThigh: rightLegSplit.upper,
      rightShin: rightLegSplit.lower,
    },
  };
}

function rotatePointAround(
  pt: Pivot2D,
  pivot: Pivot2D,
  angleRad: number,
  dstPivot: Pivot2D,
  scaleY = 1
): Pivot2D {
  const dx = pt.x - pivot.x;
  const dy = (pt.y - pivot.y) * scaleY;
  if (angleRad === 0) {
    return {
      x: dstPivot.x + dx,
      y: dstPivot.y + dy,
    };
  }
  const cosA = Math.cos(angleRad);
  const sinA = Math.sin(angleRad);
  return {
    x: dstPivot.x + dx * cosA - dy * sinA,
    y: dstPivot.y + dx * sinA + dy * cosA,
  };
}

/**
 * Crisp inverse-mapped nearest-neighbor rotation + signed axial foreshortening (`scaleY`)
 * of a segmented pixel part around its joint pivot. Strictly copies exact source RGB
 * palette colors and writes binary alpha 255 only (zero anti-aliasing, zero mixels).
 */
export function blitPartRotatedNearest(
  dst: RgbaPixelBuffer,
  part: ArticulatedPartMask,
  srcPivotX: number,
  srcPivotY: number,
  dstPivotX: number,
  dstPivotY: number,
  angleRad: number,
  scaleY = 1,
  stats?: BlitBoundsStats
): void {
  if (!part.hasPixels) {
    return;
  }

  const dstW = dst.width;
  const dstH = dst.height;
  const srcW = part.width;
  const srcH = part.height;
  const srcData = part.data;
  const dstData = dst.data;

  // Fast integer-translation path when rotation is 0 and scaleY is 1
  if (Math.abs(angleRad) < 1e-5 && Math.abs(scaleY - 1) < 1e-5) {
    const shiftX = Math.round(dstPivotX - srcPivotX);
    const shiftY = Math.round(dstPivotY - srcPivotY);
    for (let sy = part.minY; sy <= part.maxY; sy += 1) {
      const dy = sy + shiftY;
      if (dy < 0 || dy >= dstH) {
        continue;
      }
      for (let sx = part.minX; sx <= part.maxX; sx += 1) {
        const dx = sx + shiftX;
        if (dx < 0 || dx >= dstW) {
          continue;
        }
        const si = (sy * srcW + sx) * 4;
        if ((srcData[si + 3] ?? 0) < 128) {
          continue;
        }
        const di = (dy * dstW + dx) * 4;
        dstData[di] = srcData[si]!;
        dstData[di + 1] = srcData[si + 1]!;
        dstData[di + 2] = srcData[si + 2]!;
        dstData[di + 3] = 255;
        recordStatPixel(stats, dx, dy, sy);
      }
    }
    return;
  }

  const cosA = Math.cos(angleRad);
  const sinA = Math.sin(angleRad);
  const invScaleY = 1 / (Math.abs(scaleY) < 1e-4 ? (scaleY < 0 ? -1e-4 : 1e-4) : scaleY);

  // Transform source part bbox corners forward (with scaleY) to bound destination scan cleanly
  const cMinX = part.minX - 1;
  const cMaxX = part.maxX + 1;
  const cMinY = part.minY - 1;
  const cMaxY = part.maxY + 1;
  const corners: readonly (readonly [number, number])[] = [
    [cMinX, cMinY],
    [cMaxX, cMinY],
    [cMinX, cMaxY],
    [cMaxX, cMaxY],
  ];

  let dstMinX = dstW;
  let dstMaxX = -1;
  let dstMinY = dstH;
  let dstMaxY = -1;

  for (const [cx, cy] of corners) {
    const rx = cx - srcPivotX;
    const ry = (cy - srcPivotY) * scaleY;
    const tx = dstPivotX + rx * cosA - ry * sinA;
    const ty = dstPivotY + rx * sinA + ry * cosA;
    if (tx < dstMinX) dstMinX = tx;
    if (tx > dstMaxX) dstMaxX = tx;
    if (ty < dstMinY) dstMinY = ty;
    if (ty > dstMaxY) dstMaxY = ty;
  }

  const startX = Math.max(0, Math.floor(dstMinX));
  const endX = Math.min(dstW - 1, Math.ceil(dstMaxX));
  const startY = Math.max(0, Math.floor(dstMinY));
  const endY = Math.min(dstH - 1, Math.ceil(dstMaxY));

  for (let dy = startY; dy <= endY; dy += 1) {
    const ry = dy - dstPivotY;
    for (let dx = startX; dx <= endX; dx += 1) {
      const rx = dx - dstPivotX;
      // Inverse rotate destination offset by -angleRad to limb-local (lx, ly)
      const lx = rx * cosA + ry * sinA;
      const ly = -rx * sinA + ry * cosA;
      const sx = Math.round(srcPivotX + lx);
      const sy = Math.round(srcPivotY + ly * invScaleY);

      if (sx < part.minX || sx > part.maxX || sy < part.minY || sy > part.maxY) {
        continue;
      }
      if (sx < 0 || sx >= srcW || sy < 0 || sy >= srcH) {
        continue;
      }
      const si = (sy * srcW + sx) * 4;
      if ((srcData[si + 3] ?? 0) < 128) {
        continue;
      }
      const di = (dy * dstW + dx) * 4;
      dstData[di] = srcData[si]!;
      dstData[di + 1] = srcData[si + 1]!;
      dstData[di + 2] = srcData[si + 2]!;
      dstData[di + 3] = 255;
      recordStatPixel(stats, dx, dy, sy);
    }
  }
}

/**
 * Fills any 1px transparent interior pinhole surrounded on all 4 cardinal sides
 * by opaque pixels, copying the exact RGB color of the top cardinal neighbor
 * so the palette stays 100% pure and binary alpha stays strictly `{0, 255}`.
 */
export function fillInteriorPinholesNearest(buf: RgbaPixelBuffer): void {
  const { width, height, data } = buf;
  const patches: Array<{
    readonly di: number;
    readonly r: number;
    readonly g: number;
    readonly b: number;
  }> = [];

  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const di = (y * width + x) * 4;
      if ((data[di + 3] ?? 0) >= 128) {
        continue;
      }
      const nIdx = ((y - 1) * width + x) * 4;
      const sIdx = ((y + 1) * width + x) * 4;
      const wIdx = (y * width + (x - 1)) * 4;
      const eIdx = (y * width + (x + 1)) * 4;
      if (
        (data[nIdx + 3] ?? 0) >= 128 &&
        (data[sIdx + 3] ?? 0) >= 128 &&
        (data[wIdx + 3] ?? 0) >= 128 &&
        (data[eIdx + 3] ?? 0) >= 128
      ) {
        patches.push({
          di,
          r: data[nIdx]!,
          g: data[nIdx + 1]!,
          b: data[nIdx + 2]!,
        });
      }
    }
  }

  for (const p of patches) {
    data[p.di] = p.r;
    data[p.di + 1] = p.g;
    data[p.di + 2] = p.b;
    data[p.di + 3] = 255;
  }
}

function shiftBufferVertical(buf: RgbaPixelBuffer, dy: number): void {
  const shift = Math.round(dy);
  if (shift === 0) return;
  const { width, height, data } = buf;
  const rowBytes = width * 4;
  const copy = new Uint8ClampedArray(data.length);
  for (let y = 0; y < height; y += 1) {
    const dstY = y + shift;
    if (dstY < 0 || dstY >= height) continue;
    copy.set(data.subarray(y * rowBytes, (y + 1) * rowBytes), dstY * rowBytes);
  }
  data.set(copy);
}

function flipBufferHorizontal(src: RgbaPixelBuffer): RgbaPixelBuffer {
  const out = new Uint8ClampedArray(src.width * src.height * 4);
  for (let y = 0; y < src.height; y += 1) {
    for (let x = 0; x < src.width; x += 1) {
      const si = (y * src.width + (src.width - 1 - x)) * 4;
      const di = (y * src.width + x) * 4;
      out[di] = src.data[si]!;
      out[di + 1] = src.data[si + 1]!;
      out[di + 2] = src.data[si + 2]!;
      out[di + 3] = (src.data[si + 3] ?? 0) >= 128 ? 255 : 0;
    }
  }
  return { width: src.width, height: src.height, data: out };
}

function measureBufferBBox(buf: RgbaPixelBuffer): PixelBBox {
  let minX = buf.width;
  let minY = buf.height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < buf.height; y += 1) {
    for (let x = 0; x < buf.width; x += 1) {
      if ((buf.data[(y * buf.width + x) * 4 + 3] ?? 0) >= 128) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) {
    return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  }
  return { minX, minY, maxX, maxY };
}

/**
 * Validates pose lateral angle limits (§2.2.3). Returns array of violation messages (empty = valid).
 */
export function validatePoseAngleLimits(
  pose: ArticulatedPoseSpec,
  kind: ArticulatedRigKind
): string[] {
  if (kind === "keeper") return [];
  const cat = pose.angleLimitCategory ?? "normal";
  const isBear = kind === "bear";
  const errors: string[] = [];

  const legExempt = cat === "acrobatic" || cat === "header";
  const armExempt = cat === "celebrate" || cat === "dejected" || cat === "acrobatic";

  const maxPlantedLeg = isBear ? 6 : 8;
  const maxSwingLeg = isBear ? 8 : 12;
  const maxKnee = isBear ? 14 : 20;
  const maxLegOffset = isBear ? 8 : 10;
  const maxArmAbd = isBear ? 50 : 60;
  const maxForearmBend = isBear ? 25 : 35;

  const support = pose.support ?? "both";
  const leftMaxLeg = support === "left" || support === "both" ? maxPlantedLeg : maxSwingLeg;
  const rightMaxLeg = support === "right" || support === "both" ? maxPlantedLeg : maxSwingLeg;

  if (!legExempt) {
    if (Math.abs(pose.leftLegDeg ?? 0) > leftMaxLeg) {
      errors.push(`leftLegDeg ${pose.leftLegDeg} exceeds ±${leftMaxLeg}° (${kind})`);
    }
    if (Math.abs(pose.rightLegDeg ?? 0) > rightMaxLeg) {
      errors.push(`rightLegDeg ${pose.rightLegDeg} exceeds ±${rightMaxLeg}° (${kind})`);
    }
    if (Math.abs(pose.leftKneeDeg ?? 0) > maxKnee) {
      errors.push(`leftKneeDeg ${pose.leftKneeDeg} exceeds ±${maxKnee}° (${kind})`);
    }
    if (Math.abs(pose.rightKneeDeg ?? 0) > maxKnee) {
      errors.push(`rightKneeDeg ${pose.rightKneeDeg} exceeds ±${maxKnee}° (${kind})`);
    }
    if (Math.abs(pose.leftLegOffsetX ?? 0) > maxLegOffset) {
      errors.push(`leftLegOffsetX ${pose.leftLegOffsetX} exceeds ±${maxLegOffset}px (${kind})`);
    }
    if (Math.abs(pose.rightLegOffsetX ?? 0) > maxLegOffset) {
      errors.push(`rightLegOffsetX ${pose.rightLegOffsetX} exceeds ±${maxLegOffset}px (${kind})`);
    }
  }

  if (!armExempt) {
    if (Math.abs(pose.leftArmDeg ?? 0) > maxArmAbd) {
      errors.push(`leftArmDeg ${pose.leftArmDeg} exceeds ±${maxArmAbd}° (${kind})`);
    }
    if (Math.abs(pose.rightArmDeg ?? 0) > maxArmAbd) {
      errors.push(`rightArmDeg ${pose.rightArmDeg} exceeds ±${maxArmAbd}° (${kind})`);
    }
    if (Math.abs(pose.leftForearmDeg ?? 0) > maxForearmBend) {
      errors.push(`leftForearmDeg ${pose.leftForearmDeg} exceeds ±${maxForearmBend}° (${kind})`);
    }
    if (Math.abs(pose.rightForearmDeg ?? 0) > maxForearmBend) {
      errors.push(`rightForearmDeg ${pose.rightForearmDeg} exceeds ±${maxForearmBend}° (${kind})`);
    }
  }

  return errors;
}

type SubPaintId =
  | "head"
  | "torso"
  | "leftUpperArm"
  | "leftForearm"
  | "rightUpperArm"
  | "rightForearm"
  | "leftThigh"
  | "leftShin"
  | "rightThigh"
  | "rightShin";

function buildAutoPaintOrder(pose: ArticulatedPoseSpec): SubPaintId[] {
  const ltPitch = pose.leftThighPitchDeg ?? 0;
  const lsPitch = pose.leftShinPitchDeg ?? 0;
  const rtPitch = pose.rightThighPitchDeg ?? 0;
  const rsPitch = pose.rightShinPitchDeg ?? 0;
  const luaPitch = pose.leftUpperArmPitchDeg ?? 0;
  const lfaPitch = pose.leftForearmPitchDeg ?? 0;
  const ruaPitch = pose.rightUpperArmPitchDeg ?? 0;
  const rfaPitch = pose.rightForearmPitchDeg ?? 0;

  const order: SubPaintId[] = [];
  const placed = new Set<SubPaintId>();
  const add = (id: SubPaintId) => {
    if (!placed.has(id)) {
      placed.add(id);
      order.push(id);
    }
  };

  // Rabona manual override (§2.2.3): right leg behind left leg, both before torso
  if (pose.rabonaBehind) {
    add("rightThigh");
    add("rightShin");
    add("leftThigh");
    add("leftShin");
  } else {
    // 1. Limbs with pitch > +15° (away from camera), sorted from most positive pitch down
    const candidates: Array<{ id: SubPaintId; pitch: number }> = [
      { id: "leftThigh", pitch: ltPitch },
      { id: "leftShin", pitch: lsPitch },
      { id: "rightThigh", pitch: rtPitch },
      { id: "rightShin", pitch: rsPitch },
      { id: "leftUpperArm", pitch: luaPitch },
      { id: "leftForearm", pitch: lfaPitch },
      { id: "rightUpperArm", pitch: ruaPitch },
      { id: "rightForearm", pitch: rfaPitch },
    ];
    const deep = candidates
      .filter((item) => item.pitch > 15)
      .sort((a, b) => b.pitch - a.pitch);

    for (const item of deep) {
      add(item.id);
    }

    // 2. Thighs ALWAYS before torso so shorts hem covers thigh tops in every pose
    add("leftThigh");
    add("rightThigh");

    // 3. Shins with pitch >= -30° before torso
    if (lsPitch >= -30) add("leftShin");
    if (rsPitch >= -30) add("rightShin");
  }

  // 4. Upper arms with pitch > +20° (and their forearms if reaching forward) before torso
  if (luaPitch > 20) {
    add("leftUpperArm");
    if (lfaPitch > 20) add("leftForearm");
  }
  if (ruaPitch > 20) {
    add("rightUpperArm");
    if (rfaPitch > 20) add("rightForearm");
  }

  // 5. Torso, then head
  add("torso");
  add("head");

  // 6. Shins with pitch < -30° (heel flicks / windup backswing, sole toward camera)
  if (lsPitch < -30) add("leftShin");
  if (rsPitch < -30) add("rightShin");

  // 7. Remaining arms: upper arm before its forearm
  add("leftUpperArm");
  add("leftForearm");
  add("rightUpperArm");
  add("rightForearm");

  return order;
}

/**
 * Composes an articulated pose with depth foreshortening, auto z-order, auto-grounding,
 * and rich spatial metadata (`ComposedPoseMeta`) for shadows, boot-ball contact & framing.
 */
export function composeArticulatedPoseWithMeta(
  segments: ArticulatedPartSegments,
  pose: ArticulatedPoseSpec,
  options: ComposePoseOptions = {}
): { readonly buffer: RgbaPixelBuffer; readonly meta: ComposedPoseMeta } {
  const outW = options.outWidth ?? segments.width;
  const outH = options.outHeight ?? segments.height;
  const canvasOx = options.canvasOffsetX ?? 0;
  const canvasOy = options.canvasOffsetY ?? 0;
  const anchorX = Math.round(segments.bodyPivot.x + canvasOx);
  const anchorY = Math.round(segments.feetY + canvasOy);

  const out: RgbaPixelBuffer = {
    width: outW,
    height: outH,
    data: new Uint8ClampedArray(outW * outH * 4),
  };

  const bodyRad = degToRad(pose.bodyAngleDeg ?? 0);
  const torsoRad = bodyRad + degToRad(pose.torsoLeanDeg ?? 0);
  const headRad = torsoRad + degToRad(pose.headTiltDeg ?? 0);

  const rootDst: Pivot2D = {
    x: segments.bodyPivot.x + canvasOx + (pose.bodyOffsetX ?? 0),
    y: segments.bodyPivot.y + canvasOy + (pose.bodyOffsetY ?? 0),
  };

  const torsoBase = rotatePointAround(
    segments.waistPivot,
    segments.bodyPivot,
    bodyRad,
    rootDst
  );
  const torsoDst: Pivot2D = {
    x: torsoBase.x + (pose.torsoOffsetX ?? 0),
    y: torsoBase.y + (pose.torsoOffsetY ?? 0),
  };

  const headBase = rotatePointAround(
    segments.headPivot,
    segments.waistPivot,
    torsoRad,
    torsoDst
  );
  const headDst: Pivot2D = {
    x: headBase.x + (pose.headOffsetX ?? 0),
    y: headBase.y + (pose.headOffsetY ?? 0),
  };

  const leftShoulderBase = rotatePointAround(
    segments.leftShoulderPivot,
    segments.waistPivot,
    torsoRad,
    torsoDst
  );
  const leftShoulderDst: Pivot2D = {
    x: leftShoulderBase.x + (pose.leftArmOffsetX ?? 0),
    y: leftShoulderBase.y + (pose.leftArmOffsetY ?? 0),
  };

  const rightShoulderBase = rotatePointAround(
    segments.rightShoulderPivot,
    segments.waistPivot,
    torsoRad,
    torsoDst
  );
  const rightShoulderDst: Pivot2D = {
    x: rightShoulderBase.x + (pose.rightArmOffsetX ?? 0),
    y: rightShoulderBase.y + (pose.rightArmOffsetY ?? 0),
  };

  const leftHipBase = rotatePointAround(
    segments.leftHipPivot,
    segments.bodyPivot,
    bodyRad,
    rootDst
  );
  const leftHipDst: Pivot2D = {
    x: leftHipBase.x + (pose.leftLegOffsetX ?? 0),
    y: leftHipBase.y + (pose.leftLegOffsetY ?? 0),
  };

  const rightHipBase = rotatePointAround(
    segments.rightHipPivot,
    segments.bodyPivot,
    bodyRad,
    rootDst
  );
  const rightHipDst: Pivot2D = {
    x: rightHipBase.x + (pose.rightLegOffsetX ?? 0),
    y: rightHipBase.y + (pose.rightLegOffsetY ?? 0),
  };

  const leftArmRad = torsoRad + degToRad(pose.leftArmDeg ?? 0);
  const leftForearmDeg = pose.leftForearmDeg ?? 0;
  const rightArmRad = torsoRad + degToRad(pose.rightArmDeg ?? 0);
  const rightForearmDeg = pose.rightForearmDeg ?? 0;

  const leftLegRad = bodyRad + degToRad(pose.leftLegDeg ?? 0);
  const leftKneeDeg = pose.leftKneeDeg ?? 0;
  const rightLegRad = bodyRad + degToRad(pose.rightLegDeg ?? 0);
  const rightKneeDeg = pose.rightKneeDeg ?? 0;

  // Foreshortening scaleY per segment (§2.2.2)
  const ltScaleY =
    pose.leftThighPitchDeg !== undefined
      ? pitchScaleY(pose.leftThighPitchDeg, segments.kThigh)
      : 1;
  const lsScaleY =
    pose.leftShinPitchDeg !== undefined
      ? pitchScaleY(pose.leftShinPitchDeg, segments.kShin)
      : 1;
  const rtScaleY =
    pose.rightThighPitchDeg !== undefined
      ? pitchScaleY(pose.rightThighPitchDeg, segments.kThigh)
      : 1;
  const rsScaleY =
    pose.rightShinPitchDeg !== undefined
      ? pitchScaleY(pose.rightShinPitchDeg, segments.kShin)
      : 1;
  const luaScaleY =
    pose.leftUpperArmPitchDeg !== undefined
      ? pitchScaleY(pose.leftUpperArmPitchDeg, segments.kUpperArm)
      : 1;
  const lfaScaleY =
    pose.leftForearmPitchDeg !== undefined
      ? pitchScaleY(pose.leftForearmPitchDeg, segments.kForearm)
      : 1;
  const ruaScaleY =
    pose.rightUpperArmPitchDeg !== undefined
      ? pitchScaleY(pose.rightUpperArmPitchDeg, segments.kUpperArm)
      : 1;
  const rfaScaleY =
    pose.rightForearmPitchDeg !== undefined
      ? pitchScaleY(pose.rightForearmPitchDeg, segments.kForearm)
      : 1;

  // Joint-chained secondary pivots (§2.2.2)
  const leftElbowDst = rotatePointAround(
    segments.leftElbowPivot,
    segments.leftShoulderPivot,
    leftArmRad,
    leftShoulderDst,
    luaScaleY
  );
  const rightElbowDst = rotatePointAround(
    segments.rightElbowPivot,
    segments.rightShoulderPivot,
    rightArmRad,
    rightShoulderDst,
    ruaScaleY
  );
  const leftKneeDst = rotatePointAround(
    segments.leftKneePivot,
    segments.leftHipPivot,
    leftLegRad,
    leftHipDst,
    ltScaleY
  );
  const rightKneeDst = rotatePointAround(
    segments.rightKneePivot,
    segments.rightHipPivot,
    rightLegRad,
    rightHipDst,
    rtScaleY
  );

  // Per-segment destination stats for auto-grounding & kickBoot metadata
  const headStats = createEmptyStats();
  const torsoStats = createEmptyStats();
  const leftUpperArmStats = createEmptyStats();
  const leftForearmStats = createEmptyStats();
  const rightUpperArmStats = createEmptyStats();
  const rightForearmStats = createEmptyStats();
  const leftThighStats = createEmptyStats();
  const leftShinStats = createEmptyStats(segments.bootMinY);
  const rightThighStats = createEmptyStats();
  const rightShinStats = createEmptyStats(segments.bootMinY);

  const paintSubPart = (id: SubPaintId): void => {
    switch (id) {
      case "head":
        blitPartRotatedNearest(
          out,
          segments.parts.head,
          segments.headPivot.x,
          segments.headPivot.y,
          headDst.x,
          headDst.y,
          headRad,
          1,
          headStats
        );
        break;
      case "torso":
        blitPartRotatedNearest(
          out,
          segments.parts.torso,
          segments.waistPivot.x,
          segments.waistPivot.y,
          torsoDst.x,
          torsoDst.y,
          torsoRad,
          1,
          torsoStats
        );
        break;
      case "leftUpperArm":
        blitPartRotatedNearest(
          out,
          segments.subParts.leftUpperArm,
          segments.leftShoulderPivot.x,
          segments.leftShoulderPivot.y,
          leftShoulderDst.x,
          leftShoulderDst.y,
          leftArmRad,
          luaScaleY,
          leftUpperArmStats
        );
        break;
      case "leftForearm":
        blitPartRotatedNearest(
          out,
          segments.subParts.leftForearm,
          segments.leftElbowPivot.x,
          segments.leftElbowPivot.y,
          leftElbowDst.x,
          leftElbowDst.y,
          leftArmRad + degToRad(leftForearmDeg),
          lfaScaleY,
          leftForearmStats
        );
        break;
      case "rightUpperArm":
        blitPartRotatedNearest(
          out,
          segments.subParts.rightUpperArm,
          segments.rightShoulderPivot.x,
          segments.rightShoulderPivot.y,
          rightShoulderDst.x,
          rightShoulderDst.y,
          rightArmRad,
          ruaScaleY,
          rightUpperArmStats
        );
        break;
      case "rightForearm":
        blitPartRotatedNearest(
          out,
          segments.subParts.rightForearm,
          segments.rightElbowPivot.x,
          segments.rightElbowPivot.y,
          rightElbowDst.x,
          rightElbowDst.y,
          rightArmRad + degToRad(rightForearmDeg),
          rfaScaleY,
          rightForearmStats
        );
        break;
      case "leftThigh":
        blitPartRotatedNearest(
          out,
          segments.subParts.leftThigh,
          segments.leftHipPivot.x,
          segments.leftHipPivot.y,
          leftHipDst.x,
          leftHipDst.y,
          leftLegRad,
          ltScaleY,
          leftThighStats
        );
        break;
      case "leftShin":
        blitPartRotatedNearest(
          out,
          segments.subParts.leftShin,
          segments.leftKneePivot.x,
          segments.leftKneePivot.y,
          leftKneeDst.x,
          leftKneeDst.y,
          leftLegRad + degToRad(leftKneeDeg),
          lsScaleY,
          leftShinStats
        );
        break;
      case "rightThigh":
        blitPartRotatedNearest(
          out,
          segments.subParts.rightThigh,
          segments.rightHipPivot.x,
          segments.rightHipPivot.y,
          rightHipDst.x,
          rightHipDst.y,
          rightLegRad,
          rtScaleY,
          rightThighStats
        );
        break;
      case "rightShin":
        blitPartRotatedNearest(
          out,
          segments.subParts.rightShin,
          segments.rightKneePivot.x,
          segments.rightKneePivot.y,
          rightKneeDst.x,
          rightKneeDst.y,
          rightLegRad + degToRad(rightKneeDeg),
          rsScaleY,
          rightShinStats
        );
        break;
    }
  };

  if (pose.zOrder) {
    // Explicit z-order (e.g., keeper dives)
    for (const partName of pose.zOrder) {
      switch (partName) {
        case "head":
          paintSubPart("head");
          break;
        case "torso":
          paintSubPart("torso");
          break;
        case "leftArm":
          paintSubPart("leftUpperArm");
          paintSubPart("leftForearm");
          break;
        case "rightArm":
          paintSubPart("rightUpperArm");
          paintSubPart("rightForearm");
          break;
        case "leftLeg":
          paintSubPart("leftThigh");
          paintSubPart("leftShin");
          break;
        case "rightLeg":
          paintSubPart("rightThigh");
          paintSubPart("rightShin");
          break;
      }
    }
  } else {
    const subOrder = buildAutoPaintOrder(pose);
    for (const subId of subOrder) {
      paintSubPart(subId);
    }
  }

  // Auto-grounding (§2.3)
  const leftLegStats = mergeStats(leftThighStats, leftShinStats);
  const rightLegStats = mergeStats(rightThighStats, rightShinStats);
  const allStats = [
    headStats,
    torsoStats,
    leftUpperArmStats,
    leftForearmStats,
    rightUpperArmStats,
    rightForearmStats,
    leftLegStats,
    rightLegStats,
  ].reduce(mergeStats, createEmptyStats());

  const support: PoseSupportMode = pose.support ?? "both";
  const airOffsetPx = pose.airOffsetPx ?? 0;

  let supportRow = allStats.hasPixels ? allStats.maxY : anchorY - 1;
  let contactCenterX = torsoDst.x;

  if (support === "left" && leftLegStats.hasPixels) {
    supportRow = leftLegStats.maxY;
    contactCenterX = (leftLegStats.bottomMinX + leftLegStats.bottomMaxX) / 2;
  } else if (support === "right" && rightLegStats.hasPixels) {
    supportRow = rightLegStats.maxY;
    contactCenterX = (rightLegStats.bottomMinX + rightLegStats.bottomMaxX) / 2;
  } else if (support === "both" && (leftLegStats.hasPixels || rightLegStats.hasPixels)) {
    const lowL = leftLegStats.hasPixels ? leftLegStats.maxY : -Infinity;
    const lowR = rightLegStats.hasPixels ? rightLegStats.maxY : -Infinity;
    supportRow = Math.max(lowL, lowR);
    if (leftLegStats.hasPixels && rightLegStats.hasPixels) {
      const cL = (leftLegStats.bottomMinX + leftLegStats.bottomMaxX) / 2;
      const cR = (rightLegStats.bottomMinX + rightLegStats.bottomMaxX) / 2;
      contactCenterX = (cL + cR) / 2;
    } else if (leftLegStats.hasPixels) {
      contactCenterX = (leftLegStats.bottomMinX + leftLegStats.bottomMaxX) / 2;
    } else {
      contactCenterX = (rightLegStats.bottomMinX + rightLegStats.bottomMaxX) / 2;
    }
  } else if (support === "air") {
    const lowL = leftLegStats.hasPixels ? leftLegStats.maxY : -Infinity;
    const lowR = rightLegStats.hasPixels ? rightLegStats.maxY : -Infinity;
    if (leftLegStats.hasPixels || rightLegStats.hasPixels) {
      supportRow = Math.max(lowL, lowR);
    }
    contactCenterX = torsoDst.x;
  } else if (support === "body" && allStats.hasPixels) {
    supportRow = allStats.maxY;
    contactCenterX = torsoDst.x;
  }

  let groundDy = 0;
  if (options.autoGround ?? true) {
    const targetRow = anchorY - 1 - airOffsetPx;
    const rawDy = Math.round(targetRow - supportRow);
    if (support === "body" || segments.kind === "keeper") {
      // Lying / landing horizontal bodies must drop all the way to the turf row
      groundDy = rawDy;
    } else {
      if (options.strictGrounding && Math.abs(rawDy) > 8) {
        throw new Error(
          `Auto-grounding shift |dy|=${Math.abs(rawDy)} exceeds 8px clamp (support=${support}, airOffsetPx=${airOffsetPx})`
        );
      }
      groundDy = Math.max(-8, Math.min(8, rawDy));
    }
    if (groundDy !== 0) {
      shiftBufferVertical(out, groundDy);
    }
  }

  if (options.fillInteriorPinholes ?? true) {
    fillInteriorPinholesNearest(out);
  }

  const finalBuf = pose.flipX ? flipBufferHorizontal(out) : out;

  // Stamp unflipped, upright bold 7x9 back number cleanly onto rotated torso center + groundDy
  if (options.stampBackNumber && !pose.hideBackNumber) {
    const numCenter = rotatePointAround(
      segments.backNumberAnchor,
      segments.waistPivot,
      torsoRad,
      torsoDst
    );
    const numX = pose.flipX
      ? Math.round(finalBuf.width - 1 - numCenter.x)
      : Math.round(numCenter.x);
    const numY = Math.round(numCenter.y + groundDy);
    options.stampBackNumber(finalBuf, numX, numY);
  }

  const mirrorX = (x: number): number =>
    pose.flipX ? finalBuf.width - 1 - x : x;

  const finalAnchorX = pose.flipX ? finalBuf.width - 1 - anchorX : anchorX;
  const rawContactDx = Math.round(contactCenterX - anchorX);
  const groundContactDx = pose.flipX ? -rawContactDx : rawContactDx;

  const buildBootOffset = (
    shinStats: BlitBoundsStats
  ): { readonly dx: number; readonly dy: number } | null => {
    if (!shinStats.hasBootPixels) return null;
    const cx = mirrorX((shinStats.bootMinX + shinStats.bootMaxX) / 2);
    const cy = (shinStats.bootMinY + shinStats.bootMaxY) / 2 + groundDy;
    return {
      dx: Math.round(cx - finalAnchorX),
      dy: Math.round(cy - anchorY),
    };
  };

  const headBBox: PixelBBox | null = headStats.hasPixels
    ? {
        minX: Math.min(mirrorX(headStats.minX), mirrorX(headStats.maxX)),
        maxX: Math.max(mirrorX(headStats.minX), mirrorX(headStats.maxX)),
        minY: headStats.minY + groundDy,
        maxY: headStats.maxY + groundDy,
      }
    : null;

  // Estimate forearm distal tips (from source forearm maxY)
  const computeForearmTip = (
    sub: ArticulatedPartMask,
    elbowSrc: Pivot2D,
    elbowDstPt: Pivot2D,
    rad: number,
    scY: number
  ): Pivot2D | null => {
    if (!sub.hasPixels) return null;
    const tipSrc: Pivot2D = { x: (sub.minX + sub.maxX) / 2, y: sub.maxY };
    const p = rotatePointAround(tipSrc, elbowSrc, rad, elbowDstPt, scY);
    return { x: Math.round(mirrorX(p.x)), y: Math.round(p.y + groundDy) };
  };

  const leftForearmTip = computeForearmTip(
    segments.subParts.leftForearm,
    segments.leftElbowPivot,
    leftElbowDst,
    leftArmRad + degToRad(leftForearmDeg),
    lfaScaleY
  );
  const rightForearmTip = computeForearmTip(
    segments.subParts.rightForearm,
    segments.rightElbowPivot,
    rightElbowDst,
    rightArmRad + degToRad(rightForearmDeg),
    rfaScaleY
  );

  const bbox = measureBufferBBox(finalBuf);

  return {
    buffer: finalBuf,
    meta: {
      groundDy,
      support,
      airOffsetPx,
      groundContactDx,
      kickBoot: buildBootOffset(rightShinStats),
      leftBoot: buildBootOffset(leftShinStats),
      headBBox,
      pelvisCenterY: Math.round(torsoDst.y + groundDy),
      bbox,
      leftForearmTip,
      rightForearmTip,
    },
  };
}

/**
 * Composes an articulated pose from pre-segmented anatomical parts using hierarchical
 * nearest-neighbor rotations, depth foreshortening, auto-grounding, strict binary alpha
 * `{0, 255}`, and exact source palette.
 */
export function composeArticulatedPose(
  segments: ArticulatedPartSegments,
  pose: ArticulatedPoseSpec,
  options: ComposePoseOptions = {}
): RgbaPixelBuffer {
  return composeArticulatedPoseWithMeta(segments, pose, options).buffer;
}

// ============================================================================
// Back-View Depth-Foreshortened Pose Definitions (Spec §2.4, §2.6, §2.7)
// ============================================================================

const RUN_FRAMES: readonly ArticulatedPoseSpec[] = [
  // f0 (L stance, R heel flick up behind knee: shin -135° -> sole visible)
  {
    support: "left",
    airOffsetPx: 0,
    torsoLeanDeg: -3,
    leftArmDeg: 10,
    leftUpperArmPitchDeg: -35,
    leftForearmPitchDeg: 55,
    rightArmDeg: -8,
    rightUpperArmPitchDeg: 40,
    rightForearmPitchDeg: 100,
    leftLegDeg: 2,
    leftThighPitchDeg: 10,
    leftShinPitchDeg: 5,
    rightLegDeg: 2, // abd -2 -> rightLegDeg = -(-2) = +2
    rightThighPitchDeg: -20,
    rightShinPitchDeg: -135,
  },
  // f1 (flight)
  {
    support: "air",
    airOffsetPx: 2,
    torsoLeanDeg: 0,
    leftArmDeg: 9,
    leftUpperArmPitchDeg: 0,
    leftForearmPitchDeg: 60,
    rightArmDeg: -9,
    rightUpperArmPitchDeg: 0,
    rightForearmPitchDeg: 60,
    leftLegDeg: 2,
    leftThighPitchDeg: -5,
    leftShinPitchDeg: -60,
    rightLegDeg: -2,
    rightThighPitchDeg: 25,
    rightShinPitchDeg: 5,
  },
  // f2 (R stance, L heel flick up behind knee: mirror of f0)
  {
    support: "right",
    airOffsetPx: 0,
    torsoLeanDeg: 3,
    leftArmDeg: 8,
    leftUpperArmPitchDeg: 40,
    leftForearmPitchDeg: 100,
    rightArmDeg: -10,
    rightUpperArmPitchDeg: -35,
    rightForearmPitchDeg: 55,
    leftLegDeg: -2, // abd -2 -> leftLegDeg = -2
    leftThighPitchDeg: -20,
    leftShinPitchDeg: -135,
    rightLegDeg: -2,
    rightThighPitchDeg: 10,
    rightShinPitchDeg: 5,
  },
  // f3 (flight)
  {
    support: "air",
    airOffsetPx: 2,
    torsoLeanDeg: 0,
    leftArmDeg: 9,
    leftUpperArmPitchDeg: 0,
    leftForearmPitchDeg: 60,
    rightArmDeg: -9,
    rightUpperArmPitchDeg: 0,
    rightForearmPitchDeg: 60,
    leftLegDeg: 2,
    leftThighPitchDeg: 25,
    leftShinPitchDeg: 5,
    rightLegDeg: -2,
    rightThighPitchDeg: -5,
    rightShinPitchDeg: -60,
  },
];

const STRIKE_SETTLE: ArticulatedPoseSpec = {
  support: "both",
  airOffsetPx: 0,
  torsoLeanDeg: 2,
  leftArmDeg: 30,
  leftUpperArmPitchDeg: 0,
  leftForearmPitchDeg: 20,
  rightArmDeg: -16,
  rightUpperArmPitchDeg: -20,
  rightForearmPitchDeg: 20,
  leftLegDeg: 5,
  leftThighPitchDeg: 0,
  leftShinPitchDeg: 0,
  rightLegDeg: -2,
  rightThighPitchDeg: 20,
  rightShinPitchDeg: 10,
};

const STRIKE_CONTACT: ArticulatedPoseSpec = {
  support: "left",
  airOffsetPx: 0,
  bodyOffsetX: 1,
  torsoLeanDeg: 6,
  headTiltDeg: -6,
  headOffsetY: 1,
  leftArmDeg: 55,
  leftForearmDeg: -15,
  leftUpperArmPitchDeg: -10,
  leftForearmPitchDeg: 10,
  rightArmDeg: -20,
  rightUpperArmPitchDeg: -40,
  rightForearmPitchDeg: 20,
  leftLegDeg: 6,
  leftThighPitchDeg: 14,
  leftShinPitchDeg: 6,
  rightLegDeg: 5, // abd -5 -> boot centre at (+22 ± 3, -14 ± 3)
  rightThighPitchDeg: 40,
  rightShinPitchDeg: 34,
};

const STRIKE_FOLLOW: ArticulatedPoseSpec = {
  support: "air",
  airOffsetPx: 2,
  bodyOffsetX: 2,
  torsoLeanDeg: 4,
  headTiltDeg: -2,
  leftArmDeg: 60,
  leftUpperArmPitchDeg: -20,
  leftForearmPitchDeg: 0,
  rightArmDeg: -22,
  rightUpperArmPitchDeg: -55,
  rightForearmPitchDeg: 10,
  leftLegDeg: 5,
  leftThighPitchDeg: 6,
  leftShinPitchDeg: 2,
  rightLegDeg: 8, // abd -8
  rightThighPitchDeg: 65,
  rightShinPitchDeg: 50,
};

export const STRIKER_POSE_CYCLES = {
  // 2.4.1 idle: tucked elbows, locked boots, 1px torso breathing
  idle: [
    {
      support: "both",
      airOffsetPx: 0,
      torsoOffsetY: 0,
      headTiltDeg: 0,
      leftArmDeg: 6,
      leftForearmPitchDeg: 20,
      rightArmDeg: -6,
      rightForearmPitchDeg: 20,
      leftLegDeg: 2,
      rightLegDeg: -2,
    },
    {
      support: "both",
      airOffsetPx: 0,
      torsoOffsetY: -1,
      headTiltDeg: -1,
      leftArmDeg: 7,
      leftForearmPitchDeg: 24,
      rightArmDeg: -7,
      rightForearmPitchDeg: 24,
      leftLegDeg: 2,
      rightLegDeg: -2,
    },
    {
      support: "both",
      airOffsetPx: 0,
      torsoOffsetY: -1,
      headTiltDeg: 0,
      leftArmDeg: 7,
      leftForearmPitchDeg: 22,
      rightArmDeg: -6,
      rightForearmPitchDeg: 22,
      leftLegDeg: 2,
      rightLegDeg: -2,
    },
    {
      support: "both",
      airOffsetPx: 0,
      torsoOffsetY: 0,
      headTiltDeg: 1,
      leftArmDeg: 6,
      leftForearmPitchDeg: 20,
      rightArmDeg: -7,
      rightForearmPitchDeg: 20,
      leftLegDeg: 2,
      rightLegDeg: -2,
    },
  ] as readonly ArticulatedPoseSpec[],

  // 2.4.2 run: knee lift & heel flick in depth (<=10° lateral)
  run: RUN_FRAMES,

  // 2.4.3 windup: plant & cock toward camera (sole visible)
  windup: [
    {
      support: "left",
      airOffsetPx: 0,
      bodyOffsetY: 1,
      torsoLeanDeg: -5,
      headTiltDeg: -4,
      headOffsetY: 1,
      leftArmDeg: 35,
      leftForearmDeg: -10,
      leftUpperArmPitchDeg: 10,
      leftForearmPitchDeg: 20,
      rightArmDeg: -14,
      rightUpperArmPitchDeg: -25,
      rightForearmPitchDeg: 15,
      leftLegDeg: 5,
      leftThighPitchDeg: 12,
      leftShinPitchDeg: 4,
      rightLegDeg: 3, // abd -3
      rightThighPitchDeg: -28,
      rightShinPitchDeg: -140,
    },
    {
      support: "left",
      airOffsetPx: 0,
      bodyOffsetY: 2,
      torsoLeanDeg: -8,
      headTiltDeg: -6,
      headOffsetY: 1,
      leftArmDeg: 50,
      leftUpperArmPitchDeg: 15,
      leftForearmPitchDeg: 25,
      rightArmDeg: -18,
      rightUpperArmPitchDeg: -35,
      rightForearmPitchDeg: 10,
      leftLegDeg: 6,
      leftThighPitchDeg: 15,
      leftShinPitchDeg: 6,
      rightLegDeg: 2, // abd -2
      rightThighPitchDeg: -38,
      rightShinPitchDeg: -150,
    },
  ] as readonly ArticulatedPoseSpec[],

  // 2.4.4 strike: [0]=contact, [1]=follow, [2]=settle
  strike: [STRIKE_CONTACT, STRIKE_FOLLOW, STRIKE_SETTLE] as readonly ArticulatedPoseSpec[],

  // 2.4.5 sidefoot: [0]=contact, [1]=follow
  sidefoot: [
    {
      ...STRIKE_CONTACT,
      torsoLeanDeg: -2,
      leftArmDeg: 40,
      leftForearmDeg: -10,
      rightArmDeg: -18,
      rightUpperArmPitchDeg: -20,
      rightLegDeg: 6, // abd -6
      rightThighPitchDeg: 38,
      rightShinPitchDeg: 30,
    },
    {
      ...STRIKE_FOLLOW,
      support: "left",
      airOffsetPx: 0,
      torsoLeanDeg: 3,
      leftArmDeg: 48,
      rightArmDeg: -20,
      rightLegDeg: 10, // abd -10
      rightThighPitchDeg: 40,
      rightShinPitchDeg: 30,
    },
  ] as readonly ArticulatedPoseSpec[],

  // 2.4.5 trivela: [0]=contact, [1]=follow, [2]=settle (lean -4)
  trivela: [
    {
      ...STRIKE_CONTACT,
      torsoLeanDeg: -10,
      headTiltDeg: 4,
      leftArmDeg: 60,
      leftUpperArmPitchDeg: -15,
      rightArmDeg: -10,
      rightUpperArmPitchDeg: -40,
      rightLegDeg: 8,
      rightKneeDeg: -8, // bend -8 (outward)
      rightThighPitchDeg: 38,
      rightShinPitchDeg: 34,
    },
    {
      ...STRIKE_FOLLOW,
      support: "air",
      airOffsetPx: 2,
      torsoLeanDeg: -12,
      headTiltDeg: 6,
      leftArmDeg: 60,
      rightArmDeg: -16,
      rightLegDeg: -12, // abd +12 whip outward
      rightThighPitchDeg: 55,
      rightShinPitchDeg: 45,
    },
    {
      ...STRIKE_SETTLE,
      torsoLeanDeg: -4,
    },
  ] as readonly ArticulatedPoseSpec[],

  // 2.4.5 rabona: [0]=contact, [1]=follow (right leg wraps behind plant leg!)
  rabona: [
    {
      ...STRIKE_CONTACT,
      torsoLeanDeg: -6,
      headOffsetX: -2,
      headTiltDeg: 6,
      leftArmDeg: 50,
      rightArmDeg: -30,
      rightUpperArmPitchDeg: -30,
      leftLegDeg: -4,
      leftLegOffsetX: 4,
      rightLegDeg: 2,
      rightLegOffsetX: -2,
      rightThighPitchDeg: 38,
      rightShinPitchDeg: 32,
      rabonaBehind: true,
    },
    {
      ...STRIKE_FOLLOW,
      support: "air",
      airOffsetPx: 2,
      torsoLeanDeg: -6,
      headOffsetX: -2,
      headTiltDeg: 8,
      leftArmDeg: 55,
      rightArmDeg: -26,
      rightLegDeg: 8,
      rightLegOffsetX: -8,
      rightThighPitchDeg: 55,
      rightShinPitchDeg: 45,
      rabonaBehind: true,
    },
  ] as readonly ArticulatedPoseSpec[],

  // 2.4.5 chestControl (2 frames)
  chestControl: [
    {
      support: "both",
      airOffsetPx: 0,
      torsoLeanDeg: -6,
      headTiltDeg: -6,
      leftArmDeg: 40,
      leftForearmPitchDeg: 30,
      rightArmDeg: -40,
      rightForearmPitchDeg: 30,
      leftLegDeg: 3,
      leftThighPitchDeg: 8,
      leftShinPitchDeg: -10,
      rightLegDeg: -3,
      rightThighPitchDeg: 8,
      rightShinPitchDeg: -10,
    },
    {
      support: "both",
      airOffsetPx: 0,
      torsoOffsetY: -1,
      torsoLeanDeg: -8,
      headTiltDeg: -8,
      leftArmDeg: 46,
      leftForearmPitchDeg: 34,
      rightArmDeg: -46,
      rightForearmPitchDeg: 34,
      leftLegDeg: 3,
      leftThighPitchDeg: 10,
      leftShinPitchDeg: -12,
      rightLegDeg: -3,
      rightThighPitchDeg: 10,
      rightShinPitchDeg: -12,
    },
  ] as readonly ArticulatedPoseSpec[],

  // 2.4.5 volley: [0]=contact, [1]=follow
  volley: [
    {
      ...STRIKE_CONTACT,
      bodyAngleDeg: -3,
      torsoLeanDeg: -6,
      rightLegDeg: 6,
      rightThighPitchDeg: 36,
      rightShinPitchDeg: 30,
    },
    STRIKE_FOLLOW,
  ] as readonly ArticulatedPoseSpec[],

  // 2.4.5 headerDive: [0]=takeoff (air 6), [1]=stretch (air 14), [2]=land (body 0)
  headerDive: [
    {
      support: "air",
      airOffsetPx: 6,
      angleLimitCategory: "header",
      bodyAngleDeg: 28,
      bodyOffsetX: 0,
      bodyOffsetY: -2,
      torsoLeanDeg: 6,
      headTiltDeg: -12,
      leftArmDeg: 36,
      rightArmDeg: -36,
      leftLegDeg: -18,
      leftKneeDeg: 20,
      rightLegDeg: 12,
      rightKneeDeg: 18,
    },
    {
      support: "air",
      airOffsetPx: 14,
      angleLimitCategory: "header",
      bodyAngleDeg: 65,
      bodyOffsetX: -2,
      bodyOffsetY: 6,
      torsoLeanDeg: 6,
      headTiltDeg: -18,
      leftArmDeg: 28,
      leftForearmDeg: 16,
      rightArmDeg: -28,
      rightForearmDeg: -16,
      leftLegDeg: -12,
      leftKneeDeg: 14,
      rightLegDeg: 10,
      rightKneeDeg: 16,
      hideBackNumber: true,
    },
    {
      support: "body",
      airOffsetPx: 0,
      angleLimitCategory: "header",
      bodyAngleDeg: 78,
      bodyOffsetX: -2,
      torsoLeanDeg: 4,
      headTiltDeg: -10,
      leftArmDeg: 40,
      leftForearmDeg: 20,
      rightArmDeg: -30,
      rightForearmDeg: -20,
      leftLegDeg: -10,
      leftKneeDeg: 16,
      rightLegDeg: 12,
      rightKneeDeg: 18,
      hideBackNumber: true,
    },
  ] as readonly ArticulatedPoseSpec[],

  // 2.6 Overhead scissor kick: 7 frames A0..A6, max |bodyAngle| <= 84° (never inverted!)
  acrobatic: [
    // A0 load: C-224 -> C-150
    {
      support: "both",
      airOffsetPx: 0,
      angleLimitCategory: "acrobatic",
      bodyAngleDeg: 0,
      torsoOffsetY: 3,
      torsoLeanDeg: -4,
      headTiltDeg: -8,
      leftArmDeg: 25,
      leftForearmPitchDeg: 40,
      rightArmDeg: -25,
      rightForearmPitchDeg: 40,
      leftLegDeg: 4,
      leftThighPitchDeg: 20,
      leftShinPitchDeg: -10,
      rightLegDeg: -4,
      rightThighPitchDeg: 20,
      rightShinPitchDeg: -10,
    },
    // A1 spring: C-150 -> C-83
    {
      support: "air",
      airOffsetPx: 10,
      angleLimitCategory: "acrobatic",
      bodyAngleDeg: -18,
      bodyOffsetY: -12,
      torsoLeanDeg: -6,
      headTiltDeg: 10,
      leftArmDeg: 40,
      leftForearmDeg: -20,
      rightArmDeg: -75,
      leftLegDeg: 4,
      leftThighPitchDeg: 10,
      rightLegDeg: -10,
      rightThighPitchDeg: -20,
      rightShinPitchDeg: -120,
    },
    // A2 layout: C-83 -> C
    {
      support: "air",
      airOffsetPx: 14,
      angleLimitCategory: "acrobatic",
      bodyAngleDeg: -50,
      bodyOffsetY: -16,
      torsoLeanDeg: -6,
      headTiltDeg: 14,
      leftArmDeg: 100,
      leftForearmDeg: -10,
      rightArmDeg: -30,
      rightUpperArmPitchDeg: -20,
      leftLegDeg: 30,
      leftKneeDeg: -30,
      rightLegDeg: -60,
      rightKneeDeg: 50,
      hideBackNumber: true,
    },
    // A3 contact: C -> 933 (right leg straight over the top! topmost cluster! boot ~(+12, -102))
    {
      support: "air",
      airOffsetPx: 14,
      angleLimitCategory: "acrobatic",
      bodyAngleDeg: -72,
      bodyOffsetY: -6,
      torsoLeanDeg: -4,
      headTiltDeg: 18,
      leftArmDeg: 110,
      leftForearmDeg: -15,
      rightArmDeg: -20,
      rightForearmDeg: 60,
      leftLegDeg: 28,
      leftKneeDeg: -25,
      rightLegDeg: -96,
      rightKneeDeg: 6,
      hideBackNumber: true,
    },
    // A4 follow: 933 -> 1033
    {
      support: "air",
      airOffsetPx: 12,
      angleLimitCategory: "acrobatic",
      bodyAngleDeg: -80,
      bodyOffsetY: 12,
      torsoLeanDeg: -2,
      headTiltDeg: 12,
      leftArmDeg: 120,
      leftForearmDeg: -10,
      rightArmDeg: -10,
      rightForearmDeg: 40,
      leftLegDeg: 10,
      leftKneeDeg: -35,
      rightLegDeg: -75,
      rightKneeDeg: 25,
      hideBackNumber: true,
    },
    // A5 land: 1033 -> 1173 (support body, rests cleanly on turf)
    {
      support: "body",
      airOffsetPx: 0,
      angleLimitCategory: "acrobatic",
      bodyAngleDeg: -84,
      torsoLeanDeg: -2,
      leftArmDeg: 95,
      leftForearmDeg: -40,
      rightArmDeg: -10,
      rightForearmDeg: 40,
      leftLegDeg: -20,
      leftKneeDeg: -40,
      rightLegDeg: 10,
      rightKneeDeg: 40,
      hideBackNumber: true,
    },
    // A6 rise: 1173 -> reaction
    {
      support: "body",
      airOffsetPx: 0,
      angleLimitCategory: "acrobatic",
      bodyAngleDeg: -20,
      torsoOffsetY: 8,
      torsoLeanDeg: -10,
      leftArmDeg: 60,
      leftForearmDeg: -50,
      rightArmDeg: -20,
      rightForearmDeg: 30,
      leftLegDeg: -6,
      leftKneeDeg: -50,
      rightLegDeg: 14,
      rightKneeDeg: 30,
    },
  ] as readonly ArticulatedPoseSpec[],

  // 2-frame intense low power crouch (meteor strike anticipation)
  auraCharge: [
    {
      support: "both",
      airOffsetPx: 0,
      bodyOffsetY: 3,
      torsoLeanDeg: -3,
      headTiltDeg: 4,
      leftArmDeg: 40,
      leftForearmDeg: -22,
      leftUpperArmPitchDeg: 10,
      leftForearmPitchDeg: 30,
      rightArmDeg: -40,
      rightForearmDeg: 22,
      rightUpperArmPitchDeg: 10,
      rightForearmPitchDeg: 30,
      leftLegDeg: 5,
      leftThighPitchDeg: 22,
      leftShinPitchDeg: -15,
      rightLegDeg: -5,
      rightThighPitchDeg: 22,
      rightShinPitchDeg: -15,
    },
    {
      support: "both",
      airOffsetPx: 0,
      bodyOffsetY: 4,
      torsoLeanDeg: 3,
      headTiltDeg: -4,
      leftArmDeg: 48,
      leftForearmDeg: -25,
      leftUpperArmPitchDeg: 12,
      leftForearmPitchDeg: 35,
      rightArmDeg: -48,
      rightForearmDeg: 25,
      rightUpperArmPitchDeg: 12,
      rightForearmPitchDeg: 35,
      leftLegDeg: 6,
      leftThighPitchDeg: 28,
      leftShinPitchDeg: -20,
      rightLegDeg: -6,
      rightThighPitchDeg: 28,
      rightShinPitchDeg: -20,
    },
  ] as readonly ArticulatedPoseSpec[],

  // 2-frame lean-back skied shot (contact boot lands at (+22 ± 3, -14 ± 3)!)
  leanBack: [
    {
      support: "left",
      airOffsetPx: 0,
      bodyAngleDeg: -3,
      torsoLeanDeg: -8,
      headTiltDeg: 6,
      leftArmDeg: 46,
      leftUpperArmPitchDeg: -15,
      rightArmDeg: -46,
      rightUpperArmPitchDeg: -15,
      leftLegDeg: 5,
      leftThighPitchDeg: 14,
      leftShinPitchDeg: 6,
      rightLegDeg: 8,
      rightThighPitchDeg: 38,
      rightShinPitchDeg: 32,
    },
    {
      support: "left",
      airOffsetPx: 0,
      bodyAngleDeg: -10,
      torsoLeanDeg: -10,
      headTiltDeg: 10,
      leftArmDeg: 50,
      leftUpperArmPitchDeg: -25,
      rightArmDeg: -50,
      rightUpperArmPitchDeg: -25,
      leftLegDeg: 5,
      leftThighPitchDeg: 10,
      rightLegDeg: 6,
      rightThighPitchDeg: 50,
      rightShinPitchDeg: 40,
    },
  ] as readonly ArticulatedPoseSpec[],

  // 2.4.6 celebrate_rise (r0 -> r1, smooth <=60° bridge from settle into run/jump!)
  celebrateRise: [
    {
      support: "both",
      airOffsetPx: 0,
      angleLimitCategory: "celebrate",
      bodyOffsetY: 2,
      leftArmDeg: 55,
      leftForearmDeg: -30,
      leftUpperArmPitchDeg: 10,
      rightArmDeg: -55,
      rightForearmDeg: 30,
      rightUpperArmPitchDeg: 10,
      leftLegDeg: 3,
      leftThighPitchDeg: 10,
      leftShinPitchDeg: -8,
      rightLegDeg: -3,
      rightThighPitchDeg: 10,
      rightShinPitchDeg: -8,
    },
    {
      support: "air",
      airOffsetPx: 4,
      angleLimitCategory: "celebrate",
      bodyOffsetY: -3,
      leftArmDeg: 110,
      leftForearmDeg: -10,
      rightArmDeg: -110,
      rightForearmDeg: 10,
      leftLegDeg: 3,
      leftThighPitchDeg: 5,
      leftShinPitchDeg: -30,
      rightLegDeg: -3,
      rightThighPitchDeg: 5,
      rightShinPitchDeg: -30,
    },
  ] as readonly ArticulatedPoseSpec[],

  // 2.4.6 celebrate_run (c0..c3: real stepping legs from run f0..f3 + fists aloft!)
  celebrateRun: RUN_FRAMES.map((runFrame, idx) => ({
    ...runFrame,
    angleLimitCategory: "celebrate" as const,
    torsoLeanDeg: idx === 0 ? -2 : idx === 2 ? 2 : 0,
    leftArmDeg: 145,
    leftForearmDeg: 10, // bend -10 -> fists out
    leftUpperArmPitchDeg: 0,
    leftForearmPitchDeg: 0,
    rightArmDeg: -145,
    rightForearmDeg: -10,
    rightUpperArmPitchDeg: 0,
    rightForearmPitchDeg: 0,
  })) as readonly ArticulatedPoseSpec[],

  // 2.4.6 celebrate (j0..j3: in-place jump loop, zero skating)
  celebrate: [
    {
      support: "air",
      airOffsetPx: 9,
      angleLimitCategory: "celebrate",
      bodyOffsetY: -6,
      leftArmDeg: 150,
      leftForearmDeg: 10,
      rightArmDeg: -150,
      rightForearmDeg: -10,
      leftLegDeg: 2,
      leftThighPitchDeg: 5,
      leftShinPitchDeg: -45,
      rightLegDeg: -2,
      rightThighPitchDeg: 5,
      rightShinPitchDeg: -45,
    },
    {
      support: "air",
      airOffsetPx: 4,
      angleLimitCategory: "celebrate",
      bodyOffsetY: -3,
      leftArmDeg: 148,
      rightArmDeg: -146,
      leftLegDeg: 2,
      leftThighPitchDeg: 5,
      leftShinPitchDeg: -30,
      rightLegDeg: -2,
      rightThighPitchDeg: 5,
      rightShinPitchDeg: -30,
    },
    {
      support: "both",
      airOffsetPx: 0,
      angleLimitCategory: "celebrate",
      bodyOffsetY: 2,
      leftArmDeg: 142,
      rightArmDeg: -142,
      leftLegDeg: 2,
      leftThighPitchDeg: 12,
      leftShinPitchDeg: -10,
      rightLegDeg: -2,
      rightThighPitchDeg: 12,
      rightShinPitchDeg: -10,
    },
    {
      support: "both",
      airOffsetPx: 0,
      angleLimitCategory: "celebrate",
      leftArmDeg: 146,
      rightArmDeg: -148,
      leftLegDeg: 2,
      rightLegDeg: -2,
    },
  ] as readonly ArticulatedPoseSpec[],

  // 2.4.6 dejected (d0 drop -> d1 raise -> d2 hands on head, <=60° per limb step!)
  dejected: [
    {
      support: "both",
      airOffsetPx: 0,
      angleLimitCategory: "dejected",
      torsoOffsetY: 1,
      headOffsetY: 2,
      leftArmDeg: 12,
      leftForearmDeg: 15,
      rightArmDeg: -12,
      rightForearmDeg: -15,
      leftLegDeg: 3,
      rightLegDeg: -3,
    },
    {
      support: "both",
      airOffsetPx: 0,
      angleLimitCategory: "dejected",
      torsoOffsetY: 1,
      headOffsetY: 2,
      leftArmDeg: 64,
      leftForearmDeg: 70,
      leftUpperArmPitchDeg: -20,
      rightArmDeg: -64,
      rightForearmDeg: -70,
      rightUpperArmPitchDeg: -20,
      leftLegDeg: 3,
      rightLegDeg: -3,
    },
    {
      support: "both",
      airOffsetPx: 0,
      angleLimitCategory: "dejected",
      torsoOffsetY: 2,
      headOffsetY: 3,
      leftArmDeg: 112,
      leftForearmDeg: 125,
      leftUpperArmPitchDeg: -25,
      rightArmDeg: -112,
      rightForearmDeg: -125,
      rightUpperArmPitchDeg: -25,
      leftLegDeg: 3,
      rightLegDeg: -3,
    },
  ] as readonly ArticulatedPoseSpec[],

  // 4-frame swagger walk-off celebration (used on No-Look Rabona!)
  walkFront: [
    {
      support: "left",
      airOffsetPx: 0,
      torsoLeanDeg: -3,
      headTiltDeg: -3,
      leftArmDeg: 34,
      leftForearmDeg: -12,
      leftUpperArmPitchDeg: -15,
      rightArmDeg: -24,
      rightForearmDeg: 10,
      rightUpperArmPitchDeg: 20,
      leftLegDeg: 3,
      leftThighPitchDeg: 4,
      leftShinPitchDeg: 0,
      rightLegDeg: -2,
      rightThighPitchDeg: -10,
      rightShinPitchDeg: -65,
    },
    {
      support: "both",
      airOffsetPx: 0,
      torsoLeanDeg: 0,
      headTiltDeg: 0,
      leftArmDeg: 28,
      rightArmDeg: -28,
      leftLegDeg: 3,
      rightLegDeg: -3,
    },
    {
      support: "right",
      airOffsetPx: 0,
      torsoLeanDeg: 3,
      headTiltDeg: 3,
      leftArmDeg: 24,
      leftForearmDeg: -10,
      leftUpperArmPitchDeg: 20,
      rightArmDeg: -34,
      rightForearmDeg: 12,
      rightUpperArmPitchDeg: -15,
      leftLegDeg: 2,
      leftThighPitchDeg: -10,
      leftShinPitchDeg: -65,
      rightLegDeg: -3,
      rightThighPitchDeg: 4,
      rightShinPitchDeg: 0,
    },
    {
      support: "both",
      airOffsetPx: 0,
      torsoLeanDeg: 0,
      headTiltDeg: 0,
      leftArmDeg: 30,
      rightArmDeg: -30,
      leftLegDeg: 3,
      rightLegDeg: -3,
    },
  ] as readonly ArticulatedPoseSpec[],
} as const;

export type StrikerCycleKey = keyof typeof STRIKER_POSE_CYCLES;

/**
 * Adapts a human striker pose for the stout grizzly Bear rig (§2.4.7):
 * - Enforces stricter bear lateral leg/knee/offset caps
 * - Scales non-celebration upper-arm abduction by 0.8 (max 50°) to eliminate chicken-wings
 * - Keeps pitches identical (foreshortening is a camera effect, not anatomical)
 * - Adjusts contact abduction slightly outward so Bear's kickBoot matches (+22 ± 3, -14 ± 3)!
 */
export function adaptPoseForBear(
  pose: ArticulatedPoseSpec,
  options: { readonly isContactFrame?: boolean } = {}
): ArticulatedPoseSpec {
  const cat = pose.angleLimitCategory ?? "normal";
  const legExempt = cat === "acrobatic" || cat === "header";
  const armExempt = cat === "celebrate" || cat === "dejected" || cat === "acrobatic";

  const clampAbs = (val: number | undefined, limit: number): number | undefined =>
    val === undefined ? undefined : Math.max(-limit, Math.min(limit, val));

  const support = pose.support ?? "both";
  const leftMaxLeg = support === "left" || support === "both" ? 6 : 8;
  const rightMaxLeg = support === "right" || support === "both" ? 6 : 8;

  const scaleArm = (val: number | undefined): number | undefined => {
    if (val === undefined) return undefined;
    if (armExempt) return val;
    const scaled = Math.round(val * 0.8);
    return Math.max(-50, Math.min(50, scaled));
  };

  let rightLegDeg = legExempt
    ? pose.rightLegDeg
    : clampAbs(pose.rightLegDeg, rightMaxLeg);

  // Bear natural right boot is at +19.3 vs human +24.1; nudge contact abduction slightly outward
  if (options.isContactFrame) {
    rightLegDeg = Math.max(-8, Math.min(8, (rightLegDeg ?? 0) - 6));
  }

  return {
    ...pose,
    leftArmDeg: scaleArm(pose.leftArmDeg),
    rightArmDeg: scaleArm(pose.rightArmDeg),
    leftForearmDeg: armExempt ? pose.leftForearmDeg : clampAbs(pose.leftForearmDeg, 25),
    rightForearmDeg: armExempt ? pose.rightForearmDeg : clampAbs(pose.rightForearmDeg, 25),
    leftLegDeg: legExempt ? pose.leftLegDeg : clampAbs(pose.leftLegDeg, leftMaxLeg),
    rightLegDeg,
    leftKneeDeg: legExempt ? pose.leftKneeDeg : clampAbs(pose.leftKneeDeg, 14),
    rightKneeDeg: legExempt ? pose.rightKneeDeg : clampAbs(pose.rightKneeDeg, 14),
    leftLegOffsetX: legExempt ? pose.leftLegOffsetX : clampAbs(pose.leftLegOffsetX, 8),
    rightLegOffsetX: legExempt ? pose.rightLegOffsetX : clampAbs(pose.rightLegOffsetX, 8),
  };
}

export function getStrikerPoseCyclesForRig(
  rigKind: "striker" | "bear"
): typeof STRIKER_POSE_CYCLES {
  if (rigKind === "striker") {
    return STRIKER_POSE_CYCLES;
  }
  const contactKeys = new Set<StrikerCycleKey>([
    "strike",
    "sidefoot",
    "trivela",
    "rabona",
    "volley",
    "leanBack",
  ]);
  const mapped = {} as Record<StrikerCycleKey, readonly ArticulatedPoseSpec[]>;
  for (const key of Object.keys(STRIKER_POSE_CYCLES) as StrikerCycleKey[]) {
    mapped[key] = STRIKER_POSE_CYCLES[key].map((pose, idx) =>
      adaptPoseForBear(pose, {
        isContactFrame: contactKeys.has(key) && idx === 0,
      })
    );
  }
  return mapped as typeof STRIKER_POSE_CYCLES;
}

// ============================================================================
// Goalkeeper Pose Definitions (Spec §2.7: launch, stretch, stretchReach, fall, land, beaten[2], recover)
// ============================================================================

export const KEEPER_POSE_CYCLES = {
  // 4-frame energetic side-to-side on-toes goalie bounce
  ready: [
    {
      support: "both",
      bodyOffsetX: -2,
      bodyOffsetY: 0,
      torsoLeanDeg: -3,
      headTiltDeg: 3,
      leftArmDeg: 14,
      leftForearmDeg: -18,
      rightArmDeg: -10,
      rightForearmDeg: 14,
      leftLegDeg: -4,
      rightLegDeg: 4,
    },
    {
      support: "both",
      bodyOffsetX: 0,
      bodyOffsetY: -1,
      torsoLeanDeg: 0,
      headTiltDeg: 0,
      leftArmDeg: 22,
      leftForearmDeg: -24,
      rightArmDeg: -22,
      rightForearmDeg: 24,
      leftLegDeg: -6,
      rightLegDeg: 6,
    },
    {
      support: "both",
      bodyOffsetX: 2,
      bodyOffsetY: 0,
      torsoLeanDeg: 3,
      headTiltDeg: -3,
      leftArmDeg: 10,
      leftForearmDeg: -14,
      rightArmDeg: -14,
      rightForearmDeg: 18,
      leftLegDeg: -4,
      rightLegDeg: 4,
    },
    {
      support: "both",
      bodyOffsetX: 0,
      bodyOffsetY: 1,
      torsoLeanDeg: 0,
      headTiltDeg: 0,
      leftArmDeg: 8,
      leftForearmDeg: -10,
      rightArmDeg: -8,
      rightForearmDeg: 10,
      leftLegDeg: -8,
      rightLegDeg: 8,
    },
  ] as readonly ArticulatedPoseSpec[],

  // 1-frame deep tense pre-shot crouch
  set: [
    {
      support: "both",
      bodyOffsetY: 4,
      torsoLeanDeg: 0,
      headTiltDeg: 0,
      headOffsetY: 2,
      leftArmDeg: 24,
      leftForearmDeg: -28,
      rightArmDeg: -24,
      rightForearmDeg: 28,
      leftLegDeg: -14,
      leftKneeDeg: 16,
      rightLegDeg: 14,
      rightKneeDeg: -16,
    },
  ] as readonly ArticulatedPoseSpec[],

  // 4-frame sprinting-out stride
  rush: [
    {
      support: "left",
      bodyOffsetY: 0,
      torsoLeanDeg: 6,
      headTiltDeg: -4,
      leftArmDeg: 34,
      leftForearmDeg: -20,
      rightArmDeg: 14,
      rightForearmDeg: -16,
      leftLegDeg: 10,
      rightLegDeg: -22,
      rightKneeDeg: 24,
      rightLegOffsetY: -4,
    },
    {
      support: "air",
      airOffsetPx: 2,
      bodyOffsetY: -2,
      torsoLeanDeg: 4,
      headTiltDeg: -2,
      leftArmDeg: 14,
      leftForearmDeg: -14,
      rightArmDeg: -14,
      rightForearmDeg: 14,
      leftLegDeg: -8,
      rightLegDeg: 10,
    },
    {
      support: "right",
      bodyOffsetY: 0,
      torsoLeanDeg: -6,
      headTiltDeg: 4,
      leftArmDeg: -14,
      leftForearmDeg: 16,
      rightArmDeg: -34,
      rightForearmDeg: 20,
      leftLegDeg: 22,
      leftKneeDeg: -24,
      leftLegOffsetY: -4,
      rightLegDeg: -10,
    },
    {
      support: "air",
      airOffsetPx: 2,
      bodyOffsetY: -2,
      torsoLeanDeg: -4,
      headTiltDeg: 2,
      leftArmDeg: -12,
      leftForearmDeg: 12,
      rightArmDeg: 12,
      rightForearmDeg: -12,
      leftLegDeg: -10,
      rightLegDeg: 8,
    },
  ] as readonly ArticulatedPoseSpec[],

  // 3-frame low dives: [0] launch (grounded both) -> [1] stretch (air) -> [2] stretchReach (+6° abd, air)
  diveLowLeft: [
    {
      support: "both",
      bodyAngleDeg: -38,
      bodyOffsetX: -4,
      bodyOffsetY: 4,
      torsoLeanDeg: -6,
      headTiltDeg: 10,
      leftArmDeg: 112,
      leftForearmDeg: 10,
      rightArmDeg: -102,
      rightForearmDeg: -12,
      leftLegDeg: -16,
      leftKneeDeg: 20,
      rightLegDeg: 14,
      zOrder: ["rightLeg", "leftLeg", "torso", "head", "rightArm", "leftArm"],
    },
    {
      support: "air",
      airOffsetPx: 0,
      bodyAngleDeg: -75,
      bodyOffsetX: -6,
      bodyOffsetY: 6,
      torsoLeanDeg: -4,
      headTiltDeg: 14,
      leftArmDeg: 138,
      leftForearmDeg: 12,
      rightArmDeg: -134,
      rightForearmDeg: -14,
      leftLegDeg: -12,
      rightLegDeg: 18,
      zOrder: ["rightLeg", "leftLeg", "torso", "head", "rightArm", "leftArm"],
    },
    {
      support: "air",
      airOffsetPx: 0,
      bodyAngleDeg: -77,
      bodyOffsetX: -7,
      bodyOffsetY: 6,
      torsoLeanDeg: -4,
      headTiltDeg: 14,
      leftArmDeg: 144,
      leftForearmDeg: 12,
      rightArmDeg: -140,
      rightForearmDeg: -14,
      leftLegDeg: -10,
      rightLegDeg: 20,
      zOrder: ["rightLeg", "leftLeg", "torso", "head", "rightArm", "leftArm"],
    },
  ] as readonly ArticulatedPoseSpec[],

  diveLowRight: [
    {
      support: "both",
      bodyAngleDeg: 38,
      bodyOffsetX: 4,
      bodyOffsetY: 4,
      torsoLeanDeg: 6,
      headTiltDeg: -10,
      leftArmDeg: 102,
      leftForearmDeg: 12,
      rightArmDeg: -112,
      rightForearmDeg: -10,
      leftLegDeg: -14,
      rightLegDeg: 16,
      rightKneeDeg: -20,
      zOrder: ["leftLeg", "rightLeg", "torso", "head", "leftArm", "rightArm"],
    },
    {
      support: "air",
      airOffsetPx: 0,
      bodyAngleDeg: 75,
      bodyOffsetX: 6,
      bodyOffsetY: 6,
      torsoLeanDeg: 4,
      headTiltDeg: -14,
      leftArmDeg: 134,
      leftForearmDeg: 14,
      rightArmDeg: -138,
      rightForearmDeg: -12,
      leftLegDeg: -18,
      rightLegDeg: 12,
      zOrder: ["leftLeg", "rightLeg", "torso", "head", "leftArm", "rightArm"],
    },
    {
      support: "air",
      airOffsetPx: 0,
      bodyAngleDeg: 77,
      bodyOffsetX: 7,
      bodyOffsetY: 6,
      torsoLeanDeg: 4,
      headTiltDeg: -14,
      leftArmDeg: 140,
      leftForearmDeg: 14,
      rightArmDeg: -144,
      rightForearmDeg: -12,
      leftLegDeg: -20,
      rightLegDeg: 10,
      zOrder: ["leftLeg", "rightLeg", "torso", "head", "leftArm", "rightArm"],
    },
  ] as readonly ArticulatedPoseSpec[],

  // 3-frame high dives: [0] launch -> [1] stretch -> [2] stretchReach (+6° abd)
  diveHighLeft: [
    {
      support: "both",
      bodyAngleDeg: -26,
      bodyOffsetX: -3,
      bodyOffsetY: -2,
      torsoLeanDeg: -6,
      headTiltDeg: 8,
      leftArmDeg: 118,
      leftForearmDeg: 8,
      rightArmDeg: -108,
      rightForearmDeg: -10,
      leftLegDeg: -14,
      leftKneeDeg: 18,
      rightLegDeg: 16,
      zOrder: ["rightLeg", "leftLeg", "torso", "head", "rightArm", "leftArm"],
    },
    {
      support: "air",
      airOffsetPx: 0,
      bodyAngleDeg: -52,
      bodyOffsetX: -6,
      bodyOffsetY: -4,
      torsoLeanDeg: -6,
      headTiltDeg: 12,
      leftArmDeg: 146,
      leftForearmDeg: 10,
      rightArmDeg: -132,
      rightForearmDeg: -12,
      leftLegDeg: -14,
      rightLegDeg: 20,
      zOrder: ["rightLeg", "leftLeg", "torso", "head", "rightArm", "leftArm"],
    },
    {
      support: "air",
      airOffsetPx: 0,
      bodyAngleDeg: -55,
      bodyOffsetX: -7,
      bodyOffsetY: -4,
      torsoLeanDeg: -6,
      headTiltDeg: 12,
      leftArmDeg: 152,
      leftForearmDeg: 10,
      rightArmDeg: -138,
      rightForearmDeg: -12,
      leftLegDeg: -12,
      rightLegDeg: 22,
      zOrder: ["rightLeg", "leftLeg", "torso", "head", "rightArm", "leftArm"],
    },
  ] as readonly ArticulatedPoseSpec[],

  diveHighRight: [
    {
      support: "both",
      bodyAngleDeg: 26,
      bodyOffsetX: 3,
      bodyOffsetY: -2,
      torsoLeanDeg: 6,
      headTiltDeg: -8,
      leftArmDeg: 108,
      leftForearmDeg: 10,
      rightArmDeg: -118,
      rightForearmDeg: -8,
      leftLegDeg: -16,
      rightLegDeg: 14,
      rightKneeDeg: -18,
      zOrder: ["leftLeg", "rightLeg", "torso", "head", "leftArm", "rightArm"],
    },
    {
      support: "air",
      airOffsetPx: 0,
      bodyAngleDeg: 52,
      bodyOffsetX: 6,
      bodyOffsetY: -4,
      torsoLeanDeg: 6,
      headTiltDeg: -12,
      leftArmDeg: 132,
      leftForearmDeg: 12,
      rightArmDeg: -146,
      rightForearmDeg: -10,
      leftLegDeg: -20,
      rightLegDeg: 14,
      zOrder: ["leftLeg", "rightLeg", "torso", "head", "leftArm", "rightArm"],
    },
    {
      support: "air",
      airOffsetPx: 0,
      bodyAngleDeg: 55,
      bodyOffsetX: 7,
      bodyOffsetY: -4,
      torsoLeanDeg: 6,
      headTiltDeg: -12,
      leftArmDeg: 138,
      leftForearmDeg: 12,
      rightArmDeg: -152,
      rightForearmDeg: -10,
      leftLegDeg: -22,
      rightLegDeg: 12,
      zOrder: ["leftLeg", "rightLeg", "torso", "head", "leftArm", "rightArm"],
    },
  ] as readonly ArticulatedPoseSpec[],

  // §2.7 dive_fall (airborne descent after apex)
  diveFallLowLeft: [
    {
      support: "air",
      airOffsetPx: 0,
      bodyAngleDeg: -82,
      bodyOffsetX: -6,
      torsoLeanDeg: -4,
      headTiltDeg: 14,
      leftArmDeg: 128,
      leftForearmDeg: 12,
      rightArmDeg: -124,
      rightForearmDeg: -14,
      leftLegDeg: -12,
      leftKneeDeg: 20,
      rightLegDeg: 16,
      rightKneeDeg: 20,
      zOrder: ["rightLeg", "leftLeg", "torso", "head", "rightArm", "leftArm"],
    },
  ] as readonly ArticulatedPoseSpec[],

  diveFallLowRight: [
    {
      support: "air",
      airOffsetPx: 0,
      bodyAngleDeg: 82,
      bodyOffsetX: 6,
      torsoLeanDeg: 4,
      headTiltDeg: -14,
      leftArmDeg: 124,
      leftForearmDeg: 14,
      rightArmDeg: -128,
      rightForearmDeg: -12,
      leftLegDeg: -16,
      leftKneeDeg: -20,
      rightLegDeg: 12,
      rightKneeDeg: -20,
      zOrder: ["leftLeg", "rightLeg", "torso", "head", "leftArm", "rightArm"],
    },
  ] as readonly ArticulatedPoseSpec[],

  diveFallHighLeft: [
    {
      support: "air",
      airOffsetPx: 0,
      bodyAngleDeg: -70,
      bodyOffsetX: -6,
      torsoLeanDeg: -4,
      headTiltDeg: 12,
      leftArmDeg: 136,
      leftForearmDeg: 10,
      rightArmDeg: -122,
      rightForearmDeg: -12,
      leftLegDeg: -14,
      leftKneeDeg: 20,
      rightLegDeg: 18,
      rightKneeDeg: 20,
      zOrder: ["rightLeg", "leftLeg", "torso", "head", "rightArm", "leftArm"],
    },
  ] as readonly ArticulatedPoseSpec[],

  diveFallHighRight: [
    {
      support: "air",
      airOffsetPx: 0,
      bodyAngleDeg: 70,
      bodyOffsetX: 6,
      torsoLeanDeg: 4,
      headTiltDeg: -12,
      leftArmDeg: 122,
      leftForearmDeg: 12,
      rightArmDeg: -136,
      rightForearmDeg: -10,
      leftLegDeg: -18,
      leftKneeDeg: -20,
      rightLegDeg: 14,
      rightKneeDeg: -20,
      zOrder: ["leftLeg", "rightLeg", "torso", "head", "leftArm", "rightArm"],
    },
  ] as readonly ArticulatedPoseSpec[],

  // §2.7 dive_land (support: body -> auto-grounded ON the turf, never hovering at waist height!)
  diveLandLowLeft: [
    {
      support: "body",
      airOffsetPx: 0,
      bodyAngleDeg: -88,
      bodyOffsetX: -6,
      torsoLeanDeg: -2,
      headTiltDeg: 10,
      leftArmDeg: 145,
      leftForearmDeg: 8,
      rightArmDeg: -135,
      rightForearmDeg: -10,
      leftLegDeg: -10,
      leftKneeDeg: 15,
      rightLegDeg: 14,
      rightKneeDeg: 15,
      zOrder: ["rightLeg", "leftLeg", "torso", "head", "rightArm", "leftArm"],
    },
  ] as readonly ArticulatedPoseSpec[],

  diveLandLowRight: [
    {
      support: "body",
      airOffsetPx: 0,
      bodyAngleDeg: 88,
      bodyOffsetX: 6,
      torsoLeanDeg: 2,
      headTiltDeg: -10,
      leftArmDeg: 135,
      leftForearmDeg: 10,
      rightArmDeg: -145,
      rightForearmDeg: -8,
      leftLegDeg: -14,
      leftKneeDeg: -15,
      rightLegDeg: 10,
      rightKneeDeg: -15,
      zOrder: ["leftLeg", "rightLeg", "torso", "head", "leftArm", "rightArm"],
    },
  ] as readonly ArticulatedPoseSpec[],

  diveLandHighLeft: [
    {
      support: "body",
      airOffsetPx: 0,
      bodyAngleDeg: -86,
      bodyOffsetX: -6,
      torsoLeanDeg: -2,
      headTiltDeg: 12,
      leftArmDeg: 142,
      leftForearmDeg: 8,
      rightArmDeg: -132,
      rightForearmDeg: -10,
      leftLegDeg: -12,
      leftKneeDeg: 15,
      rightLegDeg: 16,
      rightKneeDeg: 15,
      zOrder: ["rightLeg", "leftLeg", "torso", "head", "rightArm", "leftArm"],
    },
  ] as readonly ArticulatedPoseSpec[],

  diveLandHighRight: [
    {
      support: "body",
      airOffsetPx: 0,
      bodyAngleDeg: 86,
      bodyOffsetX: 6,
      torsoLeanDeg: 2,
      headTiltDeg: -12,
      leftArmDeg: 132,
      leftForearmDeg: 10,
      rightArmDeg: -142,
      rightForearmDeg: -8,
      leftLegDeg: -16,
      leftKneeDeg: -15,
      rightLegDeg: 12,
      rightKneeDeg: -15,
      zOrder: ["leftLeg", "rightLeg", "torso", "head", "leftArm", "rightArm"],
    },
  ] as readonly ArticulatedPoseSpec[],

  // Full-stretch fingertip parry save (apex window only)
  saveLeft: [
    {
      support: "air",
      airOffsetPx: 0,
      bodyAngleDeg: -56,
      bodyOffsetX: -7,
      bodyOffsetY: -4,
      torsoLeanDeg: -6,
      headTiltDeg: 14,
      leftArmDeg: 152,
      leftForearmDeg: 8,
      rightArmDeg: -138,
      rightForearmDeg: -10,
      leftLegDeg: -16,
      rightLegDeg: 24,
      zOrder: ["rightLeg", "leftLeg", "torso", "head", "rightArm", "leftArm"],
    },
  ] as readonly ArticulatedPoseSpec[],

  saveRight: [
    {
      support: "air",
      airOffsetPx: 0,
      bodyAngleDeg: 56,
      bodyOffsetX: 7,
      bodyOffsetY: -4,
      torsoLeanDeg: 6,
      headTiltDeg: -14,
      leftArmDeg: 138,
      leftForearmDeg: 10,
      rightArmDeg: -152,
      rightForearmDeg: -8,
      leftLegDeg: -24,
      rightLegDeg: 16,
      zOrder: ["leftLeg", "rightLeg", "torso", "head", "leftArm", "rightArm"],
    },
  ] as readonly ArticulatedPoseSpec[],

  // Explosive two-hand upward/outward deflection parry
  parry: [
    {
      support: "air",
      airOffsetPx: 2,
      bodyOffsetY: -4,
      torsoLeanDeg: 0,
      headTiltDeg: -4,
      leftArmDeg: 112,
      leftForearmDeg: -14,
      rightArmDeg: -112,
      rightForearmDeg: 14,
      leftLegDeg: -10,
      rightLegDeg: 10,
      zOrder: ["leftLeg", "rightLeg", "torso", "head", "leftArm", "rightArm"],
    },
  ] as readonly ArticulatedPoseSpec[],

  // §2.7 beaten: [0] head down (300ms) -> [1] head up (hold), support body (on turf!)
  beatenLeft: [
    {
      support: "body",
      airOffsetPx: 0,
      bodyAngleDeg: -84,
      bodyOffsetX: -5,
      torsoLeanDeg: 6,
      headTiltDeg: 18,
      leftArmDeg: 86,
      leftForearmDeg: 28,
      rightArmDeg: -74,
      rightForearmDeg: -24,
      leftLegDeg: -22,
      leftKneeDeg: 32,
      rightLegDeg: 12,
      rightKneeDeg: 24,
    },
    {
      support: "body",
      airOffsetPx: 0,
      bodyAngleDeg: -84,
      bodyOffsetX: -5,
      torsoLeanDeg: 2,
      headTiltDeg: -8,
      leftArmDeg: 80,
      leftForearmDeg: 24,
      rightArmDeg: -70,
      rightForearmDeg: -20,
      leftLegDeg: -20,
      leftKneeDeg: 30,
      rightLegDeg: 14,
      rightKneeDeg: 22,
    },
  ] as readonly ArticulatedPoseSpec[],

  beatenRight: [
    {
      support: "body",
      airOffsetPx: 0,
      bodyAngleDeg: 84,
      bodyOffsetX: 5,
      torsoLeanDeg: -6,
      headTiltDeg: -18,
      leftArmDeg: 74,
      leftForearmDeg: 24,
      rightArmDeg: -86,
      rightForearmDeg: -28,
      leftLegDeg: -12,
      leftKneeDeg: -24,
      rightLegDeg: 22,
      rightKneeDeg: -32,
    },
    {
      support: "body",
      airOffsetPx: 0,
      bodyAngleDeg: 84,
      bodyOffsetX: 5,
      torsoLeanDeg: -2,
      headTiltDeg: 8,
      leftArmDeg: 70,
      leftForearmDeg: 20,
      rightArmDeg: -80,
      rightForearmDeg: -24,
      leftLegDeg: -14,
      leftKneeDeg: -22,
      rightLegDeg: 20,
      rightKneeDeg: -30,
    },
  ] as readonly ArticulatedPoseSpec[],

  // Pushing back up onto knees/feet (support: body -> rests on turf!)
  recover: [
    {
      support: "body",
      airOffsetPx: 0,
      bodyAngleDeg: 10,
      torsoLeanDeg: -8,
      headTiltDeg: 6,
      headOffsetY: 2,
      leftArmDeg: 34,
      leftForearmDeg: -42,
      rightArmDeg: -34,
      rightForearmDeg: 42,
      leftLegDeg: -24,
      leftKneeDeg: 36,
      rightLegDeg: 20,
      rightKneeDeg: -32,
    },
  ] as readonly ArticulatedPoseSpec[],
} as const;

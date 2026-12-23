/**
 * PB05c S5: face stamps for the hybrid Back-View (moved verbatim from the lab
 * `src/prototypes/animation-lab/arcadeAB/faceOverlay.ts`, spec §1.2). Pure: the stamps only write
 * pixels into a caller-owned `PixelBuffer`. The lab keeps its front-celebration composites
 * (`composeFront*`, D4) and re-exports everything below.
 */
import type { PixelBuffer } from "../pixelArtFactory";
import type { KeeperSizeBucket } from "../pitchProjection";
import { hexToRgb } from "../stagePalette";
import type { StrikerSmallFrame } from "../strikerSmall";
import type { NpcFaceState, StrikerFaceState } from "./types";

/** Exact allowed face palette hexes (§2.3 & §2.5, Option A hexes only). */
export const HYBRID_FACE_HEX = {
  ink: "#0E1528",
  eyeWhite: "#F9F9F6",
  humanBrow: "#120D0D",
  bearBrow: "#4A2A22",
  mouth: "#3C1628",
  focusMouth: "#8E4D48",
  teeth: "#F9F9F6",
  blush: "#F49A6A",
  bearEye: "#1A1014",
  bearGlint: "#F4F2E8",
  skinShadow: "#8E4D48",
  skinBase: "#BF785B",
  skinLight: "#D2B08C",
  bearFurShadow: "#4A2A22",
  bearFurBase: "#6E3F2A",
  bearFurLight: "#94603A",
  jerseyShadow: "#B42C1D",
  jerseyBase: "#E84C3D",
  jerseyLight: "#F49A6A",
  shortsBase: "#293A5F",
  shortsShadow: "#1B1E3E",
} as const;

export const ALLOWED_FACE_OVERLAY_HEXES: ReadonlySet<string> = new Set(
  Object.values(HYBRID_FACE_HEX)
);

export interface FaceAnchor {
  readonly fx: number;
  readonly fy: number;
  readonly headMinX: number;
  readonly headMaxX: number;
  readonly headMinY: number;
  readonly headMaxY: number;
  readonly foundSkinComponent: boolean;
}

const HUMAN_SKIN_RGBS = [
  hexToRgb("#8E4D48"),
  hexToRgb("#BF785B"),
  hexToRgb("#D2B08C"),
  hexToRgb("#E6DEC8"),
  hexToRgb("#C88A6B"),
  hexToRgb("#9A5E3A"),
  hexToRgb("#CC7F48"),
  hexToRgb("#F2BF94"),
] as const;

const BEAR_MUZZLE_RGBS = [
  hexToRgb("#3E2826"),
  hexToRgb("#2A1A1C"),
  hexToRgb("#1A1014"),
  hexToRgb("#B58A55"),
  hexToRgb("#D2B47E"),
] as const;

function colorDistSq(
  r: number,
  g: number,
  b: number,
  ref: { readonly r: number; readonly g: number; readonly b: number }
): number {
  const dr = r - ref.r;
  const dg = g - ref.g;
  const db = b - ref.b;
  return dr * dr + dg * dg + db * db;
}

function isNearAnyRgb(
  r: number,
  g: number,
  b: number,
  refs: ReadonlyArray<{ readonly r: number; readonly g: number; readonly b: number }>,
  maxDistSq = 1200
): boolean {
  for (const ref of refs) {
    if (colorDistSq(r, g, b, ref) <= maxDistSq) return true;
  }
  return false;
}

/**
 * Auto-detects the face anchor `(fx, fy)` on a pre-squash Option A striker/bear
 * or NPC PixelBuffer (§2.2). No hand-placed coordinate tables required.
 */
export function detectFaceAnchor(
  buf: PixelBuffer,
  isBear: boolean
): FaceAnchor {
  const { width, height, data } = buf;
  let minX = width;
  let maxX = -1;
  let minY = height;
  let maxY = -1;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if ((data[(y * width + x) * 4 + 3] ?? 0) >= 128) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return {
      fx: Math.floor(width / 2),
      fy: Math.floor(height / 3),
      headMinX: 0,
      headMaxX: width - 1,
      headMinY: 0,
      headMaxY: height - 1,
      foundSkinComponent: false,
    };
  }

  const spriteH = maxY - minY + 1;
  const headMaxY = minY + Math.max(8, Math.round(spriteH * 0.24));

  let headMinX = width;
  let headMaxX = -1;
  for (let y = minY; y <= headMaxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      if ((data[(y * width + x) * 4 + 3] ?? 0) >= 128) {
        if (x < headMinX) headMinX = x;
        if (x > headMaxX) headMaxX = x;
      }
    }
  }
  if (headMaxX < headMinX) {
    headMinX = minX;
    headMaxX = maxX;
  }

  // Search for skin component (human) or muzzle component (bear) inside head band
  let fMinX = width;
  let fMaxX = -1;
  let fMinY = height;
  let fMaxY = -1;
  const refs = isBear ? BEAR_MUZZLE_RGBS : HUMAN_SKIN_RGBS;
  const searchTop = isBear ? minY + 4 : minY + 2;
  const searchBot = Math.min(maxY, headMaxY + 2);

  for (let y = searchTop; y <= searchBot; y += 1) {
    for (let x = headMinX; x <= headMaxX; x += 1) {
      const idx = (y * width + x) * 4;
      if ((data[idx + 3] ?? 0) < 128) continue;
      if (isNearAnyRgb(data[idx]!, data[idx + 1]!, data[idx + 2]!, refs, isBear ? 900 : 1400)) {
        if (x < fMinX) fMinX = x;
        if (x > fMaxX) fMaxX = x;
        if (y < fMinY) fMinY = y;
        if (y > fMaxY) fMaxY = y;
      }
    }
  }

  if (fMaxX >= fMinX && fMaxY >= fMinY) {
    const fx = Math.round((fMinX + fMaxX) / 2);
    const fy = isBear ? Math.max(minY + 3, fMinY - 4) : fMinY;
    return {
      fx,
      fy,
      headMinX,
      headMaxX,
      headMinY: minY,
      headMaxY,
      foundSkinComponent: true,
    };
  }

  return {
    fx: Math.round((headMinX + headMaxX) / 2),
    fy: minY + Math.max(3, Math.round((headMaxY - minY) * 0.34)),
    headMinX,
    headMaxX,
    headMinY: minY,
    headMaxY,
    foundSkinComponent: false,
  };
}

function setFacePixel(buf: PixelBuffer, x: number, y: number, hex: string): void {
  const ix = Math.round(x);
  const iy = Math.round(y);
  // Only paint inside existing opaque head pixels (never float pixels outside the head!)
  if (!buf.hasPixel(ix, iy)) return;
  buf.setPixel(ix, iy, hex);
}

function fillFaceRect(
  buf: PixelBuffer,
  x: number,
  y: number,
  w: number,
  h: number,
  hex: string
): void {
  const x0 = Math.round(x);
  const y0 = Math.round(y);
  for (let py = 0; py < h; py += 1) {
    for (let px = 0; px < w; px += 1) {
      setFacePixel(buf, x0 + px, y0 + py, hex);
    }
  }
}

/**
 * Stamps the §2.3 expressive face overlay onto a front-facing Option A striker
 * or bear cell buffer BEFORE `applyPixelSquashAnchored`.
 */
export function stampStrikerFrontFace(
  buf: PixelBuffer,
  state: StrikerFaceState,
  isBear: boolean,
  ballDir: -1 | 0 | 1 = 0
): FaceAnchor {
  const anchor = detectFaceAnchor(buf, isBear);
  if (state === "none") return anchor;

  const { fx, fy } = anchor;
  const ink = HYBRID_FACE_HEX.ink;
  const brow = isBear ? HYBRID_FACE_HEX.bearBrow : HYBRID_FACE_HEX.humanBrow;
  const eyeY = fy + 2;

  const drawEye = (ex: number, ey: number, isRight: boolean) => {
    if (state === "happy") {
      // Crisp compact ^ ^ chevron
      setFacePixel(buf, ex - 1, ey + 1, ink);
      setFacePixel(buf, ex, ey, ink);
      setFacePixel(buf, ex + 1, ey + 1, ink);
      return;
    }
    if (state === "grit") {
      fillFaceRect(buf, ex, ey + 1, 2, 1, ink);
      return;
    }
    if (isBear) {
      fillFaceRect(buf, ex, ey, 2, 2, HYBRID_FACE_HEX.bearEye);
      setFacePixel(buf, ex + (ballDir > 0 ? 1 : 0), ey, HYBRID_FACE_HEX.bearGlint);
      return;
    }
    if (state === "wide") {
      fillFaceRect(buf, ex, ey, 2, 2, HYBRID_FACE_HEX.eyeWhite);
      const px = ballDir > 0 ? ex + 1 : ballDir < 0 ? ex : isRight ? ex : ex + 1;
      setFacePixel(buf, px, ey + 1, ink);
      return;
    }
    // focus / grin: compact 2x2 eyes
    const whiteX = isRight ? ex : ex + 1;
    const inkX = isRight ? ex + 1 : ex;
    fillFaceRect(buf, whiteX, ey, 1, 2, HYBRID_FACE_HEX.eyeWhite);
    fillFaceRect(buf, inkX, ey, 1, 2, ink);
  };

  // Compact eye placement strictly inside the head interior (L: fx-3..fx-2, R: fx+1..fx+2)
  drawEye(fx - 3, eyeY, false);
  drawEye(fx + 2, eyeY, true);

  // Subtle brows
  if (state === "focus" || state === "grin") {
    fillFaceRect(buf, fx - 3, fy + 1, 2, 1, brow);
    fillFaceRect(buf, fx + 2, fy + 1, 2, 1, brow);
  } else if (state === "grit") {
    setFacePixel(buf, fx - 3, fy + 1, brow);
    setFacePixel(buf, fx - 2, fy + 2, brow);
    setFacePixel(buf, fx + 2, fy + 2, brow);
    setFacePixel(buf, fx + 3, fy + 1, brow);
  } else if (state === "wide") {
    fillFaceRect(buf, fx - 3, fy, 2, 1, brow);
    fillFaceRect(buf, fx + 2, fy, 2, 1, brow);
  }

  // Compact mouth centered on chin
  const my = isBear ? fy + 6 : fy + 5;
  if (state === "focus") {
    fillFaceRect(buf, fx - 1, my, 2, 1, HYBRID_FACE_HEX.focusMouth);
  } else if (state === "grit") {
    fillFaceRect(buf, fx - 2, my, 4, 1, HYBRID_FACE_HEX.teeth);
    fillFaceRect(buf, fx - 2, my + 1, 4, 1, HYBRID_FACE_HEX.mouth);
  } else if (state === "wide") {
    fillFaceRect(buf, fx - 1, my, 2, 2, HYBRID_FACE_HEX.mouth);
  } else if (state === "grin" || state === "happy") {
    fillFaceRect(buf, fx - 2, my, 4, 1, HYBRID_FACE_HEX.teeth);
    fillFaceRect(buf, fx - 2, my + 1, 4, 1, HYBRID_FACE_HEX.mouth);
    if (isBear) {
      setFacePixel(buf, fx - 2, my + 1, HYBRID_FACE_HEX.bearGlint);
      setFacePixel(buf, fx + 1, my + 1, HYBRID_FACE_HEX.bearGlint);
    }
  }

  return anchor;
}

/**
 * Stamps the §2.3 3/4 or profile cheek-reveal glance on rear frames so the
 * striker's head visibly turns to track the ball during coil & watch loop.
 */
export function stampStrikerCheekReveal(
  buf: PixelBuffer,
  state: StrikerFaceState,
  isBear: boolean,
  cheekCols: 4 | 7,
  lookDir: -1 | 1
): FaceAnchor {
  const anchor = detectFaceAnchor(buf, isBear);
  if (state === "none") return anchor;

  const topY = anchor.headMinY + 3;
  const botY = Math.min(anchor.headMaxY - 1, topY + 10);
  const edgeX = lookDir > 0 ? anchor.headMaxX - 1 : anchor.headMinX + 1;
  const xStart = lookDir > 0 ? edgeX - cheekCols + 1 : edgeX;
  const xEnd = lookDir > 0 ? edgeX : edgeX + cheekCols - 1;

  const skinS = isBear ? HYBRID_FACE_HEX.bearFurShadow : HYBRID_FACE_HEX.skinShadow;
  const skinB = isBear ? HYBRID_FACE_HEX.bearFurBase : HYBRID_FACE_HEX.skinBase;
  const skinL = isBear ? HYBRID_FACE_HEX.bearFurLight : HYBRID_FACE_HEX.skinLight;

  for (let y = topY; y <= botY; y += 1) {
    for (let x = xStart; x <= xEnd; x += 1) {
      if (!buf.hasPixel(x, y)) continue;
      const distFromEdge = lookDir > 0 ? xEnd - x : x - xStart;
      const hex = distFromEdge <= 1 ? skinL : distFromEdge >= cheekCols - 2 ? skinS : skinB;
      buf.setPixel(x, y, hex);
    }
  }

  // Stamp one expressive profile eye + brow + 1px ear notch
  const eyeX = lookDir > 0 ? xEnd - 2 : xStart + 1;
  const eyeY = topY + 3;
  const brow = isBear ? HYBRID_FACE_HEX.bearBrow : HYBRID_FACE_HEX.humanBrow;
  if (state === "grit") {
    buf.fillRect(eyeX, eyeY, 2, 1, HYBRID_FACE_HEX.ink);
    buf.fillRect(eyeX, eyeY - 1, 2, 1, brow);
    buf.fillRect(eyeX, eyeY + 4, 2, 1, HYBRID_FACE_HEX.teeth);
  } else if (state === "grin" || state === "happy") {
    buf.fillRect(eyeX, eyeY, 2, 1, HYBRID_FACE_HEX.ink);
    buf.fillRect(eyeX, eyeY + 3, 3, 1, HYBRID_FACE_HEX.teeth);
    buf.fillRect(eyeX, eyeY + 4, 3, 1, HYBRID_FACE_HEX.mouth);
  } else {
    // wide / focus
    if (isBear) {
      buf.fillRect(eyeX, eyeY, 2, 2, HYBRID_FACE_HEX.bearEye);
      buf.setPixel(eyeX, eyeY, HYBRID_FACE_HEX.bearGlint);
    } else {
      buf.fillRect(eyeX, eyeY, 2, 2, HYBRID_FACE_HEX.eyeWhite);
      buf.setPixel(lookDir > 0 ? eyeX + 1 : eyeX, eyeY + 1, HYBRID_FACE_HEX.ink);
    }
    buf.fillRect(eyeX, eyeY - 1, 2, 1, brow);
  }

  // 1px ear notch at back edge of cheek reveal
  const earX = lookDir > 0 ? xStart - 1 : xEnd + 1;
  if (buf.hasPixel(earX, eyeY + 1)) {
    buf.setPixel(earX, eyeY + 1, skinB);
  }

  return anchor;
}

type SmallFace = readonly [eyeL: number, eyeR: number, eyeY: number, mouthX: number, mouthY: number];
const face = (striker: SmallFace, bear: SmallFace) => ({ striker, bear });

/**
 * Face layout of the small striker's front frames (`strikerSmall.ts`), cell px: left column of each
 * 2x2 eye, eye row, left column and row of the mouth. Authored per frame because the raised arms, the
 * bowed head at the backheel and the bear's muzzle would all fool `detectFaceAnchor`.
 */
export const STRIKER_SMALL_FRONT_FACE = {
  turn_front: face([58, 62, 44, 59, 47], [56, 60, 42, 57, 48]),
  line_wait: face([59, 64, 44, 61, 47], [58, 65, 42, 60, 48]),
  line_glance: face([58, 63, 44, 60, 47], [56, 61, 42, 57, 48]),
  line_shrug_rise: face([59, 64, 44, 61, 47], [59, 65, 42, 60, 48]),
  line_shrug: face([60, 65, 44, 61, 47], [59, 66, 43, 61, 48]),
  heel_load: face([58, 63, 43, 60, 46], [57, 63, 41, 58, 47]),
  heel_hit: face([60, 65, 48, 61, 51], [58, 65, 46, 60, 53]),
  heel_follow: face([60, 65, 51, 62, 54], [59, 65, 51, 60, 57]),
  arms_rise: face([60, 65, 45, 62, 48], [60, 67, 43, 61, 49]),
  arms_wide: face([60, 65, 44, 62, 47], [60, 67, 42, 61, 48]),
  arms_wide_high: face([60, 65, 44, 62, 47], [60, 67, 42, 61, 48]),
} as const satisfies Partial<Record<StrikerSmallFrame, { readonly striker: SmallFace; readonly bear: SmallFace }>>;
export type StrikerSmallFrontFrame = keyof typeof STRIKER_SMALL_FRONT_FACE;

export function isStrikerSmallFrontFrame(id: string): id is StrikerSmallFrontFrame {
  return id in STRIKER_SMALL_FRONT_FACE;
}

/** The two poses after a miss, in cell pixels: left eye, right eye, eye row, mouth column (null: no room) and row. */
const DEJECTED_FACE: Record<string, Record<"striker" | "bear", readonly [number, number, number, number | null, number]>> = {
  dejected_slump: { striker: [84, 90, 66, 86, 70], bear: [83, 90, 64, 86, 73] },
  dejected_hands_head: { striker: [85, 91, 53, 87, 57], bear: [83, 91, 51, null, 0] },
};
export const isDejectedFrame = (id: string): boolean => id in DEJECTED_FACE;

/** Sad face of a missed shot: pupils together, brows up in the middle, mouth turned down. */
export function stampStrikerDejectedFace(buf: PixelBuffer, frame: string, isBear: boolean): void {
  const spot = DEJECTED_FACE[frame]?.[isBear ? "bear" : "striker"];
  if (!spot) return;
  const [eyeL, eyeR, eyeY, mouthX, mouthY] = spot;
  const { ink, eyeWhite, bearEye, bearGlint, humanBrow, mouth } = HYBRID_FACE_HEX;
  for (const [x, inner] of [[eyeL, 1], [eyeR, 0]] as const) {
    fillFaceRect(buf, x, eyeY, 2, 2, isBear ? bearEye : ink);
    if (isBear) setFacePixel(buf, x, eyeY, bearGlint);
    else fillFaceRect(buf, x + 1 - inner, eyeY, 1, 2, eyeWhite);
    setFacePixel(buf, x + inner, eyeY - 2, isBear ? ink : humanBrow);
    setFacePixel(buf, x + 1 - inner, eyeY - 1, isBear ? ink : humanBrow);
  }
  if (mouthX === null) return;
  fillFaceRect(buf, mouthX, mouthY, 4, 1, mouth);
  setFacePixel(buf, mouthX - 1, mouthY + 1, mouth);
  setFacePixel(buf, mouthX + 4, mouthY + 1, mouth);
}

/** Front face on a small striker cell. `none` leaves the cell untouched. */
export function stampStrikerSmallFrontFace(
  buf: PixelBuffer, frame: StrikerSmallFrontFrame, state: StrikerFaceState, isBear: boolean, ballDir: -1 | 0 | 1 = 0,
): void {
  if (state === "none") return;
  const [eyeL, eyeR, eyeY, mouthX, mouthY] = STRIKER_SMALL_FRONT_FACE[frame][isBear ? "bear" : "striker"];
  const { ink, eyeWhite, mouth, teeth } = HYBRID_FACE_HEX;
  const brow = isBear ? HYBRID_FACE_HEX.bearBrow : HYBRID_FACE_HEX.humanBrow;
  for (const [ex, right] of [[eyeL, false], [eyeR, true]] as const) {
    if (state === "happy") {
      // ^ ^, mirrored about the face centre.
      const mid = right ? ex + 1 : ex;
      setFacePixel(buf, mid, eyeY, ink);
      setFacePixel(buf, mid - 1, eyeY + 1, ink);
      setFacePixel(buf, mid + 1, eyeY + 1, ink);
      continue;
    }
    if (state === "grit") {
      fillFaceRect(buf, ex, eyeY + 1, 2, 1, ink);
    } else if (isBear) {
      fillFaceRect(buf, ex, eyeY, 2, 2, HYBRID_FACE_HEX.bearEye);
      setFacePixel(buf, ex + (ballDir > 0 ? 1 : 0), eyeY, HYBRID_FACE_HEX.bearGlint);
    } else {
      fillFaceRect(buf, ex, eyeY, 2, 2, eyeWhite);
      const inkX = ballDir > 0 ? ex + 1 : ballDir < 0 ? ex : right ? ex : ex + 1;
      fillFaceRect(buf, inkX, state === "wide" ? eyeY + 1 : eyeY, 1, state === "wide" ? 1 : 2, ink);
    }
    fillFaceRect(buf, ex, eyeY - 1, 2, 1, brow);
  }
  if (state === "focus") {
    fillFaceRect(buf, mouthX + 1, mouthY, 2, 1, mouth);
  } else if (isBear) {
    // One row between the nose and the collar.
    fillFaceRect(buf, mouthX, mouthY, 5, 1, mouth);
    if (state !== "wide") fillFaceRect(buf, mouthX + 1, mouthY, 3, 1, teeth);
  } else if (state === "wide") {
    fillFaceRect(buf, mouthX + 1, mouthY, 2, 2, mouth);
  } else {
    fillFaceRect(buf, mouthX, mouthY, 4, 1, teeth);
    fillFaceRect(buf, mouthX, mouthY + 1, 4, 1, mouth);
  }
}

/**
 * Stamps §2.5 bucket-scaled expressive NPC faces strictly inside the detected
 * skin region of front-facing keeper/wall/excluder/manager heads.
 * Never paints outside opaque head pixels and skips if no front skin is found.
 */
export function stampNpcFaceLod(
  buf: PixelBuffer,
  bucket: KeeperSizeBucket,
  state: NpcFaceState
): void {
  if (state === "none" || bucket <= 20) return;

  const anchor = detectFaceAnchor(buf, false);
  // If no front skin pixels exist in the head band (e.g. rear-facing pose), do NOT stamp a face!
  if (!anchor.foundSkinComponent) return;

  const { fx, fy } = anchor;
  const ink = HYBRID_FACE_HEX.ink;
  const mouth = HYBRID_FACE_HEX.mouth;

  if (bucket === 30) {
    setFacePixel(buf, fx - 1, fy + 1, ink);
    setFacePixel(buf, fx + 1, fy + 1, ink);
    if (state === "shock" || state === "wide") {
      fillFaceRect(buf, fx - 1, fy + 3, 2, 1, mouth);
    }
    return;
  }

  if (bucket === 44) {
    if (state === "dazed") {
      setFacePixel(buf, fx - 2, fy + 1, HYBRID_FACE_HEX.eyeWhite);
      setFacePixel(buf, fx + 1, fy + 1, HYBRID_FACE_HEX.eyeWhite);
      setFacePixel(buf, fx - 1, fy + 3, ink);
      setFacePixel(buf, fx, fy + 3, ink);
      return;
    }
    setFacePixel(buf, fx - 2, fy + 1, ink);
    setFacePixel(buf, fx + 1, fy + 1, ink);
    if (state === "shock" || state === "wide" || state === "despair") {
      fillFaceRect(buf, fx - 1, fy + 3, 2, 2, mouth);
    } else {
      fillFaceRect(buf, fx - 1, fy + 3, 2, 1, HYBRID_FACE_HEX.focusMouth);
    }
    return;
  }

  // Bucket 68 / 96: clean, grounded eyes & mouth strictly inside the face skin
  if (state === "dazed") {
    setFacePixel(buf, fx - 3, fy + 2, ink);
    setFacePixel(buf, fx - 2, fy + 1, ink);
    setFacePixel(buf, fx - 2, fy + 3, ink);
    setFacePixel(buf, fx + 2, fy + 2, ink);
    setFacePixel(buf, fx + 1, fy + 1, ink);
    setFacePixel(buf, fx + 1, fy + 3, ink);
    fillFaceRect(buf, fx - 1, fy + 5, 3, 1, mouth);
    return;
  }

  // Crisp 2x2 eyes inside skin interior
  fillFaceRect(buf, fx - 3, fy + 2, 2, 2, ink);
  fillFaceRect(buf, fx + 1, fy + 2, 2, 2, ink);
  setFacePixel(buf, fx - 3, fy + 2, HYBRID_FACE_HEX.eyeWhite);
  setFacePixel(buf, fx + 1, fy + 2, HYBRID_FACE_HEX.eyeWhite);

  if (state === "brace") {
    fillFaceRect(buf, fx - 3, fy + 1, 2, 1, ink);
    fillFaceRect(buf, fx + 1, fy + 1, 2, 1, ink);
    fillFaceRect(buf, fx - 2, fy + 5, 4, 1, HYBRID_FACE_HEX.teeth);
  } else if (state === "despair" || state === "shock" || state === "wide") {
    fillFaceRect(buf, fx - 1, fy + 5, 2, 2, mouth);
  } else {
    fillFaceRect(buf, fx - 1, fy + 5, 2, 1, HYBRID_FACE_HEX.focusMouth);
  }
}

// ---------------------------------------------------------------------------------------------
// Pose-aware NPC / keeper faces (Codex Playwright audit, exact head-skin boxes)
// ---------------------------------------------------------------------------------------------

type FaceBucket = 44 | 68 | 96;
/** Inclusive zero-based head-skin box `[x0, x1, y0, y1]`, pre-squash & pre-mirror. */
type SkinBox = readonly [number, number, number, number];

/**
 * Measured head-skin bounding boxes per pose/frame and bucket. Painting is
 * further restricted to the actual skin pixels inside these boxes.
 */
export const NPC_HEAD_SKIN_BOXES: Readonly<Record<string, Readonly<Record<FaceBucket, SkinBox>>>> = {
  def_ready: { 44: [10, 15, 4, 6], 68: [15, 24, 6, 10], 96: [21, 34, 7, 15] },
  def_linked: { 44: [11, 16, 4, 7], 68: [16, 25, 6, 10], 96: [22, 35, 8, 15] },
  def_recoil: { 44: [3, 7, 8, 11], 68: [3, 11, 11, 18], 96: [4, 15, 15, 25] },
  def_hands_hips: { 44: [9, 14, 4, 7], 68: [13, 22, 6, 10], 96: [17, 30, 8, 15] },
  exc_lie: { 44: [5, 10, 5, 10], 68: [7, 15, 8, 17], 96: [10, 22, 11, 24] },
  def_tackle_beaten: { 44: [5, 10, 5, 10], 68: [7, 15, 8, 17], 96: [10, 22, 11, 24] },
  def_tackle: { 44: [5, 9, 7, 12], 68: [9, 16, 11, 19], 96: [13, 22, 16, 26] },
  ref_duck: { 44: [8, 12, 5, 7], 68: [12, 20, 6, 11], 96: [16, 27, 8, 15] },
  ready_0: { 44: [30, 35, 14, 16], 68: [46, 55, 22, 26], 96: [65, 78, 29, 37] },
  lie_beaten_l: { 44: [16, 21, 35, 40], 68: [24, 32, 54, 63], 96: [34, 46, 76, 89] },
  lie_beaten_r: { 44: [44, 49, 35, 40], 68: [69, 77, 54, 63], 96: [97, 109, 76, 89] },
  land_slide_l: { 44: [16, 20, 33, 38], 68: [25, 32, 52, 60], 96: [36, 45, 73, 83] },
  land_slide_r: { 44: [45, 49, 33, 38], 68: [69, 76, 52, 60], 96: [98, 107, 73, 83] },
};

/** Rear-facing poses never get a face. */
export const NPC_REAR_FACING_POSES: ReadonlySet<string> = new Set([
  "def_look_back", "mgr_turn",
  // PB05c S8 (#2 first shooter): npc-shoot.png is rear art only.
  "def_shoot_plant", "def_shoot_swing", "def_shoot_contact", "def_shoot_follow",
]);

/**
 * Frames without a measured box that still show a front face. They locate the
 * head as the largest skin component in the top band of the sprite, so the face
 * does not blink off between e.g. `ready_0` and `ready_1`.
 */
const NPC_BAND_FACE_FRAMES: ReadonlySet<string> = new Set([
  "ready_1", "set", "shuffle_l", "def_hop_load", "def_hop_air", "def_block",
  "mgr_hands_head_0", "mgr_hands_head_1",
  // Keeper beaten / recovery frames keep their despair face through the post-goal beat.
  "kneel_beaten", "beaten", "land_slide_l", "land_slide_r", "get_up_l", "get_up_r",
  // PB05c S8: the keeper rushing out at #3 faces the camera (only that clip uses the run).
  "rush_0",
  // Owner 2026-12-20 (#9 pass-in): the passer keeps his face through the chip.
  "def_pass_plant", "def_pass_swing", "def_pass_contact", "def_pass_follow",
]);

/** All NPC/keeper skin ramps (tone 0 = keeper ramp; tones 1/2 hue-shifted). Hair-rim #9A5E3A excluded. */
const NPC_SKIN_RGBS = [
  "#A47A59", "#CC7F48", "#E6AF83", "#F2BF94",
  "#6A3A28", "#7A5040", "#9C5F38", "#B98052", "#C9956A",
  "#4A3128", "#673F2C", "#84583C", "#98694A",
].map(hexToRgb);

function isNpcSkinAt(buf: PixelBuffer, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= buf.width || y >= buf.height) return false;
  const i = (y * buf.width + x) * 4;
  if ((buf.data[i + 3] ?? 0) < 128) return false;
  return isNearAnyRgb(buf.data[i]!, buf.data[i + 1]!, buf.data[i + 2]!, NPC_SKIN_RGBS, 48);
}

interface SkinMask {
  readonly has: (x: number, y: number) => boolean;
  readonly minY: number;
  readonly maxY: number;
  /** Per-row skin span `[minX, maxX]` (null when the row has no skin). */
  readonly span: (y: number) => readonly [number, number] | null;
  readonly count: (y: number) => number;
}

function buildSkinMask(points: ReadonlyArray<readonly [number, number]>): SkinMask | null {
  if (points.length === 0) return null;
  const set = new Set<number>();
  const rows = new Map<number, { min: number; max: number; n: number }>();
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of points) {
    set.add(y * 4096 + x);
    const row = rows.get(y) ?? { min: x, max: x, n: 0 };
    row.min = Math.min(row.min, x);
    row.max = Math.max(row.max, x);
    row.n += 1;
    rows.set(y, row);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  return {
    has: (x, y) => set.has(y * 4096 + x),
    minY,
    maxY,
    span: (y) => {
      const row = rows.get(y);
      return row ? [row.min, row.max] : null;
    },
    count: (y) => rows.get(y)?.n ?? 0,
  };
}

function skinMaskInBox(buf: PixelBuffer, box: SkinBox): SkinMask | null {
  const [x0, x1, y0, y1] = box;
  const pts: Array<readonly [number, number]> = [];
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      if (isNpcSkinAt(buf, x, y)) pts.push([x, y]);
    }
  }
  return buildSkinMask(pts);
}

/** Largest 4-connected skin component inside the top head band of the sprite. */
function skinMaskInHeadBand(buf: PixelBuffer): SkinMask | null {
  const { width, height, data } = buf;
  let top = -1;
  let bottom = -1;
  for (let y = 0; y < height && top < 0; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if ((data[(y * width + x) * 4 + 3] ?? 0) >= 128) { top = y; break; }
    }
  }
  for (let y = height - 1; y >= 0 && bottom < 0; y -= 1) {
    for (let x = 0; x < width; x += 1) {
      if ((data[(y * width + x) * 4 + 3] ?? 0) >= 128) { bottom = y; break; }
    }
  }
  if (top < 0) return null;
  const bandBot = Math.min(height - 1, top + Math.max(10, Math.round((bottom - top + 1) * 0.3)));
  const seen = new Uint8Array(width * height);
  let best: Array<readonly [number, number]> = [];
  for (let y = top; y <= bandBot; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (seen[y * width + x] || !isNpcSkinAt(buf, x, y)) continue;
      const comp: Array<readonly [number, number]> = [];
      const stack: Array<readonly [number, number]> = [[x, y]];
      seen[y * width + x] = 1;
      while (stack.length > 0) {
        const [cx, cy] = stack.pop()!;
        comp.push([cx, cy]);
        for (const [nx, ny] of [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]] as const) {
          if (nx < 0 || nx >= width || ny < top || ny > bandBot) continue;
          if (seen[ny * width + nx] || !isNpcSkinAt(buf, nx, ny)) continue;
          seen[ny * width + nx] = 1;
          stack.push([nx, ny]);
        }
      }
      if (comp.length > best.length) best = comp;
    }
  }
  // A real face needs at least a few rows of skin; tiny specks (hands, knees) are skipped.
  return best.length >= 10 ? buildSkinMask(best) : null;
}

function nearestFaceBucket(bucket: KeeperSizeBucket): FaceBucket | null {
  if (bucket >= 96) return 96;
  if (bucket >= 68) return 68;
  if (bucket >= 44) return 44;
  return null;
}

/**
 * Stamps a crisp 64-bit arcade expression onto the front-facing head of an NPC
 * (wall / Excluder / manager) or keeper frame BEFORE squash & mirror.
 *
 * Every pixel is painted only onto an existing skin pixel inside the measured
 * head-skin box (never on hair, outline, kit, or transparent pixels), so a face
 * can never float outside the head. Rear-facing poses are skipped.
 *
 * @returns `true` when a face was stamped.
 */
export function stampNpcPoseFace(
  buf: PixelBuffer,
  poseOrFrameId: string,
  bucket: KeeperSizeBucket,
  state: NpcFaceState
): boolean {
  if (state === "none" || NPC_REAR_FACING_POSES.has(poseOrFrameId)) return false;
  const fb = nearestFaceBucket(bucket);
  if (fb === null) return false;

  const box = NPC_HEAD_SKIN_BOXES[poseOrFrameId]?.[fb];
  const mask = box
    ? skinMaskInBox(buf, box)
    : NPC_BAND_FACE_FRAMES.has(poseOrFrameId)
      ? skinMaskInHeadBand(buf)
      : null;
  if (!mask) return false;

  // Face top = first row carrying >= 60% of the widest skin row (skips hairline peaks).
  let maxCount = 0;
  for (let y = mask.minY; y <= mask.maxY; y += 1) maxCount = Math.max(maxCount, mask.count(y));
  const minFaceCount = Math.max(3, Math.ceil(maxCount * 0.6));
  let top = mask.minY;
  while (top <= mask.maxY && mask.count(top) < minFaceCount) top += 1;
  if (top > mask.maxY) return false;
  const faceRows = mask.maxY - top + 1;

  const put = (x: number, y: number, hex: string) => {
    if (mask.has(x, y)) buf.setPixel(x, y, hex);
  };
  const ink = HYBRID_FACE_HEX.ink;
  const white = HYBRID_FACE_HEX.eyeWhite;
  const brow = HYBRID_FACE_HEX.humanBrow;
  const mouth = HYBRID_FACE_HEX.mouth;

  // ---- Bucket 44: 1 px eyes + 2 px mouth on a ~6x2 face ----
  if (fb === 44) {
    const eyeY = top;
    const span = mask.span(eyeY);
    if (!span) return false;
    const [l, r] = span;
    const inset = r - l + 1 >= 5 ? 1 : 0;
    const lx = l + inset;
    const rx = r - inset;
    const mx = Math.floor((lx + rx) / 2);
    const mouthY = eyeY + 1;
    if (state === "despair" || state === "dazed") {
      // Downcast/closed: eyes drop half a step (drawn as skin-shadow lid + ink)
      put(lx, eyeY, HYBRID_FACE_HEX.skinShadow);
      put(rx, eyeY, HYBRID_FACE_HEX.skinShadow);
    } else {
      put(lx, eyeY, ink);
      put(rx, eyeY, ink);
    }
    if (state === "shock" || state === "wide" || state === "despair" || state === "dazed") {
      put(mx, mouthY, mouth);
      put(mx + 1, mouthY, mouth);
    } else if (state === "happy") {
      put(mx - 1, mouthY, mouth); put(mx + 1, mouthY, mouth);
      put(mx, mouthY + 1, mouth);
    } else if (state === "brace") {
      put(mx, mouthY, HYBRID_FACE_HEX.teeth);
      put(mx + 1, mouthY, HYBRID_FACE_HEX.teeth);
    } else {
      put(mx, mouthY, HYBRID_FACE_HEX.focusMouth);
      put(mx + 1, mouthY, HYBRID_FACE_HEX.focusMouth);
    }
    return true;
  }

  // ---- Bucket 68 / 96: brow row, 2x2 eyes with 1 px glint, mouth ----
  const roomy = fb === 96 || faceRows >= 7;
  const browY = top;
  const eyeY = top + 1;
  const mouthY = fb === 96 ? top + 4 : top + 3;
  const eyeSpan = mask.span(eyeY) ?? mask.span(top);
  if (!eyeSpan) return false;
  const [l, r] = eyeSpan;
  const w = r - l + 1;
  const inset = Math.max(0, Math.floor((w - 6) / 2));
  const lx = l + inset; // left eye occupies lx..lx+1
  const rx = r - inset - 1; // right eye occupies rx..rx+1
  if (rx - (lx + 2) < 1) return false; // too narrow for two eyes
  const mid = (lx + rx + 2) / 2; // horizontal face centre between the eyes
  const mouthSpan = mask.span(mouthY);
  const clampMx = (x: number) =>
    mouthSpan ? Math.min(Math.max(x, mouthSpan[0]), mouthSpan[1]) : x;

  // Eyes: `isLeft` = viewer-left eye; inner side faces the nose.
  const eye = (ex: number, isLeft: boolean) => {
    const inner = isLeft ? ex + 1 : ex;
    const outer = isLeft ? ex : ex + 1;
    switch (state) {
      case "shock":
      case "wide":
        // Whites with a tiny pupil = wide-eyed alarm
        put(ex, eyeY, white); put(ex + 1, eyeY, white);
        put(ex, eyeY + 1, white); put(ex + 1, eyeY + 1, white);
        put(inner, eyeY + 1, ink);
        break;
      case "dazed":
        // Checker swirl reads as dizzy at 2x2
        put(ex, eyeY, white); put(ex + 1, eyeY + 1, white);
        put(ex + 1, eyeY, ink); put(ex, eyeY + 1, ink);
        break;
      case "happy":
        // Relaxed lids, with the outer corners raised.
        put(outer, eyeY, ink);
        put(inner, eyeY + 1, ink);
        break;
      case "despair":
        // Sad closed lids, drooping toward the outer corner
        put(inner, eyeY, ink);
        put(outer, eyeY + 1, ink);
        break;
      default:
        // focus / brace: solid 2x2 with a 1 px glint
        put(ex, eyeY, ink); put(ex + 1, eyeY, ink);
        put(ex, eyeY + 1, ink); put(ex + 1, eyeY + 1, ink);
        put(isLeft ? ex : ex + 1, eyeY, white);
        break;
    }
  };
  eye(lx, true);
  eye(rx, false);

  // Brows (only on skin of the brow row; hair pixels are left untouched)
  if (state === "despair") {
    // Inner ends raised = worried / sad
    put(lx + 1, browY, brow);
    put(rx, browY, brow);
  } else if (state === "brace") {
    put(lx, browY, brow); put(lx + 1, browY, brow);
    put(rx, browY, brow); put(rx + 1, browY, brow);
  } else if (state === "focus") {
    put(lx, browY, brow); put(lx + 1, browY, brow);
    put(rx, browY, brow); put(rx + 1, browY, brow);
  } else if (state === "shock" || state === "wide") {
    // Raised brows: outer ends only, leaving the arch visible
    put(lx, browY, brow);
    put(rx + 1, browY, brow);
  }

  // Mouth
  const mx = clampMx(Math.floor(mid)); // right pixel of a 2 px mouth is mx, left is mx-1
  if (state === "shock" || state === "wide") {
    put(mx - 1, mouthY, mouth); put(mx, mouthY, mouth);
    if (roomy) { put(mx - 1, mouthY + 1, mouth); put(mx, mouthY + 1, mouth); }
  } else if (state === "brace") {
    // Gritted teeth
    put(mx - 2, mouthY, HYBRID_FACE_HEX.teeth); put(mx - 1, mouthY, HYBRID_FACE_HEX.teeth);
    put(mx, mouthY, HYBRID_FACE_HEX.teeth);
    if (fb === 96) put(mx + 1, mouthY, HYBRID_FACE_HEX.teeth);
  } else if (state === "happy") {
    const y = Math.min(mouthY + 1, mask.maxY);
    put(mx - 2, y - 1, mouth); put(mx + 1, y - 1, mouth);
    put(mx - 1, y, mouth); put(mx, y, mouth);
  } else if (state === "despair") {
    // Sad frown: raised centre, drooping corners when the face has room
    if (roomy) {
      put(mx - 1, mouthY, mouth); put(mx, mouthY, mouth);
      put(mx - 2, mouthY + 1, mouth); put(mx + 1, mouthY + 1, mouth);
    } else {
      put(mx - 1, mouthY, mouth); put(mx, mouthY, mouth);
    }
  } else if (state === "dazed") {
    put(mx - 2, mouthY, mouth); put(mx - 1, mouthY, mouth); put(mx, mouthY, mouth);
  } else {
    // focus: neutral line
    put(mx - 1, mouthY, HYBRID_FACE_HEX.focusMouth); put(mx, mouthY, HYBRID_FACE_HEX.focusMouth);
    if (fb === 96) put(mx + 1, mouthY, HYBRID_FACE_HEX.focusMouth);
  }
  return true;
}

import {
  BOX_HALF_W_M,
  BOX_Z_M,
  NEAR_PLANE_M,
  PENALTY_ARC_R_M,
  PENALTY_SPOT_Z_M,
  PITCH_HALF_WIDTH_M,
  SIX_YARD_HALF_W_M,
  SIX_YARD_Z_M,
} from "@/engine/stage/pitchProjection";

/**
 * Pure, canvas-free pitch geometry for the hybrid Back-View renderer: IFAB line
 * markings, clipped against the camera near plane in WORLD space before projection (a point behind
 * the camera must never be projected: `projectPitch` returns screenY 0 for it).
 */

export interface HybridPitchCamera {
  readonly camX: number;
  readonly camY: number;
  readonly camZ: number;
  readonly focalLength: number;
  readonly horizonY: number;
}

const VIEWPORT_W = 640;

export interface GroundPoint {
  readonly xM: number;
  readonly zM: number;
}

export interface ScreenSegment {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  /** Line thickness in px from the real 12 cm line width at the nearer end (1 or 2 px). */
  readonly thicknessPx: 1 | 2;
}

const LINE_WIDTH_M = 0.12;
const NEAR_EPS_M = 1e-3;

function projectGround(cam: HybridPitchCamera, p: GroundPoint) {
  const scale = cam.focalLength / (cam.camZ - p.zM);
  return {
    x: Math.round(VIEWPORT_W / 2 + (p.xM - cam.camX) * scale),
    y: Math.round(cam.horizonY + cam.camY * scale),
    scale,
  };
}

/** Clips a ground segment to the near plane in world space, then projects it. Null if fully behind. */
export function clipProjectGroundSegment(cam: HybridPitchCamera, a: GroundPoint, b: GroundPoint): ScreenSegment | null {
  const zMax = cam.camZ - NEAR_PLANE_M - NEAR_EPS_M;
  if (a.zM > zMax && b.zM > zMax) return null;
  let p = a;
  let q = b;
  if (p.zM > zMax || q.zM > zMax) {
    const t = (zMax - a.zM) / (b.zM - a.zM);
    const cut = { xM: a.xM + (b.xM - a.xM) * t, zM: zMax };
    if (p.zM > zMax) p = cut;
    else q = cut;
  }
  const pp = projectGround(cam, p);
  const qq = projectGround(cam, q);
  const nearScale = Math.max(pp.scale, qq.scale);
  return { x0: pp.x, y0: pp.y, x1: qq.x, y1: qq.y, thicknessPx: LINE_WIDTH_M * nearScale >= 1.5 ? 2 : 1 };
}

/** World polylines of every painted landmark (IFAB dimensions shared with the projector). */
export function hybridPitchMarkingPolylines(halfway = false): ReadonlyArray<ReadonlyArray<GroundPoint>> {
  const arc: GroundPoint[] = [];
  // Penalty arc (the D): the part of the 9.15 m circle round the spot outside the 16.5 m line.
  const halfAngle = Math.acos((BOX_Z_M - PENALTY_SPOT_Z_M) / PENALTY_ARC_R_M);
  const steps = 24;
  for (let i = 0; i <= steps; i += 1) {
    const theta = -halfAngle + (2 * halfAngle * i) / steps;
    arc.push({ xM: PENALTY_ARC_R_M * Math.sin(theta), zM: PENALTY_SPOT_Z_M + PENALTY_ARC_R_M * Math.cos(theta) });
  }
  return [
    [
      { xM: -PITCH_HALF_WIDTH_M, zM: 0 },
      { xM: PITCH_HALF_WIDTH_M, zM: 0 },
    ],
    [
      { xM: -SIX_YARD_HALF_W_M, zM: 0 },
      { xM: -SIX_YARD_HALF_W_M, zM: SIX_YARD_Z_M },
      { xM: SIX_YARD_HALF_W_M, zM: SIX_YARD_Z_M },
      { xM: SIX_YARD_HALF_W_M, zM: 0 },
    ],
    [
      { xM: -BOX_HALF_W_M, zM: 0 },
      { xM: -BOX_HALF_W_M, zM: BOX_Z_M },
      { xM: BOX_HALF_W_M, zM: BOX_Z_M },
      { xM: BOX_HALF_W_M, zM: 0 },
    ],
    arc,
    ...(halfway
      ? [
          [
            { xM: -PITCH_HALF_WIDTH_M, zM: 52.5 },
            { xM: PITCH_HALF_WIDTH_M, zM: 52.5 },
          ],
          Array.from({ length: 73 }, (_, i) => ({
            xM: 9.15 * Math.sin((i / 36) * Math.PI),
            zM: 52.5 + 9.15 * Math.cos((i / 36) * Math.PI),
          })),
          [
            { xM: -PITCH_HALF_WIDTH_M, zM: 0 },
            { xM: -PITCH_HALF_WIDTH_M, zM: 105 },
          ],
          [
            { xM: PITCH_HALF_WIDTH_M, zM: 0 },
            { xM: PITCH_HALF_WIDTH_M, zM: 105 },
          ],
        ]
      : []),
  ];
}

/** All landmark segments for this camera, near-plane clipped and projected. */
export function computeHybridMarkingSegments(cam: HybridPitchCamera,halfway=false): ScreenSegment[] {
  const out: ScreenSegment[] = [];
  for (const line of hybridPitchMarkingPolylines(halfway)) {
    for (let i = 1; i < line.length; i += 1) {
      const seg = clipProjectGroundSegment(cam, line[i - 1]!, line[i]!);
      if (seg) out.push(seg);
    }
  }
  return out;
}

/** Penalty spot as a small projected ground rect (null when behind the camera). */
export function computeHybridPenaltySpot(cam: HybridPitchCamera,zM=PENALTY_SPOT_Z_M) {
  if (cam.camZ - zM < NEAR_PLANE_M) return null;
  const p = projectGround(cam, { xM: 0, zM });
  const w = Math.max(2, Math.round(0.22 * p.scale));
  const h = Math.max(1, Math.round(w / 2));
  return { x: p.x - Math.floor(w / 2), y: p.y - Math.floor(h / 2), w, h };
}

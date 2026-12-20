/**
 * Ball-path clearance solver for the Hybrid Back-View stage.
 */

import type { PitchPoint } from "@/engine/stage/pitchProjection";
import { getClipBeats } from "./abClock";
import type {
  AbClipId,
  HybridSolverResult,
  FlightPoint3D,
} from "./abTypes";
import { clamp01, easeOutPow, invertEaseOutPow } from "@/engine/stage/hybrid/easing";
import { HYBRID_BALL_RADIUS_M } from "@/engine/stage/hybrid/npcBodyVolumes";
import { HYBRID_T4_LANE } from "./hybridSquadLayout";

const PROTO_B_EASE_POW: Readonly<Record<AbClipId, number>> = {
  ab_curler_wall: 1.5,
  ab_thunder_linked: 1.2,
};

function evaluateQuadraticBezier3D(
  p0: FlightPoint3D,
  p1: FlightPoint3D,
  p2: FlightPoint3D,
  s: number
): FlightPoint3D {
  const t = clamp01(s);
  const mt = 1 - t;
  const w0 = mt * mt;
  const w1 = 2 * mt * t;
  const w2 = t * t;
  return {
    f: w0 * p0.f + w1 * p1.f + w2 * p2.f,
    l: w0 * p0.l + w1 * p1.l + w2 * p2.l,
    h: w0 * p0.h + w1 * p1.h + w2 * p2.h,
  };
}

function findBezierFPlaneS(
  p0: FlightPoint3D,
  p1: FlightPoint3D,
  p2: FlightPoint3D,
  targetF: number
): number {
  let lo = 0;
  let hi = 1;
  for (let iter = 0; iter < 32; iter += 1) {
    const mid = (lo + hi) * 0.5;
    const f = evaluateQuadraticBezier3D(p0, p1, p2, mid).f;
    if (f < targetF) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return (lo + hi) * 0.5;
}

const HYBRID_PATHS = {
  // Free kick outside the box: ball 9.15 m (IFAB) behind the 18.5 m wall. Whipped dipper: the
  // control point sits just in front of the wall so the ball peaks ~2.6 m right over the heads
  // (>= 0.10 m clearance) and dips into the top-left corner, staying inside the phone PAR
  // instead of looping ~3.2 m high above the frame.
  ab_curler_wall: {
    p0: { xM: 0.1, yM: 0.11, zM: 27.65 },
    p1: { xM: 3.0, yM: 4.1, zM: 22.25 },
    p2: { xM: -2.85, yM: 2.0, zM: -0.6 },
    passZ: 18.5,
  },
  // Long-range 35-yard open-play Thunderbastard: the rocket climbs through the lane between the
  // two centre-backs on the 18-yard line (no wall) and into the top-right corner.
  ab_thunder_linked: {
    p0: { xM: 0.1, yM: 0.11, zM: 35.4 },
    p1: { xM: 0.35, yM: 1.85, zM: 17.7 },
    p2: { xM: 2.35, yM: 1.9, zM: -0.6 },
    passZ: HYBRID_T4_LANE.zM,
  },
} as const;

/**
 * T4 shot-lane edges (x, metres) at the centre-back line: the inner reach of the two centre-backs
 * (see `HYBRID_T4_LANE`). The ball centre must clear each edge by its radius + 0.10 m.
 */
export const HYBRID_THUNDER_GAP_EDGES_M = [HYBRID_T4_LANE.leftEdgeM, HYBRID_T4_LANE.rightEdgeM] as const;

function hybridBezier(path: Pick<HybridSolverResult, "p0" | "p1" | "p2">) {
  const toFlightPoint = ({ xM, yM, zM }: PitchPoint) => ({ f: -zM, l: xM, h: yM });
  return [toFlightPoint(path.p0), toFlightPoint(path.p1), toFlightPoint(path.p2)] as const;
}

/**
 * Clip-local time (ms) at which the eased ball crosses depth `zM`, or `null` when the ball never
 * reaches it (behind the ball, or past the goal line). Drives the staggered NPC reactions.
 */
export function hybridBallCrossTimeMs(clip: AbClipId, reducedMotion: boolean, zM: number): number | null {
  const { p0, p1, p2 } = HYBRID_PATHS[clip];
  if (zM > p0.zM || zM < p2.zM) return null;
  const s = findBezierFPlaneS(...hybridBezier({ p0, p1, p2 }), -zM);
  const beats = getClipBeats(clip, reducedMotion);
  return beats.leadB + beats.contactHitstopB + beats.flightB * invertEaseOutPow(s, PROTO_B_EASE_POW[clip]);
}

export function solveHybridClip(clip: AbClipId, reducedMotion: boolean): HybridSolverResult {
  const { p0, p1, p2, passZ } = HYBRID_PATHS[clip];
  const points = hybridBezier({ p0, p1, p2 });
  const sPass = findBezierFPlaneS(...points, -passZ);
  const { l: xM, h: yM, f: negativeZ } = evaluateQuadraticBezier3D(...points, sPass);
  const beats = getClipBeats(clip, reducedMotion);
  const tPassMs = beats.leadB + beats.contactHitstopB +
    beats.flightB * invertEaseOutPow(sPass, PROTO_B_EASE_POW[clip]);
  const curler = clip === "ab_curler_wall";
  const [leftEdge, rightEdge] = HYBRID_THUNDER_GAP_EDGES_M;
  // T3: over the hopping wall's heads. T4: ball surface inside the centre-back lane.
  const clearanceM = curler ? yM - (1.83 + 0.56) : Math.min(xM - leftEdge, rightEdge - xM) - HYBRID_BALL_RADIUS_M;
  const clearanceThresholdM = 0.10;
  return {
    clip, p0, p1, p2, tPassMs, sPass,
    ballAtWall: { xM, yM, zM: -negativeZ },
    clearanceM, clearanceThresholdM,
    clearancePassed: clearanceM >= clearanceThresholdM,
  };
}

export function sampleHybridBallPos(solver: HybridSolverResult, u: number, clip: AbClipId): PitchPoint {
  const { l, h, f } = evaluateQuadraticBezier3D(...hybridBezier(solver), easeOutPow(u, PROTO_B_EASE_POW[clip]));
  return { xM: l, yM: h, zM: -f };
}

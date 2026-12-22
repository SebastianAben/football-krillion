/**
 * PB05c §4.3 ball track (pure): the production ball path as one wall-clock sampler, built on the
 * existing `backViewTimeline` samplers (D2: production ball paths are the source of truth).
 *
 * Segments, in wall-clock order:
 * 1. approach      [0, contact)            `sampleHybridBallApproach`: `sampleBallApproach` (`via`,
 *                                          `approachFromBallStart`), or a teammate pass-in for the
 *                                          clips in `HYBRID_APPROACH_OVERRIDES` (#1, #2, #6 and #9)
 * 2. strike_hold   [contact, flightStart)  flight sampler at progress 0 (ball on the boot)
 * 3. flight        [flightStart, impact)   `sampleHybridBallFlight` (warped; D2a curl override)
 * 4. impact_hold   [impact, impact + stop) after-impact sampler, frozen at the target
 * 5. after_impact  [impact + stop, end]    `sampleBallAfterImpact` (rebound `via`, settle, hide)
 *
 * The composition mirrors `sampleResolvedTimeline` branch for branch; a parity test pins it to
 * `sampleBackViewAnimation(...).ball.position` on every tick of every clip, except the flight x of
 * the clips in `HYBRID_CURL_OVERRIDES` (D2a below) and the approach of the clips in
 * `HYBRID_APPROACH_OVERRIDES` (teammate pass-in, below).
 *
 * D2a hybrid curl override (owner, 20 Dec 2026; the first, trivela-shaped version was rejected
 * the same day). The production curl term `2(1-c)c * curveXM` (c = t^1.06, `backViewTimeline`
 * `sampleArc`) already bends #7 the right way for a right-footed INSIDE-FOOT curler (out to the
 * right of the straight line, back left into the top-right corner), but far too weakly: from the
 * back camera it reads as a straight diagonal (screen bulge 3 px past the corner) and its world x
 * never comes back (it still grows at impact). The hybrid path AMPLIFIES that same bend on the
 * listed clips and changes nothing else:
 *
 *   t <  tIn:  x(t) = xLegacy(t) + bulgeM * K(s) + (xIn - xLegacy(tIn)) * s^3,   s = t / tIn
 *   t >= tIn:  x(t) = xT + entryM * (1 - t) / (1 - tIn)
 *   K(s) = s^a (1 - s) / (p^a (1 - p)),  a = p / (1 - p),  p = peakS;   xIn = xT + entryM
 *
 * t is the production warped flight progress (`warpBallFlightT`, so x shares the clock of the
 * untouched y and z), tIn the progress at the entry plane z = entryZM in front of the goal line (z
 * is linear in t). K is a 0..1 bump, 0 at s = 0 and s = 1, peak 1 at s = p, skewed late. It pushes
 * RIGHT (+x, the far-post side), on top of the production bend: the ball sets off wide of the far
 * post, passes the wall's open right end and is outside the frame for most of the wall-to-goal
 * stretch. Past the peak K falls steeply (K'(1) = -1 / (p^a (1 - p))) and turns the ball back LEFT,
 * so it crosses the entry plane just right of the target at xIn (the s^3 term, a few cm and ~0
 * early, lands it there exactly) and glides left into the corner: x falls monotonically from its
 * peak to the target.
 *
 * The hook ends on the entry plane (1 m out), not on the goal line or at impact: ending it at impact
 * left the ball ~0.5 m outside the post at z = 0 (side netting); ending it on the goal line still
 * swept the ball across the post in the last 0.3 m before the line (ball surface 3 cm from the post
 * axis, i.e. through a 12 cm post).
 *
 * The rejected first version (an early 0.6 m drift LEFT, round the wall's left end, then a break
 * right) is an outside-of-the-boot (trivela) shape for a right-footer running in from the ball's
 * left; tests/engine/pb05c/hybridCurlOverride.test.ts fails on that shape.
 *
 * Keeper: the production keeper dives LEFT of the corner (x 2.6, "fingertips short at the apex").
 * The hook comes in from the far-post side, away from the dive, and from the entry plane on the ball
 * is within ~0.1 m of the production x, so the ball meets the keeper sprite no earlier and no deeper
 * than the production ball does (pinned by the keeper-box test).
 *
 * Guarantees: y and z are the legacy values bit for bit (every depth crossing, the gimmick pass
 * time, squad reactions and the C12 golden events are unchanged); start, target, contact,
 * flightStart and impact are unchanged; the legacy `backViewTimeline` stays byte-identical.
 */
import type { GoalAnimationId } from "@/contracts/game";
import { findBallCrossingMs } from "../gimmicks/gimmickSolver";
import {
  REDUCED_HIT_STOP_CAP_MS,
  sampleBallAfterImpact,
  sampleBallApproach,
  sampleBallFlight,
  warpBallFlightT,
  type BackViewAnimationTimeline,
} from "../backViewTimeline";
import type { PitchPoint } from "../pitchProjection";
import { HYBRID_BALL_RADIUS_M } from "./npcBodyVolumes";

/** D2a lateral profile parameters (warped flight progress `t`, metres). */
export interface HybridCurlOverride {
  /** Extra lateral offset (m, + = right / far-post side) added to the production x at the bump peak. */
  readonly bulgeM: number;
  /** Peak of the bump on s = t / tIn (tIn = entry-plane progress); 0.5 < peakS < 1 skews it late. */
  readonly peakS: number;
  /** Depth of the entry plane in front of the goal line (m) where the hook ends. */
  readonly entryZM: number;
  /** How far right of the target the ball crosses the entry plane (m); it then glides left into the corner. */
  readonly entryM: number;
}

/**
 * D2a hybrid-only curl overrides (owner, 20 Dec 2026). SEED values tuned against the keeper box,
 * the wall pass, the PAR, the post clearance and the screen bend (tests/engine/pb05c/hybridCurlOverride.test.ts).
 * #12 `screamer_banana_trivela_rocket` stays on the production path: its curl already reads as a
 * banana (screen sagitta 70 px, 78 % of the lateral travel in the last 40 % of flight time).
 */
export const HYBRID_CURL_OVERRIDES: Readonly<Partial<Record<GoalAnimationId, HybridCurlOverride>>> = {
  outside_box_top_bins_curler: { bulgeM: 2.0, peakS: 0.72, entryZM: 1.0, entryM: 0.02 },
};

/** 0..1 bump on [0, 1]: 0 at both ends, peak 1 at s = peakS, slope -1 / (peakS^a (1 - peakS)) at s = 1. */
export function hybridCurlBump(peakS: number, s: number): number {
  if (s <= 0 || s >= 1) return 0;
  const a = peakS / (1 - peakS);
  return (s ** a * (1 - s)) / (peakS ** a * (1 - peakS));
}

export interface CurlEntry {
  /** Entry-plane depth this entry was resolved for (m). */
  readonly entryZM: number;
  /** Warped progress at which the flight crosses the entry plane; 1 if it never does. */
  readonly entryT: number;
  /** Production x at `entryT`. */
  readonly legacyXM: number;
}

const curlEntries = new WeakMap<BackViewAnimationTimeline, CurlEntry>();

/**
 * z is linear in the warped progress (`sampleArc` interpolates it), so the entry plane z = zIn is
 * crossed at tIn = (z0 - zIn) / (z0 - zT). The production x there is read from `sampleBallFlight` at
 * the raw progress whose warp is tIn (bisection on the monotonic `warpBallFlightT`), so no
 * production formula is copied.
 */
function resolveCurlEntry(timeline: BackViewAnimationTimeline, entryZM: number): CurlEntry {
  const cached = curlEntries.get(timeline);
  if (cached?.entryZM === entryZM) return cached;
  const { ballStart, ballTarget, ballPath, flightStartMs, impactAtMs } = timeline;
  let entry: CurlEntry = { entryZM, entryT: 1, legacyXM: ballTarget.xM };
  if (ballStart.zM > entryZM && ballTarget.zM < entryZM) {
    const entryT = (ballStart.zM - entryZM) / (ballStart.zM - ballTarget.zM);
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 60; i += 1) {
      const mid = (lo + hi) / 2;
      if (warpBallFlightT(ballPath.type, mid) < entryT) lo = mid;
      else hi = mid;
    }
    const legacyXM = sampleBallFlight(timeline, flightStartMs + ((lo + hi) / 2) * (impactAtMs - flightStartMs)).xM;
    entry = { entryZM, entryT, legacyXM };
  }
  curlEntries.set(timeline, entry);
  return entry;
}

/**
 * D2a lateral x at warped flight progress `t` (pure). `legacyXM` = production x at the same t,
 * `targetXM` = the timeline's target x, `entry` = entry-plane progress and production x there.
 */
export function hybridCurlLateralXM(
  override: HybridCurlOverride,
  entry: CurlEntry,
  targetXM: number,
  legacyXM: number,
  t: number,
): number {
  const { bulgeM, peakS, entryM } = override;
  const { entryT } = entry;
  if (entryT >= 1) return legacyXM + bulgeM * hybridCurlBump(peakS, t);
  const entryXM = targetXM + entryM;
  if (t >= entryT) return targetXM + (entryXM - targetXM) * ((1 - t) / (1 - entryT));
  const s = t / entryT;
  return legacyXM + bulgeM * hybridCurlBump(peakS, s) + (entryXM - entry.legacyXM) * s * s * s;
}

/**
 * Hybrid flight sampler: `sampleBallFlight` for every clip, with the D2a lateral override on the
 * clips in `HYBRID_CURL_OVERRIDES` (curl paths only). Endpoints, y and z are the production values.
 */
export function sampleHybridBallFlight(timeline: BackViewAnimationTimeline, timeMs: number): PitchPoint {
  const legacy = sampleBallFlight(timeline, timeMs);
  const override = HYBRID_CURL_OVERRIDES[timeline.id];
  if (!override || timeline.ballPath.type !== "curl") return legacy;
  const { flightStartMs, impactAtMs } = timeline;
  if (timeMs <= flightStartMs || timeMs >= impactAtMs) return legacy;
  const t = warpBallFlightT(timeline.ballPath.type, (timeMs - flightStartMs) / (impactAtMs - flightStartMs));
  if (t <= 0 || t >= 1) return legacy;
  const entry = resolveCurlEntry(timeline, override.entryZM);
  return { ...legacy, xM: hybridCurlLateralXM(override, entry, timeline.ballTarget.xM, legacy.xM, t) };
}

/** A teammate plays the ball to the striker, or shoots into the keeper's parry.
 * Only front-facing passes may be mirrored. Rear shots carry a shirt number. */
export type HybridApproachOverride = {
  readonly passerId: string;
  /** Wall and animation time agree up to release, before any parry stop. */
  readonly releaseMs: number;
  readonly from: { readonly xM: number; readonly zM: number };
  readonly apexYM: number;
} & (
  | { readonly pose: "pass"; readonly mirror: boolean; readonly arrival: "contact" }
  | {
      readonly pose: "shoot"; readonly mirror: false; readonly arrival: "parry";
      /** The keeper's gloves at the parry. The production waypoint is 1 m below them on screen. */
      readonly parryAt: PitchPoint;
    }
);

export const HYBRID_APPROACH_OVERRIDES: Readonly<Partial<Record<GoalAnimationId, HybridApproachOverride>>> = {
  tap_in_back_post: {
    passerId: "t1b_square", pose: "pass", mirror: true, arrival: "contact",
    releaseMs: 167, from: { xM: -1.45, zM: 3.32 }, apexYM: 0.17,
  },
  tap_in_rebound_poach: {
    passerId: "t1p_shooter", pose: "shoot", mirror: false, arrival: "parry",
    releaseMs: 233, from: { xM: 2.06, zM: 4.31 }, apexYM: 1.52,
    parryAt: { xM: 1.42, yM: 1.5, zM: 0.9 },
  },
  inside_box_acrobatic_header_chip: {
    passerId: "t2h_far", pose: "pass", mirror: false, arrival: "contact",
    releaseMs: 200, from: { xM: 1.38, zM: 11.13 }, apexYM: 2.24,
  },
  outside_box_edge_half_volley: {
    passerId: "t3v_layoff", pose: "pass", mirror: false, arrival: "contact",
    releaseMs: 270, from: { xM: 1.95, zM: 17.8 }, apexYM: 1.6,
  },
};

/** Approach sampler for the hybrid path: the override where one exists, else the production approach. */
export function sampleHybridBallApproach(timeline: BackViewAnimationTimeline, timeMs: number): PitchPoint {
  const override = HYBRID_APPROACH_OVERRIDES[timeline.id];
  if (!override) return sampleBallApproach(timeline, timeMs);
  // The parry moves to the gloves. Its time, the keeper's hold and the rebound's end stay production.
  const { approach } = timeline;
  const parryAtMs = override.arrival === "parry" ? approach?.via?.[0]?.atMs : undefined;
  const via = override.arrival === "parry" && parryAtMs !== undefined
    ? { atMs: parryAtMs, to: override.parryAt }
    : undefined;
  if (approach && via && timeMs >= via.atMs) {
    return sampleBallApproach({ ...timeline, approach: { ...approach, via: [via] } }, timeMs);
  }
  if (timeMs >= timeline.contactTimeMs) return timeline.ballStart;
  const target = via?.to ?? timeline.ballStart;
  const arrivalMs = via?.atMs ?? timeline.contactTimeMs;
  const y0 = HYBRID_BALL_RADIUS_M;
  const { from, releaseMs, apexYM } = override;
  if (timeMs <= releaseMs) return { xM: from.xM, yM: y0, zM: from.zM };
  const u = (timeMs - releaseMs) / (arrivalMs - releaseMs);
  // In vertex form, the two horizontal distances to the apex are
  // proportional to the square roots of the corresponding height drops.
  const curvature = target.yM === y0
    ? 4 * (apexYM - y0)
    : (Math.sqrt(apexYM - y0) + Math.sqrt(apexYM - target.yM)) ** 2;
  return {
    xM: from.xM + (target.xM - from.xM) * u,
    yM: y0 + (target.yM - y0) * u + curvature * u * (1 - u),
    zM: from.zM + (target.zM - from.zM) * u,
  };
}

export type BallTrackSegment = "approach" | "strike_hold" | "flight" | "impact_hold" | "after_impact";

export interface BallTrackSample {
  readonly position: PitchPoint;
  /** Timeline visibility (misses and `hideAtEnd` rebounds hide the ball); projection not applied. */
  readonly visible: boolean;
  readonly segment: BallTrackSegment;
}

/** Ball position at wall-clock `wallMs` (clamped to the clip). */
export function sampleHybridBallTrack(
  timeline: BackViewAnimationTimeline,
  wallMs: number,
  reducedMotion: boolean,
): BallTrackSample {
  const timeMs = Math.max(0, Math.min(timeline.durationMs, wallMs));
  const sinceImpactMs = timeMs - timeline.impactAtMs;
  if (sinceImpactMs >= 0) {
    const impactStopMs = Math.min(reducedMotion ? REDUCED_HIT_STOP_CAP_MS : Infinity, timeline.freezeFrameMs);
    const after = sampleBallAfterImpact(timeline, sinceImpactMs, impactStopMs);
    return {
      position: after.position,
      visible: after.visible,
      segment: sinceImpactMs < impactStopMs ? "impact_hold" : "after_impact",
    };
  }
  if (timeMs >= timeline.contactTimeMs) {
    return {
      position: sampleHybridBallFlight(timeline, timeMs),
      visible: true,
      segment: timeMs < timeline.flightStartMs ? "strike_hold" : "flight",
    };
  }
  return { position: sampleHybridBallApproach(timeline, timeMs), visible: true, segment: "approach" };
}

/**
 * Wall-clock ms at which the flight segment first crosses depth `zM` (moving toward the goal), or
 * `null` when the flight never reaches that depth (behind the ball start or beyond the target).
 * Reuses the production binary search (`findBallCrossingMs`, integer ms) on the monotonic flight.
 */
export function findHybridBallCrossingMs(timeline: BackViewAnimationTimeline, zM: number): number | null {
  const flight = {
    flightStartMs: timeline.flightStartMs,
    impactAtMs: timeline.impactAtMs,
    sampleAtMs: (ms: number) => sampleHybridBallFlight(timeline, ms),
  };
  const startZ = flight.sampleAtMs(flight.flightStartMs).zM;
  const endZ = flight.sampleAtMs(flight.impactAtMs).zM;
  if (!(zM < startZ && zM > endZ)) return null;
  return findBallCrossingMs(flight, zM);
}

/**
 * PB05c §4.2 anchor mapping: production `backViewTimeline` beats -> squad anchors (pure).
 *
 * Two clocks:
 * - wall clock: the controller's elapsed ms (the ball, the camera and every stage event run on it).
 * - anim clock: `computeAnimClockMs`, which pauses through the strike hit-stop, the impact freeze
 *   and a parry stop (each RM-capped at 83 ms). The squad samples the anim clock so it freezes
 *   with the striker and keeper, and every anchor and ball crossing is converted to it once.
 */
import { GOAL_ANIMATIONS } from "@/contracts/game";
import {
  computeAnimClockMs,
  REDUCED_HIT_STOP_CAP_MS,
  STATIC_REACTION_DELAY_MS,
  type BackViewAnimationTimeline,
} from "../backViewTimeline";
import { resolveCelebration } from "../celebrationPlan";
import type { SquadAnchor, SquadTime } from "./squadTypes";

/** The controller's fixed simulation step. */
export const HYBRID_TICK_MS = 1000 / 60;

export interface HybridClipAnchors {
  readonly reducedMotion: boolean;
  readonly goal: boolean;
  readonly durationMs: number;
  /** Wall-clock ms of each anchor. */
  readonly wall: Readonly<Record<SquadAnchor, number>>;
  /** The same anchors on the anim clock. */
  readonly anim: Readonly<Record<SquadAnchor, number>>;
  /** Active strike hit-stop and impact freeze (RM-capped). */
  readonly strikeStopMs: number;
  readonly impactStopMs: number;
  /** Anim-clock ms of the clip's last instant. */
  readonly animDurationMs: number;
}

/**
 * Production reaction time, exactly as `StadiumStageController.startGoalAnimation` and
 * `sampleResolvedTimeline` derive it: dolly clips cut at `reactionCutAtMs`; lock clips react
 * `STATIC_REACTION_DELAY_MS` after a goal impact and at impact on a miss.
 */
export function hybridReactionAtMs(timeline: BackViewAnimationTimeline): number {
  return timeline.camera.mode === "dolly"
    ? timeline.camera.reactionCutAtMs
    : timeline.impactAtMs + (timeline.outcome !== "miss" ? STATIC_REACTION_DELAY_MS : 0);
}

const anchorCache = new WeakMap<BackViewAnimationTimeline, Map<boolean, HybridClipAnchors>>();

export function resolveHybridClipAnchors(
  timeline: BackViewAnimationTimeline,
  reducedMotion: boolean,
): HybridClipAnchors {
  let byRm = anchorCache.get(timeline);
  if (!byRm) {
    byRm = new Map();
    anchorCache.set(timeline, byRm);
  }
  const cached = byRm.get(reducedMotion);
  if (cached) return cached;

  const goal = GOAL_ANIMATIONS[timeline.id].outcome !== "miss";
  const clock = (ms: number) => computeAnimClockMs(timeline, ms, reducedMotion);
  // The impact freeze as the anim clock applies it: the wall time it swallows after impact.
  const probeMs = timeline.impactAtMs + timeline.freezeFrameMs + 1;
  const impactStopMs = probeMs - clock(probeMs) - (timeline.impactAtMs - clock(timeline.impactAtMs));
  const strikeStopMs = Math.min(
    reducedMotion ? REDUCED_HIT_STOP_CAP_MS : Infinity,
    timeline.flightStartMs - timeline.contactTimeMs,
  );
  const cut = hybridReactionAtMs(timeline);
  const post = goal
    ? resolveCelebration({ animationId: timeline.id, tier: timeline.outcome, startMs: cut })?.startMs ?? cut
    : timeline.impactAtMs + timeline.impactRecoveryMs;
  const wall: Record<SquadAnchor, number> = {
    start: 0,
    contact: timeline.contactTimeMs,
    flight: timeline.flightStartMs,
    impact: timeline.impactAtMs,
    impactEnd: timeline.impactAtMs + impactStopMs,
    cut,
    post,
  };
  const anim = Object.fromEntries(
    (Object.keys(wall) as SquadAnchor[]).map((key) => [key, clock(wall[key])]),
  ) as Record<SquadAnchor, number>;
  const anchors: HybridClipAnchors = {
    reducedMotion,
    goal,
    durationMs: timeline.durationMs,
    wall,
    anim,
    strikeStopMs,
    impactStopMs,
    animDurationMs: clock(timeline.durationMs),
  };
  byRm.set(reducedMotion, anchors);
  return anchors;
}

/** Anim-clock ms of a squad time. */
export function resolveSquadTimeMs([anchor, offsetMs]: SquadTime, anchors: HybridClipAnchors): number {
  return anchors.anim[anchor] + offsetMs;
}

/**
 * The controller's tick lattice: `elapsed = min(duration, elapsed + 1000/60)` accumulated per
 * tick (a running sum, not `tick * 1000/60`), from the first tick to the completing one. The
 * hybrid director must sample on exactly these times for C12 event parity.
 */
export function hybridClipTickTimesMs(durationMs: number): readonly number[] {
  const out: number[] = [];
  let elapsedMs = 0;
  for (let guard = 0; guard < 100_000; guard += 1) {
    elapsedMs = Math.min(durationMs, elapsedMs + HYBRID_TICK_MS);
    out.push(elapsedMs);
    if (elapsedMs >= durationMs) break;
  }
  return out;
}

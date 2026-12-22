/**
 * Hybrid-only acting (pure): clips whose striker and keeper play their own beats instead of the
 * production ones. Every stage event keeps its production time; only what the men do between them
 * changes. Drawn from the small native striker sheet (`strikerSmall.ts`).
 *
 * #3 `tap_in_goal_line_walk_in`, "The Wait" (owner's choice, 2026-12-22):
 *
 *    0- 450  sprints clear with #5 behind him; 150 touch: knocks it past the keeper, who dives late
 *  450- 616  brakes and (550, touch) stops the ball dead under his sole on the goal line
 *  616- 716  turns round to us, his other foot taking over on the ball
 *  716- 883  hands on hips, then a glance at #5 bearing down on him
 *  883-1016  shrugs while #5 slides in, too late
 * 1016-1216  loads and (1100, contact) backheels it in
 * 1216-1900  opens his arms (1300, impact)
 *
 * The run is distance driven like the production beats (`optionABeats.ts`): a running frame carries
 * its own metres, a standing one carries none, so the feet cannot skate.
 */
import type { GoalAnimationId } from "@/contracts/game";
import type { BackViewAnimationTimeline } from "../backViewTimeline";
import type { OptionAKeeperFrameId } from "../optionAFrameIds";
import type { PitchPoint } from "../pitchProjection";
import type { StrikerSmallFrame } from "../strikerSmall";
import type { NpcFaceState, StrikerFaceState } from "./types";

export interface HybridStrikerBeat {
  readonly frame: StrikerSmallFrame;
  /** Drawn instead under reduced motion (loops only). */
  readonly calmFrame?: StrikerSmallFrame;
  readonly startMs: number;
  /** Metres run during this beat; 0 = he stands. */
  readonly moveM: number;
  readonly face: StrikerFaceState;
  /** Eyes: -1 screen left, 0 at us, 1 screen right. */
  readonly look: -1 | 0 | 1;
}

/** The keeper once he has landed. The dive itself stays the timeline's `KeeperPlan`. */
export interface HybridKeeperBeat {
  readonly startMs: number;
  /** null = whatever frame the plan plays. */
  readonly frame: OptionAKeeperFrameId | null;
  readonly calmFrame?: OptionAKeeperFrameId;
  readonly face: NpcFaceState;
}

export interface HybridClipActing {
  /** He runs a straight line from here to `strikerContact`, and is there when the metres are used up. */
  readonly strikerStart: { readonly xM: number; readonly zM: number };
  readonly striker: readonly HybridStrikerBeat[];
  readonly keeper: readonly HybridKeeperBeat[];
  /** One ball size for the whole clip: it is the story, and a swap under the sole would pop. */
  readonly ballSizePx: 12;
}

type Row = readonly [frame: StrikerSmallFrame, startMs: number, moveM: number, face?: StrikerFaceState, look?: -1 | 0 | 1, calm?: StrikerSmallFrame];
const beats = (rows: readonly Row[]): readonly HybridStrikerBeat[] =>
  rows.map(([frame, startMs, moveM, face = "none", look = 0, calmFrame]) =>
    ({ frame, startMs, moveM, face, look, ...(calmFrame ? { calmFrame } : {}) }));

export const HYBRID_CLIP_ACTING: Readonly<Partial<Record<GoalAnimationId, HybridClipActing>>> = {
  tap_in_goal_line_walk_in: {
    strikerStart: { xM: 0.25, zM: 3.48 },
    ballSizePx: 12,
    striker: beats([
      ["sprint_0", 0, 0.78],
      ["carry_tap", 100, 0.62],
      ["sprint_1", 200, 0.66],
      ["sprint_2", 283, 0.66],
      ["sprint_3", 366, 0.62],
      ["line_brake", 450, 0.4],
      ["sole_stop", 549, 0],
      ["turn_back", 616, 0],
      ["turn_side", 649, 0],
      ["turn_front", 683, 0, "focus", -1],
      ["line_wait", 716, 0, "focus", 0],
      ["line_glance", 799, 0, "focus", -1],
      ["line_shrug_rise", 883, 0, "happy", 0],
      ["line_shrug", 916, 0, "happy", 0],
      ["heel_load", 1016, 0, "grit", 1],
      ["heel_hit", 1099, 0, "grit", 1],
      ["heel_follow", 1149, 0, "grit", 1],
      ["arms_rise", 1216, 0, "wide", 0],
      ["arms_wide", 1266, 0, "wide", 0],
      ["arms_wide_high", 1466, 0, "happy", 0, "arms_wide"],
      ["arms_wide", 1633, 0, "happy", 0],
      ["arms_wide_high", 1766, 0, "happy", 0, "arms_wide"],
    ]),
    keeper: [
      { startMs: 0, frame: null, face: "focus" },
      { startMs: 150, frame: null, face: "brace" },
      { startMs: 366, frame: null, face: "dazed" },
      // He lifts his head: the striker is just standing there.
      { startMs: 749, frame: "land_slide_r", face: "shock" },
      { startMs: 983, frame: "lie_beaten_r", face: "shock" },
      { startMs: 1299, frame: "lie_beaten_r", face: "despair" },
      // Beats the turf.
      { startMs: 1449, frame: "land_slide_r", calmFrame: "lie_beaten_r", face: "despair" },
      { startMs: 1533, frame: "lie_beaten_r", face: "despair" },
      { startMs: 1616, frame: "land_slide_r", calmFrame: "lie_beaten_r", face: "despair" },
      { startMs: 1699, frame: "lie_beaten_r", face: "despair" },
    ],
  },
};

const current = <T extends { readonly startMs: number }>(list: readonly T[], ms: number): T => {
  let found = list[0]!;
  for (const beat of list) if (beat.startMs <= ms) found = beat;
  return found;
};

export interface HybridStrikerActing {
  readonly frame: StrikerSmallFrame;
  readonly face: StrikerFaceState;
  readonly look: -1 | 0 | 1;
}

/** Frame and face at anim-clock `ms`, or null for the clips that keep the production acting. */
export function sampleHybridStrikerActing(id: GoalAnimationId, ms: number, reducedMotion: boolean): HybridStrikerActing | null {
  const acting = HYBRID_CLIP_ACTING[id];
  if (!acting) return null;
  const { frame, calmFrame, face, look } = current(acting.striker, ms);
  return { frame: (reducedMotion && calmFrame) || frame, face, look };
}

export function sampleHybridKeeperActing(id: GoalAnimationId, ms: number, reducedMotion: boolean): Omit<HybridKeeperBeat, "startMs"> | null {
  const acting = HYBRID_CLIP_ACTING[id];
  if (!acting) return null;
  const { frame, calmFrame, face } = current(acting.keeper, ms);
  return { frame: (reducedMotion && calmFrame) || frame, face };
}

/** Metres run by anim-clock `ms`. */
export function hybridStrikerTravelM(acting: HybridClipActing, ms: number): number {
  let run = 0;
  acting.striker.forEach((beat, i) => {
    const endMs = acting.striker[i + 1]?.startMs ?? Infinity;
    if (beat.moveM > 0) run += beat.moveM * Math.max(0, Math.min(1, (ms - beat.startMs) / (endMs - beat.startMs)));
  });
  return run;
}

/** Ground position at anim-clock `ms`, or null for the clips that keep the production run-up. */
export function sampleHybridStrikerPosition(timeline: BackViewAnimationTimeline, ms: number): PitchPoint | null {
  const acting = HYBRID_CLIP_ACTING[timeline.id];
  if (!acting) return null;
  const { strikerStart: from } = acting;
  const to = timeline.strikerContact;
  const u = Math.min(1, hybridStrikerTravelM(acting, ms) / Math.hypot(to.xM - from.xM, to.zM - from.zM));
  return { xM: from.xM + (to.xM - from.xM) * u, yM: 0, zM: from.zM + (to.zM - from.zM) * u };
}


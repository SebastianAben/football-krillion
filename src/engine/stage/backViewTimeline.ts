import { GOAL_ANIMATIONS, type GoalAnimationId } from "@/contracts/game";
import {
  ANIMATION_TIMELINES,
  type AnimationPhase,
  type AnimationTimeline,
  type KeeperPose,
  type StrikerPose,
} from "./animationTimeline";
import {
  createBackViewCamera,
  REDUCED_MOTION_DOLLY_BALL_GAP_M,
  sampleBackViewCameraEffects,
  sampleBackViewCameraZ,
  STRIKER_CAM_GAP_M,
  type CameraTraumaImpulse,
} from "./backViewCamera";
import {
  computeBackdropOffsetY,
  FOCAL_LENGTH_PX,
  GOAL_DEPTH_M,
  GOAL_HALF_WIDTH_M,
  GOAL_HEIGHT_M,
  projectPitch,
  selectBallSizePx,
  selectKeeperSizeBucket,
  VIEWPORT_HEIGHT,
  type KeeperSizeBucket,
  type PitchPoint,
} from "./pitchProjection";

export type StrikerRigKind = "striker" | "bear";

export type BackViewStrikerPose =
  | Exclude<StrikerPose, "celebrate" | "dejected">
  | "windup_hold"
  | "strike_follow"
  | "celebrate_rise"
  | "celebrate_run"
  | "celebrate_front"
  | "dejected_front"
  | "walk_front";

/** Monotonic striker branch phase (§2.1.3): anticipation < strike < follow < reaction. */
export type StrikerAnimPhase = "anticipation" | "strike" | "follow" | "reaction";

export const STRIKER_PX_PER_M = FOCAL_LENGTH_PX / STRIKER_CAM_GAP_M; // 51.948...
export const CONTACT_BOOT_PX = { dx: 22, dy: -14 } as const;

interface BallPath {
  readonly type: "roll" | "drive" | "curl" | "dip" | "lob" | "skied";
  readonly apexYM: number;
  readonly curveXM: number;
}

/** A waypoint's time is absolute for approaches and relative to impact for rebounds. */
interface BallWaypoint {
  readonly atMs: number;
  readonly to: PitchPoint;
  readonly apexYM?: number;
}

interface KeeperCue {
  readonly start: PitchPoint;
  readonly to: PitchPoint;
  readonly action: KeeperPose;
  readonly startMs: number;
  readonly reachesTargetAtMs?: number;
  readonly dive?: { readonly atMs: number; readonly pose: "dive_low" | "dive_high" };
}

type CameraCue =
  | { readonly mode: "lock" }
  | {
      readonly mode: "dolly";
      readonly endZM: number;
      readonly curvePow: number;
      readonly holdUntilMs?: number;
      readonly dollyStartDelayMs?: number;
      readonly reactionCutAtMs: number;
    };

interface Choreography {
  readonly strikerStart: PitchPoint;
  readonly strikerContact: PitchPoint;
  readonly ballStart: PitchPoint;
  readonly ballPath: BallPath;
  readonly ballTarget: PitchPoint;
  readonly keeper: KeeperCue;
  readonly approach?: { readonly from: PitchPoint; readonly via?: readonly BallWaypoint[] };
  readonly rebound?: { readonly via: readonly BallWaypoint[]; readonly hideAtEnd?: true };
  readonly camera?: CameraCue;
  readonly strikeTrauma?: number;
  readonly mirror?: true;
  /** True when contact occurs in the air (bicycle, diving header) so ballStart keeps its authored yM. */
  readonly airborneContact?: true;
}

type TimelineTiming = Pick<
  AnimationTimeline,
  | "contactTimeMs"
  | "freezeFrameMs"
  | "strikeHitStopMs"
  | "strikeImpactFrameMs"
  | "parry"
  | "netPreset"
  | "netDelayMs"
  | "slowMotionMs"
  | "shakeTrauma"
  | "trailStyle"
  | "christmasSpecialFx"
  | "strikePose"
  | "windupPose"
  | "anticipationPose"
  | "hasLightning"
  | "woodworkOnImpact"
  | "chargeAuraFromMs"
  | "fireworks"
  | "impactZoom"
>;

export interface BackViewAnimationTimeline extends Omit<Choreography, "camera">, TimelineTiming {
  readonly id: GoalAnimationId;
  readonly outcome: AnimationTimeline["outcome"];
  readonly durationMs: number;
  readonly impactAtMs: number;
  readonly flightStartMs: number;
  readonly impactRecoveryMs: number;
  readonly framingCamX: number;
  readonly camera: CameraCue & { readonly startZM: number };
  readonly traumaImpulses: readonly CameraTraumaImpulse[];
}

const TICK_MS = 1000 / 60;
const REDUCED_HIT_STOP_CAP_MS = 83;
const BALL_REST_Y_M = 0.11;
const CELEBRATE_RISE_MS = 166;
const STATIC_REACTION_DELAY_MS = 180;
const SLOW_MOTION_SCALE = 0.35;
const KEEPER_LAUNCH_MS = 83;
const KEEPER_LAND_MS = 150;
const KEEPER_SLIDE_MS = 180;
const KEEPER_SLIDE_M = 0.35;
const KEEPER_MIN_AIR_MS = 150;

function point(xM: number, yM: number, zM: number): PitchPoint {
  return { xM, yM, zM };
}

function ground(xM: number, zM: number): PitchPoint {
  return point(xM, 0, zM);
}

function onTurf(xM: number, zM: number): PitchPoint {
  return point(xM, BALL_REST_Y_M, zM);
}

function path(type: BallPath["type"], apexYM: number, curveXM = 0): BallPath {
  return { type, apexYM, curveXM };
}

function keeper(
  toXM: number,
  action: KeeperPose,
  startMs: number,
  reachesTargetAtMs?: number
): KeeperCue {
  return { start: ground(0, 0.8), to: ground(toXM, 0.8), action, startMs, reachesTargetAtMs };
}

function dolly(
  endZM: number,
  reactionCutAtMs: number,
  curvePow = 1,
  holdUntilMs?: number,
  dollyStartDelayMs?: number
): CameraCue {
  return { mode: "dolly", endZM, reactionCutAtMs, curvePow, holdUntilMs, dollyStartDelayMs };
}

/**
 * Exact back-projection of the kicking boot screen offset into pitch metres (§2.5.1, AP-D5).
 * Ensures the ball's screen X at contact equals striker.screenX + (mirror ? -1 : 1) * bootDxPx.
 */
export function contactBallStart(
  strikerContact: PitchPoint,
  mirror: boolean,
  camX: number,
  ballZOffsetM = 0.5,
  bootDxPx: number = CONTACT_BOOT_PX.dx
): PitchPoint {
  const zM = strikerContact.zM - ballZOffsetM;
  const sS = STRIKER_PX_PER_M;
  const sB = FOCAL_LENGTH_PX / (STRIKER_CAM_GAP_M + ballZOffsetM);
  const dx = (mirror ? -1 : 1) * bootDxPx;
  const xM = camX + ((strikerContact.xM - camX) * sS + dx) / sB;
  return { xM, yM: BALL_REST_Y_M, zM };
}

function defineBaseTimeline<Id extends GoalAnimationId>(
  id: Id,
  choreography: Choreography
): BackViewAnimationTimeline & { readonly id: Id } {
  const { outcome, durationMs, impactAtMs } = GOAL_ANIMATIONS[id];
  const {
    contactTimeMs,
    freezeFrameMs,
    strikeHitStopMs,
    strikeImpactFrameMs,
    parry,
    netPreset,
    netDelayMs,
    slowMotionMs,
    shakeTrauma,
    trailStyle,
    christmasSpecialFx,
    strikePose,
    windupPose,
    anticipationPose,
    hasLightning,
    woodworkOnImpact,
    chargeAuraFromMs,
    fireworks,
    impactZoom,
    ballPath: { aftermath },
  } = ANIMATION_TIMELINES[id];

  const traumaImpulses: CameraTraumaImpulse[] = [];
  if (choreography.strikeTrauma) {
    traumaImpulses.push({ atMs: contactTimeMs, amount: choreography.strikeTrauma });
  }
  if (shakeTrauma > 0) traumaImpulses.push({ atMs: impactAtMs, amount: shakeTrauma });

  return {
    ...choreography,
    id,
    outcome,
    durationMs,
    impactAtMs,
    contactTimeMs,
    freezeFrameMs,
    strikeHitStopMs,
    strikeImpactFrameMs,
    parry,
    netPreset,
    netDelayMs,
    slowMotionMs,
    shakeTrauma,
    trailStyle,
    christmasSpecialFx,
    strikePose,
    windupPose,
    anticipationPose,
    hasLightning,
    woodworkOnImpact,
    chargeAuraFromMs,
    fireworks,
    impactZoom,
    flightStartMs: contactTimeMs + (strikeHitStopMs ?? 0) + (strikeImpactFrameMs ?? 0),
    impactRecoveryMs: aftermath.durationMs,
    framingCamX: 0,
    camera: {
      ...(choreography.camera ?? { mode: "lock" }),
      startZM: choreography.strikerStart.zM + STRIKER_CAM_GAP_M,
    },
    traumaImpulses,
  };
}

/** Raw authored pitch-metre choreography before per-rig framing & boot-contact resolution. */
const RAW_BACKVIEW_TIMELINES: {
  readonly [Id in GoalAnimationId]: BackViewAnimationTimeline & { readonly id: Id };
} = {
  tap_in_back_post: defineBaseTimeline("tap_in_back_post", {
    strikerStart: ground(0.8, 4.3),
    strikerContact: ground(1.15, 3.5),
    approach: { from: onTurf(-12, 3.2) },
    ballStart: onTurf(1.68, 3.0),
    ballPath: path("roll", 0.11),
    ballTarget: point(3.2, 0.2, -GOAL_DEPTH_M),
    keeper: keeper(-2.2, "dive_low", 400),
  }),
  tap_in_rebound_poach: defineBaseTimeline("tap_in_rebound_poach", {
    strikerStart: ground(-1.3, 4.3),
    strikerContact: ground(-1.1, 3.2),
    approach: { from: onTurf(-0.9, 3.8), via: [{ atMs: 500, to: point(0.5, 0.5, 0.9) }] },
    ballStart: onTurf(-0.72, 2.7),
    ballPath: path("roll", 0.2),
    ballTarget: point(1.7, 0.19, -GOAL_DEPTH_M),
    keeper: { ...keeper(0.5, "dive_low", 300, 500), to: ground(0.5, 0.9) },
  }),
  tap_in_goal_line_walk_in: defineBaseTimeline("tap_in_goal_line_walk_in", {
    strikerStart: ground(-1.2, 4.3),
    strikerContact: ground(1.4, 3.2),
    approach: { from: onTurf(-0.75, 3.95), via: [{ atMs: 300, to: onTurf(-0.35, 3.1) }] },
    ballStart: onTurf(1.0, 2.7),
    ballPath: path("roll", 0.11),
    ballTarget: point(0.5, 0.16, -0.3),
    keeper: {
      ...keeper(-0.7, "rush", 0, 300),
      to: ground(-0.7, 2.3),
      dive: { atMs: 450, pose: "dive_low" },
    },
  }),
  inside_box_near_post_drive: defineBaseTimeline("inside_box_near_post_drive", {
    strikerStart: ground(0.8, 12.2),
    strikerContact: ground(0.75, 11.6),
    ballStart: onTurf(1.25, 11.1),
    ballPath: path("drive", 0.5),
    ballTarget: point(3.5, 0.3, -1.2),
    keeper: { ...keeper(2.4, "dive_low", 530, 600), start: ground(-0.6, 0.8) },
  }),
  inside_box_penalty_finesse: defineBaseTimeline("inside_box_penalty_finesse", {
    strikerStart: ground(-1.6, 12.3),
    strikerContact: ground(-0.8, 11.5),
    ballStart: onTurf(-0.4, 11.0),
    ballPath: path("curl", 0.45, -0.6),
    ballTarget: point(3.15, 0.3, -GOAL_DEPTH_M),
    keeper: keeper(-2.4, "dive_low", 500),
  }),
  inside_box_acrobatic_header_chip: defineBaseTimeline("inside_box_acrobatic_header_chip", {
    strikerStart: ground(-1.4, 12.3),
    strikerContact: ground(-0.9, 11.7),
    approach: { from: point(-9, 2.2, 13) },
    ballStart: point(-0.85, 1.05, 11.2),
    ballPath: path("drive", 1.1),
    ballTarget: point(1.9, 0.9, -GOAL_DEPTH_M),
    keeper: keeper(-0.8, "dive_low", 650),
    airborneContact: true,
  }),
  outside_box_top_bins_curler: defineBaseTimeline("outside_box_top_bins_curler", {
    strikerStart: ground(-2, 21.2),
    strikerContact: ground(-1.4, 21),
    ballStart: onTurf(-1.04, 20.5),
    ballPath: path("curl", 3.4, 1.8),
    ballTarget: point(3.43, 2.01, -0.8),
    keeper: keeper(2.4, "dive_high", 880, 1050),
  }),
  outside_box_dipping_knuckleball: defineBaseTimeline("outside_box_dipping_knuckleball", {
    strikerStart: ground(1.6, 21.3),
    strikerContact: ground(1.4, 21),
    ballStart: onTurf(1.94, 20.5),
    ballPath: path("dip", 4.2),
    ballTarget: point(-0.45, 0.92, -GOAL_DEPTH_M),
    keeper: keeper(0.3, "dive_high", 1050),
  }),
  outside_box_edge_half_volley: defineBaseTimeline("outside_box_edge_half_volley", {
    strikerStart: ground(-1.3, 21.3),
    strikerContact: ground(-1.2, 21),
    approach: { from: point(-0.6, 9, 27), via: [{ atMs: 500, to: point(-1.1, 1.35, 20.9) }] },
    ballStart: onTurf(-0.83, 20.5),
    ballPath: path("drive", 1.6),
    ballTarget: point(1.6, 1.3, -GOAL_DEPTH_M),
    keeper: keeper(1, "dive_high", 1100),
  }),
  screamer_30_yard_thunderbastard: defineBaseTimeline("screamer_30_yard_thunderbastard", {
    strikerStart: ground(-1, 30.7),
    strikerContact: ground(-0.9, 29.5),
    ballStart: onTurf(-0.51, 29.0),
    ballPath: path("drive", 2.6),
    ballTarget: point(0.6, 2.38, 0),
    rebound: {
      via: [
        { atMs: 165, to: onTurf(0.65, -0.6) },
        { atMs: 200, to: point(0.7, 0.9, -GOAL_DEPTH_M) },
      ],
    },
    keeper: keeper(0.2, "dive_high", 950),
    camera: dolly(18, 1650),
    strikeTrauma: 0.3,
  }),
  // AP-D6 & AP-Q2: Side-on overhead scissor kick with right-side cross and 100ms dolly delay
  screamer_bicycle_scorpion_kick: defineBaseTimeline("screamer_bicycle_scorpion_kick", {
    strikerStart: ground(-0.8, 29.6),
    strikerContact: ground(-0.8, 29.6),
    approach: { from: point(8, 3, 28) },
    ballStart: point(-0.6, 1.9, 29.2),
    ballPath: path("drive", 2.4),
    ballTarget: point(2.4, 1.9, -GOAL_DEPTH_M),
    keeper: keeper(1.2, "dive_high", 1000),
    camera: dolly(18, 1650, 1, undefined, 100),
    strikeTrauma: 0.4,
    airborneContact: true,
  }),
  screamer_banana_trivela_rocket: defineBaseTimeline("screamer_banana_trivela_rocket", {
    strikerStart: ground(-3.6, 30.3),
    strikerContact: ground(-3.3, 29.8),
    ballStart: onTurf(-3.06, 29.3),
    ballPath: path("curl", 3, -6),
    ballTarget: point(3, 1.5, -GOAL_DEPTH_M),
    keeper: { ...keeper(2.2, "rush", 850), dive: { atMs: 1100, pose: "dive_high" } },
    camera: dolly(18, 1800),
  }),
  half_field_center_circle_lob: defineBaseTimeline("half_field_center_circle_lob", {
    strikerStart: ground(-1.2, 51.5),
    strikerContact: ground(-1.1, 51.5),
    ballStart: onTurf(-0.72, 51.0),
    ballPath: path("lob", 9.5),
    ballTarget: point(0.45, 0.74, -GOAL_DEPTH_M),
    keeper: {
      start: ground(0.6, 4.5),
      to: ground(0.5, 1.2),
      action: "rush",
      startMs: 1300,
      dive: { atMs: 1850, pose: "dive_high" },
    },
    camera: dolly(16, 2900, 1.6),
  }),
  half_field_halfway_meteor_strike: defineBaseTimeline("half_field_halfway_meteor_strike", {
    strikerStart: ground(-1.3, 51.6),
    strikerContact: ground(-1.3, 51.6),
    ballStart: onTurf(-0.93, 51.1),
    ballPath: path("drive", 3.2),
    ballTarget: point(1.3, 1.5, -GOAL_DEPTH_M),
    keeper: keeper(0.9, "dive_high", 1750),
    camera: dolly(16, 2700, 1.2),
    strikeTrauma: 0.5,
  }),
  half_field_no_look_rabona_wonder: defineBaseTimeline("half_field_no_look_rabona_wonder", {
    strikerStart: ground(1.3, 51.4),
    strikerContact: ground(1.3, 51.4),
    ballStart: onTurf(0.93, 50.9),
    ballPath: path("lob", 6),
    ballTarget: point(-2.9, 1.45, -GOAL_DEPTH_M),
    keeper: keeper(-2, "dive_high", 2100),
    camera: dolly(16, 3000, 1.6, 1067),
    mirror: true,
  }),
  miss_fingertip_save: defineBaseTimeline("miss_fingertip_save", {
    strikerStart: ground(-1.3, 18.1),
    strikerContact: ground(-1.2, 17.5),
    ballStart: onTurf(-0.83, 17.0),
    ballPath: path("drive", 2.4),
    ballTarget: point(3, 2.15, 0.8),
    rebound: {
      via: [
        { atMs: 200, to: point(3.3, GOAL_HEIGHT_M, -1), apexYM: 2.75 },
        { atMs: 350, to: point(3.6, 3.6, -4) },
      ],
      hideAtEnd: true,
    },
    keeper: keeper(2.6, "dive_high", 450, 650),
    camera: dolly(20.5, 1000),
  }),
  miss_hit_the_woodwork: defineBaseTimeline("miss_hit_the_woodwork", {
    strikerStart: ground(1.4, 18.1),
    strikerContact: ground(1.3, 17.5),
    ballStart: onTurf(1.84, 17.0),
    ballPath: path("drive", 1.4),
    ballTarget: point(-GOAL_HALF_WIDTH_M, 1.2, 0),
    rebound: {
      via: [
        { atMs: 125, to: onTurf(-3.2, 1) },
        { atMs: 220, to: onTurf(-2, 6), apexYM: 0.6 },
        { atMs: 745, to: onTurf(-18, 9) },
      ],
      hideAtEnd: true,
    },
    keeper: keeper(-1, "dive_low", 450),
    camera: dolly(20.5, 920),
  }),
  miss_skied_over_the_bar: defineBaseTimeline("miss_skied_over_the_bar", {
    strikerStart: ground(-1.2, 18.1),
    strikerContact: ground(-1.1, 17.5),
    ballStart: onTurf(-0.72, 17.0),
    ballPath: path("skied", 8.6),
    ballTarget: point(0.4, 8.6, -10),
    keeper: keeper(0, "ready", 0),
  }),
};

function progressBetween(timeMs: number, startMs: number, endMs: number): number {
  if (timeMs >= endMs) return 1;
  if (timeMs <= startMs) return 0;
  return (timeMs - startMs) / (endMs - startMs);
}

function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}

function easeOutCubic(t: number): number {
  const inv = 1 - Math.max(0, Math.min(1, t));
  return 1 - inv * inv * inv;
}

function easeOutQuad(t: number): number {
  const inv = 1 - Math.max(0, Math.min(1, t));
  return 1 - inv * inv;
}

function elapsedInside(timeMs: number, windowStartMs: number, windowDurMs: number): number {
  if (windowDurMs <= 0) return 0;
  return Math.max(0, Math.min(windowDurMs, timeMs - windowStartMs));
}

function interpolatePoint(from: PitchPoint, to: PitchPoint, t: number): PitchPoint {
  if (t === 0) return from;
  if (t === 1) return to;
  return point(lerp(from.xM, to.xM, t), lerp(from.yM, to.yM, t), lerp(from.zM, to.zM, t));
}

function sampleArc(from: PitchPoint, to: PitchPoint, t: number, ballPath: BallPath): PitchPoint {
  const position = interpolatePoint(from, to, t);
  if (t === 0 || t === 1) return position;
  const { type, curveXM, apexYM } = ballPath;
  let yM = position.yM;
  if (type === "dip") {
    const peak = 0.55;
    yM =
      t < peak
        ? lerp(from.yM, apexYM, 1 - (1 - t / peak) ** 2)
        : lerp(apexYM, to.yM, ((t - peak) / (1 - peak)) ** 2);
  } else if (type !== "roll") {
    yM += 4 * Math.max(0, apexYM - Math.max(from.yM, to.yM)) * t * (1 - t);
  }

  // The Bézier's control point is the chord midpoint plus the lateral curve.
  return point(position.xM + 2 * (1 - t) * t * curveXM, yM, position.zM);
}

function sampleWaypoints(
  origin: PitchPoint,
  startMs: number,
  waypoints: readonly BallWaypoint[],
  timeMs: number
): PitchPoint {
  let from = origin;
  let fromMs = startMs;
  for (const { to, atMs, apexYM } of waypoints) {
    if (timeMs <= atMs) {
      const t = progressBetween(timeMs, fromMs, atMs);
      return apexYM === undefined
        ? interpolatePoint(from, to, t)
        : sampleArc(from, to, t, path("lob", apexYM));
    }
    from = to;
    fromMs = atMs;
  }
  return from;
}

function sampleBallApproach(timeline: BackViewAnimationTimeline, timeMs: number): PitchPoint {
  const { approach, ballStart, contactTimeMs, parry } = timeline;
  if (!approach) return ballStart;

  const lastWaypoint = approach.via?.at(-1);
  if (lastWaypoint && timeMs <= lastWaypoint.atMs) {
    return sampleWaypoints(approach.from, 0, approach.via ?? [], timeMs);
  }
  const from = lastWaypoint?.to ?? approach.from;
  const startMs = (lastWaypoint?.atMs ?? 0) + (parry?.hitStopMs ?? 0);
  const t = progressBetween(timeMs, startMs, contactTimeMs);
  return parry
    ? sampleArc(from, ballStart, t, path("lob", 0.9))
    : interpolatePoint(from, ballStart, t);
}

function sampleBallFlight(timeline: BackViewAnimationTimeline, timeMs: number): PitchPoint {
  const { flightStartMs, impactAtMs, ballStart, ballTarget, ballPath } = timeline;
  const t = progressBetween(timeMs, flightStartMs, impactAtMs);
  const position = sampleArc(ballStart, ballTarget, t, ballPath);
  if (ballPath.type !== "dip") return position;

  // The wobble fades in and out so the authored start and net contact stay exact.
  const wobbleXM =
    0.15 * Math.sin(((timeMs - flightStartMs) * 2 * Math.PI * 8) / 1000) * Math.sin(Math.PI * t);
  return { ...position, xM: position.xM + wobbleXM };
}

function sampleBallAfterImpact(
  timeline: BackViewAnimationTimeline,
  sinceImpactMs: number,
  impactStopMs: number
): { position: PitchPoint; visible: boolean; trailT: number } {
  const { ballTarget, outcome, rebound, impactRecoveryMs } = timeline;
  const trajectoryEnd = rebound?.via.at(-1);
  const motionMs = sinceImpactMs - impactStopMs;
  const trailT = 1 - progressBetween(motionMs, 0, impactRecoveryMs);

  if (rebound && trajectoryEnd && sinceImpactMs <= trajectoryEnd.atMs) {
    const position = sampleWaypoints(ballTarget, impactStopMs, rebound.via, sinceImpactMs);
    return { position, visible: !rebound.hideAtEnd || sinceImpactMs < trajectoryEnd.atMs, trailT };
  }
  if (outcome === "miss") {
    return { position: trajectoryEnd?.to ?? ballTarget, visible: false, trailT: 0 };
  }

  const from = trajectoryEnd?.to ?? ballTarget;
  const settlingMs = sinceImpactMs - (trajectoryEnd?.atMs ?? impactStopMs);
  const seconds = Math.max(0, settlingMs) / 1000;
  const yM = Math.max(BALL_REST_Y_M, from.yM - 0.5 * 9.8 * seconds ** 2);
  // Deep nets catch the ball in place. Near-side impacts and walk-ins roll back into the net.
  const zM = lerp(from.zM, -GOAL_DEPTH_M, progressBetween(settlingMs, 0, impactRecoveryMs));
  return { position: point(from.xM, yM, zM), visible: true, trailT };
}

/** Freeze-aware monotonic animation clock (§2.1.2). */
function computeAnimClockMs(
  timeline: BackViewAnimationTimeline,
  timeMs: number,
  reducedMotion: boolean
): number {
  const stopCapMs = reducedMotion ? REDUCED_HIT_STOP_CAP_MS : Infinity;
  const strikeStopMs = Math.min(stopCapMs, timeline.flightStartMs - timeline.contactTimeMs);
  const impactStopMs = Math.min(stopCapMs, timeline.freezeFrameMs);
  const parryStopMs = timeline.parry ? Math.min(stopCapMs, timeline.parry.hitStopMs) : 0;

  return Math.max(
    0,
    timeMs -
      elapsedInside(timeMs, timeline.contactTimeMs, strikeStopMs) -
      elapsedInside(timeMs, timeline.impactAtMs, impactStopMs) -
      (timeline.parry ? elapsedInside(timeMs, timeline.parry.atMs, parryStopMs) : 0)
  );
}

export interface KeeperDiveTiming {
  readonly isDiving: boolean;
  readonly diveKind: "low" | "high";
  readonly divePose: "dive_low" | "dive_high";
  readonly diveStartMs: number;
  readonly airStartMs: number;
  readonly reachesTargetAtMs: number;
  readonly landMs: number;
  readonly apexYM: number;
  readonly isSaveClip: boolean;
}

export function getKeeperDiveTiming(timeline: BackViewAnimationTimeline): KeeperDiveTiming {
  const { keeper: cue, impactAtMs, parry, netPreset } = timeline;
  const isDiving =
    cue.action === "dive_low" || cue.action === "dive_high" || cue.dive !== undefined;
  const divePose: "dive_low" | "dive_high" =
    cue.dive?.pose ?? (cue.action === "dive_high" ? "dive_high" : "dive_low");
  const diveKind: "low" | "high" = divePose === "dive_high" ? "high" : "low";
  const diveStartMs = cue.dive ? cue.dive.atMs : cue.startMs;
  const airStartMs = diveStartMs + KEEPER_LAUNCH_MS;
  const reachesTargetAtMs = cue.reachesTargetAtMs ?? impactAtMs;
  const isSaveClip = netPreset === "brush";

  let landMs: number;
  if (isSaveClip) {
    // Apex lands cleanly on the fingertip touch at impactAtMs (§2.7)
    landMs = 2 * impactAtMs - airStartMs;
  } else if (parry) {
    // Rebound poach: keeper dives to parry the initial shot at parry.atMs, then lands on turf
    landMs = Math.max(2 * parry.atMs - airStartMs, parry.atMs + 100);
  } else {
    landMs = Math.max(reachesTargetAtMs, impactAtMs) + (diveKind === "high" ? 100 : 50);
  }
  if (landMs - airStartMs < KEEPER_MIN_AIR_MS) {
    landMs = airStartMs + KEEPER_MIN_AIR_MS;
  }
  // Cap physical gravity airtime so dive_fall (35% of air window) never exceeds 250ms (§2.7, T5)
  const maxAirMs = diveKind === "high" ? 550 : 450;
  if (landMs - airStartMs > maxAirMs) {
    landMs = airStartMs + maxAirMs;
  }

  const apexYM = isSaveClip ? 1.0 : diveKind === "high" ? 0.8 : 0.3;

  return {
    isDiving,
    diveKind,
    divePose,
    diveStartMs,
    airStartMs,
    reachesTargetAtMs,
    landMs,
    apexYM,
    isSaveClip,
  };
}

/**
 * Goalkeeper dive lifecycle (§2.7):
 * launch (grounded) -> parabolic rise/stretch -> apex (save/parry) -> fall -> land & slide -> beaten/recover/ready.
 */
function sampleKeeperState(
  timeline: BackViewAnimationTimeline,
  timeMs: number,
  poseTimeMs: number,
  isParrying: boolean,
  animClockMs: number,
  reducedMotion: boolean
): {
  readonly position: PitchPoint;
  readonly pose: KeeperPose;
  readonly diveKind: "low" | "high";
  readonly poseClockMs: number;
  readonly airProgress: number;
} {
  const { keeper: cue, outcome, parry } = timeline;
  const timing = getKeeperDiveTiming(timeline);
  const poseClockFrom = (startMs: number): number =>
    Math.max(0, animClockMs - computeAnimClockMs(timeline, startMs, reducedMotion));

  if (!timing.isDiving || cue.action === "ready") {
    const setStart = Math.max(0, cue.startMs - 150);
    if (cue.action === "ready") {
      return {
        position: cue.start,
        pose: "ready",
        diveKind: "low",
        poseClockMs: poseClockFrom(0),
        airProgress: 0,
      };
    }
    const inSet = poseTimeMs >= setStart;
    return {
      position: cue.start,
      pose: inSet ? "set" : "ready",
      diveKind: "low",
      poseClockMs: poseClockFrom(inSet ? setStart : 0),
      airProgress: 0,
    };
  }

  const { diveStartMs, airStartMs, reachesTargetAtMs, landMs, apexYM, divePose, diveKind, isSaveClip } =
    timing;
  const slideDir = Math.sign(cue.to.xM - cue.start.xM) || 1;

  // Compute world-space horizontal position (eased x + post-land turf slide)
  let xM = cue.start.xM;
  let zM = cue.start.zM;
  if (cue.dive) {
    // Rush phase [startMs .. diveStartMs] then dive [diveStartMs .. reachesTargetAtMs]
    const rushEnd = Math.min(diveStartMs, reachesTargetAtMs);
    if (poseTimeMs < diveStartMs) {
      const rushT = progressBetween(poseTimeMs, cue.startMs, Math.max(cue.startMs + 1, rushEnd));
      xM = lerp(cue.start.xM, lerp(cue.start.xM, cue.to.xM, 0.35), rushT);
      zM = lerp(cue.start.zM, cue.to.zM, rushT);
    } else {
      const diveStartX = lerp(cue.start.xM, cue.to.xM, 0.35);
      const diveEndMs = Math.max(diveStartMs + 1, Math.max(reachesTargetAtMs, landMs - 50));
      const diveT = easeOutCubic(progressBetween(poseTimeMs, diveStartMs, diveEndMs));
      xM = lerp(diveStartX, cue.to.xM, diveT);
      zM = cue.to.zM;
    }
  } else if (poseTimeMs >= diveStartMs) {
    const diveT = easeOutCubic(
      progressBetween(poseTimeMs, diveStartMs, Math.max(diveStartMs + 1, reachesTargetAtMs))
    );
    xM = lerp(cue.start.xM, cue.to.xM, diveT);
    zM = lerp(cue.start.zM, cue.to.zM, diveT);
  }

  // Post-landing turf slide: +0.35m along dive direction over [L, L + 180) easeOutQuad
  if (timeMs >= landMs) {
    const slideT = easeOutQuad(progressBetween(timeMs, landMs, landMs + KEEPER_SLIDE_MS));
    xM += slideDir * KEEPER_SLIDE_M * slideT;
  }

  // Vertical parabolic height arc yM(t) over [D + 83, L)
  let yM = 0;
  let airProgress = 0;
  if (timeMs >= airStartMs && timeMs < landMs) {
    const u = progressBetween(timeMs, airStartMs, landMs);
    airProgress = u;
    yM = apexYM * 4 * u * (1 - u);
  }

  // Determine keeper pose & deterministic segment start
  let pose: KeeperPose = "ready";
  let segmentStartMs = 0;

  if (isParrying && parry) {
    pose = "parry";
    segmentStartMs = parry.atMs;
  } else if (timeMs < cue.startMs) {
    const setAt = Math.max(0, cue.startMs - 150);
    if (timeMs >= setAt && cue.startMs > 0) {
      pose = "set";
      segmentStartMs = setAt;
    } else {
      pose = "ready";
      segmentStartMs = 0;
    }
  } else if (cue.dive && timeMs < diveStartMs) {
    pose = "rush";
    segmentStartMs = cue.startMs;
  } else if (timeMs < airStartMs) {
    pose = divePose;
    segmentStartMs = diveStartMs;
  } else if (timeMs < landMs) {
    const u = progressBetween(timeMs, airStartMs, landMs);
    const saveStartMs = airStartMs + 0.35 * (landMs - airStartMs);
    const fallStartMs = airStartMs + 0.65 * (landMs - airStartMs);
    if (isSaveClip && Math.abs(u - 0.5) <= 0.15) {
      pose = "save";
      segmentStartMs = saveStartMs;
    } else if (u < 0.65) {
      pose = divePose;
      segmentStartMs = diveStartMs;
    } else {
      pose = "dive_fall";
      segmentStartMs = fallStartMs;
    }
  } else if (timeMs < landMs + KEEPER_LAND_MS) {
    pose = "dive_land";
    segmentStartMs = landMs;
  } else if (outcome !== "miss") {
    pose = "beaten";
    segmentStartMs = landMs + KEEPER_LAND_MS;
  } else {
    // Miss / Save recovery lifecycle: [L+150, L+350) stay grounded on turf, [L+350, L+600) recover -> ready
    const recoverStart = landMs + 350;
    const readyAt = landMs + 600;
    if (timeMs >= readyAt) {
      pose = "ready";
      segmentStartMs = readyAt;
    } else if (timeMs >= recoverStart) {
      pose = "recover";
      segmentStartMs = recoverStart;
    } else {
      pose = "dive_land";
      segmentStartMs = landMs;
    }
  }

  return {
    position: point(xM, yM, zM),
    pose,
    diveKind,
    poseClockMs: poseClockFrom(segmentStartMs),
    airProgress,
  };
}

/**
 * Striker pose & monotonic branch phase sampler (§2.1.1–§2.1.3, §2.8).
 * Never re-enters `strikePose` during `isImpactHold` — freezing happens strictly through `animClockMs`.
 */
function sampleStrikerPoseState(
  timeline: BackViewAnimationTimeline,
  timeMs: number,
  runProgress: number,
  reacting: boolean,
  reactionAtMs: number,
  reactionElapsedMs: number,
  lateralRunProgress: number,
  animClockMs: number,
  reducedMotion: boolean
): {
  readonly pose: BackViewStrikerPose;
  readonly animPhase: StrikerAnimPhase;
  readonly poseClockMs: number;
} {
  const { id, contactTimeMs, flightStartMs, camera, outcome } = timeline;
  const poseClockFrom = (startMs: number): number =>
    Math.max(0, animClockMs - computeAnimClockMs(timeline, startMs, reducedMotion));

  // 1. Reaction phase (rank 3)
  if (reacting) {
    if (outcome === "miss") {
      return {
        pose: "dejected_front",
        animPhase: "reaction",
        poseClockMs: poseClockFrom(reactionAtMs),
      };
    }
    if (id === "half_field_no_look_rabona_wonder") {
      return {
        pose: "walk_front",
        animPhase: "reaction",
        poseClockMs: poseClockFrom(reactionAtMs),
      };
    }
    if (camera.mode === "dolly") {
      // Dolly reaction cut lands cleanly on celebrate_run f0 (or celebrate_front once stationary)
      if (lateralRunProgress < 1) {
        return {
          pose: "celebrate_run",
          animPhase: "reaction",
          poseClockMs: poseClockFrom(reactionAtMs),
        };
      }
      return {
        pose: "celebrate_front",
        animPhase: "reaction",
        poseClockMs: poseClockFrom(reactionAtMs + Math.max(0, timeline.durationMs - reactionAtMs - 340)),
      };
    }
    // Lock camera goal: [reactionAt, +166) celebrate_rise -> celebrate_run while moving -> celebrate_front
    if (reactionElapsedMs < CELEBRATE_RISE_MS) {
      return {
        pose: "celebrate_rise",
        animPhase: "reaction",
        poseClockMs: poseClockFrom(reactionAtMs),
      };
    }
    if (lateralRunProgress < 1) {
      return {
        pose: "celebrate_run",
        animPhase: "reaction",
        poseClockMs: poseClockFrom(reactionAtMs + CELEBRATE_RISE_MS),
      };
    }
    const runEndMs = computeLateralRunEndMs(timeline, reactionAtMs);
    return {
      pose: "celebrate_front",
      animPhase: "reaction",
      poseClockMs: poseClockFrom(runEndMs),
    };
  }

  // 2. Anticipation phase (rank 0): strictly timeMs < contactTimeMs
  if (timeMs < contactTimeMs) {
    const { chargeAuraFromMs, anticipationPose, windupPose } = timeline;
    if (chargeAuraFromMs !== undefined && timeMs >= chargeAuraFromMs) {
      return {
        pose: "aura_charge",
        animPhase: "anticipation",
        poseClockMs: poseClockFrom(chargeAuraFromMs),
      };
    }
    if (anticipationPose && timeMs >= anticipationPose.fromMs && timeMs < anticipationPose.untilMs) {
      return {
        pose: anticipationPose.pose,
        animPhase: "anticipation",
        poseClockMs: poseClockFrom(anticipationPose.fromMs),
      };
    }
    const windupAtMs = contactTimeMs * 0.72;
    const windupHoldAtMs = contactTimeMs * 0.92;
    const runAtMs = contactTimeMs * 0.12;
    if (runProgress >= 0.72) {
      if (windupPose) {
        return {
          pose: windupPose,
          animPhase: "anticipation",
          poseClockMs: poseClockFrom(windupAtMs),
        };
      }
      if (runProgress >= 0.92) {
        return {
          pose: "windup_hold",
          animPhase: "anticipation",
          poseClockMs: poseClockFrom(windupHoldAtMs),
        };
      }
      return {
        pose: "windup",
        animPhase: "anticipation",
        poseClockMs: poseClockFrom(windupAtMs),
      };
    }
    if (runProgress >= 0.12) {
      return {
        pose: "run",
        animPhase: "anticipation",
        poseClockMs: poseClockFrom(runAtMs),
      };
    }
    return {
      pose: "idle",
      animPhase: "anticipation",
      poseClockMs: poseClockFrom(0),
    };
  }

  // 3. Strike contact phase (rank 1): NEVER re-entered by isImpactHold! (§2.1.1)
  const strikeEndMs = Math.max(flightStartMs, contactTimeMs + 82);
  if (timeMs < strikeEndMs) {
    // Clips whose windupPose === strikePose share one continuous clock across anticipation -> strike
    const segStart =
      timeline.windupPose === timeline.strikePose ? contactTimeMs * 0.72 : contactTimeMs;
    return {
      pose: timeline.strikePose,
      animPhase: "strike",
      poseClockMs: poseClockFrom(segStart),
    };
  }

  // 4. Follow-through phase (rank 2): walk_front gated STRICTLY to no-look rabona (§2.6)
  if (
    id === "half_field_no_look_rabona_wonder" &&
    camera.mode === "dolly" &&
    camera.holdUntilMs !== undefined &&
    timeMs < camera.holdUntilMs
  ) {
    return {
      pose: "walk_front",
      animPhase: "follow",
      poseClockMs: poseClockFrom(strikeEndMs),
    };
  }
  return {
    pose: "strike_follow",
    animPhase: "follow",
    poseClockMs: poseClockFrom(strikeEndMs),
  };
}

function computeLateralRunStartMs(
  timeline: BackViewAnimationTimeline,
  reactionAtMs: number
): number {
  // Lock camera waits for 166ms celebrate_rise; dolly reaction cut starts running immediately
  return timeline.camera.mode === "dolly" ? reactionAtMs : reactionAtMs + CELEBRATE_RISE_MS;
}

function computeLateralRunEndMs(
  timeline: BackViewAnimationTimeline,
  reactionAtMs: number
): number {
  const startMs = computeLateralRunStartMs(timeline, reactionAtMs);
  const avail = Math.max(0, timeline.durationMs - startMs);
  // Leave ~332ms for in-place jump loop when reaction window is long enough, so zero skating occurs
  if (avail > 580) {
    return timeline.durationMs - 332;
  }
  return timeline.durationMs;
}

function sampleCameraDepth(
  timeline: BackViewAnimationTimeline,
  timeMs: number,
  lockZM: number,
  reducedMotion: boolean,
  reactionCut: boolean
): number {
  const { camera, flightStartMs, impactAtMs, ballStart, ballTarget, outcome } = timeline;
  if (reactionCut || camera.mode === "lock" || timeMs < flightStartMs) return lockZM;

  const { endZM, curvePow, holdUntilMs, dollyStartDelayMs = 0 } = camera;
  if (reducedMotion) {
    if (outcome === "miss") return lockZM;

    // Depth along the flight is linear. Snap the first safe view to the 60 Hz tick.
    const safeBallZM = endZM - REDUCED_MOTION_DOLLY_BALL_GAP_M;
    const t = progressBetween(-safeBallZM, -ballStart.zM, -ballTarget.zM);
    const safeMs = lerp(flightStartMs, impactAtMs, t);
    const cutMs = Math.min(impactAtMs, Math.ceil(safeMs / TICK_MS) * TICK_MS);
    return sampleBackViewCameraZ(lockZM, endZM, timeMs >= cutMs ? 1 : 0, reducedMotion);
  }
  // §2.6: dollyStartDelayMs delays camera dolly without triggering walk_front
  const dollyStartMs = Math.max(
    flightStartMs + dollyStartDelayMs,
    holdUntilMs ?? flightStartMs
  );
  const progress = progressBetween(timeMs, dollyStartMs, impactAtMs);
  return sampleBackViewCameraZ(lockZM, endZM, progress, false, curvePow);
}

// ============================================================================
// Lateral Framing Solver (§2.9, AP-D9) + Per-Rig Timeline Cache
// ============================================================================

const KEEPER_CELL_DIMS: Readonly<Record<KeeperSizeBucket, readonly [w: number, h: number]>> = {
  14: [24, 18],
  20: [32, 24],
  30: [48, 36],
  44: [64, 52],
  68: [96, 80],
  96: [128, 112],
};

export interface Rect2D {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

/**
 * Estimates the keeper's projected bounding box in 640x360 logical pixels for framing overlap checks (§2.9).
 */
export function estimateKeeperScreenBBox(
  screenX: number,
  screenY: number,
  bucket: KeeperSizeBucket,
  pose: KeeperPose
): Rect2D {
  const [cellW, cellH] = KEEPER_CELL_DIMS[bucket];
  const isHorizontal =
    pose === "dive_low" ||
    pose === "dive_high" ||
    pose === "dive_fall" ||
    pose === "dive_land" ||
    pose === "save" ||
    pose === "beaten";

  if (isHorizontal) {
    const halfW = Math.round(cellW * 0.42);
    const h = Math.max(8, Math.round(cellH * 0.42));
    const bottomY =
      pose === "dive_land" || pose === "beaten"
        ? screenY
        : screenY - Math.round(bucket * 0.12);
    return {
      minX: screenX - halfW,
      maxX: screenX + halfW,
      minY: bottomY - h,
      maxY: bottomY,
    };
  }

  const halfW = Math.round(cellW * 0.28);
  return {
    minX: screenX - halfW,
    maxX: screenX + halfW,
    minY: screenY - bucket,
    maxY: screenY,
  };
}

/**
 * Computes the striker's occluder bands (head, shoulders/arms, legs) relative to feet anchor
 * matching the real shipped PNG silhouettes (human 96x128 & bear 112x128, §2.9).
 */
export function estimateStrikerOccluderBands(
  screenX: number,
  feetY: number,
  rigKind: StrikerRigKind
): readonly Rect2D[] {
  if (rigKind === "bear") {
    return [
      // Bear head + ears: ±14px
      { minX: screenX - 14, maxX: screenX + 14, minY: feetY - 118, maxY: feetY - 95 },
      // Bear broad shoulders + capped strike arms: ±28px
      { minX: screenX - 28, maxX: screenX + 28, minY: feetY - 95, maxY: feetY - 42 },
      // Bear stout legs: ±20px
      { minX: screenX - 20, maxX: screenX + 20, minY: feetY - 42, maxY: feetY },
    ];
  }
  return [
    // Human head: ±7px
    { minX: screenX - 7, maxX: screenX + 7, minY: feetY - 116, maxY: feetY - 96 },
    // Human shoulders + strike arms: ±20px
    { minX: screenX - 20, maxX: screenX + 20, minY: feetY - 96, maxY: feetY - 46 },
    // Human legs: ±16px
    { minX: screenX - 16, maxX: screenX + 16, minY: feetY - 46, maxY: feetY },
  ];
}

export function computeKeeperOverlapRatio(
  keeperBox: Rect2D,
  strikerBands: readonly Rect2D[]
): number {
  const kArea = Math.max(1, (keeperBox.maxX - keeperBox.minX) * (keeperBox.maxY - keeperBox.minY));
  let overlapArea = 0;
  for (const band of strikerBands) {
    const ix0 = Math.max(keeperBox.minX, band.minX);
    const ix1 = Math.min(keeperBox.maxX, band.maxX);
    const iy0 = Math.max(keeperBox.minY, band.minY);
    const iy1 = Math.min(keeperBox.maxY, band.maxY);
    if (ix1 > ix0 && iy1 > iy0) {
      overlapArea += (ix1 - ix0) * (iy1 - iy0);
    }
  }
  return Math.min(1, overlapArea / kArea);
}

function resolveGroundedBallStart(
  base: BackViewAnimationTimeline,
  strikerContact: PitchPoint,
  camX: number,
  rigKind: StrikerRigKind
): PitchPoint {
  if (base.airborneContact) {
    return base.ballStart;
  }
  // Walk-in uses run[0]'s leading left boot nudge right beside the turf foot (§2.5.1)
  if (base.id === "tap_in_goal_line_walk_in") {
    const leadBootDx = rigKind === "bear" ? -22 : -25;
    return contactBallStart(strikerContact, false, camX, 0.05, leadBootDx);
  }
  return contactBallStart(strikerContact, base.mirror === true, camX, 0.5);
}

function measureMaxDiveOverlap(
  timeline: BackViewAnimationTimeline,
  rigKind: StrikerRigKind
): number {
  const diveTiming = getKeeperDiveTiming(timeline);
  if (!diveTiming.isDiving) return 0;

  const startMs = diveTiming.diveStartMs;
  const endMs = Math.min(timeline.durationMs, timeline.impactAtMs + 400);
  let maxRatio = 0;

  for (let ms = startMs; ms <= endMs; ms += TICK_MS) {
    const sample = sampleResolvedTimeline(timeline, ms, false);
    if (!sample.striker.visible || !sample.keeper.projected.visible) continue;
    const kBox = estimateKeeperScreenBBox(
      sample.keeper.projected.screenX,
      sample.keeper.projected.screenY,
      sample.keeper.sizeBucket,
      sample.keeper.pose
    );
    const sBands = estimateStrikerOccluderBands(
      sample.striker.projected.screenX,
      sample.striker.projected.screenY,
      rigKind
    );
    const ratio = computeKeeperOverlapRatio(kBox, sBands);
    if (ratio > maxRatio) maxRatio = ratio;
  }

  return maxRatio;
}

function buildResolvedTimeline(
  id: GoalAnimationId,
  rigKind: StrikerRigKind
): BackViewAnimationTimeline {
  const raw = RAW_BACKVIEW_TIMELINES[id];

  const makeCandidate = (camX: number, strikerNudgeXM = 0): BackViewAnimationTimeline => {
    const strikerStart = { ...raw.strikerStart, xM: raw.strikerStart.xM + strikerNudgeXM };
    const strikerContact = { ...raw.strikerContact, xM: raw.strikerContact.xM + strikerNudgeXM };
    const ballStart = resolveGroundedBallStart(raw, strikerContact, camX, rigKind);
    return {
      ...raw,
      strikerStart,
      strikerContact,
      ballStart,
      framingCamX: camX,
    };
  };

  // 1. Search framingCamX from 0 outward in 0.05m steps over [-1.0, +1.0] (§2.9)
  const candidates: number[] = [0];
  for (let step = 1; step <= 20; step += 1) {
    const val = Number((step * 0.05).toFixed(2));
    candidates.push(val, -val);
  }

  let bestTimeline = makeCandidate(0, 0);
  let bestOverlap = measureMaxDiveOverlap(bestTimeline, rigKind);
  if (bestOverlap <= 0.3) {
    return bestTimeline;
  }

  for (const c of candidates) {
    if (c === 0) continue;
    const cand = makeCandidate(c, 0);
    const overlap = measureMaxDiveOverlap(cand, rigKind);
    if (overlap <= 0.3) {
      return cand;
    }
    if (overlap < bestOverlap) {
      bestOverlap = overlap;
      bestTimeline = cand;
    }
  }

  // 2. Fallback: clamp camX = ±1.0 and nudge striker xM by up to ±0.6m without flipping sign(xM)
  const origSign = Math.sign(raw.strikerContact.xM);
  for (const c of [1.0, -1.0]) {
    for (let step = 1; step <= 12; step += 1) {
      const mag = Number((step * 0.05).toFixed(2));
      for (const nudge of [mag, -mag]) {
        const nextContactX = raw.strikerContact.xM + nudge;
        if (origSign !== 0 && Math.sign(nextContactX) !== origSign) continue;
        const cand = makeCandidate(c, nudge);
        const overlap = measureMaxDiveOverlap(cand, rigKind);
        if (overlap <= 0.3) {
          return cand;
        }
        if (overlap < bestOverlap) {
          bestOverlap = overlap;
          bestTimeline = cand;
        }
      }
    }
  }

  return bestTimeline;
}

const TIMELINE_CACHE: Record<
  StrikerRigKind,
  Partial<Record<GoalAnimationId, BackViewAnimationTimeline>>
> = {
  striker: {},
  bear: {},
};

/**
 * Returns the cached Back-View timeline solved for the given rig (`"striker"` or `"bear"`),
 * with per-rig `framingCamX` and exact boot-to-ball `ballStart`.
 */
export function getBackViewTimeline(
  animationId: GoalAnimationId,
  rigKind: StrikerRigKind = "striker"
): BackViewAnimationTimeline {
  const cached = TIMELINE_CACHE[rigKind][animationId];
  if (cached) return cached;
  const resolved = buildResolvedTimeline(animationId, rigKind);
  TIMELINE_CACHE[rigKind][animationId] = resolved;
  return resolved;
}

/** Resolved human-striker timelines (preserves backward compatibility for all callers & tests). */
export const BACKVIEW_ANIMATION_TIMELINES: {
  readonly [Id in GoalAnimationId]: BackViewAnimationTimeline & { readonly id: Id };
} = Object.fromEntries(
  (Object.keys(RAW_BACKVIEW_TIMELINES) as GoalAnimationId[]).map((id) => [
    id,
    getBackViewTimeline(id, "striker"),
  ])
) as {
  readonly [Id in GoalAnimationId]: BackViewAnimationTimeline & { readonly id: Id };
};

function sampleResolvedTimeline(
  timeline: BackViewAnimationTimeline,
  elapsedMs: number,
  reducedMotion = false
) {
  const { id: animationId, outcome, netPreset, contactTimeMs, impactAtMs, flightStartMs, durationMs, parry } =
    timeline;
  const timeMs = Math.max(0, Math.min(durationMs, elapsedMs));
  const isGoal = outcome !== "miss";
  const sinceImpactMs = timeMs - impactAtMs;
  const impactTriggered = sinceImpactMs >= 0;
  const strikeTriggered = timeMs >= contactTimeMs;
  const stopCapMs = reducedMotion ? REDUCED_HIT_STOP_CAP_MS : Infinity;
  const impactStopMs = Math.min(stopCapMs, timeline.freezeFrameMs);
  const strikeStopMs = Math.min(stopCapMs, flightStartMs - contactTimeMs);
  const isStrikeHold = strikeTriggered && timeMs < flightStartMs;
  const isImpactHold = impactTriggered && sinceImpactMs < impactStopMs;
  const isParrying =
    parry !== undefined && timeMs >= parry.atMs && timeMs < parry.atMs + parry.hitStopMs;
  const poseTimeMs = isImpactHold
    ? impactAtMs
    : isStrikeHold
      ? contactTimeMs
      : isParrying
        ? parry.atMs
        : timeMs;
  const animClockMs = computeAnimClockMs(timeline, timeMs, reducedMotion);

  const reactionAtMs =
    timeline.camera.mode === "dolly"
      ? timeline.camera.reactionCutAtMs
      : impactAtMs + (isGoal ? STATIC_REACTION_DELAY_MS : 0);
  const reactionElapsedMs = timeMs - reactionAtMs;
  const reacting = reactionElapsedMs >= 0;
  const reactionCut = reacting && timeline.camera.mode === "dolly";
  const runProgress = progressBetween(poseTimeMs, 0, contactTimeMs);
  const runPosition = interpolatePoint(timeline.strikerStart, timeline.strikerContact, runProgress);

  const lateralRunStartMs = computeLateralRunStartMs(timeline, reactionAtMs);
  const lateralRunEndMs = computeLateralRunEndMs(timeline, reactionAtMs);
  const hasLateralRun = isGoal && animationId !== "half_field_no_look_rabona_wonder";
  const lateralRunProgress = hasLateralRun
    ? progressBetween(timeMs, lateralRunStartMs, lateralRunEndMs)
    : 1;
  const lateralRun = hasLateralRun ? 1.5 * lateralRunProgress : 0;
  const isLateralRunning =
    hasLateralRun && timeMs >= lateralRunStartMs && timeMs < lateralRunEndMs;

  const strikerPosition = {
    ...runPosition,
    xM: runPosition.xM + Math.sign(runPosition.xM || 1) * lateralRun,
  };
  const lockZM = strikerPosition.zM + STRIKER_CAM_GAP_M;
  const camZ = sampleCameraDepth(timeline, timeMs, lockZM, reducedMotion, reactionCut);
  const zoom = isImpactHold ? timeline.impactZoom ?? 1 : 1;
  const openingBackdrop = computeBackdropOffsetY(timeline.camera.startZM);
  const framing = createBackViewCamera(
    reducedMotion,
    camZ,
    reactionCut ? undefined : openingBackdrop,
    timeline.framingCamX
  );
  const camera = sampleBackViewCameraEffects(
    framing,
    timeMs,
    reactionCut ? [] : timeline.traumaImpulses,
    zoom
  );

  let phase: AnimationPhase = "anticipation";
  if (impactTriggered) phase = reacting && isGoal ? "celebration" : "impact";
  else if (strikeTriggered) phase = timeMs <= flightStartMs ? "strike" : "flight";

  const strikerState = sampleStrikerPoseState(
    timeline,
    timeMs,
    runProgress,
    reacting,
    reactionAtMs,
    reactionElapsedMs,
    isLateralRunning ? lateralRunProgress : 1,
    animClockMs,
    reducedMotion
  );
  const turnsFront =
    strikerState.pose === "celebrate_rise" ||
    strikerState.pose === "celebrate_run" ||
    strikerState.pose === "celebrate_front" ||
    strikerState.pose === "dejected_front" ||
    strikerState.pose === "walk_front" ||
    strikerState.pose === "acrobatic" ||
    animationId === "screamer_bicycle_scorpion_kick";
  const strikerProjected = projectPitch(strikerPosition, camera);

  const keeperState = sampleKeeperState(
    timeline,
    timeMs,
    poseTimeMs,
    isParrying,
    animClockMs,
    reducedMotion
  );
  const keeperProjected = projectPitch(keeperState.position, camera);

  const flightProgress = progressBetween(timeMs, flightStartMs, impactAtMs);
  const ball = impactTriggered
    ? sampleBallAfterImpact(timeline, sinceImpactMs, impactStopMs)
    : {
        position: strikeTriggered
          ? sampleBallFlight(timeline, timeMs)
          : sampleBallApproach(timeline, timeMs),
        visible: true,
        trailT: lerp(0.2, 1, flightProgress),
      };
  const ballProjected = projectPitch(ball.position, camera);
  const ballSizePx = timeMs <= contactTimeMs ? 16 : selectBallSizePx(ballProjected.scale);
  const spinTimeMs =
    timeline.approach && timeMs < contactTimeMs
      ? poseTimeMs
      : Math.max(0, Math.min(timeMs, impactAtMs) - flightStartMs) +
        Math.max(0, sinceImpactMs - impactStopMs);
  const netAtMs = impactAtMs + (timeline.netDelayMs ?? 0);
  const netImpactTriggered = netPreset !== "none" && timeMs >= netAtMs;
  const delayedNetHit = timeline.rebound?.via.find(({ atMs }) => atMs === timeline.netDelayMs);
  const slowMotionMs = (timeline.slowMotionMs ?? 0) * (reducedMotion ? 0.5 : 1);
  const slowMotionActive =
    sinceImpactMs >= impactStopMs && sinceImpactMs < impactStopMs + slowMotionMs;
  const baseLetterboxPx = outcome === "screamer" ? 12 : outcome === "half_field" ? 16 : 0;
  const letterboxPx =
    reducedMotion || reacting
      ? 0
      : camera.zoom === 2
        ? 24
        : Math.round(baseLetterboxPx * progressBetween(timeMs, 0, 200));
  const winterBlast = timeline.christmasSpecialFx === "snowburst" && impactTriggered && !reducedMotion;
  const winterLegend = timeline.christmasSpecialFx === "aurora_sleigh" && !reducedMotion;
  const winterAurora = winterLegend && impactTriggered;

  // §2.6 general dolly cull rule: hide striker cleanly as one cut once boot bottom hits letterbox edge
  const strikerVisible =
    strikerProjected.visible && strikerProjected.screenY - 1 < VIEWPORT_HEIGHT - letterboxPx;

  return {
    phase,
    animClockMs,
    camera,
    letterboxPx,
    reactionCut,
    striker: {
      position: strikerPosition,
      projected: strikerProjected,
      pose: strikerState.pose,
      animPhase: strikerState.animPhase,
      poseClockMs: strikerState.poseClockMs,
      lateralRun,
      isLateralRunning,
      view: turnsFront ? ("front" as const) : ("back" as const),
      mirror: timeline.mirror === true && !turnsFront,
      visible: strikerVisible,
    },
    keeper: {
      position: keeperState.position,
      pose: keeperState.pose,
      diveKind: keeperState.diveKind,
      poseClockMs: keeperState.poseClockMs,
      airProgress: keeperState.airProgress,
      projected: keeperProjected,
      sizeBucket: selectKeeperSizeBucket(keeperProjected.scale),
    },
    ball: {
      position: ball.position,
      projected: ballProjected,
      sizePx: ballSizePx,
      spinStep: Math.floor(spinTimeMs / (1000 / 12)) % (ballSizePx === 5 ? 2 : 8),
      visible: ball.visible && ballProjected.visible,
      trailStyle: timeline.trailStyle,
      trailIntensity: strikeTriggered && timeline.trailStyle !== "none" ? ball.trailT : 0,
      hasLightning: !reducedMotion && phase === "flight" && timeline.hasLightning === true,
    },
    netPreset,
    netImpactTriggered,
    netImpactPosition: delayedNetHit?.to ?? timeline.ballTarget,
    netTimeScale: slowMotionActive ? SLOW_MOTION_SCALE : 1,
    isFreezeFrame: isParrying || (isStrikeHold && timeMs < contactTimeMs + strikeStopMs) || isImpactHold,
    strikeTriggered,
    impactTriggered,
    completed: timeMs === durationMs,
    fxFlags: {
      sparkBurst: impactTriggered && (isGoal || timeline.shakeTrauma > 0),
      woodworkClang: impactTriggered && timeline.woodworkOnImpact === true,
      impactFrame:
        !reducedMotion &&
        strikeTriggered &&
        timeMs < contactTimeMs + (timeline.strikeImpactFrameMs ?? 0),
      chargeAura:
        timeline.chargeAuraFromMs !== undefined &&
        timeMs >= timeline.chargeAuraFromMs &&
        timeMs < flightStartMs,
      fireworks: impactTriggered && !reducedMotion && timeline.fireworks === true,
      crowdUp: impactTriggered && isGoal,
      crowdDip: impactTriggered && !isGoal,
      ledPulse: impactTriggered && (outcome === "screamer" || outcome === "half_field"),
      christmasSnowPuff: strikeTriggered,
      christmasNetSnowShake:
        netImpactTriggered && timeline.christmasSpecialFx === "net_snow_shake",
      christmasSnowburst: winterBlast,
      christmasFireworksRedGold: winterBlast,
      christmasAuroraFlash: winterAurora,
      christmasSleighSilhouette: winterLegend && strikeTriggered,
      staticBurst:
        impactTriggered &&
        reducedMotion &&
        (outcome === "screamer" || outcome === "half_field"),
    },
  };
}

/**
 * Elapsed time follows the authored beats, including the strike and impact holds.
 * Compare latched cue flags with the previous sample to dispatch each event once.
 */
export function sampleBackViewAnimation(
  animationId: GoalAnimationId,
  elapsedMs: number,
  reducedMotion = false,
  rigKind: StrikerRigKind = "striker"
) {
  const timeline = getBackViewTimeline(animationId, rigKind);
  return sampleResolvedTimeline(timeline, elapsedMs, reducedMotion);
}

export type BackViewAnimationSample = ReturnType<typeof sampleBackViewAnimation>;

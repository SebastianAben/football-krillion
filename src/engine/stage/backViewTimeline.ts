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
  type CameraShakeCaps,
  type CameraTraumaImpulse,
} from "./backViewCamera";
import { findBallCrossingMs } from "./gimmicks/gimmickSolver";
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
  type BackViewCamera,
  type KeeperSizeBucket,
  type PitchPoint,
} from "./pitchProjection";
import {
  OPTION_A_BALL_TOUCH_MS,
  OPTION_A_CLIP_BEATS,
  computeBeatDistanceM,
  sampleApproachOffset,
} from "./optionABeats";
import {
  getOptionAKeeperFrameClass,
  type OptionAKeeperFrameClass,
  type OptionAKeeperFrameId,
} from "./optionAFrameIds";
import { STAGE_PROTECTED_RECT } from "./fitStage";

export type StrikerRigKind = "striker" | "bear";

// Structural inputs keep the live timeline independent of any particular clip director.
interface ContactLens {
  readonly wide: { readonly focalLength: number; readonly gapM: number };
}
type ProjectionLens = Pick<BackViewCamera, "camX" | "camY" | "camZ" | "horizonY" | "focalLength">;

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
  /** Decelerating leg (quadratic ease-out) instead of constant speed. */
  readonly easeOut?: true;
}

/**
 * Keeper phase model (revision spec §D.1). Every ms is authored as pre-impact timeline ms
 * and evaluated on the freeze-aware keeper clock (`keeperClockMs`), so the keeper is frozen in
 * all axes during the strike hit-stop and the impact freeze; a landing after impact lands at
 * L + freeze on the wall clock.
 */
export type KeeperTrackKind = "shuffle" | "backpedal" | "rush";
export interface KeeperTrack {
  readonly kind: KeeperTrackKind;
  readonly to: PitchPoint;
  readonly startMs: number;
  readonly endMs: number;
}
export type KeeperAction =
  | {
      readonly kind: "dive_low" | "dive_high";
      readonly pushAtMs: number;
      readonly airMs: number;
      readonly apexYM: number;
      readonly to: PitchPoint;
      readonly saveStretch?: readonly [startMs: number, endMs: number];
      readonly parryLow?: readonly [startMs: number, endMs: number];
    }
  | {
      readonly kind: "jump" | "smother";
      readonly pushAtMs: number;
      readonly airMs: number;
      readonly apexYM: number;
      readonly to: PitchPoint;
    }
  | { readonly kind: "watch"; readonly startMs: number; readonly endMs: number }
  | { readonly kind: "none" };
export type KeeperAftermath =
  | { readonly kind: "lie" }
  | { readonly kind: "stand_beaten" }
  | {
      readonly kind: "kneel";
      readonly getUpAtMs: number;
      readonly kneelAtMs: number;
      readonly landSlideMs?: number;
    }
  | {
      readonly kind: "recover";
      readonly getUpAtMs?: number;
      readonly recoverAtMs: number;
      readonly readyAtMs: number;
    };
export interface KeeperPlan {
  readonly start: PitchPoint;
  readonly setAtMs: number;
  readonly track?: KeeperTrack;
  readonly action: KeeperAction;
  readonly aftermath: KeeperAftermath;
}

/** Back-compat alias: `timeline.keeper` is now the phase plan. */
export type KeeperCue = KeeperPlan;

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
  readonly keeper: KeeperPlan;
  readonly approach?: {
    readonly from: PitchPoint;
    readonly via?: readonly BallWaypoint[];
    /** The final leg to `ballStart` ends here (the ball then rests until contact). */
    readonly arriveAtMs?: number;
    readonly arriveEaseOut?: true;
  };
  readonly rebound?: { readonly via: readonly BallWaypoint[]; readonly hideAtEnd?: true };
  readonly camera?: CameraCue;
  readonly strikeTrauma?: number;
  readonly mirror?: true;
  /** True when contact occurs in the air (bicycle, diving header) so ballStart keeps its authored yM. */
  readonly airborneContact?: true;
  /** Skip the dive-overlap framing solver (walk-in: separation is authored and tested with real bboxes). */
  readonly fixedFraming?: true;
  /** Approach that starts at `ballStart` + offset and arrives at `ballStart` (woodwork sole drag). */
  readonly approachFromBallStart?: { readonly dxM: number; readonly dzM: number; readonly arriveAtMs: number };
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
  /** Hybrid framing can narrow a lateral approach without moving the contact point. */
  readonly approachWidthScale?: number;
  /**
   * Post-reaction outward celebration run distance in metres (authored 1.5 m). The framing
   * solver shortens it per rig so the striker's feet anchor never leaves the PAR.
   */
  readonly lateralRunM: number;
  readonly camera: CameraCue & { readonly startZM: number };
  readonly traumaImpulses: readonly CameraTraumaImpulse[];
  /** Silent dribble touches (stage `touch` event), timeline ms. */
  readonly touchesMs: readonly number[];
}

const TICK_MS = 1000 / 60;
export const REDUCED_HIT_STOP_CAP_MS = 83;
const BALL_REST_Y_M = 0.11;
export const CELEBRATE_RISE_MS = 166;
export const STATIC_REACTION_DELAY_MS = 180;
/** Authored outward celebration-run distance after a goal (metres). */
export const AUTHORED_LATERAL_RUN_M = 1.5;
const SLOW_MOTION_SCALE = 0.35;
const KEEPER_DIVE_PUSH_MS = 83;
const KEEPER_JUMP_LOAD_MS = 67;
const KEEPER_PUSH_TRAVEL = 0.12;
const KEEPER_LAND_SLIDE_MS = 150;
const KEEPER_SLIDE_MS = 180;
const KEEPER_SLIDE_M = 0.35;
const KEEPER_TRACK_STEP_M = 0.25;
const KEEPER_READY_BOB_MS = 400;
const KEEPER_MIN_HORIZONTAL_YM = 0.02;
/** Max hold for one airborne keeper frame; longer airs alternate with a sibling frame. */
const KEEPER_MAX_AIR_FRAME_MS = 250;

/**
 * Boot-to-ball offsets (px right of the anchor, `contact.cx - ax` in atlas-manifest.json) for
 * clips whose Option A contact frame is new in the revision spec, so the ball sits on the baked
 * boot at contact. Other clips keep CONTACT_BOOT_PX. Pinned by a test against the manifest.
 */
export const OPTION_A_CONTACT_BOOT_DX: Readonly<
  Record<StrikerRigKind, Readonly<Partial<Record<GoalAnimationId, number>>>>
> = {
  striker: {
    tap_in_goal_line_walk_in: 10,
    inside_box_near_post_drive: 9,
    outside_box_dipping_knuckleball: 6,
    screamer_30_yard_thunderbastard: 8,
    half_field_center_circle_lob: 10,
    half_field_halfway_meteor_strike: 8,
    miss_fingertip_save: 8,
  },
  bear: {
    tap_in_goal_line_walk_in: 12,
    inside_box_near_post_drive: 11,
    outside_box_dipping_knuckleball: 8,
    screamer_30_yard_thunderbastard: 9,
    half_field_center_circle_lob: 12,
    half_field_halfway_meteor_strike: 9,
    miss_fingertip_save: 9,
  },
};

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

const KEEPER_LINE_Z_M = 0.8;

function dive(
  kind: "dive_low" | "dive_high",
  pushAtMs: number,
  airMs: number,
  apexYM: number,
  toXM: number,
  extra: { readonly saveStretch?: readonly [number, number]; readonly parryLow?: readonly [number, number]; readonly toZM?: number } = {}
): KeeperAction {
  const { toZM = KEEPER_LINE_Z_M, ...windows } = extra;
  return { kind, pushAtMs, airMs, apexYM, to: ground(toXM, toZM), ...windows };
}

function jump(pushAtMs: number, airMs: number, apexYM: number, to: PitchPoint): KeeperAction {
  return { kind: "jump", pushAtMs, airMs, apexYM, to };
}

function shuffle(toXM: number, startMs: number, endMs: number): KeeperTrack {
  return { kind: "shuffle", to: ground(toXM, KEEPER_LINE_Z_M), startMs, endMs };
}

function keeperPlan(
  setAtMs: number,
  action: KeeperAction,
  aftermath: KeeperAftermath = { kind: "lie" },
  extra: { readonly start?: PitchPoint; readonly track?: KeeperTrack } = {}
): KeeperPlan {
  return {
    start: extra.start ?? ground(0, KEEPER_LINE_Z_M),
    setAtMs,
    ...(extra.track ? { track: extra.track } : {}),
    action,
    aftermath,
  };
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
  bootDxPx: number = CONTACT_BOOT_PX.dx,
  preset?: ContactLens,
): PitchPoint {
  const zM = strikerContact.zM - ballZOffsetM;
  const focal = preset?.wide.focalLength ?? FOCAL_LENGTH_PX;
  const gap = preset?.wide.gapM ?? STRIKER_CAM_GAP_M;
  const sS = focal / gap;
  const sB = focal / (gap + ballZOffsetM);
  const dx = (mirror ? -1 : 1) * bootDxPx;
  const xM = camX + ((strikerContact.xM - camX) * sS + dx) / sB;
  return { xM, yM: BALL_REST_Y_M, zM };
}

/** Start of the authored approach path: `strikerContact` + the first beat-table offset (§C.5). */
export function computeStrikerStart(id: GoalAnimationId, strikerContact: PitchPoint): PitchPoint {
  const first = OPTION_A_CLIP_BEATS[id].approach[0]!;
  return ground(strikerContact.xM + first.dxM, strikerContact.zM + first.dzM);
}

function defineBaseTimeline<Id extends GoalAnimationId>(
  id: Id,
  authored: Omit<Choreography, "strikerStart">
): BackViewAnimationTimeline & { readonly id: Id } {
  const choreography: Choreography = {
    ...authored,
    strikerStart: computeStrikerStart(id, authored.strikerContact),
  };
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
    lateralRunM: AUTHORED_LATERAL_RUN_M,
    camera: {
      ...(choreography.camera ?? { mode: "lock" }),
      startZM: choreography.strikerStart.zM + STRIKER_CAM_GAP_M,
    },
    traumaImpulses,
    touchesMs: OPTION_A_BALL_TOUCH_MS[id] ?? [],
  };
}

/** Raw authored pitch-metre choreography before per-rig framing & boot-contact resolution. */
const RAW_BACKVIEW_TIMELINES: {
  readonly [Id in GoalAnimationId]: BackViewAnimationTimeline & { readonly id: Id };
} = {
  tap_in_back_post: defineBaseTimeline("tap_in_back_post", {
    strikerContact: ground(1.15, 3.5),
    approach: { from: onTurf(-12, 3.2) },
    ballStart: onTurf(1.68, 3.0),
    ballPath: path("roll", 0.11),
    ballTarget: point(3.2, 0.2, -GOAL_DEPTH_M),
    // Follows the cross to the near post, then lunges back late (§D.2).
    // Lunge target +0.3 (spec +0.5) keeps the landed keeper out from behind the striker,
    // so the framing solver stays at camX 0 (human) / -0.5 (bear) instead of nudging the striker.
    keeper: keeperPlan(300, dive("dive_low", 580, 250, 0.25, 0.3), { kind: "lie" }, {
      track: shuffle(-0.7, 0, 300),
    }),
  }),
  tap_in_rebound_poach: defineBaseTimeline("tap_in_rebound_poach", {
    strikerContact: ground(-1.1, 3.2),
    // The first shot now arrives from off-frame instead of launching at the striker's feet (§C.5).
    approach: { from: onTurf(-3.5, 8.5), via: [{ atMs: 500, to: point(0.5, 0.5, 0.9) }] },
    ballStart: onTurf(-0.72, 2.7),
    ballPath: path("roll", 0.2),
    ballTarget: point(1.7, 0.19, -GOAL_DEPTH_M),
    keeper: keeperPlan(
      0,
      dive("dive_low", 250, 284, 0.3, 0.5, { toZM: 0.9, parryLow: [483, 533] }),
      { kind: "kneel", getUpAtMs: 767, kneelAtMs: 917 },
      { start: ground(-0.3, KEEPER_LINE_Z_M) }
    ),
  }),
  // §B: feint, take it round the keeper, stroll, sole-stop, toe-tap and point before it crosses.
  tap_in_goal_line_walk_in: defineBaseTimeline("tap_in_goal_line_walk_in", {
    strikerContact: ground(0.75, 0.85),
    approach: {
      from: onTurf(0.25, 2.85),
      via: [
        { atMs: 150, to: onTurf(0.27, 2.3) },
        { atMs: 550, to: onTurf(0.58, 1.3), easeOut: true },
      ],
      arriveAtMs: 1017,
      arriveEaseOut: true,
    },
    ballStart: onTurf(0.8, 0.4),
    ballPath: path("roll", 0.11),
    ballTarget: point(0.55, BALL_REST_Y_M, -0.25),
    fixedFraming: true,
    keeper: keeperPlan(
      0,
      // Spec lands at x -0.8; -0.95 is its fallback for the wider bear so the lying keeper
      // is clear of the striker once the striker walks past the keeper's depth (§B.2, F6f).
      { kind: "smother", pushAtMs: 383, airMs: 83, apexYM: 0.15, to: ground(-0.95, 1.2) },
      { kind: "kneel", landSlideMs: 167, getUpAtMs: 1000, kneelAtMs: 1133 },
      { track: { kind: "rush", to: ground(-0.15, 1.15), startMs: 150, endMs: 383 } }
    ),
  }),
  inside_box_near_post_drive: defineBaseTimeline("inside_box_near_post_drive", {
    strikerContact: ground(0.75, 11.6),
    ballStart: onTurf(1.25, 11.1),
    ballPath: path("drive", 0.5),
    ballTarget: point(3.5, 0.3, -1.2),
    // Beaten for pace (§D.2).
    keeper: keeperPlan(330, dive("dive_low", 530, 250, 0.25, 2.3), { kind: "lie" }, {
      start: ground(-0.6, KEEPER_LINE_Z_M),
    }),
  }),
  inside_box_penalty_finesse: defineBaseTimeline("inside_box_penalty_finesse", {
    strikerContact: ground(-0.8, 11.5),
    ballStart: onTurf(-0.4, 11.0),
    ballPath: path("curl", 0.45, -0.6),
    ballTarget: point(3.15, 0.3, -GOAL_DEPTH_M),
    // Sent the wrong way: the only deliberate pre-commit before contact.
    keeper: keeperPlan(380, dive("dive_low", 450, 300, 0.35, -2.4)),
  }),
  inside_box_acrobatic_header_chip: defineBaseTimeline("inside_box_acrobatic_header_chip", {
    strikerContact: ground(-0.9, 11.7),
    approach: { from: point(-9, 2.2, 13) },
    ballStart: point(-0.85, 1.05, 11.2),
    ballPath: path("drive", 1.1),
    ballTarget: point(1.9, 0.9, -GOAL_DEPTH_M),
    keeper: keeperPlan(480, dive("dive_high", 710, 300, 0.6, 1.6)),
    airborneContact: true,
  }),
  outside_box_top_bins_curler: defineBaseTimeline("outside_box_top_bins_curler", {
    strikerContact: ground(-1.4, 21),
    ballStart: onTurf(-1.04, 20.5),
    ballPath: path("curl", 3.4, 1.8),
    ballTarget: point(3.43, 2.01, -0.8),
    // Fingertips short at the apex.
    keeper: keeperPlan(430, dive("dive_high", 820, 400, 0.8, 2.6), { kind: "lie" }, {
      track: shuffle(0.35, 600, 800),
    }),
  }),
  outside_box_dipping_knuckleball: defineBaseTimeline("outside_box_dipping_knuckleball", {
    strikerContact: ground(1.4, 21),
    ballStart: onTurf(1.94, 20.5),
    ballPath: path("dip", 4.2),
    ballTarget: point(-0.45, 0.92, -GOAL_DEPTH_M),
    // Reads it high; the ball dips under the arms (vertical jump, decision Q4).
    keeper: keeperPlan(430, jump(980, 350, 0.45, ground(0.15, KEEPER_LINE_Z_M)), {
      kind: "stand_beaten",
    }),
  }),
  outside_box_edge_half_volley: defineBaseTimeline("outside_box_edge_half_volley", {
    strikerContact: ground(-1.2, 21),
    approach: { from: point(-0.6, 9, 27), via: [{ atMs: 500, to: point(-1.1, 1.35, 20.9) }] },
    ballStart: onTurf(-0.83, 20.5),
    ballPath: path("drive", 1.6),
    ballTarget: point(1.6, 1.3, -GOAL_DEPTH_M),
    keeper: keeperPlan(680, dive("dive_high", 1030, 350, 0.7, 1.3)),
  }),
  screamer_30_yard_thunderbastard: defineBaseTimeline("screamer_30_yard_thunderbastard", {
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
    // Deliberately late flinch; airborne at impact (vertical jump, decision Q4).
    keeper: keeperPlan(580, jump(850, 250, 0.35, ground(0.2, KEEPER_LINE_Z_M)), {
      kind: "stand_beaten",
    }),
    camera: dolly(18, 1650),
    strikeTrauma: 0.3,
  }),
  // AP-D6 & AP-Q2: Side-on overhead scissor kick with right-side cross and 100ms dolly delay
  screamer_bicycle_scorpion_kick: defineBaseTimeline("screamer_bicycle_scorpion_kick", {
    strikerContact: ground(-0.8, 29.6),
    approach: { from: point(8, 3, 28) },
    ballStart: point(-0.6, 1.9, 29.2),
    ballPath: path("drive", 2.4),
    ballTarget: point(2.4, 1.9, -GOAL_DEPTH_M),
    keeper: keeperPlan(600, dive("dive_high", 960, 350, 0.75, 1.5)),
    camera: dolly(18, 1650, 1, undefined, 100),
    strikeTrauma: 0.4,
    airborneContact: true,
  }),
  screamer_banana_trivela_rocket: defineBaseTimeline("screamer_banana_trivela_rocket", {
    strikerContact: ground(-3.3, 29.8),
    ballStart: onTurf(-3.06, 29.3),
    ballPath: path("curl", 3, -6),
    ballTarget: point(3, 1.5, -GOAL_DEPTH_M),
    // Follows the initial line, then is wrong-footed by the bend.
    keeper: keeperPlan(530, dive("dive_high", 1000, 350, 0.8, 2.2), { kind: "lie" }, {
      track: shuffle(-0.5, 700, 950),
    }),
    camera: dolly(18, 1800),
  }),
  half_field_center_circle_lob: defineBaseTimeline("half_field_center_circle_lob", {
    strikerContact: ground(-1.1, 51.5),
    ballStart: onTurf(-0.72, 51.0),
    ballPath: path("lob", 9.5),
    ballTarget: point(0.45, 0.74, -GOAL_DEPTH_M),
    // Off the line, backpedals, and is beaten over the fingertips (vertical jump, decision Q4).
    keeper: keeperPlan(380, jump(1750, 400, 0.6, ground(0.5, 1.1)), { kind: "stand_beaten" }, {
      start: ground(0.6, 4.5),
      track: { kind: "backpedal", to: ground(0.5, 1.4), startMs: 700, endMs: 1750 },
    }),
    camera: dolly(16, 2900, 1.6),
  }),
  half_field_halfway_meteor_strike: defineBaseTimeline("half_field_halfway_meteor_strike", {
    strikerContact: ground(-1.3, 51.6),
    ballStart: onTurf(-0.93, 51.1),
    ballPath: path("drive", 3.2),
    ballTarget: point(1.3, 1.5, -GOAL_DEPTH_M),
    keeper: keeperPlan(480, dive("dive_high", 1640, 350, 0.75, 1.2), { kind: "lie" }, {
      track: shuffle(0.35, 900, 1300),
    }),
    camera: dolly(16, 2700, 1.2),
    strikeTrauma: 0.5,
  }),
  half_field_no_look_rabona_wonder: defineBaseTimeline("half_field_no_look_rabona_wonder", {
    strikerContact: ground(1.3, 51.4),
    ballStart: onTurf(0.93, 50.9),
    ballPath: path("lob", 6),
    ballTarget: point(-2.9, 1.45, -GOAL_DEPTH_M),
    keeper: keeperPlan(580, dive("dive_high", 2030, 350, 0.75, -2.2), { kind: "lie" }, {
      track: shuffle(-0.4, 1000, 1500),
    }),
    camera: dolly(16, 3000, 1.6, 1067),
    mirror: true,
  }),
  miss_fingertip_save: defineBaseTimeline("miss_fingertip_save", {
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
    // The apex lands on the fingertip touch at impact.
    keeper: keeperPlan(
      280,
      dive("dive_high", 450, 334, 1.0, 2.6, { saveStretch: [650, 750] }),
      { kind: "recover", getUpAtMs: 1150, recoverAtMs: 1300, readyAtMs: 1450 }
    ),
    camera: dolly(20.5, 1000),
  }),
  miss_hit_the_woodwork: defineBaseTimeline("miss_hit_the_woodwork", {
    strikerContact: ground(1.3, 17.5),
    ballStart: onTurf(1.84, 17.0),
    // The ball follows the sole drag into the strike position (§C.5).
    approachFromBallStart: { dxM: 0.45, dzM: 0.05, arriveAtMs: 133 },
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
    keeper: keeperPlan(
      280,
      dive("dive_high", 440, 300, 0.5, -2.3),
      { kind: "recover", getUpAtMs: 973, recoverAtMs: 1123, readyAtMs: 1373 }
    ),
    camera: dolly(20.5, 920),
  }),
  miss_skied_over_the_bar: defineBaseTimeline("miss_skied_over_the_bar", {
    strikerContact: ground(-1.1, 17.5),
    ballStart: onTurf(-0.72, 17.0),
    ballPath: path("skied", 8.6),
    ballTarget: point(0.4, 8.6, -10),
    // Was idle for the whole clip; now sets, watches it over and resets.
    keeper: keeperPlan(
      280,
      { kind: "watch", startMs: 433, endMs: 1000 },
      { kind: "recover", recoverAtMs: 1000, readyAtMs: 1150 }
    ),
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

/**
 * PB05b §A.4.1 monotonic arcade ball flight time warp: w(0) = 0, w(1) = 1.
 * Gives shots punch off the boot, late curl bend, and apex hang-time on lobs.
 */
export function warpBallFlightT(type: BallPath["type"], rawT: number): number {
  const t = Math.max(0, Math.min(1, rawT));
  if (t === 0 || t === 1) return t;
  switch (type) {
    case "roll":
      return 1 - (1 - t) ** 1.35;
    case "drive":
    case "curl":
      return 0.7 * t + 0.3 * (1 - (1 - t) * (1 - t));
    case "lob":
      return Math.max(0, Math.min(1, t + (0.3 * Math.sin(2 * Math.PI * t)) / (2 * Math.PI)));
    case "skied":
      return t;
    case "dip":
      return Math.max(0, Math.min(1, t + (0.15 * Math.sin(2 * Math.PI * t)) / (2 * Math.PI)));
  }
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

  // Late bend on curlers (PB05b §A.4.1): curve term evaluated at t^1.06 (inside goalmouth & 0 at both ends)
  const curveT = type === "curl" ? t ** 1.06 : t;
  return point(position.xM + 2 * (1 - curveT) * curveT * curveXM, yM, position.zM);
}

function sampleWaypoints(
  origin: PitchPoint,
  startMs: number,
  waypoints: readonly BallWaypoint[],
  timeMs: number
): PitchPoint {
  let from = origin;
  let fromMs = startMs;
  for (const { to, atMs, apexYM, easeOut } of waypoints) {
    if (timeMs <= atMs) {
      const linearT = progressBetween(timeMs, fromMs, atMs);
      const t = easeOut ? easeOutQuad(linearT) : linearT;
      return apexYM === undefined
        ? interpolatePoint(from, to, t)
        : sampleArc(from, to, t, path("lob", apexYM));
    }
    from = to;
    fromMs = atMs;
  }
  return from;
}

export function sampleBallApproach(timeline: BackViewAnimationTimeline, timeMs: number): PitchPoint {
  const { approach, ballStart, contactTimeMs, parry } = timeline;
  if (!approach) return ballStart;

  const lastWaypoint = approach.via?.at(-1);
  if (lastWaypoint && timeMs <= lastWaypoint.atMs) {
    return sampleWaypoints(approach.from, 0, approach.via ?? [], timeMs);
  }
  const from = lastWaypoint?.to ?? approach.from;
  const startMs = (lastWaypoint?.atMs ?? 0) + (parry?.hitStopMs ?? 0);
  const arriveMs = Math.min(contactTimeMs, approach.arriveAtMs ?? contactTimeMs);
  const linearT = progressBetween(timeMs, startMs, arriveMs);
  const t = approach.arriveEaseOut ? easeOutQuad(linearT) : linearT;
  return parry
    ? sampleArc(from, ballStart, t, path("lob", 0.9))
    : interpolatePoint(from, ballStart, t);
}

export function sampleBallFlight(timeline: BackViewAnimationTimeline, timeMs: number): PitchPoint {
  const { flightStartMs, impactAtMs, ballStart, ballTarget, ballPath } = timeline;
  const rawT = progressBetween(timeMs, flightStartMs, impactAtMs);
  const t = warpBallFlightT(ballPath.type, rawT);
  const position = sampleArc(ballStart, ballTarget, t, ballPath);
  if (ballPath.type !== "dip") return position;

  // The wobble fades in and out so the authored start and net contact stay exact.
  const wobbleXM =
    0.15 * Math.sin(((timeMs - flightStartMs) * 2 * Math.PI * 8) / 1000) * Math.sin(Math.PI * t);
  return { ...position, xM: position.xM + wobbleXM };
}

export function sampleBallAfterImpact(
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
export function computeAnimClockMs(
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

/**
 * Keeper clock (§D.1): the freeze-aware anim clock, with authored keeper ms mapped onto it by
 * removing only the strike hit-stop and parry stop that precede them. A keeper event authored at
 * X therefore fires at wall X before impact and at X + impact freeze after it.
 */
function authoredKeeperClockMs(
  timeline: BackViewAnimationTimeline,
  authoredMs: number,
  reducedMotion: boolean
): number {
  const stopCapMs = reducedMotion ? REDUCED_HIT_STOP_CAP_MS : Infinity;
  const strikeStopMs = Math.min(stopCapMs, timeline.flightStartMs - timeline.contactTimeMs);
  const parryStopMs = timeline.parry ? Math.min(stopCapMs, timeline.parry.hitStopMs) : 0;
  return (
    authoredMs -
    elapsedInside(authoredMs, timeline.contactTimeMs, strikeStopMs) -
    (timeline.parry ? elapsedInside(authoredMs, timeline.parry.atMs, parryStopMs) : 0)
  );
}

export interface KeeperDiveTiming {
  /** True for any airborne action (dive, jump, smother). */
  readonly isDiving: boolean;
  readonly actionKind: KeeperAction["kind"];
  readonly diveKind: "low" | "high";
  readonly divePose: "dive_low" | "dive_high";
  /** Push start D (authored ms). */
  readonly diveStartMs: number;
  /** Takeoff D + push (authored ms). */
  readonly airStartMs: number;
  /** Landing L (authored ms). */
  readonly landMs: number;
  readonly apexYM: number;
  readonly isSaveClip: boolean;
}

export function getKeeperDiveTiming(timeline: BackViewAnimationTimeline): KeeperDiveTiming {
  const { action } = timeline.keeper;
  const isSaveClip = timeline.netPreset === "brush";
  if (action.kind === "watch" || action.kind === "none") {
    return {
      isDiving: false,
      actionKind: action.kind,
      diveKind: "low",
      divePose: "dive_low",
      diveStartMs: Infinity,
      airStartMs: Infinity,
      landMs: Infinity,
      apexYM: 0,
      isSaveClip,
    };
  }
  const pushMs = action.kind === "jump" || action.kind === "smother" ? KEEPER_JUMP_LOAD_MS : KEEPER_DIVE_PUSH_MS;
  const airStartMs = action.pushAtMs + pushMs;
  const divePose = action.kind === "dive_high" ? "dive_high" : "dive_low";
  return {
    isDiving: true,
    actionKind: action.kind,
    diveKind: divePose === "dive_high" ? "high" : "low",
    divePose,
    diveStartMs: action.pushAtMs,
    airStartMs,
    landMs: airStartMs + action.airMs,
    apexYM: action.apexYM,
    isSaveClip,
  };
}

export interface KeeperPhaseSample {
  readonly position: PitchPoint;
  /** Raw Option A frame before the small-bucket fallback (`selectOptionAKeeperFrame`). */
  readonly frameId: OptionAKeeperFrameId;
  readonly cls: OptionAKeeperFrameClass;
  readonly side: "l" | "r";
  readonly bobY: number;
  /** Legacy pose for the cutout-rig fallback renderer and lab. */
  readonly pose: KeeperPose;
  readonly diveKind: "low" | "high";
  readonly poseClockMs: number;
  readonly airProgress: number;
}

function sideOf(dxM: number, fallback: "l" | "r" = "r"): "l" | "r" {
  if (Math.abs(dxM) < 1e-6) return fallback;
  return dxM < 0 ? "l" : "r";
}

const LEGACY_KEEPER_POSE: Readonly<Record<OptionAKeeperFrameId, KeeperPose>> = {
  ready_0: "ready",
  ready_1: "ready",
  set: "set",
  shuffle_l: "set",
  shuffle_r: "set",
  rush_0: "rush",
  backpedal_0: "rush",
  backpedal_1: "rush",
  push_l: "dive_low",
  push_r: "dive_low",
  dive_low_l: "dive_low",
  dive_low_r: "dive_low",
  dive_high_l: "dive_high",
  dive_high_r: "dive_high",
  save_stretch_l: "save",
  save_stretch_r: "save",
  parry_low_l: "dive_low",
  parry_low_r: "dive_low",
  smother_l: "dive_low",
  smother_r: "dive_low",
  parry: "parry",
  jump_reach: "parry",
  land_slide_l: "dive_land",
  land_slide_r: "dive_land",
  lie_beaten_l: "dive_land",
  lie_beaten_r: "dive_land",
  get_up_l: "recover",
  get_up_r: "recover",
  kneel_beaten: "recover",
  recover: "recover",
  beaten: "beaten",
  watch_up: "ready",
};

/** Splits a long airborne window into main / sibling / main thirds (≤ 250 ms per frame). */
function airFrame<T>(u: number, airMs: number, main: T, sibling: T): T {
  if (airMs <= KEEPER_MAX_AIR_FRAME_MS) return main;
  return u >= 1 / 3 && u < 2 / 3 ? sibling : main;
}

/**
 * Goalkeeper phase sampler (§D.1): ready → set → track → push → ballistic air → aftermath.
 * x and z travel linearly through the air window, so lateral motion is locked to the height arc.
 */
function sampleKeeperState(
  timeline: BackViewAnimationTimeline,
  animClockMs: number,
  reducedMotion: boolean
): KeeperPhaseSample {
  const plan = timeline.keeper;
  const { action, aftermath, track } = plan;
  const tau = animClockMs;
  const k = (ms: number) => authoredKeeperClockMs(timeline, ms, reducedMotion);
  const timing = getKeeperDiveTiming(timeline);

  const out = (
    position: PitchPoint,
    frameId: OptionAKeeperFrameId,
    segStartMs: number,
    side: "l" | "r",
    extra: { readonly bobY?: number; readonly airProgress?: number } = {}
  ): KeeperPhaseSample => ({
    position,
    frameId,
    cls: getOptionAKeeperFrameClass(frameId),
    side,
    bobY: extra.bobY ?? 0,
    pose: LEGACY_KEEPER_POSE[frameId],
    diveKind: timing.diveKind,
    poseClockMs: Math.max(0, tau - segStartMs),
    airProgress: extra.airProgress ?? 0,
  });

  // 1. Ground position through the track phase.
  let trackPos = plan.start;
  let trackSide: "l" | "r" = "r";
  let trackDistM = 0;
  let tracking = false;
  if (track) {
    const s = k(track.startMs);
    const e = k(track.endMs);
    const u = progressBetween(tau, s, Math.max(s + 1, e));
    trackPos = interpolatePoint(plan.start, track.to, u);
    trackSide = sideOf(track.to.xM - plan.start.xM);
    trackDistM = Math.hypot(trackPos.xM - plan.start.xM, trackPos.zM - plan.start.zM);
    tracking = tau >= s && tau < e;
  }

  const readyFrame = (segStart: number): OptionAKeeperFrameId =>
    Math.floor(Math.max(0, tau - segStart) / KEEPER_READY_BOB_MS) % 2 === 0 ? "ready_0" : "ready_1";

  // 2. Before the airborne action (or for watch / none actions).
  const preActionFrame = (): KeeperPhaseSample => {
    if (tracking && track) {
      const step = Math.floor(trackDistM / KEEPER_TRACK_STEP_M);
      const s = k(track.startMs);
      if (track.kind === "shuffle") {
        return out(trackPos, step % 2 === 0 ? `shuffle_${trackSide}` : "set", s, trackSide);
      }
      if (track.kind === "backpedal") {
        return out(trackPos, step % 2 === 0 ? "backpedal_0" : "backpedal_1", s, trackSide);
      }
      return out(trackPos, "rush_0", s, trackSide, { bobY: step % 2 === 0 ? 0 : -1 });
    }
    const setAt = k(plan.setAtMs);
    if (tau < setAt) return out(trackPos, readyFrame(0), 0, trackSide);
    return out(trackPos, "set", setAt, trackSide);
  };

  if (action.kind === "none") {
    return preActionFrame();
  }

  if (action.kind === "watch") {
    const ws = k(action.startMs);
    const we = k(action.endMs);
    if (tau < ws) return preActionFrame();
    if (tau < we) return out(trackPos, "watch_up", ws, trackSide);
    if (aftermath.kind === "recover") {
      const rs = k(aftermath.recoverAtMs);
      const ready = k(aftermath.readyAtMs);
      if (tau < Math.max(rs, we)) return out(trackPos, "watch_up", ws, trackSide);
      if (tau < ready) return out(trackPos, "recover", rs, trackSide);
      return out(trackPos, readyFrame(ready), ready, trackSide);
    }
    return out(trackPos, "watch_up", ws, trackSide);
  }

  // 3. Airborne actions: dive_low / dive_high / jump / smother.
  const D = k(action.pushAtMs);
  if (tau < D) return preActionFrame();

  const from = trackPos;
  const side = sideOf(action.to.xM - from.xM, trackSide);
  const isDive = action.kind === "dive_low" || action.kind === "dive_high";
  const pushMs = isDive ? KEEPER_DIVE_PUSH_MS : KEEPER_JUMP_LOAD_MS;
  const airStart = k(action.pushAtMs + pushMs);
  const land = k(action.pushAtMs + pushMs + action.airMs);

  if (tau < airStart) {
    // Push: grounded, travels 12 % of the way (jump loads in place on `set`).
    const u = progressBetween(tau, D, airStart);
    const travel = action.kind === "jump" ? 0 : KEEPER_PUSH_TRAVEL * u;
    const pos = interpolatePoint(from, action.to, travel);
    const frame: OptionAKeeperFrameId = action.kind === "jump" ? "set" : `push_${side}`;
    return out(pos, frame, D, side);
  }

  if (tau < land) {
    const u = progressBetween(tau, airStart, land);
    // PB05b §A.5: explosive goal-dive launch curve (miss clips stay linear for exact save contact)
    const airTravel =
      isDive && timeline.outcome !== "miss"
        ? 1 - (1 - u) ** 2.2
        : u;
    const travel =
      action.kind === "jump"
        ? u
        : KEEPER_PUSH_TRAVEL + (1 - KEEPER_PUSH_TRAVEL) * airTravel;
    const ground2 = interpolatePoint(from, action.to, travel);
    const pos = point(ground2.xM, action.apexYM * 4 * u * (1 - u), ground2.zM);
    let frame: OptionAKeeperFrameId;
    let segStart = airStart;
    if (action.kind === "jump") {
      frame = airFrame<OptionAKeeperFrameId>(u, action.airMs, "jump_reach", "parry");
    } else if (action.kind === "smother") {
      frame = `smother_${side}`;
    } else {
      const diveAction = action as Extract<KeeperAction, { readonly kind: "dive_low" | "dive_high" }>;
      const main: OptionAKeeperFrameId =
        diveAction.kind === "dive_high" ? `dive_high_${side}` : `dive_low_${side}`;
      const inWindow = (w?: readonly [number, number]) =>
        w !== undefined && tau >= k(w[0]) && tau < k(w[1]);
      if (diveAction.parryLow && inWindow(diveAction.parryLow)) {
        frame = `parry_low_${side}`;
        segStart = k(diveAction.parryLow[0]);
      } else if (diveAction.saveStretch && inWindow(diveAction.saveStretch)) {
        frame = `save_stretch_${side}`;
        segStart = k(diveAction.saveStretch[0]);
      } else if (diveAction.parryLow || diveAction.saveStretch) {
        frame = main;
      } else {
        frame = airFrame<OptionAKeeperFrameId>(u, action.airMs, main, `save_stretch_${side}`);
      }
    }
    // §F6b: a horizontal body is only drawn once it is visibly off the turf (yM >= 0.02);
    // the first / last sliver of the arc keeps the push (takeoff) or landing frame.
    if (getOptionAKeeperFrameClass(frame) === "HORIZONTAL" && pos.yM < KEEPER_MIN_HORIZONTAL_YM) {
      frame = u < 0.5 ? `push_${side}` : `land_slide_${side}`;
    }
    return out(pos, frame, segStart, side, { airProgress: u });
  }

  // 4. Aftermath. Goal dives add a 150ms visual defeat bounce bob before the 0.35m turf slide (§A.5).
  let landed = action.to;
  let defeatBounceBobY = 0;
  if (isDive) {
    const slideDir = Math.sign(action.to.xM - from.xM) || 1;
    const hasDefeatBounce =
      timeline.outcome !== "miss" && aftermath.kind === "lie" && !reducedMotion;
    const bounceMs = hasDefeatBounce ? 150 : 0;
    const bounceV = bounceMs > 0 ? progressBetween(tau, land, land + bounceMs) : 1;
    if (bounceMs > 0 && tau < land + bounceMs) {
      defeatBounceBobY = -Math.round(3 * 4 * bounceV * (1 - bounceV));
    }
    const slideStart = land + bounceMs;
    const slideT = easeOutQuad(
      progressBetween(tau, slideStart, slideStart + KEEPER_SLIDE_MS)
    );
    landed = point(
      action.to.xM + slideDir * KEEPER_SLIDE_M * slideT,
      0,
      action.to.zM
    );
  }

  if (action.kind === "jump" || aftermath.kind === "stand_beaten") {
    return out(landed, action.kind === "jump" ? "beaten" : `lie_beaten_${side}`, land, side, {
      bobY: defeatBounceBobY,
    });
  }

  const landSlideMs = aftermath.kind === "kneel" ? aftermath.landSlideMs ?? KEEPER_LAND_SLIDE_MS : KEEPER_LAND_SLIDE_MS;
  const slideEnd = land + landSlideMs;

  if (aftermath.kind === "lie") {
    if (tau < slideEnd) return out(landed, `land_slide_${side}`, land, side);
    return out(landed, `lie_beaten_${side}`, slideEnd, side);
  }

  if (aftermath.kind === "kneel") {
    const getUp = k(aftermath.getUpAtMs);
    const kneel = k(aftermath.kneelAtMs);
    if (tau < Math.min(slideEnd, getUp)) return out(landed, `land_slide_${side}`, land, side);
    if (tau < getUp) return out(landed, `lie_beaten_${side}`, slideEnd, side);
    if (tau < kneel) return out(landed, `get_up_${side}`, getUp, side);
    return out(landed, "kneel_beaten", kneel, side);
  }

  // recover (misses): stay down on the landing frame, get up, recover, back to ready.
  const getUp = aftermath.getUpAtMs !== undefined ? k(aftermath.getUpAtMs) : land;
  const recoverAt = k(aftermath.recoverAtMs);
  const readyAt = k(aftermath.readyAtMs);
  if (tau < getUp) return out(landed, `land_slide_${side}`, land, side);
  if (tau < recoverAt) return out(landed, `get_up_${side}`, getUp, side);
  if (tau < readyAt) return out(landed, "recover", recoverAt, side);
  return out(landed, readyFrame(readyAt), readyAt, side);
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
    if (id === "tap_in_goal_line_walk_in") {
      // §B.1: the walk-in holds the point; no celebrate_jump and no lateral run.
      return {
        pose: "celebrate_front",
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

export function computeLateralRunStartMs(
  timeline: BackViewAnimationTimeline,
  reactionAtMs: number
): number {
  // Lock camera waits for 166ms celebrate_rise; dolly reaction cut starts running immediately
  return timeline.camera.mode === "dolly" ? reactionAtMs : reactionAtMs + CELEBRATE_RISE_MS;
}

export function computeLateralRunEndMs(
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
  const { camera, flightStartMs, impactAtMs, outcome } = timeline;
  if (reactionCut || camera.mode === "lock" || timeMs < flightStartMs) return lockZM;

  const { endZM, curvePow, holdUntilMs, dollyStartDelayMs = 0 } = camera;
  if (reducedMotion) {
    if (outcome === "miss") return lockZM;

    // PB05b §A.4.1: solve safe cut time on the warped ball path so gap >= 8m holds for lob & rabona.
    const safeBallZM = endZM - REDUCED_MOTION_DOLLY_BALL_GAP_M;
    const safeMs = findBallCrossingMs(
      {
        flightStartMs,
        impactAtMs,
        sampleAtMs: (ms) => sampleBallFlight(timeline, ms),
      },
      safeBallZM
    );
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
  cls: OptionAKeeperFrameClass
): Rect2D {
  const [cellW, cellH] = KEEPER_CELL_DIMS[bucket];
  const isHorizontal = cls === "HORIZONTAL" || cls === "LYING";

  if (isHorizontal) {
    const halfW = Math.round(cellW * 0.42);
    const h = Math.max(8, Math.round(cellH * 0.42));
    const bottomY =
      cls === "LYING" ? screenY : screenY - Math.round(bucket * 0.12);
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
  rigKind: StrikerRigKind,
  preset?: ContactLens,
): PitchPoint {
  if (base.airborneContact) {
    return base.ballStart;
  }
  const bootDx = OPTION_A_CONTACT_BOOT_DX[rigKind][base.id] ?? CONTACT_BOOT_PX.dx;
  // Walk-in: the ball rests under the toe-tap boot, 0.45 m ahead of the striker (§B.2).
  if (base.id === "tap_in_goal_line_walk_in") {
    return contactBallStart(strikerContact, false, camX, 0.45, bootDx, preset);
  }
  return contactBallStart(strikerContact, base.mirror === true, camX, 0.5, bootDx, preset);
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
      sample.keeper.cls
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

/** Feet-anchor x range the striker must stay inside on every rig (PB05a PAR, logical px). */
export const STRIKER_PAR_MIN_X = STAGE_PROTECTED_RECT.left;
export const STRIKER_PAR_MAX_X = STAGE_PROTECTED_RECT.right;

function timelineHasLateralRun(timeline: BackViewAnimationTimeline): boolean {
  return (
    timeline.outcome !== "miss" &&
    timeline.id !== "half_field_no_look_rabona_wonder" &&
    timeline.id !== "tap_in_goal_line_walk_in"
  );
}

function resolveTimelineReactionAtMs(timeline: BackViewAnimationTimeline): number {
  return timeline.camera.mode === "dolly"
    ? timeline.camera.reactionCutAtMs
    : timeline.impactAtMs + (timeline.outcome !== "miss" ? STATIC_REACTION_DELAY_MS : 0);
}

/**
 * Largest distance (px) the striker's visible feet anchor leaves the PAR x-range.
 * `"approach"` covers run-up, contact and follow-through (everything before the outward
 * celebration run, or the whole clip when the clip has none); `"all"` covers the whole clip.
 * Both reduced-motion settings are sampled because hit-stop caps shift the run-up timing.
 */
function measureStrikerParExcessPx(
  timeline: BackViewAnimationTimeline,
  span: "approach" | "all"
): number {
  const stopMs =
    span === "approach" && timelineHasLateralRun(timeline)
      ? computeLateralRunStartMs(timeline, resolveTimelineReactionAtMs(timeline))
      : Infinity;
  let excess = 0;
  for (const reduced of [false, true]) {
    for (let ms = 0; ms <= timeline.durationMs; ms += TICK_MS) {
      if (ms >= stopMs) break;
      const sample = sampleResolvedTimeline(timeline, ms, reduced);
      if (!sample.striker.visible) continue;
      const x = sample.striker.projected.screenX;
      const e = Math.max(STRIKER_PAR_MIN_X - x, x - STRIKER_PAR_MAX_X, 0);
      if (e > excess) excess = e;
    }
  }
  return excess;
}

/**
 * Shortens the outward celebration run (never lengthens it) so the whole visible clip keeps
 * the striker's feet anchor inside the PAR. Bisection on metres; deterministic and cached.
 */
function clampLateralRunToPar(timeline: BackViewAnimationTimeline): BackViewAnimationTimeline {
  if (!timelineHasLateralRun(timeline)) return timeline;
  if (measureStrikerParExcessPx(timeline, "all") <= 0) return timeline;
  let lo = 0;
  let hi = timeline.lateralRunM;
  for (let i = 0; i < 10; i += 1) {
    const mid = (lo + hi) / 2;
    if (measureStrikerParExcessPx({ ...timeline, lateralRunM: mid }, "all") <= 0) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  // Round down to the centimetre so the stored value is stable and still inside the PAR.
  return { ...timeline, lateralRunM: Math.floor(lo * 100) / 100 };
}

interface FramingScore {
  readonly timeline: BackViewAnimationTimeline;
  readonly parExcessPx: number;
  readonly overlap: number;
}

/** Cropping the striker is worse than any keeper overlap: rank PAR excess first. */
function isBetterFraming(a: FramingScore, b: FramingScore): boolean {
  if (a.parExcessPx !== b.parExcessPx) return a.parExcessPx < b.parExcessPx;
  return a.overlap < b.overlap;
}

/** Shared boot and approach resolution. Hybrid callers keep a separate cache from production. */
export function frameBackViewTimeline(
  raw: BackViewAnimationTimeline,
  rigKind: StrikerRigKind,
  camX: number,
  strikerNudgeXM = 0,
  preset?: ContactLens,
): BackViewAnimationTimeline {
  const strikerStart = { ...raw.strikerStart, xM: raw.strikerStart.xM + strikerNudgeXM };
  const strikerContact = { ...raw.strikerContact, xM: raw.strikerContact.xM + strikerNudgeXM };
  const ballStart = resolveGroundedBallStart(raw, strikerContact, camX, rigKind, preset);
  const fromBall = raw.approachFromBallStart;
  const approach = fromBall
    ? {
        from: point(ballStart.xM + fromBall.dxM, ballStart.yM, ballStart.zM + fromBall.dzM),
        arriveAtMs: fromBall.arriveAtMs,
      }
    : raw.approach;
  return {
    ...raw,
    strikerStart,
    strikerContact,
    ballStart,
    ...(approach ? { approach } : {}),
    framingCamX: camX,
  };
}

function buildResolvedTimeline(
  id: GoalAnimationId,
  rigKind: StrikerRigKind
): BackViewAnimationTimeline {
  const raw = RAW_BACKVIEW_TIMELINES[id];

  const makeCandidate = (camX: number, strikerNudgeXM = 0) =>
    frameBackViewTimeline(raw, rigKind, camX, strikerNudgeXM);

  const score = (timeline: BackViewAnimationTimeline): FramingScore => ({
    timeline,
    parExcessPx: measureStrikerParExcessPx(timeline, "approach"),
    overlap: measureMaxDiveOverlap(timeline, rigKind),
  });
  const isAccepted = (s: FramingScore) => s.parExcessPx <= 0 && s.overlap <= 0.3;

  // Every accepted framing is passed through `clampLateralRunToPar`: the smallest re-frame
  // wins (approved shots move as little as possible) and only the outward celebration run is
  // shortened when it alone would leave the PAR.
  let best = score(makeCandidate(0, 0));
  if (raw.fixedFraming || isAccepted(best)) {
    return clampLateralRunToPar(best.timeline);
  }

  // 1. Search framingCamX from 0 outward in 0.05m steps over [-1.0, +1.0] (§2.9).
  //    Hard filter: the striker's run-up + contact stays inside the PAR (both rigs).
  for (let step = 1; step <= 20; step += 1) {
    const val = Number((step * 0.05).toFixed(2));
    for (const c of [val, -val]) {
      const cand = score(makeCandidate(c, 0));
      if (isAccepted(cand)) {
        return clampLateralRunToPar(cand.timeline);
      }
      if (isBetterFraming(cand, best)) best = cand;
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
        const cand = score(makeCandidate(c, nudge));
        if (isAccepted(cand)) {
          return clampLateralRunToPar(cand.timeline);
        }
        if (isBetterFraming(cand, best)) best = cand;
      }
    }
  }

  // 3. Nothing satisfied both: keep the striker inside the PAR and accept the least keeper
  //    overlap (a slightly covered keeper beats a cropped striker on cover-fit phones).
  return clampLateralRunToPar(best.timeline);
}

/** Unframed choreography for independent directors. Never inherits legacy rig nudges. */
export function getAuthoredBackViewTimeline(id: GoalAnimationId): BackViewAnimationTimeline {
  return RAW_BACKVIEW_TIMELINES[id];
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

export function sampleResolvedTimeline(
  timeline: BackViewAnimationTimeline,
  elapsedMs: number,
  reducedMotion = false,
  lens?: ProjectionLens,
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
  // §C.1: distance-driven run-up. LOCO/AIR beats advance their moveM along the approach path;
  // HOLD beats never move, so there is no treadmill and no glide by construction.
  const clipBeats = OPTION_A_CLIP_BEATS[animationId];
  const approachOffset = sampleApproachOffset(
    clipBeats,
    computeBeatDistanceM(clipBeats, Math.min(poseTimeMs, contactTimeMs))
  );
  const runPosition = ground(
    timeline.strikerContact.xM + approachOffset.dxM * (timeline.approachWidthScale ?? 1),
    timeline.strikerContact.zM + approachOffset.dzM
  );

  const lateralRunStartMs = computeLateralRunStartMs(timeline, reactionAtMs);
  const lateralRunEndMs = computeLateralRunEndMs(timeline, reactionAtMs);
  const hasLateralRun =
    isGoal &&
    animationId !== "half_field_no_look_rabona_wonder" &&
    animationId !== "tap_in_goal_line_walk_in";
  const lateralRunProgress = hasLateralRun
    ? progressBetween(timeMs, lateralRunStartMs, lateralRunEndMs)
    : 1;
  const lateralRun = hasLateralRun ? timeline.lateralRunM * lateralRunProgress : 0;
  const isLateralRunning =
    hasLateralRun && timeMs >= lateralRunStartMs && timeMs < lateralRunEndMs;

  const strikerPosition = {
    ...runPosition,
    xM: runPosition.xM + Math.sign(runPosition.xM || 1) * lateralRun,
  };
  const lockZM = strikerPosition.zM + STRIKER_CAM_GAP_M;
  const camZ = lens?.camZ ?? sampleCameraDepth(timeline, timeMs, lockZM, reducedMotion, reactionCut);
  // The hybrid lens already pushes into the goal. A second, ball-centred 2x
  // container zoom would crop the opposite post on the Rabona.
  const zoom = !lens && isImpactHold ? timeline.impactZoom ?? 1 : 1;
  const openingBackdrop = computeBackdropOffsetY(timeline.camera.startZM);
  const reactionCamX = reactionCut
    ? Math.max(-3, Math.min(3, 0.75 * runPosition.xM))
    : timeline.framingCamX;
  const framing = createBackViewCamera(
    reducedMotion,
    camZ,
    reactionCut ? undefined : openingBackdrop,
    reactionCamX
  );
  const tierShakeCaps: CameraShakeCaps =
    outcome === "tap_in"
      ? { maxX: 1, maxY: 1 }
      : outcome === "inside_box"
        ? { maxX: 2, maxY: 1 }
        : outcome === "outside_box"
          ? { maxX: 3, maxY: 2 }
          : outcome === "screamer"
            ? { maxX: 5, maxY: 4 }
            : outcome === "half_field"
              ? { maxX: 6, maxY: 5 }
              : { maxX: 3, maxY: 2 };
  const camera = sampleBackViewCameraEffects(
    lens ? { ...framing, ...lens } : framing,
    timeMs,
    reactionCut ? [] : timeline.traumaImpulses,
    zoom,
    tierShakeCaps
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

  const keeperState = sampleKeeperState(timeline, animClockMs, reducedMotion);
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
  // §C.5: before contact the ball is drawn at its projected size, except at the boot (≤ 0.6 m).
  const nearBallStart =
    Math.hypot(
      ball.position.xM - timeline.ballStart.xM,
      ball.position.zM - timeline.ballStart.zM
    ) <= 0.6 &&
    Math.hypot(
      strikerPosition.xM - timeline.strikerContact.xM,
      strikerPosition.zM - timeline.strikerContact.zM
    ) <= 0.6;
  const pinnedToBoot = timeMs <= contactTimeMs && nearBallStart;
  const ballSizePx = pinnedToBoot ? 16 : selectBallSizePx(ballProjected.scale);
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
      frameId: keeperState.frameId,
      cls: keeperState.cls,
      side: keeperState.side,
      bobY: keeperState.bobY,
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
      pinnedToBoot,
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

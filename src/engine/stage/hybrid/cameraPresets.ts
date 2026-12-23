/** PB05c §2. Pure camera and framing solution, separate from the live director. */
import type { SceneSample } from "./scenes";
import { pitchPoint } from "./scenes/types";
import type { GoalAnimationId } from "@/contracts/game";
import { createBackViewCamera, STRIKER_CAM_GAP_M, REDUCED_MOTION_DOLLY_BALL_GAP_M } from "../backViewCamera";
import {
  AUTHORED_LATERAL_RUN_M, computeKeeperOverlapRatio, estimateStrikerOccluderBands,
  frameBackViewTimeline, getKeeperDiveTiming,
  sampleResolvedTimeline, type BackViewAnimationTimeline,
} from "../backViewTimeline";
import { resolveKeeperFrameForBucket } from "../optionAFrameTimeline";
import { computeBeatDistanceM, OPTION_A_CLIP_BEATS, sampleApproachOffset } from "../optionABeats";
import { GOAL_HALF_WIDTH_M, projectPitch } from "../pitchProjection";
import { hybridBallBox, hybridGoalFrameBox, hybridRectOverflowPx, HYBRID_PAR } from "./framingCheck";
import { HYBRID_ACTOR_HEIGHT_M, resolveHybridKeeperLod, selectHybridBallSizePx } from "./perspectiveLod";
import { findBallCrossingMs } from "../gimmicks/gimmickSolver";
import { HYBRID_APPROACH_OVERRIDES, HYBRID_CURL_OVERRIDES, sampleHybridBallApproach, sampleHybridBallFlight } from "./ballTrack";
import type { HybridClipAnchors } from "./clipAnchors";
import { hybridClipTickTimesMs, HYBRID_TICK_MS } from "./clipAnchors";
import { clamp01, easeInOutCubic } from "./easing";
import { HYBRID_CLIP_ACTING, sampleHybridKeeperActing, sampleHybridStrikerPosition } from "./clipActing";
import { getHybridAuthoredTimeline, hasHybridBallStart } from "./stagingOverrides";
import type {
  CameraPreset,
  CameraPresetFamily,
  HybridCameraState,
  HybridRigKind,
  ReducedMotionCameraPolicy,
} from "./types";

/** Striker plant projection both LAB-TUNED lenses share (f / gap), px per metre (§2.1). */
export const HYBRID_STRIKER_PX_PER_M = 59.46;
/** Goal-line row = 165 + 2.44 * goal scale: crossbar stroke top stays inside the PAR top (160). */
const GOAL_LINE_ROW_BASE = 165;

export interface HybridLensSolution {
  readonly focalLength: number;
  readonly gapM: number;
  readonly camY: number;
  readonly horizonY: number;
}

/** §2.1 lens solve: contact depth `zC` + goal-mouth scale (px/m at the goal line) + feet row. */
export function solveHybridWideLens(zC: number, goalScale: number, feetRow = 340, goalLineRowBase = GOAL_LINE_ROW_BASE, plantScale = HYBRID_STRIKER_PX_PER_M): HybridLensSolution {
  const focalLength = (goalScale * zC) / (1 - goalScale / plantScale);
  const gapM = focalLength / plantScale;
  const goalLineRow = goalLineRowBase + 2.44 * goalScale;
  const camY = (feetRow - goalLineRow) / (plantScale - goalScale);
  return { focalLength, gapM, camY, horizonY: Math.round(feetRow - camY * plantScale) };
}

interface HybridLensIntent {
  readonly family: CameraPresetFamily;
  readonly goalScale: number;
  readonly goalLineRowBase?: number;
  readonly feetRow?: number;
  readonly plantScale?: number;
  /** Reframed lenses keep their original boot contact on the S4 world track. */
  readonly preserveContact?: true;
  /** Only the two grounded box shots had a non-centred S4 contact lens. */
  readonly s4BearCamX?: number;
  readonly wideCamX?: number | Readonly<Record<HybridRigKind, number>>;
  readonly endHorizonY?: number;
  /** §3 off-frame passes: first whole ball in the shot, in production wall ms. */
  readonly entryMs?: number;
  /** Outgoing woodwork rebound. The wide and dolly lenses lose it at different times. */
  readonly exitMs?: { readonly wide: number; readonly dolly: number };
  readonly staticRunUp?: boolean;
  readonly maxApproachWidthM?: number;
  /** Authored lens instead of a solved one. */
  readonly lens?: HybridLensSolution;
  readonly pushIn?: CameraPreset["pushIn"];
}

const tapIn = { family: "t1_prod_track" } as const;
// 103 px upright at the plant leaves room for the front line under the 105 px NPC LOD cap.
const closePlay = { plantScale: 55.5, preserveContact: true } as const;
const box = { ...closePlay, family: "t2_box", goalScale: 27.3, feetRow: 344 } as const;
const edge = { family: "t3_edge", goalScale: 21.76 } as const;
const long = { family: "t4_long", goalScale: 11.5, endHorizonY: 163 } as const;
const halfway = { family: "t5_halfway", goalScale: 7.65, endHorizonY: 176 } as const;
const miss = { family: "miss_edge", goalScale: 23.9, endHorizonY: 166 } as const;

/** §2.3. Goal scale is solved against contact depth, except where the lens is authored (#3). */
export const HYBRID_LENS_INTENTS: Readonly<Record<GoalAnimationId, HybridLensIntent>> = {
  tap_in_back_post: { ...tapIn, ...closePlay, goalScale: 34, feetRow: 340, goalLineRowBase: 174, maxApproachWidthM: 0.38 },
  tap_in_rebound_poach: { ...tapIn, ...closePlay, goalScale: 34, feetRow: 342, goalLineRowBase: 173.5 },
  // "The Wait" (`clipActing.ts`): one eye-level shot of the whole goal that eases in with the run
  // and is as close as the posts allow by the backheel. Reduced motion holds the closest framing.
  tap_in_goal_line_walk_in: {
    ...tapIn, goalScale: 36, lens: { focalLength: 432, gapM: 12, camY: 4, horizonY: 122 },
    pushIn: { fromM: 2.6, midM: 0.2, midAtMs: 550, calmM: 0.6 },
  },
  inside_box_near_post_drive: { ...box, s4BearCamX: 0.1, wideCamX: { striker: 0.47, bear: 0.5 } },
  inside_box_penalty_finesse: { ...box, s4BearCamX: -0.1, wideCamX: { striker: 0, bear: -0.1 } },
  inside_box_acrobatic_header_chip: { ...box, feetRow: 342 },
  // The wind-up extends 23 px below the feet. Preserve room above the high dive and
  // the approved Q13a wall coverage by moving the plant back to 55 px/m.
  outside_box_top_bins_curler: {
    ...edge, goalScale: 21.9, goalLineRowBase: 169.44, feetRow: 333, plantScale: 55, staticRunUp: true,
  },
  // The 4.2 m dip needs a longer lens to clear the phone crop at a free-kick eye height.
  outside_box_dipping_knuckleball: {
    ...edge, goalLineRowBase: 209, feetRow: 334, plantScale: 43.5, staticRunUp: true,
    wideCamX: -0.52, preserveContact: true,
  },
  // No entryMs: the teammate pass-in (owner 2026-12-20) keeps the ball in the shot from t = 0.
  outside_box_edge_half_volley: { ...edge, goalLineRowBase: 168 },
  screamer_30_yard_thunderbastard: { ...long, feetRow: 336 },
  screamer_bicycle_scorpion_kick: { ...long, endHorizonY: 166, entryMs: 31 * HYBRID_TICK_MS },
  screamer_banana_trivela_rocket: { ...long, endHorizonY: 166 },
  // A static RM wide needs headroom for the entire production arc, even at the apex.
  half_field_center_circle_lob: { ...halfway, goalLineRowBase: 283 },
  half_field_halfway_meteor_strike: halfway,
  half_field_no_look_rabona_wonder: { ...halfway, goalLineRowBase: 225 },
  // Keep the parry above the bear's shoulder and inside the crop even when held wide.
  miss_fingertip_save: {
    ...miss, ...closePlay, goalLineRowBase: 189, feetRow: 336, wideCamX: 0.28, endHorizonY: 133,
  },
  // Keep the post and the bounce clear of the runners. The wide rebound
  // leaves just before the production cut at 920 ms, so it cannot reappear.
  miss_hit_the_woodwork: {
    ...miss, ...closePlay, feetRow: 333, wideCamX: 0.4, endHorizonY: 122,
    exitMs: { wide: 906, dolly: 899 },
  },
  // Keep the 8.6 m apex in shot. A short camera gap separates the shooter
  // from the left post on this low angle without shrinking the 175 px goal.
  miss_skied_over_the_bar: {
    ...miss, goalLineRowBase: 252, plantScale: 160, feetRow: 336,
    wideCamX: -0.343, preserveContact: true,
  },
};

export function hasHybridCameraPreset(id: GoalAnimationId): boolean {
  return HYBRID_LENS_INTENTS[id] !== undefined;
}

const HALF_PAR = (HYBRID_PAR.right - HYBRID_PAR.left) / 2;

/** S4 tracking lens: the reference that preserves both tap-in boot contacts. */
function productionTapInLens(z: number) {
  const { focalLength, camX, camY, horizonY } = createBackViewCamera();
  const minZ = focalLength * GOAL_HALF_WIDTH_M / (HALF_PAR - 3);
  return { focalLength, camX, camY, horizonY, gapM: Math.max(STRIKER_CAM_GAP_M, minZ - z) };
}

function solveLens(timeline: BackViewAnimationTimeline): CameraPreset {
  const intent = HYBRID_LENS_INTENTS[timeline.id];
  const { family, goalScale } = intent;
  const z = timeline.strikerContact.zM;
  if (intent.lens) {
    return { family, wide: { camX: 0, ...intent.lens }, follow: "static", strikerScale: 1, pushIn: intent.pushIn };
  }
  if (family === "t1_prod_track") {
    const wide = { camX: 0, ...solveHybridWideLens(z, goalScale, intent.feetRow, intent.goalLineRowBase, intent.plantScale) };
    return { family, wide, follow: "track_striker_z", strikerScale: 1.2 };
  }
  const wide = { camX: 0, ...solveHybridWideLens(z, goalScale, intent.feetRow ?? 331, intent.goalLineRowBase, intent.plantScale) };
  const start = projectPitch(timeline.strikerStart, { ...wide, camZ: z + wide.gapM });
  const base: CameraPreset = {
    family, wide, strikerScale: 1,
    follow: !intent.staticRunUp && start.screenY > HYBRID_PAR.bottom - 20 && timeline.strikerStart.zM > z ? "track_plant_scale" : "static",
  };
  const cue = timeline.camera;
  if (cue.mode !== "dolly") return base;
  const t4 = family === "t4_long";
  const t5 = family === "t5_halfway";
  // #16 and #17 keep the 1.3x goal zoom and impact timing. Use a shorter push
  // and a higher angle so the near runners stay below the LOD cap and clear of the ball.
  const missDolly = family === "miss_edge";
  return {
    ...base,
    reactionCutAtMs: cue.reactionCutAtMs,
    dolly: {
      endGoalScaleRatio: t4 ? 640 / 38 / (506 / 44) : t5 ? 190 / (2 * GOAL_HALF_WIDTH_M * goalScale) : 1.3,
      pushFraction: t4 ? 6 / 44 : missDolly ? 0.03 : 1 - cue.endZM / (z + wide.gapM),
      endCamY: t4 ? 2.7 : missDolly ? 4.35 : 2.9,
      endHorizonY: intent.endHorizonY!,
      endCamX: Math.max(-0.45, Math.min(0.45, timeline.ballTarget.xM)),
      ease: t4 ? "easeInOutCubic" : { pow: cue.curvePow },
      startDelayMs: cue.dollyStartDelayMs,
      holdUntilMs: cue.holdUntilMs,
    },
  };
}

/** Keep the rig's shoulders inside the crop first, then minimise keeper overlap during dives.
 * The envelope includes arms and follow-through. Use projected opaque height, never cell size. */
function solveCamX(timeline: BackViewAnimationTimeline, preset: CameraPreset, rig: HybridRigKind): number {
  const { wide } = preset;
  const offset = HYBRID_LENS_INTENTS[timeline.id].wideCamX;
  if (offset !== undefined) return typeof offset === "number" ? offset : offset[rig];
  const scale = wide.focalLength / wide.gapM;
  const x = timeline.strikerContact.xM;
  const radius = (HALF_PAR - (rig === "bear" ? 52 : 46)) / scale;
  const initial = Math.sign(x) * Math.max(0, Math.abs(x) - radius);
  if (timeline.fixedFraming || preset.family === "t1_prod_track") return 0;
  const dive = getKeeperDiveTiming(timeline);
  if (!dive.isDiving) return initial;
  const camZ = timeline.strikerContact.zM + wide.gapM;
  const maxPan = (HALF_PAR - 6) * camZ / wide.focalLength - GOAL_HALF_WIDTH_M;
  const frames = [];
  for (let t = dive.diveStartMs; t <= timeline.impactAtMs + 400; t += HYBRID_TICK_MS) {
    frames.push(sampleResolvedTimeline(timeline, t).keeper);
  }
  let best = initial;
  let least = Infinity;
  for (let step = 0; step <= 20; step++) {
    for (const sign of [1, -1]) {
      const camX = initial + sign * step * 0.05;
      if (Math.abs(camX) > maxPan || Math.abs(x - camX) > radius + 1e-8) continue;
      const lens = { ...wide, camZ, camX };
      const plant = projectPitch(timeline.strikerContact, lens);
      const bands = estimateStrikerOccluderBands(plant.screenX, plant.screenY, rig);
      let worst = 0;
      for (const keeper of frames) {
        const p = projectPitch(keeper.position, lens);
        const h = p.scale * HYBRID_ACTOR_HEIGHT_M;
        const prone = keeper.cls === "HORIZONTAL" || keeper.cls === "LYING";
        const w = h * (prone ? 0.6 : 0.38);
        const box = { minX: p.screenX - w, maxX: p.screenX + w, minY: p.screenY - h * (prone ? 0.5 : 1), maxY: p.screenY };
        worst = Math.max(worst, computeKeeperOverlapRatio(box, bands));
      }
      if (worst <= 0.3) return camX;
      if (worst < least) { best = camX; least = worst; }
    }
  }
  return best;
}

const presetCache = new WeakMap<BackViewAnimationTimeline, CameraPreset>();

export function resolveHybridCameraPreset(timeline: BackViewAnimationTimeline): CameraPreset {
  const cached = presetCache.get(timeline);
  if (cached) return cached;
  const lens = solveLens(timeline);
  const solve = (rig: HybridRigKind) => ({ camX: solveCamX(timeline, lens, rig) });
  const preset = { ...lens, perRig: { striker: solve("striker"), bear: solve("bear") } };
  presetCache.set(timeline, preset);
  return preset;
}

const timelineCache = {
  striker: new Map<GoalAnimationId, BackViewAnimationTimeline>(),
  bear: new Map<GoalAnimationId, BackViewAnimationTimeline>(),
};

/** Entry point for the hybrid director and constraints. Never mutate the legacy timeline. */
export function getHybridBackViewTimeline(id: GoalAnimationId, rig: HybridRigKind = "striker") {
  const cached = timelineCache[rig].get(id);
  if (cached) return cached;
  const source = getHybridAuthoredTimeline(id);
  const preset = resolveHybridCameraPreset(source);
  const camX = preset.perRig![rig]!.camX;
  const { wide } = preset;
  let framed = frameBackViewTimeline(source, rig, camX, 0, preset);
  if (hasHybridBallStart(id)) framed = { ...framed, ballStart: source.ballStart };
  const intent = HYBRID_LENS_INTENTS[id];
  if (intent.preserveContact && !source.airborneContact) {
    // D2: retain the S4 contact point exactly. Invert contactBallStart for the new lens:
    // move the plant by the projected ball delta, keeping the native boot offset on both rigs.
    const originalLens = intent.family === "t1_prod_track"
      ? productionTapInLens(source.strikerContact.zM)
      : solveHybridWideLens(source.strikerContact.zM, intent.goalScale);
    const originalCamX = rig === "bear" ? intent.s4BearCamX ?? 0 : 0;
    // Keep the derived approach too. Recomputing #17's sole drag from the
    // nudged boot rounds its x coordinate differently.
    const { ballStart, approach } = frameBackViewTimeline(source, rig, originalCamX, 0, { wide: originalLens });
    const ballGap = wide.gapM + source.strikerContact.zM - ballStart.zM;
    const nudge = (ballStart.xM - framed.ballStart.xM) * wide.gapM / ballGap;
    framed = { ...frameBackViewTimeline(source, rig, camX, nudge, preset), ballStart, approach };
  }
  const dx = framed.strikerStart.xM - framed.strikerContact.xM;
  const offset = framed.strikerContact.xM - camX;
  const startGap = wide.gapM - (preset.follow === "static" ? framed.strikerStart.zM - framed.strikerContact.zM : 0);
  const runBound = (HALF_PAR - (rig === "bear" ? 43 : 39)) * startGap / wide.focalLength;
  // Limit the lateral run-in without moving the plant or changing its depth track.
  const available = Math.min(runBound - Math.sign(dx) * offset, intent.maxApproachWidthM ?? Infinity);
  const approachWidthScale = dx ? Math.min(1, Math.max(0, available / Math.abs(dx))) : 1;
  const runRoom = (HALF_PAR - (rig === "bear" ? 46 : 42)) * wide.gapM / wide.focalLength;
  const timeline = {
    ...framed,
    strikerStart: { ...framed.strikerStart, xM: framed.strikerContact.xM + dx * approachWidthScale },
    approachWidthScale,
    lateralRunM: Math.min(AUTHORED_LATERAL_RUN_M, Math.max(0, runRoom - Math.abs(offset))),
  };
  presetCache.set(timeline, preset);
  timelineCache[rig].set(id, timeline);
  return timeline;
}

function wideState(preset: CameraPreset, timeline: BackViewAnimationTimeline, rig: HybridRigKind, wallMs = Infinity, reducedMotion = false): HybridCameraState {
  const { wide } = preset;
  let camZ = timeline.strikerContact.zM + wide.gapM;
  let focalLength = wide.focalLength;
  if (preset.follow !== "static" && wallMs < timeline.contactTimeMs) {
    const beats = OPTION_A_CLIP_BEATS[timeline.id];
    // Match sampleResolvedTimeline's pose clock during the keeper's parry hold.
    const { parry } = timeline;
    const poseMs = parry && wallMs >= parry.atMs && wallMs < parry.atMs + parry.hitStopMs ? parry.atMs : wallMs;
    const { dzM } = sampleApproachOffset(beats, computeBeatDistanceM(beats, poseMs));
    if (preset.follow === "track_striker_z") {
      camZ = Math.max(camZ, timeline.strikerContact.zM + dzM + wide.gapM);
    } else {
      // Track a deep run-up while keeping BOTH the goal and the plant scale constant (§2.1).
      const ratio = 1 + dzM / timeline.strikerContact.zM;
      camZ *= ratio;
      focalLength *= ratio;
    }
  }
  const push = preset.pushIn;
  if (push && reducedMotion) {
    camZ += push.calmM;
  } else if (push && wallMs < timeline.contactTimeMs) {
    camZ += wallMs < push.midAtMs
      ? push.midM + (push.fromM - push.midM) * (1 - wallMs / push.midAtMs) ** 2
      : push.midM * (1 - easeInOutCubic((wallMs - push.midAtMs) / (timeline.contactTimeMs - push.midAtMs)));
  }
  return {
    camX: preset.perRig?.[rig]?.camX ?? wide.camX, camY: wide.camY,
    camZ, focalLength, horizonY: wide.horizonY, presetLabel: "wide", dollyU: 0,
  };
}

/** Dolly-end camera (also the target of the reduced-motion `cut` policy). */
export function hybridDollyEndCamera(preset: CameraPreset, timeline: BackViewAnimationTimeline, rig: HybridRigKind): HybridCameraState | null {
  if (!preset.dolly) return null;
  const wide = wideState(preset, timeline, rig);
  const camZ = wide.camZ * (1 - preset.dolly.pushFraction);
  const focalLength = preset.dolly.endGoalScaleRatio * (wide.focalLength / wide.camZ) * camZ;
  return {
    camX: preset.dolly.endCamX,
    camY: preset.dolly.endCamY,
    camZ,
    focalLength,
    horizonY: preset.dolly.endHorizonY,
    presetLabel: "dolly",
    dollyU: 1,
  };
}

const cutCache = new WeakMap<BackViewAnimationTimeline, { preset: CameraPreset; rig: HybridRigKind; cut: number }>();

/**
 * Reduced-motion `cut` time: the first tick at which the ball is a safe
 * `REDUCED_MOTION_DOLLY_BALL_GAP_M` in front of the dolly-end camera (PB05b §A.4.1, same rounding
 * as production `sampleCameraDepth`).
 */
export function hybridReducedMotionCutMs(preset: CameraPreset, timeline: BackViewAnimationTimeline, rig: HybridRigKind): number | null {
  const end = hybridDollyEndCamera(preset, timeline, rig);
  if (!end || timeline.outcome === "miss") return null;
  const cached = cutCache.get(timeline);
  if (cached?.preset === preset && cached.rig === rig) return cached.cut;
  const safeMs = findBallCrossingMs(
    { flightStartMs: timeline.flightStartMs, impactAtMs: timeline.impactAtMs, sampleAtMs: (ms) => sampleHybridBallFlight(timeline, ms) },
    end.camZ - REDUCED_MOTION_DOLLY_BALL_GAP_M,
  );
  // Depth alone is insufficient for a bend or lob. Check backwards from impact so a
  // ball that has yet to reach the apex cannot leave the crop again after the cut.
  const ticks = hybridClipTickTimesMs(timeline.impactAtMs);
  let cut = timeline.impactAtMs;
  for (let i = ticks.length - 1; i >= 0; i--) {
    const t = ticks[i]!;
    if (t < safeMs) break;
    const ball = sampleHybridBallFlight(timeline, t);
    if (end.camZ - ball.zM < REDUCED_MOTION_DOLLY_BALL_GAP_M ||
        hybridRectOverflowPx(hybridBallBox(ball, end)) > 0) break;
    cut = t;
  }
  cutCache.set(timeline, { preset, rig, cut });
  return cut;
}

/**
 * Camera at wall-clock `wallMs`. Dolly clips: wide until the dolly start, eased push to the end
 * lens by impact, hold until the reaction cut, then a hard cut back to wide. Reduced motion:
 * `hold_wide` keeps the wide shot all clip; `cut` makes one hard cut to the dolly end at the safe
 * ball gap and the same cut back at the reaction time.
 */
export function evaluateHybridClipCamera(
  preset: CameraPreset,
  timeline: BackViewAnimationTimeline,
  anchors: HybridClipAnchors,
  rig: HybridRigKind,
  wallMs: number,
  policy: ReducedMotionCameraPolicy = "hold_wide",
  transition: "cut" | "blend" = "cut",
): HybridCameraState {
  const wide = wideState(preset, timeline, rig, wallMs, anchors.reducedMotion);
  if (transition === "blend" && !anchors.reducedMotion && wallMs < 200) {
    const idle = createBackViewCamera();
    const u = easeInOutCubic(wallMs / 200);
    const mix = (a: number, b: number) => a + (b - a) * u;
    // Blend the two projected scales, not world Z. The idle camera is *in front*
    // of the T4/T5 striker, so a straight position lerp would cross the near plane.
    const beats = OPTION_A_CLIP_BEATS[timeline.id];
    const z = sampleHybridStrikerPosition(timeline, wallMs)?.zM ??
      timeline.strikerContact.zM + sampleApproachOffset(beats, computeBeatDistanceM(beats, wallMs)).dzM;
    const sGoal = mix(idle.focalLength / idle.camZ, wide.focalLength / wide.camZ);
    const sPlant = mix(idle.focalLength / STRIKER_CAM_GAP_M, wide.focalLength / (wide.camZ - z));
    const camZ = z / (1 - sGoal / sPlant);
    const camY = mix(idle.camY, wide.camY);
    // Interpolating both height and zoom would bow the crossbar above the crop
    // on the elevated box lens. Interpolate its projected goal line instead.
    const horizon = preset.family === "t2_box"
      ? mix(idle.horizonY + idle.camY * idle.focalLength / idle.camZ,
          wide.horizonY + wide.camY * wide.focalLength / wide.camZ) - camY * sGoal
      : mix(idle.horizonY, wide.horizonY);
    return {
      ...wide, camZ, focalLength: sGoal * camZ,
      camY,
      horizonY: Math.round(horizon),
    };
  }
  const dolly = preset.dolly;
  const end = hybridDollyEndCamera(preset, timeline, rig);
  const reactionCut = preset.reactionCutAtMs ?? anchors.wall.cut;
  if (!dolly || !end || wallMs >= reactionCut) return wide;
  if (anchors.reducedMotion) {
    if (policy === "hold_wide" || !anchors.goal) return wide;
    const cutMs = hybridReducedMotionCutMs(preset, timeline, rig)!;
    return wallMs >= cutMs ? { ...end, presetLabel: "cut" } : wide;
  }
  const startMs = Math.max(timeline.flightStartMs + (dolly.startDelayMs ?? 0), dolly.holdUntilMs ?? timeline.flightStartMs);
  if (wallMs < startMs) return wide;
  const dollyU = clamp01((wallMs - startMs) / Math.max(1, timeline.impactAtMs - startMs));
  const eased = dolly.ease === "easeInOutCubic" ? easeInOutCubic(dollyU) : dollyU ** dolly.ease.pow;
  const mix = (from: number, to: number) => from + (to - from) * eased;
  const camera: HybridCameraState = {
    camX: mix(wide.camX, end.camX),
    camY: mix(wide.camY, end.camY),
    camZ: mix(wide.camZ, end.camZ),
    focalLength: mix(wide.focalLength, end.focalLength),
    horizonY: Math.round(mix(wide.horizonY, end.horizonY)),
    presetLabel: "dolly",
    dollyU,
  };
  if (timeline.ballPath.type !== "lob" || dollyU === 1) return camera;
  const ball = hybridBallBox(sampleHybridBallFlight(timeline, wallMs), camera);
  // Allow the off-his-line keeper to run back from his starting depth below the goal.
  const keeperFeet = projectPitch(timeline.keeper.start, camera).screenY;
  const room = HYBRID_PAR.bottom - Math.max(hybridGoalFrameBox(camera).bottom, keeperFeet);
  const lift = Math.min(room, Math.max(0, Math.ceil(HYBRID_PAR.top + 6 - ball.top)));
  return { ...camera, horizonY: camera.horizonY + lift };
}

/**
 * Sample used by both S5 and the constraint harness. An incoming cross is drawn from the
 * first whole ball inside its authored edge. The woodwork rebound leaves on the left.
 * This is presentation only: the complete world track remains live for C4, even outside
 * the phone crop. Never clip the strike, flight, impact or an unrelated edge.
 */
export function sampleHybridClipFrame(
  timeline: BackViewAnimationTimeline,
  wallMs: number,
  reducedMotion: boolean,
  camera: HybridCameraState,
  scene?: SceneSample,
) {
  const sample = sampleResolvedTimeline(timeline, wallMs, reducedMotion, scene?.frame.camera ?? camera);
  if (scene) {
    const { striker, keeper, ball } = scene.frame;
    const position = (body: typeof ball | typeof keeper) => {
      const position = pitchPoint(body);
      return { position, projected: projectPitch(position, sample.camera) };
    };
    // The legacy host's discrete size remains a valid fallback. Scene art uses frame.ball.sizePx.
    return {
      ...sample,
      scene,
      striker: { ...sample.striker, ...position(striker), visible: false },
      keeper: { ...sample.keeper, ...position(keeper), bobY: 0 },
      ball: {
        ...sample.ball,
        ...position(ball),
        visible: ball.visible,
        trailStyle: "none" as const,
        hasLightning: false,
      },
      netImpactPosition: pitchPoint(scene.impact),
    };
  }
  const { entryMs = 0, exitMs } = HYBRID_LENS_INTENTS[timeline.id];
  const last = reducedMotion ? exitMs?.wide : exitMs?.dolly;
  const inShot = wallMs >= entryMs && (last === undefined || wallMs < last);
  const keeper = resolveHybridKeeperLod(sample.keeper.projected.scale);
  // D2a: curl clips draw the hybrid flight (lateral override, same y/z) instead of the legacy one.
  // Re-projected through the sample camera, which carries the shake offsets, like the legacy ball.
  const curlFlight = HYBRID_CURL_OVERRIDES[timeline.id] !== undefined &&
    wallMs > timeline.flightStartMs && wallMs < timeline.impactAtMs;
  // Teammate delivery: the approach comes from the passer's boot instead.
  const passIn = HYBRID_APPROACH_OVERRIDES[timeline.id] !== undefined && wallMs < timeline.contactTimeMs;
  const override = curlFlight || passIn;
  const ballPosition = curlFlight
    ? sampleHybridBallFlight(timeline, wallMs)
    : passIn ? sampleHybridBallApproach(timeline, wallMs) : sample.ball.position;
  const ballProjected = override ? projectPitch(ballPosition, sample.camera) : sample.ball.projected;
  const timelineVisible = override ? ballProjected.visible : sample.ball.visible;
  // Hybrid-only acting (#3): his own marks, the keeper's reactions and one fixed ball size.
  const acting = HYBRID_CLIP_ACTING[timeline.id];
  const strikerAt = sampleHybridStrikerPosition(timeline, sample.animClockMs);
  const keeperActing = sampleHybridKeeperActing(timeline.id, sample.animClockMs, reducedMotion);
  const sizePx = acting?.ballSizePx ?? selectHybridBallSizePx(ballProjected.scale);
  return {
    ...sample,
    striker: strikerAt
      ? { ...sample.striker, position: strikerAt, projected: projectPitch(strikerAt, sample.camera) }
      : sample.striker,
    keeper: {
      ...sample.keeper, sizeBucket: keeper.bucket,
      frameId: resolveKeeperFrameForBucket(keeperActing?.frame ?? sample.keeper.frameId, keeper.bucket),
    },
    ball: {
      ...sample.ball,
      // The host draws a pinned ball at the sample's own size.
      pinnedToBoot: acting ? true : sample.ball.pinnedToBoot,
      position: ballPosition,
      projected: ballProjected,
      sizePx,
      visible: timelineVisible && inShot,
    },
  };
}

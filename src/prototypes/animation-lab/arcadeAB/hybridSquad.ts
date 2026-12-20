/**
 * Squad sampler for the Hybrid Back-View PoC: turns the formation specs in `hybridSquadLayout`
 * into per-tick field-actor samples (position, pose, facing, bob, reaction, icon, face).
 *
 * Rules:
 * - Freezes on both hit-stops (contact and impact) with the rest of the stage.
 * - Idle NPCs bob 1 px on the striker's 83/167 ms rhythm with staggered phases; reduced motion
 *   drops every bob/hop loop and turns reactions into hard pose changes.
 * - Reactions trigger when the ball crosses each NPC's depth, so they stagger with distance.
 * - Facing follows the run direction (toward goal = back view, toward camera = front view).
 * - Anyone facing the goal in a pose with rear art (teammates set / running at goal; rivals
 *   turned to watch, staring at the net or on a recovery run) draws the opt-in rear-view art in
 *   their own kit, never mirrored.
 */
import { hasNpcRearView } from "@/engine/stage/gimmicks/npcRearViewPoses";
import { projectPitch } from "@/engine/stage/pitchProjection";
import { AB_TICK_MS, getClipBeats } from "./abClock";
import { hybridBallCrossTimeMs, sampleHybridBallPos, solveHybridClip } from "./abSolver";
import type { AbClipId, HybridCameraState, HybridFieldActorSample, HybridNpcPoseId, NpcFaceState, SquashPair } from "./abTypes";
import { clamp01 } from "@/engine/stage/hybrid/easing";
import { HYBRID_BALL_RADIUS_M, hybridNpcBody } from "@/engine/stage/hybrid/npcBodyVolumes";
import {
  HYBRID_SQUADS,
  type HybridSquadSpec,
  type SquadTime,
} from "./hybridSquadLayout";

const ZERO = [0, 0] as const;
/** Mirrors `HYBRID_REACTION_DELAY_MS` in hybridFraming (kept local to avoid an import cycle). */
const HYBRID_REACTION_DELAY_MS = 350;
/** Below this speed (m/s) an actor counts as standing (no stride frames). */
const RUN_SPEED_MPS = 0.8;
/** Flinch window around the ball crossing: 2 ticks of anticipation, then the duck holds. */
export const FLINCH_LEAD_MS = 34;
export const FLINCH_HOLD_MS = 120;

interface SquadTimeline {
  readonly c: number;
  readonly f: number;
  readonly i: number;
  readonly iEnd: number;
  readonly post: number;
  readonly duration: number;
}

function squadTimeline(clip: AbClipId, reducedMotion: boolean): SquadTimeline {
  const beats = getClipBeats(clip, reducedMotion);
  const c = beats.leadB;
  const f = c + beats.contactHitstopB;
  const i = f + beats.flightB;
  const iEnd = i + beats.impactHitstopB;
  // Celebration anchor: T4 cuts back to the wide shot 350 ms after impact, T3 starts at release.
  const post = clip === "ab_thunder_linked" ? i + HYBRID_REACTION_DELAY_MS : iEnd;
  return { c, f, i, iEnd, post, duration: beats.durationMs };
}

function resolveTime([anchor, offset]: SquadTime, tl: SquadTimeline): number {
  const base = anchor === "start" ? 0 : tl[anchor];
  return base + offset;
}

const smooth = (u: number) => u * u * (3 - 2 * u);

/** Actor ground position at clip time t (legs in order, smoothstep accel/decel per leg). */
export function squadPositionAt(spec: HybridSquadSpec, t: number, tl: SquadTimeline): { xM: number; zM: number } {
  let x = spec.start[0];
  let z = spec.start[1];
  for (const leg of spec.legs) {
    const from = resolveTime(leg.from, tl);
    const to = resolveTime(leg.to, tl);
    if (t <= from) break;
    const u = smooth(clamp01((t - from) / Math.max(1, to - from)));
    x += (leg.xM - x) * u;
    z += (leg.zM - z) * u;
    if (t < to) break;
  }
  return { xM: x, zM: z };
}

/** Hit-stop freeze: the squad holds its pose through both hit-stops like the rest of the stage. */
function freezeTime(t: number, tl: SquadTimeline): number {
  if (t >= tl.c && t < tl.f) return tl.c;
  if (t >= tl.i && t < tl.iEnd) return tl.i;
  return t;
}

const crossCache = new Map<string, number | null>();

/** Time the ball passes this actor's depth (two fixed-point passes on the moving actor). */
export function squadBallCrossTimeMs(clip: AbClipId, reducedMotion: boolean, spec: HybridSquadSpec): number | null {
  const key = `${clip}:${reducedMotion}:${spec.id}`;
  if (crossCache.has(key)) return crossCache.get(key)!;
  const tl = squadTimeline(clip, reducedMotion);
  let t = hybridBallCrossTimeMs(clip, reducedMotion, squadPositionAt(spec, tl.f, tl).zM);
  for (let pass = 0; pass < 3 && t !== null; pass += 1) {
    t = hybridBallCrossTimeMs(clip, reducedMotion, squadPositionAt(spec, t, tl).zM);
  }
  crossCache.set(key, t);
  return t;
}

interface PoseState {
  readonly pose: HybridNpcPoseId;
  readonly back: boolean;
  readonly mirror: boolean;
  readonly liftM: number;
  readonly liftPx: number;
  readonly squash: SquashPair;
  readonly face: NpcFaceState;
  readonly icon: boolean;
}

function samplePose(
  spec: HybridSquadSpec,
  t: number,
  tl: SquadTimeline,
  cross: number | null,
  reducedMotion: boolean,
): PoseState {
  const rival = spec.team === "rival";
  const lastTick = t >= tl.duration - AB_TICK_MS;
  const p0 = squadPositionAt(spec, t - AB_TICK_MS, tl);
  const p1 = squadPositionAt(spec, t + AB_TICK_MS, tl);
  const vx = (p1.xM - p0.xM) / (2 * AB_TICK_MS / 1000);
  const vz = (p1.zM - p0.zM) / (2 * AB_TICK_MS / 1000);
  const speed = Math.hypot(vx, vz);
  const phase = spec.bobPhase * 83;
  const bob = reducedMotion || lastTick ? 0 : Math.floor((t + phase) / 167) % 2;
  const postStart = tl.post + spec.postDelayMs;
  const base = {
    back: !rival, mirror: spec.mirror, liftM: 0, liftPx: 0, squash: ZERO as SquashPair, icon: false,
  };

  // Running: 2-frame stride every 83 ms (the pair is a mirror of itself), facing the run direction.
  if (speed >= RUN_SPEED_MPS && !lastTick) {
    const stride = Math.floor((t + phase) / 83) % 2;
    const towardGoal = vz < -0.3 ? true : vz > 0.3 ? false : !rival;
    return {
      ...base,
      pose: stride === 0 ? "def_close_run_0" : "def_close_run_1",
      back: towardGoal, mirror: false,
      liftPx: reducedMotion ? 0 : stride,
      face: towardGoal ? "none" : t >= tl.iEnd ? "wide" : "focus",
    };
  }

  if (t >= postStart) {
    const age = t - postStart;
    switch (spec.post) {
      case "hands_hips":
        return { ...base, pose: "def_hands_hips", back: false, face: "despair", liftPx: lastTick ? 0 : bob };
      case "hands_head": {
        const lift = !reducedMotion && !lastTick && Math.floor(age / 150) % 2 === 1;
        return { ...base, pose: lift ? "mgr_hands_head_1" : "mgr_hands_head_0", back: false, face: "despair" };
      }
      case "stare":
        return { ...base, pose: "def_look_back", back: true, face: "none" };
      case "arms_up":
        return { ...base, pose: "def_hop_air", back: false, face: "wide", liftPx: bob };
      case "jump": {
        if (reducedMotion || lastTick) return { ...base, pose: "def_hop_air", back: false, face: "wide" };
        // 333 ms hop: 83 ms crouch, 250 ms airborne arc (0.45 m apex), phase-staggered.
        const cycle = (age + phase) % 333;
        if (cycle < 83) {
          return { ...base, pose: "def_hop_load", back: false, face: "wide", squash: [1, -1] };
        }
        const u = (cycle - 83) / 250;
        return { ...base, pose: "def_hop_air", back: false, face: "wide", liftM: 0.45 * 4 * u * (1 - u) };
      }
    }
  }

  const reacted = cross !== null && t >= cross;
  const age = cross === null ? -Infinity : t - cross;
  const icon = spec.icon && age >= 0 && age < 351;
  if (rival) {
    const preFace: NpcFaceState = t < tl.c - 180 ? "focus" : "brace";
    if (spec.reaction === "block" && age >= -140 && age < 140) {
      return { ...base, pose: "def_block", face: age < 0 ? "brace" : "shock", icon, mirror: true };
    }
    if (spec.reaction === "flinch" && age >= -FLINCH_LEAD_MS && age < FLINCH_HOLD_MS) {
      // Near miss: hunch 2 ticks before the ball arrives, duck away as it whistles past.
      return {
        ...base, pose: "ref_duck", face: "shock", icon,
        squash: age < 0 && !reducedMotion ? [1, -1] : ZERO,
      };
    }
    if (spec.reaction === "duck" && age >= -70 && age < 170) {
      return {
        ...base, pose: "ref_duck", face: "shock", icon,
        squash: age < -35 && !reducedMotion ? [1, -1] : ZERO,
      };
    }
    if (reacted && spec.reaction !== "watch") {
      // Snap round to watch the ball fly past (rear view: no face).
      return { ...base, pose: "def_look_back", back: true, face: "none", icon };
    }
    if (t >= tl.i && spec.reaction === "watch") {
      return { ...base, pose: "def_look_back", back: true, face: "none" };
    }
    return { ...base, pose: spec.idle, back: false, face: preFace, liftPx: bob };
  }
  // Teammates face the goal; a 1 px ready bob keeps them alive until the celebration.
  return { ...base, pose: spec.idle, back: true, face: "none", liftPx: bob, icon };
}

/**
 * Any squad member facing the goal in a pose with dedicated rear-view art draws it, in their own
 * kit: teammates set or running at goal; rivals turned to watch (`def_look_back`), staring at the
 * net after the goal, or on a recovery run toward their own goal.
 */
export function hybridUsesRearView(back: boolean, pose: HybridNpcPoseId): boolean {
  return back && pose !== "def_sit_dazed" && hasNpcRearView(pose);
}

/** T3 wall: a wall player turned round to watch the curler (`def_look_back`) draws the rear art. */
export function hybridWallUsesRearView(pose: HybridNpcPoseId): boolean {
  return pose === "def_look_back" && hybridUsesRearView(true, pose);
}

/**
 * Field actors at clip time `localMs` for `camera` (lift metres -> screen px use its projection).
 * Pure and allocation-light: one small object per actor per call.
 */
export function sampleHybridSquad(
  localMs: number,
  clip: AbClipId,
  reducedMotion: boolean,
  camera: HybridCameraState,
): HybridFieldActorSample[] {
  const tl = squadTimeline(clip, reducedMotion);
  const t = freezeTime(Math.max(0, Math.min(tl.duration, localMs)), tl);
  return HYBRID_SQUADS[clip].map((spec) => {
    const pos = squadPositionAt(spec, t, tl);
    const cross = squadBallCrossTimeMs(clip, reducedMotion, spec);
    const state = samplePose(spec, t, tl, cross, reducedMotion);
    const age = cross === null ? -1 : t - cross;
    const scale = state.liftM > 0 ? projectPitch({ xM: pos.xM, yM: 0, zM: pos.zM }, camera).scale : 0;
    const rearView = hybridUsesRearView(state.back, state.pose);
    return {
      id: spec.id,
      team: spec.team,
      xM: pos.xM,
      zM: pos.zM,
      pose: state.pose,
      back: state.back,
      // Rear art is never flipped: its run frames already alternate sides, its stance is
      // symmetric, and a flip would mirror the shirt number and the key light.
      mirror: rearView ? false : state.mirror,
      liftPx: Math.round(state.liftPx + state.liftM * scale),
      squash: state.squash,
      face: state.face,
      icon: state.icon ? "bang" : null,
      iconSizePx: !state.icon ? 0 : age < 17 ? 5 : age < 51 ? 9 : 7,
      skinToneIdx: spec.skinToneIdx,
      hairToneIdx: spec.hairToneIdx,
      rearView,
      shirtNumber: spec.shirtNumber ?? null,
    } satisfies HybridFieldActorSample;
  });
}

export interface SquadBallClearance {
  readonly id: string;
  readonly crossMs: number;
  readonly pose: HybridNpcPoseId;
  /** Ball-surface to body gap (m): the larger of the lateral and the over-the-head gap. */
  readonly clearanceM: number;
}

const clearanceCache = new Map<string, readonly SquadBallClearance[]>();

/**
 * 3D ball clearance for every squad NPC at the instant the ball passes its depth: lateral gap
 * |ballX - npcX| - halfWidth(pose) - r, or the vertical gap over the head, whichever is larger.
 */
export function computeHybridSquadBallClearances(clip: AbClipId, reducedMotion: boolean): readonly SquadBallClearance[] {
  const key = `${clip}:${reducedMotion}`;
  const cached = clearanceCache.get(key);
  if (cached) return cached;
  const tl = squadTimeline(clip, reducedMotion);
  const solver = solveHybridClip(clip, reducedMotion);
  const out: SquadBallClearance[] = [];
  for (const spec of HYBRID_SQUADS[clip]) {
    const crossMs = squadBallCrossTimeMs(clip, reducedMotion, spec);
    if (crossMs === null) continue;
    const pos = squadPositionAt(spec, crossMs, tl);
    const ball = sampleHybridBallPos(solver, (crossMs - tl.f) / (tl.i - tl.f), clip);
    // Check the pose at the crossing and on the neighbouring ticks (reactions switch around it).
    let worst = Infinity;
    let worstPose: HybridNpcPoseId = "def_ready";
    for (const dt of [-AB_TICK_MS, 0, AB_TICK_MS]) {
      const state = samplePose(spec, freezeTime(crossMs + dt, tl), tl, crossMs, reducedMotion);
      const body = hybridNpcBody(state.pose);
      const lateral = Math.abs(ball.xM - pos.xM) - body.halfWidthM - HYBRID_BALL_RADIUS_M;
      const vertical = ball.yM - HYBRID_BALL_RADIUS_M - (body.heightM + state.liftM);
      const gap = Math.max(lateral, vertical);
      if (gap < worst) {
        worst = gap;
        worstPose = state.pose;
      }
    }
    out.push({ id: spec.id, crossMs, pose: worstPose, clearanceM: worst });
  }
  clearanceCache.set(key, out);
  return out;
}

export { squadTimeline as hybridSquadTimeline };

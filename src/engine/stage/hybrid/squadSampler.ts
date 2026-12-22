/**
 * PB05c generic squad sampler (pure): turns a `ClipSquadSpec` into per-tick field-actor samples
 * on the production timeline. Generalises the lab `hybridSquad.ts` (same pose rules) to:
 * - production anchors (§4.2) and the anim clock: legs, reactions and post beats are timed on
 *   `computeAnimClockMs`, so the squad freezes through both hit-stops with the striker and keeper
 *   and never jumps forward when a freeze ends;
 * - the production ball track (§4.3): each actor reacts when the flight crosses its depth
 *   (wall-clock crossing converted to the anim clock once);
 * - outcome-aware post beats (misses invert the roles).
 *
 * Rules carried over from the lab: 1 px idle bob on the 83/167 ms rhythm with staggered phases;
 * reduced motion drops every bob/hop loop and turns reactions into hard pose changes; facing
 * follows the run direction; anyone facing the goal in a pose with rear art draws it in their own
 * kit, never mirrored.
 */
import { computeAnimClockMs, type BackViewAnimationTimeline } from "../backViewTimeline";
import { hasNpcRearView } from "../gimmicks/npcRearViewPoses";
import { projectPitch } from "../pitchProjection";
import { findHybridBallCrossingMs, HYBRID_APPROACH_OVERRIDES } from "./ballTrack";
import { HYBRID_TICK_MS, resolveHybridClipAnchors, resolveSquadTimeMs, type HybridClipAnchors } from "./clipAnchors";
import { clamp01 } from "./easing";
import type { ClipSquadSpec, SquadActorSpec, SquadPost } from "./squadTypes";
import type {
  HybridCameraState,
  HybridFieldActorSample,
  HybridNpcPoseId,
  NpcFaceState,
  SquashPair,
} from "./types";

const ZERO = [0, 0] as const;
/** Below this speed (m/s) an actor counts as standing (no stride frames). */
const RUN_SPEED_MPS = 0.8;
/** Flinch window around the ball crossing (anim ms): 2 ticks of anticipation, then the duck holds. */
export const HYBRID_FLINCH_LEAD_MS = 34;
export const HYBRID_FLINCH_HOLD_MS = 120;
/** Duck window around the crossing (anim ms). C11: no turn/duck earlier than crossing - 70 ms. */
export const HYBRID_DUCK_LEAD_MS = 70;
export const HYBRID_REACTION_EARLIEST_MS = 70;

/** A field-actor sample plus the metric values the constraint harness needs. */
export interface HybridSquadActorSample extends HybridFieldActorSample {
  /** World lift (m) of the celebration hop; the 1 px bob and run lift are screen-only. */
  readonly liftM: number;
  /** Anim-clock ms of the ball crossing this actor's depth, or null. */
  readonly crossAnimMs: number | null;
}

export interface HybridSquadContext {
  readonly spec: ClipSquadSpec;
  readonly timeline: BackViewAnimationTimeline;
  readonly anchors: HybridClipAnchors;
  readonly reducedMotion: boolean;
  /** Anim-clock crossing per actor id. */
  readonly crossAnimMs: ReadonlyMap<string, number | null>;
  readonly shirtNumbers: ReadonlyMap<string, number | null>;
}

const smooth = (u: number) => u * u * (3 - 2 * u);

/** Actor ground position at anim-clock `animMs` (legs in order, smoothstep accel/decel per leg). */
export function hybridSquadPositionAt(
  actor: SquadActorSpec,
  animMs: number,
  anchors: HybridClipAnchors,
): { xM: number; zM: number } {
  let x = actor.start[0];
  let z = actor.start[1];
  for (const leg of actor.legs) {
    const from = resolveSquadTimeMs(leg.from, anchors);
    const to = resolveSquadTimeMs(leg.to, anchors);
    if (animMs <= from) break;
    const u = smooth(clamp01((animMs - from) / Math.max(1, to - from)));
    x += (leg.xM - x) * u;
    z += (leg.zM - z) * u;
    if (animMs < to) break;
  }
  return { xM: x, zM: z };
}

/** Wall-clock -> anim-clock: exactly the production `computeAnimClockMs`. */
export function hybridAnimMs(anchors: HybridClipAnchors, wallMs: number, timeline: BackViewAnimationTimeline): number {
  return computeAnimClockMs(timeline, wallMs, anchors.reducedMotion);
}

/**
 * Wall-clock time the ball flight passes this actor's depth: fixed-point passes on the moving
 * actor (its depth is read at the anim time of the previous estimate).
 */
function crossingWallMs(
  actor: SquadActorSpec,
  timeline: BackViewAnimationTimeline,
  anchors: HybridClipAnchors,
): number | null {
  let t = findHybridBallCrossingMs(timeline, hybridSquadPositionAt(actor, anchors.anim.flight, anchors).zM);
  for (let pass = 0; pass < 3 && t !== null; pass += 1) {
    t = findHybridBallCrossingMs(timeline, hybridSquadPositionAt(actor, hybridAnimMs(anchors, t, timeline), anchors).zM);
  }
  return t;
}

/** Placeholder number source (spec §4.6): the team list entry at `numberSlot`. */
export function resolvePlaceholderShirtNumber(spec: ClipSquadSpec, actor: SquadActorSpec): number | null {
  if (actor.numberSlot === null) return null;
  return spec.placeholderShirtNumbers[actor.team][actor.numberSlot] ?? null;
}

const contextCache = new WeakMap<ClipSquadSpec, WeakMap<BackViewAnimationTimeline, Map<boolean, HybridSquadContext>>>();

export function createHybridSquadContext(
  spec: ClipSquadSpec,
  timeline: BackViewAnimationTimeline,
  reducedMotion: boolean,
): HybridSquadContext {
  let byTimeline = contextCache.get(spec);
  if (!byTimeline) {
    byTimeline = new WeakMap();
    contextCache.set(spec, byTimeline);
  }
  let byRm = byTimeline.get(timeline);
  if (!byRm) {
    byRm = new Map();
    byTimeline.set(timeline, byRm);
  }
  const cached = byRm.get(reducedMotion);
  if (cached) return cached;
  const anchors = resolveHybridClipAnchors(timeline, reducedMotion);
  const crossAnimMs = new Map<string, number | null>();
  const shirtNumbers = new Map<string, number | null>();
  for (const actor of spec.actors) {
    const wall = crossingWallMs(actor, timeline, anchors);
    crossAnimMs.set(actor.id, wall === null ? null : hybridAnimMs(anchors, wall, timeline));
    shirtNumbers.set(actor.id, resolvePlaceholderShirtNumber(spec, actor));
  }
  const ctx: HybridSquadContext = { spec, timeline, anchors, reducedMotion, crossAnimMs, shirtNumbers };
  byRm.set(reducedMotion, ctx);
  return ctx;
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

function samplePostPose(post: SquadPost, age: number, phase: number, base: Omit<PoseState, "pose" | "face">, still: boolean, bob: number): PoseState {
  switch (post) {
    case "relief":
      return { ...base, pose: "def_hands_hips", back: false, face: "happy", liftPx: bob };
    case "hands_hips":
      return { ...base, pose: "def_hands_hips", back: false, face: "despair", liftPx: still ? 0 : bob };
    case "hands_head": {
      const lift = !still && Math.floor(age / 150) % 2 === 1;
      return { ...base, pose: lift ? "mgr_hands_head_1" : "mgr_hands_head_0", back: false, face: "despair" };
    }
    case "stare":
      return { ...base, pose: "def_look_back", back: true, face: "none" };
    case "arms_up":
      return { ...base, pose: "def_hop_air", back: false, face: "wide", liftPx: bob };
    case "jump": {
      if (still) return { ...base, pose: "def_hop_air", back: false, face: "wide" };
      // 333 ms hop: 83 ms crouch, 250 ms airborne arc (0.45 m apex), phase-staggered.
      const cycle = (age + phase) % 333;
      if (cycle < 83) return { ...base, pose: "def_hop_load", back: false, face: "wide", squash: [1, -1] };
      const u = (cycle - 83) / 250;
      return { ...base, pose: "def_hop_air", back: false, face: "wide", liftM: 0.45 * 4 * u * (1 - u) };
    }
  }
}

/**
 * Pass-in timing (ms relative to the release, owner request 2026-12-20): plant from
 * -HYBRID_PASS_LOAD_MS, swing from -HYBRID_PASS_SWING_LEAD_MS, boot on the ball from
 * -HYBRID_PASS_STRIKE_LEAD_MS, follow-through from +HYBRID_PASS_FOLLOW_FROM_MS to +HYBRID_PASS_FOLLOW_MS.
 */
export const HYBRID_PASS_LOAD_MS = 117;
export const HYBRID_PASS_SWING_LEAD_MS = 67;
export const HYBRID_PASS_STRIKE_LEAD_MS = 17;
export const HYBRID_PASS_FOLLOW_FROM_MS = 67;
export const HYBRID_PASS_FOLLOW_MS = 217;

/**
 * The passer of a hybrid approach override (`HYBRID_APPROACH_OVERRIDES`), until the striker's
 * contact: he faces the striker (front art, own kit) with the ball at his boot and chips it with
 * the dedicated npc-pass.png poses (owner 2026-12-20): plant (`def_pass_plant`), swing
 * (`def_pass_swing`), contact (`def_pass_contact`), follow-through (`def_pass_follow`), then
 * watches the ball drop to the striker. The poses are baked kicking with the right foot toward
 * screen left, so they are never mirrored. Reduced motion keeps the pose changes (no squash/bob).
 */
function samplePassPose(sinceRelease: number, base: Omit<PoseState, "pose" | "face">, reducedMotion: boolean, bob: number): PoseState {
  const front = { ...base, back: false, mirror: false };
  if (sinceRelease < -HYBRID_PASS_LOAD_MS) return { ...front, pose: "def_ready", face: "focus", liftPx: bob };
  if (sinceRelease < -HYBRID_PASS_SWING_LEAD_MS) return { ...front, pose: "def_pass_plant", face: "focus" };
  if (sinceRelease < -HYBRID_PASS_STRIKE_LEAD_MS) return { ...front, pose: "def_pass_swing", face: "focus" };
  if (sinceRelease < HYBRID_PASS_FOLLOW_FROM_MS) return { ...front, pose: "def_pass_contact", face: "focus" };
  if (sinceRelease < HYBRID_PASS_FOLLOW_MS) return { ...front, pose: "def_pass_follow", face: reducedMotion ? "focus" : "wide" };
  return { ...front, pose: "def_ready", face: "focus", liftPx: bob };
}

function samplePose(ctx: HybridSquadContext, actor: SquadActorSpec, a: number, lastTick: boolean): PoseState {
  const { anchors, reducedMotion } = ctx;
  const rival = actor.team === "rival";
  const p0 = hybridSquadPositionAt(actor, a - HYBRID_TICK_MS, anchors);
  const p1 = hybridSquadPositionAt(actor, a + HYBRID_TICK_MS, anchors);
  const vx = (p1.xM - p0.xM) / ((2 * HYBRID_TICK_MS) / 1000);
  const vz = (p1.zM - p0.zM) / ((2 * HYBRID_TICK_MS) / 1000);
  const speed = Math.hypot(vx, vz);
  const phase = actor.bobPhase * 83;
  const bob = reducedMotion || lastTick ? 0 : Math.floor((a + phase) / 167) % 2;
  const postStart = anchors.anim.post + actor.postDelayMs;
  const base = { back: !rival, mirror: actor.mirrorIdle, liftM: 0, liftPx: 0, squash: ZERO as SquashPair, icon: false };

  // Pass-in passer: the load / strike / follow-through window wins over the stride.
  const pass = HYBRID_APPROACH_OVERRIDES[ctx.timeline.id];
  const passer = pass?.passerId === actor.id ? pass : null;
  if (passer && a < anchors.anim.contact) {
    const since = a - passer.releaseMs;
    if (since >= -HYBRID_PASS_LOAD_MS && since < HYBRID_PASS_FOLLOW_MS) return samplePassPose(since, base, reducedMotion, bob);
  }

  // Running: 2-frame stride every 83 ms, facing the run direction.
  if (speed >= RUN_SPEED_MPS && !lastTick) {
    const stride = Math.floor((a + phase) / 83) % 2;
    // The pass-in passer keeps facing the striker until contact (his drift back is a backpedal
    // watching the chip land), so he turns round only once, at the striker's contact.
    const towardGoal = passer && a < anchors.anim.contact ? false : vz < -0.3 ? true : vz > 0.3 ? false : !rival;
    return {
      ...base,
      pose: stride === 0 ? "def_close_run_0" : "def_close_run_1",
      back: towardGoal,
      mirror: false,
      liftPx: reducedMotion ? 0 : stride,
      face: towardGoal ? "none" : a >= anchors.anim.impactEnd ? "wide" : "focus",
    };
  }

  // The passer's celebration run ends facing the camera; the last ticks of the run (below the
  // stride speed) keep his front instead of flicking to the rear idle for a tick before the jump.
  if (passer && a >= postStart - 120 && a < postStart && a >= anchors.anim.post) {
    return { ...base, pose: "def_ready", back: false, mirror: false, face: "wide" };
  }

  if (a >= postStart) {
    const post = anchors.goal ? actor.post.goal : actor.post.miss;
    return samplePostPose(post, a - postStart, phase, base, reducedMotion || lastTick, lastTick ? 0 : bob);
  }

  const cross = ctx.crossAnimMs.get(actor.id) ?? null;
  const age = cross === null ? -Infinity : a - cross;
  const reacted = cross !== null && a >= cross;
  const icon = actor.icon && age >= 0 && age < 351;
  if (rival) {
    const preFace: NpcFaceState = a < anchors.anim.contact - 180 ? "focus" : "brace";
    if (actor.reaction === "block" && age >= -140 && age < 140) {
      return { ...base, pose: "def_block", face: age < 0 ? "brace" : "shock", icon, mirror: true };
    }
    if (actor.reaction === "flinch" && age >= -HYBRID_FLINCH_LEAD_MS && age < HYBRID_FLINCH_HOLD_MS) {
      // Near miss: hunch 2 ticks before the ball arrives, duck away as it whistles past.
      return { ...base, pose: "ref_duck", face: "shock", icon, squash: age < 0 && !reducedMotion ? [1, -1] : ZERO };
    }
    if (actor.reaction === "duck" && age >= -HYBRID_DUCK_LEAD_MS && age < 170) {
      return { ...base, pose: "ref_duck", face: "shock", icon, squash: age < -35 && !reducedMotion ? [1, -1] : ZERO };
    }
    if (reacted && actor.reaction !== "watch") {
      // Snap round to watch the ball fly past (rear view: no face).
      return { ...base, pose: "def_look_back", back: true, face: "none", icon };
    }
    if (a >= anchors.anim.impact && actor.reaction === "watch") {
      return { ...base, pose: "def_look_back", back: true, face: "none" };
    }
    return { ...base, pose: actor.idle, back: false, face: preFace, liftPx: bob };
  }
  if (passer && a < anchors.anim.contact) return samplePassPose(a - passer.releaseMs, base, reducedMotion, bob);
  // Teammates face the goal; a 1 px ready bob keeps them alive until the post beat.
  return { ...base, pose: actor.idle, back: true, face: "none", liftPx: bob, icon };
}

/**
 * Any squad member facing the goal in a pose with dedicated rear-view art draws it, in their own
 * kit: teammates set or running at goal; rivals turned to watch, staring at the net after the
 * goal, or on a recovery run toward their own goal.
 */
export function hybridUsesRearView(back: boolean, pose: HybridNpcPoseId): boolean {
  return back && pose !== "def_sit_dazed" && hasNpcRearView(pose);
}

/**
 * Squad samples at wall-clock `wallMs` for `camera` (the world hop is converted to screen px with
 * its projection). Off-frame actors are never returned (C1c).
 */
export function sampleHybridSquadActors(
  ctx: HybridSquadContext,
  wallMs: number,
  camera: HybridCameraState,
): HybridSquadActorSample[] {
  const wall = Math.max(0, Math.min(ctx.anchors.durationMs, wallMs));
  const a = hybridAnimMs(ctx.anchors, wall, ctx.timeline);
  const lastTick = wall >= ctx.anchors.durationMs - HYBRID_TICK_MS;
  const out: HybridSquadActorSample[] = [];
  for (const actor of ctx.spec.actors) {
    if (actor.offFrame) continue;
    const pos = hybridSquadPositionAt(actor, a, ctx.anchors);
    const cross = ctx.crossAnimMs.get(actor.id) ?? null;
    const state = samplePose(ctx, actor, a, lastTick);
    const age = cross === null ? -1 : a - cross;
    const scale = state.liftM > 0 ? projectPitch({ xM: pos.xM, yM: 0, zM: pos.zM }, camera).scale : 0;
    const rearView = hybridUsesRearView(state.back, state.pose);
    out.push({
      id: actor.id,
      team: actor.team,
      xM: pos.xM,
      zM: pos.zM,
      pose: state.pose,
      back: state.back,
      // Rear art is never flipped: a flip would mirror the shirt number and the key light (C6).
      mirror: rearView ? false : state.mirror,
      liftPx: Math.round(state.liftPx + state.liftM * scale),
      liftM: state.liftM,
      squash: state.squash,
      face: state.face,
      icon: state.icon ? "bang" : null,
      iconSizePx: !state.icon ? 0 : age < 17 ? 5 : age < 51 ? 9 : 7,
      skinToneIdx: actor.skinToneIdx,
      hairToneIdx: actor.hairToneIdx,
      rearView,
      shirtNumber: ctx.shirtNumbers.get(actor.id) ?? null,
      crossAnimMs: cross,
    });
  }
  return out;
}

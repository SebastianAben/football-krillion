/**
 * PB05c gimmick humans on the hybrid path (pure). Gimmick actors keep their production
 * `sampleGimmicks` positions, poses and timings (spec §3) and are drawn through the hybrid NPC
 * path as rival field actors, with ONE hybrid-side adaptation:
 *
 * Wall hop cap (t3_free_kick_wall). The production solver checks the curler over the hopping
 * wall with a nominal 1.85 m figure and the ball centre (`ballY - (1.85 + hop) >= 0.10`). With the
 * measured hybrid body volumes (`def_hop_air` 2.16 m incl. raised arms) and the ball radius, the
 * production curler (y 2.29 m at the wall, D2) passes THROUGH the hopping slot under it (gap
 * -0.21 m). Perspective-true drawing would show it. A wall slot whose `def_hop_air` reach comes
 * within `HYBRID_NPC_BALL_CLEARANCE_M` of the ball line at the wall therefore holds the
 * reduced-motion hop treatment (`def_hop_load`, no lift) for the hop window; the other slots
 * still jump. Positions, timings and cues are untouched, so production events stay identical.
 *
 * D2a (owner, 20 Dec 2026): the plan (wall slots, pass time, cues) AND the hop cap stay on the
 * PRODUCTION flight, so the regulated wall draws exactly as before: its C2 pin (Q13a, "pins may
 * not grow") and the C12 events do not move. #7's hybrid inside-foot curler (`ballTrack.ts`) crosses
 * the wall plane right of slot 3 (x 3.04 vs slot 3 at 1.75, 0.60 m clear of its hop reach), so the
 * cap is no longer needed for clearance (C4 sweeps the drawn ball); un-capping slots 2-3 would raise
 * the mean wall coverage above the 35.1 % pin, so the cap is kept as is.
 */
import { sampleBallFlight, type BackViewAnimationTimeline } from "../backViewTimeline";
import { createGimmickSampleScratch, resolveGimmickTimings, sampleGimmicks, type ResolvedGimmickTimings } from "../gimmicks/sampleGimmicks";
import type { GimmickSample, NpcRole } from "../gimmicks/gimmickTypes";
import { projectPitch } from "../pitchProjection";
import { hybridReactionAtMs } from "./clipAnchors";
import { HYBRID_BALL_RADIUS_M, HYBRID_NPC_BALL_CLEARANCE_M, hybridNpcBody } from "./npcBodyVolumes";
import type { ClipGimmickAttachment } from "./squadTypes";
import { hybridUsesRearView } from "./squadSampler";
import type { HybridCameraState, HybridFieldActorSample } from "./types";

/** Human gimmick roles drawn through the hybrid NPC path (fixed-size birds/drone/cat are not). */
const HYBRID_HUMAN_GIMMICK_ROLES: ReadonlySet<NpcRole> = new Set<NpcRole>([
  "defender", "excluder", "cameraman", "manager", "photographer", "referee",
]);

/**
 * True for a gimmick actor the hybrid path owns (an on-pitch human). The host must not draw these
 * on a hybrid clip: drawn attachments render them through the hybrid NPC path, retired ones
 * (#10 linked wall, D3) are not drawn at all. Behind-goal humans and fixed-size actors stay host.
 */
export function hybridOwnsGimmickActor(actor: { readonly role: NpcRole; readonly behindGoal: boolean }): boolean {
  return HYBRID_HUMAN_GIMMICK_ROLES.has(actor.role) && !actor.behindGoal;
}

export interface HybridGimmickHumanSample extends HybridFieldActorSample {
  readonly role: NpcRole;
  /** World lift (m) from the gimmick (wall hop). */
  readonly liftM: number;
  /** True when the hybrid wall hop cap replaced this slot's production hop. */
  readonly hopCapped: boolean;
}

/** Gimmick plan exactly as the controller resolves it (same arguments as the C12 golden list). */
export function resolveHybridGimmickPlan(timeline: BackViewAnimationTimeline): ResolvedGimmickTimings | null {
  return resolveGimmickTimings(
    timeline.id,
    timeline.contactTimeMs,
    timeline.flightStartMs,
    timeline.impactAtMs,
    timeline.freezeFrameMs,
    hybridReactionAtMs(timeline),
    timeline.durationMs,
    {
      flightStartMs: timeline.flightStartMs,
      impactAtMs: timeline.impactAtMs,
      sampleAtMs: (ms) => sampleBallFlight(timeline, ms),
    },
  );
}

/**
 * Wall slots (by order of appearance) whose `def_hop_air` reach would come within the clearance
 * of the ball at the wall plane: |pass x - slot x| - hop_air half-width - r < 0.10 m and the ball
 * not clearing the raised arms by 0.10 m.
 */
export function hybridWallHopCappedSlots(plan: ResolvedGimmickTimings, wallXs: readonly number[]): ReadonlySet<number> {
  const air = hybridNpcBody("def_hop_air");
  const capped = new Set<number>();
  wallXs.forEach((xM, index) => {
    const lateral = Math.abs(plan.passPoint.xM - xM) - air.halfWidthM - HYBRID_BALL_RADIUS_M;
    const over = plan.passPoint.yM - HYBRID_BALL_RADIUS_M - air.heightM;
    if (Math.max(lateral, over) < HYBRID_NPC_BALL_CLEARANCE_M) capped.add(index);
  });
  return capped;
}

export interface HybridGimmickContext {
  readonly attachment: ClipGimmickAttachment | null;
  readonly plan: ResolvedGimmickTimings | null;
  readonly cappedSlots: ReadonlySet<number>;
  readonly scratch: GimmickSample;
}

export function createHybridGimmickContext(
  timeline: BackViewAnimationTimeline,
  attachment: ClipGimmickAttachment | null,
): HybridGimmickContext {
  const plan = attachment?.mode === "drawn" ? resolveHybridGimmickPlan(timeline) : null;
  const scratch = createGimmickSampleScratch();
  let cappedSlots: ReadonlySet<number> = new Set();
  if (plan?.gimmickId === "t3_free_kick_wall") {
    // Probe one tick to read the slot positions (they are constant for the clip).
    sampleGimmicks(plan, 0, 0, 0, false, 0, false, false, scratch);
    const wallXs: number[] = [];
    for (let i = 0; i < scratch.actorCount; i += 1) {
      if (scratch.actors[i]!.role === "defender") wallXs.push(scratch.actors[i]!.xM);
    }
    cappedSlots = hybridWallHopCappedSlots(plan, wallXs);
  }
  return { attachment, plan, cappedSlots, scratch };
}

/**
 * Gimmick humans at this tick (`animClockMs` from the production sample, like the controller;
 * `cosmeticSeed` only drives the T5 cat; `camera` converts the world hop to screen px). Returns []
 * for retired or absent gimmicks.
 */
export function sampleHybridGimmickHumans(
  ctx: HybridGimmickContext,
  wallMs: number,
  animClockMs: number,
  camZ: number,
  reducedMotion: boolean,
  cosmeticSeed: number,
  camera: HybridCameraState,
): HybridGimmickHumanSample[] {
  if (!ctx.plan || !ctx.attachment) return [];
  const out = ctx.scratch;
  sampleGimmicks(ctx.plan, wallMs, animClockMs, camZ, reducedMotion, cosmeticSeed, false, false, out);
  const actors: HybridGimmickHumanSample[] = [];
  let slot = 0;
  for (let i = 0; i < out.actorCount; i += 1) {
    const actor = out.actors[i]!;
    if (!HYBRID_HUMAN_GIMMICK_ROLES.has(actor.role) || actor.behindGoal) continue;
    const wallSlot = actor.role === "defender" ? slot++ : -1;
    const capped = wallSlot >= 0 && ctx.cappedSlots.has(wallSlot) && actor.pose === "def_hop_air";
    const pose = capped ? "def_hop_load" : actor.pose;
    const liftM = capped ? 0 : actor.yM;
    const back = pose === "def_look_back";
    const rearView = actor.role === "defender" && hybridUsesRearView(back, pose);
    const iconAge = actor.iconElapsedMs;
    actors.push({
      id: `gimmick_${actor.role}_${i}`,
      role: actor.role,
      team: "rival",
      xM: actor.xM,
      zM: actor.zM,
      pose,
      back,
      mirror: rearView ? false : actor.mirror,
      liftPx: liftM > 0 ? Math.round(liftM * projectPitch({ xM: actor.xM, yM: 0, zM: actor.zM }, camera).scale) : 0,
      liftM,
      squash: [0, 0],
      face: "none",
      icon: actor.icon,
      iconSizePx: actor.icon ? (iconAge < 17 ? 5 : iconAge < 51 ? 9 : 7) : 0,
      skinToneIdx: actor.skinToneIdx,
      hairToneIdx: actor.skinToneIdx,
      rearView,
      shirtNumber: wallSlot >= 0 ? ctx.attachment.shirtNumbers[wallSlot] ?? null : null,
      hopCapped: capped,
    });
  }
  return actors;
}

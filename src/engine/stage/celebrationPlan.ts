import {
  AIR_SPIN_LEAP_OWNER_FAMILY,
  EMPTY_SIGNATURE_REGISTRY,
  type CelebrationId,
  type CelebrationPlan,
  type GenericCelebrationId,
  type GoalAnimationIdForGoal,
  type SignatureBeat,
  type SignatureCelebrationId,
  type SignatureCelebrationRegistry,
  type SignatureFace,
} from "@/contracts/celebrations";
import type { GoalAnimationId, GoalTier } from "@/contracts/game";
import type { StageCueId } from "@/contracts/stage";
import { BACKFLIP_POSES } from "./backflip";
import { KNEE_SLIDE_PX_PER_M, type KneeSlideFrame } from "./kneeSlide";
import { OPTION_A_STRIKER_FRAME_IDS, type OptionAStrikerFrameId } from "./optionAFrameIds";
import { isCelebrationMirrorableFrame } from "./optionAFrameTimeline";
import { SIGNATURE_FRAME_PREFIX } from "./signatureSheet";

export type EnvelopeKey = "c1" | "c3" | "s2" | "s3";

export const CELEBRATION_EPILOGUE_MAX_MS = 1000;

/**
 * The value type is strictly GenericCelebrationId | null, so assigning
 * "air_spin_leap" or any other SignatureCelebrationId here is a compile error.
 */
export const GENERIC_CELEBRATION_BY_ANIMATION: Readonly<
  Record<GoalAnimationIdForGoal, GenericCelebrationId | null>
> = {
  tap_in_back_post: "fist_pump",
  tap_in_rebound_poach: "fist_pump",
  tap_in_goal_line_walk_in: null, // authored celebrate_point is its celebration
  inside_box_near_post_drive: "fist_pump",
  inside_box_penalty_finesse: "fist_pump",
  inside_box_acrobatic_header_chip: "fist_pump",
  outside_box_top_bins_curler: "knee_slide",
  outside_box_dipping_knuckleball: "knee_slide",
  outside_box_edge_half_volley: "knee_slide",
  screamer_30_yard_thunderbastard: "acrobatic_backflip",
  screamer_bicycle_scorpion_kick: "power_roar",
  screamer_banana_trivela_rocket: "power_roar",
  half_field_center_circle_lob: "cold_shrug_arms_wide",
  half_field_halfway_meteor_strike: "cold_shrug_arms_wide",
  half_field_no_look_rabona_wonder: "cold_shrug_arms_wide",
};

const GENERIC_DURATION_MS: Readonly<Record<GenericCelebrationId, number>> = {
  fist_pump: 900,
  knee_slide: 970,
  acrobatic_backflip: 1000,
  power_roar: 1000,
  cold_shrug_arms_wide: 1400,
};

export function isGoalAnimationId(
  id: GoalAnimationId
): id is GoalAnimationIdForGoal {
  return !id.startsWith("miss_");
}

export function resolveCelebration(input: {
  readonly animationId: GoalAnimationId;
  readonly tier: GoalTier | "miss";
  readonly startMs: number;
  readonly skinFamily?: string | null;
  readonly registry?: SignatureCelebrationRegistry;
  /** A signature that starts later than the ordinary celebration: the closing shots of #13 and #14. */
  readonly signatureStartMs?: number | null;
}): CelebrationPlan | null {
  if (input.tier === "miss" || !isGoalAnimationId(input.animationId)) {
    return null;
  }

  const leadIn = input.animationId === "half_field_no_look_rabona_wonder" ? "swagger" : undefined;
  const genericId = GENERIC_CELEBRATION_BY_ANIMATION[input.animationId];
  const generic: CelebrationPlan | null = genericId && {
    id: genericId,
    source: "generic",
    startMs: input.startMs,
    durationMs: GENERIC_DURATION_MS[genericId],
    leadIn,
  };

  const registry = input.registry ?? EMPTY_SIGNATURE_REGISTRY;
  if (input.skinFamily) {
    const hook = registry.get(input.skinFamily);
    if (
      hook &&
      (input.tier === "screamer" || input.tier === "half_field") &&
      hook.tiers.includes(input.tier)
    ) {
      return {
        id: hook.celebrationId,
        source: "signature",
        startMs: input.signatureStartMs ?? input.startMs,
        durationMs: hook.durationMs,
        leadIn,
        beats: hook.beats,
        volley: input.tier === "half_field" && generic ? generic : undefined,
      };
    }
  }

  return generic;
}

/**
 * Validates a Phase 2 SignatureCelebrationRegistry.
 * Throws if an exclusive signature is owned by more than one skin family,
 * if `air_spin_leap` is assigned to any family other than `AIR_SPIN_LEAP_OWNER_FAMILY`,
 * if tiers contain non-signature tiers, if durationMs is outside [800, 1500], or if a beat is out of
 * order or names a frame that is neither shared nor the skin's own (`sig_`).
 */
export function validateSignatureRegistry(
  registry: SignatureCelebrationRegistry
): void {
  const seenExclusive = new Map<SignatureCelebrationId, string>();

  for (const [familyKey, hook] of registry.entries()) {
    if (hook.ownerSkinFamily !== familyKey) {
      throw new Error(
        `Signature hook ownerSkinFamily "${hook.ownerSkinFamily}" does not match registry key "${familyKey}".`
      );
    }

    if (
      hook.celebrationId === "air_spin_leap" &&
      hook.ownerSkinFamily !== AIR_SPIN_LEAP_OWNER_FAMILY
    ) {
      throw new Error(
        `Signature "air_spin_leap" is exclusive to "${AIR_SPIN_LEAP_OWNER_FAMILY}" (got "${hook.ownerSkinFamily}").`
      );
    }

    const prevOwner = seenExclusive.get(hook.celebrationId);
    if (prevOwner && prevOwner !== hook.ownerSkinFamily) {
      throw new Error(
        `Exclusive signature "${hook.celebrationId}" cannot be owned by both "${prevOwner}" and "${hook.ownerSkinFamily}".`
      );
    }
    seenExclusive.set(hook.celebrationId, hook.ownerSkinFamily);

    if (hook.tiers.length === 0) {
      throw new Error(
        `Signature "${hook.celebrationId}" must declare at least one signature tier ("screamer" | "half_field").`
      );
    }
    for (const t of hook.tiers) {
      if (t !== "screamer" && t !== "half_field") {
        throw new Error(
          `Signature "${hook.celebrationId}" cannot target non-signature tier "${String(t)}".`
        );
      }
    }

    if (hook.durationMs < 800 || hook.durationMs > 1500) {
      throw new Error(
        `Signature "${hook.celebrationId}" durationMs (${hook.durationMs}) must be within [800, 1500].`
      );
    }

    if (hook.beats.length === 0 || hook.beats[0]!.atMs !== 0) {
      throw new Error(`Signature "${hook.celebrationId}" must have a first beat at 0 ms.`);
    }
    for (const beats of [hook.beats, hook.sceneBeats ?? []]) {
      if (beats.some((beat, i) => beat.atMs >= hook.durationMs || (i > 0 && beat.atMs <= beats[i - 1]!.atMs))) {
        throw new Error(`Signature "${hook.celebrationId}" beats must be in order and before its end.`);
      }
    }
    for (const { frame } of hook.beats) {
      if (!frame.startsWith(SIGNATURE_FRAME_PREFIX) && !(OPTION_A_STRIKER_FRAME_IDS as readonly string[]).includes(frame)) {
        throw new Error(`Signature "${hook.celebrationId}" uses unknown frame "${frame}".`);
      }
    }
  }
}

export interface CelebrationSample {
  active: boolean;
  celebrationId: CelebrationId | null;
  frameId: OptionAStrikerFrameId;
  /** Optional side-view cell and unwrapped rotation about the lateral axis. */
  backflipFrame: number | null;
  backflipDegrees: number;
  kneeSlideFrame: KneeSlideFrame | null;
  /** A pose of the skin's own signature sheet, drawn instead of `frameId`. */
  signatureFrame: string | null;
  signatureFace: SignatureFace;
  wideShadow: boolean;
  /**
   * Draw `frameId` from the mirrored texture set. Only ever true for back-view frames in
   * `CELEBRATION_MIRRORABLE_OPTION_A_FRAMES`; front-facing frames are never mirrored.
   */
  mirror: boolean;
  /** Screen direction of celebration travel (+1 right, -1 left, 0 in place). Drives FX, not textures. */
  travelDir: -1 | 0 | 1;
  envelope: EnvelopeKey | null;
  /** Vertical lift in metres above the ground anchor. */
  liftM: number;
  /** Lateral offset in metres relative to the striker's post-shot world xM. */
  lateralOffsetM: number;
  /** Integer 2x smash zoom on the striker chest (Tier 4 Screamer celebrations). */
  smashZoom: boolean;
  /** Emits turf/snow spray particles during knee slide glide. */
  emitSlideSpray: boolean;
  /** Emits dust puff at foot landing. */
  emitLandingDust: boolean;
  /** Activates stadium confetti rain (Tier 5). */
  confettiActive: boolean;
  /** Triggers 1-tick edge flash + trauma on roar peak. */
  roarPeakPulse: boolean;
  /** Active SFX cue if crossing a beat boundary (consumer deduplicates per cue key). */
  cueKey: string | null;
  cueId: StageCueId | null;
  /** Fireworks ring index (0..2) triggered during Tier 5 cold shrug. */
  fireworkSlot: number;
}

export function createCelebrationSampleScratch(): CelebrationSample {
  return {
    active: false,
    celebrationId: null,
    frameId: "idle_0",
    backflipFrame: null,
    backflipDegrees: 0,
    kneeSlideFrame: null,
    signatureFrame: null,
    signatureFace: "none",
    wideShadow: false,
    mirror: false,
    travelDir: 0,
    envelope: null,
    liftM: 0,
    lateralOffsetM: 0,
    smashZoom: false,
    emitSlideSpray: false,
    emitLandingDust: false,
    confettiActive: false,
    roarPeakPulse: false,
    cueKey: null,
    cueId: null,
    fireworkSlot: -1,
  };
}

function easeOutCubic(t: number): number {
  const u = Math.max(0, Math.min(1, t));
  return 1 - (1 - u) * (1 - u) * (1 - u);
}

/**
 * Zero-allocation sampler for PB05b generic tiered post-goal celebrations (§C.3).
 * Writes into caller-owned `out` scratch struct.
 */
export function sampleGenericCelebration(
  plan: CelebrationPlan | null,
  elapsedMs: number,
  strikerBaseScreenX: number,
  reducedMotion: boolean,
  out: CelebrationSample
): boolean {
  out.active = false;
  out.celebrationId = null;
  out.frameId = "idle_0";
  out.backflipFrame = null;
  out.backflipDegrees = 0;
  out.kneeSlideFrame = null;
  out.signatureFrame = null;
  out.signatureFace = "none";
  out.wideShadow = false;
  out.mirror = false;
  out.travelDir = 0;
  out.envelope = null;
  out.liftM = 0;
  out.lateralOffsetM = 0;
  out.smashZoom = false;
  out.emitSlideSpray = false;
  out.emitLandingDust = false;
  out.confettiActive = false;
  out.roarPeakPulse = false;
  out.cueKey = null;
  out.cueId = null;
  out.fireworkSlot = -1;

  if (!plan || plan.source !== "generic") {
    return false;
  }

  const localMs = elapsedMs - plan.startMs;
  if (localMs < 0 || localMs > plan.durationMs) {
    return false;
  }

  const id = plan.id as GenericCelebrationId;
  out.active = true;
  out.celebrationId = id;

  // Breath cycle helper (1px c1 bob for 50ms every 250ms)
  const breath = (ms: number): EnvelopeKey | null =>
    !reducedMotion && ms % 250 < 50 ? "c1" : null;

  if (id === "fist_pump") {
    // 0-83 load(c3) -> 83-250 up(hop) -> 250-333 load(c3, dust) -> 333-500 up(hop) -> 500-583 load(c3, dust) -> 583-900 up(breath)
    if (localMs < 83) {
      out.frameId = "idle_1";
      out.envelope = reducedMotion ? null : "c3";
      out.cueKey = "celeb_cheer";
      out.cueId = "cheer_swell";
    } else if (localMs < 250) {
      const u = (localMs - 83) / 167;
      out.frameId = "celebrate_jump";
      out.envelope = reducedMotion ? null : "s2";
      out.liftM = reducedMotion ? 0 : 0.12 * 4 * u * (1 - u);
    } else if (localMs < 333) {
      out.frameId = "idle_1";
      out.envelope = reducedMotion ? null : localMs - 250 < 50 ? "c3" : null;
      out.emitLandingDust = !reducedMotion && localMs - 250 < 25;
    } else if (localMs < 500) {
      const u = (localMs - 333) / 167;
      out.frameId = "celebrate_jump";
      out.envelope = reducedMotion ? null : "s2";
      out.liftM = reducedMotion ? 0 : 0.12 * 4 * u * (1 - u);
    } else if (localMs < 583) {
      out.frameId = "idle_1";
      out.envelope = reducedMotion ? null : "c3";
      out.emitLandingDust = !reducedMotion && localMs - 500 < 25;
    } else {
      out.frameId = "celebrate_jump";
      out.envelope = breath(localMs - 583);
    }
    return true;
  }

  if (id === "knee_slide") {
    // Slides toward screen centre, PAR-clamped (spec §C.2)
    const dir = strikerBaseScreenX <= 320 ? 1 : -1;
    // Max lateral travel in metres clamped so feet stay within x ∈ [214, 426]
    const maxPx =
      dir > 0
        ? Math.max(0, 426 - strikerBaseScreenX)
        : Math.max(0, strikerBaseScreenX - 214);
    const maxTravelM = Math.min(1.95, maxPx / KNEE_SLIDE_PX_PER_M);
    const scaleRatio = maxTravelM / 1.95;

    out.travelDir = dir;
    if (localMs < 166) {
      const u = localMs / 166;
      out.frameId = localMs < 83 ? "run_0" : "run_1";
      out.lateralOffsetM = reducedMotion ? 0 : dir * 0.6 * scaleRatio * u;
    } else if (localMs < 250) {
      const u = (localMs - 166) / 84;
      out.frameId = "charge_crouch";
      out.kneeSlideFrame = localMs < 216 ? "load" : "drop";
      out.lateralOffsetM =
        reducedMotion ? 0 : dir * (0.6 + 0.15 * u) * scaleRatio;
      out.cueKey = "celeb_slide";
      out.cueId = "turf_slide";
    } else if (localMs < 670) {
      const u = (localMs - 250) / 420;
      // The folded legs stay registered to the same two knees through the stop.
      out.frameId = "charge_crouch";
      if (localMs < 316) {
        out.kneeSlideFrame = "touch";
      } else {
        const shimmer = !reducedMotion && Math.floor((localMs - 316) / 83) % 2 === 1;
        out.kneeSlideFrame = shimmer ? "lean_b" : "lean_a";
      }
      out.lateralOffsetM =
        reducedMotion
          ? 0
          : dir * (0.75 + 1.2 * easeOutCubic(u)) * scaleRatio;
      out.emitSlideSpray = !reducedMotion;
    } else {
      out.frameId = localMs < 833 ? "charge_crouch" : "celebrate_jump";
      if (localMs < 733) out.kneeSlideFrame = "stop";
      else if (localMs < 783) out.kneeSlideFrame = "plant";
      else if (localMs < 833) out.kneeSlideFrame = "rise";
      else {
        out.envelope = breath(localMs - 670);
        out.kneeSlideFrame = out.envelope ? "breath" : "arms_up";
      }
      out.lateralOffsetM = reducedMotion ? 0 : dir * 1.95 * scaleRatio;
      out.cueKey = "celeb_cheer";
      out.cueId = "cheer_swell";
    }
    // Rear striker art flips in the kit builder, before the upright number is stamped.
    out.mirror = dir < 0 && isCelebrationMirrorableFrame(out.frameId);
    return true;
  }

  if (id === "acrobatic_backflip") {
    // Keep the 117–450 ms lift, landing cue and 533 ms zoom beats. Reduced
    // motion gets the small held lift without rotation, dust or zoom.
    if (!reducedMotion) {
      let index = BACKFLIP_POSES.length - 1;
      while (index > 0 && localMs < BACKFLIP_POSES[index]![0]) index--;
      out.backflipDegrees = BACKFLIP_POSES[index]![1];
      if (localMs < 533) out.backflipFrame = index;
    }
    if (localMs < 117) {
      out.frameId = "charge_crouch";
      out.envelope = reducedMotion ? null : "c1";
    } else if (localMs < 450) {
      const u = (localMs - 117) / 333;
      out.frameId = "celebrate_jump";
      out.liftM = reducedMotion ? 0.2 : 0.9 * 4 * u * (1 - u);
    } else if (localMs < 533) {
      out.frameId = "charge_crouch";
      out.envelope = reducedMotion ? null : localMs - 450 < 50 ? "c3" : null;
      out.emitLandingDust = !reducedMotion && localMs - 450 < 25;
      out.cueKey = "celeb_cheer";
      out.cueId = "cheer_swell";
    } else {
      out.frameId = "celebrate_jump";
      out.envelope = breath(localMs - 533);
      out.smashZoom = !reducedMotion;
    }
    return true;
  }

  if (id === "power_roar") {
    // 0-250 hunched load -> 250-750 roar peak + 2x smash zoom + pulse -> 750-1000 settle
    if (localMs < 250) {
      out.frameId = "charge_crouch";
      out.envelope = !reducedMotion && localMs >= 200 ? "c3" : null;
    } else if (localMs < 750) {
      out.frameId = "celebrate_point";
      out.envelope = !reducedMotion && localMs - 250 < 33 ? "s2" : null;
      out.smashZoom = !reducedMotion;
      out.roarPeakPulse = !reducedMotion && localMs - 250 < 25;
      out.cueKey = "celeb_cheer";
      out.cueId = "cheer_swell";
    } else {
      out.frameId = "celebrate_point";
      out.envelope = breath(localMs - 750);
    }
    return true;
  }

  // cold_shrug_arms_wide (1400 ms; optional swagger lead-in for rabona)
  out.confettiActive = true;
  if (plan.leadIn === "swagger" && localMs < 334) {
    out.frameId = localMs < 167 ? "swagger_0" : "swagger_1";
    out.envelope = breath(localMs);
    return true;
  }

  const shrugMs = plan.leadIn === "swagger" ? localMs - 334 : localMs;
  if (shrugMs < 233) {
    out.frameId = "celebrate_point";
    out.envelope = reducedMotion ? null : "s2";
    if (!reducedMotion && shrugMs < 25) {
      out.fireworkSlot = 0;
      out.cueKey = "celeb_fw_0";
      out.cueId = "firework_pop";
    } else if (!reducedMotion && shrugMs >= 180 && shrugMs < 205) {
      out.fireworkSlot = 1;
    }
  } else if (shrugMs < 466) {
    out.frameId = "swagger_0";
    out.cueKey = "celeb_cheer";
    out.cueId = "cheer_swell";
  } else if (shrugMs < 700) {
    out.frameId = "celebrate_point";
    if (!reducedMotion && shrugMs < 495) {
      out.fireworkSlot = 2;
      out.cueKey = "celeb_fw_2";
      out.cueId = "firework_pop";
    }
  } else {
    out.frameId = "swagger_1";
    out.envelope = breath(shrugMs - 700);
  }

  return true;
}

/** When the celebration is over, its confetti and fireworks included. */
export const celebrationEndMs = (plan: CelebrationPlan): number =>
  Math.max(plan.startMs + plan.durationMs, plan.volley ? plan.volley.startMs + plan.volley.durationMs : 0);

/** The beat playing at `localMs`, how high the striker is off the ground and how far he has moved, metres. */
export function signatureBeatAt<T extends Pick<SignatureBeat, "atMs" | "hopM" | "airMs" | "xM">>(
  beats: readonly T[],
  localMs: number,
  durationMs: number
): { readonly beat: T; readonly liftM: number; readonly xM: number } {
  let i = beats.length - 1;
  while (i > 0 && beats[i]!.atMs > localMs) i -= 1;
  const beat = beats[i]!;
  const through = (j: number, ms = (beats[j + 1]?.atMs ?? durationMs) - beats[j]!.atMs) =>
    Math.min(1, (localMs - beats[j]!.atMs) / ms);
  const u = through(i);
  let from = 0;
  let liftM = 0;
  for (let j = 0; j <= i; j += 1) {
    const { hopM, airMs, xM } = beats[j]!;
    if (j < i) from = xM ?? from;
    if (hopM) {
      const t = through(j, airMs);
      liftM = hopM * 4 * t * (1 - t);
    }
  }
  const to = beat.xM ?? from;
  // In the air he moves evenly; on the ground he slows to a stop.
  const xM = from + (to - from) * (beat.hopM ? u : 1 - (1 - u) * (1 - u));
  return { beat, liftM, xM };
}

/** Every celebration, generic or signature. Same `out` contract as `sampleGenericCelebration`. */
export function sampleCelebration(
  plan: CelebrationPlan | null,
  elapsedMs: number,
  strikerBaseScreenX: number,
  reducedMotion: boolean,
  out: CelebrationSample
): boolean {
  if (!plan?.beats) {
    return sampleGenericCelebration(plan, elapsedMs, strikerBaseScreenX, reducedMotion, out);
  }
  // Also resets `out`. While the volley runs on, the striker holds the signature's last pose.
  const volleyActive = sampleGenericCelebration(plan.volley ?? null, elapsedMs, strikerBaseScreenX, reducedMotion, out);
  const localMs = elapsedMs - plan.startMs;
  if (localMs < 0) return volleyActive;
  if (localMs > plan.durationMs && !volleyActive) return false;
  const { beat, liftM, xM } = signatureBeatAt(plan.beats, localMs, plan.durationMs);
  const beatMs = localMs - beat.atMs;
  out.active = true;
  out.celebrationId = plan.id;
  if (beat.frame.startsWith(SIGNATURE_FRAME_PREFIX)) {
    out.signatureFrame = beat.frame;
    out.signatureFace = beat.face ?? "none";
  } else {
    out.frameId = beat.frame as OptionAStrikerFrameId;
  }
  out.envelope = null;
  out.liftM = reducedMotion ? 0 : liftM;
  out.lateralOffsetM = reducedMotion ? 0 : xM;
  out.travelDir = reducedMotion ? 0 : (Math.sign(xM) as -1 | 0 | 1);
  out.emitSlideSpray = beat.spray === true && !reducedMotion;
  out.wideShadow = beat.wide === true;
  out.smashZoom = beat.zoom === true && !reducedMotion;
  out.emitLandingDust = beat.dust === true && !reducedMotion && beatMs < 25;
  if (beat.cue && beatMs < 100) {
    out.cueKey = `celeb_sig_${beat.atMs}`;
    out.cueId = beat.cue;
  }
  return true;
}

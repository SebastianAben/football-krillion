import type { GoalAnimationId, GoalTier } from "./game";
import type { StageCueId } from "./stage";

export const GENERIC_CELEBRATION_IDS = [
  "fist_pump",
  "knee_slide",
  "acrobatic_backflip",
  "power_roar",
  "cold_shrug_arms_wide",
] as const;

export type GenericCelebrationId = (typeof GENERIC_CELEBRATION_IDS)[number];

/**
 * Reserved Phase 2 (PB06/PB07) signature celebration identifiers.
 * `air_spin_leap` is the Ronaldo-homage "Siuu"-style leap and is strictly
 * EXCLUSIVE to the Ronaldo homage skin family (PRD §4.4).
 */
export const SIGNATURE_CELEBRATION_IDS = [
  "air_spin_leap",
  "skyward_point",
  "samba_shimmy",
  "shivering_shrug",
  "grizzly_roar",
  "trident_salute",
  "belly_slide",
  "chest_drum",
  "dino_stomp",
  "lion_pounce",
  "royal_bow",
  "paw_swipe",
  "knockout_drop",
  "one_leg_zen",
] as const;

export type SignatureCelebrationId = (typeof SIGNATURE_CELEBRATION_IDS)[number];

export type CelebrationId = GenericCelebrationId | SignatureCelebrationId;

/** Compile-time guard: generic and signature celebration ids must remain disjoint. */
type AssertDisjoint<A, B> = [Extract<A, B>] extends [never] ? true : never;
export const CELEBRATION_ID_SETS_DISJOINT: AssertDisjoint<
  GenericCelebrationId,
  SignatureCelebrationId
> = true;

/** Ownership of exclusive signatures (PRD §4.4: Air Spin Leap only for Ronaldo homage). */
export const AIR_SPIN_LEAP_OWNER_FAMILY = "homage_ronaldo" as const;

export type SignatureTier = Extract<GoalTier, "screamer" | "half_field">;
export type GoalAnimationIdForGoal = Exclude<GoalAnimationId, `miss_${string}`>;

/** Faces a signature may wear. A pose from behind has none. */
export type SignatureFace = "none" | "calm" | "shut" | "wide" | "grin" | "happy" | "focus" | "roar";

/** One pose of a signature, held from `atMs` until the next beat. */
export interface SignatureBeat {
  /** Ms after the celebration starts. The first beat is at 0. */
  readonly atMs: number;
  /** A pose of the skin's own sheet (`sig_...`) or a baked striker frame (`OPTION_A_STRIKER_FRAME_IDS`). */
  readonly frame: string;
  /** For the skin's own poses; the shared frames get theirs from the clip. */
  readonly face?: SignatureFace;
  /** Jump height in metres: he leaves the ground at this beat and lands at the next, or after `airMs`. */
  readonly hopM?: number;
  /** For one jump over several poses. */
  readonly airMs?: number;
  /** Metres to the right of where he started, reached at the end of this beat and kept after it. */
  readonly xM?: number;
  /** He lies down or stands with his legs wide apart: the shadow is as wide. */
  readonly wide?: boolean;
  /** Turf or snow thrown up behind him while this beat is held. */
  readonly spray?: boolean;
  /** 2x zoom on the striker while this beat is held. */
  readonly zoom?: boolean;
  /** Dust under the boots as the beat starts. */
  readonly dust?: boolean;
  readonly cue?: StageCueId;
}

/** The same signature on the small scene sheets of #13 and #14, where it replaces the closing arms-wide. */
export interface SignatureSceneBeat {
  readonly atMs: number;
  /** A pose of the skin's own sheet (`sig_...`) or a frame of the scene's own striker sheet. */
  readonly frame: string;
  readonly face: SignatureFace;
  readonly hopM?: number;
  readonly airMs?: number;
  readonly xM?: number;
  readonly wide?: boolean;
}

export interface SignatureCelebrationHook {
  readonly celebrationId: SignatureCelebrationId;
  /** Exactly one skin family may own an exclusive signature. */
  readonly ownerSkinFamily: string;
  readonly exclusive: true;
  readonly tiers: readonly SignatureTier[];
  readonly beats: readonly SignatureBeat[];
  /** Absent = #13 and #14 keep their own ending. The #15 selfie always stays (owner 2026-12-25). */
  readonly sceneBeats?: readonly SignatureSceneBeat[];
  /** 800–1500 ms, same skippability and epilogue rules as generic celebrations. */
  readonly durationMs: number;
}

/** Keyed by skin family. */
export type SignatureCelebrationRegistry = ReadonlyMap<
  string,
  SignatureCelebrationHook
>;

export const EMPTY_SIGNATURE_REGISTRY: SignatureCelebrationRegistry = new Map();

export interface CelebrationPlan {
  readonly id: CelebrationId;
  readonly source: "generic" | "signature";
  readonly startMs: number;
  readonly durationMs: number;
  readonly leadIn?: "swagger";
  /** Signature only: its beats. */
  readonly beats?: readonly SignatureBeat[];
  /** Signature on a Half Field goal: the generic plan whose confetti, fireworks and cues still play. */
  readonly volley?: CelebrationPlan;
}

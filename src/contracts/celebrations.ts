import type { GoalAnimationId, GoalTier } from "./game";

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

export interface SignatureCelebrationHook {
  readonly celebrationId: SignatureCelebrationId;
  /** Exactly one skin family may own an exclusive signature. */
  readonly ownerSkinFamily: string;
  readonly exclusive: true;
  readonly tiers: readonly SignatureTier[];
  /** PB06 base-body rig frame ids (validated against rig manifest at load). */
  readonly frames: readonly string[];
  /** 800–1500 ms, same skippability and epilogue rules as generic celebrations. */
  readonly durationMs: number;
}

/** Keyed by skin family. Empty in PB05b; populated in PB07. */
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
}

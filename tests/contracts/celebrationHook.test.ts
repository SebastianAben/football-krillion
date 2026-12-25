import { describe, expect, it } from "vitest";

import {
  GENERIC_CELEBRATION_IDS,
  SIGNATURE_CELEBRATION_IDS,
  type GenericCelebrationId,
  type GoalAnimationIdForGoal,
  type SignatureCelebrationHook,
  type SignatureTier,
} from "@/contracts/celebrations";
import type { GoalAnimationId, GoalTier } from "@/contracts/game";
import {
  GENERIC_CELEBRATION_BY_ANIMATION,
  resolveCelebration,
  validateSignatureRegistry,
} from "@/engine/stage/celebrationPlan";

const expectedGeneric = {
  tap_in_back_post: "fist_pump",
  tap_in_rebound_poach: "fist_pump",
  tap_in_goal_line_walk_in: null,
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
} as const satisfies Record<GoalAnimationIdForGoal, GenericCelebrationId | null>;

const airSpin: SignatureCelebrationHook = {
  celebrationId: "air_spin_leap",
  ownerSkinFamily: "homage_ronaldo",
  exclusive: true,
  tiers: ["screamer", "half_field"],
  beats: [{ atMs: 0, frame: "charge_crouch" }, { atMs: 200, frame: "celebrate_jump", hopM: 0.7 }],
  durationMs: 1100,
};

function registryWith(...hooks: SignatureCelebrationHook[]) {
  return new Map(hooks.map((hook) => [hook.ownerSkinFamily, hook]));
}

describe("generic celebration contract", () => {
  it("assigns a generic celebration or walk-in exception to all 15 goal animations", () => {
    expect(GENERIC_CELEBRATION_BY_ANIMATION).toEqual(expectedGeneric);
  });

  it("keeps signature IDs outside the generic type and runtime table", () => {
    // @ts-expect-error Air Spin Leap is an exclusive signature.
    const reserved: GenericCelebrationId = "air_spin_leap";
    expect(GENERIC_CELEBRATION_IDS).not.toContain(reserved);
    for (const id of SIGNATURE_CELEBRATION_IDS) {
      expect(GENERIC_CELEBRATION_IDS).not.toContain(id);
      expect(Object.values(GENERIC_CELEBRATION_BY_ANIMATION)).not.toContain(id);
    }
  });
});

describe("signature registry validation", () => {
  it.each([800, 1100, 1500])("accepts homage_ronaldo with a %i ms Air Spin Leap", (durationMs) => {
    expect(() => validateSignatureRegistry(registryWith({ ...airSpin, durationMs }))).not.toThrow();
  });

  it.each(["homage_ronaldinho", "grizzly", "Homage_Ronaldo"])(
    "rejects Air Spin Leap for %s",
    (ownerSkinFamily) => {
      expect(() => validateSignatureRegistry(registryWith({ ...airSpin, ownerSkinFamily })))
        .toThrow(/exclusive to "homage_ronaldo"/);
    },
  );

  it("rejects a signature registered to two exclusive owners", () => {
    expect(() => validateSignatureRegistry(registryWith(
      { ...airSpin, celebrationId: "skyward_point", ownerSkinFamily: "family_a" },
      { ...airSpin, celebrationId: "skyward_point", ownerSkinFamily: "family_b" },
    ))).toThrow(/cannot be owned by both/);
  });

  it.each(["tap_in", "outside_box"])("rejects %s as a signature tier", (tier) => {
    // Simulate a registry loaded from untyped data at runtime.
    const tiers = [tier] as unknown as readonly SignatureTier[];
    expect(() => validateSignatureRegistry(registryWith({ ...airSpin, tiers })))
      .toThrow(/non-signature tier/);
  });

  it.each([799, 1501])("rejects a %i ms signature duration", (durationMs) => {
    expect(() => validateSignatureRegistry(registryWith({ ...airSpin, durationMs })))
      .toThrow(/durationMs .* must be within/);
  });
});

describe("celebration resolution", () => {
  const matching = {
    registry: registryWith(airSpin),
    skinFamily: airSpin.ownerSkinFamily,
    startMs: 1000,
  };

  it.each([
    ["screamer_30_yard_thunderbastard", "screamer"],
    ["half_field_no_look_rabona_wonder", "half_field"],
  ] as const)("resolves the registered signature for %s", (animationId, tier) => {
    expect(resolveCelebration({ ...matching, animationId, tier })).toMatchObject({
      id: "air_spin_leap",
      source: "signature",
      startMs: 1000,
      durationMs: 1100,
    });
  });

  it.each([
    ["tap_in_back_post", "tap_in", matching.skinFamily, "fist_pump"],
    ["inside_box_near_post_drive", "inside_box", matching.skinFamily, "fist_pump"],
    ["outside_box_edge_half_volley", "outside_box", matching.skinFamily, "knee_slide"],
    ["screamer_bicycle_scorpion_kick", "screamer", "unregistered", "power_roar"],
    ["half_field_center_circle_lob", "half_field", "unregistered", "cold_shrug_arms_wide"],
  ] as const)("resolves the generic fallback for %s (%s, %s)", (animationId, tier, skinFamily, id) => {
    expect(resolveCelebration({ ...matching, animationId, tier, skinFamily }))
      .toMatchObject({ id, source: "generic", startMs: 1000 });
  });

  it("falls back when the family is registered for a different signature tier", () => {
    const registry = registryWith({ ...airSpin, tiers: ["screamer"] });
    expect(resolveCelebration({
      ...matching, animationId: "half_field_center_circle_lob", tier: "half_field", registry,
    })).toMatchObject({ id: "cold_shrug_arms_wide", source: "generic" });
  });

  it.each([
    ["miss_hit_the_woodwork", "miss"],
    ["miss_fingertip_save", "miss"],
    ["miss_skied_over_the_bar", "miss"],
    ["tap_in_goal_line_walk_in", "tap_in"],
  ] satisfies [GoalAnimationId, GoalTier | "miss"][])("has no celebration plan for %s", (animationId, tier) => {
    expect(resolveCelebration({ ...matching, animationId, tier })).toBeNull();
  });
});

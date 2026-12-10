import { describe, expect, it } from "vitest";
import {
  GOAL_ANIMATIONS,
  GOAL_ANIMATION_LIST,
  GOAL_OUTCOMES,
  GOAL_OUTCOME_BASE_POINTS,
  GOAL_TIERS,
  GOAL_TIER_BASE_POINTS,
  MATCH_CONFIG,
  getAnimationsForOutcome,
  getMaxBaseMatchScore,
  type GoalOutcome,
  type GoalTier,
} from "@/contracts/game";

describe("game domain contracts", () => {
  it("enforces exact base points per goal tier and 0 for miss", () => {
    expect(GOAL_TIER_BASE_POINTS).toEqual({
      tap_in: 10,
      inside_box: 25,
      outside_box: 50,
      screamer: 75,
      half_field: 100,
    });

    expect(GOAL_OUTCOME_BASE_POINTS.miss).toBe(0);
    for (const tier of GOAL_TIERS) {
      expect(GOAL_OUTCOME_BASE_POINTS[tier]).toBe(GOAL_TIER_BASE_POINTS[tier]);
    }
  });

  it("preserves the 7-prompt match timing and 700-point max base score invariant", () => {
    expect(MATCH_CONFIG.promptsPerMatch).toBe(7);
    expect(MATCH_CONFIG.previewDurationMs).toBe(3000);
    expect(MATCH_CONFIG.answerDurationMs).toBe(25000);
    expect(MATCH_CONFIG.serverLatencyToleranceMs).toBe(1500);
    expect(MATCH_CONFIG.maxBasePointsPerPrompt).toBe(100);
    expect(MATCH_CONFIG.maxBaseMatchScore).toBe(700);

    const highestTierPoints = Math.max(...Object.values(GOAL_TIER_BASE_POINTS));
    expect(highestTierPoints * MATCH_CONFIG.promptsPerMatch).toBe(700);
    expect(getMaxBaseMatchScore()).toBe(700);
  });

  it("defines exactly 15 goal animations and 3 miss animations (18 total)", () => {
    expect(GOAL_ANIMATION_LIST).toHaveLength(18);
    expect(Object.keys(GOAL_ANIMATIONS)).toHaveLength(18);

    const goalAnimations = GOAL_ANIMATION_LIST.filter((anim) => anim.isGoal);
    const missAnimations = GOAL_ANIMATION_LIST.filter((anim) => !anim.isGoal);

    expect(goalAnimations).toHaveLength(15);
    expect(missAnimations).toHaveLength(3);

    const uniqueIds = new Set(GOAL_ANIMATION_LIST.map((anim) => anim.id));
    expect(uniqueIds.size).toBe(18);
  });

  it("maps exactly 3 variants (1, 2, 3) to every goal tier and miss outcome", () => {
    const expectedOutcomes: readonly GoalOutcome[] = [
      "tap_in",
      "inside_box",
      "outside_box",
      "screamer",
      "half_field",
      "miss",
    ];
    expect(GOAL_OUTCOMES).toEqual(expectedOutcomes);

    for (const outcome of expectedOutcomes) {
      const variants = getAnimationsForOutcome(outcome);
      expect(variants).toHaveLength(3);
      expect(variants.map((v) => v.variant).sort()).toEqual([1, 2, 3]);
      for (const animation of variants) {
        expect(animation.outcome).toBe(outcome);
        expect(animation.isGoal).toBe(outcome !== "miss");
        expect(animation.label.length).toBeGreaterThan(0);
        expect(animation.bannerTitle.length).toBeGreaterThan(0);
        expect(animation.description.length).toBeGreaterThan(0);
        expect(GOAL_ANIMATIONS[animation.id]).toEqual(animation);
      }
    }
  });

  it("orders goal tiers strictly from lowest to highest base points", () => {
    const orderedPoints = GOAL_TIERS.map(
      (tier: GoalTier) => GOAL_TIER_BASE_POINTS[tier]
    );
    expect(orderedPoints).toEqual([10, 25, 50, 75, 100]);
  });
});

import { describe, expect, it } from "vitest";
import {
  GOAL_ANIMATIONS,
  GOAL_OUTCOMES,
  type GoalOutcome,
} from "@/contracts/game";
import {
  createAnimationSelectorState,
  selectNextGoalAnimation,
} from "@/engine/match/animationSelector";

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

describe("selectNextGoalAnimation", () => {
  it("produces valid GoalAnimationIds for all 6 outcomes and never repeats variants consecutively", () => {
    for (const outcome of GOAL_OUTCOMES) {
      const rng = createSeededRng(42);
      let selectorState = createAnimationSelectorState();
      let previousId: string | null = null;
      let previousVariant: number | null = null;
      const seenVariants = new Set<number>();

      for (let i = 0; i < 30; i += 1) {
        const { animation, nextState } = selectNextGoalAnimation(
          selectorState,
          outcome,
          rng
        );

        expect(GOAL_ANIMATIONS[animation.id]).toEqual(animation);
        expect(animation.outcome).toBe(outcome);
        expect([1, 2, 3]).toContain(animation.variant);

        if (previousId !== null) {
          expect(animation.id).not.toBe(previousId);
          expect(animation.variant).not.toBe(previousVariant);
        }

        seenVariants.add(animation.variant);
        previousId = animation.id;
        previousVariant = animation.variant;
        selectorState = nextState;
      }

      // All 3 variants should be reachable across repeated draws
      expect(seenVariants).toEqual(new Set([1, 2, 3]));
    }
  });

  it("never repeats consecutively even when RNG always returns a constant value", () => {
    const constantZeroRng = () => 0;
    const constantHighRng = () => 0.999999;

    for (const rng of [constantZeroRng, constantHighRng]) {
      let state = createAnimationSelectorState();
      let lastVariant: number | null = null;
      let lastId: string | null = null;

      for (let i = 0; i < 15; i += 1) {
        const { animation, nextState } = selectNextGoalAnimation(
          state,
          "screamer",
          rng
        );
        expect(animation.variant).not.toBe(lastVariant);
        expect(animation.id).not.toBe(lastId);
        lastVariant = animation.variant;
        lastId = animation.id;
        state = nextState;
      }
    }
  });

  it("avoids consecutive variant repetition across mixed outcomes in a 7-prompt match", () => {
    const sequence: readonly GoalOutcome[] = [
      "tap_in",
      "inside_box",
      "tap_in",
      "miss",
      "outside_box",
      "screamer",
      "half_field",
    ];
    let state = createAnimationSelectorState();
    let prevVariant: number | null = null;
    const lastIdByOutcome = new Map<GoalOutcome, string>();
    const rng = createSeededRng(2026);

    for (const outcome of sequence) {
      const { animation, nextState } = selectNextGoalAnimation(
        state,
        outcome,
        rng
      );
      expect(animation.outcome).toBe(outcome);
      if (prevVariant !== null) {
        expect(animation.variant).not.toBe(prevVariant);
      }
      const prevOutcomeId = lastIdByOutcome.get(outcome);
      if (prevOutcomeId !== undefined) {
        expect(animation.id).not.toBe(prevOutcomeId);
      }
      prevVariant = animation.variant;
      lastIdByOutcome.set(outcome, animation.id);
      state = nextState;
    }
  });

  it("clamps out-of-range or NaN RNG outputs safely without throwing", () => {
    const weirdRngs = [() => -5, () => 1, () => 42, () => Number.NaN];
    let state = createAnimationSelectorState();

    for (const rng of weirdRngs) {
      const { animation, nextState } = selectNextGoalAnimation(
        state,
        "half_field",
        rng
      );
      expect(animation.outcome).toBe("half_field");
      expect(GOAL_ANIMATIONS[animation.id]).toEqual(animation);
      state = nextState;
    }
  });
});

import {
  getAnimationsForOutcome,
  type GoalAnimationId,
  type GoalAnimationMetadata,
  type GoalAnimationVariant,
  type GoalOutcome,
} from "@/contracts/game";

export interface AnimationSelectorState {
  readonly lastVariant: GoalAnimationVariant | null;
  readonly lastAnimationByOutcome: Readonly<
    Partial<Record<GoalOutcome, GoalAnimationId>>
  >;
}

export interface AnimationSelectionResult {
  readonly animation: GoalAnimationMetadata;
  readonly nextState: AnimationSelectorState;
}

export function createAnimationSelectorState(): AnimationSelectorState {
  return {
    lastVariant: null,
    lastAnimationByOutcome: {},
  };
}

function normalizeRngRoll(rng: () => number): number {
  const raw = rng();
  if (!Number.isFinite(raw)) {
    return 0;
  }
  if (raw <= 0) {
    return 0;
  }
  if (raw >= 1) {
    return 0.999999999999;
  }
  return raw;
}

/**
 * Picks one of the 3 animation variants (1 | 2 | 3) for a GoalOutcome without
 * repeating the same variant consecutively within a match (PRD §4.2) and
 * without repeating the immediately previous animation for that outcome.
 */
export function selectNextGoalAnimation(
  state: AnimationSelectorState,
  outcome: GoalOutcome,
  rng: () => number = Math.random
): AnimationSelectionResult {
  const allForOutcome = getAnimationsForOutcome(outcome);
  if (allForOutcome.length === 0) {
    throw new Error(`No goal animations registered for outcome: ${outcome}`);
  }

  const lastForOutcome = state.lastAnimationByOutcome[outcome];

  // Primary pool: exclude both the previous overall variant and previous animation for this outcome.
  // Because every outcome has 3 distinct variants (1, 2, 3), at least 1 candidate always remains.
  let eligible = allForOutcome.filter(
    (anim) => anim.variant !== state.lastVariant && anim.id !== lastForOutcome
  );

  // Defensive fallback in case a custom catalog has fewer than 3 variants
  if (eligible.length === 0) {
    eligible = allForOutcome.filter((anim) => anim.id !== lastForOutcome);
  }
  if (eligible.length === 0) {
    eligible = [...allForOutcome];
  }

  const roll = normalizeRngRoll(rng);
  const index = Math.min(
    eligible.length - 1,
    Math.floor(roll * eligible.length)
  );
  const chosen = eligible[index] ?? allForOutcome[0]!;

  return {
    animation: chosen,
    nextState: {
      lastVariant: chosen.variant,
      lastAnimationByOutcome: {
        ...state.lastAnimationByOutcome,
        [outcome]: chosen.id,
      },
    },
  };
}

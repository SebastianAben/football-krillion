"use client";

import type { GoalOutcome } from "@/contracts/game";
import { GOAL_OUTCOME_TOKENS } from "@/ui/tokens";

export interface GoalPipsProps {
  readonly outcome: GoalOutcome;
  readonly size?: "sm" | "md";
}

const PIP_INDICES = [1, 2, 3, 4, 5] as const;

export function GoalPips({ outcome, size = "sm" }: GoalPipsProps) {
  const token = GOAL_OUTCOME_TOKENS[outcome];
  const dimClass = size === "md" ? "h-2 w-2" : "h-1.5 w-1.5";
  const gapClass = size === "md" ? "gap-1.5" : "gap-1";

  return (
    <span
      className={`inline-flex items-center ${gapClass}`}
      aria-hidden="true"
      data-testid="goal-pips"
      data-pips={token.pips}
    >
      {PIP_INDICES.map((pip) => {
        const filled = pip <= token.pips;
        return (
          <span
            key={pip}
            className={`inline-block shrink-0 ${dimClass}`}
            style={{
              backgroundColor: filled ? token.colorVar : "transparent",
              border: filled
                ? `1px solid ${token.colorVar}`
                : "1px solid var(--fk-border-strong)",
            }}
          />
        );
      })}
    </span>
  );
}

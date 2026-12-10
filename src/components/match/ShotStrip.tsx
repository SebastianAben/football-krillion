"use client";

import type { AnswerEvaluationResult } from "@/contracts/trivia";
import { HeatColumn } from "./HeatColumn";
import type { ShotEntry } from "./useMatchFlow";

export interface ShotStripProps {
  readonly results: readonly AnswerEvaluationResult[];
  readonly expandedIndex: number;
  readonly onSelect: (index: number) => void;
}

function toShotEntry(result: AnswerEvaluationResult): ShotEntry {
  if (result.outcome === "miss") {
    return { status: "miss" };
  }
  return {
    status: "goal",
    tier: result.outcome,
    points: result.basePoints,
  };
}

export function ShotStrip({
  results,
  expandedIndex,
  onSelect,
}: ShotStripProps) {
  return (
    <div
      role="group"
      aria-label="Match shot summary"
      className="grid grid-cols-7 gap-1"
    >
      {results.map((result, idx) => {
        const isSelected = expandedIndex === idx;
        return (
          <button
            key={result.promptId}
            type="button"
            aria-controls={`shot-row-${idx}`}
            aria-pressed={isSelected}
            onClick={() => onSelect(idx)}
            className={`tactile-press flex h-16 flex-col items-center justify-between rounded-control border py-1.5 ${
              isSelected
                ? "border-gold bg-overlay"
                : "border-line bg-raised hover:bg-overlay"
            }`}
          >
            <span className="tabular text-xs font-medium text-fg-muted">
              {idx + 1}
            </span>
            <HeatColumn entry={toShotEntry(result)} size="strip" />
            <span className="tabular text-xs font-semibold text-fg">
              {result.basePoints}
            </span>
          </button>
        );
      })}
    </div>
  );
}

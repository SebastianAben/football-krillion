"use client";

import { ChevronDown, Flag } from "lucide-react";
import { GOAL_ANIMATIONS, type GameMode } from "@/contracts/game";
import type { PostMatchRareExample } from "@/contracts/repositories";
import type {
  AnswerEvaluationResult,
  TriviaPromptPublic,
} from "@/contracts/trivia";
import {
  GOAL_OUTCOME_TOKENS,
  GOAL_TIER_TOKENS,
  tintedChipBackground,
} from "@/ui/tokens";
import { resolveBannerTitle } from "./bannerFit";
import { GoalPips } from "./GoalPips";
import { MATCH_UI_TIMING } from "./timing";

export interface ShotListProps {
  readonly mode: GameMode;
  readonly results: readonly AnswerEvaluationResult[];
  readonly prompts: readonly TriviaPromptPublic[];
  readonly rawInputs: readonly string[];
  readonly expandedIndex: number;
  readonly bestShotIndex: number;
  readonly skinBonusActive: boolean;
  readonly reducedMotion: boolean;
  readonly rareExamples?: Readonly<Record<string, PostMatchRareExample>>;
  readonly onSelect: (index: number) => void;
  readonly onReport: (index: number) => void;
}

function formatPickRate(pickPct: number): string {
  if (pickPct > 0 && pickPct < 0.1) {
    return "Picked by under 0.1% of players";
  }
  return `Picked by ${pickPct.toFixed(1)}% of players`;
}

export function ShotList({
  mode,
  results,
  prompts,
  rawInputs,
  expandedIndex,
  bestShotIndex,
  skinBonusActive,
  reducedMotion,
  rareExamples,
  onSelect,
  onReport,
}: ShotListProps) {
  // Anti-spoiler invariant (PO decision O5): strictly hidden in Daily Challenge.
  const canShowRareExamples = mode !== "daily";

  return (
    <div className="flex flex-col gap-1.5" data-testid="shot-list">
      {results.map((result, idx) => {
        const prompt = prompts[idx];
        const isExpanded = expandedIndex === idx;
        const isBestShot = idx === bestShotIndex && result.isCorrect;
        const outcomeToken = GOAL_OUTCOME_TOKENS[result.outcome];
        const animMeta = GOAL_ANIMATIONS[result.animationId];
        const chipTitle = resolveBannerTitle(
          result.outcome,
          result.animationId
        ).replace(/!$/, "");

        const rawTyped = rawInputs[idx] ?? "";
        const displayAnswer = result.isCorrect
          ? result.matchedCanonicalName ?? rawTyped
          : result.timedOut
            ? "Time's up"
            : rawTyped || "—";

        const staggerDelay = reducedMotion
          ? 0
          : (MATCH_UI_TIMING.summaryRowDelaysMs[idx] ?? 165);

        const rawRareExample =
          canShowRareExamples && prompt
            ? rareExamples?.[prompt.id] ?? null
            : null;
        const rareExample =
          rawRareExample &&
          result.matchedCanonicalName &&
          rawRareExample.canonicalName.trim().toLowerCase() ===
            result.matchedCanonicalName.trim().toLowerCase()
            ? null
            : rawRareExample;
        const rareTierToken = rareExample
          ? GOAL_TIER_TOKENS[rareExample.tier]
          : null;

        const upgradedFromLabel =
          skinBonusActive && result.upgradedFromTier
            ? GOAL_TIER_TOKENS[result.upgradedFromTier].label.replace(/!$/, "")
            : null;

        return (
          <div
            key={result.promptId}
            id={`shot-row-${idx}`}
            className="rounded-control border border-line bg-raised"
            style={{
              transitionDelay: `${staggerDelay}ms`,
            }}
          >
            <button
              type="button"
              aria-expanded={isExpanded}
              aria-controls={`shot-row-body-${idx}`}
              onClick={() => onSelect(idx)}
              className="flex min-h-14 w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-overlay"
            >
              <div className="flex min-w-0 items-center gap-2">
                <span className="tabular w-4 shrink-0 text-xs font-semibold text-fg-muted">
                  {idx + 1}
                </span>
                <GoalPips outcome={result.outcome} size="sm" />
                <span
                  className="notch-chip hidden shrink-0 border px-1.5 py-0.5 font-display text-display-1 uppercase sm:inline-flex"
                  style={
                    result.outcome === "miss"
                      ? {
                          color: "var(--fk-text-muted)",
                          borderColor: "var(--fk-border-strong)",
                          backgroundColor: "var(--fk-bg-surface)",
                        }
                      : {
                          color: outcomeToken.colorVar,
                          borderColor: outcomeToken.colorVar,
                          backgroundColor: tintedChipBackground(
                            outcomeToken.colorVar
                          ),
                        }
                  }
                >
                  {chipTitle}
                </span>
                <span className="truncate text-sm font-semibold text-fg">
                  {displayAnswer}
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <span className="tabular text-sm font-bold text-fg">
                  +{result.basePoints}
                </span>
                {skinBonusActive && result.skinBonusPoints > 0 ? (
                  <span
                    data-testid={`shot-row-bonus-${idx}`}
                    className="tabular text-xs font-semibold text-emerald"
                  >
                    +{result.skinBonusPoints}
                  </span>
                ) : null}
                <ChevronDown
                  className={`h-4 w-4 text-fg-muted transition-transform duration-[160ms] ${
                    isExpanded ? "rotate-180" : ""
                  }`}
                  aria-hidden="true"
                />
              </div>
            </button>

            {isExpanded ? (
              <div
                id={`shot-row-body-${idx}`}
                className="space-y-2 border-t border-line px-3 py-2.5 text-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span
                    className="notch-chip inline-flex border px-1.5 py-0.5 font-display text-display-1 uppercase sm:hidden"
                    style={
                      result.outcome === "miss"
                        ? {
                            color: "var(--fk-text-muted)",
                            borderColor: "var(--fk-border-strong)",
                            backgroundColor: "var(--fk-bg-surface)",
                          }
                        : {
                            color: outcomeToken.colorVar,
                            borderColor: outcomeToken.colorVar,
                            backgroundColor: tintedChipBackground(
                              outcomeToken.colorVar
                            ),
                          }
                    }
                  >
                    {chipTitle}
                  </span>
                  {isBestShot ? (
                    <span
                      className="notch-chip border px-2 py-0.5 text-xs font-semibold"
                      style={{
                        color: "var(--fk-gold)",
                        borderColor: "var(--fk-gold)",
                        backgroundColor: tintedChipBackground("var(--fk-gold)"),
                      }}
                    >
                      Best shot
                    </span>
                  ) : null}
                </div>

                {prompt ? (
                  <p className="font-medium text-fg">{prompt.promptText}</p>
                ) : null}

                {prompt?.eraConstraint ? (
                  <p className="text-xs text-fg-secondary">
                    Era · {prompt.eraConstraint}
                  </p>
                ) : null}

                <div className="space-y-0.5 text-xs text-fg-secondary">
                  <p>
                    Your answer:{" "}
                    <span className="font-semibold text-fg">
                      {result.timedOut
                        ? "No answer — time's up"
                        : rawTyped || displayAnswer}
                    </span>
                  </p>
                  {result.isCorrect &&
                  result.matchedCanonicalName &&
                  rawTyped.trim().length > 0 &&
                  rawTyped.trim().toLowerCase() !==
                    result.matchedCanonicalName.toLowerCase() ? (
                    <p>
                      Matched:{" "}
                      <span className="font-semibold text-fg">
                        {result.matchedCanonicalName}
                      </span>
                    </p>
                  ) : null}
                  <p>Animation: {animMeta.label}</p>
                  {result.communityPickPercentage !== null ? (
                    <p>{formatPickRate(result.communityPickPercentage)}</p>
                  ) : null}
                </div>

                {upgradedFromLabel ? (
                  <div>
                    <span
                      className="notch-chip inline-flex border px-2 py-0.5 text-xs font-semibold"
                      style={{
                        color: "var(--fk-rarity-ur)",
                        borderColor: "var(--fk-rarity-ur)",
                        backgroundColor: tintedChipBackground(
                          "var(--fk-rarity-ur)"
                        ),
                      }}
                    >
                      ✦ Upgraded from {upgradedFromLabel}
                    </span>
                  </div>
                ) : null}

                {/* Post-match rare example answer: Casual & Ranked ONLY, strictly hidden in Daily (PO decision O5) */}
                {canShowRareExamples && rareExample && rareTierToken ? (
                  <div
                    data-testid={`rare-example-answer-${idx}`}
                    className="flex flex-wrap items-center gap-1.5 rounded-control border border-line bg-surface px-2.5 py-1.5 text-xs"
                  >
                    <span className="font-semibold text-fg-secondary">
                      Rare answer:
                    </span>
                    <span className="font-semibold text-fg">
                      {rareExample.canonicalName}
                    </span>
                    <span
                      className="notch-chip border px-1.5 py-0 font-display text-display-1 uppercase"
                      style={{
                        color: rareTierToken.colorVar,
                        borderColor: rareTierToken.colorVar,
                        backgroundColor: tintedChipBackground(
                          rareTierToken.colorVar
                        ),
                      }}
                    >
                      {rareTierToken.label.replace(/!$/, "")}
                    </span>
                  </div>
                ) : null}

                {!result.isCorrect ? (
                  <button
                    type="button"
                    onClick={() => onReport(idx)}
                    className="inline-flex h-11 items-center gap-1.5 text-xs font-semibold text-fg-secondary underline underline-offset-2 hover:text-fg"
                  >
                    <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Report missing answer</span>
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

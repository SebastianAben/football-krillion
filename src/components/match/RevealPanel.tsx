"use client";

import { Check, X } from "lucide-react";
import { useEffect, useState, type Ref } from "react";
import { GOAL_ANIMATIONS } from "@/contracts/game";
import type { AnswerEvaluationResult } from "@/contracts/trivia";
import {
  GOAL_OUTCOME_TOKENS,
  GOAL_TIER_TOKENS,
  tintedChipBackground,
} from "@/ui/tokens";
import { resolveBannerTitle } from "./bannerFit";
import { GoalPips } from "./GoalPips";
import { MATCH_UI_TIMING } from "./timing";

export interface RevealHoldSpec {
  readonly startedAtPerfMs: number | null;
  readonly durationMs: number;
  readonly remainingMs: number;
  readonly paused: boolean;
}

export interface RevealPanelProps {
  readonly result: AnswerEvaluationResult;
  readonly rawInput: string;
  readonly skinBonusActive: boolean;
  readonly isLastPrompt: boolean;
  readonly reducedMotion: boolean;
  readonly hold: RevealHoldSpec | null;
  readonly onNext: () => void;
  readonly nextRef: Ref<HTMLButtonElement>;
}

function formatPickRateText(pickPct: number): string {
  if (pickPct > 0 && pickPct < 0.1) {
    return "Picked by under 0.1% of players";
  }
  return `Picked by ${pickPct.toFixed(1)}% of players`;
}

export function RevealPanel({
  result,
  rawInput,
  skinBonusActive,
  isLastPrompt,
  reducedMotion,
  hold,
  onNext,
  nextRef,
}: RevealPanelProps) {
  const outcomeToken = GOAL_OUTCOME_TOKENS[result.outcome];
  const animMeta = GOAL_ANIMATIONS[result.animationId];
  const chipLabel = resolveBannerTitle(result.outcome, result.animationId).replace(
    /!$/,
    ""
  );

  // Count up base points over 400ms (instant on reducedMotion or 0 pts)
  const [displayedPoints, setDisplayedPoints] = useState<number>(() =>
    reducedMotion || result.basePoints === 0 ? result.basePoints : 0
  );
  const [bonusVisible, setBonusVisible] = useState<boolean>(
    () => reducedMotion || result.basePoints === 0
  );

  useEffect(() => {
    if (reducedMotion || result.basePoints === 0) {
      const immediate = window.setTimeout(() => {
        setDisplayedPoints(result.basePoints);
        setBonusVisible(true);
      }, 0);
      return () => window.clearTimeout(immediate);
    }

    const start = performance.now();
    const duration = MATCH_UI_TIMING.pointsCountUpMs;
    const target = result.basePoints;
    let rafId = 0;

    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayedPoints(Math.round(target * eased));
      if (t < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        setDisplayedPoints(target);
        setBonusVisible(true);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [result.basePoints, result.promptId, result.promptIndex, reducedMotion]);

  // Hold progress underline inside Next prompt button
  const [holdAnimRunning, setHoldAnimRunning] = useState(false);

  useEffect(() => {
    if (!hold || hold.paused) {
      const stop = window.setTimeout(() => setHoldAnimRunning(false), 0);
      return () => window.clearTimeout(stop);
    }
    const raf1 = window.requestAnimationFrame(() => {
      setHoldAnimRunning(false);
      window.requestAnimationFrame(() => {
        setHoldAnimRunning(true);
      });
    });
    return () => window.cancelAnimationFrame(raf1);
  }, [hold]);

  const holdStartScale =
    hold && hold.durationMs > 0
      ? Math.min(1, Math.max(0, 1 - hold.remainingMs / hold.durationMs))
      : 0;

  const upgradedFromLabel = result.upgradedFromTier
    ? GOAL_TIER_TOKENS[result.upgradedFromTier].label.replace(/!$/, "")
    : null;

  return (
    <div
      data-testid="reveal-panel"
      className="motion-move notch-panel flex flex-col gap-2.5 border border-line bg-surface p-3"
    >
      {/* Row 1: Answer verdict */}
      <div className="flex items-center gap-2 text-base font-semibold">
        {result.isCorrect ? (
          <>
            <Check className="h-4 w-4 shrink-0 text-emerald" aria-hidden="true" />
            <span className="truncate text-fg">
              {result.matchedCanonicalName}
            </span>
          </>
        ) : result.timedOut ? (
          <>
            <X className="h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
            <span className="text-fg-secondary">No answer — time&apos;s up</span>
          </>
        ) : (
          <>
            <X className="h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
            <span className="truncate text-fg-secondary">
              &ldquo;{rawInput || result.normalizedInput}&rdquo; — not on the list
            </span>
          </>
        )}
      </div>

      {/* Row 2: Pips + Tier chip + Animation label */}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <GoalPips outcome={result.outcome} size="sm" />
        <span
          className="notch-chip inline-flex border px-1.5 py-0.5 font-display text-display-1 uppercase"
          style={
            result.outcome === "miss"
              ? {
                  color: "var(--fk-text-muted)",
                  borderColor: "var(--fk-border-strong)",
                  backgroundColor: "var(--fk-bg-raised)",
                }
              : {
                  color: outcomeToken.colorVar,
                  borderColor: outcomeToken.colorVar,
                  backgroundColor: tintedChipBackground(outcomeToken.colorVar),
                }
          }
        >
          {chipLabel}
        </span>
        <span className="text-fg-muted" aria-hidden="true">
          ·
        </span>
        <span className="text-fg-secondary">{animMeta.label}</span>
      </div>

      {/* Optional UR Rarity Upgrade chip (Casual only) */}
      {skinBonusActive && upgradedFromLabel ? (
        <div className="flex">
          <span
            data-testid="rarity-upgrade-chip"
            className="notch-chip inline-flex items-center gap-1 border px-2 py-0.5 text-xs font-semibold"
            style={{
              color: "var(--fk-rarity-ur)",
              borderColor: "var(--fk-rarity-ur)",
              backgroundColor: tintedChipBackground("var(--fk-rarity-ur)"),
            }}
          >
            ✦ Upgraded from {upgradedFromLabel}
          </span>
        </div>
      ) : null}

      {/* Row 3: Base points + separate Casual-only skin bonus pill */}
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="tabular font-display text-display-2 text-fg">
          +{displayedPoints} pts
        </span>
        {skinBonusActive && result.skinBonusPoints > 0 ? (
          <span
            data-testid="reveal-skin-bonus-pill"
            className={`notch-chip tabular border px-2 py-0.5 text-xs font-semibold transition-opacity duration-[160ms] ${
              bonusVisible ? "opacity-100" : "opacity-0"
            }`}
            style={{
              color: "var(--fk-emerald)",
              borderColor: "var(--fk-emerald)",
              backgroundColor: tintedChipBackground("var(--fk-emerald)"),
            }}
          >
            +{result.skinBonusPoints} skin bonus
          </span>
        ) : null}
      </div>

      {/* Row 4: Community pick rate (STRICTLY omitted when null) */}
      {result.communityPickPercentage !== null ? (
        <p
          data-testid="reveal-pick-rate"
          className="text-sm font-medium text-fg-secondary"
        >
          {formatPickRateText(result.communityPickPercentage)}
        </p>
      ) : null}

      {/* Row 5: Next prompt / Full time CTA with linear hold underline */}
      <button
        ref={nextRef}
        type="button"
        onClick={onNext}
        data-testid="next-prompt-button"
        className="btn btn-primary h-[52px] w-full lg:h-12"
      >
        <span className="btn-face relative overflow-hidden px-4 text-base">
          <span>{isLastPrompt ? "Full time" : "Next prompt"}</span>
          {hold ? (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-0 bottom-0 left-0 h-[2px] origin-left"
              style={{
                backgroundColor: "var(--fk-gold-ink)",
                transform: `scaleX(${
                  hold.paused
                    ? holdStartScale
                    : holdAnimRunning
                      ? 1
                      : holdStartScale
                })`,
                transition:
                  !hold.paused && holdAnimRunning
                    ? `transform ${hold.remainingMs}ms linear`
                    : "none",
              }}
            />
          ) : null}
        </span>
      </button>
    </div>
  );
}

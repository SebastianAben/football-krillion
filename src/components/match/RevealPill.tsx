"use client";

import { useEffect, useState, type Ref } from "react";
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

export interface RevealPillProps {
  readonly result: AnswerEvaluationResult;
  readonly rawInput: string;
  readonly skinBonusActive: boolean;
  readonly isLastPrompt: boolean;
  readonly reducedMotion: boolean;
  readonly hold: RevealHoldSpec | null;
  readonly onNext: () => void;
  readonly visible?: boolean;
  readonly menuOpen?: boolean;
  readonly nextRef: Ref<HTMLButtonElement>;
}

function formatPickRateText(pickPct: number): string {
  if (pickPct > 0 && pickPct < 0.1) {
    return "Picked by under 0.1% of players";
  }
  return `Picked by ${pickPct.toFixed(1)}% of players`;
}

export function RevealPill({
  result,
  rawInput,
  skinBonusActive,
  isLastPrompt,
  reducedMotion,
  hold,
  onNext,
  nextRef,
  visible = true,
  menuOpen = false,
}: RevealPillProps) {
  const outcomeToken = GOAL_OUTCOME_TOKENS[result.outcome];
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

    const start = performance.now() + 120;
    const duration = MATCH_UI_TIMING.pointsCountUpMs;
    const target = result.basePoints;
    let rafId = 0;

    const step = (now: number) => {
      const t = Math.max(0, Math.min(1, (now - start) / duration));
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

  // Keep the hold progress in sync when a pause splits the reading interval.
  const [animatingSince, setAnimatingSince] = useState<number | null>(null);
  const { startedAtPerfMs, durationMs, remainingMs, paused } = hold ?? {};

  const holdAnimRunning = !paused && startedAtPerfMs != null && animatingSince === startedAtPerfMs;

  useEffect(() => {
    if (startedAtPerfMs == null || paused) return;
    let raf2: number | undefined;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setAnimatingSince(startedAtPerfMs);
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2 !== undefined) window.cancelAnimationFrame(raf2);
    };
  }, [startedAtPerfMs, durationMs, remainingMs, paused]);

  const holdStartScale =
    hold && hold.durationMs > 0
      ? Math.min(1, Math.max(0, 1 - hold.remainingMs / hold.durationMs))
      : 0;

  const upgradedFromLabel = result.upgradedFromTier
    ? GOAL_TIER_TOKENS[result.upgradedFromTier].label.replace(/!$/, "")
    : null;

  const pickRate = result.communityPickPercentage === null
    ? null
    : formatPickRateText(result.communityPickPercentage);
  const answer = result.isCorrect
    ? result.matchedCanonicalName
    : result.timedOut
      ? "Time’s up"
      : `“${rawInput || result.normalizedInput}” — not on the list`;
  const upgrade = skinBonusActive && upgradedFromLabel
    ? `✦ Upgraded from ${upgradedFromLabel}`
    : null;
  const detail = [answer, pickRate].filter(Boolean).join(" · ");
  const borderColor = result.outcome === "miss"
    ? "var(--fk-border-strong)"
    : outcomeToken.colorVar;

  return (
    <div
      data-testid="reveal-pill"
      data-state={visible ? "open" : "collapsed"}
      inert={!visible || menuOpen}
      aria-hidden={!visible || menuOpen ? true : undefined}
      className="reveal-pill"
    >
      <div className="reveal-pill__motion">
        <div className="reveal-pill__surface notch-panel" role="group" aria-label="Shot result" style={{ borderColor }}>
          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-1.5 md:gap-2">
              <span className="hidden shrink-0 min-[412px]:inline"><GoalPips outcome={result.outcome} size="sm" /></span>
              <span
                title={chipLabel}
                className="notch-chip min-w-0 truncate border px-1.5 font-display text-display-1 uppercase"
                style={{
                  color: outcomeToken.colorVar,
                  borderColor,
                  backgroundColor: tintedChipBackground(outcomeToken.colorVar),
                }}
              >
                {chipLabel}
              </span>
              <span className="tabular shrink-0 font-display text-display-1 text-fg" aria-label={`${result.basePoints} points`}>
                +{displayedPoints}
              </span>
              {skinBonusActive && result.skinBonusPoints > 0 ? (
                <span
                  data-testid="reveal-skin-bonus-pill"
                  aria-label={`Skin bonus ${result.skinBonusPoints}`}
                  className={`notch-chip tabular hidden shrink-0 border border-emerald px-1.5 text-xs font-semibold text-emerald transition-opacity min-[412px]:inline-flex duration-[160ms] ${
                    bonusVisible ? "opacity-100" : "opacity-0"
                  }`}
                  style={{ backgroundColor: tintedChipBackground("var(--fk-emerald)") }}
                >
                  +{result.skinBonusPoints}<span className="hidden min-[500px]:inline"> skin bonus</span>
                </span>
              ) : null}
              {upgrade ? (
                <span data-testid="rarity-upgrade-chip" title={upgrade} className="hidden truncate text-xs font-semibold md:inline" style={{ color: "var(--fk-rarity-ur)" }}>
                  {upgrade}
                </span>
              ) : null}
            </div>
            <p className="truncate text-xs font-medium text-fg-secondary md:text-sm" title={upgrade ? `${upgrade} · ${detail}` : detail}>
              {skinBonusActive && result.skinBonusPoints > 0 ? (
                <span className="text-emerald min-[412px]:hidden">+{result.skinBonusPoints} skin bonus · </span>
              ) : null}
              {upgrade ? <span className="md:hidden">{upgrade} · </span> : null}
              {answer}
              {pickRate ? <> · <span data-testid="reveal-pick-rate">{pickRate}</span></> : null}
            </p>
          </div>

          <button
            ref={nextRef}
            type="button"
            onClick={onNext}
            data-testid="next-prompt-button"
            aria-label={isLastPrompt ? "Full time" : "Next prompt"}
            className="btn btn-primary h-11 min-w-20 min-[412px]:min-w-28 md:h-12 md:min-w-40"
          >
            <span className="btn-face px-2 text-sm md:px-4 md:text-base">
              {isLastPrompt ? "Full time" : <>Next<span className="hidden min-[412px]:inline">&nbsp;prompt</span></>}
              <span aria-hidden="true" className="reveal-pill__enter-key">⏎</span>
            </span>
          </button>

          <span
            aria-hidden="true"
            data-testid="reveal-hold-bar"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] origin-left bg-gold"
            style={{
              transform: `scaleX(${hold && !hold.paused && holdAnimRunning ? 1 : holdStartScale})`,
              transition: hold && !hold.paused && holdAnimRunning
                ? `transform ${hold.remainingMs}ms linear`
                : "none",
            }}
          />
        </div>
      </div>
    </div>
  );
}

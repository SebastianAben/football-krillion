"use client";

import { Flag, Share2 } from "lucide-react";
import { useEffect, useMemo, useState, type Ref } from "react";
import type { PostMatchRareExample } from "@/contracts/repositories";
import type { MatchSummary, TriviaPromptPublic } from "@/contracts/trivia";
import { KrillIcon } from "@/components/shell/KrillIcon";
import { tintedChipBackground } from "@/ui/tokens";
import { MODE_DISPLAY_META } from "./ModeCard";
import { ShotList } from "./ShotList";
import { ShotStrip } from "./ShotStrip";
import { MATCH_UI_TIMING } from "./timing";

export interface FullTimeCardProps {
  readonly summary: MatchSummary;
  readonly prompts: readonly TriviaPromptPublic[];
  readonly rawInputs: readonly string[];
  readonly reducedMotion: boolean;
  readonly rareExamples?: Readonly<Record<string, PostMatchRareExample>>;
  readonly onShare: () => void;
  readonly onPlayAgain: () => void;
  readonly onSwitchMode: () => void;
  readonly onReport: (promptIndex: number | null) => void;
  readonly headingRef: Ref<HTMLHeadingElement>;
}

function findBestShotIndex(summary: MatchSummary): number {
  let bestIdx = 0;
  let bestPts = -1;
  for (let i = 0; i < summary.results.length; i += 1) {
    const r = summary.results[i]!;
    if (r.basePoints > bestPts) {
      bestPts = r.basePoints;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export function FullTimeCard({
  summary,
  prompts,
  rawInputs,
  reducedMotion,
  rareExamples,
  onShare,
  onPlayAgain,
  onSwitchMode,
  onReport,
  headingRef,
}: FullTimeCardProps) {
  const modeMeta = MODE_DISPLAY_META[summary.mode];
  const bestShotIndex = useMemo(() => findBestShotIndex(summary), [summary]);
  const [expandedIndex, setExpandedIndex] = useState<number>(bestShotIndex);
  const [displayedTotal, setDisplayedTotal] = useState<number>(() =>
    reducedMotion ? summary.totalScore : 0
  );

  useEffect(() => {
    const sync = window.setTimeout(() => setExpandedIndex(bestShotIndex), 0);
    return () => window.clearTimeout(sync);
  }, [bestShotIndex, summary.matchId]);

  // 600ms total count-up (instant on reducedMotion)
  useEffect(() => {
    if (reducedMotion || summary.totalScore === 0) {
      const immediate = window.setTimeout(
        () => setDisplayedTotal(summary.totalScore),
        0
      );
      return () => window.clearTimeout(immediate);
    }

    const start = performance.now();
    const duration = MATCH_UI_TIMING.totalCountUpMs;
    const target = summary.totalScore;
    let rafId = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayedTotal(Math.round(target * eased));
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        setDisplayedTotal(target);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [summary.totalScore, summary.matchId, reducedMotion]);

  const handleSelectShot = (index: number) => {
    setExpandedIndex((prev) => (prev === index ? -1 : index));
    const el = document.getElementById(`shot-row-${index}`);
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({
        block: "nearest",
        behavior: reducedMotion ? "auto" : "smooth",
      });
    }
  };

  const firstMissIndex = useMemo(() => {
    const idx = summary.results.findIndex((r) => !r.isCorrect);
    return idx >= 0 ? idx : null;
  }, [summary.results]);

  const isSampleBuild = prompts.some((p) => p.isSyntheticFixture);

  return (
    <div
      data-testid="full-time-card"
      className="flex flex-col gap-4"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
        <h2
          ref={headingRef}
          tabIndex={-1}
          className="font-display wordmark-shadow text-display-2 text-gold uppercase focus:outline-none"
        >
          FULL TIME
        </h2>
        <div className="flex items-center gap-1.5">
          {isSampleBuild ? (
            <span className="notch-chip border border-line-strong bg-raised px-1.5 py-0.5 text-[10px] font-semibold text-fg-secondary uppercase">
              Sample
            </span>
          ) : null}
          <span
            className="notch-chip inline-flex border px-2 py-0.5 font-display text-display-1 uppercase"
            style={{
              color: modeMeta.accentVar,
              borderColor: modeMeta.accentVar,
              backgroundColor: tintedChipBackground(modeMeta.accentVar),
            }}
          >
            {modeMeta.chip}
          </span>
        </div>
      </div>

      {/* Total Score Block */}
      <div className="space-y-1.5">
        <p className="text-sm font-medium text-fg-secondary">Total</p>
        <p
          data-testid="full-time-total"
          className="tabular font-display wordmark-shadow text-display-3 leading-none text-gold lg:text-display-4"
        >
          {displayedTotal}
        </p>

        {summary.skinBonusActive ? (
          <p className="tabular text-sm font-semibold text-fg-secondary">
            Base score {summary.baseScore} ·{" "}
            <span data-testid="summary-skin-bonus" className="text-emerald">
              Skin bonus +{summary.skinBonusScore}
            </span>
          </p>
        ) : (
          <div className="space-y-0.5">
            <p className="tabular text-sm font-semibold text-fg-secondary">
              Base score {summary.baseScore} / {summary.maxBaseScore}
            </p>
            {summary.mode === "ranked" ? (
              <p className="text-xs font-semibold text-tier-outside-box">
                Cosmetic only · no bonus in Ranked
              </p>
            ) : null}
          </div>
        )}

        {/* Rewards Chips */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span
            className="notch-chip tabular inline-flex items-center gap-1.5 border px-2.5 py-1 text-xs font-semibold"
            style={{
              color: "var(--fk-krill)",
              borderColor: "var(--fk-krill)",
              backgroundColor: tintedChipBackground("var(--fk-krill)"),
            }}
          >
            <KrillIcon className="h-3.5 w-3.5" />
            <span>+{summary.krillCoinsEarned} Krill Coins</span>
          </span>

          {summary.gachaTicketsEarned > 0 ? (
            <span
              className="notch-chip tabular inline-flex items-center gap-1 border px-2.5 py-1 text-xs font-semibold"
              style={{
                color: "var(--fk-gold)",
                borderColor: "var(--fk-gold)",
                backgroundColor: tintedChipBackground("var(--fk-gold)"),
              }}
            >
              +{summary.gachaTicketsEarned}{" "}
              {summary.gachaTicketsEarned === 1
                ? "Gacha Ticket"
                : "Gacha Tickets"}
            </span>
          ) : null}
        </div>
      </div>

      {/* 7-Cell Shot Strip */}
      <ShotStrip
        results={summary.results}
        expandedIndex={expandedIndex}
        onSelect={handleSelectShot}
      />

      {/* 7-Row Disclosure Shot List */}
      <ShotList
        mode={summary.mode}
        results={summary.results}
        prompts={prompts}
        rawInputs={rawInputs}
        expandedIndex={expandedIndex}
        bestShotIndex={bestShotIndex}
        skinBonusActive={summary.skinBonusActive}
        reducedMotion={reducedMotion}
        rareExamples={rareExamples}
        onSelect={handleSelectShot}
        onReport={(idx) => onReport(idx)}
      />

      {/* Actions (immediately interactive — never blocked by stagger) */}
      <div className="space-y-2 border-t border-line pt-3">
        <button
          type="button"
          onClick={onShare}
          data-testid="share-result-button"
          className="btn btn-primary h-[52px] w-full lg:h-12"
        >
          <span className="btn-face px-4 text-base">
            <Share2 className="h-4 w-4" aria-hidden="true" />
            <span>Share result</span>
          </span>
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onPlayAgain}
            data-testid="play-again-button"
            className="btn btn-secondary h-12"
          >
            <span className="btn-face px-3 text-sm">
              {summary.mode === "daily" ? "Play Casual" : "Play again"}
            </span>
          </button>
          <button
            type="button"
            onClick={onSwitchMode}
            data-testid="switch-mode-button"
            className="btn btn-secondary h-12"
          >
            <span className="btn-face px-3 text-sm">Switch mode</span>
          </button>
        </div>

        <p className="pt-1 text-center text-xs text-fg-muted">
          Leaderboard rank arrives with accounts.
        </p>

        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => onReport(firstMissIndex)}
            className="inline-flex h-11 items-center gap-1.5 px-2 text-xs font-semibold text-fg-secondary underline underline-offset-2 hover:text-fg"
          >
            <Flag className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Report missing answer</span>
          </button>
        </div>
      </div>
    </div>
  );
}

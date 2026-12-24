"use client";

import { useEffect, useState } from "react";
import {
  formatCountdown,
  getDailyNumber,
  getUtcDateKey,
} from "@/contracts/daily";
import type { GameMode, GoalOutcome } from "@/contracts/game";
import type { DailyEntry } from "@/contracts/repositories";
import type {
  CasualSkinBonusEffect,
  SkinDefinition,
} from "@/contracts/skins";
import { KrillIcon } from "@/components/shell/KrillIcon";
import {
  GOAL_TIER_TOKENS,
  SKIN_RARITY_TOKENS,
  tintedChipBackground,
} from "@/ui/tokens";
import {
  formatCountdownSpoken,
  formatUtcDateBadge,
} from "./dailyHelpers";
import { cleanFixtureSkinName } from "./EquippedStrikerPlate";
import { StreakFlameIcon } from "./StreakFlameIcon";

export const MODE_DISPLAY_META: Readonly<
  Record<
    GameMode,
    {
      readonly chip: string;
      readonly title: string;
      readonly subtitle: string;
      readonly accentVar: string;
    }
  >
> = {
  daily: {
    chip: "DAILY",
    title: "Daily Challenge",
    subtitle: "Same 7 prompts for everyone today.",
    accentVar: "var(--fk-gold)",
  },
  casual: {
    chip: "CASUAL",
    title: "Casual Mode",
    subtitle: "Unlimited matches. Your skin boosts your score.",
    accentVar: "var(--fk-emerald)",
  },
  ranked: {
    chip: "RANKED",
    title: "Ranked Mode",
    subtitle: "Pure skill. Weekly ladder, resets Monday 00:00 UTC.",
    accentVar: "var(--fk-tier-outside-box)",
  },
};

function formatCasualPerkChip(effect: CasualSkinBonusEffect): string {
  switch (effect.type) {
    case "score_percent":
      return `Skin bonus +${effect.value}%`;
    case "krill_coins_percent":
      return `+${effect.value}% Krill Coins`;
    case "match_hint":
      return `${effect.value}× Hint per match`;
    case "extra_time_seconds":
      return `+${effect.value}s answer time`;
    case "rarity_upgrade_once":
      return `${effect.value}× Rarity Upgrade`;
  }
}

function resolveMsUntilIso(targetIso: string | undefined, nowMs: number): number {
  if (!targetIso) {
    return 0;
  }
  const targetMs = Date.parse(targetIso);
  if (!Number.isFinite(targetMs)) {
    return 0;
  }
  return Math.max(0, targetMs - nowMs);
}

function DailyPipStrip({ outcomes }: { readonly outcomes: readonly GoalOutcome[] }) {
  const spoken = `Shots: ${outcomes
    .map((o) => (o === "miss" ? "miss" : "goal"))
    .join(", ")}`;

  return (
    <span
      role="img"
      aria-label={spoken}
      data-testid="daily-complete-pip-strip"
      className="inline-flex items-center gap-1.5"
    >
      {outcomes.map((outcome, idx) => {
        if (outcome === "miss") {
          return (
            <span
              key={idx}
              data-testid={`daily-pip-${idx}`}
              data-outcome="miss"
              aria-hidden="true"
              className="inline-flex h-2.5 w-2.5 items-center justify-center border border-line-strong bg-surface"
            >
              <svg
                viewBox="0 0 5 5"
                width="6"
                height="6"
                shapeRendering="crispEdges"
                className="text-fg-muted"
              >
                <rect x="0" y="0" width="1" height="1" fill="currentColor" />
                <rect x="4" y="0" width="1" height="1" fill="currentColor" />
                <rect x="1" y="1" width="1" height="1" fill="currentColor" />
                <rect x="3" y="1" width="1" height="1" fill="currentColor" />
                <rect x="2" y="2" width="1" height="1" fill="currentColor" />
                <rect x="1" y="3" width="1" height="1" fill="currentColor" />
                <rect x="3" y="3" width="1" height="1" fill="currentColor" />
                <rect x="0" y="4" width="1" height="1" fill="currentColor" />
                <rect x="4" y="4" width="1" height="1" fill="currentColor" />
              </svg>
            </span>
          );
        }
        const tierToken = GOAL_TIER_TOKENS[outcome];
        return (
          <span
            key={idx}
            data-testid={`daily-pip-${idx}`}
            data-outcome={outcome}
            aria-hidden="true"
            className="inline-block h-2.5 w-2.5"
            style={{
              backgroundColor: tierToken.colorVar,
              border: `1px solid ${tierToken.colorVar}`,
            }}
          />
        );
      })}
    </span>
  );
}

export interface DailyStreakDisplay {
  readonly current: number;
  readonly best: number;
  readonly alive: boolean;
}

export interface ModeCardProps {
  readonly mode: GameMode;
  readonly selected: boolean;
  readonly onSelect: () => void;
  readonly casualPerks: readonly CasualSkinBonusEffect[];
  readonly hasEquippedSkin: boolean;
  readonly equippedSkin?: SkinDefinition | null;
  readonly krillCoins?: number;
  readonly dailyDateUtc?: string;
  readonly dailyNumber?: number;
  readonly dailyResetAtIso?: string;
  readonly dailyMsUntilReset?: number | null;
  readonly dailyNow?: () => number;
  readonly dailyClockOffsetMs?: number;
  readonly dailyCompletedEntry?: DailyEntry | null;
  /** Today's Daily was started and not finished. */
  readonly dailyInProgress?: boolean;
  readonly dailyStreak?: DailyStreakDisplay;
  readonly titleId: string;
  readonly buttonRef?: React.Ref<HTMLButtonElement>;
}

export function ModeCard({
  mode,
  selected,
  onSelect,
  casualPerks,
  hasEquippedSkin,
  equippedSkin,
  krillCoins,
  dailyDateUtc,
  dailyNumber,
  dailyResetAtIso,
  dailyMsUntilReset,
  dailyNow = Date.now,
  dailyClockOffsetMs = 0,
  dailyCompletedEntry,
  dailyInProgress = false,
  dailyStreak,
  titleId,
  buttonRef,
}: ModeCardProps) {
  const meta = MODE_DISPLAY_META[mode];
  const [countdownNowMs, setCountdownNowMs] = useState<number | null>(null);

  const usesExternalClock =
    dailyMsUntilReset !== undefined && dailyMsUntilReset !== null;

  useEffect(() => {
    if (mode !== "daily" || usesExternalClock) {
      return;
    }
    let timer = window.setTimeout(update, 0);
    function update() {
      const now = dailyNow();
      setCountdownNowMs(now);
      if (document.visibilityState !== "hidden") {
        const delayMs = 1000 - ((now + dailyClockOffsetMs) % 1000);
        timer = window.setTimeout(update, delayMs);
      }
    }
    function onVisibilityChange() {
      window.clearTimeout(timer);
      if (document.visibilityState !== "hidden") {
        update();
      }
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [mode, usesExternalClock, dailyNow, dailyClockOffsetMs]);

  const effectiveMsUntilReset =
    mode === "daily"
      ? usesExternalClock
        ? dailyMsUntilReset
        : countdownNowMs !== null
          ? resolveMsUntilIso(dailyResetAtIso, countdownNowMs + dailyClockOffsetMs)
          : null
      : null;

  const countdownText =
    effectiveMsUntilReset !== null
      ? formatCountdown(effectiveMsUntilReset)
      : "--:--:--";

  const spokenCountdown =
    effectiveMsUntilReset !== null
      ? formatCountdownSpoken(effectiveMsUntilReset)
      : "";

  const resolvedDailyDateUtc =
    dailyDateUtc ??
    (dailyCompletedEntry?.dateUtc) ??
    (dailyResetAtIso
      ? getUtcDateKey(Math.max(0, Date.parse(dailyResetAtIso) - 1000))
      : undefined);

  const resolvedDailyNumber =
    dailyNumber ??
    dailyCompletedEntry?.dailyNumber ??
    (resolvedDailyDateUtc ? getDailyNumber(resolvedDailyDateUtc) : null);

  const streakCurrent = dailyStreak?.current ?? 0;
  const streakBest = dailyStreak?.best ?? 0;
  const isDailyComplete = mode === "daily" && dailyCompletedEntry != null;

  const skinRarity = equippedSkin
    ? SKIN_RARITY_TOKENS[equippedSkin.rarity]
    : null;
  const cleanSkinName = equippedSkin
    ? cleanFixtureSkinName(equippedSkin.name)
    : null;

  return (
    <div className="rounded-control focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus">
      <button
        ref={buttonRef}
        type="button"
        role="radio"
        aria-checked={selected}
        tabIndex={selected ? 0 : -1}
        onClick={onSelect}
        data-sfx="tap"
        data-testid={`mode-card-${mode}`}
        className="tactile-press notch-panel relative flex min-h-[88px] w-full flex-col justify-between gap-2 p-3 text-left focus:outline-none"
        style={{
          borderWidth: selected ? "2px" : "1px",
          borderStyle: "solid",
          borderColor: selected ? meta.accentVar : "var(--fk-border-subtle)",
          backgroundColor: selected
            ? tintedChipBackground(meta.accentVar)
            : "var(--fk-bg-raised)",
        }}
      >
        {/* Top-right 8x8 pixel radio pip (colour is never the only signal) */}
        <span
          aria-hidden="true"
          className="absolute top-3 right-3 h-2 w-2"
          style={{
            backgroundColor: selected ? meta.accentVar : "transparent",
            border: selected
              ? `1px solid ${meta.accentVar}`
              : "1px solid var(--fk-border-strong)",
          }}
        />

        {/* Line 1: Mode chip + title (+ UTC date badge for Daily) */}
        <div className="flex flex-wrap items-center justify-between gap-1.5 pr-5">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className="notch-chip inline-flex shrink-0 border px-1.5 py-0.5 font-display text-display-1 uppercase"
              style={{
                color: meta.accentVar,
                borderColor: meta.accentVar,
                backgroundColor: tintedChipBackground(meta.accentVar),
              }}
            >
              {meta.chip}
            </span>
            <span
              id={titleId}
              className="truncate text-base font-semibold text-fg"
            >
              {mode === "daily" && resolvedDailyNumber !== null
                ? `Daily #${resolvedDailyNumber}`
                : meta.title}
            </span>
          </div>

          {mode === "daily" && resolvedDailyDateUtc ? (
            <span
              data-testid="daily-date-badge"
              className="notch-chip shrink-0 border border-line-strong bg-surface px-1.5 py-0.5 font-display text-display-1 text-fg-secondary uppercase"
            >
              {formatUtcDateBadge(resolvedDailyDateUtc)}
            </span>
          ) : null}
        </div>

        {/* Line 2: Description OR Daily Completed Score & 7-Pip Strip */}
        {isDailyComplete && dailyCompletedEntry ? (
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span
                data-testid="daily-complete-heading"
                className="text-sm font-semibold text-fg"
              >
                Daily complete
              </span>
              <span
                data-testid="daily-complete-score"
                className="tabular font-display text-display-1 text-gold"
              >
                {dailyCompletedEntry.totalScore} / 700
              </span>
            </div>
            <DailyPipStrip outcomes={dailyCompletedEntry.outcomes} />
          </div>
        ) : (
          <p className="text-sm font-medium text-fg-secondary">
            {mode === "daily" && dailyInProgress
              ? "Match in progress. The clock is still running."
              : meta.subtitle}
          </p>
        )}

        {/* Line 3: Mode integrity / streak / wallet / countdown */}
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          {mode === "daily" ? (
            <>
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  data-testid="daily-streak-pill"
                  className="notch-chip tabular inline-flex items-center gap-1 border border-line-strong bg-surface px-2 py-0.5 text-xs font-semibold text-fg"
                >
                  <StreakFlameIcon active={streakCurrent > 0} />
                  <span>
                    {streakCurrent > 0
                      ? `${streakCurrent}-day streak`
                      : "Start a streak today"}
                  </span>
                </span>

                {isDailyComplete ? (
                  streakBest > 0 ? (
                    <span
                      data-testid="daily-best-streak"
                      className="tabular text-xs font-semibold text-fg-secondary"
                    >
                      Best {streakBest}
                    </span>
                  ) : null
                ) : (
                  <span className="notch-chip border border-line-strong bg-surface px-2 py-0.5 text-xs font-semibold text-fg-secondary">
                    0 Skin Bonus · Fair Field
                  </span>
                )}
              </div>

              <span className="tabular text-xs font-medium text-fg-muted">
                <span
                  aria-live="off"
                  data-testid={
                    isDailyComplete
                      ? "daily-next-countdown"
                      : "daily-reset-countdown"
                  }
                >
                  {isDailyComplete
                    ? `Next Daily in ${countdownText}`
                    : `Resets in ${countdownText}`}
                </span>
                {spokenCountdown ? (
                  <span className="sr-only">
                    {isDailyComplete
                      ? `Next Daily in ${spokenCountdown}`
                      : `Resets in ${spokenCountdown}`}
                  </span>
                ) : null}
              </span>
            </>
          ) : null}

          {mode === "casual" ? (
            <div className="flex w-full flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {equippedSkin && skinRarity && cleanSkinName ? (
                  <span
                    data-testid="casual-skin-summary"
                    className="notch-chip inline-flex items-center gap-1 border border-line-strong bg-surface px-2 py-0.5 text-xs font-semibold text-fg"
                  >
                    <span
                      className="font-display text-display-1 leading-none"
                      style={{ color: skinRarity.colorVar }}
                    >
                      {skinRarity.glyph} {equippedSkin.rarity}
                    </span>
                    <span className="truncate">{cleanSkinName}</span>
                    {equippedSkin.isSyntheticFixture ? (
                      <span className="text-[10px] font-semibold text-fg-muted uppercase">
                        · Sample
                      </span>
                    ) : null}
                  </span>
                ) : null}

                {hasEquippedSkin && casualPerks.length > 0 ? (
                  casualPerks.map((perk) => (
                    <span
                      key={`${perk.type}-${perk.value}`}
                      className="notch-chip border px-2 py-0.5 text-xs font-semibold"
                      style={{
                        color: "var(--fk-emerald)",
                        borderColor: "var(--fk-emerald)",
                        backgroundColor: tintedChipBackground(
                          "var(--fk-emerald)"
                        ),
                      }}
                    >
                      {formatCasualPerkChip(perk)}
                    </span>
                  ))
                ) : (
                  <span
                    data-testid="casual-starter-chip"
                    className="notch-chip border border-line-strong bg-surface px-2 py-0.5 text-xs font-semibold text-fg-secondary"
                  >
                    Starter skin · cosmetic preview
                  </span>
                )}
              </div>

              {krillCoins !== undefined ? (
                <div className="flex items-center gap-1.5">
                  <span
                    data-testid="casual-krill-coins"
                    className="notch-chip tabular inline-flex items-center gap-1.5 border border-line-strong bg-surface px-2 py-0.5 text-xs font-semibold text-krill"
                  >
                    <KrillIcon className="h-3.5 w-3.5 shrink-0" />
                    <span>{krillCoins.toLocaleString("en-US")} Krill Coins</span>
                  </span>
                </div>
              ) : null}
            </div>
          ) : null}

          {mode === "ranked" ? (
            <span
              className="notch-chip border px-2 py-0.5 text-xs font-semibold"
              style={{
                color: "var(--fk-tier-outside-box)",
                borderColor: "var(--fk-tier-outside-box)",
                backgroundColor: tintedChipBackground(
                  "var(--fk-tier-outside-box)"
                ),
              }}
            >
              Cosmetic only · no bonus in Ranked
            </span>
          ) : null}
        </div>
      </button>
    </div>
  );
}

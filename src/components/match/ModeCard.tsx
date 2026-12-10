"use client";

import { useEffect, useState } from "react";
import type { GameMode } from "@/contracts/game";
import type { CasualSkinBonusEffect } from "@/contracts/skins";
import { tintedChipBackground } from "@/ui/tokens";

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

function formatUtcCountdown(targetIso: string | undefined, nowMs: number): string {
  if (!targetIso) {
    return "00:00:00";
  }
  const targetMs = Date.parse(targetIso);
  if (!Number.isFinite(targetMs)) {
    return "00:00:00";
  }
  const diffSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  const hours = Math.floor(diffSec / 3600);
  const minutes = Math.floor((diffSec % 3600) / 60);
  const seconds = diffSec % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(
    2,
    "0"
  )}:${String(seconds).padStart(2, "0")}`;
}

export interface ModeCardProps {
  readonly mode: GameMode;
  readonly selected: boolean;
  readonly onSelect: () => void;
  readonly casualPerks: readonly CasualSkinBonusEffect[];
  readonly hasEquippedSkin: boolean;
  readonly dailyResetAtIso?: string;
  readonly titleId: string;
  readonly buttonRef?: React.Ref<HTMLButtonElement>;
}

export function ModeCard({
  mode,
  selected,
  onSelect,
  casualPerks,
  hasEquippedSkin,
  dailyResetAtIso,
  titleId,
  buttonRef,
}: ModeCardProps) {
  const meta = MODE_DISPLAY_META[mode];
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    if (mode !== "daily") {
      return;
    }
    const update = () => setNowMs(Date.now());
    const init = window.setTimeout(update, 0);
    const interval = window.setInterval(update, 1000);
    return () => {
      window.clearTimeout(init);
      window.clearInterval(interval);
    };
  }, [mode]);

  const resetText =
    nowMs !== null ? formatUtcCountdown(dailyResetAtIso, nowMs) : "--:--:--";

  return (
    <div className="rounded-control focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus">
      <button
        ref={buttonRef}
        type="button"
        role="radio"
        aria-checked={selected}
        tabIndex={selected ? 0 : -1}
        onClick={onSelect}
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

        {/* Line 1: Mode chip + title */}
        <div className="flex items-center gap-2 pr-5">
          <span
            className="notch-chip inline-flex border px-1.5 py-0.5 font-display text-display-1 uppercase"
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
            className="text-base font-semibold text-fg"
          >
            {meta.title}
          </span>
        </div>

        {/* Line 2: Description */}
        <p className="text-sm font-medium text-fg-secondary">{meta.subtitle}</p>

        {/* Line 3: Mode integrity badges */}
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          {mode === "daily" ? (
            <>
              <span className="notch-chip border border-line-strong bg-surface px-2 py-0.5 text-xs font-semibold text-fg-secondary">
                No skin bonus
              </span>
              <span className="tabular text-xs font-medium text-fg-muted">
                Resets in {resetText}
              </span>
            </>
          ) : null}

          {mode === "casual" ? (
            hasEquippedSkin && casualPerks.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {casualPerks.map((perk) => (
                  <span
                    key={`${perk.type}-${perk.value}`}
                    className="notch-chip border px-2 py-0.5 text-xs font-semibold"
                    style={{
                      color: "var(--fk-emerald)",
                      borderColor: "var(--fk-emerald)",
                      backgroundColor: tintedChipBackground("var(--fk-emerald)"),
                    }}
                  >
                    {formatCasualPerkChip(perk)}
                  </span>
                ))}
              </div>
            ) : (
              <span className="notch-chip border border-line-strong bg-surface px-2 py-0.5 text-xs font-semibold text-fg-secondary">
                Equip a skin to earn a bonus
              </span>
            )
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

"use client";

import { Menu, Snowflake, Volume2, VolumeX, Wind } from "lucide-react";
import { memo } from "react";
import { KrillIcon } from "@/components/shell/KrillIcon";
import type { GameMode, ThemeId } from "@/contracts/game";
import type { MotionPreference } from "@/ui/theme";
import { GOAL_TIER_TOKENS, tintedChipBackground } from "@/ui/tokens";
import { HeatColumn } from "./HeatColumn";
import { MODE_DISPLAY_META } from "./ModeCard";
import type { ShotEntry } from "./useMatchFlow";

export interface MatchHudProps {
  readonly mode: GameMode;
  readonly promptIndex: number;
  readonly totalPrompts: number;
  readonly shots: readonly ShotEntry[];
  readonly baseScore: number;
  readonly skinBonusScore: number;
  readonly skinBonusActive: boolean;
  readonly compact: boolean;
  readonly krillCoins: number;
  readonly onOpenMenu: () => void;
  // Desktop-only right controls
  readonly theme: ThemeId;
  readonly isMuted: boolean;
  readonly motionPref: MotionPreference;
  readonly effectiveReducedMotion: boolean;
  readonly onToggleTheme: () => void;
  readonly onToggleSound: () => void;
  readonly onCycleMotion: () => void;
}

const MOTION_LABELS: Readonly<Record<MotionPreference, string>> = {
  system: "System",
  reduce: "On",
  full: "Off",
};

function describeShot(entry: ShotEntry, index: number): string {
  const num = index + 1;
  switch (entry.status) {
    case "goal":
      return `Prompt ${num}: ${GOAL_TIER_TOKENS[entry.tier].shortLabel}, ${entry.points} points`;
    case "miss":
      return `Prompt ${num}: no goal`;
    case "current":
      return `Prompt ${num}: current`;
    case "upcoming":
      return `Prompt ${num}: upcoming`;
  }
}

export const MatchHud = memo(function MatchHud({
  mode,
  promptIndex,
  totalPrompts,
  shots,
  baseScore,
  skinBonusScore,
  skinBonusActive,
  compact,
  krillCoins,
  onOpenMenu,
  theme,
  isMuted,
  motionPref,
  effectiveReducedMotion,
  onToggleTheme,
  onToggleSound,
  onCycleMotion,
}: MatchHudProps) {
  const modeMeta = MODE_DISPLAY_META[mode];
  const displayPromptNumber = Math.min(totalPrompts, promptIndex + 1);

  return (
    <div data-testid="match-hud" className="flex h-full min-w-0 items-center justify-between gap-2 lg:gap-4">
      <button
        type="button"
        onClick={onOpenMenu}
        aria-label="Match menu"
        aria-haspopup="dialog"
        data-sfx="tap"
        className={`tactile-press inline-flex w-11 shrink-0 items-center justify-center gap-1.5 rounded-control border border-line-strong bg-raised text-sm font-semibold text-fg hover:bg-overlay md:order-last md:w-auto md:px-3 ${
          compact ? "h-9" : "h-11"
        }`}
      >
        <Menu className="h-4 w-4" aria-hidden="true" />
        <span className="hidden md:inline">Menu</span>
      </button>
      <div className="flex shrink-0 items-center gap-2">
        <span data-testid="hud-wordmark" className="font-display wordmark-shadow hidden whitespace-nowrap text-display-2 text-gold uppercase min-[1280px]:inline">
          FOOTBALL KRILLION
        </span>
        <span
          data-testid="hud-mode"
          className="notch-chip inline-flex shrink-0 border px-1.5 py-0.5 font-display text-display-1 uppercase md:px-2"
          style={{
            color: modeMeta.accentVar,
            borderColor: modeMeta.accentVar,
            backgroundColor: tintedChipBackground(modeMeta.accentVar),
          }}
        >
          {modeMeta.chip}
        </span>
      </div>

      <div className="flex min-w-0 items-center gap-1.5 md:gap-2 lg:gap-4">
        <ul role="list" aria-label="Shots" className="flex shrink-0 items-end gap-[3px] md:gap-1">
          {shots.map((entry, idx) => (
            <li key={idx} aria-label={describeShot(entry, idx)}>
              <span className="md:hidden"><HeatColumn entry={entry} size="hud" /></span>
              <span className="hidden md:inline-flex"><HeatColumn entry={entry} size="hudLg" /></span>
            </li>
          ))}
        </ul>
        <span data-testid="hud-progress" className="tabular hidden shrink-0 text-fg-secondary min-[375px]:inline">
          <span className="font-display text-display-1 md:hidden">{displayPromptNumber}/{totalPrompts}</span>
          <span className="hidden text-sm font-semibold md:inline">Prompt {displayPromptNumber}/{totalPrompts}</span>
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-1.5 md:gap-2">
        <span data-testid="hud-base-label" className="hidden whitespace-nowrap text-xs font-semibold text-fg-secondary lg:inline">
          Base score
        </span>
        <span
          data-testid="hud-base-score"
          aria-label={`Base score ${baseScore}`}
          className="tabular font-display text-display-1 text-gold md:text-display-2"
        >
          {baseScore}
        </span>
        {mode === "casual" && skinBonusActive ? (
          <span
            data-testid="hud-skin-bonus-pill"
            aria-label={`Skin bonus ${skinBonusScore}`}
            className="notch-chip tabular whitespace-nowrap border border-emerald px-1.5 py-0.5 font-display text-display-1 text-emerald"
            style={{ backgroundColor: tintedChipBackground("var(--fk-emerald)") }}
          >
            +{skinBonusScore}<span className="hidden md:inline"> Skin bonus</span>
          </span>
        ) : null}
        <div
          aria-label={`Krill Coins ${krillCoins.toLocaleString("en-US")}`}
          data-testid="hud-krill-coins"
          className="notch-chip hidden items-center gap-1 border border-line-strong bg-raised px-1.5 py-0.5 min-[420px]:inline-flex"
        >
          <KrillIcon className="h-4 w-4 shrink-0" />
          <span className="tabular font-display text-display-1 text-krill">
            {krillCoins.toLocaleString("en-US")}
          </span>
        </div>

        <div data-testid="hud-toggles" className="hidden items-center gap-2 lg:flex">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-pressed={theme === "christmas"}
            aria-label={`Winter Krillion theme: ${theme === "christmas" ? "On" : "Off"}`}
            title="Winter Krillion theme"
            data-sfx="tap"
            className={`tactile-press inline-flex h-11 min-w-11 items-center justify-center rounded-control border px-2.5 ${
              theme === "christmas"
                ? "border-frost bg-raised text-frost"
                : "border-line-strong bg-raised text-fg-secondary hover:text-fg"
            }`}
          >
            <Snowflake className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            aria-pressed={!isMuted}
            aria-label={`Sound: ${isMuted ? "Muted" : "On"}`}
            title="Sound"
            data-sfx="none"
            className="tactile-press inline-flex h-11 min-w-11 items-center justify-center rounded-control border border-line-strong bg-raised px-2.5 text-fg-secondary hover:text-fg"
          >
            {isMuted ? (
              <VolumeX className="h-4 w-4 text-danger" aria-hidden="true" />
            ) : (
              <Volume2 className="h-4 w-4 text-emerald" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onCycleMotion}
            aria-label={`Reduce motion: ${MOTION_LABELS[motionPref]}`}
            title={`Reduce motion: ${MOTION_LABELS[motionPref]}`}
            data-sfx="tap"
            className={`tactile-press inline-flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-control border px-2.5 text-xs font-semibold ${
              effectiveReducedMotion
                ? "border-gold bg-raised text-gold"
                : "border-line-strong bg-raised text-fg-secondary hover:text-fg"
            }`}
          >
            <Wind className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden min-[1280px]:inline">{MOTION_LABELS[motionPref]}</span>
          </button>
        </div>
      </div>
    </div>
  );
});

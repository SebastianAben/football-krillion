"use client";

import { Menu, Snowflake, Volume2, VolumeX, Wind } from "lucide-react";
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

export function MatchHud({
  mode,
  promptIndex,
  totalPrompts,
  shots,
  baseScore,
  skinBonusScore,
  skinBonusActive,
  compact,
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
    <div
      data-testid="match-hud"
      className={`mx-auto flex w-full max-w-[1920px] items-center justify-between gap-2 px-3 sm:px-4 lg:h-16 lg:px-6 ${
        compact ? "h-10" : "h-12"
      }`}
    >
      {/* Left: Mobile Match Menu + Desktop Wordmark */}
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={onOpenMenu}
          aria-label="Match menu"
          aria-haspopup="dialog"
          data-sfx="tap"
          className={`tactile-press inline-flex shrink-0 items-center justify-center rounded-control border border-line-strong bg-raised text-fg-secondary hover:bg-overlay hover:text-fg lg:hidden ${
            compact ? "h-9 w-11" : "h-11 w-11"
          }`}
        >
          <Menu className="h-4 w-4" aria-hidden="true" />
        </button>

        <span className="font-display wordmark-shadow hidden text-display-2 text-gold uppercase lg:inline">
          FOOTBALL KRILLION
        </span>

        {/* Mobile Mode Chip */}
        <span
          className="notch-chip inline-flex shrink-0 border px-1.5 py-0.5 font-display text-display-1 uppercase lg:hidden"
          style={{
            color: modeMeta.accentVar,
            borderColor: modeMeta.accentVar,
            backgroundColor: tintedChipBackground(modeMeta.accentVar),
          }}
        >
          {modeMeta.chip}
        </span>
      </div>

      {/* Center: Mode Chip (desktop) + Shot Tracker + Progress + Score (desktop) */}
      <div className="flex items-center gap-2 lg:gap-4">
        <span
          className="notch-chip hidden shrink-0 border px-2 py-0.5 font-display text-display-1 uppercase lg:inline-flex"
          style={{
            color: modeMeta.accentVar,
            borderColor: modeMeta.accentVar,
            backgroundColor: tintedChipBackground(modeMeta.accentVar),
          }}
        >
          {modeMeta.chip}
        </span>

        {/* 7-Shot Heat Column Tracker */}
        <ul
          role="list"
          aria-label="Shots"
          className="flex items-end gap-[3px] lg:gap-1"
        >
          {shots.map((entry, idx) => (
            <li key={idx} aria-label={describeShot(entry, idx)}>
              <span className="lg:hidden">
                <HeatColumn entry={entry} size="hud" />
              </span>
              <span className="hidden lg:inline-flex">
                <HeatColumn entry={entry} size="hudLg" />
              </span>
            </li>
          ))}
        </ul>

        {/* Progress text */}
        <span className="tabular font-display text-display-1 text-fg-secondary lg:hidden">
          {displayPromptNumber}/{totalPrompts}
        </span>
        <span className="tabular hidden text-sm font-semibold text-fg-secondary lg:inline">
          Prompt {displayPromptNumber}/{totalPrompts}
        </span>

        {/* Desktop Base Score + Casual-only Skin Bonus */}
        <div className="hidden items-center gap-2 lg:flex">
          <span className="text-xs font-semibold text-fg-secondary">
            Base score
          </span>
          <span
            data-testid="hud-base-score-desktop"
            className="tabular font-display text-display-2 text-gold"
          >
            {baseScore}
          </span>
          {skinBonusActive ? (
            <span
              data-testid="hud-skin-bonus-pill-desktop"
              className="notch-chip tabular border px-2 py-0.5 font-display text-display-1"
              style={{
                color: "var(--fk-emerald)",
                borderColor: "var(--fk-emerald)",
                backgroundColor: tintedChipBackground("var(--fk-emerald)"),
              }}
            >
              +{skinBonusScore} Skin bonus
            </span>
          ) : null}
        </div>
      </div>

      {/* Right: Mobile Score + Casual Bonus Pill / Desktop Utility Controls + Menu */}
      <div className="flex shrink-0 items-center gap-1.5 lg:gap-2">
        {/* Mobile Score */}
        <div className="flex items-center gap-1.5 lg:hidden">
          <span
            data-testid="hud-base-score"
            className="tabular font-display text-display-1 text-gold"
          >
            {baseScore}
          </span>
          {skinBonusActive ? (
            <span
              data-testid="hud-skin-bonus-pill"
              aria-label={`Skin bonus ${skinBonusScore}`}
              className="notch-chip tabular border px-1.5 py-0.5 font-display text-display-1"
              style={{
                color: "var(--fk-emerald)",
                borderColor: "var(--fk-emerald)",
                backgroundColor: tintedChipBackground("var(--fk-emerald)"),
              }}
            >
              +{skinBonusScore}
            </span>
          ) : null}
        </div>

        {/* Desktop Theme / Sound / Motion / Menu */}
        <div className="hidden items-center gap-2 lg:flex">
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
            <span className="hidden xl:inline">{MOTION_LABELS[motionPref]}</span>
          </button>

          <button
            type="button"
            onClick={onOpenMenu}
            aria-haspopup="dialog"
            data-sfx="tap"
            className="tactile-press inline-flex h-11 items-center gap-1.5 rounded-control border border-line-strong bg-raised px-3 text-sm font-semibold text-fg hover:bg-overlay"
          >
            <Menu className="h-4 w-4" aria-hidden="true" />
            <span>Menu</span>
          </button>
        </div>
      </div>
    </div>
  );
}

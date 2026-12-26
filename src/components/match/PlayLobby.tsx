"use client";

import { Share2 } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { GAME_MODES, type GameMode } from "@/contracts/game";
import type { DailyEntry } from "@/contracts/repositories";
import {
  resolveEffectiveSkinBonuses,
  type SkinDefinition,
} from "@/contracts/skins";
import { KrillIcon } from "@/components/shell/KrillIcon";
import { ModeCard, type DailyStreakDisplay } from "./ModeCard";

export interface PlayLobbyProps {
  readonly selectedMode: GameMode;
  readonly onSelectMode: (mode: GameMode) => void;
  readonly equippedSkin: SkinDefinition | null;
  readonly krillCoins?: number;
  readonly dailyDateUtc?: string;
  readonly dailyNumber?: number;
  readonly dailyResetAtIso: string;
  readonly dailyMsUntilReset?: number | null;
  readonly dailyNow?: () => number;
  readonly dailyClockOffsetMs?: number;
  readonly dailyCompletedEntry?: DailyEntry | null;
  readonly dailyInProgress?: boolean;
  readonly dailyStreak?: DailyStreakDisplay;
  readonly dailyNotice?: string | null;
  readonly isStarting: boolean;
  readonly onKickOff: () => void;
  readonly onPlayCasualFromDaily?: () => void;
  readonly onShareDailyResult?: () => void;
  readonly isPracticeBuild: boolean;
  readonly selectedModeCardRef?: React.Ref<HTMLButtonElement>;
}

export function PlayLobby({
  selectedMode,
  onSelectMode,
  equippedSkin,
  krillCoins,
  dailyDateUtc,
  dailyNumber,
  dailyResetAtIso,
  dailyMsUntilReset,
  dailyNow,
  dailyClockOffsetMs,
  dailyCompletedEntry,
  dailyInProgress = false,
  dailyStreak,
  dailyNotice,
  isStarting,
  onKickOff,
  onPlayCasualFromDaily,
  onShareDailyResult,
  isPracticeBuild,
  selectedModeCardRef,
}: PlayLobbyProps) {
  const [showWarmingUp, setShowWarmingUp] = useState(false);
  const cardRefs = useRef<Record<GameMode, HTMLButtonElement | null>>({
    daily: null,
    casual: null,
    ranked: null,
  });

  useEffect(() => {
    if (!isStarting) {
      const reset = window.setTimeout(() => setShowWarmingUp(false), 0);
      return () => window.clearTimeout(reset);
    }
    const timer = window.setTimeout(() => setShowWarmingUp(true), 300);
    return () => window.clearTimeout(timer);
  }, [isStarting]);

  const casualPerks = resolveEffectiveSkinBonuses("casual", equippedSkin);

  const handleRadioGroupKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const idx = GAME_MODES.indexOf(selectedMode);
    if (idx < 0) {
      return;
    }
    let nextIdx: number | null = null;
    if (event.key === "ArrowDown" || event.key === "ArrowRight") {
      nextIdx = (idx + 1) % GAME_MODES.length;
    } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
      nextIdx = (idx - 1 + GAME_MODES.length) % GAME_MODES.length;
    }
    if (nextIdx !== null) {
      event.preventDefault();
      const nextMode = GAME_MODES[nextIdx]!;
      onSelectMode(nextMode);
      cardRefs.current[nextMode]?.focus();
    }
  };

  const selectedTitleId = `fk-mode-title-${selectedMode}`;
  const isSelectedDailyComplete =
    selectedMode === "daily" && dailyCompletedEntry != null;

  const primaryCtaLabel =
    selectedMode === "daily"
      ? isSelectedDailyComplete
        ? "Play Casual"
        : dailyInProgress
          ? "Resume Daily"
          : "Play Daily"
      : selectedMode === "casual"
        ? "Play Casual"
        : "Kick off";

  const handlePrimaryClick = () => {
    if (isSelectedDailyComplete) {
      if (onPlayCasualFromDaily) {
        onPlayCasualFromDaily();
      } else {
        onSelectMode("casual");
        onKickOff();
      }
      return;
    }
    onKickOff();
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-fg-secondary">
          Choose a mode
        </h2>
      </div>

      {dailyNotice ? (
        <div
          role="status"
          data-testid="daily-rollover-notice"
          className="rounded-control border border-gold bg-raised px-3 py-2 text-xs font-semibold text-gold"
        >
          {dailyNotice}
        </div>
      ) : null}

      <div
        role="radiogroup"
        aria-label="Game mode"
        onKeyDown={handleRadioGroupKeyDown}
        className="flex flex-col gap-2"
      >
        {GAME_MODES.map((m) => (
          <ModeCard
            key={m}
            mode={m}
            selected={selectedMode === m}
            onSelect={() => onSelectMode(m)}
            casualPerks={casualPerks}
            hasEquippedSkin={equippedSkin !== null}
            equippedSkin={m === "casual" ? equippedSkin : undefined}
            krillCoins={m === "casual" ? krillCoins : undefined}
            dailyDateUtc={m === "daily" ? dailyDateUtc : undefined}
            dailyNumber={m === "daily" ? dailyNumber : undefined}
            dailyResetAtIso={m === "daily" ? dailyResetAtIso : undefined}
            dailyMsUntilReset={m === "daily" ? dailyMsUntilReset : undefined}
            dailyNow={m === "daily" ? dailyNow : undefined}
            dailyClockOffsetMs={m === "daily" ? dailyClockOffsetMs : undefined}
            dailyCompletedEntry={m === "daily" ? dailyCompletedEntry : undefined}
            dailyInProgress={m === "daily" && dailyInProgress}
            dailyStreak={m === "daily" ? dailyStreak : undefined}
            titleId={`fk-mode-title-${m}`}
            buttonRef={(el) => {
              cardRefs.current[m] = el;
              if (selectedMode === m && selectedModeCardRef) {
                if (typeof selectedModeCardRef === "function") {
                  selectedModeCardRef(el);
                } else {
                  (
                    selectedModeCardRef as React.MutableRefObject<HTMLButtonElement | null>
                  ).current = el;
                }
              }
            }}
          />
        ))}
      </div>

      {isPracticeBuild ? (
        <p className="text-xs text-fg-muted">
          Practice build: prompts are sample data and scores stay on this device.
        </p>
      ) : null}

      {/* Sticky Mode-Aware CTA bar */}
      <div className="sticky -bottom-3 z-10 -mx-3 -mb-3 mt-1 border-t border-line bg-surface px-3 pt-2 pb-3">
        {selectedMode === "casual" && casualPerks.length > 0 ? (
          <p data-testid="lobby-casual-perks" className="-mx-2 mb-1.5 text-center text-xs font-semibold text-emerald [text-wrap:balance] lg:hidden [@media(max-height:559px)]:hidden">
            {casualPerks.map((perk) => perk.description).join(" · ")}
          </p>
        ) : null}
        {isSelectedDailyComplete ? (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={isStarting}
              aria-describedby={selectedTitleId}
              onClick={handlePrimaryClick}
              data-sfx="none"
              data-testid="kick-off-button"
              className="btn btn-primary h-[52px] w-full lg:h-12"
            >
              <span className="btn-face px-3 text-sm sm:text-base">
                {showWarmingUp ? (
                  <>
                    <KrillIcon className="h-3.5 w-3.5 animate-spin" />
                    <span>Warming up…</span>
                  </>
                ) : (
                  <span>Play Casual</span>
                )}
              </span>
            </button>
            <button
              type="button"
              onClick={onShareDailyResult}
              data-testid="lobby-share-daily-button"
              className="btn btn-secondary h-[52px] w-full lg:h-12"
            >
              <span className="btn-face px-3 text-sm sm:text-base">
                <Share2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Share result</span>
              </span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={isStarting}
            aria-describedby={selectedTitleId}
            onClick={handlePrimaryClick}
            data-sfx="none"
            data-testid="kick-off-button"
            className="btn btn-primary h-[52px] w-full lg:h-12"
          >
            <span className="btn-face px-4 text-base">
              {showWarmingUp ? (
                <>
                  <KrillIcon className="h-3.5 w-3.5 animate-spin" />
                  <span>Warming up…</span>
                </>
              ) : (
                <span>{primaryCtaLabel}</span>
              )}
            </span>
          </button>
        )}
      </div>
    </div>
  );
}

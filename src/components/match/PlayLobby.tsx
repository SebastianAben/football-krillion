"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { GAME_MODES, type GameMode } from "@/contracts/game";
import {
  resolveEffectiveSkinBonuses,
  type SkinDefinition,
} from "@/contracts/skins";
import { KrillIcon } from "@/components/shell/KrillIcon";
import { ModeCard } from "./ModeCard";

export interface PlayLobbyProps {
  readonly selectedMode: GameMode;
  readonly onSelectMode: (mode: GameMode) => void;
  readonly equippedSkin: SkinDefinition | null;
  readonly dailyResetAtIso: string;
  readonly isStarting: boolean;
  readonly onKickOff: () => void;
  readonly isPracticeBuild: boolean;
  readonly selectedModeCardRef?: React.Ref<HTMLButtonElement>;
}

export function PlayLobby({
  selectedMode,
  onSelectMode,
  equippedSkin,
  dailyResetAtIso,
  isStarting,
  onKickOff,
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

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-fg-secondary">
          Choose a mode
        </h2>
      </div>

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
            dailyResetAtIso={m === "daily" ? dailyResetAtIso : undefined}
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

      {/* Sticky Kick Off CTA bar */}
      <div className="sticky bottom-16 z-10 -mx-4 mt-1 border-t border-line bg-surface px-4 py-3 lg:static lg:mx-0 lg:border-t-0 lg:bg-transparent lg:p-0">
        <button
          type="button"
          disabled={isStarting}
          aria-describedby={selectedTitleId}
          onClick={onKickOff}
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
              <span>Kick off</span>
            )}
          </span>
        </button>
      </div>
    </div>
  );
}

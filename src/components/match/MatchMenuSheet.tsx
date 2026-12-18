"use client";

import { Snowflake, Volume2, VolumeX } from "lucide-react";
import { useCallback, useState } from "react";
import type { GameMode, ThemeId } from "@/contracts/game";
import { KrillIcon } from "@/components/shell/KrillIcon";
import { Sheet } from "@/components/ui/Sheet";
import type { MotionPreference } from "@/ui/theme";

export interface MatchMenuSheetProps {
  readonly open: boolean;
  readonly mode?: GameMode;
  readonly krillCoins?: number;
  readonly clockRunning: boolean;
  readonly theme: ThemeId;
  readonly isMuted: boolean;
  readonly motionPref: MotionPreference;
  readonly onToggleTheme: () => void;
  readonly onToggleSound: () => void;
  readonly onSelectMotion: (pref: MotionPreference) => void;
  readonly onClose: () => void;
  readonly onQuitConfirmed: () => void;
}

const MOTION_OPTIONS: readonly {
  readonly id: MotionPreference;
  readonly label: string;
}[] = [
  { id: "system", label: "System" },
  { id: "reduce", label: "On" },
  { id: "full", label: "Off" },
];

export function MatchMenuSheet({
  open,
  mode = "casual",
  clockRunning,
  krillCoins,
  theme,
  isMuted,
  motionPref,
  onToggleTheme,
  onToggleSound,
  onSelectMotion,
  onClose,
  onQuitConfirmed,
}: MatchMenuSheetProps) {
  const [confirmingQuit, setConfirmingQuit] = useState(false);
  const isDaily = mode === "daily";

  const handleClose = useCallback(() => {
    setConfirmingQuit(false);
    onClose();
  }, [onClose]);

  return (
    <Sheet
      open={open}
      title={
        confirmingQuit
          ? isDaily
            ? "Quit today's Daily?"
            : "Quit this match?"
          : "Match menu"
      }
      subtitle={
        confirmingQuit
          ? isDaily
            ? "Your Daily ends here and unanswered prompts count as misses. You can't replay it today."
            : "This match won't be saved."
          : clockRunning
            ? "The clock keeps running while this is open."
            : "Paused between prompts."
      }
      onClose={handleClose}
    >
      {confirmingQuit ? (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => setConfirmingQuit(false)}
            className="btn btn-primary h-12 w-full"
          >
            <span className="btn-face px-4 text-base">Keep playing</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setConfirmingQuit(false);
              onQuitConfirmed();
            }}
            data-testid="confirm-quit-button"
            className="btn btn-secondary h-12 w-full"
          >
            <span className="btn-face px-4 text-base text-danger">
              {isDaily ? "Quit Daily" : "Quit match"}
            </span>
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {krillCoins !== undefined ? (
            <div className="flex items-center justify-between gap-3 rounded-control border border-line bg-raised px-3 py-2.5 min-[420px]:hidden">
              <span className="flex items-center gap-2 text-sm font-semibold text-fg">
                <KrillIcon className="h-4 w-4" /> Krill Coins
              </span>
              <span className="tabular font-display text-display-1 text-krill">
                {krillCoins.toLocaleString("en-US")}
              </span>
            </div>
          ) : null}

          {/* Sound Toggle */}
          <div className="flex items-center justify-between gap-3 rounded-control border border-line bg-raised px-3 py-2.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-fg">
              {isMuted ? (
                <VolumeX className="h-4 w-4 text-danger" aria-hidden="true" />
              ) : (
                <Volume2 className="h-4 w-4 text-emerald" aria-hidden="true" />
              )}
              <span>Sound</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-label="Sound"
              aria-checked={!isMuted}
              onClick={onToggleSound}
              data-sfx="none"
              data-testid="menu-sound-toggle"
              className="tactile-press notch-chip inline-flex h-11 min-w-16 items-center justify-center border border-line-strong bg-surface px-3 text-xs font-semibold text-fg"
            >
              {isMuted ? "Off" : "On"}
            </button>
          </div>

          {/* Winter Krillion Theme Toggle */}
          <div className="flex items-center justify-between gap-3 rounded-control border border-line bg-raised px-3 py-2.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-fg">
              <Snowflake className="h-4 w-4 text-frost" aria-hidden="true" />
              <span>Winter Krillion theme</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-label="Winter Krillion theme"
              aria-checked={theme === "christmas"}
              onClick={onToggleTheme}
              className="tactile-press notch-chip inline-flex h-11 min-w-16 items-center justify-center border border-line-strong bg-surface px-3 text-xs font-semibold text-fg"
            >
              {theme === "christmas" ? "On" : "Off"}
            </button>
          </div>

          {/* Reduce motion segmented control */}
          <div className="space-y-2 rounded-control border border-line bg-raised p-3">
            <span className="text-sm font-semibold text-fg">Reduce motion</span>
            <div
              role="radiogroup"
              aria-label="Reduce motion"
              className="grid grid-cols-3 gap-1.5"
            >
              {MOTION_OPTIONS.map((opt) => {
                const active = motionPref === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onSelectMotion(opt.id)}
                    className={`tactile-press notch-chip h-11 border text-xs font-semibold ${
                      active
                        ? "border-gold bg-overlay text-gold"
                        : "border-line-strong bg-surface text-fg-secondary hover:text-fg"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Primary & Quit actions */}
          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={handleClose}
              className="btn btn-primary h-12 w-full"
            >
              <span className="btn-face px-4 text-base">Back to match</span>
            </button>
            <button
              type="button"
              onClick={() => setConfirmingQuit(true)}
              className="btn btn-secondary h-12 w-full"
            >
              <span className="btn-face px-4 text-base text-danger">
                Quit match
              </span>
            </button>
          </div>
        </div>
      )}
    </Sheet>
  );
}

"use client";

import { useState } from "react";
import { Pause, Play, RotateCcw, Snowflake, Wind } from "lucide-react";
import { GOAL_OUTCOMES, getAnimationsForOutcome, type GoalAnimationId, type ThemeId } from "@/contracts/game";
import type { WalletDevAction } from "@/contracts/gacha";
import { DEFAULT_STAGE_VIEWPORT_CONFIG, type StageState } from "@/contracts/stage";
import type { StageCoverFitResult } from "@/engine/stage/fitStage";
import { GOAL_OUTCOME_TOKENS, tintedChipBackground } from "@/ui/tokens";

const STORAGE_KEY = "fk-debug-drawer";
const controlClass = "tactile-press inline-flex h-8 items-center gap-1 rounded-control border border-line-strong bg-raised px-2 text-xs font-semibold text-fg";

interface StageDebugDrawerProps {
  readonly fit: StageCoverFitResult | null;
  readonly liftPx: number;
  readonly stageState: StageState;
  readonly canPreview: boolean;
  readonly theme: ThemeId;
  readonly reducedMotion: boolean;
  readonly safeZones: boolean;
  readonly onToggleSafeZones: () => void;
  readonly onToggleTheme: () => void;
  readonly onToggleMotion: () => void;
  readonly onTogglePause: () => void;
  readonly onReset: () => void;
  readonly onPreview: (animationId: GoalAnimationId) => void;
  readonly onWalletAction?: (action: WalletDevAction) => void;
}

const WALLET_ACTIONS: readonly { readonly action: WalletDevAction; readonly label: string }[] = [
  { action: "unlock_all", label: "Unlock all skins" },
  { action: "add_coins", label: "+1,000 coins, +500 shards" },
  { action: "reset", label: "Reset wallet" },
];

export function StageDebugDrawer({
  fit, liftPx, stageState, canPreview, theme, reducedMotion, safeZones,
  onToggleSafeZones, onToggleTheme, onToggleMotion, onTogglePause, onReset, onPreview, onWalletAction,
}: StageDebugDrawerProps) {
  const [expanded, setExpanded] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) === "1";
    } catch {
      return false;
    }
  });
  const toggleDrawer = () => {
    setExpanded(!expanded);
    try {
      localStorage.setItem(STORAGE_KEY, expanded ? "0" : "1");
    } catch {
      // The drawer still works when storage is unavailable.
    }
  };
  const crop = fit ? Math.max(0, fit.window.y) : 0;
  const overscan = fit
    ? Math.max(0, fit.window.y + fit.window.height - DEFAULT_STAGE_VIEWPORT_CONFIG.logicalHeight)
    : 0;
  const prescale = fit ? fit.backbufferWidth / fit.window.width : 0;
  const PauseIcon = stageState.isPaused ? Play : Pause;

  return (
    <aside className="stage-debug" data-testid="debug-sandbox" data-expanded={expanded}>
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls="fk-debug-controls"
        onClick={toggleDrawer}
        className="tactile-press notch-chip border border-gold bg-raised px-2 py-1 font-display text-display-1 text-gold"
      >
        DEBUG {expanded ? "▾" : "▸"}
      </button>
      {expanded ? (
        <div id="fk-debug-controls" className="space-y-2.5 pt-2">
          <p className="tabular text-fg-secondary">
            {stageState.rendererBackend.toUpperCase()} · <span className="text-emerald">{stageState.fps} FPS</span>
          </p>
          {fit ? (
            <p className="tabular text-fg-secondary" data-testid="debug-stage-fit">
              {fit.mode} · s {fit.cssScale.toFixed(3)} · D {fit.devicePerArtPx.toFixed(3)} · kBuf {prescale}
              <br />
              Window {fit.window.x}, {fit.window.y} · {fit.window.width}×{fit.window.height} · crop↑ {crop} · pitch↓ {overscan}
              <br />
              P2 {fit.constraints.p2 ? "✓" : "✗"} · P3 {fit.constraints.p3 ? "✓" : "✗"} · banner k {fit.bannerK} · lift {Math.round(liftPx)}px
            </p>
          ) : null}

          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={onToggleSafeZones} aria-pressed={safeZones} className={controlClass}>
              Safe zones
            </button>
            <button type="button" onClick={onToggleTheme} className={controlClass}>
              <Snowflake className="h-3.5 w-3.5" aria-hidden="true" />
              {theme === "christmas" ? "Christmas" : "Matchday"}
            </button>
            <button type="button" onClick={onToggleMotion} className={controlClass}>
              <Wind className="h-3.5 w-3.5" aria-hidden="true" />
              Reduced: {reducedMotion ? "On" : "Off"}
            </button>
            <button type="button" onClick={onTogglePause} disabled={!canPreview} className={controlClass}>
              <PauseIcon className="h-3.5 w-3.5" aria-hidden="true" />
              {stageState.isPaused ? "Resume" : "Pause"}
            </button>
            <button type="button" onClick={onReset} disabled={!canPreview} className={controlClass}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Reset
            </button>
          </div>

          {onWalletAction ? (
            <div className="flex flex-wrap gap-1.5">
              {WALLET_ACTIONS.map(({ action, label }) => (
                <button key={action} type="button" onClick={() => onWalletAction(action)} className={controlClass}>{label}</button>
              ))}
            </div>
          ) : null}

          <div className="space-y-1.5">
            {GOAL_OUTCOMES.map((outcome) => {
              const token = GOAL_OUTCOME_TOKENS[outcome];
              return (
                <div key={outcome} className="grid grid-cols-[minmax(0,88px)_1fr] items-center gap-1">
                  <span className="font-display text-[11px] uppercase" style={{ color: token.colorVar }}>
                    {token.shortLabel}
                  </span>
                  <div className="grid min-w-0 grid-cols-3 gap-1">
                    {getAnimationsForOutcome(outcome).map((animation) => {
                      const active = stageState.activeAnimationId === animation.id;
                      return (
                        <button
                          key={animation.id}
                          type="button"
                          disabled={!canPreview}
                          onClick={() => onPreview(animation.id)}
                          title={`${animation.label} (${animation.durationMs}ms, impact @${animation.impactAtMs}ms)`}
                          className="tactile-press truncate rounded-control border px-2 py-1 text-left text-[11px] font-semibold transition-colors"
                          style={{
                            color: active ? token.inkVar : token.colorVar,
                            borderColor: token.colorVar,
                            backgroundColor: active ? token.colorVar : tintedChipBackground(token.colorVar),
                          }}
                        >
                          {animation.variant}. {animation.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </aside>
  );
}

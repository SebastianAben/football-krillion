"use client";

import { useEffect, useState } from "react";
import { COUNTDOWN_TOKENS } from "@/ui/tokens";
import { useDeadlineClock } from "./useDeadlineClock";

export interface CountdownBarProps {
  readonly deadlinePerfMs: number | null;
  readonly totalMs: number;
  readonly frozenMsLeft: number | null;
  readonly empty?: boolean;
}

interface BarAnimParams {
  readonly startRightPct: number;
  readonly durationMs: number;
  readonly running: boolean;
  readonly syncKey: number;
}

/**
 * Monotonic countdown bar animating `clip-path: inset(0 X% 0 0)` (NEVER scaleX)
 * so hazard stripes and per-second notch ticks never stretch or squash.
 * See docs/pb02-match-ui-spec.md §0.2 D4 & §1.5.
 */
export function CountdownBar({
  deadlinePerfMs,
  totalMs,
  frozenMsLeft,
  empty = false,
}: CountdownBarProps) {
  const snapshot = useDeadlineClock(deadlinePerfMs, frozenMsLeft);
  const token = COUNTDOWN_TOKENS[snapshot.state];
  const [anim, setAnim] = useState<BarAnimParams>({
    startRightPct: 0,
    durationMs: totalMs,
    running: false,
    syncKey: 0,
  });

  useEffect(() => {
    if (empty || frozenMsLeft !== null || deadlinePerfMs === null || totalMs <= 0) {
      return;
    }

    let rafA = 0;
    let rafB = 0;

    const resync = () => {
      const now =
        typeof performance !== "undefined" ? performance.now() : Date.now();
      const msLeft = Math.max(0, deadlinePerfMs - now);
      const p0 = Math.min(1, Math.max(0, msLeft / totalMs));
      const startRightPct = (1 - p0) * 100;

      setAnim((prev) => ({
        startRightPct,
        durationMs: msLeft,
        running: false,
        syncKey: prev.syncKey + 1,
      }));

      rafA = window.requestAnimationFrame(() => {
        rafB = window.requestAnimationFrame(() => {
          setAnim((prev) => ({
            ...prev,
            running: true,
          }));
        });
      });
    };

    resync();

    const handleVisible = () => {
      if (document.visibilityState === "visible") {
        resync();
      }
    };
    document.addEventListener("visibilitychange", handleVisible);
    window.addEventListener("pageshow", resync);

    return () => {
      window.cancelAnimationFrame(rafA);
      window.cancelAnimationFrame(rafB);
      document.removeEventListener("visibilitychange", handleVisible);
      window.removeEventListener("pageshow", resync);
    };
  }, [empty, deadlinePerfMs, totalMs, frozenMsLeft]);

  const totalSeconds = Math.max(1, Math.round(totalMs / 1000));
  const notchStyle =
    !empty && token.hasNotches
      ? {
          backgroundImage: `repeating-linear-gradient(to right, transparent 0, transparent calc(${
            100 / totalSeconds
          }% - 2px), var(--fk-bg-surface) calc(${
            100 / totalSeconds
          }% - 2px), var(--fk-bg-surface) ${100 / totalSeconds}%)`,
        }
      : undefined;

  let clipPath = "inset(0 100% 0 0)";
  let transition = "none";

  if (!empty) {
    if (frozenMsLeft !== null) {
      const p = totalMs > 0 ? Math.min(1, Math.max(0, frozenMsLeft / totalMs)) : 0;
      clipPath = `inset(0 ${(1 - p) * 100}% 0 0)`;
      transition = "none";
    } else if (deadlinePerfMs !== null) {
      clipPath = anim.running
        ? "inset(0 100% 0 0)"
        : `inset(0 ${anim.startRightPct}% 0 0)`;
      transition = anim.running
        ? `clip-path ${anim.durationMs}ms linear`
        : "none";
    }
  }

  return (
    <div
      data-testid="countdown-bar"
      data-countdown-state={empty ? "empty" : snapshot.state}
      className="relative h-1.5 w-full shrink-0 overflow-hidden bg-overlay lg:h-2"
      aria-hidden="true"
    >
      {/* Fill animated via clip-path (never scaleX, never pulsing) */}
      {!empty ? (
        <div
          key={anim.syncKey}
          data-testid="countdown-bar-fill"
          className={`absolute inset-0 ${
            token.hasHazardStripes ? "clock-critical-stripes" : ""
          }`}
          style={{
            backgroundColor: token.hasHazardStripes ? undefined : token.colorVar,
            clipPath,
            transition,
          }}
        />
      ) : null}

      {/* Per-second static notch ticks rendered on top of the track in warning/critical */}
      {notchStyle ? (
        <div
          className="pointer-events-none absolute inset-0"
          style={notchStyle}
        />
      ) : null}
    </div>
  );
}

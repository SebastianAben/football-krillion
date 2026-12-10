"use client";

import { useEffect, useState } from "react";
import { countdownState, type CountdownState } from "@/ui/tokens";

export interface DeadlineClockSnapshot {
  readonly msLeft: number;
  readonly seconds: number;
  readonly state: CountdownState;
}

/**
 * Computes whole-second display value using Math.ceil so `1` renders at 1 ms left
 * and `0` renders ONLY at <= 0 ms. See docs/pb02-match-ui-spec.md §0.2 D2 & §1.5.
 */
export function computeCountdownSeconds(msLeft: number): number {
  if (!Number.isFinite(msLeft) || msLeft <= 0) {
    return 0;
  }
  return Math.ceil(msLeft / 1000);
}

export function buildDeadlineSnapshot(msLeft: number): DeadlineClockSnapshot {
  const clamped = Number.isFinite(msLeft) ? Math.max(0, msLeft) : 0;
  return {
    msLeft: clamped,
    seconds: computeCountdownSeconds(clamped),
    state: countdownState(clamped),
  };
}

function getPerfNow(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

/**
 * Second-aligned monotonic countdown driven by performance.now().
 * Updates at whole-second boundaries instead of every animation frame.
 */
export function useDeadlineClock(
  deadlinePerfMs: number | null,
  frozenMsLeft: number | null
): DeadlineClockSnapshot {
  const [tickNow, setTickNow] = useState<number>(() => getPerfNow());

  useEffect(() => {
    if (frozenMsLeft !== null || deadlinePerfMs === null) {
      return;
    }

    let timeoutId: number | null = null;
    let cancelled = false;

    const scheduleNext = () => {
      if (cancelled) {
        return;
      }
      const now = getPerfNow();
      setTickNow(now);
      const msLeft = deadlinePerfMs - now;
      if (msLeft <= 0) {
        return;
      }
      const remainder = msLeft % 1000;
      const delay = Math.max(16, (remainder === 0 ? 1000 : remainder) + 4);
      timeoutId = window.setTimeout(scheduleNext, delay);
    };

    scheduleNext();

    const handleResync = () => {
      if (document.visibilityState === "visible") {
        if (timeoutId !== null) {
          window.clearTimeout(timeoutId);
          timeoutId = null;
        }
        scheduleNext();
      }
    };

    document.addEventListener("visibilitychange", handleResync);
    window.addEventListener("pageshow", handleResync);

    return () => {
      cancelled = true;
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
      }
      document.removeEventListener("visibilitychange", handleResync);
      window.removeEventListener("pageshow", handleResync);
    };
  }, [deadlinePerfMs, frozenMsLeft]);

  if (frozenMsLeft !== null) {
    return buildDeadlineSnapshot(frozenMsLeft);
  }
  if (deadlinePerfMs === null) {
    return buildDeadlineSnapshot(0);
  }
  const msLeft = Math.max(0, deadlinePerfMs - tickNow);
  return buildDeadlineSnapshot(msLeft);
}

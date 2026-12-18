"use client";

import { useEffect, useState } from "react";
import {
  diffUtcDays,
  getDailyNumber,
  getNextUtcMidnightMs,
  getUtcDateKey,
} from "@/contracts/daily";

export interface UtcDayClockState {
  readonly todayKey: string;
  readonly dailyNumber: number;
  readonly nextResetAtUtcIso: string;
  readonly offsetMs: number;
}

export interface UtcDayClockReference {
  readonly localReceivedAtMs: number;
  readonly offsetMs: number;
}

/** Use the HTTP clock when it agrees with the status date. Without it, align the UTC days. */
export function getUtcDayClockReference(
  localReceivedAtMs: number,
  serverDailyDateUtc: string,
  serverNowMs?: number
): UtcDayClockReference {
  const offsetMs =
    serverNowMs !== undefined &&
    Number.isFinite(serverNowMs) &&
    getUtcDateKey(serverNowMs) === serverDailyDateUtc
      ? serverNowMs - localReceivedAtMs
      : diffUtcDays(getUtcDateKey(localReceivedAtMs), serverDailyDateUtc) * 86_400_000;
  return { localReceivedAtMs, offsetMs };
}

function readUtcClock(nowMs: number, offsetMs: number): UtcDayClockState {
  const todayKey = getUtcDateKey(nowMs);
  const nextMidnightMs = getNextUtcMidnightMs(nowMs);
  return {
    todayKey,
    dailyNumber: getDailyNumber(todayKey),
    nextResetAtUtcIso: new Date(nextMidnightMs).toISOString(),
    offsetMs,
  };
}

/**
 * Schedules UTC date rollover and resyncs when the tab becomes visible.
 * The Daily card uses the same offset for its own countdown.
 */
export function useUtcDayClock(
  nowFn: () => number = Date.now,
  reference: UtcDayClockReference | null = null,
  initialServerNowMs?: number
): UtcDayClockState {
  const [clock, setClock] = useState(() => ({
    now: initialServerNowMs ?? nowFn(),
    hydrated: false,
  }));
  const [initialOffsetMs] = useState(() =>
    initialServerNowMs === undefined ? 0 : initialServerNowMs - nowFn()
  );
  const offsetMs = reference?.offsetMs ?? initialOffsetMs;

  useEffect(() => {
    let timeoutId: number | null = null;
    let cancelled = false;

    const clearPending = () => {
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
        timeoutId = null;
      }
    };

    const tickAndSchedule = () => {
      if (cancelled) {
        return;
      }
      const now = nowFn();
      setClock({ now, hydrated: true });

      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        clearPending();
        return;
      }

      const alignedNow = now + offsetMs;
      const delayMs = getNextUtcMidnightMs(alignedNow) - alignedNow;
      timeoutId = window.setTimeout(tickAndSchedule, delayMs);
    };

    // Hydrate immediately on client mount
    timeoutId = window.setTimeout(tickAndSchedule, 0);

    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        clearPending();
      } else {
        clearPending();
        tickAndSchedule();
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      cancelled = true;
      clearPending();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [nowFn, offsetMs]);

  // The first client render uses the same instant as the server markup.
  if (!clock.hydrated) {
    return readUtcClock(
      reference ? reference.localReceivedAtMs + offsetMs : clock.now,
      offsetMs
    );
  }
  const localNowMs = Math.max(clock.now, reference?.localReceivedAtMs ?? -Infinity);
  return readUtcClock(localNowMs + offsetMs, offsetMs);
}

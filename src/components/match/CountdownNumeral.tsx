"use client";

import { useEffect, useState } from "react";
import { COUNTDOWN_TOKENS } from "@/ui/tokens";
import { useDeadlineClock } from "./useDeadlineClock";

export interface CountdownNumeralProps {
  readonly deadlinePerfMs: number | null;
  readonly frozenMsLeft: number | null;
  readonly reducedMotion: boolean;
  readonly describedById?: string;
}

/**
 * Whole-second countdown numeral using Math.ceil (`1` at 1ms left, `0` only at <= 0ms).
 * Steps up one display k in critical (<=5s) with a 1 Hz two-color held pulse
 * disabled under reduced motion. See docs/pb02-match-ui-spec.md §1.5.
 */
export function CountdownNumeral({
  deadlinePerfMs,
  frozenMsLeft,
  reducedMotion,
  describedById,
}: CountdownNumeralProps) {
  const snapshot = useDeadlineClock(deadlinePerfMs, frozenMsLeft);
  const token = COUNTDOWN_TOKENS[snapshot.state];
  const isCritical = snapshot.state === "critical";
  const shouldPulse =
    isCritical && !reducedMotion && frozenMsLeft === null && snapshot.msLeft > 0;

  const [pulseHigh, setPulseHigh] = useState(false);

  useEffect(() => {
    if (!shouldPulse) {
      const off = window.setTimeout(() => setPulseHigh(false), 0);
      return () => window.clearTimeout(off);
    }

    const start = window.setTimeout(() => setPulseHigh(false), 0);
    const interval = window.setInterval(() => {
      setPulseHigh((prev) => !prev);
    }, 500);

    return () => {
      window.clearTimeout(start);
      window.clearInterval(interval);
    };
  }, [shouldPulse, snapshot.seconds]);

  const color =
    shouldPulse && pulseHigh ? "var(--fk-text-primary)" : token.colorVar;

  const sizeClass = isCritical
    ? "text-display-3 lg:text-display-4"
    : "text-display-2 lg:text-display-3";

  const bucketedSeconds =
    snapshot.seconds <= 5
      ? snapshot.seconds
      : Math.ceil(snapshot.seconds / 5) * 5;

  return (
    <>
      <span
        data-testid="countdown-numeral"
        data-countdown-state={snapshot.state}
        aria-hidden="true"
        className={`countdown-numeral tabular font-display inline-flex h-8 w-12 shrink-0 items-center justify-end overflow-visible leading-none lg:h-12 lg:w-16 ${sizeClass}`}
        style={{ color }}
      >
        {snapshot.seconds}
      </span>
      {describedById ? (
        <span id={describedById} className="sr-only">
          {bucketedSeconds === 1
            ? "1 second left"
            : `${bucketedSeconds} seconds left`}
        </span>
      ) : null}
    </>
  );
}

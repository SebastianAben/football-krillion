"use client";

import { useEffect, useState } from "react";

export interface PreviewRingProps {
  readonly endsAtPerfMs: number | null;
  readonly durationMs: number;
}

const RING_RADIUS = 8;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function PreviewRing({ endsAtPerfMs, durationMs }: PreviewRingProps) {
  const [animState, setAnimState] = useState<{
    readonly startOffset: number;
    readonly remainingMs: number;
    readonly running: boolean;
  }>({
    startOffset: RING_CIRCUMFERENCE,
    remainingMs: durationMs,
    running: false,
  });

  useEffect(() => {
    if (endsAtPerfMs === null || durationMs <= 0) {
      return;
    }

    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    const remaining = Math.max(0, endsAtPerfMs - now);
    const elapsedFraction = Math.min(1, Math.max(0, 1 - remaining / durationMs));
    const initialOffset = RING_CIRCUMFERENCE * (1 - elapsedFraction);

    let frame2: number | undefined;
    const frame1 = window.requestAnimationFrame(() => {
      setAnimState({
        startOffset: initialOffset,
        remainingMs: remaining,
        running: false,
      });
      frame2 = window.requestAnimationFrame(() => {
        setAnimState({
          startOffset: initialOffset,
          remainingMs: remaining,
          running: true,
        });
      });
    });

    return () => {
      window.cancelAnimationFrame(frame1);
      if (frame2 !== undefined) window.cancelAnimationFrame(frame2);
    };
  }, [endsAtPerfMs, durationMs]);

  return (
    <div className="inline-flex items-center gap-1.5" aria-hidden="true">
      <svg
        width="20"
        height="20"
        viewBox="0 0 20 20"
        className="-rotate-90 shrink-0"
      >
        <circle
          cx="10"
          cy="10"
          r={RING_RADIUS}
          fill="none"
          stroke="var(--fk-bg-overlay)"
          strokeWidth="2"
        />
        <circle
          cx="10"
          cy="10"
          r={RING_RADIUS}
          fill="none"
          stroke="var(--fk-text-secondary)"
          strokeWidth="2"
          strokeDasharray={RING_CIRCUMFERENCE}
          strokeDashoffset={animState.running ? 0 : animState.startOffset}
          style={{
            transition: animState.running
              ? `stroke-dashoffset ${animState.remainingMs}ms linear`
              : "none",
          }}
        />
      </svg>
      <span className="text-sm font-semibold text-fg-secondary">
        Get ready…
      </span>
    </div>
  );
}

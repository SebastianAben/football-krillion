"use client";

import { GOAL_TIER_TOKENS } from "@/ui/tokens";
import type { ShotEntry } from "./useMatchFlow";

export interface HeatColumnProps {
  readonly entry: ShotEntry;
  readonly size: "hud" | "hudLg" | "strip";
}

const STEPS_TOP_TO_BOTTOM = [5, 4, 3, 2, 1] as const;

const SIZE_SPEC = {
  hud: { colWidth: 6, stepHeight: 3, crossSize: 5 },
  hudLg: { colWidth: 8, stepHeight: 4, crossSize: 7 },
  strip: { colWidth: 12, stepHeight: 5, crossSize: 9 },
} as const;

export function HeatColumn({ entry, size }: HeatColumnProps) {
  const spec = SIZE_SPEC[size];
  const totalHeight = spec.stepHeight * 5;

  if (entry.status === "miss") {
    return (
      <span
        className="relative inline-flex flex-col items-center justify-end"
        style={{ width: spec.colWidth, height: totalHeight }}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 5 5"
          width={spec.crossSize}
          height={spec.crossSize}
          shapeRendering="crispEdges"
          className="text-fg-muted"
        >
          <rect x="0" y="0" width="1" height="1" fill="currentColor" />
          <rect x="4" y="0" width="1" height="1" fill="currentColor" />
          <rect x="1" y="1" width="1" height="1" fill="currentColor" />
          <rect x="3" y="1" width="1" height="1" fill="currentColor" />
          <rect x="2" y="2" width="1" height="1" fill="currentColor" />
          <rect x="1" y="3" width="1" height="1" fill="currentColor" />
          <rect x="3" y="3" width="1" height="1" fill="currentColor" />
          <rect x="0" y="4" width="1" height="1" fill="currentColor" />
          <rect x="4" y="4" width="1" height="1" fill="currentColor" />
        </svg>
      </span>
    );
  }

  const filledPips =
    entry.status === "goal" ? GOAL_TIER_TOKENS[entry.tier].pips : 0;
  const fillColor =
    entry.status === "goal"
      ? GOAL_TIER_TOKENS[entry.tier].colorVar
      : "transparent";
  const borderColor =
    entry.status === "current"
      ? "var(--fk-gold)"
      : entry.status === "goal"
        ? fillColor
        : "var(--fk-border-strong)";

  return (
    <span
      className="relative inline-flex flex-col justify-between"
      style={{
        width: spec.colWidth,
        height: totalHeight,
        border: `1px solid ${borderColor}`,
      }}
      aria-hidden="true"
    >
      {STEPS_TOP_TO_BOTTOM.map((step) => {
        const filled = step <= filledPips;
        return (
          <span
            key={step}
            className="block w-full"
            style={{
              height: spec.stepHeight,
              backgroundColor: filled ? fillColor : "transparent",
            }}
          />
        );
      })}
      {entry.status === "current" ? (
        <span
          className="absolute -bottom-1 left-0 right-0 h-[2px]"
          style={{ backgroundColor: "var(--fk-gold)" }}
        />
      ) : null}
    </span>
  );
}

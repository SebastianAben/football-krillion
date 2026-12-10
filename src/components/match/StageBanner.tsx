"use client";

import type { GoalAnimationId, GoalOutcome } from "@/contracts/game";
import { GOAL_OUTCOME_TOKENS } from "@/ui/tokens";
import {
  bannerKForStage,
  bannerScaleClass,
  resolveBannerTitle,
} from "./bannerFit";
import { GoalPips } from "./GoalPips";

export interface StageBannerProps {
  readonly outcome: GoalOutcome;
  readonly animationId: GoalAnimationId;
  readonly stageCssWidth: number;
  readonly visible: boolean;
}

/**
 * Goal / Miss celebration plate rendered in the stage DOM overlay slot.
 * Uses a single uniform display k per stage width and letter-spacing: 0.
 * See docs/pb02-match-ui-spec.md §1.6.
 */
export function StageBanner({
  outcome,
  animationId,
  stageCssWidth,
  visible,
}: StageBannerProps) {
  const token = GOAL_OUTCOME_TOKENS[outcome];
  const title = resolveBannerTitle(outcome, animationId);
  const k = bannerKForStage(stageCssWidth);
  const scaleClass = bannerScaleClass(k);
  const topInsetClass = stageCssWidth >= 640 ? "top-4 px-4" : "top-2 px-2";

  return (
    <div
      aria-hidden="true"
      data-testid="stage-banner"
      data-banner-k={k}
      className={`motion-move pointer-events-none absolute inset-x-0 flex justify-center transition-[opacity,transform] duration-[220ms] ease-[var(--ease-out)] ${topInsetClass} ${
        visible ? "scale-100 opacity-100" : "scale-[0.94] opacity-0"
      }`}
    >
      <div
        className="notch-panel border px-4 py-2 text-center"
        style={{
          backgroundColor: "var(--fk-scrim)",
          borderColor: token.colorVar,
        }}
      >
        <div className="mb-1 flex justify-center">
          <GoalPips outcome={outcome} size={k >= 4 ? "md" : "sm"} />
        </div>
        <p
          data-testid="stage-banner-title"
          className={`font-display wordmark-shadow whitespace-nowrap uppercase ${scaleClass}`}
          style={{ color: token.colorVar }}
        >
          {title}
        </p>
      </div>
    </div>
  );
}

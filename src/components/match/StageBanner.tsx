"use client";

import type { GoalAnimationId, GoalOutcome } from "@/contracts/game";
import { GOAL_OUTCOME_TOKENS } from "@/ui/tokens";
import {
  bannerScaleClass,
  resolveBannerTitle,
} from "./bannerFit";
import { GoalPips } from "./GoalPips";

export interface StageBannerProps {
  readonly outcome: GoalOutcome;
  readonly animationId: GoalAnimationId;
  readonly bannerK: 2 | 3 | 4;
  readonly visible: boolean;
}

/**
 * Goal or miss celebration plate in the stage overlay.
 * Uses a single uniform display k per stage width and letter-spacing: 0.
 * See docs/pb05a-fullscreen-stage-ui-spec.md §7.1.
 */
export function StageBanner({
  outcome,
  animationId,
  bannerK,
  visible,
}: StageBannerProps) {
  const token = GOAL_OUTCOME_TOKENS[outcome];
  const title = resolveBannerTitle(outcome, animationId);
  // The fit solver reserves the largest safe scale. Cap the actual plate
  // below that maximum to leave room for raised hands during the 2× zoom.
  const k = bannerK === 4 ? 3 : bannerK;
  const scaleClass = bannerScaleClass(k);

  return (
    <div
      aria-hidden="true"
      data-testid="stage-banner"
      data-banner-k={k}
      data-visible={visible}
      className="stage-banner pointer-events-none absolute inset-x-0 flex justify-center"
    >
      <div
        className="notch-panel border px-3 py-1 text-center"
        style={{
          backgroundColor: "var(--fk-scrim)",
          borderColor: token.colorVar,
        }}
      >
        <div className="flex justify-center">
          <GoalPips outcome={outcome} size={k === 3 ? "md" : "sm"} />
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

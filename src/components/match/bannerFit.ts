import {
  GOAL_ANIMATIONS,
  type GoalAnimationId,
  type GoalOutcome,
} from "@/contracts/game";
import { STAGE_BANNER_HEIGHTS } from "@/engine/stage/fitStage";
import { GOAL_OUTCOME_TOKENS, GOAL_TIER_TOKENS } from "@/ui/tokens";

/**
 * Width of the widest banner string ("OFF THE WOODWORK!") measured in Jersey 10
 * font pixels (1 font px = 1 CSS px at k=1). See docs/pb02-match-ui-spec.md §1.6.
 */
export const WIDEST_BANNER_FONT_PX = 124;

export type BannerDisplayScale = 2 | 3 | 4;

export const MISS_BANNER_TITLE_BY_ANIMATION = {
  miss_fingertip_save: "SAVED!",
  miss_hit_the_woodwork: "OFF THE WOODWORK!",
  miss_skied_over_the_bar: "OVER THE BAR!",
} as const satisfies Record<
  "miss_fingertip_save" | "miss_hit_the_woodwork" | "miss_skied_over_the_bar",
  string
>;

/**
 * Resolves the authoritative banner title for any goal or miss animation.
 * Misses resolve strictly per animationId so all three miss titles display distinctly.
 */
export function resolveBannerTitle(
  outcome: GoalOutcome,
  animationId: GoalAnimationId
): string {
  if (outcome === "miss") {
    if (animationId in MISS_BANNER_TITLE_BY_ANIMATION) {
      return MISS_BANNER_TITLE_BY_ANIMATION[
        animationId as keyof typeof MISS_BANNER_TITLE_BY_ANIMATION
      ];
    }
    return GOAL_ANIMATIONS[animationId]?.bannerTitle ?? GOAL_OUTCOME_TOKENS.miss.label;
  }
  return GOAL_TIER_TOKENS[outcome].label;
}

/**
 * Picks a uniform Jersey 10 scale using the visible stage width in CSS pixels.
 * An optional height budget can step the scale down to the minimum of 2.
 */
export function bannerKForStage(visibleWidth: number, maxHeight = Infinity): BannerDisplayScale {
  if (!Number.isFinite(visibleWidth) || visibleWidth <= 0) return 2;
  const inset = visibleWidth < 640 ? 8 : 16;
  const budget = visibleWidth - 2 * inset - 2 * 16 - 4;
  if (budget >= 4 * WIDEST_BANNER_FONT_PX && maxHeight >= STAGE_BANNER_HEIGHTS[4]) return 4;
  if (budget >= 3 * WIDEST_BANNER_FONT_PX && maxHeight >= STAGE_BANNER_HEIGHTS[3]) return 3;
  return 2;
}

export function bannerScaleClass(k: BannerDisplayScale): string {
  switch (k) {
    case 4:
      return "text-display-4";
    case 3:
      return "text-display-3";
    case 2:
    default:
      return "text-display-2";
  }
}

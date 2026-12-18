import type { GoalOutcome, GoalTier, SkinRarity } from "@/contracts";

import { resolveStageLayoutInsets } from "@/engine/stage/fitStage";

export const Z_LAYERS = {
  stage: 0,
  stageOverlay: 10,
  page: 15,
  hud: 20,
  dock: 25,
  nav: 40,
  debug: 45,
  sheet: 50,
  toast: 60,
} as const;

export const STAGE_LAYOUT_INSETS = resolveStageLayoutInsets;
export { STAGE_ANSWERING_RECT, STAGE_PROTECTED_RECT } from "@/engine/stage/fitStage";

export function readStageLayoutInsets(element: HTMLElement, width: number, height: number) {
  const styles = getComputedStyle(element);
  return resolveStageLayoutInsets(
    width,
    height,
    parseFloat(styles.getPropertyValue("--fk-safe-top")) || 0,
    parseFloat(styles.getPropertyValue("--fk-safe-bottom")) || 0
  );
}

export interface GoalTierTokenSpec {
  readonly tier: GoalTier;
  readonly colorVar: string;
  readonly label: string;
  readonly shortLabel: string;
  readonly points: number;
  readonly pips: 1 | 2 | 3 | 4 | 5;
  readonly inkVar: string;
}

export interface GoalOutcomeTokenSpec {
  readonly outcome: GoalOutcome;
  readonly colorVar: string;
  readonly label: string;
  readonly shortLabel: string;
  readonly points: number;
  readonly pips: 0 | 1 | 2 | 3 | 4 | 5;
  readonly inkVar: string;
}

export interface SkinRarityTokenSpec {
  readonly rarity: SkinRarity;
  readonly colorVar: string;
  readonly name: string;
  readonly label: string;
  readonly glyph: "■" | "◆" | "▲" | "★" | "✦";
  readonly frameTreatment: "solid-1" | "solid-2" | "bevel-2" | "studs-2" | "prism-2";
  readonly hasGradientFrame: boolean;
}

export type CountdownState = "safe" | "warning" | "critical";

export interface CountdownTokenSpec {
  readonly state: CountdownState;
  readonly colorVar: string;
  readonly hasNotches: boolean;
  readonly hasHazardStripes: boolean;
  readonly announcement: string | null;
}

export const GOAL_TIER_COLOR = {
  tap_in: "var(--fk-tier-tap-in)",
  inside_box: "var(--fk-tier-inside-box)",
  outside_box: "var(--fk-tier-outside-box)",
  screamer: "var(--fk-tier-screamer)",
  half_field: "var(--fk-tier-half-field)",
} as const satisfies Record<GoalTier, string>;

export const GOAL_TIER_TOKENS = {
  tap_in: {
    tier: "tap_in",
    colorVar: GOAL_TIER_COLOR.tap_in,
    label: "TAP IN!",
    shortLabel: "Tap In",
    points: 10,
    pips: 1,
    inkVar: "var(--fk-bg-base)",
  },
  inside_box: {
    tier: "inside_box",
    colorVar: GOAL_TIER_COLOR.inside_box,
    label: "INSIDE THE BOX!",
    shortLabel: "Inside the Box",
    points: 25,
    pips: 2,
    inkVar: "var(--fk-bg-base)",
  },
  outside_box: {
    tier: "outside_box",
    colorVar: GOAL_TIER_COLOR.outside_box,
    label: "OUTSIDE THE BOX!",
    shortLabel: "Outside the Box",
    points: 50,
    pips: 3,
    inkVar: "var(--fk-bg-base)",
  },
  screamer: {
    tier: "screamer",
    colorVar: GOAL_TIER_COLOR.screamer,
    label: "SCREAMER!",
    shortLabel: "Screamer",
    points: 75,
    pips: 4,
    inkVar: "var(--fk-bg-base)",
  },
  half_field: {
    tier: "half_field",
    colorVar: GOAL_TIER_COLOR.half_field,
    label: "HALF FIELD SHOT!",
    shortLabel: "Half Field Shot",
    points: 100,
    pips: 5,
    inkVar: "var(--fk-bg-base)",
  },
} as const satisfies Record<GoalTier, GoalTierTokenSpec>;

export const GOAL_OUTCOME_TOKENS = {
  tap_in: { ...GOAL_TIER_TOKENS.tap_in, outcome: "tap_in" },
  inside_box: { ...GOAL_TIER_TOKENS.inside_box, outcome: "inside_box" },
  outside_box: { ...GOAL_TIER_TOKENS.outside_box, outcome: "outside_box" },
  screamer: { ...GOAL_TIER_TOKENS.screamer, outcome: "screamer" },
  half_field: { ...GOAL_TIER_TOKENS.half_field, outcome: "half_field" },
  miss: {
    outcome: "miss",
    colorVar: "var(--fk-text-muted)",
    label: "SAVED!",
    shortLabel: "No Goal",
    points: 0,
    pips: 0,
    inkVar: "var(--fk-bg-base)",
  },
} as const satisfies Record<GoalOutcome, GoalOutcomeTokenSpec>;

export const RARITY_COLOR = {
  C: "var(--fk-rarity-c)",
  R: "var(--fk-rarity-r)",
  SR: "var(--fk-rarity-sr)",
  SSR: "var(--fk-rarity-ssr)",
  UR: "var(--fk-rarity-ur)",
} as const satisfies Record<SkinRarity, string>;

export const SKIN_RARITY_TOKENS = {
  C: {
    rarity: "C",
    colorVar: RARITY_COLOR.C,
    name: "Common",
    label: "Common (C)",
    glyph: "■",
    frameTreatment: "solid-1",
    hasGradientFrame: false,
  },
  R: {
    rarity: "R",
    colorVar: RARITY_COLOR.R,
    name: "Rare",
    label: "Rare (R)",
    glyph: "◆",
    frameTreatment: "solid-2",
    hasGradientFrame: false,
  },
  SR: {
    rarity: "SR",
    colorVar: RARITY_COLOR.SR,
    name: "Epic",
    label: "Epic (SR)",
    glyph: "▲",
    frameTreatment: "bevel-2",
    hasGradientFrame: false,
  },
  SSR: {
    rarity: "SSR",
    colorVar: RARITY_COLOR.SSR,
    name: "Legendary",
    label: "Legendary (SSR)",
    glyph: "★",
    frameTreatment: "studs-2",
    hasGradientFrame: false,
  },
  UR: {
    rarity: "UR",
    colorVar: RARITY_COLOR.UR,
    name: "Mythic",
    label: "Mythic (UR)",
    glyph: "✦",
    frameTreatment: "prism-2",
    hasGradientFrame: true,
  },
} as const satisfies Record<SkinRarity, SkinRarityTokenSpec>;

export const COUNTDOWN_COLOR = {
  safe: "var(--fk-clock-safe)",
  warning: "var(--fk-clock-warning)",
  critical: "var(--fk-clock-critical)",
} as const satisfies Record<CountdownState, string>;

export const COUNTDOWN_TOKENS = {
  safe: {
    state: "safe",
    colorVar: COUNTDOWN_COLOR.safe,
    hasNotches: false,
    hasHazardStripes: false,
    announcement: null,
  },
  warning: {
    state: "warning",
    colorVar: COUNTDOWN_COLOR.warning,
    hasNotches: true,
    hasHazardStripes: false,
    announcement: "10 seconds",
  },
  critical: {
    state: "critical",
    colorVar: COUNTDOWN_COLOR.critical,
    hasNotches: true,
    hasHazardStripes: true,
    announcement: "5 seconds",
  },
} as const satisfies Record<CountdownState, CountdownTokenSpec>;

export function countdownState(msLeft: number): CountdownState {
  if (msLeft > 10_000) {
    return "safe";
  }
  if (msLeft > 5_000) {
    return "warning";
  }
  return "critical";
}

export function getCountdownToken(msLeft: number): CountdownTokenSpec {
  return COUNTDOWN_TOKENS[countdownState(msLeft)];
}

/**
 * Computes the WCAG-verified 14% tinted chip fill per docs/design-system.md §3.5.
 */
export function tintedChipBackground(colorVar: string): string {
  return `color-mix(in srgb, ${colorVar} 14%, var(--fk-bg-raised))`;
}

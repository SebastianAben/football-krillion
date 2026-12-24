export type GameMode = "daily" | "casual" | "ranked";

export const GAME_MODES: readonly GameMode[] = [
  "daily",
  "casual",
  "ranked",
] as const;

export type ThemeId = "matchday" | "christmas";

export const THEME_IDS: readonly ThemeId[] = ["matchday", "christmas"] as const;

export type GoalTier =
  | "tap_in"
  | "inside_box"
  | "outside_box"
  | "screamer"
  | "half_field";

export const GOAL_TIERS: readonly GoalTier[] = [
  "tap_in",
  "inside_box",
  "outside_box",
  "screamer",
  "half_field",
] as const;

export type GoalOutcome = GoalTier | "miss";

export const GOAL_OUTCOMES: readonly GoalOutcome[] = [
  ...GOAL_TIERS,
  "miss",
] as const;

export type GoalAnimationVariant = 1 | 2 | 3;

export type GoalAnimationId =
  | "tap_in_back_post"
  | "tap_in_rebound_poach"
  | "tap_in_goal_line_walk_in"
  | "inside_box_near_post_drive"
  | "inside_box_penalty_finesse"
  | "inside_box_acrobatic_header_chip"
  | "outside_box_top_bins_curler"
  | "outside_box_dipping_knuckleball"
  | "outside_box_edge_half_volley"
  | "screamer_30_yard_thunderbastard"
  | "screamer_bicycle_scorpion_kick"
  | "screamer_banana_trivela_rocket"
  | "half_field_center_circle_lob"
  | "half_field_halfway_meteor_strike"
  | "half_field_no_look_rabona_wonder"
  | "miss_fingertip_save"
  | "miss_hit_the_woodwork"
  | "miss_skied_over_the_bar";

export type CameraPreset =
  | "close_box"
  | "penalty_arc"
  | "long_range"
  | "dramatic_shake"
  | "full_pitch_pan";

export interface GoalAnimationMetadata {
  readonly id: GoalAnimationId;
  readonly outcome: GoalOutcome;
  readonly variant: GoalAnimationVariant;
  readonly isGoal: boolean;
  readonly label: string;
  readonly bannerTitle: string;
  readonly description: string;
  readonly durationMs: number;
  readonly impactAtMs: number;
  readonly cameraPreset: CameraPreset;
  readonly supportsChristmasFx: boolean;
}

export interface GoalTierMetadata {
  readonly tier: GoalTier;
  readonly rarityLabel: string;
  readonly goalName: string;
  readonly bannerTitle: string;
  readonly basePoints: number;
}

export const GOAL_TIER_BASE_POINTS: Readonly<Record<GoalTier, number>> = {
  tap_in: 10,
  inside_box: 25,
  outside_box: 50,
  screamer: 75,
  half_field: 100,
} as const;

export const GOAL_OUTCOME_BASE_POINTS: Readonly<Record<GoalOutcome, number>> = {
  ...GOAL_TIER_BASE_POINTS,
  miss: 0,
} as const;

export const GOAL_TIER_METADATA: Readonly<Record<GoalTier, GoalTierMetadata>> =
  {
    tap_in: {
      tier: "tap_in",
      rarityLabel: "Common",
      goalName: "Tap In",
      bannerTitle: "TAP IN!",
      basePoints: GOAL_TIER_BASE_POINTS.tap_in,
    },
    inside_box: {
      tier: "inside_box",
      rarityLabel: "Uncommon",
      goalName: "Inside the Box",
      bannerTitle: "INSIDE THE BOX!",
      basePoints: GOAL_TIER_BASE_POINTS.inside_box,
    },
    outside_box: {
      tier: "outside_box",
      rarityLabel: "Rare",
      goalName: "Outside the Box",
      bannerTitle: "OUTSIDE THE BOX!",
      basePoints: GOAL_TIER_BASE_POINTS.outside_box,
    },
    screamer: {
      tier: "screamer",
      rarityLabel: "Very Rare",
      goalName: "Screamer",
      bannerTitle: "SCREAMER!",
      basePoints: GOAL_TIER_BASE_POINTS.screamer,
    },
    half_field: {
      tier: "half_field",
      rarityLabel: "One in a Krillion",
      goalName: "Half Field Shot",
      bannerTitle: "HALF FIELD SHOT!",
      basePoints: GOAL_TIER_BASE_POINTS.half_field,
    },
  } as const;

export const GOAL_ANIMATIONS: Readonly<
  Record<GoalAnimationId, GoalAnimationMetadata>
> = {
  tap_in_back_post: {
    id: "tap_in_back_post",
    outcome: "tap_in",
    variant: 1,
    isGoal: true,
    label: "Back-Post Tap-In",
    bannerTitle: "TAP IN!",
    description: "Low driven cross tucked cleanly inside the far post.",
    durationMs: 1800,
    impactAtMs: 700,
    cameraPreset: "close_box",
    supportsChristmasFx: false,
  },
  tap_in_rebound_poach: {
    id: "tap_in_rebound_poach",
    outcome: "tap_in",
    variant: 2,
    isGoal: true,
    label: "Rebound Poach",
    bannerTitle: "TAP IN!",
    description: "Keeper parries the first effort and the striker pokes home.",
    durationMs: 1800,
    impactAtMs: 1033,
    cameraPreset: "close_box",
    supportsChristmasFx: false,
  },
  tap_in_goal_line_walk_in: {
    id: "tap_in_goal_line_walk_in",
    outcome: "tap_in",
    variant: 3,
    isGoal: true,
    label: "Goal-Line Walk-In",
    bannerTitle: "TAP IN!",
    description: "Rounds the keeper and rolls the ball over the line.",
    durationMs: 1900,
    impactAtMs: 1300,
    cameraPreset: "close_box",
    supportsChristmasFx: false,
  },
  inside_box_near_post_drive: {
    id: "inside_box_near_post_drive",
    outcome: "inside_box",
    variant: 1,
    isGoal: true,
    label: "Near-Post Low Drive",
    bannerTitle: "INSIDE THE BOX!",
    description: "Crisp low strike rifled inside the near post.",
    durationMs: 2000,
    impactAtMs: 650,
    cameraPreset: "penalty_arc",
    supportsChristmasFx: false,
  },
  inside_box_penalty_finesse: {
    id: "inside_box_penalty_finesse",
    outcome: "inside_box",
    variant: 2,
    isGoal: true,
    label: "Penalty-Spot Finesse",
    bannerTitle: "INSIDE THE BOX!",
    description: "Composed side-foot curler tucked into the bottom corner.",
    durationMs: 2000,
    impactAtMs: 800,
    cameraPreset: "penalty_arc",
    supportsChristmasFx: false,
  },
  inside_box_acrobatic_header_chip: {
    id: "inside_box_acrobatic_header_chip",
    outcome: "inside_box",
    variant: 3,
    isGoal: true,
    label: "Acrobatic Diving Header",
    bannerTitle: "INSIDE THE BOX!",
    description: "Diving header meets the cross and beats the keeper.",
    durationMs: 2100,
    impactAtMs: 850,
    cameraPreset: "penalty_arc",
    supportsChristmasFx: false,
  },
  outside_box_top_bins_curler: {
    id: "outside_box_top_bins_curler",
    outcome: "outside_box",
    variant: 1,
    isGoal: true,
    label: "Top-Bins Curler",
    bannerTitle: "OUTSIDE THE BOX!",
    description: "Bending 22-meter strike whipped into the top corner.",
    durationMs: 2300,
    impactAtMs: 1150,
    cameraPreset: "long_range",
    supportsChristmasFx: true,
  },
  outside_box_dipping_knuckleball: {
    id: "outside_box_dipping_knuckleball",
    outcome: "outside_box",
    variant: 2,
    isGoal: true,
    label: "Dipping Knuckleball",
    bannerTitle: "OUTSIDE THE BOX!",
    description: "Vicious dipping strike that drops late under the crossbar.",
    durationMs: 2300,
    impactAtMs: 1200,
    cameraPreset: "long_range",
    supportsChristmasFx: true,
  },
  outside_box_edge_half_volley: {
    id: "outside_box_edge_half_volley",
    outcome: "outside_box",
    variant: 3,
    isGoal: true,
    label: "Edge-of-Box Half-Volley",
    bannerTitle: "OUTSIDE THE BOX!",
    description: "Chest control on the D followed by a clean half-volley.",
    durationMs: 2400,
    impactAtMs: 1300,
    cameraPreset: "long_range",
    supportsChristmasFx: true,
  },
  screamer_30_yard_thunderbastard: {
    id: "screamer_30_yard_thunderbastard",
    outcome: "screamer",
    variant: 1,
    isGoal: true,
    label: "30-Yard Thunderbastard",
    bannerTitle: "SCREAMER!",
    description: "Blazing rocket crashing in off the underside of the bar.",
    durationMs: 2700,
    impactAtMs: 1000,
    cameraPreset: "dramatic_shake",
    supportsChristmasFx: true,
  },
  screamer_bicycle_scorpion_kick: {
    id: "screamer_bicycle_scorpion_kick",
    outcome: "screamer",
    variant: 2,
    isGoal: true,
    label: "Bicycle / Scorpion Kick",
    bannerTitle: "SCREAMER!",
    description: "Overhead acrobatics with impact freeze-frame and stadium roar.",
    durationMs: 2800,
    impactAtMs: 1133,
    cameraPreset: "dramatic_shake",
    supportsChristmasFx: true,
  },
  screamer_banana_trivela_rocket: {
    id: "screamer_banana_trivela_rocket",
    outcome: "screamer",
    variant: 3,
    isGoal: true,
    label: "Banana Trivela Rocket",
    bannerTitle: "SCREAMER!",
    description: "Outside-of-the-boot screamer swerving violently into the net.",
    durationMs: 2700,
    impactAtMs: 1250,
    cameraPreset: "dramatic_shake",
    supportsChristmasFx: true,
  },
  half_field_center_circle_lob: {
    id: "half_field_center_circle_lob",
    outcome: "half_field",
    variant: 1,
    isGoal: true,
    label: "Center-Circle Lob",
    bannerTitle: "HALF FIELD SHOT!",
    description: "Audacious lob from the center circle with full-pitch camera pan.",
    durationMs: 3400,
    impactAtMs: 2067,
    cameraPreset: "full_pitch_pan",
    supportsChristmasFx: true,
  },
  half_field_halfway_meteor_strike: {
    id: "half_field_halfway_meteor_strike",
    outcome: "half_field",
    variant: 2,
    isGoal: true,
    label: "Halfway Meteor Strike",
    bannerTitle: "HALF FIELD SHOT!",
    description: "Charged aura strike ripping across the stadium with fireworks.",
    durationMs: 3500,
    impactAtMs: 1867,
    cameraPreset: "full_pitch_pan",
    supportsChristmasFx: true,
  },
  half_field_no_look_rabona_wonder: {
    id: "half_field_no_look_rabona_wonder",
    outcome: "half_field",
    variant: 3,
    isGoal: true,
    label: "No-Look / Rabona Wonder",
    bannerTitle: "HALF FIELD SHOT!",
    description: "Legendary halfway-line rabona with dramatic zoom and banner.",
    durationMs: 3500,
    impactAtMs: 2267,
    cameraPreset: "full_pitch_pan",
    supportsChristmasFx: true,
  },
  miss_fingertip_save: {
    id: "miss_fingertip_save",
    outcome: "miss",
    variant: 1,
    isGoal: false,
    label: "Fingertip Save",
    bannerTitle: "SAVED!",
    description: "Goalkeeper stretches at full length to tip the shot wide.",
    durationMs: 1700,
    impactAtMs: 700,
    cameraPreset: "penalty_arc",
    supportsChristmasFx: false,
  },
  miss_hit_the_woodwork: {
    id: "miss_hit_the_woodwork",
    outcome: "miss",
    variant: 2,
    isGoal: false,
    label: "Hit the Woodwork",
    bannerTitle: "OFF THE WOODWORK!",
    description: "Rattles the post and bounces clear of the goal line.",
    durationMs: 1700,
    impactAtMs: 620,
    cameraPreset: "penalty_arc",
    supportsChristmasFx: false,
  },
  miss_skied_over_the_bar: {
    id: "miss_skied_over_the_bar",
    outcome: "miss",
    variant: 3,
    isGoal: false,
    label: "Skied Over the Bar",
    bannerTitle: "OVER THE BAR!",
    description: "Leans back and sends the ball sailing into the upper stand.",
    durationMs: 1700,
    impactAtMs: 1000,
    cameraPreset: "penalty_arc",
    supportsChristmasFx: false,
  },
} as const;

export const GOAL_ANIMATION_LIST: readonly GoalAnimationMetadata[] =
  Object.values(GOAL_ANIMATIONS);

export const MATCH_CONFIG = {
  promptsPerMatch: 7,
  previewDurationMs: 3000,
  answerDurationMs: 25000,
  serverLatencyToleranceMs: 1500,
  maxAnswerLength: 200,
  maxReportNoteLength: 1000,
  maxBasePointsPerPrompt: GOAL_TIER_BASE_POINTS.half_field,
  maxBaseMatchScore: 7 * GOAL_TIER_BASE_POINTS.half_field,
} as const;

export function getAnimationsForOutcome(
  outcome: GoalOutcome
): readonly GoalAnimationMetadata[] {
  return GOAL_ANIMATION_LIST.filter((anim) => anim.outcome === outcome);
}

export function getMaxBaseMatchScore(): number {
  return MATCH_CONFIG.promptsPerMatch * MATCH_CONFIG.maxBasePointsPerPrompt;
}

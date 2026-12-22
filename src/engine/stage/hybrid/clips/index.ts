/**
 * PB05c per-clip squad specs. S3 re-authors #7 and #10; waves S6-S9 add the other 16 clips, at
 * which point this becomes a full `Record<GoalAnimationId, ClipSquadSpec>` (a missing clip is
 * then a compile error, spec §4.1).
 */
import type { GoalAnimationId } from "@/contracts/game";
import type { ClipSquadSpec } from "../squadTypes";
import { TAP_IN_BACK_POST_SQUAD } from "./tapInBackPost";
import { TAP_IN_GOAL_LINE_WALK_IN_SQUAD } from "./tapInGoalLineWalkIn";
import { TAP_IN_REBOUND_POACH_SQUAD } from "./tapInReboundPoach";
import { INSIDE_BOX_NEAR_POST_DRIVE_SQUAD } from "./insideBoxNearPostDrive";
import { INSIDE_BOX_PENALTY_FINESSE_SQUAD } from "./insideBoxPenaltyFinesse";
import { INSIDE_BOX_ACROBATIC_HEADER_CHIP_SQUAD } from "./insideBoxAcrobaticHeaderChip";
import { MISS_FINGERTIP_SAVE_SQUAD } from "./missFingertipSave";
import { MISS_HIT_THE_WOODWORK_SQUAD } from "./missHitTheWoodwork";
import { MISS_SKIED_OVER_THE_BAR_SQUAD } from "./missSkiedOverTheBar";
import { OUTSIDE_BOX_DIPPING_KNUCKLEBALL_SQUAD } from "./outsideBoxDippingKnuckleball";
import { OUTSIDE_BOX_EDGE_HALF_VOLLEY_SQUAD } from "./outsideBoxEdgeHalfVolley";
import { OUTSIDE_BOX_TOP_BINS_CURLER_SQUAD } from "./outsideBoxTopBinsCurler";
import { SCREAMER_BANANA_TRIVELA_ROCKET_SQUAD } from "./screamerBananaTrivelaRocket";
import { SCREAMER_BICYCLE_SCORPION_KICK_SQUAD } from "./screamerBicycleScorpionKick";
import { SCREAMER_THUNDERBASTARD_SQUAD } from "./screamerThunderbastard";

export const HYBRID_CLIP_SQUADS: Readonly<Partial<Record<GoalAnimationId, ClipSquadSpec>>> = {
  tap_in_back_post: TAP_IN_BACK_POST_SQUAD,
  tap_in_goal_line_walk_in: TAP_IN_GOAL_LINE_WALK_IN_SQUAD,
  tap_in_rebound_poach: TAP_IN_REBOUND_POACH_SQUAD,
  inside_box_near_post_drive: INSIDE_BOX_NEAR_POST_DRIVE_SQUAD,
  inside_box_penalty_finesse: INSIDE_BOX_PENALTY_FINESSE_SQUAD,
  inside_box_acrobatic_header_chip: INSIDE_BOX_ACROBATIC_HEADER_CHIP_SQUAD,
  outside_box_top_bins_curler: OUTSIDE_BOX_TOP_BINS_CURLER_SQUAD,
  outside_box_dipping_knuckleball: OUTSIDE_BOX_DIPPING_KNUCKLEBALL_SQUAD,
  outside_box_edge_half_volley: OUTSIDE_BOX_EDGE_HALF_VOLLEY_SQUAD,
  screamer_30_yard_thunderbastard: SCREAMER_THUNDERBASTARD_SQUAD,
  screamer_bicycle_scorpion_kick: SCREAMER_BICYCLE_SCORPION_KICK_SQUAD,
  screamer_banana_trivela_rocket: SCREAMER_BANANA_TRIVELA_ROCKET_SQUAD,
  miss_fingertip_save: MISS_FINGERTIP_SAVE_SQUAD,
  miss_hit_the_woodwork: MISS_HIT_THE_WOODWORK_SQUAD,
  miss_skied_over_the_bar: MISS_SKIED_OVER_THE_BAR_SQUAD,
};

export {
  TAP_IN_REBOUND_POACH_SQUAD,
  TAP_IN_GOAL_LINE_WALK_IN_SQUAD,
  TAP_IN_BACK_POST_SQUAD,
  INSIDE_BOX_NEAR_POST_DRIVE_SQUAD,
  INSIDE_BOX_PENALTY_FINESSE_SQUAD,
  INSIDE_BOX_ACROBATIC_HEADER_CHIP_SQUAD,
  MISS_FINGERTIP_SAVE_SQUAD,
  MISS_HIT_THE_WOODWORK_SQUAD,
  MISS_SKIED_OVER_THE_BAR_SQUAD,
  OUTSIDE_BOX_DIPPING_KNUCKLEBALL_SQUAD,
  OUTSIDE_BOX_EDGE_HALF_VOLLEY_SQUAD,
  OUTSIDE_BOX_TOP_BINS_CURLER_SQUAD,
  SCREAMER_BANANA_TRIVELA_ROCKET_SQUAD,
  SCREAMER_BICYCLE_SCORPION_KICK_SQUAD,
  SCREAMER_THUNDERBASTARD_SQUAD,
};

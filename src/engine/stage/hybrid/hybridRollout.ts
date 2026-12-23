/**
 * PB05c §1.5 rollout switch (pure). `HYBRID_CLIPS` lists the clips whose `PLAY_ANIMATION` runs on
 * the hybrid director in the live game. Only owner-approved clips enter the set.
 * Wave A (#7-#12, owner approved 2026-12-20), Wave B (#4-#6, #16-#18, 2026-12-22), Wave C
 * (#1-#3, 2026-12-23) and Wave D (#13-#15, 2026-12-23) are active: all 18 clips are live.
 *
 * Debug override: `/?debug=1&hybrid=all` sends every clip through the hybrid director (QA only).
 * The override is ignored without `debug=1`, so a shared link can never switch a player's stage.
 */
import { GOAL_ANIMATIONS, type GoalAnimationId } from "@/contracts/game";

export const HYBRID_CLIPS: ReadonlySet<GoalAnimationId> = new Set<GoalAnimationId>([
  "tap_in_back_post",
  "tap_in_rebound_poach",
  "tap_in_goal_line_walk_in",
  "outside_box_top_bins_curler",
  "outside_box_dipping_knuckleball",
  "outside_box_edge_half_volley",
  "screamer_30_yard_thunderbastard",
  "screamer_bicycle_scorpion_kick",
  "screamer_banana_trivela_rocket",
  "inside_box_near_post_drive",
  "inside_box_penalty_finesse",
  "inside_box_acrobatic_header_chip",
  "miss_fingertip_save",
  "miss_hit_the_woodwork",
  "miss_skied_over_the_bar",
  "half_field_center_circle_lob",
  "half_field_halfway_meteor_strike",
  "half_field_no_look_rabona_wonder",
]);

/** `"all"` = every clip; a set = additional clips (lab / tests); null = rollout set only. */
export type HybridClipOverride = "all" | ReadonlySet<GoalAnimationId> | null;

export interface HybridDebugFlags {
  readonly override: HybridClipOverride;
  /** `&hybridOverlay=1`: draw the PAR guides, phone crop and actor boxes (debug overlay). */
  readonly overlay: boolean;
}

/** Parses `location.search`. Unknown clip ids in `hybrid=a,b` are dropped. */
export function resolveHybridDebugFlags(search: string): HybridDebugFlags {
  const params = new URLSearchParams(search);
  if (params.get("debug") !== "1") return { override: null, overlay: false };
  const raw = params.get("hybrid");
  const overlay = params.get("hybridOverlay") === "1";
  if (raw === null || raw === "") return { override: null, overlay };
  if (raw === "all") return { override: "all", overlay };
  const ids = raw.split(",").filter((id): id is GoalAnimationId => id in GOAL_ANIMATIONS);
  return { override: ids.length > 0 ? new Set(ids) : null, overlay };
}

export function isHybridClip(
  id: GoalAnimationId,
  override: HybridClipOverride = null,
  rollout: ReadonlySet<GoalAnimationId> = HYBRID_CLIPS,
): boolean {
  if (override === "all") return true;
  if (override && override.has(id)) return true;
  return rollout.has(id);
}

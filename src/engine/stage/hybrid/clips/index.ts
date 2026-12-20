/**
 * PB05c per-clip squad specs. S3 re-authors #7 and #10; waves S6-S9 add the other 16 clips, at
 * which point this becomes a full `Record<GoalAnimationId, ClipSquadSpec>` (a missing clip is
 * then a compile error, spec §4.1).
 */
import type { GoalAnimationId } from "@/contracts/game";
import type { ClipSquadSpec } from "../squadTypes";
import { OUTSIDE_BOX_TOP_BINS_CURLER_SQUAD } from "./outsideBoxTopBinsCurler";
import { SCREAMER_THUNDERBASTARD_SQUAD } from "./screamerThunderbastard";

export const HYBRID_CLIP_SQUADS: Readonly<Partial<Record<GoalAnimationId, ClipSquadSpec>>> = {
  outside_box_top_bins_curler: OUTSIDE_BOX_TOP_BINS_CURLER_SQUAD,
  screamer_30_yard_thunderbastard: SCREAMER_THUNDERBASTARD_SQUAD,
};

export { OUTSIDE_BOX_TOP_BINS_CURLER_SQUAD, SCREAMER_THUNDERBASTARD_SQUAD };

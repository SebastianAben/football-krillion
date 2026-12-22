/**
 * Hybrid-only striker lead-in overrides (pure). Owner request 2026-12-20 on #9
 * `outside_box_edge_half_volley`: with the teammate chip (`HYBRID_APPROACH_OVERRIDES`) the striker
 * must not trap the ball on his chest any more. The production Option A beats
 * (`optionABeats.ts`: walk, chop, `chest_control` 500-650, `idle_1` 650-720, `volley_smear`
 * 720-800, contact 800) were written for the old clearance dropping out of the sky. On the hybrid
 * path only, the chest trap and the idle are replaced by existing atlas frames:
 *
 *   500-617  `look_up`    eye on the chip at its apex (the ball peaks at ~535 ms)
 *   617-720  `windup_34`  set and plant, kicking leg cocked back
 *   720-800  `volley_smear` (production swing, unchanged), contact 800 (unchanged)
 *
 * Contact time, contact frame, lift, mirror and every overlay stay the production values: only the
 * frame id inside these windows changes. The legacy director and `selectOptionAFrame` are
 * untouched, and no stage event reads the striker frame (the C12 golden list is unaffected).
 */
import type { GoalAnimationId } from "@/contracts/game";
import type { OptionAStrikerFrameId } from "../optionAFrameIds";
import type { OptionAFrameSelection } from "../optionAFrameTimeline";

export interface HybridStrikerLeadInWindow {
  readonly startMs: number;
  readonly endMs: number;
  readonly frameId: OptionAStrikerFrameId;
}

export const HYBRID_STRIKER_LEAD_INS: Readonly<Partial<Record<GoalAnimationId, readonly HybridStrikerLeadInWindow[]>>> = {
  // The descending #6 cross passes through the orange smear. Retain
  // the diving pose without the smear as the ball reaches the forehead.
  inside_box_acrobatic_header_chip: [
    { startMs: 550, endMs: 600, frameId: "header_strike_smear_clean" },
  ],
  outside_box_edge_half_volley: [
    { startMs: 500, endMs: 617, frameId: "look_up" },
    { startMs: 617, endMs: 720, frameId: "windup_34" },
  ],
};

/** The production frame selection with the hybrid lead-in frame swapped in (wall ms). */
export function applyHybridStrikerLeadIn(
  id: GoalAnimationId,
  elapsedMs: number,
  selection: OptionAFrameSelection,
): OptionAFrameSelection {
  const window = HYBRID_STRIKER_LEAD_INS[id]?.find((w) => elapsedMs >= w.startMs && elapsedMs < w.endMs);
  return window ? { ...selection, frameId: window.frameId, rawFrameId: window.frameId } : selection;
}

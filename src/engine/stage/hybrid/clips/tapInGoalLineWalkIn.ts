/**
 * #3 "The Wait". #5 chases the striker all the way and slides in just too late; #9 follows the
 * attack home and is the first to celebrate. All four men stay inside the phone crop.
 */
import type { ClipSquadSpec, SquadActorSpec } from "../squadTypes";

const actors: readonly SquadActorSpec[] = [
  {
    id: "t1w_chaser", team: "rival", role: "last defender, slides in too late",
    skinToneIdx: 2, hairToneIdx: 0, start: [-1.92, 6], reducedMotionStart: [-1.9, 4.3], numberSlot: 0,
    strideM: 0.5,
    legs: [
      { from: ["start", 0], to: ["start", 400], xM: -2.1, zM: 3, ease: "linear" },
      { from: ["start", 400], to: ["contact", -267], xM: -1.98, zM: 0.85, ease: "linear" },
      { from: ["contact", -267], to: ["contact", 133], xM: -0.52, zM: 0.72, ease: "out" },
    ],
    slide: { from: ["contact", -267], beatenFrom: ["impactEnd", 67] },
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "hands_head", miss: "relief" }, postDelayMs: 0, mirrorIdle: false, bobPhase: 0,
  },
  {
    id: "t1w_trailer", team: "mate", role: "trailing runner, first to celebrate",
    skinToneIdx: 1, hairToneIdx: 2, start: [1.92, 5.9], reducedMotionStart: [1.9, 4.3], numberSlot: 0,
    strideM: 0.5,
    legs: [
      { from: ["start", 0], to: ["start", 400], xM: 2.16, zM: 2.9, ease: "linear" },
      { from: ["start", 400], to: ["contact", -50], xM: 2.69, reducedMotionXM: 2.86, zM: 1.17, ease: "linear" },
    ],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "jump", miss: "hands_head" }, postDelayMs: -147, mirrorIdle: false, bobPhase: 0,
  },
];

export const TAP_IN_GOAL_LINE_WALK_IN_SQUAD: ClipSquadSpec = {
  clip: "tap_in_goal_line_walk_in",
  layout: "breakaway",
  actors,
  gimmick: null,
  // Owner approved 2026-12-23: he finishes on the line in front of the net, arms wide, and the goal
  // fills the phone crop. The squad alone stays under Q13.
  pinnedDeviations: [{
    constraint: "C2", target: "striker", max: { t0: 0.154, meanPostKick: 0.441 },
    reason: "The striker waits and celebrates on the goal line, inside the goal mouth (concept A, owner 2026-12-22)",
  }],
  dollyContainment: "fly_past",
  placeholderShirtNumbers: { rival: [5], mate: [9] },
};

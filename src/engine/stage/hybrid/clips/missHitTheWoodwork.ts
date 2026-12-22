/**
 * #17. The left post sends the ball back across the six-yard area, then
 * out to (-18, 9). The near-side players hold upfield of the second bounce.
 * Their hands go up only once the rebound is beyond reach.
 */
import type { ClipSquadSpec, SquadActorSpec } from "../squadTypes";

const actors: readonly SquadActorSpec[] = [
  {
    id: "post_left", team: "rival", role: "left back following the shot",
    skinToneIdx: 2, hairToneIdx: 2, start: [-0.8, 15.05], numberSlot: 0,
    legs: [
      { from: ["start", 20], to: ["contact", -10], xM: -1, zM: 13.2 },
      { from: ["cut", 0], to: ["post", 80], xM: -1.65, zM: 15.75 },
    ],
    idle: "def_ready", reaction: "turn", icon: false,
    post: { goal: "hands_head", miss: "relief" }, postDelayMs: 100, mirrorIdle: false, bobPhase: 1,
  },
  {
    id: "post_mid", team: "rival", role: "midfielder closing on the right",
    skinToneIdx: 1, hairToneIdx: 2, start: [2.47, 15.6], numberSlot: 1,
    legs: [{ from: ["start", 120], to: ["impact", 0], xM: 2.63, zM: 13.35 }],
    idle: "def_ready", reaction: "turn", icon: true,
    post: { goal: "hands_hips", miss: "relief" }, postDelayMs: 0, mirrorIdle: true, bobPhase: 2,
  },
  {
    id: "post_right", team: "rival", role: "cover defender at the right post",
    skinToneIdx: 0, hairToneIdx: 0, start: [4.72, 3.5], numberSlot: 2,
    legs: [{ from: ["start", 0], to: ["impact", 0], xM: 4.88, zM: 2.6 }],
    idle: "def_ready", reaction: "turn", icon: false,
    post: { goal: "stare", miss: "relief" }, postDelayMs: 160, mirrorIdle: false, bobPhase: 3,
  },
  {
    id: "post_marker", team: "rival", role: "centre-back tracking a runner",
    skinToneIdx: 2, hairToneIdx: 0, start: [1.51, 15.55], numberSlot: 3,
    legs: [
      { from: ["start", 30], to: ["contact", 0], xM: 1.62, zM: 13.35 },
      { from: ["cut", 0], to: ["post", 0], xM: 1.6, zM: 16.1 },
    ],
    idle: "def_ready", reaction: "turn", icon: true,
    post: { goal: "hands_hips", miss: "relief" }, postDelayMs: 60, mirrorIdle: true, bobPhase: 0,
  },
  {
    id: "post_near", team: "mate", role: "attacker checking his run on the left",
    skinToneIdx: 1, hairToneIdx: 1, start: [-1.62, 15.9], numberSlot: 0,
    legs: [
      { from: ["start", 170], to: ["impact", 0], xM: -1.64, zM: 13.1 },
      { from: ["cut", 0], to: ["post", 0], xM: -0.75, zM: 13.1 },
    ],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "jump", miss: "hands_head" }, postDelayMs: 40, mirrorIdle: false, bobPhase: 1,
  },
  {
    id: "post_far", team: "mate", role: "winger moving toward the right post",
    skinToneIdx: 0, hairToneIdx: 1, start: [3.6, 8.25], numberSlot: 1,
    legs: [{ from: ["start", 50], to: ["impact", 60], xM: 3.85, zM: 7.3 }],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "arms_up", miss: "hands_head" }, postDelayMs: 120, mirrorIdle: true, bobPhase: 2,
  },
  {
    id: "post_runner", team: "mate", role: "late runner following the shot down the middle",
    skinToneIdx: 2, hairToneIdx: 2, start: [-0.05, 16.75], numberSlot: 2,
    legs: [
      { from: ["contact", -260], to: ["impact", 0], xM: -0.49, zM: 12.98 },
      { from: ["cut", 0], to: ["post", 80], xM: 0.16, zM: 12.98 },
    ],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "arms_up", miss: "hands_head" }, postDelayMs: 180, mirrorIdle: false, bobPhase: 3,
  },
];

export const MISS_HIT_THE_WOODWORK_SQUAD: ClipSquadSpec = {
  clip: "miss_hit_the_woodwork",
  layout: "edge_open_play",
  actors,
  gimmick: null,
  dollyContainment: "fly_past",
  placeholderShirtNumbers: { rival: [6, 4, 5, 3], mate: [9, 11, 7] },
};

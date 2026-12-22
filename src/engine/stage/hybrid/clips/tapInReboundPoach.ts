/** #2. The right forward shoots first. The poacher takes the parry on the left. */
import type { ClipSquadSpec, SquadActorSpec } from "../squadTypes";

const actors: readonly SquadActorSpec[] = [
  {
    id: "t1p_shooter", team: "mate", role: "forward drawing the low parry",
    skinToneIdx: 2, hairToneIdx: 0, start: [1.53, 4.8], numberSlot: 0,
    legs: [
      { from: ["start", 0], to: ["start", 80], xM: 1.53, zM: 4.68 },
      { from: ["start", 450], to: ["contact", -45], xM: 1.55, zM: 3.21 },
      { from: ["post", 0], to: ["post", 430], xM: -0.15, zM: 3.27 },
    ],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "jump", miss: "hands_head" }, postDelayMs: 430, mirrorIdle: false, bobPhase: 1,
  },
  {
    id: "t1p_sweep", team: "rival", role: "cover defender dropping to the left post",
    skinToneIdx: 1, hairToneIdx: 1, start: [-4.79, 2.65], numberSlot: 0,
    legs: [{ from: ["start", 100], to: ["impact", 0], xM: -4.76, zM: 0.68 }],
    idle: "def_ready", reaction: "turn", icon: false,
    post: { goal: "hands_hips", miss: "relief" }, postDelayMs: 40, mirrorIdle: false, bobPhase: 1,
  },
  {
    id: "t1p_chaser", team: "rival", role: "full-back recovering outside the poacher",
    skinToneIdx: 2, hairToneIdx: 2, start: [-5.19, 4.61], numberSlot: 1,
    legs: [{ from: ["start", 230], to: ["contact", -60], xM: -5.53, zM: 2.31 }],
    idle: "def_ready", reaction: "turn", icon: false,
    post: { goal: "hands_head", miss: "relief" }, postDelayMs: 150, mirrorIdle: true, bobPhase: 3,
  },
  {
    id: "t1p_press", team: "rival", role: "marker stepping off the right wing",
    skinToneIdx: 0, hairToneIdx: 2, start: [4.84, 3.17], numberSlot: 2,
    legs: [
      { from: ["start", 0], to: ["contact", 0], xM: 3.97, zM: 2.42 },
      { from: ["contact", 0], to: ["impact", 0], xM: 3.78, zM: 2.12 },
    ],
    idle: "def_ready", reaction: "turn", icon: false,
    post: { goal: "stare", miss: "relief" }, postDelayMs: 200, mirrorIdle: false, bobPhase: 0,
  },
  {
    id: "t1p_wing", team: "mate", role: "wide outlet reacting to the loose ball",
    skinToneIdx: 1, hairToneIdx: 1, start: [5.18, 4.83], numberSlot: 1,
    legs: [
      { from: ["start", 360], to: ["contact", -40], xM: 5.37, zM: 2.52 },
      { from: ["post", 0], to: ["post", 250], xM: 4.56, zM: 3.06 },
    ],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "arms_up", miss: "hands_head" }, postDelayMs: 250, mirrorIdle: false, bobPhase: 3,
  },
];

export const TAP_IN_REBOUND_POACH_SQUAD: ClipSquadSpec = {
  clip: "tap_in_rebound_poach",
  layout: "scramble_six_yard",
  actors,
  framingExceptions: [
    {
      constraint: "C1", target: "t1p_sweep", wideSupport: "left", maxPx: { striker: 78.8, bear: 78.8 },
      reason: "The covering defender stays beyond the post.",
    },
    {
      constraint: "C1", target: "t1p_chaser", wideSupport: "left", maxPx: { striker: 164.7, bear: 164.7 },
      reason: "The trailing full-back is too wide to reach the rebound.",
    },
    {
      constraint: "C1", target: "t1p_press", wideSupport: "right", maxPx: { striker: 87.6, bear: 87.6 },
      reason: "The marker leaves his winger too late to block the first shot.",
    },
    {
      constraint: "C1", target: "t1p_wing", wideSupport: "right", maxPx: { striker: 178.4, bear: 178.4 },
      reason: "The winger stays outside the first shooter.",
    },
  ],
  gimmick: null,
  dollyContainment: "fly_past",
  placeholderShirtNumbers: { rival: [3, 4, 6], mate: [9, 7] },
};

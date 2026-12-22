/** #1. The left winger squares across the keeper's shuffle to the far-post sprint. */
import type { ClipSquadSpec, SquadActorSpec } from "../squadTypes";

const actors: readonly SquadActorSpec[] = [
  {
    id: "t1b_square", team: "mate", role: "left winger squaring across the six-yard box",
    skinToneIdx: 1, hairToneIdx: 0, start: [-1.81, 2.87], numberSlot: 0,
    legs: [{ from: ["post", 30], to: ["post", 620], xM: -0.84, zM: 3.55 }],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "jump", miss: "hands_head" }, postDelayMs: 620, mirrorIdle: false, bobPhase: 0,
  },
  {
    id: "t1b_press", team: "rival", role: "full-back chasing the crosser",
    skinToneIdx: 2, hairToneIdx: 1, start: [-3.51, 5.38], numberSlot: 0,
    legs: [{ from: ["start", 0], to: ["contact", 0], xM: -3.53, zM: 2.87 }],
    idle: "def_ready", reaction: "turn", icon: false,
    post: { goal: "hands_head", miss: "relief" }, postDelayMs: 120, mirrorIdle: false, bobPhase: 3,
  },
  {
    id: "t1b_cover", team: "rival", role: "centre-back retreating to the far post",
    skinToneIdx: 1, hairToneIdx: 2, start: [4.59, 3.24], numberSlot: 1,
    legs: [{ from: ["start", 0], to: ["impact", 0], xM: 4.62, zM: 0.83 }],
    idle: "def_ready", reaction: "turn", icon: false,
    post: { goal: "stare", miss: "relief" }, postDelayMs: 210, mirrorIdle: true, bobPhase: 1,
  },
  {
    id: "t1b_marker", team: "rival", role: "right-side marker trailing the sprint",
    skinToneIdx: 0, hairToneIdx: 0, start: [5.09, 5.28], numberSlot: 2,
    legs: [{ from: ["start", 0], to: ["contact", 0], xM: 4.96, zM: 3.17 }],
    idle: "def_ready", reaction: "turn", icon: false,
    post: { goal: "hands_hips", miss: "relief" }, postDelayMs: 20, mirrorIdle: false, bobPhase: 2,
  },
  {
    id: "t1b_overlap", team: "mate", role: "supporting run outside the left winger",
    skinToneIdx: 0, hairToneIdx: 2, start: [-5, 5.4], numberSlot: 1,
    legs: [
      { from: ["start", 0], to: ["contact", -20], xM: -5.58, zM: 2.46 },
      { from: ["post", 0], to: ["post", 360], xM: -4.8, zM: 3.12 },
    ],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "arms_up", miss: "hands_head" }, postDelayMs: 360, mirrorIdle: false, bobPhase: 1,
  },
];

export const TAP_IN_BACK_POST_SQUAD: ClipSquadSpec = {
  clip: "tap_in_back_post",
  layout: "scramble_six_yard",
  actors,
  framingExceptions: [
    {
      constraint: "C1", target: "t1b_press", wideSupport: "left", maxPx: { striker: 88.3, bear: 88.3 },
      reason: "The full-back arrives too late to stop the square ball.",
    },
    {
      constraint: "C1", target: "t1b_overlap", wideSupport: "left", maxPx: { striker: 168.4, bear: 168.4 },
      reason: "The supporting runner stays outside the winger.",
    },
    {
      constraint: "C1", target: "t1b_cover", wideSupport: "right", maxPx: { striker: 87.7, bear: 87.7 },
      reason: "The retreating centre-back leaves the far post open.",
    },
    {
      constraint: "C1", target: "t1b_marker", wideSupport: "right", maxPx: { striker: 174.0, bear: 174.0 },
      reason: "The marker is stranded outside the far post.",
    },
  ],
  gimmick: null,
  dollyContainment: "fly_past",
  placeholderShirtNumbers: { rival: [2, 4, 5], mate: [11, 8] },
};

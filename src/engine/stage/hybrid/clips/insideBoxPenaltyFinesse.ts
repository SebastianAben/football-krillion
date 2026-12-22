/**
 * #5. Open play from the spot (Q8). The forward drags his marker left while
 * the support runner slips inside on the right. The curling shot splits them
 * and beats the keeper who has already committed to the left.
 */
import type { ClipSquadSpec, SquadActorSpec } from "../squadTypes";

const actors: readonly SquadActorSpec[] = [
  {
    id: "t2f_screen", team: "rival", role: "full-back chasing the left runner",
    skinToneIdx: 2, hairToneIdx: 2, start: [-4.94, 7], numberSlot: 0,
    legs: [{ from: ["start", 30], to: ["impact", 0], xM: -5.38, zM: 5.4 }],
    idle: "def_ready", reaction: "turn", icon: false,
    post: { goal: "hands_hips", miss: "relief" }, postDelayMs: 80, mirrorIdle: false, bobPhase: 2,
  },
  {
    id: "t2f_left", team: "rival", role: "centre-back covering the left post",
    skinToneIdx: 1, hairToneIdx: 2, start: [-3.44, 3.8], numberSlot: 1,
    legs: [{ from: ["contact", -270], to: ["impact", 0], xM: -3.68, zM: 2.4 }],
    idle: "def_ready", reaction: "turn", icon: false,
    post: { goal: "stare", miss: "relief" }, postDelayMs: 100, mirrorIdle: true, bobPhase: 3,
  },
  {
    id: "t2f_right", team: "rival", role: "centre-back retreating outside the curl",
    skinToneIdx: 0, hairToneIdx: 0, start: [3.44, 3.5], numberSlot: 2,
    legs: [{ from: ["start", 0], to: ["contact", -10], xM: 3.62, zM: 2.1 }],
    idle: "def_ready", reaction: "turn", icon: false,
    post: { goal: "hands_hips", miss: "relief" }, postDelayMs: 180, mirrorIdle: false, bobPhase: 0,
  },
  {
    id: "t2f_press", team: "rival", role: "midfielder closing from the right",
    skinToneIdx: 2, hairToneIdx: 0, start: [0.54, 10.95], numberSlot: 3,
    legs: [{ from: ["start", 30], to: ["contact", -20], xM: 0.6, zM: 10.87 }],
    idle: "def_ready", reaction: "block", icon: true,
    post: { goal: "hands_head", miss: "relief" }, postDelayMs: 0, mirrorIdle: true, bobPhase: 1,
  },
  {
    id: "t2f_forward", team: "mate", role: "forward pulling the full-back wide",
    skinToneIdx: 1, hairToneIdx: 1, start: [-4.87, 11.25], numberSlot: 0,
    legs: [{ from: ["start", 80], to: ["impact", 0], xM: -4.98, zM: 9.85 }],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "jump", miss: "hands_head" }, postDelayMs: 120, mirrorIdle: false, bobPhase: 2,
  },
  {
    id: "t2f_support", team: "mate", role: "midfielder arriving on the right",
    skinToneIdx: 0, hairToneIdx: 1, start: [1.69, 11.65], numberSlot: 1,
    legs: [{ from: ["contact", -230], to: ["impact", 70], xM: 1.57, zM: 11.73 }],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "arms_up", miss: "hands_head" }, postDelayMs: 60, mirrorIdle: true, bobPhase: 3,
  },
  {
    id: "t2f_wide", team: "mate", role: "winger making a diagonal run on the right",
    skinToneIdx: 2, hairToneIdx: 2, start: [6.04, 7.35], numberSlot: 2,
    legs: [{ from: ["start", 50], to: ["impact", 0], xM: 5.52, zM: 5.4 }],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "arms_up", miss: "hands_head" }, postDelayMs: 200, mirrorIdle: false, bobPhase: 0,
  },
];

export const INSIDE_BOX_PENALTY_FINESSE_SQUAD: ClipSquadSpec = {
  clip: "inside_box_penalty_finesse",
  layout: "box_open_play",
  actors,
  // Owner approved 2026-12-22. Support only, outside the phone crop.
  framingExceptions: [
    {
      constraint: "C1", target: "t2f_screen", wideSupport: "left", maxPx: { striker: 84.2, bear: 80.2 },
      reason: "Full-back tracks the runner outside the left post.",
    },
    {
      constraint: "C1", target: "t2f_forward", wideSupport: "left", maxPx: { striker: 156.8, bear: 151.8 },
      reason: "Forward draws the full-back away from the spot.",
    },
    {
      constraint: "C1", target: "t2f_wide", wideSupport: "right", maxPx: { striker: 127.8, bear: 131.8 },
      reason: "Winger stays outside the curling shot and its target.",
    },
  ],
  gimmick: null,
  dollyContainment: "fly_past",
  placeholderShirtNumbers: { rival: [6, 4, 5, 3], mate: [9, 11, 7] },
};

/**
 * #6. A teammate chips in from the right, facing the striker through the
 * follow-through. The back-post pair keep running as the header comes in.
 */
import type { ClipSquadSpec, SquadActorSpec } from "../squadTypes";

const actors: readonly SquadActorSpec[] = [
  {
    id: "t2h_marker", team: "rival", role: "full-back following the far-side run",
    skinToneIdx: 0, hairToneIdx: 0, start: [-5, 7.45], numberSlot: 0,
    legs: [{ from: ["start", 60], to: ["contact", 0], xM: -5.38, zM: 5.6 }],
    idle: "def_ready", reaction: "turn", icon: false,
    post: { goal: "hands_head", miss: "relief" }, postDelayMs: 80, mirrorIdle: false, bobPhase: 3,
  },
  {
    id: "t2h_left", team: "rival", role: "centre-back covering the far post",
    skinToneIdx: 2, hairToneIdx: 0, start: [-3.34, 4.7], numberSlot: 1,
    legs: [{ from: ["start", 0], to: ["contact", -10], xM: -3.67, zM: 2.55 }],
    idle: "def_ready", reaction: "turn", icon: false,
    post: { goal: "hands_hips", miss: "relief" }, postDelayMs: 180, mirrorIdle: true, bobPhase: 0,
  },
  {
    id: "t2h_right", team: "rival", role: "full-back guarding the near post",
    skinToneIdx: 1, hairToneIdx: 1, start: [3.56, 3.5], numberSlot: 2,
    legs: [{ from: ["start", 120], to: ["impact", 0], xM: 3.68, zM: 2.5 }],
    idle: "def_ready", reaction: "turn", icon: false,
    post: { goal: "stare", miss: "relief" }, postDelayMs: 120, mirrorIdle: false, bobPhase: 1,
  },
  {
    id: "t2h_cover", team: "rival", role: "centre-back stepping under the cross",
    skinToneIdx: 0, hairToneIdx: 1, start: [0.19, 12.88], numberSlot: 3,
    legs: [{ from: ["start", 0], to: ["contact", -270], xM: 0.15, zM: 10.4 }],
    idle: "def_ready", reaction: "turn", icon: true,
    post: { goal: "hands_hips", miss: "relief" }, postDelayMs: 0, mirrorIdle: true, bobPhase: 2,
  },
  {
    id: "t2h_near", team: "mate", role: "forward attacking the back post",
    skinToneIdx: 2, hairToneIdx: 2, start: [-4.95, 12.8], numberSlot: 0,
    legs: [{ from: ["start", 30], to: ["impact", 0], xM: -4.96, zM: 10.6 }],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "jump", miss: "hands_head" }, postDelayMs: 80, mirrorIdle: false, bobPhase: 3,
  },
  {
    id: "t2h_far", team: "mate", role: "crosser lifting the ball from the right",
    skinToneIdx: 1, hairToneIdx: 2, start: [1.83, 10.66], numberSlot: 1,
    legs: [
      { from: ["start", 0], to: ["start", 80], xM: 1.75, zM: 10.75 },
      { from: ["post", 40], to: ["post", 510], xM: 1.26, zM: 11.67 },
    ],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "arms_up", miss: "hands_head" }, postDelayMs: 510, mirrorIdle: false, bobPhase: 0,
  },
  {
    id: "t2h_late", team: "mate", role: "wide outlet on the right",
    skinToneIdx: 0, hairToneIdx: 0, start: [5.55, 10.1], numberSlot: 2,
    legs: [{ from: ["start", 80], to: ["impact", 0], xM: 5.65, zM: 8.45 }],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "arms_up", miss: "hands_head" }, postDelayMs: 40, mirrorIdle: false, bobPhase: 1,
  },
];

export const INSIDE_BOX_ACROBATIC_HEADER_CHIP_SQUAD: ClipSquadSpec = {
  clip: "inside_box_acrobatic_header_chip",
  layout: "cross_into_box",
  actors,
  // Owner approved 2026-12-22. Support only, outside the phone crop.
  framingExceptions: [
    {
      constraint: "C1", target: "t2h_marker", wideSupport: "left", maxPx: { striker: 82.5, bear: 82.5 },
      reason: "Full-back covers the far-side decoy run.",
    },
    {
      constraint: "C1", target: "t2h_near", wideSupport: "left", maxPx: { striker: 167.6, bear: 167.6 },
      reason: "Decoy runner pulls his marker away from the header.",
    },
    {
      constraint: "C1", target: "t2h_late", wideSupport: "right", maxPx: { striker: 145.6, bear: 145.6 },
      reason: "Wide outlet leaves the delivery lane clear for the crosser.",
    },
  ],
  gimmick: null,
  dollyContainment: "fly_past",
  placeholderShirtNumbers: { rival: [6, 4, 5, 3], mate: [9, 11, 7] },
};

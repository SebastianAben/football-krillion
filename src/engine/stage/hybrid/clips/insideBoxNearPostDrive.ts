/**
 * #4. A defender steps in from the right and flinches as the drive skims
 * past his boot (Q12). Hold his plant through the crossing. The cutback
 * option and the far-post runner pull the rest of the line away from the shot.
 */
import type { ClipSquadSpec, SquadActorSpec } from "../squadTypes";

const actors: readonly SquadActorSpec[] = [
  {
    id: "t2d_closer", team: "rival", role: "full-back closing from the right",
    skinToneIdx: 1, hairToneIdx: 1, start: [2.45, 10.4], numberSlot: 0,
    legs: [
      { from: ["start", 20], to: ["contact", -65], xM: 1.96, zM: 10.87 },
      { from: ["flight", 100], to: ["post", 130], xM: 1.05, zM: 9.86 },
    ],
    idle: "def_ready", reaction: "flinch", icon: true,
    post: { goal: "hands_head", miss: "relief" }, postDelayMs: 40, mirrorIdle: false, bobPhase: 1,
  },
  {
    id: "t2d_marker", team: "rival", role: "marker tracking the far-post run",
    skinToneIdx: 0, hairToneIdx: 1, start: [-2.85, 4.2], numberSlot: 1,
    legs: [{ from: ["start", 0], to: ["contact", -10], xM: -3.02, zM: 3.1 }],
    idle: "def_ready", reaction: "turn", icon: false,
    post: { goal: "hands_hips", miss: "relief" }, postDelayMs: 180, mirrorIdle: true, bobPhase: 2,
  },
  {
    id: "t2d_cover", team: "rival", role: "left-back tracking the far-post runner",
    skinToneIdx: 2, hairToneIdx: 2, start: [-4.66, 6.3], numberSlot: 2,
    legs: [{ from: ["start", 0], to: ["impact", 0], xM: -4.85, zM: 5.3 }],
    idle: "def_ready", reaction: "turn", icon: false,
    post: { goal: "stare", miss: "relief" }, postDelayMs: 110, mirrorIdle: false, bobPhase: 3,
  },
  {
    id: "t2d_centre", team: "rival", role: "centre-back covering the square pass",
    skinToneIdx: 1, hairToneIdx: 2, start: [-0.23, 10.7], numberSlot: 3,
    legs: [{ from: ["start", 40], to: ["contact", -20], xM: -0.34, zM: 9.15 }],
    idle: "def_ready", reaction: "turn", icon: true,
    post: { goal: "hands_hips", miss: "relief" }, postDelayMs: 0, mirrorIdle: true, bobPhase: 0,
  },
  {
    id: "t2d_forward", team: "mate", role: "forward bending in from the far side",
    skinToneIdx: 0, hairToneIdx: 0, start: [-4.36, 10.8], numberSlot: 0,
    legs: [{ from: ["start", 40], to: ["impact", 0], xM: -4.94, zM: 9.6 }],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "arms_up", miss: "hands_head" }, postDelayMs: 80, mirrorIdle: false, bobPhase: 1,
  },
  {
    id: "t2d_cutback", team: "mate", role: "midfielder showing for the cutback",
    skinToneIdx: 2, hairToneIdx: 0, start: [-1.23, 11.68], numberSlot: 1,
    legs: [{ from: ["start", 60], to: ["impact", 0], xM: -1.24, zM: 11.12 }],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "arms_up", miss: "hands_head" }, postDelayMs: 160, mirrorIdle: true, bobPhase: 2,
  },
  {
    id: "t2d_overlap", team: "mate", role: "winger overlapping on the right",
    skinToneIdx: 1, hairToneIdx: 1, start: [5.65, 9.4], numberSlot: 2,
    legs: [{ from: ["start", 20], to: ["impact", 0], xM: 5.45, zM: 7.45 }],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "jump", miss: "hands_head" }, postDelayMs: 220, mirrorIdle: false, bobPhase: 3,
  },
];

export const INSIDE_BOX_NEAR_POST_DRIVE_SQUAD: ClipSquadSpec = {
  clip: "inside_box_near_post_drive",
  layout: "box_open_play",
  actors,
  // Owner approved 2026-12-22. Support only, outside the phone crop.
  framingExceptions: [
    {
      constraint: "C1", target: "t2d_cover", wideSupport: "left", maxPx: { striker: 81.4, bear: 82.4 },
      reason: "Left-back tracks the far-side forward beyond the far post.",
    },
    {
      constraint: "C1", target: "t2d_forward", wideSupport: "left", maxPx: { striker: 151.2, bear: 152.5 },
      reason: "Far-side forward draws the left-back away from the cutback.",
    },
    {
      constraint: "C1", target: "t2d_overlap", wideSupport: "right", maxPx: { striker: 132.1, bear: 130.1 },
      reason: "Right winger holds the outside lane clear of the near miss.",
    },
  ],
  nearMiss: { actorId: "t2d_closer", minM: 0.15, maxM: 0.3 },
  gimmick: null,
  dollyContainment: "fly_past",
  placeholderShirtNumbers: { rival: [6, 4, 5, 3], mate: [9, 11, 7] },
};

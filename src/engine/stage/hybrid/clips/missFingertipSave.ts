/**
 * #16. A shot across goal from the left. The defence turns to follow the
 * fingertip save. The runners stop short of the keeper and react after
 * recovery, even with the camera held wide.
 */
import type { ClipSquadSpec, SquadActorSpec } from "../squadTypes";

const actors: readonly SquadActorSpec[] = [
  {
    id: "save_left", team: "rival", role: "left back tracking the near-post run",
    skinToneIdx: 1, hairToneIdx: 1, start: [-3.77, 4.2], numberSlot: 0,
    legs: [{ from: ["start", 0], to: ["impact", 0], xM: -3.96, zM: 3.1 }],
    idle: "def_ready", reaction: "turn", icon: false,
    post: { goal: "hands_hips", miss: "relief" }, postDelayMs: 140, mirrorIdle: false, bobPhase: 0,
  },
  {
    id: "save_press", team: "rival", role: "midfielder stepping up on the shooter",
    skinToneIdx: 0, hairToneIdx: 1, start: [-1.94, 15.4], numberSlot: 1,
    legs: [{ from: ["start", 0], to: ["contact", -35], xM: -1.87, zM: 13.05 }],
    idle: "def_ready", reaction: "turn", icon: true,
    post: { goal: "hands_head", miss: "relief" }, postDelayMs: 0, mirrorIdle: true, bobPhase: 1,
  },
  {
    id: "save_right", team: "rival", role: "right back protecting the far post",
    skinToneIdx: 2, hairToneIdx: 2, start: [4.36, 4.8], numberSlot: 2,
    legs: [{ from: ["start", 60], to: ["impact", 0], xM: 4.58, zM: 3.35 }],
    idle: "def_ready", reaction: "turn", icon: false,
    post: { goal: "stare", miss: "relief" }, postDelayMs: 180, mirrorIdle: false, bobPhase: 2,
  },
  {
    id: "save_cover", team: "rival", role: "centre-back backing off on the right",
    skinToneIdx: 1, hairToneIdx: 2, start: [2.73, 13.4], numberSlot: 3,
    legs: [{ from: ["start", 60], to: ["contact", 0], xM: 2.87, zM: 12.65 }],
    idle: "def_ready", reaction: "turn", icon: true,
    post: { goal: "hands_hips", miss: "relief" }, postDelayMs: 80, mirrorIdle: true, bobPhase: 3,
  },
  {
    id: "save_near", team: "mate", role: "attacker waiting to pounce on a parry",
    skinToneIdx: 0, hairToneIdx: 0, start: [-2.36, 12.3], numberSlot: 0,
    legs: [{ from: ["start", 40], to: ["impact", 0], xM: -2.85, zM: 9.15 }],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "arms_up", miss: "hands_head" }, postDelayMs: 100, mirrorIdle: false, bobPhase: 0,
  },
  {
    id: "save_far", team: "mate", role: "forward following the flight to the far post",
    skinToneIdx: 2, hairToneIdx: 0, start: [3.45, 8.3], numberSlot: 1,
    legs: [{ from: ["start", 0], to: ["impact", 60], xM: 3.85, zM: 6.6 }],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "jump", miss: "hands_head" }, postDelayMs: 40, mirrorIdle: true, bobPhase: 1,
  },
  {
    id: "save_wide", team: "mate", role: "right winger arriving for a loose ball",
    skinToneIdx: 1, hairToneIdx: 1, start: [2.3, 16.5], numberSlot: 2,
    legs: [
      { from: ["start", 0], to: ["impact", 0], xM: 1.87, zM: 13.4 },
      { from: ["cut", 0], to: ["cut", 166], xM: 2.54, zM: 13.9 },
    ],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "arms_up", miss: "hands_head" }, postDelayMs: 220, mirrorIdle: false, bobPhase: 2,
  },
];

export const MISS_FINGERTIP_SAVE_SQUAD: ClipSquadSpec = {
  clip: "miss_fingertip_save",
  layout: "edge_open_play",
  actors,
  gimmick: null,
  dollyContainment: "fly_past",
  placeholderShirtNumbers: { rival: [6, 4, 5, 3], mate: [9, 11, 7] },
};

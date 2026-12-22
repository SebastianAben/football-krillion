/**
 * #18. Leave the centre clear for the rising ball. Stagger the two lines
 * down the channels, with the nearest players following the flight and
 * the back line relaxing first as it sails into the stand.
 */
import type { ClipSquadSpec, SquadActorSpec } from "../squadTypes";

const actors: readonly SquadActorSpec[] = [
  {
    id: "sky_left", team: "rival", role: "full-back covering the left channel",
    skinToneIdx: 0, hairToneIdx: 0, start: [-4.55, 2.55], numberSlot: 0,
    legs: [{ from: ["start", 0], to: ["impact", 0], xM: -4.8, zM: 1.22 }],
    idle: "def_ready", reaction: "turn", icon: false,
    post: { goal: "hands_hips", miss: "relief" }, postDelayMs: 0, mirrorIdle: false, bobPhase: 2,
  },
  {
    id: "sky_near", team: "rival", role: "centre-back marking the near run",
    skinToneIdx: 2, hairToneIdx: 0, start: [-3.16, 6.3], numberSlot: 1,
    legs: [{ from: ["start", 50], to: ["contact", 0], xM: -3.17, zM: 5.3 }],
    idle: "def_ready", reaction: "turn", icon: true,
    post: { goal: "hands_head", miss: "relief" }, postDelayMs: 100, mirrorIdle: true, bobPhase: 3,
  },
  {
    id: "sky_right", team: "rival", role: "right back retreating toward the far post",
    skinToneIdx: 1, hairToneIdx: 1, start: [4.09, 1.95], numberSlot: 2,
    legs: [{ from: ["start", 0], to: ["impact", 0], xM: 4.37, zM: 0.65 }],
    idle: "def_ready", reaction: "turn", icon: false,
    post: { goal: "stare", miss: "relief" }, postDelayMs: 60, mirrorIdle: false, bobPhase: 0,
  },
  {
    id: "sky_cover", team: "rival", role: "defender dropping on the far side",
    skinToneIdx: 0, hairToneIdx: 1, start: [3.47, 4.0], numberSlot: 3,
    legs: [{ from: ["start", 30], to: ["contact", 0], xM: 3.77, zM: 3.15 }],
    idle: "def_ready", reaction: "turn", icon: true,
    post: { goal: "hands_hips", miss: "relief" }, postDelayMs: 140, mirrorIdle: true, bobPhase: 1,
  },
  {
    id: "sky_late", team: "mate", role: "late runner on the left",
    skinToneIdx: 2, hairToneIdx: 2, start: [-3.21, 7.55], numberSlot: 0,
    legs: [{ from: ["start", 0], to: ["impact", 0], xM: -3.05, zM: 7.9 }],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "arms_up", miss: "hands_head" }, postDelayMs: 40, mirrorIdle: false, bobPhase: 2,
  },
  {
    id: "sky_far", team: "mate", role: "forward attacking the right channel",
    skinToneIdx: 1, hairToneIdx: 2, start: [3.65, 3.1], numberSlot: 1,
    legs: [{ from: ["start", 60], to: ["impact", 0], xM: 3.76, zM: 2.3 }],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "jump", miss: "hands_head" }, postDelayMs: 180, mirrorIdle: true, bobPhase: 3,
  },
  {
    id: "sky_wing", team: "mate", role: "winger awaiting a second ball",
    skinToneIdx: 0, hairToneIdx: 0, start: [3.23, 5.1], numberSlot: 2,
    legs: [
      { from: ["contact", -250], to: ["impact", 0], xM: 3.34, zM: 4.45 },
      { from: ["post", 340], to: ["post", 530], xM: 2.93, zM: 4.28 },
    ],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "arms_up", miss: "hands_head" }, postDelayMs: 530, mirrorIdle: false, bobPhase: 0,
  },
];

export const MISS_SKIED_OVER_THE_BAR_SQUAD: ClipSquadSpec = {
  clip: "miss_skied_over_the_bar",
  layout: "edge_open_play",
  actors,
  gimmick: null,
  dollyContainment: "fly_past",
  placeholderShirtNumbers: { rival: [6, 4, 5, 3], mate: [9, 11, 7] },
};

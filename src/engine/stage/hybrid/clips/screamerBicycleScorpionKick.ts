/**
 * #11 `screamer_bicycle_scorpion_kick` squad, authored at production depth (spec §3 `cross_at_edge`,
 * 4 R + 3 M, D1-D3).
 *
 * Situation: a cross from the right wing (production approach from (8, 3, 28), off-frame; no crosser
 * actor is drawn) drops onto the striker at the edge of the play, 29.6 m out, who volleys it
 * overhead into the top-right corner (D2: production drive to (2.4, 1.9, -2.2), apex 2.4 m).
 * Open play as in the approved T4 look (D3): no wall, no manager.
 *
 * Placement rules the production geometry forces (wide lens f 422, camY 2.88, camZ 36.7, camX 0):
 * - The cross runs at z 28-29.2 from x 8 to -0.6, ~2-3 m high: nobody stands within 0.4 m of that
 *   depth band on the cross side (C4 sweeps the approach too).
 * - The ball stays 1.9-2.4 m high in flight, i.e. at head height: every body keeps >= 0.85 m
 *   lateral clearance from the flight line x(z) = -0.6 + 3.0 (29.2 - z) / 31.4.
 * - Players deeper than z ~21 project into the goal-mouth rows, so they stand outside the goal's
 *   screen columns (C2 keeper sightline); nearer players project below the goal line.
 * - Near players are pulled into the narrow phone crop (|x| <= 4.7 m at z 20, <= 3.5 m at z 24).
 * Pigeons (fixed size) and the 3 photographers stay host-drawn behind the goal (GSR), so the
 * gimmick adds no on-pitch humans and no icons on the hybrid path.
 */
import type { ClipSquadSpec, SquadActorSpec } from "../squadTypes";

const actors: readonly SquadActorSpec[] = [
  {
    id: "t4b_marker", team: "rival", role: "midfielder stepping out from the line to close the striker down",
    skinToneIdx: 1, hairToneIdx: 0, start: [-2.3, 20.9], numberSlot: 0,
    legs: [{ from: ["start", 200], to: ["contact", -60], xM: -1.6, zM: 21.9 }],
    idle: "def_ready", reaction: "block", icon: true,
    post: { goal: "hands_head", miss: "arms_up" }, postDelayMs: 40, mirrorIdle: false, bobPhase: 0,
  },
  {
    id: "t4b_cb_left", team: "rival", role: "left centre-back holding the line",
    skinToneIdx: 2, hairToneIdx: 1, start: [-2.9, 19.6], numberSlot: 1,
    legs: [{ from: ["start", 0], to: ["contact", -40], xM: -2.5, zM: 19.0 }],
    idle: "def_ready", reaction: "turn", icon: true,
    post: { goal: "hands_hips", miss: "arms_up" }, postDelayMs: 100, mirrorIdle: true, bobPhase: 2,
  },
  {
    id: "t4b_cb_right", team: "rival", role: "right centre-back stepping across toward the cross",
    skinToneIdx: 0, hairToneIdx: 2, start: [3.3, 18.6], numberSlot: 2,
    legs: [{ from: ["start", 80], to: ["contact", 0], xM: 2.8, zM: 18.0 }],
    idle: "def_ready", reaction: "turn", icon: true,
    post: { goal: "stare", miss: "arms_up" }, postDelayMs: 0, mirrorIdle: false, bobPhase: 1,
  },
  {
    id: "t4b_rb", team: "rival", role: "right back recovering from the crosser",
    skinToneIdx: 1, hairToneIdx: 1, start: [3.9, 21.4], numberSlot: 3,
    legs: [{ from: ["start", 0], to: ["impact", 0], xM: 3.6, zM: 19.4 }],
    idle: "def_ready", reaction: "turn", icon: false,
    post: { goal: "hands_head", miss: "arms_up" }, postDelayMs: 180, mirrorIdle: true, bobPhase: 3,
  },
  {
    id: "t4b_runner_left", team: "mate", role: "centre-forward attacking the far post",
    skinToneIdx: 0, hairToneIdx: 0, start: [-3.6, 16.2], numberSlot: 0,
    legs: [
      { from: ["start", 60], to: ["impact", 60], xM: -3.5, zM: 11.6 },
      { from: ["post", 120], to: ["post", 880], xM: -3.0, zM: 15.0 },
    ],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "jump", miss: "hands_head" }, postDelayMs: 880, mirrorIdle: false, bobPhase: 1,
  },
  {
    id: "t4b_runner_right", team: "mate", role: "winger arriving at the near post",
    skinToneIdx: 2, hairToneIdx: 2, start: [3.4, 14.4], numberSlot: 1,
    legs: [{ from: ["start", 0], to: ["impact", 40], xM: 3.7, zM: 10.2 }],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "arms_up", miss: "hands_head" }, postDelayMs: 60, mirrorIdle: false, bobPhase: 2,
  },
  {
    id: "t4b_support", team: "mate", role: "midfielder on the edge waiting for a knock-down",
    skinToneIdx: 1, hairToneIdx: 2, start: [-3.6, 21.9], numberSlot: 2,
    legs: [
      { from: ["start", 120], to: ["contact", -80], xM: -3.3, zM: 21.2 },
      { from: ["post", 0], to: ["post", 760], xM: -2.4, zM: 24.6 },
    ],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "jump", miss: "hands_head" }, postDelayMs: 760, mirrorIdle: true, bobPhase: 0,
  },
];

export const SCREAMER_BICYCLE_SCORPION_KICK_SQUAD: ClipSquadSpec = {
  clip: "screamer_bicycle_scorpion_kick",
  layout: "cross_at_edge",
  actors,
  // Production `t4_pigeons_flash`: 5 pigeons (fixed size) + 3 photographers behind the goal. The
  // hybrid path owns no on-pitch human of it, so "drawn" adds nothing to the human budget.
  gimmick: { id: "t4_pigeons_flash", mode: "drawn", shirtNumbers: [] },
  dollyContainment: "fly_past",
  // Placeholder numbers (unique per team); teammates never carry a shipped rig's #10.
  placeholderShirtNumbers: { rival: [6, 4, 5, 2], mate: [9, 7, 8] },
};

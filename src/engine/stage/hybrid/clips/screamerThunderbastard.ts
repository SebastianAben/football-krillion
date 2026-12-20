/**
 * #10 `screamer_30_yard_thunderbastard` squad, re-authored at production depth (spec §4.4, D1-D3).
 *
 * Source: the owner-approved lab T4 open-play layout (`hybridSquadLayout.ts` HYBRID_T4_SQUAD,
 * 7 rivals + 5 teammates, no wall, no manager). Seeded with the screen-preserving remap
 * z' = k z, x' = x, k = f'/f = 420.6 / 506 = 0.831 (the production wide lens re-solved from
 * z_c 29.5 m with the lab goal scale 11.5 px/m; the dolly-end lens scales by the same k with the
 * lab's camY / horizon / camX), so unregulated players keep their lab screen spots on the wide
 * shot AND at the dolly end.
 *
 * Re-solved against the PRODUCTION ball line (D2: the drive from (-0.79, 0.11, 29) to the bar
 * (0.6, 2.38, 0), crossing the centre-back line at x ~ -0.35, y ~ 1.0, i.e. ~0.8 m left of and
 * ~0.6 m lower than the lab rocket at that depth):
 * - centre-back pair: the shot lane is shifted with the ball line; the right centre-back takes
 *   the near miss (ball ~0.2 m past his ducked shoulder, `nearMiss` window [0.15, 0.30] m).
 * - the closer steps out from the ball's RIGHT: on the lab's left side the lunge (`def_block`)
 *   would meet the production ball, and the dolly-end crop leaves no room further left.
 */
import type { ClipSquadSpec, SquadActorSpec } from "../squadTypes";

const actors: readonly SquadActorSpec[] = [
  {
    id: "t4_closer", team: "rival", role: "midfielder stepping out to close the shooter down",
    skinToneIdx: 0, hairToneIdx: 1, start: [2.9, 21.2], numberSlot: 0,
    legs: [{ from: ["start", 60], to: ["contact", -40], xM: 2.1, zM: 22.1 }],
    idle: "def_ready", reaction: "block", icon: true,
    post: { goal: "hands_hips", miss: "arms_up" }, postDelayMs: 0, mirrorIdle: false, bobPhase: 0,
  },
  {
    id: "t4_cb_left", team: "rival", role: "left centre-back holding a high line",
    skinToneIdx: 2, hairToneIdx: 2, start: [-2.65, 19.45], numberSlot: 1,
    legs: [{ from: ["start", 0], to: ["contact", -100], xM: -1.85, zM: 19.45 }],
    idle: "def_ready", reaction: "turn", icon: true,
    post: { goal: "hands_head", miss: "arms_up" }, postDelayMs: 60, mirrorIdle: true, bobPhase: 2,
  },
  {
    // Near miss: static until the ball is past, then a scrambling step away from its line, then
    // he turns to watch.
    id: "t4_cb_right", team: "rival", role: "right centre-back the rocket whistles past",
    skinToneIdx: 1, hairToneIdx: 0, start: [0.41, 21.2], numberSlot: 2,
    legs: [{ from: ["flight", 260], to: ["flight", 540], xM: 1.36, zM: 21.2 }],
    idle: "def_ready", reaction: "flinch", icon: true,
    post: { goal: "hands_hips", miss: "arms_up" }, postDelayMs: 120, mirrorIdle: false, bobPhase: 1,
  },
  {
    id: "t4_dm", team: "rival", role: "holding midfielder dropping into the hole",
    skinToneIdx: 0, hairToneIdx: 2, start: [3.6, 18.29], numberSlot: 3,
    legs: [{ from: ["start", 120], to: ["contact", 0], xM: 2.4, zM: 15.79 }],
    idle: "def_ready", reaction: "turn", icon: false,
    post: { goal: "stare", miss: "arms_up" }, postDelayMs: 0, mirrorIdle: true, bobPhase: 3,
  },
  {
    id: "t4_rb", team: "rival", role: "right back tracking back",
    skinToneIdx: 2, hairToneIdx: 1, start: [5.0, 16.62], numberSlot: 4,
    legs: [{ from: ["start", 0], to: ["impact", 0], xM: 3.8, zM: 13.63 }],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "hands_hips", miss: "arms_up" }, postDelayMs: 200, mirrorIdle: false, bobPhase: 2,
  },
  {
    id: "t4_lb", team: "rival", role: "left back following the centre-forward",
    skinToneIdx: 1, hairToneIdx: 1, start: [-4.0, 12.8], numberSlot: 5,
    legs: [{ from: ["contact", -200], to: ["impact", 120], xM: -3.55, zM: 9.31 }],
    idle: "def_ready", reaction: "turn", icon: false,
    post: { goal: "hands_head", miss: "arms_up" }, postDelayMs: 140, mirrorIdle: true, bobPhase: 0,
  },
  {
    id: "t4_cover", team: "rival", role: "covering defender drifting back toward the far post",
    skinToneIdx: 0, hairToneIdx: 0, start: [5.9, 8.64], numberSlot: 6,
    legs: [{ from: ["start", 0], to: ["impact", 0], xM: 5.3, zM: 6.65 }],
    idle: "def_ready", reaction: "turn", icon: false,
    post: { goal: "hands_head", miss: "arms_up" }, postDelayMs: 220, mirrorIdle: false, bobPhase: 3,
  },
  {
    id: "t4_cf", team: "mate", role: "centre-forward attacking the near post",
    skinToneIdx: 1, hairToneIdx: 0, start: [-4.2, 10.81], numberSlot: 0,
    legs: [
      { from: ["start", 80], to: ["impact", 100], xM: -3.7, zM: 7.48 },
      { from: ["post", 120], to: ["post", 900], xM: -3.2, zM: 11.64 },
    ],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "jump", miss: "hands_head" }, postDelayMs: 900, mirrorIdle: false, bobPhase: 1,
  },
  {
    id: "t4_runner", team: "mate", role: "late runner in behind the line, left half-space",
    skinToneIdx: 2, hairToneIdx: 0, start: [-3.1, 15.29], numberSlot: 1,
    legs: [
      { from: ["contact", -260], to: ["impact", 60], xM: -2.9, zM: 13.96 },
      { from: ["post", 60], to: ["post", 700], xM: -2.6, zM: 18.6 },
    ],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "jump", miss: "hands_head" }, postDelayMs: 700, mirrorIdle: true, bobPhase: 3,
  },
  {
    id: "t4_winger", team: "mate", role: "right winger arriving from the flank",
    skinToneIdx: 0, hairToneIdx: 2, start: [6.0, 13.8], numberSlot: 2,
    legs: [{ from: ["start", 0], to: ["impact", 0], xM: 4.7, zM: 10.47 }],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "arms_up", miss: "hands_head" }, postDelayMs: 80, mirrorIdle: false, bobPhase: 0,
  },
  {
    id: "t4_left_wide", team: "mate", role: "left wide attacker running in",
    skinToneIdx: 2, hairToneIdx: 1, start: [-4.4, 13.5], numberSlot: 3,
    legs: [{ from: ["start", 40], to: ["impact", 80], xM: -3.7, zM: 10.8 }],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "arms_up", miss: "hands_head" }, postDelayMs: 160, mirrorIdle: true, bobPhase: 1,
  },
  {
    id: "t4_support", team: "mate", role: "trailing support behind the play",
    skinToneIdx: 1, hairToneIdx: 2, start: [2.5, 21.61], numberSlot: 4,
    legs: [
      { from: ["start", 0], to: ["contact", -100], xM: 2.0, zM: 21.61 },
      { from: ["post", 0], to: ["post", 800], xM: 2.3, zM: 23.11 },
    ],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "jump", miss: "hands_head" }, postDelayMs: 800, mirrorIdle: true, bobPhase: 2,
  },
];

export const SCREAMER_THUNDERBASTARD_SQUAD: ClipSquadSpec = {
  clip: "screamer_30_yard_thunderbastard",
  layout: "open_play_long",
  actors,
  nearMiss: { actorId: "t4_cb_right", minM: 0.15, maxM: 0.3 },
  // D3: open play replaces the 6-man linked wall; the gimmick id stays mapped (production cues
  // unchanged) but the hybrid path never draws it. No manager cameo.
  gimmick: { id: "t4_linked_wall", mode: "retired", shirtNumbers: [] },
  dollyContainment: "full_squad",
  // Lab numbers; teammates never carry a shipped rig's #10.
  placeholderShirtNumbers: { rival: [8, 4, 5, 6, 2, 3, 15], mate: [9, 8, 7, 11, 6] },
};

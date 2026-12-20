/**
 * #7 `outside_box_top_bins_curler` squad, re-authored at production depth (spec §4.4, D1/D2).
 *
 * Source: the owner-approved lab T3 busy free kick (`hybridSquadLayout.ts` HYBRID_T3_SQUAD:
 * dummy runner beside the ball, marking pairs with the rival goal-side and half a step inside
 * his man, a zonal defender), plus the production 4-man wall + Excluder (`t3_free_kick_wall`,
 * regulated: wall z 11.35 = ball - 9.15 m, drawn from `sampleGimmicks`, not re-authored).
 *
 * Changes the production geometry forces:
 * - MIRRORED. The lab curler dipped into the top-LEFT corner with the keeper diving left, so the
 *   lab kept its box players right of the goal. The production curler (D2) bends into the
 *   top-RIGHT corner (3.43, 2.01) with the keeper diving to x 2.6, so the pairs move to the left
 *   post / left channel and the zonal defender to the far (left) edge: off the target corner and
 *   off the keeper's dive, as in the lab.
 * - COMPRESSED into the phone crop. The lab never PAR-checked its T3 squad (its zonal defender
 *   drew at x ~90 px); C1 holds every drawn T3 player inside `STAGE_PROTECTED_RECT` on every tick
 *   of the static camera. Depths are seeded with z' = 0.757 z (k = f'/f = 720.7 / 952) and x is
 *   pulled in to the crop at each depth.
 * - The dummy runner stays ball-relative (right of the ball, 1.2 m out, 1.45 m nearer the goal),
 *   because the production striker also runs in from the ball's left.
 */
import type { ClipSquadSpec, SquadActorSpec } from "../squadTypes";

const actors: readonly SquadActorSpec[] = [
  {
    id: "t3_dummy", team: "mate", role: "dummy runner beside the ball",
    skinToneIdx: 2, hairToneIdx: 0, start: [0.16, 19.05], numberSlot: 0,
    legs: [
      { from: ["contact", -330], to: ["contact", -80], xM: 1.36, zM: 17.75 },
      { from: ["post", 80], to: ["post", 760], xM: 0.06, zM: 18.65 },
    ],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "jump", miss: "hands_head" }, postDelayMs: 760, mirrorIdle: false, bobPhase: 1,
  },
  {
    id: "t3_mate_post", team: "mate", role: "attacker outside the left post",
    skinToneIdx: 0, hairToneIdx: 1, start: [-4.4, 4.84], numberSlot: 1,
    legs: [{ from: ["flight", 0], to: ["impact", -60], xM: -4.0, zM: 3.79 }],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "arms_up", miss: "hands_head" }, postDelayMs: 40, mirrorIdle: false, bobPhase: 0,
  },
  {
    id: "t3_rival_post", team: "rival", role: "marker on the near-side post",
    skinToneIdx: 1, hairToneIdx: 2, start: [-3.9, 4.24], numberSlot: 0,
    legs: [{ from: ["flight", 40], to: ["impact", -40], xM: -3.55, zM: 3.41 }],
    idle: "def_ready", reaction: "turn", icon: false,
    post: { goal: "hands_head", miss: "arms_up" }, postDelayMs: 100, mirrorIdle: true, bobPhase: 2,
  },
  {
    id: "t3_mate_left", team: "mate", role: "attacker on the left of the box",
    skinToneIdx: 1, hairToneIdx: 0, start: [-3.75, 8.78], numberSlot: 2,
    legs: [{ from: ["contact", -120], to: ["impact", -80], xM: -3.4, zM: 6.81 }],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "jump", miss: "hands_head" }, postDelayMs: 160, mirrorIdle: true, bobPhase: 3,
  },
  {
    id: "t3_rival_left", team: "rival", role: "marker goal-side on the left",
    skinToneIdx: 0, hairToneIdx: 1, start: [-3.3, 8.18], numberSlot: 1,
    legs: [{ from: ["contact", -80], to: ["impact", -60], xM: -3.0, zM: 6.36 }],
    idle: "def_block", reaction: "turn", icon: false,
    post: { goal: "hands_hips", miss: "arms_up" }, postDelayMs: 60, mirrorIdle: false, bobPhase: 1,
  },
  {
    id: "t3_mate_right", team: "mate", role: "attacker in the right channel",
    skinToneIdx: 2, hairToneIdx: 1, start: [3.4, 10.14], numberSlot: 3,
    legs: [{ from: ["contact", -60], to: ["impact", -100], xM: 3.75, zM: 8.9 }],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "arms_up", miss: "hands_head" }, postDelayMs: 120, mirrorIdle: false, bobPhase: 2,
  },
  {
    id: "t3_rival_right", team: "rival", role: "marker goal-side in the right channel",
    skinToneIdx: 2, hairToneIdx: 2, start: [3.0, 9.54], numberSlot: 2,
    legs: [{ from: ["contact", -40], to: ["impact", -80], xM: 3.5, zM: 8.3 }],
    idle: "def_ready", reaction: "turn", icon: true,
    post: { goal: "hands_hips", miss: "arms_up" }, postDelayMs: 40, mirrorIdle: true, bobPhase: 0,
  },
  {
    id: "t3_rival_edge", team: "rival", role: "zonal defender on the far edge of the box",
    skinToneIdx: 1, hairToneIdx: 0, start: [-2.7, 12.6], numberSlot: 3,
    legs: [],
    idle: "def_ready", reaction: "turn", icon: false,
    post: { goal: "stare", miss: "arms_up" }, postDelayMs: 0, mirrorIdle: false, bobPhase: 3,
  },
];

export const OUTSIDE_BOX_TOP_BINS_CURLER_SQUAD: ClipSquadSpec = {
  clip: "outside_box_top_bins_curler",
  layout: "free_kick_wall",
  actors,
  // Owner approved the wall coverage ceiling (Q13a). Both pins come from the regulated production wall, which
  // neither the squad nor the camera can move. The Q13 ceiling and the 3-icon squad gate still
  // apply to everything else.
  pinnedDeviations: [
    {
      // MEASURED (S3). The 4-man wall (z 11.35 = ball - 9.15 m, x 0.19-1.75, production
      // `t3_free_kick_wall`) alone covers 27.1 % of the keeper mouth at t0. Q13's 12.8 / 21.5 %
      // were calibrated on the lab T4 open play, which has no wall: the lab T4 squad gives
      // 9.10 / 18.12 % with this metric. The approved lab T3 frame itself measures wall 23.1 % at
      // t0 and 29.7 % mean post-kick. Hiding the wall needs camY >= 4.6 m (crossbar leaves the
      // PAR top) or camX -5 m (goal leaves the PAR right). The gate (squad + striker + Excluder)
      // stays <= the Q13 ceiling. Coverage WITH the wall is pinned to the measured maximum over
      // rig x RM x policy (S3 30.97 % / 35.12 %). S4 tightens the mean ceiling to 35.1 %.
      constraint: "C2",
      target: "wall",
      max: { t0: 0.31, meanPostKick: 0.351 },
      reason: "T3 regulated free-kick wall covers the lower goal mouth (approved lab look: 23.1 % / 29.7 %)",
    },
    {
      // MEASURED (S3). Production `t3_free_kick_wall` gives a bang icon to all 4 wall slots and
      // to the Excluder on the pass, and the lab's approved `sampleWalls` also bangs every slot.
      // The lab T3 peaked at 5 icons. Here the squad adds 1 (t3_rival_right), for 6 in total.
      // No icon pair overlaps (C10).
      constraint: "C7",
      target: "gimmick_icons",
      max: { count: 6 },
      reason: "Production wall + Excluder bang on the pass (approved lab look peaked at 5 icons)",
    },
  ],
  // Production wall + Excluder, drawn on the hybrid path; numbers = lab HYBRID_T3_WALL_SHIRT_NUMBERS.
  gimmick: { id: "t3_free_kick_wall", mode: "drawn", shirtNumbers: [5, 4, 6, 15] },
  dollyContainment: "fly_past",
  // Lab numbers (unique per team incl. the wall's 5/4/6/15); teammates never carry #10.
  placeholderShirtNumbers: { rival: [2, 3, 14, 18], mate: [8, 9, 7, 11] },
};

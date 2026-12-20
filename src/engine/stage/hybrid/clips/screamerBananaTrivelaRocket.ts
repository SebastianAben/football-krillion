/**
 * #12 `screamer_banana_trivela_rocket` squad, authored at production depth (spec §3
 * `open_play_long` in the left channel, 5 R + 4 M, D1-D3, owner Q12: near miss).
 *
 * Situation: the striker carries the ball down the left channel (contact (-3.3, 29.8)) and hits an
 * outside-of-the-boot trivela. The PRODUCTION banana (D2, `path("curl", 3, -6)`, unchanged: D2a
 * lists #12 as reading already) first swerves further LEFT (ball x -3.64 at z 20.8, ~1.6 m high)
 * and then bends back right across the whole goal into the top-right corner (3, 1.5, -2.2).
 * Open play as in the approved T4 look (D3): no wall, no manager.
 *
 * - Near miss (owner Q12): the closer steps across to block the inside lane, so the trivela
 *   swerves round his OUTSIDE shoulder at head height; he flinches (ref_duck) as it whistles past,
 *   window [0.15, 0.30] m. Everyone else clears the ball by far more.
 * - The defence is shifted to the ball side (left channel): both centre-backs and the left back sit
 *   left of the ball's later path; the right side holds one centre-back marking the late runner
 *   (goal-side, inside his man) and a cover defender at the far post.
 * - Layout is solved against the per-rig camX (-1.79 human / -1.89 bear), not 0: the goal mouth
 *   sits right of screen centre, so box players stand outside its screen columns (C2).
 * - Nobody stands deeper than z 22.4: the dolly (push 13.6 %, end f ~537) would draw a nearer
 *   player above the 1.25x NPC draw-scale cap before he leaves the frame (C5).
 * The drone (fixed size) and the 3 photographers stay host-drawn behind the goal (GSR), so the
 * gimmick adds no on-pitch humans and no icons on the hybrid path.
 */
import type { ClipSquadSpec, SquadActorSpec } from "../squadTypes";

const actors: readonly SquadActorSpec[] = [
  {
    // Near miss: steps across before the strike, static through the crossing, ducks, then a
    // scrambling step back inside and he turns to watch it in.
    id: "t4t_closer", team: "rival", role: "midfielder closing the inside lane, the trivela swerves round him",
    skinToneIdx: 1, hairToneIdx: 0, start: [-2.2, 20.4], numberSlot: 0,
    legs: [
      { from: ["start", 60], to: ["contact", -60], xM: -2.79, zM: 21.3 },
      { from: ["flight", 260], to: ["flight", 520], xM: -2.2, zM: 21.3 },
    ],
    idle: "def_ready", reaction: "flinch", icon: true,
    post: { goal: "hands_head", miss: "arms_up" }, postDelayMs: 80, mirrorIdle: false, bobPhase: 0,
  },
  {
    id: "t4t_cb_left", team: "rival", role: "left centre-back shifted across to the ball side",
    skinToneIdx: 2, hairToneIdx: 1, start: [-5.2, 17.4], numberSlot: 1,
    legs: [{ from: ["start", 0], to: ["contact", -40], xM: -4.9, zM: 16.6 }],
    idle: "def_ready", reaction: "turn", icon: true,
    post: { goal: "hands_hips", miss: "arms_up" }, postDelayMs: 140, mirrorIdle: true, bobPhase: 2,
  },
  {
    id: "t4t_cb_right", team: "rival", role: "right centre-back marking the late runner",
    skinToneIdx: 0, hairToneIdx: 2, start: [3.0, 16.6], numberSlot: 2,
    legs: [{ from: ["start", 100], to: ["impact", 0], xM: 2.75, zM: 15.4 }],
    idle: "def_ready", reaction: "turn", icon: true,
    post: { goal: "stare", miss: "arms_up" }, postDelayMs: 0, mirrorIdle: false, bobPhase: 1,
  },
  {
    id: "t4t_lb", team: "rival", role: "left back tracking the centre-forward",
    skinToneIdx: 1, hairToneIdx: 2, start: [-6.4, 12.4], numberSlot: 3,
    legs: [{ from: ["start", 40], to: ["impact", 80], xM: -5.9, zM: 9.6 }],
    idle: "def_ready", reaction: "turn", icon: false,
    post: { goal: "hands_head", miss: "arms_up" }, postDelayMs: 200, mirrorIdle: true, bobPhase: 3,
  },
  {
    id: "t4t_cover", team: "rival", role: "covering defender holding the far post",
    skinToneIdx: 2, hairToneIdx: 0, start: [4.8, 8.4], numberSlot: 4,
    legs: [{ from: ["start", 0], to: ["impact", 0], xM: 4.4, zM: 6.6 }],
    idle: "def_ready", reaction: "turn", icon: false,
    post: { goal: "hands_hips", miss: "arms_up" }, postDelayMs: 240, mirrorIdle: false, bobPhase: 2,
  },
  {
    id: "t4t_cf", team: "mate", role: "centre-forward attacking the near post",
    skinToneIdx: 0, hairToneIdx: 1, start: [-4.6, 11.4], numberSlot: 0,
    legs: [
      { from: ["start", 60], to: ["impact", 80], xM: -4.2, zM: 7.6 },
      { from: ["post", 120], to: ["post", 880], xM: -4.0, zM: 11.4 },
    ],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "jump", miss: "hands_head" }, postDelayMs: 880, mirrorIdle: false, bobPhase: 1,
  },
  {
    id: "t4t_winger", team: "mate", role: "right winger arriving at the far post",
    skinToneIdx: 2, hairToneIdx: 2, start: [5.0, 13.2], numberSlot: 1,
    legs: [{ from: ["start", 0], to: ["impact", 0], xM: 4.4, zM: 9.6 }],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "arms_up", miss: "hands_head" }, postDelayMs: 100, mirrorIdle: false, bobPhase: 3,
  },
  {
    id: "t4t_runner", team: "mate", role: "late runner through the right half-space",
    skinToneIdx: 1, hairToneIdx: 0, start: [1.8, 21.8], numberSlot: 2,
    legs: [{ from: ["contact", -300], to: ["impact", 60], xM: 2.8, zM: 18.4 }],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "arms_up", miss: "hands_head" }, postDelayMs: 40, mirrorIdle: true, bobPhase: 0,
  },
  {
    id: "t4t_support", team: "mate", role: "overlapping full-back trailing down the left",
    skinToneIdx: 0, hairToneIdx: 2, start: [-5.6, 22.2], numberSlot: 3,
    legs: [
      { from: ["start", 0], to: ["contact", -100], xM: -5.4, zM: 21.6 },
      { from: ["post", 0], to: ["post", 800], xM: -4.4, zM: 24.2 },
    ],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "jump", miss: "hands_head" }, postDelayMs: 800, mirrorIdle: true, bobPhase: 1,
  },
];

export const SCREAMER_BANANA_TRIVELA_ROCKET_SQUAD: ClipSquadSpec = {
  clip: "screamer_banana_trivela_rocket",
  layout: "open_play_long",
  actors,
  nearMiss: { actorId: "t4t_closer", minM: 0.15, maxM: 0.3 },
  // Production `t4_drone_flash`: drone (fixed size) + 3 photographers behind the goal. The hybrid
  // path owns no on-pitch human of it, so "drawn" adds nothing to the human budget.
  gimmick: { id: "t4_drone_flash", mode: "drawn", shirtNumbers: [] },
  dollyContainment: "fly_past",
  // Placeholder numbers (unique per team); teammates never carry a shipped rig's #10.
  placeholderShirtNumbers: { rival: [8, 5, 4, 3, 2], mate: [9, 11, 7, 3] },
};

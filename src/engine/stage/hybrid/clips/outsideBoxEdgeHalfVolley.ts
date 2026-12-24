/**
 * #9 `outside_box_edge_half_volley` squad, authored at production depth (spec §3 `second_ball`:
 * closing pair + late slider (gimmick) + 2 R + 3 M, D1/D2).
 *
 * Situation (owner request 2026-12-20, "the ball should not drop out of the sky"): on the hybrid
 * path a teammate (`t3v_layoff`) steps onto the ball at (1.95, 17.8), right of and ahead of the
 * striker, and chips it to him at 270 ms (apex 1.6 m, `HYBRID_APPROACH_OVERRIDES` in
 * `hybrid/ballTrack.ts`); it lands, still falling, on the unchanged contact point at the unchanged
 * contact time and the striker meets it on the half volley at the edge of the box (contact
 * (-1.2, 21)). The production timeline itself still holds the older approach (a clearance
 * dropping from (-0.6, 9, 27) behind the camera). The PRODUCTION drive (D2, unchanged) stays LOW (0.4-1.3 m) all the way to
 * (1.6, 1.3, -2.2) and splits the production closing pair (`t3_closing_pair`, regulated by the
 * gimmick plan: x -1.25 / 1.45 at z 12.2) while the late slider (3.1, 14.6) -> (2.4, 13.6) dives in
 * too late. The squad is the rest of the box: a far-post runner pair on each side and a teammate
 * who plays the pass-in, everybody well wide of the low ball line
 * x(z) = -0.86 + 2.46 (20.5 - z) / 22.7.
 *
 * - Every squad player outside the goal's screen columns or below the goal line on screen (C2):
 *   deeper players sit in the narrow lateral window between the goal columns and the phone crop.
 * - Nobody nearer than z 20.4 (the 1:1 b96 art would draw above the 1.25x cap, C5).
 * - No squad icons: the gimmick alone already shows 3 (closing pair + slider, C7 total <= 3).
 * - The passer starts clear of the goal mouth's screen columns and from 700 ms stands at their
 *   right edge, inside the strip the right closer already covers, so the C2 pins below do not grow
 *   (measured worst 24.91 % t0 / 30.68 % mean with the closing pair, pin 25.0 / 30.7); he steps
 *   left onto the ball only between those beats, inside the phone crop (worst margin 0.1 px).
 * - Follow-up 2026-12-20 (owner): the chip uses dedicated npc-pass.png poses (plant, swing,
 *   contact, follow-through; `squadSampler`), the striker meets the chip on the half volley with
 *   no chest trap (`hybrid/strikerLeadIn.ts`), and after the goal the passer runs up toward the
 *   striker facing the camera (post + 60 -> post + 820 to (1.5, 20.2)) and jumps beside him. The
 *   jump starts at post + 820, like the pre-pass-in lay-off's: starting it earlier, or jumping
 *   nearer the striker, lifts the passer into the goal mouth and breaks the closing-pair C2 pin
 *   (bear 30.8-32.6 % vs 30.7 %; jumping in the centre also breaks C3), measured.
 *
 * Pinned deviations (owner approved 2026-12-20): all three come from the production closing-pair
 * gimmick itself and are measured with an EMPTY squad as well. See `pinnedDeviations` and
 * `framingExceptions` below.
 */
import type { ClipSquadSpec, SquadActorSpec } from "../squadTypes";

const actors: readonly SquadActorSpec[] = [
  {
    // Passer (owner request 2026-12-20, `HYBRID_APPROACH_OVERRIDES`): starts clear of the goal
    // mouth's screen columns (C2 t0), steps onto the ball resting at (1.95, 17.8) by 150 ms, chips
    // it at 270 ms (npc-pass.png plant / swing / contact / follow-through poses in `squadSampler`),
    // drifts back right to the edge of the mouth columns before the striker's contact, then runs
    // up toward the striker (front art) and jumps beside him at the end of the celebration.
    id: "t3v_layoff", team: "mate", role: "midfielder chipping the ball up for the striker's half volley",
    skinToneIdx: 1, hairToneIdx: 0, start: [2.52, 16.8], numberSlot: 0,
    legs: [
      { from: ["start", 0], to: ["start", 150], xM: 2.1, zM: 17.4 },
      { from: ["start", 470], to: ["contact", -100], xM: 2.31, zM: 17.2 },
      { from: ["post", 60], to: ["post", 820], xM: 1.5, zM: 20.2 },
    ],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "jump", miss: "hands_head" }, postDelayMs: 820, mirrorIdle: false, bobPhase: 1,
  },
  {
    id: "t3v_runner_left", team: "mate", role: "centre-forward peeling off to the left post",
    skinToneIdx: 2, hairToneIdx: 1, start: [-3.4, 9.6], numberSlot: 1,
    legs: [{ from: ["start", 40], to: ["impact", 40], xM: -3.7, zM: 7.0 }],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "arms_up", miss: "hands_head" }, postDelayMs: 80, mirrorIdle: false, bobPhase: 2,
  },
  {
    id: "t3v_runner_right", team: "mate", role: "winger arriving at the far post",
    skinToneIdx: 0, hairToneIdx: 2, start: [3.9, 8.4], numberSlot: 2,
    legs: [{ from: ["contact", -300], to: ["impact", 60], xM: 4.0, zM: 5.6 }],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "jump", miss: "hands_head" }, postDelayMs: 200, mirrorIdle: true, bobPhase: 0,
  },
  {
    id: "t3v_lb", team: "rival", role: "left back covering the near post",
    skinToneIdx: 1, hairToneIdx: 1, start: [-4.3, 5.2], numberSlot: 0,
    legs: [{ from: ["start", 0], to: ["impact", 0], xM: -4.2, zM: 4.4 }],
    idle: "def_ready", reaction: "turn", icon: false,
    post: { goal: "hands_head", miss: "arms_up" }, postDelayMs: 140, mirrorIdle: true, bobPhase: 3,
  },
  {
    id: "t3v_cb", team: "rival", role: "centre-back goal-side of the far-post runner",
    skinToneIdx: 2, hairToneIdx: 0, start: [4.1, 4.6], numberSlot: 1,
    legs: [{ from: ["contact", -200], to: ["impact", 40], xM: 3.95, zM: 3.6 }],
    idle: "def_ready", reaction: "turn", icon: false,
    post: { goal: "hands_hips", miss: "arms_up" }, postDelayMs: 60, mirrorIdle: false, bobPhase: 1,
  },
];

export const OUTSIDE_BOX_EDGE_HALF_VOLLEY_SQUAD: ClipSquadSpec = {
  clip: "outside_box_edge_half_volley",
  layout: "second_ball",
  actors,
  // Owner approved 2026-12-20. All three are production `t3_closing_pair` geometry (positions, poses
  // and timings from `sampleGimmicks`, never moved on the hybrid path) and measure the same with an
  // EMPTY squad. Camera sweep (ball path checked unchanged): camY / horizon (goalLineRowBase
  // 165-168, feetRow 331-340) leave the slider at 9.0 px and C3 >= 5.4 px (the bear striker then
  // leaves the PAR); camX would have to move RIGHT >= 0.23 m for the slider (the bear striker's
  // PAR margin allows 0.13 m) but LEFT >= 0.59 m for C3. Goal / plant scale changes move the
  // production ball start (D2).
  framingExceptions: [
    {
      // MEASURED (S6): the late slider idles at (3.1, 14.6) until 820 ms, 9.0 px past the PAR's
      // right edge (both rigs; camX 0). It is inside once he slides (2.4, 13.6).
      constraint: "C1",
      target: "gimmick_defender_2",
      maxPx: { striker: 9, bear: 9 },
      reason: "Production late slider idles 9 px outside the phone crop before his slide",
    },
  ],
  pinnedDeviations: [
    {
      // MEASURED (S6): the closing pair (x -1.25 / 1.45 at z 12.2) and the slider stand in the shot
      // lane by design: 24.9 % / 30.2-30.6 % with an empty squad. With the squad + striker:
      // worst 24.99 % t0 / 30.68 % mean. The squad + striker gate keeps the Q13 ceiling
      // (2.3 % / <= 4.6 %).
      constraint: "C2",
      target: "closing_pair",
      max: { t0: 0.25, meanPostKick: 0.307 },
      reason: "Production closing pair blocks the shot lane in front of the keeper (Q13a mechanism)",
    },
    {
      // MEASURED (S6): covers all three closing-pair defenders. The measured worst comes from the
      // right closer (1.45, 12.2): he turns to watch (def_look_back) on the pass and his head
      // overlaps the top-right target sightline box by 8.32 px from impact - 150 ms to the end
      // (78 ticks, both rigs, every mode). Squad actors overlap 0 px.
      constraint: "C3",
      target: "closing_pair",
      max: { overlapPx: 8.32 },
      reason: "Production closing pair overlaps the target-corner sightline (worst: right closer's head, 8.32 px)",
    },
  ],
  // Production closing pair + late slider, drawn on the hybrid path at their `sampleGimmicks`
  // positions; numbers are placeholders (rival team, unique with the squad's).
  gimmick: { id: "t3_closing_pair", mode: "drawn", shirtNumbers: [4, 5, 15] },
  dollyContainment: "fly_past",
  // Placeholder numbers (unique per team incl. the gimmick's); teammates never carry #10.
  placeholderShirtNumbers: { rival: [3, 6], mate: [8, 9, 7] },
};

/**
 * #8 `outside_box_dipping_knuckleball` squad, authored at production depth (spec §3
 * `edge_open_play`, 4 R + 3 M, D1/D2).
 *
 * Situation: open play just outside the box. The striker (contact depth 21 m, right of centre) hits
 * a knuckleball that rises to 4.2 m and dips under the bar, left of centre (D2: production `dip`
 * path to (-0.45, 0.92, -2.2), unchanged). The defence has dropped off; nobody gets near the shot.
 *
 * On the raised lens the left midfielder steps up to the D and the two lines stagger in depth.
 * The right channel is narrower because the camera sits 0.52 m left of centre. Keep both lines
 * clear of the goal mouth and inside the phone crop. The bear now meets Q13 without a pin.
 *
 * The LED board + cameraman (`t3_led_cameraman`) are host-drawn behind the goal (GSR), so the
 * gimmick adds no on-pitch humans and no icons on the hybrid path.
 */
import type { ClipSquadSpec, SquadActorSpec } from "../squadTypes";

const actors: readonly SquadActorSpec[] = [
  {
    id: "t3k_dm", team: "rival", role: "holding midfielder on the left edge of the D, too far off the shooter",
    skinToneIdx: 0, hairToneIdx: 1, start: [-3.07, 17.7], numberSlot: 0,
    legs: [{ from: ["start", 120], to: ["contact", -40], xM: -2.94, zM: 18.9 }],
    idle: "def_ready", reaction: "turn", icon: true,
    post: { goal: "hands_head", miss: "arms_up" }, postDelayMs: 60, mirrorIdle: false, bobPhase: 0,
  },
  {
    id: "t3k_cb_left", team: "rival", role: "left centre-back goal-side of the runner",
    skinToneIdx: 2, hairToneIdx: 0, start: [-4.03, 8.4], numberSlot: 1,
    legs: [{ from: ["start", 0], to: ["contact", 0], xM: -4.02, zM: 8.9 }],
    idle: "def_ready", reaction: "turn", icon: true,
    post: { goal: "hands_hips", miss: "arms_up" }, postDelayMs: 120, mirrorIdle: true, bobPhase: 2,
  },
  {
    id: "t3k_cb_right", team: "rival", role: "right centre-back stepping up toward the shooter",
    skinToneIdx: 1, hairToneIdx: 2, start: [3.04, 12.9], numberSlot: 2,
    legs: [{ from: ["start", 60], to: ["contact", -20], xM: 2.85, zM: 14.6 }],
    idle: "def_ready", reaction: "turn", icon: true,
    post: { goal: "stare", miss: "arms_up" }, postDelayMs: 0, mirrorIdle: false, bobPhase: 1,
  },
  {
    id: "t3k_lb", team: "rival", role: "left back covering the far post",
    skinToneIdx: 1, hairToneIdx: 1, start: [-5.38, 4.4], numberSlot: 3,
    legs: [{ from: ["start", 0], to: ["impact", 0], xM: -5.25, zM: 3.8 }],
    idle: "def_ready", reaction: "turn", icon: false,
    post: { goal: "hands_head", miss: "arms_up" }, postDelayMs: 200, mirrorIdle: true, bobPhase: 3,
  },
  {
    id: "t3k_runner", team: "mate", role: "centre-forward drifting into the left channel",
    skinToneIdx: 2, hairToneIdx: 2, start: [-3.93, 13.7], numberSlot: 0,
    legs: [{ from: ["start", 40], to: ["impact", 40], xM: -4.21, zM: 12.1 }],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "jump", miss: "hands_head" }, postDelayMs: 140, mirrorIdle: false, bobPhase: 1,
  },
  {
    id: "t3k_near_post", team: "mate", role: "winger attacking the right post",
    skinToneIdx: 0, hairToneIdx: 0, start: [3.62, 8.8], numberSlot: 1,
    legs: [{ from: ["start", 0], to: ["impact", 0], xM: 3.76, zM: 6.6 }],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "arms_up", miss: "hands_head" }, postDelayMs: 60, mirrorIdle: false, bobPhase: 2,
  },
  {
    id: "t3k_far_post", team: "mate", role: "attacker waiting at the back post for a spill",
    skinToneIdx: 1, hairToneIdx: 2, start: [4.22, 5.0], numberSlot: 2,
    legs: [{ from: ["contact", -200], to: ["impact", 60], xM: 4.28, zM: 4.0 }],
    idle: "def_ready", reaction: "watch", icon: false,
    post: { goal: "jump", miss: "hands_head" }, postDelayMs: 220, mirrorIdle: true, bobPhase: 0,
  },
];

export const OUTSIDE_BOX_DIPPING_KNUCKLEBALL_SQUAD: ClipSquadSpec = {
  clip: "outside_box_dipping_knuckleball",
  layout: "edge_open_play",
  actors,
  // Production LED board + cameraman, behind the goal (host-drawn, GSR). No on-pitch humans.
  gimmick: { id: "t3_led_cameraman", mode: "drawn", shirtNumbers: [] },
  dollyContainment: "fly_past",
  // Placeholder numbers (unique per team); teammates never carry a shipped rig's #10.
  placeholderShirtNumbers: { rival: [6, 4, 5, 3], mate: [9, 11, 7] },
};

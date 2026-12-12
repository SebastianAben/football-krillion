/**
 * Single source of truth for every Option A sprite frame ID (revision spec §E.4).
 *
 * Imported by the runtime frame selector (`optionAFrameTimeline.ts`), the atlas
 * loader (`optionAAtlas.ts`) and the offline baker (`scripts/option-a-baker/poseTables.ts`),
 * so the sheet layout and the schedules can never drift apart.
 *
 * The array order is the sheet cell order (8 columns, row-major).
 */

export const OPTION_A_STRIKER_FRAME_IDS = [
  // 0..38: original keyframes spec inventory (cell order unchanged)
  "idle_0",
  "idle_1",
  "run_0",
  "run_1",
  "run_2",
  "run_3",
  "windup_34",
  "smear_instep",
  "contact_instep",
  "wrap_follow",
  "sidefoot_contact",
  "sidefoot_follow",
  "trivela_windup",
  "trivela_smear",
  "trivela_follow",
  "rabona_cross_smear",
  "rabona_follow",
  "chest_control",
  "volley_smear",
  "volley_follow",
  "lean_back_strike",
  "header_launch",
  "header_strike_smear",
  "bicycle_load",
  "bicycle_smear",
  "bicycle_contact",
  "bicycle_land",
  "celebrate_jump",
  "celebrate_point",
  "swagger_0",
  "swagger_1",
  "dejected_slump",
  "dejected_hands_head",
  "smear_instep_clean",
  "trivela_smear_clean",
  "rabona_cross_smear_clean",
  "volley_smear_clean",
  "header_strike_smear_clean",
  "bicycle_smear_clean",
  // 39..74: revision spec §E.1 (36 new frames)
  "sprint_0",
  "sprint_1",
  "sprint_2",
  "sprint_3",
  "walk_0",
  "walk_1",
  "walk_2",
  "walk_3",
  "chop_0",
  "chop_1",
  "poach_ready",
  "dart_lunge",
  "knuckle_stance",
  "look_up",
  "charge_crouch",
  "cut_drag",
  "backswing_power",
  "bound_air",
  "stab_cock",
  "rabona_cross_load",
  "hurry_lean_back",
  "laces_smear",
  "laces_smear_clean",
  "laces_contact",
  "laces_follow",
  "stab_contact",
  "stab_follow",
  "knuckle_contact",
  "knuckle_freeze",
  "chip_contact",
  "chip_follow",
  "touch_round",
  "carry_tap",
  "sole_roll",
  "toe_tap",
  "bicycle_shift",
] as const;

export type OptionAStrikerFrameId = (typeof OPTION_A_STRIKER_FRAME_IDS)[number];

/** Striker motion class (§C.1). LOCO and AIR windows advance the striker; HOLD never moves. */
export type OptionAStrikerFrameClass = "LOCO" | "AIR" | "HOLD";

const STRIKER_LOCO_FRAMES: ReadonlySet<OptionAStrikerFrameId> = new Set([
  "run_0",
  "run_1",
  "run_2",
  "run_3",
  "sprint_0",
  "sprint_1",
  "sprint_2",
  "sprint_3",
  "walk_0",
  "walk_1",
  "walk_2",
  "walk_3",
  "chop_0",
  "chop_1",
  "dart_lunge",
  "hurry_lean_back",
  "carry_tap",
]);

const STRIKER_AIR_FRAMES: ReadonlySet<OptionAStrikerFrameId> = new Set([
  "header_launch",
  "header_strike_smear",
  "bicycle_smear",
  "bound_air",
]);

export function getOptionAStrikerFrameClass(id: OptionAStrikerFrameId): OptionAStrikerFrameClass {
  if (STRIKER_LOCO_FRAMES.has(id)) return "LOCO";
  if (STRIKER_AIR_FRAMES.has(id)) return "AIR";
  return "HOLD";
}

/**
 * Upright locomotion / idle frames whose back number must ride rigidly with the torso
 * (Task 2: number-to-torso offset constant across idle and run cycles).
 */
export const OPTION_A_UPRIGHT_NUMBER_FRAMES: readonly OptionAStrikerFrameId[] = [
  "idle_0",
  "idle_1",
  "run_0",
  "run_1",
  "run_2",
  "run_3",
  "sprint_0",
  "sprint_1",
  "sprint_2",
  "sprint_3",
  "walk_0",
  "walk_1",
  "walk_2",
  "walk_3",
  "chop_0",
  "chop_1",
  "carry_tap",
];

export const OPTION_A_KEEPER_FRAME_IDS = [
  // 0..14: original keyframes spec inventory
  "ready_0",
  "ready_1",
  "set",
  "rush_0",
  "dive_low_l",
  "dive_high_l",
  "save_stretch_l",
  "parry",
  "land_slide_l",
  "recover",
  "beaten",
  "dive_low_r",
  "dive_high_r",
  "save_stretch_r",
  "land_slide_r",
  // 15..31: revision spec §E.2 (17 new frames)
  "push_l",
  "push_r",
  "shuffle_l",
  "shuffle_r",
  "backpedal_0",
  "backpedal_1",
  "jump_reach",
  "parry_low_l",
  "parry_low_r",
  "smother_l",
  "smother_r",
  "lie_beaten_l",
  "lie_beaten_r",
  "get_up_l",
  "get_up_r",
  "kneel_beaten",
  "watch_up",
] as const;

export type OptionAKeeperFrameId = (typeof OPTION_A_KEEPER_FRAME_IDS)[number];

/** §D.3 small-bucket (20 / 14 px) set: 24 frames, 3 rows of 8. */
export const OPTION_A_KEEPER_SMALL_BUCKET_FRAME_IDS: readonly OptionAKeeperFrameId[] = [
  "ready_0",
  "set",
  "shuffle_l",
  "shuffle_r",
  "backpedal_0",
  "backpedal_1",
  "rush_0",
  "push_l",
  "push_r",
  "jump_reach",
  "dive_low_l",
  "dive_low_r",
  "dive_high_l",
  "dive_high_r",
  "land_slide_l",
  "land_slide_r",
  "lie_beaten_l",
  "lie_beaten_r",
  "beaten",
  "kneel_beaten",
  "get_up_l",
  "get_up_r",
  "recover",
  "watch_up",
];

/** Keeper orientation class (§D.1). */
export type OptionAKeeperFrameClass = "UPRIGHT" | "LOW" | "VERT_AIR" | "HORIZONTAL" | "LYING";

const KEEPER_FRAME_CLASS: Readonly<Record<OptionAKeeperFrameId, OptionAKeeperFrameClass>> = {
  ready_0: "UPRIGHT",
  ready_1: "UPRIGHT",
  set: "UPRIGHT",
  rush_0: "UPRIGHT",
  shuffle_l: "UPRIGHT",
  shuffle_r: "UPRIGHT",
  backpedal_0: "UPRIGHT",
  backpedal_1: "UPRIGHT",
  recover: "UPRIGHT",
  beaten: "UPRIGHT",
  watch_up: "UPRIGHT",
  push_l: "LOW",
  push_r: "LOW",
  get_up_l: "LOW",
  get_up_r: "LOW",
  kneel_beaten: "LOW",
  jump_reach: "VERT_AIR",
  parry: "VERT_AIR",
  dive_low_l: "HORIZONTAL",
  dive_low_r: "HORIZONTAL",
  dive_high_l: "HORIZONTAL",
  dive_high_r: "HORIZONTAL",
  save_stretch_l: "HORIZONTAL",
  save_stretch_r: "HORIZONTAL",
  parry_low_l: "HORIZONTAL",
  parry_low_r: "HORIZONTAL",
  smother_l: "HORIZONTAL",
  smother_r: "HORIZONTAL",
  land_slide_l: "LYING",
  land_slide_r: "LYING",
  lie_beaten_l: "LYING",
  lie_beaten_r: "LYING",
};

export function getOptionAKeeperFrameClass(id: OptionAKeeperFrameId): OptionAKeeperFrameClass {
  return KEEPER_FRAME_CLASS[id];
}

/** §D.1 forbidden orientation-class transitions. */
export function isForbiddenKeeperClassTransition(
  from: OptionAKeeperFrameClass,
  to: OptionAKeeperFrameClass
): boolean {
  if (from === to) return false;
  const pair = `${from}>${to}`;
  return (
    pair === "UPRIGHT>HORIZONTAL" ||
    pair === "HORIZONTAL>UPRIGHT" ||
    pair === "LYING>UPRIGHT" ||
    pair === "HORIZONTAL>VERT_AIR" ||
    pair === "VERT_AIR>HORIZONTAL"
  );
}

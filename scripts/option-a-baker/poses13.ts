import { parsePoseRow, type AuthoredPoseDef } from "./poseTables";
const p = parsePoseRow;
/** [id, pose, grounded] : air poses keep the ground row of their lowest pixel too, lift comes from the script. */
export const K13: ReadonlyArray<readonly [string, AuthoredPoseDef]> = [
  // Front: left hand on the hip, bottle to the mouth (his right hand = screen left).
  ["drink_a", p("0 | 0,180,3 6 6 -20,0,-4 | -10,0,-56 30,0,92 62,0,-6 128 | 2,0,-7 -4 2 | 16,0,8 -26 8")],
  ["drink_b", p("0 | 2,180,3 10 10 -32,0,-4 | -10,0,-56 30,0,92 82,0,-10 122 | 2,0,-7 -4 2 | 16,0,8 -26 8")],
  // Lowers the bottle, the other hand shades the eyes.
  ["squint", p("0 | 0,180,-2 6 4 -16,0,3 | 66,0,-40 128 -4,0,20 26 | 2,0,-7 -4 2 | 4,0,8 -8 3")],
  ["gasp", p("-0.10 | 0,180,0 -2 4 -22 | 0,0,-104 0,0,-44 0,0,104 0,0,44 | 30,0,-24 -54 18 | 30,0,24 -54 18")],
  // Turned round: sprints for his goal, seen from behind, arms up in panic.
  ["turn_run", p("-0.06 | -6,96,-6 -10 -6 -10,30,0 | 40,0,-60 60 -40,0,60 60 | 36,0,-8 -60 14 | -20,0,8 -50 -6")],
  ["flee_0", p("-0.04 | -14,0,-4 -18 -8 8 | -56,0,-34 80 56,0,30 96 | 10,0,-6 -20 6 | -34,0,8 -112 -20")],
  ["flee_1", p("0 | -14 -18 -8 4 | 10,0,-26 86 -10,0,26 86 | -40,0,-5 -90 -10 | 50,0,6 -84 0")],
  ["flee_2", p("-0.04 | -14,0,4 -18 -8 8 | 56,0,-30 96 -56,0,34 80 | -34,0,-8 -112 -20 | 10,0,6 -20 6")],
  ["flee_3", p("0 | -14 -18 -8 4 | -10,0,-26 86 10,0,26 86 | 50,0,-6 -84 0 | -40,0,5 -90 -10")],
  // Same run, looks back over his shoulder at the ball.
  [
    "flee_look",
    p("-0.04 | -8,-24,-4 -8,-14,0 -4,-14,0 -14,-74,0 | -56,0,-40 60 56,0,40 80 | 10,0,-6 -20 6 | -34,0,8 -112 -20"),
  ],
  // Leaps at his own goal, both arms at the ball, from behind.
  ["leap_back", p("0 | -8,0,6 4 6 -30 | 158,0,-14 6 172,0,8 0 | -26,0,-8 -46 -30 | 14,0,10 -64 -30")],
  ["leap_flat", p("0 | -46,0,8 -4 2 -30 | 164,0,-22 6 168,0,18 0 | -30,0,-14 -40 -34 | -8,0,16 -30 -34")],
  // Landing.
  ["catch_fall", p("-0.30 | 30,180,0 6 2 -4 | 96,0,-4 50 96,0,4 50 | 86,0,-22 -34 10 | 70,0,24 -22 6")],
  // Seated on the goal line.
  ["sit_look", p("-0.74 | 4,180,2 -16 -12 34,14,0 | 34,0,-14 0,0,84 34,0,14 0,0,-84 | 78,0,-26 -8 0 | 78,0,26 -8 0")],
  ["sit_head", p("-0.74 | 4,180,0 -14 -10 26 | 150,0,-36 126 150,0,36 126 | 78,0,-26 -8 0 | 78,0,26 -8 0")],
  ["sit_flop", p("-0.74 | 8,180,-6 4 2 -6,0,-14 | 10,0,-62 16 10,0,62 16 | 82,0,-30 -6 0 | 72,0,26 -20 0")],
];
export const S13_REUSE = [
  "idle_0",
  "look_up",
  "run_0",
  "run_1",
  "run_2",
  "stab_cock",
  "chip_contact",
  "chip_follow",
  "turn_side",
  "arms_rise",
  "arms_wide",
  "arms_wide_high",
] as const;
export const S13: ReadonlyArray<readonly [string, AuthoredPoseDef]> = [
  // Behind: hand over the eyes, looks far ahead.
  ["shade", p("0 | 0,0,2 -4 0 -4 | 74,0,-46 128 -6,0,16 14 | 2,0,-7 -4 0 | 6,0,8 -10 4")],
  ["t_front", p("-0.01 | -1,142,-1 0 0 -2,-10,0 | -16,0,-24 40 10,0,24 34 | 10,0,-7 -18 5 | 0,0,7 -6 2")],
  ["stand_f", p("0 | 0,180,-2 2 2 -4 | -8,0,-18 18 -8,0,18 18 | 2,0,-7 -4 2 | 10,0,8 -16 5")],
];
const poses = { keeper: K13, striker: S13, reuse: S13_REUSE, heights: [116, 78, 56] };
export default poses;

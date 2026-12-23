import { parsePoseRow, type AuthoredPoseDef } from "./poseTables";
const p = parsePoseRow;
type Row = readonly [string, AuthoredPoseDef];
/** Seated on the turf, legs flat and wide so his seat and heels share one row. Every keeper beat after the goal line uses it. */
const SEAT = "| 86,0,-63 -8 0 | 86,0,63 -8 0";
export const K14: readonly Row[] = [
  // Keeper: comes out to meet it, seen from the front.
  ["out_0", p("-0.06 | -12,180,-3 -14 -6 12 | -50,0,-30 70 44,0,26 80 | 44,0,-8 -64 10 | -22,0,8 -40 -8")],
  ["out_1", p("0 | -12,180,0 -14 -6 12 | -8,0,-28 80 -8,0,28 80 | 6,0,-5 -14 4 | -20,0,6 -104 -10")],
  ["out_2", p("-0.06 | -12,180,3 -14 -6 12 | 44,0,-26 80 -50,0,30 70 | -22,0,-8 -40 -8 | 44,0,8 -64 10")],
  ["out_3", p("0 | -12,180,0 -14 -6 12 | -8,0,-28 80 -8,0,28 80 | -20,0,-6 -104 -10 | 6,0,5 -14 4")],
  // Both gloves close on the ball, then he leans into it while it pushes him back.
  ["catch_it", p("-0.16 | -8,180,0 -14 -8 10 | 50,0,-40 56,0,50 50,0,40 56,0,-50 | 40,0,-26 -64 18 | 40,0,26 -64 18")],
  ["push_a", p("-0.2 | 16,180,0 4 2 -14 | 58,0,-42 50,0,50 58,0,42 50,0,-50 | 52,0,-24 -18 20 | 46,0,24 -12 20")],
  ["push_b", p("-0.24 | 20,180,-3 4 2 -16 | 58,0,-44 52,0,50 58,0,40 52,0,-50 | 60,0,-26 -20 20 | 50,0,26 -16 20")],
  // Lands on his seat, ball hugged.
  ["sit_hug", p(`-0.80 | 14,180,0 2 0 -10 | 46,0,-34 56,0,46 46,0,34 56,0,-46 ${SEAT}`)],
  // "I caught it!" Two heights of the same lift, seat never leaves the grass.
  ["sit_proud", p(`-0.80 | 2,180,-3 6 6 2 | 164,0,-8 18,0,14 164,0,8 18,0,-14 ${SEAT}`)],
  ["sit_proud_hi", p(`-0.80 | 0,180,3 8 8 4 | 174,0,-4 6,0,10 174,0,4 6,0,-10 ${SEAT}`)],
  // The gloves open, the ball is gone.
  ["sit_drop", p(`-0.80 | 8,180,0 2 2 -4 | 120,0,-56 30,0,0 120,0,56 30,0,0 ${SEAT}`)],
  ["sit_sad", p(`-0.80 | 16,180,0 -20 -12 6,0,4 | 24,0,-14 10,0,6 24,0,14 10,0,-6 ${SEAT}`)],
  ["sit_sad_l", p(`-0.80 | 16,180,-3 -22 -14 -2,20,-10 | 24,0,-14 10,0,6 24,0,14 10,0,-6 ${SEAT}`)],
  ["sit_sad_r", p(`-0.80 | 16,180,3 -22 -14 -2,-20,10 | 24,0,-14 10,0,6 24,0,14 10,0,-6 ${SEAT}`)],
  // Players and referee. Left and right are separate frames: nobody is mirrored.
  ["shield_l", p("-0.2 | 0,180,-16 -12,0,-6 -8,0,-4 6 | 70,0,-20 100,0,30 96,0,10 90,0,-40 | 30,0,-30 -60 16 | 22,0,20 -30 8")],
  ["shield_r", p("-0.2 | 0,180,16 -12,0,6 -8,0,4 6 | 96,0,-10 90,0,40 70,0,20 100,0,-30 | 22,0,-20 -30 8 | 30,0,30 -60 16")],
  ["fly_l", p("0 | 0,180,-68 14,0,-8 10,0,-6 -10,0,-8 | 20,0,-120 20 30,0,60 20 | 40,0,-26 -50 -10 | 60,0,34 -30 -10")],
  ["fly_r", p("0 | 0,180,68 14,0,8 10,0,6 -10,0,8 | 30,0,-60 20 20,0,120 20 | 60,0,-34 -30 -10 | 40,0,26 -50 -10")],
  ["cover", p("-0.44 | 6,180,0 -30 -18 -24 | 150,0,-34 96,0,30 150,0,34 96,0,-30 | 84,0,-16 -112 20 | 70,0,16 -116 20")],
  ["sat", p(`-0.80 | 16,180,0 -4 -6 6 | -34,0,-34 10 -34,0,34 10 ${SEAT}`)],
];
export const S14: readonly Row[] = [
  ["turn_a", p("-0.02 | -2,44,0 -2 -2 0,-14,0 | -14,0,-24 30 14,0,24 30 | 12,0,-6 -16 6 | -8,0,8 -14 -4")],
  ["turn_b", p("-0.02 | -2,95,0 -2 -2 0,-34,0 | -20,0,-16 36 20,0,16 36 | 14,0,-4 -16 6 | -12,0,4 -16 -4")],
  ["turn_c", p("-0.01 | 0,142,0 0 0 -2,-18,0 | -14,0,-22 30 -10,0,22 30 | 4,0,-7 -6 2 | 10,0,8 -14 4")],
  ["hips", p("0 | 0,180,-3 2 2 -6,0,4 | -10,0,-56 30,0,92 -10,0,56 30,0,-92 | 4,0,-9 -6 2 | 12,0,10 -20 6")],
  ["shrug", p("0 | 0,180,-3 4 4 -8,0,9 | 0,0,-34 0,0,-84 0,0,34 0,0,84 | 4,0,-9 -6 2 | 4,0,9 -6 2")],
];
const poses = {
  keeper: K14,
  reuseKeeper: ["ready_0", "set", "push_l", "push_r", "lie_beaten_l", "lie_beaten_r"] as const,
  keeperBuckets: [96, 80, 68, 56, 44, 36, 30, 20, 14],
  striker: S14,
  reuse: ["walk_0", "walk_1", "walk_2", "charge_crouch", "backswing_power", "laces_smear_clean", "laces_contact", "laces_follow", "arms_rise", "arms_wide", "arms_wide_high"] as const,
  heights: [116, 76],
};
export default poses;

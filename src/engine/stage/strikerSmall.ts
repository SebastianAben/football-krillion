/**
 * Small native striker art (PB05c S8, #3 `tap_in_goal_line_walk_in`, "The Wait"). The Option A
 * striker is always 116 px tall, but on the goal line a 1.85 m man is 67 px, so he towered over the
 * keeper and the crossbar. The Option A baker renders the frames this one clip draws at a smaller
 * px/m, for both rigs, into `striker-small.png` + `striker-small.json` (row 0 human, row 1 bear), the
 * way the keeper has size buckets. Nothing is resampled at runtime.
 *
 * Height: one fixed size for the whole clip (a bucket swap would pop), between his true size in the
 * run-up and on the line.
 *
 * Shared by the baker, the runtime cutter and the tests so the rects can never drift.
 */
import type { OptionAStrikerFrameId } from "./optionAFrameIds";

/** Upright (idle_0) height of the shipped striker sheet and of the small sheet, outline included. */
export const STRIKER_FULL_HEIGHT_PX = 116;
export const STRIKER_SMALL_HEIGHT_PX = 78;
export const STRIKER_SMALL_SCALE = STRIKER_SMALL_HEIGHT_PX / STRIKER_FULL_HEIGHT_PX;

/** Poses that exist only on the small sheet (`STRIKER_SMALL_POSE_SPECS` in the baker). */
export const STRIKER_SMALL_ONLY_FRAMES = [
  // Seen from behind: the brake, and the sole that stops the ball on the line.
  "line_brake", "sole_stop",
  // The turn: 3/4 back, profile, 3/4 front.
  "turn_back", "turn_side", "turn_front",
  // Seen from the front, left foot on the ball.
  "line_wait", "line_glance", "line_shrug_rise", "line_shrug",
  "heel_load", "heel_hit", "heel_follow",
  "arms_rise", "arms_wide", "arms_wide_high",
] as const;
export type StrikerSmallOnlyFrame = (typeof STRIKER_SMALL_ONLY_FRAMES)[number];

/** Every frame #3 selects, both rigs, reduced motion included. Pinned by a sampling test. */
export const STRIKER_SMALL_FRAMES = [
  "sprint_0", "carry_tap", "sprint_1", "sprint_2", "sprint_3",
  ...STRIKER_SMALL_ONLY_FRAMES,
] as const satisfies readonly (OptionAStrikerFrameId | StrikerSmallOnlyFrame)[];
export type StrikerSmallFrame = (typeof STRIKER_SMALL_FRAMES)[number];

export const STRIKER_SMALL_CELL = 128;
/** Feet anchor inside a cell (same convention as `ax` / `ay` in atlas-manifest.json). */
export const STRIKER_SMALL_AX = 64;
export const STRIKER_SMALL_AY = 109;
export const STRIKER_SMALL_SHEET_WIDTH = STRIKER_SMALL_FRAMES.length * STRIKER_SMALL_CELL;
export const STRIKER_SMALL_SHEET_HEIGHT = 2 * STRIKER_SMALL_CELL;

export interface StrikerSmallFrameMeta {
  readonly rect: readonly [x: number, y: number, w: number, h: number];
  readonly bbox: readonly [minX: number, minY: number, maxX: number, maxY: number];
  /** Number centre / top row of the 5x7 digits, clipped to the baked shirt-back mask. */
  readonly nx: number;
  readonly ny: number;
  readonly showNumber: boolean;
  readonly numberShear: 0;
  /** Condensed digits: the back is yawed too far for the 5x7 pair (the turn). */
  readonly numberNarrow: boolean;
  readonly numberMask: { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly rows: readonly string[] };
  readonly stripeX: number;
  /** Kicking-boot probe on the contact frames, cell px. */
  readonly contact: { readonly cx: number; readonly cy: number } | null;
}

export interface StrikerSmallManifest {
  readonly version: 1;
  readonly heightPx: number;
  readonly bakePxPerM: number;
  readonly striker: Readonly<Record<StrikerSmallFrame, StrikerSmallFrameMeta>>;
  readonly bear: Readonly<Record<StrikerSmallFrame, StrikerSmallFrameMeta>>;
}

/** PB05b §C.2 uses this same projection for travel limits, body and spray. */
export const KNEE_SLIDE_PX_PER_M = 51.9;

/** One native-size row per body, in bake order. */
export const KNEE_SLIDE_FRAMES = [
  "load", "drop", "touch", "lean_a", "lean_b", "stop", "plant", "rise", "arms_up", "breath",
] as const;
export type KneeSlideFrame = typeof KNEE_SLIDE_FRAMES[number];

export interface KneeSlideCell {
  readonly nx: number;
  readonly ny: number;
  readonly numberNarrow: boolean;
  /** Visible shirt-back pixels under the digit panel, including its outline. */
  readonly numberMask: { x: number; y: number; w: number; h: number; rows: string[] };
  /** Projected knee centres relative to the ground anchor, before kit mirroring. */
  readonly knees: readonly [number, number];
}

export type KneeSlideLayout = Record<"striker" | "bear", Record<KneeSlideFrame, KneeSlideCell>>;

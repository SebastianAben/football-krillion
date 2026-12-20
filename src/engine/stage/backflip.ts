/**
 * The offline rig baker and both directors share the same unwrapped lateral-axis
 * angles. The athlete faces screen right and turns backward (head goes left).
 * Each row selects one whole pixel cell, never a runtime sprite transform.
 */
export const BACKFLIP_POSES = [
  // local ms, backward degrees
  [0, 0], [83, 0], // crouch, drive
  [117, 10], [150, 30], [183, 56], [208, 85], [233, 120], [250, 150],
  [266, 180], [300, 210], [317, 242], [342, 278], [367, 312], [400, 340],
  [433, 360], [450, 360], // open, absorb landing
] as const;

export const BACKFLIP_COLS = 8;
export const BACKFLIP_ROWS = Math.ceil(BACKFLIP_POSES.length / BACKFLIP_COLS);

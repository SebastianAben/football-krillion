import { layout } from "@/engine/locker/layout";

/** Size of the room picture. Row 248 is the lowest one the engine shows. */
const ART_WIDTH = 560;
const ART_ROWS = 248;
/** Rows from the ceiling above the lamp down to the floor: the whole room. */
const ROOM_ROWS = 234;
/** Columns that hold all four pegs. */
const PEG_COLUMNS = 180;
/** The card panel floats over the room here: 304 px, its margin and a gap. Same query as globals.css. */
export const PANEL_QUERY = "(min-width: 1024px) and (orientation: landscape)";
export const PANEL_WIDTH = 344;
/** From this width on we always show the whole room; narrower boxes may use the close-up. */
const WIDE_BOX = 900;

/**
 * Canvas height, in device pixels, for a room box of `width` x `height` device pixels.
 *
 * The canvas is anchored to the bottom of the box. It may be taller than the box (the ceiling is
 * cropped) or a few pixels shorter (the ceiling colour behind it shows). Without this, the
 * engine jumps from the whole room to a close-up at common sizes such as 1440x900.
 */
export function roomCanvasHeight(width: number, height: number, dpr: number, side = 0): number {
  const fit = (rows: number) => layout(width / dpr, rows / dpr, dpr, side);
  const { scale: natural } = fit(height);
  if (width / dpr < WIDE_BOX && natural * PEG_COLUMNS <= width) {
    return Math.min(height, ART_ROWS * natural);
  }
  const first = Math.max(1, Math.ceil(height / 256));
  for (let scale = first; scale <= 2 * first + 2; scale++) {
    const rows = Math.min(Math.max(height, ROOM_ROWS * scale), ART_ROWS * scale);
    const { scale: used, x } = fit(rows);
    // On very wide windows a small scale would leave bare strips beside the picture.
    if (used === scale && x <= 0 && x + ART_WIDTH * scale >= width) return rows;
  }
  return height;
}

/** Whole device pixels per art pixel for the card shirts: about two CSS pixels, never fractional. */
export function shirtScale(dpr: number): number {
  return Math.max(1, Math.round(2 * dpr));
}

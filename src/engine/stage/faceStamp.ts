/** Faces for bodies whose sheet knows where the forehead is: the scenes of #13-#15 and the signatures. */
import type { PixelBuffer } from "./pixelArtFactory";

export type Face = "none" | "calm" | "shut" | "wide" | "grin" | "happy" | "focus" | "despair" | "roar";

/** Eyes and mouth round the baked forehead point; only ever on top of the head. A beak is its own mouth. */
export function stampFace(
  buf: PixelBuffer, hx: number, hy: number, px: number, face: Face, bear: boolean, look = 0, beak = false,
): void {
  if (face === "none") return;
  const big = px >= 96,
    mid = px >= 68 && !big;
  const put = (x: number, y: number, w: number, h: number, hex: string) => {
    for (let j = 0; j < h; j += 1)
      for (let i = 0; i < w; i += 1)
        if (buf.hasPixel(hx + x + i, hy + y + j)) buf.setPixel(hx + x + i, hy + y + j, hex);
  };
  const ink = "#1A1420",
    white = bear ? "#F2E3C8" : "#F9F9F6",
    red = "#7A1F2B",
    teeth = "#F9F9F6",
    brow = bear ? "#2E1A12" : "#3A2218";
  if (!big && !mid) {
    if (px < 40) return;
    // 44 / 56 px: one pixel per eye.
    if (face === "shut" || face === "happy" || face === "calm") {
      put(-3, 0, 2, 1, ink);
      put(1, 0, 2, 1, ink);
    } else
      for (const x of [-3, 1]) {
        put(x, 0, 2, 1, white);
        put(x === 1 ? 1 : -2, 0, 1, 1, ink);
      }
    if (beak) return;
    if (face === "roar") put(-2, 2, 4, 2, red);
    else if (face === "wide" || face === "despair") put(-1, 2, 2, 1, red);
    else if (face === "happy" || face === "grin") put(-2, 2, 4, 1, teeth);
    return;
  }
  const e = big ? 3 : 2,
    L = big ? -6 : -4,
    R = big ? 3 : 1,
    y = big ? 1 : 0,
    my = big ? 7 : 3;
  for (const [x, right] of [
    [L, false],
    [R, true],
  ] as const) {
    if (face === "shut" || face === "calm") {
      put(x, y + 1, e, 1, ink);
      if (face === "calm") put(x, y - 1, e, 1, brow);
      continue;
    }
    if (face === "happy") {
      put(x, y + 1, 1, 1, ink);
      put(x + 1, y, e - 1, 1, ink);
      put(x + e, y + 1, 1, 1, ink);
      continue;
    }
    put(x, face === "wide" ? y - 1 : y, e, face === "wide" ? e + 1 : e, white);
    if (face === "despair") {
      put(x + (right ? 0 : 1), y + 1, e - 1, e - 1, ink);
      put(right ? x + 1 : x, y - 1, e - 1, 1, brow);
      put(right ? x : x + e - 1, y - 2, 1, 1, brow);
      continue;
    }
    put(
      x + (look ? (look > 0 ? e - (big ? 2 : 1) : 0) : right ? 0 : e - 1) - (big && !right && !look ? 1 : 0),
      y,
      big ? 2 : 1,
      face === "wide" ? e - 1 : e,
      ink,
    );
    put(x, face === "wide" ? y - 3 : y - 1, e, 1, brow);
  }
  if (beak) return;
  if (face === "roar") {
    put(big ? -4 : -3, my - 1, big ? 8 : 5, big ? 5 : 3, red);
    put(big ? -3 : -2, my - 1, big ? 6 : 3, 1, teeth);
    for (const x of big ? [-3, 2] : [-2, 0]) put(x, my, 1, 1, teeth);
  } else if (face === "wide") put(-2, my, big ? 4 : 3, big ? 3 : 2, red);
  else if (face === "happy" || face === "grin") {
    put(big ? -4 : -3, my - 1, big ? 8 : 5, 1, teeth);
    put(big ? -3 : -2, my, big ? 6 : 3, 1, red);
  } else if (face === "despair") {
    put(-2, my, big ? 4 : 3, 1, red);
    put(big ? -3 : -3, my + 1, 1, 1, red);
    put(big ? 2 : 1, my + 1, 1, 1, red);
  } else if (face === "focus") put(-1, my, 2, 1, red);
}

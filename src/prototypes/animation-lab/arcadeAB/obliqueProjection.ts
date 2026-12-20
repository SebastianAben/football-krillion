/**
 * Oblique broadcast projection (§4.1) and exact ground inverse for Prototype B.
 */

import type { FlightPoint3D, ScreenPoint2D } from "./abTypes";

export const OBLIQUE_ORIGIN_X = 200;
export const OBLIQUE_ORIGIN_Y = 316;
export const OBLIQUE_FX = 16.5;
export const OBLIQUE_FY = -9.0;
export const OBLIQUE_LX = 8.0;
export const OBLIQUE_LY = 10.0;
export const OBLIQUE_HY = -36.0;

// Determinant of the 2x2 ground matrix [[16.5, 8], [-9, 10]] = 165 - (-72) = 237
const GROUND_DET = OBLIQUE_FX * OBLIQUE_LY - OBLIQUE_LX * OBLIQUE_FY;

export function projectOblique(pt: FlightPoint3D): ScreenPoint2D {
  return {
    sx: OBLIQUE_ORIGIN_X + OBLIQUE_FX * pt.f + OBLIQUE_LX * pt.l,
    sy: OBLIQUE_ORIGIN_Y + OBLIQUE_FY * pt.f + OBLIQUE_LY * pt.l + OBLIQUE_HY * pt.h,
  };
}

export function unprojectObliqueGround(
  sx: number,
  sy: number
): { f: number; l: number } {
  const dx = sx - OBLIQUE_ORIGIN_X;
  const dy = sy - OBLIQUE_ORIGIN_Y;
  return {
    f: (OBLIQUE_LY * dx - OBLIQUE_LX * dy) / GROUND_DET,
    l: (-OBLIQUE_FY * dx + OBLIQUE_FX * dy) / GROUND_DET,
  };
}

/**
 * PB05c §1.3 / §5.2 variable-horizon pitch buffer + backdrop anchoring for the hybrid cameras.
 *
 * - One surface covers every lens. A high camera can put the geometric horizon
 *   far above the stadium, where the pitch is entirely transparent.
 * - Turf: the production scanline renderer (`renderBackViewPitchBuffer`) with an explicit origin.
 *   It derives the depth of every row from that row's own ray (z = camZ - f*camY/dy), so a mowing
 *   stripe can never collapse into one slab when it crosses behind the camera (the lab bug the
 *   hybrid turf bands fixed); it also keeps the Christmas snow pitch, trampled goalmouth and the
 *   floodlight shafts (Q9).
 * - Lines: the hybrid near-plane-clipped IFAB markings (`hybrid/pitchMarkings`), not the
 *   production ones (which drop a whole segment once an end crosses the near plane).
 * - Backdrop (Q9): the production 640x176 PNG stands, bottom edge on the projected ad-board row
 *   (boards 4.5 m behind the goal line, 0.9 m tall). Rows above the board row stay transparent in
 *   the pitch buffer so the PNG's LED-board strip (rows 162-175) reads as those boards.
 */
import type { ThemeId } from "@/contracts/game";
import {
  computeHybridMarkingSegments,
  computeHybridPenaltySpot,
  type ScreenSegment,
} from "../hybrid/pitchMarkings";
import { getHybridBackViewTimeline, hybridDollyEndCamera, resolveHybridCameraPreset } from "../hybrid/cameraPresets";
import type { HybridCameraState } from "../hybrid/types";
import { GOAL_ANIMATION_LIST } from "@/contracts/game";
import { HORIZON_Y } from "../pitchProjection";
import { renderBackViewPitchBuffer, type PixelBuffer } from "../pixelArtFactory";
import { CHRISTMAS_RAMPS, MATCHDAY_RAMPS, hexToRgb } from "../stagePalette";

export const HYBRID_AD_BOARD_Z_M = -4.5;
export const HYBRID_AD_BOARD_H_M = 0.9;
/** Height of the production backdrop PNGs (board bottom at row 175). */
export const HYBRID_BACKDROP_HEIGHT = 176;
/** Row of the LED-board strip inside the backdrop PNG (the LED pulse overlay sits on it). */
export const HYBRID_BACKDROP_LED_ROW = 162;

type Lens = Pick<HybridCameraState, "camX" | "camY" | "camZ" | "focalLength" | "horizonY">;

/** Projected ad-board rows for this camera (top = board top edge, bottom = ground contact). */
export function hybridAdBoardRows(cam: Lens): { readonly top: number; readonly bottom: number } {
  const scale = cam.focalLength / (cam.camZ - HYBRID_AD_BOARD_Z_M);
  return {
    top: Math.round(cam.horizonY + (cam.camY - HYBRID_AD_BOARD_H_M) * scale),
    bottom: Math.round(cam.horizonY + cam.camY * scale),
  };
}

/** Backdrop sprite y: the PNG's bottom edge on the projected ad-board ground row. */
export function hybridBackdropY(cam: Lens): number {
  return hybridAdBoardRows(cam).bottom - HYBRID_BACKDROP_HEIGHT;
}

let originCache: number | null = null;

/** Keep the existing 130..176 buffer budget. The pitch starts at the boards,
 * well below row 130 even on the elevated T2 lens (geometric horizon 9). */
export function hybridPitchOriginY(): number {
  if (originCache !== null) return originCache;
  let min = HORIZON_Y;
  for (const { id } of GOAL_ANIMATION_LIST) {
    for (const rig of ["striker", "bear"] as const) {
      const timeline = getHybridBackViewTimeline(id, rig);
      const preset = resolveHybridCameraPreset(timeline);
      min = Math.min(min, preset.wide.horizonY);
      const end = hybridDollyEndCamera(preset, timeline, rig);
      if (end) min = Math.min(min, end.horizonY);
    }
  }
  originCache = Math.max(130, min);
  return originCache;
}

/** Nearest-pixel line: 1 px runs along the major axis, `thicknessPx` across it (lab rule). */
function drawSegment(buf: PixelBuffer, seg: ScreenSegment, originY: number, hex: string): void {
  const dx = seg.x1 - seg.x0;
  const dy = seg.y1 - seg.y0;
  const steps = Math.min(4000, Math.max(Math.abs(dx), Math.abs(dy)));
  const horizontal = Math.abs(dx) >= Math.abs(dy);
  const { r, g, b } = hexToRgb(hex);
  for (let i = 0; i <= steps; i += 1) {
    const u = steps === 0 ? 0 : i / steps;
    const x = Math.round(seg.x0 + dx * u);
    const y = Math.round(seg.y0 + dy * u) - originY;
    if (x < -2 || x >= buf.width + 2 || y < 0 || y >= buf.height) continue;
    for (let t = 0; t < seg.thicknessPx; t += 1) buf.setRgba(horizontal ? x : x + t, horizontal ? y + t : y, r, g, b);
  }
}

/**
 * Redraws `buf` (row 0 = screen row `originY`) for `cam`: transparent above the ad-board row,
 * production turf below, hybrid clipped markings on top.
 */
export function renderHybridPitchBuffer(buf: PixelBuffer, theme: ThemeId, cam: Lens, originY: number, halfway=false): void {
  const boards = hybridAdBoardRows(cam);
  renderBackViewPitchBuffer(buf, theme, { ...cam, backdropOffsetY: 0 }, {
    originY,
    transparentAboveY: boards.bottom,
    skipMarkings: true,
    highCamera:halfway,
  });
  const chalk = MATCHDAY_RAMPS.pitch_line_chalk[2];
  const shade = theme === "christmas" ? CHRISTMAS_RAMPS.xmas_snow_pitch[1] : null;
  const segments = computeHybridMarkingSegments(cam,halfway);
  if (shade) {
    // Snow pitch: a 1 px packed-snow shadow under each line keeps chalk readable on white turf.
    for (const seg of segments) drawSegment(buf, { ...seg, y0: seg.y0 + 1, y1: seg.y1 + 1 }, originY, shade);
  }
  for (const seg of segments) drawSegment(buf, seg, originY, chalk);
  if(halfway){
    const centre=computeHybridPenaltySpot(cam,52.5);
    if(centre) buf.fillRect(centre.x,centre.y-originY,centre.w,centre.h,chalk);
  }
  const spot = computeHybridPenaltySpot(cam);
  if (spot && spot.y - originY >= 0) buf.fillRect(spot.x, spot.y - originY, spot.w, spot.h, chalk);
}

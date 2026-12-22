/**
 * PB05c S5 variable-horizon pitch buffer + backdrop anchoring (§1.3, §5.2, Q9).
 */
import { describe, expect, it } from "vitest";
import { GOAL_ANIMATION_LIST } from "@/contracts/game";
import { createBackViewCamera } from "@/engine/stage/backViewCamera";
import {
  evaluateHybridClipCamera,
  getHybridBackViewTimeline,
  hybridDollyEndCamera,
  resolveHybridCameraPreset,
} from "@/engine/stage/hybrid/cameraPresets";
import { resolveHybridClipAnchors } from "@/engine/stage/hybrid/clipAnchors";
import type { HybridCameraState } from "@/engine/stage/hybrid/types";
import {
  HYBRID_BACKDROP_HEIGHT,
  hybridAdBoardRows,
  hybridBackdropY,
  hybridPitchOriginY,
  renderHybridPitchBuffer,
} from "@/engine/stage/hybridPixi/hybridPitch";
import { HORIZON_Y } from "@/engine/stage/pitchProjection";
import { PixelBuffer, renderBackViewPitchBuffer } from "@/engine/stage/pixelArtFactory";
import { computeHybridMarkingSegments } from "@/engine/stage/hybrid/pitchMarkings";
import { MATCHDAY_RAMPS } from "@/engine/stage/stagePalette";

const rgbToHex = (r: number, g: number, b: number) =>
  `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`.toUpperCase();

const alphaAt = (buf: PixelBuffer, x: number, y: number) => buf.data[(y * buf.width + x) * 4 + 3]!;

function lenses(): HybridCameraState[] {
  const out: HybridCameraState[] = [];
  for (const { id } of GOAL_ANIMATION_LIST) {
    const timeline = getHybridBackViewTimeline(id, "striker");
    const preset = resolveHybridCameraPreset(timeline);
    out.push(evaluateHybridClipCamera(preset, timeline, resolveHybridClipAnchors(timeline, false), "striker", 0));
    const end = hybridDollyEndCamera(preset, timeline, "striker");
    if (end) out.push(end);
  }
  return out;
}

describe("PB05c S5 hybrid pitch surface", () => {
  it("keeps the buffer within budget without clipping any pitch pixels on high lenses", () => {
    const origin = hybridPitchOriginY();
    const horizons = lenses().map((c) => c.horizonY);
    expect(origin).toBe(Math.max(130, Math.min(HORIZON_Y, ...horizons)));
    for (const cam of lenses()) {
      expect(hybridAdBoardRows(cam).bottom).toBeGreaterThan(origin);
      if (cam.horizonY >= origin) continue;
      // A full surface starting at the geometric horizon must render exactly
      // the same turf and markings, with only transparent rows trimmed.
      const full = new PixelBuffer(640, 360 - cam.horizonY);
      const trimmed = new PixelBuffer(640, 360 - origin);
      renderHybridPitchBuffer(full, "matchday", cam, cam.horizonY);
      renderHybridPitchBuffer(trimmed, "matchday", cam, origin);
      const offset = (origin - cam.horizonY) * 640 * 4;
      expect(full.data.subarray(0, offset).every((v) => v === 0)).toBe(true);
      expect(Buffer.from(full.data.subarray(offset)).equals(Buffer.from(trimmed.data))).toBe(true);
    }
    expect(origin).toBeLessThan(HORIZON_Y);
    expect(origin).toBeGreaterThanOrEqual(130);
  });

  it.each(["matchday", "christmas"] as const)(
    "%s: transparent above the projected ad-board row, opaque turf below it, for every preset lens",
    (theme) => {
      const origin = hybridPitchOriginY();
      const buf = new PixelBuffer(640, 360 + 16 - origin);
      for (const cam of lenses()) {
        renderHybridPitchBuffer(buf, theme, cam, origin);
        const boards = hybridAdBoardRows(cam);
        expect(boards.bottom).toBeGreaterThan(cam.horizonY);
        if (boards.bottom - 1 - origin >= 0) expect(alphaAt(buf, 320, boards.bottom - 1 - origin)).toBe(0);
        expect(alphaAt(buf, 320, boards.bottom - origin)).toBe(255);
        expect(alphaAt(buf, 5, 359 - origin)).toBe(255);
        // Backdrop PNG (640x176) sits with its bottom edge on the board ground row.
        expect(hybridBackdropY(cam) + HYBRID_BACKDROP_HEIGHT).toBe(boards.bottom);
      }
    },
  );

  it("draws every near-plane-clipped marking segment (hybrid/pitchMarkings) in chalk, for every preset lens", () => {
    const origin = hybridPitchOriginY();
    const buf = new PixelBuffer(640, 360 - origin);
    const chalk = MATCHDAY_RAMPS.pitch_line_chalk[2];
    let checked = 0;
    let clippedSeen = 0;
    for (const cam of lenses()) {
      renderHybridPitchBuffer(buf, "matchday", cam, origin);
      const boardsBottom = hybridAdBoardRows(cam).bottom;
      for (const seg of computeHybridMarkingSegments(cam)) {
        if (seg.y0 >= 359 || seg.y1 >= 359) clippedSeen += 1;
        const x = Math.round((seg.x0 + seg.x1) / 2);
        const y = Math.round((seg.y0 + seg.y1) / 2);
        if (x < 0 || x >= 640 || y < Math.max(origin, boardsBottom) || y >= 360) continue;
        // Nearest-pixel stepping may land the midpoint 1 px off: accept chalk in the 3x3 cell.
        let hit = false;
        for (let oy = -1; oy <= 1 && !hit; oy += 1) {
          for (let ox = -1; ox <= 1 && !hit; ox += 1) {
            const yy = y + oy - origin;
            if (yy < 0 || yy >= buf.height || x + ox < 0 || x + ox >= 640) continue;
            const i = (yy * 640 + x + ox) * 4;
            hit = rgbToHex(buf.data[i]!, buf.data[i + 1]!, buf.data[i + 2]!) === chalk.toUpperCase();
          }
        }
        expect(hit, `${cam.focalLength}/${x},${y}`).toBe(true);
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(50);
    // Some lines run past the bottom of the frame (clipped at the near plane / screen, not dropped).
    expect(clippedSeen).toBeGreaterThan(0);
  });

  it("legacy buffer is byte-identical without the opt-in options (production unchanged)", () => {
    const cam = createBackViewCamera(false);
    const a = new PixelBuffer(640, 360 - HORIZON_Y);
    const b = new PixelBuffer(640, 360 - HORIZON_Y);
    renderBackViewPitchBuffer(a, "christmas", cam);
    renderBackViewPitchBuffer(b, "christmas", cam, {});
    expect(Buffer.from(a.data).equals(Buffer.from(b.data))).toBe(true);
  });
});

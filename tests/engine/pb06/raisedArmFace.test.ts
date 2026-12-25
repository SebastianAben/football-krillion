/** `celebrate_point`: the raised fist is above the head, and the face must still land on the head. */
import { describe, expect, it } from "vitest";
import { RAISED_ARM_FACE, stampStrikerFrontFace } from "@/engine/stage/hybrid/faceOverlay";
import { flipPixelBufferHorizontal } from "@/engine/stage/optionAPixelOps";
import { PixelBuffer } from "@/engine/stage/pixelArtFactory";
import manifest from "../../../public/art/sprites/option-a/atlas-manifest.json";
import { decodeShippedRgbaPng } from "../decodeTestPng";

const SHIRT_AND_COLLAR = ["#E84C3D", "#B42C1D", "#F49A6A"];

describe("the face with one arm up", () => {
  for (const body of ["striker", "bear"] as const)
    it.each([false, true])(`${body}, mirrored %s: eyes and mouth land on the head`, (mirror) => {
      const png = decodeShippedRgbaPng(`public/art/sprites/option-a/${body}-option-a-sheet.png`);
      const [x, y, w, h] = manifest[body].frames.celebrate_point.rect as [number, number, number, number];
      const raw = new PixelBuffer(w, h);
      raw.blitFrom(new PixelBuffer(png.width, png.height, png.data), x, y, w, h, 0, 0);
      const cell = mirror ? flipPixelBufferHorizontal(raw) : raw;
      const spot = RAISED_ARM_FACE.celebrate_point![body];
      const fx = mirror ? w - 1 - spot.fx : spot.fx;
      const stamped = cell.clone();
      stampStrikerFrontFace(stamped, "happy", body === "bear", 0, { ...spot, fx });
      const rows = new Set<number>();
      let changed = 0;
      for (let v = 0; v < h; v += 1)
        for (let u = 0; u < w; u += 1) {
          const [r, g, b, a] = cell.getRgba(u, v);
          if (stamped.getRgba(u, v).join() === [r, g, b, a].join()) continue;
          changed += 1;
          rows.add(v);
          expect(a).toBe(255);
          expect(Math.abs(u - fx)).toBeLessThanOrEqual(10);
          expect(SHIRT_AND_COLLAR).not.toContain("#" + [r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("").toUpperCase());
        }
      expect(changed).toBeGreaterThanOrEqual(10);
      expect(Math.min(...rows)).toBeLessThanOrEqual(spot.fy + 3);
      expect(Math.max(...rows)).toBeGreaterThanOrEqual(spot.fy + 5);
    });
});

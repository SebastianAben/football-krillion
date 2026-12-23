/** The landing keeper raises a glove above his head: his face must be stamped on the head, not the glove or a thigh. */
import { describe, expect, it } from "vitest";
import manifest from "../../../public/art/sprites/option-a/atlas-manifest.json";
import { stampNpcPoseFace } from "@/engine/stage/hybrid/faceOverlay";
import { PixelBuffer } from "@/engine/stage/pixelArtFactory";
import { decodeShippedRgbaPng } from "../decodeTestPng";

const png = decodeShippedRgbaPng("public/art/sprites/option-a/keeper-option-a-sheet.png");
const sheet = new PixelBuffer(png.width, png.height);
sheet.data.set(png.data);

describe("PB05c S9 keeper landing face", () => {
  for (const bucket of [44, 68, 96] as const) for (const side of ["l", "r"] as const) {
    it(`b${bucket} land_slide_${side} looks out of his head`, () => {
      const { rects, bboxes } = manifest.keeper.buckets[bucket];
      const [x, y, w, h] = rects[`land_slide_${side}`] as [number, number, number, number];
      const [left, top, right, bottom] = bboxes[`land_slide_${side}`] as [number, number, number, number];
      const raw = new PixelBuffer(w, h);
      raw.blitFrom(sheet, x, y, w, h, 0, 0);
      const stamped = raw.clone();
      expect(stampNpcPoseFace(stamped, `land_slide_${side}`, bucket, "despair")).toBe(true);
      const painted: [number, number][] = [];
      for (let py = 0; py < h; py += 1) for (let px = 0; px < w; px += 1) {
        const i = (py * w + px) * 4;
        if ([0, 1, 2].some((c) => stamped.data[i + c] !== raw.data[i + c])) painted.push([px, py]);
      }
      expect(painted.length).toBeGreaterThanOrEqual(3);
      const width = right - left + 1, height = bottom - top + 1;
      for (const [px, py] of painted) {
        // Head = the 10-28 % of the body behind the outstretched glove, below the glove itself.
        const along = (side === "r" ? right - px : px - left) / width;
        expect(along).toBeGreaterThan(0.08);
        expect(along).toBeLessThan(0.3);
        expect((py - top) / height).toBeGreaterThan(0.35);
      }
    });
  }
});

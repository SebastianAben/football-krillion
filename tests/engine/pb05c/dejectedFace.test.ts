import { describe, expect, it } from "vitest";
import { stampStrikerDejectedFace } from "@/engine/stage/hybrid/faceOverlay";
import { PixelBuffer } from "@/engine/stage/pixelArtFactory";
import manifest from "../../../public/art/sprites/option-a/atlas-manifest.json";
import { decodeShippedRgbaPng } from "../decodeTestPng";

const SHIRT_AND_COLLAR = ["#E84C3D", "#B42C1D", "#F49A6A"];
describe("the face after a missed shot", () => {
  for (const body of ["striker", "bear"] as const)
    it.each(["dejected_slump", "dejected_hands_head"] as const)(`${body} %s: both eyes land on the head`, (frame) => {
      const png = decodeShippedRgbaPng(`public/art/sprites/option-a/${body}-option-a-sheet.png`);
      const sheet = new PixelBuffer(png.width, png.height, png.data);
      const [x, y, w, h] = manifest[body].frames[frame].rect as [number, number, number, number];
      const cell = new PixelBuffer(w, h);
      cell.blitFrom(sheet, x, y, w, h, 0, 0);
      const stamped = cell.clone();
      stampStrikerDejectedFace(stamped, frame, body === "bear");
      let changed = 0;
      for (let v = 0; v < h; v += 1)
        for (let u = 0; u < w; u += 1) {
          const [r, g, b, a] = cell.getRgba(u, v);
          if (stamped.getRgba(u, v).join() === [r, g, b, a].join()) continue;
          changed += 1;
          const under = "#" + [r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("").toUpperCase();
          expect(a).toBe(255);
          expect(SHIRT_AND_COLLAR).not.toContain(under);
        }
      // Two 2x2 eyes and their brows at least.
      expect(changed).toBeGreaterThanOrEqual(12);
    });
});

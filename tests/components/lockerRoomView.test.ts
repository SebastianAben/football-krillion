import { describe, expect, it } from "vitest";
import { PANEL_WIDTH, roomCanvasHeight, shirtScale } from "@/components/tabs/lockerRoomView";
import { layout } from "@/engine/locker/layout";

describe("roomCanvasHeight", () => {
  const boxes = [
    [390, 468], [360, 300], [504, 278], [768, 496], [412, 454], [430, 468],
    [1280, 732], [1440, 828], [1920, 1008], [1024, 700], [1366, 953], [2560, 1300], [3440, 1368],
  ] as const;

  it.each(boxes)("covers a %ix%i box and shows all pegs at DPR 1, 2 and 3", (width, height) => {
    for (const dpr of [1, 2, 3]) {
      const w = width * dpr;
      const h = height * dpr;
      const side = width >= 1024 ? PANEL_WIDTH : 0;
      const rows = roomCanvasHeight(w, h, dpr, side);
      const view = layout(width, rows / dpr, dpr, side);
      // The stall (columns 113-307) stays clear of the panel.
      if (side) expect(view.x + 307 * view.scale).toBeLessThanOrEqual(w - 328 * dpr);
      expect(view.h).toBe(rows);
      expect(view.x).toBeLessThanOrEqual(0);
      expect(view.x + 560 * view.scale).toBeGreaterThanOrEqual(w);
      expect(view.scale * 180).toBeLessThanOrEqual(w);
      // At most a thin strip of ceiling colour, and never bare art rows.
      expect(h - rows).toBeLessThan(h * 0.04);
      expect(rows).toBeLessThanOrEqual(248 * view.scale);
    }
  });

  it("keeps the whole room on common desktop windows", () => {
    for (const [width, height] of [[1280, 732], [1440, 828], [1920, 1008], [1024, 700]] as const) {
      const { scale } = layout(width, roomCanvasHeight(width, height, 1, PANEL_WIDTH), 1, PANEL_WIDTH);
      expect(height / scale).toBeGreaterThan(200);
    }
  });
});

it("draws shirts at whole device pixels", () => {
  expect([1, 1.5, 2, 2.625, 3].map(shirtScale)).toEqual([2, 3, 4, 5, 6]);
});

import { expect, it } from "vitest";
import { layout, pegs } from "@/engine/locker/layout";
it("fits all pegs and soles on the device grid", () => {
  for (const [w, h, n] of [
    [390, 468, 2],
    [360, 300, 2],
    [504, 277, 2],
    [1280, 729, 3],
  ] as const)
    for (const d of [1, 2, 3]) {
      const { scale, x, y } = layout(w, h, d);
      expect(scale).toBe(n * d);
      expect(x + 130 * scale).toBeGreaterThanOrEqual(0);
      expect(x + 292 * scale).toBeLessThanOrEqual(w * d);
      expect(y + 117 * scale).toBeGreaterThanOrEqual(0);
      expect(y + 242 * scale).toBeLessThanOrEqual(h * d);
    }
});
it("keeps card order until a fifth shirt, then wraps from equipped", () => {
  expect(pegs(["a", "b", "c", "d"], "c")).toEqual(["a", "b", "c", "d"]);
  expect(pegs(["a", "b", "c", "d", "e"], "d")).toEqual(["d", "e", "a", "b"]);
});

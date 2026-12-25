import { describe, expect, it } from "vitest";
import { SKIN_RARITIES, type SkinRarity } from "@/contracts/skins";
import { hoardings, paintTunnel, type TunnelLight } from "@/engine/tunnel/art";
import { layoutTunnel, type SceneKind } from "@/engine/tunnel/layout";
import { revealTimeline, sampleRevealAt } from "@/engine/tunnel/reveal";

const shape = { w: 200, h: 180, cx: 100, feet: 150, hw: 70, ht: 90 };
const paint = (light: Partial<TunnelLight>) => {
  const out = new Uint8ClampedArray(shape.w * shape.h * 4);
  paintTunnel(out, shape, { rarity: null, lit: 1, power: 1, winter: false, ...light });
  return out;
};
/** Brightness only, as somebody who sees no colour at all would. */
const grey = (pixels: Uint8ClampedArray) => {
  const out: number[] = [];
  for (let i = 0; i < pixels.length; i += 4) out.push(0.3 * pixels[i]! + 0.59 * pixels[i + 1]! + 0.11 * pixels[i + 2]!);
  return out;
};

describe("tunnel picture", () => {
  it("fills every pixel and is the same every time", () => {
    const first = paint({ rarity: "SSR" });
    expect(first.every((v, i) => i % 4 !== 3 || v === 255)).toBe(true);
    expect(paint({ rarity: "SSR" })).toEqual(first);
  });

  it("gives each rarity lamps that differ in brightness, not only in colour", () => {
    const seen = SKIN_RARITIES.map((rarity) => grey(paint({ rarity })));
    for (let a = 0; a < seen.length; a += 1)
      for (let b = a + 1; b < seen.length; b += 1) {
        const changed = seen[a]!.filter((v, i) => Math.abs(v - seen[b]![i]!) > 40).length;
        expect(changed, `${SKIN_RARITIES[a]} against ${SKIN_RARITIES[b]}`).toBeGreaterThan(80);
      }
  });

  it("never prints half a word beside the pitch", () => {
    for (const w of [130, 200, 427, 700]) {
      const at = { ...shape, w, cx: Math.round(w / 2) };
      for (const { x, text } of hoardings(at)) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x + text.length * 6).toBeLessThanOrEqual(w);
        expect(x + text.length * 6 <= at.cx - at.hw - 13 || x >= at.cx + at.hw + 13).toBe(true);
      }
    }
  });
});

describe("tunnel layout", () => {
  const cases: readonly (readonly [SceneKind, string, Parameters<typeof layoutTunnel>[1]])[] = [
    ["cast", "desktop", { width: 1280, height: 800, dpr: 1, inset: { top: 68, right: 364, bottom: 64 } }],
    ["cast", "large desktop", { width: 2560, height: 1440, dpr: 1, inset: { top: 68, right: 364, bottom: 64 } }],
    ["cast", "phone", { width: 390, height: 320, dpr: 3, inset: { bottom: 50 } }],
    ["cast", "small phone", { width: 320, height: 228, dpr: 2, inset: { bottom: 50 } }],
    ["reveal", "phone", { width: 390, height: 844, dpr: 3, inset: { bottom: 290 } }],
    ["reveal", "desktop at 125%", { width: 1536, height: 730, dpr: 1.25 }],
    ["photo", "phone", { width: 390, height: 844, dpr: 3, inset: { bottom: 440 } }],
    ["photo", "phone on its side", { width: 844, height: 390, dpr: 3, inset: { right: 400 } }],
  ];
  it.each(cases)("%s fits on a %s with whole pixels", (kind, _name, view) => {
    const { scale, cx, feet, hw, ht, h } = layoutTunnel(kind, view);
    const { top = 0, right = 0, bottom = 0 } = view.inset ?? {};
    expect(Number.isInteger(scale)).toBe(true);
    expect(cx - hw - 13).toBeGreaterThanOrEqual(-2);
    expect((cx + hw + 13) * scale).toBeLessThanOrEqual((view.width - right) * view.dpr + 2 * scale);
    // The board over the tunnel stays below the header, the feet above whatever covers the bottom.
    expect((feet - 26 - ht - 25) * scale).toBeGreaterThanOrEqual(top * view.dpr - scale);
    expect(feet).toBeLessThanOrEqual(h - Math.floor((bottom * view.dpr) / scale));
  });
});

describe("reveal", () => {
  it.each(SKIN_RARITIES)("shows number, rarity, player, card in that order (%s)", (rarity: SkinRarity) => {
    for (const pace of ["full", "quick"] as const) {
      const { numberAt, rarityAt, outAt, cardAt } = revealTimeline(rarity, pace);
      expect([numberAt, rarityAt, outAt, cardAt]).toEqual([numberAt, rarityAt, outAt, cardAt].sort((a, b) => a - b));
      expect(cardAt).toBeLessThanOrEqual(pace === "quick" ? 700 : 1800);
    }
  });

  it("keeps the ordinary light until the real rarity shows, so nothing hints at another one", () => {
    const timeline = revealTimeline("UR", "full");
    for (let t = 0; t < timeline.rarityAt; t += 10) expect(sampleRevealAt(t, timeline).showsRarity).toBe(false);
    const common = revealTimeline("C", "full");
    for (let t = 0; t < timeline.rarityAt; t += 10) {
      expect(sampleRevealAt(t, timeline)).toEqual(sampleRevealAt(t, common));
    }
  });

  it("runs closer, then hands over to the celebration", () => {
    const timeline = revealTimeline("SR", "full");
    expect(sampleRevealAt(0, timeline).runner).toBeNull();
    expect([200, 600, 1000].map((t) => sampleRevealAt(t, timeline).runner?.px)).toEqual([56, 78, 116]);
    expect(sampleRevealAt(timeline.outAt, timeline)).toMatchObject({ runner: null, celebrationMs: 0, board: "name" });
    expect(sampleRevealAt(Infinity, timeline)).toMatchObject({ board: "name", power: 1 });
  });
});

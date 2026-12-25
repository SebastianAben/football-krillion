import { describe, expect, it } from "vitest";
import type { ModularSpriteRigSpec } from "@/contracts/skins";
import { dressKeeper, isTealOrGreen, pickKeeperKit } from "@/engine/stage/keeperKit";
import { PixelBuffer } from "@/engine/stage/pixelArtFactory";
import { buildSkyGlow, SKY_GLOW_HEIGHT } from "@/engine/stage/skyGlow";
import { decodeShippedRgbaPng } from "../decodeTestPng";

const png = (path: string) => {
  const { width, height, data } = decodeShippedRgbaPng(path);
  return new PixelBuffer(width, height, data);
};
const rig = (jerseyPrimaryHex: string, jerseySecondaryHex = "#FFFFFF", jerseyLayer = "plain"): ModularSpriteRigSpec => ({
  rigVersion: "test", frameWidth: 96, frameHeight: 128, bodyLayer: "human", headMascotLayer: "none",
  jerseyLayer, jerseyPrimaryHex, jerseySecondaryHex, jerseyNumber: 10, fxLayer: null,
});
const SHEETS = ["keeper-option-a-sheet", "scene13-keeper", "scene14-keeper", "scene15-keeper"];

describe("the keeper's second kit", () => {
  it("only a teal or green shirt makes him change", () => {
    for (const hex of ["#1FA79A", "#1E9E4A", "#046A38", "#50C878", "#98FFCC"]) expect(isTealOrGreen(hex), hex).toBe(true);
    // The four sample skins and the default red, then the rest of the wheel.
    for (const hex of ["#1E88E5", "#DA291C", "#A50044", "#75AADB", "#E84C3D", "#F5C518", "#FFFFFF", "#101010", "#7D26F0"])
      expect(isTealOrGreen(hex), hex).toBe(false);
    expect(pickKeeperKit(null)).toBeNull();
    expect(pickKeeperKit(rig("#1FA79A"))).toBe("violet");
    expect(pickKeeperKit(rig("#DA291C", "#1E9E4A"))).toBeNull();
    expect(pickKeeperKit(rig("#FFFFFF", "#1E9E4A", "jersey_stripes_sky_white"))).toBe("violet");
  });

  it.each(SHEETS)("%s: no teal is left and nothing but the kit changes", (name) => {
    const own = png(`public/art/sprites/option-a/${name}.png`),
      violet = own.clone(),
      same = own.clone();
    dressKeeper(same, null);
    expect(Buffer.compare(Buffer.from(same.data.buffer), Buffer.from(own.data.buffer))).toBe(0);
    dressKeeper(violet, "violet");
    // Tally per colour first: an assertion for every pixel of a whole sheet is slow enough to time out.
    let changed = 0, alphaChanged = 0;
    const became = new Map<number, Set<number>>();
    for (let i = 0; i < own.data.length; i += 4) {
      if (violet.data[i + 3] !== own.data[i + 3]) alphaChanged += 1;
      if (!own.data[i + 3]) continue;
      const rgb = (d: PixelBuffer["data"]) => (d[i]! << 16) | (d[i + 1]! << 8) | d[i + 2]!;
      const from = rgb(own.data), to = rgb(violet.data);
      if (from !== to) changed += 1;
      let seen = became.get(from);
      if (!seen) became.set(from, (seen = new Set()));
      seen.add(to);
    }
    const hex = (rgb: number) => "#" + rgb.toString(16).padStart(6, "0");
    // Every teal pixel changes, always to the one violet of its shade. No other pixel changes.
    const wrong = [...became].filter(([from, to]) => to.size !== 1 || isTealOrGreen(hex(from)) === to.has(from));
    expect(wrong.map(([from, to]) => `${hex(from)} -> ${[...to].map(hex)}`)).toEqual([]);
    expect(alphaChanged).toBe(0);
    expect(changed).toBeGreaterThan(100);
  });
});

describe("the aurora above the backdrop", () => {
  it("starts in the picture's colour and is gone before its own top edge", () => {
    const art = png("public/art/stadiums/christmas-backview-backdrop.png");
    const [r, g, b] = art.getRgba(320, 0);
    const sky = [r, g, b] as const,
      glow = buildSkyGlow(art, sky);
    const diff = (a: readonly number[], b: readonly number[]) => Math.max(...[0, 1, 2].map((k) => Math.abs(a[k]! - b[k]!)));
    let seam = 0;
    for (let x = 0; x < 640; x += 1) {
      const below = art.getRgba(x, 0),
        above = glow.hasPixel(x, SKY_GLOW_HEIGHT - 1) ? glow.getRgba(x, SKY_GLOW_HEIGHT - 1) : sky;
      seam += diff(below, above);
      if (glow.hasPixel(x, 0)) expect(diff(glow.getRgba(x, 0), sky)).toBeLessThan(16);
    }
    // Without the glow this edge averages 18 levels.
    expect(seam / 640).toBeLessThan(6);
  });
});

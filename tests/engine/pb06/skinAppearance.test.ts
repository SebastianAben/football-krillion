/** PB06: every shipped skin names layers the game knows, and unknown ids stay playable. */
import { describe, expect, it } from "vitest";
import { SYNTHETIC_FIXTURE_SKINS } from "@/repositories/local/syntheticFixtures";
import { isBearRig, resolveSkinAppearance, unknownSkinLayers } from "@/engine/stage/skinAppearance";

const look = (id: string) => resolveSkinAppearance(SYNTHETIC_FIXTURE_SKINS.find((s) => s.id === id)!.rig);

describe("PB06 skin appearance", () => {
  it.each(SYNTHETIC_FIXTURE_SKINS.map((s) => [s.name, s.rig] as const))("%s uses known layers only", (_, rig) => {
    expect(unknownSkinLayers(rig)).toEqual([]);
  });

  it("reads body, head, pattern and effect from the layer ids", () => {
    expect(look("fixture-skin-animal-jersey")).toMatchObject({ body: "stout", head: "bear", pattern: "plain", fx: null });
    expect(look("fixture-skin-team-entity")).toMatchObject({ body: "human", head: "imp", pattern: "plain", fx: "legendary_gold_trail" });
    expect(look("fixture-skin-mascot-crossover")).toMatchObject({ body: "human", head: "wildcat", pattern: "stripes", fx: "mythic_prism" });
  });

  it("falls back to the plain human for no rig or unknown ids", () => {
    const plain = { body: "human", head: "human", pattern: "plain", fx: null, celebrationFamily: null };
    const odd = { ...SYNTHETIC_FIXTURE_SKINS[0]!.rig, bodyLayer: "x", headMascotLayer: "w", jerseyLayer: "y", fxLayer: "z" };
    expect(resolveSkinAppearance(null)).toEqual(plain);
    expect(resolveSkinAppearance(odd)).toEqual(plain);
    expect(unknownSkinLayers(odd)).toEqual(["x", "w", "y", "z"]);
    expect(isBearRig(null)).toBe(false);
  });
});

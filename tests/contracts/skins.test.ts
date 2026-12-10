import { describe, expect, it } from "vitest";
import {
  GACHA_PITY_CONFIG,
  SKIN_CATEGORIES,
  SKIN_RARITIES,
  SKIN_RARITY_DROP_RATES,
  isSkinBonusActive,
  resolveEffectiveSkinBonuses,
  type SkinDefinition,
} from "@/contracts/skins";

const TEST_MYTHIC_SKIN: SkinDefinition = {
  id: "fixture-ur-skin",
  name: "Test Mythic Striker",
  category: "mascot_player_jersey",
  rarity: "UR",
  homageTag: "SYNTHETIC_FIXTURE",
  description: "Synthetic mythic test fixture skin.",
  isSeasonalChristmas: false,
  isSyntheticFixture: true,
  casualBonuses: [
    {
      type: "score_percent",
      value: 20,
      description: "+20% Casual Score Bonus",
    },
    {
      type: "rarity_upgrade_once",
      value: 1,
      description: "1x Rarity Upgrade per match",
    },
  ],
  rig: {
    rigVersion: "1.0",
    frameWidth: 64,
    frameHeight: 64,
    bodyLayer: "body_striker_base",
    headMascotLayer: "head_wildcat_base",
    jerseyLayer: "jersey_stripes_v1",
    jerseyPrimaryHex: "#A50044",
    jerseySecondaryHex: "#004D98",
    jerseyNumber: 19,
    fxLayer: "fx_mythic_aura",
  },
  shardConversionValue: 250,
};

describe("skin & gacha domain contracts", () => {
  it("enforces strict Casual-only skin bonus invariant", () => {
    expect(isSkinBonusActive("casual")).toBe(true);
    expect(isSkinBonusActive("ranked")).toBe(false);
    expect(isSkinBonusActive("daily")).toBe(false);
  });

  it("strips all skin gameplay bonuses in Ranked and Daily modes", () => {
    expect(resolveEffectiveSkinBonuses("ranked", TEST_MYTHIC_SKIN)).toEqual([]);
    expect(resolveEffectiveSkinBonuses("daily", TEST_MYTHIC_SKIN)).toEqual([]);
    expect(resolveEffectiveSkinBonuses("casual", null)).toEqual([]);

    const casualBonuses = resolveEffectiveSkinBonuses(
      "casual",
      TEST_MYTHIC_SKIN
    );
    expect(casualBonuses).toHaveLength(2);
    expect(casualBonuses[0]?.type).toBe("score_percent");
    expect(casualBonuses[0]?.value).toBe(20);
  });

  it("defines all 4 PRD skin categories and 5 rarities summing to 100% drop rate", () => {
    expect(SKIN_CATEGORIES).toEqual([
      "direct_player",
      "animal_jersey",
      "team_entity",
      "mascot_player_jersey",
    ]);

    expect(SKIN_RARITIES).toEqual(["C", "R", "SR", "SSR", "UR"]);

    const totalDropRate = Object.values(SKIN_RARITY_DROP_RATES).reduce(
      (sum, rate) => sum + rate,
      0
    );
    expect(totalDropRate).toBeCloseTo(1.0, 10);
  });

  it("matches PRD F2P gacha pity thresholds", () => {
    expect(GACHA_PITY_CONFIG.epicGuaranteeThreshold).toBe(10);
    expect(GACHA_PITY_CONFIG.legendaryHardPityThreshold).toBe(50);
  });
});

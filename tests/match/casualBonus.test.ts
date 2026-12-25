import { describe, expect, it } from "vitest";
import { GACHA_ECONOMY } from "@/contracts/gacha";
import { MATCH_CONFIG, type GameMode, type GoalOutcome } from "@/contracts/game";
import type { SkinDefinition } from "@/contracts/skins";
import {
  applyRarityUpgradeIfAvailable,
  calculateKrillCoinsReward,
  calculateScoreBreakdown,
  getEffectiveAnswerDurationMs,
  hasAvailableMatchHint,
  hasAvailableRarityUpgrade,
} from "@/engine/match/casualBonus";

function makeTestSkin(
  rarity: SkinDefinition["rarity"],
  casualBonuses: SkinDefinition["casualBonuses"]
): SkinDefinition {
  return {
    id: `test-skin-${rarity.toLowerCase()}`,
    name: `Test ${rarity} Skin`,
    category: "direct_player",
    rarity,
    homageTag: "SYNTHETIC_FIXTURE",
    description: "Test fixture skin.",
    isSeasonalChristmas: false,
    casualBonuses,
    rig: {
      rigVersion: "1.0",
      frameWidth: 64,
      frameHeight: 64,
      bodyLayer: "body_human_striker",
      headMascotLayer: "head_human_playmaker",
      jerseyLayer: "jersey_classic_v1",
      jerseyPrimaryHex: "#FFFFFF",
      jerseySecondaryHex: "#111111",
      jerseyNumber: 10,
      fxLayer: null,
    },
    shardConversionValue: 10,
  };
}

const SKIN_C = makeTestSkin("C", [
  { type: "score_percent", value: 3, description: "+3% Casual Score" },
]);

const SKIN_R_SCORE = makeTestSkin("R", [
  { type: "score_percent", value: 6, description: "+6% Casual Score" },
]);

const SKIN_R_TIME = makeTestSkin("R", [
  { type: "extra_time_seconds", value: 2, description: "+2s Extra Time" },
]);

const SKIN_SR = makeTestSkin("SR", [
  { type: "score_percent", value: 10, description: "+10% Casual Score" },
  { type: "krill_coins_percent", value: 10, description: "+10% Krill Coins" },
]);

const SKIN_SSR = makeTestSkin("SSR", [
  { type: "score_percent", value: 15, description: "+15% Casual Score" },
  { type: "match_hint", value: 1, description: "1x Match Hint" },
]);

const SKIN_UR = makeTestSkin("UR", [
  { type: "score_percent", value: 20, description: "+20% Casual Score" },
  { type: "rarity_upgrade_once", value: 1, description: "1x Rarity Upgrade" },
]);

const ALL_RARITY_SKINS: readonly SkinDefinition[] = [
  SKIN_C,
  SKIN_R_SCORE,
  SKIN_R_TIME,
  SKIN_SR,
  SKIN_SSR,
  SKIN_UR,
];

describe("casualBonus — strict Ranked & Daily 0-bonus invariant", () => {
  const competitiveModes: readonly GameMode[] = ["ranked", "daily"];

  it("enforces strictly 0 gameplay/score/time/coin/hint/upgrade bonuses across all 5 rarities (C-UR) in Ranked and Daily", () => {
    for (const mode of competitiveModes) {
      for (const skin of ALL_RARITY_SKINS) {
        expect(getEffectiveAnswerDurationMs(mode, skin)).toBe(
          MATCH_CONFIG.answerDurationMs
        );

        const score = calculateScoreBreakdown(mode, 100, skin);
        expect(score.basePoints).toBe(100);
        expect(score.skinBonusPoints).toBe(0);
        expect(score.totalPoints).toBe(100);
        expect(score.scoreBonusPercent).toBe(0);
        expect(score.isBonusActive).toBe(false);

        const upgrade = applyRarityUpgradeIfAvailable(
          mode,
          "tap_in",
          skin,
          false
        );
        expect(upgrade.outcome).toBe("tap_in");
        expect(upgrade.upgraded).toBe(false);
        expect(upgrade.consumedUpgrade).toBe(false);

        const coins = calculateKrillCoinsReward(mode, 500, skin);
        expect(coins.skinBonusCoins).toBe(0);
        expect(coins.bonusPercent).toBe(0);
        expect(coins.dailyBonusCoins).toBe(
          mode === "daily" ? GACHA_ECONOMY.dailyFinishedBonusCoins : 0
        );
        expect(coins.totalCoins).toBe(coins.baseCoins + coins.dailyBonusCoins);

        expect(hasAvailableMatchHint(mode, skin, false)).toBe(false);
        expect(hasAvailableRarityUpgrade(mode, skin, false)).toBe(false);
      }
    }
  });
});

describe("casualBonus — Casual Mode rarity effects", () => {
  it("calculates accurate score_percent bonuses for C/R/SR/SSR/UR in Casual Mode", () => {
    expect(calculateScoreBreakdown("casual", 100, SKIN_C)).toMatchObject({
      basePoints: 100,
      skinBonusPoints: 3,
      totalPoints: 103,
      scoreBonusPercent: 3,
      isBonusActive: true,
    });

    expect(calculateScoreBreakdown("casual", 100, SKIN_R_SCORE)).toMatchObject({
      basePoints: 100,
      skinBonusPoints: 6,
      totalPoints: 106,
    });

    expect(calculateScoreBreakdown("casual", 50, SKIN_SR)).toMatchObject({
      basePoints: 50,
      skinBonusPoints: 5,
      totalPoints: 55,
    });

    expect(calculateScoreBreakdown("casual", 75, SKIN_SSR)).toMatchObject({
      basePoints: 75,
      skinBonusPoints: 11, // Math.round(75 * 15 / 100) = Math.round(11.25) = 11
      totalPoints: 86,
    });

    expect(calculateScoreBreakdown("casual", 100, SKIN_UR)).toMatchObject({
      basePoints: 100,
      skinBonusPoints: 20,
      totalPoints: 120,
    });

    // Miss (0 base points) never awards bonus points
    expect(calculateScoreBreakdown("casual", 0, SKIN_UR)).toMatchObject({
      basePoints: 0,
      skinBonusPoints: 0,
      totalPoints: 0,
    });
  });

  it("adds extra_time_seconds only in Casual Mode for skins that grant it", () => {
    expect(getEffectiveAnswerDurationMs("casual", SKIN_R_TIME)).toBe(27000);
    expect(getEffectiveAnswerDurationMs("casual", SKIN_UR)).toBe(25000);
    expect(getEffectiveAnswerDurationMs("casual", null)).toBe(25000);
  });

  it("grants 1x match_hint in Casual Mode only for SSR skins when unused", () => {
    expect(hasAvailableMatchHint("casual", SKIN_SSR, false)).toBe(true);
    expect(hasAvailableMatchHint("casual", SKIN_SSR, true)).toBe(false);
    expect(hasAvailableMatchHint("casual", SKIN_SR, false)).toBe(false);
    expect(hasAvailableMatchHint("casual", null, false)).toBe(false);
  });

  it("upgrades each goal tier by 1 step in Casual Mode for UR skins, and NEVER upgrades miss or wastes on half_field", () => {
    const cases: readonly [GoalOutcome, GoalOutcome, boolean][] = [
      ["tap_in", "inside_box", true],
      ["inside_box", "outside_box", true],
      ["outside_box", "screamer", true],
      ["screamer", "half_field", true],
      ["half_field", "half_field", false],
      ["miss", "miss", false],
    ];

    for (const [input, expectedOutput, expectedUpgraded] of cases) {
      const res = applyRarityUpgradeIfAvailable("casual", input, SKIN_UR, false);
      expect(res.outcome).toBe(expectedOutput);
      expect(res.upgraded).toBe(expectedUpgraded);
      expect(res.consumedUpgrade).toBe(expectedUpgraded);
      if (expectedUpgraded) {
        expect(res.upgradedFromTier).toBe(input);
      } else {
        expect(res.upgradedFromTier).toBeUndefined();
      }
    }

    // Once used, cannot upgrade again
    const alreadyUsed = applyRarityUpgradeIfAvailable(
      "casual",
      "tap_in",
      SKIN_UR,
      true
    );
    expect(alreadyUsed.outcome).toBe("tap_in");
    expect(alreadyUsed.upgraded).toBe(false);
    expect(alreadyUsed.consumedUpgrade).toBe(false);
  });

  it("calculates base Krill Coins plus Casual krill_coins_percent bonus", () => {
    const noBonus = calculateKrillCoinsReward("casual", 500, SKIN_C);
    expect(noBonus.baseCoins).toBeGreaterThan(0);
    expect(noBonus.skinBonusCoins).toBe(0);
    expect(noBonus.totalCoins).toBe(noBonus.baseCoins);

    const srBonus = calculateKrillCoinsReward("casual", 500, SKIN_SR);
    expect(srBonus.baseCoins).toBe(noBonus.baseCoins);
    expect(srBonus.bonusPercent).toBe(10);
    expect(srBonus.skinBonusCoins).toBe(
      Math.round((srBonus.baseCoins * 10) / 100)
    );
    expect(srBonus.totalCoins).toBe(srBonus.baseCoins + srBonus.skinBonusCoins);
  });
});

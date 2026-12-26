import { GACHA_ECONOMY } from "@/contracts/gacha";
import {
  GOAL_TIERS,
  MATCH_CONFIG,
  type GameMode,
  type GoalOutcome,
  type GoalTier,
} from "@/contracts/game";
import {
  isSkinBonusActive,
  resolveEffectiveSkinBonuses,
  type CasualBonusType,
  type SkinDefinition,
} from "@/contracts/skins";

/** Krill Coins of a match, approved by the owner in PB08 (docs/pb08-gacha-spec.md §6). */
export const KRILL_COINS_CONFIG = {
  matchCompletionBase: 20,
  basePointsPerCoin: 10,
} as const;

export interface ScoreBreakdown {
  readonly basePoints: number;
  readonly skinBonusPoints: number;
  readonly totalPoints: number;
  readonly scoreBonusPercent: number;
  readonly isBonusActive: boolean;
}

export interface RarityUpgradeResolution {
  readonly outcome: GoalOutcome;
  readonly upgraded: boolean;
  readonly upgradedFromTier?: GoalTier;
  readonly consumedUpgrade: boolean;
}

export interface KrillCoinsRewardBreakdown {
  readonly baseCoins: number;
  readonly dailyBonusCoins: number;
  readonly skinBonusCoins: number;
  readonly totalCoins: number;
  readonly bonusPercent: number;
}

export interface CalculateKrillCoinsOptions {
  readonly completedAllPrompts?: boolean;
  readonly hasSubmittedAnswer?: boolean;
}

function sumBonusEffectValue(
  mode: GameMode,
  skin: SkinDefinition | null,
  bonusType: CasualBonusType
): number {
  const effectiveBonuses = resolveEffectiveSkinBonuses(mode, skin);
  return effectiveBonuses.reduce((sum, effect) => {
    if (effect.type !== bonusType) {
      return sum;
    }
    const safeValue =
      Number.isFinite(effect.value) && effect.value > 0 ? effect.value : 0;
    return sum + safeValue;
  }, 0);
}

/**
 * Returns effective answer countdown duration in ms:
 * - Ranked & Daily: strictly 25,000ms regardless of equipped skin
 * - Casual: 25,000ms + (extra_time_seconds * 1000) when granted by skin
 */
export function getEffectiveAnswerDurationMs(
  mode: GameMode,
  skin: SkinDefinition | null
): number {
  if (!isSkinBonusActive(mode) || !skin) {
    return MATCH_CONFIG.answerDurationMs;
  }
  const extraSeconds = sumBonusEffectValue(mode, skin, "extra_time_seconds");
  return MATCH_CONFIG.answerDurationMs + Math.round(extraSeconds * 1000);
}

/**
 * Computes transparent score breakdown (`Base + Skin Bonus`).
 * Ranked & Daily always yield 0 skinBonusPoints even with SSR/UR skins.
 * `scoredPoints` is the goal after a rarity upgrade: the points above the answer's own are skin bonus.
 */
export function calculateScoreBreakdown(
  mode: GameMode,
  basePoints: number,
  skin: SkinDefinition | null,
  scoredPoints: number = basePoints
): ScoreBreakdown {
  const safeBasePoints =
    Number.isFinite(basePoints) && basePoints > 0 ? Math.round(basePoints) : 0;
  const bonusActive = isSkinBonusActive(mode);

  if (!bonusActive || !skin || safeBasePoints === 0) {
    return {
      basePoints: safeBasePoints,
      skinBonusPoints: 0,
      totalPoints: safeBasePoints,
      scoreBonusPercent: 0,
      isBonusActive: bonusActive,
    };
  }

  const scoreBonusPercent = sumBonusEffectValue(mode, skin, "score_percent");
  const scored = Math.max(safeBasePoints, scoredPoints);
  const skinBonusPoints =
    scored - safeBasePoints + Math.round((scored * scoreBonusPercent) / 100);

  return {
    basePoints: safeBasePoints,
    skinBonusPoints,
    totalPoints: safeBasePoints + skinBonusPoints,
    scoreBonusPercent,
    isBonusActive: true,
  };
}

/**
 * Checks whether the player has an unused Casual-only UR rarity upgrade available.
 */
export function hasAvailableRarityUpgrade(
  mode: GameMode,
  skin: SkinDefinition | null,
  alreadyUsed: boolean
): boolean {
  if (!isSkinBonusActive(mode) || !skin || alreadyUsed) {
    return false;
  }
  return sumBonusEffectValue(mode, skin, "rarity_upgrade_once") > 0;
}

/**
 * Applies the Casual-only UR `rarity_upgrade_once` perk (+1 goal tier).
 * Invariants:
 * - Strictly disabled in Ranked & Daily
 * - NEVER upgrades a `miss` into a goal (and does not consume the charge)
 * - Does not waste the charge when the player already achieved `half_field`
 */
export function applyRarityUpgradeIfAvailable(
  mode: GameMode,
  outcome: GoalOutcome,
  skin: SkinDefinition | null,
  alreadyUsed: boolean
): RarityUpgradeResolution {
  if (!hasAvailableRarityUpgrade(mode, skin, alreadyUsed)) {
    return {
      outcome,
      upgraded: false,
      consumedUpgrade: false,
    };
  }

  if (outcome === "miss") {
    return {
      outcome: "miss",
      upgraded: false,
      consumedUpgrade: false,
    };
  }

  const currentTierIndex = GOAL_TIERS.indexOf(outcome);
  const nextTier = GOAL_TIERS[currentTierIndex + 1];
  if (currentTierIndex < 0 || !nextTier) {
    return {
      outcome,
      upgraded: false,
      consumedUpgrade: false,
    };
  }

  return {
    outcome: nextTier,
    upgraded: true,
    upgradedFromTier: outcome,
    consumedUpgrade: true,
  };
}

/**
 * Computes earned Krill Coins for a match:
 * - 20 completion base coins only when all prompts were played (not by quitting)
 *   and at least one real answer was submitted
 * - points / 10 always
 * - Daily finished that way adds GACHA_ECONOMY.dailyFinishedBonusCoins
 * - Casual-only krill_coins_percent skin bonus applies strictly in Casual Mode
 */
export function calculateKrillCoinsReward(
  mode: GameMode,
  totalBasePoints: number,
  skin: SkinDefinition | null,
  options: CalculateKrillCoinsOptions = {}
): KrillCoinsRewardBreakdown {
  const safePoints =
    Number.isFinite(totalBasePoints) && totalBasePoints > 0
      ? totalBasePoints
      : 0;
  const completedAllPrompts = options.completedAllPrompts ?? true;
  const hasSubmittedAnswer = options.hasSubmittedAnswer ?? true;
  const qualifiedForCompletion = completedAllPrompts && hasSubmittedAnswer;

  const completionBase = qualifiedForCompletion
    ? KRILL_COINS_CONFIG.matchCompletionBase
    : 0;
  const baseCoins =
    completionBase +
    Math.floor(safePoints / KRILL_COINS_CONFIG.basePointsPerCoin);
  const dailyBonusCoins =
    mode === "daily" && qualifiedForCompletion
      ? GACHA_ECONOMY.dailyFinishedBonusCoins
      : 0;

  if (!isSkinBonusActive(mode) || !skin) {
    return {
      baseCoins,
      dailyBonusCoins,
      skinBonusCoins: 0,
      totalCoins: baseCoins + dailyBonusCoins,
      bonusPercent: 0,
    };
  }

  const bonusPercent = sumBonusEffectValue(mode, skin, "krill_coins_percent");
  const skinBonusCoins = Math.round((baseCoins * bonusPercent) / 100);

  return {
    baseCoins,
    dailyBonusCoins,
    skinBonusCoins,
    totalCoins: baseCoins + dailyBonusCoins + skinBonusCoins,
    bonusPercent,
  };
}

/**
 * Checks whether the player can trigger the Casual-only SSR `match_hint` perk.
 */
export function hasAvailableMatchHint(
  mode: GameMode,
  skin: SkinDefinition | null,
  alreadyUsed: boolean
): boolean {
  if (!isSkinBonusActive(mode) || !skin || alreadyUsed) {
    return false;
  }
  return sumBonusEffectValue(mode, skin, "match_hint") > 0;
}

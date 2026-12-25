import { randomInt as cryptoRandomInt } from "node:crypto";
import {
  GACHA_PITY_CONFIG,
  SKIN_RARITIES,
  SKIN_RARITY_DROP_RATES,
  type GachaBanner,
  type GachaPullItem,
  type PityState,
  type SkinDefinition,
  type SkinRarity,
} from "@/contracts/skins";
import { TriviaServiceError } from "./serviceError";

export type RandomIntFn = (min: number, max: number) => number;

const RATE_SCALE = 10_000;
const RARITY_WEIGHTS: readonly (readonly [SkinRarity, number])[] =
  SKIN_RARITIES.map((rarity) => [
    rarity,
    Math.round(SKIN_RARITY_DROP_RATES[rarity] * RATE_SCALE),
  ]);
const TOTAL_RARITY_WEIGHT = RARITY_WEIGHTS.reduce((sum, [, w]) => sum + w, 0);

const RARITY_RANK: Readonly<Record<SkinRarity, number>> = {
  C: 0,
  R: 1,
  SR: 2,
  SSR: 3,
  UR: 4,
};

export interface ExecuteGachaPullsInput {
  readonly banner: GachaBanner;
  readonly skins: readonly SkinDefinition[];
  readonly count: 1 | 10;
  readonly ownedSkinIds: readonly string[];
  readonly pity: PityState;
  readonly randomInt?: RandomIntFn;
}

export interface ExecuteGachaPullsOutput {
  readonly items: readonly GachaPullItem[];
  readonly updatedPity: PityState;
  readonly newSkinIds: readonly string[];
  readonly shardsEarned: number;
}

function rollPublishedRarity(randInt: RandomIntFn): SkinRarity {
  let cursor = randInt(0, TOTAL_RARITY_WEIGHT);
  for (const [rarity, weight] of RARITY_WEIGHTS) {
    if (cursor < weight) {
      return rarity;
    }
    cursor -= weight;
  }
  return "UR";
}

export function executeGachaPulls(
  input: ExecuteGachaPullsInput
): ExecuteGachaPullsOutput {
  const randInt = input.randomInt ?? cryptoRandomInt;
  const skinById = new Map(input.skins.map((s) => [s.id, s]));

  const poolByRarity: Record<SkinRarity, SkinDefinition[]> = {
    C: [],
    R: [],
    SR: [],
    SSR: [],
    UR: [],
  };
  for (const skinId of input.banner.poolSkinIds) {
    const skin = skinById.get(skinId);
    if (skin) {
      poolByRarity[skin.rarity].push(skin);
    }
  }

  for (const rarity of SKIN_RARITIES) {
    if (poolByRarity[rarity].length === 0) {
      throw new TriviaServiceError(
        503,
        "BANNER_MISCONFIGURED",
        `Banner "${input.banner.id}" is missing skins for rarity "${rarity}".`
      );
    }
  }

  const owned = new Set(input.ownedSkinIds);
  const newSkinIds: string[] = [];
  const items: GachaPullItem[] = [];
  let shardsEarned = 0;

  let sinceEpic = input.pity.pullsSinceLastEpicOrHigher;
  let sinceLegendary = input.pity.pullsSinceLastLegendaryOrHigher;
  let totalPulls = input.pity.totalPulls;

  for (let i = 0; i < input.count; i += 1) {
    const isLegendaryPromise =
      sinceLegendary + 1 >= GACHA_PITY_CONFIG.legendaryHardPityThreshold;
    const isEpicPromise =
      sinceEpic + 1 >= GACHA_PITY_CONFIG.epicGuaranteeThreshold;

    let rarity = rollPublishedRarity(randInt);
    let triggeredPity: GachaPullItem["triggeredPity"] = "none";

    if (isLegendaryPromise && RARITY_RANK[rarity] < RARITY_RANK.SSR) {
      rarity = "SSR";
      triggeredPity = "legendary_50";
    } else if (isEpicPromise && RARITY_RANK[rarity] < RARITY_RANK.SR) {
      rarity = "SR";
      triggeredPity = "epic_10";
    }

    sinceEpic = RARITY_RANK[rarity] >= RARITY_RANK.SR ? 0 : sinceEpic + 1;
    sinceLegendary =
      RARITY_RANK[rarity] >= RARITY_RANK.SSR ? 0 : sinceLegendary + 1;
    totalPulls += 1;

    const rarityPool = poolByRarity[rarity];
    const missing = rarityPool.filter((skin) => !owned.has(skin.id));
    const candidates =
      isLegendaryPromise && rarity === "SSR" && missing.length > 0
        ? missing
        : rarityPool;
    const picked = candidates[randInt(0, candidates.length)]!;

    const isDuplicate = owned.has(picked.id);
    const shardsAwarded = isDuplicate ? picked.shardConversionValue : 0;
    if (isDuplicate) {
      shardsEarned += shardsAwarded;
    } else {
      owned.add(picked.id);
      newSkinIds.push(picked.id);
    }

    items.push({
      skinId: picked.id,
      rarity,
      isNew: !isDuplicate,
      isDuplicate,
      shardsAwarded,
      triggeredPity,
    });
  }

  return {
    items,
    updatedPity: {
      pullsSinceLastEpicOrHigher: sinceEpic,
      pullsSinceLastLegendaryOrHigher: sinceLegendary,
      totalPulls,
    },
    newSkinIds,
    shardsEarned,
  };
}

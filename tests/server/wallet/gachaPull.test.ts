import { describe, expect, it } from "vitest";
import { EFFECTIVE_DROP_RATES } from "@/contracts/gacha";
import {
  SKIN_RARITIES,
  type PityState,
  type SkinRarity,
} from "@/contracts/skins";
import { ALL_STAR_MIX } from "@/repositories/local/gachaBanners";
import { SKIN_ROSTER } from "@/repositories/local/skinRoster";
import {
  executeGachaPulls,
  type RandomIntFn,
} from "@/server/wallet/gachaPull";

function createSeededRandInt(seed: number): RandomIntFn {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return (min: number, max: number) => min + Math.floor(next() * (max - min));
}

function createSequenceRandInt(values: readonly number[]): RandomIntFn {
  let index = 0;
  return (min: number, max: number) => {
    const val = values[index % values.length]!;
    index += 1;
    if (val < min || val >= max) {
      return min;
    }
    return val;
  };
}

const EMPTY_PITY: PityState = {
  pullsSinceLastEpicOrHigher: 0,
  pullsSinceLastLegendaryOrHigher: 0,
  totalPulls: 0,
};

describe("executeGachaPulls — pity promises, missing Legendary, duplicates, and long-run rates", () => {
  it("lifts the 10th pull without Epic+ to Epic across x1 and x10 and resets counters properly", () => {
    // Always roll 0 -> Common (weight 0..5499), skin index 0
    const alwaysCommon: RandomIntFn = () => 0;

    let pity = EMPTY_PITY;
    const owned = new Set<string>(["skin-penguin"]);

    // 9 single pulls -> all Common, no pity triggered
    for (let i = 1; i <= 9; i += 1) {
      const res = executeGachaPulls({
        banner: ALL_STAR_MIX,
        skins: SKIN_ROSTER,
        count: 1,
        ownedSkinIds: [...owned],
        pity,
        randomInt: alwaysCommon,
      });
      expect(res.items).toHaveLength(1);
      expect(res.items[0]!.rarity).toBe("C");
      expect(res.items[0]!.triggeredPity).toBe("none");
      pity = res.updatedPity;
      expect(pity).toEqual({
        pullsSinceLastEpicOrHigher: i,
        pullsSinceLastLegendaryOrHigher: i,
        totalPulls: i,
      });
      owned.add(res.items[0]!.skinId);
    }

    // 10th single pull -> lifted to SR, triggeredPity = epic_10, epic counter resets, legendary increments to 10
    const tenth = executeGachaPulls({
      banner: ALL_STAR_MIX,
      skins: SKIN_ROSTER,
      count: 1,
      ownedSkinIds: [...owned],
      pity,
      randomInt: alwaysCommon,
    });
    expect(tenth.items[0]!.rarity).toBe("SR");
    expect(tenth.items[0]!.triggeredPity).toBe("epic_10");
    expect(tenth.updatedPity).toEqual({
      pullsSinceLastEpicOrHigher: 0,
      pullsSinceLastLegendaryOrHigher: 10,
      totalPulls: 10,
    });

    // Next x10 from legendary=10, epic=0 -> 9 Commons + 10th lifted to SR
    const multi = executeGachaPulls({
      banner: ALL_STAR_MIX,
      skins: SKIN_ROSTER,
      count: 10,
      ownedSkinIds: [...owned],
      pity: tenth.updatedPity,
      randomInt: alwaysCommon,
    });
    expect(multi.items.slice(0, 9).every((i) => i.rarity === "C" && i.triggeredPity === "none")).toBe(true);
    expect(multi.items[9]!.rarity).toBe("SR");
    expect(multi.items[9]!.triggeredPity).toBe("epic_10");
    expect(multi.updatedPity).toEqual({
      pullsSinceLastEpicOrHigher: 0,
      pullsSinceLastLegendaryOrHigher: 20,
      totalPulls: 20,
    });
  });

  it("lifts the 50th pull without Legendary+ to Legendary, picks a missing Legendary, and resets both counters", () => {
    const allSsrIds = SKIN_ROSTER.filter((s) => s.rarity === "SSR").map((s) => s.id);
    expect(allSsrIds.length).toBeGreaterThanOrEqual(3);
    const ownedSsr = allSsrIds.slice(0, allSsrIds.length - 1);
    const missingSsr = allSsrIds[allSsrIds.length - 1]!;

    // Always roll Common (0) and index 0
    const res = executeGachaPulls({
      banner: ALL_STAR_MIX,
      skins: SKIN_ROSTER,
      count: 1,
      ownedSkinIds: ["skin-penguin", ...ownedSsr],
      pity: {
        pullsSinceLastEpicOrHigher: 9,
        pullsSinceLastLegendaryOrHigher: 49,
        totalPulls: 49,
      },
      randomInt: () => 0,
    });

    expect(res.items[0]).toMatchObject({
      skinId: missingSsr,
      rarity: "SSR",
      isNew: true,
      isDuplicate: false,
      shardsAwarded: 0,
      triggeredPity: "legendary_50",
    });
    expect(res.updatedPity).toEqual({
      pullsSinceLastEpicOrHigher: 0,
      pullsSinceLastLegendaryOrHigher: 0,
      totalPulls: 50,
    });

    // When all Legendaries are already owned, falls back to the full Legendary pool and awards shards
    const allOwnedRes = executeGachaPulls({
      banner: ALL_STAR_MIX,
      skins: SKIN_ROSTER,
      count: 1,
      ownedSkinIds: ["skin-penguin", ...allSsrIds],
      pity: {
        pullsSinceLastEpicOrHigher: 4,
        pullsSinceLastLegendaryOrHigher: 49,
        totalPulls: 99,
      },
      randomInt: () => 0,
    });
    expect(allOwnedRes.items[0]).toMatchObject({
      skinId: allSsrIds[0],
      rarity: "SSR",
      isNew: false,
      isDuplicate: true,
      shardsAwarded: 120,
      triggeredPity: "legendary_50",
    });
  });

  it("never lowers a natural UR on the 50th pull and leaves triggeredPity='none' when not lifted", () => {
    // 9950 is in UR bucket [9900, 10000)
    const urRoll = createSequenceRandInt([9950, 0]);
    const urOn50 = executeGachaPulls({
      banner: ALL_STAR_MIX,
      skins: SKIN_ROSTER,
      count: 1,
      ownedSkinIds: ["skin-penguin"],
      pity: {
        pullsSinceLastEpicOrHigher: 9,
        pullsSinceLastLegendaryOrHigher: 49,
        totalPulls: 49,
      },
      randomInt: urRoll,
    });
    expect(urOn50.items[0]!.rarity).toBe("UR");
    expect(urOn50.items[0]!.triggeredPity).toBe("none");
    expect(urOn50.updatedPity).toEqual({
      pullsSinceLastEpicOrHigher: 0,
      pullsSinceLastLegendaryOrHigher: 0,
      totalPulls: 50,
    });

    // Natural SSR (9500 in [9400, 9900)) on 50th pull -> not lifted (triggeredPity='none'), still picks missing SSR
    const allSsrIds = SKIN_ROSTER.filter((s) => s.rarity === "SSR").map((s) => s.id);
    const missingSsr = allSsrIds[allSsrIds.length - 1]!;
    const naturalSsrOn50 = executeGachaPulls({
      banner: ALL_STAR_MIX,
      skins: SKIN_ROSTER,
      count: 1,
      ownedSkinIds: ["skin-penguin", ...allSsrIds.slice(0, -1)],
      pity: {
        pullsSinceLastEpicOrHigher: 9,
        pullsSinceLastLegendaryOrHigher: 49,
        totalPulls: 49,
      },
      randomInt: createSequenceRandInt([9500, 0]),
    });
    expect(naturalSsrOn50.items[0]!.rarity).toBe("SSR");
    expect(naturalSsrOn50.items[0]!.skinId).toBe(missingSsr);
    expect(naturalSsrOn50.items[0]!.triggeredPity).toBe("none");

    // Natural SR (8500 in [8200, 9400)) on 10th pull -> triggeredPity='none'
    const naturalSrOn10 = executeGachaPulls({
      banner: ALL_STAR_MIX,
      skins: SKIN_ROSTER,
      count: 1,
      ownedSkinIds: ["skin-penguin"],
      pity: {
        pullsSinceLastEpicOrHigher: 9,
        pullsSinceLastLegendaryOrHigher: 9,
        totalPulls: 9,
      },
      randomInt: createSequenceRandInt([8500, 0]),
    });
    expect(naturalSrOn10.items[0]!.rarity).toBe("SR");
    expect(naturalSrOn10.items[0]!.triggeredPity).toBe("none");
    expect(naturalSrOn10.updatedPity).toEqual({
      pullsSinceLastEpicOrHigher: 0,
      pullsSinceLastLegendaryOrHigher: 10,
      totalPulls: 10,
    });
  });

  it("treats the second copy of a newly unlocked skin within one x10 as a duplicate with shards", () => {
    const commonSkins = SKIN_ROSTER.filter((s) => s.rarity === "C");
    const secondCommon = commonSkins[1]!; // not owned initially (only index 0 skin-penguin is owned)
    expect(secondCommon.id).not.toBe("skin-penguin");

    // Roll Common (0), pick index 1 (secondCommon) every time
    let call = 0;
    const pickSecondCommon: RandomIntFn = (min, max) => {
      const isRarityRoll = max === 10_000;
      call += 1;
      if (isRarityRoll) return 0; // Common
      return max > 1 ? 1 : min;
    };

    const res = executeGachaPulls({
      banner: ALL_STAR_MIX,
      skins: SKIN_ROSTER,
      count: 10,
      ownedSkinIds: ["skin-penguin"],
      pity: EMPTY_PITY,
      randomInt: pickSecondCommon,
    });

    expect(call).toBeGreaterThan(0);
    // Roll 0 unlocks secondCommon -> isNew=true, shards=0
    expect(res.items[0]).toMatchObject({
      skinId: secondCommon.id,
      rarity: "C",
      isNew: true,
      isDuplicate: false,
      shardsAwarded: 0,
    });
    // Rolls 1..8 are duplicates of secondCommon -> isNew=false, isDuplicate=true, shards=10 each
    for (let i = 1; i < 9; i += 1) {
      expect(res.items[i]).toMatchObject({
        skinId: secondCommon.id,
        rarity: "C",
        isNew: false,
        isDuplicate: true,
        shardsAwarded: secondCommon.shardConversionValue,
      });
    }
    // Roll 9 is lifted to SR (epic_10), new
    expect(res.items[9]!.rarity).toBe("SR");
    expect(res.items[9]!.isNew).toBe(true);
    expect(res.items[9]!.triggeredPity).toBe("epic_10");
    expect(res.shardsEarned).toBe(8 * secondCommon.shardConversionValue);
    expect(res.newSkinIds).toEqual([secondCommon.id, res.items[9]!.skinId]);
  });

  it("matches EFFECTIVE_DROP_RATES over a large seeded simulation and honors both pity bounds", () => {
    const randInt = createSeededRandInt(20261225);
    const totalPulls = 200_000;
    const counts: Record<SkinRarity, number> = { C: 0, R: 0, SR: 0, SSR: 0, UR: 0 };
    let pity = EMPTY_PITY;
    let maxWithoutEpic = 0;
    let maxWithoutLegendary = 0;

    for (let i = 0; i < totalPulls / 10; i += 1) {
      const res = executeGachaPulls({
        banner: ALL_STAR_MIX,
        skins: SKIN_ROSTER,
        count: 10,
        ownedSkinIds: ["skin-penguin"],
        pity,
        randomInt: randInt,
      });
      for (const item of res.items) {
        counts[item.rarity] += 1;
      }
      pity = res.updatedPity;
      maxWithoutEpic = Math.max(maxWithoutEpic, pity.pullsSinceLastEpicOrHigher);
      maxWithoutLegendary = Math.max(maxWithoutLegendary, pity.pullsSinceLastLegendaryOrHigher);
    }

    for (const rarity of SKIN_RARITIES) {
      const observed = counts[rarity] / totalPulls;
      expect(Math.abs(observed - EFFECTIVE_DROP_RATES[rarity])).toBeLessThan(0.004);
    }
    expect(maxWithoutEpic).toBeLessThan(10);
    expect(maxWithoutLegendary).toBeLessThan(50);
  });
});

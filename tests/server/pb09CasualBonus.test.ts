/** PB09: one full match per skin rarity and mode on the real server rules and the shipped questions. */
import { describe, expect, it } from "vitest";
import { GACHA_ECONOMY } from "@/contracts/gacha";
import type { GameMode, GoalTier } from "@/contracts/game";
import { SKIN_ROSTER } from "@/repositories/local/skinRoster";
import { createLocalServerStore, createServerTriviaService, loadCuratedDataset } from "@/server/trivia";

const DEVICE = "0b0f4a52-6a4e-4d6c-9d0c-6d8f0c1b2a33";
const dataset = loadCuratedDataset();
const SHOTS: readonly (GoalTier | null)[] = ["tap_in", "tap_in", "inside_box", "outside_box", "screamer", "half_field", null];
const BASE = 270, BASE_COINS = 47;

function playMatch(mode: GameMode, skinId: string) {
  let nowMs = Date.parse("2026-12-26T09:00:00Z");
  const service = createServerTriviaService({
    dataset, store: createLocalServerStore({ persistFilePath: null }), now: () => nowMs,
  });
  const match = service.createMatch({ mode, clientId: DEVICE, equippedSkinId: skinId });
  nowMs = Date.parse(match.previewEndsAtIso);
  const hints = [0, 1].map(() => service.requestHint(match.matchId, match.prompts[0]!.id, DEVICE));
  const results = SHOTS.map((tier, i) => {
    const prompt = dataset.prompts.find((p) => p.id === match.prompts[i]!.id)!;
    const result = service.evaluateAnswer(match.matchId, {
      promptId: prompt.id, rawInput: prompt.answers.find((a) => a.rarityTier === tier)?.canonicalName ?? "no such answer",
    }, DEVICE);
    if (i < SHOTS.length - 1) nowMs = Date.parse(service.advancePrompt(match.matchId, DEVICE).previewEndsAtIso);
    return result;
  });
  return { match, hints, results, summary: service.completeMatch(match.matchId, {}, DEVICE).summary };
}

const EXPECTED = [
  { id: "skin-penguin", bonuses: [0, 0, 1, 2, 2, 3, 0], coins: 0, ms: 25_000, hint: false },
  { id: "skin-royal-guard", bonuses: [1, 1, 2, 3, 5, 6, 0], coins: 0, ms: 25_000, hint: false },
  { id: "fixture-skin-animal-jersey", bonuses: [1, 1, 2, 3, 5, 6, 0], coins: 0, ms: 25_000, hint: false },
  { id: "skin-cool-blue", bonuses: [0, 0, 1, 2, 2, 3, 0], coins: 0, ms: 27_000, hint: false },
  { id: "skin-samba-star", bonuses: [1, 1, 3, 5, 8, 10, 0], coins: 5, ms: 25_000, hint: false },
  { id: "skin-sky-seven", bonuses: [2, 2, 4, 8, 11, 15, 0], coins: 5, ms: 25_000, hint: true },
  // The first Tap In becomes Inside the Box: 15 for the upgrade and 20% of 25.
  { id: "fixture-skin-mascot-crossover", bonuses: [20, 2, 5, 10, 15, 20, 0], coins: 5, ms: 25_000, hint: false },
];

describe("a full Casual match", () => {
  it.each(EXPECTED)("$id", ({ id, bonuses, coins, ms, hint }) => {
    const { match, hints, results, summary } = playMatch("casual", id);
    const upgrades = id === "fixture-skin-mascot-crossover";
    const bonus = bonuses.reduce((a, b) => a + b, 0);
    expect(match.answerDurationMs).toBe(ms);
    // Asked again on the same question, for an answer that got lost, it says the same.
    expect(hints).toEqual(hint ? [{ text: expect.any(String) }, hints[0]] : [null, null]);
    expect(results.map((r) => r.basePoints)).toEqual([10, 10, 25, 50, 75, 100, 0]);
    expect(results.map((r) => r.skinBonusPoints)).toEqual(bonuses);
    expect(results.map((r) => r.upgradedFromTier)).toEqual([upgrades ? "tap_in" : undefined, ...Array(6).fill(undefined)]);
    expect(results[0]!.outcome).toBe(upgrades ? "inside_box" : "tap_in");
    expect(summary).toMatchObject({
      baseScore: BASE, skinBonusScore: bonus, totalScore: BASE + bonus, skinBonusActive: true, krillCoinsEarned: BASE_COINS + coins,
    });
    expect(summary.krillCoinsSkinBonus).toBe(coins || undefined);
  });

  it("covers every rarity and every kind of bonus in the roster", () => {
    const skins = EXPECTED.map(({ id }) => SKIN_ROSTER.find((s) => s.id === id)!);
    expect(new Set(skins.map((s) => s.rarity)).size).toBe(5);
    expect(new Set(skins.flatMap((s) => s.casualBonuses.map((b) => b.type))))
      .toEqual(new Set(SKIN_ROSTER.flatMap((s) => s.casualBonuses.map((b) => b.type))));
  });
});

describe.each(["daily", "ranked"] as const)("a full %s match", (mode) => {
  it.each(EXPECTED)("gives $id nothing", ({ id }) => {
    const { match, hints, results, summary } = playMatch(mode, id);
    expect(match.answerDurationMs).toBe(25_000);
    expect(hints).toEqual([null, null]);
    expect(results.map((r) => [r.skinBonusPoints, r.upgradedFromTier])).toEqual(Array(7).fill([0, undefined]));
    expect(summary).toMatchObject({
      baseScore: BASE, skinBonusScore: 0, totalScore: BASE, skinBonusActive: false,
      krillCoinsEarned: BASE_COINS + (mode === "daily" ? GACHA_ECONOMY.dailyFinishedBonusCoins : 0),
    });
    expect(summary.krillCoinsSkinBonus).toBeUndefined();
  });
});

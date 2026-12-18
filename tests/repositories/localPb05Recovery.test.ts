import { describe, expect, it } from "vitest";
import { createLocalMatchRepository } from "@/repositories/local/localMatchRepository";
import {
  createLocalSkinInventoryRepository,
  LOCAL_SKIN_INVENTORY_STORAGE_KEY,
} from "@/repositories/local/localSkinInventoryRepository";

function memoryStore() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); },
  };
}

const dailyInput = {
  mode: "daily",
  theme: "matchday",
  equippedSkinId: null,
} as const;

describe("local match completion", () => {
  it("rejects early non-forfeit completion", async () => {
    const repo = createLocalMatchRepository(undefined, memoryStore());
    const match = await repo.createMatch(dailyInput);
    await expect(repo.completeMatch(match.matchId)).rejects.toThrow(/complete all/i);
  });

  it("pads the forfeit and returns the first summary after retries and reload", async () => {
    const store = memoryStore();
    const repo = createLocalMatchRepository(undefined, store);
    const match = await repo.createMatch(dailyInput);
    const summary = await repo.completeMatch(match.matchId, { forfeit: true });

    expect(summary).toMatchObject({ krillCoinsEarned: 0, forfeitedWithoutAnswers: true });
    expect(summary.results.map((result) => result.promptId)).toEqual(match.prompts.map((prompt) => prompt.id));
    expect(summary.results.every((result) => result.timedOut && result.outcome === "miss")).toBe(true);
    await expect(repo.completeMatch(match.matchId)).resolves.toEqual(summary);
    await expect(createLocalMatchRepository(undefined, store).completeMatch(match.matchId)).resolves.toEqual(summary);
  });

  it("returns the first summary after it falls off the recent match list", async () => {
    const store = memoryStore();
    const repo = createLocalMatchRepository(undefined, store);
    const oldest = await repo.createMatch(dailyInput);
    const summary = await repo.completeMatch(oldest.matchId, { forfeit: true });
    for (let index = 0; index < 20; index += 1) {
      const match = await repo.createMatch(dailyInput);
      await repo.completeMatch(match.matchId, { forfeit: true });
    }
    const reopened = createLocalMatchRepository(undefined, store);

    expect((await reopened.listRecentMatches(21)).map((match) => match.matchId)).not.toContain(oldest.matchId);
    await expect(reopened.completeMatch(oldest.matchId)).resolves.toEqual(summary);
  });

  it("treats a timeout-only Daily as an unanswered forfeit", async () => {
    const repo = createLocalMatchRepository(undefined, memoryStore());
    const match = await repo.createMatch(dailyInput);
    await repo.recordAnswerResult(match.matchId, {
      promptId: match.prompts[0]!.id,
      promptIndex: 0,
      isCorrect: false,
      normalizedInput: "",
      matchedCanonicalName: null,
      outcome: "miss",
      basePoints: 0,
      skinBonusPoints: 0,
      totalPoints: 0,
      communityPickPercentage: null,
      animationId: "miss_hit_the_woodwork",
      timedOut: true,
      evaluatedAtIso: match.startedAtIso,
    });

    await expect(repo.completeMatch(match.matchId, { forfeit: true })).resolves.toMatchObject({
      krillCoinsEarned: 0,
      forfeitedWithoutAnswers: true,
    });
  });
});

it("repairs invalid currency fields individually and preserves valid credit IDs", async () => {
  const store = memoryStore();
  store.setItem(LOCAL_SKIN_INVENTORY_STORAGE_KEY, JSON.stringify({
    krillCoins: -5.5,
    creditedMatchIds: ["earlier-match", false],
    gachaTickets: 8,
    jerseyShards: Number.MAX_SAFE_INTEGER + 1,
  }));
  const wallet = createLocalSkinInventoryRepository(store);

  await expect(wallet.creditKrillCoins("earlier-match", 3)).resolves.toMatchObject({ krillCoins: 300 });
  await expect(wallet.creditKrillCoins("new-match", 3)).resolves.toMatchObject({
    krillCoins: 303,
    creditedMatchIds: ["earlier-match", "new-match"],
    gachaTickets: 8,
    jerseyShards: 0,
  });
});

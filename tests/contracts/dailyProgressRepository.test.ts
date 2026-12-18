import { describe, expect, it, vi } from "vitest";
import {
  DAILY_EPOCH_PLACEHOLDER,
  formatCountdown,
  getDailyNumber,
  getUtcDateKey,
} from "@/contracts/daily";
import type { DailyEntry } from "@/contracts/repositories";
import {
  applyDailyCompletion,
  createLocalDailyProgressRepository,
  formatUtcResetCountdown,
  LOCAL_DAILY_PROGRESS_STORAGE_KEY,
  resolveStreakForDisplay,
} from "@/repositories/local/dailyProgressRepository";
import { DEVICE_ID_STORAGE_KEY, getDeviceId } from "@/repositories/local/deviceId";
import {
  createLocalSkinInventoryRepository,
  LOCAL_SKIN_INVENTORY_STORAGE_KEY,
} from "@/repositories/local/localSkinInventoryRepository";
import { createSafeLocalStorage, type KeyValueStore } from "@/repositories/local/storage";

function createMemoryStore(): KeyValueStore {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, value); },
    removeItem: (key) => { values.delete(key); },
  };
}

function entry(day: string, matchId = `match-${day}`): DailyEntry {
  return {
    dateUtc: day,
    matchId,
    dailyNumber: getDailyNumber(day),
    totalScore: 10,
    baseScore: 10,
    mode: "daily",
    outcomes: ["tap_in", "miss", "miss", "miss", "miss", "miss", "miss"],
    completedAtIso: `${day}T23:59:00.000Z`,
  };
}

describe("PB05 UTC clock", () => {
  it("rolls over at UTC midnight and displays a bounded countdown", () => {
    const midnight = Date.parse("2026-12-02T00:00:00.000Z");
    expect(getUtcDateKey(midnight - 1)).toBe("2026-12-01");
    expect(getUtcDateKey(midnight)).toBe("2026-12-02");
    expect(formatUtcResetCountdown(midnight - 43_200_000)).toBe("12:00:00");
    expect(formatUtcResetCountdown(midnight - 1)).toBe("00:00:01");
    expect(formatUtcResetCountdown(midnight)).toBe("24:00:00");
    expect(formatCountdown(-1)).toBe("00:00:00");
    expect(getDailyNumber(DAILY_EPOCH_PLACEHOLDER)).toBe(1);
  });
});

describe("PB05 Daily progress", () => {
  it("locks a zero-answer forfeit without starting or extending the streak", async () => {
    const storage = createMemoryStore();
    const repo = createLocalDailyProgressRepository(storage);
    const zero = (day: string) => ({
      ...entry(day), baseScore: 0, totalScore: 0, outcomes: Array<"miss">(7).fill("miss"),
    });
    const first = { ...zero("2026-12-01"), forfeitedWithoutAnswers: true };
    expect(await repo.recordCompletion(first)).toMatchObject({
      currentStreak: 0, bestStreak: 0, lastCompletedDateUtc: null,
      completedByDateUtc: { [first.dateUtc]: first },
    });
    expect((await repo.recordCompletion(zero(first.dateUtc))).currentStreak).toBe(0);
    await repo.recordCompletion(zero("2026-12-02"));
    const missed = { ...zero("2026-12-03"), forfeitedWithoutAnswers: true };
    await repo.recordCompletion(missed);
    expect(await createLocalDailyProgressRepository(storage).getProgress()).toMatchObject({
      currentStreak: 1, bestStreak: 1, lastCompletedDateUtc: "2026-12-02",
      completedByDateUtc: { [missed.dateUtc]: missed },
    });
    expect((await repo.recordCompletion(zero("2026-12-04"))).currentStreak).toBe(1);
  });
  it("persists the first and consecutive days, ignores duplicate writes, and resets after a gap", async () => {
    const storage = createMemoryStore();
    const repo = createLocalDailyProgressRepository(storage);
    const first = entry("2026-12-01");
    const one = await repo.recordCompletion(first);
    expect(one).toMatchObject({ currentStreak: 1, bestStreak: 1 });
    expect(applyDailyCompletion(one, entry(first.dateUtc, "retry"))).toBe(one);
    const two = await repo.recordCompletion(entry("2026-12-02"));
    expect(two).toMatchObject({ currentStreak: 2, bestStreak: 2 });
    expect(resolveStreakForDisplay(two, "2026-12-02")).toEqual({ current: 2, best: 2, alive: true });
    expect(resolveStreakForDisplay(two, "2026-12-03")).toEqual({ current: 2, best: 2, alive: true });
    expect(resolveStreakForDisplay(two, "2026-12-04")).toEqual({ current: 0, best: 2, alive: false });

    const reset = await repo.recordCompletion(entry("2026-12-04"));
    const older = entry("2026-12-03");
    const updated = await repo.recordCompletion(older);
    expect(updated).toMatchObject({ currentStreak: 1, bestStreak: 2, lastCompletedDateUtc: "2026-12-04" });
    expect(updated.completedByDateUtc[older.dateUtc]).toEqual(older);
    expect(applyDailyCompletion(updated, entry(older.dateUtc, "retry"))).toBe(updated);
    expect(reset.completedByDateUtc[first.dateUtc]).toEqual(first);
    expect(await createLocalDailyProgressRepository(storage).getProgress()).toEqual(updated);
  });

  it("recovers empty progress from corrupt storage and retains the last two Casual matches", async () => {
    const storage = createMemoryStore();
    storage.setItem(LOCAL_DAILY_PROGRESS_STORAGE_KEY, "{bad-json");
    const repo = createLocalDailyProgressRepository(storage);
    expect(await repo.getProgress()).toMatchObject({
      currentStreak: 0, bestStreak: 0, lastCompletedDateUtc: null,
      completedByDateUtc: {}, recentCasualPromptIds: [],
    });
    const ids = (match: string) => Array.from({ length: 7 }, (_, index) => `${match}-${index}`);
    await repo.recordCasualMatch(ids("first"));
    await repo.recordCasualMatch(ids("second"));
    await repo.recordCasualMatch(ids("third"));
    expect((await createLocalDailyProgressRepository(storage).getProgress()).recentCasualPromptIds)
      .toEqual([...ids("third"), ...ids("second")]);
  });

  it("keeps the newest 30 UTC dates", async () => {
    const repo = createLocalDailyProgressRepository(createMemoryStore());
    for (let day = 1; day <= 31; day += 1) {
      await repo.recordCompletion(entry(`2026-12-${String(day).padStart(2, "0")}`));
    }
    const progress = await repo.getProgress();
    expect(Object.keys(progress.completedByDateUtc)).toHaveLength(30);
    expect(progress.completedByDateUtc["2026-12-01"]).toBeUndefined();
    expect(progress.currentStreak).toBe(31);
  });

  it("replaces a provisional offline entry on server confirmation for the same matchId and reconciles streak once", async () => {
    const storage = createMemoryStore();
    const repo = createLocalDailyProgressRepository(storage);

    // Seed day 1 confirmed streak = 1
    await repo.recordCompletion(entry("2026-12-01", "match-d1"));

    // Day 2: offline zero-answer forfeit saved provisionally (streak stays 1)
    const provisionalForfeit: DailyEntry = {
      dateUtc: "2026-12-02",
      matchId: "match-d2",
      dailyNumber: getDailyNumber("2026-12-02"),
      totalScore: 0,
      baseScore: 0,
      mode: "daily",
      outcomes: Array<"miss">(7).fill("miss"),
      forfeitedWithoutAnswers: true,
      provisional: true,
      completedAtIso: "2026-12-02T12:00:00.000Z",
    };
    const afterProvisional = await repo.recordCompletion(provisionalForfeit);
    expect(afterProvisional.currentStreak).toBe(1);
    expect(afterProvisional.completedByDateUtc["2026-12-02"]?.provisional).toBe(true);

    // Different matchId must NOT replace the provisional entry
    const wrongMatchConfirm = await repo.recordCompletion(entry("2026-12-02", "other-match"));
    expect(wrongMatchConfirm.completedByDateUtc["2026-12-02"]?.provisional).toBe(true);
    expect(wrongMatchConfirm.currentStreak).toBe(1);

    // Server confirmation for the same matchId with real score replaces provisional entry AND advances streak ONCE to 2
    const confirmedD2: DailyEntry = {
      ...entry("2026-12-02", "match-d2"),
      totalScore: 75,
      baseScore: 75,
    };
    const afterConfirm = await repo.recordCompletion(confirmedD2);
    expect(afterConfirm.completedByDateUtc["2026-12-02"]).toMatchObject({
      matchId: "match-d2",
      totalScore: 75,
    });
    expect(afterConfirm.completedByDateUtc["2026-12-02"]?.provisional).toBeUndefined();
    expect(afterConfirm.currentStreak).toBe(2);
    expect(afterConfirm.bestStreak).toBe(2);

    // Repeating confirmation is idempotent (streak stays 2)
    const afterRepeat = await repo.recordCompletion(confirmedD2);
    expect(afterRepeat.currentStreak).toBe(2);

    // Day 3: provisional non-forfeit (score 50 -> streak becomes 3), then server confirms score 100 -> replaces score, streak stays 3 (no double increment!)
    const provisionalScore: DailyEntry = {
      ...entry("2026-12-03", "match-d3"),
      totalScore: 50,
      baseScore: 50,
      provisional: true,
    };
    const afterProvD3 = await repo.recordCompletion(provisionalScore);
    expect(afterProvD3.currentStreak).toBe(3);

    const confirmedD3: DailyEntry = {
      ...entry("2026-12-03", "match-d3"),
      totalScore: 100,
      baseScore: 100,
    };
    const afterConfirmD3 = await repo.recordCompletion(confirmedD3);
    expect(afterConfirmD3.completedByDateUtc["2026-12-03"]?.totalScore).toBe(100);
    expect(afterConfirmD3.completedByDateUtc["2026-12-03"]?.provisional).toBeUndefined();
    expect(afterConfirmD3.currentStreak).toBe(3);
    expect(afterConfirmD3.bestStreak).toBe(3);
  });
});

describe("PB05 device ID and wallet", () => {
  it("prefers pending writes and removals after localStorage failures", () => {
    const store = createSafeLocalStorage();
    const key = "fk-test-quota";
    store.setItem(key, "durable");
    const setItem = Storage.prototype.setItem;
    const write = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, name, value) {
      if (name === key) throw new DOMException("Quota exceeded", "QuotaExceededError");
      setItem.call(this, name, value);
    });
    try {
      store.setItem(key, "fallback");
      expect(localStorage.getItem(key)).toBe("durable");
      expect(createSafeLocalStorage().getItem(key)).toBe("fallback");
    } finally {
      write.mockRestore();
    }
    store.setItem(key, "recovered");
    localStorage.setItem(key, "durable again");
    expect(store.getItem(key)).toBe("durable again");

    const removeItem = Storage.prototype.removeItem;
    const remove = vi.spyOn(Storage.prototype, "removeItem").mockImplementation(function (this: Storage, name) {
      if (name === key) throw new DOMException("Unavailable", "SecurityError");
      removeItem.call(this, name);
    });
    try {
      store.removeItem(key);
      expect(store.getItem(key)).toBeNull();
    } finally {
      remove.mockRestore();
    }
    store.removeItem(key);
    localStorage.setItem(key, "external write");
    expect(store.getItem(key)).toBe("external write");
    store.removeItem(key);
  });
  it("generates one persistent, randomly assigned device ID per storage", () => {
    const first = createMemoryStore();
    const id = getDeviceId(first);
    expect(id).toMatch(/^[0-9a-f-]{36}$/i);
    expect(first.getItem(DEVICE_ID_STORAGE_KEY)).toBe(id);
    expect(getDeviceId(first)).toBe(id);
    expect(getDeviceId(createMemoryStore())).not.toBe(id);
  });

  it("credits once per match across concurrent credits, equips, and repository recreation", async () => {
    const storage = createMemoryStore();
    const repo = createLocalSkinInventoryRepository(storage);
    expect((await repo.getInventory()).krillCoins).toBe(300);
    await Promise.all([
      repo.creditKrillCoins("m1", 44),
      repo.equipSkin(null),
      createLocalSkinInventoryRepository(storage).creditKrillCoins("m2", 6),
      repo.creditKrillCoins("m1", 44),
    ]);
    const restored = createLocalSkinInventoryRepository(storage);
    expect(await restored.creditKrillCoins("m1", 99)).toMatchObject({
      krillCoins: 350, creditedMatchIds: ["m1", "m2"], equippedSkinId: null,
    });
    await expect(restored.creditKrillCoins("negative", -1)).rejects.toThrow();
    await expect(restored.creditKrillCoins("fraction", 0.5)).rejects.toThrow();
    expect((await restored.getInventory()).krillCoins).toBe(350);
  });

  it("retains legacy balances and old credit IDs", async () => {
    const storage = createMemoryStore();
    storage.setItem(LOCAL_SKIN_INVENTORY_STORAGE_KEY, JSON.stringify({ krillCoins: 123 }));
    const repo = createLocalSkinInventoryRepository(storage);
    expect(await repo.creditKrillCoins("old", 1)).toMatchObject({ krillCoins: 124 });
    for (let i = 0; i < 101; i += 1) {
      await repo.creditKrillCoins(`new-${i}`, 1);
    }
    expect(await repo.creditKrillCoins("old", 500)).toMatchObject({ krillCoins: 225 });
  });
});

import { NextRequest } from "next/server";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { MATCH_CONFIG } from "@/contracts/game";
import { POST as createMatch } from "@/app/api/matches/route";
import { GET as getDailyStatus } from "@/app/api/matches/daily-status/route";
import { POST as completeMatch } from "@/app/api/matches/[matchId]/complete/route";
import {
  createLocalServerStore,
  createServerTriviaService,
  getServerTriviaService,
  loadCuratedDataset,
  setServerTriviaServiceForTesting,
} from "@/server/trivia";
import {
  DailyAlreadyPlayedError,
  DailyDateRolledError,
  DailyInProgressError,
  createApiRepositories,
} from "@/repositories/api";
import { getDeviceId } from "@/repositories/local/deviceId";

const CLIENT = "14f8422c-53e9-4734-9b39-033bd511f232";
const OTHER_CLIENT = "fd08f555-0c6d-42cc-9e2c-06a771647cbb";
const TODAY = "2026-12-01";
const TOMORROW = "2026-12-02";
const BEFORE_MIDNIGHT = new Date(`${TODAY}T23:59:59.999Z`);

function fixturePool(size: number) {
  const template = loadCuratedDataset().prompts[0]!;
  return {
    prompts: Array.from({ length: size }, (_, i) => ({
      ...template,
      id: `SYNTHETIC_FIXTURE_PB05_${i}`,
      promptText: `Synthetic fixture ${i}`,
      packId: i < 3 ? "festive" : "core",
      festivePool: i < 3,
      scheduledDate: null,
      modePools: ["daily", "casual"] as const,
    })),
    entities: [],
    isSyntheticFallback: true,
  };
}

function casualRotationPool(casualSize: number) {
  const template = loadCuratedDataset().prompts[0]!;
  const dailyPrompts = Array.from({ length: MATCH_CONFIG.promptsPerMatch }, (_, i) => ({
    ...template,
    id: `SYNTHETIC_FIXTURE_PB05_DAILY_${i}`,
    promptText: `Synthetic daily fixture ${i}`,
    packId: "core",
    festivePool: false,
    scheduledDate: null,
    modePools: ["daily"] as readonly ("daily" | "casual" | "ranked")[],
  }));
  const casualPrompts = Array.from({ length: casualSize }, (_, i) => ({
    ...template,
    id: `SYNTHETIC_FIXTURE_PB05_${i}`,
    promptText: `Synthetic fixture ${i}`,
    packId: i < 3 ? "festive" : "core",
    festivePool: i < 3,
    scheduledDate: null,
    modePools: ["casual"] as readonly ("daily" | "casual" | "ranked")[],
  }));
  return {
    prompts: [...dailyPrompts, ...casualPrompts],
    entities: [],
    isSyntheticFallback: true,
  };
}

function createCasualRotationService(casualSize = 21) {
  return createServerTriviaService({
    dataset: casualRotationPool(casualSize),
    store: createLocalServerStore({ persistFilePath: null }),
    now: BEFORE_MIDNIGHT,
    rng: () => 0.5,
  });
}

function createService(size = 21) {
  return createServerTriviaService({
    dataset: fixturePool(size),
    store: createLocalServerStore({ persistFilePath: null }),
    now: BEFORE_MIDNIGHT,
    rng: () => 0.5,
  });
}

function postMatch(body: Record<string, unknown>) {
  return createMatch(new NextRequest("http://localhost/api/matches", {
    method: "POST",
    body: JSON.stringify(body),
  }));
}

afterEach(() => setServerTriviaServiceForTesting(undefined));

describe("PB05 Daily Challenge", () => {
  it("locks on start, keeps status read-only, and returns the completed summary", async () => {
    let now = BEFORE_MIDNIGHT.getTime();
    const service = createServerTriviaService({ dataset: fixturePool(21), now: () => now });
    setServerTriviaServiceForTesting(service);
    const statusRequest = new NextRequest(`http://localhost/api/matches/daily-status?clientId=${CLIENT}`);
    const before = await getDailyStatus(statusRequest);
    expect(before.headers.get("Cache-Control")).toBe("no-store");
    expect(await before.json()).toMatchObject({
      serverDailyDateUtc: TODAY, dailyNumber: 1,
      nextResetAtUtcIso: `${TOMORROW}T00:00:00.000Z`, attempt: null,
    });

    const payload = { mode: "daily", clientId: CLIENT, clientDailyDateUtc: TODAY };
    const [start, duplicate] = await Promise.all([postMatch(payload), postMatch(payload)]);
    const created = start.status === 201 ? start : duplicate;
    const rejected = start.status === 409 ? start : duplicate;
    expect([start.status, duplicate.status].sort()).toEqual([201, 409]);
    const { matchId, prompts } = await created.json();
    expect(await rejected.json()).toMatchObject({
      error: { code: "DAILY_IN_PROGRESS", details: { matchId, existingMatchId: matchId } },
    });
    expect(await (await getDailyStatus(statusRequest)).json()).toMatchObject({
      attempt: { matchId, summary: null },
    });

    const other = await postMatch({ ...payload, clientId: OTHER_CLIENT });
    expect(other.status).toBe(201);
    expect((await other.json()).prompts).toEqual(prompts);

    const answer = fixturePool(21).prompts.find((p) => p.id === prompts[0].id)!.answers[0]!;
    now += MATCH_CONFIG.previewDurationMs;
    const result = service.evaluateAnswer(matchId, { promptId: prompts[0].id, rawInput: answer.canonicalName }, CLIENT);
    const done = await completeMatch(new NextRequest("http://localhost/api/matches/complete", {
      method: "POST", body: JSON.stringify({ forfeit: true }), headers: { "x-fk-client-id": CLIENT },
    }), { params: Promise.resolve({ matchId }) });
    expect(done.status).toBe(200);
    const { summary, rareExamples } = await done.json();
    expect(summary.totalPrompts).toBe(7);
    expect(summary.results).toHaveLength(7);
    expect(summary.results[0]).toEqual(result);
    expect(summary.baseScore).toBe(result.basePoints);
    expect(summary.krillCoinsEarned).toBeGreaterThan(0);
    for (const shot of summary.results.slice(1)) {
      expect(shot).toMatchObject({ outcome: "miss", totalPoints: 0, timedOut: true });
    }
    expect(summary.dailyDateUtc).toBe(TODAY);
    expect(rareExamples).toEqual({});
    now = BEFORE_MIDNIGHT.getTime();
    expect(await (await getDailyStatus(statusRequest)).json()).toMatchObject({
      attempt: { matchId, summary },
    });
    expect(await (await postMatch(payload)).json()).toMatchObject({
      error: { code: "DAILY_ALREADY_PLAYED", details: { existingMatchId: matchId, summary } },
    });
  });

  it("rejects a stale date at UTC midnight and opens the new Daily", async () => {
    let now = BEFORE_MIDNIGHT.getTime();
    const service = createServerTriviaService({
      dataset: fixturePool(21), now: () => now,
    });
    setServerTriviaServiceForTesting(service);
    const payload = { mode: "daily", clientId: CLIENT, clientDailyDateUtc: TODAY };
    expect((await postMatch(payload)).status).toBe(201);
    now += 1;
    const stale = await postMatch(payload);
    expect(stale.status).toBe(409);
    expect(await stale.json()).toMatchObject({
      error: { code: "DAILY_DATE_ROLLED", details: { serverDailyDateUtc: TOMORROW } },
    });
    expect((await postMatch({ ...payload, dailyDateUtc: TODAY, clientDailyDateUtc: undefined })).status).toBe(409);
    const next = await postMatch({ ...payload, clientDailyDateUtc: TOMORROW });
    expect(next.status).toBe(201);
    expect(await next.json()).toMatchObject({
      dailyDateUtc: TOMORROW, dailyNumber: 2, nextResetAtUtcIso: "2026-12-03T00:00:00.000Z",
    });
  });

  it("requires a device ID for Daily and validates a supplied device ID", async () => {
    setServerTriviaServiceForTesting(createService());
    for (const clientId of [undefined, "", " "]) {
      const missing = await postMatch({ mode: "daily", clientId });
      expect(missing.status).toBe(400);
      expect(await missing.json()).toMatchObject({ error: { code: "CLIENT_ID_REQUIRED" } });
    }
    const invalid = await postMatch({ mode: "daily", clientId: "invalid" });
    expect(invalid.status).toBe(400);
    expect(await invalid.json()).toMatchObject({ error: { code: "INVALID_CLIENT_ID" } });
  });

  it("replaces outdated HMR singletons and serves Daily status", async () => {
    const service = createService();
    setServerTriviaServiceForTesting(service);
    const globals = globalThis as typeof globalThis & { __fkServerTriviaService: object };
    const current = globals.__fkServerTriviaService;
    expect(getServerTriviaService()).toBe(service);
    const stale = { ...service, __serviceVersion: 1 };
    globals.__fkServerTriviaService = stale;
    const refreshed = getServerTriviaService();
    expect(refreshed).not.toBe(stale);
    globals.__fkServerTriviaService = { ...current, getDailyStatus: undefined };
    const response = getDailyStatus(new NextRequest("http://localhost/api/matches/daily-status"));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ attempt: null });
    expect(getServerTriviaService()).not.toBe(refreshed);
  });

  it("blocks early finish and locks an immediate forfeit without awarding coins", async () => {
    setServerTriviaServiceForTesting(createService());
    const payload = { mode: "daily", clientId: CLIENT };
    const { matchId } = await (await postMatch(payload)).json();
    const finish = (forfeit: boolean) => completeMatch(new NextRequest(
      `http://localhost/api/matches/${matchId}/complete`,
      { method: "POST", body: JSON.stringify({ forfeit }), headers: { "x-fk-client-id": CLIENT } }
    ), { params: Promise.resolve({ matchId }) });
    const incomplete = await finish(false);
    expect(incomplete.status).toBe(409);
    expect(await incomplete.json()).toMatchObject({ error: { code: "MATCH_INCOMPLETE" } });
    const forfeited = await finish(true);
    expect(forfeited.status).toBe(200);
    const { summary } = await forfeited.json();
    expect(summary).toMatchObject({ baseScore: 0, krillCoinsEarned: 0, forfeitedWithoutAnswers: true });
    expect(summary.results.map(({ outcome }: { outcome: string }) => outcome)).toEqual(Array(7).fill("miss"));
    expect((await postMatch(payload)).status).toBe(409);
    expect(await (await finish(true)).json()).toMatchObject({ summary });
  });

  it("retains the lock after reopening the JSON-backed store", () => {
    const directory = mkdtempSync(join(tmpdir(), "fk-pb05-"));
    try {
      const options = { persistFilePath: join(directory, "state.json") };
      const makeService = () => createServerTriviaService({
        dataset: fixturePool(21), now: BEFORE_MIDNIGHT, store: createLocalServerStore(options),
      });
      const matchId = makeService().createMatch({ mode: "daily", clientId: CLIENT }).matchId;
      const restored = makeService();
      expect(restored.getDailyStatus(CLIENT).attempt).toMatchObject({ matchId, summary: null });
      expect(() => restored.createMatch({ mode: "daily", clientId: CLIENT })).toThrow(
        expect.objectContaining({ code: "DAILY_IN_PROGRESS" })
      );
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("uses GET for status and surfaces typed conflicts to API consumers", async () => {
    setServerTriviaServiceForTesting(createService());
    const { triviaRepo, matchRepo } = createApiRepositories({
      baseUrl: "http://localhost",
      fetchImpl: async (input, init) => {
        const request = new NextRequest(String(input), {
          method: init?.method, body: init?.body, headers: init?.headers,
        });
        if (request.method === "GET" && request.nextUrl.pathname === "/api/matches/daily-status") {
          return getDailyStatus(request);
        }
        if (request.method === "POST" && request.nextUrl.pathname === "/api/matches") {
          return createMatch(request);
        }
        return new Response(null, { status: 404 });
      },
    });
    const input = { mode: "daily", theme: "matchday", equippedSkinId: null, clientId: CLIENT } as const;
    await expect(triviaRepo.getDailyStatus(CLIENT)).resolves.toMatchObject({ attempt: null });
    await expect(matchRepo.createMatch({ ...input, clientDailyDateUtc: TOMORROW })).rejects.toBeInstanceOf(DailyDateRolledError);
    const match = await matchRepo.createMatch({ ...input, clientDailyDateUtc: TODAY });
    expect(match.dailyNumber).toBe(1);
    await expect(matchRepo.createMatch(input)).rejects.toBeInstanceOf(DailyInProgressError);
    await expect(matchRepo.createMatch(input)).rejects.toMatchObject({
      status: 409, code: "DAILY_IN_PROGRESS", details: { matchId: match.matchId },
    });
    // Complete the attempt -> subsequent create returns DAILY_ALREADY_PLAYED with summary
    const service = getServerTriviaService();
    const { summary } = service.completeMatch(match.matchId, { forfeit: true }, CLIENT);
    await expect(matchRepo.createMatch(input)).rejects.toBeInstanceOf(DailyAlreadyPlayedError);
    await expect(matchRepo.createMatch(input)).rejects.toMatchObject({
      status: 409, code: "DAILY_ALREADY_PLAYED", details: { existingMatchId: match.matchId, summary },
    });

    const deviceId = getDeviceId();
    expect(deviceId).toBeTruthy();
    const deviceMatch = await triviaRepo.createMatch({ ...input, clientId: undefined });
    expect((await triviaRepo.getDailyStatus()).attempt?.matchId).toBe(deviceMatch.matchId);
  });
});

describe("PB05 Casual rotation", () => {
  it("avoids the last two created matches even when they are never completed", () => {
    const service = createCasualRotationService(21);
    const play = () => service.createMatch({ mode: "casual", clientId: CLIENT });
    const first = play();
    const second = play();
    const third = play();
    const ids = [first, second, third].flatMap((match) => match.prompts.map(({ id }) => id));
    expect(new Set(ids).size).toBe(21);
  });

  it("honors client history before festive priority", async () => {
    const service = createCasualRotationService(21);
    setServerTriviaServiceForTesting(service);
    const recentPromptIds = casualRotationPool(21).prompts
      .filter((p) => p.modePools.includes("casual"))
      .slice(0, 14)
      .map(({ id }) => id);
    const result = await postMatch({ mode: "casual", theme: "christmas", recentPromptIds });
    expect(result.status).toBe(201);
    const { prompts } = await result.json();
    expect(prompts).toHaveLength(7);
    expect(prompts.every(({ id }: { id: string }) => !recentPromptIds.includes(id))).toBe(true);
    expect(service.createMatch({ mode: "casual", theme: "christmas" }).prompts.filter(
      (prompt) => prompt.packId === "festive"
    )).toHaveLength(3);
  });

  it.each([7, 10, 14])("uses fresh prompts first and fills a unique pack from a pool of %s", (size) => {
    const service = createCasualRotationService(size);
    const first = service.createMatch({ mode: "casual", clientId: CLIENT });
    const second = service.createMatch({ mode: "casual", clientId: CLIENT });
    const third = service.createMatch({ mode: "casual", clientId: CLIENT });
    const secondIds = second.prompts.map(({ id }) => id);
    expect(new Set(secondIds).size).toBe(7);
    expect(secondIds.filter((id) => !first.prompts.some((p) => p.id === id))).toHaveLength(size - 7);
    expect(third.prompts.filter(({ id }) => !secondIds.includes(id))).toHaveLength(size - 7);
  });
});

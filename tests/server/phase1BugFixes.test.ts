import { NextRequest } from "next/server";
import { mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { GOAL_TIER_BASE_POINTS, MATCH_CONFIG, type GoalTier } from "@/contracts/game";
import { normalizeFootballText } from "@/engine/match/normalize";
import { POST as advanceMatchRoute } from "@/app/api/matches/[matchId]/advance/route";
import { POST as answerMatchRoute } from "@/app/api/matches/[matchId]/answer/route";
import { POST as completeMatchRoute } from "@/app/api/matches/[matchId]/complete/route";
import { POST as hintMatchRoute } from "@/app/api/matches/[matchId]/hint/route";
import { POST as createMatchRoute } from "@/app/api/matches/route";
import { POST as createReportRoute } from "@/app/api/reports/route";
import { createApiRepositories } from "@/repositories/api";
import {
  loadCuratedDataset,
  type CuratedEntityRecord,
  type CuratedPromptRecord,
  type LoadedTriviaDataset,
} from "@/server/trivia/datasetLoader";
import { handleRouteError } from "@/server/trivia/http";
import {
  TriviaServiceError,
  createLocalServerStore,
  createServerTriviaService,
  setServerTriviaServiceForTesting,
  type StoredServerMatch,
} from "@/server/trivia/serverTriviaService";

const DEVICE_A = "14f8422c-53e9-4734-9b39-033bd511f232";
const DEVICE_B = "fd08f555-0c6d-42cc-9e2c-06a771647cbb";
const BASE_TIME = Date.parse("2026-12-10T12:00:00.000Z");

function buildDataset(count = 20): LoadedTriviaDataset {
  const prompts: CuratedPromptRecord[] = [];
  const entities: CuratedEntityRecord[] = [];
  const tiers: GoalTier[] = [
    "tap_in",
    "inside_box",
    "outside_box",
    "screamer",
    "half_field",
  ];

  for (let i = 1; i <= count; i += 1) {
    const promptId = `p1-fix-prompt-${String(i).padStart(2, "0")}`;
    const answers = tiers.map((tier, tierIdx) => {
      const canonicalName = `Player ${i} ${tier.replace("_", " ")}`;
      const normalizedCanonical = normalizeFootballText(canonicalName);
      entities.push({
        id: `ent-${i}-${tierIdx}`,
        canonicalName,
        normalizedCanonical,
        aliases: [`p${i}t${tierIdx}`],
        subtitle: "Europe · Forward",
        category: "player",
      });
      return {
        id: `${promptId}-ans-${tierIdx}`,
        promptId,
        canonicalName,
        normalizedCanonical,
        aliases: [`p${i}t${tierIdx}`],
        rarityTier: tier,
        basePoints: GOAL_TIER_BASE_POINTS[tier],
        pickCount: [500, 200, 100, 40, 2][tierIdx]!,
        hintCountry: "England",
        hintEra: "2010s",
      };
    });

    prompts.push({
      id: promptId,
      promptText: `SYNTHETIC_FIXTURE Prompt #${i}`,
      questionText: `SYNTHETIC_FIXTURE Prompt #${i}`,
      cutoffNote: "Up to 2025/26",
      eraConstraint: "Up to 2025/26",
      category: "player",
      answerEntityType: "player",
      modePools: ["daily", "casual", "ranked"],
      scheduledDate: null,
      sourceNote: "SYNTHETIC_FIXTURE",
      verifiedAt: "2026-12-10",
      packId: "curated-core",
      packLabel: "Curated Core",
      hintMetadataAvailable: true,
      answers,
    });
  }

  return { prompts, entities, isSyntheticFallback: false };
}

afterEach(() => {
  setServerTriviaServiceForTesting(undefined);
});

describe("Phase 1 bug fixes — server & persistence", () => {
  it("P1-1: excludes today's Daily prompts from Casual/Ranked and strips them from rareExamples and hints until 00:00 UTC", () => {
    const dataset = loadCuratedDataset({ bypassCache: true });
    let nowMs = BASE_TIME;
    const service = createServerTriviaService({
      dataset,
      store: createLocalServerStore({ persistFilePath: null }),
      now: () => nowMs,
    });

    const todayDailyIds = new Set(service.getDailyPack("2026-12-10").map((p) => p.id));
    expect(todayDailyIds.size).toBe(7);

    // 1. Casual and Ranked matches must NEVER include today's Daily prompt IDs
    for (const mode of ["casual", "ranked"] as const) {
      for (let i = 0; i < 10; i += 1) {
        const match = service.createMatch({ mode, clientId: DEVICE_A });
        expect(match.prompts).toHaveLength(7);
        for (const prompt of match.prompts) {
          expect(todayDailyIds.has(prompt.id)).toBe(false);
        }
      }
    }

    // 2. Second guard: getPostMatchRareExamples strips today's Daily IDs until 00:00 UTC
    const allIds = [...todayDailyIds];
    const rareDuringToday = service.getPostMatchRareExamples("casual", allIds);
    expect(rareDuringToday).toEqual({});

    // After 00:00 UTC rollover, yesterday's Daily prompts that are NOT in tomorrow's Daily are allowed
    nowMs = Date.parse("2026-12-11T00:00:00.000Z");
    const tomorrowDailyIds = new Set(service.getDailyPack("2026-12-11").map((p) => p.id));
    const yesterdayOnlyIds = allIds.filter((id) => !tomorrowDailyIds.has(id));
    expect(yesterdayOnlyIds.length).toBeGreaterThan(0);
    const rareAfterMidnight = service.getPostMatchRareExamples("casual", yesterdayOnlyIds);
    expect(Object.keys(rareAfterMidnight)).toHaveLength(yesterdayOnlyIds.length);

    // 3. Second guard: requestHint refuses to leak country/era if a prompt in a Casual match
    //    becomes part of today's Daily after crossing 00:00 UTC (without consuming hintUsed)
    let crossClock = Date.parse("2026-12-10T23:59:50.000Z");
    const crossStore = createLocalServerStore({ persistFilePath: null });
    const crossService = createServerTriviaService({
      dataset: buildDataset(20),
      store: crossStore,
      now: () => crossClock,
      rng: () => 0.1,
    });
    const nextDayIds = new Set(crossService.getDailyPack("2026-12-11").map((p) => p.id));
    // Start a Casual match on 2026-12-10 whose prompt 0 is in 2026-12-11's Daily pack
    const casualMatch = crossService.createMatch({
      mode: "casual",
      equippedSkinId: "fixture-skin-team-entity",
      clientId: DEVICE_A,
    });
    // Force prompt 0 to be one of tomorrow's Daily IDs in store to guarantee coverage of midnight rollover guard
    const stored = crossStore.getMatch(casualMatch.matchId)!;
    const tomorrowPromptId = [...nextDayIds][0]!;
    crossStore.saveMatch({
      ...stored,
      promptIds: [tomorrowPromptId, ...stored.promptIds.slice(1)],
    });
    // Advance past midnight into the answering window
    crossClock = Date.parse("2026-12-11T00:00:01.000Z");
    const blockedHint = crossService.requestHint(casualMatch.matchId, tomorrowPromptId, DEVICE_A);
    expect(blockedHint).toBeNull();
    // Hint charge must NOT have been consumed by the blocked call
    expect(crossStore.getMatch(casualMatch.matchId)?.hintUsed).toBe(false);
    // Keep reference used
    expect(casualMatch.matchId).toBeTruthy();
  });

  it("P1-2: makes evaluateAnswer and advancePrompt idempotent on retry and auto-records expired timeouts on advance/complete", () => {
    const dataset = buildDataset(20);
    let nowMs = BASE_TIME;
    const service = createServerTriviaService({
      dataset,
      store: createLocalServerStore({ persistFilePath: null }),
      now: () => nowMs,
      rng: () => 0.3,
    });

    const match = service.createMatch({ mode: "daily", clientId: DEVICE_A });
    const p0 = dataset.prompts.find((p) => p.id === match.prompts[0]!.id)!;

    // Move into answering window
    nowMs = Date.parse(match.previewEndsAtIso);
    const firstEval = service.evaluateAnswer(
      match.matchId,
      { promptId: p0.id, rawInput: p0.answers[0]!.canonicalName },
      DEVICE_A
    );
    // Retry the exact accepted answer -> must return stored result (idempotent), NOT throw 409
    const retriedEval = service.evaluateAnswer(
      match.matchId,
      { promptId: p0.id, rawInput: p0.answers[0]!.canonicalName },
      DEVICE_A
    );
    expect(retriedEval).toEqual(firstEval);

    // Advance from prompt 0 -> prompt 1
    const firstAdvance = service.advancePrompt(match.matchId, DEVICE_A);
    expect(firstAdvance.currentPromptIndex).toBe(1);
    // Retry advance for prompt 0 -> must return stored timing for prompt 1, NOT throw 409 PROMPT_NOT_ANSWERED
    const retriedAdvance = service.advancePrompt(match.matchId, DEVICE_A);
    expect(retriedAdvance).toEqual(firstAdvance);

    // Let prompt 1 expire past answerDeadline + tolerance WITHOUT sending POST /answer
    nowMs = Date.parse(firstAdvance.answerDeadlineIso) + MATCH_CONFIG.serverLatencyToleranceMs + 1;
    // advancePrompt auto-records the timeout miss for prompt 1 and advances to prompt 2!
    const afterAutoTimeout = service.advancePrompt(match.matchId, DEVICE_A);
    expect(afterAutoTimeout.currentPromptIndex).toBe(2);
    const stateAfterP1 = service.getMatchPublicState(match.matchId, DEVICE_A)!;
    expect(stateAfterP1.results).toHaveLength(2);
    expect(stateAfterP1.results[1]).toMatchObject({
      promptId: match.prompts[1]!.id,
      outcome: "miss",
      timedOut: true,
      totalPoints: 0,
    });

    // Advance through prompts 2..6 by letting each expire and calling advancePrompt
    let lastTiming = afterAutoTimeout;
    for (let idx = 2; idx < 6; idx += 1) {
      nowMs = Date.parse(lastTiming.answerDeadlineIso) + MATCH_CONFIG.serverLatencyToleranceMs + 1;
      lastTiming = service.advancePrompt(match.matchId, DEVICE_A);
      expect(lastTiming.currentPromptIndex).toBe(idx + 1);
    }

    // Now on prompt 7 (index 6): let deadline expire WITHOUT sending POST /answer, then call completeMatch (not forfeit!)
    nowMs = Date.parse(lastTiming.answerDeadlineIso) + MATCH_CONFIG.serverLatencyToleranceMs + 1;
    const completed = service.completeMatch(match.matchId, { forfeit: false }, DEVICE_A);
    expect(completed.summary.results).toHaveLength(7);
    expect(completed.summary.results[6]).toMatchObject({
      promptId: match.prompts[6]!.id,
      outcome: "miss",
      timedOut: true,
      totalPoints: 0,
    });
  });

  it("P2: timeout POST accepts client's validated miss animationId and ignores non-miss animationIds", async () => {
    const dataset = buildDataset(20);
    let nowMs = BASE_TIME;
    const service = createServerTriviaService({
      dataset,
      store: createLocalServerStore({ persistFilePath: null }),
      now: () => nowMs,
      rng: () => 0.0, // default rng picks variant 1 (miss_fingertip_save)
    });
    setServerTriviaServiceForTesting(service);

    const match = service.createMatch({ mode: "casual", clientId: DEVICE_A });
    nowMs = Date.parse(match.previewEndsAtIso);

    const res = await answerMatchRoute(
      new NextRequest(`http://localhost/api/matches/${match.matchId}/answer`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-fk-client-id": DEVICE_A },
        body: JSON.stringify({
          promptId: match.prompts[0]!.id,
          rawInput: "",
          timedOut: true,
          animationId: "miss_hit_the_woodwork",
        }),
      }),
      { params: Promise.resolve({ matchId: match.matchId }) }
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({
      outcome: "miss",
      timedOut: true,
      basePoints: 0,
      totalPoints: 0,
      animationId: "miss_hit_the_woodwork",
    });

    // Advance and try smuggling a goal clip on timeout -> server ignores goal clip and picks a valid miss clip
    const adv = service.advancePrompt(match.matchId, DEVICE_A);
    nowMs = Date.parse(adv.previewEndsAtIso);
    const res2 = await answerMatchRoute(
      new NextRequest(`http://localhost/api/matches/${match.matchId}/answer`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-fk-client-id": DEVICE_A },
        body: JSON.stringify({
          promptId: match.prompts[1]!.id,
          rawInput: "",
          timedOut: true,
          animationId: "half_field_center_circle_lob",
        }),
      }),
      { params: Promise.resolve({ matchId: match.matchId }) }
    );
    expect(res2.status).toBe(200);
    const body2 = await res2.json();
    expect(body2.outcome).toBe("miss");
    expect(body2.totalPoints).toBe(0);
    expect(body2.animationId).toMatch(/^miss_/);
  });

  it("P2: rejects Casual hint during preview, after answer, and after deadline without consuming hint charge", () => {
    const dataset = buildDataset(20);
    let nowMs = BASE_TIME;
    const store = createLocalServerStore({ persistFilePath: null });
    const service = createServerTriviaService({
      dataset,
      store,
      now: () => nowMs,
    });

    const match = service.createMatch({
      mode: "casual",
      equippedSkinId: "fixture-skin-team-entity",
      clientId: DEVICE_A,
    });
    const p0Id = match.prompts[0]!.id;

    // 1. During preview -> 409 PREVIEW_ACTIVE, hintUsed stays false
    expect(() => service.requestHint(match.matchId, p0Id, DEVICE_A)).toThrow(
      expect.objectContaining({ statusCode: 409, code: "PREVIEW_ACTIVE" })
    );
    expect(store.getMatch(match.matchId)?.hintUsed).toBe(false);

    // 2. After answering window expires -> 409 ANSWER_WINDOW_EXPIRED, hintUsed stays false
    nowMs = Date.parse(match.answerDeadlineIso) + MATCH_CONFIG.serverLatencyToleranceMs + 1;
    expect(() => service.requestHint(match.matchId, p0Id, DEVICE_A)).toThrow(
      expect.objectContaining({ statusCode: 409, code: "ANSWER_WINDOW_EXPIRED" })
    );
    expect(store.getMatch(match.matchId)?.hintUsed).toBe(false);

    // 3. Advance to prompt 1 (auto-records prompt 0 timeout), enter answering window, answer prompt 1, then request hint -> 409 PROMPT_ALREADY_ANSWERED
    const adv = service.advancePrompt(match.matchId, DEVICE_A);
    const p1Id = match.prompts[1]!.id;
    nowMs = Date.parse(adv.previewEndsAtIso);
    service.evaluateAnswer(match.matchId, { promptId: p1Id, rawInput: "wrong" }, DEVICE_A);
    expect(() => service.requestHint(match.matchId, p1Id, DEVICE_A)).toThrow(
      expect.objectContaining({ statusCode: 409, code: "PROMPT_ALREADY_ANSWERED" })
    );
    expect(store.getMatch(match.matchId)?.hintUsed).toBe(false);

    // 4. Advance to prompt 2, enter answering window -> hint SUCCEEDS and consumes charge
    const adv2 = service.advancePrompt(match.matchId, DEVICE_A);
    const p2Id = match.prompts[2]!.id;
    nowMs = Date.parse(adv2.previewEndsAtIso);
    expect(service.requestHint(match.matchId, p2Id, DEVICE_A)).toEqual({
      kind: "country",
      value: "England",
    });
    expect(store.getMatch(match.matchId)?.hintUsed).toBe(true);
  });

  it("P2: requires device ownership check on POST /api/reports and apiTriviaRepository sends credential", async () => {
    const dataset = buildDataset(20);
    const service = createServerTriviaService({
      dataset,
      store: createLocalServerStore({ persistFilePath: null }),
      now: () => BASE_TIME,
    });
    setServerTriviaServiceForTesting(service);

    const match = service.createMatch({ mode: "daily", clientId: DEVICE_A });
    const promptId = match.prompts[0]!.id;

    // Missing credential -> 403 FORBIDDEN
    const noAuth = await createReportRoute(
      new NextRequest("http://localhost/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matchId: match.matchId, promptId, answer: "Zidane", note: "" }),
      })
    );
    expect(noAuth.status).toBe(403);

    // Wrong device credential -> 403 FORBIDDEN
    const wrongAuth = await createReportRoute(
      new NextRequest("http://localhost/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-fk-client-id": DEVICE_B },
        body: JSON.stringify({ matchId: match.matchId, promptId, answer: "Zidane", note: "" }),
      })
    );
    expect(wrongAuth.status).toBe(403);

    // Owner via createApiRepositories -> sends x-fk-client-id and succeeds (201)
    const { triviaRepo, matchRepo } = createApiRepositories({
      fetchImpl: async (input, init) => {
        const url = String(input).startsWith("http") ? String(input) : `http://localhost${String(input)}`;
        const req = new NextRequest(url, { method: init?.method, headers: init?.headers, body: init?.body });
        if (req.nextUrl.pathname === "/api/matches" && req.method === "POST") return createMatchRoute(req);
        if (req.nextUrl.pathname === "/api/reports" && req.method === "POST") return createReportRoute(req);
        return new Response(null, { status: 404 });
      },
    });
    const owned = await matchRepo.createMatch({
      mode: "daily",
      theme: "matchday",
      equippedSkinId: null,
      clientId: DEVICE_B,
    });
    await expect(
      triviaRepo.reportMissingAnswer({
        matchId: owned.matchId,
        promptId: owned.prompts[0]!.id,
        answer: "Zidane",
        note: "Valid goal",
      })
    ).resolves.toBeUndefined();
  });

  it("P2: prunes completed history before live matches and expires abandoned live matches by inactivity", () => {
    const store = createLocalServerStore({
      persistFilePath: null,
      maxStoredMatches: 3,
      abandonedMatchInactivityMs: 60_000,
    } as Parameters<typeof createLocalServerStore>[0]);

    const makeMatch = (
      id: string,
      startedAtMs: number,
      completedAtMs: number | null
    ): StoredServerMatch => ({
      matchId: id,
      clientId: null,
      mode: "casual",
      theme: "matchday",
      equippedSkinId: null,
      skinBonusActive: true,
      promptIds: ["p1"],
      currentPromptIndex: 0,
      promptStartedAtMs: startedAtMs,
      previewEndsAtMs: startedAtMs + 3000,
      answerDeadlineMs: startedAtMs + 28000,
      answerDurationMs: 25000,
      hintUsed: false,
      rarityUpgradeUsed: false,
      animationSelector: { lastVariant: null, lastAnimationByOutcome: {} },
      results: [],
      baseScore: 0,
      skinBonusScore: 0,
      totalScore: 0,
      dailyDateUtc: null,
      startedAtIso: new Date(startedAtMs).toISOString(),
      completedAtIso: completedAtMs !== null ? new Date(completedAtMs).toISOString() : null,
      summary: null,
    });

    // Save a live match at T+0, then 3 completed matches at T+1000, T+2000, T+3000 (total 4 > cap 3)
    store.saveMatch(makeMatch("live-1", BASE_TIME, null));
    store.saveMatch(makeMatch("done-1", BASE_TIME + 1000, BASE_TIME + 1500));
    store.saveMatch(makeMatch("done-2", BASE_TIME + 2000, BASE_TIME + 2500));
    store.saveMatch(makeMatch("done-3", BASE_TIME + 3000, BASE_TIME + 3500));

    // Completed history ("done-1") must be pruned BEFORE live match ("live-1")!
    expect(store.getMatch("live-1")).not.toBeNull();
    expect(store.getMatch("done-1")).toBeNull();

    // Advance time past inactivity policy (> 60_000 ms after live-1's deadline) and save a new match
    store.saveMatch(makeMatch("live-2", BASE_TIME + 200_000, null));
    // Abandoned live-1 must now be expired
    expect(store.getMatch("live-1")).toBeNull();
    expect(store.getMatch("live-2")).not.toBeNull();
  });

  it("P2: handleRouteError recognizes cross-reload branded ServiceError instead of returning 500", async () => {
    // Simulate a TriviaServiceError thrown by a pre-HMR module instance (NOT instanceof current TriviaServiceError)
    const crossReloadError = Object.assign(new Error("Match not found"), {
      name: "TriviaServiceError",
      statusCode: 404,
      code: "MATCH_NOT_FOUND",
      details: { matchId: "m-123" },
      [Symbol.for("football_krillion.TriviaServiceError")]: true,
    });
    expect(crossReloadError instanceof TriviaServiceError).toBe(false);

    const response = handleRouteError(crossReloadError);
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: {
        code: "MATCH_NOT_FOUND",
        message: "Match not found",
        details: { matchId: "m-123" },
      },
    });
  });

  it("P2: returns DAILY_IN_PROGRESS + matchId for an in-progress Daily attempt and DAILY_ALREADY_PLAYED + summary after completion", async () => {
    const service = createServerTriviaService({
      dataset: buildDataset(20),
      store: createLocalServerStore({ persistFilePath: null }),
      now: () => BASE_TIME,
    });
    setServerTriviaServiceForTesting(service);

    const createReq = () =>
      createMatchRoute(
        new NextRequest("http://localhost/api/matches", {
          method: "POST",
          body: JSON.stringify({ mode: "daily", clientId: DEVICE_A }),
        })
      );

    const createdRes = await createReq();
    expect(createdRes.status).toBe(201);
    const { matchId } = await createdRes.json();

    // While in progress -> 409 DAILY_IN_PROGRESS + matchId
    const inProgressRes = await createReq();
    expect(inProgressRes.status).toBe(409);
    expect(await inProgressRes.json()).toMatchObject({
      error: {
        code: "DAILY_IN_PROGRESS",
        details: { matchId },
      },
    });

    // Complete via forfeit -> 409 DAILY_ALREADY_PLAYED + summary
    await completeMatchRoute(
      new NextRequest(`http://localhost/api/matches/${matchId}/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-fk-client-id": DEVICE_A },
        body: JSON.stringify({ forfeit: true }),
      }),
      { params: Promise.resolve({ matchId }) }
    );
    const completedRes = await createReq();
    expect(completedRes.status).toBe(409);
    expect(await completedRes.json()).toMatchObject({
      error: {
        code: "DAILY_ALREADY_PLAYED",
        details: { summary: { matchId } },
      },
    });
  });

  it("P1: two JSON stores sharing one file preserve both instances' writes and recover stale locks", () => {
    const dir = mkdtempSync(join(tmpdir(), "fk-concurrent-store-"));
    try {
      const statePath = join(dir, "local-state.json");
      const lockPath = `${statePath}.lock`;

      // Pre-seed a stale lockfile from a crashed process (mtime 60s in the past)
      writeFileSync(lockPath, JSON.stringify({ pid: 999999, createdAtMs: Date.now() - 60_000 }));
      const past = new Date(Date.now() - 60_000);
      utimesSync(lockPath, past, past);

      const storeA = createLocalServerStore({ persistFilePath: statePath });
      const storeB = createLocalServerStore({ persistFilePath: statePath });
      const dataset = buildDataset(20);
      const serviceA = createServerTriviaService({ dataset, store: storeA, now: () => BASE_TIME });
      const serviceB = createServerTriviaService({ dataset, store: storeB, now: () => BASE_TIME });

      const matchA = serviceA.createMatch({ mode: "daily", clientId: DEVICE_A });
      const matchB = serviceB.createMatch({ mode: "casual", clientId: DEVICE_B });

      // Both stores increment the same pick count and save distinct reports
      storeA.incrementPickCount("p1", "messi", 10);
      storeB.incrementPickCount("p1", "messi", 10);
      serviceA.reportMissingAnswer(
        { matchId: matchA.matchId, promptId: matchA.prompts[0]!.id, answer: "A", note: "" },
        DEVICE_A
      );
      serviceB.reportMissingAnswer(
        { matchId: matchB.matchId, promptId: matchB.prompts[0]!.id, answer: "B", note: "" },
        DEVICE_B
      );

      // Reopen fresh store C from disk: MUST contain BOTH matches, pickCount=12, and BOTH reports!
      const storeC = createLocalServerStore({ persistFilePath: statePath });
      expect(storeC.getMatch(matchA.matchId)).not.toBeNull();
      expect(storeC.getMatch(matchB.matchId)).not.toBeNull();
      expect(storeC.getPickCount("p1", "messi", 10)).toBe(12);
      expect(storeC.listMissingAnswerReports()).toHaveLength(2);

      // And storeB must see storeA's Daily attempt lock
      expect(storeB.getDailyAttempt(DEVICE_A, "2026-12-10")?.matchId).toBe(matchA.matchId);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("USER DECISION: Daily with only timeouts followed by quit/forfeit yields 0 Krill Coins and forfeitedWithoutAnswers=true", () => {
    const dataset = buildDataset(20);
    let nowMs = BASE_TIME;
    const service = createServerTriviaService({
      dataset,
      store: createLocalServerStore({ persistFilePath: null }),
      now: () => nowMs,
    });

    // Case 1: player lets prompt 1 time out (never submits an answer), then quits Daily
    const timeoutOnlyMatch = service.createMatch({ mode: "daily", clientId: DEVICE_A });
    nowMs = Date.parse(timeoutOnlyMatch.previewEndsAtIso);
    service.evaluateAnswer(
      timeoutOnlyMatch.matchId,
      { promptId: timeoutOnlyMatch.prompts[0]!.id, rawInput: "", timedOut: true },
      DEVICE_A
    );
    const timeoutForfeit = service.completeMatch(
      timeoutOnlyMatch.matchId,
      { forfeit: true },
      DEVICE_A
    );
    expect(timeoutForfeit.summary.forfeitedWithoutAnswers).toBe(true);
    expect(timeoutForfeit.summary.krillCoinsEarned).toBe(0);

    // Case 2: player actively submits a wrong answer on prompt 1, then quits Daily -> NOT forfeitedWithoutAnswers,
    // and under PB08 coin rules quitting yields 0 base coins + points/10 = 0 coins.
    const submittedWrongMatch = service.createMatch({ mode: "daily", clientId: DEVICE_B });
    nowMs = Date.parse(submittedWrongMatch.previewEndsAtIso);
    service.evaluateAnswer(
      submittedWrongMatch.matchId,
      { promptId: submittedWrongMatch.prompts[0]!.id, rawInput: "Definitely Wrong Player", timedOut: false },
      DEVICE_B
    );
    const submittedForfeit = service.completeMatch(
      submittedWrongMatch.matchId,
      { forfeit: true },
      DEVICE_B
    );
    expect(submittedForfeit.summary.forfeitedWithoutAnswers).toBeUndefined();
    expect(submittedForfeit.summary.krillCoinsEarned).toBe(0);
  });

  it("route handler advance/hint work with the new idempotency and preview guards", async () => {
    const dataset = buildDataset(20);
    let nowMs = BASE_TIME;
    const service = createServerTriviaService({
      dataset,
      store: createLocalServerStore({ persistFilePath: null }),
      now: () => nowMs,
    });
    setServerTriviaServiceForTesting(service);

    const match = service.createMatch({
      mode: "casual",
      equippedSkinId: "fixture-skin-team-entity",
      clientId: DEVICE_A,
    });
    // Hint during preview -> 409
    const earlyHint = await hintMatchRoute(
      new NextRequest(`http://localhost/api/matches/${match.matchId}/hint`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-fk-client-id": DEVICE_A },
        body: JSON.stringify({ promptId: match.prompts[0]!.id }),
      }),
      { params: Promise.resolve({ matchId: match.matchId }) }
    );
    expect(earlyHint.status).toBe(409);

    // Answer prompt 0 and advance twice with fromPromptIndex: 0 -> both return 200 with prompt 1 timing
    nowMs = Date.parse(match.previewEndsAtIso);
    service.evaluateAnswer(match.matchId, { promptId: match.prompts[0]!.id, rawInput: "wrong" }, DEVICE_A);
    const makeAdvReq = () =>
      advanceMatchRoute(
        new NextRequest(`http://localhost/api/matches/${match.matchId}/advance`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-fk-client-id": DEVICE_A },
          body: JSON.stringify({ fromPromptIndex: 0 }),
        }),
        { params: Promise.resolve({ matchId: match.matchId }) }
      );
    const adv1 = await makeAdvReq();
    const adv2 = await makeAdvReq();
    expect(adv1.status).toBe(200);
    expect(adv2.status).toBe(200);
    expect(await adv2.json()).toEqual(await adv1.json());
  });
});

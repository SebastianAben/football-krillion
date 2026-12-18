import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getTableName } from "drizzle-orm";
import { getTableConfig, PgDialect } from "drizzle-orm/pg-core";
import { MATCH_CONFIG } from "@/contracts/game";
import { getDeviceId } from "@/repositories/local/deviceId";
import { GET as getEntitiesRoute } from "@/app/api/entities/route";
import {
  GET as listMatchesRoute,
  POST as createMatchRoute,
} from "@/app/api/matches/route";
import { GET as getMatchRoute } from "@/app/api/matches/[matchId]/route";
import { POST as advanceMatchRoute } from "@/app/api/matches/[matchId]/advance/route";
import { POST as answerMatchRoute } from "@/app/api/matches/[matchId]/answer/route";
import { POST as hintMatchRoute } from "@/app/api/matches/[matchId]/hint/route";
import { POST as completeMatchRoute } from "@/app/api/matches/[matchId]/complete/route";
import { POST as createReportRoute } from "@/app/api/reports/route";
import {
  entities as entitiesTable,
  matches as matchesTable,
  missingAnswerReports as missingAnswerReportsTable,
  promptAnswers as promptAnswersTable,
  prompts as promptsTable,
} from "@/db/schema";
import {
  createApiRepositories,
  fetchEntityCatalog,
} from "@/repositories/api";
import {
  createLocalServerStore,
  createServerTriviaService,
  loadCuratedDataset,
  setServerTriviaServiceForTesting,
  type LoadedTriviaDataset,
} from "@/server/trivia";

const OTHER_DEVICE = "fd08f555-0c6d-42cc-9e2c-06a771647cbb";

function buildInProcessFetch(): typeof fetch {
  return (async (
    input: RequestInfo | URL,
    init?: RequestInit
  ): Promise<Response> => {
    const rawUrl =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
    const fullUrl = rawUrl.startsWith("http")
      ? rawUrl
      : `http://localhost:3000${rawUrl}`;
    const method = (init?.method ?? "GET").toUpperCase();
    const request = new NextRequest(fullUrl, {
      method,
      headers: init?.headers,
      body: init?.body,
    });
    const pathname = request.nextUrl.pathname;

    if (pathname === "/api/entities" && method === "GET") {
      return getEntitiesRoute(request);
    }
    if (pathname === "/api/matches" && method === "GET") {
      return listMatchesRoute(request);
    }
    if (pathname === "/api/matches" && method === "POST") {
      return createMatchRoute(request);
    }
    if (pathname === "/api/reports" && method === "POST") {
      return createReportRoute(request);
    }

    const matchSingle = /^\/api\/matches\/([^/]+)$/.exec(pathname);
    if (matchSingle && method === "GET") {
      return getMatchRoute(request, {
        params: Promise.resolve({ matchId: decodeURIComponent(matchSingle[1]!) }),
      });
    }

    const matchAction =
      /^\/api\/matches\/([^/]+)\/(advance|answer|hint|complete)$/.exec(pathname);
    if (matchAction && method === "POST") {
      const matchId = decodeURIComponent(matchAction[1]!);
      const action = matchAction[2]!;
      const ctx = { params: Promise.resolve({ matchId }) };
      if (action === "advance") return advanceMatchRoute(request, ctx);
      if (action === "answer") return answerMatchRoute(request, ctx);
      if (action === "hint") return hintMatchRoute(request, ctx);
      if (action === "complete") return completeMatchRoute(request, ctx);
    }

    return new Response(JSON.stringify({ error: { code: "NOT_FOUND" } }), {
      status: 404,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;
}

describe("Next.js App Router API routes & Client API repositories", () => {
  let clockMs = Date.parse("2026-12-10T12:00:00.000Z");
  let dataset: LoadedTriviaDataset;

  beforeEach(() => {
    clockMs = Date.parse("2026-12-10T12:00:00.000Z");
    dataset = loadCuratedDataset({ bypassCache: true });
    setServerTriviaServiceForTesting(
      createServerTriviaService({
        dataset,
        store: createLocalServerStore({ persistFilePath: null }),
        now: () => clockMs,
        rng: () => 0.2,
      })
    );
  });

  afterEach(() => {
    setServerTriviaServiceForTesting(undefined);
  });

  it("exposes expected Drizzle PostgreSQL table names", () => {
    expect(getTableName(promptsTable)).toBe("prompts");
    expect(getTableName(promptAnswersTable)).toBe("prompt_answers");
    expect(getTableName(entitiesTable)).toBe("entities");
    expect(getTableName(matchesTable)).toBe("matches");
    expect(getTableName(missingAnswerReportsTable)).toBe(
      "missing_answer_reports"
    );
  });

  it("declares the festive flag and the partial device/date uniqueness constraint", () => {
    expect(promptsTable.festivePool).toMatchObject({
      name: "festive_pool", notNull: true, default: false,
    });
    const index = getTableConfig(matchesTable).indexes.find(({ config }) => config.unique);
    expect(index?.config.columns).toMatchObject([{ name: "client_id" }, { name: "daily_date_utc" }]);
    expect(new PgDialect().sqlToQuery(index!.config.where!).sql).toBe(
      `"matches"."mode" = 'daily' AND "matches"."client_id" IS NOT NULL`
    );
  });

  it("keeps completed Daily answers scoped to their device", async () => {
    const owner = getDeviceId()!;
    const fetchImpl = buildInProcessFetch();
    const { matchRepo, triviaRepo } = createApiRepositories({ fetchImpl });
    const match = await matchRepo.createMatch({ mode: "daily", theme: "matchday", equippedSkinId: null });
    const firstPrompt = dataset.prompts.find(({ id }) => id === match.prompts[0]!.id)!;
    clockMs += MATCH_CONFIG.previewDurationMs;
    const answer = await triviaRepo.evaluateAnswer({
      matchId: match.matchId, mode: "daily", promptId: firstPrompt.id, promptIndex: 0,
      rawInput: firstPrompt.answers[0]!.canonicalName, submittedAtMs: clockMs, equippedSkinId: null,
    });
    expect(answer.matchedCanonicalName).toBe(firstPrompt.answers[0]!.canonicalName);
    const summary = await matchRepo.completeMatch(match.matchId, { forfeit: true });
    clockMs += 1;
    const { matchRepo: otherRepo } = createApiRepositories({ fetchImpl });
    const other = await otherRepo.createMatch({
      mode: "daily", theme: "matchday", equippedSkinId: null, clientId: OTHER_DEVICE,
    });
    await otherRepo.completeMatch(other.matchId, { forfeit: true });
    expect((await otherRepo.getMatch(other.matchId))?.phase).toBe("summary");

    expect(await matchRepo.listRecentMatches(1)).toEqual([summary]);
    expect((await matchRepo.getMatch(match.matchId))?.results[0]).toEqual(answer);
    const otherList = await fetchImpl(`/api/matches?clientId=${OTHER_DEVICE}`);
    const { matches } = await otherList.json();
    expect(matches.map((item: { matchId: string }) => item.matchId)).toEqual([other.matchId]);
    expect(matches[0].results[0]).toMatchObject({ matchedCanonicalName: null, normalizedInput: "" });
    for (const query of ["", "?clientId="]) {
      expect(await (await fetchImpl(`/api/matches${query}`)).json()).toEqual({ matches: [] });
    }

    const path = `/api/matches/${match.matchId}`;
    expect((await fetchImpl(`${path}?clientId=${encodeURIComponent(owner)}`)).status).toBe(200);
    for (const response of [
      await fetchImpl(path),
      await fetchImpl(`${path}?clientId=${OTHER_DEVICE}`),
      await fetchImpl(path, { headers: { "x-fk-client-id": OTHER_DEVICE } }),
      await fetchImpl(`${path}/complete`, { method: "POST", headers: { "x-fk-client-id": OTHER_DEVICE } }),
    ]) {
      expect(response.status).toBe(403);
      expect(await response.json()).toMatchObject({ error: { code: "FORBIDDEN" } });
    }
  });

  it("limits JSON requests to 64 KiB of UTF-8 data", async () => {
    const fetchImpl = buildInProcessFetch();
    const body = (padding: string) => JSON.stringify({ mode: "casual", padding });
    const availableBytes = 64 * 1024 - Buffer.byteLength(body(""));
    const limit = await fetchImpl("/api/matches", { method: "POST", body: body("x".repeat(availableBytes)) });
    expect(limit.status).toBe(201);
    const oversized = await fetchImpl("/api/matches", {
      method: "POST", body: body("é".repeat(Math.floor(availableBytes / 2) + 1)),
    });
    expect(oversized.status).toBe(413);
    expect(await oversized.json()).toMatchObject({ error: { code: "PAYLOAD_TOO_LARGE" } });
  });

  it.each(["x".repeat(65), "", "space invalid", "trailing\n", 17])("rejects invalid equippedSkinId %j", async (equippedSkinId) => {
    const response = await buildInProcessFetch()("/api/matches", {
      method: "POST", body: JSON.stringify({ mode: "casual", equippedSkinId }),
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: "INVALID_SKIN_ID" } });
  });

  it("GET /api/entities returns client-safe entities with category filtering and 400 on invalid category", async () => {
    const allRes = await getEntitiesRoute(
      new NextRequest("http://localhost:3000/api/entities")
    );
    expect(allRes.status).toBe(200);
    const allJson = (await allRes.json()) as {
      entities: Record<string, unknown>[];
      isSyntheticFallback: boolean;
    };
    expect(allJson.entities.length).toBeGreaterThan(0);
    expect("rarityTier" in (allJson.entities[0] ?? {})).toBe(false);

    const clubRes = await getEntitiesRoute(
      new NextRequest("http://localhost:3000/api/entities?category=club")
    );
    expect(clubRes.status).toBe(200);
    const clubJson = (await clubRes.json()) as {
      entities: { category: string }[];
    };
    expect(clubJson.entities.length).toBeGreaterThan(0);
    expect(clubJson.entities.every((e) => e.category === "club")).toBe(true);

    const badRes = await getEntitiesRoute(
      new NextRequest("http://localhost:3000/api/entities?category=not_a_real_cat")
    );
    expect(badRes.status).toBe(400);
  });

  it("validates HTTP status codes (201, 200, 400, 404, 409) without leaking stack traces", async () => {
    // 400 on invalid JSON
    const badJsonRes = await createMatchRoute(
      new NextRequest("http://localhost:3000/api/matches", {
        method: "POST",
        body: "{bad-json",
      })
    );
    expect(badJsonRes.status).toBe(400);
    const badJsonBody = (await badJsonRes.json()) as Record<string, unknown>;
    expect(JSON.stringify(badJsonBody)).not.toContain("SyntaxError");

    // 400 on invalid mode
    const badModeRes = await createMatchRoute(
      new NextRequest("http://localhost:3000/api/matches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "blitz" }),
      })
    );
    expect(badModeRes.status).toBe(400);

    // 404 on unknown match
    const missingMatchRes = await getMatchRoute(
      new NextRequest("http://localhost:3000/api/matches/missing-id"),
      { params: Promise.resolve({ matchId: "missing-id" }) }
    );
    expect(missingMatchRes.status).toBe(404);

    // 201 create casual match
    const createRes = await createMatchRoute(
      new NextRequest("http://localhost:3000/api/matches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "casual",
          theme: "matchday",
          equippedSkinId: "fixture-skin-team-entity",
        }),
      })
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      matchId: string;
      prompts: { id: string }[];
    };

    // 409 when advancing before answering current prompt
    const prematureAdvance = await advanceMatchRoute(
      new NextRequest(
        `http://localhost:3000/api/matches/${created.matchId}/advance`,
        { method: "POST" }
      ),
      { params: Promise.resolve({ matchId: created.matchId }) }
    );
    expect(prematureAdvance.status).toBe(409);

    // 409 hint during preview (does not consume hint charge), then 200 hint during answering window
    const earlyHintRes = await hintMatchRoute(
      new NextRequest(
        `http://localhost:3000/api/matches/${created.matchId}/hint`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ promptId: created.prompts[0]!.id }),
        }
      ),
      { params: Promise.resolve({ matchId: created.matchId }) }
    );
    expect(earlyHintRes.status).toBe(409);

    const firstServerPrompt = dataset.prompts.find(
      (p) => p.id === created.prompts[0]!.id
    )!;
    clockMs += MATCH_CONFIG.previewDurationMs;

    const hintRes = await hintMatchRoute(
      new NextRequest(
        `http://localhost:3000/api/matches/${created.matchId}/hint`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ promptId: created.prompts[0]!.id }),
        }
      ),
      { params: Promise.resolve({ matchId: created.matchId }) }
    );
    expect(hintRes.status).toBe(200);
    const hintBody = (await hintRes.json()) as {
      hint: { kind: string; value: string } | null;
    };
    expect(hintBody.hint).not.toBeNull();

    // 200 answer + 200 idempotent retry + 409 conflicting duplicate answer
    const answerRes = await answerMatchRoute(
      new NextRequest(
        `http://localhost:3000/api/matches/${created.matchId}/answer`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            promptId: firstServerPrompt.id,
            rawInput: firstServerPrompt.answers[0]!.canonicalName,
          }),
        }
      ),
      { params: Promise.resolve({ matchId: created.matchId }) }
    );
    expect(answerRes.status).toBe(200);
    const answerBody = await answerRes.json();

    const retryAnswerRes = await answerMatchRoute(
      new NextRequest(
        `http://localhost:3000/api/matches/${created.matchId}/answer`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            promptId: firstServerPrompt.id,
            rawInput: firstServerPrompt.answers[0]!.canonicalName,
          }),
        }
      ),
      { params: Promise.resolve({ matchId: created.matchId }) }
    );
    expect(retryAnswerRes.status).toBe(200);
    expect(await retryAnswerRes.json()).toEqual(answerBody);

    const conflictingAnswerRes = await answerMatchRoute(
      new NextRequest(
        `http://localhost:3000/api/matches/${created.matchId}/answer`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            promptId: firstServerPrompt.id,
            rawInput: "Different Player Guess",
          }),
        }
      ),
      { params: Promise.resolve({ matchId: created.matchId }) }
    );
    expect(conflictingAnswerRes.status).toBe(409);

    // 201 report missing answer & 400 empty answer
    const reportRes = await createReportRoute(
      new NextRequest("http://localhost:3000/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          matchId: created.matchId,
          promptId: firstServerPrompt.id,
          answer: "Thierry Henry",
          note: "Should be valid",
        }),
      })
    );
    expect(reportRes.status).toBe(201);
    expect(await reportRes.json()).toEqual({ ok: true });

    const badReportRes = await createReportRoute(
      new NextRequest("http://localhost:3000/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          matchId: created.matchId,
          promptId: firstServerPrompt.id,
          answer: "   ",
          note: "",
        }),
      })
    );
    expect(badReportRes.status).toBe(400);

    for (const [matchId, promptId, status, code] of [
      ["missing-id", firstServerPrompt.id, 404, "MATCH_NOT_FOUND"],
      [created.matchId, "unassigned-prompt", 400, "PROMPT_MISMATCH"],
    ] as const) {
      const response = await buildInProcessFetch()("/api/reports", {
        method: "POST", body: JSON.stringify({ matchId, promptId, answer: "Fixture report" }),
      });
      expect(response.status).toBe(status);
      expect(await response.json()).toMatchObject({ error: { code } });
    }
  });

  it("drives a full match end-to-end through createApiRepositories and fetchEntityCatalog", async () => {
    const fetchImpl = buildInProcessFetch();
    const { entities } = await fetchEntityCatalog({ fetchImpl });
    expect(entities.length).toBeGreaterThan(0);

    const { triviaRepo, matchRepo } = createApiRepositories({ fetchImpl });

    // Create a Ranked match (even with UR skin -> 0 bonus, null hint, rareExamples shown post-match)
    const created = await matchRepo.createMatch({
      mode: "ranked",
      theme: "matchday",
      equippedSkinId: "fixture-skin-mascot-crossover",
    });
    expect(created.prompts).toHaveLength(7);
    expect(created.skinBonusActive).toBe(false);
    expect(matchRepo.getMatchTiming(created.matchId)).not.toBeNull();

    // Hint must return null in Ranked
    const rankedHint = await triviaRepo.requestHint(
      created.matchId,
      created.prompts[0]!.id
    );
    expect(rankedHint).toBeNull();

    // Play prompt 1 (correct) and prompt 2 (advance + timeout sync)
    const prompt0 = dataset.prompts.find((p) => p.id === created.prompts[0]!.id)!;
    const krillion = prompt0.answers.find((a) => a.rarityTier === "half_field")!;
    clockMs += MATCH_CONFIG.previewDurationMs;
    const eval0 = await triviaRepo.evaluateAnswer({
      matchId: created.matchId,
      mode: "ranked",
      promptId: prompt0.id,
      promptIndex: 0,
      rawInput: krillion.canonicalName,
      submittedAtMs: clockMs + 5000,
      equippedSkinId: "fixture-skin-mascot-crossover",
    });
    expect(eval0.isCorrect).toBe(true);
    expect(eval0.basePoints).toBe(100);
    expect(eval0.skinBonusPoints).toBe(0);
    await matchRepo.recordAnswerResult(created.matchId, eval0);

    const advanced = await matchRepo.advancePrompt(created.matchId);
    expect(advanced.currentPromptIndex).toBe(1);
    for (let index = 1; index < created.prompts.length; index += 1) {
      if (index > 1) await matchRepo.advancePrompt(created.matchId);
      clockMs = Date.parse(matchRepo.getMatchTiming(created.matchId)!.answerDeadlineIso);
      await matchRepo.recordAnswerResult(created.matchId, {
        ...eval0, promptIndex: index, promptId: created.prompts[index]!.id,
        isCorrect: false, outcome: "miss", timedOut: true,
        normalizedInput: "", matchedCanonicalName: null, basePoints: 0, totalPoints: 0,
      });
    }

    // Complete match & read post-match rareExamples concurrently (exact useMatchFlow pattern)
    const [summary, rareExamples] = await Promise.all([
      matchRepo.completeMatch(created.matchId),
      triviaRepo.getPostMatchRareExamples(
        "ranked",
        created.prompts.map((p) => p.id)
      ),
    ]);
    expect(summary.totalScore).toBe(100);
    expect(summary.skinBonusScore).toBe(0);
    expect(Object.keys(rareExamples)).toHaveLength(7);

    // Verify recent matches endpoint returns completed match
    const recent = await matchRepo.listRecentMatches(5);
    expect(recent.some((m) => m.matchId === created.matchId)).toBe(true);

    // Report missing answer via adapter
    await expect(
      triviaRepo.reportMissingAnswer({
        matchId: created.matchId,
        promptId: prompt0.id,
        answer: "Ronaldinho",
        note: "Test note",
      })
    ).resolves.toBeUndefined();
  });
});

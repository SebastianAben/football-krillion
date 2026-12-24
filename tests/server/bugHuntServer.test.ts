import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POST as advanceRoute } from "@/app/api/matches/[matchId]/advance/route";
import { POST as completeRoute } from "@/app/api/matches/[matchId]/complete/route";
import { POST as resumeRoute } from "@/app/api/matches/[matchId]/resume/route";
import { rankAutocompleteSuggestions } from "@/engine/match";
import { normalizeFootballText } from "@/engine/match/normalize";
import { API_REQUEST_TIMEOUT_MS, apiRequest, createApiRepositories } from "@/repositories/api";
import { createLocalServerStore, createServerTriviaService, loadCuratedDataset, setServerTriviaServiceForTesting } from "@/server/trivia";

const DEVICE = "fd08f555-0c6d-42cc-9e2c-06a771647cbb";
const dataset = loadCuratedDataset();

afterEach(() => {
  setServerTriviaServiceForTesting(undefined);
  vi.useRealTimers();
});

/** What Next.js hands a route for a POST without a body: a stream that is there, but empty. */
function emptyPost(path: string, text?: string) {
  const body = new ReadableStream({
    start(controller) {
      if (text) controller.enqueue(new TextEncoder().encode(text));
      controller.close();
    },
  });
  return new NextRequest(`http://localhost:3000${path}`, {
    method: "POST", body, duplex: "half", headers: { "x-fk-client-id": DEVICE },
  } as never);
}

describe("finishing a match over HTTP", () => {
  function playedMatch() {
    let clock = Date.parse("2026-12-24T07:00:00Z");
    const server = createServerTriviaService({
      store: createLocalServerStore({ persistFilePath: null }), dataset, now: () => clock,
    });
    setServerTriviaServiceForTesting(server);
    const match = server.createMatch({ mode: "casual", clientId: DEVICE });
    match.prompts.forEach((prompt, index) => {
      clock += 3000;
      server.evaluateAnswer(match.matchId, { promptId: prompt.id, rawInput: "no such player" }, DEVICE);
      if (index < match.prompts.length - 1) server.advancePrompt(match.matchId, DEVICE, { fromPromptIndex: index });
    });
    return { server, matchId: match.matchId };
  }
  const params = (matchId: string) => ({ params: Promise.resolve({ matchId }) });

  it("a request without a body completes the match and brings the rare examples", async () => {
    const { server, matchId } = playedMatch();
    const response = await completeRoute(emptyPost(`/api/matches/${matchId}/complete`), params(matchId));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.summary.results).toHaveLength(7);
    expect(Object.keys(body.rareExamples).length).toBeGreaterThan(0);
    expect(server.listRecentMatches(5, DEVICE)).toHaveLength(1);
  });

  it("advance reads an empty body too, and broken JSON is still refused", async () => {
    const { matchId } = playedMatch();
    const empty = await advanceRoute(emptyPost(`/api/matches/${matchId}/advance`), params(matchId));
    expect((await empty.json()).error.code).toBe("NO_MORE_PROMPTS");
    const broken = await completeRoute(emptyPost(`/api/matches/${matchId}/complete`, "{oops"), params(matchId));
    expect((await broken.json()).error.code).toBe("INVALID_JSON");
  });

  it("the client always sends a body", async () => {
    const fetchImpl = vi.fn(async () => Response.json({ summary: {}, rareExamples: {} }));
    await createApiRepositories({ fetchImpl }).matchRepo.completeMatch("m");
    expect((fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1].body).toBe("{}");
  });
});

describe("resuming a Daily over HTTP", () => {
  function startDaily(mode: "daily" | "casual" = "daily") {
    const clock = { ms: Date.parse("2026-12-24T07:00:00Z") };
    const server = createServerTriviaService({
      store: createLocalServerStore({ persistFilePath: null }), dataset, now: () => clock.ms,
    });
    setServerTriviaServiceForTesting(server);
    return { server, clock, match: server.createMatch({ mode, clientId: DEVICE }) };
  }
  const resume = (matchId: string, clientId = DEVICE) =>
    resumeRoute(
      new NextRequest(`http://localhost:3000/api/matches/${matchId}/resume`, { method: "POST", headers: { "x-fk-client-id": clientId } }),
      { params: Promise.resolve({ matchId }) }
    );

  it("returns the same deadlines for a prompt that is still open, however often it is asked", async () => {
    const { clock, match } = startDaily();
    clock.ms += 9000;
    for (let i = 0; i < 2; i += 1) {
      const response = await resume(match.matchId);
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        currentPromptIndex: 0, results: [], answerDeadlineIso: match.answerDeadlineIso,
        serverNowIso: new Date(clock.ms).toISOString(),
      });
    }
  });

  it("a prompt that ran out costs that prompt only, and the misses add up to a full Daily", async () => {
    const { server, clock, match } = startDaily();
    for (let i = 0; i < 7; i += 1) {
      clock.ms += 60_000;
      const body = await (await resume(match.matchId)).json();
      expect(body.results).toHaveLength(i + 1);
      expect(body.currentPromptIndex).toBe(Math.min(i + 1, 6));
    }
    expect(server.completeMatch(match.matchId, {}, DEVICE).summary).toMatchObject({ totalPrompts: 7, totalScore: 0 });
    expect((await (await resume(match.matchId)).json()).error.code).toBe("MATCH_COMPLETED");
  });

  it("is refused for another device and for Casual", async () => {
    const { match } = startDaily();
    expect((await resume(match.matchId, "11111111-1111-4111-8111-111111111111")).status).toBe(403);
    const casual = startDaily("casual");
    expect((await (await resume(casual.match.matchId)).json()).error.code).toBe("RESUME_NOT_SUPPORTED");
  });

  it("the client remembers what was already played", async () => {
    const { server, clock, match } = startDaily();
    clock.ms += 3000;
    const right = dataset.prompts.find((p) => p.id === match.prompts[0]!.id)!.answers[0]!.canonicalName;
    const { totalPoints } = server.evaluateAnswer(match.matchId, { promptId: match.prompts[0]!.id, rawInput: right }, DEVICE);
    const fetchImpl = (async (url: string) => resume(url.split("/").at(-2)!)) as unknown as typeof fetch;
    const { matchRepo } = createApiRepositories({ fetchImpl });
    expect(await matchRepo.resumeMatch!(match.matchId)).toMatchObject({ currentPromptIndex: 1, totalScore: totalPoints });
  });
});

describe("API client", () => {
  it("a request without an answer ends in an error, so Retry can appear", async () => {
    vi.useFakeTimers();
    const fetchImpl = ((_url: string, init: RequestInit) =>
      new Promise((_resolve, reject) => {
        init.signal!.addEventListener("abort", () => reject(init.signal!.reason));
      })) as typeof fetch;
    const outcome = expect(apiRequest("/api/x", {}, { fetchImpl })).rejects.toMatchObject({ code: "REQUEST_TIMEOUT" });
    await vi.advanceTimersByTimeAsync(API_REQUEST_TIMEOUT_MS);
    await outcome;
  });

  it("does not keep every match of a long session", async () => {
    const server = createServerTriviaService({ store: createLocalServerStore({ persistFilePath: null }), dataset });
    const fetchImpl = (async (url: string, init: RequestInit) => {
      const input = JSON.parse(String(init.body));
      return Response.json(url.endsWith("/complete")
        ? server.completeMatch(url.split("/").at(-2)!, input, DEVICE)
        : server.createMatch(input));
    }) as unknown as typeof fetch;
    const { matchRepo, triviaRepo, bridge } = createApiRepositories({ fetchImpl });
    let promptIds: string[] = [];
    for (let i = 0; i < 20; i += 1) {
      const match = await matchRepo.createMatch({ mode: "casual", theme: "matchday", equippedSkinId: null, clientId: DEVICE });
      await matchRepo.completeMatch(match.matchId, { forfeit: true });
      promptIds = match.prompts.map((prompt) => prompt.id);
    }
    const { promptsById, ...perMatch } = bridge;
    expect(promptsById.size).toBeLessThanOrEqual(dataset.prompts.length);
    for (const [name, kept] of Object.entries(perMatch)) expect(kept.size, name).toBeLessThanOrEqual(4);
    expect(Object.keys(await triviaRepo.getPostMatchRareExamples("casual", promptIds)).length).toBeGreaterThan(0);
  });
});

describe("local JSON store", () => {
  it("leaves the file alone while another instance holds the lock, and saves the change later", () => {
    const dir = mkdtempSync(join(tmpdir(), "fk-store-")), file = join(dir, "state.json"), lock = `${file}.lock`;
    try {
      const store = createLocalServerStore({ persistFilePath: file });
      const server = createServerTriviaService({ store, dataset });
      writeFileSync(lock, "{}");
      const first = server.createMatch({ mode: "casual", clientId: DEVICE });
      expect(existsSync(file)).toBe(false);
      expect(existsSync(lock)).toBe(true);
      expect(store.getMatch(first.matchId)).not.toBeNull();
      rmSync(lock);
      const second = server.createMatch({ mode: "casual", clientId: DEVICE });
      expect(Object.keys(JSON.parse(readFileSync(file, "utf-8")).matches).sort()).toEqual([first.matchId, second.matchId].sort());
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("autocomplete and answers agree", () => {
  it("every alias a player can pick for a right answer is accepted", () => {
    const refused: string[] = [];
    for (const prompt of dataset.prompts) {
      const answers = new Map(prompt.answers.map((a) => [a.normalizedCanonical, a]));
      for (const entity of dataset.entities) {
        const answer = entity.category === prompt.answerEntityType ? answers.get(entity.normalizedCanonical) : undefined;
        if (!answer) continue;
        const accepted = new Set([answer.canonicalName, ...answer.aliases].map(normalizeFootballText));
        for (const alias of entity.aliases) {
          if (accepted.has(normalizeFootballText(alias))) continue;
          const pick = rankAutocompleteSuggestions(alias, dataset.entities, { limit: 8, category: entity.category, context: prompt.context })
            .find((s) => s.entity.id === entity.id);
          const sent = pick && (pick.matchedAlias ?? entity.canonicalName);
          if (sent && !accepted.has(normalizeFootballText(sent))) refused.push(`${prompt.id}: ${sent}`);
        }
      }
    }
    expect(refused).toEqual([]);
  });
});

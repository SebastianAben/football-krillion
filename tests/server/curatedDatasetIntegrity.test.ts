import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GOAL_TIER_BASE_POINTS, MATCH_CONFIG } from "@/contracts/game";
import type {
  AnswerEvaluationResult,
  MatchSummary,
  PromptCategory,
  TriviaPromptPublic,
} from "@/contracts/trivia";
import type { PostMatchRareExample } from "@/contracts/repositories";
import { POST as createMatchRoute } from "@/app/api/matches/route";
import { POST as advanceMatchRoute } from "@/app/api/matches/[matchId]/advance/route";
import { POST as answerMatchRoute } from "@/app/api/matches/[matchId]/answer/route";
import { POST as completeMatchRoute } from "@/app/api/matches/[matchId]/complete/route";
import { prompts, verifiedAt as promptsVerifiedAt } from "@/data/trivia/prompts.json";
import { entities, verifiedAt as entitiesVerifiedAt } from "@/data/trivia/entities.json";
import { normalizeFootballText, rankAutocompleteSuggestions } from "@/engine/match/normalize";
import {
  VALID_PROMPT_CATEGORIES,
  clearDatasetCache,
  createLocalServerStore,
  createServerTriviaService,
  loadCuratedDataset,
  setServerTriviaServiceForTesting,
  validateCuratedDataset,
  type LoadedTriviaDataset,
} from "@/server/trivia";

interface CreatedMatchPayload {
  readonly matchId: string;
  readonly mode: string;
  readonly theme: string;
  readonly skinBonusActive: boolean;
  readonly prompts: readonly TriviaPromptPublic[];
  readonly currentPromptIndex: number;
  readonly totalPrompts: number;
  readonly previewEndsAtIso: string;
  readonly answerDeadlineIso: string;
  readonly answerDurationMs: number;
  readonly dailyDateUtc: string | null;
  readonly startedAtIso: string;
}

interface AdvancePayload {
  readonly matchId: string;
  readonly currentPromptIndex: number;
  readonly previewEndsAtIso: string;
  readonly answerDeadlineIso: string;
  readonly answerDurationMs: number;
}

interface CompletePayload {
  readonly summary: MatchSummary;
  readonly rareExamples: Readonly<Record<string, PostMatchRareExample>>;
}

const FORBIDDEN_PUBLIC_PROMPT_KEYS = [
  "answers",
  "rarityTier",
  "basePoints",
  "pickCount",
  "seedPickCount",
  "hintCountry",
  "hintEra",
] as const;
const CLIENT_ID = "14f8422c-53e9-4734-9b39-033bd511f232";

// Enable with the last independently audited PB03a Stage 1 batch.
const ENFORCE_PB03A_STAGE_ONE = true;
const minimum = ENFORCE_PB03A_STAGE_ONE
  ? { perMode: 120, perCategory: 8 }
  : { perMode: 35, perCategory: 2 };

function expectVerificationDate(value: string) {
  expect(value).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(new Date(value).toISOString().slice(0, 10)).toBe(value);
}

describe("PB03a production source files", () => {
  it("requires explicit unique IDs before loader defaults are applied", () => {
    for (const rows of [prompts, entities]) {
      const ids = rows.map(({ id }) => id.trim());
      expect(ids).not.toContain("");
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("admits only dated, sourced, verified prompts and positive editorial seeds", () => {
    expectVerificationDate(promptsVerifiedAt);
    expectVerificationDate(entitiesVerifiedAt);
    for (const prompt of prompts) {
      expectVerificationDate(prompt.verifiedAt);
      expect(prompt.cutoffNote.trim(), prompt.id).not.toBe("");
      const prefix = `Verified ${prompt.verifiedAt} against `;
      expect(prompt.sourceNote.startsWith(prefix), prompt.id).toBe(true);
      expect(prompt.sourceNote, prompt.id).toMatch(/https?:\/\/\S+/);
      // Editorial weights are placeholders even after the facts pass audit.
      const evidence = prompt.sourceNote.replace(
        "The rarityTier and seedPickCount values are editorial placeholders.", ""
      );
      expect([prompt.id, prompt.questionText, prompt.cutoffNote, evidence].join(" "), prompt.id)
        .not.toMatch(/\b(draft|unverified|placeholders?|synthetic_fixture|tbd)\b/i);
      for (const key of Object.keys(prompt)) {
        expect(key, prompt.id).not.toMatch(/draft|status|unverified|placeholder/i);
      }
      for (const answer of prompt.answers) {
        expect(Number.isInteger(answer.seedPickCount), prompt.id).toBe(true);
        expect(answer.seedPickCount, prompt.id).toBeGreaterThan(0);
      }
    }
  });
});

describe("PB03 Real Curated Dataset Integrity & End-to-End API Routes", () => {
  let clockMs = Date.parse("2026-12-10T12:00:00.000Z");
  let realDataset: LoadedTriviaDataset;

  beforeEach(() => {
    clearDatasetCache();
    clockMs = Date.parse("2026-12-10T12:00:00.000Z");
    realDataset = loadCuratedDataset({ bypassCache: true });
    setServerTriviaServiceForTesting(
      createServerTriviaService({
        dataset: realDataset,
        store: createLocalServerStore({ persistFilePath: null }),
        now: () => clockMs,
        rng: () => 0.25,
      })
    );
  });

  afterEach(() => {
    setServerTriviaServiceForTesting(undefined);
    clearDatasetCache();
  });

  it("never names a player, manager or club answer in the rules note shown while answering", () => {
    for (const prompt of prompts) {
      if (!["player", "manager", "club"].includes(prompt.answerEntityType)) continue;
      const note = ` ${normalizeFootballText(prompt.cutoffNote)} `;
      for (const answer of prompt.answers) {
        const name = answer.canonicalName.replace(/\s*\(.*\)$/, "");
        const labels = [name, ...answer.aliases];
        if (prompt.answerEntityType !== "club") labels.push(name.split(" ").at(-1)!);
        for (const label of labels) {
          expect(note, prompt.id).not.toContain(` ${normalizeFootballText(label)} `);
        }
      }
    }
  });

  it("loads the real curated dataset with zero validation errors", () => {
    expect(realDataset.isSyntheticFallback).toBe(false);
    expect(realDataset.prompts).toHaveLength(prompts.length);
    expect(realDataset.entities.length).toBeGreaterThanOrEqual(400);

    const validation = validateCuratedDataset(
      realDataset.prompts,
      realDataset.entities
    );
    expect(validation.errors).toEqual([]);
    expect(validation.valid).toBe(true);
    expect(validation.stats.promptCount).toBe(prompts.length);
    expect(validation.stats.entityCount).toBe(realDataset.entities.length);

    // Verify field mapping from prompts.json (seedPickCount -> pickCount, basePoints, deterministic id)
    for (const prompt of realDataset.prompts) {
      expect(prompt.isSyntheticFixture).toBe(false);
      expect(prompt.promptText.length).toBeGreaterThan(0);
      expect(prompt.eraConstraint).toBe(prompt.cutoffNote);
      expect(prompt.answers.length).toBeGreaterThanOrEqual(5);

      for (const answer of prompt.answers) {
        expect(answer.id).toMatch(new RegExp(`^${prompt.id}-ans-\\d+$`));
        expect(answer.basePoints).toBe(GOAL_TIER_BASE_POINTS[answer.rarityTier]);
        expect(answer.pickCount).toBeGreaterThan(0);
      }
    }
  });

  it.each(["daily", "casual", "ranked"] as const)(
    "maintains core coverage in %s across all nine categories",
    (mode) => {
      const pool = realDataset.prompts.filter(
        (p) => p.category !== "christmas_special" && p.modePools.includes(mode)
      );
      expect(pool.length).toBeGreaterThanOrEqual(minimum.perMode);
      for (const category of VALID_PROMPT_CATEGORIES) {
        if (category === "christmas_special") continue;
        expect(pool.filter((p) => p.category === category).length, category)
          .toBeGreaterThanOrEqual(minimum.perCategory);
      }
    }
  );

  it("resolves every answer to one typed entity and prevents conflicting aliases", () => {
    const owners = new Map<string, string>();
    const answerIds = new Set<string>();
    function claim(category: string, name: string, id: string) {
      const norm = normalizeFootballText(name);
      expect(norm, id).not.toBe("");
      const key = `${category}:${norm}`;
      expect(owners.get(key) ?? id, key).toBe(id);
      owners.set(key, id);
    }

    for (const entity of realDataset.entities) {
      expect(entity.isSyntheticFixture).not.toBe(true);
      for (const name of [entity.canonicalName, ...entity.aliases]) {
        claim(entity.category, name, entity.id);
      }
    }
    for (const prompt of realDataset.prompts) {
      for (const answer of prompt.answers) {
        expect(answerIds.has(answer.id), answer.id).toBe(false);
        answerIds.add(answer.id);
        const entity = realDataset.entities.find(
          (e) => e.category === prompt.answerEntityType && e.canonicalName === answer.canonicalName
        );
        expect(entity, answer.id).toBeDefined();
        for (const alias of answer.aliases) {
          claim(prompt.answerEntityType, alias, entity!.id);
        }
      }
    }
  });

  it("matches every prompt's answerEntityType to real catalog entities and returns autocomplete suggestions for every prompt", () => {
    const entityCategoriesPresent = new Set<PromptCategory>(
      realDataset.entities.map((e) => e.category)
    );
    const indirectCategoriesVerified = new Set<PromptCategory>();

    for (const prompt of realDataset.prompts) {
      expect(entityCategoriesPresent.has(prompt.answerEntityType)).toBe(true);

      const firstAnswer = prompt.answers[0]!;
      const suggestions = rankAutocompleteSuggestions(
        firstAnswer.canonicalName,
        realDataset.entities,
        {
          category: prompt.answerEntityType,
          limit: 8,
        }
      );

      expect(
        suggestions.length,
        `Expected autocomplete suggestions for prompt "${prompt.id}" (category=${prompt.category}, answerEntityType=${prompt.answerEntityType}) querying "${firstAnswer.canonicalName}"`
      ).toBeGreaterThan(0);
      expect(suggestions[0]?.entity.canonicalName).toBe(
        firstAnswer.canonicalName
      );

      if (
        prompt.category === "tournament" ||
        prompt.category === "trophy" ||
        prompt.category === "record" ||
        prompt.category === "transfer"
      ) {
        indirectCategoriesVerified.add(prompt.category);
      }
    }

    // Explicitly ensure all 4 indirect categories were verified in the real dataset
    expect(indirectCategoriesVerified).toEqual(
      new Set(["tournament", "trophy", "record", "transfer"])
    );
  });

  it("creates daily, casual, ranked, and christmas-themed matches with 7 real non-synthetic prompts and zero leaked answer/rarity fields", async () => {
    const scenarios = [
      {
        label: "daily",
        body: {
          mode: "daily",
          clientId: CLIENT_ID,
          theme: "matchday",
          dailyDateUtc: "2026-12-10",
        },
      },
      {
        label: "casual",
        body: {
          mode: "casual",
          theme: "matchday",
        },
      },
      {
        label: "ranked",
        body: {
          mode: "ranked",
          theme: "matchday",
        },
      },
      {
        label: "christmas",
        body: {
          mode: "casual",
          theme: "christmas",
        },
      },
    ] as const;

    for (const scenario of scenarios) {
      const response = await createMatchRoute(
        new NextRequest("http://localhost:3000/api/matches", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(scenario.body),
        })
      );

      expect(response.status, `${scenario.label} status`).toBe(201);
      const rawText = await response.text();
      const payload = JSON.parse(rawText) as CreatedMatchPayload;

      expect(payload.prompts).toHaveLength(MATCH_CONFIG.promptsPerMatch);
      expect(new Set(payload.prompts.map((p) => p.id)).size).toBe(7);
      expect(payload.previewEndsAtIso).toBeTruthy();
      expect(payload.answerDeadlineIso).toBeTruthy();

      for (const prompt of payload.prompts) {
        expect(prompt.isSyntheticFixture).toBe(false);
        expect(prompt.answerEntityType).toBeTruthy();

        const record = prompt as unknown as Record<string, unknown>;
        for (const forbiddenKey of FORBIDDEN_PUBLIC_PROMPT_KEYS) {
          expect(
            forbiddenKey in record,
            `Forbidden key "${forbiddenKey}" leaked in ${scenario.label} prompt "${prompt.id}"`
          ).toBe(false);
        }
      }

      // Raw serialized JSON must never expose server-only answer/rarity keys
      expect(rawText).not.toContain('"answers"');
      expect(rawText).not.toContain('"rarityTier"');
      expect(rawText).not.toContain('"basePoints"');
      expect(rawText).not.toContain('"seedPickCount"');
      expect(rawText).not.toContain('"hintCountry"');
      expect(rawText).not.toContain('"hintEra"');

      if (scenario.label === "christmas") {
        const festivePromptCount = payload.prompts.filter(
          (p) => p.packId === "christmas-special"
        ).length;
        expect(festivePromptCount).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it("completes a full 7-prompt round-trip via API routes with server-authoritative scoring and Daily anti-spoiler rareExamples: {}", async () => {
    const promptLookup = new Map(realDataset.prompts.map((p) => [p.id, p]));

    // 1. Full 7-prompt Daily Challenge round-trip (UR skin equipped -> 0 bonus, rareExamples: {})
    const dailyCreateRes = await createMatchRoute(
      new NextRequest("http://localhost:3000/api/matches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "daily",
          clientId: CLIENT_ID,
          theme: "matchday",
          equippedSkinId: "fixture-skin-mascot-crossover",
          dailyDateUtc: "2026-12-10",
        }),
      })
    );
    expect(dailyCreateRes.status).toBe(201);
    const dailyMatch = (await dailyCreateRes.json()) as CreatedMatchPayload;
    expect(dailyMatch.skinBonusActive).toBe(false);
    expect(dailyMatch.prompts).toHaveLength(7);

    let expectedDailyTotal = 0;

    for (let i = 0; i < 7; i += 1) {
      const publicPrompt = dailyMatch.prompts[i]!;
      const serverPrompt = promptLookup.get(publicPrompt.id)!;
      expect(serverPrompt).toBeDefined();

      // Advance clock 5 seconds into answering window (3s preview + 5s = 8s)
      clockMs += 8_000;

      // Pick a known answer (half_field on even indices, screamer on odd indices)
      const targetTier = i % 2 === 0 ? "half_field" : "screamer";
      const targetAnswer = serverPrompt.answers.find(
        (a) => a.rarityTier === targetTier
      )!;
      expect(targetAnswer).toBeDefined();

      const answerRes = await answerMatchRoute(
        new NextRequest(
          `http://localhost:3000/api/matches/${dailyMatch.matchId}/answer`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-fk-client-id": CLIENT_ID },
            body: JSON.stringify({
              promptId: publicPrompt.id,
              rawInput: targetAnswer.canonicalName,
              timedOut: false,
            }),
          }
        ),
        { params: Promise.resolve({ matchId: dailyMatch.matchId }) }
      );
      expect(answerRes.status).toBe(200);
      const evaluation = (await answerRes.json()) as AnswerEvaluationResult;

      expect(evaluation.isCorrect).toBe(true);
      expect(evaluation.promptIndex).toBe(i);
      expect(evaluation.outcome).toBe(targetTier);
      expect(evaluation.basePoints).toBe(GOAL_TIER_BASE_POINTS[targetTier]);
      expect(evaluation.skinBonusPoints).toBe(0);
      expect(evaluation.totalPoints).toBe(GOAL_TIER_BASE_POINTS[targetTier]);
      expect(evaluation.upgradedFromTier).toBeUndefined();
      expect(evaluation.communityPickPercentage).not.toBeNull();
      expectedDailyTotal += evaluation.totalPoints;

      if (i < 6) {
        const advanceRes = await advanceMatchRoute(
          new NextRequest(
            `http://localhost:3000/api/matches/${dailyMatch.matchId}/advance`,
            { method: "POST", headers: { "x-fk-client-id": CLIENT_ID } }
          ),
          { params: Promise.resolve({ matchId: dailyMatch.matchId }) }
        );
        expect(advanceRes.status).toBe(200);
        const advanced = (await advanceRes.json()) as AdvancePayload;
        expect(advanced.currentPromptIndex).toBe(i + 1);
        expect(Date.parse(advanced.answerDeadlineIso)).toBeGreaterThan(
          Date.parse(advanced.previewEndsAtIso)
        );
      }
    }

    const dailyCompleteRes = await completeMatchRoute(
      new NextRequest(
        `http://localhost:3000/api/matches/${dailyMatch.matchId}/complete`,
        { method: "POST", headers: { "x-fk-client-id": CLIENT_ID } }
      ),
      { params: Promise.resolve({ matchId: dailyMatch.matchId }) }
    );
    expect(dailyCompleteRes.status).toBe(200);
    const dailyCompleted = (await dailyCompleteRes.json()) as CompletePayload;

    expect(dailyCompleted.summary.matchId).toBe(dailyMatch.matchId);
    expect(dailyCompleted.summary.correctCount).toBe(7);
    expect(dailyCompleted.summary.baseScore).toBe(expectedDailyTotal);
    expect(dailyCompleted.summary.skinBonusScore).toBe(0);
    expect(dailyCompleted.summary.totalScore).toBe(expectedDailyTotal);
    expect(dailyCompleted.summary.results).toHaveLength(7);
    // PO decision O5: Daily Challenge strictly suppresses rare examples
    expect(dailyCompleted.rareExamples).toEqual({});

    // 2. Full 7-prompt Casual Mode round-trip (UR skin -> transparent skin bonus + populated rareExamples)
    const casualCreateRes = await createMatchRoute(
      new NextRequest("http://localhost:3000/api/matches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "casual",
          theme: "christmas",
          equippedSkinId: "fixture-skin-mascot-crossover",
        }),
      })
    );
    expect(casualCreateRes.status).toBe(201);
    const casualMatch = (await casualCreateRes.json()) as CreatedMatchPayload;
    expect(casualMatch.skinBonusActive).toBe(true);

    let expectedCasualBase = 0;
    let expectedCasualBonus = 0;

    for (let i = 0; i < 7; i += 1) {
      const publicPrompt = casualMatch.prompts[i]!;
      const serverPrompt = promptLookup.get(publicPrompt.id)!;
      clockMs += 8_000;

      const tapInAnswer = serverPrompt.answers.find(
        (a) => a.rarityTier === "tap_in"
      )!;
      const answerRes = await answerMatchRoute(
        new NextRequest(
          `http://localhost:3000/api/matches/${casualMatch.matchId}/answer`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              promptId: publicPrompt.id,
              rawInput: tapInAnswer.canonicalName,
              timedOut: false,
            }),
          }
        ),
        { params: Promise.resolve({ matchId: casualMatch.matchId }) }
      );
      expect(answerRes.status).toBe(200);
      const evaluation = (await answerRes.json()) as AnswerEvaluationResult;

      if (i === 0) {
        // First non-half_field goal automatically upgrades tap_in -> inside_box (10 + 15 for the upgrade + 20% of 25 = 30)
        expect(evaluation.outcome).toBe("inside_box");
        expect(evaluation.upgradedFromTier).toBe("tap_in");
        expect(evaluation.basePoints).toBe(10);
        expect(evaluation.skinBonusPoints).toBe(20);
      } else {
        // Subsequent goals keep tap_in (10 + 20% = 12)
        expect(evaluation.outcome).toBe("tap_in");
        expect(evaluation.upgradedFromTier).toBeUndefined();
        expect(evaluation.basePoints).toBe(10);
        expect(evaluation.skinBonusPoints).toBe(2);
      }

      expectedCasualBase += evaluation.basePoints;
      expectedCasualBonus += evaluation.skinBonusPoints;

      if (i < 6) {
        const advanceRes = await advanceMatchRoute(
          new NextRequest(
            `http://localhost:3000/api/matches/${casualMatch.matchId}/advance`,
            { method: "POST" }
          ),
          { params: Promise.resolve({ matchId: casualMatch.matchId }) }
        );
        expect(advanceRes.status).toBe(200);
      }
    }

    const casualCompleteRes = await completeMatchRoute(
      new NextRequest(
        `http://localhost:3000/api/matches/${casualMatch.matchId}/complete`,
        { method: "POST" }
      ),
      { params: Promise.resolve({ matchId: casualMatch.matchId }) }
    );
    expect(casualCompleteRes.status).toBe(200);
    const casualCompleted = (await casualCompleteRes.json()) as CompletePayload;

    expect(casualCompleted.summary.baseScore).toBe(expectedCasualBase);
    expect(casualCompleted.summary.skinBonusScore).toBe(expectedCasualBonus);
    expect(casualCompleted.summary.totalScore).toBe(
      expectedCasualBase + expectedCasualBonus
    );
    expect(Object.keys(casualCompleted.rareExamples)).toHaveLength(7);
    for (const prompt of casualMatch.prompts) {
      expect(casualCompleted.rareExamples[prompt.id]?.tier).toBe("half_field");
    }
  });
});

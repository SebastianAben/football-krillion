import { describe, expect, it } from "vitest";
import { GOAL_TIER_BASE_POINTS, MATCH_CONFIG, type GoalTier } from "@/contracts/game";
import type { SkinDefinition } from "@/contracts/skins";
import { normalizeFootballText } from "@/engine/match/normalize";
import { SKIN_ROSTER } from "@/repositories/local/skinRoster";
import type {
  CuratedEntityRecord,
  CuratedPromptRecord,
  LoadedTriviaDataset,
} from "@/server/trivia/datasetLoader";
import {
  TriviaServiceError,
  createLocalServerStore,
  createServerTriviaService,
} from "@/server/trivia/serverTriviaService";

const DAILY_DEVICE = "14f8422c-53e9-4734-9b39-033bd511f232";

const EXTRA_TIME_RARE_SKIN: SkinDefinition = {
  id: "test-skin-extra-time",
  name: "Clockwork Fox (TEST)",
  category: "animal_jersey",
  rarity: "R",
  homageTag: "TEST",
  description: "Grants +2s extra time in Casual Mode.",
  isSeasonalChristmas: false,
  casualBonuses: [
    {
      type: "extra_time_seconds",
      value: 2,
      description: "+2s extra time in Casual Mode",
    },
  ],
  rig: SKIN_ROSTER[1]!.rig,
  shardConversionValue: 20,
};

function buildMultiPromptDataset(count = 16): LoadedTriviaDataset {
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
    const isFestive = i > count - 3;
    const promptId = `curated-prompt-${i}`;
    const answers = tiers.map((tier, tierIdx) => {
      const canonicalName = `Player ${i} ${tier.replace("_", " ")}`;
      const normalizedCanonical = normalizeFootballText(canonicalName);
      const alias = `p${i}t${tierIdx + 1}`;
      entities.push({
        id: `ent-${i}-${tierIdx + 1}`,
        canonicalName,
        normalizedCanonical,
        aliases: [alias],
        subtitle: "Europe · Forward",
        category: isFestive ? "christmas_special" : "player",
      });

      return {
        id: `${promptId}-ans-${tierIdx + 1}`,
        promptId,
        canonicalName,
        normalizedCanonical,
        aliases: [alias],
        rarityTier: tier,
        basePoints: GOAL_TIER_BASE_POINTS[tier],
        pickCount: [500, 200, 100, 40, 2][tierIdx]!,
        hintCountry: "England",
        hintEra: "2010s",
      };
    });

    prompts.push({
      id: promptId,
      promptText: `Prompt #${i}`,
      questionText: `Prompt #${i}`,
      cutoffNote: "Up to 2025/26",
      eraConstraint: "Up to 2025/26",
      category: isFestive ? "christmas_special" : "player",
      answerEntityType: "player",
      modePools: ["daily", "casual", "ranked"],
      scheduledDate: null,
      sourceNote: "Test Fixture",
      verifiedAt: "2026-12-10",
      packId: isFestive ? "christmas-special" : "curated-core",
      packLabel: isFestive ? "Winter Krillion Pack" : "Curated Core",
      hintMetadataAvailable: true,
      answers,
    });
  }

  return {
    prompts,
    entities,
    isSyntheticFallback: false,
  };
}

describe("serverTriviaService", () => {
  it("selects a deterministic 7-prompt Daily pack per UTC date and never leaks answers or rarity", () => {
    const dataset = buildMultiPromptDataset(16);
    let clockMs = Date.parse("2026-12-10T10:00:00.000Z");
    const serviceA = createServerTriviaService({
      dataset,
      store: createLocalServerStore({ persistFilePath: null }),
      now: () => clockMs,
    });
    const serviceB = createServerTriviaService({
      dataset,
      store: createLocalServerStore({ persistFilePath: null }),
      now: () => Date.parse("2026-12-10T18:00:00.000Z"),
    });

    const matchA = serviceA.createMatch({
      mode: "daily",
      clientId: DAILY_DEVICE,
      dailyDateUtc: "2026-12-10",
    });
    const matchB = serviceB.createMatch({
      mode: "daily",
      clientId: DAILY_DEVICE,
      dailyDateUtc: "2026-12-10",
    });
    clockMs = Date.parse("2026-12-11T00:00:00.000Z");
    const matchNextDay = serviceA.createMatch({
      mode: "daily",
      clientId: DAILY_DEVICE,
      dailyDateUtc: "2026-12-11",
    });

    expect(matchA.prompts).toHaveLength(MATCH_CONFIG.promptsPerMatch);
    expect(matchA.prompts.map((p) => p.id)).toEqual(
      matchB.prompts.map((p) => p.id)
    );
    expect(new Set(matchA.prompts.map((p) => p.id)).size).toBe(7);
    expect(matchA.prompts.map((p) => p.id)).not.toEqual(
      matchNextDay.prompts.map((p) => p.id)
    );

    // Zero answer/rarity/basePoints leakage in TriviaPromptPublic
    for (const prompt of matchA.prompts) {
      const record = prompt as unknown as Record<string, unknown>;
      expect("answers" in record).toBe(false);
      expect("rarityTier" in record).toBe(false);
      expect("basePoints" in record).toBe(false);
    }
  });

  it("enforces authoritative server deadlines (+1500ms tolerance passes, +2000ms forces miss 0 pts)", () => {
    const dataset = buildMultiPromptDataset(10);
    let clockMs = Date.parse("2026-12-10T12:00:00.000Z");

    const service = createServerTriviaService({
      dataset,
      store: createLocalServerStore({ persistFilePath: null }),
      now: () => clockMs,
      rng: () => 0.25,
    });

    const created = service.createMatch({ mode: "ranked" });
    const firstPromptId = created.prompts[0]!.id;
    const firstServerPrompt = dataset.prompts.find((p) => p.id === firstPromptId)!;
    const krillionAnswer = firstServerPrompt.answers.find(
      (a) => a.rarityTier === "half_field"
    )!;

    // Deadline = start + 3000ms preview + 25000ms answer = +28000ms
    const expectedDeadlineMs =
      clockMs + MATCH_CONFIG.previewDurationMs + MATCH_CONFIG.answerDurationMs;
    expect(Date.parse(created.answerDeadlineIso)).toBe(expectedDeadlineMs);

    const early = service.createMatch({ mode: "ranked" });
    const submission = { promptId: early.prompts[0]!.id, rawInput: "SYNTHETIC_FIXTURE" };
    clockMs = Date.parse(early.previewEndsAtIso) - 501;
    expect(() => service.evaluateAnswer(early.matchId, submission)).toThrow(
      expect.objectContaining({ statusCode: 409, code: "PREVIEW_ACTIVE" })
    );
    clockMs += 1;
    expect(service.evaluateAnswer(early.matchId, submission).timedOut).toBe(false);

    // Submit at +1500ms past deadline (exact latency tolerance boundary) -> PASSES
    clockMs = expectedDeadlineMs + MATCH_CONFIG.serverLatencyToleranceMs;
    const onTimeResult = service.evaluateAnswer(created.matchId, {
      promptId: firstPromptId,
      rawInput: krillionAnswer.canonicalName,
      timedOut: false,
    });
    expect(onTimeResult.isCorrect).toBe(true);
    expect(onTimeResult.timedOut).toBe(false);
    expect(onTimeResult.outcome).toBe("half_field");
    expect(onTimeResult.basePoints).toBe(100);
    expect(onTimeResult.skinBonusPoints).toBe(0);

    // Advance to prompt 2
    const advanced = service.advancePrompt(created.matchId);
    expect(advanced.currentPromptIndex).toBe(1);
    const secondPromptId = created.prompts[1]!.id;
    const secondServerPrompt = dataset.prompts.find(
      (p) => p.id === secondPromptId
    )!;
    const secondKrillion = secondServerPrompt.answers.find(
      (a) => a.rarityTier === "half_field"
    )!;

    // Submit at +2000ms past deadline (>1500ms tolerance) with valid answer & timedOut=false -> FORCED MISS!
    clockMs = Date.parse(advanced.answerDeadlineIso) + 2000;
    const expiredResult = service.evaluateAnswer(created.matchId, {
      promptId: secondPromptId,
      rawInput: secondKrillion.canonicalName,
      timedOut: false,
    });
    expect(expiredResult.isCorrect).toBe(false);
    expect(expiredResult.timedOut).toBe(true);
    expect(expiredResult.outcome).toBe("miss");
    expect(expiredResult.basePoints).toBe(0);
    expect(expiredResult.skinBonusPoints).toBe(0);
    expect(expiredResult.totalPoints).toBe(0);
  });

  it("enforces strict 0-bonus, null-hint, and no extra time in Daily and Ranked even with UR/SSR/R skins", () => {
    const dataset = buildMultiPromptDataset(10);
    let clockMs = Date.parse("2026-12-10T12:00:00.000Z");
    const allSkins = [...SKIN_ROSTER, EXTRA_TIME_RARE_SKIN];

    for (const mode of ["daily", "ranked"] as const) {
      const service = createServerTriviaService({
        dataset,
        skins: allSkins,
        store: createLocalServerStore({ persistFilePath: null }),
        now: () => clockMs,
      });

      // Test extra_time_seconds skin rejected in Daily/Ranked
      const extraTimeMatch = service.createMatch({
        mode,
        clientId: DAILY_DEVICE,
        equippedSkinId: EXTRA_TIME_RARE_SKIN.id,
      });
      expect(extraTimeMatch.answerDurationMs).toBe(MATCH_CONFIG.answerDurationMs);
      expect(extraTimeMatch.skinBonusActive).toBe(false);

      // Test SSR hint skin rejected in Daily/Ranked
      const ssrMatch = service.createMatch({
        mode,
        clientId: "fd08f555-0c6d-42cc-9e2c-06a771647cbb",
        equippedSkinId: "fixture-skin-team-entity",
      });
      const hint = service.requestHint(ssrMatch.matchId, ssrMatch.prompts[0]!.id, "fd08f555-0c6d-42cc-9e2c-06a771647cbb");
      expect(hint).toBeNull();

      // Test UR score_percent + rarity_upgrade_once rejected in Daily/Ranked
      const urMatch = service.createMatch({
        mode,
        clientId: "bf340150-aef4-4e68-bfe0-eb754ca156a1",
        equippedSkinId: "fixture-skin-mascot-crossover",
      });
      const firstPrompt = dataset.prompts.find(
        (p) => p.id === urMatch.prompts[0]!.id
      )!;
      const tapIn = firstPrompt.answers.find((a) => a.rarityTier === "tap_in")!;
      clockMs = Date.parse(urMatch.previewEndsAtIso);
      const evaluation = service.evaluateAnswer(urMatch.matchId, {
        promptId: firstPrompt.id,
        rawInput: tapIn.canonicalName,
      }, "bf340150-aef4-4e68-bfe0-eb754ca156a1");
      expect(evaluation.outcome).toBe("tap_in");
      expect(evaluation.upgradedFromTier).toBeUndefined();
      expect(evaluation.basePoints).toBe(10);
      expect(evaluation.skinBonusPoints).toBe(0);
      expect(evaluation.totalPoints).toBe(10);
    }
  });

  it("applies Casual extra_time_seconds, match_hint, score_percent, and automatic UR rarity_upgrade_once", () => {
    const dataset = buildMultiPromptDataset(16);
    let clockMs = Date.parse("2026-12-10T12:00:00.000Z");
    const allSkins = [...SKIN_ROSTER, EXTRA_TIME_RARE_SKIN];
    const service = createServerTriviaService({
      dataset,
      skins: allSkins,
      store: createLocalServerStore({ persistFilePath: null }),
      now: () => clockMs,
      rng: () => 0.5,
    });

    // 1. extra_time_seconds (+2s -> 27000ms)
    const extraMatch = service.createMatch({
      mode: "casual",
      equippedSkinId: EXTRA_TIME_RARE_SKIN.id,
    });
    expect(extraMatch.answerDurationMs).toBe(27_000);
    expect(Date.parse(extraMatch.answerDeadlineIso)).toBe(clockMs + 3000 + 27_000);

    // 2. SSR match_hint (rejected during preview without consuming, allowed once during answering) + 15% score bonus
    const ssrMatch = service.createMatch({
      mode: "casual",
      equippedSkinId: "fixture-skin-team-entity",
    });
    expect(() =>
      service.requestHint(ssrMatch.matchId, ssrMatch.prompts[0]!.id)
    ).toThrow(expect.objectContaining({ statusCode: 409, code: "PREVIEW_ACTIVE" }));
    clockMs = Date.parse(ssrMatch.previewEndsAtIso);
    const firstHint = service.requestHint(
      ssrMatch.matchId,
      ssrMatch.prompts[0]!.id
    );
    expect(firstHint).toEqual({ text: expect.stringMatching(/^Initials /) });
    // The same question repeats its hint, in case the answer got lost. The next question has none left.
    const secondHint = service.requestHint(
      ssrMatch.matchId,
      ssrMatch.prompts[0]!.id
    );
    expect(secondHint).toEqual(firstHint);
    service.evaluateAnswer(ssrMatch.matchId, { promptId: ssrMatch.prompts[0]!.id, rawInput: "no such answer" });
    clockMs = Date.parse(service.advancePrompt(ssrMatch.matchId).previewEndsAtIso);
    expect(service.requestHint(ssrMatch.matchId, ssrMatch.prompts[1]!.id)).toBeNull();

    // 3. UR automatic 1x rarity_upgrade_once + 20% score_percent
    const urMatch = service.createMatch({
      mode: "casual",
      equippedSkinId: "fixture-skin-mascot-crossover",
    });
    const prompt1 = dataset.prompts.find(
      (p) => p.id === urMatch.prompts[0]!.id
    )!;
    const tapIn1 = prompt1.answers.find((a) => a.rarityTier === "tap_in")!;
    clockMs = Date.parse(urMatch.previewEndsAtIso);
    const eval1 = service.evaluateAnswer(urMatch.matchId, {
      promptId: prompt1.id,
      rawInput: tapIn1.canonicalName,
    });
    // The answer is worth 10. The skin adds the upgrade to inside_box (15) and 20% of 25 (5).
    expect(eval1.outcome).toBe("inside_box");
    expect(eval1.upgradedFromTier).toBe("tap_in");
    expect(eval1.basePoints).toBe(10);
    expect(eval1.skinBonusPoints).toBe(20);
    expect(eval1.totalPoints).toBe(30);

    // Next prompt does NOT upgrade again (charge consumed), still gets +20% score bonus
    const advanced = service.advancePrompt(urMatch.matchId);
    clockMs = Date.parse(advanced.previewEndsAtIso);
    const prompt2 = dataset.prompts.find(
      (p) => p.id === urMatch.prompts[1]!.id
    )!;
    const outside2 = prompt2.answers.find(
      (a) => a.rarityTier === "outside_box"
    )!;
    const eval2 = service.evaluateAnswer(urMatch.matchId, {
      promptId: prompt2.id,
      rawInput: outside2.canonicalName,
    });
    expect(eval2.outcome).toBe("outside_box");
    expect(eval2.upgradedFromTier).toBeUndefined();
    expect(eval2.basePoints).toBe(50);
    expect(eval2.skinBonusPoints).toBe(10);
    expect(eval2.totalPoints).toBe(60);
  });

  it("enforces anti-spoiler rareExamples ({} in Daily, populated in Casual & Ranked) and records reports + pick counts", () => {
    const dataset = buildMultiPromptDataset(16);
    const store = createLocalServerStore({ persistFilePath: null });
    let clockMs = Date.parse("2026-12-10T12:00:00.000Z");
    const service = createServerTriviaService({
      dataset,
      store,
      now: () => clockMs,
    });

    const dailyMatch = service.createMatch({
      mode: "daily",
      clientId: DAILY_DEVICE,
      dailyDateUtc: "2026-12-10",
    });
    const dailyComplete = service.completeMatch(dailyMatch.matchId, { forfeit: true }, DAILY_DEVICE);
    expect(dailyComplete.rareExamples).toEqual({});

    for (const mode of ["casual", "ranked"] as const) {
      const match = service.createMatch({ mode });
      const firstPrompt = dataset.prompts.find(
        (p) => p.id === match.prompts[0]!.id
      )!;
      const krillion = firstPrompt.answers.find(
        (a) => a.rarityTier === "half_field"
      )!;

      const beforePickCount = store.getPickCount(
        firstPrompt.id,
        krillion.normalizedCanonical,
        krillion.pickCount
      );
      clockMs = Date.parse(match.previewEndsAtIso);
      const evaluation = service.evaluateAnswer(match.matchId, {
        promptId: firstPrompt.id,
        rawInput: krillion.aliases[0]!,
      });
      const afterPickCount = store.getPickCount(
        firstPrompt.id,
        krillion.normalizedCanonical,
        krillion.pickCount
      );
      expect(afterPickCount).toBe(beforePickCount + 1);
      expect(evaluation.communityPickPercentage).not.toBeNull();

      const completed = service.completeMatch(match.matchId, { forfeit: true });
      expect(Object.keys(completed.rareExamples)).toHaveLength(7);
      expect(completed.rareExamples[firstPrompt.id]).toEqual({
        canonicalName: krillion.canonicalName,
        tier: "half_field",
      });
    }

    // Missing answer report requires match ownership credential
    expect(() =>
      service.reportMissingAnswer({
        matchId: dailyMatch.matchId,
        promptId: dailyMatch.prompts[0]!.id,
        answer: "Zinedine Zidane",
        note: "Scored in 2002 final",
      })
    ).toThrow(expect.objectContaining({ statusCode: 403, code: "FORBIDDEN" }));

    const savedReport = service.reportMissingAnswer(
      {
        matchId: dailyMatch.matchId,
        promptId: dailyMatch.prompts[0]!.id,
        answer: "Zinedine Zidane",
        note: "Scored in 2002 final",
      },
      DAILY_DEVICE
    );
    expect(savedReport.ok).toBe(true);
    expect(store.listMissingAnswerReports()).toHaveLength(1);

    // Rejects unknown match with 404 TriviaServiceError
    expect(() => service.completeMatch("does-not-exist")).toThrowError(
      TriviaServiceError
    );
  });

  it.each(["casual", "ranked"] as const)(
    "prioritizes available festive prompts in %s at Christmas",
    (mode) => {
      const fixture = buildMultiPromptDataset(16);
      // Daily exclusions vary by UTC date. Reserve all three festive prompts
      // for this pool so the test isolates Christmas selection.
      const dataset: LoadedTriviaDataset = {
        ...fixture,
        prompts: fixture.prompts.map((prompt) =>
          prompt.category === "christmas_special"
            ? { ...prompt, modePools: ["casual", "ranked"] }
            : prompt
        ),
      };
      const service = createServerTriviaService({
        dataset,
        store: createLocalServerStore({ persistFilePath: null }),
        rng: () => 0.1,
      });
      const match = service.createMatch({ mode, theme: "christmas" });
      expect(match.prompts).toHaveLength(7);
      expect(match.prompts.filter((p) => p.category === "christmas_special"))
        .toHaveLength(3);
    }
  );
});

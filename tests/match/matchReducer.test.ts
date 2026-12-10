import { describe, expect, it } from "vitest";
import {
  GOAL_ANIMATIONS,
  GOAL_OUTCOME_BASE_POINTS,
  MATCH_CONFIG,
  type GoalOutcome,
} from "@/contracts/game";
import type { AnswerEvaluationResult, TriviaPromptPublic } from "@/contracts/trivia";
import {
  GOAL_OUTCOME_SHARE_SYMBOLS,
  SYNTHETIC_ENTITY_CATALOG,
  computeRemainingMs,
  computeRemainingProgress,
  createInitialMatchState,
  formatMatchShareText,
  matchReducer,
  rankAutocompleteSuggestions,
  toContractMatchState,
} from "@/engine/match";
import { createLocalTriviaRepository } from "@/repositories/local/localTriviaRepository";
import {
  SYNTHETIC_FIXTURE_PROMPTS,
  SYNTHETIC_FIXTURE_SKINS,
} from "@/repositories/local/syntheticFixtures";

const PUBLIC_FIXTURE_PROMPTS: readonly TriviaPromptPublic[] =
  SYNTHETIC_FIXTURE_PROMPTS.map((p) => ({
    id: p.id,
    promptText: p.promptText,
    category: p.category,
    eraConstraint: p.eraConstraint,
    packId: p.packId,
    packLabel: p.packLabel,
    hintMetadataAvailable: p.hintMetadataAvailable,
    isSyntheticFixture: p.isSyntheticFixture,
  }));

function makeEvalResult(
  promptIndex: number,
  outcome: GoalOutcome,
  matchedCanonicalName: string | null = "Secret Footballer"
): AnswerEvaluationResult {
  const prompt = PUBLIC_FIXTURE_PROMPTS[promptIndex]!;
  const basePoints = GOAL_OUTCOME_BASE_POINTS[outcome];
  return {
    promptId: prompt.id,
    promptIndex,
    isCorrect: outcome !== "miss",
    normalizedInput: outcome === "miss" ? "wrong" : "secret footballer",
    matchedCanonicalName: outcome === "miss" ? null : matchedCanonicalName,
    outcome,
    basePoints,
    skinBonusPoints: 0,
    totalPoints: basePoints,
    communityPickPercentage: outcome === "miss" ? null : 4.2,
    animationId: "tap_in_back_post",
    timedOut: false,
    evaluatedAtIso: "2026-12-10T12:00:00.000Z",
  };
}

describe("deadline timer helpers", () => {
  it("computes exact remaining ms and clamped progress without drift", () => {
    expect(computeRemainingMs(13000, 10000)).toBe(3000);
    expect(computeRemainingMs(13000, 12999)).toBe(1);
    expect(computeRemainingMs(13000, 13000)).toBe(0);
    expect(computeRemainingMs(13000, 15000)).toBe(0);
    expect(computeRemainingMs(null, 10000)).toBe(0);

    expect(computeRemainingProgress(13000, 3000, 10000)).toBe(1);
    expect(computeRemainingProgress(13000, 3000, 11500)).toBe(0.5);
    expect(computeRemainingProgress(13000, 3000, 14000)).toBe(0);
  });
});

describe("matchReducer — full 7-prompt lifecycle", () => {
  it("runs a complete 7-prompt Ranked match from idle -> preview -> answering -> revealing -> summary with 0 skin bonus", () => {
    const urSkin = SYNTHETIC_FIXTURE_SKINS.find((s) => s.rarity === "UR")!;
    expect(urSkin).toBeDefined();

    let state = createInitialMatchState({
      mode: "ranked",
      theme: "matchday",
      equippedSkin: urSkin,
    });
    expect(state.phase).toBe("idle");

    let nowMs = 1_000_000;
    state = matchReducer(state, {
      type: "START_MATCH",
      matchId: "ranked-match-1",
      mode: "ranked",
      theme: "matchday",
      prompts: PUBLIC_FIXTURE_PROMPTS,
      equippedSkin: urSkin,
      nowMs,
    });

    expect(state.phase).toBe("preview");
    expect(state.currentPromptIndex).toBe(0);
    expect(state.totalPrompts).toBe(7);
    expect(state.skinBonusActive).toBe(false);
    expect(state.phaseDeadlineAtMs).toBe(nowMs + MATCH_CONFIG.previewDurationMs);
    expect(state.answerDurationMs).toBe(MATCH_CONFIG.answerDurationMs);
    expect(state.pendingStageCommand).toEqual({
      type: "SET_PHASE",
      phase: "preview",
      timeRemainingMs: MATCH_CONFIG.previewDurationMs,
    });

    const outcomes: readonly GoalOutcome[] = [
      "tap_in",
      "inside_box",
      "outside_box",
      "screamer",
      "half_field",
      "miss", // via timeout
      "half_field",
    ];

    let prevVariant: number | null = null;
    const deterministicRng = () => 0.1;

    for (let i = 0; i < 7; i += 1) {
      expect(state.phase).toBe("preview");
      expect(state.currentPromptIndex).toBe(i);

      nowMs += MATCH_CONFIG.previewDurationMs;
      state = matchReducer(state, { type: "BEGIN_ANSWERING", nowMs });
      expect(state.phase).toBe("answering");
      expect(state.phaseDeadlineAtMs).toBe(nowMs + 25000);

      // USE_HINT must be ignored in Ranked
      const afterHintAttempt = matchReducer(state, {
        type: "USE_HINT",
        hintText: "Should not activate",
      });
      expect(afterHintAttempt.hintUsed).toBe(false);
      expect(afterHintAttempt.activeHint).toBeNull();

      nowMs += 5000;
      const outcome = outcomes[i]!;
      if (i === 5) {
        state = matchReducer(state, {
          type: "TIMEOUT_PROMPT",
          nowMs,
          rng: deterministicRng,
        });
        expect(state.lastResult?.timedOut).toBe(true);
        expect(state.lastResult?.outcome).toBe("miss");
      } else {
        state = matchReducer(state, {
          type: "SUBMIT_ANSWER",
          evaluation: makeEvalResult(i, outcome, `Secret Answer ${i + 1}`),
          nowMs,
          rng: deterministicRng,
        });
        expect(state.lastResult?.timedOut).toBe(false);
        expect(state.lastResult?.outcome).toBe(outcome);
      }

      expect(state.phase).toBe("revealing");
      expect(state.lastResult?.skinBonusPoints).toBe(0);
      expect(state.lastResult?.upgradedFromTier).toBeUndefined();

      const anim = GOAL_ANIMATIONS[state.lastResult!.animationId];
      expect(anim.outcome).toBe(outcome);
      if (prevVariant !== null) {
        expect(anim.variant).not.toBe(prevVariant);
      }
      prevVariant = anim.variant;

      expect(state.pendingStageCommand).toEqual({
        type: "PLAY_ANIMATION",
        animationId: anim.id,
        outcome,
        pointsAwarded: GOAL_OUTCOME_BASE_POINTS[outcome],
        skinBonusPoints: 0,
      });

      nowMs += anim.durationMs;
      state = matchReducer(state, { type: "ADVANCE_PROMPT", nowMs });
    }

    expect(state.phase).toBe("summary");
    expect(state.results).toHaveLength(7);
    // 10 + 25 + 50 + 75 + 100 + 0 + 100 = 360
    expect(state.baseScore).toBe(360);
    expect(state.skinBonusScore).toBe(0);
    expect(state.totalScore).toBe(360);
    expect(state.summary).not.toBeNull();
    expect(state.summary?.correctCount).toBe(6);
    expect(state.summary?.maxBaseScore).toBe(700);
    expect(state.summary?.skinBonusActive).toBe(false);
    expect(state.summary?.krillCoinsEarned).toBeGreaterThan(0);

    // Share text must be spoiler-free and show Ranked title + Base / 700
    expect(state.shareText).toContain("Football Krillion — Ranked Mode");
    expect(state.shareText).toContain("360 / 700");
    expect(state.shareText).toContain("3 Screamer+");
    expect(state.shareText).toContain("2 Half Field Shots");
    expect(state.shareText).not.toContain("Secret Answer");
  });

  it("applies Casual UR rarity_upgrade_once once (never on miss) and transparent +20% score bonus", () => {
    const urSkin = SYNTHETIC_FIXTURE_SKINS.find((s) => s.rarity === "UR")!;
    let state = matchReducer(createInitialMatchState(), {
      type: "START_MATCH",
      matchId: "casual-ur-1",
      mode: "casual",
      theme: "christmas",
      prompts: PUBLIC_FIXTURE_PROMPTS,
      equippedSkin: urSkin,
      nowMs: 10_000,
    });

    // Prompt 1: timeout miss MUST NOT consume rarity upgrade
    state = matchReducer(state, { type: "BEGIN_ANSWERING", nowMs: 13_000 });
    state = matchReducer(state, {
      type: "TIMEOUT_PROMPT",
      nowMs: 38_000,
      rng: () => 0.2,
    });
    expect(state.lastResult?.outcome).toBe("miss");
    expect(state.rarityUpgradeUsed).toBe(false);
    expect(state.totalScore).toBe(0);

    // Prompt 2: tap_in upgrades to inside_box (25 base + 20% = 5 bonus -> 30 total)
    state = matchReducer(state, { type: "ADVANCE_PROMPT", nowMs: 40_000 });
    state = matchReducer(state, { type: "BEGIN_ANSWERING", nowMs: 43_000 });
    state = matchReducer(state, {
      type: "SUBMIT_ANSWER",
      evaluation: makeEvalResult(1, "tap_in", "Manchester United"),
      nowMs: 47_000,
      rng: () => 0.2,
    });
    expect(state.rarityUpgradeUsed).toBe(true);
    expect(state.lastResult?.upgradedFromTier).toBe("tap_in");
    expect(state.lastResult?.outcome).toBe("inside_box");
    expect(state.lastResult?.basePoints).toBe(25);
    expect(state.lastResult?.skinBonusPoints).toBe(5);
    expect(state.lastResult?.totalPoints).toBe(30);

    // Prompt 3: tap_in does NOT upgrade again (already used), gets 10 base + 2 bonus = 12
    state = matchReducer(state, { type: "ADVANCE_PROMPT", nowMs: 50_000 });
    state = matchReducer(state, { type: "BEGIN_ANSWERING", nowMs: 53_000 });
    state = matchReducer(state, {
      type: "SUBMIT_ANSWER",
      evaluation: makeEvalResult(2, "tap_in", "Brazil"),
      nowMs: 57_000,
      rng: () => 0.2,
    });
    expect(state.lastResult?.upgradedFromTier).toBeUndefined();
    expect(state.lastResult?.outcome).toBe("tap_in");
    expect(state.lastResult?.basePoints).toBe(10);
    expect(state.lastResult?.skinBonusPoints).toBe(2);
    expect(state.lastResult?.totalPoints).toBe(12);
    expect(state.baseScore).toBe(35);
    expect(state.skinBonusScore).toBe(7);
    expect(state.totalScore).toBe(42);
  });

  it("allows 1x USE_HINT in Casual Mode with SSR skin and blocks a second use", () => {
    const ssrSkin = SYNTHETIC_FIXTURE_SKINS.find((s) => s.rarity === "SSR")!;
    let state = matchReducer(createInitialMatchState(), {
      type: "START_MATCH",
      matchId: "casual-ssr-1",
      mode: "casual",
      theme: "matchday",
      prompts: PUBLIC_FIXTURE_PROMPTS,
      equippedSkin: ssrSkin,
      nowMs: 1_000,
    });
    state = matchReducer(state, { type: "BEGIN_ANSWERING", nowMs: 4_000 });

    state = matchReducer(state, {
      type: "USE_HINT",
      hintText: "Country: France · Era: 2020s",
    });
    expect(state.hintUsed).toBe(true);
    expect(state.activeHint).toEqual({
      promptId: PUBLIC_FIXTURE_PROMPTS[0]!.id,
      hintText: "Country: France · Era: 2020s",
    });

    // Second hint attempt cannot overwrite or reactivate
    const secondAttempt = matchReducer(state, {
      type: "USE_HINT",
      hintText: "Another hint",
    });
    expect(secondAttempt).toBe(state);
  });

  it("resets cleanly on ABORT_MATCH and RESET_TO_LOBBY while emitting RESET_STAGE", () => {
    const started = matchReducer(createInitialMatchState(), {
      type: "START_MATCH",
      matchId: "abort-test",
      mode: "daily",
      theme: "christmas",
      prompts: PUBLIC_FIXTURE_PROMPTS,
      equippedSkin: null,
      nowMs: 1_000,
      dailyDateUtc: "2026-12-10",
    });
    expect(started.phase).toBe("preview");

    const aborted = matchReducer(started, { type: "ABORT_MATCH" });
    expect(aborted.phase).toBe("idle");
    expect(aborted.matchId).toBeNull();
    expect(aborted.results).toEqual([]);
    expect(aborted.pendingStageCommand).toEqual({ type: "RESET_STAGE" });

    const reset = matchReducer(started, { type: "RESET_TO_LOBBY" });
    expect(reset.phase).toBe("idle");
    expect(reset.pendingStageCommand).toEqual({ type: "RESET_STAGE" });
  });

  it("integrates end-to-end with localTriviaRepository and client-safe autocomplete aliases", async () => {
    const triviaRepo = createLocalTriviaRepository();
    const pack = await triviaRepo.getDailyPack("2026-12-10");
    expect(pack).toHaveLength(7);

    // Prompt 1 (player): query "Odegaard" -> resolves Martin Ødegaard (half_field)
    const p1Suggestions = rankAutocompleteSuggestions(
      "Odegaard",
      SYNTHETIC_ENTITY_CATALOG,
      { category: pack[0]!.category }
    );
    expect(p1Suggestions[0]?.entity.canonicalName).toBe("Martin Ødegaard");

    // Prompt 2 (club): query "St. Etienne" -> resolves AS Saint-Étienne (screamer)
    const p2Suggestions = rankAutocompleteSuggestions(
      "St. Etienne",
      SYNTHETIC_ENTITY_CATALOG,
      { category: pack[1]!.category }
    );
    expect(p2Suggestions[0]?.entity.canonicalName).toBe("AS Saint-Étienne");

    let state = matchReducer(createInitialMatchState(), {
      type: "START_MATCH",
      matchId: "integration-daily-1",
      mode: "daily",
      theme: "christmas",
      prompts: pack,
      equippedSkin: SYNTHETIC_FIXTURE_SKINS[3]!,
      nowMs: 1_000,
      dailyDateUtc: "2026-12-10",
    });

    state = matchReducer(state, { type: "BEGIN_ANSWERING", nowMs: 4_000 });
    const eval1 = await triviaRepo.evaluateAnswer({
      matchId: "integration-daily-1",
      mode: "daily",
      promptId: pack[0]!.id,
      promptIndex: 0,
      rawInput: p1Suggestions[0]!.entity.canonicalName,
      submittedAtMs: 7_000,
      equippedSkinId: SYNTHETIC_FIXTURE_SKINS[3]!.id,
    });
    state = matchReducer(state, {
      type: "SUBMIT_ANSWER",
      evaluation: eval1,
      nowMs: 7_000,
      rng: () => 0.3,
    });

    expect(state.lastResult?.outcome).toBe("half_field");
    expect(state.lastResult?.basePoints).toBe(100);
    expect(state.lastResult?.skinBonusPoints).toBe(0);
    expect(toContractMatchState(state)?.phase).toBe("celebrating");

    state = matchReducer(state, { type: "ADVANCE_PROMPT", nowMs: 10_500 });
    state = matchReducer(state, { type: "BEGIN_ANSWERING", nowMs: 13_500 });
    const eval2 = await triviaRepo.evaluateAnswer({
      matchId: "integration-daily-1",
      mode: "daily",
      promptId: pack[1]!.id,
      promptIndex: 1,
      rawInput: p2Suggestions[0]!.entity.canonicalName,
      submittedAtMs: 16_000,
      equippedSkinId: SYNTHETIC_FIXTURE_SKINS[3]!.id,
    });
    state = matchReducer(state, {
      type: "SUBMIT_ANSWER",
      evaluation: eval2,
      nowMs: 16_000,
      rng: () => 0.3,
    });

    expect(state.lastResult?.outcome).toBe("screamer");
    expect(state.baseScore).toBe(175);
    expect(state.skinBonusScore).toBe(0);
  });
});

describe("formatMatchShareText", () => {
  it("formats Daily Challenge and Casual Mode share cards transparently without leaking answers", () => {
    const results: readonly AnswerEvaluationResult[] = [
      makeEvalResult(0, "tap_in", "Kylian Mbappé"),
      makeEvalResult(1, "inside_box", "FC Barcelona"),
      makeEvalResult(2, "outside_box", "Argentina"),
      makeEvalResult(3, "screamer", "Arsène Wenger"),
      makeEvalResult(4, "half_field", "Estádio do Maracanã"),
      makeEvalResult(5, "miss", null),
      makeEvalResult(6, "screamer", "FIFA Puskás Award"),
    ];

    const expectedStrip = [
      GOAL_OUTCOME_SHARE_SYMBOLS.tap_in,
      GOAL_OUTCOME_SHARE_SYMBOLS.inside_box,
      GOAL_OUTCOME_SHARE_SYMBOLS.outside_box,
      GOAL_OUTCOME_SHARE_SYMBOLS.screamer,
      GOAL_OUTCOME_SHARE_SYMBOLS.half_field,
      GOAL_OUTCOME_SHARE_SYMBOLS.miss,
      GOAL_OUTCOME_SHARE_SYMBOLS.screamer,
    ].join("");

    const dailyText = formatMatchShareText({
      matchId: "daily-1",
      mode: "daily",
      totalPrompts: 7,
      correctCount: 6,
      baseScore: 335,
      skinBonusScore: 0,
      totalScore: 335,
      maxBaseScore: 700,
      skinBonusActive: false,
      equippedSkinId: null,
      krillCoinsEarned: 53,
      gachaTicketsEarned: 0,
      results,
      dailyDateUtc: "2026-12-10",
      completedAtIso: "2026-12-10T12:10:00.000Z",
    });

    expect(dailyText).toContain("Football Krillion — Daily Challenge (2026-12-10)");
    expect(dailyText).toContain(expectedStrip);
    expect(dailyText).toContain("335 / 700");
    expect(dailyText).toContain("3 Screamer+");
    expect(dailyText).toContain("1 Half Field Shot");
    expect(dailyText).not.toContain("Mbappé");
    expect(dailyText).not.toContain("Barcelona");

    const casualText = formatMatchShareText({
      matchId: "casual-1",
      mode: "casual",
      totalPrompts: 7,
      correctCount: 6,
      baseScore: 335,
      skinBonusScore: 67,
      totalScore: 402,
      maxBaseScore: 700,
      skinBonusActive: true,
      equippedSkinId: "fixture-skin-mascot-crossover",
      krillCoinsEarned: 53,
      gachaTicketsEarned: 0,
      results,
      dailyDateUtc: null,
      completedAtIso: "2026-12-10T12:10:00.000Z",
    });

    expect(casualText).toContain("Football Krillion — Casual Mode");
    expect(casualText).toContain(expectedStrip);
    expect(casualText).toContain("402 pts");
    expect(casualText).toContain("335 Base + 67 Skin bonus");
  });
});

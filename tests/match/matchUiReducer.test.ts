import { beforeEach, describe, expect, it } from "vitest";
import { GOAL_ANIMATIONS, type GoalOutcome } from "@/contracts/game";
import type { AnswerEvaluationResult } from "@/contracts/trivia";
import {
  bannerKForStage,
  resolveBannerTitle,
} from "@/components/match/bannerFit";
import {
  createInitialMatchUiState,
  matchUiReducer,
} from "@/components/match/matchUiReducer";
import { computeCountdownSeconds } from "@/components/match/useDeadlineClock";
import {
  createInitialMatchState,
  formatMatchShareText,
  matchReducer,
} from "@/engine/match";
import {
  LOCAL_REPORTS_STORAGE_KEY,
  SYNTHETIC_FIXTURE_PROMPTS,
  SYNTHETIC_FIXTURE_SKINS,
  createLocalTriviaRepository,
} from "@/repositories/local";

describe("PB02 Check 1 — matchUiReducer transitions, races & double-advance guard", () => {
  it("walks every beat from lobby -> starting -> preview -> answering -> reveal -> finishing -> summary", () => {
    let state = createInitialMatchUiState();
    expect(state.beat).toBe("lobby");

    state = matchUiReducer(state, { type: "KICK_OFF_REQUESTED" });
    expect(state.beat).toBe("starting");

    state = matchUiReducer(state, { type: "MATCH_STARTED", totalPrompts: 2 });
    expect(state.beat).toBe("preview");
    expect(state.promptIndex).toBe(0);

    // Prompt 1
    state = matchUiReducer(state, { type: "PREVIEW_ENDED", promptIndex: 0 });
    expect(state.beat).toBe("answering_typing");
    expect(state.kickoffPlateVisible).toBe(true);

    state = matchUiReducer(state, { type: "HIDE_KICKOFF_PLATE" });
    expect(state.kickoffPlateVisible).toBe(false);

    state = matchUiReducer(state, {
      type: "LOCK_IN_STARTED",
      promptIndex: 0,
      rawInput: "Kylian Mbappé",
    });
    expect(state.beat).toBe("answering_submitting");
    expect(state.pendingSubmissionText).toBe("Kylian Mbappé");

    state = matchUiReducer(state, {
      type: "SUBMIT_RETRYING",
      attempt: 1,
      message: "Connection lost — retrying…",
    });
    expect(state.submitRetryCount).toBe(1);
    expect(state.submitError).toBe("Connection lost — retrying…");

    state = matchUiReducer(state, {
      type: "ANSWER_SUBMITTED",
      promptIndex: 0,
      isCorrect: true,
    });
    expect(state.beat).toBe("reveal_awaiting_impact");
    expect(state.verdictOutcome).toBe("correct");

    state = matchUiReducer(state, {
      type: "STAGE_IMPACT",
      promptIndex: 0,
      nowPerfMs: 1000,
    });
    expect(state.beat).toBe("reveal_playing");
    expect(state.impactAtPerfMs).toBe(1000);

    state = matchUiReducer(state, {
      type: "STAGE_COMPLETE",
      promptIndex: 0,
      nowPerfMs: 2200,
    });
    expect(state.beat).toBe("reveal_holding");
    expect(state.holdPaused).toBe(false);
    expect(state.holdRemainingMs).toBe(2000);

    // Menu pauses hold and resumes with remaining time
    state = matchUiReducer(state, {
      type: "SET_MENU_OPEN",
      open: true,
      nowPerfMs: 2700,
    });
    expect(state.holdPaused).toBe(true);
    expect(state.holdRemainingMs).toBe(1500);

    state = matchUiReducer(state, {
      type: "SET_MENU_OPEN",
      open: false,
      nowPerfMs: 3700,
    });
    expect(state.holdPaused).toBe(false);
    expect(state.holdStartedAtPerfMs).toBe(3700);
    expect(state.holdRemainingMs).toBe(1500);

    // Advance to prompt 2
    state = matchUiReducer(state, { type: "ADVANCE_REQUESTED", promptIndex: 0 });
    expect(state.beat).toBe("preview");
    expect(state.promptIndex).toBe(1);

    // Prompt 2 via timeout -> finishing -> summary
    state = matchUiReducer(state, { type: "PREVIEW_ENDED", promptIndex: 1 });
    state = matchUiReducer(state, { type: "TIMED_OUT", promptIndex: 1 });
    expect(state.beat).toBe("reveal_awaiting_impact");
    expect(state.verdictOutcome).toBe("timeout");

    state = matchUiReducer(state, {
      type: "STAGE_COMPLETE",
      promptIndex: 1,
      nowPerfMs: 5000,
    });
    expect(state.beat).toBe("reveal_holding");

    state = matchUiReducer(state, { type: "ADVANCE_REQUESTED", promptIndex: 1 });
    expect(state.beat).toBe("finishing");

    state = matchUiReducer(state, { type: "MATCH_COMPLETED" });
    expect(state.beat).toBe("summary");
  });

  it("handles ANSWER_SUBMITTED vs TIMED_OUT races cleanly (first event wins)", () => {
    let base = matchUiReducer(createInitialMatchUiState(), {
      type: "MATCH_STARTED",
      totalPrompts: 7,
    });
    base = matchUiReducer(base, { type: "PREVIEW_ENDED", promptIndex: 0 });

    // Case A: Lock-in in flight when deadline hits -> TIMED_OUT is ignored
    const submitting = matchUiReducer(base, {
      type: "LOCK_IN_STARTED",
      promptIndex: 0,
      rawInput: "Mesut Özil",
    });
    const afterTimeoutWhileSubmitting = matchUiReducer(submitting, {
      type: "TIMED_OUT",
      promptIndex: 0,
    });
    expect(afterTimeoutWhileSubmitting).toBe(submitting);
    expect(afterTimeoutWhileSubmitting.beat).toBe("answering_submitting");

    const afterVerdict = matchUiReducer(afterTimeoutWhileSubmitting, {
      type: "ANSWER_SUBMITTED",
      promptIndex: 0,
      isCorrect: true,
    });
    expect(afterVerdict.beat).toBe("reveal_awaiting_impact");
    expect(afterVerdict.verdictOutcome).toBe("correct");

    // Case B: TIMED_OUT arrives first -> subsequent ANSWER_SUBMITTED is ignored
    const timedOut = matchUiReducer(base, {
      type: "TIMED_OUT",
      promptIndex: 0,
    });
    expect(timedOut.beat).toBe("reveal_awaiting_impact");
    expect(timedOut.verdictOutcome).toBe("timeout");

    const lateAnswer = matchUiReducer(timedOut, {
      type: "ANSWER_SUBMITTED",
      promptIndex: 0,
      isCorrect: true,
    });
    expect(lateAnswer).toBe(timedOut);
    expect(lateAnswer.verdictOutcome).toBe("timeout");
  });

  it("guards against double-advance on the same prompt", () => {
    let state = matchUiReducer(createInitialMatchUiState(), {
      type: "MATCH_STARTED",
      totalPrompts: 7,
    });
    state = matchUiReducer(state, { type: "PREVIEW_ENDED", promptIndex: 0 });
    state = matchUiReducer(state, {
      type: "ANSWER_SUBMITTED",
      promptIndex: 0,
      isCorrect: true,
    });
    state = matchUiReducer(state, {
      type: "STAGE_COMPLETE",
      promptIndex: 0,
      nowPerfMs: 1000,
    });

    const firstAdvance = matchUiReducer(state, {
      type: "ADVANCE_REQUESTED",
      promptIndex: 0,
    });
    expect(firstAdvance.beat).toBe("preview");
    expect(firstAdvance.promptIndex).toBe(1);
    expect(firstAdvance.advanceCount).toBe(1);

    const duplicateAdvance = matchUiReducer(firstAdvance, {
      type: "ADVANCE_REQUESTED",
      promptIndex: 0,
    });
    expect(duplicateAdvance).toBe(firstAdvance);
    expect(duplicateAdvance.promptIndex).toBe(1);
    expect(duplicateAdvance.advanceCount).toBe(1);
  });
});

describe("PB02 Check 3 — formatMatchShareText glossary & anti-spoiler invariant", () => {
  it("uses sentence-case glossary terms and never leaks prompt text, typed input, or canonical answers", () => {
    const promptTexts = SYNTHETIC_FIXTURE_PROMPTS.map((p) => p.promptText);
    const typedAnswers = [
      "UniqueTypedInputAlpha",
      "UniqueTypedInputBeta",
      "UniqueTypedInputGamma",
      "UniqueTypedInputDelta",
      "UniqueTypedInputEpsilon",
      "UniqueTypedInputZeta",
      "UniqueTypedInputEta",
    ];
    const canonicalNames = [
      "Martin Ødegaard",
      "Borussia Mönchengladbach",
      "Côte d'Ivoire",
      "Carlo Ancelotti",
      "Estádio do Maracanã",
      "Copa Libertadores",
      "Yashin Trophy",
    ];

    const outcomes: readonly GoalOutcome[] = [
      "tap_in",
      "inside_box",
      "outside_box",
      "screamer",
      "half_field",
      "miss",
      "screamer",
    ];

    const results: AnswerEvaluationResult[] = outcomes.map((outcome, i) => ({
      promptId: SYNTHETIC_FIXTURE_PROMPTS[i]!.id,
      promptIndex: i,
      isCorrect: outcome !== "miss",
      normalizedInput: typedAnswers[i]!.toLowerCase(),
      matchedCanonicalName: outcome === "miss" ? null : canonicalNames[i]!,
      outcome,
      basePoints: outcome === "miss" ? 0 : 50,
      skinBonusPoints: outcome === "miss" ? 0 : 10,
      totalPoints: outcome === "miss" ? 0 : 60,
      communityPickPercentage: outcome === "miss" ? null : 2.1,
      animationId:
        outcome === "miss" ? "miss_hit_the_woodwork" : "outside_box_top_bins_curler",
      timedOut: false,
      evaluatedAtIso: "2026-12-10T12:00:00.000Z",
    }));

    for (const mode of ["daily", "casual", "ranked"] as const) {
      const text = formatMatchShareText({
        matchId: `m-${mode}`,
        mode,
        totalPrompts: 7,
        correctCount: 6,
        baseScore: 300,
        skinBonusScore: mode === "casual" ? 60 : 0,
        totalScore: mode === "casual" ? 360 : 300,
        maxBaseScore: 700,
        skinBonusActive: mode === "casual",
        equippedSkinId: "fixture-skin-mascot-crossover",
        krillCoinsEarned: 50,
        gachaTicketsEarned: 0,
        results,
        dailyDateUtc: mode === "daily" ? "2026-12-10" : null,
        completedAtIso: "2026-12-10T12:00:00.000Z",
      });

      expect(text).toContain("Full time:");
      expect(text).not.toContain("Full Time:");
      if (mode === "casual") {
        expect(text).toContain("Skin bonus");
        expect(text).not.toContain("Skin Bonus");
      }

      for (const promptText of promptTexts) {
        expect(text).not.toContain(promptText);
      }
      for (const typed of typedAnswers) {
        expect(text.toLowerCase()).not.toContain(typed.toLowerCase());
      }
      for (const canonical of canonicalNames) {
        expect(text).not.toContain(canonical);
      }
    }
  });
});

describe("PB02 Check 6 & 7 — bannerFit, miss titles, ceil clock, hint & rare-example contracts", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("computes uniform banner k per stage width and resolves all 3 distinct miss banner titles", () => {
    expect(bannerKForStage(320)).toBe(2);
    expect(bannerKForStage(366)).toBe(2);
    expect(bannerKForStage(427)).toBe(3);
    expect(bannerKForStage(480)).toBe(3);
    expect(bannerKForStage(640)).toBe(4);
    expect(bannerKForStage(800)).toBe(4);

    expect(GOAL_ANIMATIONS.miss_fingertip_save.bannerTitle).toBe("SAVED!");
    expect(GOAL_ANIMATIONS.miss_hit_the_woodwork.bannerTitle).toBe(
      "OFF THE WOODWORK!"
    );
    expect(GOAL_ANIMATIONS.miss_skied_over_the_bar.bannerTitle).toBe(
      "OVER THE BAR!"
    );

    expect(resolveBannerTitle("miss", "miss_fingertip_save")).toBe("SAVED!");
    expect(resolveBannerTitle("miss", "miss_hit_the_woodwork")).toBe(
      "OFF THE WOODWORK!"
    );
    expect(resolveBannerTitle("miss", "miss_skied_over_the_bar")).toBe(
      "OVER THE BAR!"
    );
  });

  it("renders 1 at 1ms remaining and 0 only at <= 0ms", () => {
    expect(computeCountdownSeconds(25_000)).toBe(25);
    expect(computeCountdownSeconds(1001)).toBe(2);
    expect(computeCountdownSeconds(1000)).toBe(1);
    expect(computeCountdownSeconds(1)).toBe(1);
    expect(computeCountdownSeconds(0)).toBe(0);
    expect(computeCountdownSeconds(-500)).toBe(0);
  });

  it("makes USE_HINT without non-empty hintText a strict no-op (never consumes perk)", () => {
    const ssrSkin = SYNTHETIC_FIXTURE_SKINS.find((s) => s.rarity === "SSR")!;
    let state = matchReducer(createInitialMatchState(), {
      type: "START_MATCH",
      matchId: "hint-noop",
      mode: "casual",
      theme: "matchday",
      prompts: SYNTHETIC_FIXTURE_PROMPTS.map((p) => ({
        id: p.id,
        promptText: p.promptText,
        category: p.category,
        eraConstraint: p.eraConstraint,
        packId: p.packId,
        packLabel: p.packLabel,
        hintMetadataAvailable: p.hintMetadataAvailable,
        isSyntheticFixture: p.isSyntheticFixture,
      })),
      equippedSkin: ssrSkin,
      nowMs: 1000,
    });
    state = matchReducer(state, { type: "BEGIN_ANSWERING", nowMs: 4000 });

    const afterEmpty = matchReducer(state, { type: "USE_HINT" });
    expect(afterEmpty).toBe(state);
    expect(afterEmpty.hintUsed).toBe(false);
    expect(afterEmpty.activeHint).toBeNull();

    const afterWhitespace = matchReducer(state, {
      type: "USE_HINT",
      hintText: "   ",
    });
    expect(afterWhitespace).toBe(state);
    expect(afterWhitespace.hintUsed).toBe(false);
  });

  it("localTriviaRepository supports real requestHint, fk_reports persistence, and anti-spoiler rare examples", async () => {
    const repo = createLocalTriviaRepository();
    const promptIds = SYNTHETIC_FIXTURE_PROMPTS.map((p) => p.id);

    // 1. Real per-prompt hint from highest pickCount answer
    const hint = await repo.requestHint("m-1", promptIds[0]!);
    expect(hint).toEqual({ kind: "country", value: "France" });

    // 2. Report persisted to localStorage under fk_reports
    await repo.reportMissingAnswer({
      matchId: "m-1",
      promptId: promptIds[0]!,
      answer: "Zinedine Zidane",
      note: "Should count as a classic player",
    });
    const stored = JSON.parse(
      window.localStorage.getItem(LOCAL_REPORTS_STORAGE_KEY) ?? "[]"
    ) as Array<{ answer: string; promptId: string }>;
    expect(stored).toHaveLength(1);
    expect(stored[0]?.answer).toBe("Zinedine Zidane");
    expect(stored[0]?.promptId).toBe(promptIds[0]);

    // 3. Anti-spoiler PO decision O5: strictly {} for Daily, rarest valid answers for Casual & Ranked
    const dailyExamples = await repo.getPostMatchRareExamples("daily", promptIds);
    expect(dailyExamples).toEqual({});

    const casualExamples = await repo.getPostMatchRareExamples("casual", promptIds);
    expect(casualExamples[promptIds[0]!]).toEqual({
      canonicalName: "Martin Ødegaard",
      tier: "half_field",
    });

    const rankedExamples = await repo.getPostMatchRareExamples("ranked", promptIds);
    expect(rankedExamples[promptIds[1]!]).toEqual({
      canonicalName: "Borussia Mönchengladbach",
      tier: "half_field",
    });
  });
});

import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MATCH_CONFIG, type GameMode } from "@/contracts/game";
import type {
  MatchRepository,
  TriviaRepository,
} from "@/contracts/repositories";
import { isSkinBonusActive } from "@/contracts/skins";
import type {
  AnswerEvaluationResult,
  MatchState,
  MatchSummary,
  TriviaPromptPublic,
} from "@/contracts/trivia";
import { summaryToDailyEntry } from "@/components/match/dailyHelpers";
import { useMatchFlow } from "@/components/match/useMatchFlow";
import { createInitialMatchState, matchReducer } from "@/engine/match/matchReducer";
import {
  DailyInProgressError,
  type ServerMatchTiming,
} from "@/repositories/api/apiClient";
import {
  SYNTHETIC_FIXTURE_PROMPTS,
  SYNTHETIC_FIXTURE_SKINS,
} from "@/repositories/local";

const PUBLIC_PROMPTS: readonly TriviaPromptPublic[] =
  SYNTHETIC_FIXTURE_PROMPTS.map((p) => ({
    id: p.id,
    promptText: p.promptText,
    category: p.category,
    eraConstraint: p.eraConstraint,
    packId: p.packId,
    packLabel: p.packLabel,
    hintMetadataAvailable: p.hintMetadataAvailable,
    isSyntheticFixture: false,
  }));

function makeCreatedMatch(mode: GameMode, matchId = `fk-${mode}-1`): MatchState {
  return {
    matchId,
    mode,
    theme: "matchday",
    phase: "preview",
    currentPromptIndex: 0,
    totalPrompts: PUBLIC_PROMPTS.length,
    prompts: PUBLIC_PROMPTS,
    results: [],
    equippedSkinId: null,
    skinBonusActive: isSkinBonusActive(mode),
    baseScore: 0,
    skinBonusScore: 0,
    totalScore: 0,
    dailyDateUtc: mode === "daily" ? "2026-12-12" : null,
    startedAtIso: "2026-12-12T12:00:00.000Z",
    promptStartedAtIso: "2026-12-12T12:00:00.000Z",
    completedAtIso: null,
  };
}

function makeSummary(mode: GameMode, matchId = `fk-${mode}-1`): MatchSummary {
  return {
    matchId,
    mode,
    totalPrompts: PUBLIC_PROMPTS.length,
    correctCount: 0,
    baseScore: 0,
    skinBonusScore: 0,
    totalScore: 0,
    maxBaseScore: 700,
    skinBonusActive: false,
    equippedSkinId: null,
    krillCoinsEarned: 0,
    gachaTicketsEarned: 0,
    results: PUBLIC_PROMPTS.map((p, idx) => ({
      promptId: p.id,
      promptIndex: idx,
      isCorrect: false,
      normalizedInput: "",
      matchedCanonicalName: null,
      outcome: "miss",
      basePoints: 0,
      skinBonusPoints: 0,
      totalPoints: 0,
      communityPickPercentage: null,
      animationId: "miss_fingertip_save",
      timedOut: true,
      evaluatedAtIso: "2026-12-12T12:00:00.000Z",
    })),
    dailyDateUtc: mode === "daily" ? "2026-12-12" : null,
    completedAtIso: "2026-12-12T12:05:00.000Z",
  };
}

function makeTriviaRepo(): TriviaRepository {
  return {
    getDailyPack: vi.fn(),
    getRandomPack: vi.fn(),
    getPromptById: vi.fn(),
    evaluateAnswer: vi.fn(async (sub): Promise<AnswerEvaluationResult> => ({
      promptId: sub.promptId,
      promptIndex: sub.promptIndex,
      isCorrect: false,
      normalizedInput: sub.rawInput.toLowerCase(),
      matchedCanonicalName: null,
      outcome: "miss",
      basePoints: 0,
      skinBonusPoints: 0,
      totalPoints: 0,
      communityPickPercentage: null,
      animationId: "miss_fingertip_save",
      timedOut: false,
      evaluatedAtIso: "2026-12-12T12:00:10.000Z",
    })),
    requestHint: vi.fn(async () => null),
    reportMissingAnswer: vi.fn(async () => undefined),
    getPostMatchRareExamples: vi.fn(async () => ({})),
  };
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("Phase 1 bug fixes — client match flow, reducer & daily helpers", () => {
  it("P2: anchors preview and answer deadlines monotonically regardless of +/-2.5s client wall-clock skew", async () => {
    vi.useFakeTimers();
    const baseWallMs = Date.parse("2026-12-12T12:00:00.000Z");
    vi.setSystemTime(baseWallMs);

    // Server clock is 2.5s BEHIND client wall clock (client clock is 2.5s fast -> old code skipped preview almost immediately!)
    const fastClockTiming: ServerMatchTiming = {
      currentPromptIndex: 0,
      previewEndsAtIso: new Date(baseWallMs + 500).toISOString(),
      answerDeadlineIso: new Date(baseWallMs + 500 + MATCH_CONFIG.answerDurationMs).toISOString(),
      answerDurationMs: MATCH_CONFIG.answerDurationMs,
    };
    // Server clock is 2.5s AHEAD on advance (client clock is 2.5s slow -> old code kept input open 2.5s past cutoff!)
    const slowClockAdvanceTiming: ServerMatchTiming & { matchId: string } = {
      matchId: "fk-casual-1",
      currentPromptIndex: 1,
      previewEndsAtIso: new Date(baseWallMs + 35_000 + MATCH_CONFIG.previewDurationMs + 2500).toISOString(),
      answerDeadlineIso: new Date(baseWallMs + 35_000 + MATCH_CONFIG.previewDurationMs + 2500 + MATCH_CONFIG.answerDurationMs).toISOString(),
      answerDurationMs: MATCH_CONFIG.answerDurationMs,
    };

    const advancePrompt = vi.fn(async () => slowClockAdvanceTiming);
    const matchRepo: MatchRepository & {
      advancePrompt: typeof advancePrompt;
      getMatchTiming: () => ServerMatchTiming | null;
    } = {
      createMatch: vi.fn(async () => makeCreatedMatch("casual")),
      getMatch: vi.fn(),
      recordAnswerResult: vi.fn(async () => makeCreatedMatch("casual")),
      completeMatch: vi.fn(async () => makeSummary("casual")),
      listRecentMatches: vi.fn(async () => []),
      advancePrompt,
      getMatchTiming: () => fastClockTiming,
    };

    const { result } = renderHook(() =>
      useMatchFlow({
        mode: "casual",
        theme: "matchday",
        equippedSkin: null,
        stageDispatch: vi.fn(),
        onSelectMode: vi.fn(),
        onToast: vi.fn(),
        matchRepo,
        triviaRepo: makeTriviaRepo(),
      })
    );

    await act(async () => {
      await result.current.startMatch("casual");
    });

    // At +1000ms (past fastClockTiming's wall-clock previewEndsAtIso of +500ms), preview MUST still be active!
    act(() => vi.advanceTimersByTime(1000));
    expect(result.current.ui.beat).toBe("preview");

    // At +3000ms total, preview ends and answering begins
    act(() => vi.advanceTimersByTime(2050));
    expect(result.current.ui.beat).toBe("answering_typing");

    // Submit answer, complete reveal, and advance to prompt 1 with slow clock timing
    await act(async () => {
      result.current.submitRawAnswer("Wrong Player");
      await Promise.resolve();
    });
    const animId = result.current.engine.lastResult!.animationId;
    act(() => {
      result.current.handleStageAnimationEvent({ type: "impact", animationId: animId });
      result.current.handleStageAnimationEvent({ type: "complete", animationId: animId });
    });
    await act(async () => {
      result.current.advancePrompt(false);
      await Promise.resolve();
    });
    expect(result.current.ui.beat).toBe("preview");

    // Prompt 1 preview must finish in exactly 3000ms (NOT 5500ms from slow clock skew!)
    act(() => vi.advanceTimersByTime(3050));
    expect(result.current.ui.beat).toBe("answering_typing");

    // Prompt 1 answering window must expire in exactly 25000ms (NOT 27500ms!)
    act(() => vi.advanceTimersByTime(MATCH_CONFIG.answerDurationMs + 50));
    expect(result.current.ui.beat).toBe("reveal_awaiting_impact");
    expect(result.current.ui.verdictOutcome).toBe("timeout");
    expect(result.current.answerSubstate).toBe("locked");
    expect(result.current.hudShots[1]?.status).toBe("current");
    act(() => result.current.handleStageAnimationEvent({
      type: "complete", animationId: result.current.engine.lastResult!.animationId,
    }));
    expect(result.current.answerSubstate).toBe("timeout");
    expect(result.current.hudShots[1]?.status).toBe("miss");
  });

  it("P1-2 & P2: keeps unacknowledged timeout pending, resends with matching miss animationId before advancing, and passes fromPromptIndex", async () => {
    vi.useFakeTimers();
    const recordCalls: AnswerEvaluationResult[] = [];
    let failCount = 0;
    const recordAnswerResult = vi.fn(async (_matchId: string, res: AnswerEvaluationResult) => {
      recordCalls.push(res);
      failCount += 1;
      // Fail all initial background attempts (3 attempts), succeed when advancePrompt resends before advancing!
      if (failCount <= 3) {
        throw new Error("Transient network failure");
      }
      return makeCreatedMatch("casual");
    });

    const advanceServerPrompt = vi.fn(
      async (matchId: string, fromPromptIndex?: number): Promise<ServerMatchTiming & { matchId: string }> => {
        void fromPromptIndex;
        return {
          matchId,
          currentPromptIndex: 1,
          previewEndsAtIso: new Date(Date.now() + 3000).toISOString(),
          answerDeadlineIso: new Date(Date.now() + 28000).toISOString(),
          answerDurationMs: 25000,
        };
      }
    );

    const matchRepo: MatchRepository & {
      advancePrompt: typeof advanceServerPrompt;
      getMatchTiming: () => ServerMatchTiming;
    } = {
      createMatch: vi.fn(async () => makeCreatedMatch("casual")),
      getMatch: vi.fn(),
      recordAnswerResult,
      completeMatch: vi.fn(async () => makeSummary("casual")),
      listRecentMatches: vi.fn(async () => []),
      advancePrompt: advanceServerPrompt,
      getMatchTiming: () => ({
        currentPromptIndex: 0,
        previewEndsAtIso: new Date(Date.now() + 3000).toISOString(),
        answerDeadlineIso: new Date(Date.now() + 28000).toISOString(),
        answerDurationMs: 25000,
      }),
    };

    const { result } = renderHook(() =>
      useMatchFlow({
        mode: "casual",
        theme: "matchday",
        equippedSkin: null,
        stageDispatch: vi.fn(),
        onSelectMode: vi.fn(),
        onToast: vi.fn(),
        matchRepo,
        triviaRepo: makeTriviaRepo(),
      })
    );

    await act(async () => {
      await result.current.startMatch("casual");
    });
    // End preview (3s) + expire answer window (25s) -> timeout fires
    await act(async () => {
      vi.advanceTimersByTime(MATCH_CONFIG.previewDurationMs + 50);
    });
    await act(async () => {
      vi.advanceTimersByTime(MATCH_CONFIG.answerDurationMs + 50);
    });
    expect(result.current.ui.verdictOutcome).toBe("timeout");
    const playedMissAnimationId = result.current.engine.lastResult!.animationId;

    // Let initial background timeout retry backoff finish (all 3 fail)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(recordAnswerResult).toHaveBeenCalledTimes(3);
    // Every timeout sync sent the exact miss animationId that played on stage!
    for (const call of recordCalls) {
      expect(call.animationId).toBe(playedMissAnimationId);
    }

    // Complete reveal and trigger advancePrompt -> must resend pending timeout BEFORE calling advanceServerPrompt!
    act(() => {
      result.current.handleStageAnimationEvent({ type: "impact", animationId: playedMissAnimationId });
      result.current.handleStageAnimationEvent({ type: "complete", animationId: playedMissAnimationId });
    });
    await act(async () => {
      result.current.advancePrompt(false);
      await vi.advanceTimersByTimeAsync(100);
    });

    expect(recordAnswerResult).toHaveBeenCalledTimes(4);
    expect(advanceServerPrompt).toHaveBeenCalledWith("fk-casual-1", 0);
    expect(result.current.ui.promptIndex).toBe(1);
  });

  it("P2: matchReducer TIMEOUT_PROMPT honors explicit miss animationId and ignores non-miss animationId", () => {
    const started = matchReducer(createInitialMatchState(), {
      type: "START_MATCH",
      matchId: "m1",
      mode: "casual",
      theme: "matchday",
      prompts: PUBLIC_PROMPTS,
      equippedSkin: null,
      nowMs: 1000,
    });
    const answering = matchReducer(started, { type: "BEGIN_ANSWERING", nowMs: 4000 });
    const withWoodwork = matchReducer(answering, {
      type: "TIMEOUT_PROMPT",
      nowMs: 29000,
      animationId: "miss_hit_the_woodwork",
    } as Parameters<typeof matchReducer>[1]);
    expect(withWoodwork.lastResult?.animationId).toBe("miss_hit_the_woodwork");

    const withInvalid = matchReducer(answering, {
      type: "TIMEOUT_PROMPT",
      nowMs: 29000,
      animationId: "half_field_center_circle_lob",
    } as Parameters<typeof matchReducer>[1]);
    expect(withInvalid.lastResult?.animationId).toMatch(/^miss_/);
  });

  it("P2: 409 DAILY_IN_PROGRESS picks the match up at its current prompt and never forfeits it", async () => {
    const completeMatch = vi.fn(async () => makeSummary("daily", "fk-daily-in-prog"));
    const resumeMatch = vi.fn(async () => makeCreatedMatch("daily", "fk-daily-in-prog"));
    const onDailyAlreadyPlayed = vi.fn();
    const onToast = vi.fn();

    const { result } = renderHook(() =>
      useMatchFlow({
        mode: "daily",
        theme: "matchday",
        equippedSkin: null,
        stageDispatch: vi.fn(),
        onSelectMode: vi.fn(),
        onToast,
        onDailyAlreadyPlayed,
        dailyDateUtc: "2026-12-12",
        matchRepo: {
          createMatch: vi.fn(async () => {
            throw new DailyInProgressError("In progress", { matchId: "fk-daily-in-prog" });
          }),
          getMatch: vi.fn(),
          resumeMatch,
          recordAnswerResult: vi.fn(),
          completeMatch,
          listRecentMatches: vi.fn(async () => []),
        },
        triviaRepo: makeTriviaRepo(),
      })
    );

    await act(async () => {
      await result.current.startMatch("daily");
    });

    expect(resumeMatch).toHaveBeenCalledWith("fk-daily-in-prog");
    expect(completeMatch).not.toHaveBeenCalled();
    expect(onDailyAlreadyPlayed).not.toHaveBeenCalled();
    expect(result.current.ui.beat).toBe("preview");
    expect(result.current.engine.matchId).toBe("fk-daily-in-prog");
  });

  it("USER DECISION & P2: offline Daily quit after only a timeout marks provisional=true, forfeitedWithoutAnswers=true, 0 coins; after a submitted answer marks forfeitedWithoutAnswers=false", async () => {
    vi.useFakeTimers();
    const onMatchCompleted = vi.fn();
    const matchRepo: MatchRepository = {
      createMatch: vi.fn(async () => makeCreatedMatch("daily", "fk-daily-timeout-quit")),
      getMatch: vi.fn(),
      recordAnswerResult: vi.fn(async () => makeCreatedMatch("daily", "fk-daily-timeout-quit")),
      completeMatch: vi.fn(async () => {
        throw new Error("Offline");
      }),
      listRecentMatches: vi.fn(async () => []),
    };
    const triviaRepo = makeTriviaRepo();

    const { result } = renderHook(() =>
      useMatchFlow({
        mode: "daily",
        theme: "matchday",
        equippedSkin: null,
        stageDispatch: vi.fn(),
        onSelectMode: vi.fn(),
        onToast: vi.fn(),
        onMatchCompleted,
        dailyDateUtc: "2026-12-12",
        matchRepo,
        triviaRepo,
      })
    );

    // Scenario A: timeout on prompt 1 (never submitted an answer), then quit offline
    await act(async () => {
      await result.current.startMatch("daily");
    });
    await act(async () => {
      vi.advanceTimersByTime(MATCH_CONFIG.previewDurationMs + 50);
    });
    await act(async () => {
      vi.advanceTimersByTime(MATCH_CONFIG.answerDurationMs + 50);
    });
    expect(result.current.engine.results).toHaveLength(1);
    expect(result.current.engine.results[0]?.timedOut).toBe(true);

    await act(async () => {
      result.current.quitToLobby();
      await Promise.resolve();
    });

    const timeoutQuitSummary = onMatchCompleted.mock.calls[0]?.[0] as MatchSummary;
    expect(timeoutQuitSummary).toMatchObject({
      forfeitedWithoutAnswers: true,
      provisional: true,
      krillCoinsEarned: 0,
    });
    expect(summaryToDailyEntry(timeoutQuitSummary, "2026-12-12")).toMatchObject({
      forfeitedWithoutAnswers: true,
      provisional: true,
    });

    // Scenario B: submit a wrong answer on prompt 1, then quit offline -> NOT forfeitedWithoutAnswers
    onMatchCompleted.mockClear();
    await act(async () => {
      await result.current.startMatch("daily");
    });
    await act(async () => {
      vi.advanceTimersByTime(MATCH_CONFIG.previewDurationMs + 50);
    });
    await act(async () => {
      result.current.submitRawAnswer("Wrong Player");
      await Promise.resolve();
    });
    await act(async () => {
      result.current.quitToLobby();
      await Promise.resolve();
    });

    const submittedQuitSummary = onMatchCompleted.mock.calls[0]?.[0] as MatchSummary;
    expect(submittedQuitSummary.forfeitedWithoutAnswers).toBeFalsy();
    expect(submittedQuitSummary.provisional).toBe(true);
  });

  it("memoizes the controller object returned by useMatchFlow across shell re-renders with unchanged state", () => {
    const stageDispatch = vi.fn();
    const onSelectMode = vi.fn();
    const onToast = vi.fn();
    const matchRepo: MatchRepository = {
      createMatch: vi.fn(async () => makeCreatedMatch("casual")),
      getMatch: vi.fn(),
      recordAnswerResult: vi.fn(),
      completeMatch: vi.fn(),
      listRecentMatches: vi.fn(async () => []),
    };
    const triviaRepo = makeTriviaRepo();
    const skin = SYNTHETIC_FIXTURE_SKINS[0]!;

    const { result, rerender } = renderHook(
      ({ tick }: { tick: number }) => {
        void tick;
        return useMatchFlow({
          mode: "casual",
          theme: "matchday",
          equippedSkin: skin,
          stageDispatch,
          onSelectMode,
          onToast,
          matchRepo,
          triviaRepo,
        });
      },
      { initialProps: { tick: 0 } }
    );

    const first = result.current;
    rerender({ tick: 1 });
    expect(result.current).toBe(first);

    // Changing inputValue returns a new object reference
    act(() => {
      result.current.setInputValue("Mbappe");
    });
    expect(result.current).not.toBe(first);
    expect(result.current.inputValue).toBe("Mbappe");
  });
});

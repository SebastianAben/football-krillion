import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TriviaRepository } from "@/contracts/repositories";
import type { StageCommand } from "@/contracts/stage";
import { useMatchFlow, type UseMatchFlowOptions } from "@/components/match/useMatchFlow";
import { ApiRequestError, type ServerMatchTiming } from "@/repositories/api/apiClient";
import { SKIN_ROSTER } from "@/repositories/local";
import { createLocalServerStore, createServerTriviaService, isTriviaServiceError, loadCuratedDataset, type ServerTriviaStore } from "@/server/trivia";

const dataset = loadCuratedDataset();
const DEVICE = "fd08f555-0c6d-42cc-9e2c-06a771647cbb";
const step = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

/** The routes turn a service error into the client's error. */
function viaRoute<T>(call: () => T): T {
  try {
    return call();
  } catch (error) {
    if (isTriviaServiceError(error)) throw new ApiRequestError(error.statusCode, error.code, error.message, error.details);
    throw error;
  }
}

/** The real hook on the real server rules, without HTTP between them. */
function setup(options: Partial<UseMatchFlowOptions> & { loseFirstAdvance?: boolean; sameServerAs?: { store: ServerTriviaStore } } = {}) {
  const { loseFirstAdvance, sameServerAs, ...hookOptions } = options;
  let loseAdvance = loseFirstAdvance ?? false;
  const store = sameServerAs?.store ?? createLocalServerStore({ persistFilePath: null });
  const server = createServerTriviaService({ store, dataset, now: () => Date.now() });
  let timing: ServerMatchTiming | null = null;
  const matchRepo = {
    createMatch: async (input: object) => {
      const created = viaRoute(() => server.createMatch({ mode: "casual", ...input, clientId: DEVICE }));
      timing = created;
      return { ...created, results: [] };
    },
    resumeMatch: vi.fn(async (matchId: string) => {
      const resumed = viaRoute(() => server.resumeMatch(matchId, DEVICE));
      timing = resumed;
      return resumed;
    }),
    getMatchTiming: () => timing,
    advancePrompt: vi.fn(async (matchId: string, fromPromptIndex: number) => {
      const next = viaRoute(() => server.advancePrompt(matchId, DEVICE, { fromPromptIndex }));
      timing = next;
      if (loseAdvance) {
        loseAdvance = false;
        throw new Error("The response was lost.");
      }
      return next;
    }),
    recordAnswerResult: async (matchId: string, result: { timedOut: boolean; promptId: string }) => {
      if (result.timedOut) server.evaluateAnswer(matchId, { promptId: result.promptId, rawInput: "", timedOut: true }, DEVICE);
    },
    completeMatch: vi.fn(async (matchId: string, completion?: { forfeit?: boolean }) =>
      viaRoute(() => server.completeMatch(matchId, completion, DEVICE)).summary),
  };
  const evaluateAnswer = vi.fn(async (input: { matchId: string; promptId: string; rawInput: string }) =>
    viaRoute(() => server.evaluateAnswer(input.matchId, input, DEVICE)));
  const triviaRepo = {
    evaluateAnswer,
    getPostMatchRareExamples: async () => ({}),
    requestHint: async (matchId: string, promptId: string) => {
      const hint = server.requestHint(matchId, promptId, DEVICE);
      await new Promise((resolve) => setTimeout(resolve, 1000));
      return hint;
    },
  };
  const onToast = vi.fn(), onSoundEvent = vi.fn(), onDailyAlreadyPlayed = vi.fn(), stageDispatch = vi.fn<(command: StageCommand) => void>();
  const { result, unmount } = renderHook(() =>
    useMatchFlow({
      mode: "casual", theme: "matchday", equippedSkin: null, stageDispatch, onToast, onSoundEvent, onDailyAlreadyPlayed, onSelectMode: vi.fn(),
      matchRepo: matchRepo as never, triviaRepo: triviaRepo as unknown as TriviaRepository, ...hookOptions,
    }));
  const flow = () => result.current;
  return {
    flow, server, store, matchRepo, evaluateAnswer, onToast, onSoundEvent, onDailyAlreadyPlayed, stageDispatch, closeTab: unmount,
    rightAnswer: () => dataset.prompts.find((p) => p.id === flow().currentPrompt!.id)!.answers[0]!.canonicalName,
    start: async () => { await act(() => flow().startMatch()); await step(3000); },
    submit: (text = "no such player") => act(async () => { flow().submitRawAnswer(text); }),
    finishClip: () => act(() => flow().handleStageAnimationEvent({ type: "complete", animationId: flow().engine.lastResult!.animationId })),
    advance: () => act(async () => { flow().advancePrompt(false); }),
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(Date.parse("2026-12-24T07:00:00Z"));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("the answer clock follows the server", () => {
  it("a retried advance does not hand out time the server has already counted", async () => {
    const m = setup({ loseFirstAdvance: true });
    await m.start();
    await m.submit();
    m.finishClip();
    await m.advance();
    expect(m.onToast).toHaveBeenCalledWith("Couldn't advance to the next prompt. Try again.");
    act(() => m.flow().openMenu());
    await step(10_000);
    act(() => m.flow().closeMenu());
    await m.advance();
    await step(1);
    // Preview (3 s) and 7 s of the 25 s are gone.
    expect(m.flow().ui.beat).toBe("answering_typing");
    const left = m.flow().answerDeadlinePerfMs! - performance.now();
    expect(left).toBeGreaterThan(17_900);
    expect(left).toBeLessThanOrEqual(18_000);
  });

  it("an answer sent after the clock hit zero is a timeout, even if the timer is late", async () => {
    const m = setup();
    await m.start();
    const answer = m.rightAnswer(), now = performance.now();
    vi.spyOn(performance, "now").mockReturnValue(now + 25_100);
    await m.submit(answer);
    expect(m.flow().engine.lastResult).toMatchObject({ timedOut: true, isCorrect: false });
    expect(m.evaluateAnswer).not.toHaveBeenCalled();
  });
});

describe("the match never gets stuck", () => {
  it("goes on when the stage throws", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const m = setup({ stageDispatch: () => { throw new Error("renderer failed"); } });
    await m.start();
    await m.submit();
    await step(6000);
    expect(m.flow().ui.beat).toBe("reveal_holding");
  });

  it("leaves a match that was finished in another tab instead of offering Retry", async () => {
    const m = setup();
    await m.start();
    m.server.completeMatch(m.flow().engine.matchId!, { forfeit: true }, DEVICE);
    await m.submit();
    expect(m.evaluateAnswer).toHaveBeenCalledTimes(1);
    expect(m.flow().ui.beat).toBe("lobby");
    expect(m.onToast).toHaveBeenCalledWith("This match is over. Start a new one.");
  });

  it("does not repeat a request the server refused", async () => {
    const m = setup();
    await m.start();
    m.evaluateAnswer.mockRejectedValue(new ApiRequestError(400, "INPUT_TOO_LONG", "Too long."));
    await m.submit();
    await step(5000);
    expect(m.evaluateAnswer).toHaveBeenCalledTimes(1);
    expect(m.flow().ui.submitFailedFinal).toBe(true);
  });

  it("does not lock in punctuation, which the server books as no answer", async () => {
    const m = setup();
    await m.start();
    await m.submit("???");
    expect(m.flow().ui.beat).toBe("answering_typing");
    expect(m.onToast).toHaveBeenCalledWith("Type a name first.");
  });
});

describe("smaller seams", () => {
  it("shows the hint it spent, and only once per match", async () => {
    const skin = SKIN_ROSTER.find((s) => s.casualBonuses.some((b) => b.type === "match_hint"))!;
    const m = setup({ equippedSkin: skin });
    await m.start();
    act(() => { void m.flow().requestHint(); });
    await step(1100);
    expect(m.flow().engine.activeHint).toEqual({
      promptId: m.flow().currentPrompt!.id,
      hintText: expect.stringMatching(/^(Initials|Starts with|\d+ letters)/),
    });
    expect(m.flow().hintVisible).toBe(false);
    expect(m.onToast).not.toHaveBeenCalled();
  });

  it("a hint whose answer got lost is given again on that question, and leaves no dead button on the next", async () => {
    const skin = SKIN_ROSTER.find((s) => s.casualBonuses.some((b) => b.type === "match_hint"))!;
    const m = setup({ equippedSkin: skin });
    await m.start();
    const { matchId, prompts } = m.flow().engine;
    const lost = m.server.requestHint(matchId!, prompts[0]!.id, DEVICE);
    act(() => { void m.flow().requestHint(); });
    await step(1100);
    expect(m.flow().engine.activeHint?.hintText).toBe(lost!.text);
    await act(async () => { m.flow().quitToLobby(); });

    const n = setup({ equippedSkin: skin });
    await n.start();
    n.server.requestHint(n.flow().engine.matchId!, n.flow().engine.prompts[0]!.id, DEVICE);
    await n.submit();
    n.finishClip();
    await n.advance();
    await step(3000);
    expect(n.flow().hintVisible).toBe(true);
    act(() => { void n.flow().requestHint(); });
    await step(1100);
    expect(n.flow().hintVisible).toBe(false);
    expect(n.onToast).toHaveBeenCalledWith("Hint unavailable for this prompt.");
  });

  it("plays with the skin the server put on, not with one the player does not own", async () => {
    const wanted = SKIN_ROSTER.find((s) => s.casualBonuses.some((b) => b.type === "match_hint"))!;
    const m = setup({ equippedSkin: wanted });
    const create = m.matchRepo.createMatch;
    m.matchRepo.createMatch = async (input) => create({ ...input, equippedSkinId: "skin-penguin" });
    await m.start();
    expect(m.flow().engine.equippedSkin?.id).toBe("skin-penguin");
    expect(m.flow().hintVisible).toBe(false);
  });

  it("a hint that arrives after the answer is still spent", async () => {
    const skin = SKIN_ROSTER.find((s) => s.casualBonuses.some((b) => b.type === "match_hint"))!;
    const m = setup({ equippedSkin: skin });
    await m.start();
    expect(m.flow().hintVisible).toBe(true);
    act(() => { void m.flow().requestHint(); });
    await m.submit();
    await step(1100);
    expect(m.store.getMatch(m.flow().engine.matchId!)!.hintUsed).toBe(true);
    m.finishClip();
    await m.advance();
    await step(3000);
    expect(m.flow().ui.beat).toBe("answering_typing");
    expect(m.flow().hintVisible).toBe(false);
  });

  it("keeps the celebration on screen until the next prompt is really there", async () => {
    const m = setup({ loseFirstAdvance: true });
    await m.start();
    await m.submit();
    m.finishClip();
    m.stageDispatch.mockClear();
    await m.advance();
    expect(m.stageDispatch).not.toHaveBeenCalledWith({ type: "RESET_STAGE" });
    await m.advance();
    expect(m.stageDispatch).toHaveBeenCalledWith({ type: "RESET_STAGE" });
  });

  it("leaving the tab during a shot settles it without a sound", async () => {
    const m = setup({ getStagePlayback: () => ({ status: "booting" }) as never });
    await m.start();
    await m.submit(m.rightAnswer());
    m.onSoundEvent.mockClear();
    vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(m.flow().ui.beat).toBe("reveal_holding");
    expect(m.onSoundEvent).not.toHaveBeenCalled();
  });

  it("the crowd cheer knows how big the goal was", async () => {
    const m = setup();
    await m.start();
    await m.submit(m.rightAnswer());
    const { animationId, outcome } = m.flow().engine.lastResult!;
    act(() => m.flow().handleStageAnimationEvent({ type: "cue", animationId, cueId: "cheer_swell" } as never));
    expect(m.onSoundEvent).toHaveBeenLastCalledWith({ type: "stage_cue", cueId: "cheer_swell", tier: outcome });
  });

  it("Play again keeps Full Time on screen until the new match is there", async () => {
    const m = setup();
    await m.start();
    for (let i = 0; i < 7; i += 1) {
      if (i > 0) await step(3000);
      await m.submit();
      m.finishClip();
      await m.advance();
    }
    expect(m.flow().ui.beat).toBe("summary");
    let started: Promise<void>;
    act(() => { started = m.flow().startMatch(); });
    expect(m.flow().ui).toMatchObject({ beat: "starting", restarting: true });
    await act(async () => { await started; });
    expect(m.flow().ui).toMatchObject({ beat: "preview", restarting: false });
  });
});

describe("an interrupted Daily", () => {
  /** Plays prompt 1 correctly and stops in the middle of prompt 2. */
  async function stopInPromptTwo() {
    const m = setup({ mode: "daily" });
    await m.start();
    await m.submit(m.rightAnswer());
    m.finishClip();
    await m.advance();
    await step(3000);
    expect(m.flow().ui).toMatchObject({ beat: "answering_typing", promptIndex: 1 });
    return m;
  }
  const left = (m: ReturnType<typeof setup>) => m.flow().answerDeadlinePerfMs! - performance.now();

  it("comes back to the same prompt with the score so far and the time that is really left", async () => {
    const before = await stopInPromptTwo();
    const { score, prompt } = { score: before.flow().engine.totalScore, prompt: before.flow().currentPrompt!.id };
    before.closeTab();
    await step(10_000);
    const after = setup({ mode: "daily", sameServerAs: before });
    await act(() => after.flow().startMatch());
    await step(1);
    expect(after.flow().ui).toMatchObject({ beat: "answering_typing", promptIndex: 1 });
    expect(after.flow().currentPrompt!.id).toBe(prompt);
    expect(after.flow().engine).toMatchObject({ totalScore: score, currentPromptIndex: 1, playerSubmittedAnswer: true });
    expect(after.flow().engine.results).toHaveLength(1);
    expect(after.flow().rawInputs[0]).not.toBe("");
    expect(left(after)).toBeGreaterThan(14_900);
    expect(left(after)).toBeLessThanOrEqual(15_000);
    // And it plays on.
    await after.submit(after.rightAnswer());
    expect(after.flow().engine.results).toHaveLength(2);
    expect(after.matchRepo.completeMatch).not.toHaveBeenCalled();
  });

  it("books the prompt that ran out while away as a miss and previews the next one", async () => {
    const before = await stopInPromptTwo();
    before.closeTab();
    await step(3_600_000);
    const after = setup({ mode: "daily", sameServerAs: before });
    await act(() => after.flow().startMatch());
    expect(after.flow().ui).toMatchObject({ beat: "preview", promptIndex: 2 });
    expect(after.flow().engine.results.map((r) => r.timedOut)).toEqual([false, true]);
    await step(3000);
    expect(after.flow().ui.beat).toBe("answering_typing");
    expect(left(after)).toBeGreaterThan(24_900);
  });

  it("closed after the last answer: only the final whistle is left", async () => {
    const before = setup({ mode: "daily" });
    await before.start();
    for (let i = 0; i < 7; i += 1) {
      await before.submit();
      before.finishClip();
      if (i < 6) {
        await before.advance();
        await step(3000);
      }
    }
    before.closeTab();
    const after = setup({ mode: "daily", sameServerAs: before });
    await act(() => after.flow().startMatch());
    expect(after.flow().ui.beat).toBe("lobby");
    expect(after.onDailyAlreadyPlayed).toHaveBeenCalledWith(expect.objectContaining({
      completedHere: true, summary: expect.objectContaining({ mode: "daily" }),
    }));
  });

  it("losing the connection while resuming keeps the Daily for another try", async () => {
    const before = await stopInPromptTwo();
    before.closeTab();
    const after = setup({ mode: "daily", sameServerAs: before });
    after.matchRepo.resumeMatch.mockRejectedValueOnce(new ApiRequestError(0, "NETWORK_ERROR", "offline"));
    await act(() => after.flow().startMatch());
    expect(after.flow().ui.beat).toBe("lobby");
    expect(after.onToast).toHaveBeenCalledWith("Couldn't resume your Daily. Try again.");
    expect(after.matchRepo.completeMatch).not.toHaveBeenCalled();
    await act(() => after.flow().startMatch());
    expect(after.flow().ui.promptIndex).toBe(1);
  });

  it("a tab that fell behind another tab catches up instead of offering Retry", async () => {
    const first = await stopInPromptTwo();
    const second = setup({ mode: "daily", sameServerAs: first });
    await act(() => second.flow().startMatch());
    await step(1);
    await second.submit("no such player");
    await first.submit("another wrong name");
    expect(first.flow().ui).toMatchObject({ beat: "preview", promptIndex: 2, submitFailedFinal: false });
    expect(first.flow().engine.results).toHaveLength(2);
    // The second tab then moves on too, onto the same prompt.
    second.finishClip();
    await second.advance();
    expect(second.flow().ui).toMatchObject({ beat: "preview", promptIndex: 2 });
  });

  it("Quit Daily still ends it for the day", async () => {
    const m = await stopInPromptTwo();
    await act(async () => { m.flow().quitToLobby(); });
    expect(m.matchRepo.completeMatch).toHaveBeenCalledWith(expect.any(String), { forfeit: true });
    const after = setup({ mode: "daily", sameServerAs: m });
    await act(() => after.flow().startMatch());
    expect(after.flow().ui.beat).toBe("lobby");
    expect(after.onToast).toHaveBeenCalledWith("You've already played today's Daily.");
  });
});

describe("leaving a Casual match", () => {
  it("collects the coins for the answers so far, and asks nothing when there are none", async () => {
    const onCoinsPaid = vi.fn();
    const m = setup({ onCoinsPaid });
    await m.start();
    await m.submit(m.rightAnswer());
    const matchId = m.flow().engine.matchId!;
    await act(async () => { m.flow().quitToLobby(); });
    expect(m.matchRepo.completeMatch).toHaveBeenCalledWith(matchId, { forfeit: true });
    expect(onCoinsPaid).toHaveBeenCalledTimes(1);

    await m.start();
    await act(async () => { m.flow().quitToLobby(); });
    expect(m.matchRepo.completeMatch).toHaveBeenCalledTimes(1);
  });
});

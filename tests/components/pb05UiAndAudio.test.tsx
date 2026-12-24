import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";
import { createRef, forwardRef, useImperativeHandle } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PixelStadiumStageProps } from "@/components/stage/PixelStadiumStage";
import { PreviewRing } from "@/components/match/PreviewRing";
import { RevealPanel } from "@/components/match/RevealPanel";

const stageRender = vi.hoisted(() => vi.fn<(props: PixelStadiumStageProps) => void>());

vi.mock("@/components/stage/PixelStadiumStage", () => ({
  PixelStadiumStage: forwardRef(function MockPixelStadiumStage(
    props: PixelStadiumStageProps,
    ref
  ) {
    stageRender(props);
    useImperativeHandle(ref, () => ({
      dispatch: vi.fn(),
      getPlayback: () => ({ status: "unavailable" }),
    }), []);
    return <div data-testid="mock-pixel-stadium-stage" />;
  }),
}));
import type { ServerMatchTiming } from "@/repositories/api/apiClient";
import { getBackViewTimeline } from "@/engine/stage/backViewTimeline";
import type { StagePlayback } from "@/engine/stage/stadiumStageController";
import { MATCH_UI_TIMING } from "@/components/match/timing";
import { getAnimationsForOutcome, type GameMode } from "@/contracts/game";
import type {
  DailyEntry,
  DailyStatus,
  MatchRepository,
  MatchHintPayload,
  PostMatchRareExample,
  TriviaRepository,
} from "@/contracts/repositories";
import {
  isSkinBonusActive,
  resolveEffectiveSkinBonuses,
} from "@/contracts/skins";
import type { StageCommand } from "@/contracts/stage";
import type {
  AnswerEvaluationResult,
  MatchState,
  MatchSummary,
  TriviaPromptPublic,
} from "@/contracts/trivia";
import {
  FullTimeCard,
  LockInButton,
  MatchMenuSheet,
  MatchScreen,
  PlayLobby,
  summaryToDailyEntry,
  useMatchFlow,
  type MatchSoundEvent,
} from "@/components/match";
import { useUtcDayClock } from "@/components/match/useUtcDayClock";
import { FootballKrillionShell } from "@/components/shell/FootballKrillionShell";
import {
  attachUiTapListener,
  playMatchSoundEvent,
  type SoundEngine,
} from "@/engine/audio";
import {
  SYNTHETIC_ENTITY_CATALOG,
  rankAutocompleteSuggestions,
} from "@/engine/match";
import {
  DailyAlreadyPlayedError,
  DailyDateRolledError,
  DailyInProgressError,
} from "@/repositories/api/apiClient";
import {
  SYNTHETIC_FIXTURE_PROMPTS,
  SYNTHETIC_FIXTURE_SKINS,
  createLocalDailyProgressRepository,
  createLocalSkinInventoryRepository,
  createLocalUserPreferencesRepository,
  type KeyValueStore,
} from "@/repositories/local";

function createMemoryKeyValueStore(): KeyValueStore {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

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

function makeEval(
  idx: number,
  overrides: Partial<AnswerEvaluationResult> = {}
): AnswerEvaluationResult {
  return {
    promptId: PUBLIC_PROMPTS[idx]!.id,
    promptIndex: idx,
    isCorrect: true,
    normalizedInput: "kylian mbappe",
    matchedCanonicalName: "Kylian Mbappé",
    outcome: "screamer",
    basePoints: 75,
    skinBonusPoints: 0,
    totalPoints: 75,
    communityPickPercentage: 4.2,
    animationId: "screamer_bicycle_scorpion_kick",
    timedOut: false,
    evaluatedAtIso: "2026-12-12T12:00:00.000Z",
    ...overrides,
  };
}

function makeDailyEntry(overrides: Partial<DailyEntry> = {}): DailyEntry {
  return {
    dateUtc: "2026-12-12",
    matchId: "fk-daily-12",
    dailyNumber: 12,
    totalScore: 485,
    baseScore: 485,
    mode: "daily",
    outcomes: [
      "screamer",
      "outside_box",
      "miss",
      "half_field",
      "inside_box",
      "screamer",
      "screamer",
    ],
    completedAtIso: "2026-12-12T10:00:00.000Z",
    ...overrides,
  };
}

function makeSummary(
  mode: GameMode,
  overrides: Partial<MatchSummary> = {}
): MatchSummary {
  const skinBonusActive = isSkinBonusActive(mode);
  const results = PUBLIC_PROMPTS.map((_, idx) =>
    makeEval(idx, {
      outcome: idx === 0 ? "screamer" : "tap_in",
      basePoints: idx === 0 ? 75 : 10,
      skinBonusPoints: skinBonusActive ? (idx === 0 ? 15 : 2) : 0,
      totalPoints:
        (idx === 0 ? 75 : 10) + (skinBonusActive ? (idx === 0 ? 15 : 2) : 0),
      animationId:
        idx === 0 ? "screamer_bicycle_scorpion_kick" : "tap_in_back_post",
    })
  );
  const baseScore = results.reduce((s, r) => s + r.basePoints, 0);
  const skinBonusScore = results.reduce((s, r) => s + r.skinBonusPoints, 0);

  return {
    matchId: `m-${mode}-1`,
    mode,
    totalPrompts: 7,
    correctCount: 7,
    baseScore,
    skinBonusScore,
    totalScore: baseScore + skinBonusScore,
    maxBaseScore: 700,
    skinBonusActive,
    equippedSkinId: SYNTHETIC_FIXTURE_SKINS[2]!.id,
    krillCoinsEarned: 44,
    gachaTicketsEarned: 0,
    results,
    dailyDateUtc: mode === "daily" ? "2026-12-12" : null,
    completedAtIso: "2026-12-12T12:00:00.000Z",
    ...overrides,
  };
}

function makeMockSoundEngine(): {
  readonly engine: SoundEngine;
  readonly unlock: ReturnType<typeof vi.fn>;
  readonly attachAudioUnlockListeners: ReturnType<typeof vi.fn>;
  readonly detachUnlock: ReturnType<typeof vi.fn>;
  readonly setMuted: ReturnType<typeof vi.fn>;
  readonly setTheme: ReturnType<typeof vi.fn>;
  readonly play: ReturnType<typeof vi.fn>;
} {
  let muted = true;
  const detachUnlock = vi.fn();
  const unlock = vi.fn(async () => true);
  const attachAudioUnlockListeners = vi.fn(() => detachUnlock);
  const setMuted = vi.fn((next: boolean) => {
    muted = next;
  });
  const setTheme = vi.fn();
  const play = vi.fn(() => !muted);
  return {
    engine: {
      unlock,
      attachAudioUnlockListeners,
      setMuted,
      isMuted: () => muted,
      setTheme,
      play,
    },
    unlock,
    attachAudioUnlockListeners,
    detachUnlock,
    setMuted,
    setTheme,
    play,
  };
}

function makeCreatedMatch(
  mode: GameMode,
  matchId = `fk-${mode}-1`
): MatchState {
  return {
    matchId,
    mode,
    theme: "matchday",
    phase: "preview",
    currentPromptIndex: 0,
    totalPrompts: PUBLIC_PROMPTS.length,
    prompts: PUBLIC_PROMPTS,
    results: [],
    equippedSkinId: SYNTHETIC_FIXTURE_SKINS[2]!.id,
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

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
}

function makeFlowOptions() {
  const matchRepo = {
    createMatch: vi.fn(async () => makeCreatedMatch("casual")),
    getMatch: vi.fn(),
    recordAnswerResult: vi.fn(async () => makeCreatedMatch("casual")),
    completeMatch: vi.fn(async () => makeSummary("casual")),
    listRecentMatches: vi.fn(async () => []),
  };
  const triviaRepo = {
    getDailyPack: vi.fn(),
    getRandomPack: vi.fn(),
    getPromptById: vi.fn(),
    evaluateAnswer: vi.fn(async () => makeEval(0)),
    requestHint: vi.fn(async (): Promise<MatchHintPayload | null> => null),
    reportMissingAnswer: vi.fn(),
    getPostMatchRareExamples: vi.fn(async () => ({})),
  };
  return {
    mode: "casual" as const,
    theme: "matchday" as const,
    equippedSkin: SYNTHETIC_FIXTURE_SKINS.find((skin) => skin.rarity === "SSR")!,
    stageDispatch: vi.fn(),
    onSelectMode: vi.fn(),
    onToast: vi.fn(),
    onSoundEvent: vi.fn(),
    onMatchCompleted: vi.fn(),
    matchRepo,
    triviaRepo,
  };
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("PB05-7 — Daily & Casual Lobby states, streak SVG, countdown, and radio integrity", () => {
  it("renders State A (not played) with Daily #12, UTC date badge, pixel flame streak, Fair Field badge, Play Daily CTA, and zero nested buttons inside radio cards", () => {
    const srSkin = SYNTHETIC_FIXTURE_SKINS.find((s) => s.rarity === "SR")!;
    render(
      <PlayLobby
        selectedMode="daily"
        onSelectMode={vi.fn()}
        equippedSkin={srSkin}
        krillCoins={1240}
        dailyDateUtc="2026-12-12"
        dailyNumber={12}
        dailyResetAtIso="2026-12-13T00:00:00.000Z"
        dailyMsUntilReset={5 * 3600 * 1000 + 12 * 60 * 1000 + 9 * 1000}
        dailyCompletedEntry={null}
        dailyStreak={{ current: 3, best: 9, alive: true }}
        isStarting={false}
        onKickOff={vi.fn()}
        isPracticeBuild={false}
      />
    );

    expect(screen.getByText("Daily #12")).toBeTruthy();
    expect(screen.getByTestId("daily-date-badge").textContent).toBe("12 DEC UTC");
    expect(screen.getByTestId("daily-streak-pill").textContent).toContain(
      "3-day streak"
    );
    expect(
      screen.getByTestId("streak-flame-icon").getAttribute("data-active")
    ).toBe("true");
    expect(screen.getByText("0 Skin Bonus · Fair Field")).toBeTruthy();
    expect(screen.getByTestId("daily-reset-countdown").textContent).toBe(
      "Resets in 05:12:09"
    );
    expect(screen.getByTestId("kick-off-button").textContent).toContain(
      "Play Daily"
    );

    // Casual card displays equipped skin summary, exact resolved bonuses, and Krill Coins wallet
    const expectedBonuses = resolveEffectiveSkinBonuses("casual", srSkin);
    expect(expectedBonuses.length).toBeGreaterThan(0);
    expect(screen.getByTestId("casual-skin-summary").textContent).toContain(
      "SR"
    );
    expect(screen.getByTestId("casual-krill-coins").textContent).toContain(
      "1,240 Krill Coins"
    );

    // No nested clickable buttons inside any role="radio" card
    for (const radio of screen.getAllByRole("radio")) {
      expect(radio.querySelectorAll("button")).toHaveLength(0);
    }
  });

  it("renders Starter skin cosmetic preview chip when Casual has no active bonuses", () => {
    const starterSkin = SYNTHETIC_FIXTURE_SKINS.find(
      (s) => resolveEffectiveSkinBonuses("casual", s).length === 0
    )!;
    render(
      <PlayLobby
        selectedMode="casual"
        onSelectMode={vi.fn()}
        equippedSkin={starterSkin}
        krillCoins={300}
        dailyDateUtc="2026-12-12"
        dailyNumber={12}
        dailyResetAtIso="2026-12-13T00:00:00.000Z"
        dailyMsUntilReset={3600_000}
        dailyCompletedEntry={null}
        dailyStreak={{ current: 0, best: 0, alive: false }}
        isStarting={false}
        onKickOff={vi.fn()}
        isPracticeBuild={false}
      />
    );

    expect(screen.getByTestId("casual-starter-chip").textContent).toBe(
      "Starter skin · cosmetic preview"
    );
    expect(screen.getByTestId("daily-streak-pill").textContent).toContain(
      "Start a streak today"
    );
    expect(screen.getByTestId("kick-off-button").textContent).toContain(
      "Play Casual"
    );
  });

  it("renders State B (completed today) with score, 7-pip strip, Best streak, Next Daily countdown, and Play Casual + Share result CTA pair", () => {
    const onPlayCasualFromDaily = vi.fn();
    const onShareDailyResult = vi.fn();
    const onKickOff = vi.fn();
    const entry = makeDailyEntry();

    render(
      <PlayLobby
        selectedMode="daily"
        onSelectMode={vi.fn()}
        equippedSkin={SYNTHETIC_FIXTURE_SKINS[2]!}
        krillCoins={1240}
        dailyDateUtc="2026-12-12"
        dailyNumber={12}
        dailyResetAtIso="2026-12-13T00:00:00.000Z"
        dailyMsUntilReset={5 * 3600 * 1000 + 12 * 60 * 1000 + 9 * 1000}
        dailyCompletedEntry={entry}
        dailyStreak={{ current: 4, best: 9, alive: true }}
        isStarting={false}
        onKickOff={onKickOff}
        onPlayCasualFromDaily={onPlayCasualFromDaily}
        onShareDailyResult={onShareDailyResult}
        isPracticeBuild={false}
      />
    );

    expect(screen.getByTestId("daily-complete-heading").textContent).toBe(
      "Daily complete"
    );
    expect(screen.getByTestId("daily-complete-score").textContent).toBe(
      "485 / 700"
    );
    const pipStrip = screen.getByTestId("daily-complete-pip-strip");
    expect(pipStrip.querySelectorAll('[data-testid^="daily-pip-"]')).toHaveLength(
      7
    );
    expect(screen.getByTestId("daily-streak-pill").textContent).toContain(
      "4-day streak"
    );
    expect(screen.getByTestId("daily-best-streak").textContent).toBe("Best 9");
    expect(screen.getByTestId("daily-next-countdown").textContent).toBe(
      "Next Daily in 05:12:09"
    );

    const primaryBtn = screen.getByTestId("kick-off-button");
    const shareBtn = screen.getByTestId("lobby-share-daily-button");
    expect(primaryBtn.textContent).toContain("Play Casual");
    expect(shareBtn.textContent).toContain("Share result");

    // Clicking Play Casual routes to Casual, never starting a second Daily match
    fireEvent.click(primaryBtn);
    expect(onPlayCasualFromDaily).toHaveBeenCalledTimes(1);
    expect(onKickOff).not.toHaveBeenCalled();

    fireEvent.click(shareBtn);
    expect(onShareDailyResult).toHaveBeenCalledTimes(1);

    // Still zero buttons nested inside role="radio"
    for (const radio of screen.getAllByRole("radio")) {
      expect(radio.querySelectorAll("button")).toHaveLength(0);
    }
  });
});

describe("PB05-4 — FullTimeCard Daily header, streak, Casual Play again primary, and O5 anti-spoiler", () => {
  it("hides Rare answer: in Daily even with stubbed rareExamples, and shows Daily header + streak + New best!", () => {
    const rareExamples: Readonly<Record<string, PostMatchRareExample>> = {
      [PUBLIC_PROMPTS[0]!.id]: {
        canonicalName: "Martin Ødegaard",
        tier: "half_field",
      },
    };

    render(
      <FullTimeCard
        summary={makeSummary("daily")}
        prompts={PUBLIC_PROMPTS}
        rawInputs={PUBLIC_PROMPTS.map(() => "Kylian Mbappé")}
        reducedMotion
        rareExamples={rareExamples}
        dailyStreak={{ current: 4, best: 4, isNewBest: true }}
        onShare={vi.fn()}
        onPlayAgain={vi.fn()}
        onSwitchMode={vi.fn()}
        onReport={vi.fn()}
        headingRef={createRef()}
      />
    );

    expect(screen.getByTestId("full-time-daily-header").textContent).toBe(
      "Daily #12 · 12 Dec UTC"
    );
    expect(screen.getByTestId("full-time-daily-streak").textContent).toContain(
      "4-day streak"
    );
    expect(screen.getByTestId("full-time-new-best").textContent).toBe(
      "New best!"
    );
    expect(screen.queryByText(/Rare answer:/i)).toBeNull();
    expect(screen.queryByText(/Martin Ødegaard/)).toBeNull();
    expect(
      screen.getByTestId("share-result-button").className
    ).toContain("btn-primary");
  });

  it("shows Rare answer: in Casual expanded rows only and hides when it equals player's own answer", () => {
    const rareExamples: Readonly<Record<string, PostMatchRareExample>> = {
      [PUBLIC_PROMPTS[0]!.id]: {
        canonicalName: "Martin Ødegaard",
        tier: "half_field",
      },
      [PUBLIC_PROMPTS[1]!.id]: {
        canonicalName: "Kylian Mbappé",
        tier: "screamer",
      },
    };

    render(
      <FullTimeCard
        summary={makeSummary("casual")}
        prompts={PUBLIC_PROMPTS}
        rawInputs={PUBLIC_PROMPTS.map(() => "Kylian Mbappé")}
        reducedMotion
        rareExamples={rareExamples}
        onShare={vi.fn()}
        onPlayAgain={vi.fn()}
        onSwitchMode={vi.fn()}
        onReport={vi.fn()}
        headingRef={createRef()}
      />
    );

    // Row 0 is expanded (best shot) and differs from player's answer
    expect(screen.getByTestId("rare-example-answer-0").textContent).toContain(
      "Rare answer:"
    );
    expect(screen.getByTestId("rare-example-answer-0").textContent).toContain(
      "Martin Ødegaard"
    );
    expect(screen.getByTestId("play-again-button").className).toContain(
      "btn-primary"
    );

    // Expanding row 1 where player already gave the rare canonical answer hides Rare answer:
    const row1Toggle = screen
      .getByTestId("shot-list")
      .querySelector("#shot-row-1 button")!;
    fireEvent.click(row1Toggle);
    expect(screen.queryByTestId("rare-example-answer-1")).toBeNull();
  });
});

describe("PB05 Daily Quit Guard & MatchMenuSheet copy", () => {
  it("keeps menu focus through rerenders and restores the opener on Escape", () => {
    const originalClose = vi.fn();
    const latestClose = vi.fn();
    function menu(open: boolean, onClose: () => void) {
      return (
        <>
          <button type="button">Open match menu</button>
          <MatchMenuSheet
            open={open}
            clockRunning
            theme="matchday"
            isMuted={false}
            motionPref="system"
            onToggleTheme={vi.fn()}
            onToggleSound={vi.fn()}
            onSelectMotion={vi.fn()}
            onClose={onClose}
            onQuitConfirmed={vi.fn()}
          />
        </>
      );
    }

    const { rerender } = render(menu(false, originalClose));
    const opener = screen.getByRole("button", { name: "Open match menu" });
    opener.focus();
    rerender(menu(true, originalClose));
    const sound = screen.getByTestId("menu-sound-toggle");
    sound.focus();

    rerender(menu(true, latestClose));
    expect(document.activeElement).toBe(sound);
    fireEvent.keyDown(sound, { key: "Escape" });
    expect(latestClose).toHaveBeenCalledOnce();
    expect(originalClose).not.toHaveBeenCalled();

    rerender(menu(false, latestClose));
    expect(document.activeElement).toBe(opener);
  });

  it("renders Daily forfeit warning copy in MatchMenuSheet for daily mode and standard copy for casual", () => {
    const onQuit = vi.fn();
    const { rerender } = render(
      <MatchMenuSheet
        open
        mode="daily"
        clockRunning
        theme="matchday"
        isMuted={false}
        motionPref="system"
        onToggleTheme={vi.fn()}
        onToggleSound={vi.fn()}
        onSelectMotion={vi.fn()}
        onClose={vi.fn()}
        onQuitConfirmed={onQuit}
      />
    );

    // Sound toggle carries data-sfx="none"
    expect(
      screen.getByTestId("menu-sound-toggle").getAttribute("data-sfx")
    ).toBe("none");

    fireEvent.click(screen.getByText("Quit match"));
    expect(screen.getByText("Quit today's Daily?")).toBeTruthy();
    expect(
      screen.getByText(
        "Your Daily ends here and unanswered prompts count as misses. You can't replay it today."
      )
    ).toBeTruthy();
    expect(screen.getByTestId("confirm-quit-button").textContent).toContain(
      "Quit Daily"
    );
    fireEvent.click(screen.getByTestId("confirm-quit-button"));
    expect(onQuit).toHaveBeenCalledTimes(1);

    rerender(
      <MatchMenuSheet
        open
        mode="casual"
        clockRunning
        theme="matchday"
        isMuted={false}
        motionPref="system"
        onToggleTheme={vi.fn()}
        onToggleSound={vi.fn()}
        onSelectMotion={vi.fn()}
        onClose={vi.fn()}
        onQuitConfirmed={onQuit}
      />
    );
    fireEvent.click(screen.getByText("Quit match"));
    expect(screen.getByText("Quit this match?")).toBeTruthy();
    expect(screen.getByText("This match won't be saved.")).toBeTruthy();
  });
});

describe("match progress animation lifetimes", () => {
  const hold = { startedAtPerfMs: 0, durationMs: 1000, remainingMs: 1000, paused: false };
  const result = makeEval(0);
  const reveal = () => (
    <RevealPanel
      result={result}
      rawInput=""
      skinBonusActive={false}
      isLastPrompt={false}
      reducedMotion
      hold={{ ...hold }}
      onNext={vi.fn()}
      nextRef={null}
    />
  );

  it("keeps the running reveal animation through an equivalent hold update", () => {
    vi.useFakeTimers();
    const { rerender } = render(reveal());
    act(() => vi.advanceTimersToNextFrame());
    act(() => vi.advanceTimersToNextFrame());
    const progress = screen.getByTestId("reveal-hold-bar");
    expect(progress.style.transition).toBe("transform 1000ms linear");
    expect(progress?.style.transform).toBe("scaleX(1)");

    rerender(reveal());
    act(() => vi.advanceTimersToNextFrame());
    expect(progress?.style.transform).toBe("scaleX(1)");
  });

  it.each([
    ["reveal hold bar", reveal],
    ["preview ring", () => <PreviewRing durationMs={3000} endsAtPerfMs={3000} />],
  ] as const)("cancels the %s's nested frame on unmount", (_name, content) => {
    vi.useFakeTimers();
    const { unmount } = render(content());
    act(() => vi.advanceTimersToNextFrame());
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("PB05-6, PB05-7 & PB05-8 — Shell integration: Daily status fetch, UTC rollover, wallet persistence, audio wiring", () => {
  it("hydrates Krill Coins from localSkinInventoryRepository (not hard-coded 300), fetches daily-status without calling getDailyPack/createMatch, and syncs mute/theme/unlock", async () => {
    const memStore = createMemoryKeyValueStore();
    const skinInventoryRepo = createLocalSkinInventoryRepository(memStore);
    await skinInventoryRepo.creditKrillCoins("prior-match", 940); // 300 + 940 = 1,240

    const localPrefs = createLocalUserPreferencesRepository(memStore);
    const saved = await localPrefs.savePreferences({ isMuted: false, lastMode: "daily" });
    const persisted = deferred<typeof saved>();
    const prefsRepo = { ...localPrefs, getPreferences: () => persisted.promise };
    const dailyProgressRepo = createLocalDailyProgressRepository(memStore);

    const getDailyStatus = vi.fn(
      async (): Promise<DailyStatus> => ({
        serverDailyDateUtc: "2026-12-12",
        dailyNumber: 12,
        nextResetAtUtcIso: "2026-12-13T00:00:00.000Z",
        attempt: null,
      })
    );
    const getDailyPack = vi.fn();
    const createMatch = vi.fn();
    const mockTriviaRepo: TriviaRepository & {
      readonly getDailyStatus: typeof getDailyStatus;
    } = {
      getDailyStatus,
      getDailyPack,
      getRandomPack: vi.fn(),
      getPromptById: vi.fn(),
      evaluateAnswer: vi.fn(),
      requestHint: vi.fn(),
      reportMissingAnswer: vi.fn(),
      getPostMatchRareExamples: vi.fn(async () => ({})),
    };
    const mockMatchRepo: MatchRepository = {
      createMatch,
      getMatch: vi.fn(),
      recordAnswerResult: vi.fn(),
      completeMatch: vi.fn(),
      listRecentMatches: vi.fn(async () => []),
    };

    const audio = makeMockSoundEngine();

    const { unmount } = render(
      <FootballKrillionShell
        initialTheme="matchday"
        initialMotionPreference="reduce"
        soundEngine={audio.engine}
        prefsRepo={prefsRepo}
        dailyProgressRepo={dailyProgressRepo}
        skinInventoryRepo={skinInventoryRepo}
        triviaRepo={mockTriviaRepo}
        matchRepo={mockMatchRepo}
        nowFn={() => Date.parse("2026-12-12T18:00:00.000Z")}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId("header-krill-coins").textContent).toContain(
        "1,240"
      );
    });
    expect(screen.getByTestId("casual-krill-coins").textContent).toContain(
      "1,240 Krill Coins"
    );

    // Lobby fetched daily-status and NEVER called getDailyPack or createMatch
    expect(getDailyStatus).toHaveBeenCalledTimes(1);
    expect(getDailyPack).not.toHaveBeenCalled();
    expect(createMatch).not.toHaveBeenCalled();

    expect(audio.attachAudioUnlockListeners).toHaveBeenCalledTimes(1);
    expect(audio.setMuted).toHaveBeenLastCalledWith(true);
    fireEvent.click(screen.getByTestId("mode-card-casual"));
    expect(audio.play).not.toHaveBeenCalled();

    await act(async () => persisted.resolve(saved));
    expect(audio.setMuted).toHaveBeenLastCalledWith(false);
    expect(audio.setTheme).toHaveBeenCalledWith("matchday");

    // Clicking a mode card plays ui_tap
    fireEvent.click(screen.getByTestId("mode-card-casual"));
    expect(audio.play).toHaveBeenCalledWith("ui_tap");

    // Clicking header Sound toggle mutes immediately WITHOUT playing ui_tap
    audio.play.mockClear();
    audio.setMuted.mockImplementationOnce(() => { throw new Error("Audio interrupted"); });
    fireEvent.click(screen.getByTestId("header-sound-toggle"));
    expect(audio.setMuted).toHaveBeenLastCalledWith(true);
    expect(audio.play).not.toHaveBeenCalledWith("ui_tap");
    await waitFor(async () => {
      expect((await localPrefs.getPreferences()).isMuted).toBe(true);
    });

    // Toggling Winter Krillion theme updates soundEngine theme
    fireEvent.click(screen.getByTitle("Winter Krillion theme"));
    expect(audio.setTheme).toHaveBeenLastCalledWith("christmas");

    unmount();
    expect(audio.detachUnlock).toHaveBeenCalledTimes(1);
  });

  it.each(["status", "unfinished status", "no local play", "different match", "unanswered forfeit"] as const)(
    "reconciles the Daily card and wallet on %s",
    async (scenario) => {
      const store = createMemoryKeyValueStore();
      const dailyProgressRepo = createLocalDailyProgressRepository(store);
      const skinInventoryRepo = createLocalSkinInventoryRepository(store);
      const matchId = "fk-daily-recovery";
      const hasLocalPlay = scenario !== "no local play";
      if (hasLocalPlay) {
        await dailyProgressRepo.recordCompletion(makeDailyEntry({
          matchId: scenario === "different match" ? "other-match" : matchId,
          provisional: true,
        }));
      }
      const summary = makeSummary("daily", {
        matchId,
        totalScore: 135,
        forfeitedWithoutAnswers: scenario === "unanswered forfeit",
      });
      const shouldComplete = scenario === "unfinished status";
      const completeMatch = vi.fn(async () => summary);
      const flowOptions = makeFlowOptions();
      const renderShell = () => render(
        <FootballKrillionShell
          initialTheme="matchday"
          initialMotionPreference="reduce"
          dailyProgressRepo={dailyProgressRepo}
          skinInventoryRepo={skinInventoryRepo}
          prefsRepo={createLocalUserPreferencesRepository(store)}
          soundEngine={makeMockSoundEngine().engine}
          matchRepo={{ ...flowOptions.matchRepo, completeMatch }}
          triviaRepo={{
            ...flowOptions.triviaRepo,
            getDailyStatus: async () => ({
              serverDailyDateUtc: "2026-12-12",
              dailyNumber: 12,
              nextResetAtUtcIso: "2026-12-13T00:00:00.000Z",
              attempt: { matchId, summary: shouldComplete && completeMatch.mock.calls.length === 0 ? null : summary },
            }),
          }}
          nowFn={() => Date.parse("2026-12-12T18:00:00.000Z")}
        />
      );
      const { unmount } = renderShell();
      await screen.findByText("135 / 700");
      const earnsCoins = scenario === "status" || shouldComplete;
      await waitFor(async () => {
        expect((await skinInventoryRepo.getInventory()).krillCoins).toBe(earnsCoins ? 344 : 300);
      });
      expect(completeMatch).toHaveBeenCalledTimes(shouldComplete ? 1 : 0);

      unmount();
      renderShell();
      await screen.findByText("135 / 700");
      expect((await skinInventoryRepo.getInventory()).creditedMatchIds).toEqual(
        earnsCoins ? [matchId] : []
      );
      expect(completeMatch).toHaveBeenCalledTimes(shouldComplete ? 1 : 0);
    }
  );

  it.each(["only the final whistle missing", "already played"] as const)(
    "only credits a Daily this device finishes itself (%s)",
    async (scenario) => {
      const store = createMemoryKeyValueStore();
      const prefsRepo = createLocalUserPreferencesRepository(store);
      await prefsRepo.savePreferences({ lastMode: "daily" });
      const dailyProgressRepo = createLocalDailyProgressRepository(store);
      const skinInventoryRepo = createLocalSkinInventoryRepository(store);
      const matchId = "fk-daily-duplicate";
      const summary = makeSummary("daily", { matchId });
      const shouldComplete = scenario === "only the final whistle missing";
      const completeMatch = vi.fn(async () => summary);
      const options = makeFlowOptions();
      render(
        <FootballKrillionShell
          initialTheme="matchday"
          initialMotionPreference="reduce"
          prefsRepo={prefsRepo}
          dailyProgressRepo={dailyProgressRepo}
          skinInventoryRepo={skinInventoryRepo}
          soundEngine={makeMockSoundEngine().engine}
          matchRepo={{
            ...options.matchRepo,
            createMatch: async () => {
              throw shouldComplete
                ? new DailyInProgressError("Daily in progress", { matchId })
                : new DailyAlreadyPlayedError("Daily already played", { existingMatchId: matchId, summary });
            },
            resumeMatch: async () => ({
              ...(await options.matchRepo.createMatch()),
              matchId,
              results: summary.results,
            }),
            completeMatch,
          }}
          triviaRepo={options.triviaRepo}
          nowFn={() => Date.parse("2026-12-12T18:00:00.000Z")}
        />
      );
      await screen.findByText("Play Daily");
      fireEvent.click(screen.getByTestId("kick-off-button"));
      await screen.findByTestId("daily-complete-heading");
      expect(completeMatch).toHaveBeenCalledTimes(shouldComplete ? 1 : 0);
      expect((await skinInventoryRepo.getInventory()).creditedMatchIds).toEqual(
        shouldComplete ? [matchId] : []
      );
    }
  );

  it("hydrates the Daily date from the server render even when the device is a day ahead", async () => {
    vi.useFakeTimers();
    const serverNow = Date.parse("2026-12-12T12:00:00.000Z");
    const deviceNow = serverNow + 25 * 60 * 60 * 1000;
    function Clock({ now }: { now: number }) {
      return <span>{useUtcDayClock(() => now, null, serverNow).todayKey}</span>;
    }
    const container = document.createElement("div");
    container.innerHTML = renderToString(<Clock now={serverNow} />);
    const onRecoverableError = vi.fn();
    const root = hydrateRoot(container, <Clock now={deviceNow} />, { onRecoverableError });
    try {
      await act(async () => {});
      act(() => vi.advanceTimersByTime(1000));
      expect(container.textContent).toBe("2026-12-12");
      expect(onRecoverableError).not.toHaveBeenCalled();
    } finally {
      act(() => root.unmount());
    }
  });

  it("rolls State B back to State A automatically across 00:00 UTC without reload", async () => {
    vi.useFakeTimers();
    let nowMs = Date.parse("2026-12-14T00:59:58.000Z");
    const deviceSkewMs = 25 * 60 * 60 * 1000;
    vi.setSystemTime(nowMs);

    const memStore = createMemoryKeyValueStore();
    const prefsRepo = createLocalUserPreferencesRepository(memStore);
    await prefsRepo.savePreferences({ lastMode: "daily" });
    const dailyProgressRepo = createLocalDailyProgressRepository(memStore);
    await dailyProgressRepo.recordCompletion(makeDailyEntry());
    const skinInventoryRepo = createLocalSkinInventoryRepository(memStore);

    const getDailyStatus = vi.fn(
      async () => {
        const serverNowMs = nowMs - deviceSkewMs;
        const utc = new Date(serverNowMs).toISOString().slice(0, 10);
        return {
          serverNowMs,
          serverDailyDateUtc: utc,
          dailyNumber: utc === "2026-12-12" ? 12 : 13,
          nextResetAtUtcIso:
            utc === "2026-12-12"
              ? "2026-12-13T00:00:00.000Z"
              : "2026-12-14T00:00:00.000Z",
          attempt: null,
        };
      }
    );

    const audio = makeMockSoundEngine();

    render(
      <FootballKrillionShell
        initialTheme="matchday"
        initialMotionPreference="reduce"
        soundEngine={audio.engine}
        prefsRepo={prefsRepo}
        dailyProgressRepo={dailyProgressRepo}
        skinInventoryRepo={skinInventoryRepo}
        triviaRepo={{
          getDailyStatus,
          getDailyPack: vi.fn(),
          getRandomPack: vi.fn(),
          getPromptById: vi.fn(),
          evaluateAnswer: vi.fn(),
          requestHint: vi.fn(),
          reportMissingAnswer: vi.fn(),
          getPostMatchRareExamples: vi.fn(async () => ({})),
        }}
        matchRepo={{
          createMatch: vi.fn(),
          getMatch: vi.fn(),
          recordAnswerResult: vi.fn(),
          completeMatch: vi.fn(),
          listRecentMatches: vi.fn(async () => []),
        }}
        nowFn={() => nowMs}
      />
    );

    await act(async () => {
      vi.advanceTimersByTime(10);
      await Promise.resolve();
    });
    // Flush the timer scheduled after applying the server clock offset.
    act(() => vi.advanceTimersByTime(10));

    expect(screen.getByTestId("daily-complete-heading").textContent).toBe(
      "Daily complete"
    );
    expect(screen.getByTestId("daily-next-countdown").textContent).toBe(
      "Next Daily in 00:00:02"
    );
    expect(stageRender.mock.lastCall?.[0]).toMatchObject({
      reportFps: false,
      onStateChange: undefined,
    });

    const stageRenders = stageRender.mock.calls.length;
    nowMs += 1000;
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.getByTestId("daily-next-countdown").textContent).toBe("Next Daily in 00:00:01");
    expect(stageRender).toHaveBeenCalledTimes(stageRenders);

    // Cross UTC midnight to 2026-12-13
    nowMs = Date.parse("2026-12-14T01:00:01.000Z");
    vi.setSystemTime(nowMs);
    await act(async () => {
      vi.advanceTimersByTime(2500);
      await Promise.resolve();
    });

    expect(screen.queryByTestId("daily-complete-heading")).toBeNull();
    expect(screen.getByText("Daily #13")).toBeTruthy();
    expect(screen.getByTestId("daily-date-badge").textContent).toBe(
      "13 DEC UTC"
    );
    expect(screen.getByTestId("kick-off-button").textContent).toContain(
      "Play Daily"
    );
  });

  it("reuses the server date after DAILY_DATE_ROLLED when the status refresh fails", async () => {
    const memStore = createMemoryKeyValueStore();
    const prefsRepo = createLocalUserPreferencesRepository(memStore);
    await prefsRepo.savePreferences({ lastMode: "daily" });
    const dailyProgressRepo = createLocalDailyProgressRepository(memStore);
    const skinInventoryRepo = createLocalSkinInventoryRepository(memStore);

    const getDailyStatus = vi.fn(async () => {
      throw new Error("Daily status is unavailable");
    });

    const createMatch = vi.fn<MatchRepository["createMatch"]>()
      .mockRejectedValueOnce(new DailyDateRolledError("A new Daily just started. Refreshing…", {
        serverDailyDateUtc: "2026-12-13",
      }))
      .mockResolvedValueOnce(makeCreatedMatch("daily"));

    const audio = makeMockSoundEngine();

    render(
      <FootballKrillionShell
        initialTheme="matchday"
        initialMotionPreference="reduce"
        soundEngine={audio.engine}
        prefsRepo={prefsRepo}
        dailyProgressRepo={dailyProgressRepo}
        skinInventoryRepo={skinInventoryRepo}
        triviaRepo={{
          getDailyStatus,
          getDailyPack: vi.fn(),
          getRandomPack: vi.fn(),
          getPromptById: vi.fn(),
          evaluateAnswer: vi.fn(),
          requestHint: vi.fn(),
          reportMissingAnswer: vi.fn(),
          getPostMatchRareExamples: vi.fn(async () => ({})),
        }}
        matchRepo={{
          createMatch,
          getMatch: vi.fn(),
          recordAnswerResult: vi.fn(),
          completeMatch: vi.fn(),
          listRecentMatches: vi.fn(async () => []),
        }}
        nowFn={() => Date.parse("2026-12-14T12:00:00.000Z")}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId("kick-off-button").textContent).toContain(
        "Play Daily"
      );
    });

    fireEvent.click(screen.getByTestId("kick-off-button"));

    await waitFor(() => {
      expect(screen.getByTestId("daily-rollover-notice").textContent).toBe(
        "Today's Daily just rolled over to 2026-12-13"
      );
    });
    expect(screen.getByText("Daily #13")).toBeTruthy();
    expect(createMatch).toHaveBeenNthCalledWith(1, expect.objectContaining({
      clientDailyDateUtc: "2026-12-14",
    }));

    fireEvent.click(screen.getByTestId("kick-off-button"));
    await waitFor(() => expect(createMatch).toHaveBeenNthCalledWith(
      2, expect.objectContaining({ clientDailyDateUtc: "2026-12-13" })
    ));
  });
});

describe("PB05-8 & Match Flow — Daily forfeit lock, Casual recentPromptIds + wallet idempotency, audio events & onContact dedupe", () => {
  it("forfeits an active Daily match on quitToLobby and records completion so Daily cannot be replayed", async () => {
    const forfeitedSummary = makeSummary("daily", {
      matchId: "fk-daily-forfeit-1",
      baseScore: 0,
      totalScore: 0,
      correctCount: 0,
      results: PUBLIC_PROMPTS.map((_, idx) =>
        makeEval(idx, {
          isCorrect: false,
          outcome: "miss",
          basePoints: 0,
          totalPoints: 0,
          matchedCanonicalName: null,
          timedOut: true,
          animationId: "miss_fingertip_save",
        })
      ),
    });
    const completeMatch = vi.fn(async () => forfeitedSummary);
    const onMatchCompleted = vi.fn();

    const { result } = renderHook(() =>
      useMatchFlow({
        mode: "daily",
        theme: "matchday",
        equippedSkin: SYNTHETIC_FIXTURE_SKINS[0]!,
        stageDispatch: vi.fn(),
        onSelectMode: vi.fn(),
        onToast: vi.fn(),
        onMatchCompleted,
        dailyDateUtc: "2026-12-12",
        matchRepo: {
          createMatch: vi.fn(async () =>
            makeCreatedMatch("daily", "fk-daily-forfeit-1")
          ),
          getMatch: vi.fn(),
          recordAnswerResult: vi.fn(),
          completeMatch,
          listRecentMatches: vi.fn(async () => []),
        },
        triviaRepo: {
          getDailyPack: vi.fn(),
          getRandomPack: vi.fn(),
          getPromptById: vi.fn(),
          evaluateAnswer: vi.fn(),
          requestHint: vi.fn(),
          reportMissingAnswer: vi.fn(),
          getPostMatchRareExamples: vi.fn(async () => ({})),
        },
      })
    );

    await act(async () => {
      await result.current.startMatch("daily");
    });
    expect(result.current.isInMatch).toBe(true);

    act(() => {
      result.current.quitToLobby();
    });

    expect(result.current.isInMatch).toBe(false);
    await waitFor(() => {
      expect(completeMatch).toHaveBeenCalledWith("fk-daily-forfeit-1", {
        forfeit: true,
      });
      expect(onMatchCompleted).toHaveBeenCalledWith(
        forfeitedSummary,
        PUBLIC_PROMPTS.map((p) => p.id)
      );
    });
  });

  it("409 DAILY_ALREADY_PLAYED forwards the stored summary and completes nothing", async () => {
    const summary = makeSummary("daily", { matchId: "fk-daily-existing" });
    const completeMatch = vi.fn(async () => summary);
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
            throw new DailyAlreadyPlayedError(
              "You've already played today's Daily.",
              { existingMatchId: "fk-daily-existing", summary }
            );
          }),
          getMatch: vi.fn(),
          recordAnswerResult: vi.fn(),
          completeMatch,
          listRecentMatches: vi.fn(async () => []),
        },
      })
    );

    await act(async () => {
      await result.current.startMatch("daily");
    });

    expect(completeMatch).not.toHaveBeenCalled();
    expect(onDailyAlreadyPlayed).toHaveBeenCalledWith({
      existingMatchId: "fk-daily-existing",
      summary,
      completedHere: false,
    });
    expect(onToast).toHaveBeenCalledWith(
      "You've already played today's Daily."
    );
  });

  it("passes recentPromptIds for Casual matches and supports idempotent Krill Coins credit across reloads", async () => {
    const memStore = createMemoryKeyValueStore();
    const skinRepo1 = createLocalSkinInventoryRepository(memStore);
    const afterFirst = await skinRepo1.creditKrillCoins("casual-m1", 44);
    expect(afterFirst.krillCoins).toBe(344);
    // Repeat credit with same matchId is a strict no-op
    const afterDup = await skinRepo1.creditKrillCoins("casual-m1", 44);
    expect(afterDup.krillCoins).toBe(344);
    // Survives repository re-creation over the same storage
    const skinRepo2 = createLocalSkinInventoryRepository(memStore);
    expect((await skinRepo2.getInventory()).krillCoins).toBe(344);

    const createMatch = vi.fn(async () => makeCreatedMatch("casual"));
    const { result } = renderHook(() =>
      useMatchFlow({
        mode: "casual",
        theme: "matchday",
        equippedSkin: SYNTHETIC_FIXTURE_SKINS[2]!,
        stageDispatch: vi.fn(),
        onSelectMode: vi.fn(),
        onToast: vi.fn(),
        recentCasualPromptIds: ["p1", "p2", "p3"],
        matchRepo: {
          createMatch,
          getMatch: vi.fn(),
          recordAnswerResult: vi.fn(),
          completeMatch: vi.fn(),
          listRecentMatches: vi.fn(async () => []),
        },
      })
    );

    await act(async () => {
      await result.current.startMatch("casual");
    });

    expect(createMatch).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: "casual",
        recentPromptIds: ["p1", "p2", "p3"],
      })
    );
  });

  it("emits prompt_preview, kickoff_whistle, countdown ticks without double-firing, answer_selected + lock_in, and deduped kick_contact via stage onContact & fallback", async () => {
    vi.useFakeTimers();
    const events: MatchSoundEvent[] = [];
    const halfFieldAnimId = getAnimationsForOutcome("half_field")[0]!.id;
    const evalResult = makeEval(0, {
      outcome: "half_field",
      basePoints: 100,
      animationId: halfFieldAnimId,
    });

    const { result } = renderHook(() =>
      useMatchFlow({
        mode: "casual",
        theme: "matchday",
        equippedSkin: SYNTHETIC_FIXTURE_SKINS[0]!,
        stageDispatch: vi.fn(),
        onSelectMode: vi.fn(),
        onToast: vi.fn(),
        onSoundEvent: (e) => events.push(e),
        matchRepo: {
          createMatch: vi.fn(async () => makeCreatedMatch("casual")),
          getMatch: vi.fn(),
          recordAnswerResult: vi.fn(async () => makeCreatedMatch("casual")),
          completeMatch: vi.fn(async () => makeSummary("casual")),
          listRecentMatches: vi.fn(async () => []),
        },
        triviaRepo: {
          getDailyPack: vi.fn(),
          getRandomPack: vi.fn(),
          getPromptById: vi.fn(),
          evaluateAnswer: vi.fn(async () => evalResult),
          requestHint: vi.fn(),
          reportMissingAnswer: vi.fn(),
          getPostMatchRareExamples: vi.fn(async () => ({})),
        },
      })
    );

    // 1. Start match -> prompt_preview
    await act(async () => {
      await result.current.startMatch("casual");
    });
    expect(events).toContainEqual({ type: "prompt_preview" });

    // 2. Preview finishes -> kickoff_whistle
    await act(async () => {
      vi.advanceTimersByTime(3100);
    });
    expect(events).toContainEqual({ type: "kickoff_whistle" });

    // 3. Advance to 4 seconds left -> ticks 5 and 4 fire once each
    await act(async () => {
      vi.advanceTimersByTime(21_100);
    });
    const tick5Count = events.filter(
      (e) => typeof e !== "string" && e.type === "tick" && e.secondsLeft === 5
    ).length;
    const tick4Count = events.filter(
      (e) => typeof e !== "string" && e.type === "tick" && e.secondsLeft === 4
    ).length;
    expect(tick5Count).toBe(1);
    expect(tick4Count).toBe(1);

    expect(result.current.ui.kickoffPlateVisible).toBe(false);

    // 4. Submit suggestion -> answer_selected + lock_in
    const suggestion = rankAutocompleteSuggestions(
      "mbappe",
      SYNTHETIC_ENTITY_CATALOG
    )[0]!;
    await act(async () => {
      result.current.submitSuggestion(suggestion);
      await Promise.resolve();
    });
    expect(events).toContainEqual({ type: "answer_selected" });
    expect(events).toContainEqual({ type: "lock_in" });

    const playedAnimationId = result.current.engine.lastResult!.animationId;
    // 5. Stage fires BOTH onContact AND onAnimationEvent("contact") + fallback timer passes -> kick_contact fires STRICTLY ONCE
    act(() => {
      result.current.handleStageContact({
        animationId: playedAnimationId,
        contactAtMs: 320,
      });
      result.current.handleStageAnimationEvent({
        type: "contact",
        animationId: playedAnimationId,
        contactAtMs: 320,
      });
    });
    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    const kickEvents = events.filter(
      (e) => typeof e !== "string" && e.type === "kick_contact"
    );
    expect(kickEvents).toHaveLength(1);
    expect(kickEvents[0]).toEqual({
      type: "kick_contact",
      outcome: "half_field",
    });

    expect(events).not.toContainEqual({ type: "goal", tier: "half_field" });
    act(() => {
      result.current.handleStageAnimationEvent({ type: "impact", animationId: playedAnimationId });
      result.current.handleStageAnimationEvent({ type: "impact", animationId: playedAnimationId });
    });
    expect(events.filter((event) => typeof event !== "string" && event.type === "goal"))
      .toEqual([{ type: "goal", tier: "half_field" }]);
  });

  it("uses the clip timeline for fallback contact and impact when the stage emits neither", async () => {
    vi.useFakeTimers();
    const events: MatchSoundEvent[] = [];
    const evalResult = makeEval(0, {
      outcome: "screamer",
      animationId: "screamer_bicycle_scorpion_kick",
    });

    const { result } = renderHook(() =>
      useMatchFlow({
        mode: "casual",
        theme: "matchday",
        equippedSkin: SYNTHETIC_FIXTURE_SKINS[0]!,
        stageDispatch: vi.fn(),
        onSelectMode: vi.fn(),
        onToast: vi.fn(),
        onSoundEvent: (e) => events.push(e),
        matchRepo: {
          createMatch: vi.fn(async () => makeCreatedMatch("casual")),
          getMatch: vi.fn(),
          recordAnswerResult: vi.fn(async () => makeCreatedMatch("casual")),
          completeMatch: vi.fn(async () => makeSummary("casual")),
          listRecentMatches: vi.fn(async () => []),
        },
        triviaRepo: {
          getDailyPack: vi.fn(),
          getRandomPack: vi.fn(),
          getPromptById: vi.fn(),
          evaluateAnswer: vi.fn(async () => evalResult),
          requestHint: vi.fn(),
          reportMissingAnswer: vi.fn(),
          getPostMatchRareExamples: vi.fn(async () => ({})),
        },
      })
    );

    await act(async () => {
      await result.current.startMatch("casual");
    });
    await act(async () => {
      vi.advanceTimersByTime(3100);
    });
    await act(async () => {
      result.current.submitRawAnswer("Kylian Mbappé");
      await Promise.resolve();
    });

    await act(async () => {
      vi.advanceTimersByTime(750);
    });
    expect(result.current.ui.beat).toBe("reveal_awaiting_impact");
    expect(events).not.toContainEqual({ type: "goal", tier: "screamer" });

    const playedAnimationId = result.current.engine.lastResult!.animationId;
    const { durationMs, impactAtMs } = getBackViewTimeline(playedAnimationId, "striker");
    await act(async () => {
      vi.advanceTimersByTime(Math.ceil(impactAtMs) - 750);
    });
    expect(result.current.ui.beat).toBe("reveal_playing");
    expect(events).toContainEqual({ type: "goal", tier: "screamer" });

    const kickEvents = events.filter(
      (e) => typeof e !== "string" && e.type === "kick_contact"
    );
    expect(kickEvents).toHaveLength(1);
    expect(kickEvents[0]).toEqual({
      type: "kick_contact",
      outcome: "screamer",
    });
    act(() => vi.advanceTimersByTime(Math.ceil(durationMs - impactAtMs)));
    expect(result.current.ui.beat).toBe("reveal_holding");
  });

  it("clicking LockInButton with data-sfx='none' plays no ui_tap, and routes lock_in to ui_lockin once", () => {
    const audio = makeMockSoundEngine();
    audio.engine.setMuted(false);
    const onLockIn = vi.fn(() =>
      playMatchSoundEvent({ type: "lock_in" }, { engine: audio.engine })
    );

    const { container } = render(
      <div>
        <LockInButton state="ready" onPress={onLockIn} />
      </div>
    );

    const detach = attachUiTapListener(container, audio.engine);
    fireEvent.click(screen.getByTestId("lock-in-button"));
    detach();

    expect(audio.play).toHaveBeenCalledTimes(1);
    expect(audio.play).toHaveBeenCalledWith("ui_lockin");
    expect(audio.play).not.toHaveBeenCalledWith("ui_tap");
  });
});


describe("Phase 1 match race regressions", () => {
  it.each([
    ["half_field", "half_field_center_circle_lob"],
    ["miss", "miss_hit_the_woodwork"],
  ] as const)("keeps %s sound and the banner on the stage clock through a frame hitch", async (outcome, evaluatedAnimationId) => {
    vi.useFakeTimers();
    const options = makeFlowOptions();
    options.triviaRepo.evaluateAnswer.mockResolvedValue(makeEval(0, {
      isCorrect: outcome !== "miss",
      outcome,
      animationId: evaluatedAnimationId,
    }));
    let elapsedMs = 0;
    let clip: Extract<StageCommand, { type: "PLAY_ANIMATION" }> | null = null;
    const { result } = renderHook(() => useMatchFlow({
      ...options,
      stageDispatch: (command: StageCommand) => {
        if (command.type === "PLAY_ANIMATION") clip = command;
      },
      getStagePlayback: () => clip
        ? { status: "playing" as const, animationId: clip.animationId, elapsedMs }
        : { status: "idle" as const },
    }));

    await act(async () => { await result.current.startMatch(); });
    act(() => vi.advanceTimersByTime(3100));
    await act(async () => result.current.submitRawAnswer("SYNTHETIC_FIXTURE"));
    const animationId = result.current.engine.lastResult!.animationId;
    options.onSoundEvent.mockClear();

    const timeline = getBackViewTimeline(animationId, "striker");
    const tick = (wallMs: number) => act(() => {
      vi.advanceTimersByTime(wallMs);
      const previous = elapsedMs;
      elapsedMs += Math.min(50, wallMs);
      if (previous < timeline.contactTimeMs && elapsedMs >= timeline.contactTimeMs) {
        result.current.handleStageAnimationEvent({ type: "contact", animationId });
      }
      if (previous < timeline.impactAtMs && elapsedMs >= timeline.impactAtMs) {
        result.current.handleStageAnimationEvent({ type: "impact", animationId });
      }
      if (previous < timeline.durationMs && elapsedMs >= timeline.durationMs) {
        result.current.handleStageAnimationEvent({ type: "complete", animationId });
      }
    });
    const tickUntil = (targetMs: number) => {
      while (elapsedMs < targetMs) tick(Math.min(20, targetMs - elapsedMs));
    };

    tick(300);
    tickUntil(Math.floor(timeline.contactTimeMs) - 1);
    expect(options.onSoundEvent).not.toHaveBeenCalled();
    tick(20);
    const kick = { type: "kick_contact", outcome };
    expect(options.onSoundEvent).toHaveBeenCalledExactlyOnceWith(kick);

    tickUntil(Math.floor(timeline.impactAtMs) - 1);
    expect(result.current.ui.beat).toBe("reveal_awaiting_impact");
    expect(options.onSoundEvent).toHaveBeenCalledExactlyOnceWith(kick);
    tick(20);
    expect(options.onSoundEvent.mock.calls).toEqual([
      [kick],
      [outcome === "miss" ? { type: "miss", animationId } : { type: "goal", tier: outcome }],
    ]);
    expect(result.current.ui.beat).toBe("reveal_playing");

    // Accumulate enough additional drift to cross the old completion timer too.
    for (let frame = 0; frame < 5; frame += 1) tick(300);
    tickUntil(Math.floor(timeline.durationMs) - 1);
    expect(result.current.ui.beat).toBe("reveal_playing");
    tick(20);
    expect(result.current.ui.beat).toBe("reveal_holding");
    expect(options.onSoundEvent).toHaveBeenCalledTimes(2);
  });

  it("filters suggestions by prompt context and submits the matched alias even for a stale selection", async () => {
    vi.useFakeTimers();
    const options = makeFlowOptions();
    const match = makeCreatedMatch("casual");
    options.matchRepo.createMatch.mockResolvedValue({
      ...match,
      prompts: match.prompts.map((prompt) => ({
        ...prompt,
        answerEntityType: "country",
        context: { gender: "women", eraFrom: 2023, eraTo: 2023 },
      })),
    });
    const { result } = renderHook(() => useMatchFlow(options));
    await act(async () => { await result.current.startMatch(); });
    act(() => vi.advanceTimersByTime(3100));
    act(() => result.current.setInputValue("three li"));
    expect(result.current.suggestions).toEqual([]);

    const stale = rankAutocompleteSuggestions("three li", SYNTHETIC_ENTITY_CATALOG)[0]!;
    await act(async () => { result.current.submitSuggestion(stale); });
    expect(options.triviaRepo.evaluateAnswer).toHaveBeenCalledWith(
      expect.objectContaining({ rawInput: "Three Lions" })
    );
  });

  it("discards an old start response without releasing the new start lock", async () => {
    const options = makeFlowOptions();
    const first = deferred<MatchState>();
    const second = deferred<MatchState>();
    options.matchRepo.createMatch.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const { result } = renderHook(() => useMatchFlow(options));

    act(() => { void result.current.startMatch(); });
    act(() => result.current.quitToLobby());
    act(() => { void result.current.startMatch(); });
    await act(async () => first.resolve(makeCreatedMatch("casual", "old")));
    expect(result.current.ui.beat).toBe("starting");
    expect(result.current.engine.matchId).toBeNull();
    await act(async () => { await result.current.startMatch(); });
    expect(options.matchRepo.createMatch).toHaveBeenCalledTimes(2);

    await act(async () => second.resolve(makeCreatedMatch("casual", "new")));
    expect(result.current.engine.matchId).toBe("new");
    expect(options.onSoundEvent).toHaveBeenCalledExactlyOnceWith({ type: "prompt_preview" });
  });

  it("ignores a late answer and its slow label after quitting", async () => {
    vi.useFakeTimers();
    const options = makeFlowOptions();
    const pending = deferred<AnswerEvaluationResult>();
    options.triviaRepo.evaluateAnswer.mockReturnValueOnce(pending.promise);
    const { result } = renderHook(() => useMatchFlow(options));

    await act(async () => { await result.current.startMatch(); });
    act(() => vi.advanceTimersByTime(3100));
    act(() => result.current.submitRawAnswer("SYNTHETIC_FIXTURE"));
    expect(result.current.ui.beat).toBe("answering_submitting");
    act(() => result.current.quitToLobby());
    act(() => vi.advanceTimersByTime(700));
    expect(result.current.checkingSlow).toBe(false);

    await act(async () => pending.resolve(makeEval(0)));
    expect(result.current.ui.beat).toBe("lobby");
    expect(result.current.engine.results).toEqual([]);
    expect(options.matchRepo.recordAnswerResult).not.toHaveBeenCalled();
  });

  it("plays a soft ball-touch SFX only from stage touch events during the reveal", async () => {
    vi.useFakeTimers();
    const options = makeFlowOptions();
    let playback: StagePlayback = { status: "booting" };
    const { result } = renderHook(() => useMatchFlow({
      ...options,
      getStagePlayback: () => playback,
    }));
    await act(async () => { await result.current.startMatch(); });
    act(() => vi.advanceTimersByTime(3100));
    await act(async () => result.current.submitRawAnswer("SYNTHETIC_FIXTURE"));
    const animationId = result.current.engine.lastResult!.animationId;
    playback = { status: "playing", animationId, elapsedMs: 0 };
    options.onSoundEvent.mockClear();

    // No wall-clock touch: time alone never produces a touch cue.
    act(() => vi.advanceTimersByTime(600));
    expect(options.onSoundEvent.mock.calls.filter(([e]) => e?.type === "ball_touch")).toHaveLength(0);

    act(() => result.current.handleStageAnimationEvent({ type: "touch", animationId, touchAtMs: 150 }));
    act(() => result.current.handleStageAnimationEvent({ type: "touch", animationId, touchAtMs: 550 }));
    // Touches for another clip are ignored.
    act(() => result.current.handleStageAnimationEvent({ type: "touch", animationId: "miss_skied_over_the_bar" === animationId ? "tap_in_back_post" : "miss_skied_over_the_bar", touchAtMs: 50 }));
    expect(options.onSoundEvent.mock.calls.map(([e]) => e)).toEqual([
      { type: "ball_touch" },
      { type: "ball_touch" },
    ]);
  });

  it("lets a queued shot that starts late deliver its own impact", async () => {
    vi.useFakeTimers();
    const options = makeFlowOptions();
    let playback: StagePlayback = { status: "booting" };
    const { result } = renderHook(() => useMatchFlow({
      ...options,
      getStagePlayback: () => playback,
    }));
    await act(async () => { await result.current.startMatch(); });
    act(() => vi.advanceTimersByTime(3100));
    await act(async () => result.current.submitRawAnswer("SYNTHETIC_FIXTURE"));

    const animationId = result.current.engine.lastResult!.animationId;
    const { contactTimeMs, impactAtMs } = getBackViewTimeline(animationId, "striker");
    act(() => vi.advanceTimersByTime(Math.ceil(impactAtMs) + 150)); // Old fallback deadline
    expect(result.current.ui.beat).toBe("reveal_awaiting_impact");

    playback = { status: "playing", animationId, elapsedMs: 0 };
    act(() => {
      vi.advanceTimersByTime(Math.ceil(contactTimeMs));
      playback = { status: "playing", animationId, elapsedMs: contactTimeMs };
      result.current.handleStageAnimationEvent({ type: "contact", animationId });
    });
    expect(result.current.ui.beat).toBe("reveal_awaiting_impact");
    act(() => {
      vi.advanceTimersByTime(Math.ceil(impactAtMs - contactTimeMs));
      result.current.handleStageAnimationEvent({ type: "impact", animationId });
    });
    expect(result.current.ui.beat).toBe("reveal_playing");
    expect(options.stageDispatch).not.toHaveBeenCalledWith({ type: "RESET_STAGE" });
  });

  it.each(["idle", "booting", "playing"] as const)("settles the reveal if playback stops progressing (%s)", async (status) => {
    vi.useFakeTimers();
    const options = makeFlowOptions();
    let playback: StagePlayback = { status: "booting" };
    const { result } = renderHook(() => useMatchFlow({
      ...options,
      getStagePlayback: () => playback,
    }));
    await act(async () => { await result.current.startMatch(); });
    act(() => vi.advanceTimersByTime(3100));
    await act(async () => result.current.submitRawAnswer("SYNTHETIC_FIXTURE"));

    const { animationId, outcome } = result.current.engine.lastResult!;
    const { contactTimeMs, durationMs } = getBackViewTimeline(animationId, "striker");
    const timeoutMs = MATCH_UI_TIMING.stageProgressTimeoutMs;
    options.onSoundEvent.mockClear();
    if (status === "playing") {
      playback = { status, animationId, elapsedMs: contactTimeMs };
      act(() => result.current.handleStageAnimationEvent({ type: "contact", animationId }));
    } else {
      playback = { status };
    }
    const fallbackAtMs = status === "booting" ? durationMs : status === "playing" ? timeoutMs * 2 : timeoutMs;
    act(() => vi.advanceTimersByTime(Math.floor(fallbackAtMs) - 1));
    expect(result.current.ui.beat).toBe("reveal_awaiting_impact");
    expect(options.stageDispatch).not.toHaveBeenCalledWith({ type: "RESET_STAGE" });

    act(() => vi.advanceTimersByTime(2));
    expect(result.current.ui.beat).toBe("reveal_holding");
    expect(options.stageDispatch).toHaveBeenLastCalledWith({ type: "RESET_STAGE" });
    expect(options.onSoundEvent.mock.calls).toEqual([
      [{ type: "kick_contact", outcome }],
      [{ type: "goal", tier: outcome }],
    ]);
  });

  it("clears the clip when the tab hides and resumes the result hold on return", async () => {
    vi.useFakeTimers();
    const options = makeFlowOptions();
    const { result } = renderHook(() => useMatchFlow({
      ...options,
      getStagePlayback: () => ({ status: "booting" }),
    }));
    await act(async () => { await result.current.startMatch(); });
    act(() => vi.advanceTimersByTime(3100));
    await act(async () => result.current.submitRawAnswer("SYNTHETIC_FIXTURE"));
    expect(result.current.ui.beat).toBe("reveal_awaiting_impact");

    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    expect(options.stageDispatch).toHaveBeenLastCalledWith({ type: "RESET_STAGE" });
    expect(result.current.ui).toMatchObject({ beat: "reveal_holding", holdPaused: true });
    act(() => vi.advanceTimersByTime(5000));
    expect(result.current.ui.promptIndex).toBe(0);

    hidden.mockReturnValue(false);
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    expect(result.current.ui.holdPaused).toBe(false);
    await act(async () => vi.advanceTimersByTime(MATCH_UI_TIMING.revealHoldMs));
    expect(result.current.ui.promptIndex).toBe(1);
  });

  it("ignores a late hint even when the new match is answering the same prompt", async () => {
    vi.useFakeTimers();
    const options = makeFlowOptions();
    const pending = deferred<MatchHintPayload>();
    options.triviaRepo.requestHint.mockReturnValueOnce(pending.promise);
    const { result } = renderHook(() => useMatchFlow(options));

    await act(async () => { await result.current.startMatch(); });
    act(() => vi.advanceTimersByTime(3100));
    expect(result.current.hintVisible).toBe(true);
    act(() => { void result.current.requestHint(); });
    expect(result.current.ui.hintLoading).toBe(true);
    act(() => result.current.quitToLobby());

    await act(async () => { await result.current.startMatch(); });
    act(() => vi.advanceTimersByTime(3100));
    await act(async () => pending.resolve({ kind: "country", value: "SYNTHETIC_FIXTURE" }));
    expect(result.current.ui.beat).toBe("answering_typing");
    expect(result.current.engine.hintUsed).toBe(false);
    expect(result.current.engine.activeHint).toBeNull();
  });

  it("ignores an advance failure after quitting", async () => {
    vi.useFakeTimers();
    const options = makeFlowOptions();
    const pending = deferred<ServerMatchTiming & { matchId: string }>();
    const advancePrompt = vi.fn(() => pending.promise);
    const matchRepo = { ...options.matchRepo, advancePrompt, getMatchTiming: () => null };
    const { result } = renderHook(() => useMatchFlow({ ...options, matchRepo }));

    await act(async () => { await result.current.startMatch(); });
    act(() => vi.advanceTimersByTime(3100));
    await act(async () => result.current.submitRawAnswer("SYNTHETIC_FIXTURE"));
    act(() => result.current.handleStageAnimationEvent({
      type: "impact", animationId: makeEval(0).animationId,
    }));
    expect(result.current.ui.beat).toBe("reveal_playing");
    act(() => result.current.advancePrompt());
    expect(advancePrompt).toHaveBeenCalledTimes(1);

    act(() => result.current.quitToLobby());
    await act(async () => pending.reject(new Error("SYNTHETIC_FIXTURE")));
    expect(result.current.ui.beat).toBe("lobby");
    expect(options.onToast).not.toHaveBeenCalled();
  });

  it("preserves focused button keyboard input while allowing type-to-answer from the page", async () => {
    vi.useFakeTimers();
    const options = makeFlowOptions();
    let controller!: ReturnType<typeof useMatchFlow>;
    function Screen() {
      const flow = useMatchFlow(options);
      controller = flow;
      return <MatchScreen
        flow={flow}
        selectedMode="casual"
        onSelectMode={options.onSelectMode}
        equippedSkin={options.equippedSkin}
        dailyResetAtIso="2026-12-13T00:00:00Z"
        reducedMotion
        onToast={options.onToast}
      />;
    }
    render(<Screen />);
    await act(async () => { await controller.startMatch(); });
    act(() => vi.advanceTimersByTime(3100));

    const hintButton = screen.getByTestId("hint-button");
    const answerInput = screen.getByTestId("answer-input");
    act(() => hintButton.focus());
    expect(fireEvent.keyDown(hintButton, { key: " " })).toBe(true);
    expect(document.activeElement).toBe(hintButton);
    expect(answerInput).toHaveProperty("value", "");

    hintButton.blur();
    fireEvent.keyDown(document.body, { key: "a" });
    expect(document.activeElement).toBe(answerInput);
    expect(answerInput).toHaveProperty("value", "a");
    expect(screen.getByTestId("match-dock").dataset.state).toBe("open");
    await act(async () => controller.submitRawAnswer("SYNTHETIC_FIXTURE"));
    const dock = screen.getByTestId("match-dock");
    expect(dock.dataset.state).toBe("collapsed");
    expect(dock.hasAttribute("inert")).toBe(true);
    expect(dock.getAttribute("aria-hidden")).toBe("true");
    expect(answerInput.className).not.toMatch(/border-(emerald|danger)/);
    expect(screen.getByTestId("prompt-card").textContent).not.toMatch(/Goal|No goal/i);
    expect(document.activeElement?.id).toBe("fk-shot-sink");
    expect(controller.hudBaseScore).toBe(0);
    expect(controller.hudSkinBonusScore).toBe(0);
    expect(controller.hudShots[0]).toEqual({ status: "current" });

    act(() => controller.handleStageAnimationEvent({
      type: "impact", animationId: controller.engine.lastResult!.animationId,
    }));
    expect(screen.getByTestId("reveal-pill")).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByTestId("next-prompt-button"));
    expect(controller.hudBaseScore).toBe(controller.engine.baseScore);
    expect(controller.hudSkinBonusScore).toBe(controller.engine.skinBonusScore);
    expect(controller.hudShots[0]?.status).toBe("goal");

    act(() => controller.handleStageAnimationEvent({
      type: "complete", animationId: controller.engine.lastResult!.animationId,
    }));
    act(() => vi.advanceTimersToNextFrame());
    act(() => vi.advanceTimersToNextFrame());
    expect(screen.getByTestId("reveal-hold-bar").style.transition)
      .toBe(`transform ${controller.ui.holdRemainingMs}ms linear`);
    act(() => controller.advancePrompt());
    expect(dock.dataset.state).toBe("open");
    expect(screen.queryByRole("group", { name: "Shot result" })).toBeNull();
    act(() => vi.advanceTimersByTime(140));
    expect(screen.queryByTestId("reveal-pill")).toBeNull();

  });

  it("records an offline zero-answer Daily forfeit with no coins or streak", async () => {
    const options = makeFlowOptions();
    const repo = createLocalDailyProgressRepository(createMemoryKeyValueStore());
    options.matchRepo.createMatch.mockResolvedValueOnce(makeCreatedMatch("daily"));
    options.matchRepo.completeMatch.mockRejectedValueOnce(new Error("Offline"));
    const { result } = renderHook(() => useMatchFlow(options));

    await act(async () => { await result.current.startMatch("daily"); });
    await act(async () => result.current.quitToLobby());
    const summary = options.onMatchCompleted.mock.calls[0]?.[0] as MatchSummary;
    expect(summary).toMatchObject({ forfeitedWithoutAnswers: true, krillCoinsEarned: 0 });
    const entry = summaryToDailyEntry(summary, "2026-12-12");
    const progress = await repo.recordCompletion(entry);
    expect(progress.completedByDateUtc[entry.dateUtc]?.forfeitedWithoutAnswers).toBe(true);
    expect(progress.currentStreak).toBe(0);
  });
});

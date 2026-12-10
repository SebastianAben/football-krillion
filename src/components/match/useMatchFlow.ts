"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import {
  GOAL_ANIMATIONS,
  MATCH_CONFIG,
  type GameMode,
  type GoalOutcome,
  type ThemeId,
} from "@/contracts/game";
import type {
  MatchRepository,
  PostMatchRareExample,
  TriviaRepository,
} from "@/contracts/repositories";
import { isSkinBonusActive, type SkinDefinition } from "@/contracts/skins";
import type { StageCommand, StageState } from "@/contracts/stage";
import type {
  AnswerEvaluationResult,
  MatchSummary,
  PromptCategory,
  TriviaPromptPublic,
} from "@/contracts/trivia";
import {
  SYNTHETIC_ENTITY_CATALOG,
  createInitialMatchState,
  formatMatchShareText,
  hasAvailableMatchHint,
  matchReducer,
  rankAutocompleteSuggestions,
  type AutocompleteEntity,
  type AutocompleteSuggestion,
  type MatchEngineState,
} from "@/engine/match";
import type { StageAnimationEvent } from "@/engine/stage";
import type { ServerMatchTiming } from "@/repositories/api/apiClient";
import {
  createLocalMatchRepository,
  createLocalTriviaRepository,
} from "@/repositories/local";
import { resolveBannerTitle } from "./bannerFit";
import {
  createInitialMatchUiState,
  isMatchUiInActiveMatch,
  matchUiReducer,
  type MatchUiState,
} from "./matchUiReducer";
import { MATCH_UI_TIMING } from "./timing";

export type MatchSoundEvent =
  | "lock_in"
  | "kickoff_whistle"
  | "tick"
  | "time_up"
  | "goal_tap_in"
  | "goal_inside_box"
  | "goal_outside_box"
  | "goal_screamer"
  | "goal_half_field"
  | "miss"
  | "full_time_whistle";

export type ShotEntry =
  | { readonly status: "upcoming" }
  | { readonly status: "current" }
  | {
      readonly status: "goal";
      readonly tier: Exclude<GoalOutcome, "miss">;
      readonly points: number;
    }
  | { readonly status: "miss" };

export type AnswerSubstate =
  | "locked"
  | "ready"
  | "submitting"
  | "correct"
  | "wrong"
  | "timeout";

export const PROMPT_CATEGORY_LABELS: Readonly<Record<PromptCategory, string>> = {
  player: "PLAYER",
  club: "CLUB",
  manager: "MANAGER",
  country: "COUNTRY",
  tournament: "TOURNAMENT",
  transfer: "TRANSFER",
  record: "RECORD",
  trophy: "TROPHY",
  stadium: "STADIUM",
  christmas_special: "FESTIVE",
};

const PROMPT_CATEGORY_SPOKEN: Readonly<Record<PromptCategory, string>> = {
  player: "Player",
  club: "Club",
  manager: "Manager",
  country: "Country",
  tournament: "Tournament",
  transfer: "Transfer",
  record: "Record",
  trophy: "Trophy",
  stadium: "Stadium",
  christmas_special: "Festive",
};

const DIRECT_ENTITY_CATEGORIES = new Set<PromptCategory>([
  "player",
  "club",
  "manager",
  "country",
  "stadium",
]);

function getPerfNow(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

function isCoarsePointer(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(pointer: coarse)").matches;
}

function formatPickRateSentence(pickPct: number | null): string {
  if (pickPct === null || !Number.isFinite(pickPct)) {
    return "";
  }
  if (pickPct > 0 && pickPct < 0.1) {
    return " Picked by under 0.1% of players.";
  }
  return ` Picked by ${pickPct.toFixed(1)}% of players.`;
}

function buildResultAnnouncement(
  result: AnswerEvaluationResult,
  skinBonusActive: boolean
): string {
  const title = resolveBannerTitle(result.outcome, result.animationId);
  if (result.outcome === "miss") {
    return `${title} No goal.`;
  }
  const bonusPart =
    skinBonusActive && result.skinBonusPoints > 0
      ? `, plus ${result.skinBonusPoints} skin bonus`
      : "";
  const pickPart = formatPickRateSentence(result.communityPickPercentage);
  return `${title} ${result.basePoints} points${bonusPart}.${pickPart}`;
}

interface ServerTimedMatchRepository extends MatchRepository {
  advancePrompt?: (matchId: string) => Promise<
    ServerMatchTiming & { readonly matchId: string }
  >;
  getMatchTiming?: (matchId: string) => ServerMatchTiming | null;
}

function resolvePerfDeadlines(
  timing: ServerMatchTiming | null,
  fallbackAnswerDurationMs: number
): {
  readonly previewDeadlinePerfMs: number;
  readonly answerDeadlinePerfMs: number;
  readonly answerDurationMs: number;
} {
  const nowEpoch = Date.now();
  const nowPerf = getPerfNow();

  if (!timing) {
    const previewDeadlinePerfMs = nowPerf + MATCH_CONFIG.previewDurationMs;
    return {
      previewDeadlinePerfMs,
      answerDeadlinePerfMs: previewDeadlinePerfMs + fallbackAnswerDurationMs,
      answerDurationMs: fallbackAnswerDurationMs,
    };
  }

  const durationMs =
    Number.isFinite(timing.answerDurationMs) && timing.answerDurationMs > 0
      ? timing.answerDurationMs
      : fallbackAnswerDurationMs;
  const previewEndsEpoch = Date.parse(timing.previewEndsAtIso);
  const answerDeadlineEpoch = Date.parse(timing.answerDeadlineIso);

  const rawPreviewMs = Number.isFinite(previewEndsEpoch)
    ? previewEndsEpoch - nowEpoch
    : MATCH_CONFIG.previewDurationMs;
  const rawAnswerMs = Number.isFinite(answerDeadlineEpoch)
    ? answerDeadlineEpoch - nowEpoch
    : rawPreviewMs + durationMs;

  const expectedTotalMs = MATCH_CONFIG.previewDurationMs + durationMs;
  const hasLargeClockSkew =
    !Number.isFinite(previewEndsEpoch) ||
    !Number.isFinite(answerDeadlineEpoch) ||
    rawPreviewMs < -5_000 ||
    rawPreviewMs > MATCH_CONFIG.previewDurationMs + 5_000 ||
    rawAnswerMs > expectedTotalMs + 5_000;

  if (hasLargeClockSkew) {
    const previewDeadlinePerfMs = nowPerf + MATCH_CONFIG.previewDurationMs;
    return {
      previewDeadlinePerfMs,
      answerDeadlinePerfMs: previewDeadlinePerfMs + durationMs,
      answerDurationMs: durationMs,
    };
  }

  return {
    previewDeadlinePerfMs: nowPerf + Math.max(0, rawPreviewMs),
    answerDeadlinePerfMs: nowPerf + Math.max(0, rawAnswerMs),
    answerDurationMs: durationMs,
  };
}

export interface UseMatchFlowOptions {
  readonly mode: GameMode;
  readonly theme: ThemeId;
  readonly equippedSkin: SkinDefinition | null;
  readonly stageDispatch: (command: StageCommand) => void;
  readonly onSelectMode: (mode: GameMode) => void;
  readonly onToast: (message: string) => void;
  readonly onSoundEvent?: (event: MatchSoundEvent) => void;
  readonly onMatchCompleted?: (summary: MatchSummary) => void;
  readonly triviaRepo?: TriviaRepository;
  readonly matchRepo?: MatchRepository;
  readonly entityCatalog?: readonly AutocompleteEntity[];
  readonly catalog?: readonly AutocompleteEntity[];
}

export interface MatchFlowController {
  readonly engine: MatchEngineState;
  readonly ui: MatchUiState;
  readonly isInMatch: boolean;
  readonly currentPrompt: TriviaPromptPublic | null;
  readonly shots: readonly ShotEntry[];
  readonly inputValue: string;
  readonly setInputValue: (value: string) => void;
  readonly rawInputs: readonly string[];
  readonly suggestions: readonly AutocompleteSuggestion[];
  readonly answerSubstate: AnswerSubstate;
  readonly previewDeadlinePerfMs: number | null;
  readonly answerDeadlinePerfMs: number | null;
  readonly frozenMsLeft: number | null;
  readonly checkingSlow: boolean;
  readonly hintVisible: boolean;
  readonly extraTimeSeconds: number;
  readonly announcement: string;
  readonly rareExamples: Readonly<Record<string, PostMatchRareExample>>;
  readonly shareFallbackOpen: boolean;
  readonly shareText: string;
  readonly reportSheetOpen: boolean;
  readonly reportPromptIndex: number | null;
  readonly startMatch: (overrideMode?: GameMode) => Promise<void>;
  readonly submitRawAnswer: (text: string) => void;
  readonly submitSuggestion: (suggestion: AutocompleteSuggestion) => void;
  readonly retrySubmit: () => void;
  readonly requestHint: () => Promise<void>;
  readonly advancePrompt: (fromUserSkip?: boolean) => void;
  readonly openMenu: () => void;
  readonly closeMenu: () => void;
  readonly quitToLobby: () => void;
  readonly switchModeFromSummary: () => void;
  readonly playAgainFromSummary: () => void;
  readonly shareResult: () => Promise<void>;
  readonly closeShareFallback: () => void;
  readonly openReportSheet: (promptIndex: number | null) => void;
  readonly closeReportSheet: () => void;
  readonly submitMissingAnswerReport: (input: {
    promptId: string;
    answer: string;
    note: string;
  }) => Promise<void>;
  readonly handleStageAnimationEvent: (event: StageAnimationEvent) => void;
  readonly handleStageStateChange: (state: StageState) => void;
}

export function useMatchFlow({
  mode,
  theme,
  equippedSkin,
  stageDispatch,
  onSelectMode,
  onToast,
  onSoundEvent,
  onMatchCompleted,
  triviaRepo: providedTriviaRepo,
  matchRepo: providedMatchRepo,
  entityCatalog,
  catalog,
}: UseMatchFlowOptions): MatchFlowController {
  const effectiveCatalog = entityCatalog ?? catalog ?? SYNTHETIC_ENTITY_CATALOG;
  const defaultTriviaRepo = useMemo(() => createLocalTriviaRepository(), []);
  const triviaRepo = providedTriviaRepo ?? defaultTriviaRepo;
  const defaultMatchRepo = useMemo(
    () => createLocalMatchRepository(triviaRepo),
    [triviaRepo]
  );
  const matchRepo = providedMatchRepo ?? defaultMatchRepo;
  const timedMatchRepo = matchRepo as ServerTimedMatchRepository;
  const hasServerTiming =
    typeof timedMatchRepo.advancePrompt === "function" &&
    typeof timedMatchRepo.getMatchTiming === "function";

  const [engine, dispatchEngine] = useReducer(matchReducer, undefined, () =>
    createInitialMatchState({ mode, theme, equippedSkin })
  );
  const [ui, dispatchUi] = useReducer(
    matchUiReducer,
    undefined,
    createInitialMatchUiState
  );

  const [inputValue, setInputValue] = useState("");
  const [rawInputs, setRawInputs] = useState<string[]>([]);
  const [previewDeadlinePerfMs, setPreviewDeadlinePerfMs] = useState<
    number | null
  >(null);
  const [answerDeadlinePerfMs, setAnswerDeadlinePerfMs] = useState<
    number | null
  >(null);
  const [frozenMsLeft, setFrozenMsLeft] = useState<number | null>(null);
  const [checkingSlow, setCheckingSlow] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [rareExamples, setRareExamples] = useState<
    Readonly<Record<string, PostMatchRareExample>>
  >({});
  const [shareFallbackOpen, setShareFallbackOpen] = useState(false);
  const [reportSheetOpen, setReportSheetOpen] = useState(false);
  const [reportPromptIndex, setReportPromptIndex] = useState<number | null>(
    null
  );

  // Refs for race guards and latest callbacks without triggering effect thrash
  const kickoffRef = useRef(false);
  const submittingRef = useRef(false);
  const advancingRef = useRef(false);
  const pendingServerAnswerDeadlineRef = useRef<number | null>(null);
  const pendingTimeoutSyncRef = useRef<Promise<unknown> | null>(null);
  const lastDispatchedSeqRef = useRef(0);
  const prevStagePhaseRef = useRef<StageState["phase"]>("booting");
  const engineRef = useRef(engine);
  const uiRef = useRef(ui);
  const inputValueRef = useRef(inputValue);
  const answerDeadlineRef = useRef(answerDeadlinePerfMs);
  const stageDispatchRef = useRef(stageDispatch);
  const onToastRef = useRef(onToast);
  const onSoundEventRef = useRef(onSoundEvent);
  const onMatchCompletedRef = useRef(onMatchCompleted);

  useEffect(() => {
    engineRef.current = engine;
    uiRef.current = ui;
    inputValueRef.current = inputValue;
    answerDeadlineRef.current = answerDeadlinePerfMs;
    stageDispatchRef.current = stageDispatch;
    onToastRef.current = onToast;
    onSoundEventRef.current = onSoundEvent;
    onMatchCompletedRef.current = onMatchCompleted;
  });

  const isInMatch = isMatchUiInActiveMatch(ui.beat);
  const currentPrompt = engine.prompts[engine.currentPromptIndex] ?? null;

  const extraTimeSeconds = useMemo(() => {
    if (!engine.skinBonusActive) {
      return 0;
    }
    return Math.max(
      0,
      Math.round((engine.answerDurationMs - MATCH_CONFIG.answerDurationMs) / 1000)
    );
  }, [engine.answerDurationMs, engine.skinBonusActive]);

  const hintVisible = Boolean(
    ui.beat === "answering_typing" &&
      currentPrompt?.hintMetadataAvailable &&
      hasAvailableMatchHint(engine.mode, engine.equippedSkin, engine.hintUsed)
  );

  const suggestions = useMemo<readonly AutocompleteSuggestion[]>(() => {
    if (ui.beat !== "answering_typing" || inputValue.trim().length === 0) {
      return [];
    }
    const targetCategory =
      currentPrompt?.answerEntityType ?? currentPrompt?.category;
    const categoryFilter =
      targetCategory && DIRECT_ENTITY_CATEGORIES.has(targetCategory)
        ? targetCategory
        : undefined;
    return rankAutocompleteSuggestions(inputValue, effectiveCatalog, {
      limit: 8,
      category: categoryFilter,
    });
  }, [ui.beat, inputValue, currentPrompt, effectiveCatalog]);

  const shots = useMemo<readonly ShotEntry[]>(() => {
    const total = engine.totalPrompts || MATCH_CONFIG.promptsPerMatch;
    const entries: ShotEntry[] = [];
    for (let i = 0; i < total; i += 1) {
      const result = engine.results[i];
      if (result) {
        if (result.outcome === "miss") {
          entries.push({ status: "miss" });
        } else {
          entries.push({
            status: "goal",
            tier: result.outcome,
            points: result.basePoints,
          });
        }
      } else if (isInMatch && i === engine.currentPromptIndex) {
        entries.push({ status: "current" });
      } else {
        entries.push({ status: "upcoming" });
      }
    }
    return entries;
  }, [engine.totalPrompts, engine.results, engine.currentPromptIndex, isInMatch]);

  const answerSubstate = useMemo<AnswerSubstate>(() => {
    switch (ui.beat) {
      case "preview":
        return "locked";
      case "answering_typing":
        return "ready";
      case "answering_submitting":
        return "submitting";
      case "reveal_awaiting_impact":
      case "reveal_playing":
      case "reveal_holding":
        return ui.verdictOutcome ?? "locked";
      default:
        return "locked";
    }
  }, [ui.beat, ui.verdictOutcome]);

  // Dispatch pending stage commands exactly once per new stageCommandSeq
  useEffect(() => {
    if (
      engine.stageCommandSeq > lastDispatchedSeqRef.current &&
      engine.pendingStageCommand
    ) {
      lastDispatchedSeqRef.current = engine.stageCommandSeq;
      stageDispatchRef.current(engine.pendingStageCommand);
    }
  }, [engine.stageCommandSeq, engine.pendingStageCommand]);

  // 1. Preview phase timer (3s) -> BEGIN_ANSWERING
  useEffect(() => {
    if (ui.beat !== "preview" || previewDeadlinePerfMs === null) {
      return;
    }

    const promptIndex = ui.promptIndex;
    let kickoffHideTimer: number | null = null;

    const triggerKickoff = () => {
      if (
        uiRef.current.beat !== "preview" ||
        uiRef.current.promptIndex !== promptIndex
      ) {
        return;
      }
      const nowEpoch = Date.now();
      const nowPerf = getPerfNow();
      const answerMs = engineRef.current.answerDurationMs;
      const nextAnswerDeadlinePerfMs =
        pendingServerAnswerDeadlineRef.current ?? nowPerf + answerMs;
      pendingServerAnswerDeadlineRef.current = null;
      dispatchEngine({ type: "BEGIN_ANSWERING", nowMs: nowEpoch });
      setAnswerDeadlinePerfMs(nextAnswerDeadlinePerfMs);
      setFrozenMsLeft(null);
      dispatchUi({ type: "PREVIEW_ENDED", promptIndex });
      onSoundEventRef.current?.("kickoff_whistle");
      setAnnouncement(`Kick off. ${Math.round(answerMs / 1000)} seconds.`);

      kickoffHideTimer = window.setTimeout(() => {
        dispatchUi({ type: "HIDE_KICKOFF_PLATE" });
      }, MATCH_UI_TIMING.kickoffPlateHoldMs + MATCH_UI_TIMING.kickoffPlateFadeMs);
    };

    const remaining = previewDeadlinePerfMs - getPerfNow();
    if (remaining <= 0) {
      const immediate = window.setTimeout(triggerKickoff, 0);
      return () => {
        window.clearTimeout(immediate);
        if (kickoffHideTimer !== null) {
          window.clearTimeout(kickoffHideTimer);
        }
      };
    }

    const timerId = window.setTimeout(triggerKickoff, remaining);
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        if (previewDeadlinePerfMs - getPerfNow() <= 0) {
          window.clearTimeout(timerId);
          triggerKickoff();
        }
      }
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      window.clearTimeout(timerId);
      if (kickoffHideTimer !== null) {
        window.clearTimeout(kickoffHideTimer);
      }
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [ui.beat, ui.promptIndex, previewDeadlinePerfMs]);

  // Timeout handler shared by timer + visibility resync
  const triggerTimeout = useCallback((promptIndex: number) => {
    if (
      submittingRef.current ||
      uiRef.current.beat !== "answering_typing" ||
      uiRef.current.promptIndex !== promptIndex
    ) {
      return;
    }
    const currentEngine = engineRef.current;
    const typed = inputValueRef.current;

    setFrozenMsLeft(0);
    setRawInputs((prev) => {
      const next = [...prev];
      next[promptIndex] = typed;
      return next;
    });

    dispatchUi({ type: "TIMED_OUT", promptIndex });
    dispatchEngine({
      type: "TIMEOUT_PROMPT",
      nowMs: Date.now(),
      rawInput: typed,
    });
    onSoundEventRef.current?.("time_up");
    setAnnouncement("Time's up");

    if (currentEngine.matchId && currentEngine.prompts[promptIndex]) {
      const prompt = currentEngine.prompts[promptIndex]!;
      const timeoutRecord: AnswerEvaluationResult = {
        promptId: prompt.id,
        promptIndex,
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
        evaluatedAtIso: new Date().toISOString(),
      };
      const syncPromise = matchRepo
        .recordAnswerResult(currentEngine.matchId, timeoutRecord)
        .catch(() => {})
        .finally(() => {
          if (pendingTimeoutSyncRef.current === syncPromise) {
            pendingTimeoutSyncRef.current = null;
          }
        });
      pendingTimeoutSyncRef.current = syncPromise;
    }
  }, [matchRepo]);

  // 2. Answering deadline timer + 10s / 5s announcements + critical ticks
  useEffect(() => {
    if (ui.beat !== "answering_typing" || answerDeadlinePerfMs === null) {
      return;
    }

    const promptIndex = ui.promptIndex;
    const timers: number[] = [];

    const scheduleTimers = () => {
      while (timers.length > 0) {
        const id = timers.pop();
        if (id !== undefined) {
          window.clearTimeout(id);
        }
      }

      const now = getPerfNow();
      const msLeft = answerDeadlinePerfMs - now;

      if (msLeft <= 0) {
        timers.push(window.setTimeout(() => triggerTimeout(promptIndex), 0));
        return;
      }

      // 10s warning announcement
      if (msLeft > 10_000) {
        timers.push(
          window.setTimeout(() => {
            if (uiRef.current.beat === "answering_typing") {
              setAnnouncement("10 seconds");
            }
          }, msLeft - 10_000)
        );
      }

      // 5s critical announcement
      if (msLeft > 5_000) {
        timers.push(
          window.setTimeout(() => {
            if (uiRef.current.beat === "answering_typing") {
              setAnnouncement("5 seconds");
            }
          }, msLeft - 5_000)
        );
      }

      // Critical tick sounds at 5, 4, 3, 2, 1 seconds
      for (let sec = 5; sec >= 1; sec -= 1) {
        const delay = msLeft - sec * 1000;
        if (delay >= 0) {
          timers.push(
            window.setTimeout(() => {
              if (uiRef.current.beat === "answering_typing") {
                onSoundEventRef.current?.("tick");
              }
            }, delay)
          );
        }
      }

      // Hard deadline timeout
      timers.push(window.setTimeout(() => triggerTimeout(promptIndex), msLeft));
    };

    scheduleTimers();

    const onVisible = () => {
      if (document.visibilityState === "visible") {
        scheduleTimers();
      }
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      while (timers.length > 0) {
        const id = timers.pop();
        if (id !== undefined) {
          window.clearTimeout(id);
        }
      }
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [ui.beat, ui.promptIndex, answerDeadlinePerfMs, triggerTimeout]);

  // 3. Impact & stage-complete handlers + safe fallbacks
  const handleImpact = useCallback(() => {
    const currentUi = uiRef.current;
    if (currentUi.beat !== "reveal_awaiting_impact") {
      return;
    }
    const lastResult = engineRef.current.lastResult;
    dispatchUi({
      type: "STAGE_IMPACT",
      promptIndex: currentUi.promptIndex,
      nowPerfMs: getPerfNow(),
    });
    if (lastResult) {
      const sound: MatchSoundEvent =
        lastResult.outcome === "miss" ? "miss" : `goal_${lastResult.outcome}`;
      onSoundEventRef.current?.(sound);
      setAnnouncement(
        buildResultAnnouncement(lastResult, engineRef.current.skinBonusActive)
      );
    }
  }, []);

  const handleComplete = useCallback(() => {
    const currentUi = uiRef.current;
    if (
      currentUi.beat !== "reveal_awaiting_impact" &&
      currentUi.beat !== "reveal_playing"
    ) {
      return;
    }
    if (currentUi.beat === "reveal_awaiting_impact") {
      handleImpact();
    }
    dispatchUi({
      type: "STAGE_COMPLETE",
      promptIndex: currentUi.promptIndex,
      nowPerfMs: getPerfNow(),
      hidden: typeof document !== "undefined" ? document.hidden : false,
    });
  }, [handleImpact]);

  const handleStageAnimationEvent = useCallback(
    (event: StageAnimationEvent) => {
      if (event.type === "impact") {
        handleImpact();
      } else if (event.type === "complete") {
        handleComplete();
      }
    },
    [handleImpact, handleComplete]
  );

  const handleStageStateChange = useCallback(
    (nextState: StageState) => {
      const prevPhase = prevStagePhaseRef.current;
      prevStagePhaseRef.current = nextState.phase;
      const wasAnimating =
        prevPhase === "animating_goal" || prevPhase === "animating_miss";
      const isAnimating =
        nextState.phase === "animating_goal" ||
        nextState.phase === "animating_miss";
      if (wasAnimating && !isAnimating) {
        handleComplete();
      }
    },
    [handleComplete]
  );

  // Fallback timers for impact and complete (in case WebGL stage is unavailable or paused)
  useEffect(() => {
    if (ui.beat !== "reveal_awaiting_impact") {
      return;
    }
    const timer = window.setTimeout(
      handleImpact,
      MATCH_UI_TIMING.impactFallbackMs
    );
    return () => window.clearTimeout(timer);
  }, [ui.beat, ui.promptIndex, handleImpact]);

  useEffect(() => {
    if (ui.beat !== "reveal_awaiting_impact" && ui.beat !== "reveal_playing") {
      return;
    }
    const animId = engine.lastResult?.animationId;
    const baseMs = animId ? GOAL_ANIMATIONS[animId].durationMs : 1800;
    const fallbackMs = baseMs + MATCH_UI_TIMING.completeFallbackPadMs;
    const timer = window.setTimeout(handleComplete, fallbackMs);
    return () => window.clearTimeout(timer);
  }, [ui.beat, ui.promptIndex, engine.lastResult?.animationId, handleComplete]);

  // 4. Advance prompt (or finalize summary after prompt 7)
  const advancePrompt = useCallback(
    (fromUserSkip = false) => {
      const currentUi = uiRef.current;
      const currentEngine = engineRef.current;

      if (
        advancingRef.current ||
        (currentUi.beat !== "reveal_playing" &&
          currentUi.beat !== "reveal_holding")
      ) {
        return;
      }

      if (
        fromUserSkip &&
        currentUi.impactAtPerfMs !== null &&
        getPerfNow() - currentUi.impactAtPerfMs < MATCH_UI_TIMING.skipGuardMs
      ) {
        return;
      }

      advancingRef.current = true;
      const promptIndex = currentUi.promptIndex;

      if (currentUi.beat === "reveal_playing") {
        stageDispatchRef.current({ type: "RESET_STAGE" });
      }

      const nextIndex = promptIndex + 1;
      if (nextIndex < currentEngine.totalPrompts) {
        if (hasServerTiming && currentEngine.matchId && timedMatchRepo.advancePrompt) {
          const matchId = currentEngine.matchId;
          const fallbackDurationMs = currentEngine.answerDurationMs;
          const advanceServerPrompt = timedMatchRepo.advancePrompt;
          void (async () => {
            try {
              if (pendingTimeoutSyncRef.current) {
                await pendingTimeoutSyncRef.current;
              }
              const advanced = await advanceServerPrompt(matchId);
              if (engineRef.current.matchId !== matchId) {
                return;
              }
              const deadlines = resolvePerfDeadlines(
                advanced,
                fallbackDurationMs
              );
              pendingServerAnswerDeadlineRef.current =
                deadlines.answerDeadlinePerfMs;

              dispatchUi({ type: "ADVANCE_REQUESTED", promptIndex });
              dispatchEngine({ type: "ADVANCE_PROMPT", nowMs: Date.now() });
              setInputValue("");
              setFrozenMsLeft(null);
              setAnswerDeadlinePerfMs(null);
              setPreviewDeadlinePerfMs(deadlines.previewDeadlinePerfMs);

              const nextPrompt = engineRef.current.prompts[nextIndex];
              if (nextPrompt) {
                setAnnouncement(
                  `Prompt ${nextIndex + 1} of ${engineRef.current.totalPrompts}. ${
                    PROMPT_CATEGORY_SPOKEN[nextPrompt.category]
                  }. Get ready.`
                );
              }
            } catch {
              onToastRef.current("Couldn't advance to the next prompt. Try again.");
            } finally {
              advancingRef.current = false;
            }
          })();
          return;
        }

        dispatchUi({ type: "ADVANCE_REQUESTED", promptIndex });
        const nowEpoch = Date.now();
        dispatchEngine({ type: "ADVANCE_PROMPT", nowMs: nowEpoch });

        setInputValue("");
        setFrozenMsLeft(null);
        setAnswerDeadlinePerfMs(null);
        pendingServerAnswerDeadlineRef.current = null;
        setPreviewDeadlinePerfMs(getPerfNow() + MATCH_CONFIG.previewDurationMs);

        const nextPrompt = currentEngine.prompts[nextIndex];
        if (nextPrompt) {
          setAnnouncement(
            `Prompt ${nextIndex + 1} of ${currentEngine.totalPrompts}. ${
              PROMPT_CATEGORY_SPOKEN[nextPrompt.category]
            }. Get ready.`
          );
        }
        window.setTimeout(() => {
          advancingRef.current = false;
        }, 0);
        return;
      }

      // Finalizing match -> Full time
      dispatchUi({ type: "ADVANCE_REQUESTED", promptIndex });
      const nowEpoch = Date.now();
      dispatchEngine({ type: "ADVANCE_PROMPT", nowMs: nowEpoch });

      const matchId = currentEngine.matchId;
      const matchMode = currentEngine.mode;
      const promptIds = currentEngine.prompts.map((p) => p.id);

      void (async () => {
        try {
          if (pendingTimeoutSyncRef.current) {
            await pendingTimeoutSyncRef.current;
          }
          const [persistedSummary, examples] = await Promise.all([
            matchId
              ? matchRepo.completeMatch(matchId).catch(() => null)
              : Promise.resolve(null),
            triviaRepo
              .getPostMatchRareExamples(matchMode, promptIds)
              .catch(() => ({})),
          ]);
          if (matchId && engineRef.current.matchId !== matchId) {
            return;
          }
          if (persistedSummary) {
            dispatchEngine({
              type: "SYNC_SUMMARY",
              summary: persistedSummary,
            });
          }
          setRareExamples(examples);
          dispatchUi({ type: "MATCH_COMPLETED" });
          onSoundEventRef.current?.("full_time_whistle");
          const finalSummary = persistedSummary ?? engineRef.current.summary;
          const total = finalSummary?.totalScore ?? engineRef.current.totalScore;
          setAnnouncement(`Full time. Total ${total}.`);
          if (finalSummary) {
            onMatchCompletedRef.current?.(finalSummary);
          }
        } finally {
          advancingRef.current = false;
        }
      })();
    },
    [hasServerTiming, matchRepo, timedMatchRepo, triviaRepo]
  );

  // 5. Reveal reading hold auto-advance timer + visibility pause/resume
  useEffect(() => {
    if (ui.beat !== "reveal_holding") {
      return;
    }

    const onVisibilityChange = () => {
      if (document.hidden) {
        dispatchUi({ type: "PAUSE_HOLD", nowPerfMs: getPerfNow() });
      } else {
        dispatchUi({ type: "RESUME_HOLD", nowPerfMs: getPerfNow() });
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    if (ui.holdPaused) {
      return () => {
        document.removeEventListener("visibilitychange", onVisibilityChange);
      };
    }

    const timer = window.setTimeout(() => {
      advancePrompt(false);
    }, Math.max(0, ui.holdRemainingMs));

    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [ui.beat, ui.holdPaused, ui.holdRemainingMs, ui.promptIndex, advancePrompt]);

  // 6. Start a match
  const startMatch = useCallback(
    async (overrideMode?: GameMode) => {
      if (kickoffRef.current) {
        return;
      }
      kickoffRef.current = true;
      const targetMode = overrideMode ?? mode;

      dispatchUi({ type: "KICK_OFF_REQUESTED" });
      setRareExamples({});
      setShareFallbackOpen(false);
      setReportSheetOpen(false);
      setReportPromptIndex(null);

      try {
        const created = await matchRepo.createMatch({
          mode: targetMode,
          theme,
          equippedSkinId: equippedSkin?.id ?? null,
        });

        const nowEpoch = Date.now();
        const serverTiming =
          hasServerTiming && timedMatchRepo.getMatchTiming
            ? timedMatchRepo.getMatchTiming(created.matchId)
            : null;
        const deadlines = resolvePerfDeadlines(
          serverTiming,
          MATCH_CONFIG.answerDurationMs
        );

        setInputValue("");
        setRawInputs(new Array<string>(created.prompts.length).fill(""));
        setFrozenMsLeft(null);
        setAnswerDeadlinePerfMs(null);
        pendingServerAnswerDeadlineRef.current = serverTiming
          ? deadlines.answerDeadlinePerfMs
          : null;
        pendingTimeoutSyncRef.current = null;
        setPreviewDeadlinePerfMs(deadlines.previewDeadlinePerfMs);
        submittingRef.current = false;
        advancingRef.current = false;

        dispatchEngine({
          type: "START_MATCH",
          matchId: created.matchId,
          mode: targetMode,
          theme,
          prompts: created.prompts,
          equippedSkin,
          nowMs: nowEpoch,
          dailyDateUtc: created.dailyDateUtc,
          answerDurationMs: serverTiming?.answerDurationMs,
        });
        dispatchUi({
          type: "MATCH_STARTED",
          totalPrompts: created.prompts.length,
        });

        const firstPrompt = created.prompts[0];
        if (firstPrompt) {
          setAnnouncement(
            `Prompt 1 of ${created.prompts.length}. ${
              PROMPT_CATEGORY_SPOKEN[firstPrompt.category]
            }. Get ready.`
          );
        }
      } catch {
        dispatchUi({
          type: "START_FAILED",
          message: "Couldn't start the match. Try again.",
        });
        onToastRef.current("Couldn't start the match. Try again.");
      } finally {
        kickoffRef.current = false;
      }
    },
    [mode, theme, equippedSkin, hasServerTiming, matchRepo, timedMatchRepo]
  );

  // 7. Submit answer with retry backoff
  const executeSubmission = useCallback(
    async (rawText: string, promptIndex: number) => {
      const currentEngine = engineRef.current;
      const prompt = currentEngine.prompts[promptIndex];
      if (!prompt || !currentEngine.matchId) {
        submittingRef.current = false;
        return;
      }

      setCheckingSlow(false);
      const slowTimer = window.setTimeout(() => {
        setCheckingSlow(true);
      }, MATCH_UI_TIMING.checkingLabelDelayMs);

      const retryDelays = [300, 900];
      let attempt = 0;

      try {
        while (true) {
          try {
            const evaluation = await triviaRepo.evaluateAnswer({
              matchId: currentEngine.matchId,
              mode: currentEngine.mode,
              promptId: prompt.id,
              promptIndex,
              rawInput: rawText,
              submittedAtMs: Date.now(),
              equippedSkinId: currentEngine.equippedSkin?.id ?? null,
              usedHint: currentEngine.activeHint?.promptId === prompt.id,
            });

            window.clearTimeout(slowTimer);
            setCheckingSlow(false);

            dispatchEngine({
              type: "SUBMIT_ANSWER",
              evaluation,
              nowMs: Date.now(),
              serverAuthoritative: hasServerTiming,
            });
            dispatchUi({
              type: "ANSWER_SUBMITTED",
              promptIndex,
              isCorrect: evaluation.isCorrect,
            });

            void matchRepo
              .recordAnswerResult(currentEngine.matchId, evaluation)
              .catch(() => {});

            submittingRef.current = false;
            return;
          } catch {
            const nextDelay = retryDelays[attempt];
            if (nextDelay === undefined) {
              window.clearTimeout(slowTimer);
              setCheckingSlow(false);
              dispatchUi({
                type: "SUBMIT_FAILED",
                message: "Couldn't reach the referee. Retry",
              });
              return;
            }
            attempt += 1;
            dispatchUi({
              type: "SUBMIT_RETRYING",
              attempt,
              message: "Connection lost — retrying…",
            });
            await new Promise((resolve) => window.setTimeout(resolve, nextDelay));
          }
        }
      } finally {
        window.clearTimeout(slowTimer);
      }
    },
    [hasServerTiming, triviaRepo, matchRepo]
  );

  const submitRawAnswer = useCallback(
    (rawText: string) => {
      const trimmed = rawText.trim();
      const currentUi = uiRef.current;
      if (
        trimmed.length === 0 ||
        submittingRef.current ||
        currentUi.beat !== "answering_typing"
      ) {
        return;
      }

      submittingRef.current = true;
      const promptIndex = currentUi.promptIndex;

      onSoundEventRef.current?.("lock_in");

      const remaining =
        answerDeadlineRef.current !== null
          ? Math.max(0, answerDeadlineRef.current - getPerfNow())
          : 0;
      setFrozenMsLeft(remaining);
      setInputValue(trimmed);
      setRawInputs((prev) => {
        const next = [...prev];
        next[promptIndex] = trimmed;
        return next;
      });

      dispatchUi({
        type: "LOCK_IN_STARTED",
        promptIndex,
        rawInput: trimmed,
      });

      void executeSubmission(trimmed, promptIndex);
    },
    [executeSubmission]
  );

  const submitSuggestion = useCallback(
    (suggestion: AutocompleteSuggestion) => {
      submitRawAnswer(suggestion.entity.canonicalName);
    },
    [submitRawAnswer]
  );

  const retrySubmit = useCallback(() => {
    const currentUi = uiRef.current;
    if (
      currentUi.beat !== "answering_submitting" ||
      !currentUi.submitFailedFinal ||
      !currentUi.pendingSubmissionText
    ) {
      return;
    }
    submittingRef.current = true;
    dispatchUi({ type: "SUBMIT_RETRY_MANUAL" });
    void executeSubmission(
      currentUi.pendingSubmissionText,
      currentUi.promptIndex
    );
  }, [executeSubmission]);

  // 8. Casual-only Hint
  const requestHint = useCallback(async () => {
    const currentEngine = engineRef.current;
    const currentUi = uiRef.current;
    const prompt = currentEngine.prompts[currentEngine.currentPromptIndex];
    if (
      currentUi.beat !== "answering_typing" ||
      currentUi.hintLoading ||
      !prompt ||
      !prompt.hintMetadataAvailable ||
      !currentEngine.matchId ||
      !hasAvailableMatchHint(
        currentEngine.mode,
        currentEngine.equippedSkin,
        currentEngine.hintUsed
      )
    ) {
      return;
    }

    dispatchUi({ type: "SET_HINT_LOADING", loading: true });
    try {
      const hint = await triviaRepo.requestHint(currentEngine.matchId, prompt.id);
      if (!hint || hint.value.trim().length === 0) {
        onToastRef.current("Hint unavailable for this prompt.");
        return;
      }
      const formatted =
        hint.kind === "country"
          ? `Country: ${hint.value}`
          : `Era: ${hint.value}`;
      dispatchEngine({ type: "USE_HINT", hintText: formatted });
    } catch {
      onToastRef.current("Hint unavailable for this prompt.");
    } finally {
      dispatchUi({ type: "SET_HINT_LOADING", loading: false });
    }
  }, [triviaRepo]);

  // 9. Match menu & quit
  const openMenu = useCallback(() => {
    dispatchUi({ type: "SET_MENU_OPEN", open: true, nowPerfMs: getPerfNow() });
  }, []);

  const closeMenu = useCallback(() => {
    dispatchUi({ type: "SET_MENU_OPEN", open: false, nowPerfMs: getPerfNow() });
  }, []);

  const quitToLobby = useCallback(() => {
    submittingRef.current = false;
    advancingRef.current = false;
    kickoffRef.current = false;
    pendingServerAnswerDeadlineRef.current = null;
    pendingTimeoutSyncRef.current = null;
    setInputValue("");
    setFrozenMsLeft(null);
    setPreviewDeadlinePerfMs(null);
    setAnswerDeadlinePerfMs(null);
    setCheckingSlow(false);
    setRareExamples({});
    dispatchUi({ type: "QUIT_TO_LOBBY" });
    dispatchEngine({ type: "ABORT_MATCH" });
  }, []);

  const switchModeFromSummary = useCallback(() => {
    quitToLobby();
  }, [quitToLobby]);

  const playAgainFromSummary = useCallback(() => {
    const currentMode = engineRef.current.mode;
    if (currentMode === "daily") {
      onSelectMode("casual");
      void startMatch("casual");
      return;
    }
    void startMatch(currentMode);
  }, [onSelectMode, startMatch]);

  // 10. Share & Report
  const shareText = useMemo(() => {
    if (engine.summary) {
      return formatMatchShareText(engine.summary);
    }
    return engine.shareText ?? "";
  }, [engine.summary, engine.shareText]);

  const shareResult = useCallback(async () => {
    if (!shareText) {
      return;
    }

    if (
      typeof navigator !== "undefined" &&
      typeof navigator.share === "function" &&
      isCoarsePointer()
    ) {
      try {
        await navigator.share({ text: shareText });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          return;
        }
      }
    }

    if (
      typeof navigator !== "undefined" &&
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === "function"
    ) {
      try {
        await navigator.clipboard.writeText(shareText);
        onToastRef.current("Result copied");
        return;
      } catch {
        // Fall through to fallback sheet
      }
    }

    setShareFallbackOpen(true);
  }, [shareText]);

  const closeShareFallback = useCallback(() => {
    setShareFallbackOpen(false);
  }, []);

  const openReportSheet = useCallback((promptIndex: number | null) => {
    setReportPromptIndex(promptIndex);
    setReportSheetOpen(true);
  }, []);

  const closeReportSheet = useCallback(() => {
    setReportSheetOpen(false);
  }, []);

  const submitMissingAnswerReport = useCallback(
    async (input: { promptId: string; answer: string; note: string }) => {
      const matchId = engineRef.current.matchId ?? "unknown-match";
      await triviaRepo.reportMissingAnswer({
        matchId,
        promptId: input.promptId,
        answer: input.answer,
        note: input.note,
      });
      setReportSheetOpen(false);
      onToastRef.current("Thanks — report saved");
    },
    [triviaRepo]
  );

  // Guard skin bonus integrity in summary view as well
  const safeEngine = useMemo<MatchEngineState>(
    () => ({
      ...engine,
      skinBonusActive: isSkinBonusActive(engine.mode),
    }),
    [engine]
  );

  return {
    engine: safeEngine,
    ui,
    isInMatch,
    currentPrompt,
    shots,
    inputValue,
    setInputValue,
    rawInputs,
    suggestions,
    answerSubstate,
    previewDeadlinePerfMs,
    answerDeadlinePerfMs,
    frozenMsLeft,
    checkingSlow,
    hintVisible,
    extraTimeSeconds,
    announcement,
    rareExamples,
    shareFallbackOpen,
    shareText,
    reportSheetOpen,
    reportPromptIndex,
    startMatch,
    submitRawAnswer,
    submitSuggestion,
    retrySubmit,
    requestHint,
    advancePrompt,
    openMenu,
    closeMenu,
    quitToLobby,
    switchModeFromSummary,
    playAgainFromSummary,
    shareResult,
    closeShareFallback,
    openReportSheet,
    closeReportSheet,
    submitMissingAnswerReport,
    handleStageAnimationEvent,
    handleStageStateChange,
  };
}

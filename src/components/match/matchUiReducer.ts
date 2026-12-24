import { MATCH_UI_TIMING } from "./timing";

export type MatchUiBeat =
  | "lobby"
  | "starting"
  | "preview"
  | "answering_typing"
  | "answering_submitting"
  | "reveal_awaiting_impact"
  | "reveal_playing"
  | "reveal_holding"
  | "finishing"
  | "summary";

export type VerdictOutcomeKind = "correct" | "wrong" | "timeout";

export interface MatchUiState {
  readonly beat: MatchUiBeat;
  /** Starting again from Full Time: its card stays until the new match is there. */
  readonly restarting: boolean;
  readonly promptIndex: number;
  readonly totalPrompts: number;
  readonly lastResolvedPromptIndex: number;
  readonly kickoffPlateVisible: boolean;
  readonly menuOpen: boolean;
  readonly hintLoading: boolean;
  readonly startError: string | null;
  readonly submitError: string | null;
  readonly submitRetryCount: number;
  readonly submitFailedFinal: boolean;
  readonly pendingSubmissionText: string | null;
  readonly verdictOutcome: VerdictOutcomeKind | null;
  readonly impactAtPerfMs: number | null;
  readonly holdStartedAtPerfMs: number | null;
  readonly holdDurationMs: number;
  readonly holdRemainingMs: number;
  readonly holdPaused: boolean;
  readonly advanceCount: number;
}

export type MatchUiAction =
  | { readonly type: "KICK_OFF_REQUESTED" }
  | { readonly type: "START_FAILED"; readonly message: string }
  | {
      readonly type: "MATCH_STARTED";
      readonly totalPrompts: number;
      /** Set when an interrupted match is picked up part-way. */
      readonly promptIndex?: number;
    }
  | { readonly type: "PREVIEW_ENDED"; readonly promptIndex: number }
  | { readonly type: "HIDE_KICKOFF_PLATE" }
  | {
      readonly type: "LOCK_IN_STARTED";
      readonly promptIndex: number;
      readonly rawInput: string;
    }
  | {
      readonly type: "SUBMIT_RETRYING";
      readonly attempt: number;
      readonly message: string;
    }
  | { readonly type: "SUBMIT_FAILED"; readonly message: string }
  | { readonly type: "SUBMIT_RETRY_MANUAL" }
  | {
      readonly type: "ANSWER_SUBMITTED";
      readonly promptIndex: number;
      readonly isCorrect: boolean;
    }
  | { readonly type: "TIMED_OUT"; readonly promptIndex: number }
  | {
      readonly type: "STAGE_IMPACT";
      readonly promptIndex: number;
      readonly nowPerfMs: number;
    }
  | {
      readonly type: "STAGE_COMPLETE";
      readonly promptIndex: number;
      readonly nowPerfMs: number;
      readonly hidden?: boolean;
    }
  | { readonly type: "PAUSE_HOLD"; readonly nowPerfMs: number }
  | { readonly type: "RESUME_HOLD"; readonly nowPerfMs: number }
  | { readonly type: "ADVANCE_REQUESTED"; readonly promptIndex: number }
  | { readonly type: "MATCH_COMPLETED" }
  | { readonly type: "SET_MENU_OPEN"; readonly open: boolean; readonly nowPerfMs: number }
  | { readonly type: "SET_HINT_LOADING"; readonly loading: boolean }
  | { readonly type: "QUIT_TO_LOBBY" };

export function createInitialMatchUiState(): MatchUiState {
  return {
    beat: "lobby",
    restarting: false,
    promptIndex: 0,
    totalPrompts: 7,
    lastResolvedPromptIndex: -1,
    kickoffPlateVisible: false,
    menuOpen: false,
    hintLoading: false,
    startError: null,
    submitError: null,
    submitRetryCount: 0,
    submitFailedFinal: false,
    pendingSubmissionText: null,
    verdictOutcome: null,
    impactAtPerfMs: null,
    holdStartedAtPerfMs: null,
    holdDurationMs: MATCH_UI_TIMING.revealHoldMs,
    holdRemainingMs: MATCH_UI_TIMING.revealHoldMs,
    holdPaused: false,
    advanceCount: 0,
  };
}

export function isMatchUiInActiveMatch(beat: MatchUiBeat): boolean {
  return (
    beat === "preview" ||
    beat === "answering_typing" ||
    beat === "answering_submitting" ||
    beat === "reveal_awaiting_impact" ||
    beat === "reveal_playing" ||
    beat === "reveal_holding" ||
    beat === "finishing"
  );
}

function pauseHoldSlice(state: MatchUiState, nowPerfMs: number): MatchUiState {
  if (state.beat !== "reveal_holding" || state.holdPaused) {
    return state;
  }
  const elapsed =
    state.holdStartedAtPerfMs !== null
      ? Math.max(0, nowPerfMs - state.holdStartedAtPerfMs)
      : 0;
  const remaining = Math.max(0, state.holdRemainingMs - elapsed);
  return {
    ...state,
    holdRemainingMs: remaining,
    holdStartedAtPerfMs: null,
    holdPaused: true,
  };
}

function resumeHoldSlice(state: MatchUiState, nowPerfMs: number): MatchUiState {
  if (state.beat !== "reveal_holding" || !state.holdPaused || state.menuOpen) {
    return state;
  }
  return {
    ...state,
    holdStartedAtPerfMs: nowPerfMs,
    holdPaused: false,
  };
}

export function matchUiReducer(
  state: MatchUiState,
  action: MatchUiAction
): MatchUiState {
  switch (action.type) {
    case "KICK_OFF_REQUESTED": {
      if (state.beat !== "lobby" && state.beat !== "summary") {
        return state;
      }
      return {
        ...createInitialMatchUiState(),
        beat: "starting",
        restarting: state.beat === "summary",
      };
    }

    case "START_FAILED": {
      if (state.beat !== "starting") {
        return state;
      }
      return {
        ...createInitialMatchUiState(),
        beat: "lobby",
        startError: action.message,
      };
    }

    case "MATCH_STARTED": {
      if (state.beat !== "starting" && state.beat !== "lobby" && state.beat !== "summary") {
        return state;
      }
      return {
        ...createInitialMatchUiState(),
        beat: "preview",
        promptIndex: action.promptIndex ?? 0,
        lastResolvedPromptIndex: (action.promptIndex ?? 0) - 1,
        totalPrompts: Math.max(1, action.totalPrompts),
      };
    }

    case "PREVIEW_ENDED": {
      if (state.beat !== "preview" || action.promptIndex !== state.promptIndex) {
        return state;
      }
      return {
        ...state,
        beat: "answering_typing",
        kickoffPlateVisible: true,
        verdictOutcome: null,
        submitError: null,
        submitRetryCount: 0,
        submitFailedFinal: false,
        pendingSubmissionText: null,
      };
    }

    case "HIDE_KICKOFF_PLATE": {
      if (!state.kickoffPlateVisible) {
        return state;
      }
      return {
        ...state,
        kickoffPlateVisible: false,
      };
    }

    case "LOCK_IN_STARTED": {
      if (
        state.beat !== "answering_typing" ||
        action.promptIndex !== state.promptIndex ||
        state.lastResolvedPromptIndex >= state.promptIndex
      ) {
        return state;
      }
      return {
        ...state,
        beat: "answering_submitting",
        kickoffPlateVisible: false,
        pendingSubmissionText: action.rawInput,
        submitError: null,
        submitRetryCount: 0,
        submitFailedFinal: false,
        hintLoading: false,
      };
    }

    case "SUBMIT_RETRYING": {
      if (state.beat !== "answering_submitting") {
        return state;
      }
      return {
        ...state,
        submitRetryCount: action.attempt,
        submitError: action.message,
        submitFailedFinal: false,
      };
    }

    case "SUBMIT_FAILED": {
      if (state.beat !== "answering_submitting") {
        return state;
      }
      return {
        ...state,
        submitError: action.message,
        submitFailedFinal: true,
      };
    }

    case "SUBMIT_RETRY_MANUAL": {
      if (state.beat !== "answering_submitting") {
        return state;
      }
      return {
        ...state,
        submitError: null,
        submitFailedFinal: false,
      };
    }

    case "ANSWER_SUBMITTED": {
      if (
        (state.beat !== "answering_typing" &&
          state.beat !== "answering_submitting") ||
        action.promptIndex !== state.promptIndex ||
        state.lastResolvedPromptIndex >= state.promptIndex
      ) {
        return state;
      }
      return {
        ...state,
        beat: "reveal_awaiting_impact",
        lastResolvedPromptIndex: state.promptIndex,
        kickoffPlateVisible: false,
        hintLoading: false,
        submitError: null,
        submitFailedFinal: false,
        verdictOutcome: action.isCorrect ? "correct" : "wrong",
        impactAtPerfMs: null,
        holdStartedAtPerfMs: null,
        holdRemainingMs: MATCH_UI_TIMING.revealHoldMs,
        holdPaused: false,
      };
    }

    case "TIMED_OUT": {
      // If submission is already in flight or prompt already resolved, first event wins.
      if (
        state.beat !== "answering_typing" ||
        action.promptIndex !== state.promptIndex ||
        state.lastResolvedPromptIndex >= state.promptIndex
      ) {
        return state;
      }
      return {
        ...state,
        beat: "reveal_awaiting_impact",
        lastResolvedPromptIndex: state.promptIndex,
        kickoffPlateVisible: false,
        hintLoading: false,
        submitError: null,
        submitFailedFinal: false,
        pendingSubmissionText: null,
        verdictOutcome: "timeout",
        impactAtPerfMs: null,
        holdStartedAtPerfMs: null,
        holdRemainingMs: MATCH_UI_TIMING.revealHoldMs,
        holdPaused: false,
      };
    }

    case "STAGE_IMPACT": {
      if (
        state.beat !== "reveal_awaiting_impact" ||
        action.promptIndex !== state.promptIndex
      ) {
        return state;
      }
      return {
        ...state,
        beat: "reveal_playing",
        impactAtPerfMs: action.nowPerfMs,
      };
    }

    case "STAGE_COMPLETE": {
      if (
        (state.beat !== "reveal_awaiting_impact" &&
          state.beat !== "reveal_playing") ||
        action.promptIndex !== state.promptIndex
      ) {
        return state;
      }
      const paused = state.menuOpen || Boolean(action.hidden);
      return {
        ...state,
        beat: "reveal_holding",
        impactAtPerfMs: state.impactAtPerfMs ?? action.nowPerfMs,
        holdStartedAtPerfMs: paused ? null : action.nowPerfMs,
        holdDurationMs: MATCH_UI_TIMING.revealHoldMs,
        holdRemainingMs: MATCH_UI_TIMING.revealHoldMs,
        holdPaused: paused,
      };
    }

    case "PAUSE_HOLD": {
      return pauseHoldSlice(state, action.nowPerfMs);
    }

    case "RESUME_HOLD": {
      return resumeHoldSlice(state, action.nowPerfMs);
    }

    case "ADVANCE_REQUESTED": {
      // Double-advance guard: only advance once per prompt from reveal_playing or reveal_holding.
      if (
        (state.beat !== "reveal_playing" && state.beat !== "reveal_holding") ||
        action.promptIndex !== state.promptIndex
      ) {
        return state;
      }

      const nextIndex = state.promptIndex + 1;
      if (nextIndex < state.totalPrompts) {
        return {
          ...state,
          beat: "preview",
          promptIndex: nextIndex,
          kickoffPlateVisible: false,
          hintLoading: false,
          submitError: null,
          submitRetryCount: 0,
          submitFailedFinal: false,
          pendingSubmissionText: null,
          verdictOutcome: null,
          impactAtPerfMs: null,
          holdStartedAtPerfMs: null,
          holdRemainingMs: MATCH_UI_TIMING.revealHoldMs,
          holdPaused: false,
          advanceCount: state.advanceCount + 1,
        };
      }

      return {
        ...state,
        beat: "finishing",
        holdStartedAtPerfMs: null,
        holdPaused: false,
        advanceCount: state.advanceCount + 1,
      };
    }

    case "MATCH_COMPLETED": {
      if (
        state.beat !== "finishing" &&
        state.beat !== "reveal_holding" &&
        state.beat !== "reveal_playing"
      ) {
        return state;
      }
      return {
        ...state,
        beat: "summary",
        menuOpen: false,
        kickoffPlateVisible: false,
        holdStartedAtPerfMs: null,
        holdPaused: false,
      };
    }

    case "SET_MENU_OPEN": {
      if (state.menuOpen === action.open) {
        return state;
      }
      const next: MatchUiState = {
        ...state,
        menuOpen: action.open,
      };
      if (state.beat === "reveal_holding") {
        return action.open
          ? pauseHoldSlice(next, action.nowPerfMs)
          : resumeHoldSlice(next, action.nowPerfMs);
      }
      return next;
    }

    case "SET_HINT_LOADING": {
      if (state.hintLoading === action.loading) {
        return state;
      }
      return {
        ...state,
        hintLoading: action.loading,
      };
    }

    case "QUIT_TO_LOBBY": {
      return createInitialMatchUiState();
    }

    default: {
      return state;
    }
  }
}

import {
  GOAL_ANIMATIONS,
  GOAL_OUTCOME_BASE_POINTS,
  MATCH_CONFIG,
  type GameMode,
  type GoalAnimationId,
  type ThemeId,
} from "@/contracts/game";
import { isSkinBonusActive, type SkinDefinition } from "@/contracts/skins";
import type { StageCommand } from "@/contracts/stage";
import type {
  AnswerEvaluationResult,
  MatchPhase,
  MatchState,
  MatchSummary,
  TriviaPromptPublic,
} from "@/contracts/trivia";
import {
  createAnimationSelectorState,
  selectNextGoalAnimation,
  type AnimationSelectorState,
} from "./animationSelector";
import {
  applyRarityUpgradeIfAvailable,
  calculateKrillCoinsReward,
  calculateScoreBreakdown,
  getEffectiveAnswerDurationMs,
  hasAvailableMatchHint,
} from "./casualBonus";
import { normalizeFootballText } from "./normalize";
import { formatMatchShareText } from "./shareResult";

export type MatchEnginePhase =
  | "idle"
  | "preview"
  | "answering"
  | "revealing"
  | "summary";

export interface MatchHintState {
  readonly promptId: string;
  readonly hintText: string;
}

export interface MatchEngineState {
  readonly matchId: string | null;
  readonly mode: GameMode;
  readonly theme: ThemeId;
  readonly phase: MatchEnginePhase;
  readonly prompts: readonly TriviaPromptPublic[];
  readonly currentPromptIndex: number;
  readonly totalPrompts: number;
  readonly equippedSkin: SkinDefinition | null;
  readonly skinBonusActive: boolean;
  readonly phaseStartedAtMs: number | null;
  readonly phaseDeadlineAtMs: number | null;
  readonly answerDurationMs: number;
  readonly hintUsed: boolean;
  readonly activeHint: MatchHintState | null;
  readonly rarityUpgradeUsed: boolean;
  readonly playerSubmittedAnswer: boolean;
  readonly animationSelector: AnimationSelectorState;
  readonly results: readonly AnswerEvaluationResult[];
  readonly lastResult: AnswerEvaluationResult | null;
  readonly baseScore: number;
  readonly skinBonusScore: number;
  readonly totalScore: number;
  readonly dailyDateUtc: string | null;
  readonly startedAtIso: string | null;
  readonly completedAtIso: string | null;
  readonly summary: MatchSummary | null;
  readonly shareText: string | null;
  readonly pendingStageCommand: StageCommand | null;
  readonly stageCommandSeq: number;
}

export interface CreateInitialMatchStateOptions {
  readonly mode?: GameMode;
  readonly theme?: ThemeId;
  readonly equippedSkin?: SkinDefinition | null;
}

export type MatchAction =
  | {
      readonly type: "START_MATCH";
      readonly matchId: string;
      readonly mode: GameMode;
      readonly theme: ThemeId;
      readonly prompts: readonly TriviaPromptPublic[];
      readonly equippedSkin: SkinDefinition | null;
      readonly nowMs: number;
      readonly dailyDateUtc?: string | null;
      readonly answerDurationMs?: number;
      /** A resumed match: the prompts already played, in order. */
      readonly results?: readonly AnswerEvaluationResult[];
      readonly currentPromptIndex?: number;
    }
  | {
      readonly type: "BEGIN_ANSWERING";
      readonly nowMs: number;
    }
  | {
      readonly type: "USE_HINT";
      readonly hintText?: string;
    }
  | { readonly type: "HINT_SPENT" }
  | {
      readonly type: "SUBMIT_ANSWER";
      readonly evaluation: AnswerEvaluationResult;
      readonly nowMs: number;
      readonly useRarityUpgrade?: boolean;
      readonly serverAuthoritative?: boolean;
      readonly rng?: () => number;
    }
  | {
      readonly type: "TIMEOUT_PROMPT";
      readonly nowMs: number;
      readonly rawInput?: string;
      readonly animationId?: GoalAnimationId;
      readonly rng?: () => number;
    }
  | {
      readonly type: "ADVANCE_PROMPT";
      readonly nowMs: number;
    }
  | {
      readonly type: "SYNC_SUMMARY";
      readonly summary: MatchSummary;
    }
  | { readonly type: "ABORT_MATCH" }
  | { readonly type: "RESET_TO_LOBBY" };

export function createInitialMatchState(
  options: CreateInitialMatchStateOptions = {}
): MatchEngineState {
  const mode = options.mode ?? "daily";
  const theme = options.theme ?? "matchday";
  const equippedSkin = options.equippedSkin ?? null;

  return {
    matchId: null,
    mode,
    theme,
    phase: "idle",
    prompts: [],
    currentPromptIndex: 0,
    totalPrompts: MATCH_CONFIG.promptsPerMatch,
    equippedSkin,
    skinBonusActive: isSkinBonusActive(mode),
    phaseStartedAtMs: null,
    phaseDeadlineAtMs: null,
    answerDurationMs: getEffectiveAnswerDurationMs(mode, equippedSkin),
    hintUsed: false,
    activeHint: null,
    rarityUpgradeUsed: false,
    playerSubmittedAnswer: false,
    animationSelector: createAnimationSelectorState(),
    results: [],
    lastResult: null,
    baseScore: 0,
    skinBonusScore: 0,
    totalScore: 0,
    dailyDateUtc: null,
    startedAtIso: null,
    completedAtIso: null,
    summary: null,
    shareText: null,
    pendingStageCommand: null,
    stageCommandSeq: 0,
  };
}

/**
 * Deadline-driven countdown calculation so timer UI never drifts with React re-renders.
 */
export function computeRemainingMs(
  deadlineAtMs: number | null,
  nowMs: number
): number {
  if (
    deadlineAtMs === null ||
    !Number.isFinite(deadlineAtMs) ||
    !Number.isFinite(nowMs)
  ) {
    return 0;
  }
  return Math.max(0, deadlineAtMs - nowMs);
}

/**
 * Normalized remaining progress ratio in [0, 1] for timer bars.
 */
export function computeRemainingProgress(
  deadlineAtMs: number | null,
  totalDurationMs: number,
  nowMs: number
): number {
  if (!Number.isFinite(totalDurationMs) || totalDurationMs <= 0) {
    return 0;
  }
  const remaining = computeRemainingMs(deadlineAtMs, nowMs);
  return Math.min(1, Math.max(0, remaining / totalDurationMs));
}

export function toContractMatchPhase(phase: MatchEnginePhase): MatchPhase {
  return phase === "revealing" ? "celebrating" : phase;
}

export function toContractMatchState(
  state: MatchEngineState
): MatchState | null {
  if (!state.matchId || !state.startedAtIso) {
    return null;
  }
  return {
    matchId: state.matchId,
    mode: state.mode,
    theme: state.theme,
    phase: toContractMatchPhase(state.phase),
    currentPromptIndex: state.currentPromptIndex,
    totalPrompts: state.totalPrompts,
    prompts: state.prompts,
    results: state.results,
    equippedSkinId: state.equippedSkin?.id ?? null,
    skinBonusActive: state.skinBonusActive,
    baseScore: state.baseScore,
    skinBonusScore: state.skinBonusScore,
    totalScore: state.totalScore,
    dailyDateUtc: state.dailyDateUtc,
    startedAtIso: state.startedAtIso,
    promptStartedAtIso:
      state.phaseStartedAtMs !== null
        ? new Date(state.phaseStartedAtMs).toISOString()
        : null,
    completedAtIso: state.completedAtIso,
  };
}

/** Notes a clip the server chose, so the next local pick does not repeat it. */
function rememberAnimation(
  selector: AnimationSelectorState,
  animationId: GoalAnimationId
): AnimationSelectorState {
  const animation = GOAL_ANIMATIONS[animationId];
  return animation
    ? {
        lastVariant: animation.variant,
        lastAnimationByOutcome: {
          ...selector.lastAnimationByOutcome,
          [animation.outcome]: animation.id,
        },
      }
    : selector;
}

function resetToIdle(state: MatchEngineState): MatchEngineState {
  const base = createInitialMatchState({
    mode: state.mode,
    theme: state.theme,
    equippedSkin: state.equippedSkin,
  });
  return {
    ...base,
    pendingStageCommand: { type: "RESET_STAGE" },
    stageCommandSeq: state.stageCommandSeq + 1,
  };
}

export function matchReducer(
  state: MatchEngineState,
  action: MatchAction
): MatchEngineState {
  switch (action.type) {
    case "START_MATCH": {
      if (action.prompts.length === 0) {
        return state;
      }

      const answerDurationMs =
        typeof action.answerDurationMs === "number" &&
        Number.isFinite(action.answerDurationMs) &&
        action.answerDurationMs > 0
          ? action.answerDurationMs
          : getEffectiveAnswerDurationMs(action.mode, action.equippedSkin);

      const results = action.results ?? [];
      const baseScore = results.reduce((sum, r) => sum + r.basePoints, 0);
      const skinBonusScore = results.reduce((sum, r) => sum + r.skinBonusPoints, 0);

      return {
        matchId: action.matchId,
        mode: action.mode,
        theme: action.theme,
        phase: "preview",
        prompts: action.prompts,
        currentPromptIndex: action.currentPromptIndex ?? 0,
        totalPrompts: action.prompts.length,
        equippedSkin: action.equippedSkin,
        skinBonusActive: isSkinBonusActive(action.mode),
        phaseStartedAtMs: action.nowMs,
        phaseDeadlineAtMs: action.nowMs + MATCH_CONFIG.previewDurationMs,
        answerDurationMs,
        hintUsed: false,
        activeHint: null,
        rarityUpgradeUsed: false,
        playerSubmittedAnswer: results.some((r) => !r.timedOut),
        animationSelector: results.reduce(
          (selector, r) => rememberAnimation(selector, r.animationId),
          createAnimationSelectorState()
        ),
        results,
        lastResult: null,
        baseScore,
        skinBonusScore,
        totalScore: baseScore + skinBonusScore,
        dailyDateUtc: action.dailyDateUtc ?? null,
        startedAtIso: new Date(action.nowMs).toISOString(),
        completedAtIso: null,
        summary: null,
        shareText: null,
        pendingStageCommand: {
          type: "SET_PHASE",
          phase: "preview",
          timeRemainingMs: MATCH_CONFIG.previewDurationMs,
        },
        stageCommandSeq: state.stageCommandSeq + 1,
      };
    }

    case "BEGIN_ANSWERING": {
      if (state.phase !== "preview") {
        return state;
      }
      return {
        ...state,
        phase: "answering",
        phaseStartedAtMs: action.nowMs,
        phaseDeadlineAtMs: action.nowMs + state.answerDurationMs,
        activeHint: null,
        pendingStageCommand: {
          type: "SET_PHASE",
          phase: "answering",
          timeRemainingMs: state.answerDurationMs,
        },
        stageCommandSeq: state.stageCommandSeq + 1,
      };
    }

    case "USE_HINT": {
      if (state.phase !== "answering") {
        return state;
      }
      const currentPrompt = state.prompts[state.currentPromptIndex];
      if (!currentPrompt) {
        return state;
      }
      if (
        !hasAvailableMatchHint(state.mode, state.equippedSkin, state.hintUsed)
      ) {
        return state;
      }

      const hintText = action.hintText?.trim() ?? "";
      if (hintText.length === 0) {
        return state;
      }

      return {
        ...state,
        hintUsed: true,
        activeHint: {
          promptId: currentPrompt.id,
          hintText,
        },
      };
    }

    // The server gave out the match's one hint, even if it arrived too late to show.
    case "HINT_SPENT": {
      return state.hintUsed ? state : { ...state, hintUsed: true };
    }

    case "SUBMIT_ANSWER": {
      if (state.phase !== "answering") {
        return state;
      }
      const currentPrompt = state.prompts[state.currentPromptIndex];
      if (!currentPrompt) {
        return state;
      }
      if (state.results.length > state.currentPromptIndex) {
        return state;
      }

      const rawEval = action.evaluation;

      if (action.serverAuthoritative) {
        const serverAnim = GOAL_ANIMATIONS[rawEval.animationId];
        const fallbackAnim = serverAnim
          ? null
          : selectNextGoalAnimation(
              state.animationSelector,
              rawEval.outcome,
              action.rng
            );
        const animation = serverAnim ?? fallbackAnim!.animation;
        const nextAnimationSelector = fallbackAnim
          ? fallbackAnim.nextState
          : rememberAnimation(state.animationSelector, animation.id);

        const finalResult: AnswerEvaluationResult = {
          ...rawEval,
          promptId: currentPrompt.id,
          promptIndex: state.currentPromptIndex,
          animationId: animation.id,
          upgradedFromTier: state.skinBonusActive
            ? rawEval.upgradedFromTier
            : undefined,
          evaluatedAtIso:
            rawEval.evaluatedAtIso || new Date(action.nowMs).toISOString(),
        };

        const nextBaseScore = state.baseScore + finalResult.basePoints;
        const nextSkinBonusScore =
          state.skinBonusScore + finalResult.skinBonusPoints;

        return {
          ...state,
          phase: "revealing",
          phaseStartedAtMs: action.nowMs,
          phaseDeadlineAtMs: action.nowMs + animation.durationMs,
          rarityUpgradeUsed:
            state.rarityUpgradeUsed ||
            finalResult.upgradedFromTier !== undefined,
          playerSubmittedAnswer: true,
          animationSelector: nextAnimationSelector,
          results: [...state.results, finalResult],
          lastResult: finalResult,
          baseScore: nextBaseScore,
          skinBonusScore: nextSkinBonusScore,
          totalScore: nextBaseScore + nextSkinBonusScore,
          pendingStageCommand: {
            type: "PLAY_ANIMATION",
            animationId: animation.id,
            outcome: finalResult.outcome,
            pointsAwarded: finalResult.basePoints,
            skinBonusPoints: finalResult.skinBonusPoints,
          },
          stageCommandSeq: state.stageCommandSeq + 1,
        };
      }

      const shouldAttemptUpgrade =
        action.useRarityUpgrade !== false &&
        rawEval.upgradedFromTier === undefined;

      const upgrade = shouldAttemptUpgrade
        ? applyRarityUpgradeIfAvailable(
            state.mode,
            rawEval.outcome,
            state.equippedSkin,
            state.rarityUpgradeUsed
          )
        : {
            outcome: rawEval.outcome,
            upgraded: false,
            upgradedFromTier: rawEval.upgradedFromTier,
            consumedUpgrade: false,
          };

      const effectiveOutcome = upgrade.outcome;
      const isGoal = rawEval.isCorrect && effectiveOutcome !== "miss";
      const answerOutcome = upgrade.upgradedFromTier ?? rawEval.outcome;

      const score = calculateScoreBreakdown(
        state.mode,
        isGoal ? GOAL_OUTCOME_BASE_POINTS[answerOutcome] : 0,
        state.equippedSkin,
        isGoal ? GOAL_OUTCOME_BASE_POINTS[effectiveOutcome] : 0
      );

      const { animation, nextState: nextAnimationSelector } =
        selectNextGoalAnimation(
          state.animationSelector,
          effectiveOutcome,
          action.rng
        );

      const finalResult: AnswerEvaluationResult = {
        ...rawEval,
        promptId: currentPrompt.id,
        promptIndex: state.currentPromptIndex,
        outcome: effectiveOutcome,
        basePoints: score.basePoints,
        skinBonusPoints: score.skinBonusPoints,
        totalPoints: score.totalPoints,
        animationId: animation.id,
        upgradedFromTier: state.skinBonusActive
          ? upgrade.upgraded
            ? upgrade.upgradedFromTier
            : rawEval.upgradedFromTier
          : undefined,
        evaluatedAtIso:
          rawEval.evaluatedAtIso || new Date(action.nowMs).toISOString(),
      };

      const nextBaseScore = state.baseScore + score.basePoints;
      const nextSkinBonusScore = state.skinBonusScore + score.skinBonusPoints;

      return {
        ...state,
        phase: "revealing",
        phaseStartedAtMs: action.nowMs,
        phaseDeadlineAtMs: action.nowMs + animation.durationMs,
        rarityUpgradeUsed:
          state.rarityUpgradeUsed ||
          upgrade.consumedUpgrade ||
          rawEval.upgradedFromTier !== undefined,
        playerSubmittedAnswer: true,
        animationSelector: nextAnimationSelector,
        results: [...state.results, finalResult],
        lastResult: finalResult,
        baseScore: nextBaseScore,
        skinBonusScore: nextSkinBonusScore,
        totalScore: nextBaseScore + nextSkinBonusScore,
        pendingStageCommand: {
          type: "PLAY_ANIMATION",
          animationId: animation.id,
          outcome: effectiveOutcome,
          pointsAwarded: score.basePoints,
          skinBonusPoints: score.skinBonusPoints,
        },
        stageCommandSeq: state.stageCommandSeq + 1,
      };
    }

    case "TIMEOUT_PROMPT": {
      if (state.phase !== "answering") {
        return state;
      }
      const currentPrompt = state.prompts[state.currentPromptIndex];
      if (!currentPrompt) {
        return state;
      }
      if (state.results.length > state.currentPromptIndex) {
        return state;
      }

      const requestedAnim = action.animationId
        ? GOAL_ANIMATIONS[action.animationId]
        : undefined;
      const { animation, nextState: nextAnimationSelector } =
        requestedAnim?.outcome === "miss"
          ? {
              animation: requestedAnim,
              nextState: {
                lastVariant: requestedAnim.variant,
                lastAnimationByOutcome: {
                  ...state.animationSelector.lastAnimationByOutcome,
                  miss: requestedAnim.id,
                },
              },
            }
          : selectNextGoalAnimation(state.animationSelector, "miss", action.rng);

      const timeoutResult: AnswerEvaluationResult = {
        promptId: currentPrompt.id,
        promptIndex: state.currentPromptIndex,
        isCorrect: false,
        normalizedInput: normalizeFootballText(action.rawInput ?? ""),
        matchedCanonicalName: null,
        outcome: "miss",
        basePoints: 0,
        skinBonusPoints: 0,
        totalPoints: 0,
        communityPickPercentage: null,
        animationId: animation.id,
        timedOut: true,
        evaluatedAtIso: new Date(action.nowMs).toISOString(),
      };

      return {
        ...state,
        phase: "revealing",
        phaseStartedAtMs: action.nowMs,
        phaseDeadlineAtMs: action.nowMs + animation.durationMs,
        animationSelector: nextAnimationSelector,
        results: [...state.results, timeoutResult],
        lastResult: timeoutResult,
        pendingStageCommand: {
          type: "PLAY_ANIMATION",
          animationId: animation.id,
          outcome: "miss",
          pointsAwarded: 0,
          skinBonusPoints: 0,
        },
        stageCommandSeq: state.stageCommandSeq + 1,
      };
    }

    case "ADVANCE_PROMPT": {
      if (state.phase !== "revealing") {
        return state;
      }

      const nextIndex = state.currentPromptIndex + 1;
      if (nextIndex < state.totalPrompts) {
        return {
          ...state,
          phase: "preview",
          currentPromptIndex: nextIndex,
          phaseStartedAtMs: action.nowMs,
          phaseDeadlineAtMs: action.nowMs + MATCH_CONFIG.previewDurationMs,
          activeHint: null,
          pendingStageCommand: {
            type: "SET_PHASE",
            phase: "preview",
            timeRemainingMs: MATCH_CONFIG.previewDurationMs,
          },
          stageCommandSeq: state.stageCommandSeq + 1,
        };
      }

      const completedAtIso = new Date(action.nowMs).toISOString();
      const hasSubmittedAnswer =
        state.playerSubmittedAnswer ||
        state.results.some((result) => !result.timedOut);
      const krillCoins = calculateKrillCoinsReward(
        state.mode,
        state.baseScore,
        state.equippedSkin,
        {
          completedAllPrompts: state.results.length === state.totalPrompts,
          hasSubmittedAnswer,
        }
      );

      const summary: MatchSummary = {
        matchId: state.matchId ?? "",
        mode: state.mode,
        totalPrompts: state.totalPrompts,
        correctCount: state.results.filter((result) => result.isCorrect).length,
        baseScore: state.baseScore,
        skinBonusScore: state.skinBonusScore,
        totalScore: state.totalScore,
        maxBaseScore: state.totalPrompts * MATCH_CONFIG.maxBasePointsPerPrompt,
        skinBonusActive: state.skinBonusActive,
        equippedSkinId: state.equippedSkin?.id ?? null,
        krillCoinsEarned: krillCoins.totalCoins,
        ...(krillCoins.dailyBonusCoins > 0
          ? { krillCoinsDailyBonus: krillCoins.dailyBonusCoins }
          : {}),
        ...(krillCoins.skinBonusCoins > 0
          ? { krillCoinsSkinBonus: krillCoins.skinBonusCoins }
          : {}),
        gachaTicketsEarned: 0,
        results: state.results,
        dailyDateUtc: state.dailyDateUtc,
        completedAtIso,
      };

      return {
        ...state,
        phase: "summary",
        phaseStartedAtMs: action.nowMs,
        phaseDeadlineAtMs: null,
        activeHint: null,
        completedAtIso,
        summary,
        shareText: formatMatchShareText(summary),
        pendingStageCommand: {
          type: "SET_PHASE",
          phase: "summary",
        },
        stageCommandSeq: state.stageCommandSeq + 1,
      };
    }

    case "SYNC_SUMMARY": {
      if (state.phase !== "summary") {
        return state;
      }
      if (state.matchId && action.summary.matchId !== state.matchId) {
        return state;
      }
      return {
        ...state,
        baseScore: action.summary.baseScore,
        skinBonusScore: action.summary.skinBonusScore,
        totalScore: action.summary.totalScore,
        results: action.summary.results,
        completedAtIso: action.summary.completedAtIso,
        summary: action.summary,
        shareText: formatMatchShareText(action.summary),
      };
    }

    case "ABORT_MATCH":
    case "RESET_TO_LOBBY": {
      return resetToIdle(state);
    }

    default: {
      return state;
    }
  }
}

import type { GoalOutcome, ThemeId } from "@/contracts/game";
import type { ModularSpriteRigSpec } from "@/contracts/skins";
import {
  INITIAL_STAGE_STATE,
  type StageCommand,
  type StagePlaybackPhase,
  type StageRendererBackend,
  type StageState,
} from "@/contracts/stage";
import type { MatchPhase } from "@/contracts/trivia";

export interface StageControllerState extends StageState {
  readonly reducedMotion: boolean;
  readonly equippedRig: ModularSpriteRigSpec | null;
  readonly activeOutcome: GoalOutcome | null;
  readonly lastPointsAwarded: number;
  readonly lastSkinBonusPoints: number;
  readonly phaseBeforePause: StagePlaybackPhase;
  readonly animationSequence: number;
}

export interface InitialStageControllerOptions {
  readonly theme?: ThemeId;
  readonly reducedMotion?: boolean;
  readonly equippedSkinId?: string | null;
  readonly equippedRig?: ModularSpriteRigSpec | null;
}

export function createInitialStageControllerState(
  options: InitialStageControllerOptions = {}
): StageControllerState {
  return {
    ...INITIAL_STAGE_STATE,
    theme: options.theme ?? INITIAL_STAGE_STATE.theme,
    equippedSkinId: options.equippedSkinId ?? INITIAL_STAGE_STATE.equippedSkinId,
    reducedMotion: options.reducedMotion ?? false,
    equippedRig: options.equippedRig ?? null,
    activeOutcome: null,
    lastPointsAwarded: 0,
    lastSkinBonusPoints: 0,
    phaseBeforePause: "idle",
    animationSequence: 0,
  };
}

function mapMatchPhaseToStagePhase(phase: MatchPhase): StagePlaybackPhase {
  switch (phase) {
    case "preview":
      return "preview";
    case "answering":
      return "answering";
    case "celebrating":
      return "celebrating";
    case "summary":
    case "idle":
    default:
      return "idle";
  }
}

export function markStageReady(
  state: StageControllerState,
  rendererBackend: StageRendererBackend
): StageControllerState {
  return {
    ...state,
    rendererBackend,
    isReady: true,
    errorMessage: null,
    phase: state.isPaused ? "paused" : state.phase === "booting" || state.phase === "error" ? "idle" : state.phase,
  };
}

export function markStageError(
  state: StageControllerState,
  errorMessage: string
): StageControllerState {
  return {
    ...state,
    phase: "error",
    isReady: false,
    errorMessage,
  };
}

export function completeStageAnimation(
  state: StageControllerState
): StageControllerState {
  if (
    state.phase !== "animating_goal" &&
    state.phase !== "animating_miss"
  ) {
    return state;
  }
  return {
    ...state,
    phase: state.isPaused ? "paused" : "idle",
    phaseBeforePause: "idle",
    activeAnimationId: null,
    activeOutcome: null,
  };
}

/**
 * Pure deterministic reducer for all StageCommand transitions.
 */
export function reduceStageControllerState(
  state: StageControllerState,
  command: StageCommand
): StageControllerState {
  switch (command.type) {
    case "SET_THEME": {
      if (state.theme === command.theme) {
        return state;
      }
      return {
        ...state,
        theme: command.theme,
      };
    }

    case "SET_SKIN": {
      return {
        ...state,
        equippedSkinId: command.skinId,
        equippedRig: command.rig,
      };
    }

    case "SET_PHASE": {
      const mapped = mapMatchPhaseToStagePhase(command.phase);
      if (state.isPaused) {
        return {
          ...state,
          phaseBeforePause: mapped,
        };
      }
      return {
        ...state,
        phase: mapped,
        phaseBeforePause: mapped,
      };
    }

    case "PLAY_ANIMATION": {
      const nextPhase: StagePlaybackPhase =
        command.outcome === "miss" ? "animating_miss" : "animating_goal";
      return {
        ...state,
        phase: state.isPaused ? "paused" : nextPhase,
        phaseBeforePause: nextPhase,
        activeAnimationId: command.animationId,
        activeOutcome: command.outcome,
        lastPointsAwarded: command.pointsAwarded,
        lastSkinBonusPoints: command.skinBonusPoints,
        animationSequence: state.animationSequence + 1,
      };
    }

    case "SET_PAUSED": {
      if (command.paused === state.isPaused) {
        return state;
      }
      if (command.paused) {
        return {
          ...state,
          isPaused: true,
          phaseBeforePause:
            state.phase === "paused" ? state.phaseBeforePause : state.phase,
          phase: "paused",
        };
      }
      const restored =
        state.phaseBeforePause === "paused" ||
        state.phaseBeforePause === "booting"
          ? state.isReady
            ? "idle"
            : "booting"
          : state.phaseBeforePause;
      return {
        ...state,
        isPaused: false,
        phase: restored,
      };
    }

    case "SET_REDUCED_MOTION": {
      if (state.reducedMotion === command.reducedMotion) {
        return state;
      }
      return {
        ...state,
        reducedMotion: command.reducedMotion,
      };
    }

    case "RESET_STAGE": {
      const basePhase: StagePlaybackPhase = state.isReady ? "idle" : "booting";
      return {
        ...state,
        phase: state.isPaused ? "paused" : basePhase,
        phaseBeforePause: basePhase,
        activeAnimationId: null,
        activeOutcome: null,
        lastPointsAwarded: 0,
        lastSkinBonusPoints: 0,
      };
    }
  }
}

export function toPublicStageState(state: StageControllerState): StageState {
  return {
    phase: state.phase,
    theme: state.theme,
    equippedSkinId: state.equippedSkinId,
    activeAnimationId: state.activeAnimationId,
    rendererBackend: state.rendererBackend,
    fps: state.fps,
    isReady: state.isReady,
    isPaused: state.isPaused,
    errorMessage: state.errorMessage,
  };
}

/**
 * Deterministic mulberry32 PRNG — used everywhere on the stage so replays,
 * stars, crowd clusters, and snowfall never depend on Math.random().
 */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

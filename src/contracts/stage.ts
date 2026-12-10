import type { GoalAnimationId, GoalOutcome, ThemeId } from "./game";
import type { ModularSpriteRigSpec } from "./skins";
import type { MatchPhase } from "./trivia";

export type StageRendererBackend =
  | "webgpu"
  | "webgl"
  | "canvas"
  | "uninitialized";

export type StagePlaybackPhase =
  | "booting"
  | "idle"
  | "preview"
  | "answering"
  | "animating_goal"
  | "animating_miss"
  | "celebrating"
  | "paused"
  | "error";

export interface StageViewportConfig {
  readonly logicalWidth: number;
  readonly logicalHeight: number;
  readonly pixelScaleMode: "nearest";
  readonly maxDevicePixelRatio: number;
  readonly targetFps: number;
  readonly pauseOnHidden: boolean;
  readonly theme: ThemeId;
  readonly reducedMotion: boolean;
}

/**
 * Default 16:9 hi-bit (64-bit pixel art) logical stage resolution.
 * 320x180 integer-scales cleanly across mobile and desktop viewports
 * (e.g., 2x = 640x360, 4x = 1280x720, 6x = 1920x1080) with nearest-neighbor scaling.
 * See docs/design-system.md §§4.2-4.3.
 */
export const DEFAULT_STAGE_VIEWPORT_CONFIG: StageViewportConfig = {
  logicalWidth: 320,
  logicalHeight: 180,
  pixelScaleMode: "nearest",
  maxDevicePixelRatio: 2,
  targetFps: 60,
  pauseOnHidden: true,
  theme: "matchday",
  reducedMotion: false,
} as const;

export type StageCommand =
  | { readonly type: "SET_THEME"; readonly theme: ThemeId }
  | {
      readonly type: "SET_SKIN";
      readonly skinId: string;
      readonly rig: ModularSpriteRigSpec;
    }
  | {
      readonly type: "SET_PHASE";
      readonly phase: MatchPhase;
      readonly timeRemainingMs?: number;
    }
  | {
      readonly type: "PLAY_ANIMATION";
      readonly animationId: GoalAnimationId;
      readonly outcome: GoalOutcome;
      readonly pointsAwarded: number;
      readonly skinBonusPoints: number;
    }
  | { readonly type: "RESET_STAGE" }
  | { readonly type: "SET_PAUSED"; readonly paused: boolean }
  | { readonly type: "SET_REDUCED_MOTION"; readonly reducedMotion: boolean };

export interface StageState {
  readonly phase: StagePlaybackPhase;
  readonly theme: ThemeId;
  readonly equippedSkinId: string | null;
  readonly activeAnimationId: GoalAnimationId | null;
  readonly rendererBackend: StageRendererBackend;
  readonly fps: number;
  readonly isReady: boolean;
  readonly isPaused: boolean;
  readonly errorMessage: string | null;
}

export const INITIAL_STAGE_STATE: StageState = {
  phase: "booting",
  theme: "matchday",
  equippedSkinId: null,
  activeAnimationId: null,
  rendererBackend: "uninitialized",
  fps: 0,
  isReady: false,
  isPaused: false,
  errorMessage: null,
} as const;

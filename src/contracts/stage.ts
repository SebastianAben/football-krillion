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

export type StageScaleMode = "integer" | "sharp";

export interface StageViewportWindow {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface StageLayoutInsets {
  readonly hudBottom: number;
  readonly hudCompactBottom: number;
  readonly pillReserve: number;
  readonly dockReserve: number;
  readonly bannerHeights: Readonly<Record<2 | 3 | 4, number>>;
}

export interface StageCoverFitAnchors {
  readonly y160: number;
  readonly y176: number;
  readonly y178: number;
  readonly y183: number;
  readonly y222: number;
  readonly y230: number;
  readonly y333: number;
  readonly y356: number;
  readonly parLeftX: number;
  readonly parRightX: number;
}

/** Logical art grid for the PB04 hi-bit stage. */
export const DEFAULT_STAGE_VIEWPORT_CONFIG: StageViewportConfig = {
  logicalWidth: 640,
  logicalHeight: 360,
  pixelScaleMode: "nearest",
  maxDevicePixelRatio: 2,
  targetFps: 60,
  pauseOnHidden: true,
  theme: "matchday",
  reducedMotion: false,
} as const;

export type StageCueId =
  | "wall_gasp"
  | "shutter_flash"
  | "camera_bump"
  | "bird_flutter"
  | "drone_whir"
  | "bottle_drop"
  | "panic_slide"
  | "wind_whoosh"
  | "firework_pop"
  | "turf_slide"
  | "cheer_swell"
  | "cat_chirp";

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
      /** Optional deterministic cosmetic seed (e.g. Stadium Cat Easter egg roll). */
      readonly cosmeticSeed?: number;
      /** Optional debug override to force Stadium Cat cameo on Half Field Shots. */
      readonly forceCatCameo?: boolean;
      /** Optional debug override to disable NPC gimmicks for A/B comparison. */
      readonly disableGimmicks?: boolean;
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

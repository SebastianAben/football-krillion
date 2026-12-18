export type LabActionId = "curler" | "bicycle";
export type LabSkinId = "human_10" | "bear_9";
export type LabOptionId = "option_a" | "option_b" | "ab_blink";
export type LabCadenceMode = "stepped_12" | "smooth_60" | "arcade_ticks";
export type LabSpeedMultiplier = 0.25 | 0.35 | 0.5 | 1;

export const AB_CLIP_DURATION_MS = {
  ab_curler_wall: 2400,
  ab_thunder_linked: 2700,
} as const;

export interface LabPlaybackState {
  readonly action: LabActionId;
  readonly skin: LabSkinId;
  readonly timeMs: number;
  readonly durationMs: number;
  readonly playing: boolean;
  readonly loop: boolean;
  readonly speed: LabSpeedMultiplier;
  readonly cadence: LabCadenceMode;
  readonly dollyCamera: boolean;
  readonly reducedMotion: boolean;
  readonly blinkOverlay: boolean;
}

export interface LabPanelDiagnostics {
  readonly option: LabOptionId;
  readonly activeFrameLabel: string;
  readonly effectivePoseTimeMs: number;
  readonly usingExternalSpriteSheet: boolean;
  readonly strikerPixelHeight: number;
  readonly feetRowPx: number;
  readonly activeBlinkSide?: "option_a" | "option_b";
}

export interface LabStageMountOptions {
  readonly host: HTMLElement;
  readonly option: LabOptionId;
  readonly initialState: LabPlaybackState;
  readonly onDiagnostics?: (diag: LabPanelDiagnostics) => void;
}

export interface LabStageHandle {
  readonly updateState: (state: LabPlaybackState) => void;
  readonly destroy: () => void;
}

export const LAB_DURATION_MS = 2200;
export const LAB_LOGICAL_WIDTH = 640;
export const LAB_LOGICAL_HEIGHT = 360;

import type { CameraPreset } from "@/contracts/game";
import { VIEWPORT_WIDTH } from "./pitchProjection";

export { VIEWPORT_WIDTH, VIEWPORT_HEIGHT } from "./pitchProjection";

export const WORLD_WIDTH = 1920;
export const WORLD_HEIGHT = 360;
export const MIN_CAMERA_X = 0;
export const MAX_CAMERA_X = WORLD_WIDTH - VIEWPORT_WIDTH;
export const DEFAULT_CAMERA_X = MAX_CAMERA_X;

export const STAGE_WORLD_ANCHORS = {
  halfwayLineX: 192,
  penaltyBoxEdgeX: 1660,
  goalLineX: 1796,
  goal: {
    frontPost: { worldX: 1812, worldY: 304 },
    backPost: { worldX: 1844, worldY: 282 },
    crossbarY: 196,
  },
  goalkeeper: { worldX: 1780, worldY: 300 },
  striker: { worldX: 1548, worldY: 312 },
  ball: { worldX: 1572, worldY: 308, size: 12 },
} as const;

export const TRAUMA_DECAY_PER_SEC = 1.6;
export const MAX_SHAKE_X = 8;
export const MAX_SHAKE_Y = 6;

export type CameraZoom = 1 | 2;
type CameraFollowRate = 6 | 7 | 8 | 10;

const PRESET_FRAMING: Readonly<Record<CameraPreset, {
  readonly startX: number;
  readonly ballOffset: number;
  readonly followRate: CameraFollowRate;
}>> = {
  close_box: { startX: 1280, ballOffset: 320, followRate: 10 },
  penalty_arc: { startX: 1264, ballOffset: 320, followRate: 10 },
  long_range: { startX: 1200, ballOffset: 400, followRate: 8 },
  dramatic_shake: { startX: 1120, ballOffset: 400, followRate: 10 },
  full_pitch_pan: { startX: 0, ballOffset: 160, followRate: 6 },
};

export interface CameraFraming {
  /** Pixel-snapped position for a scripted cut, hold, or glide. */
  readonly cameraX?: number;
  readonly cameraFollowRate?: CameraFollowRate;
  readonly cameraZoom?: CameraZoom;
}

function clampCameraX(worldX: number): number {
  return Math.round(Math.max(MIN_CAMERA_X, Math.min(MAX_CAMERA_X, worldX)));
}

export interface CameraState {
  readonly x: number;
  readonly targetX: number;
  readonly zoom: CameraZoom;
  readonly followRate: CameraFollowRate;
  readonly trauma: number;
  readonly shakeOffsetX: number;
  readonly shakeOffsetY: number;
  readonly preset: CameraPreset;
  readonly reducedMotion: boolean;
  /** @internal Carries the fractional follow position between pixel-snapped frames. */
  readonly unroundedX?: number;
}

export function createCameraState(reducedMotion: boolean): CameraState {
  return {
    x: DEFAULT_CAMERA_X,
    targetX: DEFAULT_CAMERA_X,
    zoom: 1,
    followRate: PRESET_FRAMING.close_box.followRate,
    trauma: 0,
    shakeOffsetX: 0,
    shakeOffsetY: 0,
    preset: "close_box",
    reducedMotion,
  };
}

export function setCameraPreset(
  state: CameraState,
  preset: CameraPreset,
  focusWorldX?: number,
  framing: CameraFraming = {},
): CameraState {
  const { startX, ballOffset, followRate } = PRESET_FRAMING[preset];
  const fullPitchPan = preset === "full_pitch_pan";
  const trackingX = focusWorldX === undefined
    ? startX
    : clampCameraX(focusWorldX - ballOffset);
  const targetX = framing.cameraX === undefined
    ? (preset === "close_box" || preset === "penalty_arc" ? DEFAULT_CAMERA_X : trackingX)
    : clampCameraX(framing.cameraX);

  if (state.reducedMotion) {
    const reducedX = fullPitchPan
      ? (framing.cameraX === undefined
        ? (trackingX < MAX_CAMERA_X / 2 ? MIN_CAMERA_X : MAX_CAMERA_X)
        : targetX)
      : DEFAULT_CAMERA_X;
    return {
      ...state,
      preset,
      x: reducedX,
      targetX: reducedX,
      unroundedX: reducedX,
      zoom: 1,
      trauma: 0,
      shakeOffsetX: 0,
      shakeOffsetY: 0,
    };
  }

  let x = state.x;
  let unroundedX = state.unroundedX;
  if (framing.cameraX !== undefined || preset === "close_box") {
    x = unroundedX = targetX;
  } else if (state.preset !== preset) {
    x = unroundedX = startX;
  }
  return {
    ...state,
    preset,
    x,
    unroundedX,
    targetX,
    followRate: framing.cameraFollowRate ?? followRate,
    zoom: fullPitchPan && framing.cameraZoom === 2 ? 2 : 1,
  };
}

export function addCameraTrauma(state: CameraState, amount: number): CameraState {
  if (state.reducedMotion) {
    return { ...state, trauma: 0, shakeOffsetX: 0, shakeOffsetY: 0 };
  }

  return { ...state, trauma: Math.min(1, state.trauma + Math.max(0, amount)) };
}

export function stepCamera(
  state: CameraState,
  dtMs: number,
  elapsedSec: number,
  shakeStrength = 1,
): CameraState {
  if (state.reducedMotion) {
    return {
      ...state,
      x: state.targetX,
      unroundedX: state.targetX,
      zoom: 1,
      trauma: 0,
      shakeOffsetX: 0,
      shakeOffsetY: 0,
    };
  }

  const dtSec = Math.max(0, dtMs) / 1000;
  const previousX = state.unroundedX ?? state.x;
  const unroundedX = state.targetX + (previousX - state.targetX) * Math.exp(-state.followRate * dtSec);
  const trauma = Math.max(0, state.trauma - TRAUMA_DECAY_PER_SEC * dtSec);
  return {
    ...state,
    x: Math.round(unroundedX),
    unroundedX,
    trauma,
    ...sampleCameraShake(trauma, elapsedSec, shakeStrength),
  };
}

export function sampleCameraShake(
  trauma: number,
  elapsedSec: number,
  shakeStrength = 1,
): Pick<CameraState, "shakeOffsetX" | "shakeOffsetY"> {
  const shake = trauma * trauma * Math.min(1, Math.max(0, shakeStrength));
  const noisePhase = elapsedSec * 30;
  return {
    shakeOffsetX: Math.round(Math.sin(1.7 * noisePhase) * shake * MAX_SHAKE_X) || 0,
    shakeOffsetY: Math.round(Math.sin(2.3 * noisePhase) * shake * MAX_SHAKE_Y) || 0,
  };
}

export function computePlaneOffsetX(cameraX: number, parallax: number): number {
  return Math.round(cameraX * parallax);
}

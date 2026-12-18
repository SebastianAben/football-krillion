import { sampleCameraShake, TRAUMA_DECAY_PER_SEC } from "./cameraController";
import {
  CAMERA_HEIGHT_M,
  computeBackdropOffsetY,
  FOCAL_LENGTH_PX,
  HORIZON_Y,
  type BackdropOffsetY,
  type BackViewCamera,
} from "./pitchProjection";

export const DEFAULT_BACKVIEW_CAM_Z = 25.2;
export const STRIKER_CAM_GAP_M = 7.7;
export const REDUCED_MOTION_DOLLY_BALL_GAP_M = 8;

export function createBackViewCamera(
  reducedMotion = false,
  camZ = DEFAULT_BACKVIEW_CAM_Z,
  previousBackdropOffsetY?: BackdropOffsetY,
  camX = 0,
): BackViewCamera {
  return {
    camX,
    camY: CAMERA_HEIGHT_M,
    camZ,
    focalLength: FOCAL_LENGTH_PX,
    horizonY: HORIZON_Y,
    backdropOffsetY: computeBackdropOffsetY(camZ, previousBackdropOffsetY),
    zoom: 1,
    trauma: 0,
    shakeOffsetX: 0,
    shakeOffsetY: 0,
    reducedMotion,
  };
}

/** In reduced motion, progress 1 marks the first safe cut. */
export function sampleBackViewCameraZ(
  startZ: number,
  endZ: number,
  progress: number,
  reducedMotion: boolean,
  curvePow = 1,
): number {
  if (progress >= 1) return endZ;
  if (progress <= 0 || reducedMotion) return startZ;
  return startZ + (endZ - startZ) * progress ** curvePow;
}

export interface CameraTraumaImpulse {
  readonly atMs: number;
  readonly amount: number;
}

export interface CameraShakeCaps {
  readonly maxX: number;
  readonly maxY: number;
  readonly dirX?: number;
  readonly dirY?: number;
}

/** Sample with unscaled time so shake keeps decaying through animation holds. */
export function sampleBackViewCameraEffects(
  camera: BackViewCamera,
  elapsedMs: number,
  impulses: readonly CameraTraumaImpulse[],
  zoom: BackViewCamera["zoom"] = 1,
  caps?: CameraShakeCaps
): BackViewCamera {
  if (camera.reducedMotion) {
    return { ...camera, zoom: 1, trauma: 0, shakeOffsetX: 0, shakeOffsetY: 0 };
  }

  let trauma = 0;
  let previousMs = 0;
  for (const { atMs, amount } of impulses) {
    if (atMs > elapsedMs) break;
    trauma = Math.min(1, Math.max(0, trauma - (atMs - previousMs) * TRAUMA_DECAY_PER_SEC / 1000) + amount);
    previousMs = atMs;
  }
  trauma = Math.max(0, trauma - (elapsedMs - previousMs) * TRAUMA_DECAY_PER_SEC / 1000);
  const raw = sampleCameraShake(trauma, elapsedMs / 1000);

  if (!caps) {
    return { ...camera, trauma, zoom, ...raw };
  }

  let sx = raw.shakeOffsetX;
  let sy = raw.shakeOffsetY;
  if (
    trauma > 0 &&
    caps.dirX !== undefined &&
    caps.dirY !== undefined &&
    (caps.dirX !== 0 || caps.dirY !== 0)
  ) {
    const len = Math.hypot(caps.dirX, caps.dirY) || 1;
    const dx = caps.dirX / len;
    const dy = caps.dirY / len;
    const t = elapsedMs / 1000;
    const amp = trauma * trauma;
    const mainWave = Math.sin(30 * 1.7 * t);
    const perpWave = Math.sin(30 * 1.7 * 1.35 * t);
    sx = Math.round((dx * mainWave - dy * 0.35 * perpWave) * amp * caps.maxX);
    sy = Math.round((dy * mainWave + dx * 0.35 * perpWave) * amp * caps.maxY);
  }

  const clampedX = Math.max(-caps.maxX, Math.min(caps.maxX, sx));
  const clampedY = Math.max(-caps.maxY, Math.min(caps.maxY, sy));
  return {
    ...camera,
    trauma,
    zoom,
    shakeOffsetX: clampedX,
    shakeOffsetY: clampedY,
  };
}

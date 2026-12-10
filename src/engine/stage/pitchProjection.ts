export const GOAL_HALF_WIDTH_M = 3.66;
export const GOAL_HEIGHT_M = 2.44;
export const GOAL_DEPTH_M = 2.2;
export const SIX_YARD_Z_M = 5.5;
export const SIX_YARD_HALF_W_M = 9.16;
export const PENALTY_SPOT_Z_M = 11;
export const BOX_Z_M = 16.5;
export const BOX_HALF_W_M = 20.16;
export const PENALTY_ARC_R_M = 9.15;
export const HALFWAY_Z_M = 52.5;
export const CENTER_CIRCLE_R_M = 9.15;
export const MOW_STRIPE_Z_M = 5.5;
export const PITCH_HALF_WIDTH_M = 34;
export const HORIZON_Y = 176;
export const VIEWPORT_WIDTH = 640;
export const VIEWPORT_HEIGHT = 360;
export const FOCAL_LENGTH_PX = 400;
export const CAMERA_HEIGHT_M = 2.9;
export const NEAR_PLANE_M = 0.5;

export interface PitchPoint {
  readonly xM: number;
  readonly yM: number;
  readonly zM: number;
}

export type BackdropOffsetY = 0 | 1 | 2;

export interface BackViewCamera {
  readonly camX: number;
  readonly camY: number;
  readonly camZ: number;
  readonly focalLength: number;
  readonly horizonY: number;
  readonly backdropOffsetY: BackdropOffsetY;
  readonly zoom: 1 | 2;
  readonly trauma: number;
  readonly shakeOffsetX: number;
  readonly shakeOffsetY: number;
  readonly reducedMotion: boolean;
}

export interface ProjectedPitchPoint {
  readonly screenX: number;
  readonly screenY: number;
  /** Pixels per metre, used for geometry and frame selection. */
  readonly scale: number;
  readonly depthM: number;
  /** True for points on or beyond the near plane, including off-screen points. */
  readonly visible: boolean;
}

export function projectPitch(
  point: PitchPoint,
  cam: Pick<BackViewCamera, "camX" | "camY" | "camZ" | "focalLength" | "horizonY">,
): ProjectedPitchPoint {
  const depthM = cam.camZ - point.zM;
  if (depthM < NEAR_PLANE_M) {
    return { screenX: 0, screenY: 0, scale: 0, depthM, visible: false };
  }

  const scale = cam.focalLength / depthM;
  return {
    screenX: Math.round(VIEWPORT_WIDTH / 2 + (point.xM - cam.camX) * scale),
    screenY: Math.round(cam.horizonY + (cam.camY - point.yM) * scale),
    scale,
    depthM,
    visible: true,
  };
}

export const KEEPER_SIZE_BUCKETS = [14, 20, 30, 44, 68, 96] as const;
export type KeeperSizeBucket = (typeof KEEPER_SIZE_BUCKETS)[number];
export type BallSizePx = 5 | 7 | 9 | 12 | 16;

export function selectKeeperSizeBucket(scale: number, previous?: KeeperSizeBucket): KeeperSizeBucket {
  const heightPx = scale * 1.9;
  if (heightPx <= 0) return 14;

  let nearest: KeeperSizeBucket = 14;
  let error = Infinity;
  for (const bucket of KEEPER_SIZE_BUCKETS) {
    const candidateError = Math.abs(Math.log(heightPx / bucket));
    if (candidateError < error) {
      nearest = bucket;
      error = candidateError;
    }
  }
  if (previous !== undefined && Math.abs(Math.log(heightPx / previous)) - error < 0.08) {
    return previous;
  }
  return nearest;
}

const BALL_DIAMETER_M = 0.22 * 1.3;
const BALL_SIZE_THRESHOLDS = [[16, 8.26], [12, 11], [9, 14.4], [7, 19.3]] as const;

export function selectBallSizePx(scale: number, previous?: BallSizePx): BallSizePx {
  const projectedDiameter = scale * BALL_DIAMETER_M;
  const referenceDepthM = FOCAL_LENGTH_PX * BALL_DIAMETER_M / projectedDiameter;
  for (const [size, maxDepth] of BALL_SIZE_THRESHOLDS) {
    const margin = previous === undefined ? 0 : previous >= size ? 0.3 : -0.3;
    if (referenceDepthM < maxDepth + margin) return size;
  }
  return 5;
}

export function computeBackdropOffsetY(camZ: number, previous?: BackdropOffsetY): BackdropOffsetY {
  const nearThreshold = previous === undefined ? 15 : previous === 2 ? 15.5 : 14.5;
  const farThreshold = previous === undefined ? 30 : previous === 0 ? 29.5 : 30.5;
  return camZ < nearThreshold ? 2 : camZ < farThreshold ? 1 : 0;
}

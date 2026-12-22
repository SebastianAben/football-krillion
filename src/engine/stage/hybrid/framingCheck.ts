/**
 * Phone-safe framing primitives for the hybrid Back-View renderer: the production PAR and the
 * renderer-exact canvas box of a squad NPC. Pure. PB05c S1: moved verbatim from the lab
 * `hybridFraming.ts`; the clip-keyed `checkHybridFraming` stays in the lab until S3/S4.
 */
import { STAGE_PROTECTED_RECT } from "../fitStage";
import { GOAL_HALF_WIDTH_M, GOAL_HEIGHT_M, projectPitch, type PitchPoint } from "../pitchProjection";
import { HYBRID_BALL_RADIUS_M, hybridNpcBody } from "./npcBodyVolumes";
import {
  HYBRID_ACTOR_HEIGHT_M,
  hybridNpcRenderedHeightPx,
  selectHybridArtBucket,
  selectHybridBallSizePx,
  shouldCullHybridActor,
  type HybridArtBucket,
} from "./perspectiveLod";
import type { HybridCameraState, HybridFieldActorSample } from "./types";

const ground = (xM: number, zM: number) => ({ xM, yM: 0, zM });

/** Production Protected Action Rect (fitStage `STAGE_PROTECTED_RECT`): always visible on phones. */
export const HYBRID_PAR = STAGE_PROTECTED_RECT;

/** Canvas-space box of a squad NPC exactly as the renderer sizes it, plus its cull state. */
export interface HybridFieldActorBox {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
  readonly bucket: HybridArtBucket;
  readonly trueHeightPx: number;
  readonly depthM: number;
  /** Culled by the near-plane / bottom-edge / 144 px rule (not drawn). */
  readonly culled: boolean;
  /** Entirely outside the 640x360 canvas (drawn or not, nobody can see it). */
  readonly offCanvas: boolean;
}

export function hybridFieldActorBox(
  actor: Pick<HybridFieldActorSample, "xM" | "zM" | "pose" | "squash" | "liftPx">,
  camera: HybridCameraState,
  wideCamera: HybridCameraState,
): HybridFieldActorBox {
  const proj = projectPitch(ground(actor.xM, actor.zM), camera);
  const wideBucket = selectHybridArtBucket("npc", projectPitch(ground(actor.xM, actor.zM), wideCamera).scale);
  const bucket = selectHybridArtBucket("npc", proj.scale, wideBucket);
  const trueHeightPx = proj.scale * HYBRID_ACTOR_HEIGHT_M;
  const heightPx = hybridNpcRenderedHeightPx(actor.pose, proj.scale, actor.squash[1], wideBucket);
  const halfWidthPx = hybridNpcBody(actor.pose).halfWidthM * proj.scale;
  const bottom = proj.screenY - actor.liftPx;
  const box = { left: proj.screenX - halfWidthPx, right: proj.screenX + halfWidthPx, top: bottom - heightPx, bottom };
  return {
    ...box, bucket, trueHeightPx, depthM: proj.depthM,
    culled: !proj.visible || shouldCullHybridActor(proj.depthM, proj.screenY - trueHeightPx, trueHeightPx),
    offCanvas: box.right < 0 || box.left > 640 || box.top > 360 || box.bottom < 0,
  };
}

// ---------------------------------------------------------------------------------------------
// PB05c S3: pure validators for the constraint harness (C1 / C1b / C2 / C3 / C10).
// ---------------------------------------------------------------------------------------------

export interface ScreenBox {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

type CameraLike = Pick<HybridCameraState, "camX" | "camY" | "camZ" | "focalLength" | "horizonY">;

/** Goal frame incl. the 3 px post/bar stroke and outline, as the lab's PAR check boxes it. */
export function hybridGoalFrameBox(camera: CameraLike): ScreenBox {
  const lb = projectPitch(ground(-GOAL_HALF_WIDTH_M, 0), camera);
  const rb = projectPitch(ground(GOAL_HALF_WIDTH_M, 0), camera);
  const bar = projectPitch({ xM: 0, yM: GOAL_HEIGHT_M, zM: 0 }, camera);
  return { left: lb.screenX - 3, right: rb.screenX + 3, top: bar.screenY - 3, bottom: lb.screenY + 3 };
}

/** Inner goal mouth (between the posts, under the bar, above the line): the C2 reference area. */
export function hybridGoalMouthRect(camera: CameraLike): ScreenBox {
  const lb = projectPitch(ground(-GOAL_HALF_WIDTH_M, 0), camera);
  const rb = projectPitch(ground(GOAL_HALF_WIDTH_M, 0), camera);
  const bar = projectPitch({ xM: 0, yM: GOAL_HEIGHT_M, zM: 0 }, camera);
  return { left: lb.screenX, right: rb.screenX, top: bar.screenY, bottom: lb.screenY };
}

/** Ball sprite box at its hybrid size. */
export function hybridBallBox(ball: PitchPoint, camera: CameraLike, sizePx?: number): ScreenBox {
  const p = projectPitch(ball, camera);
  const r = (sizePx ?? selectHybridBallSizePx(p.scale)) / 2;
  return { left: p.screenX - r, right: p.screenX + r, top: p.screenY - r, bottom: p.screenY + r };
}

/** Pixels by which `box`, shifted by the frame offset (punch + shake), leaves `rect` (<= 0 inside). */
export function hybridRectOverflowPx(box: ScreenBox, shiftX = 0, shiftY = 0, rect: ScreenBox = HYBRID_PAR): number {
  return Math.max(
    rect.left - (box.left + shiftX),
    box.right + shiftX - rect.right,
    rect.top - (box.top + shiftY),
    box.bottom + shiftY - rect.bottom,
  );
}

/** Separating gap between two boxes (< 0 when they overlap). */
export function hybridBoxGap(a: ScreenBox, b: ScreenBox): number {
  return Math.max(b.left - a.right, a.left - b.right, b.top - a.bottom, a.top - b.bottom);
}

/**
 * Fraction of the goal mouth covered by the union of `boxes`, rasterised at 1 px (pixel centres).
 * Calibrated on the lab sampler: T4 squad-only gives the recorded 9.1 % at t0 and 18.2 % mean
 * from contact to the clip end (handoff §0m).
 */
export function hybridGoalMouthCoverage(mouth: ScreenBox, boxes: readonly ScreenBox[]): number {
  let hit = 0;
  let total = 0;
  for (let y = Math.ceil(mouth.top); y < mouth.bottom; y += 1) {
    for (let x = Math.ceil(mouth.left); x < mouth.right; x += 1) {
      total += 1;
      const cx = x + 0.5;
      const cy = y + 0.5;
      for (const b of boxes) {
        if (cx >= b.left && cx < b.right && cy >= b.top && cy < b.bottom) {
          hit += 1;
          break;
        }
      }
    }
  }
  return total === 0 ? 0 : hit / total;
}

/** Shock icon box above an actor box (the bang glyph has 4 opaque columns). */
export function hybridIconBox(actorBox: ScreenBox, icon: string, sizePx: number, swayPx = 0): ScreenBox {
  const cx = (actorBox.left + actorBox.right) / 2 + swayPx;
  const half = icon === "bang" ? 2 : sizePx / 2;
  const bottom = actorBox.top - 7;
  return { left: cx - half, right: cx + half, top: bottom - sizePx, bottom };
}

/**
 * Net-ring half-size (m) around the impact point for the C3 target sightline: ball radius + a
 * 0.35 m ring. SEED value (the lab's §0m corner check is not in the repo); tune with the owner.
 */
export const HYBRID_IMPACT_RING_HALF_M = 0.35;

/** C3 box: impact point +- (ball radius + net ring), projected. */
export function hybridImpactSightlineBox(point: PitchPoint, camera: CameraLike): ScreenBox {
  const p = projectPitch(point, camera);
  const half = (HYBRID_BALL_RADIUS_M + HYBRID_IMPACT_RING_HALF_M) * p.scale;
  return { left: p.screenX - half, right: p.screenX + half, top: p.screenY - half, bottom: p.screenY + half };
}

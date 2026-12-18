import atlas from "../../../../public/art/sprites/option-a/atlas-manifest.json";
import {
  BOX_HALF_W_M,
  BOX_Z_M,
  GOAL_HALF_WIDTH_M,
  GOAL_HEIGHT_M,
  projectPitch,
  selectBallSizePx,
} from "@/engine/stage/pitchProjection";
import { STAGE_PROTECTED_RECT } from "@/engine/stage/fitStage";
import { AB_TICK_MS, getClipBeats } from "./abClock";
import { HYBRID_THUNDER_GAP_EDGES_M, solveHybridClip } from "./abSolver";
import { computeHybridSquadBallClearances } from "./hybridSquad";
import { HYBRID_NPC_BALL_CLEARANCE_M, HYBRID_T4_LANE, hybridNpcBody } from "./hybridSquadLayout";
import type { AbClipId, AbSampleHybrid, AbSkinId, HybridCameraState } from "./abTypes";
import { clamp01, easeInOutCubic } from "./easing";
import { sampleHybrid } from "./hybridChoreography";

// Back-View lenses, chosen so the hero striker (1:1 art, ~110 px tall) is ALSO perspective-true
// at its plant point (1.85 m * f / depth ~= 110 px) and every actor follows one projection.
// Distance contrast comes from the lens, the way a broadcast "behind the taker" camera does it:
// - T3 Top-Bins Curler: 16 m behind the striker on a 37 deg lens. Compressed, close-ish read:
//   goal mouth ~159x53 px, wall ~70 px, keeper ~41 px.
// - T4 30-Yard Thunderbastard: only 8.5 m behind the striker on a 65 deg wide lens. The goal
//   collapses to ~84x28 px, the keeper to ~22 px, and the whole 18-yard box, D, spot and mowing
//   stripes stack up between the wall and the net, so the 35.4 m strike reads as long range.
//   Then a push-zoom chase dolly (6 m forward + f 506 -> 640) rushes the net (+46% goal).
// Both wide shots keep the goal, keeper, wall and striker inside the production PAR.
const wideCameras = {
  ab_curler_wall: { camX: 0, camY: 3.3, camZ: 43.75, focalLength: 952, horizonY: 147 },
  ab_thunder_linked: { camX: 0, camY: 3.05, camZ: 44.0, focalLength: 506, horizonY: 156 },
} as const;
/** T4 chase dolly end: push in 6 m, zoom 506 -> 640, drop & drift toward the top-right corner. */
const dollyEnd = { camX: 0.45, camY: 2.7, camZ: 38.0, focalLength: 640, horizonY: 160 } as const;
const ground = (xM: number, zM: number) => ({ xM, yM: 0, zM });

/** IFAB penalty area, shared with the projector so the painted box matches the world. */
export const HYBRID_PENALTY_BOX = { halfWidthM: BOX_HALF_W_M, depthM: BOX_Z_M } as const;

// ---------------------------------------------------------------------------------------------
// Perspective-true sprite scaling
// ---------------------------------------------------------------------------------------------

/** Every actor is drawn as a 1.85 m tall figure: upright screen height = 1.85 * proj.scale. */
export const HYBRID_ACTOR_HEIGHT_M = 1.85;
export type HybridArtBucket = 30 | 44 | 68 | 96;
type NpcArtBucket = 30 | 44 | 68 | 96;
export type HybridSpriteFamily = "keeper" | "npc";
/**
 * LOD art per family. Both families use atlas b30 (27 px upright, every frame present) so far
 * figures (T4 keeper ~22-32 px, box players ~24-32 px) are drawn near native size instead of a
 * 0.55-0.8x nearest-neighbour downscale of b44 that drops outline rows.
 * Atlas b20 is skipped: it lacks ready_1 / save_stretch_*. NPC faces start at b44.
 */
const HYBRID_ART_BUCKETS: Readonly<Record<HybridSpriteFamily, readonly HybridArtBucket[]>> = {
  keeper: [30, 44, 68, 96],
  npc: [30, 44, 68, 96],
};

/**
 * Measured opaque upright heights (px) per LOD bucket: keeper `ready_0` atlas bbox and the
 * NPC `def_ready` buffer. The bucket only picks which art to cache; the draw scale is
 * `1.85 * proj.scale / reference`, so the on-screen size is perspective-true for any bucket.
 */
export const HYBRID_UPRIGHT_REFERENCE_PX: {
  readonly keeper: Readonly<Record<HybridArtBucket, number>>;
  readonly npc: Readonly<Record<NpcArtBucket, number>>;
} = {
  keeper: { 30: 27, 44: 39, 68: 60, 96: 84 },
  npc: { 30: 27, 44: 39, 68: 60, 96: 84 },
};

function uprightReference(family: HybridSpriteFamily, bucket: HybridArtBucket): number {
  return family === "keeper"
    ? HYBRID_UPRIGHT_REFERENCE_PX.keeper[bucket]
    : HYBRID_UPRIGHT_REFERENCE_PX.npc[bucket as NpcArtBucket];
}

/**
 * Measured opaque heights of the NPC poses (cropped buffers built by npcSpriteFactory from the
 * shipped keeper sheet; verified against the real art by the "squad NPC art" test).
 */
export const NPC_POSE_HEIGHT_PX: Readonly<Record<string, Readonly<Record<NpcArtBucket, number>>>> = {
  def_ready: { 30: 27, 44: 39, 68: 60, 96: 84 },
  def_linked: { 30: 29, 44: 41, 68: 63, 96: 88 },
  def_recoil: { 30: 31, 44: 43, 68: 66, 96: 93 },
  def_hop_load: { 30: 24, 44: 35, 68: 53, 96: 74 },
  def_hop_air: { 30: 32, 44: 45, 68: 70, 96: 97 },
  def_look_back: { 30: 29, 44: 42, 68: 64, 96: 90 },
  def_hands_hips: { 30: 29, 44: 42, 68: 64, 96: 90 },
  def_close_run_0: { 30: 26, 44: 38, 68: 57, 96: 80 },
  def_close_run_1: { 30: 26, 44: 38, 68: 57, 96: 80 },
  def_block: { 30: 29, 44: 41, 68: 63, 96: 88 },
  mgr_hands_head_0: { 30: 29, 44: 41, 68: 65, 96: 89 },
  mgr_hands_head_1: { 30: 30, 44: 42, 68: 66, 96: 90 },
  // hop_load base slumped by the renderer's [4, -8] seated squash.
  def_sit_dazed: { 30: 16, 44: 27, 68: 45, 96: 66 },
  exc_lie: { 30: 12, 44: 16, 68: 25, 96: 33 },
  ref_duck: { 30: 24, 44: 35, 68: 53, 96: 74 },
};
/** Torso half-width (px) through the waist band, measured on def_ready / def_linked. */
const NPC_TORSO_HALF_WIDTH_PX: Readonly<Record<NpcArtBucket, number>> = { 30: 4, 44: 5, 68: 8, 96: 10 };

interface KeeperBucketMeta {
  readonly ax: number;
  readonly bboxes: Readonly<Record<string, readonly number[]>>;
}
const keeperBuckets = atlas.keeper.buckets as unknown as Readonly<Record<string, KeeperBucketMeta>>;

/** Keeper atlas bbox `[left, top, right, bottom]` (inclusive) with the renderer's ready_0 fallback. */
export function hybridKeeperBbox(frameId: string, bucket: HybridArtBucket): readonly [number, number, number, number] {
  const meta = keeperBuckets[String(bucket)]!;
  return (meta.bboxes[frameId] ?? meta.bboxes.ready_0) as unknown as readonly [number, number, number, number];
}

/**
 * Keeper ground anchor: the row just under ready_0's last opaque (boot) row, so the boots sit
 * exactly on proj.screenY like the cropped NPC buffers (the atlas `ay` sat the boots 3-7 px low).
 */
export function hybridKeeperAnchor(bucket: HybridArtBucket): { readonly ax: number; readonly ay: number } {
  return { ax: keeperBuckets[String(bucket)]!.ax, ay: hybridKeeperBbox("ready_0", bucket)[3] + 1 };
}

/** LOD art bucket for the true projected height: nearest (log) for NPCs, no-upscale for the keeper. */
export function selectHybridArtBucket(
  family: HybridSpriteFamily,
  scale: number,
  previous?: HybridArtBucket,
): HybridArtBucket {
  const target = Math.max(1e-3, HYBRID_ACTOR_HEIGHT_M * scale);
  const buckets = HYBRID_ART_BUCKETS[family];
  const error = (bucket: HybridArtBucket) => Math.abs(Math.log(target / uprightReference(family, bucket)));
  let nearest: HybridArtBucket = 68;
  if (family === "keeper") {
    // Keeper: never upscale its atlas art by more than 10 % (no chunky mixels) -> the smallest
    // bucket at least as tall as the target. Far T4 keeper ~22 px -> b30 x0.80; dolly-end
    // impact keeper ~32 px -> b44 x0.82, which also carries the stamped face (b30 has none).
    nearest = buckets.find((bucket) => uprightReference(family, bucket) * 1.1 >= target) ?? buckets.at(-1)!;
  } else {
    for (const bucket of buckets) if (error(bucket) < error(nearest)) nearest = bucket;
  }
  if (previous !== undefined && buckets.includes(previous) && error(previous) - error(nearest) < 0.08) return previous;
  return nearest;
}

/** Uniform draw scale applied to sprite width, height and foot pivot. */
export function hybridDrawScale(family: HybridSpriteFamily, bucket: HybridArtBucket, scale: number): number {
  return (HYBRID_ACTOR_HEIGHT_M * scale) / uprightReference(family, bucket);
}

export interface HybridDrawRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Destination rect for a sprite scaled about its foot pivot; each edge is rounded exactly once. */
export function hybridSpriteRect(
  footX: number,
  footY: number,
  anchorX: number,
  anchorY: number,
  width: number,
  height: number,
  drawScale: number,
): HybridDrawRect {
  const left = Math.round(footX - anchorX * drawScale);
  const top = Math.round(footY - anchorY * drawScale);
  const right = Math.round(footX + (width - anchorX) * drawScale);
  const bottom = Math.round(footY + (height - anchorY) * drawScale);
  return { x: left, y: top, w: Math.max(1, right - left), h: Math.max(1, bottom - top) };
}

/** Rendered opaque height (px) of an NPC pose, including its integer squash. */
export function hybridNpcRenderedHeightPx(pose: string, scale: number, squashH = 0, previous?: HybridArtBucket): number {
  const bucket = selectHybridArtBucket("npc", scale, previous) as NpcArtBucket;
  const native = (NPC_POSE_HEIGHT_PX[pose] ?? NPC_POSE_HEIGHT_PX.def_ready!)[bucket] + squashH;
  return Math.round(native * hybridDrawScale("npc", bucket, scale));
}

/** Rendered torso half-width (px) of an NPC at this scale. */
export function hybridNpcHalfWidthPx(scale: number, previous?: HybridArtBucket): number {
  const bucket = selectHybridArtBucket("npc", scale, previous) as NpcArtBucket;
  return NPC_TORSO_HALF_WIDTH_PX[bucket] * hybridDrawScale("npc", bucket, scale);
}

/** Rendered keeper bbox relative to the foot point, including its integer squash. */
export function hybridKeeperRenderedBox(frameId: string, scale: number, squash: readonly [number, number] = [0, 0]) {
  const bucket = selectHybridArtBucket("keeper", scale);
  const s = hybridDrawScale("keeper", bucket, scale);
  const [left, top, right, bottom] = hybridKeeperBbox(frameId, bucket);
  const { ax, ay } = hybridKeeperAnchor(bucket);
  return {
    bucket,
    drawScale: s,
    heightPx: Math.round((bottom - top + 1 + squash[1]) * s),
    leftPx: (left - ax - Math.ceil(squash[0] / 2)) * s,
    rightPx: (right + 1 - ax + Math.floor(squash[0] / 2)) * s,
    bottomPx: (bottom + 1 - ay) * s,
  };
}

/** Striker art is drawn 1:1 (idle_0 = 116 px, within 2-6 % of the true 110-114 px). */
export function hybridStrikerRenderedHeightPx(sample: Pick<AbSampleHybrid, "strikerCellId" | "strikerSquash">, skin: AbSkinId): number {
  const art = skin === "bear_10" ? atlas.bear : atlas.striker;
  const frames = art.frames as Readonly<Record<string, { readonly bbox: readonly number[] }>>;
  const id = sample.strikerCellId === "celeb_front_airplane" ? "swagger_1" :
    sample.strikerCellId === "celeb_front_knee_slide" ? "swagger_0" : sample.strikerCellId;
  const [, top, , bottom] = (frames[id] ?? frames.idle_0!).bbox as readonly number[];
  return bottom! - top! + 1 + sample.strikerSquash[1];
}

export const HYBRID_REACTION_DELAY_MS = 350;
export const HYBRID_WORLD_LAYOUT = {
  ab_curler_wall: {
    // Free kick cleanly outside the 18-yard box: wall feet (18.5 m) and prone Excluder (18.1 m)
    // sit 1.6-2.0 m beyond the 16.5 m line; ball (27.65 m) is the IFAB 9.15 m from the wall.
    strikerStart: ground(-0.6, 28.2),
    strikerPlant: ground(-0.25, 27.75),
    // Perspective-true (~76 px) wall sits 0.5 m right to keep >= 8 px between slot 0 and keeper.
    wallXs: [-0.15, 0.45, 1.05, 1.65],
    wallZ: 18.5,
    passZ: 18.5,
    keeper: ground(-2.05, 0.8),
    excluder: ground(-0.45, 18.1),
    excluderEndX: 1.5,
    manager: ground(0, 0),
  },
  ab_thunder_linked: {
    // Long-range 35-yard open-play screamer: 7.75 m farther than Curler. No wall: the squad
    // (hybridSquadLayout) spreads over the whole half, and the rocket threads the lane between the
    // two centre-backs holding a high line, at the near-miss centre-back's depth (passZ).
    strikerStart: ground(-0.7, 35.95),
    strikerPlant: ground(-0.25, 35.5),
    passZ: HYBRID_T4_LANE.zM,
    keeper: ground(0.45, 0.8),
    excluder: ground(0, 0),
    manager: ground(3.0, 27.5),
  },
} as const;

export function evaluateHybridCamera(clip: AbClipId, localMs: number, reducedMotion: boolean): HybridCameraState {
  const wide = wideCameras[clip];
  const beats = getClipBeats(clip, reducedMotion);
  const f = beats.leadB + beats.contactHitstopB;
  const reaction = f + beats.flightB + HYBRID_REACTION_DELAY_MS;
  // Reduced motion holds the wide shot for the whole clip: no dolly and no hard cut.
  if (clip === "ab_curler_wall" || reducedMotion || localMs < f || localMs >= reaction) {
    return { ...wide, presetLabel: "wide", dollyU: 0 };
  }
  const dollyU = clamp01((localMs - f) / beats.flightB);
  const eased = easeInOutCubic(dollyU);
  const mix = (from: number, to: number) => from + (to - from) * eased;
  return {
    camX: mix(wide.camX, dollyEnd.camX),
    camY: mix(wide.camY, dollyEnd.camY),
    camZ: mix(wide.camZ, dollyEnd.camZ),
    focalLength: mix(wide.focalLength, dollyEnd.focalLength),
    horizonY: Math.round(mix(wide.horizonY, dollyEnd.horizonY)),
    presetLabel: "dolly",
    dollyU,
  };
}

/** Wide-camera screen position of the striker plant: anchor for screen-space celebrations. */
export function hybridStrikerPlantScreen(clip: AbClipId): { readonly x: number; readonly y: number } {
  const p = projectPitch(HYBRID_WORLD_LAYOUT[clip].strikerPlant, wideCameras[clip]);
  return { x: p.screenX, y: p.screenY };
}

/**
 * Ball sprite size. Both lenses put the boot at the same ~59 px/m, so a fixed 0.81 gain maps the
 * shared thresholds onto a 12 px ball at the boot in both clips; from there the size follows the
 * projection: T3 12 -> 9 (wall) -> 5 (goal), T4 12 -> 7 (wall) -> 5 (goal) on its wide lens.
 */
export const HYBRID_BALL_SCALE_GAIN = 0.81;
export function selectHybridBallSizePx(scale: number) {
  return selectBallSizePx(scale * HYBRID_BALL_SCALE_GAIN);
}

export function shouldCullHybridActor(depthM: number, headTopY: number, trueHeightPx: number): boolean {
  return headTopY >= 356 || depthM < 0.5 || trueHeightPx > 144;
}

/** Drawn height of the 1:1 striker art. Used for culling: it is never resampled, so it never exceeds 144 px. */
export const HYBRID_STRIKER_DRAWN_HEIGHT_PX = 116;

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
  actor: Pick<AbSampleHybrid["fieldActors"][number], "xM" | "zM" | "pose" | "squash" | "liftPx">,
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

/**
 * Painter's-order key shared by every depth-sorted draw (ball, keeper, striker, wall, squad,
 * goal frame): world z in cm, so nearer (larger z, closer to the camera) draws later. The ball
 * gets +10 (0.1 m) so it never vanishes behind a figure standing on exactly its depth.
 */
export function hybridDepthKey(zM: number, kind: "actor" | "ball" | "icon" = "actor"): number {
  return Math.round(zM * 100) + (kind === "ball" ? 10 : kind === "icon" ? 15 : 0);
}

/** Production Protected Action Rect (fitStage `STAGE_PROTECTED_RECT`): always visible on phones. */
export const HYBRID_PAR = STAGE_PROTECTED_RECT;

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

function actorBox(x: number, y: number, halfWidth: number, height: number): Box {
  return { left: x - halfWidth, right: x + halfWidth, top: y - height, bottom: y };
}

function gap(a: Box, b: Box): number {
  return Math.max(b.left - a.right, a.left - b.right, b.top - a.bottom, a.top - b.bottom);
}

export function checkHybridFraming(clip: AbClipId, skin: AbSkinId, reducedMotion: boolean) {
  const curler = clip === "ab_curler_wall";
  const layout = HYBRID_WORLD_LAYOUT[clip];
  const beats = getClipBeats(clip, reducedMotion);
  const f = beats.leadB + beats.contactHitstopB;
  const reaction = f + beats.flightB + HYBRID_REACTION_DELAY_MS;
  const solver = solveHybridClip(clip, reducedMotion);
  let minGap = Infinity;
  let keeperWallGap = Infinity;
  let keeperWallGapAt = "";
  let gagGap = Infinity;
  let parOverflowX = 0;
  let parOverflowY = 0;

  const par = HYBRID_PAR;
  let worstParBox = "";
  let checkTimeMs = 0;
  // The renderer translates the whole frame by the rounded camera punch + shake; so does the check.
  let shiftX = 0;
  let shiftY = 0;
  const frameShift = (sample: AbSampleHybrid) => [
    Math.round(sample.cameraPunchPx[0] + sample.cameraShakePx[0]),
    Math.round(sample.cameraPunchPx[1] + sample.cameraShakePx[1]),
  ] as const;
  function include(box: Box, label = "actor") {
    const x = Math.max(par.left - box.left - shiftX, box.right + shiftX - par.right);
    const y = Math.max(par.top - box.top - shiftY, box.bottom + shiftY - par.bottom);
    if (Math.max(x, y) > Math.max(parOverflowX, parOverflowY, 0)) worstParBox = `${label}@${checkTimeMs}ms`;
    parOverflowX = Math.max(parOverflowX, x);
    parOverflowY = Math.max(parOverflowY, y);
  }
  /** Goal frame (3 px stroke + 1 px outline) and ball, against the production PAR. */
  function goalAndBallBoxes(sample: AbSampleHybrid): Box[] {
    const { camera } = sample;
    const lb = projectPitch(ground(-GOAL_HALF_WIDTH_M, 0), camera);
    const rb = projectPitch(ground(GOAL_HALF_WIDTH_M, 0), camera);
    const bar = projectPitch({ xM: 0, yM: GOAL_HEIGHT_M, zM: 0 }, camera);
    const ball = projectPitch(sample.ballPos, camera);
    const r = selectHybridBallSizePx(ball.scale) / 2;
    return [
      { left: lb.screenX - 3, right: rb.screenX + 3, top: bar.screenY - 3, bottom: lb.screenY + 3 },
      { left: ball.screenX - r, right: ball.screenX + r, top: ball.screenY - r, bottom: ball.screenY + r },
    ];
  }

  const wideCamera = evaluateHybridCamera(clip, 0, reducedMotion);
  const project0 = (xM: number, zM: number) => projectPitch(ground(xM, zM), wideCamera);
  const checkAt = (t: number) => {
    const sample = sampleHybrid(t, clip, skin, reducedMotion);
    const { camera } = sample;
    const project = (xM: number, zM: number) => projectPitch(ground(xM, zM), camera);
    const planted = projectPitch(sample.strikerWorld, camera);
    const { x, y } = sample.strikerScreenOverride ?? { x: planted.screenX, y: planted.screenY };
    const feet = y - sample.strikerLiftPx;
    const headHalfWidth = skin === "bear_10" ? 14 : 10;
    // §1 uses occupied figure bounds, with a separate head band for sightlines.
    const art = skin === "bear_10" ? atlas.bear : atlas.striker;
    const baseFrame = sample.strikerCellId === "celeb_front_airplane" ? "swagger_1" :
      sample.strikerCellId === "celeb_front_knee_slide" ? "swagger_0" : sample.strikerCellId;
    const [left, top, right, bottom] = art.frames[baseFrame].bbox as [number, number, number, number];
    const [dw, dh] = sample.strikerSquash;
    const center = x + sample.strikerLeanPx;
    const armExtension = sample.strikerCellId === "celeb_front_airplane" ? 14 : 0;
    // Real opaque bbox around the ay=150 foot anchor (boots/smears reach a few px below it).
    const body = {
      left: center + (sample.strikerMirror ? art.ax - right : left - art.ax) - Math.ceil(dw / 2) - armExtension,
      right: center + (sample.strikerMirror ? art.ax - left : right - art.ax) + Math.floor(dw / 2) + armExtension,
      top: feet + top - art.ay - dh,
      bottom: feet + Math.max(0, bottom - art.ay),
    };
    const head = { left: center - headHalfWidth, right: center + headHalfWidth, top: body.top, bottom: body.top + 18 };
    checkTimeMs = t;
    [shiftX, shiftY] = frameShift(sample);
    include(body, `striker:${sample.strikerCellId}`);
    const [goalBox, ballBox] = goalAndBallBoxes(sample);
    include(goalBox!, "goal");
    include(ballBox!, "ball");
    // Wall / keeper boxes use the perspective-true scaled sprite bounds the renderer draws.
    const wall = sample.wallActors.map((actor) => {
      const pos = project(actor.xM, actor.zM);
      const wideBucket = selectHybridArtBucket("npc", project0(actor.xM, actor.zM).scale);
      return actorBox(pos.screenX + actor.swayPx, pos.screenY - actor.liftPx,
        hybridNpcHalfWidthPx(pos.scale, wideBucket) * (actor.pose === "def_sit_dazed" ? 0.8 : 1),
        hybridNpcRenderedHeightPx(actor.pose, pos.scale, actor.squash[1], wideBucket));
    });
    const keeper = projectPitch(sample.keeperWorld, camera);
    const keeperGround = projectPitch({ ...sample.keeperWorld, yM: 0 }, camera);
    const kp = hybridKeeperRenderedBox(sample.keeperFrameId, keeperGround.scale, sample.keeperSquash);
    const keeperBox = {
      left: keeper.screenX + kp.leftPx, right: keeper.screenX + kp.rightPx,
      top: keeper.screenY + kp.bottomPx - kp.heightPx, bottom: keeper.screenY + kp.bottomPx,
    };
    const neighbors = [...wall, keeperBox];
    if (curler) {
      const excluder = project(sample.excluder.xM, sample.excluder.zM);
      const end = project(HYBRID_WORLD_LAYOUT.ab_curler_wall.excluderEndX, sample.excluder.zM);
      // The prone body is intentionally under the wall. The exposed head is the gag.
      // Head band dimensions were measured on b68 art (60 px upright); scale them with perspective.
      const exS = HYBRID_ACTOR_HEIGHT_M * excluder.scale / HYBRID_UPRIGHT_REFERENCE_PX.npc[68];
      const exposedHead = actorBox(excluder.screenX, excluder.screenY, 4 * exS,
        (sample.excluder.gagBucketBump ? 10 : 6) * exS);
      include({ ...exposedHead, right: end.screenX });
      neighbors.push(exposedHead);
      for (const slot of wall) {
        const slotGap = gap(keeperBox, slot);
        if (slotGap < keeperWallGap) keeperWallGapAt = `${sample.keeperFrameId}@${t}ms`;
        keeperWallGap = Math.min(keeperWallGap, slotGap);
        gagGap = Math.min(gagGap, gap(exposedHead, slot));
      }
    } else {
      const manager = project(layout.manager.xM, layout.manager.zM);
      neighbors.push(actorBox(manager.screenX, manager.screenY,
        hybridNpcHalfWidthPx(manager.scale) * (sample.manager.gagBucketBump ? 1.5 : 1),
        hybridNpcRenderedHeightPx(sample.manager.pose, manager.scale)));
    }
    for (const box of neighbors) {
      include(box);
      minGap = Math.min(minGap, gap(head, box));
    }
    sample.wallActors.forEach((actor, index) => {
      if (!actor.icon) return;
      const box = wall[index]!;
      // The exclamation has 4 opaque columns; its texture includes padding.
      const icon = actorBox((box.left + box.right) / 2, box.top - 7,
        actor.icon === "bang" ? 2 : actor.iconSizePx / 2, actor.iconSizePx);
      include(icon, "icon");
      wall.forEach((neighbor, neighborIndex) => {
        if (index === neighborIndex || sample.wallActors[neighborIndex]?.icon) return;
        const center = (neighbor.left + neighbor.right) / 2;
        const neighborHead = { left: center - 4, right: center + 4, top: neighbor.top, bottom: neighbor.top + 6 };
        gagGap = Math.min(gagGap, gap(icon, neighborHead));
        if (actor.icon === "bang") {
          const centerX = (box.left + box.right) / 2;
          const gagHead = { left: centerX - 4, right: centerX + 4, top: box.top, bottom: box.top + 6 };
          gagGap = Math.min(gagGap, gap(gagHead, neighborHead));
        }
      });
    });
  };

  // Include exact cuts and the last frame, even when they fall between render ticks.
  checkAt(0);
  checkAt(beats.leadB);
  if (!curler) checkAt(reaction);
  for (let tick = Math.ceil(beats.leadB / AB_TICK_MS); tick * AB_TICK_MS < beats.durationMs; tick += 1) {
    const t = tick * AB_TICK_MS;
    if (curler || t < f || t >= reaction) checkAt(t);
  }
  checkAt(beats.durationMs);

  const wide = evaluateHybridCamera(clip, 0, reducedMotion);
  const [leftEdge, rightEdge] = HYBRID_THUNDER_GAP_EDGES_M;
  // T4: screen width of the centre-back shot lane on the wide shot (no wall in open play).
  const left = projectPitch(ground(leftEdge, layout.passZ), wide).screenX;
  const right = projectPitch(ground(rightEdge, layout.passZ), wide).screenX;
  const gapClearPx = curler ? Infinity : right - left;
  const ballPx = selectHybridBallSizePx(projectPitch(solver.ballAtWall, wide).scale);
  // Throughout the moving shot, check the ball, keeper anchor and goal geometry.
  let dollyOverflowPx = 0;
  let dollyIconsOverlap = false;
  if (!curler && !reducedMotion) {
    for (let tick = Math.ceil(f / AB_TICK_MS); tick * AB_TICK_MS < reaction; tick += 1) {
      const sample = sampleHybrid(tick * AB_TICK_MS, clip, skin, false);
      const keeper = projectPitch(sample.keeperWorld, sample.camera);
      const [dx, dy] = frameShift(sample);
      for (const box of [...goalAndBallBoxes(sample),
        { left: keeper.screenX, right: keeper.screenX, top: keeper.screenY, bottom: keeper.screenY }]) {
        dollyOverflowPx = Math.max(dollyOverflowPx,
          par.left - box.left - dx, box.right + dx - par.right, par.top - box.top - dy, box.bottom + dy - par.bottom);
      }
      const icons: Box[] = [];
      for (const actor of [...sample.wallActors, ...sample.fieldActors]) {
        if (actor.icon !== "bang") continue;
        const position = projectPitch(ground(actor.xM, actor.zM), sample.camera);
        const wideBucket = selectHybridArtBucket("npc", project0(actor.xM, actor.zM).scale);
        const headTop = position.screenY - hybridNpcRenderedHeightPx(actor.pose, position.scale, actor.squash[1], wideBucket);
        if (shouldCullHybridActor(position.depthM, headTop, position.scale * HYBRID_ACTOR_HEIGHT_M)) continue;
        const sway = "swayPx" in actor ? actor.swayPx : 0;
        const icon = actorBox(position.screenX + sway, headTop - actor.liftPx - 7, 2, actor.iconSizePx);
        dollyIconsOverlap ||= icons.some((other) => gap(icon, other) < 0);
        icons.push(icon);
      }
    }
  }
  // Every squad NPC clears the ball by >= 0.10 m (3D) when the ball passes its depth.
  const squadMinClearanceM = Math.min(...computeHybridSquadBallClearances(clip, reducedMotion).map((c) => c.clearanceM));
  return {
    minGap, keeperWallGap, gagGap, gapClearPx, ballPx, parOverflowX, parOverflowY, worstParBox, keeperWallGapAt, dollyOverflowPx, dollyIconsOverlap,
    squadMinClearanceM,
    passed: (curler ? keeperWallGap >= 8 : true) && gapClearPx >= ballPx + 6 &&
      parOverflowX === 0 && parOverflowY === 0 && dollyOverflowPx === 0 && !dollyIconsOverlap && solver.clearancePassed &&
      squadMinClearanceM >= HYBRID_NPC_BALL_CLEARANCE_M,
  };
}

const parOverflowCache = new Map<string, number>();

/** Worst production-PAR overflow (px) over the whole clip, cached for the lab readout. */
export function hybridParOverflowPx(clip: AbClipId, skin: AbSkinId, reducedMotion: boolean): number {
  const key = `${clip}:${skin}:${reducedMotion}`;
  const cached = parOverflowCache.get(key);
  if (cached !== undefined) return cached;
  const framing = checkHybridFraming(clip, skin, reducedMotion);
  const overflow = Math.max(0, Math.ceil(Math.max(framing.parOverflowX, framing.parOverflowY, framing.dollyOverflowPx)));
  parOverflowCache.set(key, overflow);
  return overflow;
}

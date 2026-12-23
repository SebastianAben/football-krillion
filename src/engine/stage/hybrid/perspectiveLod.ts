/**
 * Perspective-true LOD for hybrid Back-View sprites: measured upright heights per art bucket,
 * bucket selection, uniform draw scale, once-rounded sprite rects, the cull rule and the ball
 * size gain. Pure. PB05c S1: moved verbatim from the lab `hybridFraming.ts`; the keeper atlas
 * bbox / anchor helpers stay in the lab until the atlas manifest reaches production through a
 * typed module (spec §1.2 import trap).
 */
import { selectBallSizePx, type KeeperSizeBucket } from "../pitchProjection";

/** Every actor is drawn as a 1.85 m tall figure: upright screen height = 1.85 * proj.scale. */
export const HYBRID_ACTOR_HEIGHT_M = 1.85;
export type HybridArtBucket = KeeperSizeBucket;
export type HybridSpriteFamily = "keeper" | "npc";
// Lab keeper callers require the full atlas. Production uses resolveHybridKeeperLod below.
const HYBRID_ART_BUCKETS: Readonly<Record<HybridSpriteFamily, readonly HybridArtBucket[]>> = {
  keeper: [30, 44, 68, 96],
  npc: [14, 20, 30, 44, 68, 96],
};

/**
 * Measured opaque upright heights (px) per LOD bucket: keeper `ready_0` atlas bbox and the
 * NPC `def_ready` buffer. The bucket only picks which art to cache; the draw scale is
 * `1.85 * proj.scale / reference`, so the on-screen size is perspective-true for any bucket.
 */
const LAB_UPRIGHT_PX = { 30: 27, 44: 39, 68: 60, 96: 84 } as const;
export const HYBRID_UPRIGHT_REFERENCE_PX = { keeper: LAB_UPRIGHT_PX, npc: LAB_UPRIGHT_PX } as const;
const UPRIGHT_PX = { 14: 14, 20: 19, ...LAB_UPRIGHT_PX } as const;

function uprightReference(family: HybridSpriteFamily, bucket: HybridArtBucket): number {
  return bucket === 14 || bucket === 20 ? UPRIGHT_PX[bucket] : HYBRID_UPRIGHT_REFERENCE_PX[family][bucket];
}

/**
 * Measured opaque heights of the NPC poses (cropped buffers built by npcSpriteFactory from the
 * shipped keeper sheet; verified against the real art by the "squad NPC art" test).
 */
export const NPC_POSE_HEIGHT_PX: Readonly<Record<string, Readonly<Record<HybridArtBucket, number>>>> = {
  def_ready: UPRIGHT_PX,
  def_linked: { 14: 14, 20: 19, 30: 29, 44: 41, 68: 63, 96: 88 },
  def_recoil: { 14: 15, 20: 21, 30: 31, 44: 43, 68: 66, 96: 93 },
  def_hop_load: { 14: 12, 20: 16, 30: 24, 44: 35, 68: 53, 96: 74 },
  def_hop_air: { 14: 16, 20: 22, 30: 32, 44: 45, 68: 70, 96: 97 },
  def_look_back: { 14: 15, 20: 20, 30: 29, 44: 42, 68: 64, 96: 90 },
  def_hands_hips: { 14: 15, 20: 20, 30: 29, 44: 42, 68: 64, 96: 90 },
  def_close_run_0: { 14: 13, 20: 18, 30: 26, 44: 38, 68: 57, 96: 80 },
  def_close_run_1: { 14: 13, 20: 18, 30: 26, 44: 38, 68: 57, 96: 80 },
  def_block: { 14: 14, 20: 19, 30: 29, 44: 41, 68: 63, 96: 88 },
  mgr_hands_head_0: { 14: 15, 20: 20, 30: 29, 44: 41, 68: 65, 96: 89 },
  mgr_hands_head_1: { 14: 16, 20: 21, 30: 30, 44: 42, 68: 66, 96: 90 },
  // hop_load base slumped by the renderer's [4, -8] seated squash.
  def_sit_dazed: { 14: 8, 20: 8, 30: 16, 44: 27, 68: 45, 96: 66 },
  // PB05c S8 (#3): the sliding defender (= exc_look / exc_lie base frames, in kit).
  def_sprawl: { 14: 7, 20: 9, 30: 12, 44: 16, 68: 25, 96: 33 },
  def_slide: { 14: 8, 20: 10, 30: 15, 44: 19, 68: 29, 96: 40 },
  def_tackle: { 14: 8, 20: 10, 30: 15, 44: 19, 68: 29, 96: 40 },
  def_tackle_beaten: { 14: 7, 20: 9, 30: 12, 44: 16, 68: 25, 96: 33 },
  exc_lie: { 14: 7, 20: 9, 30: 12, 44: 16, 68: 25, 96: 33 },
  // PB05c S3: the Excluder's reaction poses (t3_free_kick_wall gimmick on the hybrid path).
  exc_look: { 14: 8, 20: 10, 30: 15, 44: 19, 68: 29, 96: 40 },
  exc_facepalm: { 14: 7, 20: 9, 30: 12, 44: 16, 68: 25, 96: 33 },
  ref_watch_0: { 14: 15, 20: 20, 30: 29, 44: 42, 68: 64, 96: 90 },
  ref_watch_1: { 14: 15, 20: 20, 30: 29, 44: 42, 68: 63, 96: 88 },
  ref_blast_0: { 14: 14, 20: 19, 30: 29, 44: 41, 68: 63, 96: 88 },
  ref_blast_1: { 14: 14, 20: 19, 30: 29, 44: 41, 68: 63, 96: 88 },
  ref_card_lost_0: { 14: 15, 20: 20, 30: 29, 44: 42, 68: 64, 96: 90 },
  ref_card_lost_1: { 14: 15, 20: 20, 30: 29, 44: 41, 68: 65, 96: 91 },
  ref_duck: { 14: 12, 20: 16, 30: 24, 44: 35, 68: 53, 96: 74 },
  // Owner 2026-12-20 (#9 pass-in): npc-pass.png chip poses.
  def_pass_plant: { 14: 14, 20: 19, 30: 28, 44: 40, 68: 61, 96: 86 },
  def_pass_swing: { 14: 14, 20: 19, 30: 28, 44: 40, 68: 62, 96: 86 },
  def_pass_contact: { 14: 15, 20: 20, 30: 30, 44: 43, 68: 66, 96: 93 },
  def_pass_follow: { 14: 15, 20: 20, 30: 30, 44: 43, 68: 66, 96: 92 },
  // PB05c S8 (#2 first shooter): npc-shoot.png rear shot poses (= NPC_REAR_VIEW_HEIGHT_PX rows).
  def_shoot_plant: { 14: 14, 20: 19, 30: 29, 44: 41, 68: 63, 96: 89 },
  def_shoot_swing: { 14: 14, 20: 19, 30: 28, 44: 41, 68: 63, 96: 89 },
  def_shoot_contact: { 14: 14, 20: 19, 30: 29, 44: 41, 68: 63, 96: 89 },
  def_shoot_follow: { 14: 14, 20: 19, 30: 28, 44: 40, 68: 62, 96: 87 },
};
/** Torso half-width (px) through the waist band, measured on def_ready / def_linked. */
const NPC_TORSO_HALF_WIDTH_PX: Readonly<Record<HybridArtBucket, number>> = { 14: 2, 20: 3, 30: 4, 44: 5, 68: 8, 96: 10 };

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

/** PB05c C5 NPC draw-scale window (owner decision D5: 0.80-1.25x nearest resampling). */
export const HYBRID_NPC_DRAW_SCALE_WINDOW = { min: 0.8, max: 1.25 } as const;

/**
 * Production NPC bucket rule (PB05c C5): `selectHybridArtBucket` hysteresis, but a held bucket is
 * dropped as soon as it would draw outside `HYBRID_NPC_DRAW_SCALE_WINDOW`. The lab rule alone can
 * hold b44 up to x1.29 (the 0.08 log hysteresis around the b44/b68 midpoint at x1.24), which C5
 * forbids. The lab keeps `selectHybridArtBucket` unchanged (it must render identically).
 */
export function selectHybridNpcBucket(scale: number, previous?: HybridArtBucket): HybridArtBucket {
  const held = selectHybridArtBucket("npc", scale, previous);
  const drawScale = hybridDrawScale("npc", held, scale);
  if (drawScale >= HYBRID_NPC_DRAW_SCALE_WINDOW.min && drawScale <= HYBRID_NPC_DRAW_SCALE_WINDOW.max) return held;
  return selectHybridArtBucket("npc", scale);
}

/** C5: a bucket swap is held at least this long (the "300 ms" arm of the hysteresis rule). */
export const HYBRID_LOD_MIN_HOLD_MS = 300;

export interface HybridNpcLodState {
  readonly bucket: HybridArtBucket;
  readonly previous: HybridArtBucket | null;
  readonly changedAtMs: number;
  /** This step swapped the bucket. */
  readonly swapped: boolean;
  /** The swap was forced by the draw-scale window (or a hard cut), not by the hysteresis. */
  readonly forced: boolean;
}

/**
 * One tick of the production NPC LOD state (PB05c C5). A held bucket that still draws inside the
 * window is kept for `HYBRID_LOD_MIN_HOLD_MS` after a swap and through hit-stops (`frozen`);
 * otherwise `selectHybridNpcBucket` decides. A hard camera cut (`cut`) re-selects freely.
 */
export function stepHybridNpcLod(
  state: HybridNpcLodState | null,
  scale: number,
  nowMs: number,
  options: { readonly initial: HybridArtBucket; readonly frozen?: boolean; readonly cut?: boolean },
): HybridNpcLodState {
  if (!state) {
    return { bucket: selectHybridNpcBucket(scale, options.initial), previous: null, changedAtMs: nowMs, swapped: false, forced: false };
  }
  const heldScale = hybridDrawScale("npc", state.bucket, scale);
  const heldInWindow = heldScale >= HYBRID_NPC_DRAW_SCALE_WINDOW.min && heldScale <= HYBRID_NPC_DRAW_SCALE_WINDOW.max;
  const holding = !options.cut && heldInWindow && (options.frozen === true || nowMs - state.changedAtMs < HYBRID_LOD_MIN_HOLD_MS);
  const next = holding ? state.bucket : selectHybridNpcBucket(scale, state.bucket);
  if (next === state.bucket) return { ...state, swapped: false, forced: false };
  return { bucket: next, previous: state.bucket, changedAtMs: nowMs, swapped: true, forced: !heldInWindow || options.cut === true };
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
  const bucket = selectHybridArtBucket("npc", scale, previous);
  // #9's approved C2/C3 pins measure the closing-pair slider with a conservative
  // upright box. The squad slide uses def_tackle / def_tackle_beaten at every size.
  const closingPair = bucket >= 30 && (pose === "def_slide" || pose === "def_sprawl");
  const native = (closingPair ? UPRIGHT_PX : NPC_POSE_HEIGHT_PX[pose] ?? UPRIGHT_PX)[bucket] + squashH;
  return Math.round(native * hybridDrawScale("npc", bucket, scale));
}

/** Rendered torso half-width (px) of an NPC at this scale. */
export function hybridNpcHalfWidthPx(scale: number, previous?: HybridArtBucket): number {
  const bucket = selectHybridArtBucket("npc", scale, previous);
  return NPC_TORSO_HALF_WIDTH_PX[bucket] * hybridDrawScale("npc", bucket, scale);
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

/** Production keeper LOD includes the two small atlases omitted in the lab (§2.3). */
export function resolveHybridKeeperLod(scale: number): { bucket: KeeperSizeBucket; drawScale: number } {
  const height = HYBRID_ACTOR_HEIGHT_M * scale;
  for (const bucket of [14, 20] as const) {
    if (height <= UPRIGHT_PX[bucket] * 1.1) return { bucket, drawScale: height / UPRIGHT_PX[bucket] };
  }
  const bucket = selectHybridArtBucket("keeper", scale);
  return { bucket, drawScale: hybridDrawScale("keeper", bucket, scale) };
}

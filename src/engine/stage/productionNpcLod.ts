import {
  HYBRID_ACTOR_HEIGHT_M,
  HYBRID_UPRIGHT_REFERENCE_PX,
  hybridDrawScale,
  hybridSpriteRect,
  selectHybridArtBucket,
  shouldCullHybridActor,
} from "./hybrid/perspectiveLod";
import type { KeeperSizeBucket, ProjectedPitchPoint } from "./pitchProjection";
import type { NpcSpriteTextureEntry } from "./gimmicks/npcSpriteFactory";

// The longer production lenses also need the two small def_ready frames omitted in the lab.
const upright = { 14: 14, 20: 19, ...HYBRID_UPRIGHT_REFERENCE_PX.npc };
const MIN_SCALE = 0.8;
const MAX_SCALE = 1.25;

export function resolveProductionNpcLod(
  scale: number,
  previous: KeeperSizeBucket | null,
  frozen: boolean,
) {
  const target = HYBRID_ACTOR_HEIGHT_M * scale;
  const error = (b: KeeperSizeBucket) => Math.abs(Math.log(target / upright[b]));
  let bucket: KeeperSizeBucket = selectHybridArtBucket("npc", scale);
  if (error(20) < error(bucket)) bucket = 20;
  if (error(14) < error(bucket)) bucket = 14;

  if (previous !== null) {
    const ratio = target / upright[previous];
    // b44/b68 overlap by only 0.75 px. Never let hysteresis stretch art beyond D5.
    if (frozen || (ratio >= MIN_SCALE && ratio <= MAX_SCALE && error(previous) - error(bucket) < 0.08)) {
      bucket = previous;
    }
  }
  const ratio = bucket === 14 || bucket === 20
    ? target / upright[bucket]
    : hybridDrawScale("npc", bucket, scale);
  // At fly-past distances the target exceeds even b96 × 1.25. Keep drawing to the edge.
  return { bucket, drawScale: Math.min(MAX_SCALE, Math.max(MIN_SCALE, ratio)) };
}

// Rounding to the nearest pixel can itself exceed D5 (e.g. 11/14 or 49/39).
function boundedSize(rounded: number, native: number) {
  return Math.min(Math.floor(native * MAX_SCALE), Math.max(Math.ceil(native * MIN_SCALE), rounded));
}

export function productionNpcRect(
  proj: ProjectedPitchPoint,
  entry: NpcSpriteTextureEntry,
  mirror: boolean,
  drawScale: number,
) {
  const { width, height } = entry.texture;
  const ax = (mirror ? 1 - entry.anchorX : entry.anchorX) * width;
  const rect = hybridSpriteRect(proj.screenX, proj.screenY, ax, entry.anchorY * height, width, height, drawScale);
  const w = boundedSize(rect.w, width);
  const h = boundedSize(rect.h, height);
  // Gimmick textures are tight crops with a bottom foot pivot.
  return { x: rect.x, y: proj.screenY - h, w, h };
}

// The lab's 356 px / 144 px cutoffs can still be in view on the overscan pitch.
// Keep drawing until the complete pose (including its reaction icon) has left.
export function shouldCullProductionNpc(proj: ProjectedPitchPoint, top: number, windowBottom: number) {
  return shouldCullHybridActor(proj.depthM, top, HYBRID_ACTOR_HEIGHT_M * proj.scale) && top >= windowBottom;
}

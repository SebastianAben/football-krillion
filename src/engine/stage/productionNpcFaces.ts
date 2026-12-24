import type { Sprite, Texture } from "pixi.js";
import type { ThemeId } from "@/contracts/game";
import type { GimmickActorState, NpcPoseId } from "./gimmicks/gimmickTypes";
import {
  buildNpcSpriteBuffer,
  type NpcKeeperSheetSource,
  type NpcSpriteTextureEntry,
  type NpcSpriteBufferEntry,
  type NpcSkinToneIdx,
} from "./gimmicks/npcSpriteFactory";
import type { KeeperSizeBucket } from "./pitchProjection";
import { PixelBuffer } from "./pixelArtFactory";

interface NativeFace {
  readonly texture: Texture;
  readonly x: number;
  readonly y: number;
}

interface SplitEntry extends NpcSpriteTextureEntry {
  readonly face: NativeFace | null;
}

// The sprite factory bakes the face into the body. Its back-of-head option paints
// hair underneath exactly the same pose. Keep the changed pixels as a native decal,
// including occlusion by hands/cameras, without reclassifying skin by colour.
export function splitNpcFace(
  pose: NpcPoseId,
  bucket: KeeperSizeBucket,
  theme: ThemeId,
  source: NpcKeeperSheetSource | null,
  skinToneIdx: NpcSkinToneIdx,
) {
  const body = buildNpcSpriteBuffer(pose, bucket, theme, source, { skinToneIdx });
  // Christmas hats can change the crop. Derive the mask on the plain pose and
  // align by the foot pivot so snow, beanies and the shirt stay on the body.
  const plain = theme === "matchday" ? body : buildNpcSpriteBuffer(pose, bucket, "matchday", source, { skinToneIdx });
  const back = buildNpcSpriteBuffer(pose, bucket, "matchday", source, { skinToneIdx, back: true });
  const face = extractFacePixels(body, plain, back);
  return { body, face };
}

export function extractFacePixels(body: NpcSpriteBufferEntry, plain: NpcSpriteBufferEntry, back: NpcSpriteBufferEntry) {
  const { width, height } = body.buffer;
  const pixels = new Uint32Array(body.buffer.data.buffer);
  const original = new Uint32Array(plain.buffer.data.buffer);
  const under = new Uint32Array(back.buffer.data.buffer);
  const dx = body.anchorPxX - plain.anchorPxX;
  const dy = body.anchorPxY - plain.anchorPxY;
  let left = width, right = -1, top = height, bottom = -1;
  for (let i = 0; i < original.length; i++) {
    if (original[i] === under[i]) continue;
    const x = (i % plain.buffer.width) + dx;
    const y = Math.floor(i / plain.buffer.width) + dy;
    if (pixels[y * width + x] !== original[i]) continue;
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  if (right < 0) return null;
  const buffer = new PixelBuffer(right - left + 1, bottom - top + 1);
  const patch = new Uint32Array(buffer.data.buffer);
  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      const i = (y - dy) * plain.buffer.width + x - dx;
      const j = y * width + x;
      if (original[i] === under[i] || pixels[j] !== original[i]) continue;
      patch[(y - top) * buffer.width + x - left] = pixels[j]!;
      pixels[j] = under[i]!;
    }
  }
  return { buffer, x: left + buffer.width / 2, y: top + buffer.height / 2 };
}

/** Owned alongside the theme atlas. Only front-facing humans at b44+ need a face layer. */
export class ProductionNpcFaces {
  private readonly entries = new Map<string, SplitEntry>();

  constructor(private readonly theme: ThemeId, private readonly source: NpcKeeperSheetSource | null) {}

  get(actor: GimmickActorState, bucket: KeeperSizeBucket): SplitEntry {
    const { pose, skinToneIdx } = actor;
    const key = `${pose}|${bucket}|${skinToneIdx}`;
    const cached = this.entries.get(key);
    if (cached) return cached;
    const { body, face: patch } = splitNpcFace(pose, bucket, this.theme, this.source, skinToneIdx);
    const entry = {
      texture: body.buffer.toTexture(),
      anchorX: body.anchorX,
      anchorY: body.anchorY,
      headTopOffsetPx: body.headTopOffsetPx,
      face: patch && { texture: patch.buffer.toTexture(), x: patch.x, y: patch.y },
    };
    this.entries.set(key, entry);
    return entry;
  }

  destroy() {
    for (const entry of this.entries.values()) {
      entry.texture.destroy(true);
      entry.face?.texture.destroy(true);
    }
    this.entries.clear();
  }
}

export function placeNpcFace(face: Sprite, body: Sprite, patch: NativeFace) {
  const { texture, x, y } = patch;
  face.texture = texture;
  const sign = Math.sign(body.scale.x);
  face.scale.set(sign, 1);
  face.position.set(
    Math.round(body.x + x * body.scale.x - sign * texture.width / 2),
    Math.round(body.y + y * body.scale.y - texture.height / 2),
  );
  face.visible = true;
}

/**
 * Dedicated outfield-NPC passing poses (owner request 2026-12-20, #9 teammate pass-in). Baked
 * offline by the Option A baker on the keeper rig in the keeper palette, exactly like the keeper
 * sheet the other NPC poses are cut from, into `public/art/sprites/option-a/npc-pass.png`. The
 * figure faces the camera, turned toward screen left (the pass direction), and kicks with the
 * right foot (screen left from the front).
 *
 * Front art may be mirrored for a pass toward screen RIGHT (#1): C6 forbids flipping rear art and
 * shirt numbers, and the chest carries no number (the overlay is rear-only). The native face patch
 * flips with the body; the pass then reads as left-footed. Pinned in npcShootPoses.test.ts.
 *
 * Sheet layout: one row of `NPC_PASS_FRAMES` per keeper bucket, buckets stacked in
 * `NPC_PASS_BUCKETS` order; cell size and anchor per bucket are the keeper sheet's
 * (`atlas-manifest.json` keeper buckets, pinned by a test). Shared by the baker and the runtime
 * cutter so the rects can never drift.
 */
import type { KeeperSizeBucket } from "./pitchProjection";

export const NPC_PASS_FRAMES = ["pass_plant", "pass_swing", "pass_contact", "pass_follow"] as const;
export type NpcPassFrame = (typeof NPC_PASS_FRAMES)[number];

export interface NpcPassBucketLayout {
  readonly bucket: KeeperSizeBucket;
  readonly cellW: number;
  readonly cellH: number;
  readonly ax: number;
  readonly ay: number;
}

/** Same cells and anchors as the keeper sheet buckets (baker `KEEPER_BUCKET_CONFIGS`). */
export const NPC_PASS_BUCKETS: readonly NpcPassBucketLayout[] = [
  { bucket: 96, cellW: 144, cellH: 112, ax: 72, ay: 98 },
  { bucket: 68, cellW: 102, cellH: 80, ax: 51, ay: 70 },
  { bucket: 44, cellW: 66, cellH: 52, ax: 33, ay: 45 },
  { bucket: 30, cellW: 46, cellH: 38, ax: 23, ay: 32 },
  { bucket: 20, cellW: 30, cellH: 28, ax: 15, ay: 23 },
  { bucket: 14, cellW: 22, cellH: 20, ax: 11, ay: 16 },
];

export const NPC_PASS_SHEET_WIDTH = NPC_PASS_FRAMES.length * NPC_PASS_BUCKETS[0]!.cellW;
export const NPC_PASS_SHEET_HEIGHT = NPC_PASS_BUCKETS.reduce((h, b) => h + b.cellH, 0);

const FRAME_SET: ReadonlySet<string> = new Set<string>(NPC_PASS_FRAMES);

export function isNpcPassFrame(id: string): id is NpcPassFrame {
  return FRAME_SET.has(id);
}

/** Cell rect [x, y, w, h] of `frame` at `bucket`, plus the bucket's anchor; null for an unknown bucket. */
export function npcPassCell(frame: NpcPassFrame, bucket: KeeperSizeBucket): (NpcPassBucketLayout & { readonly rect: readonly [number, number, number, number] }) | null {
  let y0 = 0;
  for (const layout of NPC_PASS_BUCKETS) {
    if (layout.bucket === bucket) {
      return { ...layout, rect: [NPC_PASS_FRAMES.indexOf(frame) * layout.cellW, y0, layout.cellW, layout.cellH] };
    }
    y0 += layout.cellH;
  }
  return null;
}

/**
 * Dedicated rear-view outfield shooting poses (PB05c S8, #2 `tap_in_rebound_poach`): the teammate
 * whose shot the keeper parries. Baked offline by the Option A baker on the keeper rig in the keeper
 * palette, exactly like npc-pass.png, into `public/art/sprites/option-a/npc-shoot.png`. The figure
 * is seen from behind, turned a little toward screen left, and strikes with the RIGHT foot (screen
 * right from behind) toward the goal, away from the camera.
 *
 * Rear art: never mirrored (rule C6, it carries a shirt number and the key light), never a face.
 * Same buckets, cells and anchors as npc-pass.png / the keeper sheet. Shared by the baker and the
 * runtime cutter so the rects can never drift.
 */
import { NPC_PASS_BUCKETS, NPC_PASS_SHEET_HEIGHT, type NpcPassBucketLayout } from "./npcPass";
import type { KeeperSizeBucket } from "./pitchProjection";

export const NPC_SHOOT_FRAMES = ["shoot_plant", "shoot_swing", "shoot_contact", "shoot_follow"] as const;
export type NpcShootFrame = (typeof NPC_SHOOT_FRAMES)[number];

export const NPC_SHOOT_BUCKETS: readonly NpcPassBucketLayout[] = NPC_PASS_BUCKETS;
export const NPC_SHOOT_SHEET_WIDTH = NPC_SHOOT_FRAMES.length * NPC_SHOOT_BUCKETS[0]!.cellW;
export const NPC_SHOOT_SHEET_HEIGHT = NPC_PASS_SHEET_HEIGHT;

const FRAME_SET: ReadonlySet<string> = new Set<string>(NPC_SHOOT_FRAMES);

export function isNpcShootFrame(id: string): id is NpcShootFrame {
  return FRAME_SET.has(id);
}

/** Cell rect [x, y, w, h] of `frame` at `bucket`, plus the bucket's anchor; null for an unknown bucket. */
export function npcShootCell(frame: NpcShootFrame, bucket: KeeperSizeBucket): (NpcPassBucketLayout & { readonly rect: readonly [number, number, number, number] }) | null {
  let y0 = 0;
  for (const layout of NPC_SHOOT_BUCKETS) {
    if (layout.bucket === bucket) {
      return { ...layout, rect: [NPC_SHOOT_FRAMES.indexOf(frame) * layout.cellW, y0, layout.cellW, layout.cellH] };
    }
    y0 += layout.cellH;
  }
  return null;
}

/**
 * Shirt-number anchor inside the b96 cell (rear numbers exist at b96 only): column boundary the two
 * digits are centred on and their top row: the spot nearest the chest probe where a two-digit number
 * keeps (all but one pixel of) its ink on the shirt back.
 */
export const NPC_SHOOT_NUMBER_B96: Readonly<Record<NpcShootFrame, { readonly nx: number; readonly ny: number }>> = {
  shoot_plant: { nx: 68, ny: 38 },
  shoot_swing: { nx: 68, ny: 38 },
  shoot_contact: { nx: 68, ny: 37 },
  shoot_follow: { nx: 72, ny: 42 },
};

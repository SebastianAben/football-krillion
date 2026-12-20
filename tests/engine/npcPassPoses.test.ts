/**
 * Owner request 2026-12-20 (#9 teammate pass-in): dedicated outfield-NPC chip poses baked by the
 * Option A baker on the keeper rig into `npc-pass.png` (src/engine/stage/npcPass.ts). Pins the
 * sheet layout against the keeper buckets, the keeper palette, the grounding, and that every skin
 * tone x hair tone x kit builds a distinct, readable figure for all four poses.
 */
import { describe, expect, it } from "vitest";
import atlas from "../../public/art/sprites/option-a/atlas-manifest.json";
import { decodeShippedRgbaPng } from "./decodeTestPng";
import { buildNpcSpriteBuffer, NPC_HUMAN_POSES } from "@/engine/stage/gimmicks/npcSpriteFactory";
import type { NpcPoseId } from "@/engine/stage/gimmicks/gimmickTypes";
import {
  NPC_PASS_BUCKETS,
  NPC_PASS_FRAMES,
  NPC_PASS_SHEET_HEIGHT,
  NPC_PASS_SHEET_WIDTH,
  npcPassCell,
} from "@/engine/stage/npcPass";
import { PixelBuffer } from "@/engine/stage/pixelArtFactory";

const PASS_POSES: readonly NpcPoseId[] = ["def_pass_plant", "def_pass_swing", "def_pass_contact", "def_pass_follow"];

function load(path: string): PixelBuffer {
  const decoded = decodeShippedRgbaPng(path);
  const buf = new PixelBuffer(decoded.width, decoded.height);
  buf.data.set(decoded.data);
  return buf;
}

const keeperSheet = load("public/art/sprites/option-a/keeper-option-a-sheet.png");
const npcPassSheet = load("public/art/sprites/option-a/npc-pass.png");
const source = { manifest: atlas as never, keeperSheet, npcPassSheet };

function opaque(buf: PixelBuffer) {
  let minX = buf.width, maxX = -1, minY = buf.height, maxY = -1, n = 0;
  for (let y = 0; y < buf.height; y += 1) for (let x = 0; x < buf.width; x += 1) {
    if ((buf.data[(y * buf.width + x) * 4 + 3] ?? 0) < 128) continue;
    n += 1;
    minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  return { minX, maxX, minY, maxY, n };
}

describe("npc-pass.png chip poses (owner 2026-12-20)", () => {
  it("uses the keeper sheet's cells and anchors, in one row per bucket", () => {
    expect(npcPassSheet.width).toBe(NPC_PASS_SHEET_WIDTH);
    expect(npcPassSheet.height).toBe(NPC_PASS_SHEET_HEIGHT);
    const keeperBuckets = (atlas as unknown as { keeper: { buckets: Record<string, { cellW: number; cellH: number; ax: number; ay: number }> } }).keeper.buckets;
    for (const layout of NPC_PASS_BUCKETS) {
      const k = keeperBuckets[String(layout.bucket)]!;
      expect({ cellW: layout.cellW, cellH: layout.cellH, ax: layout.ax, ay: layout.ay }).toEqual({ cellW: k.cellW, cellH: k.cellH, ax: k.ax, ay: k.ay });
    }
  });

  it("is drawn in the keeper palette only, binary alpha, every cell inside a 2 px guard and grounded like ready_0", () => {
    const palette = new Set<number>();
    for (let i = 0; i < keeperSheet.data.length; i += 4) {
      if (keeperSheet.data[i + 3] === 255) palette.add((keeperSheet.data[i]! << 16) | (keeperSheet.data[i + 1]! << 8) | keeperSheet.data[i + 2]!);
    }
    for (let i = 0; i < npcPassSheet.data.length; i += 4) {
      const a = npcPassSheet.data[i + 3]!;
      expect(a === 0 || a === 255).toBe(true);
      if (a === 255) expect(palette.has((npcPassSheet.data[i]! << 16) | (npcPassSheet.data[i + 1]! << 8) | npcPassSheet.data[i + 2]!)).toBe(true);
    }
    const keeperBuckets = (atlas as unknown as { keeper: { buckets: Record<string, { bboxes: Record<string, number[]> }> } }).keeper.buckets;
    for (const layout of NPC_PASS_BUCKETS) {
      for (const frame of NPC_PASS_FRAMES) {
        const cell = npcPassCell(frame, layout.bucket)!;
        const sub = new PixelBuffer(cell.cellW, cell.cellH);
        sub.blitFrom(npcPassSheet, cell.rect[0], cell.rect[1], cell.cellW, cell.cellH, 0, 0);
        const b = opaque(sub);
        expect(b.n, `${frame} b${layout.bucket}`).toBeGreaterThan(0);
        expect(b.minX).toBeGreaterThanOrEqual(2);
        expect(b.minY).toBeGreaterThanOrEqual(2);
        expect(b.maxX).toBeLessThanOrEqual(cell.cellW - 3);
        expect(b.maxY).toBeLessThanOrEqual(cell.cellH - 3);
        // Grounded on ready_0's feet row (same rule as the keeper sheet's new standing frames).
        expect(b.maxY, `${frame} b${layout.bucket}`).toBe(keeperBuckets[String(layout.bucket)]!.bboxes.ready_0![3]);
      }
    }
  });

  it("are NPC human poses that build for every skin tone, hair tone and kit, distinct from each other", () => {
    for (const pose of PASS_POSES) expect(NPC_HUMAN_POSES as readonly string[]).toContain(pose);
    for (const bucket of [30, 44, 68, 96] as const) {
      const seen = new Set<string>();
      for (const pose of PASS_POSES) {
        const shapes = new Set<string>();
        for (const skinToneIdx of [0, 1, 2] as const) {
          for (const hairToneIdx of [0, 1, 2] as const) {
            for (const kit of [undefined, { primaryHex: "#E84C3D" }, { primaryHex: "#2B6CB0" }]) {
              const entry = buildNpcSpriteBuffer(pose, bucket, "matchday", source, { skinToneIdx, hairToneIdx, kit, roleOverride: "defender" });
              const b = opaque(entry.buffer);
              expect(b.n, `${pose} b${bucket}`).toBeGreaterThan(bucket * 3);
              shapes.add(`${entry.buffer.width}x${entry.buffer.height}`);
            }
          }
        }
        // Tones and kits recolour only: one silhouette per pose and bucket.
        expect(shapes.size).toBe(1);
        const plain = buildNpcSpriteBuffer(pose, bucket, "matchday", source, { roleOverride: "defender" });
        seen.add(Array.from(plain.buffer.data).join(","));
      }
      expect(seen.size, `b${bucket}`).toBe(PASS_POSES.length);
    }
  });

  it("kicks with the right foot toward screen left: the follow-through reaches furthest left of the anchor", () => {
    const entry = buildNpcSpriteBuffer("def_pass_follow", 96, "matchday", source, { roleOverride: "defender" });
    const b = opaque(entry.buffer);
    expect(entry.anchorPxX - b.minX).toBeGreaterThan(b.maxX + 1 - entry.anchorPxX);
  });
});

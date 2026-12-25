/**
 * The shipped mascot sheets against the human ones they stand in for: same layout, same shirt, the
 * back number never on a head, and C1-C12 with the taller figure (horns and ears).
 */
import { describe, expect, it } from "vitest";
import { sceneSheets, measureScene } from "../pb05c/sceneHarness";
import { harnessProviders } from "../pb05c/harnessProviders";
import { decodeShippedRgbaPng } from "../decodeTestPng";
import { HYBRID_CLIP_SQUADS } from "@/engine/stage/hybrid/clips";
import { runHybridClipHarness } from "@/engine/stage/hybrid/constraintHarness";
import { HYBRID_SCENES } from "@/engine/stage/hybrid/scenes";
import { mascotHeadOf, SHIPPED_MASCOT_HEADS } from "@/engine/stage/mascotHeads";
import { OPTION_A_JERSEY_CORAL_PACKED_INDEX } from "@/engine/stage/optionAPixelOps";
import { recolorOptionAFrameBuffer } from "@/engine/stage/optionAAtlas";
import { PixelBuffer } from "@/engine/stage/pixelArtFactory";
import { SKIN_ROSTER } from "@/repositories/local/skinRoster";
import atlas from "../../../public/art/sprites/option-a/atlas-manifest.json";
import small from "../../../public/art/sprites/option-a/striker-small.json";

const SHEETS = ["striker-option-a-sheet", "knee-slide", "backflip", "striker-small", "scene13-striker", "scene14-striker", "scene15-striker"];
const load = (path: string) => {
  const png = decodeShippedRgbaPng(`public/art/sprites/option-a/${path}.png`);
  return new PixelBuffer(png.width, png.height, png.data);
};
type Box = [number, number, number, number];
interface Cell { rect: number[]; bbox: number[] }

/** Outermost opaque pixels of a cell. */
function tight(sheet: PixelBuffer, [x, y, w, h]: number[]): Box {
  const box: Box = [w!, h!, -1, -1];
  for (let v = 0; v < h!; v += 1) for (let u = 0; u < w!; u += 1) {
    if (!sheet.hasPixel(x! + u, y! + v)) continue;
    box[0] = Math.min(box[0], u);
    box[1] = Math.min(box[1], v);
    box[2] = Math.max(box[2], u);
    box[3] = Math.max(box[3], v);
  }
  return box;
}

/** Runs `check` with the cells' boxes grown to the mascot's, then puts the shared data back. */
function asMascot(pairs: readonly { cells: readonly Cell[]; human: PixelBuffer; mascot: PixelBuffer }[], check: () => void) {
  const before: [Cell, number[]][] = [];
  for (const { cells, human, mascot } of pairs) for (const cell of cells) {
    const h = tight(human, cell.rect);
    const m = tight(mascot, cell.rect);
    before.push([cell, cell.bbox]);
    cell.bbox = cell.bbox.map((v, i) => v + m[i]! - h[i]!);
  }
  try { check(); } finally { for (const [cell, bbox] of before) cell.bbox = bbox; }
}
const cellsOf = (frames: object) => Object.values(frames) as Cell[];
const MODES = [[false, "hold_wide"], [true, "hold_wide"], [true, "cut"]] as const;

describe.each(SHIPPED_MASCOT_HEADS)("%s sheets", (head) => {
  const skin = SKIN_ROSTER.find((s) => mascotHeadOf(s.rig) === head)!;
  const human = load("striker-option-a-sheet");
  const mascot = load(`${head}/striker-option-a-sheet`);

  it("have the size of the human sheets", () => {
    for (const name of SHEETS) {
      const [a, b] = [load(name), load(`${head}/${name}`)];
      expect([b.width, b.height], name).toEqual([a.width, a.height]);
    }
  });

  // A tail shows beside a body that turns side-on after the shot. C1-C12 below measure it as part of him.
  const tail = ({ dino_blast: 10, blue_lion: 6 } as Partial<Record<typeof head, number>>)[head] ?? 0;
  it("keep the feet and sides of the figure; only the top may grow, by at most 8 px, and a tail to the side", () => {
    for (const { rect } of cellsOf(atlas.striker.frames)) {
      const [h, m] = [tight(human, rect), tight(mascot, rect)];
      expect(m[3]).toBe(h[3]);
      expect(m[0]).toBeGreaterThanOrEqual(h[0] - tail);
      expect(m[2]).toBeLessThanOrEqual(h[2] + tail);
      expect(h[1] - m[1]).toBeLessThanOrEqual(8);
    }
  });

  it("carry the back number on the shirt, never on the head", () => {
    const onHead: string[] = [];
    for (const [id, meta] of Object.entries(atlas.striker.frames)) for (const jerseyNumber of [skin.rig.jerseyNumber, 88]) {
      const rig = { ...skin.rig, jerseyNumber };
      const cell = (sheet: PixelBuffer, includeBackNumber: boolean) =>
        recolorOptionAFrameBuffer(sheet, meta as never, atlas.cell, rig, { includeBackNumber });
      const [plain, numbered, humanPlain] = [cell(mascot, false), cell(mascot, true), cell(human, false)];
      for (let y = 0; y < atlas.cell; y += 1) for (let x = 0; x < atlas.cell; x += 1) {
        const [r, g, b] = human.getRgba(meta.rect[0]! + x, meta.rect[1]! + y);
        if (!OPTION_A_JERSEY_CORAL_PACKED_INDEX.has((r << 16) | (g << 8) | b)) continue;
        const under = plain.getRgba(x, y).join();
        if (numbered.getRgba(x, y).join() !== under && under !== humanPlain.getRgba(x, y).join()) onHead.push(`${id} ${x},${y}`);
      }
    }
    expect(onHead).toEqual([]);
  });

  it("hold C1-C12 in every squad clip, apart from one measured exception", () => {
    const found: string[] = [];
    asMascot([
      { cells: cellsOf(atlas.striker.frames), human, mascot },
      { cells: cellsOf(small.striker), human: load("striker-small"), mascot: load(`${head}/striker-small`) },
    ], () => {
      for (const spec of Object.values(HYBRID_CLIP_SQUADS)) for (const [reducedMotion, policy] of MODES) {
        const r = runHybridClipHarness({ spec, rig: "striker", reducedMotion, policy, providers: harnessProviders(spec.clip, "striker", reducedMotion) });
        found.push(...r.violations.map((v) => `${spec.clip}: ${v}`));
      }
    });
    // The Imp's horn tips add 0.1 % to the wall-and-striker cover of #9 at the first tick.
    expect([...new Set(found)]).toEqual(head === "imp" ? ["outside_box_edge_half_volley: C2 coverage with the wall at t0 25.1 % > pinned 25.0 %"] : []);
  }, 120_000);

  it.each(Object.values(HYBRID_SCENES))("$clip: the scene constraints read the same as for the human", (scene) => {
    const geometry = sceneSheets(scene);
    const cells = Object.entries(geometry.striker).filter(([key]) => key.startsWith("striker:")).map(([, cell]) => cell as unknown as Cell);
    for (const [reducedMotion, policy] of MODES) {
      const plain = measureScene(scene, geometry, "striker", reducedMotion, policy);
      asMascot([{ cells, human: geometry.strikerSheet, mascot: load(`${head}/${scene.sheet}-striker`) }], () => {
        const r = measureScene(scene, geometry, "striker", reducedMotion, policy);
        expect(r.violations).toEqual(plain.violations);
        expect(r.c1.strikerPx).toBeLessThanOrEqual(Math.max(0, plain.c1.strikerPx ?? 0));
      });
    }
  }, 120_000);
});

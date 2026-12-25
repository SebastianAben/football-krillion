/** PB06 mascot heads: only the striker's pictures change, and half a mascot never shows. */
import { describe, expect, it } from "vitest";
import { dressAtlas, loadMascotHead, mascotHeadOf, mascotSheetPath, SHIPPED_MASCOT_HEADS } from "@/engine/stage/mascotHeads";
import { HYBRID_FACE_HEX, recolorMascotFace } from "@/engine/stage/hybrid/faceOverlay";
import { dressScenes, type SceneLibrary } from "@/engine/stage/hybridPixi/scenes";
import type { LoadedOptionAAtlasSources } from "@/engine/stage/optionAAtlas";
import { PixelBuffer } from "@/engine/stage/pixelArtFactory";
import { SYNTHETIC_FIXTURE_SKINS } from "@/repositories/local/syntheticFixtures";
import { existsSync } from "node:fs";

const buf = () => new PixelBuffer(2, 2);
const base = {
  manifest: {}, strikerSheet: buf(), bearSheet: buf(), keeperSheet: buf(), kneeSlideSheet: buf(), backflipSheet: buf(),
  strikerSmall: { sheet: buf(), manifest: {} },
} as unknown as LoadedOptionAAtlasSources;

describe("PB06 mascot heads", () => {
  it("swaps the striker's pictures and nothing else", async () => {
    const mascot = (await loadMascotHead("imp", async () => buf()))!;
    const out = dressAtlas(base, mascot);
    expect(out.strikerSheet).toBe(mascot.sheets.striker);
    expect(out.kneeSlideSheet).toBe(mascot.sheets.kneeSlide);
    expect(out.backflipSheet).toBe(mascot.sheets.backflip);
    expect(out.strikerSmall).toEqual({ sheet: mascot.sheets.strikerSmall, manifest: base.strikerSmall!.manifest });
    expect(out.manifest).toBe(base.manifest);
    expect(out.bearSheet).toBe(base.bearSheet);
    expect(out.keeperSheet).toBe(base.keeperSheet);
    expect(out.mascot).toEqual({ head: "imp", plain: base });
    expect(dressAtlas(base, null)).toBe(base);

    const scenes = { half_field_center_circle_lob: { id: "scene13", strikerSheet: buf(), keeperSheet: buf() } } as unknown as SceneLibrary;
    const dressed = dressScenes(scenes, mascot.sheets).half_field_center_circle_lob!;
    expect(dressed.strikerSheet).toBe(mascot.sheets.scene13);
    expect(dressed.keeperSheet).toBe(scenes.half_field_center_circle_lob!.keeperSheet);
    expect(dressScenes(scenes, undefined)).toBe(scenes);
  });

  it("is all or nothing when a sheet is missing", async () => {
    const missing = mascotSheetPath("wildcat", "backflip");
    expect(await loadMascotHead("wildcat", async (src) => (src === missing ? null : buf()))).toBeNull();
  });

  it("only asks for heads whose sheets ship", () => {
    for (const { rig } of SYNTHETIC_FIXTURE_SKINS) {
      const head = mascotHeadOf(rig);
      expect(head === null || SHIPPED_MASCOT_HEADS.includes(head)).toBe(true);
    }
    for (const head of SHIPPED_MASCOT_HEADS) {
      for (const sheet of ["striker", "kneeSlide", "backflip", "strikerSmall", "scene13", "scene14", "scene15"] as const) {
        expect(existsSync("public" + mascotSheetPath(head, sheet))).toBe(true);
      }
      expect(existsSync(`public/art/locker/seated-${head}.png`)).toBe(true);
    }
  });

  it("gives a stamped face the mascot's skin and leaves eyes and teeth alone", () => {
    const patch = new PixelBuffer(3, 1);
    patch.setPixel(0, 0, HYBRID_FACE_HEX.skinBase);
    patch.setPixel(1, 0, HYBRID_FACE_HEX.teeth);
    recolorMascotFace(patch, "imp");
    expect(patch.getRgba(0, 0)).toEqual([0xa8, 0x1f, 0x48, 255]);
    expect(patch.getRgba(1, 0)).toEqual([0xf9, 0xf9, 0xf6, 255]);
    expect(patch.getRgba(2, 0)[3]).toBe(0);
  });
});

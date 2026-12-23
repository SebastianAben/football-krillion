/**
 * PB05c S11. The speed-ups may not move a pixel: the two fingerprints below were recorded with the
 * code from before S11 (commit 9c91620). Also: art loads side by side, scene sheets load behind it.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createBackViewCamera } from "@/engine/stage/backViewCamera";
import {
  buildNpcSpriteBuffer, NPC_HUMAN_POSES, type NpcSpriteBuildOptions,
} from "@/engine/stage/gimmicks/npcSpriteFactory";
import { resolveHybridCameraPreset, getHybridBackViewTimeline } from "@/engine/stage/hybrid/cameraPresets";
import { renderHybridPitchBuffer } from "@/engine/stage/hybridPixi/hybridPitch";
import type { LoadedOptionAAtlasSources } from "@/engine/stage/optionAAtlas";
import { PixelBuffer, renderBackViewPitchBuffer } from "@/engine/stage/pixelArtFactory";
import { decodeShippedRgbaPng } from "../decodeTestPng";

const base = "public/art/sprites/option-a/";
function sheet(name: string) {
  const png = decodeShippedRgbaPng(base + name + ".png");
  return new PixelBuffer(png.width, png.height, png.data);
}
const atlas: LoadedOptionAAtlasSources = {
  manifest: JSON.parse(readFileSync(base + "atlas-manifest.json", "utf8")),
  strikerSheet: sheet("striker-option-a-sheet"),
  bearSheet: sheet("bear-option-a-sheet"),
  keeperSheet: sheet("keeper-option-a-sheet"),
  npcPassSheet: sheet("npc-pass"),
  npcShootSheet: sheet("npc-shoot"),
};
const LOOKS: readonly NpcSpriteBuildOptions[] = [
  {},
  { skinToneIdx: 2, hairToneIdx: 0, kit: { primaryHex: "#C32427" }, back: true, roleOverride: "defender" },
  { rearView: true, shirtNumber: 88, kit: { primaryHex: "#F4F8FF" }, skinToneIdx: 1 },
  { roleOverride: "referee" },
];

afterEach(() => {
  vi.restoreAllMocks();
});

describe("same pixels as before S11", () => {
  it("draws every NPC pose in every look the same, in any order", () => {
    const jobs = (["matchday", "christmas"] as const).flatMap((theme) =>
      ([20, 44, 96] as const).flatMap((bucket) =>
        NPC_HUMAN_POSES.flatMap((pose) => LOOKS.map((look) => () => buildNpcSpriteBuffer(pose, bucket, theme, atlas, look))),
      ),
    );
    const print = (job: () => ReturnType<typeof buildNpcSpriteBuffer>) => {
      const { buffer, anchorPxX, anchorPxY } = job();
      const hash = createHash("sha256").update(buffer.data).update(`${buffer.width},${anchorPxX},${anchorPxY}`).digest("hex");
      // A caller may paint on its sprite; the shared frame behind it must not notice.
      buffer.data.fill(200);
      return hash;
    };
    const forward = jobs.map(print);
    const backward = [...jobs].reverse().map(print).reverse();
    expect(backward).toEqual(forward);
    expect(createHash("sha256").update(forward.join()).digest("hex")).toBe("889fc0e06f48f805387dedb86ced4607ea0a184eea07e272c99f50f8f633ad82");
  }, 120_000);

  it("draws the pitch the same through every lens", () => {
    const hash = createHash("sha256");
    for (const theme of ["matchday", "christmas"] as const) {
      for (const clip of ["tap_in_back_post", "outside_box_top_bins_curler", "miss_fingertip_save"] as const) {
        const cam = resolveHybridCameraPreset(getHybridBackViewTimeline(clip, "striker")).wide;
        for (const [origin, halfway] of [[130, false], [0, true]] as const) {
          for (const dx of [0, 2.3, -4.1]) {
            const buf = new PixelBuffer(640, 376 - origin);
            renderHybridPitchBuffer(buf, theme, { ...cam, camX: cam.camX + dx, camZ: 17.5 + cam.gapM + dx }, origin, halfway);
            hash.update(buf.data);
          }
        }
      }
      const buf = new PixelBuffer(640, 200);
      renderBackViewPitchBuffer(buf, theme, createBackViewCamera(false, 14.3, undefined, 1.7));
      hash.update(buf.data);
    }
    expect(hash.digest("hex")).toBe("2cf736522083d943a7407883cab1021160f4611f317512e685c572511c4652b4");
  });
});

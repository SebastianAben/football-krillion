/** On the real stage: the striker's face sits on the figure in every pose, never in the air beside it. */
import { bootMocks, headReady, pixi } from "../pb05c/controllerHarness";
import { decodeShippedRgbaPng } from "../decodeTestPng";
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import type { Texture } from "pixi.js";
import { GOAL_ANIMATIONS, type GoalAnimationId } from "@/contracts/game";
import { HYBRID_SCENES } from "@/engine/stage/hybrid/scenes";
import { PIXEL_BUFFER_TEXTURES } from "@/engine/stage/hybridPixi/hybridRenderer";
import { PixelBuffer } from "@/engine/stage/pixelArtFactory";
import { StadiumStageController } from "@/engine/stage/stadiumStageController";
import { SKIN_ROSTER as skins } from "@/repositories/local/skinRoster";

const base = "public/art/sprites/option-a/";
const json = (name: string) => JSON.parse(readFileSync(`${base}${name}.json`, "utf8"));
const sheet = (name: string) => {
  const png = decodeShippedRgbaPng(`${base}${name}.png`);
  return new PixelBuffer(png.width, png.height, png.data);
};
const manifest = json("atlas-manifest");
const sheets = { striker: sheet("striker-option-a-sheet"), bear: sheet("bear-option-a-sheet") };
const clips = (Object.keys(GOAL_ANIMATIONS) as GoalAnimationId[]).filter((id) => !HYBRID_SCENES[id]);

describe.each(["striker", "bear"] as const)("%s face", (body) => {
  const skin = skins.find((s) => (s.category === "animal_jersey") === (body === "bear"))!;
  it.each(clips)("%s", async (clip) => {
    bootMocks({ manifest, strikerSheet: sheets.striker, bearSheet: sheets.bear, keeperSheet: sheet("keeper-option-a-sheet"), kneeSlideSheet: sheet("knee-slide") });
    const buffers = new Map<Texture, PixelBuffer>();
    const build = PIXEL_BUFFER_TEXTURES.fromBuffer;
    const spy = vi.spyOn(PIXEL_BUFFER_TEXTURES, "fromBuffer").mockImplementation((buf) => {
      const texture = build(buf);
      buffers.set(texture, buf);
      return texture;
    });
    const stage = new StadiumStageController({ pauseOnHidden: false, theme: "matchday" });
    await stage.init(document.createElement("div"));
    stage.dispatch({ type: "SET_SKIN", skinId: skin.id, rig: skin.rig });
    await headReady(stage);
    stage.dispatch({ type: "PLAY_ANIMATION", animationId: clip, outcome: GOAL_ANIMATIONS[clip].outcome, pointsAwarded: 0, skinBonusPoints: 0, cosmeticSeed: 42 });
    const render = vi.spyOn(stage["hybridRenderer"]!, "render");
    const meta = manifest[body];
    const stray: string[] = [];
    let raised = 0;
    let raisedWithFace = 0;
    for (let i = 0; i < 300 && stage.getHybridDebugInfo().active; i += 1) {
      pixi.tick({ deltaMS: 1000 / 60, FPS: 60 });
      const sf = render.mock.calls.at(-1)?.[0].striker;
      if (!sf || !stage.getHybridDebugInfo().active) continue;
      const face = stage["hybridRenderer"]!["strikerFace"];
      const faceless = stage["hybridDirector"]!["strikerFaceless"];
      // A slide has its own cell without a face, and the small #3 sheet has its own faces.
      if (!faceless && !sf.small && sf.frameId === "celebrate_point") { raised += 1; if (face.visible) raisedWithFace += 1; }
      if (!face.visible || sf.small) continue;
      const host = stage["strikerSprite"]!;
      const [rx, ry, rw] = meta.frames[sf.frameId].rect as number[];
      const patch = buffers.get(face.texture)!;
      const x0 = face.x - (host.x - meta.ax);
      const y0 = face.y - (host.y - meta.ay);
      let drawn = 0;
      let inAir = 0;
      for (let y = 0; y < patch.height; y += 1) for (let x = 0; x < patch.width; x += 1) {
        if (!patch.getRgba(x, y)[3]) continue;
        const u = sf.mirror ? rw! - 1 - (x0 + x) : x0 + x;
        drawn += 1;
        if (sheets[body].getRgba(rx! + u, ry! + y0 + y)[3] === 0) inAir += 1;
      }
      if (inAir > 0) stray.push(`${i} ${sf.frameId} ${inAir}/${drawn}`);
    }
    spy.mockRestore();
    stage.destroy();
    expect([...new Set(stray)]).toEqual([]);
    expect(raisedWithFace).toBe(raised);
    if (clip.startsWith("screamer_")) expect(raised).toBeGreaterThan(0);
  }, 30_000);
});

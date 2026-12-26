/** Skin effects: a painter follows the striker of its own skin only, and draws behind the striker. */
import { bootMocks, pixi } from "../pb05c/controllerHarness";
import { decodeShippedRgbaPng } from "../decodeTestPng";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GOAL_ANIMATIONS } from "@/contracts/game";
import { PixelBuffer } from "@/engine/stage/pixelArtFactory";
import { createMythicPrism, createSkinFx, type SkinFxMoment, type SkinFxPainter } from "@/engine/stage/skinFx";
import { StadiumStageController } from "@/engine/stage/stadiumStageController";
import { SKIN_ROSTER as skins } from "@/repositories/local/skinRoster";

const base = "public/art/sprites/option-a/";
const sheet = (name: string) => {
  const png = decodeShippedRgbaPng(`${base}${name}.png`);
  return new PixelBuffer(png.width, png.height, png.data);
};
const MARK = 0x123456;

async function run(fxLayer: string | null) {
  bootMocks({
    manifest: JSON.parse(readFileSync(`${base}atlas-manifest.json`, "utf8")), strikerSheet: sheet("striker-option-a-sheet"),
    bearSheet: sheet("bear-option-a-sheet"), keeperSheet: sheet("keeper-option-a-sheet"),
  });
  const moments: SkinFxMoment[] = [];
  const stage = new StadiumStageController({
    pauseOnHidden: false, theme: "matchday", reducedMotion: false,
    skinFx: {
      mythic_prism: (m) => {
        moments.push(m);
        return [{ x: m.xPx, y: m.yPx, size: 1, color: MARK }];
      },
    },
  });
  await stage.init(document.createElement("div"));
  const clip = "screamer_30_yard_thunderbastard";
  stage.dispatch({ type: "SET_SKIN", skinId: "s", rig: { ...skins[0]!.rig, fxLayer } });
  stage.dispatch({
    type: "PLAY_ANIMATION", animationId: clip, outcome: GOAL_ANIMATIONS[clip].outcome,
    pointsAwarded: 0, skinBonusPoints: 0, cosmeticSeed: 42,
  });
  let behindStriker = true;
  for (let i = 0; i < 60; i += 1) {
    pixi.tick({ deltaMS: 1000 / 60, FPS: 60 });
    const layer = stage["strikerLayer"]!.children;
    if (stage["skinFxGraphics"]) behindStriker &&= layer.indexOf(stage["skinFxGraphics"]) < layer.indexOf(stage["strikerSprite"]!);
  }
  const drawn = stage["skinFxGraphics"] !== null;
  stage.destroy();
  return { moments, drawn, behindStriker };
}

const at = (elapsedMs: number, xPx: number, reducedMotion = false): SkinFxMoment => ({ elapsedMs, xPx, yPx: 300, reducedMotion });
/** 30 frames at 120 pixels a second to the right. */
const run30 = (paint: SkinFxPainter, reducedMotion = false) =>
  Array.from({ length: 30 }, (_, i) => paint(at(i * 16, 100 + i * 2, reducedMotion))).at(-1)!;

describe("the Mythic rainbow tail", () => {
  it("follows behind a moving striker in six colours", () => {
    const pixels = run30(createMythicPrism());
    expect(new Set(pixels.map((p) => p.color)).size).toBe(6);
    expect(Math.max(...pixels.map((p) => p.x))).toBeLessThanOrEqual(158);
    expect(Math.min(...pixels.map((p) => p.x))).toBeLessThan(120);
    expect(pixels.length).toBeLessThanOrEqual(170);
  });
  it("disappears when the striker stands still, after a cut and with reduced motion", () => {
    const paint = createMythicPrism();
    run30(paint);
    expect(paint(at(480, 400))).toEqual([]);
    run30(paint);
    expect(Array.from({ length: 40 }, (_, i) => paint(at(480 + i * 16, 158))).at(-1)).toEqual([]);
    expect(run30(createMythicPrism(), true)).toEqual([]);
  });
});

describe("PB06 skin effect hook", () => {
  it("ships the approved Mythic tail only", () => expect(Object.keys(createSkinFx())).toEqual(["mythic_prism"]));

  it("runs the painter of the equipped skin, behind the striker", async () => {
    const { moments, drawn, behindStriker } = await run("fx_mythic_prism");
    expect(moments.length).toBeGreaterThan(30);
    expect(drawn).toBe(true);
    expect(behindStriker).toBe(true);
  }, 30_000);

  it.each([null, "fx_epic_spark"])("stays silent for a skin with fx %s", async (fx) => {
    expect(await run(fx)).toMatchObject({ moments: [], drawn: false });
  }, 30_000);
});

/** PB06 effect hook: the shipped table is empty, and an emitter follows the striker of its own skin only. */
import { bootMocks, pixi } from "../pb05c/controllerHarness";
import { decodeShippedRgbaPng } from "../decodeTestPng";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GOAL_ANIMATIONS } from "@/contracts/game";
import { PixelBuffer } from "@/engine/stage/pixelArtFactory";
import { SKIN_FX, type SkinFxMoment } from "@/engine/stage/skinFx";
import { StadiumStageController } from "@/engine/stage/stadiumStageController";
import { SYNTHETIC_FIXTURE_SKINS as skins } from "@/repositories/local/syntheticFixtures";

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
        return Array.from({ length: 9 }, () => ({
          x: m.xPx, y: m.yPx, vx: 0, vy: 0, gravity: 0, size: 1, color: MARK, lifeMs: 9000, maxLifeMs: 9000,
        }));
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
  let marked = 0;
  let most = 0;
  for (let i = 0; i < 60; i += 1) {
    pixi.tick({ deltaMS: 1000 / 60, FPS: 60 });
    marked = Math.max(marked, stage["fxParticles"].filter((p) => p.color === MARK).length);
    most = Math.max(most, stage["fxParticles"].length);
  }
  stage.destroy();
  return { moments, marked, most };
}

describe("PB06 skin effect hook", () => {
  it("ships no effect", () => expect(Object.keys(SKIN_FX)).toEqual([]));

  it("runs the emitter of the equipped skin and respects the particle cap", async () => {
    const { moments, marked, most } = await run("fx_mythic_prism");
    expect(moments.length).toBeGreaterThan(30);
    expect(marked).toBeGreaterThan(0);
    expect(most).toBeLessThanOrEqual(160);
  }, 30_000);

  it.each([null, "fx_epic_spark"])("stays silent for a skin with fx %s", async (fx) => {
    expect((await run(fx)).moments).toEqual([]);
  }, 30_000);
});

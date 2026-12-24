/** Bug hunt A3-A5, A10-A12: boards behind the players, no bare edges, festive effects in view, no frozen confetti. */
import { bootMocks, pixi } from "./controllerHarness";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GOAL_ANIMATIONS, type GoalAnimationId, type ThemeId } from "@/contracts/game";
import { HYBRID_SCENES } from "@/engine/stage/hybrid/scenes";
import type { LoadedOptionAAtlasSources } from "@/engine/stage/optionAAtlas";
import { buildLedPulseBanner, PixelBuffer, STAGE_EDGE_PAD } from "@/engine/stage/pixelArtFactory";
import { StadiumStageController } from "@/engine/stage/stadiumStageController";
import { decodeShippedRgbaPng } from "../decodeTestPng";
import { sceneSheets } from "./sceneHarness";

const load = vi.hoisted(() => ({ scenes: vi.fn<() => Promise<unknown>>() }));
vi.mock("@/engine/stage/hybridPixi/scenes", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/engine/stage/hybridPixi/scenes")>(),
  loadSceneLibrary: load.scenes,
}));

const base = "public/art/sprites/option-a/";
const manifest = JSON.parse(readFileSync(base + "atlas-manifest.json", "utf8"));
const png = decodeShippedRgbaPng(base + "keeper-option-a-sheet.png");
const atlas: LoadedOptionAAtlasSources = {
  manifest,
  strikerSheet: new PixelBuffer(manifest.cell * manifest.cols, manifest.cell * 10),
  bearSheet: new PixelBuffer(manifest.cell * manifest.cols, manifest.cell * 10),
  keeperSheet: new PixelBuffer(png.width, png.height, png.data),
};
const PHONE = { x: 168, y: 58, width: 305, height: 659 };
const HALF_FIELD: GoalAnimationId[] = ["half_field_center_circle_lob", "half_field_halfway_meteor_strike", "half_field_no_look_rabona_wonder"];
const SCREAMERS: GoalAnimationId[] = ["screamer_30_yard_thunderbastard", "screamer_bicycle_scorpion_kick", "screamer_banana_trivela_rocket"];
const LED_CLIPS: GoalAnimationId[] = ["outside_box_top_bins_curler", "outside_box_dipping_knuckleball", ...SCREAMERS, ...HALF_FIELD];

async function boot(theme: ThemeId) {
  load.scenes.mockResolvedValue(Object.fromEntries(Object.values(HYBRID_SCENES).map((s) => [s.clip, sceneSheets(s)])));
  bootMocks(atlas);
  const stage = new StadiumStageController({ pauseOnHidden: false, theme });
  await stage.init(document.createElement("div"));
  await Promise.resolve();
  await Promise.resolve();
  stage["presentConfig"] = { ...stage["presentConfig"], window: PHONE };
  return stage;
}

/** Plays the clip to the end of its celebration; `look` runs after every tick. */
function play(stage: StadiumStageController, animationId: GoalAnimationId, look: () => void): void {
  stage.dispatch({ type: "RESET_STAGE" });
  stage.dispatch({
    type: "PLAY_ANIMATION", animationId, outcome: GOAL_ANIMATIONS[animationId].outcome,
    pointsAwarded: 0, skinBonusPoints: 0, cosmeticSeed: 42,
  });
  for (let i = 0; i < 400 && (stage["activeAnimation"] || stage["epilogue"]); i += 1) {
    pixi.tick({ deltaMS: 1000 / 60, FPS: 60 });
    look();
  }
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("LED boards", () => {
  it.each(["TOP BINS!", "WHAT A HIT!", "SCREAMER!", "HALF FIELD SHOT!"])("%s runs round the whole board in letters", (text) => {
    const upload = vi.spyOn(PixelBuffer.prototype, "toTexture");
    buildLedPulseBanner(text, "#FF7A2F");
    const drawn = upload.mock.contexts[0] as PixelBuffer;
    const lit = (x: number, y: number) => drawn.getRgba(x, y)[0] === 0xff;
    const step = (text.length + 3) * 4;
    for (let x = 0; x + step < drawn.width; x += 1)
      for (let y = 4; y < 9; y += 1) expect(lit(x, y)).toBe(lit(x + step, y));
    const letters = new PixelBuffer(text.length * 4, 5);
    letters.drawPixelText3x5(0, 0, text, "#FF7A2F");
    const x0 = Math.round(drawn.width / 2 - (text.length * 4 - 1) / 2);
    for (let x = 0; x < letters.width; x += 1)
      for (let y = 0; y < 5; y += 1) expect(lit(x0 + x, y + 4)).toBe(letters.hasPixel(x, y));
  });

  it("stand behind the goal and everybody on the pitch in every clip", async () => {
    const stage = await boot("matchday");
    const world = stage["worldContainer"]!;
    for (const id of LED_CLIPS) {
      let shown = 0;
      play(stage, id, () => {
        const led = stage["ledPulseSprite"]!;
        if (!led.visible) return;
        shown += 1;
        const layer = stage["npcBehindGoalLayer"]!;
        expect(led.parent).toBe(layer);
        expect(layer.children.every((c) => c === led || c.zIndex > led.zIndex)).toBe(true);
        for (const front of ["goalBackSprite", "npcOnPitchLayer", "keeperLayer", "strikerLayer"] as const)
          expect(world.getChildIndex(layer)).toBeLessThan(world.getChildIndex(stage[front]!));
      });
      expect(shown, id).toBeGreaterThan(20);
    }
    stage.destroy();
  });
});

it("the pitch, the stands and the boards reach past both sides of the picture", async () => {
  const stage = await boot("matchday");
  let shake = 0;
  play(stage, "half_field_halfway_meteor_strike", () => {
    shake = Math.max(shake, Math.abs(stage["worldContainer"]!.x));
    expect(stage["pitchSprite"]!.pivot.x).toBe(STAGE_EDGE_PAD);
    expect(stage["pitchSprite"]!.texture.width).toBe(640 + STAGE_EDGE_PAD * 2);
  });
  expect(stage["backdropSprite"]!.texture.width).toBe(640 + STAGE_EDGE_PAD * 2);
  expect(stage["ledPulseSprite"]!.texture.width).toBe(640 + STAGE_EDGE_PAD * 2);
  expect(shake).toBeGreaterThan(0);
  expect(shake).toBeLessThanOrEqual(STAGE_EDGE_PAD);
  stage.destroy();
});

describe("Christmas effects on a phone", () => {
  it.each(SCREAMERS)("%s: both fireworks burst inside the window, under the score bar", async (id) => {
    const stage = await boot("christmas");
    const rings = new Set<{ x: number; y: number }>();
    play(stage, id, () => stage["fireworkRings"].forEach((r) => rings.add(r)));
    expect(rings.size).toBe(2);
    for (const { x, y } of rings) {
      expect(x - 22).toBeGreaterThanOrEqual(PHONE.x);
      expect(x + 22).toBeLessThanOrEqual(PHONE.x + PHONE.width);
      expect(y).toBeGreaterThanOrEqual(PHONE.y + 40);
    }
    stage.destroy();
  });

  it.each(HALF_FIELD)("%s: Santa crosses the window during the celebration", async (id) => {
    const stage = await boot("christmas");
    const seen: number[] = [];
    play(stage, id, () => {
      const s = stage["sleighSprite"]!;
      if (!s.visible) return;
      seen.push(s.x);
      expect(s.y).toBeGreaterThanOrEqual(PHONE.y + 36);
    });
    expect(Math.max(...seen)).toBeGreaterThan(PHONE.x + PHONE.width - 20);
    expect(Math.min(...seen)).toBeLessThan(PHONE.x);
    expect(stage["sleighSprite"]!.visible).toBe(false);
    stage.destroy();
  });

  it("Santa stays away from Matchday, reduced motion and the other goals", async () => {
    const look = (stage: StadiumStageController) => () => expect(stage["sleighSprite"]!.visible).toBe(false);
    const matchday = await boot("matchday");
    play(matchday, HALF_FIELD[0]!, look(matchday));
    matchday.destroy();
    const winter = await boot("christmas");
    play(winter, SCREAMERS[0]!, look(winter));
    winter.dispatch({ type: "SET_REDUCED_MOTION", reducedMotion: true });
    play(winter, HALF_FIELD[0]!, look(winter));
    winter.destroy();
  });
});

it.each(HALF_FIELD)("%s: no frozen copy of the confetti after the clip", async (id) => {
  const stage = await boot("matchday");
  let ticks = 0;
  play(stage, id, () => {
    if (!stage["epilogue"]) return;
    ticks += 1;
    expect(stage["worldFxGraphics"]!.context.instructions).toHaveLength(0);
  });
  expect(ticks).toBeGreaterThan(20);
  stage.destroy();
});

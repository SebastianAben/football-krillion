/** PB05c S11: scene sheets (#13-#15) load behind the first picture; warm-up works in small pieces. */
import { bootMocks, pixi } from "./controllerHarness";
import { readFileSync } from "node:fs";
import { Container, Sprite, Texture } from "pixi.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GOAL_ANIMATIONS, type GoalAnimationId } from "@/contracts/game";
import { HYBRID_SCENES } from "@/engine/stage/hybrid/scenes";
import { HybridDirector } from "@/engine/stage/hybridPixi/hybridDirector";
import { HYBRID_NPC_TEXTURE_KEY_CAP, HybridRenderer } from "@/engine/stage/hybridPixi/hybridRenderer";
import type { SceneLibrary } from "@/engine/stage/hybridPixi/scenes";
import type { LoadedOptionAAtlasSources } from "@/engine/stage/optionAAtlas";
import { PixelBuffer } from "@/engine/stage/pixelArtFactory";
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
const scene = Object.values(HYBRID_SCENES)[0]!;
const library: SceneLibrary = { [scene.clip]: sceneSheets(scene) };

async function boot() {
  let arrive!: (scenes: SceneLibrary) => void;
  load.scenes.mockReturnValue(new Promise<SceneLibrary>((done) => { arrive = done; }));
  bootMocks(atlas);
  const stage = new StadiumStageController({ pauseOnHidden: false, theme: "matchday" });
  await stage.init(document.createElement("div"));
  const settle = async (scenes: SceneLibrary) => {
    arrive(scenes);
    await Promise.resolve();
    await Promise.resolve();
  };
  return { stage, settle };
}
const play = (stage: StadiumStageController, animationId: GoalAnimationId) => stage.dispatch({
  type: "PLAY_ANIMATION", animationId, outcome: GOAL_ANIMATIONS[animationId].outcome,
  pointsAwarded: 0, skinBonusPoints: 0, cosmeticSeed: 42,
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("graphics context restored mid-clip", () => {
  it.each([600, 1300, 2600])("redraws the same picture at %i ms (clip or celebration)", async (ms) => {
    const { stage } = await boot();
    play(stage, "outside_box_edge_half_volley");
    for (let t = 0; t < ms; t += 1000 / 60) pixi.tick({ deltaMS: 1000 / 60, FPS: 60 });
    const look = () => [stage["strikerSprite"], stage["keeperSprite"], stage["ballSprite"]]
      .map((s) => [s!.visible, s!.x, s!.y, s!.scale.x]);
    const before = look();
    stage["onWebGLContextRestored"]();
    expect(look()).toEqual(before);
    stage.destroy();
  });
});

describe("the clock and the settings during a clip", () => {
  const run = (stage: StadiumStageController, ms: number, fps = 60) => {
    for (let t = 0; t < ms; t += 1000 / fps) pixi.tick({ deltaMS: 1000 / fps, FPS: fps });
  };

  it("reduced motion switched on mid-clip stops the camera move", async () => {
    const { stage } = await boot();
    play(stage, "screamer_30_yard_thunderbastard");
    run(stage, 330);
    stage.dispatch({ type: "SET_REDUCED_MOTION", reducedMotion: true });
    const labels = new Set<string | null>();
    for (let i = 0; i < 60; i += 1) {
      pixi.tick({ deltaMS: 1000 / 60, FPS: 60 });
      labels.add(stage.getHybridDebugInfo().cameraLabel);
    }
    expect([...labels]).toEqual(["wide"]);
    stage.destroy();
  });

  it.each([30, 60, 120])("the flash at contact is drawn once at %i fps", async (fps) => {
    const { stage } = await boot();
    const fill = vi.spyOn(stage["edgeFlashGraphics"]!, "fill");
    play(stage, "screamer_30_yard_thunderbastard");
    run(stage, 1500, fps);
    expect(fill.mock.calls.length).toBeGreaterThanOrEqual(1);
    expect(fill.mock.calls.length).toBeLessThanOrEqual(2);
    stage.destroy();
  });

  it.each([
    ["half_field_center_circle_lob", 2900],
    ["half_field_halfway_meteor_strike", 2700],
  ] as const)("%s: the shrug has its volley of three, one ring at a time", async (clip, shrugMs) => {
    for (const reducedMotion of [false, true]) {
      const { stage, settle } = await boot();
      await settle(library);
      const spawn = vi.spyOn(stage as never as { spawnFireworkRing: () => void }, "spawnFireworkRing");
      if (reducedMotion) stage.dispatch({ type: "SET_REDUCED_MOTION", reducedMotion: true });
      play(stage, clip);
      run(stage, shrugMs - 50);
      spawn.mockClear();
      run(stage, 1400);
      expect(spawn).toHaveBeenCalledTimes(reducedMotion ? 0 : 3);
      stage.destroy();
    }
  });

  it("reduced motion switched on during the celebration leaves the stage idle", async () => {
    const { stage, settle } = await boot();
    await settle(library);
    play(stage, "half_field_center_circle_lob");
    for (let i = 0; i < 400 && !stage["epilogue"]; i += 1) run(stage, 16);
    expect(stage["epilogue"]).not.toBeNull();
    stage.dispatch({ type: "SET_REDUCED_MOTION", reducedMotion: true });
    expect(stage.getState().phase).toBe("idle");
    stage.destroy();
  });

  it("one frame without a valid time does not stop the stage", async () => {
    const { stage } = await boot();
    play(stage, "outside_box_top_bins_curler");
    pixi.tick({ deltaMS: NaN, FPS: 0 });
    run(stage, 500);
    expect(stage.getPlayback()).toMatchObject({ status: "playing" });
    expect((stage.getPlayback() as { elapsedMs: number }).elapsedMs).toBeGreaterThan(400);
    stage.destroy();
  });
});

describe("scene sheets load behind the first picture", () => {
  it("the stage is ready and ordinary clips play while they load", async () => {
    const { stage } = await boot();
    expect(stage.getPlayback().status).toBe("idle");
    play(stage, "outside_box_top_bins_curler");
    expect(stage.getPlayback().status).toBe("playing");
    stage.destroy();
  });

  it("a scene clip waits for its sheets, then plays as the scene", async () => {
    const { stage, settle } = await boot();
    play(stage, scene.clip);
    expect(stage.getPlayback().status).toBe("booting");
    await settle(library);
    expect(stage.getPlayback()).toMatchObject({ status: "playing", animationId: scene.clip });
    expect(stage["hybridDirector"]!.sceneActive).toBe(true);
    pixi.tick({ deltaMS: 1000 / 60, FPS: 60 });
    stage.destroy();
  });

  it("a scene clip whose sheets fail plays on the ordinary preset", async () => {
    const { stage, settle } = await boot();
    play(stage, scene.clip);
    await settle({});
    expect(stage.getPlayback().status).toBe("playing");
    expect(stage["hybridDirector"]!.sceneActive).toBe(false);
    stage.destroy();
  });

  it("a reset, a newer clip or leaving the page drops the waiting clip", async () => {
    const reset = await boot();
    play(reset.stage, scene.clip);
    reset.stage.dispatch({ type: "RESET_STAGE" });
    await reset.settle(library);
    expect(reset.stage.getPlayback().status).toBe("idle");
    reset.stage.destroy();

    const newer = await boot();
    play(newer.stage, scene.clip);
    play(newer.stage, "outside_box_top_bins_curler");
    await newer.settle(library);
    expect(newer.stage.getPlayback()).toMatchObject({ animationId: "outside_box_top_bins_curler" });
    newer.stage.destroy();

    const gone = await boot();
    play(gone.stage, scene.clip);
    gone.stage.destroy();
    await gone.settle(library);
    expect(gone.stage.getPlayback().status).toBe("unavailable");
  });
});

describe("warm-up", () => {
  it("stops at its deadline, goes on where it stopped and stays inside the texture budget", () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    const make = () => {
      const world = new Container(), strikerLayer = new Container(), backdrop = new Sprite(), pitch = new Sprite();
      const shadows = new Container(), onPitch = new Container();
      world.addChild(backdrop, pitch, shadows, onPitch, strikerLayer);
      let built = 0;
      const renderer = new HybridRenderer(
        { world, backdrop, pitch, ledPulse: null, shadows, onPitch, strikerLayer, keeper: null, screenOverlay: new Container() },
        { theme: "matchday", skyTopHex: "#0D1729", atlas, textures: { fromBuffer: () => { built += 1; return new Texture(); } } },
      );
      return { renderer, built: () => built };
    };
    const whole = make(), pieces = make();
    const director = new HybridDirector(whole.renderer, () => null);
    director.begin("half_field_halfway_meteor_strike", "striker", 42, false);
    const camera = (director.sample(0), director["camera"]!);
    const actors = director.actorsAt(0, 0, camera);
    const args = [actors, camera, director["state"]!.wideCamera, { primaryHex: "#2476D8" }, { primaryHex: "#C32427" }] as const;
    expect(whole.renderer.prewarm(...args)).toBe(true);
    let calls = 1;
    while (!pieces.renderer.prewarm(...args, 0)) {
      calls += 1;
      expect(calls).toBeLessThan(200);
    }
    expect(whole.built()).toBeGreaterThan(0);
    expect(whole.built()).toBeLessThanOrEqual(HYBRID_NPC_TEXTURE_KEY_CAP * 2);
    expect(pieces.built()).toBe(whole.built());
    director.end();
  });
});

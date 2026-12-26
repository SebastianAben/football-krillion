/** Phase 2 bug hunt, drawing engine: one test per bug that was found and fixed. */
import { bootMocks, headReady, pixi } from "./pb05c/controllerHarness";
import { sceneSheets } from "./pb05c/sceneHarness";
import { decodeShippedRgbaPng } from "./decodeTestPng";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GOAL_ANIMATIONS, type GoalAnimationId } from "@/contracts/game";
import { HYBRID_SCENES } from "@/engine/stage/hybrid/scenes";
import { PixelBuffer } from "@/engine/stage/pixelArtFactory";
import { StadiumStageController } from "@/engine/stage/stadiumStageController";
import { SKIN_ROSTER } from "@/repositories/local/skinRoster";
import { scene15Face } from "@/engine/stage/hybridPixi/scenes/scene15";
import { hasBeak } from "@/engine/stage/skinAppearance";
import { HYBRID_NPC_TEXTURE_KEY_CAP } from "@/engine/stage/hybridPixi/hybridRenderer";

const base = "public/art/sprites/option-a/";
const json = (name: string) => JSON.parse(readFileSync(`${base}${name}.json`, "utf8"));
const sheet = (name: string) => {
  const png = decodeShippedRgbaPng(`${base}${name}.png`);
  return new PixelBuffer(png.width, png.height, png.data);
};

function makeSources() {
  return {
    manifest: json("atlas-manifest"),
    strikerSheet: sheet("striker-option-a-sheet"),
    bearSheet: sheet("bear-option-a-sheet"),
    keeperSheet: sheet("keeper-option-a-sheet"),
    kneeSlideSheet: sheet("knee-slide"),
    backflipSheet: sheet("backflip"),
  };
}

function mockPublicJsonFetch() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL) => {
      const url = String(input);
      if (url.startsWith("/art/") && url.endsWith(".json")) {
        const text = readFileSync("public" + url, "utf8");
        return { ok: true, json: async () => JSON.parse(text) };
      }
      return { ok: false, json: async () => ({}) };
    })
  );
}

const scenesReady = (stage: StadiumStageController) =>
  vi.waitFor(() => {
    if (stage["scenesLoading"]) throw new Error("scenes still loading");
  }, { interval: 1, timeout: 5000 });

const byId = (id: string) => SKIN_ROSTER.find((s) => s.id === id)!;
const playmaker = byId("fixture-skin-direct-player");
const wildcat = byId("fixture-skin-mascot-crossover");
const imp = byId("fixture-skin-team-entity");
const penguin = byId("skin-penguin");
const redHeron = byId("skin-red-heron");
const dinoBlast = byId("skin-dino-blast");

function playCmd(clip: GoalAnimationId) {
  return {
    type: "PLAY_ANIMATION" as const,
    animationId: clip,
    outcome: GOAL_ANIMATIONS[clip].outcome,
    pointsAwarded: 0,
    skinBonusPoints: 0,
    cosmeticSeed: 42,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Phase 2 engine bugs", () => {
  it("a clip asked for while a new skin waits starts with that skin's head and signature", async () => {
    bootMocks(makeSources());
    mockPublicJsonFetch();
    const stage = new StadiumStageController({
      pauseOnHidden: false,
      theme: "matchday",
      reducedMotion: false,
      equippedSkinId: playmaker.id,
      equippedRig: playmaker.rig,
    });
    await stage.init(document.createElement("div"));
    await headReady(stage);
    await scenesReady(stage);

    stage.dispatch(playCmd("outside_box_top_bins_curler"));
    pixi.tick({ deltaMS: 1000 / 60, FPS: 60 });

    // Switch skin to Wildcat mid-clip -> deferred into pendingSkin.
    stage.dispatch({ type: "SET_SKIN", skinId: wildcat.id, rig: wildcat.rig });
    expect(stage["pendingSkin"]).not.toBeNull();

    // Start clip 2 (#10) while clip 1 is still active.
    stage.dispatch(playCmd("screamer_30_yard_thunderbastard"));

    expect(stage["activeAnimation"]).toBeNull();
    expect(stage["pendingAnimation"]).not.toBeNull();
    await headReady(stage);
    expect(stage["optionAAtlas"]?.mascot?.head).toBe("wildcat");
    expect(stage["activeAnimation"]?.animationId).toBe("screamer_30_yard_thunderbastard");
    expect(stage["activeAnimation"]?.celebrationPlan?.id).toBe("paw_swipe");
    stage.destroy();
  }, 30_000);

  it("reduced motion switched on during a clip leaves no destroyed texture on screen (120 Hz)", async () => {
    bootMocks(makeSources());
    mockPublicJsonFetch();
    const stage = new StadiumStageController({
      pauseOnHidden: false,
      theme: "matchday",
      reducedMotion: false,
      equippedSkinId: wildcat.id,
      equippedRig: wildcat.rig,
    });
    await stage.init(document.createElement("div"));
    await headReady(stage);
    await scenesReady(stage);

    stage.dispatch(playCmd("outside_box_top_bins_curler"));
    for (let i = 0; i < 10; i += 1) pixi.tick({ deltaMS: 1000 / 60, FPS: 60 });

    const renderer = stage["hybridRenderer"]!;
    const visibleBefore = renderer.drawnActors.map((a) => a.body).filter((s) => s.visible);
    expect(visibleBefore.length).toBeGreaterThan(0);

    stage.dispatch({ type: "SET_REDUCED_MOTION", reducedMotion: true });

    // A 120 Hz frame runs no simulation step, but it does empty the destroy queue.
    pixi.tick({ deltaMS: 8.33, FPS: 120 });

    const destroyedStillBound = visibleBefore.filter((s) => s.visible && s.texture.destroyed);
    stage.destroy();

    expect(destroyedStillBound).toEqual([]);
  }, 30_000);

  it("reduced motion switched on while paused keeps the scene and removes the rainbow trail", async () => {
    bootMocks(makeSources());
    mockPublicJsonFetch();
    const scenes = Object.fromEntries(Object.values(HYBRID_SCENES).map((s) => [s.clip, sceneSheets(s)]));
    const stage = new StadiumStageController({
      pauseOnHidden: false,
      theme: "matchday",
      reducedMotion: false,
      equippedSkinId: wildcat.id,
      equippedRig: wildcat.rig,
    });
    await stage.init(document.createElement("div"));
    await headReady(stage);
    await scenesReady(stage);
    stage["plainScenes"] = scenes;
    stage["dressSceneLibrary"]();

    stage.dispatch(playCmd("outside_box_top_bins_curler"));
    for (let i = 0; i < 20; i += 1) pixi.tick({ deltaMS: 1000 / 60, FPS: 60 });
    const trail = stage["skinFxGraphics"]!;
    const instructionsBefore = trail.context.instructions.length;
    expect(instructionsBefore).toBeGreaterThan(0);

    stage.dispatch({ type: "SET_PAUSED", paused: true });
    stage.dispatch({ type: "SET_REDUCED_MOTION", reducedMotion: true });
    expect(trail.context.instructions.length).toBe(0);

    stage.dispatch({ type: "SET_PAUSED", paused: false });
    stage.dispatch({ type: "SET_REDUCED_MOTION", reducedMotion: false });
    stage.dispatch(playCmd("half_field_halfway_meteor_strike"));
    for (let i = 0; i < 10; i += 1) pixi.tick({ deltaMS: 1000 / 60, FPS: 60 });
    const sceneRendererBefore = stage["hybridRenderer"]!["scene"]!;
    expect(sceneRendererBefore["pool"].some((s) => s.visible)).toBe(true);

    stage.dispatch({ type: "SET_PAUSED", paused: true });
    stage.dispatch({ type: "SET_REDUCED_MOTION", reducedMotion: true });
    const sceneRendererAfter = stage["hybridRenderer"]!["scene"]!;
    expect(sceneRendererAfter["pool"].some((s) => s.visible)).toBe(true);

    stage.destroy();
  }, 30_000);

  it("two stages do not disturb each other's rainbow trail", async () => {
    bootMocks(makeSources());
    mockPublicJsonFetch();
    const stageA = new StadiumStageController({
      pauseOnHidden: false,
      theme: "matchday",
      reducedMotion: false,
      equippedSkinId: wildcat.id,
      equippedRig: wildcat.rig,
    });
    const stageB = new StadiumStageController({
      pauseOnHidden: false,
      theme: "matchday",
      reducedMotion: false,
      equippedSkinId: wildcat.id,
      equippedRig: wildcat.rig,
    });
    await stageA.init(document.createElement("div"));
    await stageB.init(document.createElement("div"));
    await headReady(stageA);
    await headReady(stageB);
    await scenesReady(stageA);
    await scenesReady(stageB);

    stageA.dispatch(playCmd("outside_box_top_bins_curler"));
    for (let i = 0; i < 20; i += 1) stageA["handleTickBound"]({ deltaMS: 1000 / 60, FPS: 60 } as never);
    expect(stageA["skinFxGraphics"]!.context.instructions.length).toBeGreaterThan(0);

    stageB.dispatch(playCmd("tap_in_back_post"));
    let aTrailFramesWhileBRuns = 0;
    for (let i = 0; i < 20; i += 1) {
      stageA["handleTickBound"]({ deltaMS: 1000 / 60, FPS: 60 } as never);
      if (stageA["skinFxGraphics"]!.context.instructions.length > 0) aTrailFramesWhileBRuns += 1;
      stageB["handleTickBound"]({ deltaMS: 1000 / 60, FPS: 60 } as never);
    }

    stageA.destroy();
    stageB.destroy();

    expect(aTrailFramesWhileBRuns).toBeGreaterThan(10);
  }, 30_000);

  it("a mascot head that loads while the stage is paused is drawn", async () => {
    bootMocks(makeSources());
    mockPublicJsonFetch();
    const stage = new StadiumStageController({
      pauseOnHidden: false,
      theme: "matchday",
      reducedMotion: false,
      equippedSkinId: playmaker.id,
      equippedRig: playmaker.rig,
    });
    await stage.init(document.createElement("div"));
    await headReady(stage);
    await scenesReady(stage);

    const renderSpy = vi.spyOn(stage["app"]!, "render");
    stage.dispatch({ type: "SET_PAUSED", paused: true });
    renderSpy.mockClear();

    stage.dispatch({ type: "SET_SKIN", skinId: wildcat.id, rig: wildcat.rig });
    expect(renderSpy).toHaveBeenCalledTimes(1);
    expect(stage["optionAAtlas"]?.mascot?.head ?? "human").toBe("human");
    renderSpy.mockClear();

    await headReady(stage);
    expect(stage["optionAAtlas"]?.mascot?.head).toBe("wildcat");
    expect(stage["app"]!.ticker.started).toBe(false);
    expect(renderSpy).toHaveBeenCalledTimes(1);

    stage.destroy();
  }, 30_000);

  it("a clip that waits for art starts at once when the skin changes to one whose art cannot load", async () => {
    bootMocks(makeSources());
    mockPublicJsonFetch();
    const stage = new StadiumStageController({
      pauseOnHidden: false,
      theme: "matchday",
      reducedMotion: false,
      equippedSkinId: playmaker.id,
      equippedRig: playmaker.rig,
    });
    await stage.init(document.createElement("div"));
    await headReady(stage);
    await scenesReady(stage);

    stage["missingHeads"].add("imp");
    stage.dispatch({ type: "SET_SKIN", skinId: wildcat.id, rig: wildcat.rig });
    expect(stage["skinArtLoading"]).toBe("wildcat");

    stage.dispatch(playCmd("tap_in_back_post"));
    expect(stage["activeAnimation"]).toBeNull();
    stage.dispatch({ type: "SET_SKIN", skinId: imp.id, rig: imp.rig });
    expect(stage["skinArtLoading"]).toBeNull();
    expect(stage["activeAnimation"]?.animationId).toBe("tap_in_back_post");

    stage.destroy();
  }, 30_000);

  it("the selfie of #15 draws only eyes on a beak", () => {
    expect(hasBeak(penguin.rig)).toBe(true);
    expect(hasBeak(redHeron.rig)).toBe(true);

    for (const pose of ["n_cross", "n_side", "n_front", "p_reach", "p_pose", "p_vee", "p_vee1"]) {
      const pixels = scene15Face(pose, "striker", "grin", 1, true);
      expect(pixels.length).toBeGreaterThan(0);
      const mouthPixels = pixels.filter(([, , , , hex]) => hex === "#54161F" || hex === "#FAFAE0");
      expect(mouthPixels, `pose ${pose}`).toEqual([]);
    }
  });

  it("#15 keeps its own celebration: no belly slide sound during the selfie", async () => {
    bootMocks(makeSources());
    mockPublicJsonFetch();
    const scenes = Object.fromEntries(Object.values(HYBRID_SCENES).map((s) => [s.clip, sceneSheets(s)]));
    const cues: string[] = [];
    const stage = new StadiumStageController({
      pauseOnHidden: false,
      theme: "matchday",
      reducedMotion: false,
      equippedSkinId: penguin.id,
      equippedRig: penguin.rig,
      onAnimationEvent: (e) => { if (e.type === "cue" && e.cueId) cues.push(e.cueId); },
    });
    await stage.init(document.createElement("div"));
    await headReady(stage);
    await scenesReady(stage);
    stage["plainScenes"] = scenes;
    stage["dressSceneLibrary"]();

    stage.dispatch(playCmd("half_field_no_look_rabona_wonder"));
    expect(stage["activeAnimation"]?.celebrationPlan?.source).toBe("generic");
    for (let i = 0; i < 320 && stage.getHybridDebugInfo().active; i += 1) {
      pixi.tick({ deltaMS: 1000 / 60, FPS: 60 });
    }
    stage.destroy();

    expect(cues.length).toBeGreaterThan(0);
    expect(cues).not.toContain("turf_slide");
  }, 30_000);

  it("dust thrown up just before the end of #12 fades during the epilogue", async () => {
    bootMocks(makeSources());
    mockPublicJsonFetch();
    const stage = new StadiumStageController({
      pauseOnHidden: false,
      theme: "matchday",
      reducedMotion: false,
      equippedSkinId: dinoBlast.id,
      equippedRig: dinoBlast.rig,
    });
    await stage.init(document.createElement("div"));
    await headReady(stage);
    await scenesReady(stage);

    // #12: reactionAtMs = 1800, durationMs = 2700.
    // dino_stomp 3rd stomp dust at atMs = 850 => 2650ms (50ms before epilogue!).
    stage.dispatch(playCmd("screamer_banana_trivela_rocket"));
    expect(stage["activeAnimation"]?.celebrationPlan?.id).toBe("dino_stomp");
    for (let i = 0; i < 180 && !stage["epilogue"]; i += 1) pixi.tick({ deltaMS: 1000 / 60, FPS: 60 });
    expect(stage["epilogue"]).not.toBeNull();
    const dustCountAtStart = stage["spriteFxInstances"].length;
    expect(dustCountAtStart).toBeGreaterThan(0);

    for (let i = 0; i < 30; i += 1) pixi.tick({ deltaMS: 1000 / 60, FPS: 60 });
    expect(stage["epilogue"]).not.toBeNull();
    expect(stage["spriteFxInstances"]).toEqual([]);

    stage.destroy();
  }, 30_000);

  it("memory caches stay bounded over 16 clips across different skins", async () => {
    bootMocks(makeSources());
    mockPublicJsonFetch();
    const stage = new StadiumStageController({
      pauseOnHidden: false,
      theme: "matchday",
      reducedMotion: false,
      equippedSkinId: playmaker.id,
      equippedRig: playmaker.rig,
    });
    await stage.init(document.createElement("div"));
    await headReady(stage);
    await scenesReady(stage);

    const clips: GoalAnimationId[] = [
      "tap_in_back_post",
      "inside_box_near_post_drive",
      "outside_box_top_bins_curler",
      "screamer_30_yard_thunderbastard",
    ];
    for (let i = 0; i < 16; i += 1) {
      const s = SKIN_ROSTER[i % SKIN_ROSTER.length]!;
      stage.dispatch({ type: "SET_SKIN", skinId: s.id, rig: s.rig });
      await headReady(stage);
      stage.dispatch(playCmd(clips[i % clips.length]!));
      for (let t = 0; t < 260 && stage.getHybridDebugInfo().active; t += 1) {
        pixi.tick({ deltaMS: 1000 / 60, FPS: 60 });
      }
      // Idle frames to trigger drainDestroyQueue
      for (let t = 0; t < 40; t += 1) pixi.tick({ deltaMS: 1000 / 60, FPS: 60 });
      expect(stage["optionAStrikerCache"]!.size).toBeLessThanOrEqual(2);
      expect(stage["hybridRenderer"]!.stats.npcTextureKeys).toBeLessThanOrEqual(HYBRID_NPC_TEXTURE_KEY_CAP);
    }
    stage.destroy();
  }, 60_000);
});

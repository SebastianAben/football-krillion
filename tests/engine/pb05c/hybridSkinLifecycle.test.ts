/** PB05c S10. Drive the same paused Locker Room and playback commands as the live stage. */
import { isBearRig } from "@/engine/stage/skinAppearance";
import { bootMocks, headReady, pixi } from "./controllerHarness";
import { Sprite, Texture, type Container } from "pixi.js";
import { buildNpcKitRamps } from "@/engine/stage/gimmicks/npcSpriteFactory";
import { kitColourDistance, kitNeedsDarkNumber, pickRivalKit, RIVAL_KIT_MIN_DISTANCE } from "@/engine/stage/hybrid/rivalKit";
import { HybridRenderer, PIXEL_BUFFER_TEXTURES } from "@/engine/stage/hybridPixi/hybridRenderer";
import { ShirtNumberGlyphs } from "@/engine/stage/hybridPixi/shirtNumberLayer";
import { FRONT_FACING_OPTION_A_FRAMES, type OptionAStrikerFrameId } from "@/engine/stage/optionAFrameTimeline";
import { isOptionAStripedKit } from "@/engine/stage/optionAAtlas";
import { hexToNumber } from "@/engine/stage/stagePalette";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GOAL_ANIMATIONS, type GoalAnimationId } from "@/contracts/game";
import { HYBRID_SCENES } from "@/engine/stage/hybrid/scenes";
import type { LoadedOptionAAtlasSources } from "@/engine/stage/optionAAtlas";
import { PixelBuffer } from "@/engine/stage/pixelArtFactory";
import { StadiumStageController } from "@/engine/stage/stadiumStageController";
import { SKIN_ROSTER as skins } from "@/repositories/local/skinRoster";
import { decodeShippedRgbaPng } from "../decodeTestPng";
import { sceneSheets } from "./sceneHarness";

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
  kneeSlideSheet: sheet("knee-slide"),
  strikerSmall: {
    sheet: sheet("striker-small"),
    manifest: JSON.parse(readFileSync(base + "striker-small.json", "utf8")),
  },
};
const scenes = Object.fromEntries(Object.values(HYBRID_SCENES).map(scene => [scene.clip, sceneSheets(scene)]));
const tick = () => pixi.tick({ deltaMS: 1000 / 60, FPS: 60 });
type Skin = typeof skins[number];

async function boot() {
  bootMocks(atlas);
  const stage = new StadiumStageController({ pauseOnHidden: false, theme: "matchday" });
  await stage.init(document.createElement("div"));
  stage["plainScenes"] = stage["sceneLibrary"] = scenes;
  return stage;
}

function equip(stage: StadiumStageController, skin: Skin) {
  stage.dispatch({ type: "SET_SKIN", skinId: skin.id, rig: skin.rig });
}

function play(stage: StadiumStageController, animationId: GoalAnimationId) {
  stage.dispatch({
    type: "PLAY_ANIMATION", animationId, outcome: GOAL_ANIMATIONS[animationId].outcome,
    pointsAwarded: 0, skinBonusPoints: 0, cosmeticSeed: 42,
  });
  expect(stage.getHybridDebugInfo().active).toBe(true);
  expect(stage["hybridDirector"]!.sceneActive).toBe(Boolean(HYBRID_SCENES[animationId]));
}

function checkDrawn(node: Container) {
  if (!node.visible) return;
  if (node instanceof Sprite) {
    const t = node.texture;
    if (t === Texture.EMPTY || t.destroyed || !t.source || t.source.destroyed) {
      throw new Error(`Invalid texture on ${node.label} in ${node.parent?.label}`);
    }
  }
  node.children.forEach(checkDrawn);
}

function checkIdle(stage: StadiumStageController, skin: Skin) {
  expect(stage.getState().equippedSkinId).toBe(skin.id);
  const bear = isBearRig(skin.rig);
  const set = stage["optionAStrikerCache"]!.getOrBuild(skin.rig, false);
  expect(set.body).toBe(bear ? "bear" : "striker");
  const striker = stage["strikerSprite"]!;
  expect(striker.visible).toBe(true);
  expect(striker.texture).toBe(set.getFrame("idle_0"));
  const theme = stage["themeTextures"]!;
  expect(stage["strikerShadowSprite"]!.texture).toBe(bear ? theme.strikerShadowBear : theme.strikerShadowHuman);
  checkDrawn(stage["sceneRoot"]!);
}

// Read the actual pixel buffers handed to Pixi, including native scene sheets and number overlays.
function trackTextures() {
  const buffers = new Map<Texture, PixelBuffer>();
  const build = PIXEL_BUFFER_TEXTURES.fromBuffer;
  vi.spyOn(PIXEL_BUFFER_TEXTURES, "fromBuffer").mockImplementation(buf => {
    const texture = build(buf);
    buffers.set(texture, buf);
    return texture;
  });
  return buffers;
}

function wears(buf: PixelBuffer, primaryHex: string) {
  const ramp = new Set(buildNpcKitRamps({ primaryHex }).shirt.map(hexToNumber));
  const d = buf.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] && ramp.has((d[i]! << 16) | (d[i + 1]! << 8) | d[i + 2]!)) return true;
  }
  return false;
}

afterEach(() => { vi.restoreAllMocks(); });

describe("PB05c S10 hybrid skins", () => {
  it.each(skins)("keeps $category through a paused epilogue and applies the last skin and theme at rest", async skin => {
    const stage = await boot();
    try {
      equip(stage, skin);
      await headReady(stage);
      play(stage, "half_field_no_look_rabona_wonder");
      for (let i = 0; i < 240 && !stage["epilogue"]; i++) tick();
      expect(stage["epilogue"]).toBeTruthy();
      stage.dispatch({ type: "SET_PAUSED", paused: true });
      const next = skins[(skins.indexOf(skin) + 1) % skins.length]!;
      equip(stage, next);
      expect(stage.getState().equippedSkinId).toBe(skin.id);
      stage.dispatch({ type: "SET_THEME", theme: "christmas" });
      expect(stage.getState().theme).toBe("matchday");
      expect(stage["hybridDirector"]!.sceneActive).toBe(true);
      stage.dispatch({ type: "SET_PAUSED", paused: false });
      for (let i = 0; i < 70 && stage["epilogue"]; i++) tick();
      expect(stage.getState()).toMatchObject({ phase: "idle", equippedSkinId: next.id, theme: "christmas" });
    } finally {
      stage.destroy();
    }
  });

  it.each(skins)("plays $category on the regular, small and T5 sheets before changing the whole team", async skin => {
    const stage = await boot();
    const buffers = trackTextures();
    const render = vi.spyOn(HybridRenderer.prototype, "render");
    const glyphs = new ShirtNumberGlyphs();
    const rig = skin.rig;
    const bear = isBearRig(skin.rig);
    const team = [rig.jerseyPrimaryHex];
    if (isOptionAStripedKit(rig)) team.push(rig.jerseySecondaryHex);
    const rival = pickRivalKit(team);
    for (const hex of team) expect(kitColourDistance(hex, rival.primaryHex)).toBeGreaterThanOrEqual(RIVAL_KIT_MIN_DISTANCE);
    const next = skins[(skins.indexOf(skin) + 1) % skins.length]!;
    try {
      for (const clip of [
        "tap_in_back_post", "tap_in_goal_line_walk_in", "outside_box_top_bins_curler",
        "half_field_center_circle_lob", "half_field_halfway_meteor_strike", "half_field_no_look_rabona_wonder",
      ] as const) {
        equip(stage, skin);
        await headReady(stage);
        checkIdle(stage, skin);
        play(stage, clip);
        const seen = new Set<Texture>();
        const teams = new Set<string>();
        let numbered = false;
        let strikerDrawn = false;
        for (let i = 0; i < 300 && stage.getHybridDebugInfo().active; i++) {
          if (i === 12) {
            equip(stage, next);
            stage.dispatch({ type: "SET_PAUSED", paused: true });
            skins.forEach(s => equip(stage, s));
            equip(stage, skin);
            equip(stage, next);
            checkDrawn(stage["sceneRoot"]!);
            stage.dispatch({ type: "SET_PAUSED", paused: false });
          }
          checkDrawn(stage["sceneRoot"]!);
          expect(stage.getState().equippedSkinId).toBe(skin.id);
          const renderer = stage["hybridRenderer"]!;
          const frame = render.mock.calls.at(-1)![0];
          expect(frame.teamKit.primaryHex).toBe(rig.jerseyPrimaryHex);
          expect(frame.rivalKit?.primaryHex).toBe(rival.primaryHex);
          const host = stage["strikerSprite"]!;
          const scene = renderer["scene"]?.["context"];
          if (scene) {
            expect(host.visible).toBe(false);
            expect(scene.rigSpec).toBe(rig);
            if (scene.strikerSprite) {
              expect(scene.striker!.key.startsWith(bear ? "bear:" : "striker:")).toBe(true);
              expect(scene.strikerSprite.scale.x).toBeGreaterThan(0);
              if (!strikerDrawn) strikerDrawn = wears(buffers.get(scene.strikerSprite.texture)!, rig.jerseyPrimaryHex);
            }
          } else {
            expect(host.visible).toBe(true);
            expect(frame.striker!.isBear).toBe(bear);
            if (FRONT_FACING_OPTION_A_FRAMES.has(frame.striker!.frameId as OptionAStrikerFrameId)) {
              expect(frame.striker!.mirror).toBe(false);
            }
            const cache = stage["optionAStrikerCache"]!;
            if (clip === "tap_in_goal_line_walk_in") {
              const small = frame.striker!.small!;
              expect(host.texture).toBe(cache.getOrBuildSmall(rig)!.getFrame(small.frame));
              expect(host.scale.x).toBe(1);
            } else if (i === 0) {
              const selection = frame.striker!;
              expect(host.texture).toBe(cache.getOrBuild(rig, selection.mirror).getFrame(selection.frameId as OptionAStrikerFrameId));
            }
            strikerDrawn = true;
          }
          for (const actor of renderer.drawnActors) {
            if (actor.team !== "mate" && actor.team !== "rival") continue;
            // The referee is drawn with the rivals but keeps his own kit.
            if (frame.actors.find(a => a.id === actor.id)!.role === "referee") continue;
            const mate = actor.team === "mate";
            const hex = mate ? rig.jerseyPrimaryHex : rival.primaryHex;
            if (!seen.has(actor.body.texture)) {
              expect(wears(buffers.get(actor.body.texture)!, hex), `${clip} ${actor.id} ${i}`).toBe(true);
              seen.add(actor.body.texture);
              teams.add(actor.team);
            }
            if (!actor.number) continue;
            const n = frame.numbers.get(actor.id);
            if (mate) expect(n, `${clip} ${actor.id}`).not.toBe(rig.jerseyNumber);
            expect(actor.number.scale.x).toBe(1);
            expect(buffers.get(actor.number.texture)!.data).toEqual(glyphs.glyphFor(actor.bucket, n!, kitNeedsDarkNumber(hex))!.data);
            numbered = true;
          }
          tick();
        }
        expect(strikerDrawn).toBe(true);
        expect(teams).toEqual(new Set(["mate", "rival"]));
        if (clip === "tap_in_back_post") expect(numbered).toBe(true);
        checkIdle(stage, next);
      }
    } finally {
      stage.destroy();
    }
    expect([...buffers.keys()].every(t => t.destroyed)).toBe(true);
  }, 60000);

  it("the keeper changes into violet for a teal skin, idle and in every kind of clip, and back again", async () => {
    const stage = await boot();
    const buffers = trackTextures();
    const human = skins.find(s => s.category !== "animal_jersey")!;
    const teal = { ...human, id: "teal-test", rig: { ...human.rig, jerseyLayer: "plain", jerseyPrimaryHex: "#1FA79A" } } as Skin;
    try {
      equip(stage, human);
      expect(stage["keeperKit"]).toBeNull();
      const own = stage["optionAKeeperAtlas"]!;
      equip(stage, teal);
      expect(stage["keeperKit"]).toBe("violet");
      expect(own.sheetSource.destroyed).toBe(true);
      checkDrawn(stage["sceneRoot"]!);
      for (const [clip, violet] of [["tap_in_back_post", true], ["half_field_no_look_rabona_wonder", true], ["tap_in_back_post", false]] as const) {
        equip(stage, violet ? teal : human);
        buffers.clear();
        play(stage, clip);
        for (let i = 0; i < 40; i++) tick();
        checkDrawn(stage["sceneRoot"]!);
        expect([...buffers.values()].some(buf => wears(buf, "#7D26F0")), clip).toBe(violet);
        stage.dispatch({ type: "RESET_STAGE" });
      }
      expect(stage["keeperKit"]).toBeNull();
      checkDrawn(stage["sceneRoot"]!);
    } finally {
      stage.destroy();
    }
  }, 60000);
});

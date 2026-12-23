import { readFileSync } from "node:fs";
import { Container, Sprite, Texture, TextureSource } from "pixi.js";
import { PixelBuffer } from "@/engine/stage/pixelArtFactory";
import type { HybridScene } from "@/engine/stage/hybrid/scenes/types";
import type { HybridRigKind, ReducedMotionCameraPolicy } from "@/engine/stage/hybrid/types";
import { runHybridClipHarness, type SceneActorDraw } from "@/engine/stage/hybrid/constraintHarness";
import { HybridDirector } from "@/engine/stage/hybridPixi/hybridDirector";
import { HybridRenderer } from "@/engine/stage/hybridPixi/hybridRenderer";
import type { SceneSheets } from "@/engine/stage/hybridPixi/scenes";
import { decodeShippedRgbaPng } from "../decodeTestPng";
import type { ClipSquadSpec } from "@/engine/stage/hybrid/squadTypes";
import manifest from "../../../public/art/sprites/option-a/atlas-manifest.json";

const base = "public/art/sprites/option-a/";
function pixels(name: string) {
  const png = decodeShippedRgbaPng(base + name + ".png");
  return new PixelBuffer(png.width, png.height, png.data);
}
export function sceneSheets({ sheet }: HybridScene): SceneSheets {
  const meta = (name: string) => JSON.parse(readFileSync(base + sheet + "-" + name + ".json", "utf8"));
  const striker = meta("striker");
  return {
    striker,
    keeper: meta("keeper"),
    heights: [...new Set(Object.keys(striker).map((k) => Number(k.split(":")[1])))],
    strikerSheet: pixels(sheet + "-striker"),
    keeperSheet: pixels(sheet + "-keeper"),
  };
}

export function measureScene(
  scene: HybridScene,
  geometry: SceneSheets,
  rig: HybridRigKind,
  reducedMotion: boolean,
  policy: ReducedMotionCameraPolicy,
  exceptions: Partial<ClipSquadSpec> = {},
) {
  const world = new Container(),
    backdrop = new Sprite(),
    pitch = new Sprite(),
    shadows = new Container(),
    behindGoal = new Container(),
    onPitch = new Container(),
    strikerLayer = new Container(),
    screenOverlay = new Container();
  world.addChild(backdrop, pitch, shadows, behindGoal, onPitch, strikerLayer);
  onPitch.sortableChildren = true;
  const dazed = new Texture({ source: new TextureSource({ width: 13, height: 13 }) });
  const renderer = new HybridRenderer(
    {
      world,
      backdrop,
      pitch,
      shadows,
      behindGoal,
      onPitch,
      strikerLayer,
      screenOverlay,
      keeper: null,
      ledPulse: null,
    },
    {
      scenes: { [scene.clip]: geometry },
      hostIcon: (id) => (id === "dazed" ? dazed : null),
      theme: "matchday",
      skyTopHex: "#111111",
      atlas: {
        manifest: manifest as never,
        keeperSheet: pixels("keeper-option-a-sheet"),
        strikerSheet: geometry.strikerSheet,
        bearSheet: geometry.strikerSheet,
      },
      textures: {
        fromBuffer(buf) {
          return new Texture({ source: new TextureSource({ width: buf.width, height: buf.height }) });
        },
      },
    },
  );
  const director = new HybridDirector(renderer, () => null);
  director.settings = { ...director.settings, reducedMotionPolicy: policy };
  director.begin(scene.clip, rig, 42, reducedMotion);
  if (!director.sceneActive) throw new Error("Scene did not start");
  function draw(ms: number) {
    const sample = director.sample(ms);
    director.apply(sample, ms, { keeperOverrideActive: false, windowBottom: 360, worldOffset: { x: 0, y: 0 } });
    const bodies = new Map<string, SceneActorDraw>();
    for (const { id, rect, body, number, lod, drawScale, icon } of renderer.drawnActors)
      bodies.set(id, {
        left: rect.x,
        top: rect.y,
        right: rect.x + rect.w,
        bottom: rect.y + rect.h,
        lod,
        drawScale,
        mirrored: body.scale.x <= 0 || (!!number && number.scale.x <= 0),
        zIndex: body.zIndex,
        icon: icon
          ? { left: icon.x, top: icon.y, right: icon.x + icon.width, bottom: icon.y + icon.height }
          : undefined,
      });
    const icons = renderer.sceneIcons.map((icon) => ({
      left: icon.x,
      top: icon.y,
      right: icon.x + icon.width,
      bottom: icon.y + icon.height,
    }));
    return { bodies, icons };
  }
  try {
    return runHybridClipHarness({
      rig,
      reducedMotion,
      policy,
      spec: {
        clip: scene.clip,
        layout: "halfway",
        actors: [],
        dollyContainment: "fly_past",
        gimmick: null,
        placeholderShirtNumbers: { mate: [], rival: [] },
        ...exceptions,
      },
      providers: { scene: { geometry, draw } },
    });
  } finally {
    director.end();
    renderer.destroy();
    dazed.destroy(true);
    world.destroy({ children: true });
    screenOverlay.destroy({ children: true });
  }
}

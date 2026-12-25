/**
 * PB06 / PRD §5.1a on the real renderer: every rear pose shows its number from b44 up, unscaled and
 * unmirrored, and the digits sit on the shirt at every size the body is resampled to. Every clip
 * numbers all its players from behind.
 */
import { Container, Sprite, Texture } from "pixi.js";
import { describe, expect, it, vi } from "vitest";
import manifest from "../../../public/art/sprites/option-a/atlas-manifest.json";
import { decodeShippedRgbaPng } from "../decodeTestPng";
import { GOAL_ANIMATION_LIST } from "@/contracts/game";
import { SYNTHETIC_FIXTURE_SKINS } from "@/repositories/local/syntheticFixtures";
import { buildNpcKitRamps } from "@/engine/stage/gimmicks/npcSpriteFactory";
import { NPC_REAR_VIEW_POSES } from "@/engine/stage/gimmicks/npcRearViewPoses";
import { shirtNumberRoster } from "@/engine/stage/hybrid/shirtNumberRoster";
import { HybridRenderer, type HybridRenderActor } from "@/engine/stage/hybridPixi/hybridRenderer";
import { HybridDirector } from "@/engine/stage/hybridPixi/hybridDirector";
import type { LoadedOptionAAtlasSources } from "@/engine/stage/optionAAtlas";
import { PixelBuffer } from "@/engine/stage/pixelArtFactory";

const sheet = (name: string) => {
  const d = decodeShippedRgbaPng(`public/art/sprites/option-a/${name}.png`);
  return new PixelBuffer(d.width, d.height, d.data);
};
const atlas = {
  manifest, strikerSheet: sheet("striker-option-a-sheet"), bearSheet: sheet("bear-option-a-sheet"),
  keeperSheet: sheet("keeper-option-a-sheet"), npcPassSheet: sheet("npc-pass"), npcShootSheet: sheet("npc-shoot"),
} as unknown as LoadedOptionAAtlasSources;

function makeRenderer() {
  const world = new Container();
  const [backdrop, pitch, shadows, onPitch, strikerLayer] = [new Sprite(), new Sprite(), new Container(), new Container(), new Container()];
  world.addChild(backdrop, pitch, shadows, onPitch, strikerLayer);
  const buffers = new Map<Texture, PixelBuffer>();
  const renderer = new HybridRenderer(
    { world, backdrop, pitch, ledPulse: null, shadows, onPitch, strikerLayer, keeper: null, screenOverlay: new Container() },
    {
      theme: "matchday", skyTopHex: "#000000", atlas,
      textures: { fromBuffer: (b) => {
        const texture = new Texture({ frame: { x: 0, y: 0, width: b.width, height: b.height } as never });
        buffers.set(texture, b);
        return texture;
      } },
    },
  );
  // No 2D canvas here: the pitch surface is out of scope.
  (renderer as unknown as { renderPitchAndBackdrop: () => void }).renderPitchAndBackdrop = () => {};
  return { renderer, buffers };
}

const KIT = "#E84C3D";

describe("PB06 shirt-number layer", () => {
  it.each(NPC_REAR_VIEW_POSES)("%s: digits sit on the shirt from b44 to b96, at every body scale", (pose) => {
    const { renderer, buffers } = makeRenderer();
    const shirt = new Set(buildNpcKitRamps({ primaryHex: KIT }).shirt.map((h) => parseInt(h.slice(1), 16)));
    const camera = { camX: 0, camY: 3, camZ: 10, focalLength: 400, horizonY: 120, presetLabel: "wide" as const, dollyU: 0 };
    const shares = new Map<number, number[]>();
    for (let zM = 6; zM > -60; zM -= 0.12) {
      const actor = {
        kind: "squad", id: "a", team: "mate", xM: 0, zM, pose, back: true, mirror: true, liftPx: 0, squash: [0, 0],
        face: "none", icon: null, iconSizePx: 0, skinToneIdx: 0, hairToneIdx: 0, rearView: true,
      } as unknown as HybridRenderActor;
      renderer.render({
        camera, wideCamera: camera, actors: [actor], strikerZ: 500, keeper: null, numbers: new Map([["a", 28]]),
        teamKit: { primaryHex: KIT }, nowMs: 0, frozen: false, cut: false, windowBottom: 360,
      });
      const d = renderer.drawnActors[0];
      if (!d) continue;
      if (d.bucket < 44) {
        expect(d.number).toBeNull();
        continue;
      }
      expect([d.number!.scale.x, d.number!.scale.y], `b${d.bucket}`).toEqual([1, 1]);
      const body = buffers.get(d.body.texture)!;
      const glyph = buffers.get(d.number!.texture)!;
      let [ink, on] = [0, 0];
      for (let y = 0; y < glyph.height; y += 1) for (let x = 0; x < glyph.width; x += 1) {
        if (!glyph.data[(y * glyph.width + x) * 4 + 3]) continue;
        ink += 1;
        const bx = Math.floor((d.number!.x + x + 0.5 - d.body.x) / d.body.scale.x);
        const by = Math.floor((d.number!.y + y + 0.5 - d.body.y) / d.body.scale.y);
        const i = (by * body.width + bx) * 4;
        if (bx >= 0 && bx < body.width && shirt.has((body.data[i]! << 16) | (body.data[i + 1]! << 8) | body.data[i + 2]!)) on += 1;
      }
      shares.set(d.bucket, [...(shares.get(d.bucket) ?? []), on / ink]);
    }
    expect([...shares.keys()].sort((a, b) => a - b)).toEqual([44, 68, 96]);
    // Measured 2026-12-25. On the narrowest b44 back two digits (7 px) touch the sleeve seams.
    for (const [bucket, all] of shares) {
      const [min, mean] = bucket === 44 ? [0.57, 0.83] : [0.82, 0.96];
      expect(Math.min(...all), `${pose} b${bucket}`).toBeGreaterThanOrEqual(min);
      expect(all.reduce((x, y) => x + y) / all.length, `${pose} b${bucket} mean`).toBeGreaterThanOrEqual(mean);
    }
  });

  it.each(GOAL_ANIMATION_LIST.map((a) => a.id))("%s: everybody seen from behind at b44+ wears the clip's number", (clip) => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    for (const skin of SYNTHETIC_FIXTURE_SKINS) {
      const { renderer } = makeRenderer();
      const render = vi.spyOn(renderer, "render");
      const director = new HybridDirector(renderer, () => skin.rig);
      director.begin(clip, "striker", 42, false);
      const roster = shirtNumberRoster(clip, director.sceneActive);
      for (let t = 0; t <= director.timeline!.durationMs; t += 100) {
        director.apply(director.sample(t), t, { keeperOverrideActive: false, windowBottom: 360, worldOffset: { x: 0, y: 0 } });
        const { numbers, actors } = render.mock.lastCall![0];
        const mates = roster.mates.map((id) => numbers.get(id));
        const rivals = roster.rivals.map((id) => numbers.get(id));
        expect(mates).not.toContain(skin.rig.jerseyNumber);
        expect([new Set(mates).size, new Set(rivals).size]).toEqual([mates.length, rivals.length]);
        for (const d of renderer.drawnActors) {
          const role = actors.find((a) => a.id === d.id)!.role;
          const expected = d.rearView && d.bucket >= 44 && (!role || role === "defender");
          expect(d.number !== null, `${d.id} at ${t} ms`).toBe(expected);
        }
      }
      director.end();
    }
    vi.restoreAllMocks();
  });
});

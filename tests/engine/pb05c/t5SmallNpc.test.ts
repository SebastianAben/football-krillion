import { describe, expect, it, vi } from "vitest";
import { Container, Sprite, Texture, TextureSource } from "pixi.js";
import { HybridRenderer, type HybridRenderActor } from "@/engine/stage/hybridPixi/hybridRenderer";
import { measureOpaqueBounds } from "@/engine/stage/optionAPixelOps";
import manifest from "../../../public/art/sprites/option-a/atlas-manifest.json";
import { buildNpcSpriteBuffer, NPC_HUMAN_POSES } from "@/engine/stage/gimmicks/npcSpriteFactory";
import { hybridDrawScale, NPC_POSE_HEIGHT_PX, selectHybridNpcBucket, stepHybridNpcLod, type HybridNpcLodState } from "@/engine/stage/hybrid/perspectiveLod";
import { PixelBuffer } from "@/engine/stage/pixelArtFactory";
import { decodeShippedRgbaPng } from "../decodeTestPng";

function sheet(name: string) {
  const png = decodeShippedRgbaPng(`public/art/sprites/option-a/${name}.png`);
  const buf = new PixelBuffer(png.width, png.height);
  buf.data.set(png.data);
  return buf;
}
const source = {
  manifest: manifest as never, keeperSheet: sheet("keeper-option-a-sheet"),
  npcPassSheet: sheet("npc-pass"), npcShootSheet: sheet("npc-shoot"),
};
const poses = NPC_HUMAN_POSES.filter(p => /^(def_|ref_|mgr_hands_head|exc_)/.test(p));

describe("PB05c S9 small hybrid art", () => {
  for (const bucket of [14, 20] as const) {
    it(`b${bucket} keeps movement phases distinct, even without the optional kick sheets`, () => {
      for (const back of [false, true]) {
        for (const art of [source, { manifest: source.manifest, keeperSheet: source.keeperSheet }]) {
          for (const prefix of ["def_shoot_", "def_pass_", "def_close_run_", "ref_", "mgr_hands_head_", "def_tackle"]) {
            const phases = poses.filter(p => p.startsWith(prefix));
            const pixels = phases.map(p => buildNpcSpriteBuffer(p, bucket, "matchday", art, { back, rearView: back }).buffer.data);
            expect(new Set(pixels.map(buf => Buffer.from(buf).toString("base64"))).size, prefix).toBe(phases.length);
          }
        }
      }
    });
    it(`b${bucket} has grounded, nonempty, measured poses in both directions`, () => {
      for (const pose of poses) {
        const views = [false, true].map(back => {
          const { buffer, anchorPxY } = buildNpcSpriteBuffer(pose, bucket, "matchday", source, { back, rearView: back });
          const bounds = measureOpaqueBounds(buffer);
          expect(bounds.hasPixels, pose).toBe(true);
          expect(bounds.maxY - bounds.minY + 1, pose).toBe(buffer.height);
          expect(buffer.height, pose).toBeGreaterThan(3);
          expect(anchorPxY, pose).toBe(buffer.height);
          expect(buffer.height, pose).toBe(NPC_POSE_HEIGHT_PX[pose]?.[bucket]);
          return Buffer.from(buffer.data).toString("base64");
        });
        expect(views[0], pose).not.toBe(views[1]);
      }
    });
  }
  it("draws both views on the Pixi body and keeps feet planted at each small bucket swap", () => {
    const world = new Container(), backdrop = new Sprite(), pitch = new Sprite(), strikerLayer = new Container();
    world.addChild(backdrop, pitch, strikerLayer);
    const renderer = new HybridRenderer({
      world, backdrop, pitch, ledPulse: null, shadows: new Container(), onPitch: new Container(),
      strikerLayer, keeper: null, screenOverlay: new Container(),
    }, {
      theme: "matchday", skyTopHex: "#0D1729", atlas: source as never,
      textures: { fromBuffer: b => new Texture({ source: new TextureSource({ width: b.width, height: b.height }) }) },
    });
    const surface = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    const wideCamera = { camX: 0, camY: 3, camZ: 59, focalLength: 451, horizonY: 120, presetLabel: "wide" as const, dollyU: 0 };
    const actors = [false, true].map((back): HybridRenderActor => ({
      kind: "squad", id: String(back), team: "mate", xM: back ? -1 : 1, zM: 0, pose: "def_ready",
      back, rearView: back, mirror: false, liftPx: 0, squash: [0, 0], face: "none",
      icon: null, iconSizePx: 0, skinToneIdx: 0, hairToneIdx: 0, shirtNumber: null,
    }));
    try {
      for (let tick = 0; tick <= 430; tick++) {
        const camZ = 59 - tick / 10;
        renderer.render({
          camera: { ...wideCamera, camZ }, wideCamera, actors, strikerZ: 5, keeper: null,
          numbers: new Map(), teamKit: { primaryHex: "#E84C3D" }, nowMs: tick * 1000 / 60,
          frozen: false, cut: false, windowBottom: 360,
        });
        expect(renderer.drawnActors).toHaveLength(2);
        for (const { body, bucket } of renderer.drawnActors) {
          expect(body.texture.height).toBe(NPC_POSE_HEIGHT_PX.def_ready![bucket]);
          expect(body.y + body.height).toBeCloseTo(Math.round(120 + 3 * 451 / camZ));
          expect(Math.abs(body.height - 1.85 * 451 / camZ)).toBeLessThanOrEqual(1);
          expect(Math.min(body.scale.x, body.scale.y)).toBeGreaterThanOrEqual(0.8);
          expect(Math.max(body.scale.x, body.scale.y)).toBeLessThanOrEqual(1.25);
        }
      }
    } finally {
      surface.mockRestore();
      renderer.destroy();
    }
  });

  it("holds the upright height through every swap on a 59 to 16 m dolly", () => {
    let state: HybridNpcLodState | null = null;
    const initial = selectHybridNpcBucket(451 / 59);
    const seen = new Set<number>();
    let last = 14;
    for (let tick = 0; tick <= 430; tick++) {
      const scale = 451 / (59 - tick / 10);
      state = stepHybridNpcLod(state, scale, tick * 1000 / 60, { initial });
      const ratio = hybridDrawScale("npc", state.bucket, scale);
      expect(ratio).toBeGreaterThanOrEqual(0.8);
      expect(ratio).toBeLessThanOrEqual(1.25);
      const height = Math.round(ratio * NPC_POSE_HEIGHT_PX.def_ready![state.bucket]);
      expect(Math.abs(height - 1.85 * scale)).toBeLessThanOrEqual(1);
      expect(Math.abs(height - last)).toBeLessThanOrEqual(1);
      last = height;
      seen.add(state.bucket);
    }
    expect([...seen]).toEqual([14, 20, 30, 44, 68]);
  });
});

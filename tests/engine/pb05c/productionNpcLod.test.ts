import { Rectangle, Sprite, Texture } from "pixi.js";
import { describe, expect, it } from "vitest";
import { getBackViewTimeline, sampleBackViewAnimation } from "@/engine/stage/backViewTimeline";
import { HYBRID_ACTOR_HEIGHT_M, HYBRID_UPRIGHT_REFERENCE_PX } from "@/engine/stage/hybrid/perspectiveLod";
import atlas from "../../../public/art/sprites/option-a/atlas-manifest.json";
import { decodeShippedRgbaPng } from "../decodeTestPng";
import { buildNpcSpriteBuffer, NPC_HUMAN_POSES } from "@/engine/stage/gimmicks/npcSpriteFactory";
import { placeNpcFace, splitNpcFace } from "@/engine/stage/productionNpcFaces";
import { PixelBuffer } from "@/engine/stage/pixelArtFactory";
import type { KeeperSizeBucket } from "@/engine/stage/pitchProjection";
import { StadiumStageController } from "@/engine/stage/stadiumStageController";

const upright = { 14: 14, 20: 19, ...HYBRID_UPRIGHT_REFERENCE_PX.npc };

// Drive the actual legacy sampler, bucket history and Pixi sprite pool without a WebGL context.
const planes = {
  outside_box_top_bins_curler: 11.35,
  screamer_30_yard_thunderbastard: 19.85,
  half_field_halfway_meteor_strike: 30,
};

function wallFixture(id: keyof typeof planes = "outside_box_top_bins_curler") {
  const stage = new StadiumStageController();
  stage["startGoalAnimation"](id, getBackViewTimeline(id).outcome);
  const anim = stage["activeAnimation"]!;
  const sprite = new Sprite();
  const shadow = new Sprite();
  const sample = sampleBackViewAnimation(id, 0);
  const byBucket = Object.fromEntries(Object.keys(upright).map(b => [b, { shadow: Texture.WHITE }]));
  const planeZ = planes[id];
  const frames = new Map<KeeperSizeBucket, Texture>();
  Object.assign(stage, {
    npcOnPitchSprites: [sprite],
    npcShadowSprites: [shadow],
    themeTextures: { keeperShadows: { byBucket } },
    gimmickAtlas: {
      getNpcTexture: (_pose: string, bucket: KeeperSizeBucket) => {
        if (!frames.has(bucket)) {
          frames.set(bucket, new Texture({ frame: new Rectangle(0, 0, 20, upright[bucket]) }));
        }
        return { texture: frames.get(bucket), anchorX: 0.4, anchorY: 1, headTopOffsetPx: upright[bucket] };
      },
    },
  });
  return (target: number, isFreezeFrame = false, bottom = 360) => {
    Object.assign(stage["presentConfig"].window, { height: bottom });
    const camZ = planeZ + sample.camera.focalLength * HYBRID_ACTOR_HEIGHT_M / target;
    anim.elapsedMs += 1000 / 60;
    stage["applyGimmickAndCelebrationVisuals"]({
      ...sample, isFreezeFrame, camera: { ...sample.camera, camZ },
    }, anim);
    return { sprite, shadow, bucket: anim.npcBuckets[0]! };
  };
}

describe("PB05c S2 legacy NPC draw", () => {
  it("tracks projected height within one pixel throughout the supported dolly range", () => {
    const draw = wallFixture();
    for (let target = 11.25; target <= 105; target += 0.25) {
      const { sprite, shadow, bucket } = draw(target);
      expect(sprite.visible, String(target)).toBe(true);
      expect(Math.abs(sprite.height - target), String(target)).toBeLessThanOrEqual(1);
      expect(shadow.scale.y).toBeCloseTo(target / upright[bucket]);
      expect(shadow.y).toBeCloseTo(sprite.y + sprite.height);
      expect(sprite.scale.y).toBeGreaterThanOrEqual(0.8);
      expect(sprite.scale.y).toBeLessThanOrEqual(1.25);
      expect(target / upright[bucket]).toBeGreaterThanOrEqual(0.8);
      expect(target / upright[bucket]).toBeLessThanOrEqual(1.25);
    }
  });

  it("uses measured height and keeps the art stable across hit-stop", () => {
    const draw = wallFixture();
    expect(draw(50).bucket).toBe(68);
    expect(draw(74, true).bucket).toBe(68);
    expect(draw(72.5).bucket).toBe(68);
    expect(draw(74).bucket).toBe(96);
  });

  it.each(["screamer_30_yard_thunderbastard", "half_field_halfway_meteor_strike"] as const)(
    "keeps %s through the lab cull and the actual overscan edge",
    (id) => {
      const draw = wallFixture(id);
      expect(draw(10).sprite.visible).toBe(true); // beyond the old 66.9 m limit
      expect(draw(125).sprite.visible).toBe(true); // inside 6.5 m
      expect(draw(200).sprite.visible).toBe(false);
      const { sprite } = draw(200, false, 717);
      expect(sprite.visible).toBe(true);
      expect(sprite.height).toBe(105);
      expect(sprite.y).toBeGreaterThan(360);
      expect(draw(420, false, 717).sprite.visible).toBe(false);
    },
  );
});

describe("production NPC art", () => {
  const png = decodeShippedRgbaPng("public/art/sprites/option-a/keeper-option-a-sheet.png");
  const keeperSheet = new PixelBuffer(png.width, png.height);
  keeperSheet.data.set(png.data);
  const source = { manifest: atlas as never, keeperSheet };

  it("calibrates the small production frames as well as the four lab buckets", () => {
    for (const [b, height] of Object.entries(upright)) {
      expect(buildNpcSpriteBuffer("def_ready", Number(b) as KeeperSizeBucket, "matchday", source).buffer.height).toBe(height);
    }
  });

  it.each(NPC_HUMAN_POSES)("keeps %s face pixels native across seasons and mirroring", (pose) => {
    for (const theme of ["matchday", "christmas"] as const) {
      for (const bucket of [44, 68, 96] as const) {
        const front = buildNpcSpriteBuffer(pose, bucket, theme, source).buffer;
        const { body, face: patch } = splitNpcFace(pose, bucket, theme, source, 0);
        expect([body.buffer.width, body.buffer.height]).toEqual([front.width, front.height]);
        if (pose === "def_look_back" || pose === "mgr_turn") expect(patch).toBeNull();
        if (pose === "def_ready") expect(patch).not.toBeNull();
        if (!patch) continue;
        const { width, height } = patch.buffer;
        const texture = new Texture({ frame: new Rectangle(0, 0, width, height) });
        const sprite = new Sprite();
        const face = new Sprite();
        sprite.scale.set(-1.21, 1.13);
        placeNpcFace(face, sprite, { texture, x: patch.x, y: patch.y });
        expect([face.scale.x, face.scale.y]).toEqual([-1, 1]);
        expect(Number.isInteger(face.x) && Number.isInteger(face.y)).toBe(true);
        // Recompose at 1:1 to catch any displaced pixels, including seasonal accessories.
        for (let y = 0; y < height; y++) {
          for (let x = 0; x < width; x++) {
            const rgba = patch.buffer.getRgba(x, y);
            if (rgba[3]) body.buffer.setRgba(x + patch.x - width / 2, y + patch.y - height / 2, ...rgba);
          }
        }
        expect(Buffer.compare(Buffer.from(body.buffer.data), Buffer.from(front.data)), pose).toBe(0);
      }
    }
  });
});

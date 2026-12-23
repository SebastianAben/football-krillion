import { Container, Sprite, Texture, TextureSource } from "pixi.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getBackViewTimeline } from "@/engine/stage/backViewTimeline";
import { buildKeeperGimmickSpriteBuffer, buildGimmickTextureAtlas } from "@/engine/stage/gimmicks/npcSpriteFactory";
import { resolveHybridKeeperLod } from "@/engine/stage/hybrid/perspectiveLod";
import { HybridDirector } from "@/engine/stage/hybridPixi/hybridDirector";
import { HybridRenderer } from "@/engine/stage/hybridPixi/hybridRenderer";
import { KEEPER_SIZE_BUCKETS, projectPitch } from "@/engine/stage/pitchProjection";
import { PixelBuffer } from "@/engine/stage/pixelArtFactory";
import { StadiumStageController } from "@/engine/stage/stadiumStageController";
import manifest from "../../../public/art/sprites/option-a/atlas-manifest.json";
import { decodeShippedRgbaPng } from "../decodeTestPng";

const lob = "half_field_center_circle_lob";
const meteor = "half_field_halfway_meteor_strike";
const rabona = "half_field_no_look_rabona_wonder";
const png = decodeShippedRgbaPng("public/art/sprites/option-a/keeper-option-a-sheet.png");
const keeperSheet = new PixelBuffer(png.width, png.height);
keeperSheet.data.set(png.data);
const source = { manifest: manifest as never, keeperSheet };

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  vi.spyOn(PixelBuffer.prototype, "toTexture").mockImplementation(function (this: PixelBuffer) {
    return new Texture({ source: new TextureSource({ width: this.width, height: this.height }) });
  });
});
afterEach(() => { vi.restoreAllMocks(); });

// Drive the host and director together, including the shared on-pitch sprite pool.
function scene(clip: typeof lob | typeof meteor | typeof rabona, reduced = false, force = false, seed = 42) {
  const stage = new StadiumStageController({ reducedMotion: reduced });
  stage["startGoalAnimation"](clip, getBackViewTimeline(clip).outcome, { forceCatCameo: force, cosmeticSeed: seed });
  const anim = stage["activeAnimation"]!;
  const world = new Container(), onPitch = new Container(), net = new Container();
  const backdrop = new Sprite(), pitch = new Sprite(), shadows = new Container(), strikerLayer = new Container();
  world.addChild(backdrop, pitch, shadows, net, onPitch, strikerLayer);
  onPitch.sortableChildren = true;
  const keeper = new Sprite(), shadow = new Sprite(), prop = new Sprite(), icon = new Sprite(), cat = new Sprite();
  const cam = new Container(), inset = new Sprite(), ball = new Sprite();
  prop.anchor.set(0.5);
  onPitch.addChild(keeper, prop, cat, icon, ball);
  const atlas = buildGimmickTextureAtlas("matchday", source);
  const byBucket = Object.fromEntries(KEEPER_SIZE_BUCKETS.map(b => [b, {
    shadow: Texture.WHITE, shadowMid: Texture.WHITE, shadowSmall: Texture.WHITE,
  }]));
  const renderer = new HybridRenderer({
    world, backdrop, pitch, ledPulse: null, shadows, onPitch, strikerLayer, keeper, screenOverlay: new Container(),
  }, { theme: "matchday", skyTopHex: "#0D1729", atlas: source as never });
  const director = new HybridDirector(renderer, () => null);
  director.begin(clip, "striker", seed, reduced);
  Object.assign(stage, {
    clipDirector: director, npcOnPitchLayer: onPitch, ballBehindGoalLayer: net, ballSprite: ball,
    keeperSprite: keeper, keeperShadowSprite: shadow, keeperCamContainer: cam, keeperCamKeeperSprite: inset,
    npcOnPitchSprites: [cat], propSprites: [prop], iconSprites: [icon], gimmickAtlas: atlas,
    themeTextures: { keeperShadows: { byBucket } },
  });
  const draw = (ms: number) => {
    anim.elapsedMs = ms;
    const sample = director.sample(ms);
    ball.zIndex = Math.round(sample.ball.position.zM * 100) * 10 + 1;
    stage["setBallBehindGoal"](sample.ball.position.zM < 0);
    stage["applyGimmickAndCelebrationVisuals"](sample, anim);
    stage["applyDirectorExtras"](sample, ms);
    return sample.camera;
  };
  return { draw, cat, keeper, shadow, cam, inset, icon, prop, net, ball, onPitch, atlas, renderer,
    plan: anim.gimmickPlan!, scratch: stage["gimmickScratch"] };
}

describe("T5 director and host", () => {
  it("retains the bottle highlight when the hand merges into the head at small LOD", () => {
    for (const bucket of [14, 20] as const) {
      const { buffer } = buildKeeperGimmickSpriteBuffer("drink_0", bucket, "matchday", source, true);
      const silver = buffer.data.some((r, i, px) =>
        i % 4 === 0 && r === 0xbf && px[i + 1] === 0xcc && px[i + 2] === 0xcf && px[i + 3] === 255);
      expect(silver, String(bucket)).toBe(true);
    }
  });

  it("keeps the actual T5 keeper sprite under the cap through every dolly bucket", () => {
    const s = scene(rabona);
    for (let tick = 0; tick < 180; tick++) {
      s.draw(tick * 1000 / 60);
      expect(Math.max(s.keeper.scale.x, s.keeper.scale.y), String(tick)).toBeLessThanOrEqual(1.1);
    }
  });

  it("keeps a forced cameo when the lab scrubs", () => {
    const stage = new StadiumStageController();
    stage["startGoalAnimation"](lob, getBackViewTimeline(lob).outcome, { forceCatCameo: true });
    Object.assign(stage, { isInitialized: true, clipDirector: new HybridDirector(null, () => null) });
    stage.debugSeek(0);
    expect(stage["activeAnimation"]?.forceCatCameo).toBe(true);
  });

  it.each([lob, meteor] as const)("%s projects the override and its shadow with hybrid keeper LOD", clip => {
    const s = scene(clip);
    for (const ms of [0, 350, 1100, 1480, 1600, 1800, 1900, 2000, 2100, 2400, s.plan.reactionCutAtMs]) {
      const camera = s.draw(ms);
      const k = s.scratch.keeperOverride;
      if (!k.active) continue;
      const p = projectPitch(k.position, camera);
      const ground = projectPitch({ ...k.position, yM: 0 }, camera);
      const lod = resolveHybridKeeperLod(p.scale);
      expect(s.keeper.texture).toBe(s.atlas.getKeeperGimmickTexture(k.pose, lod.bucket, true).texture);
      expect(s.keeper.scale.y).toBeCloseTo(lod.drawScale);
      expect(s.keeper.scale.y).toBeLessThanOrEqual(1.1);
      expect([s.keeper.x, s.keeper.y]).toEqual([p.screenX, p.screenY]);
      expect([s.shadow.x, s.shadow.y]).toEqual([ground.screenX, ground.screenY]);
      expect(s.shadow.scale.y).toBeCloseTo(lod.drawScale);
      expect(s.keeper.parent).toBe(k.inNet ? s.net : s.onPitch);
      if (k.icon) expect(s.icon.y).toBe(p.screenY - Math.round(s.keeper.height) - 3);
      if (k.inNet && s.ball.parent === s.net) {
        expect(s.net.getChildIndex(s.ball) > s.net.getChildIndex(s.keeper)).toBe(s.ball.zIndex > s.keeper.zIndex);
      }
    }
    expect(s.scratch.keeperOverride.inNet).toBe(true);
  });

  it("keeps the cut-in at b44 and scales the loose bottle at its own depth", () => {
    const s = scene(lob, true);
    s.draw(350);
    expect(s.cam.visible).toBe(true);
    expect(s.inset.texture).toBe(s.atlas.getKeeperGimmickTexture("drink_0", 44).texture);
    const camera = s.draw(1600);
    expect(s.cam.visible).toBe(false);
    const p = projectPitch(s.scratch.props[0]!, camera);
    expect([s.prop.x, s.prop.y]).toEqual([p.screenX, p.screenY]);
    expect(s.prop.width).toBeLessThan(p.scale);
    expect(s.prop.zIndex).toBeGreaterThan(s.keeper.zIndex);
  });

  it.each([meteor, rabona] as const)("%s has one referee and keeps him through the bottom edge", clip => {
    const s = scene(clip);
    const camera = s.draw(s.plan.tPassMs + 100);
    expect(s.cat.visible).toBe(false);
    const drawn = s.renderer.drawnActors.filter(a => a.id.startsWith("gimmick_referee"));
    expect(drawn).toHaveLength(1);
    expect(drawn[0]!.body.zIndex).toBe(30000);
    if (clip === meteor) {
      const card = projectPitch(s.scratch.props[0]!, camera);
      expect([s.prop.x, s.prop.y]).toEqual([card.screenX, card.screenY]);
      expect(s.prop.visible).toBe(true);
      expect(s.prop.zIndex).toBeLessThan(drawn[0]!.body.zIndex);
      expect(s.prop.height).toBeLessThan(card.scale * 0.36);
      s.draw(1400);
      const exiting = s.renderer.drawnActors[0]!;
      expect(exiting).toBeDefined();
      expect(exiting.rect.y).toBeLessThan(360);
      expect(exiting.drawScale).toBeLessThanOrEqual(1.25);
    }
    s.draw(s.plan.impactAtMs);
    expect(s.renderer.drawnActors.filter(a => a.id.startsWith("gimmick_referee"))).toHaveLength(0);
  });

  it.each([lob, meteor, rabona] as const)("%s draws the rolled or forced cat once at z=8 through the host", clip => {
    for (const [seed, force, reduced, visible] of [[42, false, false, false], [7, false, false, true], [42, true, true, true]] as const) {
      const s = scene(clip, reduced, force, seed);
      const camera = s.draw(s.plan.impactAtMs + s.plan.freezeMs);
      expect(s.cat.visible).toBe(visible);
      expect(s.renderer.drawnActors.some(a => a.id.includes("cat"))).toBe(false);
      if (!visible) continue;
      const p = projectPitch({ xM: 2.6, yM: 0, zM: 8 }, camera);
      expect(s.cat.y + s.cat.height).toBeCloseTo(p.screenY);
      expect(s.cat.zIndex).toBe(8000);
      expect(s.cat.height).toBeGreaterThanOrEqual(4);
      expect(s.cat.height).toBeLessThanOrEqual(p.scale * 0.65);
      s.draw(s.plan.reactionCutAtMs);
      expect(s.cat.visible).toBe(false);
    }
  });
});

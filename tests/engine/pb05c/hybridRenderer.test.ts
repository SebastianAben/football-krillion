/**
 * PB05c S5 renderer acceptance on real Pixi sprites (stub texture factory, no GPU):
 * - C6: rear art is never mirrored (`scale.x > 0`) and the shirt-number overlay is drawn at exactly
 *   (1, 1), never mirrored or resampled (D5 x PRD §5.1a);
 * - D5: NPC body draw scale stays inside 0.80-1.25x;
 * - §6.1: humans drawn <= 14 (C7), NPC texture keys <= 128 per clip, pools respected;
 * - §4.6 shirt-number hook: placeholder source + b96-only glyphs.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Container, Sprite, Texture, TextureSource } from "pixi.js";
import type { GoalAnimationId } from "@/contracts/game";
import type { ModularSpriteRigSpec } from "@/contracts/skins";
import { HYBRID_CLIP_SQUADS } from "@/engine/stage/hybrid/clips";
import { hybridClipTickTimesMs } from "@/engine/stage/hybrid/clipAnchors";
import { HybridDirector } from "@/engine/stage/hybridPixi/hybridDirector";
import {
  HYBRID_MAX_HUMAN_SPRITES,
  HYBRID_NPC_TEXTURE_KEY_CAP,
  HybridRenderer,
  type HybridTextureFactory,
} from "@/engine/stage/hybridPixi/hybridRenderer";
import { B96OnlyGlyphs, PlaceholderNumberSource, placeShirtNumberGlyph } from "@/engine/stage/hybridPixi/shirtNumberLayer";
import type { LoadedOptionAAtlasSources, OptionAAtlasManifest } from "@/engine/stage/optionAAtlas";
import { PixelBuffer } from "@/engine/stage/pixelArtFactory";
import { SYNTHETIC_FIXTURE_SKINS } from "@/repositories/local/syntheticFixtures";
import { decodeShippedRgbaPng } from "../decodeTestPng";

/** Records every built buffer's size; the texture never touches a GPU. */
function stubTextures(): HybridTextureFactory & { built: number } {
  const factory = {
    built: 0,
    fromBuffer(buf: PixelBuffer): Texture {
      factory.built += 1;
      return new Texture({ source: new TextureSource({ width: buf.width, height: buf.height }) });
    },
  };
  return factory;
}

let atlasCache: LoadedOptionAAtlasSources | null = null;
function atlas(): LoadedOptionAAtlasSources {
  if (atlasCache) return atlasCache;
  const manifest = JSON.parse(
    readFileSync(resolve(process.cwd(), "public/art/sprites/option-a/atlas-manifest.json"), "utf8"),
  ) as OptionAAtlasManifest;
  const png = decodeShippedRgbaPng("public/art/sprites/option-a/keeper-option-a-sheet.png");
  const keeperSheet = new PixelBuffer(png.width, png.height);
  keeperSheet.data.set(png.data);
  atlasCache = {
    manifest,
    strikerSheet: new PixelBuffer(manifest.cell * manifest.cols, manifest.cell * 10),
    bearSheet: new PixelBuffer(manifest.cell * manifest.cols, manifest.cell * 10),
    keeperSheet,
  };
  return atlasCache;
}

function makeHost() {
  const world = new Container();
  const backdrop = new Sprite(Texture.EMPTY);
  const pitch = new Sprite(Texture.EMPTY);
  const shadows = new Container();
  const onPitch = new Container();
  onPitch.sortableChildren = true;
  const strikerLayer = new Container();
  const screenOverlay = new Container();
  world.addChild(backdrop, pitch, shadows, onPitch, strikerLayer);
  return { world, backdrop, pitch, ledPulse: null, shadows, onPitch, strikerLayer, keeper: null, screenOverlay };
}

const rigByNumber = (n: number): ModularSpriteRigSpec => ({
  ...SYNTHETIC_FIXTURE_SKINS.find((s) => s.rig.bodyLayer === "body_human_striker")!.rig,
  jerseyNumber: n,
});

beforeEach(() => {
  // jsdom has no 2D canvas: the pitch surface keeps its CPU buffer only.
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("PB05c S5 HybridRenderer on Pixi sprites", () => {
  const CLIPS: readonly GoalAnimationId[] = ["outside_box_top_bins_curler", "screamer_30_yard_thunderbastard"];

  it.each(CLIPS.flatMap((clip) => (["striker", "bear"] as const).map((rig) => [clip, rig] as const)))(
    "C6 / D5 / C7 / §6.1 for %s (%s) at every 60 Hz tick",
    (clip, rig) => {
      const textures = stubTextures();
      const renderer = new HybridRenderer(makeHost(), {
        theme: "matchday", skyTopHex: "#0D1729", atlas: atlas(), textures,
      });
      const director = new HybridDirector(renderer, () => rigByNumber(10));
      director.begin(clip, rig, 42, false);
      const timeline = director.timeline!;
      let rear = 0;
      let mirroredFront = 0;
      let numbers = 0;
      let maxHumans = 0;
      for (const t of [0, ...hybridClipTickTimesMs(timeline.durationMs)]) {
        const sample = director.sample(t);
        director.apply(sample, t, { keeperOverrideActive: false, windowBottom: 360, worldOffset: { x: 0, y: 0 } });
        const drawn = renderer.drawnActors;
        maxHumans = Math.max(maxHumans, drawn.length);
        for (const actor of drawn) {
          expect(actor.drawScale, `${actor.id}@${t}`).toBeGreaterThanOrEqual(0.8);
          expect(actor.drawScale, `${actor.id}@${t}`).toBeLessThanOrEqual(1.25);
          if (actor.rearView) {
            rear += 1;
            expect(actor.body.scale.x, `${actor.id}@${t} rear art mirrored`).toBeGreaterThan(0);
            expect(actor.face).toBeNull();
          } else if (actor.body.scale.x < 0) {
            mirroredFront += 1;
          }
          if (actor.number) {
            numbers += 1;
            expect(actor.rearView).toBe(true);
            expect(actor.bucket).toBe(96);
            expect(actor.number.scale.x).toBe(1);
            expect(actor.number.scale.y).toBe(1);
            expect(Number.isInteger(actor.number.x) && Number.isInteger(actor.number.y)).toBe(true);
          }
          if (actor.face) {
            expect(actor.bucket).toBeGreaterThanOrEqual(44);
            expect(Math.abs(actor.face.scale.x)).toBe(1);
            expect(actor.face.scale.y).toBe(1);
          }
        }
        expect(renderer.stats.npcTextureKeys).toBeLessThanOrEqual(HYBRID_NPC_TEXTURE_KEY_CAP);
      }
      // Non-vacuous: rear art is really drawn, and the squad is really there.
      expect(rear).toBeGreaterThan(0);
      expect(maxHumans).toBeGreaterThan(8);
      expect(maxHumans).toBeLessThanOrEqual(Math.min(14, HYBRID_MAX_HUMAN_SPRITES));
      // Front art may mirror (the C6 rule is rear-only), and b96 rear numbers are really drawn.
      expect(mirroredFront).toBeGreaterThan(0);
      expect(numbers).toBeGreaterThan(0);
      director.end();
      renderer.destroy();
    },
    60_000,
  );

  it.each(["miss_fingertip_save", "miss_hit_the_woodwork", "miss_skied_over_the_bar"] as const)(
    "%s switches each player at impact + recovery + delay and draws both reactions without a celebration",
    (clip) => {
      const renderer = new HybridRenderer(makeHost(), {
        theme: "matchday", skyTopHex: "#0D1729", atlas: atlas(), textures: stubTextures(),
      });
      const director = new HybridDirector(renderer, () => rigByNumber(10));
      const spec = HYBRID_CLIP_SQUADS[clip]!;
      for (const rig of ["striker", "bear"] as const) {
        for (const rm of [false, true]) {
          director.begin(clip, rig, 42, rm);
          const timeline = director.timeline!;
          const post = timeline.impactAtMs + timeline.impactRecoveryMs;
          const at = (ms: number) => {
            const sample = director.sample(ms);
            return director.actorsAt(ms, sample.animClockMs, director.currentCamera!);
          };
          expect(at(post)).toHaveLength(7);
          for (const actor of spec.actors) {
            const start = post + actor.postDelayMs;
            const reaction = actor.team === "rival"
              ? { pose: "def_hands_hips", face: "happy", back: false }
              : { pose: "mgr_hands_head_0", face: "despair", back: false };
            expect(start).toBeLessThan(timeline.durationMs);
            expect(at(start - 1).find((a) => a.id === actor.id)).not.toMatchObject(reaction);
            expect(at(start).find((a) => a.id === actor.id)).toMatchObject(reaction);
            expect(at(timeline.durationMs).find((a) => a.id === actor.id)).toMatchObject(reaction);
          }
          director.apply(director.sample(timeline.durationMs), timeline.durationMs, {
            keeperOverrideActive: false, windowBottom: 360, worldOffset: { x: 0, y: 0 },
          });
          expect(renderer.drawnActors).toHaveLength(7);
          for (const drawn of renderer.drawnActors) {
            expect(drawn.rearView).toBe(false);
            expect(drawn.face?.visible, drawn.id).toBe(true);
            expect(Math.abs(drawn.face!.scale.x)).toBe(1);
          }
          director.end();
        }
      }
      renderer.destroy();
    },
  );

  it("endClip hands the host its pitch texture back and hides every hybrid sprite", () => {
    const host = makeHost();
    const original = host.pitch.texture;
    const renderer = new HybridRenderer(host, { theme: "christmas", skyTopHex: "#0D1729", atlas: atlas(), textures: stubTextures() });
    const director = new HybridDirector(renderer, () => rigByNumber(10));
    director.begin("screamer_30_yard_thunderbastard", "striker", 42, false);
    const sample = director.sample(500);
    director.apply(sample, 500, { keeperOverrideActive: false, windowBottom: 360, worldOffset: { x: 0, y: 0 } });
    expect(host.pitch.texture).not.toBe(original);
    expect(renderer.drawnActors.length).toBeGreaterThan(0);
    director.end();
    expect(host.pitch.texture).toBe(original);
    expect(renderer.drawnActors).toEqual([]);
    const visible = host.world.children.flatMap((c) => (c instanceof Container ? c.children : [])).filter((c) => c.visible && c.label?.startsWith("hybrid_"));
    expect(visible).toEqual([]);
    renderer.destroy();
  });
});

describe("PB05c §4.6 shirt-number hook (placeholders, PB06 owns the allocator)", () => {
  const glyphs = new B96OnlyGlyphs();

  it("draws no digits at b14-b68 and 2 px stroke digits at b96", () => {
    for (const bucket of [14, 20, 30, 44, 68] as const) {
      for (const n of [1, 7, 10, 99]) expect(glyphs.glyphFor(bucket, n)).toBeNull();
    }
    const seven = glyphs.glyphFor(96, 7)!;
    expect([seven.width, seven.height]).toEqual([6, 10]);
    const ten = glyphs.glyphFor(96, 10)!;
    expect([ten.width, ten.height]).toEqual([14, 10]);
  });

  it("places the glyph on integer pixels at native scale on the resampled torso anchor", () => {
    const at = placeShirtNumberGlyph({ x: 100, y: 50 }, 20, 30, 1.13, { width: 14 });
    expect(at).toEqual({ x: Math.round(100 + 20 * 1.13 - 7), y: Math.round(50 + 30 * 1.13) });
  });

  it.each(Object.keys(HYBRID_CLIP_SQUADS) as GoalAnimationId[])(
    "%s: teammates never wear the equipped skin's number; numbers unique within each team",
    (clip) => {
      const spec = HYBRID_CLIP_SQUADS[clip]!;
      const mates = spec.actors.filter((a) => a.team === "mate").map((a) => a.id);
      const rivals = spec.actors.filter((a) => a.team === "rival").map((a) => a.id);
      // Shipped rigs (#10 human, #10 bear fixture; lab bear #9) and the other fixture skins (#7, #19).
      const strikerNumbers = [...new Set([10, 9, 7, 19, ...SYNTHETIC_FIXTURE_SKINS.map((s) => s.rig.jerseyNumber)])];
      for (const strikerNumber of strikerNumbers) {
        const numbers = new PlaceholderNumberSource(spec).numbersFor({
          clip, seed: 42, strikerNumber, keeperNumber: 1, mates, rivals,
        });
        const mateNumbers = mates.map((id) => numbers.get(id)).filter((n): n is number => typeof n === "number");
        const rivalNumbers = rivals.map((id) => numbers.get(id)).filter((n): n is number => typeof n === "number");
        expect(mateNumbers).not.toContain(strikerNumber);
        expect(new Set(mateNumbers).size).toBe(mateNumbers.length);
        expect(new Set(rivalNumbers).size).toBe(rivalNumbers.length);
        expect(rivalNumbers).not.toContain(1);
        // Actors without a number slot stay unnumbered.
        for (const actor of spec.actors) if (actor.numberSlot === null) expect(numbers.get(actor.id) ?? null).toBeNull();
      }
    },
  );

  it("a clip without an authored squad gets no numbers", () => {
    const numbers = new PlaceholderNumberSource(null).numbersFor({
      clip: "tap_in_back_post", seed: 1, strikerNumber: 10, keeperNumber: null, mates: [], rivals: [],
    });
    expect(numbers.size).toBe(0);
  });
});

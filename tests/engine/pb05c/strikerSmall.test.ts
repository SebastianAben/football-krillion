/**
 * PB05c S8 (#3 `tap_in_goal_line_walk_in`): the natively baked small striker. Pins the frame list to
 * what the clip really selects, the sheet to the art it stands in for, kit / number / face stamping on
 * both rigs, the texture cache and the harness striker box. What he does with it: `goalLineWait.test.ts`.
 */
import { Container, Sprite, Texture } from "pixi.js";
import { describe, expect, it, vi } from "vitest";
import atlas from "../../../public/art/sprites/option-a/atlas-manifest.json";
import smallJson from "../../../public/art/sprites/option-a/striker-small.json";
import { decodeShippedRgbaPng } from "../decodeTestPng";
import { GOAL_ANIMATIONS, type GoalAnimationId } from "@/contracts/game";
import type { ModularSpriteRigSpec } from "@/contracts/skins";
import { resolveCelebration } from "@/engine/stage/celebrationPlan";
import { evaluateHybridClipCamera, getHybridBackViewTimeline, resolveHybridCameraPreset, sampleHybridClipFrame } from "@/engine/stage/hybrid/cameraPresets";
import { resolveHybridClipAnchors } from "@/engine/stage/hybrid/clipAnchors";
import { isStrikerSmallFrontFrame, STRIKER_SMALL_FRONT_FACE, stampStrikerSmallFrontFace, type StrikerSmallFrontFrame } from "@/engine/stage/hybrid/faceOverlay";
import { HYBRID_CLIP_ACTING, sampleHybridStrikerActing } from "@/engine/stage/hybrid/clipActing";
import { HybridDirector } from "@/engine/stage/hybridPixi/hybridDirector";
import { HybridRenderer, type HybridRenderFrame, type HybridStrikerFrame } from "@/engine/stage/hybridPixi/hybridRenderer";
import { OptionAStrikerTextureCache, recolorOptionAFrameBuffer, recolorStrikerSmallStrip, type LoadedOptionAAtlasSources } from "@/engine/stage/optionAAtlas";
import { computeAnimClockMs } from "@/engine/stage/backViewTimeline";
import { selectOptionAFrame } from "@/engine/stage/optionAFrameTimeline";
import { OPTION_A_STRIKER_PALETTE_HEXES } from "@/engine/stage/optionAPixelOps";
import { PIXEL_FONT_4X7_CONDENSED, PIXEL_FONT_5X7_BOLD, PixelBuffer } from "@/engine/stage/pixelArtFactory";
import {
  STRIKER_SMALL_AX, STRIKER_SMALL_AY, STRIKER_SMALL_CELL, STRIKER_SMALL_FRAMES, STRIKER_SMALL_HEIGHT_PX, STRIKER_SMALL_ONLY_FRAMES, STRIKER_SMALL_SCALE,
  STRIKER_SMALL_SHEET_HEIGHT, STRIKER_SMALL_SHEET_WIDTH, type StrikerSmallManifest,
} from "@/engine/stage/strikerSmall";
import { strikerBoxProvider } from "./harnessProviders";

const CLIP = "tap_in_goal_line_walk_in" as const;
const RIGS = ["striker", "bear"] as const;
const manifest = smallJson as unknown as StrikerSmallManifest;
const load = (name: string) => {
  const d = decodeShippedRgbaPng(`public/art/sprites/option-a/${name}`);
  const buf = new PixelBuffer(d.width, d.height);
  buf.data.set(d.data);
  return buf;
};
const small = { sheet: load("striker-small.png"), manifest };
const kit = (body: (typeof RIGS)[number], over: Partial<ModularSpriteRigSpec> = {}) => ({
  rigVersion: "test", frameWidth: 96, frameHeight: 128,
  bodyLayer: body === "bear" ? "body_bear" : "body_human_striker", headMascotLayer: body === "bear" ? "head_bear" : "head_human",
  jerseyLayer: "jersey_solid", jerseyPrimaryHex: "#1D4ED8", jerseySecondaryHex: "#FFFFFF", jerseyNumber: 38, fxLayer: null, ...over,
}) as ModularSpriteRigSpec;
const cellOf = (body: (typeof RIGS)[number], frame: (typeof STRIKER_SMALL_FRAMES)[number], rig: ModularSpriteRigSpec | null = null) =>
  recolorOptionAFrameBuffer(small.sheet, manifest[body][frame], STRIKER_SMALL_CELL, rig, { smallArt: true });
const hexAt = (b: PixelBuffer, x: number, y: number) =>
  `#${b.getRgba(x, y).slice(0, 3).map((v) => v.toString(16).padStart(2, "0")).join("")}`.toUpperCase();
const diffPixels = (a: PixelBuffer, b: PixelBuffer) => {
  const out: [number, number][] = [];
  for (let y = 0; y < a.height; y += 1) for (let x = 0; x < a.width; x += 1) {
    if (a.getRgba(x, y).join() !== b.getRgba(x, y).join()) out.push([x, y]);
  }
  return out;
};

const FRONT = Object.keys(STRIKER_SMALL_FRONT_FACE) as StrikerSmallFrontFrame[];

describe("small striker frame list", () => {
  it.each(RIGS)("%s selects exactly the baked frames; reduced motion only drops a loop frame", (rig) => {
    const { durationMs } = getHybridBackViewTimeline(CLIP, rig);
    const seen = (rm: boolean) => {
      const out = new Set<string>();
      const timeline = getHybridBackViewTimeline(CLIP, rig);
      for (let t = 0; t <= durationMs; t += 1) out.add(sampleHybridStrikerActing(CLIP, computeAnimClockMs(timeline, t, rm), rm)!.frame);
      return [...out].sort();
    };
    expect(seen(false)).toEqual([...STRIKER_SMALL_FRAMES].sort());
    expect(seen(true)).toEqual([...STRIKER_SMALL_FRAMES].filter((f) => f !== "arms_wide_high").sort());
  });

  it("only #3 has hybrid acting", () => {
    expect(Object.keys(HYBRID_CLIP_ACTING)).toEqual([CLIP]);
    for (const id of (Object.keys(GOAL_ANIMATIONS) as GoalAnimationId[]).filter((i) => i !== CLIP)) {
      expect(sampleHybridStrikerActing(id, 0, false)).toBeNull();
    }
  });

  it("has no celebration plan that would draw 116 px epilogue art", () => {
    expect(resolveCelebration({ animationId: CLIP, tier: "tap_in", startMs: 1480 })).toBeNull();
  });
});

describe("striker-small.png", () => {
  it("is on palette, binary alpha, 2 px guarded, and matches its bboxes", () => {
    expect([small.sheet.width, small.sheet.height]).toEqual([STRIKER_SMALL_SHEET_WIDTH, STRIKER_SMALL_SHEET_HEIGHT]);
    const allowed = new Set([...OPTION_A_STRIKER_PALETTE_HEXES].map((h) => h.toUpperCase()));
    RIGS.forEach((body, row) => STRIKER_SMALL_FRAMES.forEach((frame, col) => {
      const m = manifest[body][frame];
      expect(m.rect).toEqual([col * STRIKER_SMALL_CELL, row * STRIKER_SMALL_CELL, STRIKER_SMALL_CELL, STRIKER_SMALL_CELL]);
      let [x0, y0, x1, y1] = [999, 999, -1, -1];
      for (let y = 0; y < STRIKER_SMALL_CELL; y += 1) for (let x = 0; x < STRIKER_SMALL_CELL; x += 1) {
        const a = small.sheet.getRgba(m.rect[0] + x, m.rect[1] + y)[3];
        if (a === 0) continue;
        if (a !== 255 || !allowed.has(hexAt(small.sheet, m.rect[0] + x, m.rect[1] + y))) throw new Error(`${body} ${frame} ${x},${y}`);
        [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
      }
      expect([x0, y0, x1, y1]).toEqual([...m.bbox]);
      expect(Math.min(x0, y0, 127 - x1, 127 - y1)).toBeGreaterThanOrEqual(2);
    }));
  });

  it("runs with the production art at 78 px: every box within 2 px of the scaled original, both rigs", () => {
    expect(manifest.heightPx).toBe(STRIKER_SMALL_HEIGHT_PX);
    const only = new Set<string>(STRIKER_SMALL_ONLY_FRAMES);
    const shared = STRIKER_SMALL_FRAMES.filter((f) => !only.has(f));
    expect(shared).toEqual(["sprint_0", "carry_tap", "sprint_1", "sprint_2", "sprint_3"]);
    for (const body of RIGS) for (const frame of shared) {
      const full = (atlas[body].frames as unknown as Record<string, { bbox: number[] }>)[frame]!.bbox;
      const s = manifest[body][frame].bbox;
      const want = [full[0]! - 88, full[1]! - 150, full[2]! + 1 - 88, full[3]! + 1 - 150].map((v) => v * STRIKER_SMALL_SCALE);
      [s[0] - STRIKER_SMALL_AX, s[1] - STRIKER_SMALL_AY, s[2] + 1 - STRIKER_SMALL_AX, s[3] + 1 - STRIKER_SMALL_AY]
        .forEach((v, i) => expect(Math.abs(v - want[i]!), `${body} ${frame} edge ${i}`).toBeLessThanOrEqual(2));
    }
  });

  it.each(RIGS)("%s keeps his size through the new poses: no pose change makes him grow or shrink", (body) => {
    // Upright on the line: head top to standing boot, all within 3 px of each other.
    const tops = ["sole_stop", "turn_back", "turn_side", "turn_front", "line_wait", "line_glance", "line_shrug", "arms_wide"] as const;
    const heights = tops.map((f) => STRIKER_SMALL_AY - manifest[body][f].bbox[1]);
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(3);
  });

  it("stays within 0.82x..1.23x of the true height for the whole clip, both motion settings", () => {
    for (const rig of RIGS) {
      const tl = getHybridBackViewTimeline(CLIP, rig);
      const preset = resolveHybridCameraPreset(tl);
      for (const rm of [false, true]) for (let t = 0; t <= tl.durationMs; t += 1000 / 60) {
        const s = sampleHybridClipFrame(tl, t, rm, evaluateHybridClipCamera(preset, tl, resolveHybridClipAnchors(tl, rm), rig, t, "hold_wide"));
        const ratio = STRIKER_SMALL_HEIGHT_PX / (s.striker.projected.scale * 1.85);
        expect(ratio).toBeGreaterThan(0.82);
        expect(ratio).toBeLessThan(1.23);
      }
    }
  });

});

describe("kit, number and face on the small art", () => {
  it.each(RIGS)("%s recolours fully, shows both digits on every rear frame and none once he turns round", (body) => {
    for (const frame of STRIKER_SMALL_FRAMES) {
      const plain = cellOf(body, frame, kit(body, { jerseyNumber: null }));
      const coral = ["#F49A6A", "#E84C3D", "#B42C1D", "#541A28"];
      for (let y = 0; y < 128; y += 1) for (let x = 0; x < 128; x += 1) {
        if (plain.hasPixel(x, y)) expect(coral.slice(1, 3)).not.toContain(hexAt(plain, x, y));
      }
      const numbered = diffPixels(cellOf(body, frame, kit(body)), plain);
      if (!manifest[body][frame].showNumber) {
        expect(frame === "turn_side" || isStrikerSmallFrontFrame(frame), frame).toBe(true);
        expect(numbered).toHaveLength(0);
        continue;
      }
      expect(isStrikerSmallFrontFrame(frame), frame).toBe(false);
      // 3 + 8 digits with outline: the whole 13x9 stamp (11x9 condensed) less its open corners is on the shirt.
      const { nx, ny } = manifest[body][frame];
      expect(numbered.length, `${body} ${frame}`).toBeGreaterThan(manifest[body][frame].numberNarrow ? 76 : 90);
      for (const [x, y] of numbered) {
        expect(Math.abs(x - nx)).toBeLessThanOrEqual(8);
        expect(y).toBeGreaterThanOrEqual(ny - 1);
        expect(y).toBeLessThanOrEqual(ny + 7);
      }
    }
  });

  it("the three-quarter back uses the condensed digits only where the full pair does not fit", () => {
    const narrow = RIGS.flatMap((body) => STRIKER_SMALL_FRAMES.filter((f) => manifest[body][f].numberNarrow).map((f) => `${body} ${f}`));
    expect(narrow).toEqual(["striker turn_back"]);
  });

  it.each([["5x7", PIXEL_FONT_5X7_BOLD, 5], ["4x7", PIXEL_FONT_4X7_CONDENSED, 4]] as const)("has ten distinct %s digits", (_name, font, width) => {
    const glyphs = Object.values(font);
    expect(new Set(glyphs.map((g) => g.join())).size).toBe(10);
    for (const g of glyphs) expect([g.length, ...g.map((r) => r.length)]).toEqual([7, ...Array.from({ length: 7 }, () => width)]);
  });

  it.each(RIGS.flatMap((body) => FRONT.map((frame) => [body, frame] as const)))("%s %s shows two eyes and a mouth on the head in every state", (body, frame) => {
    const base = cellOf(body, frame);
    const [eyeL, eyeR, eyeY, mouthX, mouthY] = STRIKER_SMALL_FRONT_FACE[frame][body];
    for (const state of ["wide", "grin", "happy", "focus", "grit"] as const) for (const look of [-1, 0, 1] as const) {
      const c = base.clone();
      stampStrikerSmallFrontFace(c, frame, state, body === "bear", look);
      const px = diffPixels(c, base);
      const near = (x0: number, y0: number) => px.filter(([x, y]) => x >= x0 - 1 && x <= x0 + 2 && y >= y0 && y <= y0 + 1).length;
      expect(near(eyeL, eyeY), `${state} left eye`).toBeGreaterThanOrEqual(2);
      expect(near(eyeR, eyeY), `${state} right eye`).toBeGreaterThanOrEqual(2);
      expect(px.some(([x, y]) => y >= mouthY && x >= mouthX && x <= mouthX + 4), `${state} mouth`).toBe(true);
      // On him, never on the outline or in the air.
      for (const [x, y] of px) {
        expect(base.hasPixel(x, y), `${state} ${x},${y}`).toBe(true);
        expect(hexAt(base, x, y), `${state} ${x},${y}`).not.toBe("#0E1528");
      }
    }
  });
});

describe("runtime wiring", () => {
  const sources = (over: Partial<LoadedOptionAAtlasSources> = {}): LoadedOptionAAtlasSources => ({
    manifest: atlas as never, strikerSheet: new PixelBuffer(1408, 1760), bearSheet: new PixelBuffer(1408, 1760),
    keeperSheet: new PixelBuffer(1152, 1272), strikerSmall: small, ...over,
  });

  it("recolours per kit and drops the old kit's strip on a skin change", () => {
    const cache = new OptionAStrikerTextureCache(sources());
    const a = kit("striker");
    const b = kit("bear", { jerseyPrimaryHex: "#F2C230" });
    const setA = cache.getOrBuildSmall(a)!;
    expect(cache.getOrBuildSmall(a)).toBe(setA);
    const setB = cache.getOrBuildSmall(b)!;
    expect(setB).not.toBe(setA);
    const destroyA = vi.spyOn(setA.getFrame("heel_hit"), "destroy");
    cache.clearForKitChange(b);
    expect(destroyA).toHaveBeenCalled();
    expect(cache.getOrBuildSmall(b)).toBe(setB);
    expect(cache.getOrBuildSmall(a)).not.toBe(setA);
    cache.destroy();
    expect(diffPixels(recolorStrikerSmallStrip(small, "striker", a), recolorStrikerSmallStrip(small, "bear", b)).length).toBeGreaterThan(1000);
    expect(new OptionAStrikerTextureCache(sources({ strikerSmall: undefined })).getOrBuildSmall(a)).toBeNull();
  });

  const face = (striker: Partial<HybridStrikerFrame>) => {
    const world = new Container();
    const [backdrop, pitch, shadows, onPitch, strikerLayer] = [new Sprite(), new Sprite(), new Container(), new Container(), new Container()];
    const sprite = new Sprite(Texture.EMPTY);
    sprite.position.set(350, 290);
    strikerLayer.addChild(sprite);
    world.addChild(backdrop, pitch, shadows, onPitch, strikerLayer);
    const renderer = new HybridRenderer(
      { world, backdrop, pitch, ledPulse: null, shadows, onPitch, strikerLayer, striker: sprite, keeper: null, screenOverlay: new Container() },
      {
        theme: "matchday", skyTopHex: "#000000", atlas: sources(),
        textures: { fromBuffer: (b) => new Texture({ frame: { x: 0, y: 0, width: b.width, height: b.height } as never }) },
      },
    );
    (renderer as unknown as { renderPitchAndBackdrop: () => void }).renderPitchAndBackdrop = () => {};
    const camera = { camX: 0, camY: 3, camZ: 10, focalLength: 400, horizonY: 120, presetLabel: "wide" as const, dollyU: 0 };
    renderer.render({
      camera, wideCamera: camera, actors: [], strikerZ: 5, keeper: null, numbers: new Map(), teamKit: { primaryHex: "#E84C3D" },
      nowMs: 0, frozen: false, cut: false, windowBottom: 360,
      striker: { frameId: "idle_0", mirror: false, isBear: false, face: "none", cheekCols: 0, lookDir: 0, small: { frame: "line_shrug", face: "happy", look: 0 }, ...striker },
    });
    return strikerLayer.children.find((c) => c !== sprite) as Sprite | undefined;
  };

  it.each([false, true])("draws the face at native scale on the small head (bear %s)", (isBear) => {
    const f = face({ isBear })!;
    expect(f.visible).toBe(true);
    expect([f.scale.x, f.scale.y]).toEqual([1, 1]);
    const [eyeL, eyeR, eyeY] = STRIKER_SMALL_FRONT_FACE.line_shrug[isBear ? "bear" : "striker"];
    expect(f.x).toBeGreaterThanOrEqual(350 - STRIKER_SMALL_AX + eyeL - 1);
    expect(f.x + f.texture.width).toBeLessThanOrEqual(350 - STRIKER_SMALL_AX + eyeR + 3);
    expect(f.y).toBe(290 - STRIKER_SMALL_AY + eyeY);
  });

  it("draws no face on a rear frame", () => {
    expect(face({ small: { frame: "sole_stop", face: "none", look: 0 } })?.visible ?? false).toBe(false);
  });

  it("director hands the acting to the renderer and the host, on every tick, and to #3 only", () => {
    const frames: HybridRenderFrame[] = [];
    const renderer = { beginClip: () => {}, endClip: () => {}, prewarm: () => {}, render: (f: HybridRenderFrame) => frames.push(f) };
    const director = new HybridDirector(renderer as never, () => null);
    director.begin(CLIP, "striker", 42, false);
    for (let t = 0; t <= 1900; t += 1000 / 60) {
      const sample = director.sample(t);
      director.strikerFrame(CLIP, t, selectOptionAFrame(CLIP, t));
      const want = sampleHybridStrikerActing(CLIP, sample.animClockMs, false)!;
      expect(director.smallStrikerFrame(CLIP, sample.animClockMs)).toBe(want.frame);
      expect(director.smallStrikerFrame("tap_in_back_post", sample.animClockMs)).toBeNull();
      director.apply(sample, t, { keeperOverrideActive: false, windowBottom: 360, worldOffset: { x: 0, y: 0 } });
      expect(frames.at(-1)!.striker!.small).toEqual(want);
      expect(frames.at(-1)!.keeper!.grounded).toBe(true);
      expect(frames.at(-1)!.ball!.sizePx).toBe(12);
    }
    director.end();
    // He never faces us without a face.
    for (const f of frames) if (isStrikerSmallFrontFrame(f.striker!.small!.frame)) expect(f.striker!.small!.face).not.toBe("none");
  });

  it("harness measures the small art, not the 116 px one", () => {
    const tl = getHybridBackViewTimeline(CLIP, "striker");
    const camera = evaluateHybridClipCamera(resolveHybridCameraPreset(tl), tl, resolveHybridClipAnchors(tl, false), "striker", 0, "hold_wide");
    const sample = sampleHybridClipFrame(tl, 0, false, camera);
    const box = strikerBoxProvider(CLIP, "striker", false)(sample, camera, 0)!;
    const [l, t, r, b] = manifest.striker.sprint_0.bbox;
    expect([box.right - box.left, box.bottom - box.top]).toEqual([r + 1 - l, b + 1 - t]);
  });
});

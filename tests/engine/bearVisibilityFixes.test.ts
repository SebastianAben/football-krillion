/**
 * Regression tests for "the Bear striker disappears" (Phase 1 bug search, 12 Dec 2026).
 *
 * Root causes covered:
 *  1. Mirror cache: generic celebrations (knee slide toward screen-left) asked for mirrored
 *     frames that the compact mirrored sheet never packed -> `Texture.EMPTY` for ~970 ms.
 *  2. Framing push: the keeper-overlap solver pushed `framingCamX` to ±1.0 for the Bear only,
 *     moving the striker outside the PAR (x 184..456), which mobile cover-fit crops.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Texture } from "pixi.js";
import type { CelebrationPlan, GenericCelebrationId } from "@/contracts/celebrations";
import { GOAL_ANIMATIONS, type GoalAnimationId } from "@/contracts/game";
import type { ModularSpriteRigSpec } from "@/contracts/skins";
import {
  createCelebrationSampleScratch,
  resolveCelebration,
  sampleGenericCelebration,
} from "@/engine/stage/celebrationPlan";
import {
  AUTHORED_LATERAL_RUN_M,
  STRIKER_PAR_MAX_X,
  STRIKER_PAR_MIN_X,
  getBackViewTimeline,
  sampleBackViewAnimation,
  type StrikerRigKind,
} from "@/engine/stage/backViewTimeline";
import { STAGE_PROTECTED_RECT } from "@/engine/stage/fitStage";
import {
  OptionAStrikerTextureCache,
  assertOptionASheetPaletteExact,
  OPTION_A_BOOTS_DARK_RAMPS,
  OPTION_A_SKIN_RAMPS,
  OPTION_A_BEAR_FUR_RAMPS,
  OPTION_A_JERSEY_CORAL_RAMPS,
  packedRgbToHex,
  packRgbKey,
  type LoadedOptionAAtlasSources,
  type OptionAAtlasManifest,
} from "@/engine/stage/optionAAtlas";
import {
  CELEBRATION_MIRRORABLE_OPTION_A_FRAMES,
  FRONT_FACING_OPTION_A_FRAMES,
  getMirroredOptionAFrameIds,
  selectOptionAFrame,
  type OptionAStrikerFrameId,
} from "@/engine/stage/optionAFrameTimeline";
import { PixelBuffer } from "@/engine/stage/pixelArtFactory";
import { KNEE_SLIDE_FRAMES } from "@/engine/stage/kneeSlide";
import { BACKFLIP_COLS, BACKFLIP_POSES, BACKFLIP_ROWS } from "@/engine/stage/backflip";
import { decodeShippedRgbaPng } from "./decodeTestPng";

const TICK_MS = 1000 / 60;
const RIGS: readonly StrikerRigKind[] = ["striker", "bear"];
const GENERIC_IDS: readonly GenericCelebrationId[] = [
  "fist_pump",
  "knee_slide",
  "acrobatic_backflip",
  "power_roar",
  "cold_shrug_arms_wide",
];
const DURATION_MS: Readonly<Record<GenericCelebrationId, number>> = {
  fist_pump: 900,
  knee_slide: 970,
  acrobatic_backflip: 1000,
  power_roar: 1000,
  cold_shrug_arms_wide: 1400,
};
const ALL_CLIPS = Object.keys(GOAL_ANIMATIONS) as GoalAnimationId[];

const HUMAN_RIG: ModularSpriteRigSpec = {
  rigVersion: "1.0",
  frameWidth: 96,
  frameHeight: 128,
  bodyLayer: "human_athletic",
  headMascotLayer: "human_fade",
  jerseyLayer: "jersey_solid",
  jerseyPrimaryHex: "#2476D8",
  jerseySecondaryHex: "#F4F8FF",
  jerseyNumber: 10,
  fxLayer: null,
};
const BEAR_RIG: ModularSpriteRigSpec = {
  rigVersion: "1.0",
  frameWidth: 64,
  frameHeight: 128,
  bodyLayer: "body_animal_stout",
  headMascotLayer: "bear_grizzly",
  jerseyLayer: "jersey_classic_v1",
  jerseyPrimaryHex: "#1E88E5",
  jerseySecondaryHex: "#F5F7FA",
  jerseyNumber: 10,
  fxLayer: null,
};

interface EmittedFrame {
  readonly frameId: OptionAStrikerFrameId;
  readonly mirror: boolean;
  readonly where: string;
}

/** Every striker screen X a celebration can start from: each clip's real resolved X per rig. */
function celebrationStartXs(rig: StrikerRigKind): number[] {
  const xs = new Set<number>([STRIKER_PAR_MIN_X, 200, 320, 321, 440, STRIKER_PAR_MAX_X]);
  for (const id of ALL_CLIPS) {
    const tl = getBackViewTimeline(id, rig);
    for (const reduced of [false, true]) {
      for (let ms = tl.impactAtMs; ms <= tl.durationMs; ms += TICK_MS) {
        xs.add(sampleBackViewAnimation(id, ms, reduced, rig).striker.projected.screenX);
      }
    }
  }
  return [...xs];
}

const celebrationFrameMemo = new Map<StrikerRigKind, EmittedFrame[]>();

/** Collects every distinct (frameId, mirror) pair the generic celebration sampler can emit. */
function collectCelebrationFrames(rig: StrikerRigKind): EmittedFrame[] {
  const memo = celebrationFrameMemo.get(rig);
  if (memo) return memo;
  const seen = new Map<string, EmittedFrame>();
  const scratch = createCelebrationSampleScratch();
  const xs = celebrationStartXs(rig);
  for (const id of GENERIC_IDS) {
    for (const leadIn of [undefined, "swagger"] as const) {
      const plan: CelebrationPlan = {
        id,
        source: "generic",
        startMs: 0,
        durationMs: DURATION_MS[id],
        ...(leadIn ? { leadIn } : {}),
      };
      for (const reduced of [false, true]) {
        for (const x of xs) {
          for (let ms = 0; ms <= plan.durationMs; ms += TICK_MS / 2) {
            if (!sampleGenericCelebration(plan, ms, x, reduced, scratch)) continue;
            const key = `${scratch.frameId}|${scratch.mirror}`;
            if (seen.has(key)) continue;
            seen.set(key, {
              frameId: scratch.frameId,
              mirror: scratch.mirror,
              where: `${rig} ${id}${leadIn ? "+swagger" : ""} x=${x} rm=${reduced} @${Math.round(ms)}ms`,
            });
          }
        }
      }
    }
  }
  const out = [...seen.values()];
  celebrationFrameMemo.set(rig, out);
  return out;
}

function loadManifest(): OptionAAtlasManifest {
  return JSON.parse(
    readFileSync(resolve(process.cwd(), "public/art/sprites/option-a/atlas-manifest.json"), "utf8")
  ) as OptionAAtlasManifest;
}

function stubCanvas2D() {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation((() => ({
    imageSmoothingEnabled: false,
    createImageData: (width: number, height: number) => ({
      width,
      height,
      data: new Uint8ClampedArray(width * height * 4),
    }),
    putImageData() {},
    drawImage() {},
    getImageData: (_x: number, _y: number, w: number, h: number) => ({
      data: new Uint8ClampedArray(w * h * 4),
    }),
  })) as unknown as HTMLCanvasElement["getContext"]);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Bear visibility: mirrored celebration frames (root cause 1)", () => {
  it("never mirrors a front-facing frame and lists no front-facing frame as mirrorable", () => {
    for (const frameId of CELEBRATION_MIRRORABLE_OPTION_A_FRAMES) {
      expect(FRONT_FACING_OPTION_A_FRAMES.has(frameId), frameId).toBe(false);
    }
    for (const frameId of getMirroredOptionAFrameIds()) {
      expect(FRONT_FACING_OPTION_A_FRAMES.has(frameId), frameId).toBe(false);
    }
    for (const rig of RIGS) {
      for (const f of collectCelebrationFrames(rig)) {
        if (f.mirror) {
          expect(FRONT_FACING_OPTION_A_FRAMES.has(f.frameId), `${f.where} mirrors ${f.frameId}`).toBe(false);
        }
      }
    }
  });

  it("exercises both slide directions (sigma ±1) for the knee slide", () => {
    const scratch = createCelebrationSampleScratch();
    const plan = resolveCelebration({
      animationId: "outside_box_dipping_knuckleball",
      tier: "outside_box",
      startMs: 0,
    })!;
    expect(plan.id).toBe("knee_slide");
    sampleGenericCelebration(plan, 40, 440, false, scratch);
    expect(scratch).toMatchObject({ travelDir: -1, mirror: true, frameId: "run_0" });
    sampleGenericCelebration(plan, 400, 440, false, scratch);
    // The rear three-quarter glide follows travel. Only the body pixels flip, before numbering.
    expect(scratch).toMatchObject({ travelDir: -1, mirror: true, kneeSlideFrame: "lean_b" });
    sampleGenericCelebration(plan, 40, 200, false, scratch);
    expect(scratch).toMatchObject({ travelDir: 1, mirror: false });
  });

  it("packs every (frame, mirror) pair a generic celebration emits, for both rigs and motion settings", () => {
    const mirrored = new Set(getMirroredOptionAFrameIds());
    let mirroredSamples = 0;
    for (const rig of RIGS) {
      for (const f of collectCelebrationFrames(rig)) {
        if (!f.mirror) continue; // unmirrored sets pack all 75 frames
        mirroredSamples += 1;
        expect(mirrored.has(f.frameId), `${f.where}: mirrored ${f.frameId} missing from compact sheet`).toBe(true);
      }
    }
    // Guard against a vacuous pass: the knee slide toward screen-left must have been sampled.
    expect(mirroredSamples).toBeGreaterThan(0);
  });

  it("never resolves a celebration or goal-clip frame to Texture.EMPTY from the real texture cache", () => {
    stubCanvas2D();
    const manifest = loadManifest();
    const sources: LoadedOptionAAtlasSources = {
      manifest,
      strikerSheet: new PixelBuffer(manifest.cell * manifest.cols, manifest.cell * 10),
      bearSheet: new PixelBuffer(manifest.cell * manifest.cols, manifest.cell * 10),
      keeperSheet: new PixelBuffer(1152, 1272),
    };
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const cache = new OptionAStrikerTextureCache(sources);
    try {
      for (const [rigKind, rig] of [["striker", HUMAN_RIG], ["bear", BEAR_RIG]] as const) {
        // Generic celebrations.
        for (const f of collectCelebrationFrames(rigKind)) {
          const set = cache.getOrBuild(rig, f.mirror);
          expect(set.hasFrame(f.frameId), `${f.where}: ${f.frameId} m=${f.mirror}`).toBe(true);
          const tex = set.getFrame(f.frameId);
          expect(tex, `${f.where}: ${f.frameId} m=${f.mirror}`).not.toBe(Texture.EMPTY);
        }
        // Goal clips (mirrorBase schedules) under both motion settings.
        const clipPairs = new Map<string, string>();
        for (const id of ALL_CLIPS) {
          const tl = getBackViewTimeline(id, rigKind);
          for (const reduced of [false, true]) {
            for (let ms = 0; ms <= tl.durationMs; ms += TICK_MS) {
              const sel = selectOptionAFrame(id, ms, { rigKind, reducedMotion: reduced });
              const key = `${sel.frameId}|${sel.mirror}`;
              if (!clipPairs.has(key)) clipPairs.set(key, `${rigKind} ${id} @${Math.round(ms)}`);
            }
          }
        }
        for (const [key, where] of clipPairs) {
          const [frameId, mirror] = key.split("|") as [OptionAStrikerFrameId, string];
          const set = cache.getOrBuild(rig, mirror === "true");
          expect(set.hasFrame(frameId), `${where} ${key}`).toBe(true);
          expect(set.getFrame(frameId), `${where} ${key}`).not.toBe(Texture.EMPTY);
        }
      }
      // No on-demand fallback was needed anywhere above.
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      cache.destroy();
    }
  });

  it("safety net: builds an unpacked mirrored frame on demand (never Texture.EMPTY) and logs once", () => {
    stubCanvas2D();
    const manifest = loadManifest();
    const sources: LoadedOptionAAtlasSources = {
      manifest,
      strikerSheet: new PixelBuffer(manifest.cell * manifest.cols, manifest.cell * 10),
      bearSheet: new PixelBuffer(manifest.cell * manifest.cols, manifest.cell * 10),
      keeperSheet: new PixelBuffer(1152, 1272),
    };
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const cache = new OptionAStrikerTextureCache(sources);
    try {
      const set = cache.getOrBuild(BEAR_RIG, true);
      // `dejected_slump` is front-facing and therefore intentionally not packed mirrored.
      expect(set.hasFrame("dejected_slump")).toBe(false);
      expect(set.frames.dejected_slump).toBe(Texture.EMPTY);
      const first = set.getFrame("dejected_slump");
      expect(first).not.toBe(Texture.EMPTY);
      expect(first.width).toBe(manifest.cell);
      expect(set.getFrame("dejected_slump")).toBe(first);
      expect(errorSpy).toHaveBeenCalledTimes(1);
      expect(String(errorSpy.mock.calls[0]?.[0])).toContain("dejected_slump");
    } finally {
      cache.destroy();
    }
  });
});

describe("Bear visibility: striker stays inside the PAR (root cause 2)", () => {
  it("uses the PB05a PAR x-range as the striker guard", () => {
    expect(STRIKER_PAR_MIN_X).toBe(STAGE_PROTECTED_RECT.left);
    expect(STRIKER_PAR_MAX_X).toBe(STAGE_PROTECTED_RECT.right);
  });

  /**
   * The guard is on the feet anchor (`strikerSprite.anchor` = baked ax/ay, the ground contact
   * point), with zero margin: x must lie in [184, 456] on every visible tick of every clip,
   * including contact, run-up and the post-goal celebration run. Dolly clips cull the striker
   * when he leaves the window bottom (`visible === false`); those ticks are not drawn.
   */
  it.each(ALL_CLIPS.flatMap((id) => RIGS.map((rig) => [id, rig] as const)))(
    "%s (%s): striker feet anchor stays within PAR x for the whole visible clip",
    (id, rig) => {
      const tl = getBackViewTimeline(id, rig);
      for (const reduced of [false, true]) {
        let visibleTicks = 0;
        for (let ms = 0; ms <= tl.durationMs; ms += TICK_MS) {
          const s = sampleBackViewAnimation(id, ms, reduced, rig);
          if (!s.striker.visible) continue;
          visibleTicks += 1;
          const x = s.striker.projected.screenX;
          const where = `${rig} ${id} rm=${reduced} @${Math.round(ms)}ms x=${x} camX=${tl.framingCamX}`;
          expect(x, where).toBeGreaterThanOrEqual(STRIKER_PAR_MIN_X);
          expect(x, where).toBeLessThanOrEqual(STRIKER_PAR_MAX_X);
        }
        expect(visibleTicks).toBeGreaterThan(0);
        // Contact point explicitly.
        const contact = sampleBackViewAnimation(id, tl.contactTimeMs, reduced, rig);
        if (contact.striker.visible) {
          expect(contact.striker.projected.screenX).toBeGreaterThanOrEqual(STRIKER_PAR_MIN_X);
          expect(contact.striker.projected.screenX).toBeLessThanOrEqual(STRIKER_PAR_MAX_X);
        }
      }
    }
  );

  it("no longer pushes the Bear to the camera clamp in a way that leaves the PAR", () => {
    for (const id of ["inside_box_near_post_drive", "inside_box_penalty_finesse"] as const) {
      const tl = getBackViewTimeline(id, "bear");
      const contact = sampleBackViewAnimation(id, tl.contactTimeMs, false, "bear");
      expect(contact.striker.projected.screenX).toBeGreaterThanOrEqual(STRIKER_PAR_MIN_X);
      expect(contact.striker.projected.screenX).toBeLessThanOrEqual(STRIKER_PAR_MAX_X);
    }
  });

  /**
   * The celebration path forces `strikerSprite.visible = true`. That must never un-cull a
   * dolly striker, so the sampler itself must report him visible for the whole celebration
   * window (reaction -> clip end, which the epilogue then freezes).
   */
  it("keeps the striker sampler-visible from celebration start to clip end on every goal clip", () => {
    for (const id of ALL_CLIPS.filter((clip) => !clip.startsWith("miss_"))) {
      for (const rig of RIGS) {
        const tl = getBackViewTimeline(id, rig);
        const reactionAtMs =
          tl.camera.mode === "dolly" ? tl.camera.reactionCutAtMs : tl.impactAtMs + 180;
        for (const reduced of [false, true]) {
          for (let ms = reactionAtMs; ms <= tl.durationMs; ms += TICK_MS) {
            expect(sampleBackViewAnimation(id, ms, reduced, rig).striker.visible, `${rig} ${id} @${Math.round(ms)}`).toBe(true);
          }
          expect(sampleBackViewAnimation(id, tl.durationMs, reduced, rig).striker.visible).toBe(true);
        }
      }
    }
  });

  /** Re-framing moves `ballStart` (camX + contact nudge): the Bear's shots must still score. */
  it.each(ALL_CLIPS.filter((clip) => !clip.startsWith("miss_")))(
    "%s (bear): ball still enters the goalmouth after the PAR re-frame",
    (id) => {
      const tl = getBackViewTimeline(id, "bear");
      let before = tl.contactTimeMs;
      let after = tl.impactAtMs;
      expect(sampleBackViewAnimation(id, after, false, "bear").ball.position.zM).toBeLessThanOrEqual(0);
      for (let step = 0; step < 40; step += 1) {
        const middle = (before + after) / 2;
        if (sampleBackViewAnimation(id, middle, false, "bear").ball.position.zM > 0) before = middle;
        else after = middle;
      }
      const crossing = sampleBackViewAnimation(id, after, false, "bear").ball.position;
      expect(crossing.zM).toBeCloseTo(0);
      expect(Math.abs(crossing.xM)).toBeLessThanOrEqual(3.4);
      expect(crossing.yM).toBeGreaterThanOrEqual(id === "tap_in_goal_line_walk_in" ? 0.11 : 0.15);
      expect(crossing.yM).toBeLessThanOrEqual(id === "screamer_30_yard_thunderbastard" ? 2.39 : 2.35);
    }
  );

  it("only ever shortens the authored celebration run, never lengthens it", () => {
    for (const id of ALL_CLIPS) {
      for (const rig of RIGS) {
        const run = getBackViewTimeline(id, rig).lateralRunM;
        expect(run).toBeGreaterThan(0);
        expect(run).toBeLessThanOrEqual(AUTHORED_LATERAL_RUN_M);
      }
    }
  });
});

describe("baked knee slide", () => {
  it.each([HUMAN_RIG, BEAR_RIG])("registers both knees and finishes on both boots for $bodyLayer", (rig) => {
    stubCanvas2D();
    const manifest = loadManifest();
    const { cell } = manifest;
    const png = decodeShippedRgbaPng("public/art/sprites/option-a/knee-slide.png");
    const sheet = new PixelBuffer(png.width, png.height, png.data);
    expect([sheet.width, sheet.height]).toEqual([cell * KNEE_SLIDE_FRAMES.length, cell * 2]);
    assertOptionASheetPaletteExact(sheet, "knee slide");
    const blank = new PixelBuffer(cell * manifest.cols, cell * 10);
    const cache = new OptionAStrikerTextureCache({
      manifest, kneeSlideSheet: sheet, strikerSheet: blank, bearSheet: blank, keeperSheet: blank,
    });
    try {
      for (const mirror of [false, true]) {
        const set = cache.getOrBuild(rig, mirror);
        const source = set.getKneeSlideFrame("touch")!.source;
        expect(source.scaleMode).toBe("nearest");
        for (const [i, id] of KNEE_SLIDE_FRAMES.entries()) {
          const texture = set.getKneeSlideFrame(id)!;
          expect(texture.source).toBe(source);
          expect(texture.frame.x).toBe(i * cell);
          expect(texture).toBe(set.getKneeSlideFrame(id));
        }
      }
      const set = cache.getOrBuild(rig, false);
      const row = manifest.kneeSlide![set.body];
      const y0 = set.body === "bear" ? cell : 0;
      const boots = new Set<string>(OPTION_A_BOOTS_DARK_RAMPS);
      const skin = new Set<string>(set.body === "bear" ? OPTION_A_BEAR_FUR_RAMPS : OPTION_A_SKIN_RAMPS);
      const jersey = new Set<string>(OPTION_A_JERSEY_CORAL_RAMPS);
      for (const id of ["touch", "lean_a", "lean_b", "stop", "arms_up", "breath"] as const) {
        const x0 = set.getKneeSlideFrame(id)!.frame.x;
        const bootY: number[] = [], shirtY: number[] = [], handY: number[] = [];
        const contacts = new Set<number>();
        for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) {
          const [r, g, b, a] = sheet.getRgba(x0 + x, y0 + y);
          if (!a) continue;
          const hex = packedRgbToHex(packRgbKey(r, g, b));
          if (jersey.has(hex)) shirtY.push(y);
          if (boots.has(hex)) bootY.push(y);
          if (skin.has(hex) && Math.abs(x - set.ax) > 24) handY.push(y);
          if (y >= set.ay - 6) contacts.add(x - set.ax);
        }
        expect(bootY.length).toBeGreaterThan(0);
        expect(shirtY.length).toBeGreaterThan(0);
        if (id === "arms_up" || id === "breath") {
          expect(Math.max(...bootY)).toBe(set.ay + 4);
          expect(Math.min(...handY)).toBeLessThan(Math.min(...shirtY) - 12);
        } else {
          expect(row[id].knees).toEqual(row.touch.knees);
          expect(row[id].knees.every(x => contacts.has(x))).toBe(true);
          expect(Math.max(...bootY)).toBeLessThan(set.ay + 4);
          expect(Math.max(...shirtY)).toBeGreaterThan(set.ay - 32);
        }
      }
    } finally {
      cache.destroy();
    }
  });
});

describe("baked backflip cells", () => {
  it.each([HUMAN_RIG, BEAR_RIG])("builds the full turn for $bodyLayer with boots above the shirt at inversion", (rig) => {
    stubCanvas2D();
    const manifest = loadManifest();
    const { cell } = manifest;
    const png = decodeShippedRgbaPng("public/art/sprites/option-a/backflip.png");
    const sheet = new PixelBuffer(png.width, png.height, png.data);
    expect([sheet.width, sheet.height]).toEqual([cell * BACKFLIP_COLS, cell * BACKFLIP_ROWS * 2]);
    assertOptionASheetPaletteExact(sheet, "backflip");
    const blank = new PixelBuffer(manifest.cell * manifest.cols, manifest.cell * 10);
    const cache = new OptionAStrikerTextureCache({
      manifest, backflipSheet: sheet, strikerSheet: blank, bearSheet: blank, keeperSheet: blank,
    });
    try {
      const set = cache.getOrBuild(rig, false);
      const offset = set.body === "bear" ? cell * BACKFLIP_ROWS : 0;
      const boots = new Set<string>(OPTION_A_BOOTS_DARK_RAMPS);
      const jersey = new Set<string>(OPTION_A_JERSEY_CORAL_RAMPS);
      for (const [i, [, degrees]] of BACKFLIP_POSES.entries()) {
        const texture = set.getBackflipFrame(i)!;
        expect(texture).toBe(set.getBackflipFrame(i));
        expect(texture.source.scaleMode).toBe("nearest");
        const bootY: number[] = [], shirtY: number[] = [];
        for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) {
          const [r, g, b, alpha] = sheet.getRgba(texture.frame.x + x, offset + texture.frame.y + y);
          if (!alpha) continue;
          const hex = packedRgbToHex(packRgbKey(r, g, b));
          if (boots.has(hex)) bootY.push(y);
          if (jersey.has(hex)) shirtY.push(y);
        }
        expect(bootY.length).toBeGreaterThan(0);
        expect(shirtY.length).toBeGreaterThan(0);
        if (degrees === 180) expect(Math.max(...bootY)).toBeLessThan(Math.min(...shirtY));
        if (degrees === 0 || degrees === 360) expect(Math.min(...bootY)).toBeGreaterThan(Math.max(...shirtY));
      }
    } finally {
      cache.destroy();
    }
  });
});

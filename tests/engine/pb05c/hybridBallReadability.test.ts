/**
 * PB05c far-ball readability (owner feedback 20 Dec 2026: "as the ball gets farther away it just
 * looks like a blue dot"), on the REAL `StadiumStageController` host loop (Pixi `Application`
 * mocked as in hybridDirectorParity).
 *
 * Root cause (measured): in front of the goal the ball sprite sits in `npc_on_pitch_layer`, but the
 * trail Graphics sits in `ball_in_front_layer`, which renders ABOVE it, and trail point 0 is the
 * ball's own position. So the saturated 2x2 cyan trail core was painted over the centre of a 6 px,
 * low-contrast ball. On the hybrid path only:
 * - the far buckets (5 / 7) draw a readable ball (`buildHybridBallFrame`: dark #0E1528 outline,
 *   white core, highlight pixel, one moving panel pixel), same footprint as the legacy bucket;
 * - the trail never touches the ball's box + 1 px, is never wider than the ball core, never
 *   brighter than it, desaturates with depth and only traces strong curls at the far bucket.
 *
 * Legacy guard: with an empty rollout the controller's ball, shadow, trail and world-FX output
 * for 5 trail styles is pinned below, including the Tier 3 knee-contact spray.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Graphics, type Sprite, type Texture } from "pixi.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GOAL_ANIMATIONS, GOAL_ANIMATION_LIST, type GoalAnimationId } from "@/contracts/game";
import type { LoadedOptionAAtlasSources, OptionAAtlasManifest } from "@/engine/stage/optionAAtlas";
import {
  BALL_FOOTPRINT_PX,
  HYBRID_FAR_BALL_CORE_PX,
  HYBRID_FAR_BALL_SIZES,
  PixelBuffer,
  buildHybridFarBallBuffer,
  type HybridFarBallTextures,
  type HybridFarBallVariant,
} from "@/engine/stage/pixelArtFactory";
import {
  HYBRID_TRAIL_POINTS_BY_SIZE,
  ballExclusionRect,
  ballFootprintRect,
  hybridBallCoreHex,
  hybridTrailHex,
  lumaOfHex,
  rectsOverlap,
  saturationOfHex,
} from "@/engine/stage/hybridBallLook";
import { HYBRID_CLIPS } from "@/engine/stage/hybrid/hybridRollout";
import type { BallSizePx } from "@/engine/stage/pitchProjection";
import { StadiumStageController } from "@/engine/stage/stadiumStageController";
import { SYNTHETIC_FIXTURE_SKINS } from "@/repositories/local/syntheticFixtures";
import { decodeShippedRgbaPng } from "../decodeTestPng";

const pixi = vi.hoisted(() => ({ tick: vi.fn() }));
const loaders = vi.hoisted(() => ({ art: vi.fn(), optionA: vi.fn() }));

vi.mock("pixi.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("pixi.js")>();
  return {
    ...actual,
    Application: class {
      readonly stage = new actual.Container();
      readonly canvas = document.createElement("canvas");
      renderer: { name: string; resize: () => void; render: () => void; background: { color: number } } | undefined;
      readonly ticker = {
        started: false,
        maxFPS: 60,
        start: () => { this.ticker.started = true; },
        stop: () => { this.ticker.started = false; },
        add: (tick: typeof pixi.tick) => { pixi.tick.mockImplementation(tick); },
        remove: vi.fn(),
      };
      async init() {
        this.renderer = { name: "webgl", resize() {}, render() {}, background: { color: 0 } };
      }
      render() {}
      destroy(options: { removeView: boolean }, stageOptions: { children: boolean }) {
        if (options.removeView) this.canvas.remove();
        this.stage.destroy(stageOptions);
      }
    },
  };
});

vi.mock("@/engine/stage/pixelArtFactory", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/engine/stage/pixelArtFactory")>(),
  loadRealStageArtSources: loaders.art,
}));

vi.mock("@/engine/stage/optionAAtlas", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/engine/stage/optionAAtlas")>(),
  loadOptionAAtlasSources: loaders.optionA,
}));

const TICK_MS = 1000 / 60;
const HUMAN_RIG = SYNTHETIC_FIXTURE_SKINS.find((s) => s.rig.bodyLayer === "body_human_striker")!.rig;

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

function bootMocks() {
  loaders.art.mockResolvedValue({});
  loaders.optionA.mockResolvedValue(atlas());
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation((() => ({
    createImageData: (width: number, height: number) => ({ data: new Uint8ClampedArray(width * height * 4) }),
    putImageData() {},
    drawImage() {},
    imageSmoothingEnabled: false,
  })) as unknown as HTMLCanvasElement["getContext"]);
}

afterEach(() => {
  vi.restoreAllMocks();
});

/** Private host members this test reads (the stage exposes no ball/trail getters). */
interface HostInternals {
  readonly ballSprite: Sprite | null;
  readonly ballShadowSprite: Sprite | null;
  readonly ballTrailFrontGraphics: Graphics | null;
  readonly ballTrailBehindGraphics: Graphics | null;
  readonly worldFxGraphics: Graphics | null;
  readonly themeTextures: { readonly ball: { readonly bySize: Record<number, Record<string, Texture | readonly Texture[]>> } } | null;
  readonly hybridFarBall: { readonly textures: HybridFarBallTextures } | null;
  readonly activeAnimation: { readonly ballSizePx: BallSizePx; readonly elapsedMs: number } | null;
  readonly hybridDirector: { readonly timeline: { readonly flightStartMs: number; readonly impactAtMs: number } | null } | null;
  getHybridDebugInfo(): { readonly active: boolean; readonly stats: { readonly npcTextureKeys: number } | null };
}

/** "size:variant[:frame]" for a host ball texture, "?" for a texture outside the legacy ball atlas. */
function legacyBallTextureId(host: HostInternals, texture: Texture | undefined): string {
  if (!texture || !host.themeTextures) return "none";
  for (const [size, set] of Object.entries(host.themeTextures.ball.bySize)) {
    for (const [variant, value] of Object.entries(set)) {
      if (Array.isArray(value)) {
        const idx = value.indexOf(texture);
        if (idx >= 0) return `${size}:${variant}:${idx}`;
      } else if (value === texture) {
        return `${size}:${variant}`;
      }
    }
  }
  return "?";
}

interface GraphicsRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly color: number;
}

/** Every filled rect drawn into a Graphics this frame, with its fill colour (24-bit). */
function graphicsRects(g: Graphics | null): GraphicsRect[] {
  if (!g) return [];
  const out: GraphicsRect[] = [];
  for (const instruction of g.context.instructions) {
    if (instruction.action !== "fill") continue;
    const data = instruction.data as { style: { color: number }; path: { instructions: Array<{ action: string; data: unknown[] }> } };
    for (const p of data.path.instructions) {
      if (p.action !== "rect") continue;
      const [x, y, w, h] = p.data as number[];
      out.push({ x: x!, y: y!, w: w!, h: h!, color: data.style.color });
    }
  }
  return out;
}

/** Serialised Graphics recording (every action, not only rects) for the legacy fingerprint. */
function graphicsFingerprint(g: Graphics | null): unknown {
  if (!g) return null;
  return g.context.instructions.map((instruction) => {
    const data = instruction.data as { style: { color: number; alpha: number; width?: number }; path: { instructions: Array<{ action: string; data: unknown[] }> } };
    return [instruction.action, data.style.color, data.style.alpha, data.style.width ?? null,
      data.path.instructions.map((p) => [p.action, ...p.data.map((v) => (typeof v === "number" ? v : null))])];
  });
}

interface TickProbe {
  readonly tickIndex: number;
  readonly host: HostInternals;
}

async function runClip(
  animationId: GoalAnimationId,
  options: { readonly hybrid: boolean | "live"; readonly reducedMotion?: boolean },
  onTick: (probe: TickProbe) => void,
): Promise<void> {
  bootMocks();
  const controller = new StadiumStageController({
    pauseOnHidden: false,
    reducedMotion: options.reducedMotion ?? false,
    equippedRig: HUMAN_RIG,
    hybridClips: options.hybrid === true ? new Set([animationId]) : null,
    hybridRollout: options.hybrid === false ? new Set() : undefined,
  });
  try {
    await controller.init(document.createElement("div"));
    controller.dispatch({
      type: "PLAY_ANIMATION",
      animationId,
      outcome: GOAL_ANIMATIONS[animationId].outcome,
      pointsAwarded: 0,
      skinBonusPoints: 0,
      cosmeticSeed: 42,
    });
    const host = controller as unknown as HostInternals;
    for (let tickIndex = 0; tickIndex < 400; tickIndex += 1) {
      pixi.tick({ deltaMS: TICK_MS, FPS: 60 });
      if (controller.getPlayback().status !== "playing") break;
      onTick({ tickIndex, host });
    }
  } finally {
    controller.destroy();
  }
}

/** Cyan ribbon (#7), blaze + embers (#10), comet + lightning + glowPink (#14), knuckle (#8), grey ribbon (#16). */
const LEGACY_CLIPS: readonly GoalAnimationId[] = [
  "outside_box_top_bins_curler",
  "screamer_30_yard_thunderbastard",
  "half_field_halfway_meteor_strike",
  "outside_box_dipping_knuckleball",
  "miss_fingertip_save",
];

async function legacyFingerprint(clips = LEGACY_CLIPS, hybrid: false | "live" = false): Promise<string> {
  const hash = createHash("sha256");
  for (const clip of clips) {
    await runClip(clip, { hybrid }, ({ tickIndex, host }) => {
      expect(host.getHybridDebugInfo().active).toBe(false);
      const ball = host.ballSprite!;
      const shadow = host.ballShadowSprite!;
      hash.update(JSON.stringify([
        clip, tickIndex,
        ball.visible, legacyBallTextureId(host, ball.texture), ball.x, ball.y, ball.zIndex, ball.tint, ball.parent?.label ?? null,
        shadow.visible, legacyBallTextureId(host, shadow.texture), shadow.x, shadow.y,
        graphicsFingerprint(host.ballTrailFrontGraphics),
        graphicsFingerprint(host.ballTrailBehindGraphics),
        graphicsFingerprint(host.worldFxGraphics),
      ]));
    });
  }
  return hash.digest("hex");
}

describe("PB05c ball readability: legacy director output is unchanged", () => {
  it("keeps the other 12 clips byte-identical to an empty rollout", async () => {
    const legacy = GOAL_ANIMATION_LIST.map(({ id }) => id).filter((id) => !HYBRID_CLIPS.has(id));
    expect(legacy).toHaveLength(12);
    expect(await legacyFingerprint(legacy, "live")).toBe(await legacyFingerprint(legacy));
  }, 120_000);

  it("ball sprite, shadow, trail and world-FX graphics hash to the pre-change recording (empty rollout)", async () => {
    const first = await legacyFingerprint();
    // legacyFingerprint only (formerly ad018935c8abade81b948e3fef661a9ebeb14a2b770abc550b4878a80eccdbe9).
    // Knee-contact spray changes worldFxGraphics at #7 ticks 94–132 and #8 ticks 97–135.
    // All 747 samples still match for ball, shadow and both trails. C12 events are untouched.
    expect(first).toBe("d180fca1fff44165e75021c78aed0b9cadb049493a825bc936005b0b0b5d620e");
  }, 120_000);
});

const hexOf = (color: number) => `#${color.toString(16).padStart(6, "0").toUpperCase()}`;

function pixelAt(buf: PixelBuffer, x: number, y: number) {
  const i = (y * buf.width + x) * 4;
  const d = buf.data;
  return { hex: `#${[d[i]!, d[i + 1]!, d[i + 2]!].map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase()}`, a: d[i + 3]! };
}

describe("PB05c ball readability: hybrid far-ball art (buckets 5 / 7)", () => {
  const VARIANTS: ReadonlyArray<readonly [HybridFarBallVariant, number]> = [["roll", 0], ["roll", 1], ["roll", 2], ["roll", 3], ["knuckleA", 0], ["knuckleB", 0]];
  it.each(HYBRID_FAR_BALL_SIZES.flatMap((size) => (["matchday", "christmas"] as const).map((theme) => [size, theme] as const)))(
    "bucket %s / %s: legacy footprint (>= 6x6), 1 px dark outline ring, light core >= 4x4 with a highlight",
    (size, theme) => {
      for (const [variant, frame] of VARIANTS) {
        const buf = buildHybridFarBallBuffer(theme, size, variant, frame);
        // Even cell: the host's 0.5 anchor stays on whole pixels.
        expect(buf.width % 2).toBe(0);
        expect(buf.height).toBe(buf.width);
        let minX = Infinity, minY = Infinity, maxX = -1, maxY = -1;
        const opaque = (x: number, y: number) => x >= 0 && y >= 0 && x < buf.width && y < buf.height && pixelAt(buf, x, y).a === 255;
        for (let y = 0; y < buf.height; y += 1) for (let x = 0; x < buf.width; x += 1) {
          const a = pixelAt(buf, x, y).a;
          expect(a === 0 || a === 255).toBe(true); // no partial alpha: crisp pixels only
          if (a === 255) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
        }
        const w = maxX - minX + 1;
        const h = maxY - minY + 1;
        // Same footprint as the legacy bucket (not drawn larger), centred in the cell.
        expect([w, h]).toEqual([BALL_FOOTPRINT_PX[size], BALL_FOOTPRINT_PX[size]]);
        expect(w).toBeGreaterThanOrEqual(6);
        expect(minX).toBe(buf.width - 1 - maxX);
        // Outline: every edge pixel (an opaque pixel with a transparent 4-neighbour) is the outline ink.
        const outlineHex = theme === "christmas" ? "#9C2B0C" : "#0E1528";
        const coreLuma = lumaOfHex(hybridBallCoreHex(theme));
        let lightCore = 0;
        let highlight = false;
        for (let y = minY; y <= maxY; y += 1) for (let x = minX; x <= maxX; x += 1) {
          if (!opaque(x, y)) continue;
          const edge = !opaque(x - 1, y) || !opaque(x + 1, y) || !opaque(x, y - 1) || !opaque(x, y + 1);
          const { hex } = pixelAt(buf, x, y);
          if (edge) expect(hex).toBe(outlineHex);
          else {
            expect(hex).not.toBe(outlineHex);
            if (lumaOfHex(hex) >= coreLuma - 1e-9) lightCore += 1;
            if (lumaOfHex(hex) > coreLuma) highlight = true;
          }
        }
        const core = HYBRID_FAR_BALL_CORE_PX[size];
        expect(core).toBeGreaterThanOrEqual(4);
        // Most of the core is at least as light as the core ink (the ball reads light on the dark crowd).
        expect(lightCore).toBeGreaterThanOrEqual(Math.ceil(core * core * 0.55));
        expect(highlight).toBe(true);
        // The outline is far darker than the core (separates it from the light roof band).
        expect(coreLuma - lumaOfHex(outlineHex)).toBeGreaterThan(theme === "christmas" ? 0.35 : 0.8);
      }
    },
  );

  it("the pure footprint helper mirrors the art's footprint table", () => {
    for (const size of [5, 7, 9, 12, 16] as const) {
      expect(ballFootprintRect(100, 100, size).w).toBe(BALL_FOOTPRINT_PX[size]);
    }
  });

  it("trail colours keep their hue near the striker and desaturate / dim with depth, under the core luma", () => {
    for (const theme of ["matchday", "christmas"] as const) {
      const cap = lumaOfHex(hybridBallCoreHex(theme));
      for (const base of ["#38CFE8", "#5ED6F0", "#FF5FC8", "#FAFAE0", "#C7D2E0", "#EDEDE8"]) {
        for (const size of [12, 16] as const) {
          const near = hybridTrailHex(base, theme, size);
          expect(lumaOfHex(near)).toBeLessThanOrEqual(cap);
          if (lumaOfHex(base) <= cap) expect(near).toBe(base);
        }
        for (const size of [9, 7, 5] as const) {
          const hex = hybridTrailHex(base, theme, size);
          expect(lumaOfHex(hex)).toBeLessThanOrEqual(cap * 0.85 + 1e-9);
        }
        // Saturated trail colours lose saturation with depth (pale ones may drift towards the pale grey).
        if (saturationOfHex(base) > 0.5) {
          expect(saturationOfHex(hybridTrailHex(base, theme, 7))).toBeLessThan(saturationOfHex(base));
          expect(saturationOfHex(hybridTrailHex(base, theme, 7))).toBeLessThanOrEqual(0.45);
        }
      }
    }
    // The light-blue path the owner likes is still light blue at mid depth.
    const mid = hybridTrailHex("#38CFE8", "matchday", 9);
    expect(saturationOfHex(mid)).toBeGreaterThan(0.3);
    expect(saturationOfHex(hybridTrailHex("#38CFE8", "matchday", 7))).toBeLessThan(saturationOfHex(mid));
  });
});

interface HybridRunStats {
  farTicks: Record<5 | 7, number>;
  nearTrailRects: number;
  nearTrailSaturated: number;
  maxKeys: number;
  violations: string[];
}

async function hybridRun(clip: GoalAnimationId, reducedMotion = false): Promise<HybridRunStats> {
  const stats: HybridRunStats = { farTicks: { 5: 0, 7: 0 }, nearTrailRects: 0, nearTrailSaturated: 0, maxKeys: 0, violations: [] };
  await runClip(clip, { hybrid: true, reducedMotion }, ({ tickIndex, host }) => {
    const info = host.getHybridDebugInfo();
    if (!info.active) stats.violations.push(`${tickIndex}: hybrid director not active`);
    stats.maxKeys = Math.max(stats.maxKeys, info.stats?.npcTextureKeys ?? 0);
    const anim = host.activeAnimation;
    const ball = host.ballSprite!;
    if (!anim || !ball.visible) return;
    const size = anim.ballSizePx;
    const zone = ballExclusionRect(ball.x, ball.y, size);
    const trail = [...graphicsRects(host.ballTrailFrontGraphics), ...graphicsRects(host.ballTrailBehindGraphics)];
    for (const r of trail) {
      if (lumaOfHex(hexOf(r.color)) > lumaOfHex(hybridBallCoreHex("matchday"))) {
        stats.violations.push(`${tickIndex}: trail brighter than the ball core at size ${size}`);
      }
      if (rectsOverlap(r, zone)) stats.violations.push(`${tickIndex}: trail rect ${JSON.stringify(r)} on the ball (size ${size})`);
    }
    if (size === 5 || size === 7) {
      stats.farTicks[size] += 1;
      const far = host.hybridFarBall?.textures[size];
      const fromFarSet = far ? [...far.roll, far.knuckleA, far.knuckleB].includes(ball.texture) : false;
      // #14's charge aura keeps the legacy pink glow (ball at the striker's feet, never far).
      if (!fromFarSet) stats.violations.push(`${tickIndex}: far bucket ${size} drew ${legacyBallTextureId(host, ball.texture)}`);
      const coreWidth = HYBRID_FAR_BALL_CORE_PX[size];
      const coreLuma = lumaOfHex(hybridBallCoreHex("matchday"));
      const strongCurl = clip === "outside_box_top_bins_curler" || clip === "screamer_banana_trivela_rocket";
      const inFlight = host.hybridDirector?.timeline && anim.elapsedMs < host.hybridDirector.timeline.impactAtMs;
      if (size === 5 && (!strongCurl || !inFlight) && trail.length > 0) {
        stats.violations.push(`${tickIndex}: unexpected far trail`);
      }
      if (strongCurl && anim.elapsedMs >= 899 && anim.elapsedMs <= 1101) {
        const dots = new Set(trail.map((r) => `${r.x},${r.y}`));
        if (dots.size < (reducedMotion ? 1 : 3) || trail.length > (reducedMotion ? 2 : 5)) {
          stats.violations.push(`${tickIndex}: ${dots.size} distinct dots during the bend`);
        }
        if (anim.elapsedMs >= 1030 && trail.some((r) =>
          clip === "outside_box_top_bins_curler" ? r.x <= ball.x : r.x >= ball.x
        )) stats.violations.push(`${tickIndex}: dots ahead of the return leg`);
      }
      for (const r of trail) {
        if (Math.max(r.w, r.h) > coreWidth || Math.max(r.w, r.h) > 1) stats.violations.push(`${tickIndex}: trail rect ${r.w}x${r.h} wider than the far ball core`);
        if (lumaOfHex(hexOf(r.color)) > coreLuma) stats.violations.push(`${tickIndex}: trail ${hexOf(r.color)} brighter than the ball core`);
        if (saturationOfHex(hexOf(r.color)) > 0.45) stats.violations.push(`${tickIndex}: trail ${hexOf(r.color)} still saturated at depth`);
      }
      const timeline = host.hybridDirector?.timeline;
      if (timeline && anim.elapsedMs > timeline.flightStartMs && anim.elapsedMs < timeline.impactAtMs) {
        for (const r of graphicsRects(host.worldFxGraphics)) {
          if (rectsOverlap(r, zone)) stats.violations.push(`${tickIndex}: world FX rect ${JSON.stringify(r)} on the far ball`);
        }
      }
    } else {
      stats.nearTrailRects += trail.length;
      stats.nearTrailSaturated += trail.filter((r) => saturationOfHex(hexOf(r.color)) > 0.3).length;
    }
    // Trail length budget per bucket (newest samples only).
    if (trail.length > HYBRID_TRAIL_POINTS_BY_SIZE[size] * 3) stats.violations.push(`${tickIndex}: ${trail.length} trail rects at bucket ${size}`);
  });
  return stats;
}

describe("PB05c ball readability: hybrid host output on the real controller (all 18 clips)", () => {
  it.each(GOAL_ANIMATION_LIST.map(({ id }) => id))("%s: trail never on the ball; far buckets use the readable art and a subordinate trail; keys <= 128", async (clip) => {
    const run = await hybridRun(clip);
    expect(run.violations).toEqual([]);
    expect(run.maxKeys).toBeLessThanOrEqual(128);
  }, 60_000);

  it.each([
    "outside_box_top_bins_curler",
    "screamer_30_yard_thunderbastard",
    "screamer_banana_trivela_rocket",
    "half_field_halfway_meteor_strike",
  ] as const)("%s reaches both far buckets in flight (the checks above are not vacuous) and keeps a coloured trail near the striker", async (clip) => {
    const run = await hybridRun(clip);
    expect(run.farTicks[7]).toBeGreaterThan(0);
    expect(run.farTicks[5]).toBeGreaterThan(0);
    expect(run.nearTrailRects).toBeGreaterThan(0);
    expect(run.nearTrailSaturated).toBeGreaterThan(0);
  }, 60_000);

  it("reduced motion (#7, #14): same rules", async () => {
    for (const clip of ["outside_box_top_bins_curler", "half_field_halfway_meteor_strike"] as const) {
      const run = await hybridRun(clip, true);
      expect(run.violations).toEqual([]);
    }
  }, 60_000);
});

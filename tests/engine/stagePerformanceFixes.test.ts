import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  OptionAStrikerTextureCache,
  buildOptionAAnimationSchedule,
  getMirroredOptionAFrameIds,
  solveOptionAAirborneContactLifts,
  type LoadedOptionAAtlasSources,
  type OptionAAtlasManifest,
} from "@/engine/stage/optionAAtlas";
import {
  PixelBuffer,
  buildStadiumThemeTextures,
  destroyStadiumThemeTextures,
  loadRealStageArtSources,
  renderBackViewGoal3D,
  renderBackViewPitch3D,
  type LoadedStageArtSources,
} from "@/engine/stage/pixelArtFactory";
import { createBackViewCamera } from "@/engine/stage/backViewCamera";
import { createBackViewNetLatticeState } from "@/engine/stage/netLattice";
import { KEEPER_SIZE_BUCKETS } from "@/engine/stage/pitchProjection";
import type { ModularSpriteRigSpec } from "@/contracts/skins";

const EMPTY_ART_SOURCES: LoadedStageArtSources = {
  matchdayBackdrop: null,
  christmasBackdrop: null,
  strikerBackview: null,
  bearBackview: null,
  keeperFrontview: null,
};

const SAMPLE_RIG: ModularSpriteRigSpec = {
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

function stubCanvas2D() {
  const putImageData = vi.fn();
  const createImageData = vi.fn((width: number, height: number) => ({
    width,
    height,
    data: new Uint8ClampedArray(width * height * 4),
  }));
  const getContext = vi
    .spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockImplementation((() => ({
      imageSmoothingEnabled: false,
      createImageData,
      putImageData,
      drawImage() {},
      getImageData: (_x: number, _y: number, w: number, h: number) => ({
        data: new Uint8ClampedArray(w * h * 4),
      }),
    })) as unknown as HTMLCanvasElement["getContext"]);
  return { getContext, createImageData, putImageData };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Stage Performance Fixes (4a / 4b / 4c)", () => {
  it("4a: skips legacy articulated keeper atlas (~210 canvases) when includeLegacyKeeperAtlas is false while keeping 18 keeper shadows", () => {
    stubCanvas2D();
    let canvasCount = 0;
    const origCreateElement = document.createElement.bind(document);
    vi.spyOn(document, "createElement").mockImplementation(((
      tag: string,
      options?: ElementCreationOptions
    ) => {
      if (tag.toLowerCase() === "canvas") {
        canvasCount += 1;
      }
      return origCreateElement(tag, options);
    }) as typeof document.createElement);

    const optATex = buildStadiumThemeTextures("matchday", EMPTY_ART_SOURCES, {
      includeLegacyKeeperAtlas: false,
    });
    const optACanvases = canvasCount;

    expect(optATex.keeper).toBeNull();
    for (const bucket of KEEPER_SIZE_BUCKETS) {
      const s = optATex.keeperShadows.byBucket[bucket];
      expect(s.shadow).toBeDefined();
      expect(s.shadowMid).toBeDefined();
      expect(s.shadowSmall).toBeDefined();
    }

    canvasCount = 0;
    const legacyTex = buildStadiumThemeTextures("matchday", EMPTY_ART_SOURCES, {
      includeLegacyKeeperAtlas: true,
    });
    const legacyCanvases = canvasCount;

    expect(legacyTex.keeper).not.toBeNull();
    // Legacy atlas builds 6 buckets * 35 poses = 210 extra canvases on top of the Option A set.
    expect(legacyCanvases - optACanvases).toBeGreaterThanOrEqual(168);

    destroyStadiumThemeTextures(optATex);
    destroyStadiumThemeTextures(legacyTex);
  });

  it("4a: loadRealStageArtSources({ includeLegacyActors: false }) fetches only the 2 backdrop PNGs", async () => {
    stubCanvas2D();
    const requestedSrcs: string[] = [];
    class MockImage {
      crossOrigin = "";
      decoding = "";
      naturalWidth = 640;
      naturalHeight = 176;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(val: string) {
        requestedSrcs.push(val);
        queueMicrotask(() => this.onload?.());
      }
    }
    vi.stubGlobal("Image", MockImage);

    const optAArt = await loadRealStageArtSources({ includeLegacyActors: false });
    expect(requestedSrcs).toHaveLength(2);
    expect(requestedSrcs.every((s) => s.includes("backdrop"))).toBe(true);
    expect(optAArt.matchdayBackdrop).not.toBeNull();
    expect(optAArt.christmasBackdrop).not.toBeNull();
    expect(optAArt.strikerBackview).toBeNull();
    expect(optAArt.bearBackview).toBeNull();
    expect(optAArt.keeperFrontview).toBeNull();

    requestedSrcs.length = 0;
    const fallbackArt = await loadRealStageArtSources({ includeLegacyActors: true });
    expect(requestedSrcs).toHaveLength(5);
    expect(fallbackArt.strikerBackview).not.toBeNull();
    expect(fallbackArt.bearBackview).not.toBeNull();
    expect(fallbackArt.keeperFrontview).not.toBeNull();
  });

  it("4b: DynamicPixelSurface caches ctx and reuses ImageData across pitch/goal flushes (0 per-flush allocations)", () => {
    const { getContext, createImageData, putImageData } = stubCanvas2D();
    const tex = buildStadiumThemeTextures("matchday", EMPTY_ART_SOURCES, {
      includeLegacyKeeperAtlas: false,
    });
    const cam = createBackViewCamera(false, 25.2);
    const lattice = createBackViewNetLatticeState();

    getContext.mockClear();
    createImageData.mockClear();
    putImageData.mockClear();

    renderBackViewPitch3D(tex.pitch, "matchday", cam);
    renderBackViewPitch3D(tex.pitch, "matchday", { ...cam, camZ: 24.0 });
    renderBackViewGoal3D(tex.goal, lattice, "matchday", cam);
    renderBackViewGoal3D(tex.goal, lattice, "matchday", { ...cam, camZ: 24.0 });

    // Zero getContext('2d') and zero createImageData allocations during flushes!
    expect(getContext).not.toHaveBeenCalled();
    expect(createImageData).not.toHaveBeenCalled();
    // 2 pitch flushes + 2 * (back + front) goal flushes = 6 puts, reusing the same ImageData objects.
    expect(putImageData).toHaveBeenCalledTimes(6);
    expect(putImageData.mock.calls[0]![0]).toBe(putImageData.mock.calls[1]![0]);
    expect(putImageData.mock.calls[2]![0]).toBe(putImageData.mock.calls[4]![0]);
    expect(putImageData.mock.calls[3]![0]).toBe(putImageData.mock.calls[5]![0]);

    destroyStadiumThemeTextures(tex);
  });

  it("4c: memoizes buildOptionAAnimationSchedule and solveOptionAAirborneContactLifts, and builds compact mirrored sheets", () => {
    stubCanvas2D();
    const manifestPath = resolve(
      process.cwd(),
      "public/art/sprites/option-a/atlas-manifest.json"
    );
    const manifest = JSON.parse(
      readFileSync(manifestPath, "utf8")
    ) as OptionAAtlasManifest;

    // 1. Schedule memoization
    const s1 = buildOptionAAnimationSchedule("outside_box_top_bins_curler", {
      rigKind: "striker",
      reducedMotion: false,
    });
    const s2 = buildOptionAAnimationSchedule("outside_box_top_bins_curler", {
      rigKind: "striker",
      reducedMotion: false,
    });
    const s3 = buildOptionAAnimationSchedule("outside_box_top_bins_curler", {
      rigKind: "striker",
      reducedMotion: true,
    });
    expect(s1).toBe(s2);
    expect(s1).not.toBe(s3);

    // 2. Airborne contact lifts memoization
    const l1 = solveOptionAAirborneContactLifts(manifest, "striker");
    const l2 = solveOptionAAirborneContactLifts(manifest, "striker");
    const lBear = solveOptionAAirborneContactLifts(manifest, "bear");
    expect(l1).toBe(l2);
    expect(l1).not.toBe(lBear);

    // 3. Compact mirrored Option A sheet contains only mirrored clip frames (7 vs 75)
    const mirroredIds = getMirroredOptionAFrameIds();
    expect(mirroredIds.length).toBeGreaterThan(0);
    expect(mirroredIds.length).toBeLessThan(15);
    expect(mirroredIds).toContain("rabona_cross_smear");
    expect(mirroredIds).toContain("rabona_cross_smear_clean");
    expect(mirroredIds).toContain("rabona_follow");

    const syntheticSources: LoadedOptionAAtlasSources = {
      manifest,
      strikerSheet: new PixelBuffer(manifest.cell * manifest.cols, manifest.cell * 10),
      bearSheet: new PixelBuffer(manifest.cell * manifest.cols, manifest.cell * 10),
      keeperSheet: new PixelBuffer(1152, 1272),
    };
    const cache = new OptionAStrikerTextureCache(syntheticSources);
    expect(cache.has(SAMPLE_RIG, true)).toBe(false);
    const mirroredSet = cache.getOrBuild(SAMPLE_RIG, true);
    expect(cache.has(SAMPLE_RIG, true)).toBe(true);
    expect(mirroredSet.sheetBuffer.width).toBe(manifest.cell * mirroredIds.length);
    expect(mirroredSet.sheetBuffer.height).toBe(manifest.cell);
    // Impact flash on mirrored rabona frame must succeed from compact sheet.
    const flashTex = mirroredSet.getImpactFlashTexture("rabona_cross_smear_clean");
    expect(flashTex.width).toBe(manifest.cell);
    cache.destroy();
  });
});

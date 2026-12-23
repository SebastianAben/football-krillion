/**
 * PB05c S5 / C12: event parity of the hybrid director with the legacy director, on the REAL
 * `StadiumStageController` host loop (Pixi `Application` mocked as in stadiumStageLifecycle, the
 * real keeper sheet for keeper/NPC art), against the committed golden list.
 *
 * Clock: the host's legacy running sum (`elapsed = min(duration, elapsed + 1000/60)`), one fixed
 * step per `ticker.deltaMS = 1000/60` frame. Events are stamped with that running sum (epilogue:
 * continuing from `durationMs`), exactly as `goldenStageEvents.ts` stamps the golden list.
 *
 * Guards so the parity cannot pass vacuously: the hybrid director must be active on every tick of
 * the hybrid runs (no silent legacy fallback) and #10 must pass through its dolly; a control run
 * with an empty rollout must also reproduce the golden list (the harness itself is faithful).
 */
import {sceneSheets} from "./sceneHarness";
import { HYBRID_SCENES } from "@/engine/stage/hybrid/scenes";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GOAL_ANIMATION_LIST, GOAL_ANIMATIONS, type GoalAnimationId } from "@/contracts/game";
import { HYBRID_CLIPS, isHybridClip, resolveHybridDebugFlags } from "@/engine/stage/hybrid/hybridRollout";
import type { ModularSpriteRigSpec } from "@/contracts/skins";
import type { LoadedOptionAAtlasSources, OptionAAtlasManifest } from "@/engine/stage/optionAAtlas";
import { PixelBuffer } from "@/engine/stage/pixelArtFactory";
import { StadiumStageController, type StageAnimationEvent } from "@/engine/stage/stadiumStageController";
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

interface GoldenEvent {
  readonly type: string;
  readonly tickMs: number;
  readonly atMs?: number;
  readonly cueKey?: string;
  readonly cueId?: string;
  readonly phase: "clip" | "epilogue";
}
interface GoldenEntry {
  readonly case: {
    readonly animationId: GoalAnimationId;
    readonly rig: "striker" | "bear";
    readonly reducedMotion: boolean;
    readonly forceCatCameo: boolean;
    readonly durationMs: number;
    readonly reactionAtMs: number;
  };
  readonly events: readonly GoldenEvent[];
}

const GOLDEN = JSON.parse(
  readFileSync(resolve(process.cwd(), "tests/engine/pb05c/__golden__/pb05c-stage-events.golden.json"), "utf8"),
) as readonly GoldenEntry[];

const TICK_MS = 1000 / 60;
const roundMs = (ms: number) => Math.round(ms * 1000) / 1000;

function skinRig(category: string): ModularSpriteRigSpec {
  const skin = SYNTHETIC_FIXTURE_SKINS.find((s) => s.category === category);
  if (!skin) throw new Error(`no ${category} skin in the catalogue`);
  return skin.rig;
}
const HUMAN_RIG = SYNTHETIC_FIXTURE_SKINS.find((s) => s.rig.bodyLayer === "body_human_striker")!.rig;
const BEAR_RIG = skinRig("animal_jersey");

let atlasCache: LoadedOptionAAtlasSources | null = null;
function atlas(): LoadedOptionAAtlasSources {
  if (atlasCache) return atlasCache;
  const manifest = JSON.parse(
    readFileSync(resolve(process.cwd(), "public/art/sprites/option-a/atlas-manifest.json"), "utf8"),
  ) as OptionAAtlasManifest;
  const png = decodeShippedRgbaPng("public/art/sprites/option-a/keeper-option-a-sheet.png");
  const slide = decodeShippedRgbaPng("public/art/sprites/option-a/knee-slide.png");
  const keeperSheet = new PixelBuffer(png.width, png.height);
  keeperSheet.data.set(png.data);
  atlasCache = {
    manifest,
    kneeSlideSheet: new PixelBuffer(slide.width, slide.height, slide.data),
    // Blank striker sheets keep the striker cache cheap; parity does not read striker pixels.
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

interface RunResult {
  readonly events: GoldenEvent[];
  readonly hybridEveryTick: boolean;
  /** Ticks spent in the celebration epilogue (hybrid must stay active through it). */
  readonly epilogueTicks: number;
  /** After the clip and its epilogue, the stage is back on the legacy (idle) path. */
  readonly legacyAfterEnd: boolean;
  readonly labels: Set<string>;
  readonly maxHumans: number;
  readonly maxKeys: number;
  readonly maxBytes: number;
}

async function runClip(
  animationId: GoalAnimationId,
  rig: "striker" | "bear",
  reducedMotion: boolean,
  hybrid: boolean,
): Promise<RunResult> {
  bootMocks();
  const recorded: Array<{ event: StageAnimationEvent; tickMs: number; phase: "clip" | "epilogue" }> = [];
  let tickMs = 0;
  let phase: "clip" | "epilogue" = "clip";
  const controller = new StadiumStageController({
    pauseOnHidden: false,
    reducedMotion,
    equippedRig: rig === "bear" ? BEAR_RIG : HUMAN_RIG,
    hybridClips: hybrid && !LIVE.includes(animationId) ? new Set([animationId]) : null,
    hybridRollout: hybrid ? undefined : new Set(),
    onAnimationEvent: (event) => recorded.push({ event, tickMs, phase }),
  });
  const labels = new Set<string>();
  let hybridEveryTick = true;
  let epilogueTicks = 0;
  let legacyAfterEnd = false;
  let maxHumans = 0;
  let maxKeys = 0;
  let maxBytes = 0;
  try {
    await controller.init(document.createElement("div"));
    const scene=hybrid && HYBRID_SCENES[animationId];
    if(scene) controller["sceneLibrary"]={[animationId]:sceneSheets(scene)};
    controller.dispatch({
      type: "PLAY_ANIMATION",
      animationId,
      outcome: GOAL_ANIMATIONS[animationId].outcome,
      pointsAwarded: 0,
      skinBonusPoints: 0,
      cosmeticSeed: 42,
    });
    const { durationMs, reactionAtMs } = GOLDEN.find((g) => g.case.animationId === animationId)!.case;
    const slideXs: number[] = [];
    for (let guard = 0; guard < 600; guard += 1) {
      const playing = controller.getPlayback().status === "playing";
      const epilogue = controller.getState().phase === "celebrating";
      if (!playing && !epilogue && guard > 0) break;
      if (phase === "clip") tickMs = Math.min(durationMs, tickMs + TICK_MS);
      else tickMs += TICK_MS;
      pixi.tick({ deltaMS: TICK_MS, FPS: 60 });
      const info = controller.getHybridDebugInfo();
      const stillPlaying = controller.getPlayback().status === "playing";
      const inEpilogue = controller.getState().phase === "celebrating";
      if (inEpilogue) epilogueTicks += 1;
      if(scene && (stillPlaying || inEpilogue)){
        expect(controller["hybridDirector"]?.sceneActive).toBe(true);
        expect(controller["keeperCamContainer"]?.visible).toBe(false);
        expect(controller["keeperSprite"]?.visible).toBe(false);
        expect(controller["ballSprite"]?.visible).toBe(false);
        expect(controller["strikerSprite"]?.visible).toBe(false);
      }
      if ((stillPlaying || inEpilogue) && animationId.startsWith("outside_box_") && tickMs >= reactionAtMs) {
        // Check the rendered anchor, including the host's underlying lateral run and frozen epilogue.
        const striker = controller["strikerSprite"]!;
        slideXs.push(striker.x);
        if (controller["ledPulseSprite"]?.visible) {
          expect(controller["ledPulseSprite"].parent).toBe(controller["npcBehindGoalLayer"]);
        }
      }
      // Strict: the hybrid director owns every clip tick AND every epilogue tick; once both are
      // over the stage is back on the legacy idle path.
      if (stillPlaying || inEpilogue) {
        if (hybrid && !info.active) hybridEveryTick = false;
        if (!hybrid && info.active) hybridEveryTick = false;
      } else {
        legacyAfterEnd = !info.active;
      }
      if (stillPlaying || inEpilogue) {
        if (info.cameraLabel) labels.add(info.cameraLabel);
        maxHumans = Math.max(maxHumans, info.stats?.humansDrawn ?? 0);
        maxKeys = Math.max(maxKeys, info.stats?.npcTextureKeys ?? 0);
        maxBytes = Math.max(maxBytes, info.stats?.textureBytes ?? 0);
      }
      if (recorded.some((r) => r.event.type === "complete")) phase = "epilogue";
    }
    if (animationId.startsWith("outside_box_")) {
      expect(slideXs.length).toBeGreaterThan(50);
      expect(slideXs.every(x => Number.isInteger(x) && x >= 214 && x <= 426)).toBe(true);
      const dir = slideXs[0]! <= 320 ? 1 : -1;
      expect(slideXs).toEqual([...slideXs].sort((a, b) => dir * (a - b)));
      expect(new Set(slideXs.slice(-15)).size).toBe(1);
      if (reducedMotion) expect(new Set(slideXs).size).toBe(1);
      else expect(Math.abs(slideXs.at(-1)! - slideXs[0]!)).toBeGreaterThan(90);
    }
  } finally {
    controller.destroy();
  }
  const events: GoldenEvent[] = recorded.map(({ event, tickMs: at, phase: p }) => {
    const base = { type: event.type, tickMs: roundMs(at) };
    if (event.type === "touch") return { ...base, atMs: event.touchAtMs, phase: p };
    if (event.type === "contact") return { ...base, atMs: event.contactAtMs, phase: p };
    if (event.type === "cue") return { ...base, cueId: event.cueId, phase: p };
    return { ...base, phase: p };
  });
  return { events, hybridEveryTick, epilogueTicks, legacyAfterEnd, labels, maxHumans, maxKeys, maxBytes };
}

/** Golden events with the cue key dropped (the host event carries the cue id only). */
function goldenFor(animationId: GoalAnimationId, rig: "striker" | "bear", reducedMotion: boolean) {
  const entry = GOLDEN.find((g) =>
    g.case.animationId === animationId && g.case.rig === rig && g.case.reducedMotion === reducedMotion && !g.case.forceCatCameo);
  if (!entry) throw new Error("golden case missing");
  return strip(entry.events);
}

/** The host `cue` event carries the cue id, not the dedup key: compare without the key. */
function strip(events: readonly GoldenEvent[]) {
  return events.map(({ cueKey, ...rest }) => {
    void cueKey;
    return rest;
  });
}

const CLIPS: readonly GoalAnimationId[] = ["outside_box_top_bins_curler", "screamer_30_yard_thunderbastard"];
const WAVE_A = [
  "outside_box_dipping_knuckleball",
  "outside_box_edge_half_volley",
  "screamer_bicycle_scorpion_kick",
  "screamer_banana_trivela_rocket",
] as const;
const WAVE_B = [
  "inside_box_near_post_drive", "inside_box_penalty_finesse", "inside_box_acrobatic_header_chip",
  "miss_fingertip_save", "miss_hit_the_woodwork", "miss_skied_over_the_bar",
] as const;
/** Clip and the squad size it draws. */
const WAVE_C = [["tap_in_back_post", 5], ["tap_in_rebound_poach", 5], ["tap_in_goal_line_walk_in", 2]] as const;
const WAVE_D = [
  "half_field_center_circle_lob", "half_field_halfway_meteor_strike", "half_field_no_look_rabona_wonder",
] as const;
const LIVE: readonly GoalAnimationId[] = [...CLIPS, ...WAVE_A, ...WAVE_B, ...WAVE_C.map(([clip]) => clip), ...WAVE_D];
const CASES = CLIPS.flatMap((clip) =>
  (["striker", "bear"] as const).flatMap((rig) => [false, true].map((rm) => [clip, rig, rm] as const)));

describe("PB05c S6/S7 C12: hybrid director event parity on the real controller", () => {
  it("routes all eighteen approved clips by default and keeps QA overrides additive", () => {
    expect(HYBRID_CLIPS).toEqual(new Set(LIVE));
    expect(HYBRID_CLIPS.size).toBe(GOAL_ANIMATION_LIST.length);
    const debug = resolveHybridDebugFlags("?debug=1&hybrid=half_field_center_circle_lob");
    expect(isHybridClip("half_field_center_circle_lob", debug.override, new Set())).toBe(true);
    expect(isHybridClip("half_field_no_look_rabona_wonder", debug.override, new Set())).toBe(false);
    expect(resolveHybridDebugFlags("?hybrid=all").override).toBeNull();
    for (const id of LIVE) {
      expect(isHybridClip(id, debug.override)).toBe(true);
      expect(isHybridClip(id, null, new Set())).toBe(false);
    }
  });

  it.each(WAVE_A)("live: %s plays hybrid without flags and matches golden events", async (clip) => {
    const run = await runClip(clip, "striker", false, true);
    expect(run.hybridEveryTick).toBe(true);
    expect(run.maxHumans).toBeGreaterThan(0);
    expect(strip(run.events)).toEqual(goldenFor(clip, "striker", false));
  }, 60_000);

  it.each(WAVE_B)("live: %s draws all seven players with golden events", async (clip) => {
    expect(isHybridClip(clip)).toBe(true);
    for (const rig of ["striker", "bear"] as const) {
      for (const rm of [false, true]) {
        const run = await runClip(clip, rig, rm, true);
        expect(run.hybridEveryTick).toBe(true);
        expect(run.legacyAfterEnd).toBe(true);
        expect(run.maxHumans).toBe(7);
        expect(run.maxKeys).toBeLessThanOrEqual(128);
        expect(run.maxBytes).toBeLessThan(8 * 1024 * 1024);
        expect(strip(run.events)).toEqual(goldenFor(clip, rig, rm));
        if (clip.startsWith("miss_")) expect(run.epilogueTicks).toBe(0);
      }
    }
  }, 60_000);

  it.each(WAVE_C)("live: %s draws %i squad players with golden events", async (clip, humans) => {
    expect(isHybridClip(clip)).toBe(true);
    for (const rig of ["striker", "bear"] as const) {
      for (const rm of [false, true]) {
        const run = await runClip(clip, rig, rm, true);
        expect(run.hybridEveryTick).toBe(true);
        expect(run.legacyAfterEnd).toBe(true);
        expect(run.maxHumans).toBe(humans);
        expect(run.maxKeys).toBeLessThanOrEqual(128);
        expect(run.maxBytes).toBeLessThan(8 * 1024 * 1024);
        expect(strip(run.events)).toEqual(goldenFor(clip, rig, rm));
      }
    }
  }, 60_000);

  it.each(CASES)("%s / %s / RM %s matches the golden list under the hybrid director", async (clip, rig, rm) => {
    const run = await runClip(clip, rig, rm, true);
    expect(run.hybridEveryTick).toBe(true);
    expect(run.legacyAfterEnd).toBe(true);
    expect(strip(run.events)).toEqual(goldenFor(clip, rig, rm));
    // The squad is really drawn (authored clips), within the §6.1 budget.
    expect(run.maxHumans).toBeGreaterThan(8);
    expect(run.maxHumans).toBeLessThanOrEqual(14);
    expect(run.maxKeys).toBeLessThanOrEqual(128);
    expect(run.maxBytes).toBeLessThan(8 * 1024 * 1024);
    if (clip === "screamer_30_yard_thunderbastard" && !rm) expect(run.labels.has("dolly")).toBe(true);
    if (rm) expect(run.labels.has("dolly")).toBe(false); // hold_wide (D6/Q5)
  }, 60_000);

  it.each(["outside_box_dipping_knuckleball", "outside_box_edge_half_volley"] as const)(
    "%s keeps the slide through the epilogue within budget and matches both directors' golden events",
    async (clip) => {
      for (const hybrid of [true, false]) {
        const run = await runClip(clip, "bear", false, hybrid);
        expect(run.epilogueTicks).toBeGreaterThan(0);
        expect(run.hybridEveryTick).toBe(true);
        expect(run.maxKeys).toBeLessThanOrEqual(128);
        expect(strip(run.events)).toEqual(goldenFor(clip, "bear", false));
      }
    }, 60_000,
  );

  for (const scene of Object.values(HYBRID_SCENES))
    for (const rig of ["striker", "bear"] as const)
      for (const rm of [true, false]) {
        it(`scene ${scene.clip} ${rig} RM ${rm} retains all C12 events through the epilogue`, async () => {
          const run = await runClip(scene.clip, rig, rm, true);
          expect(run.hybridEveryTick).toBe(true);
          expect(run.legacyAfterEnd).toBe(true);
          expect(run.epilogueTicks).toBeGreaterThan(0);
          if (scene.clip === "half_field_center_circle_lob") expect(run.maxHumans).toBe(6);
          expect(run.maxHumans).toBeGreaterThan(0);
          expect(strip(run.events)).toEqual(goldenFor(scene.clip, rig, rm));
        }, 60000);
      }
  // #15 is a golden clip with a real celebration epilogue (cues past durationMs): the hybrid
  // director must stay active through the epilogue and still reproduce every event (no squad yet).
  it.each([false, true])("epilogue: half_field_no_look_rabona_wonder / RM %s stays hybrid through the epilogue, golden events", async (rm) => {
    const clip: GoalAnimationId = "half_field_no_look_rabona_wonder";
    const run = await runClip(clip, "striker", rm, true);
    expect(run.epilogueTicks).toBeGreaterThan(0);
    expect(run.hybridEveryTick).toBe(true);
    expect(run.legacyAfterEnd).toBe(true);
    expect(strip(run.events)).toEqual(goldenFor(clip, "striker", rm));
  }, 60_000);

  it.each(CLIPS)("control: %s with an empty rollout reproduces the golden list on the legacy director", async (clip) => {
    const run = await runClip(clip, "striker", false, false);
    expect(run.labels.size).toBe(0);
    expect(run.hybridEveryTick).toBe(true); // never hybrid under an empty rollout
    expect(strip(run.events)).toEqual(goldenFor(clip, "striker", false));
  }, 60_000);
});

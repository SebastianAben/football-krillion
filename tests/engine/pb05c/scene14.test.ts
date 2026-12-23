import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Container, Sprite } from "pixi.js";
import type { GoalAnimationId } from "@/contracts/game";
import { SYNTHETIC_FIXTURE_SKINS } from "@/repositories/local/syntheticFixtures";
import { StadiumStageController } from "@/engine/stage/stadiumStageController";
import { getHybridBackViewTimeline } from "@/engine/stage/hybrid/cameraPresets";
import type { HybridRigKind } from "@/engine/stage/hybrid/types";
import { sampleScene } from "@/engine/stage/hybrid/scenes";
import { placeBody } from "@/engine/stage/hybrid/scenes/geometry";
import { pitchPoint } from "@/engine/stage/hybrid/scenes/types";
import {
  CATCH, CONTACT, CUT, darkAt, END, goalHiddenAt, IMPACT, keeperZ, LIGHTS_FULL, LIGHTS_ON, PROUD, SAD, scene14, SHOCK,
} from "@/engine/stage/hybrid/scenes/scene14";
import { litTint, NATIVE_HEAD } from "@/engine/stage/hybridPixi/scenes/scene14";
import { projectPitch } from "@/engine/stage/pitchProjection";
import { PixelBuffer } from "@/engine/stage/pixelArtFactory";
import { decodeShippedRgbaPng } from "../decodeTestPng";
import { measureScene, sceneSheets } from "./sceneHarness";

const pixi = vi.hoisted(() => ({ tick: vi.fn() }));
const loaders = vi.hoisted(() => ({ art: vi.fn(), optionA: vi.fn() }));
vi.mock("pixi.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("pixi.js")>();
  return {
    ...actual,
    Application: class {
      readonly stage = new actual.Container();
      readonly canvas = document.createElement("canvas");
      renderer: object | undefined;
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
  ...(await importOriginal<typeof import("@/engine/stage/pixelArtFactory")>()),
  loadRealStageArtSources: loaders.art,
}));
vi.mock("@/engine/stage/optionAAtlas", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/engine/stage/optionAAtlas")>()),
  loadOptionAAtlasSources: loaders.optionA,
}));
afterEach(() => vi.restoreAllMocks());

const geometry = sceneSheets(scene14);
const RIGS = ["striker", "bear"] as const;
const timeline = getHybridBackViewTimeline(scene14.clip, "striker");
const at = (ms: number, rm = false, rig: HybridRigKind = "striker") => sampleScene(scene14, timeline, ms, rig, rm);

/**
 * Approved by the owner on 2026-12-23. Raw C1-C12 readings of the approved concept; no global threshold is loosened.
 * Normal: the goal sits above the phone's play area in the wide shots and fills the lens at the end of the
 * fly-past; men the camera passes stop growing at 1.25x (C5). RM: one cut to the goal, where the men are not.
 */
const PINS = {
  normal: { goalPx: 79, keeperPx: 6.41, heights: { m1: 12.7, r1: 65.5, r2: 79.7, m2: 1, ref: 57.8, r3: 77.7, m3: 1 } },
  held: { goalPx: 20, keeperPx: 2.41, icons: { "ref:icon": 7, "r3:icon": 14, "m3:icon": 14 }, cutTicks: 87 },
};
describe("He Caught It!: C1-C12", () => {
  for (const rig of RIGS)
    for (const [rm, policy] of [
      [false, "hold_wide"],
      [true, "hold_wide"],
      [true, "cut"],
    ] as const)
      it(`${rig} RM ${rm} ${policy} only deviates where it is pinned`, () => {
        vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
        const { c1, c4, c5, violations } = measureScene(scene14, geometry, rig, rm, policy);
        const pin = rm ? PINS.held : PINS.normal;
        expect(c1.goalPx).toBeLessThanOrEqual(pin.goalPx);
        expect(c1.keeperPx).toBeLessThanOrEqual(pin.keeperPx);
        expect(c1.ballPx).toBeLessThanOrEqual(0);
        expect(c1.strikerPx).toBeLessThanOrEqual(0);
        const icons: Record<string, number> = rm ? PINS.held.icons : {};
        for (const [id, px] of Object.entries(c1.worstByTarget)) expect(px, id).toBeLessThanOrEqual(icons[id] ?? 0);
        expect(c4.minOtherGapM).toBeGreaterThan(0.7);
        for (const [id, px] of Object.entries(PINS.normal.heights))
          expect(c5.heightByActor[id], id).toBeLessThanOrEqual(rm ? 1 : px);
        const kinds = new Map<string, number>();
        for (const v of violations) {
          const kind = v.replace(/ t=.*| by .*| \(culled\)/g, "");
          kinds.set(kind, (kinds.get(kind) ?? 0) + 1);
        }
        expect(Object.fromEntries(kinds)).toEqual({
          "C1b goal frame overflows the PAR": 1,
          "C1b keeper overflows the PAR": 1,
          ...(rm
            ? {
                ...Object.fromEntries(Object.keys(icons).map((id) => [`C1 ${id} overflows the PAR`, 1])),
                ...Object.fromEntries(Object.keys(PINS.normal.heights).map((id) => [`C1c ${id} not drawn`, PINS.held.cutTicks])),
                "C1 striker missing": PINS.held.cutTicks,
              }
            : { "C5 drawn height off": 1 }),
        });
      }, 60_000);
});

describe("He Caught It!: staging", () => {
  it("C8: any seek order gives the same frame, and the end holds", () => {
    for (const rm of [false, true]) {
      const times = [0, 420, 600, 777, 1040, 1300, 1700, 1867, 1990, 2100, 2240, 2400, 2683, 2700, 3100, 3499];
      const first = times.map((ms) => at(ms, rm));
      expect([...times].reverse().map((ms) => at(ms, rm)).reverse()).toEqual(first);
      expect(at(END + 900, rm)).toEqual(at(END, rm));
    }
  });

  it("nobody is mirrored and every pose lies inside its sheet", () => {
    for (const rig of RIGS)
      for (let ms = 0; ms <= END; ms += 5) {
        const { frame } = at(ms, false, rig);
        for (const man of frame.actors) {
          expect(man.mirror).toBe(false);
          if (man.nativeFrame) expect(geometry.keeper.frames[man.nativeFrame], man.nativeFrame).toBeDefined();
        }
        for (const kind of ["striker", "keeper"] as const) {
          const placed = placeBody(geometry, kind, frame[kind], frame.camera, rig);
          if (!placed) continue;
          const [x, y, w, h] = placed.m.rect,
            sheet = kind === "keeper" ? geometry.keeperSheet : geometry.strikerSheet;
          expect(x + w).toBeLessThanOrEqual(sheet.width);
          expect(y + h).toBeLessThanOrEqual(sheet.height);
        }
      }
  });

  it("the ball stays on screen until the cut", () => {
    for (const rm of [false, true])
      for (let ms = 0; ms < CUT; ms += 5) {
        const { frame } = at(ms, rm),
          p = projectPitch(pitchPoint(frame.ball), frame.camera);
        expect(frame.ball.visible, `${ms}`).toBe(true);
        expect(p.screenX, `${ms}`).toBeGreaterThan(200);
        expect(p.screenX, `${ms}`).toBeLessThan(440);
        expect(p.screenY, `${ms}`).toBeGreaterThan(20);
        expect(p.screenY, `${ms}`).toBeLessThan(340);
      }
  });

  it("he is proud sitting down: seat, heels and shadow on the grass, ball between his gloves", () => {
    for (let ms = PROUD + 30; ms < SHOCK; ms += 5) {
      const { frame } = at(ms),
        { keeper, ball } = frame;
      expect(keeper.frame).toMatch(/^sit_proud/);
      expect(keeper.face).toBe("happy");
      expect(keeper.y).toBe(0);
      const placed = placeBody(geometry, "keeper", keeper, frame.camera, "striker")!;
      // Nothing of him ends above the row he sits on, and his body is lower than it is wide.
      expect(Math.abs(placed.box.bottom - placed.p.screenY)).toBeLessThanOrEqual(3);
      const { gl, gr } = placed.m,
        p = projectPitch(pitchPoint(ball), frame.camera);
      const glove = (g: readonly [number, number]) => ({
        x: placed.x + (placed.ax + g[0]) * placed.scale,
        y: placed.y + (placed.ay + g[1]) * placed.scale,
      });
      const [a, b] = [glove(gl), glove(gr)];
      expect(p.screenX).toBeGreaterThan(Math.min(a.x, b.x) - 2);
      expect(p.screenX).toBeLessThan(Math.max(a.x, b.x) + 2);
      expect(Math.abs(p.screenY - (a.y + b.y) / 2)).toBeLessThanOrEqual(ball.sizePx * 0.75);
      // His face is under the ball, not behind it.
      expect(placed.head.y - p.screenY).toBeGreaterThan(ball.sizePx * 0.5);
    }
  });

  it("he and the ball he holds go behind the net on the same 60 Hz tick", () => {
    for (const rm of [false, true])
      for (let tick = 0; (tick * 1000) / 60 < CUT; tick += 1) {
        const ms = (tick * 1000) / 60;
        if (ms < CATCH) continue;
        const { keeper, ball } = at(ms, rm).frame;
        expect(keeper.inNet, `${ms}`).toBe(ball.z < -0.1);
      }
  });

  it("the sad face has time, and he is still down at the end", () => {
    for (const rm of [false, true]) {
      let sad = 0;
      for (let ms = 0; ms < CUT; ms += 1) if (at(ms, rm).frame.keeper.face === "despair") sad += 1;
      expect(sad).toBeGreaterThanOrEqual(280);
      for (let ms = SAD; ms <= END; ms += 10) expect(at(ms, rm).frame.keeper.frame).toMatch(/^sit_sad/);
    }
  });

  it("his feet only move while he runs or is pushed", () => {
    for (let ms = 5; ms <= END; ms += 5) {
      const moved = Math.abs(keeperZ(ms) - keeperZ(ms - 5)) > 1e-9,
        { frame } = at(ms).frame.keeper;
      if (moved) expect(frame, `${ms}`).toMatch(/^(out_|ready_0|set|catch_it|push_|sit_hug|sit_proud)/);
      if (ms < 640 || (ms > 1150 && ms <= CATCH) || ms > 1995) expect(moved, `${ms}`).toBe(false);
    }
  });

  it("the borrowed-pose face table matches the baked heads", () => {
    for (const [name, [dx, up]] of Object.entries(NATIVE_HEAD)) {
      const m = geometry.keeper.frames[name]!["96"]!,
        bottom = m.bbox[3];
      expect(Math.abs(m.head[0] - dx), name).toBeLessThanOrEqual(1);
      expect(Math.abs(bottom - (geometry.keeper.cell.ay + m.head[1]) - up), name).toBeLessThanOrEqual(1);
    }
  });
});

describe("He Caught It!: light", () => {
  it("goes down once and comes up once, over 240 ms or more each time", () => {
    let turns = 0,
      dir = 0,
      fastest = 0;
    for (let ms = 1; ms <= END; ms += 1) {
      const d = darkAt(ms) - darkAt(ms - 1);
      fastest = Math.max(fastest, Math.abs(d));
      if (d && Math.sign(d) !== dir) {
        turns += 1;
        dir = Math.sign(d);
      }
    }
    expect(turns).toBe(2);
    expect(fastest).toBeLessThan(1 / 100);
    expect(darkAt(CONTACT)).toBe(1);
    expect(darkAt(LIGHTS_FULL)).toBe(0);
    expect(litTint(1, 0)).toBe(0xffffff);
  });

  it("the posts are gone while he is proud in the dark and are back before he understands", () => {
    for (let ms = PROUD + 20; ms <= LIGHTS_ON; ms += 5) expect(goalHiddenAt(ms)).toBe(1);
    expect(goalHiddenAt(IMPACT)).toBe(0);
    expect(goalHiddenAt(SHOCK)).toBeLessThan(0.5);
    expect(goalHiddenAt(LIGHTS_FULL)).toBe(0);
  });
});

// ---------------------------------------------------------------- the real controller
const base = "public/art/sprites/option-a/";
const sheet = (name: string) => {
  const png = decodeShippedRgbaPng(base + name + ".png");
  return new PixelBuffer(png.width, png.height, png.data);
};
const HUMAN = SYNTHETIC_FIXTURE_SKINS.find((s) => s.rig.bodyLayer === "body_human_striker")!;
const BEAR = SYNTHETIC_FIXTURE_SKINS.find((s) => s.category === "animal_jersey")!;
const TICK = 1000 / 60;
const OTHER: GoalAnimationId = "screamer_30_yard_thunderbastard";

async function boot(reducedMotion = false) {
  const manifest = JSON.parse(readFileSync(base + "atlas-manifest.json", "utf8"));
  loaders.art.mockResolvedValue({});
  loaders.optionA.mockResolvedValue({
    manifest,
    kneeSlideSheet: sheet("knee-slide"),
    strikerSheet: new PixelBuffer(manifest.cell * manifest.cols, manifest.cell * 10),
    bearSheet: new PixelBuffer(manifest.cell * manifest.cols, manifest.cell * 10),
    keeperSheet: sheet("keeper-option-a-sheet"),
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation((() => ({
    createImageData: (width: number, height: number) => ({ data: new Uint8ClampedArray(width * height * 4) }),
    putImageData() {},
    drawImage() {},
    imageSmoothingEnabled: false,
  })) as unknown as HTMLCanvasElement["getContext"]);
  const stage = new StadiumStageController({
    pauseOnHidden: false,
    reducedMotion,
    equippedRig: HUMAN.rig,
    hybridClips: new Set([scene14.clip]),
  });
  await stage.init(document.createElement("div"));
  stage["sceneLibrary"] = { [scene14.clip]: geometry };
  const root = stage["sceneRoot"]!;
  const nodes = () => {
    const out: Container[] = [];
    const walk = (n: Container) => {
      out.push(n);
      n.children.forEach(walk);
    };
    walk(root);
    return out;
  };
  const look = (n: Container) => ({ tint: n.tint, alpha: n.alpha, visible: n.visible, zIndex: n.zIndex });
  // What the stage owned before the first clip.
  const own = nodes();
  const rest = new Map(own.map((n) => [n, look(n)]));
  return {
    stage,
    play: (animationId: GoalAnimationId = scene14.clip) =>
      stage.dispatch({
        type: "PLAY_ANIMATION",
        animationId,
        outcome: animationId === OTHER ? "screamer" : "half_field",
        pointsAwarded: 0,
        skinBonusPoints: 0,
        cosmeticSeed: 42,
      }),
    run(ms: number) {
      for (let t = 0; t < ms; t += TICK) pixi.tick({ deltaMS: TICK, FPS: 60 });
    },
    /** Borrowed looks of every node, in tree order. */
    picture: () => nodes().filter((n) => n instanceof Sprite && n.visible).map((n) => [n.label, n.tint, n.alpha, n.zIndex]),
    dim: () => stage["backdropSprite"]!.tint !== 0xffffff && stage["pitchSprite"]!.tint !== 0xffffff,
    expectRest() {
      expect(stage["clipDirector"].kind).toBe("legacy");
      for (const n of nodes()) {
        const was = rest.get(n);
        const { tint, alpha, visible, zIndex } = look(n);
        expect(tint, n.label).toBe(was?.tint ?? 0xffffff);
        expect(alpha, n.label).toBe(was?.alpha ?? 1);
        if (n.label && /world_fx|fireworks|edge_flash|goal_/.test(n.label)) expect(visible, n.label).toBe(was!.visible);
        if (n === stage["ledPulseSprite"] || n === stage["auroraFlashSprite"]) expect({ visible, zIndex }).toEqual({ visible: false, zIndex: was!.zIndex });
      }
      // The scene's own layers are gone again.
      const world = stage["worldContainer"]!;
      expect(world.children.filter((n) => !rest.has(n)).map((n) => n.label)).toEqual([]);
    },
  };
}

describe("He Caught It!: the stage gets its light back", () => {
  it.each([false, true])("RM %s: after the clip and its epilogue", async (rm) => {
    const s = await boot(rm);
    s.play();
    s.run(1200);
    expect(s.dim()).toBe(true);
    s.run(1250);
    expect(s.dim()).toBe(false);
    for (let i = 0; i < 900 && s.stage["clipDirector"].kind === "hybrid"; i += 1) {
      s.run(TICK / 2);
      if (i > 5) expect(s.dim()).toBe(false);
    }
    s.expectRest();
    s.stage.destroy();
  }, 60_000);

  it.each([1000, 2050, 2200, 2500, 3200])("skipped at %i ms", async (ms) => {
    const s = await boot();
    s.play();
    s.run(ms);
    s.stage.dispatch({ type: "RESET_STAGE" });
    s.expectRest();
    s.stage.destroy();
  }, 60_000);

  it("replayed from the dark, it starts bright and looks like the first time", async () => {
    const s = await boot();
    s.play();
    s.run(100);
    const first = s.picture();
    s.run(1000);
    s.play();
    s.run(100);
    expect(s.dim()).toBe(false);
    expect(s.picture()).toEqual(first);
    s.stage.dispatch({ type: "RESET_STAGE" });
    s.expectRest();
    s.stage.destroy();
  }, 60_000);

  it("random seeks give the light of that moment", async () => {
    const s = await boot();
    s.play();
    const shot = (ms: number) => {
      s.stage.debugSeek(ms);
      return s.picture();
    };
    const times = [100, 450, 1200, 2050, 2240, 2500, 3000];
    const first = times.map(shot);
    for (const i of [3, 0, 5, 2, 6, 1, 4, 3]) expect(shot(times[i]!), `${times[i]}`).toEqual(first[i]);
    shot(2050);
    s.stage.dispatch({ type: "RESET_STAGE" });
    s.expectRest();
    s.stage.destroy();
  }, 60_000);

  it("paused in the dark it stays as it is, then finishes normally", async () => {
    const s = await boot();
    s.play();
    s.run(1500);
    const before = s.picture();
    s.stage.dispatch({ type: "SET_PAUSED", paused: true });
    expect(s.stage.getState().isPaused).toBe(true);
    expect(s.picture()).toEqual(before);
    s.stage.dispatch({ type: "SET_PAUSED", paused: false });
    s.run(9000);
    s.expectRest();
    s.stage.destroy();
  }, 60_000);

  it.each([1500, 3700])("a new skin and theme at %i ms", async (ms) => {
    const s = await boot();
    s.play();
    s.run(ms);
    s.stage.dispatch({ type: "SET_SKIN", skinId: BEAR.id, rig: BEAR.rig });
    s.stage.dispatch({ type: "SET_THEME", theme: "christmas" });
    s.run(9000);
    s.expectRest();
    s.stage.destroy();
  }, 60_000);

  it("another clip started in the dark looks as if this one never ran", async () => {
    const clean = await boot();
    clean.play(OTHER);
    clean.run(400);
    const wanted = clean.picture();
    clean.stage.destroy();
    const s = await boot();
    s.play();
    s.run(2050);
    s.play(OTHER);
    s.run(400);
    const tints = (rows: ReturnType<typeof s.picture>) => rows.map(([, tint, alpha]) => [tint, alpha]);
    expect(s.dim()).toBe(false);
    expect(tints(s.picture())).toEqual(tints(wanted));
    s.stage.destroy();
  }, 60_000);

  it("disposed in the dark it lets go of everything first", async () => {
    const s = await boot();
    s.play();
    s.run(2050);
    const { backdropSprite: a, pitchSprite: b, goalFrontSprite: c } = s.stage as unknown as Record<string, Sprite>;
    expect(c!.alpha).toBeLessThan(0.2);
    expect(() => s.stage.destroy()).not.toThrow();
    expect([a!.tint, b!.tint, c!.tint, c!.alpha]).toEqual([0xffffff, 0xffffff, 0xffffff, 1]);
  }, 60_000);
});

import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { PixelStadiumStage } from "@/components/stage/PixelStadiumStage";
import { getBackViewTimeline } from "@/engine/stage/backViewTimeline";
import { StadiumStageController } from "@/engine/stage/stadiumStageController";

const pixi = vi.hoisted(() => ({
  init: vi.fn<() => Promise<void>>(),
  destroy: vi.fn(),
  tick: vi.fn(),
}));
const art = vi.hoisted(() => ({
  load: vi.fn<() => Promise<Record<string, never>>>(),
}));

vi.mock("pixi.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("pixi.js")>();
  return {
    ...actual,
    Application: class {
      readonly stage = new actual.Container();
      readonly canvas = document.createElement("canvas");
      renderer: {
        name: string;
        resize: () => void;
        render: () => void;
        background: { color: number };
      } | undefined;
      readonly ticker = {
        started: false,
        start: vi.fn(),
        stop: vi.fn(),
        add: (tick: typeof pixi.tick) => { pixi.tick.mockImplementation(tick); },
        remove: vi.fn(),
      };
      async init() {
        await pixi.init();
        this.renderer = { name: "webgl", resize() {}, render() {}, background: { color: 0 } };
      }
      render() {}
      destroy(options: { removeView: boolean }, stageOptions: { children: boolean }) {
        pixi.destroy(options, stageOptions);
        if (options.removeView) this.canvas.remove();
        this.stage.destroy(stageOptions);
      }
    },
  };
});

vi.mock("@/engine/stage/pixelArtFactory", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/engine/stage/pixelArtFactory")>(),
  loadRealStageArtSources: art.load,
}));

vi.mock("@/engine/stage/optionAAtlas", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/engine/stage/optionAAtlas")>(),
  loadOptionAAtlasSources: async () => null,
}));

const shot = {
  type: "PLAY_ANIMATION",
  animationId: "half_field_center_circle_lob",
  outcome: "half_field",
  pointsAwarded: 100,
  skinBonusPoints: 0,
} as const;

function mockStageBoot() {
  pixi.init.mockResolvedValue(undefined);
  art.load.mockResolvedValue({});
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation((() => ({
    createImageData: (width: number, height: number) => ({
      data: new Uint8ClampedArray(width * height * 4),
    }),
    putImageData() {},
  })) as unknown as HTMLCanvasElement["getContext"]);
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

it("plays the latest queued clip and applies the pending theme once that clip completes", async () => {
  mockStageBoot();
  let finishLoading!: (value: Record<string, never>) => void;
  art.load.mockReturnValueOnce(new Promise((resolve) => { finishLoading = resolve; }));
  const events = vi.fn();
  const controller = new StadiumStageController({
    onAnimationEvent: events,
    pauseOnHidden: false,
  });
  const host = document.createElement("div");
  const boot = controller.init(host);
  try {
    await waitFor(() => expect(art.load).toHaveBeenCalled());
    controller.dispatch({
      ...shot,
      animationId: "miss_fingertip_save",
      outcome: "miss",
      pointsAwarded: 0,
    });
    controller.dispatch(shot);
    expect(controller.getState().phase).toBe("booting");
    expect(controller.getPlayback()).toEqual({ status: "booting" });

    finishLoading({});
    expect(await boot).toBe(host.firstChild);
    expect(controller.getState()).toMatchObject({
      phase: "animating_goal", activeAnimationId: shot.animationId,
    });
    expect(controller.getPlayback()).toEqual({
      status: "playing", animationId: shot.animationId, elapsedMs: 0,
    });

    controller.dispatch({ type: "SET_THEME", theme: "christmas" });
    expect(controller.getState().theme).toBe("matchday");

    const { durationMs, impactAtMs } = getBackViewTimeline(shot.animationId, "striker");
    // A delayed frame advances the clip by at most 50 ms of simulation.
    pixi.tick({ deltaMS: 300, FPS: 60 });
    const playback = controller.getPlayback();
    expect(playback.status).toBe("playing");
    if (playback.status === "playing") {
      expect(playback.elapsedMs).toBeGreaterThan(0);
      expect(playback.elapsedMs).toBeLessThanOrEqual(50);
    }
    expect(events).not.toHaveBeenCalled();
    for (let elapsed = 50; elapsed < impactAtMs - 40; elapsed += 20) {
      pixi.tick({ deltaMS: 20, FPS: 60 });
    }
    expect(events.mock.calls.map(([event]) => event.type)).toEqual(["contact"]);
    pixi.tick({ deltaMS: 50, FPS: 60 });
    pixi.tick({ deltaMS: 20, FPS: 60 });
    expect(events.mock.calls.map(([event]) => event.type)).toEqual(["contact", "impact"]);
    expect(controller.getState().theme).toBe("matchday");

    for (let elapsed = 0; elapsed < durationMs; elapsed += 20) {
      pixi.tick({ deltaMS: 20, FPS: 60 });
    }
    expect(events.mock.calls.map(([event]) => event.type)).toEqual(["contact", "impact", "complete"]);
    expect(controller.getState()).toMatchObject({ phase: "idle", theme: "christmas" });
    expect(controller.getPlayback()).toEqual({ status: "idle" });
  } finally {
    controller.destroy();
  }
});

it("clears a queued clip when the stage is reset during boot", async () => {
  mockStageBoot();
  const controller = new StadiumStageController();
  try {
    const boot = controller.init(document.createElement("div"));
    controller.dispatch(shot);
    controller.dispatch({ type: "RESET_STAGE" });
    await boot;
    expect(controller.getState()).toMatchObject({
      isReady: true, phase: "idle", activeAnimationId: null,
    });
  } finally {
    controller.destroy();
  }
});

it.each(["unmount", "asset failure"] as const)("releases the renderer on %s during asset loading", async (exit) => {
  mockStageBoot();
  let failLoading!: (reason: Error) => void;
  art.load.mockReturnValueOnce(new Promise((_resolve, reject) => { failLoading = reject; }));
  const controller = new StadiumStageController();
  const host = document.createElement("div");
  const boot = controller.init(host);

  await waitFor(() => expect(art.load).toHaveBeenCalled());
  if (exit === "unmount") {
    controller.destroy();
    expect(pixi.destroy).toHaveBeenCalledTimes(1);
  }
  failLoading(new Error("Synthetic texture load failure"));

  expect(await boot).toBeNull();
  expect(host.childElementCount).toBe(0);
  if (exit === "asset failure") {
    expect(controller.getState().phase).toBe("error");
    expect(controller.getPlayback()).toEqual({ status: "unavailable" });
  }
  controller.destroy();
  expect(pixi.destroy).toHaveBeenCalledExactlyOnceWith({ removeView: true }, { children: true });
});

it("destroys a renderer that resolves after unmount and leaves the next controller alive", async () => {
  mockStageBoot();
  let resolveRenderer!: () => void;
  pixi.init.mockReturnValueOnce(new Promise((resolve) => { resolveRenderer = resolve; }));
  const first = new StadiumStageController();
  const second = new StadiumStageController();
  const host = document.createElement("div");
  const firstBoot = first.init(host);
  first.destroy();
  try {
    const secondCanvas = await second.init(host);
    resolveRenderer();
    expect(await firstBoot).toBeNull();
    expect(second.getCanvas()).toBe(secondCanvas);
    expect(host.firstChild).toBe(secondCanvas);
    expect(pixi.destroy).toHaveBeenCalledExactlyOnceWith({ removeView: true }, { children: true });
  } finally {
    second.destroy();
  }
});

it("refits on blur and visual viewport resize after freezing for text focus", async () => {
  mockStageBoot();
  vi.stubGlobal("ResizeObserver", class {
    observe() {}
    disconnect() {}
  });
  const viewport = new EventTarget();
  vi.stubGlobal("visualViewport", viewport);
  const bounds = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect");
  bounds.mockReturnValue(new DOMRect(0, 0, 640, 360));
  const fits = vi.fn();
  render(<>
    <input aria-label="Test answer" />
    <PixelStadiumStage
      theme="matchday"
      reducedMotion
      equippedSkinId={null}
      equippedRig={null}
      onFitChange={fits}
    />
  </>);
  await waitFor(() => expect(fits).toHaveBeenCalledTimes(1));
  const input = screen.getByRole("textbox");
  act(() => input.focus());
  bounds.mockReturnValue(new DOMRect(0, 0, 320, 180));
  await act(async () => {
    viewport.dispatchEvent(new Event("resize"));
    await new Promise(requestAnimationFrame);
  });
  expect(fits).toHaveBeenCalledTimes(1);

  act(() => input.blur());
  await waitFor(() => expect(fits).toHaveBeenLastCalledWith(expect.objectContaining({ cssWidth: 320 })));
  bounds.mockReturnValue(new DOMRect(0, 0, 360, 220));
  act(() => viewport.dispatchEvent(new Event("resize")));
  await waitFor(() => expect(fits).toHaveBeenLastCalledWith(expect.objectContaining({ cssWidth: 360 })));
});

it("emits walk-in touch, contact (1100 ms), impact and complete once each from the sim clock", async () => {
  mockStageBoot();
  const log: { type: string; atSimMs: number; authoredMs?: number }[] = [];
  const controller: StadiumStageController = new StadiumStageController({
    onAnimationEvent: (event) => {
      const playback = controller.getPlayback();
      log.push({
        type: event.type,
        atSimMs: playback.status === "playing" ? playback.elapsedMs : -1,
        authoredMs: event.touchAtMs ?? event.contactAtMs,
      });
    },
    pauseOnHidden: false,
  });
  const host = document.createElement("div");
  try {
    await controller.init(host);
    const animationId = "tap_in_goal_line_walk_in";
    controller.dispatch({ ...shot, animationId, outcome: "tap_in" });
    const { contactTimeMs, impactAtMs, durationMs, touchesMs } = getBackViewTimeline(animationId, "striker");
    expect(contactTimeMs).toBe(1100);
    expect(touchesMs).toEqual([150, 550]);
    for (let elapsed = 0; elapsed <= durationMs + 100; elapsed += 1000 / 60) {
      pixi.tick({ deltaMS: 1000 / 60, FPS: 60 });
    }
    expect(log.map((e) => e.type)).toEqual(["touch", "touch", "contact", "impact", "complete"]);
    const tick = 1000 / 60;
    const [touchA, touchB, contact, impact] = log;
    for (const [event, at] of [
      [touchA!, 150],
      [touchB!, 550],
      [contact!, contactTimeMs],
      [impact!, impactAtMs],
    ] as const) {
      // Dispatched on the first sim tick at or after the authored beat (no wall-clock timers).
      expect(event.atSimMs).toBeGreaterThanOrEqual(at);
      expect(event.atSimMs).toBeLessThan(at + tick);
    }
    expect(touchA!.authoredMs).toBe(150);
    expect(touchB!.authoredMs).toBe(550);
    expect(contact!.authoredMs).toBe(1100);
  } finally {
    controller.destroy();
  }
});

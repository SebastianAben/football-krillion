import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Texture } from "pixi.js";
import { afterEach, expect, it, vi } from "vitest";
import { PixelStadiumStage } from "@/components/stage/PixelStadiumStage";
import { getBackViewTimeline, sampleBackViewAnimation } from "@/engine/stage/backViewTimeline";
import type { LoadedOptionAAtlasSources, OptionAAtlasManifest } from "@/engine/stage/optionAAtlas";
import { PixelBuffer } from "@/engine/stage/pixelArtFactory";
import {
  CONTEXT_LOSS_RECOVERY_TIMEOUT_MS,
  StadiumStageController,
} from "@/engine/stage/stadiumStageController";

const pixi = vi.hoisted(() => ({
  init: vi.fn<() => Promise<void>>(),
  destroy: vi.fn(),
  tick: vi.fn(),
  render: vi.fn(),
  tickerStart: vi.fn(),
  tickerStop: vi.fn(),
}));
const art = vi.hoisted(() => ({
  load: vi.fn<(options?: { includeLegacyActors?: boolean }) => Promise<Record<string, never>>>(),
}));
const optionA = vi.hoisted(() => ({
  load: vi.fn<() => Promise<unknown>>(),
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
        start: () => {
          this.ticker.started = true;
          pixi.tickerStart();
        },
        stop: () => {
          this.ticker.started = false;
          pixi.tickerStop();
        },
        add: (tick: typeof pixi.tick) => { pixi.tick.mockImplementation(tick); },
        remove: vi.fn(),
      };
      async init() {
        await pixi.init();
        this.renderer = { name: "webgl", resize() {}, render() {}, background: { color: 0 } };
      }
      render() {
        pixi.render();
      }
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
  loadOptionAAtlasSources: optionA.load,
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
  optionA.load.mockResolvedValue(null);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation((() => ({
    createImageData: (width: number, height: number) => ({
      data: new Uint8ClampedArray(width * height * 4),
    }),
    putImageData() {},
  })) as unknown as HTMLCanvasElement["getContext"]);
}

/** Simulates a touch-first device so the soft-keyboard fit freeze applies. */
function stubCoarsePointer() {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query === "(pointer: coarse)",
    media: query,
    addEventListener() {},
    removeEventListener() {},
  }));
}

afterEach(() => {
  vi.useRealTimers();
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
    const lifecycleEvents = () =>
      events.mock.calls
        .map(([event]) => event.type)
        .filter((type) => type !== "cue");

    for (let elapsed = 50; elapsed < impactAtMs - 40; elapsed += 20) {
      pixi.tick({ deltaMS: 20, FPS: 60 });
    }
    expect(lifecycleEvents()).toEqual(["contact"]);
    pixi.tick({ deltaMS: 50, FPS: 60 });
    pixi.tick({ deltaMS: 20, FPS: 60 });
    expect(lifecycleEvents()).toEqual(["contact", "impact"]);
    expect(controller.getState().theme).toBe("matchday");

    for (let elapsed = 0; elapsed < durationMs; elapsed += 20) {
      pixi.tick({ deltaMS: 20, FPS: 60 });
    }
    expect(lifecycleEvents()).toEqual(["contact", "impact", "complete"]);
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
  stubCoarsePointer();
  vi.stubGlobal("ResizeObserver", class {
    observe() {}
    disconnect() {}
  });
  const viewport = new EventTarget();
  vi.stubGlobal("visualViewport", viewport);
  const bounds = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect");
  bounds.mockReturnValue(new DOMRect(0, 0, 1280, 800));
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
  bounds.mockReturnValue(new DOMRect(0, 0, 1920, 1080));
  await act(async () => {
    viewport.dispatchEvent(new Event("resize"));
    await new Promise(requestAnimationFrame);
  });
  expect(fits).toHaveBeenCalledTimes(1);

  act(() => input.blur());
  await waitFor(() => expect(fits).toHaveBeenLastCalledWith(expect.objectContaining({ cssWidth: 1920 })));
  bounds.mockReturnValue(new DOMRect(0, 0, 1440, 900));
  act(() => viewport.dispatchEvent(new Event("resize")));
  await waitFor(() => expect(fits).toHaveBeenLastCalledWith(expect.objectContaining({ cssWidth: 1440 })));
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

it("uses the legacy backViewTimeline pre-contact ball size with hysteresis", async () => {
  mockStageBoot();
  const controller = new StadiumStageController({ pauseOnHidden: false, hybridRollout: new Set() });
  try {
    await controller.init(document.createElement("div"));
    const animationId = "screamer_30_yard_thunderbastard";
    const t0Sample = sampleBackViewAnimation(animationId, 0, false, "striker");
    expect(t0Sample.ball.sizePx).toBeLessThan(16);

    controller.dispatch({
      type: "PLAY_ANIMATION",
      animationId,
      outcome: "screamer",
      pointsAwarded: 80,
      skinBonusPoints: 0,
    });

    const internal = controller as unknown as {
      ballSprite: { texture: unknown };
      activeAnimation: { ballSizePx: number } | null;
      themeTextures: {
        ball: { bySize: Record<number, { roll: readonly unknown[]; squashH: unknown; squashV: unknown }> };
      };
    };
    // Frame 0 must reflect the projected pre-contact size, not hardcoded 16 px.
    expect(internal.activeAnimation?.ballSizePx).toBe(t0Sample.ball.sizePx);
    expect(internal.activeAnimation?.ballSizePx).toBeLessThan(16);
    expect(internal.themeTextures.ball.bySize[t0Sample.ball.sizePx]!.roll).toContain(
      internal.ballSprite.texture
    );

    // Advance toward contact: ball must grow to 16 px by contactTimeMs (700 ms).
    const timeline = getBackViewTimeline(animationId, "striker");
    let sawIntermediateSmallerThan16 = (internal.activeAnimation?.ballSizePx ?? 16) < 16;
    for (let elapsed = 0; elapsed < timeline.contactTimeMs; elapsed += 1000 / 60) {
      pixi.tick({ deltaMS: 1000 / 60, FPS: 60 });
      if ((internal.activeAnimation?.ballSizePx ?? 16) < 16) {
        sawIntermediateSmallerThan16 = true;
      }
    }
    expect(sawIntermediateSmallerThan16).toBe(true);
    expect(internal.activeAnimation?.ballSizePx).toBe(16);

    // Advance into post-contact flight: ball shrinks cleanly with hysteresis.
    for (let elapsed = 0; elapsed < 250; elapsed += 1000 / 60) {
      pixi.tick({ deltaMS: 1000 / 60, FPS: 60 });
    }
    expect(internal.activeAnimation?.ballSizePx).toBeLessThan(16);
  } finally {
    controller.destroy();
  }
});

it("applies visuals once per rAF on multi-substep frames while emitting events on exact sim ticks", async () => {
  const putImageData = vi.fn();
  const createImageData = vi.fn((width: number, height: number) => ({
    data: new Uint8ClampedArray(width * height * 4),
  }));
  pixi.init.mockResolvedValue(undefined);
  art.load.mockResolvedValue({});
  optionA.load.mockResolvedValue(null);
  const getContextSpy = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation((() => ({
    createImageData,
    putImageData,
  })) as unknown as HTMLCanvasElement["getContext"]);

  const events: string[] = [];
  const controller = new StadiumStageController({
    pauseOnHidden: false,
    onAnimationEvent: (e) => events.push(e.type),
  });
  try {
    await controller.init(document.createElement("div"));
    controller.dispatch({
      type: "PLAY_ANIMATION",
      animationId: "half_field_halfway_meteor_strike",
      outcome: "half_field",
      pointsAwarded: 100,
      skinBonusPoints: 0,
    });

    // Advance past contact into active dolly camera movement where pitch+goal redraw every frame.
    for (let i = 0; i < 40; i += 1) {
      pixi.tick({ deltaMS: 1000 / 60, FPS: 60 });
    }
    expect(events).toEqual(["contact"]);

    putImageData.mockClear();
    createImageData.mockClear();
    getContextSpy.mockClear();

    // A 50 ms frame executes 3 fixed 60 Hz substeps, yet must flush pitch+goal back+goal front at most ONCE (<= 3 puts, 0 allocations).
    pixi.tick({ deltaMS: 50, FPS: 20 });
    expect(createImageData).not.toHaveBeenCalled();
    expect(getContextSpy).not.toHaveBeenCalled();
    expect(putImageData.mock.calls.length).toBeLessThanOrEqual(3);
  } finally {
    controller.destroy();
  }
});

it("handles WebGL context loss with recovery timeout and clean restore, and removes listeners on destroy", async () => {
  vi.useFakeTimers();
  const putImageData = vi.fn();
  pixi.init.mockResolvedValue(undefined);
  art.load.mockResolvedValue({});
  optionA.load.mockResolvedValue(null);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation((() => ({
    createImageData: (width: number, height: number) => ({
      data: new Uint8ClampedArray(width * height * 4),
    }),
    putImageData,
  })) as unknown as HTMLCanvasElement["getContext"]);

  const states: ReturnType<StadiumStageController["getState"]>[] = [];
  const controller = new StadiumStageController({
    pauseOnHidden: false,
    onStateChange: (s) => states.push(s),
  });
  const host = document.createElement("div");
  try {
    const canvas = await controller.init(host);
    expect(canvas).not.toBeNull();
    pixi.tickerStart.mockClear();
    pixi.tickerStop.mockClear();
    pixi.render.mockClear();
    putImageData.mockClear();

    // 1. Context lost -> preventDefault, stop ticker, playback unavailable
    const lostEvent = new Event("webglcontextlost", { cancelable: true });
    canvas!.dispatchEvent(lostEvent);
    expect(lostEvent.defaultPrevented).toBe(true);
    expect(pixi.tickerStop).toHaveBeenCalledTimes(1);
    expect(controller.getPlayback()).toEqual({ status: "unavailable" });
    expect(controller.getState().errorMessage).toBeNull();

    // 2. Restored before timeout -> clears timer, redraws dynamic sources, renders, resumes ticker
    vi.advanceTimersByTime(1000);
    canvas!.dispatchEvent(new Event("webglcontextrestored"));
    expect(controller.getPlayback()).toEqual({ status: "idle" });
    expect(putImageData).toHaveBeenCalled();
    expect(pixi.render).toHaveBeenCalledTimes(1);
    expect(pixi.tickerStart).toHaveBeenCalledTimes(1);

    // Advancing past the original 2.5s window must NOT trigger an error after recovery.
    vi.advanceTimersByTime(CONTEXT_LOSS_RECOVERY_TIMEOUT_MS + 500);
    expect(controller.getState().errorMessage).toBeNull();

    // 3. Context lost without restore -> transitions to error after ~2.5s timeout
    const lostEvent2 = new Event("webglcontextlost", { cancelable: true });
    canvas!.dispatchEvent(lostEvent2);
    expect(controller.getPlayback()).toEqual({ status: "unavailable" });
    vi.advanceTimersByTime(CONTEXT_LOSS_RECOVERY_TIMEOUT_MS);
    expect(controller.getState().phase).toBe("error");
    expect(controller.getState().isReady).toBe(false);
    expect(controller.getState().errorMessage).toBeTruthy();

    // 4. Teardown removes listeners so subsequent canvas events are ignored
    pixi.tickerStart.mockClear();
    pixi.render.mockClear();
    controller.destroy();
    canvas!.dispatchEvent(new Event("webglcontextrestored"));
    expect(pixi.tickerStart).not.toHaveBeenCalled();
    expect(pixi.render).not.toHaveBeenCalled();
  } finally {
    controller.destroy();
  }
});

it("always applies the initial stage fit even when a text input is focused during boot, then freezes subsequent fits", async () => {
  mockStageBoot();
  stubCoarsePointer();
  vi.stubGlobal("ResizeObserver", class {
    observe() {}
    disconnect() {}
  });
  const viewport = new EventTarget();
  vi.stubGlobal("visualViewport", viewport);
  const bounds = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect");
  bounds.mockReturnValue(new DOMRect(0, 0, 1280, 800));
  const fits = vi.fn();

  // Hold init until the input is already focused.
  let resolveInit!: () => void;
  pixi.init.mockReturnValueOnce(new Promise((resolve) => { resolveInit = resolve; }));

  render(<>
    <input aria-label="Focused during boot" />
    <PixelStadiumStage
      theme="matchday"
      reducedMotion
      equippedSkinId={null}
      equippedRig={null}
      onFitChange={fits}
    />
  </>);

  const input = screen.getByRole("textbox");
  act(() => input.focus());
  expect(document.activeElement).toBe(input);

  // Boot resolves while input is focused -> initial fit MUST still apply.
  act(() => resolveInit());
  await waitFor(() => expect(fits).toHaveBeenCalledTimes(1));
  expect(fits).toHaveBeenLastCalledWith(expect.objectContaining({ cssWidth: 1280 }));

  // Subsequent resize while input remains focused MUST stay frozen.
  bounds.mockReturnValue(new DOMRect(0, 0, 1920, 1080));
  await act(async () => {
    viewport.dispatchEvent(new Event("resize"));
    await new Promise(requestAnimationFrame);
  });
  expect(fits).toHaveBeenCalledTimes(1);

  // Blurring refits to the updated viewport bounds.
  act(() => input.blur());
  await waitFor(() => expect(fits).toHaveBeenLastCalledWith(expect.objectContaining({ cssWidth: 1920 })));
});

it("resets error state to booting during Retry WebGL Stage and prevents repeated clicks from tearing down in-flight boot", async () => {
  mockStageBoot();
  vi.stubGlobal("ResizeObserver", class {
    observe() {}
    disconnect() {}
  });
  pixi.init.mockRejectedValueOnce(new Error("WebGL init boom"));

  let resolveRetry!: () => void;
  pixi.init.mockReturnValueOnce(new Promise((resolve) => { resolveRetry = resolve; }));

  const onStateChange = vi.fn();
  render(
    <PixelStadiumStage
      theme="matchday"
      reducedMotion
      equippedSkinId={null}
      equippedRig={null}
      onStateChange={onStateChange}
    />
  );

  const retryBtn = await screen.findByRole("button", { name: /retry webgl stage/i });
  expect(screen.getByRole("alert")).toBeTruthy();

  onStateChange.mockClear();
  fireEvent.click(retryBtn);

  // Immediately resets to booting overlay (error gone) and notifies parent onStateChange.
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getByText(/warming up floodlights/i)).toBeTruthy();
  expect(onStateChange).toHaveBeenCalledWith(
    expect.objectContaining({ phase: "booting", isReady: false, errorMessage: null })
  );
  // Attempting a second click on the stale button node does not re-trigger boot.
  fireEvent.click(retryBtn);
  expect(pixi.init).toHaveBeenCalledTimes(2);

  act(() => resolveRetry());
  await waitFor(() =>
    expect(onStateChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ phase: "idle", isReady: true, errorMessage: null })
    )
  );
  expect(screen.queryByText(/warming up floodlights/i)).toBeNull();
});

it("suppresses FPS React state updates by default and emits them only when reportFps is enabled", async () => {
  mockStageBoot();
  vi.stubGlobal("ResizeObserver", class {
    observe() {}
    disconnect() {}
  });

  const onStateChange = vi.fn();
  const { rerender } = render(
    <PixelStadiumStage
      theme="matchday"
      reducedMotion
      equippedSkinId={null}
      equippedRig={null}
      onStateChange={onStateChange}
    />
  );

  await waitFor(() =>
    expect(onStateChange).toHaveBeenCalledWith(expect.objectContaining({ isReady: true }))
  );
  onStateChange.mockClear();

  // Advance > 1 second of ticks with varying FPS while reportFps is default (false): 0 emissions.
  for (let i = 0; i < 40; i += 1) {
    pixi.tick({ deltaMS: 30, FPS: 55 + (i % 5) });
  }
  expect(onStateChange).not.toHaveBeenCalled();

  // Enable reportFps (debug HUD) -> immediately syncs state and emits FPS changes.
  rerender(
    <PixelStadiumStage
      theme="matchday"
      reducedMotion
      equippedSkinId={null}
      equippedRig={null}
      reportFps
      onStateChange={onStateChange}
    />
  );
  await waitFor(() => expect(onStateChange).toHaveBeenCalled());
  onStateChange.mockClear();

  for (let i = 0; i < 20; i += 1) {
    pixi.tick({ deltaMS: 30, FPS: 58 });
  }
  expect(onStateChange).toHaveBeenCalledWith(expect.objectContaining({ fps: 58 }));
});

it("skips legacy actor PNGs and idle-prewarms the compact mirrored Option A sheet when Option A loads", async () => {
  mockStageBoot();
  const manifest = JSON.parse(
    readFileSync(
      resolve(process.cwd(), "public/art/sprites/option-a/atlas-manifest.json"),
      "utf8"
    )
  ) as OptionAAtlasManifest;
  const syntheticOptionA: LoadedOptionAAtlasSources = {
    manifest,
    strikerSheet: new PixelBuffer(manifest.cell * manifest.cols, manifest.cell * 10),
    bearSheet: new PixelBuffer(manifest.cell * manifest.cols, manifest.cell * 10),
    keeperSheet: new PixelBuffer(1152, 1272),
  };
  optionA.load.mockResolvedValue(syntheticOptionA);

  let idleCb: (() => void) | null = null;
  const cancelIdleCallback = vi.fn();
  vi.stubGlobal("requestIdleCallback", (cb: () => void) => {
    idleCb = cb;
    return 42;
  });
  vi.stubGlobal("cancelIdleCallback", cancelIdleCallback);

  const controller = new StadiumStageController({ pauseOnHidden: false });
  try {
    await controller.init(document.createElement("div"));
    // 4a: With Option A loaded, legacy actor PNGs must NOT be requested.
    expect(art.load).toHaveBeenCalledWith({ includeLegacyActors: false });
    const internal = controller as unknown as {
      themeTextures: { keeper: unknown };
      optionAStrikerCache: { has: (rig: unknown, mirrored: boolean) => boolean };
    };
    expect(internal.themeTextures.keeper).toBeNull();

    // 4c: Mirrored set is scheduled for idle pre-warm and built when idle fires.
    expect(internal.optionAStrikerCache.has(null, true)).toBe(false);
    expect(idleCb).not.toBeNull();
    idleCb!();
    expect(internal.optionAStrikerCache.has(null, true)).toBe(true);

    // Skin swap schedules another idle pre-warm; destroy cancels pending idle callback.
    idleCb = null;
    controller.dispatch({
      type: "SET_SKIN",
      skinId: "test_skin",
      rig: {
        rigVersion: "1.0",
        frameWidth: 96,
        frameHeight: 128,
        bodyLayer: "human_athletic",
        headMascotLayer: "human_fade",
        jerseyLayer: "jersey_solid",
        jerseyPrimaryHex: "#D82424",
        jerseySecondaryHex: "#FFFFFF",
        jerseyNumber: 7,
        fxLayer: null,
      },
    });
    expect(idleCb).not.toBeNull();
    controller.destroy();
    expect(cancelIdleCallback).toHaveBeenCalledWith(42);
  } finally {
    controller.destroy();
  }
});

it("defers a mid-clip Bear skin switch, never blanks the striker through the knee slide, and restores it on a paused switch", async () => {
  mockStageBoot();
  const manifest = JSON.parse(
    readFileSync(
      resolve(process.cwd(), "public/art/sprites/option-a/atlas-manifest.json"),
      "utf8"
    )
  ) as OptionAAtlasManifest;
  optionA.load.mockResolvedValue({
    manifest,
    strikerSheet: new PixelBuffer(manifest.cell * manifest.cols, manifest.cell * 10),
    bearSheet: new PixelBuffer(manifest.cell * manifest.cols, manifest.cell * 10),
    keeperSheet: new PixelBuffer(1152, 1272),
  } satisfies LoadedOptionAAtlasSources);
  vi.stubGlobal("requestIdleCallback", () => 1);
  vi.stubGlobal("cancelIdleCallback", () => {});
  const bearRig = {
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
  } as const;
  const humanRig = { ...bearRig, bodyLayer: "human_athletic", headMascotLayer: "human_fade" } as const;

  const controller = new StadiumStageController({ pauseOnHidden: false });
  try {
    await controller.init(document.createElement("div"));
    const internal = controller as unknown as {
      strikerSprite: { texture: unknown; visible: boolean };
      strikerShadowSprite: { visible: boolean };
      optionAStrikerCache: { has: (rig: unknown, mirrored: boolean) => boolean };
    };
    const assertStrikerDrawn = (where: string) => {
      expect(internal.strikerSprite.texture, where).not.toBe(Texture.EMPTY);
      expect(internal.strikerSprite.visible, where).toBe(true);
      expect(internal.strikerShadowSprite.visible, where).toBe(true);
    };

    // Knuckleball ends right of centre -> knee slide toward screen-left (mirrored frames).
    controller.dispatch({
      type: "PLAY_ANIMATION",
      animationId: "outside_box_dipping_knuckleball",
      outcome: "outside_box",
      pointsAwarded: 60,
      skinBonusPoints: 0,
    });
    pixi.tick({ deltaMS: 20, FPS: 60 });
    controller.dispatch({ type: "SET_SKIN", skinId: "bear", rig: bearRig });
    // Deferred: the rig must not change mid-timeline.
    expect(controller.getState().equippedSkinId).not.toBe("bear");
    expect(internal.optionAStrikerCache.has(bearRig, false)).toBe(false);

    let sawEpilogue = false;
    for (let i = 0; i < 400; i += 1) {
      pixi.tick({ deltaMS: 20, FPS: 60 });
      const state = controller.getState();
      if (state.phase === "celebrating") sawEpilogue = true;
      if (state.phase === "idle" && controller.getPlayback().status === "idle") break;
      assertStrikerDrawn(`tick ${i} phase ${state.phase}`);
    }
    expect(sawEpilogue).toBe(true);
    // Applied on finish: Bear is now equipped and drawn at rest.
    expect(controller.getState().equippedSkinId).toBe("bear");
    expect(internal.optionAStrikerCache.has(bearRig, false)).toBe(true);
    assertStrikerDrawn("after finish");

    // Paused switch (Locker Room): a hidden striker comes back with the new rig.
    controller.dispatch({ type: "SET_PAUSED", paused: true });
    internal.strikerSprite.visible = false;
    internal.strikerShadowSprite.visible = false;
    pixi.render.mockClear();
    controller.dispatch({ type: "SET_SKIN", skinId: "human", rig: humanRig });
    expect(controller.getState().equippedSkinId).toBe("human");
    assertStrikerDrawn("paused switch");
    expect(pixi.render).toHaveBeenCalled();
  } finally {
    controller.destroy();
  }
});

it("does not freeze stage fitting for a focused input on fine-pointer (desktop) devices", async () => {
  const { fitStageCanvas, prefersSoftKeyboard } = await import("@/engine/stage/fitStage");
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  const input = document.createElement("input");
  document.body.appendChild(input);
  input.focus();
  const canvas = document.createElement("canvas");
  const fit = fitStageCanvas(canvas, { width: 848, height: 608 }, {
    dpr: 1,
    freezeIfInputFocused: prefersSoftKeyboard(),
  });
  expect(fit).not.toBeNull();
  input.remove();
});

it("keeps one fullscreen stage from lobby to summary to a paused page and back", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("ResizeObserver", class {
    observe() {}
    disconnect() {}
  });
  const { FootballKrillionShell } = await import("@/components/shell/FootballKrillionShell");
  const { SYNTHETIC_FIXTURE_PROMPTS } = await import("@/repositories/local");
  const prompt = SYNTHETIC_FIXTURE_PROMPTS[0]!;
  const canvas = document.createElement("canvas");
  const init = vi.spyOn(StadiumStageController.prototype, "init").mockImplementation(async (host) => {
    host.append(canvas);
    return canvas;
  });
  const destroy = vi.spyOn(StadiumStageController.prototype, "destroy").mockImplementation(() => {});
  const fit = vi.spyOn(StadiumStageController.prototype, "setFitMode").mockImplementation(() => {});
  const dispatch = vi.spyOn(StadiumStageController.prototype, "dispatch").mockImplementation(() => {});
  vi.spyOn(StadiumStageController.prototype, "getCanvas").mockReturnValue(canvas);
  vi.spyOn(StadiumStageController.prototype, "getPlayback").mockReturnValue({ status: "unavailable" });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 1280, 800));
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}")));

  const result = {
    promptId: prompt.id, promptIndex: 0, isCorrect: true,
    normalizedInput: "synthetic fixture", matchedCanonicalName: "SYNTHETIC_FIXTURE",
    outcome: "screamer", basePoints: 75, skinBonusPoints: 0, totalPoints: 75,
    communityPickPercentage: null, animationId: "screamer_bicycle_scorpion_kick",
    timedOut: false, evaluatedAtIso: "2026-12-12T00:00:00Z",
  } as const;
  const match = {
    matchId: "synthetic-fixture", mode: "casual", theme: "matchday", phase: "preview",
    currentPromptIndex: 0, totalPrompts: 1, prompts: [prompt], results: [],
    equippedSkinId: null, skinBonusActive: true, baseScore: 0, skinBonusScore: 0,
    totalScore: 0, dailyDateUtc: null, startedAtIso: "2026-12-12T00:00:00Z",
    promptStartedAtIso: "2026-12-12T00:00:00Z", completedAtIso: null,
  } as const;
  const summary = {
    matchId: match.matchId, mode: match.mode, totalPrompts: 1, correctCount: 1,
    baseScore: 75, skinBonusScore: 0, totalScore: 75, maxBaseScore: 100,
    skinBonusActive: true, equippedSkinId: null, krillCoinsEarned: 0,
    gachaTicketsEarned: 0, results: [result], dailyDateUtc: null,
    completedAtIso: "2026-12-12T00:00:10Z",
  } as const;

  await act(async () => {
    render(<FootballKrillionShell
      initialTheme="matchday"
      initialMotionPreference="reduce"
      initialUtcNowMs={Date.parse(match.startedAtIso)}
      triviaRepo={{
        getDailyPack: vi.fn(),
        getRandomPack: vi.fn(),
        getPromptById: vi.fn(),
        evaluateAnswer: vi.fn(async () => result),
        requestHint: vi.fn(),
        reportMissingAnswer: vi.fn(),
        getPostMatchRareExamples: vi.fn(async () => ({})),
      }}
      matchRepo={{
        createMatch: vi.fn(async () => match),
        getMatch: vi.fn(),
        recordAnswerResult: vi.fn(async () => match),
        completeMatch: vi.fn(async () => summary),
        listRecentMatches: vi.fn(async () => []),
      }}
    />);
  });

  const stage = screen.getByTestId("pixel-stadium-stage");
  const expectMode = (mode: string) => {
    expect(stage.closest("[data-shell-mode]")?.getAttribute("data-shell-mode")).toBe(mode);
    expect(screen.getByTestId("pixel-stadium-stage")).toBe(stage);
    expect(stage.classList.contains("fixed")).toBe(true);
    expect(stage.classList.contains("inset-0")).toBe(true);
  };
  expectMode("lobby");
  expect(init).toHaveBeenCalledTimes(1);
  expect(fit).toHaveBeenCalledTimes(1);

  await act(async () => { fireEvent.click(screen.getByTestId("kick-off-button")); });
  expectMode("match");
  expect(screen.getByTestId("match-dock").dataset.state).toBe("open");
  expect(fit).toHaveBeenCalledTimes(1);
  act(() => vi.advanceTimersByTime(3100));
  const answer = screen.getByTestId("answer-input");
  fireEvent.change(answer, { target: { value: "SYNTHETIC_FIXTURE" } });
  await act(async () => { fireEvent.keyDown(answer, { key: "Enter" }); });
  expect(screen.getByTestId("match-dock").dataset.state).toBe("collapsed");
  expect(screen.getByTestId("hud-base-score").textContent).toBe("0");

  act(() => vi.advanceTimersByTime(6500));
  expect(screen.getByTestId("reveal-pill")).toBeTruthy();
  expect(screen.getByTestId("hud-base-score").textContent).toBe("75");
  await act(async () => { fireEvent.click(screen.getByTestId("next-prompt-button")); });
  expectMode("summary");
  expect(screen.getByTestId("full-time-card")).toBeTruthy();

  const nav = screen.getByRole("navigation", { name: "Primary navigation" });
  const { getByRole } = within(nav);
  fireEvent.click(getByRole("button", { name: "Locker Room" }));
  expectMode("page");
  expect(dispatch).toHaveBeenCalledWith({ type: "SET_PAUSED", paused: true });
  fireEvent.click(getByRole("button", { name: "Play" }));
  expectMode("summary");
  expect(dispatch).toHaveBeenCalledWith({ type: "SET_PAUSED", paused: false });
  expect(init).toHaveBeenCalledTimes(1);
  expect(fit).toHaveBeenCalledTimes(1);
  expect(destroy).not.toHaveBeenCalled();
});

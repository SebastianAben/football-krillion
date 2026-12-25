import { afterEach, describe, expect, it, vi } from "vitest";

import { GOAL_TIERS } from "@/contracts/game";
import type { StageCueId } from "@/contracts/stage";
import {
  attachAudioUnlockListeners,
  attachUiTapListener,
  createSoundEngine,
  getGameSoundEngine,
  playMatchSoundEvent,
  playStageCueSound,
  playTunnelCue,
  STAGE_CUE_SOUND,
  type SoundEngine,
  type SoundId,
} from "@/engine/audio";
import type { TunnelCue } from "@/engine/tunnel/player";

class MockParam {
  constructor(public value = 0) {}

  readonly setValueAtTime = vi.fn<(value: number, time: number) => void>();
  readonly exponentialRampToValueAtTime = vi.fn<(value: number, time: number) => void>();
  readonly linearRampToValueAtTime = vi.fn<(value: number, time: number) => void>();
  readonly setTargetAtTime = vi.fn<(value: number, time: number, constant: number) => void>();
  readonly cancelScheduledValues = vi.fn<(time: number) => void>();
}

class MockNode {
  readonly connect = vi.fn<(destination: MockNode | MockParam) => void>();
  readonly disconnect = vi.fn();
}

class MockGain extends MockNode {
  readonly gain = new MockParam(1);
}

class MockSource extends MockNode {
  onended: (() => void) | null = null;
  readonly start = vi.fn<(at: number) => void>();
  readonly stop = vi.fn<(at: number) => void>();
}

class MockOscillator extends MockSource {
  type: OscillatorType = "sine";
  readonly frequency = new MockParam(440);
  readonly detune = new MockParam();
}

class MockBufferSource extends MockSource {
  buffer: MockBuffer | null = null;
}

class MockFilter extends MockNode {
  type: BiquadFilterType = "lowpass";
  readonly frequency = new MockParam();
  readonly Q = new MockParam();
  readonly gain = new MockParam();
}

class MockCompressor extends MockNode {
  readonly threshold = new MockParam();
  readonly knee = new MockParam();
  readonly ratio = new MockParam();
  readonly attack = new MockParam();
  readonly release = new MockParam();
}

class MockBuffer {
  readonly samples: Float32Array;

  constructor(readonly length: number) {
    this.samples = new Float32Array(length);
  }

  getChannelData() {
    return this.samples;
  }
}

class MockAudioContext extends EventTarget {
  static latest: MockAudioContext;
  state: AudioContextState | "interrupted" = "suspended";
  currentTime = 0;
  sampleRate = 8_000;
  readonly destination = new MockNode();
  readonly compressor = new MockCompressor();
  readonly gains: MockGain[] = [];
  readonly oscillators: MockOscillator[] = [];
  readonly noiseSources: MockBufferSource[] = [];
  readonly filters: MockFilter[] = [];
  readonly buffers: MockBuffer[] = [];

  constructor(readonly options?: AudioContextOptions) {
    super();
    MockAudioContext.latest = this;
  }

  changeState(state: MockAudioContext["state"]) {
    this.state = state;
    this.dispatchEvent(new Event("statechange"));
  }

  readonly resume = vi.fn(async () => {
    this.changeState("running");
  });

  createGain() {
    const node = new MockGain();
    this.gains.push(node);
    return node;
  }

  createDynamicsCompressor() {
    return this.compressor;
  }

  createBuffer(_channels: number, length: number) {
    const buffer = new MockBuffer(length);
    this.buffers.push(buffer);
    return buffer;
  }

  createBufferSource() {
    const node = new MockBufferSource();
    this.noiseSources.push(node);
    return node;
  }

  createOscillator() {
    const node = new MockOscillator();
    this.oscillators.push(node);
    return node;
  }

  createBiquadFilter() {
    const node = new MockFilter();
    this.filters.push(node);
    return node;
  }

  createWaveShaper() {
    return new MockNode();
  }

  get sources() {
    return [...this.oscillators, ...this.noiseSources];
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function harness() {
  const ctx = new MockAudioContext();
  let wallTime = 0;
  const audioContextFactory = vi.fn(() => ctx as unknown as AudioContext);
  const engine = createSoundEngine({ audioContextFactory, nowMs: () => wallTime, rng: () => 0.5 });
  return {
    ctx,
    engine,
    audioContextFactory,
    setWallTime(ms: number) {
      wallTime = ms;
    },
  };
}

async function runningEngine() {
  const rig = harness();
  await rig.engine.unlock();
  rig.engine.setMuted(false);
  return rig;
}

describe("Web Audio lifecycle", () => {
  it.each(["SSR", "jsdom"])("safely exposes the entire API in %s", async (environment) => {
    if (environment === "SSR") vi.stubGlobal("window", undefined);
    const engine = createSoundEngine();
    expect(engine.isMuted()).toBe(true);
    expect(getGameSoundEngine()).toBe(getGameSoundEngine());
    attachAudioUnlockListeners(engine)();
    engine.setTheme("christmas");
    engine.setMuted(false);
    expect(engine.isMuted()).toBe(false);
    expect(await engine.unlock()).toBe(false);
    expect(engine.play("goal_fanfare", { tier: "half_field" })).toBe(false);
    expect(() => playMatchSoundEvent("goal_tap_in", { engine })).not.toThrow();
  });

  it("creates and primes audio on a captured gesture, removing gesture listeners once running", async () => {
    const { engine, ctx, audioContextFactory } = harness();
    const add = vi.spyOn(window, "addEventListener");
    const remove = vi.spyOn(window, "removeEventListener");
    const cleanup = attachAudioUnlockListeners(engine);
    try {
      engine.setMuted(false);
      expect(engine.play("ui_tap")).toBe(false);
      expect(audioContextFactory).not.toHaveBeenCalled();
      expect(add).toHaveBeenCalledWith("pointerdown", expect.any(Function), { capture: true, passive: true });

      window.dispatchEvent(new Event("pointerdown"));
      await vi.waitFor(() => expect(remove).toHaveBeenCalledWith("pointerdown", expect.any(Function), true));
      expect(ctx.state).toBe("running");
      expect(audioContextFactory).toHaveBeenCalledExactlyOnceWith({ latencyHint: "interactive" });
      expect(ctx.resume).toHaveBeenCalledTimes(1);
      expect(ctx.noiseSources[0]?.buffer?.samples).toEqual(new Float32Array(1));
      expect(ctx.noiseSources[0]?.start).toHaveBeenCalledTimes(1);
      for (const type of ["pointerdown", "touchend", "keydown"]) {
        expect(remove).toHaveBeenCalledWith(type, expect.any(Function), true);
      }
      window.dispatchEvent(new Event("keydown"));
      expect(ctx.resume).toHaveBeenCalledTimes(1);
      expect(engine.play("ui_tap")).toBe(true);
    } finally {
      cleanup();
    }
  });

  it("uses the prefixed constructor when the standard one is missing", async () => {
    vi.stubGlobal("webkitAudioContext", MockAudioContext);
    const engine = createSoundEngine();
    expect(await engine.unlock()).toBe(true);
    expect(MockAudioContext.latest.options).toEqual({ latencyHint: "interactive" });
  });

  it("re-primes a suspended context synchronously on click without resubscribing", async () => {
    const { engine, ctx } = harness();
    const subscribe = vi.spyOn(ctx, "addEventListener");
    const detach = attachAudioUnlockListeners(engine);
    try {
      await engine.unlock();
      ctx.changeState("suspended");
      ctx.resume.mockImplementationOnce(async () => {});
      const sourcesBeforeClick = ctx.noiseSources.length;
      window.dispatchEvent(new Event("click"));
      expect(ctx.noiseSources).toHaveLength(sourcesBeforeClick + 1);
      expect(ctx.noiseSources.at(-1)?.start).toHaveBeenCalledOnce();
      expect(subscribe).toHaveBeenCalledExactlyOnceWith("statechange", expect.any(Function));
    } finally {
      detach();
    }
  });

  it("mutes despite failed master automation and continues stopping other sources", async () => {
    const { engine, ctx } = await runningEngine();
    expect(engine.play("ui_tap")).toBe(true);
    const master = ctx.gains[0]!;
    master.gain.setTargetAtTime.mockImplementationOnce(() => { throw new Error("Interrupted"); });
    ctx.oscillators[0]!.stop.mockImplementationOnce(() => { throw new Error("Already stopped"); });

    expect(() => engine.setMuted(true)).not.toThrow();
    expect(ctx.noiseSources.at(-1)?.stop).toHaveBeenCalledTimes(2);
    expect(engine.play("ui_tap")).toBe(false);
  });

  it("drops sounds during interruptions and retries resume on visibility and gestures", async () => {
    const { engine, ctx } = await runningEngine();
    const cleanup = attachAudioUnlockListeners(engine);
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    try {
      ctx.changeState("interrupted");
      ctx.resume.mockRejectedValueOnce(new Error("Gesture required"));
      expect(engine.play("kick_power")).toBe(false);
      document.dispatchEvent(new Event("visibilitychange"));
      expect(ctx.resume).toHaveBeenCalledTimes(2);
      expect(engine.play("kick_power")).toBe(false);
      window.dispatchEvent(new Event("touchend"));
      expect(ctx.resume).toHaveBeenCalledTimes(3);
      expect(ctx.oscillators).toHaveLength(0);
      expect(engine.play("kick_power")).toBe(true);
    } finally {
      cleanup();
    }
    ctx.changeState("suspended");
    window.dispatchEvent(new Event("keydown"));
    expect(ctx.resume).toHaveBeenCalledTimes(3);
  });

  it("recreates a closed context on touchstart and plays through the replacement mix", async () => {
    const original = new MockAudioContext();
    const replacement = new MockAudioContext();
    const audioContextFactory = vi.fn()
      .mockReturnValueOnce(original)
      .mockReturnValueOnce(replacement);
    const engine = createSoundEngine({ audioContextFactory });
    const detach = attachAudioUnlockListeners(engine);
    try {
      await engine.unlock();
      engine.setMuted(false);
      expect(engine.play("kick_power")).toBe(true);
      original.changeState("closed");
      window.dispatchEvent(new Event("touchstart"));
      expect(audioContextFactory).toHaveBeenCalledTimes(2);
      expect(engine.play("kick_power")).toBe(true);
      expect(replacement.sources.length).toBeGreaterThan(1);
    } finally {
      detach();
    }
  });

  it("routes category buses to the master and soft limiter", async () => {
    const { ctx, engine } = harness();
    await engine.unlock();
    const master = ctx.gains.find((node) => node.connect.mock.calls[0]?.[0] === ctx.compressor);
    expect(master?.gain.value).toBe(0.0001);
    expect(ctx.gains.filter((node) => node.connect.mock.calls[0]?.[0] === master).map((node) => node.gain.value))
      .toEqual([0.55, 0.85, 0.6, 0.7]);
    expect(ctx.compressor.connect).toHaveBeenCalledWith(ctx.destination);
    const { threshold, knee, ratio, attack, release } = ctx.compressor;
    expect([threshold.value, knee.value, ratio.value, attack.value, release.value])
      .toEqual([-14, 6, 8, 0.003, 0.15]);
  });

  it("reuses deterministic white and pink noise buffers across cues", async () => {
    const first = await runningEngine();
    const second = await runningEngine();
    const [, white, pink] = first.ctx.buffers;
    expect(white?.samples.slice(0, 32)).toEqual(second.ctx.buffers[1]?.samples.slice(0, 32));
    expect(pink?.samples.slice(0, 32)).toEqual(second.ctx.buffers[2]?.samples.slice(0, 32));
    expect(white?.samples.slice(0, 32)).not.toEqual(pink?.samples.slice(0, 32));
    first.engine.play("ui_tap");
    first.engine.play("kick_tap");
    first.engine.play("preview_whoosh");
    expect(first.ctx.buffers).toHaveLength(3);
    expect(first.ctx.noiseSources.slice(1).map(({ buffer }) => buffer)).toEqual([white, white, pink]);
  });

  it("mutes the master, cuts active tails and cancels future notes on rapid unmute", async () => {
    const { engine, ctx } = await runningEngine();
    const master = ctx.gains[0];
    engine.play("goal_fanfare", { tier: "half_field", theme: "christmas" });
    ctx.currentTime = 0.05;
    const active = ctx.sources.filter((source) => (source.start.mock.calls[0]?.[0] ?? 0) > 0);
    engine.setMuted(true);
    expect(engine.isMuted()).toBe(true);
    expect(master?.gain.setTargetAtTime).toHaveBeenLastCalledWith(0.0001, 0.05, 0.01);
    for (const source of active) {
      const start = source.start.mock.calls[0]?.[0] ?? 0;
      const previousStop = source.stop.mock.calls[0]?.[0] ?? 0;
      expect(source.stop).toHaveBeenLastCalledWith(Math.min(previousStop, start > 0.05 ? 0.05 : 0.08));
    }
    expect(engine.play("ui_tap")).toBe(false);
    engine.setMuted(false);
    expect(master?.gain.linearRampToValueAtTime).toHaveBeenLastCalledWith(0.7, 0.09);
    expect(engine.play("ui_tap")).toBe(true);
  });
});

describe("voice limits", () => {
  it("plays only the taps at 0, 50 and 100 ms", async () => {
    const { engine, ctx, setWallTime } = await runningEngine();
    const accepted = [0, 25, 50, 75, 100].filter((ms) => {
      setWallTime(ms);
      ctx.currentTime = ms / 1_000;
      return engine.play("ui_tap");
    });
    expect(accepted).toEqual([0, 50, 100]);
    expect(ctx.oscillators).toHaveLength(3);
  });

  it("caps per-sound instances and admits new ones when they end", async () => {
    const { engine, ctx, setWallTime } = await runningEngine();
    expect(engine.play("ui_tap")).toBe(true);
    setWallTime(40);
    expect(engine.play("ui_tap")).toBe(true);
    setWallTime(80);
    expect(engine.play("ui_tap")).toBe(false);
    ctx.currentTime = 0.046;
    expect(engine.play("ui_tap")).toBe(true);
  });

  it("drops the fifteenth low-priority voice and steals the oldest lowest-priority voice for a goal", async () => {
    const { engine, ctx, setWallTime } = await runningEngine();
    const opening: SoundId[] = [
      "ui_select", "ui_tap", "preview_whoosh", "whistle_kickoff", "countdown_tick",
      "countdown_urgent", "kick_tap", "kick_power", "kick_cannon", "net_swish",
      "miss_woodwork", "miss_save", "miss_groan",
    ];
    for (const id of opening) expect(engine.play(id)).toBe(true);
    const oldestTap = ctx.oscillators[2];
    setWallTime(40);
    ctx.currentTime = 0.01;
    expect(engine.play("ui_tap")).toBe(true);
    const newestTap = ctx.oscillators.at(-1);
    expect(engine.play("goal_fanfare")).toBe(true);
    expect(oldestTap?.stop).toHaveBeenLastCalledWith(0.03);
    expect(newestTap?.stop).toHaveBeenCalledTimes(1);

    setWallTime(80);
    expect(engine.play("ui_tap")).toBe(false);
    expect(engine.play("christmas_chime", { theme: "christmas" })).toBe(true);
    expect(newestTap?.stop).toHaveBeenLastCalledWith(0.01);
    expect(ctx.oscillators[0]?.stop).toHaveBeenCalledTimes(1);
  });
});

const cooldowns = {
  ui_tap: 40, ui_lockin: 150, ui_select: 60, preview_whoosh: 500,
  whistle_kickoff: 800, countdown_tick: 700, countdown_urgent: 700,
  countdown_final: 300,
  ball_touch: 150, kick_tap: 120, kick_power: 120, kick_cannon: 120, net_swish: 200,
  miss_woodwork: 300, miss_save: 300, miss_groan: 1000, goal_fanfare: 400,
  christmas_chime: 400, whistle_fulltime: 3000,
  wall_gasp: 600, shutter_flash: 90, camera_bump: 90, bird_flutter: 800,
  drone_whir: 800, bottle_drop: 500, panic_slide: 800, wind_whoosh: 600,
  firework_pop: 150, turf_slide: 600, cheer_swell: 1200, cat_chirp: 2000,
  tunnel_lamp: 300, tunnel_step: 120, board_click: 150, rarity_note: 200, shard_chime: 200,
} satisfies Record<SoundId, number>;
const directCues = Object.keys(cooldowns) as SoundId[];

const stageCues = {
  wall_gasp: "wall_gasp",
  shutter_flash: "shutter_flash",
  camera_bump: "camera_bump",
  bird_flutter: "bird_flutter",
  drone_whir: "drone_whir",
  bottle_drop: "bottle_drop",
  panic_slide: "panic_slide",
  wind_whoosh: "wind_whoosh",
  firework_pop: "firework_pop",
  turf_slide: "turf_slide",
  cheer_swell: "cheer_swell",
  cat_chirp: "cat_chirp",
} as const satisfies Record<StageCueId, SoundId>;

describe("stage cues", () => {
  it("maps all stage cues to their individual recipes", () => {
    expect(STAGE_CUE_SOUND).toEqual(stageCues);
  });

  it.each(Object.entries(stageCues) as [StageCueId, SoundId][])(
    "routes %s through match events and schedules its sources in both themes",
    async (cueId, soundId) => {
      for (const theme of ["matchday", "christmas"] as const) {
        const { ctx, engine } = await runningEngine();
        const play = vi.spyOn(engine, "play");
        playMatchSoundEvent({ type: "stage_cue", cueId }, { engine, theme, tier: "half_field" });
        expect(play).toHaveBeenCalledExactlyOnceWith(soundId, { theme, tier: "half_field" });
        expect(play.mock.results[0]?.value).toBe(true);
        expect(ctx.sources.length).toBeGreaterThan(1);
      }
    },
  );

  it.each(Object.keys(stageCues) as StageCueId[])(
    "drops %s when all 14 voices have priority 3 or higher",
    async (cueId) => {
      const { ctx, engine } = await runningEngine();
      const occupied: SoundId[] = [
        "kick_tap", "kick_power", "kick_cannon", "net_swish", "goal_fanfare",
        "whistle_kickoff", "countdown_final", "miss_woodwork", "miss_save", "whistle_fulltime",
        "ui_lockin", "countdown_tick", "countdown_urgent", "christmas_chime",
      ];
      for (const id of occupied) {
        expect(engine.play(id, { theme: id === "christmas_chime" ? "christmas" : "matchday" })).toBe(true);
      }
      const sources = ctx.sources;
      const stopCounts = sources.map((source) => source.stop.mock.calls.length);
      expect(playStageCueSound(engine, cueId)).toBe(false);
      expect(ctx.sources).toEqual(sources);
      expect(sources.map((source) => source.stop.mock.calls.length)).toEqual(stopCounts);
    },
  );

  it("plays the camera bump with a 90 Hz thump and a 1.8 kHz clack", async () => {
    const { ctx, engine } = await runningEngine();
    expect(playStageCueSound(engine, "camera_bump")).toBe(true);
    expect(ctx.oscillators[0]?.frequency.setValueAtTime).toHaveBeenCalledWith(90, 0.005);
    expect(ctx.oscillators[0]?.stop).toHaveBeenCalledWith(expect.closeTo(0.065));
    expect(ctx.filters).toEqual([expect.objectContaining({
      type: "bandpass",
      frequency: expect.objectContaining({ value: 1800 }),
    })]);
    expect(ctx.noiseSources.at(-1)?.stop).toHaveBeenCalledWith(expect.closeTo(0.025));
  });

  it("uses the active theme for a mug drop and an explicit override for a bottle drop", async () => {
    const { ctx, engine, setWallTime } = await runningEngine();
    engine.setTheme("christmas");
    expect(playStageCueSound(engine, "bottle_drop")).toBe(true);
    expect(ctx.oscillators.slice(0, 2).map(({ frequency }) => frequency.setValueAtTime.mock.calls[0]?.[0]))
      .toEqual([1900, 2700]);
    ctx.currentTime = 1;
    setWallTime(1000);
    expect(playStageCueSound(engine, "bottle_drop", { theme: "matchday" })).toBe(true);
    expect(ctx.oscillators.at(-1)?.type).toBe("triangle");
    expect(ctx.oscillators.at(-1)?.start).toHaveBeenCalledWith(expect.closeTo(1.455));
  });

  it("caps pending fireworks at three voices", async () => {
    const { ctx, engine, setWallTime } = await runningEngine();
    for (const ms of [0, 150, 300]) {
      setWallTime(ms);
      expect(engine.play("firework_pop")).toBe(true);
    }
    setWallTime(450);
    expect(engine.play("firework_pop")).toBe(false);
    ctx.currentTime = 0.31;
    expect(engine.play("firework_pop")).toBe(true);
  });
});

describe("synthesis", () => {
  it.each(directCues)("schedules %s with a 5 ms lead and positive ramp targets", async (id) => {
    const { engine, ctx } = await runningEngine();
    const before = ctx.noiseSources.length;
    expect(engine.play(id, { theme: id === "christmas_chime" ? "christmas" : "matchday" })).toBe(true);
    const sources = [...ctx.oscillators, ...ctx.noiseSources.slice(before)];
    expect(Math.min(...sources.flatMap(({ start }) => start.mock.calls.map(([at]) => at)))).toBeCloseTo(0.005);
    const params = [...ctx.gains.map(({ gain }) => gain), ...ctx.filters.map(({ frequency }) => frequency)];
    const targets = params.flatMap((param) => param.exponentialRampToValueAtTime.mock.calls.map(([value]) => value));
    expect(targets).toContain(0.001);
    expect(targets.every((value) => value > 0)).toBe(true);
  });

  it.each(directCues)("enforces the %s cooldown on the injected clock", async (id) => {
    const { engine, ctx, setWallTime } = await runningEngine();
    const theme = id === "christmas_chime" ? "christmas" : "matchday";
    expect(engine.play(id, { theme })).toBe(true);
    // Advance audio time past the first cue so the per-sound instance cap cannot affect this check.
    ctx.currentTime = 4;
    setWallTime(cooldowns[id] - 1);
    expect(engine.play(id, { theme })).toBe(false);
    setWallTime(cooldowns[id]);
    expect(engine.play(id, { theme })).toBe(true);
  });

  it("routes the ball touch to a short, quiet, low-priority cue below every kick", async () => {
    const { engine, ctx } = await runningEngine();
    playMatchSoundEvent({ type: "ball_touch" }, { engine });
    expect(ctx.oscillators[0]?.type).toBe("sine");
    expect(ctx.oscillators[0]?.frequency.setValueAtTime).toHaveBeenCalledWith(210, 0.005);
    const stops = ctx.oscillators.flatMap(({ stop }) => stop.mock.calls.map(([at]) => at as number));
    expect(Math.max(...stops)).toBeLessThan(0.1);
  });

  it.each([[3, 1200], [2, 1320], [1, 1480]] as const)(
    "uses the specified countdown pitches with %i seconds left", async (secondsLeft, pitch) => {
      const { engine, ctx } = await runningEngine();
      playMatchSoundEvent({ type: "tick", secondsLeft }, { engine });
      expect(ctx.oscillators[0]?.type).toBe("square");
      expect(ctx.oscillators[0]?.frequency.setValueAtTime).toHaveBeenCalledWith(pitch, 0.005);
      expect(ctx.oscillators[1]?.type).toBe("sine");
      expect(ctx.oscillators[1]?.frequency.setValueAtTime).toHaveBeenCalledWith(pitch / 2, 0.005);
    },
  );

  it("sweeps the final deadline sound down to 300 Hz", async () => {
    const { engine, ctx } = await runningEngine();
    playMatchSoundEvent("time_up", { engine });
    expect(ctx.oscillators[0]?.type).toBe("sawtooth");
    expect(ctx.oscillators[0]?.frequency.setValueAtTime).toHaveBeenCalledWith(600, 0.005);
    expect(ctx.oscillators[0]?.frequency.exponentialRampToValueAtTime).toHaveBeenCalledWith(300, 0.185);
  });

  it("plays the deadline sound even within the one-second cue's cooldown", async () => {
    const { engine, ctx, setWallTime } = await runningEngine();
    playMatchSoundEvent({ type: "tick", secondsLeft: 1 }, { engine });
    setWallTime(100);
    playMatchSoundEvent("time_up", { engine });
    expect(ctx.oscillators.map((oscillator) => oscillator.type)).toContain("sawtooth");
  });

  it.each(GOAL_TIERS.map((tier, index) => [tier, [1.2, 1.6, 2, 2.6, 3.5][index]!] as const))(
    "builds the %s fanfare with its crowd duration", async (tier, duration) => {
      const { engine, ctx } = await runningEngine();
      expect(engine.play("goal_fanfare", { tier })).toBe(true);
      expect(ctx.noiseSources[1]?.stop.mock.calls[0]?.[0]).toBeCloseTo(duration + 0.005);
      const firstNotes = { tap_in: 523.25, inside_box: 523.25, outside_box: 523.25, screamer: 587.33, half_field: 392 };
      const frequenciesAtStart = ctx.oscillators.flatMap(({ frequency }) =>
        frequency.setValueAtTime.mock.calls.filter(([, at]) => at === 0.005).map(([hz]) => hz),
      );
      expect(frequenciesAtStart).toContain(firstNotes[tier]);
    },
  );

  it("layers Christmas notes 80 ms after an accepted fanfare only for Christmas", async () => {
    const { engine, ctx, setWallTime } = await runningEngine();
    engine.setTheme("christmas");
    expect(engine.play("goal_fanfare", { theme: "matchday" })).toBe(true);
    expect(ctx.oscillators).toHaveLength(3);
    expect(engine.play("christmas_chime", { theme: "matchday" })).toBe(false);
    setWallTime(2_000);
    ctx.currentTime = 2;
    expect(engine.play("goal_fanfare")).toBe(true);
    expect(ctx.oscillators[6]?.frequency.setValueAtTime).toHaveBeenCalledWith(1318.51, expect.closeTo(2.085));
    expect(ctx.noiseSources.slice(-6).map((source) => source.start.mock.calls[0]?.[0])).toEqual(
      Array.from({ length: 6 }, (_, index) => expect.closeTo(2.085 + index * 0.07)),
    );
  });

  it("uses three full-time blasts with two gaps", async () => {
    const { engine, ctx } = await runningEngine();
    engine.play("whistle_fulltime");
    for (const [index, start, stop] of [[1, 0.005, 0.605], [2, 0.755, 1.005], [3, 1.155, 2.055]] as const) {
      expect(ctx.noiseSources[index]?.start.mock.calls[0]?.[0]).toBeCloseTo(start);
      expect(ctx.noiseSources[index]?.stop.mock.calls[0]?.[0]).toBeCloseTo(stop);
    }
  });
});

describe("match cue routing", () => {
  const routes: [Parameters<typeof playMatchSoundEvent>[0], [SoundId, object?][]][] = [
    [{ type: "answer_selected" }, [["ui_select"]]],
    [{ type: "prompt_preview" }, [["preview_whoosh"]]],
    ["lock_in", [["ui_lockin"]]],
    ["kickoff_whistle", [["whistle_kickoff"]]],
    [{ type: "tick", secondsLeft: 5 }, [["countdown_tick"]]],
    [{ type: "tick", secondsLeft: 4 }, [["countdown_tick"]]],
    [{ type: "tick", secondsLeft: 3 }, [["countdown_urgent", { secondsLeft: 3 }]]],
    [{ type: "tick", secondsLeft: 2 }, [["countdown_urgent", { secondsLeft: 2 }]]],
    [{ type: "tick", secondsLeft: 1 }, [["countdown_urgent", { secondsLeft: 1 }]]],
    ["time_up", [["countdown_final"]]],
    [{ type: "kick_contact", outcome: "tap_in" }, [["kick_tap"]]],
    [{ type: "kick_contact", outcome: "inside_box" }, [["kick_tap"]]],
    [{ type: "kick_contact", outcome: "outside_box" }, [["kick_power"]]],
    [{ type: "kick_contact", outcome: "screamer" }, [["kick_power"]]],
    [{ type: "kick_contact", outcome: "half_field" }, [["kick_cannon"]]],
    [{ type: "kick_contact", outcome: "miss" }, [["kick_power"]]],
    [{ type: "miss", animationId: "miss_hit_the_woodwork" }, [["miss_woodwork"], ["miss_groan", { delayMs: 120 }]]],
    [{ type: "miss", animationId: "miss_fingertip_save" }, [["miss_save"], ["miss_groan", { delayMs: 120 }]]],
    [{ type: "miss", animationId: "miss_skied_over_the_bar" }, [["miss_groan"]]],
    [{ type: "miss", animationId: null }, [["miss_groan"]]],
    ["full_time_whistle", [["whistle_fulltime"]]],
    ["tick", [["countdown_tick"]]],
    ["miss", [["miss_groan"]]],
  ];

  it.each(routes)("routes %j to its cue sequence", (event, expected) => {
    const engine = createSoundEngine();
    const play = vi.spyOn(engine, "play");
    playMatchSoundEvent(event, { engine });
    expect(play.mock.calls).toEqual(expected);
  });

  it.each(GOAL_TIERS)("routes both current and proposed %s goal events", (tier) => {
    const engine = createSoundEngine();
    const play = vi.spyOn(engine, "play");
    playMatchSoundEvent(`goal_${tier}`, { engine });
    playMatchSoundEvent({ type: "goal", tier }, { engine, theme: "christmas" });
    expect(play.mock.calls).toEqual([
      ["net_swish"], ["goal_fanfare", { tier }],
      ["net_swish"], ["goal_fanfare", { tier, theme: "christmas" }],
    ]);
  });

  it("schedules the groan on the audio clock after woodwork", async () => {
    const { engine, ctx } = await runningEngine();
    playMatchSoundEvent("miss", { engine, animationId: "miss_hit_the_woodwork" });
    expect(ctx.noiseSources[1]?.start).toHaveBeenCalledWith(0.005);
    expect(ctx.noiseSources[2]?.start).toHaveBeenCalledWith(0.125);
  });

  it("plays only the delegated tap for eligible buttons and lock-in once for its own button", () => {
    const engine: SoundEngine = createSoundEngine();
    const play = vi.spyOn(engine, "play");
    const root = document.createElement("div");
    root.innerHTML = `
      <button class="btn"><span>Ordinary</span></button>
      <button class="btn" data-sfx="none">Lock in</button>
      <button class="btn" data-sfx="none">Sound</button>
    `;
    const cleanup = attachUiTapListener(root, engine);
    root.querySelector("span")?.click();
    const lockIn = root.querySelectorAll("button")[1];
    lockIn?.addEventListener("click", () => playMatchSoundEvent("lock_in", { engine }));
    lockIn?.click();
    root.querySelectorAll("button")[2]?.click();
    cleanup();
    root.querySelector("span")?.click();
    expect(play.mock.calls).toEqual([["ui_tap"], ["ui_lockin"]]);
  });
});

describe("tunnel sounds", () => {
  const cuesOf = (cue: TunnelCue) => {
    const play = vi.fn(() => true);
    playTunnelCue({ play } as unknown as SoundEngine, cue);
    return play.mock.calls;
  };

  it("keeps the reveal melody for the moment the player is visible", () => {
    expect(cuesOf({ type: "rarity", rarity: "UR" })).toEqual([["board_click"]]);
    expect(cuesOf({ type: "out", rarity: "UR" })).toEqual([["rarity_note", { rarity: "UR" }]]);
  });

  it("cheers at the best moment of the celebration, louder for a rarer skin", () => {
    expect(cuesOf({ type: "stage", cueId: "cheer_swell", rarity: "C" })).toEqual([["cheer_swell", { tier: "tap_in" }]]);
    expect(cuesOf({ type: "stage", cueId: "cheer_swell", rarity: "UR" })).toEqual([["cheer_swell", { tier: "half_field" }]]);
  });
});

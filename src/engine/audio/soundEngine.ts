import type { MatchSoundEvent } from "@/components/match/useMatchFlow";
import type { GoalAnimationId, GoalOutcome, GoalTier, ThemeId } from "@/contracts/game";

const BUS_LEVELS = { ui: 0.55, sfx: 0.85, crowd: 0.6, music: 0.7 };
const MASTER_LEVEL = 0.7;
const MUTED_LEVEL = 0.0001;
const ENVELOPE_FLOOR = 0.001;
const VOICE_CAP = 14;
const SCHEDULE_LEAD = 0.005;
const VOICE_RELEASE = 0.02;

type Bus = keyof typeof BUS_LEVELS;
type NoiseColor = "white" | "pink";

interface SoundSettings {
  readonly bus: Bus;
  readonly priority: number;
  readonly cooldownMs: number;
  readonly maxInstances: number;
}

const SOUND_SETTINGS = {
  ui_tap:          { bus: "ui",    priority: 1, cooldownMs: 40,   maxInstances: 2 },
  ui_lockin:       { bus: "ui",    priority: 3, cooldownMs: 150,  maxInstances: 1 },
  ui_select:       { bus: "ui",    priority: 2, cooldownMs: 60,   maxInstances: 1 },
  preview_whoosh:  { bus: "sfx",   priority: 2, cooldownMs: 500,  maxInstances: 1 },
  whistle_kickoff: { bus: "sfx",   priority: 4, cooldownMs: 800,  maxInstances: 1 },
  countdown_tick:  { bus: "sfx",   priority: 3, cooldownMs: 700,  maxInstances: 1 },
  countdown_urgent:{ bus: "sfx",   priority: 3, cooldownMs: 700,  maxInstances: 1 },
  ball_touch:      { bus: "sfx",   priority: 1, cooldownMs: 150,  maxInstances: 1 },
  kick_tap:        { bus: "sfx",   priority: 4, cooldownMs: 120,  maxInstances: 1 },
  kick_power:      { bus: "sfx",   priority: 4, cooldownMs: 120,  maxInstances: 1 },
  kick_cannon:     { bus: "sfx",   priority: 5, cooldownMs: 120,  maxInstances: 1 },
  net_swish:       { bus: "sfx",   priority: 4, cooldownMs: 200,  maxInstances: 1 },
  miss_woodwork:    { bus: "sfx",   priority: 4, cooldownMs: 300,  maxInstances: 1 },
  miss_save:       { bus: "sfx",   priority: 4, cooldownMs: 300,  maxInstances: 1 },
  miss_groan:      { bus: "crowd", priority: 2, cooldownMs: 1000, maxInstances: 1 },
  goal_fanfare:     { bus: "music", priority: 5, cooldownMs: 400,  maxInstances: 1 },
  christmas_chime: { bus: "music", priority: 3, cooldownMs: 400,  maxInstances: 1 },
  whistle_fulltime:{ bus: "sfx",   priority: 5, cooldownMs: 3000, maxInstances: 1 },
} as const satisfies Record<string, SoundSettings>;

export type SoundId = keyof typeof SOUND_SETTINGS;
type CountdownSecond = 1 | 2 | 3 | 4 | 5;

export interface SoundPlayOptions {
  readonly tier?: GoalTier;
  readonly theme?: ThemeId;
  readonly secondsLeft?: 1 | 2 | 3;
  readonly variant?: "final";
  readonly delayMs?: number;
}

export type AudioContextFactory = (options: AudioContextOptions) => AudioContext | null;

export interface SoundEngineOptions {
  readonly audioContextFactory?: AudioContextFactory;
  readonly nowMs?: () => number;
  readonly rng?: () => number;
}

export interface SoundEngine {
  unlock(): Promise<boolean>;
  attachAudioUnlockListeners(): () => void;
  setMuted(muted: boolean): void;
  isMuted(): boolean;
  setTheme(theme: ThemeId): void;
  play(id: SoundId, options?: SoundPlayOptions): boolean;
}

interface Mix {
  readonly master: GainNode;
  readonly buses: Record<Bus, GainNode>;
  readonly noise: Record<NoiseColor, AudioBuffer>;
  readonly cannonCurve: Float32Array<ArrayBuffer>;
}

function createBrowserAudioContext(options: AudioContextOptions): AudioContext | null {
  if (typeof window === "undefined") return null;
  const browser = window as Window & {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  const AudioCtor = browser.AudioContext ?? browser.webkitAudioContext;
  return AudioCtor ? new AudioCtor(options) : null;
}

function debugAudioFailure(error: unknown) {
  if (process.env.NODE_ENV === "development") {
    console.debug("Football Krillion audio", error);
  }
}

function playSilentFrame(ctx: AudioContext) {
  const source = ctx.createBufferSource();
  source.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
  source.connect(ctx.destination);
  source.onended = () => source.disconnect();
  source.start(ctx.currentTime);
}

function createNoiseBuffers(ctx: AudioContext): Mix["noise"] {
  const length = Math.ceil(ctx.sampleRate * 4);
  const white = ctx.createBuffer(1, length, ctx.sampleRate);
  const pink = ctx.createBuffer(1, length, ctx.sampleRate);
  const whiteSamples = white.getChannelData(0);
  const pinkSamples = pink.getChannelData(0);
  let seed = 0x62dc3d15;
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  for (let sample = 0; sample < length; sample += 1) {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    const value = (seed >>> 0) / 0x80000000 - 1;
    whiteSamples[sample] = value;

    // Paul Kellet's pink-noise filter, applied once when the context unlocks.
    b0 = 0.99886 * b0 + value * 0.0555179;
    b1 = 0.99332 * b1 + value * 0.0750759;
    b2 = 0.969 * b2 + value * 0.153852;
    b3 = 0.8665 * b3 + value * 0.3104856;
    b4 = 0.55 * b4 + value * 0.5329522;
    b5 = -0.7616 * b5 - value * 0.016898;
    pinkSamples[sample] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + value * 0.5362) * 0.11;
    b6 = value * 0.115926;
  }
  return { white, pink };
}

function createMix(ctx: AudioContext, muted: boolean): Mix {
  const noise = createNoiseBuffers(ctx);
  const cannonCurve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh(8 * (i / 512 - 1)));
  const master = ctx.createGain();
  master.gain.value = muted ? MUTED_LEVEL : MASTER_LEVEL;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -14;
  limiter.knee.value = 6;
  limiter.ratio.value = 8;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.15;

  const buses = { ui: ctx.createGain(), sfx: ctx.createGain(), crowd: ctx.createGain(), music: ctx.createGain() };
  for (const bus of Object.keys(buses) as Bus[]) {
    buses[bus].gain.value = BUS_LEVELS[bus];
    buses[bus].connect(master);
  }
  master.connect(limiter);
  limiter.connect(ctx.destination);
  return { master, buses, noise, cannonCurve };
}

function holdAutomation(param: AudioParam, at: number) {
  if (typeof param.cancelAndHoldAtTime === "function") {
    param.cancelAndHoldAtTime(at);
  } else {
    const value = param.value;
    param.cancelScheduledValues(at);
    param.setValueAtTime(value, at);
  }
}

function envelope(
  param: AudioParam, at: number, duration: number, peak: number, attack = 0.003, release = duration - attack
) {
  param.setValueAtTime(ENVELOPE_FLOOR, at);
  param.exponentialRampToValueAtTime(peak, at + attack);
  if (duration - release > attack) {
    param.setValueAtTime(peak, at + duration - release);
  }
  param.exponentialRampToValueAtTime(ENVELOPE_FLOOR, at + duration);
}

function sweep(param: AudioParam, at: number, from: number, to: number, duration: number) {
  param.setValueAtTime(from, at);
  param.exponentialRampToValueAtTime(to, at + duration);
}

interface ScheduledSource {
  readonly node: AudioScheduledSourceNode;
  readonly start: number;
  readonly end: number;
}

class Voice {
  readonly priority: number;
  endAt = 0;
  private readonly nodes: AudioNode[] = [];
  private readonly sources = new Set<ScheduledSource>();
  private readonly outputs = new Map<Bus, GainNode>();

  constructor(
    private readonly ctx: AudioContext,
    private readonly mix: Mix,
    readonly id: SoundId,
    readonly startedAt: number,
    private readonly onEnded: () => void,
  ) {
    this.priority = SOUND_SETTINGS[id].priority;
  }

  output(bus: Bus = SOUND_SETTINGS[this.id].bus): GainNode {
    const existing = this.outputs.get(bus);
    if (existing) return existing;
    const gain = this.gain(this.mix.buses[bus]);
    this.outputs.set(bus, gain);
    return gain;
  }

  private connect<T extends AudioNode>(node: T, dest: AudioNode): T {
    this.nodes.push(node);
    node.connect(dest);
    return node;
  }

  gain(dest: AudioNode, value = 1): GainNode {
    const node = this.connect(this.ctx.createGain(), dest);
    node.gain.value = value;
    return node;
  }

  modulation(depth: number, ...targets: AudioParam[]): GainNode {
    const node = this.ctx.createGain();
    this.nodes.push(node);
    node.gain.value = depth;
    for (const target of targets) node.connect(target);
    return node;
  }

  filter(dest: AudioNode, type: BiquadFilterType, frequency: number, q?: number): BiquadFilterNode {
    const node = this.connect(this.ctx.createBiquadFilter(), dest);
    node.type = type;
    node.frequency.value = frequency;
    if (q !== undefined) node.Q.value = q;
    return node;
  }

  shapeCannon(dest: AudioNode): WaveShaperNode {
    const node = this.connect(this.ctx.createWaveShaper(), dest);
    node.curve = this.mix.cannonCurve;
    node.oversample = "2x";
    return node;
  }

  oscillator(dest: AudioNode, at: number, duration: number, type: OscillatorType, hz: number): OscillatorNode {
    const node = this.connect(this.ctx.createOscillator(), dest);
    node.type = type;
    node.frequency.setValueAtTime(hz, at);
    this.schedule(node, at, duration);
    return node;
  }

  tone(
    dest: AudioNode, at: number, duration: number, type: OscillatorType, hz: number, peak: number,
    attack?: number, release?: number,
  ): OscillatorNode {
    const gain = this.gain(dest, ENVELOPE_FLOOR);
    envelope(gain.gain, at, duration, peak, attack, release);
    return this.oscillator(gain, at, duration, type, hz);
  }

  noise(dest: AudioNode, color: NoiseColor, at: number, duration: number) {
    const node = this.connect(this.ctx.createBufferSource(), dest);
    node.buffer = this.mix.noise[color];
    this.schedule(node, at, duration);
  }

  noiseBurst(dest: AudioNode, at: number, duration: number, peak: number, attack = 0.001) {
    const gain = this.gain(dest, ENVELOPE_FLOOR);
    envelope(gain.gain, at, duration, peak, attack);
    this.noise(gain, "white", at, duration);
  }

  private schedule(node: AudioScheduledSourceNode, at: number, duration: number) {
    const end = at + duration;
    const source = { node, start: at, end };
    node.start(at);
    this.sources.add(source);
    this.endAt = Math.max(this.endAt, end);
    node.onended = () => {
      this.sources.delete(source);
      if (this.sources.size === 0) this.disconnect();
    };
    node.stop(end);
  }

  stop(now: number, at: number) {
    for (const { gain } of this.outputs.values()) {
      gain.setValueAtTime(1, Math.max(now, at - VOICE_RELEASE));
      gain.exponentialRampToValueAtTime(ENVELOPE_FLOOR, at);
    }
    for (const { node, start, end } of this.sources) {
      if (end > now) node.stop(start > now ? now : Math.min(end, at));
    }
  }

  discard(now: number) {
    for (const { node } of this.sources) node.stop(now);
    this.disconnect();
  }

  private disconnect() {
    for (const node of this.nodes) node.disconnect();
    this.nodes.length = 0;
    this.onEnded();
  }
}

function uiClick(voice: Voice, at: number, lockIn: boolean) {
  const dest = voice.output();
  const duration = lockIn ? 0.07 : 0.04;
  const peak = lockIn ? 0.22 : 0.18;
  const from = lockIn ? 900 : 1800;
  const to = lockIn ? 500 : 1200;
  const noiseBand = voice.filter(dest, "bandpass", lockIn ? 1800 : 3200, 1.2);
  voice.noiseBurst(noiseBand, at, 0.012, peak * 0.35);
  const tone = voice.tone(dest, at, duration, "sine", from, peak * 0.65, 0.001);
  sweep(tone.frequency, at, from, to, 0.02);
}

function uiSelect(voice: Voice, at: number) {
  const filter = voice.filter(voice.output(), "lowpass", 4000);
  voice.tone(filter, at, 0.045, "triangle", 880, 0.14);
  voice.tone(filter, at + 0.08, 0.045, "triangle", 1320, 0.14);
}

function previewWhoosh(voice: Voice, at: number) {
  const gain = voice.gain(voice.output(), ENVELOPE_FLOOR);
  const band = voice.filter(gain, "bandpass", 400, 0.9);
  sweep(band.frequency, at, 400, 2400, 0.35);
  envelope(gain.gain, at, 0.45, 0.22, 0.18);
  voice.noise(band, "pink", at, 0.45);
}

function whistle(voice: Voice, at: number, duration: number) {
  const gain = voice.gain(voice.output(), ENVELOPE_FLOOR);
  envelope(gain.gain, at, duration, 0.20, 0.015, 0.06);
  const lowpass = voice.filter(gain, "lowpass", 6500);
  const trill = voice.gain(lowpass, 1 / 1.6);
  const modulation = voice.modulation(0.6 / 1.6, trill.gain);
  for (const offset of [0, 40]) {
    const carrier = voice.oscillator(voice.gain(trill, 0.425), at, duration, "sine", 2950 + offset);
    sweep(carrier.frequency, at, 2950 + offset, 3000 + offset, 0.04);
  }
  voice.oscillator(modulation, at, duration, "sine", 28);
  const breath = voice.filter(voice.gain(lowpass, 0.15), "highpass", 4000);
  voice.noise(breath, "white", at, duration);
}

function countdownTick(voice: Voice, at: number) {
  const filter = voice.filter(voice.output(), "lowpass", 2500);
  voice.tone(filter, at, 0.03, "square", 1000, 0.12, 0.001);
}

function countdownUrgent(voice: Voice, at: number, options: SoundPlayOptions) {
  const dest = voice.output();
  if (options.variant === "final") {
    const lowpass = voice.filter(dest, "lowpass", 1800);
    const tone = voice.tone(lowpass, at, 0.18, "sawtooth", 600, 0.16, 0.001);
    sweep(tone.frequency, at, 600, 300, 0.18);
    return;
  }

  const pitches = { 3: 1200, 2: 1320, 1: 1480 };
  const pitch = pitches[options.secondsLeft ?? 3];
  const gain = voice.gain(dest, ENVELOPE_FLOOR);
  envelope(gain.gain, at, 0.06, 0.16, 0.001);
  voice.oscillator(voice.gain(gain, 2 / 3), at, 0.06, "square", pitch);
  voice.oscillator(voice.gain(gain, 1 / 3), at, 0.06, "sine", pitch / 2);
}

function ballTouch(voice: Voice, at: number) {
  // A soft leather nudge: short low thump plus a muffled scuff, well under the kick level.
  const dest = voice.gain(voice.output(), 0.14 / (1 + 0.15));
  const body = voice.tone(dest, at, 0.045, "sine", 210, 1, 0.001);
  sweep(body.frequency, at, 210, 130, 0.04);
  voice.noiseBurst(voice.filter(dest, "lowpass", 1200), at, 0.006, 0.15);
}

function kickTap(voice: Voice, at: number) {
  // Trim the combined layers to the cue peak while preserving their balance.
  const dest = voice.gain(voice.output(), 0.35 / (1 + 0.2));
  const body = voice.tone(dest, at, 0.07, "sine", 120, 1, 0.001);
  sweep(body.frequency, at, 120, 60, 0.06);
  voice.noiseBurst(voice.filter(dest, "highpass", 2500), at, 0.008, 0.2);
}

function kickPower(voice: Voice, at: number) {
  const dest = voice.gain(voice.output(), 0.5 / (1 + 0.2 + 0.25));
  const body = voice.tone(dest, at, 0.13, "sine", 160, 1, 0.001);
  sweep(body.frequency, at, 160, 45, 0.12);
  voice.tone(dest, at, 0.04, "triangle", 90, 0.2, 0.001);
  voice.noiseBurst(voice.filter(dest, "bandpass", 1800), at, 0.012, 0.25);
}

function kickCannon(voice: Voice, at: number) {
  const dest = voice.gain(voice.output(), 0.6 / (1 + 0.3 + 0.3));
  const gain = voice.gain(dest, ENVELOPE_FLOOR);
  envelope(gain.gain, at, 0.19, 1, 0.001);
  const body = voice.oscillator(voice.shapeCannon(gain), at, 0.19, "sine", 180);
  sweep(body.frequency, at, 180, 38, 0.18);
  voice.noiseBurst(voice.filter(dest, "lowpass", 400), at, 0.15, 0.3);
  voice.noiseBurst(voice.filter(dest, "bandpass", 2200), at, 0.015, 0.3);
}

function netSwish(voice: Voice, at: number) {
  const gain = voice.gain(voice.output(), ENVELOPE_FLOOR);
  const highpass = voice.filter(gain, "highpass", 2000);
  const band = voice.filter(highpass, "bandpass", 6000, 0.7);
  sweep(band.frequency, at, 6000, 3500, 0.28);
  envelope(gain.gain, at, 0.28, 0.25, 0.01);
  voice.noise(band, "white", at, 0.28);
}

function missWoodwork(voice: Voice, at: number) {
  const dest = voice.output();
  const carrier = voice.tone(dest, at, 0.6, "sine", 1180, 0.13, 0.001);
  const modulator = voice.modulation(600, carrier.frequency);
  modulator.gain.setValueAtTime(600, at);
  modulator.gain.exponentialRampToValueAtTime(ENVELOPE_FLOOR, at + 0.25);
  voice.oscillator(modulator, at, 0.25, "sine", 1180 * 1.41);
  voice.tone(dest, at, 0.35, "sine", 2950, 0.04, 0.001);
  voice.tone(dest, at, 0.2, "sine", 4210, 0.03, 0.001);
  voice.noiseBurst(voice.filter(dest, "highpass", 3000), at, 0.006, 0.02);
}

function missSave(voice: Voice, at: number) {
  const dest = voice.gain(voice.output(), 0.35 / (0.35 + 0.25 + 0.15));
  const body = voice.tone(dest, at, 0.08, "sine", 220, 0.35, 0.001);
  sweep(body.frequency, at, 220, 110, 0.07);
  voice.noiseBurst(voice.filter(dest, "lowpass", 900), at, 0.06, 0.25);
  voice.noiseBurst(voice.filter(dest, "highpass", 1500), at, 0.01, 0.15);
}

function missGroan(voice: Voice, at: number) {
  const gain = voice.gain(voice.output(), ENVELOPE_FLOOR);
  const resonance = voice.filter(gain, "peaking", 500);
  resonance.gain.value = 6;
  const lowpass = voice.filter(resonance, "lowpass", 700);
  sweep(lowpass.frequency, at, 700, 350, 1.2);
  envelope(gain.gain, at, 1.4, 0.18, 0.25, 1.1);
  voice.noise(lowpass, "pink", at, 1.4);
}

const C_MAJOR = [523.25, 659.25, 783.99] as const;
const D_MAJOR = [587.33, 739.99, 880] as const;
const CROWD = {
  tap_in: { duration: 1.2, peak: 0.12 },
  inside_box: { duration: 1.6, peak: 0.16 },
  outside_box: { duration: 2, peak: 0.20 },
  screamer: { duration: 2.6, peak: 0.26 },
  half_field: { duration: 3.5, peak: 0.32 },
} as const satisfies Record<GoalTier, { duration: number; peak: number }>;

function goalCrowd(voice: Voice, at: number, tier: GoalTier) {
  const { duration, peak } = CROWD[tier];
  const gain = voice.gain(voice.output("crowd"), ENVELOPE_FLOOR);
  envelope(gain.gain, at, duration, peak, 0.3);

  if (tier === "half_field") {
    const swell = voice.gain(gain, 1 / 1.2);
    voice.oscillator(voice.modulation(0.2 / 1.2, swell.gain), at, duration, "sine", 0.7);
    const rumble = voice.filter(voice.gain(swell, 0.5), "lowpass", 400);
    const roar = voice.filter(voice.gain(swell, 0.5), "bandpass", 1500, 0.5);
    voice.noise(rumble, "pink", at, duration);
    voice.noise(roar, "pink", at, duration);
    return;
  }

  voice.noise(voice.filter(gain, "bandpass", 1000, 0.5), "pink", at, duration);
  if (tier === "screamer") {
    const roar = voice.gain(voice.output("crowd"), ENVELOPE_FLOOR);
    envelope(roar.gain, at, duration, 0.08, 0.3);
    voice.noise(voice.filter(roar, "bandpass", 2500, 0.5), "pink", at, duration);
  }
}

function arpeggio(
  voice: Voice, dest: AudioNode, at: number, notes: readonly number[], step: number,
  type: OscillatorType = "square", peak = 0.08,
) {
  notes.forEach((note, index) => voice.tone(dest, at + index * step, step, type, note, peak));
}

function halfFieldFanfare(voice: Voice, dest: AudioNode, at: number) {
  const brass = voice.filter(dest, "lowpass", 2600);
  arpeggio(voice, brass, at, [392, 523.25, 659.25], 0.09, "sawtooth");
  const chordAt = at + 0.27;
  const vibratoAt = chordAt + 0.3;
  const detunes: AudioParam[] = [];
  for (const pitch of C_MAJOR) {
    for (const cents of [-7, 7]) {
      const note = voice.tone(brass, chordAt, 0.9, "sawtooth", pitch, 0.06, 0.02, 0.15);
      note.detune.value = cents;
      detunes.push(note.detune);
    }
  }
  const vibrato = voice.modulation(9, ...detunes);
  voice.oscillator(vibrato, vibratoAt, 0.6, "sine", 5.5);
  arpeggio(voice, dest, chordAt, Array.from({ length: 4 }, () => [1046.5, 1318.51, 1567.98, 2093]).flat(), 0.045, "square", 0.06);
}

function goalFanfare(voice: Voice, at: number, tier: GoalTier) {
  const dest = voice.output();
  goalCrowd(voice, at, tier);
  switch (tier) {
    case "tap_in":
      for (const note of C_MAJOR) voice.tone(dest, at, 0.18, "square", note, 0.08);
      break;
    case "inside_box":
      arpeggio(voice, dest, at, C_MAJOR, 0.07);
      for (const note of C_MAJOR) voice.tone(dest, at + 0.21, 0.25, "square", note, 0.08);
      break;
    case "outside_box":
      arpeggio(voice, dest, at, [...C_MAJOR, 1046.5], 0.065);
      for (const note of C_MAJOR) voice.tone(dest, at + 0.26, 0.3, "square", note, 0.08);
      voice.tone(dest, at + 0.26, 0.3, "triangle", 130.81, 0.1);
      break;
    case "screamer": {
      const firstOctave = [...D_MAJOR, 1174.66];
      arpeggio(voice, dest, at, [...firstOctave, ...firstOctave.map((hz) => hz * 2)], 0.055);
      const chordAt = at + 0.44;
      const brass = voice.filter(dest, "lowpass", 800);
      sweep(brass.frequency, chordAt, 800, 2600, 0.5);
      for (const note of D_MAJOR) voice.tone(brass, chordAt, 0.5, "sawtooth", note, 0.1, 0.01, 0.1);
      break;
    }
    case "half_field":
      halfFieldFanfare(voice, dest, at);
      break;
  }
}

function christmasChime(voice: Voice, at: number, rng: () => number) {
  const dest = voice.output();
  [1318.51, 1567.98, 1975.53, 2637.02].forEach((pitch, index) => {
    for (const [ratio, level] of [[1, 1], [2.76, 0.35], [5.4, 0.12]] as const) {
      voice.tone(dest, at + index * 0.06, 0.7, "sine", pitch * ratio, 0.07 * level / 1.47, 0.002);
    }
  });

  const highpass = voice.filter(dest, "highpass", 6000);
  const band = voice.filter(highpass, "bandpass", 8000, 4);
  for (let index = 0; index < 6; index += 1) {
    const jitter = (rng() * 2 - 1) * 0.01;
    voice.noiseBurst(band, at + Math.max(0, index * 0.07 + jitter), 0.03, 0.025);
  }
}

type Recipe = (voice: Voice, at: number, options: SoundPlayOptions, rng: () => number) => void;

const RECIPES: Record<SoundId, Recipe> = {
  ui_tap: (voice, at) => uiClick(voice, at, false),
  ui_lockin: (voice, at) => uiClick(voice, at, true),
  ui_select: uiSelect,
  preview_whoosh: previewWhoosh,
  whistle_kickoff: (voice, at) => whistle(voice, at, 0.455),
  countdown_tick: countdownTick,
  countdown_urgent: countdownUrgent,
  ball_touch: ballTouch,
  kick_tap: kickTap,
  kick_power: kickPower,
  kick_cannon: kickCannon,
  net_swish: netSwish,
  miss_woodwork: missWoodwork,
  miss_save: missSave,
  miss_groan: missGroan,
  goal_fanfare: (voice, at, { tier = "tap_in" }) => goalFanfare(voice, at, tier),
  christmas_chime: (voice, at, _options, rng) => christmasChime(voice, at, rng),
  whistle_fulltime: (voice, at) => {
    whistle(voice, at, 0.6);
    whistle(voice, at + 0.75, 0.25);
    whistle(voice, at + 1.15, 0.9);
  },
};

const UNLOCK_GESTURES = ["pointerdown", "touchstart", "touchend", "keydown"] as const;

export function createSoundEngine({
  audioContextFactory = createBrowserAudioContext,
  nowMs = () => performance.now(),
  rng = Math.random,
}: SoundEngineOptions = {}): SoundEngine {
  let ctx: AudioContext | null = null;
  let mix: Mix | null = null;
  let muted = true;
  let theme: ThemeId = "matchday";

  const voices = new Set<Voice>();
  const lastPlayed = new Map<SoundId, number>();
  const unlockListeners = new Set<() => void>();
  const refreshUnlockListeners = () => {
    for (const refresh of unlockListeners) refresh();
  };

  async function unlock(): Promise<boolean> {
    try {
      if (ctx?.state === "closed") {
        ctx.removeEventListener("statechange", refreshUnlockListeners);
        ctx = null;
        mix = null;
        voices.clear();
        lastPlayed.clear();
      }

      const isNewContext = ctx === null;
      const context = ctx ?? audioContextFactory({ latencyHint: "interactive" });
      if (!context || context.state === "closed") return false;
      ctx = context;

      // Call resume and start the silent frame within the gesture's call stack.
      const resumed = context.state === "running" ? undefined : context.resume().catch(debugAudioFailure);
      if (isNewContext) {
        context.addEventListener("statechange", refreshUnlockListeners);
        playSilentFrame(context);
      }
      mix ??= createMix(context, muted);
      await resumed;
      refreshUnlockListeners();
      return ctx === context && context.state === "running";
    } catch (error) {
      debugAudioFailure(error);
      return false;
    }
  }

  function attachUnlockListeners(): () => void {
    if (typeof window === "undefined") return () => {};
    const target = window;
    const doc = target.document;
    let listening = false;
    const onGesture = () => { void unlock(); };
    const onVisibilityChange = () => {
      if (doc.visibilityState === "visible" && ctx && ctx.state !== "running") {
        refresh();
        if (ctx.state !== "closed") void unlock();
      }
    };

    function removeGestures() {
      if (!listening) return;
      for (const type of UNLOCK_GESTURES) target.removeEventListener(type, onGesture, true);
      listening = false;
    }

    function refresh() {
      if (ctx?.state === "running" && mix) {
        removeGestures();
      } else if (!listening) {
        for (const type of UNLOCK_GESTURES) {
          target.addEventListener(type, onGesture, { capture: true, passive: true });
        }
        listening = true;
      }
    }

    unlockListeners.add(refresh);
    refresh();
    doc.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      unlockListeners.delete(refresh);
      removeGestures();
      doc.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }

  function setMuted(value: boolean) {
    if (muted === value) return;
    muted = value;
    if (!ctx || ctx.state === "closed" || !mix) return;
    const at = ctx.currentTime;
    const gain = mix.master.gain;
    holdAutomation(gain, at);
    if (muted) {
      gain.setTargetAtTime(MUTED_LEVEL, at, 0.01);
      for (const voice of voices) voice.stop(at, at + 0.03);
      voices.clear();
    } else {
      gain.linearRampToValueAtTime(MASTER_LEVEL, at + 0.04);
    }
  }

  function play(id: SoundId, options: SoundPlayOptions = {}): boolean {
    try {
      if (muted || !ctx || ctx.state !== "running" || !mix) return false;
      const context = ctx;
      const graph = mix;
      const currentTheme = options.theme ?? theme;
      if (id === "christmas_chime" && currentTheme !== "christmas") return false;

      const now = context.currentTime;
      const wallTime = nowMs();
      const at = now + SCHEDULE_LEAD + Math.max(0, options.delayMs ?? 0) / 1000;
      for (const voice of voices) {
        if (voice.endAt <= now) voices.delete(voice);
      }

      function scheduleCue(cue: SoundId, startsAt: number): boolean {
        const settings = SOUND_SETTINGS[cue];
        if (wallTime - (lastPlayed.get(cue) ?? -Infinity) < settings.cooldownMs) return false;

        let instances = 0;
        let victim: Voice | undefined;
        for (const voice of voices) {
          if (voice.id === cue) instances += 1;
          if (voice.priority >= settings.priority) continue;
          if (
            !victim ||
            voice.priority < victim.priority ||
            (voice.priority === victim.priority && voice.startedAt < victim.startedAt)
          ) {
            victim = voice;
          }
        }
        if (instances >= settings.maxInstances) return false;
        if (voices.size >= VOICE_CAP && !victim) return false;

        const voice = new Voice(context, graph, cue, startsAt, () => voices.delete(voice));
        try {
          RECIPES[cue](voice, startsAt, options, rng);
          if (voices.size >= VOICE_CAP && victim) {
            victim.stop(now, now + VOICE_RELEASE);
            voices.delete(victim);
          }
        } catch (error) {
          voice.discard(now);
          debugAudioFailure(error);
          return false;
        }
        voices.add(voice);
        lastPlayed.set(cue, wallTime);
        return true;
      }

      const played = scheduleCue(id, at);
      if (played && id === "goal_fanfare" && currentTheme === "christmas") {
        scheduleCue("christmas_chime", at + 0.08);
      }
      return played;
    } catch (error) {
      debugAudioFailure(error);
      return false;
    }
  }

  return {
    unlock,
    attachAudioUnlockListeners: attachUnlockListeners,
    setMuted,
    isMuted: () => muted,
    setTheme: (value) => { theme = value; },
    play,
  };
}

let gameSoundEngine: SoundEngine | undefined;

export function getGameSoundEngine(): SoundEngine {
  return (gameSoundEngine ??= createSoundEngine());
}

export function attachAudioUnlockListeners(engine = getGameSoundEngine()): () => void {
  return engine.attachAudioUnlockListeners();
}

export function attachUiTapListener(root: HTMLElement, engine = getGameSoundEngine()): () => void {
  function onClick(event: MouseEvent) {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest('button.btn, [data-sfx="tap"]');
    if (button && root.contains(button) && !event.target.closest('[data-sfx="none"]')) {
      engine.play("ui_tap");
    }
  }

  root.addEventListener("click", onClick);
  return () => root.removeEventListener("click", onClick);
}

export type SoundMatchEvent =
  | MatchSoundEvent
  | { readonly type: "prompt_preview" | "answer_selected" | "lock_in" | "kickoff_whistle" | "time_up" | "full_time_whistle" }
  | { readonly type: "tick"; readonly secondsLeft: CountdownSecond }
  | { readonly type: "kick_contact"; readonly outcome: GoalOutcome }
  | { readonly type: "ball_touch" }
  | { readonly type: "goal"; readonly tier: GoalTier }
  | { readonly type: "miss"; readonly animationId: GoalAnimationId | null };

export interface MatchSoundContext {
  readonly engine?: SoundEngine;
  readonly theme?: ThemeId;
  readonly secondsLeft?: CountdownSecond;
  readonly animationId?: GoalAnimationId | null;
}

const KICK_CUE: Record<GoalOutcome, SoundId> = {
  tap_in: "kick_tap",
  inside_box: "kick_tap",
  outside_box: "kick_power",
  screamer: "kick_power",
  half_field: "kick_cannon",
  miss: "kick_power",
};

export function playMatchSoundEvent(
  event: SoundMatchEvent,
  { engine = getGameSoundEngine(), theme, secondsLeft, animationId }: MatchSoundContext = {},
): void {
  if (typeof event === "string") {
    // The current hook emits bare strings. Use details from the caller when available.
    if (event === "tick") {
      event = { type: "tick", secondsLeft: secondsLeft ?? 5 };
    } else if (event === "miss") {
      event = { type: "miss", animationId: animationId ?? null };
    } else {
      switch (event) {
        case "goal_tap_in": event = { type: "goal", tier: "tap_in" }; break;
        case "goal_inside_box": event = { type: "goal", tier: "inside_box" }; break;
        case "goal_outside_box": event = { type: "goal", tier: "outside_box" }; break;
        case "goal_screamer": event = { type: "goal", tier: "screamer" }; break;
        case "goal_half_field": event = { type: "goal", tier: "half_field" }; break;
        default: event = { type: event };
      }
    }
  }

  switch (event.type) {
    case "prompt_preview":
      engine.play("preview_whoosh");
      break;
    case "answer_selected":
      engine.play("ui_select");
      break;
    case "lock_in":
      engine.play("ui_lockin");
      break;
    case "kickoff_whistle":
      engine.play("whistle_kickoff");
      break;
    case "tick":
      if (event.secondsLeft === 4 || event.secondsLeft === 5) {
        engine.play("countdown_tick");
      } else {
        engine.play("countdown_urgent", { secondsLeft: event.secondsLeft });
      }
      break;
    case "time_up":
      engine.play("countdown_urgent", { variant: "final" });
      break;
    case "kick_contact":
      engine.play(KICK_CUE[event.outcome]);
      break;
    case "ball_touch":
      engine.play("ball_touch");
      break;
    case "goal":
      engine.play("net_swish");
      engine.play("goal_fanfare", theme ? { tier: event.tier, theme } : { tier: event.tier });
      break;
    case "miss":
      if (event.animationId === "miss_hit_the_woodwork" || event.animationId === "miss_fingertip_save") {
        engine.play(event.animationId === "miss_hit_the_woodwork" ? "miss_woodwork" : "miss_save");
        engine.play("miss_groan", { delayMs: 120 });
      } else {
        engine.play("miss_groan");
      }
      break;
    case "full_time_whistle":
      engine.play("whistle_fulltime");
      break;
  }
}

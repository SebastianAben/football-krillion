import { GOAL_ANIMATIONS, type GoalAnimationId } from "@/contracts/game";
import { OPTION_A_CLIP_BEATS } from "./optionABeats";
import type { OptionAKeeperFrameId, OptionAStrikerFrameId } from "./optionAFrameIds";
import {
  CELEBRATE_RISE_MS,
  REDUCED_HIT_STOP_CAP_MS,
  STATIC_REACTION_DELAY_MS,
  STRIKER_PX_PER_M,
  computeAnimClockMs,
  computeLateralRunEndMs,
  computeLateralRunStartMs,
  getBackViewTimeline,
  type BackViewAnimationTimeline,
  type KeeperPhaseSample,
  type StrikerRigKind,
} from "./backViewTimeline";
import type { KeeperSizeBucket } from "./pitchProjection";

export {
  OPTION_A_KEEPER_FRAME_IDS,
  OPTION_A_KEEPER_SMALL_BUCKET_FRAME_IDS,
  OPTION_A_STRIKER_FRAME_IDS,
  OPTION_A_UPRIGHT_NUMBER_FRAMES,
  getOptionAKeeperFrameClass,
  getOptionAStrikerFrameClass,
  isForbiddenKeeperClassTransition,
} from "./optionAFrameIds";
export type {
  OptionAKeeperFrameClass,
  OptionAKeeperFrameId,
  OptionAStrikerFrameClass,
  OptionAStrikerFrameId,
} from "./optionAFrameIds";

export const SMEAR_TO_CLEAN_FRAME: Readonly<
  Partial<Record<OptionAStrikerFrameId, OptionAStrikerFrameId>>
> = {
  smear_instep: "smear_instep_clean",
  trivela_smear: "trivela_smear_clean",
  rabona_cross_smear: "rabona_cross_smear_clean",
  volley_smear: "volley_smear_clean",
  header_strike_smear: "header_strike_smear_clean",
  bicycle_smear: "bicycle_smear_clean",
  laces_smear: "laces_smear_clean",
};

export const FRONT_FACING_OPTION_A_FRAMES: ReadonlySet<OptionAStrikerFrameId> = new Set([
  "bicycle_shift",
  "bicycle_load",
  "bicycle_smear",
  "bicycle_smear_clean",
  "bicycle_contact",
  "bicycle_land",
  "celebrate_point",
  "swagger_0",
  "swagger_1",
  "dejected_slump",
  "dejected_hands_head",
]);

/**
 * Back-view frames a generic post-goal celebration may draw mirrored (the knee slide toward
 * screen-left, `celebrationPlan.ts`). Front-facing frames are symmetric by design and are never
 * mirrored, so none of them may appear here (asserted in tests).
 */
export const CELEBRATION_MIRRORABLE_OPTION_A_FRAMES: readonly OptionAStrikerFrameId[] = [
  "run_0",
  "run_1",
  "charge_crouch",
  "celebrate_jump",
];

const CELEBRATION_MIRRORABLE_SET: ReadonlySet<OptionAStrikerFrameId> = new Set(
  CELEBRATION_MIRRORABLE_OPTION_A_FRAMES
);

export function isCelebrationMirrorableFrame(frameId: OptionAStrikerFrameId): boolean {
  return CELEBRATION_MIRRORABLE_SET.has(frameId) && !FRONT_FACING_OPTION_A_FRAMES.has(frameId);
}

const RUN_CYCLE_FRAMES: readonly OptionAStrikerFrameId[] = [
  "run_0",
  "run_1",
  "run_2",
  "run_3",
];

const SWAGGER_CYCLE_FRAMES: readonly OptionAStrikerFrameId[] = [
  "swagger_0",
  "swagger_1",
];

export type OptionAWindowContent =
  | { readonly kind: "frame"; readonly frameId: OptionAStrikerFrameId }
  | { readonly kind: "cycle"; readonly frames: readonly OptionAStrikerFrameId[]; readonly stepMs: number };

export interface OptionAFrameWindow {
  readonly startMs: number;
  readonly endMs: number;
  readonly content: OptionAWindowContent;
  readonly isContactWindow?: boolean;
  readonly isReactionWindow?: boolean;
}

export interface OptionALiftKey {
  readonly ms: number;
  readonly liftM: number;
}

export interface OptionAWrapTailWindow {
  readonly startMs: number;
  readonly endMs: number;
  readonly radius: number;
  readonly mirrored: boolean;
}

export interface OptionAOverlayWindows {
  readonly flash: { readonly startMs: number; readonly endMs: number } | null;
  readonly tail: OptionAWrapTailWindow | null;
  readonly aura: { readonly startMs: number; readonly endMs: number } | null;
}

export interface OptionAAnimationSchedule {
  readonly id: GoalAnimationId;
  readonly contactTimeMs: number;
  readonly flightStartMs: number;
  readonly impactAtMs: number;
  readonly reactionAtMs: number;
  readonly durationMs: number;
  readonly contactFrameId: OptionAStrikerFrameId;
  readonly mirrorBase: boolean;
  readonly windows: readonly OptionAFrameWindow[];
  readonly liftKeys: readonly OptionALiftKey[];
  readonly overlays: OptionAOverlayWindows;
}

export interface OptionAFrameSelection {
  readonly frameId: OptionAStrikerFrameId;
  readonly rawFrameId: OptionAStrikerFrameId;
  readonly contactFrameId: OptionAStrikerFrameId;
  readonly mirror: boolean;
  readonly liftPx: number;
  readonly liftM: number;
  readonly impactFlash: boolean;
  readonly wrapTail: {
    readonly active: boolean;
    readonly radius: number;
    readonly mirrored: boolean;
  } | null;
  readonly chargeAura: boolean;
  readonly isContactWindow: boolean;
  readonly isReactionWindow: boolean;
}

const IMPACT_FLASH_MS = 33;

const FLASH_ANIMATION_IDS: ReadonlySet<GoalAnimationId> = new Set([
  "screamer_30_yard_thunderbastard",
  "screamer_bicycle_scorpion_kick",
  "screamer_banana_trivela_rocket",
  "half_field_center_circle_lob",
  "half_field_halfway_meteor_strike",
  "half_field_no_look_rabona_wonder",
]);

function frameWin(
  startMs: number,
  endMs: number,
  frameId: OptionAStrikerFrameId,
  flags: { readonly isContactWindow?: boolean; readonly isReactionWindow?: boolean } = {}
): OptionAFrameWindow {
  return {
    startMs,
    endMs,
    content: { kind: "frame", frameId },
    ...flags,
  };
}

function runWin(
  startMs: number,
  endMs: number,
  stepMs: number,
  flags: { readonly isReactionWindow?: boolean } = {}
): OptionAFrameWindow {
  return {
    startMs,
    endMs,
    content: { kind: "cycle", frames: RUN_CYCLE_FRAMES, stepMs },
    ...flags,
  };
}

function swaggerWin(startMs: number, endMs: number, stepMs = 167): OptionAFrameWindow {
  return {
    startMs,
    endMs,
    content: { kind: "cycle", frames: SWAGGER_CYCLE_FRAMES, stepMs },
    isReactionWindow: true,
  };
}

export function computeReactionAtMs(timeline: BackViewAnimationTimeline): number {
  const isGoal = timeline.outcome !== "miss";
  return timeline.camera.mode === "dolly"
    ? timeline.camera.reactionCutAtMs
    : timeline.impactAtMs + (isGoal ? STATIC_REACTION_DELAY_MS : 0);
}

function buildReactionWindows(
  timeline: BackViewAnimationTimeline,
  reactionAtMs: number
): OptionAFrameWindow[] {
  const durationMs = timeline.durationMs;
  if (reactionAtMs >= durationMs) {
    return [];
  }

  if (timeline.outcome === "miss") {
    const handsStart = Math.min(durationMs, reactionAtMs + 300);
    const out: OptionAFrameWindow[] = [];
    if (handsStart > reactionAtMs) {
      out.push(frameWin(reactionAtMs, handsStart, "dejected_slump", { isReactionWindow: true }));
    }
    if (durationMs > handsStart) {
      out.push(frameWin(handsStart, durationMs, "dejected_hands_head", { isReactionWindow: true }));
    }
    return out;
  }

  if (timeline.id === "half_field_no_look_rabona_wonder") {
    return [swaggerWin(reactionAtMs, durationMs, 167)];
  }

  const out: OptionAFrameWindow[] = [];
  const lateralStart = computeLateralRunStartMs(timeline, reactionAtMs);
  const lateralEnd = computeLateralRunEndMs(timeline, reactionAtMs);

  if (timeline.camera.mode === "lock") {
    const riseEnd = Math.min(durationMs, reactionAtMs + CELEBRATE_RISE_MS);
    if (riseEnd > reactionAtMs) {
      out.push(frameWin(reactionAtMs, riseEnd, "celebrate_jump", { isReactionWindow: true }));
    }
    const runStart = Math.max(riseEnd, lateralStart);
    const runEnd = Math.min(durationMs, Math.max(runStart, lateralEnd));
    if (runEnd > runStart) {
      out.push(runWin(runStart, runEnd, 83, { isReactionWindow: true }));
    }
    if (durationMs > runEnd) {
      out.push(frameWin(runEnd, durationMs, "celebrate_point", { isReactionWindow: true }));
    }
    return out;
  }

  // Dolly goal: run_0..3 @83 while running -> celebrate_point
  const runEnd = Math.min(durationMs, Math.max(reactionAtMs, lateralEnd));
  if (runEnd > reactionAtMs) {
    out.push(runWin(reactionAtMs, runEnd, 83, { isReactionWindow: true }));
  }
  if (durationMs > runEnd) {
    out.push(frameWin(runEnd, durationMs, "celebrate_point", { isReactionWindow: true }));
  }
  return out;
}

const OPTION_A_SCHEDULE_CACHE = new Map<string, OptionAAnimationSchedule>();
const MAX_OPTION_A_SCHEDULE_CACHE_ENTRIES = 256;

let cachedMirroredOptionAFrameIds: readonly OptionAStrikerFrameId[] | null = null;

/**
 * Collects the exact subset of Option A striker frames that can ever render mirrored:
 * goal-clip schedules where `mirrorBase` is true plus the mirrorable generic-celebration
 * frames, always excluding front-facing frames.
 */
export function getMirroredOptionAFrameIds(): readonly OptionAStrikerFrameId[] {
  if (cachedMirroredOptionAFrameIds) {
    return cachedMirroredOptionAFrameIds;
  }
  const needed = new Set<OptionAStrikerFrameId>();
  const addFrame = (frameId: OptionAStrikerFrameId) => {
    if (!FRONT_FACING_OPTION_A_FRAMES.has(frameId)) {
      needed.add(frameId);
    }
    const clean = SMEAR_TO_CLEAN_FRAME[frameId];
    if (clean && !FRONT_FACING_OPTION_A_FRAMES.has(clean)) {
      needed.add(clean);
    }
  };
  for (const id of Object.keys(GOAL_ANIMATIONS) as GoalAnimationId[]) {
    const schedule = buildOptionAAnimationSchedule(id, { rigKind: "striker" });
    if (!schedule.mirrorBase) {
      continue;
    }
    for (const win of schedule.windows) {
      if (win.content.kind === "frame") {
        addFrame(win.content.frameId);
      } else {
        for (const frameId of win.content.frames) {
          addFrame(frameId);
        }
      }
    }
  }
  for (const frameId of CELEBRATION_MIRRORABLE_OPTION_A_FRAMES) {
    addFrame(frameId);
  }
  cachedMirroredOptionAFrameIds = Array.from(needed);
  return cachedMirroredOptionAFrameIds;
}

/**
 * Builds the complete contiguous Option A frame schedule for any of the 18
 * `GoalAnimationId`s, dynamically derived from `getBackViewTimeline(id, rigKind)`.
 * Memoized by `(id, rigKind, reducedMotion, headerContactLiftM, bicycleContactLiftM)`.
 */
export function buildOptionAAnimationSchedule(
  id: GoalAnimationId,
  options: {
    readonly rigKind?: StrikerRigKind;
    readonly reducedMotion?: boolean;
    readonly headerContactLiftM?: number;
    readonly bicycleContactLiftM?: number;
  } = {}
): OptionAAnimationSchedule {
  const rigKind = options.rigKind ?? "striker";
  const reducedMotion = options.reducedMotion === true;
  const headerLiftKey = options.headerContactLiftM ?? "";
  const bicycleLiftKey = options.bicycleContactLiftM ?? "";
  const cacheKey = `${id}|${rigKind}|${reducedMotion ? 1 : 0}|${headerLiftKey}|${bicycleLiftKey}`;
  const cached = OPTION_A_SCHEDULE_CACHE.get(cacheKey);
  if (cached) {
    return cached;
  }
  const timeline = getBackViewTimeline(id, rigKind);

  const c = timeline.contactTimeMs;
  const rawF = timeline.flightStartMs;
  // §4.2: Under RM, contact window hit-stop hold ends at c + min(83, f - c)
  const f =
    reducedMotion && rawF > c
      ? c + Math.min(REDUCED_HIT_STOP_CAP_MS, rawF - c)
      : rawF;
  const i = timeline.impactAtMs;
  const r = computeReactionAtMs(timeline);
  const durationMs = timeline.durationMs;

  const flash = FLASH_ANIMATION_IDS.has(id)
    ? { startMs: c, endMs: c + IMPACT_FLASH_MS }
    : null;

  let tail: OptionAWrapTailWindow | null = null;
  let aura: { readonly startMs: number; readonly endMs: number } | null = null;
  let liftKeys: OptionALiftKey[] = [];

  // §C.4: one authored beat list per clip (shared with the distance-driven striker path).
  const clip = OPTION_A_CLIP_BEATS[id];
  const contactFrameId = clip.contactFrame;
  const contactBeat = clip.beats.find((b) => b.isContactWindow)!;
  const contactEnd = contactBeat.endMs;
  const preReaction: OptionAFrameWindow[] = [];
  for (const beat of clip.beats) {
    if (beat.isReactionOverride) {
      // Walk-in: the front-facing point is held from the toe-tap to the end (§B.1).
      if (r > beat.startMs) preReaction.push(frameWin(beat.startMs, Math.min(r, beat.endMs), beat.frame));
      if (beat.endMs > r) {
        preReaction.push(
          frameWin(Math.max(r, beat.startMs), beat.endMs, beat.frame, { isReactionWindow: true })
        );
      }
      continue;
    }
    preReaction.push(
      frameWin(beat.startMs, beat.endMs, beat.frame, beat.isContactWindow ? { isContactWindow: true } : {})
    );
  }

  // Curl ribbon (TAIL) only on genuinely curling shots (decision Q5): finesse, curler,
  // trivela, rabona and the woodwork curl. Stab, laces, lob and meteor drives have none.
  switch (id) {
    case "inside_box_penalty_finesse":
      tail = { startMs: contactEnd, endMs: Math.min(r, i - 100), radius: 14, mirrored: false };
      break;
    case "inside_box_acrobatic_header_chip": {
      const headerLiftM = options.headerContactLiftM ?? 0.12;
      // §C.1: the Shared Lift starts with header_launch (c - 300), so the AIR window never glides.
      liftKeys = [
        { ms: c - 300, liftM: 0 },
        { ms: c - 40, liftM: Math.max(0.22, headerLiftM) },
        { ms: c, liftM: headerLiftM },
        { ms: rawF, liftM: headerLiftM },
        { ms: rawF + 50, liftM: 0.05 },
        { ms: i, liftM: 0 },
      ];
      break;
    }
    case "outside_box_top_bins_curler":
      tail = { startMs: f, endMs: Math.min(r, f + 250), radius: 24, mirrored: false };
      break;
    case "outside_box_edge_half_volley": {
      const smearStart = c - 80;
      liftKeys = [
        { ms: smearStart, liftM: 0 },
        { ms: c, liftM: 0.06 },
        { ms: rawF, liftM: 0.06 },
        { ms: rawF + 100, liftM: 0 },
      ];
      break;
    }
    case "screamer_30_yard_thunderbastard":
      // bound_air carries a 0.10 m lift over its AIR window (§C.4).
      liftKeys = [
        { ms: 400, liftM: 0 },
        { ms: 450, liftM: 0.1 },
        { ms: 500, liftM: 0 },
      ];
      break;
    case "screamer_bicycle_scorpion_kick": {
      const smearStart = c - 240;
      const bicycleLiftM = options.bicycleContactLiftM ?? 0.46;
      liftKeys = [
        { ms: smearStart, liftM: 0 },
        { ms: smearStart + 40, liftM: 0.3 },
        { ms: c - 80, liftM: Math.max(0.48, bicycleLiftM) },
        { ms: c, liftM: bicycleLiftM },
        { ms: rawF, liftM: bicycleLiftM },
        { ms: i - 83, liftM: 0.08 },
        { ms: i, liftM: 0 },
      ];
      break;
    }
    case "screamer_banana_trivela_rocket":
      tail = { startMs: f, endMs: Math.min(r, f + 250), radius: 24, mirrored: true };
      break;
    case "half_field_halfway_meteor_strike":
      aura = { startMs: timeline.chargeAuraFromMs ?? 435, endMs: c };
      break;
    case "half_field_no_look_rabona_wonder":
      tail = { startMs: f, endMs: Math.min(r, f + 253), radius: 24, mirrored: true };
      break;
    case "miss_hit_the_woodwork":
      tail = { startMs: contactEnd, endMs: Math.min(r, i), radius: 24, mirrored: false };
      break;
    default:
      break;
  }

  const reactionWindows = clip.coversReaction ? [] : buildReactionWindows(timeline, r);
  const windows = [...preReaction, ...reactionWindows].filter((w) => w.endMs > w.startMs);

  const schedule: OptionAAnimationSchedule = {
    id,
    contactTimeMs: c,
    flightStartMs: f,
    impactAtMs: i,
    reactionAtMs: r,
    durationMs,
    contactFrameId,
    mirrorBase: timeline.mirror === true,
    windows,
    liftKeys,
    overlays: { flash, tail, aura },
  };
  if (OPTION_A_SCHEDULE_CACHE.size >= MAX_OPTION_A_SCHEDULE_CACHE_ENTRIES) {
    OPTION_A_SCHEDULE_CACHE.clear();
  }
  OPTION_A_SCHEDULE_CACHE.set(cacheKey, schedule);
  return schedule;
}

function evaluateLiftMeters(
  keys: readonly OptionALiftKey[],
  timeline: BackViewAnimationTimeline,
  wallMs: number,
  reducedMotion: boolean
): number {
  if (keys.length === 0) return 0;
  // Freeze-aware: hold lift completely flat across strike hit-stop [c, f) and impact freeze [i, i + stop)
  const stopCapMs = reducedMotion ? REDUCED_HIT_STOP_CAP_MS : Infinity;
  const strikeStopMs = Math.min(stopCapMs, timeline.flightStartMs - timeline.contactTimeMs);
  const impactStopMs = Math.min(stopCapMs, timeline.freezeFrameMs);

  let evalMs = wallMs;
  if (wallMs >= timeline.contactTimeMs && wallMs < timeline.contactTimeMs + strikeStopMs) {
    evalMs = timeline.contactTimeMs;
  } else if (wallMs >= timeline.impactAtMs && wallMs < timeline.impactAtMs + impactStopMs) {
    evalMs = timeline.impactAtMs;
  }

  const first = keys[0]!;
  const last = keys[keys.length - 1]!;
  if (evalMs <= first.ms || evalMs >= last.ms) {
    return 0;
  }

  for (let idx = 0; idx < keys.length - 1; idx += 1) {
    const a = keys[idx]!;
    const b = keys[idx + 1]!;
    if (evalMs >= a.ms && evalMs <= b.ms) {
      const span = b.ms - a.ms;
      if (span <= 0) return b.liftM;
      const u = (evalMs - a.ms) / span;
      return a.liftM + (b.liftM - a.liftM) * u;
    }
  }
  return 0;
}

/**
 * Selects the exact Option A striker frame, mirror state, Shared Lift (integer px),
 * and active overlays (`FLASH`, `TAIL`, `AURA`) at timeline wall-clock `elapsedMs`.
 */
export function selectOptionAFrame(
  id: GoalAnimationId,
  elapsedMs: number,
  options: {
    readonly rigKind?: StrikerRigKind;
    readonly reducedMotion?: boolean;
    readonly headerContactLiftM?: number;
    readonly bicycleContactLiftM?: number;
  } = {}
): OptionAFrameSelection {
  const rigKind = options.rigKind ?? "striker";
  const reducedMotion = options.reducedMotion === true;
  const timeline = getBackViewTimeline(id, rigKind);
  const schedule = buildOptionAAnimationSchedule(id, options);
  const t = Math.max(0, Math.min(schedule.durationMs, elapsedMs));

  let activeWin = schedule.windows[schedule.windows.length - 1]!;
  for (const win of schedule.windows) {
    if (t >= win.startMs && t < win.endMs) {
      activeWin = win;
      break;
    }
  }

  let rawFrameId: OptionAStrikerFrameId;
  if (activeWin.content.kind === "frame") {
    rawFrameId = activeWin.content.frameId;
  } else {
    // Freeze-aware cycle stepping so RUN/SWAGGER never advance during hit-stop or freeze!
    const animClock = computeAnimClockMs(timeline, t, reducedMotion);
    const startClock = computeAnimClockMs(timeline, activeWin.startMs, reducedMotion);
    const localMs = Math.max(0, animClock - startClock);
    const stepIdx = Math.floor(localMs / activeWin.content.stepMs);
    rawFrameId = activeWin.content.frames[stepIdx % activeWin.content.frames.length]!;
  }

  const frameId = reducedMotion
    ? (SMEAR_TO_CLEAN_FRAME[rawFrameId] ?? rawFrameId)
    : rawFrameId;

  const isFront = FRONT_FACING_OPTION_A_FRAMES.has(frameId);
  const mirror = schedule.mirrorBase && !isFront;

  const liftM = evaluateLiftMeters(schedule.liftKeys, timeline, t, reducedMotion);
  const liftPx = Math.round(STRIKER_PX_PER_M * liftM);

  const flashWin = schedule.overlays.flash;
  const impactFlash =
    !reducedMotion &&
    flashWin !== null &&
    t >= flashWin.startMs &&
    t < flashWin.endMs;

  const tailWin = schedule.overlays.tail;
  const wrapTail =
    !reducedMotion &&
    tailWin !== null &&
    t >= tailWin.startMs &&
    t < tailWin.endMs
      ? { active: true, radius: tailWin.radius, mirrored: tailWin.mirrored }
      : null;

  const auraWin = schedule.overlays.aura;
  const chargeAura =
    !reducedMotion &&
    auraWin !== null &&
    t >= auraWin.startMs &&
    t < auraWin.endMs;

  return {
    frameId,
    rawFrameId,
    contactFrameId: schedule.contactFrameId,
    mirror,
    liftPx,
    liftM,
    impactFlash,
    wrapTail,
    chargeAura,
    isContactWindow: activeWin.isContactWindow === true,
    isReactionWindow: activeWin.isReactionWindow === true,
  };
}

/** §D.3 small-bucket fallbacks; each stays inside its orientation class (`beaten → ready_0` removed). */
const SMALL_BUCKET_KEEPER_FALLBACK: Readonly<Partial<Record<OptionAKeeperFrameId, OptionAKeeperFrameId>>> = {
  ready_1: "ready_0",
  save_stretch_l: "dive_high_l",
  save_stretch_r: "dive_high_r",
  parry_low_l: "dive_low_l",
  parry_low_r: "dive_low_r",
  parry: "jump_reach",
  smother_l: "land_slide_l",
  smother_r: "land_slide_r",
};

export function resolveKeeperFrameForBucket(
  frameId: OptionAKeeperFrameId,
  bucket: KeeperSizeBucket
): OptionAKeeperFrameId {
  if (bucket !== 20 && bucket !== 14) return frameId;
  return SMALL_BUCKET_KEEPER_FALLBACK[frameId] ?? frameId;
}

/**
 * Maps the keeper phase output (`sampleBackViewAnimation(...).keeper`) to the Option A frame
 * drawn in `bucket`, including the 24-frame small-bucket fallback (§D.3, §E.4).
 */
export function selectOptionAKeeperFrame(
  phase: Pick<KeeperPhaseSample, "frameId" | "bobY">,
  bucket: KeeperSizeBucket
): { readonly frameId: OptionAKeeperFrameId; readonly bobY: number } {
  return { frameId: resolveKeeperFrameForBucket(phase.frameId, bucket), bobY: phase.bobY };
}

/** Idle-stage keeper (no clip playing): ready bob at 400 ms. */
export function selectOptionAKeeperIdleFrame(
  clockMs: number,
  bucket: KeeperSizeBucket
): OptionAKeeperFrameId {
  const raw: OptionAKeeperFrameId = Math.floor(clockMs / 400) % 2 === 0 ? "ready_0" : "ready_1";
  return resolveKeeperFrameForBucket(raw, bucket);
}

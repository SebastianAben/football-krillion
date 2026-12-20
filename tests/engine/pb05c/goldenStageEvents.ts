/**
 * PB05c C12 baseline: the stage event sequence of every production clip, rebuilt from the PURE
 * sources the legacy `StadiumStageController` consumes (no Pixi, no headless renderer).
 *
 * The loop mirrors `StadiumStageController` tick for tick (main @ e2a826d):
 * - `startGoalAnimation`: `reactionAtMs` = dolly `reactionCutAtMs`, else `impactAtMs + 180` for
 *   goals / `+ 0` for misses; `resolveGimmickTimings(...)` and `resolveCelebration({ startMs })`.
 * - Active tick: `elapsedMs = min(durationMs, elapsedMs + 1000/60)` (accumulated, not multiplied),
 *   then `touch` (each `touchesMs` entry once), `contact` (`strikeTriggered`), `impact`
 *   (`impactTriggered`), gimmick cues (`sampleGimmicks` with wall ms, `animClockMs`, `camZ`),
 *   the celebration cue (`sampleGenericCelebration`), and `complete` (`sample.completed`).
 * - Cues are deduplicated by key, first emission wins (`emitStageCueOnce`).
 * - Celebration epilogue: continues from `durationMs` in 1000/60 steps until
 *   `min(durationMs + CELEBRATION_EPILOGUE_MAX_MS, startMs + durationMs)` with the frozen
 *   striker screen x, sharing the same cue-key set.
 *
 * The future hybrid director must reproduce this list exactly (spec §1.5, constraint C12).
 */
import { GOAL_ANIMATIONS, type GoalAnimationId } from "@/contracts/game";
import {
  getBackViewTimeline,
  sampleBackViewAnimation,
  sampleBallFlight,
  type StrikerRigKind,
} from "@/engine/stage/backViewTimeline";
import {
  CELEBRATION_EPILOGUE_MAX_MS,
  createCelebrationSampleScratch,
  resolveCelebration,
  sampleGenericCelebration,
} from "@/engine/stage/celebrationPlan";
import {
  createGimmickSampleScratch,
  resolveGimmickTimings,
  sampleGimmicks,
} from "@/engine/stage/gimmicks/sampleGimmicks";

const FIXED_TICK_MS = 1000 / 60;

export const GOLDEN_RIGS: readonly StrikerRigKind[] = ["striker", "bear"];
/**
 * Fixed cosmetic seed for the golden runs (the controller formula `animationSequence * 7919 + 42`
 * at sequence 0; a real session's first clip runs at sequence 1 = 7961). Only the cat cameo is
 * seed-dependent, and it is pinned separately with `forceCatCameo`.
 */
export const GOLDEN_COSMETIC_SEED = 42;

export interface GoldenStageEvent {
  readonly type: "touch" | "contact" | "impact" | "complete" | "cue";
  /** Sim-clock ms of the tick that emits the event (rounded to 1 µs). */
  readonly tickMs: number;
  /** Authored payload time (`touchAtMs` / `contactAtMs`), when the event carries one. */
  readonly atMs?: number;
  readonly cueKey?: string;
  readonly cueId?: string;
  /** "clip" while the clip runs, "epilogue" during the post-clip celebration epilogue. */
  readonly phase: "clip" | "epilogue";
}

export interface GoldenClipCase {
  readonly animationId: GoalAnimationId;
  readonly rig: StrikerRigKind;
  readonly reducedMotion: boolean;
  readonly forceCatCameo: boolean;
  readonly contactTimeMs: number;
  readonly impactAtMs: number;
  readonly durationMs: number;
  readonly touchesMs: readonly number[];
  readonly reactionAtMs: number;
  readonly gimmickId: string | null;
  readonly celebrationId: string | null;
  readonly epilogueEndMs: number | null;
  readonly events: readonly GoldenStageEvent[];
}

const roundMs = (ms: number) => Math.round(ms * 1000) / 1000;

export function buildGoldenClipCase(
  animationId: GoalAnimationId,
  rig: StrikerRigKind,
  reducedMotion: boolean,
  forceCatCameo = false,
): GoldenClipCase {
  const timeline = getBackViewTimeline(animationId, rig);
  const outcome = GOAL_ANIMATIONS[animationId].outcome;
  const reactionAtMs =
    timeline.camera.mode === "dolly"
      ? timeline.camera.reactionCutAtMs
      : timeline.impactAtMs + (outcome !== "miss" ? 180 : 0);
  const gimmickPlan = resolveGimmickTimings(
    animationId,
    timeline.contactTimeMs,
    timeline.flightStartMs,
    timeline.impactAtMs,
    timeline.freezeFrameMs,
    reactionAtMs,
    timeline.durationMs,
    {
      flightStartMs: timeline.flightStartMs,
      impactAtMs: timeline.impactAtMs,
      sampleAtMs: (ms) => sampleBallFlight(timeline, ms),
    },
  );
  const celebrationPlan = resolveCelebration({ animationId, tier: outcome, startMs: reactionAtMs });

  const gimmickScratch = createGimmickSampleScratch();
  const celebrationScratch = createCelebrationSampleScratch();
  const emittedCueKeys = new Set<string>();
  const events: GoldenStageEvent[] = [];
  const emitCueOnce = (tickMs: number, key: string, cueId: string, phase: GoldenStageEvent["phase"]) => {
    if (emittedCueKeys.has(key)) return;
    emittedCueKeys.add(key);
    events.push({ type: "cue", tickMs: roundMs(tickMs), cueKey: key, cueId, phase });
  };

  let elapsedMs = 0;
  let touchesEmitted = 0;
  let contactTriggered = false;
  let impactEmitted = false;
  let completedSample: ReturnType<typeof sampleBackViewAnimation> | null = null;
  // Hard stop well past any clip so a regression can never hang the suite.
  for (let guard = 0; guard < 2000 && !completedSample; guard += 1) {
    elapsedMs = Math.min(timeline.durationMs, elapsedMs + FIXED_TICK_MS);
    const sample = sampleBackViewAnimation(animationId, elapsedMs, reducedMotion, rig);
    while (touchesEmitted < timeline.touchesMs.length && elapsedMs >= timeline.touchesMs[touchesEmitted]!) {
      events.push({ type: "touch", tickMs: roundMs(elapsedMs), atMs: timeline.touchesMs[touchesEmitted]!, phase: "clip" });
      touchesEmitted += 1;
    }
    if (!contactTriggered && sample.strikeTriggered) {
      contactTriggered = true;
      events.push({ type: "contact", tickMs: roundMs(elapsedMs), atMs: timeline.contactTimeMs, phase: "clip" });
    }
    if (!impactEmitted && sample.impactTriggered) {
      impactEmitted = true;
      events.push({ type: "impact", tickMs: roundMs(elapsedMs), phase: "clip" });
    }
    sampleGimmicks(
      gimmickPlan,
      elapsedMs,
      sample.animClockMs,
      sample.camera.camZ,
      reducedMotion,
      GOLDEN_COSMETIC_SEED,
      forceCatCameo,
      false,
      gimmickScratch,
    );
    for (let i = 0; i < gimmickScratch.cueCount; i += 1) {
      const cue = gimmickScratch.cues[i]!;
      emitCueOnce(elapsedMs, cue.key, cue.cueId, "clip");
    }
    const celebActive = sampleGenericCelebration(
      celebrationPlan,
      elapsedMs,
      sample.striker.projected.screenX,
      reducedMotion,
      celebrationScratch,
    );
    if (celebActive && celebrationScratch.cueKey && celebrationScratch.cueId) {
      emitCueOnce(elapsedMs, celebrationScratch.cueKey, celebrationScratch.cueId, "clip");
    }
    if (sample.completed) {
      completedSample = sample;
      events.push({ type: "complete", tickMs: roundMs(elapsedMs), phase: "clip" });
    }
  }
  if (!completedSample) throw new Error(`${animationId}/${rig}: clip never completed`);

  let epilogueEndMs: number | null = null;
  if (celebrationPlan) {
    const celebEndMs = Math.min(
      timeline.durationMs + CELEBRATION_EPILOGUE_MAX_MS,
      celebrationPlan.startMs + celebrationPlan.durationMs,
    );
    if (celebEndMs > timeline.durationMs + FIXED_TICK_MS) {
      epilogueEndMs = celebEndMs;
      let epilogueMs = timeline.durationMs;
      const frozenScreenX = completedSample.striker.projected.screenX;
      for (let guard = 0; guard < 2000; guard += 1) {
        epilogueMs += FIXED_TICK_MS;
        const active = sampleGenericCelebration(celebrationPlan, epilogueMs, frozenScreenX, reducedMotion, celebrationScratch);
        if (active && celebrationScratch.cueKey && celebrationScratch.cueId) {
          emitCueOnce(epilogueMs, celebrationScratch.cueKey, celebrationScratch.cueId, "epilogue");
        }
        if (epilogueMs >= celebEndMs) break;
      }
    }
  }

  return {
    animationId,
    rig,
    reducedMotion,
    forceCatCameo,
    contactTimeMs: timeline.contactTimeMs,
    impactAtMs: timeline.impactAtMs,
    durationMs: timeline.durationMs,
    touchesMs: [...timeline.touchesMs],
    reactionAtMs,
    gimmickId: gimmickPlan?.gimmickId ?? null,
    celebrationId: celebrationPlan?.id ?? null,
    epilogueEndMs,
    events,
  };
}

/** 18 clips × {striker, bear} × RM {off, on}, plus the forced-cat runs for the cat-capable clips. */
export function buildGoldenStageEventList(): readonly GoldenClipCase[] {
  const ids = Object.keys(GOAL_ANIMATIONS) as GoalAnimationId[];
  const out: GoldenClipCase[] = [];
  for (const id of ids) {
    for (const rig of GOLDEN_RIGS) {
      for (const reducedMotion of [false, true]) {
        out.push(buildGoldenClipCase(id, rig, reducedMotion, false));
      }
    }
  }
  // Pin the seed-independent cat cameo cue (t5_* gimmicks) with forceCatCameo, human rig.
  for (const id of ids.filter((candidate) => candidate.startsWith("half_field_"))) {
    for (const reducedMotion of [false, true]) {
      out.push(buildGoldenClipCase(id, "striker", reducedMotion, true));
    }
  }
  return out;
}

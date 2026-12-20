/**
 * PB05c S3 acceptance (spec §7.1): the C1-C12 constraint harness is green for #7
 * `outside_box_top_bins_curler` and #10 `screamer_30_yard_thunderbastard`, both rigs, reduced
 * motion off/on, and both reduced-motion camera policies. Near miss #10 in [0.15, 0.30] m; the
 * 1 ms clearance sweep covers the #10 rebound. C8 determinism and C12 event parity live here too.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { GoalAnimationId } from "@/contracts/game";
import { computeAnimClockMs, sampleBallFlight } from "@/engine/stage/backViewTimeline";
import { resolveCelebration, sampleGenericCelebration, createCelebrationSampleScratch } from "@/engine/stage/celebrationPlan";
import { createGimmickSampleScratch, sampleGimmicks } from "@/engine/stage/gimmicks/sampleGimmicks";
import { HYBRID_CLIP_SQUADS, OUTSIDE_BOX_TOP_BINS_CURLER_SQUAD, SCREAMER_THUNDERBASTARD_SQUAD } from "@/engine/stage/hybrid/clips";
import { evaluateHybridClipCamera, getHybridBackViewTimeline, resolveHybridCameraPreset } from "@/engine/stage/hybrid/cameraPresets";
import { hybridClipTickTimesMs, resolveHybridClipAnchors } from "@/engine/stage/hybrid/clipAnchors";
import {
  HYBRID_C2_CEILING,
  HYBRID_MAX_HUMANS_PER_CLIP,
  runHybridClipHarness,
  type HybridHarnessReport,
} from "@/engine/stage/hybrid/constraintHarness";
import { resolveHybridGimmickPlan } from "@/engine/stage/hybrid/gimmickActors";
import { HYBRID_NPC_BALL_CLEARANCE_M } from "@/engine/stage/hybrid/npcBodyVolumes";
import { createHybridSquadContext, sampleHybridSquadActors } from "@/engine/stage/hybrid/squadSampler";
import type { ClipSquadSpec } from "@/engine/stage/hybrid/squadTypes";
import type { HybridRigKind, ReducedMotionCameraPolicy } from "@/engine/stage/hybrid/types";
import { GOLDEN_COSMETIC_SEED } from "./goldenStageEvents";
import { harnessProviders } from "./harnessProviders";

const RIGS: readonly HybridRigKind[] = ["striker", "bear"];
const MODES: readonly { reducedMotion: boolean; policy: ReducedMotionCameraPolicy }[] = [
  { reducedMotion: false, policy: "hold_wide" },
  { reducedMotion: true, policy: "hold_wide" },
  { reducedMotion: true, policy: "cut" },
];
const SPECS = [OUTSIDE_BOX_TOP_BINS_CURLER_SQUAD, SCREAMER_THUNDERBASTARD_SQUAD] as const;

const reports = new Map<string, HybridHarnessReport>();
function report(spec: ClipSquadSpec, rig: HybridRigKind, reducedMotion: boolean, policy: ReducedMotionCameraPolicy) {
  const key = `${spec.clip}|${rig}|${reducedMotion}|${policy}`;
  let entry = reports.get(key);
  if (!entry) {
    entry = runHybridClipHarness({ spec, rig, reducedMotion, policy, providers: harnessProviders(spec.clip, rig, reducedMotion) });
    reports.set(key, entry);
  }
  return entry;
}

describe("PB05c S3: constraint harness is green for #7 and #10", () => {
  for (const spec of SPECS) {
    for (const rig of RIGS) {
      for (const { reducedMotion, policy } of MODES) {
        it(`${spec.clip} / ${rig} / rm=${reducedMotion} / ${policy}: C1-C7, C9-C11 hold`, () => {
          const r = report(spec, rig, reducedMotion, policy);
          expect(r.violations).toEqual([]);
          // C1 / C1b / C1c
          expect(r.c1.humansWorstPx).toBeLessThanOrEqual(0);
          expect(r.c1.goalPx).toBeLessThanOrEqual(0);
          expect(r.c1.ballPx).toBeLessThanOrEqual(0);
          expect(r.c1.keeperPx).toBeLessThanOrEqual(0);
          expect(r.c1.hidden).toEqual([]);
          // C2 (owner Q13 ceiling) and C3
          expect(r.c2.t0).toBeLessThanOrEqual(HYBRID_C2_CEILING.t0);
          expect(r.c2.meanPostKick).toBeLessThanOrEqual(HYBRID_C2_CEILING.meanPostKick);
          expect(r.c3.overlapTicks).toBe(0);
          // C4: every body >= 0.10 m over approach + flight + rebound
          for (const [id, gap] of Object.entries(r.c4.perActorGapM)) expect(gap, id).toBeGreaterThanOrEqual(HYBRID_NPC_BALL_CLEARANCE_M);
          // C5-C11
          expect(r.c5.minDrawScale).toBeGreaterThanOrEqual(0.8);
          expect(r.c5.maxDrawScale).toBeLessThanOrEqual(1.25);
          expect(r.c5.maxHeightErrorPx).toBeLessThanOrEqual(1);
          expect(r.c5.hitStopSwaps + r.c5.quickReversals).toBe(0);
          expect(r.c5.keeperMaxDrawScale).toBeLessThanOrEqual(1.1);
          expect(r.c6.violations).toBe(0);
          expect(r.c7.maxHumans).toBeLessThanOrEqual(HYBRID_MAX_HUMANS_PER_CLIP);
          expect(r.c7.maxSquadIcons).toBeLessThanOrEqual(3);
          expect(r.c9.violations + r.c10.overlaps + r.c11.violations).toBe(0);
        });
      }
    }
  }

  it("#10: the right centre-back takes the near miss in [0.15, 0.30] m, everyone else clears by far more", () => {
    for (const rig of RIGS) {
      for (const { reducedMotion, policy } of MODES) {
        const r = report(SCREAMER_THUNDERBASTARD_SQUAD, rig, reducedMotion, policy);
        expect(r.c4.nearMissGapM).not.toBeNull();
        expect(r.c4.nearMissGapM!).toBeGreaterThanOrEqual(0.15);
        expect(r.c4.nearMissGapM!).toBeLessThanOrEqual(0.3);
        const others = Object.entries(r.c4.perActorGapM).filter(([id]) => id !== "t4_cb_right").map(([, gap]) => gap);
        expect(Math.min(...others)).toBeGreaterThan(r.c4.nearMissGapM! + 0.2);
      }
    }
  });

  it("#10: the 1 ms sweep covers the bar-down rebound into the net (non-vacuous)", () => {
    for (const rig of RIGS) {
      for (const reducedMotion of [false, true]) {
        const r = report(SCREAMER_THUNDERBASTARD_SQUAD, rig, reducedMotion, "hold_wide");
        const timeline = getHybridBackViewTimeline("screamer_30_yard_thunderbastard", rig);
        expect(timeline.rebound?.via.length).toBe(2);
        // 1 ms steps: every ms of the clip with a visible ball, rebound included.
        expect(r.c4.samples).toBe(timeline.durationMs + 1);
        expect(r.c4.samplesBySegment.after_impact).toBeGreaterThan(1000);
        expect(r.c4.samplesBySegment.flight).toBe(timeline.impactAtMs - timeline.flightStartMs);
        expect(r.c4.reboundSamplesBehindLine).toBeGreaterThan(1000);
      }
    }
  });

  it("#10 keeps all 12 players drawn and inside the PAR through its dolly (owner exception), #7 holds 13 humans", () => {
    for (const rig of RIGS) {
      const thunder = report(SCREAMER_THUNDERBASTARD_SQUAD, rig, false, "hold_wide");
      expect(thunder.dollyTicks).toBeGreaterThan(40);
      expect(thunder.c7.maxHumans).toBe(12);
      expect(Object.keys(thunder.c1.worstByTarget).filter((key) => !key.includes(":"))).toHaveLength(12);
      const cut = report(SCREAMER_THUNDERBASTARD_SQUAD, rig, true, "cut");
      expect(cut.dollyTicks).toBeGreaterThan(40);
      expect(report(SCREAMER_THUNDERBASTARD_SQUAD, rig, true, "hold_wide").dollyTicks).toBe(0);
      const curler = report(OUTSIDE_BOX_TOP_BINS_CURLER_SQUAD, rig, false, "hold_wide");
      // 8 squad + 4 wall + Excluder; the hybrid wall hop cap applies to the slots under the
      // production ball line (kept under D2a so the pinned wall coverage does not grow).
      expect(curler.c7.maxHumans).toBe(13);
      expect(curler.c4.hopCappedSlots).toBe(2);
      expect(curler.dollyTicks).toBe(0);
    }
  });

  it("#7 wall pins are necessary and tight; the Q13 gate and the 3-icon squad gate still bind (Q13a)", () => {
    const pins = OUTSIDE_BOX_TOP_BINS_CURLER_SQUAD.pinnedDeviations!;
    const wallPin = pins.find((entry) => entry.constraint === "C2" && entry.target === "wall")!;
    const iconPin = pins.find((entry) => entry.constraint === "C7" && entry.target === "gimmick_icons")!;
    expect(SCREAMER_THUNDERBASTARD_SQUAD.pinnedDeviations).toBeUndefined();
    let worstT0 = 0;
    let worstMean = 0;
    let worstIcons = 0;
    for (const rig of RIGS) {
      for (const { reducedMotion, policy } of MODES) {
        const r = report(OUTSIDE_BOX_TOP_BINS_CURLER_SQUAD, rig, reducedMotion, policy);
        // Necessary: with the regulated wall the Q13 ceiling cannot hold in any mode.
        expect(r.c2.withWallT0).toBeGreaterThan(HYBRID_C2_CEILING.t0);
        expect(r.c2.withWallMeanPostKick).toBeGreaterThan(HYBRID_C2_CEILING.meanPostKick);
        // The gate without the wall still holds the unchanged Q13 ceiling.
        expect(r.c2.t0).toBeLessThanOrEqual(HYBRID_C2_CEILING.t0);
        expect(r.c2.meanPostKick).toBeLessThanOrEqual(HYBRID_C2_CEILING.meanPostKick);
        expect(r.c7.maxSquadIcons).toBeLessThanOrEqual(3);
        worstT0 = Math.max(worstT0, r.c2.withWallT0);
        worstMean = Math.max(worstMean, r.c2.withWallMeanPostKick);
        worstIcons = Math.max(worstIcons, r.c7.maxTotalIcons);
      }
    }
    // Tight: the pins sit within 0.5 pp of the measured worst case, so growth or padding fails.
    expect(wallPin.max.t0! - worstT0).toBeGreaterThanOrEqual(0);
    expect(wallPin.max.t0! - worstT0).toBeLessThan(0.005);
    expect(wallPin.max.meanPostKick! - worstMean).toBeGreaterThanOrEqual(0);
    expect(wallPin.max.meanPostKick! - worstMean).toBeLessThan(0.005);
    expect(worstIcons).toBe(iconPin.max.count);
    expect(worstIcons).toBeGreaterThan(3);
  });

  it("keeps the striker inside the PAR from the opening tick without S3 pins", () => {
    for (const spec of SPECS) {
      for (const rig of RIGS) {
        const r = report(spec, rig, false, "hold_wide");
        expect(spec.framingExceptions?.some((entry) => entry.target === "striker")).toBeFalsy();
        expect(r.c1.strikerFirstInsideMs).toBe(0);
        expect(r.c1.strikerPx).toBeLessThanOrEqual(0);
      }
    }
  });
});

describe("PB05c S3: C8 determinism", () => {
  function sampleHash(spec: ClipSquadSpec, rig: HybridRigKind, reducedMotion: boolean, order: "fwd" | "rev") {
    const timeline = getHybridBackViewTimeline(spec.clip, rig);
    const anchors = resolveHybridClipAnchors(timeline, reducedMotion);
    const preset = resolveHybridCameraPreset(timeline);
    const ctx = createHybridSquadContext(spec, timeline, reducedMotion);
    const ticks = hybridClipTickTimesMs(timeline.durationMs);
    const picks = Array.from({ length: 10 }, (_, i) => ticks[Math.floor((i * (ticks.length - 1)) / 9)]!);
    const ordered = order === "fwd" ? picks : [...picks].reverse();
    const out = ordered.map((t) => {
      const camera = evaluateHybridClipCamera(preset, timeline, anchors, rig, t, "hold_wide");
      return { t, camera, squad: sampleHybridSquadActors(ctx, t, camera) };
    });
    if (order === "rev") out.reverse();
    return createHash("sha256").update(JSON.stringify(out)).digest("hex");
  }

  it("same clip + rig + RM gives an identical sample hash at 10 fixed ticks, in any sampling order", () => {
    for (const spec of SPECS) {
      for (const rig of RIGS) {
        for (const reducedMotion of [false, true]) {
          const a = sampleHash(spec, rig, reducedMotion, "fwd");
          expect(sampleHash(spec, rig, reducedMotion, "fwd")).toBe(a);
          expect(sampleHash(spec, rig, reducedMotion, "rev")).toBe(a);
        }
      }
    }
  });
});

interface GoldenEntry {
  readonly case: { readonly animationId: GoalAnimationId; readonly rig: HybridRigKind; readonly reducedMotion: boolean; readonly forceCatCameo: boolean };
  readonly events: readonly { readonly type: string; readonly tickMs: number; readonly atMs?: number; readonly cueKey?: string; readonly cueId?: string; readonly phase: string }[];
}

describe("PB05c S3: C12 event parity on the hybrid anchors and tick lattice", () => {
  const golden = JSON.parse(
    readFileSync(join(__dirname, "__golden__/pb05c-stage-events.golden.json"), "utf8"),
  ) as readonly GoldenEntry[];
  const roundMs = (ms: number) => Math.round(ms * 1000) / 1000;

  /** Clip-phase events rebuilt ONLY from the hybrid modules (anchors, lattice, gimmick plan). */
  function hybridClipEvents(clip: GoalAnimationId, rig: HybridRigKind, reducedMotion: boolean) {
    const timeline = getHybridBackViewTimeline(clip, rig);
    const anchors = resolveHybridClipAnchors(timeline, reducedMotion);
    const plan = resolveHybridGimmickPlan(timeline);
    const preset = resolveHybridCameraPreset(timeline);
    const celebration = resolveCelebration({ animationId: clip, tier: timeline.outcome, startMs: anchors.wall.cut });
    const gimmickScratch = createGimmickSampleScratch();
    const celebScratch = createCelebrationSampleScratch();
    const seen = new Set<string>();
    const events: { type: string; tickMs: number; atMs?: number; cueKey?: string; cueId?: string; phase: string }[] = [];
    let touches = 0;
    let contact = false;
    let impact = false;
    for (const t of hybridClipTickTimesMs(timeline.durationMs)) {
      while (touches < timeline.touchesMs.length && t >= timeline.touchesMs[touches]!) {
        events.push({ type: "touch", tickMs: roundMs(t), atMs: timeline.touchesMs[touches]!, phase: "clip" });
        touches += 1;
      }
      if (!contact && t >= anchors.wall.contact) {
        contact = true;
        events.push({ type: "contact", tickMs: roundMs(t), atMs: timeline.contactTimeMs, phase: "clip" });
      }
      if (!impact && t >= anchors.wall.impact) {
        impact = true;
        events.push({ type: "impact", tickMs: roundMs(t), phase: "clip" });
      }
      // Gimmick cues still fire for a retired gimmick (production audio cues unchanged); the
      // hybrid camera feeds camZ (cue emission never reads it).
      const camZ = evaluateHybridClipCamera(preset, timeline, anchors, rig, t, "hold_wide").camZ;
      sampleGimmicks(plan, t, computeAnimClockMs(timeline, t, reducedMotion), camZ, reducedMotion, GOLDEN_COSMETIC_SEED, false, false, gimmickScratch);
      for (let i = 0; i < gimmickScratch.cueCount; i += 1) {
        const cue = gimmickScratch.cues[i]!;
        if (!seen.has(cue.key)) {
          seen.add(cue.key);
          events.push({ type: "cue", tickMs: roundMs(t), cueKey: cue.key, cueId: cue.cueId, phase: "clip" });
        }
      }
      if (sampleGenericCelebration(celebration, t, 0, reducedMotion, celebScratch) && celebScratch.cueKey && celebScratch.cueId && !seen.has(celebScratch.cueKey)) {
        seen.add(celebScratch.cueKey);
        events.push({ type: "cue", tickMs: roundMs(t), cueKey: celebScratch.cueKey, cueId: celebScratch.cueId, phase: "clip" });
      }
      if (t >= timeline.durationMs) events.push({ type: "complete", tickMs: roundMs(t), phase: "clip" });
    }
    return events;
  }

  for (const clip of Object.keys(HYBRID_CLIP_SQUADS) as GoalAnimationId[]) {
    it(`${clip}: contact / impact / touch / cue / complete ticks equal the legacy golden list`, () => {
      for (const rig of RIGS) {
        for (const reducedMotion of [false, true]) {
          const entry = golden.find((g) => g.case.animationId === clip && g.case.rig === rig &&
            g.case.reducedMotion === reducedMotion && !g.case.forceCatCameo)!;
          expect(entry).toBeDefined();
          const expected = entry.events.filter((event) => event.phase === "clip");
          expect(hybridClipEvents(clip, rig, reducedMotion)).toEqual(expected);
        }
      }
    });
  }

  it("the hybrid flight crossing helper agrees with the production gimmick plan (same pass time)", () => {
    const timeline = getHybridBackViewTimeline("outside_box_top_bins_curler", "striker");
    const plan = resolveHybridGimmickPlan(timeline)!;
    expect(plan.tPassMs).toBe(798);
    expect(sampleBallFlight(timeline, plan.tPassMs).zM).toBeCloseTo(11.36, 2);
  });
});

describe("PB05c S3: the harness catches bad specs (self-checks, so green is not vacuous)", () => {
  const base = SCREAMER_THUNDERBASTARD_SQUAD;
  const withActor = (id: string, patch: Partial<ClipSquadSpec["actors"][number]>): ClipSquadSpec => ({
    ...base,
    actors: base.actors.map((actor) => (actor.id === id ? { ...actor, ...patch } : actor)),
  });

  it("C4: a defender standing on the ball line fails the clearance and the near-miss checks", () => {
    // The ball crosses z ~19.5 at x ~ -0.33: put the left centre-back right on it.
    const r = runHybridClipHarness({ spec: withActor("t4_cb_left", { start: [-0.35, 19.45], legs: [] }), rig: "striker", reducedMotion: false, policy: "hold_wide", clearanceStepMs: 2 });
    expect(r.violations.some((v) => v.startsWith("C4 t4_cb_left gap"))).toBe(true);
    expect(r.violations.some((v) => v.includes("is not the closest"))).toBe(true);
  });

  it("C1: a winger parked outside the phone crop fails containment", () => {
    const r = runHybridClipHarness({ spec: withActor("t4_winger", { start: [9, 13.8], legs: [] }), rig: "striker", reducedMotion: false, policy: "hold_wide", clearanceStepMs: 10 });
    expect(r.violations.some((v) => v.startsWith("C1 t4_winger overflows") || v.startsWith("C1c t4_winger"))).toBe(true);
  });

  it("C2: a runner parked in front of the goal mouth breaks the keeper-sightline ceiling", () => {
    const r = runHybridClipHarness({ spec: withActor("t4_runner", { start: [-0.2, 12], legs: [] }), rig: "striker", reducedMotion: false, policy: "hold_wide", clearanceStepMs: 10 });
    expect(r.violations.some((v) => v.startsWith("C2"))).toBe(true);
  });

  it("C11 guard: a rival the ball never crosses never reacts (no crossing -> holds idle, no early turn)", () => {
    const spec = withActor("t4_dm", { start: [3.6, 30], legs: [], reaction: "turn", post: { goal: "stare", miss: "stare" } });
    const squad = createHybridSquadContext(spec, getHybridBackViewTimeline(spec.clip, "striker"), false);
    expect(squad.crossAnimMs.get("t4_dm")).toBeNull();
    const r = runHybridClipHarness({ spec, rig: "striker", reducedMotion: false, policy: "hold_wide", clearanceStepMs: 10 });
    expect(r.c11.violations).toBe(0);
  });
});

/**
 * PB05c Waves A through C acceptance (spec §7.1): the C1-C12 constraint harness is green for every
 * authored squad (`HYBRID_CLIP_SQUADS`: #1–#12 and #16–#18), both rigs,
 * reduced motion off/on, and both reduced-motion camera policies. Near misses (#4, #10, #12) in
 * [0.15, 0.30] m; the 1 ms clearance sweep covers the whole track (approach, flight, rebound).
 * C8 determinism and C12 event parity live here too.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { GoalAnimationId } from "@/contracts/game";
import { computeAnimClockMs, sampleBallFlight } from "@/engine/stage/backViewTimeline";
import { resolveCelebration, sampleGenericCelebration, createCelebrationSampleScratch } from "@/engine/stage/celebrationPlan";
import { createGimmickSampleScratch, sampleGimmicks } from "@/engine/stage/gimmicks/sampleGimmicks";
import {
  HYBRID_CLIP_SQUADS,
  OUTSIDE_BOX_DIPPING_KNUCKLEBALL_SQUAD,
  OUTSIDE_BOX_EDGE_HALF_VOLLEY_SQUAD,
  OUTSIDE_BOX_TOP_BINS_CURLER_SQUAD,
  SCREAMER_THUNDERBASTARD_SQUAD,
} from "@/engine/stage/hybrid/clips";
import { evaluateHybridClipCamera, getHybridBackViewTimeline, resolveHybridCameraPreset, sampleHybridClipFrame } from "@/engine/stage/hybrid/cameraPresets";
import { hybridBoxGap, hybridFieldActorBox, HYBRID_PAR } from "@/engine/stage/hybrid/framingCheck";
import { projectPitch } from "@/engine/stage/pitchProjection";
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
  // The RM camera policy is only read under reduced motion (`evaluateHybridClipCamera`).
  { reducedMotion: false, policy: "hold_wide" },
  { reducedMotion: true, policy: "hold_wide" },
  { reducedMotion: true, policy: "cut" },
];
const SPECS = Object.values(HYBRID_CLIP_SQUADS);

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

describe("PB05c Waves A through C: constraint harness", () => {
  for (const spec of SPECS) {
    for (const rig of RIGS) {
      for (const { reducedMotion, policy } of MODES) {
        it(`${spec.clip} / ${rig} / rm=${reducedMotion} / ${policy}: C1-C7, C9-C11 hold`, () => {
          const r = report(spec, rig, reducedMotion, policy);
          expect(r.violations).toEqual([]);
          // C1 / C1b / C1c
          // 0 px for every drawn human / icon, except a declared, measured framing exception (§2.5).
          for (const [target, over] of Object.entries(r.c1.worstByTarget)) {
            const allowed = spec.framingExceptions?.find((e) => e.constraint === "C1" && e.target === target)?.maxPx[rig] ?? 0;
            expect(over, target).toBeLessThanOrEqual(allowed);
          }
          if (!spec.framingExceptions) expect(r.c1.humansWorstPx).toBeLessThanOrEqual(0);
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

  it.each([
    ["outside_box_dipping_knuckleball", "edge_open_play", 4, 3, 0, "knee_slide", [], []],
    ["outside_box_edge_half_volley", "second_ball", 2, 3, 3, "knee_slide", ["C2:closing_pair", "C3:closing_pair"], ["C1:gimmick_defender_2"]],
    ["screamer_bicycle_scorpion_kick", "cross_at_edge", 4, 3, 0, "power_roar", [], []],
    ["screamer_banana_trivela_rocket", "open_play_long", 5, 4, 0, "power_roar", [], []],
  ] as const)("Wave A %s: authored players, production gimmick, full sweep and celebration", (clip, layout, rivals, mates, defenders, celebration, pins, exceptions) => {
    const spec = HYBRID_CLIP_SQUADS[clip]!;
    expect(spec).toBeDefined();
    expect(spec.layout).toBe(layout);
    expect(spec.actors.filter((a) => a.team === "rival")).toHaveLength(rivals);
    expect(spec.actors.filter((a) => a.team === "mate")).toHaveLength(mates);
    expect(spec.actors.every((a) => a.numberSlot !== null && a.legs.length > 0 && !a.offFrame)).toBe(true);
    // Only approved deviations are listed; nothing else may widen a gate.
    expect((spec.pinnedDeviations ?? []).map((p) => `${p.constraint}:${p.target}${p.rig ? `:${p.rig}` : ""}`)).toEqual(pins);
    expect((spec.framingExceptions ?? []).map((e) => `${e.constraint}:${e.target}`)).toEqual(exceptions);
    for (const rig of RIGS) {
      const timeline = getHybridBackViewTimeline(clip, rig);
      expect(spec.gimmick).toMatchObject({ id: resolveHybridGimmickPlan(timeline)!.gimmickId, mode: "drawn" });
      expect(spec.gimmick!.shirtNumbers).toHaveLength(defenders);
      for (const { reducedMotion, policy } of MODES) {
        const r = report(spec, rig, reducedMotion, policy);
        expect(r.c7.maxHumans).toBe(rivals + mates + defenders);
        expect(r.c4.samples).toBe(timeline.durationMs + 1);
        expect(Object.keys(r.c4.perActorGapM)).toHaveLength(r.c7.maxHumans);
        // Owner Q12: #12 is the only Wave A near miss.
        if (spec.nearMiss) {
          expect(clip).toBe("screamer_banana_trivela_rocket");
          expect(r.c4.nearMissGapM).toBeGreaterThanOrEqual(0.15);
          expect(r.c4.nearMissGapM).toBeLessThanOrEqual(0.3);
          expect(r.c4.minOtherGapM).toBeGreaterThan(r.c4.nearMissGapM! + 0.2);
        } else {
          expect(clip).not.toBe("screamer_banana_trivela_rocket");
          expect(r.c4.nearMissGapM).toBeNull();
        }
        const ctx = createHybridSquadContext(spec, timeline, reducedMotion);
        const plan = resolveCelebration({ animationId: clip, tier: timeline.outcome, startMs: ctx.anchors.wall.cut });
        expect(plan).toMatchObject({ id: celebration, startMs: ctx.anchors.wall.post });
        const cam = evaluateHybridClipCamera(resolveHybridCameraPreset(timeline), timeline, ctx.anchors, rig, timeline.durationMs, policy);
        const post = sampleHybridSquadActors(ctx, timeline.durationMs, cam);
        expect(post).toHaveLength(rivals + mates);
        for (const actor of post) {
          if (actor.team === "mate") expect(actor.pose).toBe("def_hop_air");
          else expect(["def_hands_hips", "mgr_hands_head_0", "def_look_back"]).toContain(actor.pose);
        }
      }
    }
  });

  it.each([
    ["inside_box_near_post_drive", "box_open_play"],
    ["inside_box_penalty_finesse", "box_open_play"],
    ["inside_box_acrobatic_header_chip", "cross_into_box"],
    ["miss_fingertip_save", "edge_open_play"],
    ["miss_hit_the_woodwork", "edge_open_play"],
    ["miss_skied_over_the_bar", "edge_open_play"],
  ] as const)("Wave B %s has four defenders, three teammates and only the listed support lanes", (clip, layout) => {
    const spec = HYBRID_CLIP_SQUADS[clip]!;
    expect(spec).toMatchObject({ clip, layout, gimmick: null });
    expect(spec.pinnedDeviations).toBeUndefined();
    const support = {
      inside_box_near_post_drive: ["t2d_cover", "t2d_forward", "t2d_overlap"],
      inside_box_penalty_finesse: ["t2f_screen", "t2f_forward", "t2f_wide"],
      inside_box_acrobatic_header_chip: ["t2h_marker", "t2h_near", "t2h_late"],
      miss_fingertip_save: [], miss_hit_the_woodwork: [], miss_skied_over_the_bar: [],
    }[clip];
    expect(spec.framingExceptions?.map((pin) => pin.target) ?? []).toEqual(support);
    if (!support.length) expect(spec.framingExceptions).toBeUndefined();
    for (const pin of spec.framingExceptions ?? []) {
      expect(pin.wideSupport).toBeDefined();
      for (const rig of RIGS) {
        const worst = Math.max(...MODES.map(({ reducedMotion, policy }) =>
          report(spec, rig, reducedMotion, policy).c1.worstByTarget[pin.target]!));
        expect(pin.maxPx[rig] - worst).toBeLessThan(0.1);
      }
    }
    expect(spec.actors.filter((a) => a.team === "rival")).toHaveLength(4);
    expect(spec.actors.filter((a) => a.team === "mate")).toHaveLength(3);
    expect(spec.actors.every((a) => !a.offFrame && a.legs.length && a.numberSlot !== null)).toBe(true);
    if (clip !== "inside_box_near_post_drive") expect(spec.nearMiss).toBeUndefined();
    for (const rig of RIGS) {
      const timeline = getHybridBackViewTimeline(clip, rig);
      for (const { reducedMotion, policy } of MODES) {
        const r = report(spec, rig, reducedMotion, policy);
        expect(r.c7.maxHumans).toBe(7);
        expect(Object.keys(r.c4.perActorGapM)).toHaveLength(7);
        expect(r.c4.samplesBySegment.approach).toBe(timeline.contactTimeMs);
        const anchors = resolveHybridClipAnchors(timeline, reducedMotion);
        const plan = resolveCelebration({ animationId: clip, tier: timeline.outcome, startMs: anchors.wall.cut });
        if (clip.startsWith("miss_")) expect(plan).toBeNull();
        else {
          expect(plan).toMatchObject({ id: "fist_pump", startMs: anchors.wall.post });
          expect(r.c4.samples).toBe(timeline.durationMs + 1);
        }
      }
    }
  });

  it.each([
    ["tap_in_back_post", "scramble_six_yard", 3, 2, ["t1b_press", "t1b_overlap", "t1b_cover", "t1b_marker"]],
    ["tap_in_rebound_poach", "scramble_six_yard", 3, 2, ["t1p_sweep", "t1p_chaser", "t1p_press", "t1p_wing"]],
  ] as const)("Wave C %s keeps the runners apart with only the approved support lanes", (clip, layout, rivals, mates, support) => {
    const spec = HYBRID_CLIP_SQUADS[clip]!;
    expect(spec).toMatchObject({ clip, layout, gimmick: null });
    expect(spec.pinnedDeviations).toBeUndefined();
    expect(spec.framingExceptions?.map((pin) => pin.target)).toEqual(support);
    const defenders = spec.actors.filter((a) => a.team === "rival");
    const runners = spec.actors.filter((a) => a.team === "mate");
    expect(defenders).toHaveLength(rivals);
    expect(runners).toHaveLength(mates);
    expect(new Set(defenders.map((a) => a.post.goal)).size).toBe(rivals);
    expect(new Set(runners.map((a) => a.postDelayMs)).size).toBe(mates);
    for (const rig of RIGS) {
      const timeline = getHybridBackViewTimeline(clip, rig);
      const preset = resolveHybridCameraPreset(timeline);
      for (const pin of spec.framingExceptions!) {
        expect(pin.wideSupport).toBeDefined();
        const worst = Math.max(...MODES.map(({ reducedMotion, policy }) =>
          report(spec, rig, reducedMotion, policy).c1.worstByTarget[pin.target]!));
        expect(pin.maxPx[rig] - worst).toBeLessThan(0.1);
      }
      for (const { reducedMotion, policy } of MODES) {
        const r = report(spec, rig, reducedMotion, policy);
        expect(r.c7.maxHumans).toBe(rivals + mates);
        expect(r.c4.samples).toBe(timeline.durationMs + 1);
        const ctx = createHybridSquadContext(spec, timeline, reducedMotion);
        const cameraAt = (ms: number) => evaluateHybridClipCamera(preset, timeline, ctx.anchors, rig, ms, policy);
        const wide = cameraAt(0);
        const providers = harnessProviders(clip, rig, reducedMotion);
        let minGap = Infinity;
        let cropMargin = Infinity;
        for (const ms of [0, ...hybridClipTickTimesMs(timeline.durationMs)]) {
          const camera = cameraAt(ms);
          const sample = sampleHybridClipFrame(timeline, ms, reducedMotion, camera);
          const squad = sampleHybridSquadActors(ctx, ms, camera);
          const scorer = providers.strikerBox!(sample, camera, ms)!;
          const boxes = [scorer];
          // Also check the narrower 256 px review crop inside the 272 px production PAR.
          cropMargin = Math.min(cropMargin, scorer.left - 192, 448 - scorer.right);
          for (const actor of squad) {
            const box = hybridFieldActorBox(actor, camera, wide);
            if (!support.some((id) => id === actor.id)) {
              cropMargin = Math.min(cropMargin, box.left - 192, 448 - box.right);
            }
            for (const other of boxes) minGap = Math.min(minGap, hybridBoxGap(box, other));
            boxes.push(box);
          }
        }
        expect(minGap).toBeGreaterThan(0);
        expect(cropMargin).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("Wave C tap_in_goal_line_walk_in keeps all four men in the phone crop, with one approved C2 striker pin", () => {
    const spec = HYBRID_CLIP_SQUADS.tap_in_goal_line_walk_in!;
    expect(spec).toMatchObject({ layout: "breakaway", gimmick: null });
    // The side lanes of the rejected version are gone: nobody may leave the crop.
    expect(spec.framingExceptions).toBeUndefined();
    expect(spec.actors.map((a) => a.id)).toEqual(["t1w_chaser", "t1w_trailer"]);
    expect(spec.pinnedDeviations).toHaveLength(1);
    const [pin] = spec.pinnedDeviations!;
    expect(pin).toMatchObject({ constraint: "C2", target: "striker" });
    const all = RIGS.flatMap((rig) => MODES.map(({ reducedMotion, policy }) => report(spec, rig, reducedMotion, policy)));
    // Tight on both numbers, and necessary: his own box reaches the ceiling on the line.
    expect(pin!.max.t0! - Math.max(...all.map((r) => r.c2.withStrikerT0))).toBeLessThan(0.001);
    expect(pin!.max.meanPostKick! - Math.max(...all.map((r) => r.c2.withStrikerMeanPostKick))).toBeLessThan(0.001);
    expect(Math.max(...all.map((r) => r.c2.strikerOnlyMeanPostKick))).toBeGreaterThan(HYBRID_C2_CEILING.meanPostKick);
    for (const r of all) {
      expect(r.c2.squadOnlyT0).toBeLessThanOrEqual(HYBRID_C2_CEILING.t0);
      expect(r.c2.squadOnlyMeanPostKick).toBeLessThanOrEqual(HYBRID_C2_CEILING.meanPostKick);
      expect(r.c7.maxHumans).toBe(2);
      expect(r.c4.samples).toBe(1901);
    }
    // Normal motion opens under the t0 ceiling on both rigs; only the closer calm camera needs the pin.
    for (const rig of RIGS) expect(report(spec, rig, false, "hold_wide").c2.withStrikerT0).toBeLessThanOrEqual(HYBRID_C2_CEILING.t0);
  });

  it.each([
    "inside_box_near_post_drive", "inside_box_penalty_finesse", "inside_box_acrobatic_header_chip",
  ] as const)("%s keeps the runs separated at setup, contact and celebration", (clip) => {
    const spec = HYBRID_CLIP_SQUADS[clip]!;
    for (const rig of RIGS) {
      const timeline = getHybridBackViewTimeline(clip, rig);
      for (const { reducedMotion, policy } of MODES) {
        const ctx = createHybridSquadContext(spec, timeline, reducedMotion);
        for (const ms of [0, timeline.contactTimeMs, 1700]) {
          const camera = evaluateHybridClipCamera(resolveHybridCameraPreset(timeline), timeline, ctx.anchors, rig, ms, policy);
          const feet = sampleHybridSquadActors(ctx, ms, camera).map((actor) =>
            projectPitch({ xM: actor.xM, yM: 0, zM: actor.zM }, camera));
          const xs = feet.map((p) => p.screenX);
          const label = `${rig} @ ${ms}`;
          const phone = xs.filter((x) => x >= HYBRID_PAR.left && x <= HYBRID_PAR.right);
          expect(phone, label).toHaveLength(4);
          // #4's scorer takes over the right lane as the closer retreats.
          phone.push(sampleHybridClipFrame(timeline, ms, reducedMotion, camera).striker.projected.screenX);
          expect(Math.max(...phone) - Math.min(...phone), label).toBeGreaterThanOrEqual(180);
          expect(Math.max(...xs) - Math.min(...xs), label).toBeGreaterThanOrEqual(400);
          for (const [i, p] of feet.entries()) {
            for (const q of feet.slice(i + 1)) {
              expect(Math.hypot(p.screenX - q.screenX, p.screenY - q.screenY), label).toBeGreaterThanOrEqual(56);
            }
          }
        }
      }
    }
  });

  it("#4 low drive passes the flinching defender inside the Q12 window", () => {
    const spec = HYBRID_CLIP_SQUADS.inside_box_near_post_drive!;
    expect(spec.nearMiss).toMatchObject({ minM: 0.15, maxM: 0.3 });
    const id = spec.nearMiss!.actorId;
    for (const rig of RIGS) {
      const timeline = getHybridBackViewTimeline(spec.clip, rig);
      for (const { reducedMotion, policy } of MODES) {
        const r = report(spec, rig, reducedMotion, policy);
        expect(r.c4.nearMissGapM).toBeGreaterThanOrEqual(0.15);
        expect(r.c4.nearMissGapM).toBeLessThanOrEqual(0.3);
        expect(r.c4.minOtherGapM).toBeGreaterThan(r.c4.nearMissGapM!);
        const ctx = createHybridSquadContext(spec, timeline, reducedMotion);
        const t = ctx.crossAnimMs.get(id)! + ctx.anchors.strikeStopMs;
        const camera = evaluateHybridClipCamera(resolveHybridCameraPreset(timeline), timeline, ctx.anchors, rig, t, policy);
        const defender = sampleHybridSquadActors(ctx, t, camera).find((a) => a.id === id)!;
        expect(defender).toMatchObject({ team: "rival", pose: "ref_duck", face: "shock", icon: "bang" });
        // A world-space near miss can still be hidden behind the striker.
        // Keep the defender's face and shock icon to the right of both rigs.
        const sample = sampleHybridClipFrame(timeline, t, reducedMotion, camera);
        const striker = harnessProviders(spec.clip, rig, reducedMotion).strikerBox!(sample, camera, t)!;
        const x = projectPitch({ xM: defender.xM, yM: 0, zM: defender.zM }, camera).screenX;
        expect(x - striker.right).toBeGreaterThan(4);
        const ball = sampleBallFlight(timeline, t);
        expect(ball.yM).toBeLessThan(0.5);
        expect(Math.abs(ball.zM - defender.zM)).toBeLessThan(0.1);
      }
    }
  });

  it("#17 sweeps all 745 ms of the woodwork rebound, even after the ball leaves the crop", () => {
    const spec = HYBRID_CLIP_SQUADS.miss_hit_the_woodwork!;
    for (const rig of RIGS) {
      const timeline = getHybridBackViewTimeline(spec.clip, rig);
      expect(timeline.rebound?.via.at(-1)).toMatchObject({ atMs: 745, to: { xM: -18, zM: 9 } });
      for (const { reducedMotion, policy } of MODES) {
        const r = report(spec, rig, reducedMotion, policy);
        const stop = resolveHybridClipAnchors(timeline, reducedMotion).impactStopMs;
        expect(r.c4.samplesBySegment.after_impact).toBe(745 - stop);
        expect(r.c4.samples).toBe(timeline.impactAtMs + 745);
        expect(r.c4.minOtherGapM).toBeGreaterThanOrEqual(0.1);
      }
    }
    // Negative control well outside both presentation cutoffs. The final leg runs
    // from (-2, 6) to (-18, 9), crossing (-10, 7.5) after the camera cuts back.
    const blocker = { ...spec.actors[0]!, start: [-10, 7.5] as const, legs: [] };
    const blocked = runHybridClipHarness({
      spec: { ...spec, actors: [blocker] }, rig: "striker", reducedMotion: false, policy: "hold_wide",
    });
    expect(blocked.c4.perActorGapM[blocker.id]).toBeLessThan(0);
    expect(blocked.violations.some((v) => v.startsWith(`C4 ${blocker.id} gap`))).toBe(true);
  });

  it("#8 keeps both strikers under Q13 without a pin and the squad adds zero coverage", () => {
    expect(OUTSIDE_BOX_DIPPING_KNUCKLEBALL_SQUAD.pinnedDeviations).toBeUndefined();
    for (const rig of RIGS) {
      for (const { reducedMotion, policy } of MODES) {
        const r = report(OUTSIDE_BOX_DIPPING_KNUCKLEBALL_SQUAD, rig, reducedMotion, policy);
        expect(r.c2.squadOnlyT0).toBe(0);
        expect(r.c2.squadOnlyMeanPostKick).toBe(0);
        expect(r.c2.t0).toBe(r.c2.strikerOnlyT0);
        expect(r.c2.meanPostKick).toBe(r.c2.strikerOnlyMeanPostKick);
        expect(r.c2.withStrikerT0).toBeLessThanOrEqual(HYBRID_C2_CEILING.t0);
        expect(r.c2.withStrikerMeanPostKick).toBeLessThanOrEqual(HYBRID_C2_CEILING.meanPostKick);
      }
    }
  });

  it("#9 closing-pair pins and the slider exception are necessary (empty squad), tight, and the squad stays clean", () => {
    const spec = OUTSIDE_BOX_EDGE_HALF_VOLLEY_SQUAD;
    const c2 = spec.pinnedDeviations!.find((p) => p.constraint === "C2")!;
    const c3 = spec.pinnedDeviations!.find((p) => p.constraint === "C3")!;
    const slider = spec.framingExceptions!.find((e) => e.target === "gimmick_defender_2")!;
    const empty: ClipSquadSpec = { ...spec, actors: [], pinnedDeviations: undefined, framingExceptions: undefined };
    let worstT0 = 0;
    let worstMean = 0;
    let worstC3 = 0;
    for (const rig of RIGS) {
      // Necessary: the production gimmick alone breaks C1, C2 and C3 without the pins.
      const bare = runHybridClipHarness({ spec: empty, rig, reducedMotion: false, policy: "hold_wide", providers: harnessProviders(spec.clip, rig, false), clearanceStepMs: 10 });
      expect(bare.c1.worstByTarget.gimmick_defender_2).toBeGreaterThan(8.5);
      expect(bare.c2.t0).toBeGreaterThan(HYBRID_C2_CEILING.t0);
      expect(bare.c2.meanPostKick).toBeGreaterThan(HYBRID_C2_CEILING.meanPostKick);
      expect(bare.c3.worstOverlapPx).toBeGreaterThan(8);
      for (const { reducedMotion, policy } of MODES) {
        const r = report(spec, rig, reducedMotion, policy);
        expect(r.c1.worstByTarget.gimmick_defender_2).toBeLessThanOrEqual(slider.maxPx[rig]);
        expect(slider.maxPx[rig] - r.c1.worstByTarget.gimmick_defender_2!).toBeLessThan(0.5);
        // Squad + striker still hold the Q13 ceiling and never touch the target sightline.
        expect(r.c2.t0).toBeLessThanOrEqual(HYBRID_C2_CEILING.t0);
        expect(r.c2.meanPostKick).toBeLessThanOrEqual(HYBRID_C2_CEILING.meanPostKick);
        expect(r.c3.overlapTicks).toBe(0);
        expect(r.c7.maxSquadIcons).toBe(0);
        expect(r.c7.maxTotalIcons).toBeLessThanOrEqual(3);
        worstT0 = Math.max(worstT0, r.c2.withWallT0);
        worstMean = Math.max(worstMean, r.c2.withWallMeanPostKick);
        worstC3 = Math.max(worstC3, r.c3.pinnedWorstOverlapPx);
      }
    }
    expect(c2.max.t0! - worstT0).toBeGreaterThanOrEqual(0);
    expect(c2.max.t0! - worstT0).toBeLessThan(0.005);
    expect(c2.max.meanPostKick! - worstMean).toBeGreaterThanOrEqual(0);
    expect(c2.max.meanPostKick! - worstMean).toBeLessThan(0.005);
    expect(c3.max.overlapPx! - worstC3).toBeGreaterThanOrEqual(0);
    expect(c3.max.overlapPx! - worstC3).toBeLessThan(0.05);
  });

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

describe("PB05c Waves A through C: C8 determinism", () => {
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

describe("PB05c Waves A through C: C12 event parity on the hybrid anchors and tick lattice", () => {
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

  it.each([-2.2, -6])("C1 rejects a support runner straddling the phone or canvas edge at x=%s", (x) => {
    const source = HYBRID_CLIP_SQUADS.inside_box_near_post_drive!;
    const spec: ClipSquadSpec = {
      ...source,
      actors: source.actors.map((a) => a.id === "t2d_forward" ? { ...a, start: [x, 10.8], legs: [] } : a),
    };
    const r = runHybridClipHarness({ spec, rig: "striker", reducedMotion: false, policy: "hold_wide" });
    expect(r.violations.some((v) => v.startsWith("C1 t2d_forward outside support lane"))).toBe(true);
  });

  it.each([
    ["inside_box_near_post_drive", "t2d_closer"],
    ["inside_box_acrobatic_header_chip", "t2h_far"],
  ] as const)("C1 keeps the key actor in %s in the phone crop", (clip, target) => {
    const source = HYBRID_CLIP_SQUADS[clip]!;
    const spec: ClipSquadSpec = {
      ...source,
      framingExceptions: [...source.framingExceptions!, { ...source.framingExceptions![0]!, target }],
    };
    const r = runHybridClipHarness({ spec, rig: "bear", reducedMotion: false, policy: "hold_wide" });
    expect(r.violations).toContain(`C1 invalid wide support ${target}`);
  });

  it("C2: a runner parked in front of the goal mouth breaks the keeper-sightline ceiling", () => {
    const r = runHybridClipHarness({ spec: withActor("t4_runner", { start: [-0.2, 12], legs: [] }), rig: "striker", reducedMotion: false, policy: "hold_wide", clearanceStepMs: 10 });
    expect(r.violations.some((v) => v.startsWith("C2"))).toBe(true);
  });

  it("C2 / C3 pins only widen what they name, by their measured amount", () => {
    const knuckle = OUTSIDE_BOX_DIPPING_KNUCKLEBALL_SQUAD;
    const lowStriker: ClipSquadSpec = {
      ...knuckle,
      // Exercise the approved mechanism with a synthetic pin below both rigs' measured coverage.
      pinnedDeviations: [{ constraint: "C2", target: "striker", rig: "bear", max: { meanPostKick: 0.17 }, reason: "test" }],
    };
    const bear = runHybridClipHarness({ spec: lowStriker, rig: "bear", reducedMotion: false, policy: "hold_wide", providers: harnessProviders(knuckle.clip, "bear", false), clearanceStepMs: 10 });
    expect(bear.violations.some((v) => v.startsWith("C2 mean coverage with the striker"))).toBe(true);
    const human = runHybridClipHarness({ spec: lowStriker, rig: "striker", reducedMotion: false, policy: "hold_wide", providers: harnessProviders(knuckle.clip, "striker", false), clearanceStepMs: 10 });
    expect(human.c2.meanPostKick).toBeGreaterThan(0.17);
    expect(human.violations).toEqual([]);
    const volley = OUTSIDE_BOX_EDGE_HALF_VOLLEY_SQUAD;
    const lowC3: ClipSquadSpec = {
      ...volley,
      pinnedDeviations: volley.pinnedDeviations!.map((p) => (p.constraint === "C3" ? { ...p, max: { overlapPx: 8 } } : p)),
    };
    const r = runHybridClipHarness({ spec: lowC3, rig: "striker", reducedMotion: true, policy: "hold_wide", providers: harnessProviders(volley.clip, "striker", true), clearanceStepMs: 10 });
    expect(r.violations.some((v) => v.startsWith("C3 pinned closing_pair"))).toBe(true);
    // A squad actor on the target sightline still fails C3 although the closing pair is pinned.
    const blocker: ClipSquadSpec = {
      ...volley,
      actors: volley.actors.map((a) => (a.id === "t3v_cb" ? { ...a, start: [1.6, 1.2], legs: [{ from: ["start", 0], to: ["start", 1], xM: 1.6, zM: 1.2 }] } : a)),
    };
    const blocked = runHybridClipHarness({ spec: blocker, rig: "striker", reducedMotion: true, policy: "hold_wide", providers: harnessProviders(volley.clip, "striker", true), clearanceStepMs: 10 });
    expect(blocked.violations.some((v) => v.startsWith("C3 target sightline"))).toBe(true);
  });

  it("C11 guard: a rival the ball never crosses never reacts (no crossing -> holds idle, no early turn)", () => {
    const spec = withActor("t4_dm", { start: [3.6, 30], legs: [], reaction: "turn", post: { goal: "stare", miss: "stare" } });
    const squad = createHybridSquadContext(spec, getHybridBackViewTimeline(spec.clip, "striker"), false);
    expect(squad.crossAnimMs.get("t4_dm")).toBeNull();
    const r = runHybridClipHarness({ spec, rig: "striker", reducedMotion: false, policy: "hold_wide", clearanceStepMs: 10 });
    expect(r.c11.violations).toBe(0);
  });
});

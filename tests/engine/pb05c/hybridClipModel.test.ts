/**
 * PB05c S3 unit tests for the production clip model: ball track (§4.3), anchors (§4.2), the two
 * S3 camera presets (§2.1/§2.3), the generic squad sampler, the hybrid wall adapter and the
 * rear-view metadata split.
 */
import { describe, expect, it } from "vitest";
import { GOAL_ANIMATIONS, type GoalAnimationId } from "@/contracts/game";
import {
  computeAnimClockMs,
  getBackViewTimeline,
  sampleBackViewAnimation,
  type StrikerRigKind,
} from "@/engine/stage/backViewTimeline";
import * as rearPure from "@/engine/stage/gimmicks/npcRearViewPoses";
import * as spriteFactory from "@/engine/stage/gimmicks/npcSpriteFactory";
import { findHybridBallCrossingMs, HYBRID_APPROACH_OVERRIDES, HYBRID_CURL_OVERRIDES, sampleHybridBallTrack } from "@/engine/stage/hybrid/ballTrack";
import {
  evaluateHybridClipCamera,
  hybridDollyEndCamera,
  hybridReducedMotionCutMs,
  resolveHybridCameraPreset,
  solveHybridWideLens,
} from "@/engine/stage/hybrid/cameraPresets";
import { hybridClipTickTimesMs, resolveHybridClipAnchors, HYBRID_TICK_MS } from "@/engine/stage/hybrid/clipAnchors";
import {
  HYBRID_CLIP_SQUADS,
  OUTSIDE_BOX_TOP_BINS_CURLER_SQUAD,
  SCREAMER_BANANA_TRIVELA_ROCKET_SQUAD,
  SCREAMER_THUNDERBASTARD_SQUAD,
} from "@/engine/stage/hybrid/clips";
import { createHybridGimmickContext, sampleHybridGimmickHumans } from "@/engine/stage/hybrid/gimmickActors";
import { GOAL_HALF_WIDTH_M, projectPitch } from "@/engine/stage/pitchProjection";
import {
  createHybridSquadContext,
  hybridAnimMs,
  HYBRID_FLINCH_LEAD_MS,
  hybridSquadPositionAt,
  sampleHybridSquadActors,
} from "@/engine/stage/hybrid/squadSampler";
import type { ClipSquadSpec } from "@/engine/stage/hybrid/squadTypes";
import { GIMMICK_BY_ANIMATION } from "@/engine/stage/gimmicks/gimmickTypes";

const IDS = Object.keys(GOAL_ANIMATIONS) as GoalAnimationId[];
const RIGS: readonly StrikerRigKind[] = ["striker", "bear"];

describe("ballTrack (§4.3): the production ball path as one sampler", () => {
  it("equals sampleBackViewAnimation(...).ball.position on every controller tick of all 18 clips", () => {
    for (const id of IDS) {
      for (const rig of RIGS) {
        for (const rm of [false, true]) {
          const timeline = getBackViewTimeline(id, rig);
          for (const t of [0, ...hybridClipTickTimesMs(timeline.durationMs)]) {
            const legacy = sampleBackViewAnimation(id, t, rm, rig).ball.position;
            const hybrid = sampleHybridBallTrack(timeline, t, rm).position;
            const label = `${id}/${rig}/rm=${rm}/t=${t}`;
            // D2a (owner, 20 Dec 2026): curl-override clips (#7) replace ONLY the flight x; y and z
            // stay bit-identical on every tick, x outside the flight. tests/engine/pb05c/hybridCurlOverride.test.ts
            // pins the override itself.
            if (HYBRID_CURL_OVERRIDES[id] && t > timeline.flightStartMs && t < timeline.impactAtMs) {
              expect({ yM: hybrid.yM, zM: hybrid.zM }, label).toEqual({ yM: legacy.yM, zM: legacy.zM });
            } else if (HYBRID_APPROACH_OVERRIDES[id] && t < timeline.contactTimeMs) {
              // The delivery (and #2's parry on the gloves) can differ only until the striker's contact.
              // tests/engine/pb05c/hybridPassIn.test.ts pins it.
              continue;
            } else {
              expect(hybrid, label).toEqual(legacy);
            }
          }
        }
      }
    }
  });

  it("labels the segments in order and keeps the timeline visibility (hidden miss balls)", () => {
    const timeline = getBackViewTimeline("screamer_30_yard_thunderbastard", "striker");
    expect(sampleHybridBallTrack(timeline, 0, false).segment).toBe("approach");
    expect(sampleHybridBallTrack(timeline, 720, false).segment).toBe("strike_hold");
    expect(sampleHybridBallTrack(timeline, 900, false).segment).toBe("flight");
    expect(sampleHybridBallTrack(timeline, 1050, false).segment).toBe("impact_hold");
    expect(sampleHybridBallTrack(timeline, 1090, false).segment).toBe("impact_hold");
    expect(sampleHybridBallTrack(timeline, 1090, true).segment).toBe("after_impact"); // RM caps 117 -> 83 ms
    expect(sampleHybridBallTrack(timeline, 1200, false).segment).toBe("after_impact");
    const miss = getBackViewTimeline("miss_skied_over_the_bar", "striker");
    expect(sampleHybridBallTrack(miss, miss.durationMs, false).visible).toBe(false);
  });

  it("finds the flight crossing of a depth, null outside the flight", () => {
    const timeline = getBackViewTimeline("screamer_30_yard_thunderbastard", "striker");
    const t = findHybridBallCrossingMs(timeline, 20)!;
    expect(t).toBeGreaterThan(timeline.flightStartMs);
    expect(t).toBeLessThan(timeline.impactAtMs);
    expect(Math.abs(sampleHybridBallTrack(timeline, t, false).position.zM - 20)).toBeLessThan(0.2);
    expect(findHybridBallCrossingMs(timeline, 35)).toBeNull();
    expect(findHybridBallCrossingMs(timeline, -1)).toBeNull();
  });
});

describe("clip anchors (§4.2)", () => {
  it("maps the production beats for #7 and #10 (wall clock and anim clock)", () => {
    const curler = resolveHybridClipAnchors(getBackViewTimeline("outside_box_top_bins_curler", "striker"), false);
    expect(curler.wall).toEqual({ start: 0, contact: 550, flight: 600, impact: 1150, impactEnd: 1217, cut: 1330, post: 1330 });
    const thunder = getBackViewTimeline("screamer_30_yard_thunderbastard", "striker");
    const a = resolveHybridClipAnchors(thunder, false);
    expect(a.wall).toEqual({ start: 0, contact: 700, flight: 750, impact: 1000, impactEnd: 1117, cut: 1650, post: 1650 });
    expect(resolveHybridClipAnchors(thunder, true).wall.impactEnd).toBe(1083); // RM cap 83 ms
    for (const key of Object.keys(a.wall) as (keyof typeof a.wall)[]) {
      expect(a.anim[key]).toBe(computeAnimClockMs(thunder, a.wall[key], false));
    }
    // The squad freezes through both stops: flight == contact, impactEnd == impact on the anim clock.
    expect(a.anim.flight).toBe(a.anim.contact);
    expect(a.anim.impactEnd).toBe(a.anim.impact);
  });

  it("post = celebration start for goals, impact + recovery for misses", () => {
    const miss = getBackViewTimeline("miss_fingertip_save", "striker");
    const anchors = resolveHybridClipAnchors(miss, false);
    expect(anchors.goal).toBe(false);
    expect(anchors.wall.post).toBe(miss.impactAtMs + miss.impactRecoveryMs);
  });

  it("the tick lattice is the controller's running sum (not tick * 1000/60) and ends on the duration", () => {
    const ticks = hybridClipTickTimesMs(2700);
    let elapsed = 0;
    for (const t of ticks) {
      elapsed = Math.min(2700, elapsed + 1000 / 60);
      expect(t).toBe(elapsed);
    }
    expect(ticks.at(-1)).toBe(2700);
    expect(ticks[41]).not.toBe(42 * HYBRID_TICK_MS); // accumulated float differs from the product
  });
});

describe("camera presets (§2.1 lens solve, S3 subset)", () => {
  it("reproduces the §2.3 SEED lenses from z_c and the LAB-TUNED goal scale", () => {
    const t4 = solveHybridWideLens(29.5, 11.5);
    expect(t4.focalLength).toBeCloseTo(420.6, 1);
    expect(t4.gapM).toBeCloseTo(7.07, 2);
    expect(t4.camY).toBeCloseTo(3.06, 2);
    expect(t4.horizonY).toBe(158);
    const t3 = solveHybridWideLens(21, 21.76);
    expect(t3.focalLength).toBeCloseTo(720.7, 1);
    expect(t3.gapM).toBeCloseTo(12.12, 2);
    expect(t3.camY).toBeCloseTo(3.23, 2);
    expect(t3.horizonY).toBe(148);
  });

  it("derives camZ from the timeline and keeps the LAB-TUNED goal sizes (159 px / 84 px -> 123 px)", () => {
    const goalPx = (camera: Parameters<typeof projectPitch>[1]) =>
      projectPitch({ xM: GOAL_HALF_WIDTH_M, yM: 0, zM: 0 }, camera).screenX - projectPitch({ xM: -GOAL_HALF_WIDTH_M, yM: 0, zM: 0 }, camera).screenX;
    const curler = getBackViewTimeline("outside_box_top_bins_curler", "striker");
    const curlerPreset = resolveHybridCameraPreset(curler);
    const curlerWide = evaluateHybridClipCamera(curlerPreset, curler, resolveHybridClipAnchors(curler, false), "striker", 0, "hold_wide");
    expect(curlerWide.camZ).toBeCloseTo(curler.strikerContact.zM + curlerPreset.wide.gapM, 9);
    expect(Math.abs(goalPx(curlerWide) - 159)).toBeLessThanOrEqual(1); // projection rounding
    expect(curlerPreset.dolly).toBeUndefined();
    const thunder = getBackViewTimeline("screamer_30_yard_thunderbastard", "striker");
    const preset = resolveHybridCameraPreset(thunder);
    const anchors = resolveHybridClipAnchors(thunder, false);
    expect(Math.abs(goalPx(evaluateHybridClipCamera(preset, thunder, anchors, "striker", 0, "hold_wide")) - 84)).toBeLessThanOrEqual(1);
    expect(Math.abs(goalPx(hybridDollyEndCamera(preset, thunder, "striker")!) - 123)).toBeLessThanOrEqual(1);
    expect(preset.dolly!.endCamX).toBe(0.45);
    expect(preset.reactionCutAtMs).toBe(1650);
  });

  it("#10 dollies flight -> impact, holds to the cut, cuts back wide; RM follows the policy", () => {
    const thunder = getBackViewTimeline("screamer_30_yard_thunderbastard", "striker");
    const preset = resolveHybridCameraPreset(thunder);
    const at = (t: number, rm: boolean, policy: "hold_wide" | "cut") =>
      evaluateHybridClipCamera(preset, thunder, resolveHybridClipAnchors(thunder, rm), "striker", t, policy);
    expect(at(749, false, "hold_wide").presetLabel).toBe("wide");
    expect(at(875, false, "hold_wide")).toMatchObject({ presetLabel: "dolly", dollyU: 0.5 });
    const end = hybridDollyEndCamera(preset, thunder, "striker")!;
    expect(at(1000, false, "hold_wide").camZ).toBeCloseTo(end.camZ, 9);
    expect(at(1649, false, "hold_wide").camZ).toBeCloseTo(end.camZ, 9);
    expect(at(1650, false, "hold_wide").presetLabel).toBe("wide");
    for (let t = 0; t <= thunder.durationMs; t += 50) expect(at(t, true, "hold_wide").presetLabel).toBe("wide");
    const cutMs = hybridReducedMotionCutMs(preset, thunder, "striker")!;
    expect(cutMs).toBeGreaterThan(thunder.flightStartMs);
    expect(cutMs).toBeLessThan(thunder.impactAtMs);
    expect(at(cutMs - 1, true, "cut").presetLabel).toBe("wide");
    expect(at(cutMs, true, "cut")).toMatchObject({ presetLabel: "cut", camZ: end.camZ });
    expect(at(1650, true, "cut").presetLabel).toBe("wide");
  });
});

describe("squad specs and sampler", () => {
  it("Waves A through C register fifteen squads with their production gimmick ids", () => {
    expect(Object.keys(HYBRID_CLIP_SQUADS).sort()).toEqual([
      "inside_box_acrobatic_header_chip", "inside_box_near_post_drive", "inside_box_penalty_finesse",
      "miss_fingertip_save", "miss_hit_the_woodwork", "miss_skied_over_the_bar",
      "outside_box_dipping_knuckleball", "outside_box_edge_half_volley", "outside_box_top_bins_curler",
      "screamer_30_yard_thunderbastard", "screamer_banana_trivela_rocket", "screamer_bicycle_scorpion_kick",
      "tap_in_back_post", "tap_in_goal_line_walk_in", "tap_in_rebound_poach",
    ]);
    for (const spec of Object.values(HYBRID_CLIP_SQUADS) as ClipSquadSpec[]) {
      expect(spec.gimmick?.id ?? null).toBe(GIMMICK_BY_ANIMATION[spec.clip] ?? null);
      expect(new Set(spec.actors.map((actor) => actor.id)).size).toBe(spec.actors.length);
      expect(spec.actors.filter((actor) => actor.icon).length).toBeLessThanOrEqual(3);
    }
    expect(SCREAMER_THUNDERBASTARD_SQUAD.gimmick).toMatchObject({ id: "t4_linked_wall", mode: "retired" });
    expect(SCREAMER_THUNDERBASTARD_SQUAD.actors.filter((a) => a.team === "rival")).toHaveLength(7);
    expect(SCREAMER_THUNDERBASTARD_SQUAD.actors.filter((a) => a.team === "mate")).toHaveLength(5);
    expect(OUTSIDE_BOX_TOP_BINS_CURLER_SQUAD.actors.filter((a) => a.team === "rival")).toHaveLength(4);
    expect(OUTSIDE_BOX_TOP_BINS_CURLER_SQUAD.actors.filter((a) => a.team === "mate")).toHaveLength(4);
  });

  it("#6 replaces only the hybrid approach with an on-screen teammate cross", () => {
    const id = "inside_box_acrobatic_header_chip";
    const spec = HYBRID_CLIP_SQUADS[id]!;
    expect(spec.layout).toBe("cross_into_box");
    for (const rig of RIGS) {
      const timeline = getBackViewTimeline(id, rig);
      expect(sampleBackViewAnimation(id, 0, false, rig).ball.position).toEqual({ xM: -9, yM: 2.2, zM: 13 });
      expect(sampleHybridBallTrack(timeline, 0, false).position.yM).toBe(0.11);
      expect(spec.actors.some((actor) => actor.start[0] === -9 && !actor.offFrame)).toBe(false);
    }
  });

  it("#7 keeps the lab's marking pairs mirrored off the top-right target: rival goal-side and inside his man", () => {
    const pairs = [["t3_mate_post", "t3_rival_post"], ["t3_mate_left", "t3_rival_left"], ["t3_mate_right", "t3_rival_right"]] as const;
    const byId = new Map(OUTSIDE_BOX_TOP_BINS_CURLER_SQUAD.actors.map((a) => [a.id, a]));
    const end = (id: string) => byId.get(id)!.legs.at(-1) ?? { xM: byId.get(id)!.start[0], zM: byId.get(id)!.start[1] };
    for (const [mate, rival] of pairs) {
      expect(end(rival).zM, rival).toBeLessThan(end(mate).zM); // goal-side
      expect(Math.abs(end(rival).xM), rival).toBeLessThan(Math.abs(end(mate).xM)); // inside
    }
    const target = getBackViewTimeline("outside_box_top_bins_curler", "striker").ballTarget;
    expect(target.xM).toBeGreaterThan(3); // production top-RIGHT corner (lab: top-left)
    expect(end("t3_mate_post").xM).toBeLessThan(0);
  });

  it("numbers: rivals unique per team incl. the wall, teammates never carry the shipped rigs' #10", () => {
    for (const spec of Object.values(HYBRID_CLIP_SQUADS) as ClipSquadSpec[]) {
      const ctx = createHybridSquadContext(spec, getBackViewTimeline(spec.clip, "striker"), false);
      const numbers = (team: "rival" | "mate") => spec.actors.filter((a) => a.team === team).map((a) => ctx.shirtNumbers.get(a.id));
      const rivals = [...numbers("rival"), ...(spec.gimmick?.mode === "drawn" ? spec.gimmick.shirtNumbers : [])];
      expect(new Set(rivals).size).toBe(rivals.length);
      expect(numbers("mate")).not.toContain(10);
      expect(new Set(numbers("mate")).size).toBe(numbers("mate").length);
      expect([...ctx.shirtNumbers.values()].every((n) => typeof n === "number")).toBe(true);
    }
  });

  it("freezes through both hit-stops (anim clock) and never jumps when a stop ends", () => {
    const spec = SCREAMER_THUNDERBASTARD_SQUAD;
    const timeline = getBackViewTimeline(spec.clip, "striker");
    const anchors = resolveHybridClipAnchors(timeline, false);
    const lb = spec.actors.find((a) => a.id === "t4_lb")!;
    const pos = (wall: number) => hybridSquadPositionAt(lb, computeAnimClockMs(timeline, wall, false), anchors);
    expect(pos(1000)).toEqual(pos(1100)); // impact freeze
    expect(pos(700)).toEqual(pos(749)); // strike hit-stop
    const step = Math.hypot(pos(1118).xM - pos(1117).xM, pos(1118).zM - pos(1117).zM);
    expect(step).toBeLessThan(0.02);
  });

  it("rear art is drawn by anyone facing the goal in a rear pose and is never mirrored (C6 on the sample)", () => {
    let rear = 0;
    for (const spec of Object.values(HYBRID_CLIP_SQUADS) as ClipSquadSpec[]) {
      for (const rm of [false, true]) {
        const timeline = getBackViewTimeline(spec.clip, "striker");
        const ctx = createHybridSquadContext(spec, timeline, rm);
        const preset = resolveHybridCameraPreset(timeline);
        for (const t of hybridClipTickTimesMs(timeline.durationMs)) {
          const camera = evaluateHybridClipCamera(preset, timeline, ctx.anchors, "striker", t, "hold_wide");
          for (const actor of sampleHybridSquadActors(ctx, t, camera)) {
            if (actor.rearView) {
              rear += 1;
              expect(actor.mirror).toBe(false);
              expect(actor.back).toBe(true);
              expect(rearPure.NPC_REAR_VIEW_POSES as readonly string[]).toContain(actor.pose);
            }
            // A front-facing passer watches the striker until contact.
            const delivery = HYBRID_APPROACH_OVERRIDES[spec.clip];
            const passer = delivery?.pose === "pass" && delivery.passerId === actor.id && t < ctx.anchors.wall.contact;
            // A teammate watches the goal until his own celebration starts (#3 starts it on the impact).
            const own = spec.actors.find((a) => a.id === actor.id)!;
            const celebrates = t >= ctx.anchors.wall.impact && ctx.anchors.anim.post + own.postDelayMs <= hybridAnimMs(ctx.anchors, t, timeline);
            if (actor.team === "mate" && t < ctx.anchors.wall.post && !passer && !celebrates) expect(actor.back, `${actor.id}@${t}`).toBe(true);
          }
        }
      }
    }
    expect(rear).toBeGreaterThan(500);
  });

  it.each([
    ["#10 right centre-back", SCREAMER_THUNDERBASTARD_SQUAD],
    ["#12 closer (owner Q12)", SCREAMER_BANANA_TRIVELA_ROCKET_SQUAD],
  ] as const)("%s near miss: hunch 2 ticks early, duck + shock on the pass, then scramble and turn", (_label, spec) => {
    const id = spec.nearMiss!.actorId;
    for (const rm of [false, true]) {
      const timeline = getBackViewTimeline(spec.clip, "striker");
      const ctx = createHybridSquadContext(spec, timeline, rm);
      const preset = resolveHybridCameraPreset(timeline);
      const crossAnim = ctx.crossAnimMs.get(id)!;
      // Before contact... anim == wall; after the strike stop, wall = anim + 50.
      const wallOf = (anim: number) => anim + ctx.anchors.strikeStopMs;
      const at = (wall: number) => {
        const camera = evaluateHybridClipCamera(preset, timeline, ctx.anchors, "striker", wall, "hold_wide");
        return sampleHybridSquadActors(ctx, wall, camera).find((a) => a.id === id)!;
      };
      expect(at(wallOf(crossAnim - HYBRID_FLINCH_LEAD_MS - HYBRID_TICK_MS)).pose).toBe("def_ready");
      const hunch = at(wallOf(crossAnim - HYBRID_TICK_MS));
      expect(hunch.pose).toBe("ref_duck");
      expect(hunch.squash).toEqual(rm ? [0, 0] : [1, -1]);
      expect(at(wallOf(crossAnim + 1))).toMatchObject({ pose: "ref_duck", face: "shock", icon: "bang", squash: [0, 0] });
      // Static through the pass: still on the spot he held at the strike.
      expect(at(wallOf(crossAnim + 1)).xM).toBe(hybridSquadPositionAt(spec.actors.find((a) => a.id === id)!, ctx.anchors.anim.flight, ctx.anchors).xM);
      expect(at(1500)).toMatchObject({ pose: "def_look_back", back: true, rearView: true });
    }
  });

  it("outcome-aware post: goal -> mates celebrate, rivals slump", () => {
    const spec = SCREAMER_THUNDERBASTARD_SQUAD;
    const timeline = getBackViewTimeline(spec.clip, "striker");
    const ctx = createHybridSquadContext(spec, timeline, true);
    const camera = evaluateHybridClipCamera(resolveHybridCameraPreset(timeline), timeline, ctx.anchors, "striker", 2690, "hold_wide");
    const actors = sampleHybridSquadActors(ctx, 2690, camera);
    for (const actor of actors) {
      if (actor.team === "mate") expect(["def_hop_air", "def_hop_load"]).toContain(actor.pose);
      else expect(["def_hands_hips", "mgr_hands_head_0", "mgr_hands_head_1", "def_look_back"]).toContain(actor.pose);
    }
  });
});

describe("hybrid wall adapter (t3_free_kick_wall)", () => {
  it("keeps production positions and timing, caps the hop only on the slots the curler passes over", () => {
    const timeline = getBackViewTimeline("outside_box_top_bins_curler", "striker");
    const ctx = createHybridGimmickContext(timeline, OUTSIDE_BOX_TOP_BINS_CURLER_SQUAD.gimmick);
    // Slots under the PRODUCTION ball line. D2a: the hybrid curler now passes right of the wall, but
    // the cap is kept so the wall (and its Q13a coverage pin) draws exactly as before (gimmickActors.ts).
    expect([...ctx.cappedSlots].sort()).toEqual([2, 3]);
    const camera = { camX: 0, camY: 3.1, camZ: 33.1, focalLength: 720.7, horizonY: 154, presetLabel: "wide" as const, dollyU: 0 };
    let jumped = 0;
    for (let t = 0; t <= timeline.durationMs; t += 1) {
      const anim = computeAnimClockMs(timeline, t, false);
      const humans = sampleHybridGimmickHumans(ctx, t, anim, camera.camZ, false, 42, camera);
      expect(humans).toHaveLength(5);
      humans.forEach((human, index) => {
        expect(human.zM).toBe(index < 4 ? 11.35 : 10.45);
        if (index >= 2 && index < 4) expect(human.pose).not.toBe("def_hop_air");
        if (index < 2 && human.pose === "def_hop_air") jumped += 1;
        if (human.rearView) expect(human.mirror).toBe(false);
      });
    }
    expect(jumped).toBeGreaterThan(0); // the outer slots still jump
  });

  it("draws nothing for the retired #10 linked wall", () => {
    const timeline = getBackViewTimeline("screamer_30_yard_thunderbastard", "striker");
    const ctx = createHybridGimmickContext(timeline, SCREAMER_THUNDERBASTARD_SQUAD.gimmick);
    const camera = { camX: 0, camY: 3, camZ: 36, focalLength: 420, horizonY: 158, presetLabel: "wide" as const, dollyU: 0 };
    expect(sampleHybridGimmickHumans(ctx, 900, 850, 36, false, 42, camera)).toEqual([]);
  });
});

describe("rear-view metadata split (pure module, re-exported by npcSpriteFactory)", () => {
  it("npcSpriteFactory re-exports the very same objects", () => {
    expect(spriteFactory.NPC_REAR_VIEW_POSES).toBe(rearPure.NPC_REAR_VIEW_POSES);
    expect(spriteFactory.NPC_REAR_VIEW_HEIGHT_PX).toBe(rearPure.NPC_REAR_VIEW_HEIGHT_PX);
    expect(spriteFactory.hasNpcRearView).toBe(rearPure.hasNpcRearView);
    expect(spriteFactory.npcRearViewHeightKey).toBe(rearPure.npcRearViewHeightKey);
    expect(rearPure.NPC_REAR_VIEW_POSES).toEqual([
      "def_ready", "def_close_run_0", "def_close_run_1", "def_look_back",
      "def_shoot_plant", "def_shoot_swing", "def_shoot_contact", "def_shoot_follow",
    ]);
  });
});

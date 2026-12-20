import { describe, expect, it } from "vitest";

import { GOAL_ANIMATION_LIST, type GoalAnimationId, type GoalOutcome } from "@/contracts/game";
import { STRIKER_CAM_GAP_M } from "@/engine/stage/backViewCamera";
import {
  getBackViewTimeline,
  sampleBackViewAnimation,
  sampleBallFlight,
  STATIC_REACTION_DELAY_MS,
  STRIKER_PX_PER_M,
  warpBallFlightT,
  type StrikerRigKind,
} from "@/engine/stage/backViewTimeline";
import {
  createCelebrationSampleScratch,
  resolveCelebration,
  sampleGenericCelebration,
} from "@/engine/stage/celebrationPlan";
import { rollStadiumCatCameo } from "@/engine/stage/gimmicks/gimmickSolver";
import {
  GIMMICK_BY_ANIMATION,
  type GimmickId,
  type KeeperGimmickPoseId,
  type NpcRole,
  type PropKind,
  type ShockIconId,
} from "@/engine/stage/gimmicks/gimmickTypes";
import {
  createGimmickSampleScratch,
  resolveGimmickTimings,
  sampleGimmicks,
} from "@/engine/stage/gimmicks/sampleGimmicks";

const tickMs = 1000 / 60;
const animations = GOAL_ANIMATION_LIST.map(({ id }) => id);
const rigs = ["striker", "bear"] as const;
const goalDollies = animations.filter((id) => {
  const timeline = getBackViewTimeline(id);
  return timeline.camera.mode === "dolly" && timeline.outcome !== "miss";
});
const requiredDollies: GoalAnimationId[] = [
  "screamer_30_yard_thunderbastard",
  "screamer_bicycle_scorpion_kick",
  "screamer_banana_trivela_rocket",
  "half_field_center_circle_lob",
  "half_field_halfway_meteor_strike",
  "half_field_no_look_rabona_wonder",
];

describe("PB05b motion", () => {
  const shakeCaps = {
    tap_in: [1, 1],
    inside_box: [2, 1],
    outside_box: [3, 2],
    screamer: [5, 4],
    half_field: [6, 5],
    miss: [3, 2],
  } as const satisfies Record<GoalOutcome, readonly [number, number]>;

  it.each(["roll", "drive", "curl", "dip", "lob", "skied"] as const)(
    "warps %s monotonically with fixed endpoints",
    (type) => {
      expect(warpBallFlightT(type, 0)).toBe(0);
      let previous = 0;
      for (let step = 1; step <= 1000; step += 1) {
        const warped = warpBallFlightT(type, step / 1000);
        expect(warped).toBeGreaterThanOrEqual(previous);
        previous = warped;
      }
      expect(previous).toBe(1);
    },
  );

  it("preserves the six authored goal dollies", () => {
    expect(goalDollies).toEqual(expect.arrayContaining(requiredDollies));
  });

  it.each(goalDollies)("cuts the reduced-motion camera with at least 8 m of clearance for %s", (id) => {
    for (const rig of rigs) {
      const timeline = getBackViewTimeline(id, rig);
      if (timeline.camera.mode !== "dolly") throw new Error(`Expected a dolly for ${id}`);
      const { endZM } = timeline.camera;
      const cutTick = Array.from({ length: Math.floor(timeline.impactAtMs / tickMs) + 1 }, (_, tick) =>
        sampleBackViewAnimation(id, tick * tickMs, true, rig)
      ).find((sample) => sample.camera.camZ === endZM);
      expect(cutTick, `${id}, ${rig}`).toBeDefined();
      // In the back-view coordinates the ball is ahead of the camera at a smaller z.
      expect(endZM - cutTick!.ball.position.zM).toBeGreaterThanOrEqual(8);
    }
  });

  it.each(animations)("holds the shake caps for %s at 60 Hz", (id) => {
    for (const rig of rigs) {
      const timeline = getBackViewTimeline(id, rig);
      const [xCap, yCap] = shakeCaps[timeline.outcome];
      let peakX = 0;
      let peakY = 0;
      let reducedPeak = 0;
      for (let tick = 0; tick <= Math.ceil(timeline.durationMs / tickMs); tick += 1) {
        const camera = sampleBackViewAnimation(id, tick * tickMs, false, rig).camera;
        const reduced = sampleBackViewAnimation(id, tick * tickMs, true, rig).camera;
        peakX = Math.max(peakX, Math.abs(camera.shakeOffsetX));
        peakY = Math.max(peakY, Math.abs(camera.shakeOffsetY));
        reducedPeak = Math.max(reducedPeak, Math.abs(reduced.shakeOffsetX), Math.abs(reduced.shakeOffsetY));
      }
      expect(peakX).toBeLessThanOrEqual(xCap);
      expect(peakY).toBeLessThanOrEqual(yCap);
      expect(reducedPeak).toBe(0);
    }
  });

  it.each(animations)("keeps the authored ball flight endpoints for %s", (id) => {
    for (const rig of rigs) {
      const timeline = getBackViewTimeline(id, rig);
      expect(sampleBallFlight(timeline, timeline.flightStartMs)).toEqual(timeline.ballStart);
      expect(sampleBallFlight(timeline, timeline.impactAtMs)).toEqual(timeline.ballTarget);
    }
  });

  it.each(animations.filter((id) => {
    const timeline = getBackViewTimeline(id);
    return timeline.camera.mode === "dolly" && timeline.outcome === "miss";
  }))("keeps the reduced-motion camera locked for dolly miss %s", (id) => {
    const timeline = getBackViewTimeline(id);
    for (let tick = 0; tick <= Math.ceil(timeline.durationMs / tickMs); tick += 1) {
      const { camera, striker } = sampleBackViewAnimation(id, tick * tickMs, true);
      expect(camera.camZ).toBe(striker.position.zM + STRIKER_CAM_GAP_M);
    }
  });
});

const expectedGimmicks = {
  outside_box_top_bins_curler: "t3_free_kick_wall",
  outside_box_edge_half_volley: "t3_closing_pair",
  outside_box_dipping_knuckleball: "t3_led_cameraman",
  screamer_30_yard_thunderbastard: "t4_linked_wall",
  screamer_bicycle_scorpion_kick: "t4_pigeons_flash",
  screamer_banana_trivela_rocket: "t4_drone_flash",
  half_field_center_circle_lob: "t5_off_his_line",
  half_field_halfway_meteor_strike: "t5_wind_blast",
  half_field_no_look_rabona_wonder: "t5_wind_blast",
} as const satisfies Partial<Record<GoalAnimationId, GimmickId>>;

function gimmickPlan(id: GoalAnimationId, rig: StrikerRigKind = "striker") {
  const timeline = getBackViewTimeline(id, rig);
  const { contactTimeMs, flightStartMs, impactAtMs, freezeFrameMs, durationMs, camera } = timeline;
  return resolveGimmickTimings(
    id, contactTimeMs, flightStartMs, impactAtMs, freezeFrameMs,
    camera.mode === "dolly" ? camera.reactionCutAtMs : impactAtMs + STATIC_REACTION_DELAY_MS,
    durationMs, { flightStartMs, impactAtMs, sampleAtMs: (ms) => sampleBallFlight(timeline, ms) },
  );
}

const gimmickClips = Object.keys(expectedGimmicks) as (keyof typeof expectedGimmicks)[];
type GimmickExpectations = {
  actors: Partial<Record<NpcRole, number>>;
  props?: PropKind[];
  icons?: ShockIconId[];
  keeperPoses?: KeeperGimmickPoseId[];
  led?: "TOP BINS!" | "WHAT A HIT!";
  keeperCam?: boolean;
  fireworks?: boolean;
};
const expectedSamples = {
  outside_box_top_bins_curler: { actors: { defender: 4, excluder: 1 }, icons: ["bang"], led: "TOP BINS!" },
  outside_box_edge_half_volley: { actors: { defender: 3 }, icons: ["bang", "dazed"] },
  outside_box_dipping_knuckleball: { actors: { cameraman: 1 }, icons: ["bang"], led: "WHAT A HIT!" },
  screamer_30_yard_thunderbastard: { actors: { defender: 6, manager: 1 }, icons: ["bang", "dazed", "sweat"] },
  screamer_bicycle_scorpion_kick: { actors: { pigeon: 5, photographer: 3 }, props: ["flash_glint"], icons: ["bang"] },
  screamer_banana_trivela_rocket: { actors: { drone: 1, photographer: 3 }, props: ["flash_glint"], icons: ["bang"] },
  half_field_center_circle_lob: {
    actors: { cat: 1 },
    props: ["bottle"],
    icons: ["double_bang"],
    keeperPoses: ["drink_0", "panic_turn", "tumble_net", "tangled_net_0"],
    keeperCam: true,
  },
  half_field_halfway_meteor_strike: {
    actors: { referee: 1, cat: 1 },
    props: ["yellow_card"],
    icons: ["question"],
    keeperPoses: ["brace_wind", "blown_back", "tangled_net_0"],
    fireworks: true,
  },
  half_field_no_look_rabona_wonder: { actors: { referee: 1, cat: 1 }, fireworks: true },
} satisfies Record<keyof typeof expectedGimmicks, GimmickExpectations>;

describe("PB05b gimmicks", () => {
  it("matches the nine assignments in §B.4 and omits Tier 1–2 and miss clips", () => {
    expect(GIMMICK_BY_ANIMATION).toEqual(expectedGimmicks);
  });

  it.each(gimmickClips)("samples the authored gimmick beats for %s", (id) => {
    const plan = gimmickPlan(id)!;
    const out = createGimmickSampleScratch();
    const expected: GimmickExpectations = expectedSamples[id];
    const actorPeaks: Partial<Record<NpcRole, number>> = {};
    const props = new Set<PropKind>();
    const icons = new Set<ShockIconId>();
    const keeperPoses = new Set<KeeperGimmickPoseId>();
    const leds = new Set<string>();
    let keeperCam = false;
    let fireworks = false;
    let confetti = false;
    for (let tick = 0; tick <= Math.ceil(plan.durationMs / tickMs); tick += 1) {
      const ms = tick * tickMs;
      const { animClockMs, camera } = sampleBackViewAnimation(id, ms);
      sampleGimmicks(plan, ms, animClockMs, camera.camZ, false, 0, true, false, out);
      expect(out.gimmickId).toBe(expectedGimmicks[id]);

      const counts: Partial<Record<NpcRole, number>> = {};
      for (let index = 0; index < out.actorCount; index += 1) {
        const { role, icon, zM, behindGoal } = out.actors[index]!;
        expect(behindGoal).toBe(zM < 0);
        counts[role] = (counts[role] ?? 0) + 1;
        actorPeaks[role] = Math.max(actorPeaks[role] ?? 0, counts[role]);
        if (icon) icons.add(icon);
      }
      for (let index = 0; index < out.propCount; index += 1) props.add(out.props[index]!.kind);
      if (out.keeperOverride.active) {
        keeperPoses.add(out.keeperOverride.pose);
        expect(out.keeperOverride.inNet).toBe(out.keeperOverride.position.zM < -0.15);
        if (out.keeperOverride.icon) icons.add(out.keeperOverride.icon);
      }
      if (out.ledOverrideText) leds.add(out.ledOverrideText);
      if (out.keeperCam.active) {
        keeperCam = true;
        expect(ms).toBeGreaterThanOrEqual(150);
        expect(ms).toBeLessThanOrEqual(plan.impactAtMs - 600);
      }
      fireworks ||= out.fireworksEnabled;
      confetti ||= out.confettiActive;

      sampleGimmicks(plan, ms, animClockMs, camera.camZ, false, 0, true, true, out);
      expect(out).toMatchObject({
        actorCount: 0, propCount: 0, cueCount: 0, ledOverrideText: null,
        keeperOverride: { active: false }, keeperCam: { active: false },
      });
    }
    expect(actorPeaks).toEqual(expected.actors);
    expect([...props].sort()).toEqual([...(expected.props ?? [])].sort());
    expect([...icons]).toEqual(expect.arrayContaining(expected.icons ?? []));
    if (expected.keeperPoses) {
      expect([...keeperPoses]).toEqual(expect.arrayContaining(expected.keeperPoses));
    } else {
      expect(keeperPoses.size).toBe(0);
    }
    expect([...leds]).toEqual(expected.led ? [expected.led] : []);
    expect(keeperCam).toBe(expected.keeperCam ?? false);
    expect(fireworks).toBe(expected.fireworks ?? false);
    expect(confetti).toBe(expected.fireworks ?? false);
  });

  it("rolls the stadium cat deterministically at 12.5% ± 1 percentage point", () => {
    const animationId = "half_field_center_circle_lob";
    const seeds = Array.from({ length: 10_000 }, (_, seed) => seed);
    const first = seeds.map((seed) => rollStadiumCatCameo(animationId, seed));
    expect(seeds.map((seed) => rollStadiumCatCameo(animationId, seed))).toEqual(first);
    const rate = first.filter(Boolean).length / seeds.length;
    expect(rate).toBeGreaterThanOrEqual(0.115);
    expect(rate).toBeLessThanOrEqual(0.135);
  });

  it.each(animations)("allows a forced cat cameo only for Half Field Shots, including %s", (id) => {
    expect(rollStadiumCatCameo(id, 0, true)).toBe(id.startsWith("half_field_"));
  });
});

describe("generic celebration samples", () => {
  function sample(id: GoalAnimationId, ms: number, x = 320, reducedMotion = false) {
    const startMs = 2000;
    const plan = resolveCelebration({ animationId: id, tier: getBackViewTimeline(id).outcome, startMs });
    const out = createCelebrationSampleScratch();
    const active = sampleGenericCelebration(plan, startMs + ms, x, reducedMotion, out);
    expect(active).toBe(true);
    return out;
  }

  it("turns backward through inversion once and recoils upright on the original cue", () => {
    const id = "screamer_30_yard_thunderbastard";
    const frames = Array.from({ length: 61 }, (_, i) => sample(id, i * 1000 / 60));
    const angles = frames.map((s) => s.backflipDegrees);
    expect(angles[0]).toBe(0);
    expect(angles).toEqual([...angles].sort((a, b) => a - b));
    expect(new Set(angles).size).toBeGreaterThanOrEqual(11);
    expect(angles.slice(16, 18)).toEqual([180, 180]);
    expect(sample(id, 449).cueKey).toBeNull();
    expect(sample(id, 450)).toMatchObject({
      backflipDegrees: 360, liftM: 0, emitLandingDust: true, cueKey: "celeb_cheer", cueId: "cheer_swell",
    });
    expect(sample(id, 533)).toMatchObject({ frameId: "celebrate_jump", smashZoom: true, backflipDegrees: 360 });
    for (const ms of [0, 117, 283, 450, 533, 1000]) {
      expect(sample(id, ms, 320, true)).toMatchObject({
        backflipFrame: null, backflipDegrees: 0, smashZoom: false, emitLandingDust: false,
      });
    }
  });

  it("loads, hops, and lands the fist pump", () => {
    const id = "tap_in_back_post";
    expect(sample(id, 0)).toMatchObject({ celebrationId: "fist_pump", cueId: "cheer_swell", envelope: "c3" });
    expect(sample(id, 166).liftM).toBeCloseTo(0.12);
    expect(sample(id, 250).emitLandingDust).toBe(true);
    expect(sample(id, 416).liftM).toBeCloseTo(0.12);
  });

  it.each([
    "outside_box_top_bins_curler",
    "outside_box_dipping_knuckleball",
    "outside_box_edge_half_volley",
  ] as const)("%s drops onto both knees, brakes and rises on the original cues", (id) => {
    for (const x of [280, 360]) {
      const at = (ms: number) => sample(id, ms, x);
      expect([at(0).frameId, at(83).frameId]).toEqual(["run_0", "run_1"]);
      expect(at(165).cueKey).toBeNull();
      expect(at(166)).toMatchObject({ kneeSlideFrame: "load", cueKey: "celeb_slide", cueId: "turf_slide" });
      const slide = Array.from({ length: 22 }, (_, i) => at(250 + i * 20));
      expect(slide[0]!.kneeSlideFrame).toBe("touch");
      expect(new Set(slide.slice(0, -1).map(s => s.kneeSlideFrame))).toEqual(new Set(["touch", "lean_a", "lean_b"]));
      const distance = slide.map(s => Math.abs(s.lateralOffsetM));
      const steps = distance.slice(1).map((d, i) => d - distance[i]!);
      expect(steps.every(d => d > 0)).toBe(true);
      expect(steps).toEqual([...steps].sort((a, b) => b - a));
      expect(at(669).cueKey).toBeNull();
      expect(at(670)).toMatchObject({ kneeSlideFrame: "stop", emitSlideSpray: false, cueKey: "celeb_cheer", cueId: "cheer_swell" });
      expect(at(750).kneeSlideFrame).toBe("plant");
      expect(at(805).kneeSlideFrame).toBe("rise");
      expect(at(970)).toMatchObject({ kneeSlideFrame: "arms_up", liftM: 0, lateralOffsetM: at(670).lateralOffsetM });
      for (let ms = 0; ms <= 970; ms += 10) {
        expect(at(ms).frameId).not.toBe("bicycle_land");
        expect(sample(id, ms, x, true)).toMatchObject({ lateralOffsetM: 0, liftM: 0, emitSlideSpray: false, envelope: null });
      }
    }
  });

  it.each([214, 280, 320, 360, 426])("keeps the knee slide in the PAR from x=%i", (x) => {
    const id = "outside_box_top_bins_curler";
    const start = sample(id, 0, x);
    expect(start.celebrationId).toBe("knee_slide");
    expect(Math.abs(start.lateralOffsetM)).toBe(0);
    expect(sample(id, 166, x).cueId).toBe("turf_slide");
    expect(sample(id, 300, x).emitSlideSpray).toBe(true);
    const endpoint = sample(id, 970, x).lateralOffsetM;
    expect(Math.sign(endpoint)).toBe(x <= 320 ? 1 : -1);
    for (let tick = 0; tick * tickMs <= 970; tick += 1) {
      const projectedX = x + sample(id, tick * tickMs, x).lateralOffsetM * STRIKER_PX_PER_M;
      expect(projectedX).toBeGreaterThanOrEqual(214);
      expect(projectedX).toBeLessThanOrEqual(426);
    }
  });

  it.each([
    ["screamer_30_yard_thunderbastard", "acrobatic_backflip", 550],
    ["screamer_bicycle_scorpion_kick", "power_roar", 267],
    ["screamer_banana_trivela_rocket", "power_roar", 267],
  ] as const)("uses a smash zoom for %s only in full motion", (id, celebrationId, ms) => {
    expect(sample(id, 0)).toMatchObject({ celebrationId, smashZoom: false });
    expect(sample(id, ms)).toMatchObject({ celebrationId, smashZoom: true });
    expect(sample(id, ms, 320, true).smashZoom).toBe(false);
  });

  it("adds confetti to the cold shrug and leads the rabona with swagger", () => {
    const rabona = "half_field_no_look_rabona_wonder";
    expect(sample("half_field_center_circle_lob", 0)).toMatchObject({
      celebrationId: "cold_shrug_arms_wide", frameId: "celebrate_point", confettiActive: true,
    });
    expect(sample(rabona, 0)).toMatchObject({ frameId: "swagger_0", confettiActive: true });
    expect(sample(rabona, 167)).toMatchObject({ frameId: "swagger_1", fireworkSlot: -1 });
    expect(sample(rabona, 334)).toMatchObject({ frameId: "celebrate_point", confettiActive: true });
  });
});

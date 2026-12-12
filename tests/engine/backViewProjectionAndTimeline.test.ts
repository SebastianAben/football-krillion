// @vitest-environment node

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GOAL_ANIMATION_LIST } from "@/contracts/game";
import { ANIMATION_TIMELINES } from "@/engine/stage/animationTimeline";
import { BACKVIEW_STAGE_ASSETS } from "@/engine/stage/assetManifest";
import {
  createBackViewCamera,
  sampleBackViewCameraZ,
  STRIKER_CAM_GAP_M,
} from "@/engine/stage/backViewCamera";
import {
  BACKVIEW_ANIMATION_TIMELINES,
  computeKeeperOverlapRatio,
  estimateKeeperScreenBBox,
  OPTION_A_CONTACT_BOOT_DX,
  estimateStrikerOccluderBands,
  getBackViewTimeline,
  getKeeperDiveTiming,
  sampleBackViewAnimation,
  type BackViewStrikerPose,
  type StrikerAnimPhase,
} from "@/engine/stage/backViewTimeline";
import {
  PADDED_BEAR_CANVAS,
  PADDED_STRIKER_CANVAS,
  composeArticulatedPoseWithMeta,
  getStrikerPoseCyclesForRig,
  segmentActorBuffer,
} from "@/engine/stage/articulatedPixelRig";
import { decodeShippedRgbaPng } from "./decodeTestPng";
import {
  BOX_Z_M,
  CENTER_CIRCLE_R_M,
  computeBackdropOffsetY,
  GOAL_HALF_WIDTH_M,
  GOAL_HEIGHT_M,
  HALFWAY_Z_M,
  PENALTY_ARC_R_M,
  PENALTY_SPOT_Z_M,
  projectPitch,
  selectBallSizePx,
  selectKeeperSizeBucket,
  SIX_YARD_Z_M,
} from "@/engine/stage/pitchProjection";
import { SYNTHETIC_FIXTURE_SKINS } from "@/repositories/local/syntheticFixtures";

const TICK_MS = 1000 / 60;

// The Appendix A silhouettes approximate each sprite with head, torso and legs.
const STRIKER_SILHOUETTES = {
  human: [[0, 16, 7], [16, 52, 14], [52, 96, 10]],
  bear: [[0, 18, 10], [18, 56, 20], [56, 96, 14]],
} as const;

describe("back-view projection", () => {
  it("projects the goal line and both post bases to the same pixel row at every depth", () => {
    for (let quarterMetre = 32; quarterMetre <= 248; quarterMetre++) {
      for (const camX of [-1.5, 0, 2]) {
        const cam = { ...createBackViewCamera(), camX, camZ: quarterMetre / 4 };
        const goalLine = projectPitch({ xM: 0, yM: 0, zM: 0 }, cam);
        for (const xM of [-GOAL_HALF_WIDTH_M, GOAL_HALF_WIDTH_M]) {
          const post = projectPitch({ xM, yM: 0, zM: 0 }, cam);
          expect(post.visible).toBe(true);
          expect(post.screenY).toBe(goalLine.screenY);
          expect(Number.isInteger(post.screenX)).toBe(true);
          expect(Number.isInteger(post.screenY)).toBe(true);
        }
      }
    }
  });

  it("orders the pitch landmarks and culls geometry inside the near plane", () => {
    const cam = createBackViewCamera();
    const groundAt = (zM: number) => projectPitch({ xM: 0, yM: 0, zM }, cam);
    expect([0, SIX_YARD_Z_M, 11, BOX_Z_M].map((zM) => groundAt(zM).screenY))
      .toEqual([222, 235, 258, 309]);
    expect(groundAt(cam.camZ - 0.5).visible).toBe(true);
    for (const zM of [cam.camZ - 0.49, cam.camZ, cam.camZ + 1]) {
      expect(groundAt(zM)).toMatchObject({ visible: false, scale: 0 });
    }
  });

  it("selects drawn keeper and ball sizes across the pitch", () => {
    expect([58, 37, 26, 19, 11, 8].map((depth) => selectKeeperSizeBucket(400 / depth)))
      .toEqual([14, 20, 30, 44, 68, 96]);
    expect([8, 9, 12, 16, 20, 60].map((depth) => selectBallSizePx(400 / depth)))
      .toEqual([16, 12, 9, 7, 5, 5]);
    expect([14.99, 15, 29.99, 30].map((depth) => computeBackdropOffsetY(depth)))
      .toEqual([2, 1, 1, 0]);
  });

  it("clamps scripted camera progress and holds reduced-motion framing until the cut", () => {
    expect(sampleBackViewCameraZ(38, 18, -1, false)).toBe(38);
    expect(sampleBackViewCameraZ(38, 18, 0.5, false)).toBe(28);
    expect(sampleBackViewCameraZ(38, 18, 2, false)).toBe(18);
    expect(sampleBackViewCameraZ(38, 18, 0.99, true)).toBe(38);
    expect(sampleBackViewCameraZ(38, 18, 1, true)).toBe(18);
  });
});

describe("back-view animation timelines", () => {
  const strikeBands = {
    tap_in: [3.2, 4.8],
    inside_box: [10.5, 13.5],
    outside_box: [19.5, 22.5],
    screamer: [27, 32],
    half_field: [50, 52.5],
  } as const;

  it("covers every animation ID once", () => {
    expect(Object.keys(BACKVIEW_ANIMATION_TIMELINES).sort())
      .toEqual(GOAL_ANIMATION_LIST.map(({ id }) => id).sort());
  });

  it.each(GOAL_ANIMATION_LIST)("$id preserves timing and has the correct run-up, framing and FX", (metadata) => {
    const { id, outcome, durationMs, impactAtMs } = metadata;
    const timeline = BACKVIEW_ANIMATION_TIMELINES[id];
    const legacy = ANIMATION_TIMELINES[id];
    expect(timeline).toMatchObject({
      id, durationMs, impactAtMs, outcome,
      contactTimeMs: legacy.contactTimeMs,
      freezeFrameMs: legacy.freezeFrameMs,
      strikeHitStopMs: legacy.strikeHitStopMs,
      strikeImpactFrameMs: legacy.strikeImpactFrameMs,
      parry: legacy.parry,
      netPreset: legacy.netPreset,
      netDelayMs: legacy.netDelayMs,
      slowMotionMs: legacy.slowMotionMs,
      shakeTrauma: legacy.shakeTrauma,
      trailStyle: legacy.trailStyle,
      christmasSpecialFx: legacy.christmasSpecialFx,
    });

    const start = sampleBackViewAnimation(id, 0);
    const contact = sampleBackViewAnimation(id, timeline.contactTimeMs);
    const impact = sampleBackViewAnimation(id, impactAtMs);
    expect(start.camera.camZ - start.striker.position.zM).toBeCloseTo(STRIKER_CAM_GAP_M);
    expect(contact.camera.camZ - contact.striker.position.zM).toBeCloseTo(STRIKER_CAM_GAP_M);
    expect(impact.ball.position).toEqual(timeline.ballTarget);
    expect(impact.impactTriggered).toBe(true);
    expect(sampleBackViewAnimation(id, durationMs).completed).toBe(true);
    if (outcome !== "miss") {
      // The strike happens inside the tier band. The revision spec's distance-driven run-ups
      // (§C.3) start up to 3.9 m further back, and the walk-in strolls to the goal line (§B).
      const [minZ, maxZ] = id === "tap_in_goal_line_walk_in" ? [0.6, 1.2] : strikeBands[outcome];
      expect(contact.striker.position.zM).toBeGreaterThanOrEqual(minZ);
      expect(contact.striker.position.zM).toBeLessThanOrEqual(maxZ);
      expect(start.striker.position.zM).toBeGreaterThanOrEqual(contact.striker.position.zM);
      expect(start.striker.position.zM - contact.striker.position.zM).toBeLessThanOrEqual(3.9);
    }
    if (outcome === "screamer") expect(impact.camera.camZ).toBe(18);
    if (outcome === "half_field") {
      // Lob / meteor / rabona approaches start 0.99 / 0.60 / 0.41 m behind contact (§C.3).
      const startDepthByVariant = { 1: 60.19, 2: 59.9, 3: 59.51 };
      expect(start.camera.camZ).toBeCloseTo(startDepthByVariant[metadata.variant]);
      expect(impact.camera.camZ).toBe(16);
    }
  });

  it.each(GOAL_ANIMATION_LIST)("$id frames the tier's pitch landmarks", ({ id, outcome }) => {
    const { camera, striker } = sampleBackViewAnimation(id, 0);
    const mouthAt = (cam: typeof camera) =>
      projectPitch({ xM: GOAL_HALF_WIDTH_M, yM: 0, zM: 0 }, cam).screenX -
      projectPitch({ xM: -GOAL_HALF_WIDTH_M, yM: 0, zM: 0 }, cam).screenX;
    const expectedMouthWidth = { tap_in: 244, inside_box: 148, outside_box: 102, screamer: 78, half_field: 50, miss: 114 };
    const cueDepths = {
      tap_in: [SIX_YARD_Z_M],
      inside_box: [PENALTY_SPOT_Z_M, SIX_YARD_Z_M],
      outside_box: [BOX_Z_M, PENALTY_SPOT_Z_M + PENALTY_ARC_R_M],
      screamer: [BOX_Z_M, PENALTY_SPOT_Z_M + PENALTY_ARC_R_M],
      half_field: [HALFWAY_Z_M, HALFWAY_Z_M - CENTER_CIRCLE_R_M],
      miss: [BOX_Z_M],
    };
    expect(striker.projected.screenY).toBe(327);
    // Revision run-ups (§C.3) start up to 3.9 m further back, so the opening mouth may be narrower
    // than the tier framing (never closer, except the walk-in which starts 3.3 m off the line);
    // at the strike the camera reaches the tier framing again.
    const expected = expectedMouthWidth[outcome];
    if (id !== "tap_in_goal_line_walk_in") {
      expect(mouthAt(camera)).toBeLessThanOrEqual(expected + 2);
    }
    expect(mouthAt(camera)).toBeGreaterThanOrEqual(expected * 0.7);
    const atContact = sampleBackViewAnimation(id, BACKVIEW_ANIMATION_TIMELINES[id].contactTimeMs).camera;
    expect(mouthAt(atContact)).toBeGreaterThanOrEqual(expected - 2);
    // The walk-in starts inside the six-yard box (z 3.29), so its depth cue is the goal line.
    const cues = id === "tap_in_goal_line_walk_in" ? [0] : cueDepths[outcome];
    for (const zM of cues) {
      const cue = projectPitch({ xM: 0, yM: 0, zM }, camera);
      expect(cue.visible).toBe(true);
      expect(cue.screenY).toBeLessThan(360);
    }
  });

  // The walk-in toe-taps the ball from under the striker's boot (§B), so it starts at the feet.
  it.each(GOAL_ANIMATION_LIST.filter(({ id }) => id !== "tap_in_goal_line_walk_in"))("$id keeps the ball clear of both striker silhouettes during flight", ({ id, impactAtMs }) => {
    const { flightStartMs } = BACKVIEW_ANIMATION_TIMELINES[id];
    for (const silhouette of Object.values(STRIKER_SILHOUETTES)) {
      for (const reducedMotion of [false, true]) {
        let hiddenTicks = 0;
        for (let ms = flightStartMs + 4 * TICK_MS; ms < impactAtMs; ms += TICK_MS) {
          const { ball, striker } = sampleBackViewAnimation(id, ms, reducedMotion);
          const { screenX: ballX, screenY: ballY } = ball.projected;
          const { screenX: strikerX, screenY: feetY } = striker.projected;
          const radius = ball.sizePx / 2;
          const overlaps = striker.visible && ball.position.zM < striker.position.zM &&
            silhouette.some(([top, bottom, halfWidth]) =>
              ballY + radius >= feetY - 96 + top &&
              ballY - radius <= feetY - 96 + bottom &&
              Math.abs(ballX - strikerX) <= halfWidth + radius);
          hiddenTicks = overlaps ? hiddenTicks + 1 : 0;
          expect(hiddenTicks).toBeLessThanOrEqual(2);
        }
      }
    }
  });

  it.each(GOAL_ANIMATION_LIST.filter(({ isGoal }) => isGoal))("$id enters the goalmouth on its flight path", ({ id, impactAtMs }) => {
    let before = BACKVIEW_ANIMATION_TIMELINES[id].contactTimeMs;
    let after = impactAtMs;
    expect(sampleBackViewAnimation(id, after).ball.position.zM).toBeLessThanOrEqual(0);
    for (let step = 0; step < 40; step++) {
      const middle = (before + after) / 2;
      if (sampleBackViewAnimation(id, middle).ball.position.zM > 0) before = middle;
      else after = middle;
    }
    const crossing = sampleBackViewAnimation(id, after).ball.position;
    expect(crossing.zM).toBeCloseTo(0);
    expect(Math.abs(crossing.xM)).toBeLessThanOrEqual(3.4);
    // The walk-in rolls over the line on the turf (ball centre at rest height 0.11 m, §B.1).
    expect(crossing.yM).toBeGreaterThanOrEqual(id === "tap_in_goal_line_walk_in" ? 0.11 : 0.15);
    if (id === "screamer_30_yard_thunderbastard") {
      expect(crossing.yM).toBeCloseTo(2.38);
      const netHit = sampleBackViewAnimation(id, impactAtMs + 200);
      expect(netHit.ball.position.zM).toBe(-2.2);
      expect(netHit.netImpactTriggered).toBe(true);
    } else {
      expect(crossing.yM).toBeLessThanOrEqual(2.35);
    }
  });

  it("tips the save above the crossbar, rebounds the post strike and skies the last shot", () => {
    const save = sampleBackViewAnimation("miss_fingertip_save", 700);
    expect(save.keeper.pose).toBe("save");
    expect(save.ball.position.zM).toBeGreaterThan(0);
    const brush = sampleBackViewAnimation("miss_fingertip_save", 900);
    expect(brush.ball.position).toEqual({ xM: 3.3, yM: GOAL_HEIGHT_M, zM: -1 });
    expect(brush.netImpactPosition).toEqual(brush.ball.position);
    expect(brush.netImpactTriggered).toBe(true);

    const post = sampleBackViewAnimation("miss_hit_the_woodwork", 620);
    expect(post.ball.position.xM).toBe(-GOAL_HALF_WIDTH_M);
    expect(post.ball.position.zM).toBe(0);
    expect(post.fxFlags.woodworkClang).toBe(true);
    expect(sampleBackViewAnimation("miss_hit_the_woodwork", 850).ball.position.zM).toBeGreaterThan(0);

    const skiedCrossingMs = 400 + (1000 - 400) * 17 / 27;
    expect(sampleBackViewAnimation("miss_skied_over_the_bar", skiedCrossingMs).ball.position.yM)
      .toBeCloseTo(5.46, 2);

    for (const { id, impactAtMs, durationMs } of GOAL_ANIMATION_LIST.filter(({ isGoal }) => !isGoal)) {
      for (let ms = impactAtMs; ms <= durationMs; ms += 1) {
        const { xM, yM, zM } = sampleBackViewAnimation(id, ms).ball.position;
        expect(zM < 0 && Math.abs(xM) < GOAL_HALF_WIDTH_M && yM < GOAL_HEIGHT_M && zM > -2.2)
          .toBe(false);
      }
    }
  });

  it.each(GOAL_ANIMATION_LIST)("$id respects integer camera effects at every sampling tick", ({ id, durationMs, impactAtMs }) => {
    for (let ms = 0; ms < durationMs; ms += TICK_MS) {
      const reduced = sampleBackViewAnimation(id, ms, true);
      const standard = sampleBackViewAnimation(id, ms);
      expect(reduced.camera).toMatchObject({ shakeOffsetX: 0, shakeOffsetY: 0, zoom: 1 });
      expect([0, 1, 2]).toContain(reduced.camera.backdropOffsetY);
      expect([0, 1, 2]).toContain(standard.camera.backdropOffsetY);
      expect(Math.abs(standard.camera.shakeOffsetX)).toBeLessThanOrEqual(8);
      expect(Math.abs(standard.camera.shakeOffsetY)).toBeLessThanOrEqual(6);
      if (ms >= BACKVIEW_ANIMATION_TIMELINES[id].flightStartMs && ms < impactAtMs) {
        expect(reduced.ball.projected.visible).toBe(true);
        expect(standard.ball.projected.visible).toBe(true);
        expect(standard.ball.projected.screenY).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("holds reduced-motion dolly shots until the ball is safely ahead of the impact camera", () => {
    for (const { id, outcome, impactAtMs } of GOAL_ANIMATION_LIST) {
      if (outcome !== "screamer" && outcome !== "half_field") continue;
      const timeline = BACKVIEW_ANIMATION_TIMELINES[id];
      const destination = outcome === "screamer" ? 18 : 16;
      const ticks = Math.ceil(impactAtMs / TICK_MS);
      let beforeCut = sampleBackViewAnimation(id, timeline.flightStartMs, true);
      for (let tick = Math.ceil(timeline.flightStartMs / TICK_MS); tick <= ticks; tick++) {
        const frame = sampleBackViewAnimation(id, tick * TICK_MS, true);
        if (frame.camera.camZ === destination) {
          expect(frame.ball.projected.depthM).toBeGreaterThanOrEqual(8);
          expect(destination - beforeCut.ball.position.zM).toBeLessThan(8);
          break;
        }
        expect(frame.camera.camZ - frame.striker.position.zM).toBeCloseTo(STRIKER_CAM_GAP_M);
        beforeCut = frame;
      }
      expect(sampleBackViewAnimation(id, impactAtMs, true).camera.camZ).toBe(destination);
    }
  });

  it("holds the Rabona dolly, punches in on impact and cuts back to the striker", () => {
    const id = "half_field_no_look_rabona_wonder";
    expect(sampleBackViewAnimation(id, 1067).camera.camZ).toBeCloseTo(59.1);
    expect(sampleBackViewAnimation(id, 2267).camera.zoom).toBe(2);
    expect(sampleBackViewAnimation(id, 2417).camera.zoom).toBe(1);
    expect(sampleBackViewAnimation(id, 2999).camera.camZ).toBe(16);
    const reaction = sampleBackViewAnimation(id, 3000);
    expect(reaction.reactionCut).toBe(true);
    expect(reaction.camera.camZ).toBeCloseTo(59.1);
    expect(reaction.striker).toMatchObject({ pose: "walk_front", view: "front", visible: true });
  });
});

describe("back-view art metadata", () => {
  it("matches the dimensions and actor anchors of the shipped PNGs", () => {
    const { backdrops, striker, bear, keeper } = BACKVIEW_STAGE_ASSETS;
    for (const asset of Object.values(backdrops)) {
      const png = readFileSync(`public${asset.path}`);
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([asset.width, asset.height]);
      expect([asset.width, asset.height]).toEqual([640, 176]);
    }
    for (const [asset, cell] of [
      [striker, [96, 128, 48, 124]],
      [bear, [112, 128, 56, 124]],
      [keeper, [96, 96, 48, 92]],
    ] as const) {
      const png = readFileSync(`public${asset.path}`);
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual(cell.slice(0, 2));
      expect([asset.frameWidth, asset.frameHeight, asset.anchor.x, asset.anchor.y]).toEqual(cell);
    }
    expect(SYNTHETIC_FIXTURE_SKINS.find(({ category }) => category === "animal_jersey")?.rig)
      .toMatchObject({ bodyLayer: "body_animal_stout", headMascotLayer: "bear_grizzly", frameHeight: 128 });
    expect(SYNTHETIC_FIXTURE_SKINS.every(({ rig }) => rig.frameHeight === 128)).toBe(true);
  });
});

describe("PB04 animation polish acceptance tests (T1, T4, T5, T6, T7, T8)", () => {
  const PHASE_RANK: Record<StrikerAnimPhase, number> = {
    anticipation: 0,
    strike: 1,
    follow: 2,
    reaction: 3,
  };

  const ONE_SHOT_POSES = new Set<BackViewStrikerPose>([
    "windup",
    "windup_hold",
    "strike",
    "sidefoot",
    "trivela",
    "volley",
    "rabona",
    "chest_control",
    "lean_back",
    "header_dive",
    "acrobatic",
    "strike_follow",
    "celebrate_rise",
    "dejected_front",
  ]);

  // T1: Zero double-swing / no pose re-entry across all 18 clips at 1 ms steps
  it("T1: guarantees monotonic striker phase, zero strike re-entry, and non-decreasing one-shot poseClockMs across all 18 clips", () => {
    for (const { id, durationMs } of GOAL_ANIMATION_LIST) {
      const timeline = getBackViewTimeline(id, "striker");
      for (const reducedMotion of [false, true]) {
        let maxPhaseRank = -1;
        let enteredFollow = false;
        let prevPose: BackViewStrikerPose | null = null;
        let prevPoseClock = 0;

        for (let ms = 0; ms <= durationMs; ms += 1) {
          const sample = sampleBackViewAnimation(id, ms, reducedMotion, "striker");
          const rank = PHASE_RANK[sample.striker.animPhase];
          expect(rank, `${id} (reduced=${reducedMotion}) @${ms}ms phase regressed`).toBeGreaterThanOrEqual(maxPhaseRank);
          maxPhaseRank = rank;

          if (rank >= PHASE_RANK.follow) {
            enteredFollow = true;
          }
          if (enteredFollow && timeline.strikePose !== "run") {
            expect(
              sample.striker.pose,
              `${id} (reduced=${reducedMotion}) @${ms}ms re-entered strikePose`
            ).not.toBe(timeline.strikePose);
          }

          if (prevPose === sample.striker.pose && ONE_SHOT_POSES.has(sample.striker.pose)) {
            expect(
              sample.striker.poseClockMs,
              `${id} @${ms}ms one-shot poseClockMs decreased`
            ).toBeGreaterThanOrEqual(prevPoseClock);
          }
          prevPose = sample.striker.pose;
          prevPoseClock = sample.striker.poseClockMs;
        }
      }
    }
  });

  // T4: Exact boot-to-ball contact alignment (±3 px on both axes) on every grounded clip for both rigs
  it("T4: aligns ball and kicking boot within ±3 px at contactTimeMs on every grounded clip for both Human and Bear", () => {
    const humanSeg = segmentActorBuffer(
      decodeShippedRgbaPng("public/art/sprites/striker-backview.png"),
      "striker"
    );
    const bearSeg = segmentActorBuffer(
      decodeShippedRgbaPng("public/art/sprites/bear-backview.png"),
      "bear"
    );

    for (const rigKind of ["striker", "bear"] as const) {
      const seg = rigKind === "bear" ? bearSeg : humanSeg;
      const pad = rigKind === "bear" ? PADDED_BEAR_CANVAS : PADDED_STRIKER_CANVAS;
      const cycles = getStrikerPoseCyclesForRig(rigKind);

      for (const { id } of GOAL_ANIMATION_LIST) {
        const timeline = getBackViewTimeline(id, rigKind);
        if (timeline.airborneContact) continue;
        // Revised contact frames align the ball with the baked Option A boot instead of the
        // legacy cutout boot; pb04AnimationRevision.test.ts checks those against the atlas.
        if (OPTION_A_CONTACT_BOOT_DX[rigKind][id] !== undefined) continue;

        const sample = sampleBackViewAnimation(id, timeline.contactTimeMs, false, rigKind);
        const mirrored = timeline.mirror === true;

        let contactSpec = cycles.strike[0]!;
        let useLeftBoot = false;
        switch (timeline.strikePose) {
          case "sidefoot":
            contactSpec = cycles.sidefoot[0]!;
            break;
          case "trivela":
            contactSpec = cycles.trivela[0]!;
            break;
          case "rabona":
            contactSpec = cycles.rabona[0]!;
            break;
          case "volley":
            contactSpec = cycles.volley[0]!;
            break;
          case "lean_back":
            contactSpec = cycles.leanBack[0]!;
            break;
          case "run":
            contactSpec = cycles.run[0]!;
            useLeftBoot = true;
            break;
          default:
            contactSpec = cycles.strike[0]!;
            break;
        }

        const { meta } = composeArticulatedPoseWithMeta(
          seg,
          mirrored ? { ...contactSpec, flipX: true } : contactSpec,
          {
            outWidth: pad.width,
            outHeight: pad.height,
            canvasOffsetX: pad.offsetX,
            canvasOffsetY: pad.offsetY,
          }
        );
        const boot = useLeftBoot ? meta.leftBoot : meta.kickBoot;
        expect(boot, `${rigKind} ${id} boot`).not.toBeNull();

        const bootScreenX = sample.striker.projected.screenX + boot!.dx;
        const bootScreenY = sample.striker.projected.screenY + boot!.dy;
        expect(
          Math.abs(sample.ball.projected.screenX - bootScreenX),
          `${rigKind} ${id} dx mismatch (ball=${sample.ball.projected.screenX}, boot=${bootScreenX})`
        ).toBeLessThanOrEqual(3);
        expect(
          Math.abs(sample.ball.projected.screenY - bootScreenY),
          `${rigKind} ${id} dy mismatch (ball=${sample.ball.projected.screenY}, boot=${bootScreenY})`
        ).toBeLessThanOrEqual(3);
      }
    }
  });

  // T5 (revised keeper phase model, spec §D): real height arc, <= 250ms per airborne frame,
  // grounded at landing, then the clip's aftermath (lie / kneel / stand beaten / recover).
  it("T5: gives every diving keeper a real height arc, <=250ms per airborne frame, and clean ground landing", () => {
    for (const { id, durationMs } of GOAL_ANIMATION_LIST) {
      const timeline = getBackViewTimeline(id, "striker");
      const dive = getKeeperDiveTiming(timeline);
      if (!dive.isDiving) continue;

      let peakYM = 0;
      let landedAtMs: number | null = null;
      let sawAftermath = false;
      let curAirKey = "";
      let curAirRunMs = 0;
      let maxAirRunMs = 0;

      for (let ms = 0; ms <= durationMs; ms += 1) {
        const sample = sampleBackViewAnimation(id, ms, false, "striker");
        const k = sample.keeper;
        if (k.position.yM > peakYM) peakYM = k.position.yM;

        // Hit-stop / impact-freeze ms hold every actor on purpose; count animated ms only.
        if (sample.isFreezeFrame) continue;
        if (k.position.yM > 0) {
          if (k.frameId === curAirKey) {
            curAirRunMs += 1;
          } else {
            curAirKey = k.frameId;
            curAirRunMs = 1;
          }
          if (curAirRunMs > maxAirRunMs) maxAirRunMs = curAirRunMs;
          expect(landedAtMs, `${id} @${ms}ms keeper airborne again after landing`).toBeNull();
        } else {
          curAirKey = "";
          curAirRunMs = 0;
          if (peakYM > 0 && landedAtMs === null) landedAtMs = ms;
        }

        if (landedAtMs !== null && ms > landedAtMs) {
          expect(k.position.yM, `${id} @${ms}ms keeper still airborne after landing`).toBe(0);
          if (
            k.frameId.startsWith("land_slide") ||
            k.frameId.startsWith("lie_beaten") ||
            k.frameId === "beaten" ||
            k.frameId === "kneel_beaten" ||
            k.frameId === "recover" ||
            k.frameId.startsWith("ready_")
          ) {
            sawAftermath = true;
          }
        }
      }

      expect(peakYM, `${id} keeper peak height`).toBeGreaterThanOrEqual(dive.apexYM * 0.9);
      expect(maxAirRunMs, `${id} longest airborne frame hold`).toBeLessThanOrEqual(250);
      expect(landedAtMs, `${id} landed`).not.toBeNull();
      expect(sawAftermath, `${id} saw grounded aftermath`).toBe(true);
    }
  });

  // T6 (timeline): Lateral celebration run always plays celebrate_run; jump loop never skates
  it("T6 (timeline): plays celebrate_run whenever laterally moving and eliminates jump-loop skating", () => {
    for (const { id, durationMs } of GOAL_ANIMATION_LIST) {
      let prevJumpX: number | null = null;
      for (let ms = 0; ms <= durationMs; ms += 1) {
        const sample = sampleBackViewAnimation(id, ms, false, "striker");
        if (sample.striker.isLateralRunning) {
          expect(sample.striker.pose, `${id} @${ms}ms lateral run pose`).toBe("celebrate_run");
        }
        if (sample.striker.pose === "celebrate_front") {
          if (prevJumpX !== null) {
            expect(sample.striker.position.xM, `${id} @${ms}ms skating in celebrate_front`).toBe(prevJumpX);
          }
          prevJumpX = sample.striker.position.xM;
        } else {
          prevJumpX = null;
        }
      }
    }
  });

  // T7 (timeline): Side-on overhead scissor kick right-side cross, delayed dolly, and letterbox cull
  it("T7 (timeline): approaches from the right, delays dolly to frame A4, and never slices striker boots on letterbox", () => {
    const id = "screamer_bicycle_scorpion_kick";
    const timeline = getBackViewTimeline(id, "striker");
    expect(timeline.approach?.from.xM).toBeGreaterThan(0);

    // Dolly stays locked through A4 (flightStartMs 933 + 100ms delay = 1033ms)
    expect(sampleBackViewAnimation(id, 933).camera.camZ).toBeCloseTo(timeline.camera.startZM);
    expect(sampleBackViewAnimation(id, 1033).camera.camZ).toBeCloseTo(timeline.camera.startZM);
    expect(sampleBackViewAnimation(id, 1100).camera.camZ).toBeLessThan(timeline.camera.startZM);

    // Across every tick, striker is either cleanly above letterbox edge or completely culled
    for (let ms = 0; ms <= timeline.durationMs; ms += 1) {
      const sample = sampleBackViewAnimation(id, ms, false, "striker");
      if (sample.striker.visible) {
        expect(sample.striker.projected.screenY - 1).toBeLessThan(360 - sample.letterboxPx);
      }
    }
  });

  // T8: Lateral framing keeps keeper >= 70% visible (overlap <= 30%) on every clip for both rigs
  it("T8: keeps goalkeeper overlap with striker <= 30% during the dive window on every clip for Human and Bear", () => {
    for (const rigKind of ["striker", "bear"] as const) {
      for (const { id, durationMs, impactAtMs } of GOAL_ANIMATION_LIST) {
        const timeline = getBackViewTimeline(id, rigKind);
        const dive = getKeeperDiveTiming(timeline);
        // The walk-in's separation is authored and checked with real atlas bboxes (F6f).
        if (!dive.isDiving || timeline.fixedFraming) continue;

        const endMs = Math.min(durationMs, impactAtMs + 400);
        for (let ms = dive.diveStartMs; ms <= endMs; ms += TICK_MS) {
          const sample = sampleBackViewAnimation(id, ms, false, rigKind);
          if (!sample.striker.visible || !sample.keeper.projected.visible) continue;
          const kBox = estimateKeeperScreenBBox(
            sample.keeper.projected.screenX,
            sample.keeper.projected.screenY,
            sample.keeper.sizeBucket,
            sample.keeper.cls
          );
          const sBands = estimateStrikerOccluderBands(
            sample.striker.projected.screenX,
            sample.striker.projected.screenY,
            rigKind
          );
          const overlap = computeKeeperOverlapRatio(kBox, sBands);
          expect(
            overlap,
            `${rigKind} ${id} @${Math.round(ms)}ms keeper overlap ${(overlap * 100).toFixed(1)}% (camX=${timeline.framingCamX})`
          ).toBeLessThanOrEqual(0.3);
        }
      }
    }

    // Confirm Inside the Box clips solved non-zero framingCamX while keeping goalposts safely in frame
    for (const id of ["inside_box_near_post_drive", "inside_box_penalty_finesse"] as const) {
      for (const rigKind of ["striker", "bear"] as const) {
        const tl = getBackViewTimeline(id, rigKind);
        expect(Math.abs(tl.framingCamX), `${rigKind} ${id} framingCamX`).toBeGreaterThan(0);
        const start = sampleBackViewAnimation(id, 0, false, rigKind);
        const leftPost = projectPitch({ xM: -GOAL_HALF_WIDTH_M, yM: 0, zM: 0 }, start.camera);
        const rightPost = projectPitch({ xM: GOAL_HALF_WIDTH_M, yM: 0, zM: 0 }, start.camera);
        expect(leftPost.screenX).toBeGreaterThan(20);
        expect(rightPost.screenX).toBeLessThan(620);
      }
    }
  });
});

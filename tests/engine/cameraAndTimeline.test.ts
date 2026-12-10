// @vitest-environment node

import { describe, expect, it } from "vitest";
import { GOAL_ANIMATION_LIST, GOAL_ANIMATIONS } from "@/contracts/game";
import {
  ANIMATION_TIMELINES,
  sampleAnimationTimeline,
} from "@/engine/stage/animationTimeline";
import {
  addCameraTrauma,
  computePlaneOffsetX,
  createCameraState,
  DEFAULT_CAMERA_X,
  MAX_CAMERA_X,
  MAX_SHAKE_X,
  MAX_SHAKE_Y,
  MIN_CAMERA_X,
  setCameraPreset,
  stepCamera,
  VIEWPORT_HEIGHT,
  VIEWPORT_WIDTH,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from "@/engine/stage/cameraController";
import {
  isValidArtAssetPath,
  resolveStageAssetPaths,
} from "@/engine/stage/assetManifest";

describe("stage camera", () => {
  it("starts on the final third of a 1920×360 world", () => {
    expect([WORLD_WIDTH, WORLD_HEIGHT]).toEqual([1920, 360]);
    expect([VIEWPORT_WIDTH, VIEWPORT_HEIGHT]).toEqual([640, 360]);
    expect([MIN_CAMERA_X, MAX_CAMERA_X, DEFAULT_CAMERA_X]).toEqual([0, 1280, 1280]);
    expect(createCameraState(false)).toMatchObject({
      x: 1280,
      targetX: 1280,
      zoom: 1,
      trauma: 0,
    });
  });

  it("follows at the same speed across frame rates and settles on a whole pixel", () => {
    const opening = setCameraPreset(createCameraState(false), "full_pitch_pan", 192);
    const tracking = setCameraPreset(opening, "full_pitch_pan", 1103.75);
    expect(tracking.targetX).toBe(944);

    const singleStep = stepCamera(tracking, 400, 0.4);
    let multipleSteps = tracking;
    for (let frame = 1; frame <= 48; frame++) {
      multipleSteps = stepCamera(multipleSteps, 400 / 48, frame / 120);
      expect(Number.isInteger(multipleSteps.x)).toBe(true);
    }
    expect(multipleSteps.x).toBe(singleStep.x);
    expect(multipleSteps.x).toBeGreaterThan(opening.x);
    expect(multipleSteps.x).toBeLessThan(tracking.targetX);

    expect(stepCamera(multipleSteps, 1000, 1.4).x).toBe(tracking.targetX);
    expect(computePlaneOffsetX(multipleSteps.x, 0.85)).toBe(
      Math.round(multipleSteps.x * 0.85),
    );
  });

  it.each([
    ["inside_box_near_post_drive", 1264, 10],
    ["outside_box_top_bins_curler", 1200, 8],
    ["screamer_30_yard_thunderbastard", 1120, 10],
    ["screamer_bicycle_scorpion_kick", 1200, 10],
    ["screamer_banana_trivela_rocket", 1160, 10],
    ["half_field_center_circle_lob", 0, 6],
    ["half_field_halfway_meteor_strike", 0, 7],
    ["half_field_no_look_rabona_wonder", 0, 8],
  ] as const)("%s applies its scripted opening cut and follow rate", (id, x, followRate) => {
    const sample = sampleAnimationTimeline(id, 0);
    const { cameraPreset } = GOAL_ANIMATIONS[id];
    expect(setCameraPreset(createCameraState(false), cameraPreset, sample.cameraFocusWorldX, sample))
      .toMatchObject({ x, followRate, zoom: 1 });
  });

  it("keeps the camera bounded and uses deterministic shake that decays to zero", () => {
    const initial = createCameraState(false);
    const high = setCameraPreset(initial, "dramatic_shake", 3000);
    const shaken = addCameraTrauma(high, 3);

    expect(high.targetX).toBe(1280);
    expect(setCameraPreset(high, "long_range", -1000).targetX).toBe(0);
    expect(initial.trauma).toBe(0);
    expect(shaken.trauma).toBe(1);

    const frame = stepCamera(shaken, 16, 0.1);
    expect(frame).toEqual(stepCamera(shaken, 16, 0.1));
    expect(frame.trauma).toBeCloseTo(1 - 1.6 * 0.016);
    expect([MAX_SHAKE_X, MAX_SHAKE_Y]).toEqual([8, 6]);
    for (let frameIndex = 0; frameIndex < 120; frameIndex++) {
      const peak = stepCamera(shaken, 0, frameIndex / 120);
      expect(Math.abs(peak.shakeOffsetX)).toBeLessThanOrEqual(8);
      expect(Math.abs(peak.shakeOffsetY)).toBeLessThanOrEqual(6);
    }
    expect(Math.abs(frame.shakeOffsetX) + Math.abs(frame.shakeOffsetY)).toBeGreaterThan(0);
    expect(Number.isInteger(frame.shakeOffsetX)).toBe(true);
    expect(Number.isInteger(frame.shakeOffsetY)).toBe(true);
    expect(stepCamera(frame, 1000, 1.1)).toMatchObject({
      x: 1280,
      trauma: 0,
      shakeOffsetX: 0,
      shakeOffsetY: 0,
    });
  });
});

describe("goal animation timelines", () => {
  // PB04 spec §6, including the separate impact-frame holds on bicycle and meteor.
  const expected = [
    ["tap_in_back_post", 700, 0, 0, 33, 0, "none", "soft", "none"],
    ["tap_in_rebound_poach", 1033, 0, 0, 33, 0, "none", "soft", "none"],
    ["tap_in_goal_line_walk_in", 1300, 0, 0, 33, 0, "none", "soft", "none"],
    ["inside_box_near_post_drive", 650, 0, 0, 50, 0.35, "chalk_streak", "firm", "none"],
    ["inside_box_penalty_finesse", 800, 0, 0, 50, 0.35, "chalk_streak", "firm", "none"],
    ["inside_box_acrobatic_header_chip", 850, 50, 0, 0, 0.35, "chalk_streak", "firm", "none"],
    ["outside_box_top_bins_curler", 1150, 50, 0, 67, 0.5, "cyan_ribbon", "rip", "net_snow_shake"],
    ["outside_box_dipping_knuckleball", 1200, 50, 0, 67, 0.5, "cyan_ribbon", "rip", "net_snow_shake"],
    ["outside_box_edge_half_volley", 1300, 50, 0, 67, 0.5, "cyan_ribbon", "rip", "net_snow_shake"],
    ["screamer_30_yard_thunderbastard", 1000, 50, 0, 117, 0.85, "blaze", "blast", "snowburst"],
    ["screamer_bicycle_scorpion_kick", 1133, 100, 33, 100, 0.85, "blaze", "blast", "snowburst"],
    ["screamer_banana_trivela_rocket", 1250, 50, 0, 117, 0.85, "blaze", "blast", "snowburst"],
    ["half_field_center_circle_lob", 2067, 67, 0, 150, 1, "krillion_comet", "legend", "aurora_sleigh"],
    ["half_field_halfway_meteor_strike", 1867, 34, 33, 150, 1, "krillion_comet", "legend", "aurora_sleigh"],
    ["half_field_no_look_rabona_wonder", 2267, 67, 0, 150, 1, "krillion_comet", "legend", "aurora_sleigh"],
    ["miss_fingertip_save", 700, 0, 0, 83, 0.3, "grey_ribbon", "brush", "none"],
    ["miss_hit_the_woodwork", 620, 0, 0, 100, 0.5, "chalk_streak", "none", "none"],
    ["miss_skied_over_the_bar", 1000, 0, 0, 0, 0, "chalk_streak", "none", "none"],
  ] as const;

  it.each(expected)("%s matches the impact, hit-stop, trauma, trail, net and seasonal contract", (
    id, impactAtMs, strikeHitStopMs, strikeImpactFrameMs, impactHitStopMs,
    shakeTrauma, trailStyle, netPreset, christmasSpecialFx,
  ) => {
    const timeline = ANIMATION_TIMELINES[id];
    expect(GOAL_ANIMATIONS[id].impactAtMs).toBe(impactAtMs);
    expect(timeline).toMatchObject({
      impactAtMs, netHitTimeMs: impactAtMs, freezeFrameMs: impactHitStopMs,
      shakeTrauma, trailStyle, netPreset, christmasSpecialFx,
    });
    expect(timeline.strikeHitStopMs ?? 0).toBe(strikeHitStopMs);
    expect(timeline.strikeImpactFrameMs ?? 0).toBe(strikeImpactFrameMs);
    expect(timeline.hasLightning === true).toBe(id === "half_field_halfway_meteor_strike");

    for (const reducedMotion of [false, true]) {
      const sample = (ms: number) => sampleAnimationTimeline(id, ms, reducedMotion);
      const strikeSpan = strikeHitStopMs + strikeImpactFrameMs;
      const strikeStop = reducedMotion ? Math.min(83, strikeSpan) : strikeSpan;
      const impactStop = reducedMotion ? Math.min(83, impactHitStopMs) : impactHitStopMs;
      const strike = sample(timeline.contactTimeMs);
      const impact = sample(impactAtMs);
      expect(strike.fxFlags.impactFrame).toBe(!reducedMotion && strikeImpactFrameMs > 0);
      expect(strike.isFreezeFrame).toBe(strikeStop > 0);
      // The removed strike hold becomes a held pose within the same beat.
      if (strikeSpan > 0) {
        expect(sample(timeline.contactTimeMs + strikeSpan - 1).ball).toEqual(strike.ball);
        expect(sample(timeline.contactTimeMs + strikeStop).isFreezeFrame).toBe(false);
      }
      expect(sample(impactAtMs - 1).impactTriggered).toBe(false);
      expect(impact.impactTriggered).toBe(true);
      expect(impact.fxFlags.christmasNetSnowShake).toBe(christmasSpecialFx === "net_snow_shake");
      expect(impact.isFreezeFrame).toBe(impactStop > 0);
      if (impactStop > 0) {
        expect(sample(impactAtMs + impactStop - 1)).toMatchObject({
          isFreezeFrame: true, striker: impact.striker, keeper: impact.keeper, ball: impact.ball,
        });
        expect(sample(impactAtMs + impactStop).isFreezeFrame).toBe(false);
      }
      const punchIn = !reducedMotion && id === "half_field_no_look_rabona_wonder";
      expect(sample(timeline.contactTimeMs - 1).cameraZoom).toBe(1);
      expect(sample(impactAtMs).cameraZoom).toBe(punchIn ? 2 : 1);
      expect(sample(impactAtMs + 149).cameraZoom).toBe(punchIn ? 2 : 1);
      expect(sample(impactAtMs + 150).cameraZoom).toBe(1);
      expect(setCameraPreset(createCameraState(reducedMotion), timeline.cameraPreset, impact.cameraFocusWorldX, impact).zoom)
        .toBe(punchIn ? 2 : 1);
    }
  });
  it("covers exactly the 15 goals and three misses in the game contract", () => {
    expect(Object.keys(ANIMATION_TIMELINES).sort()).toEqual(
      Object.keys(GOAL_ANIMATIONS).sort(),
    );
    expect(Object.keys(ANIMATION_TIMELINES)).toHaveLength(18);
  });

  it.each(GOAL_ANIMATION_LIST)("samples the complete $id timeline", (metadata) => {
    const { id, isGoal, outcome, durationMs, cameraPreset } = metadata;
    const timeline = ANIMATION_TIMELINES[id];
    const { contactTimeMs, netHitTimeMs } = timeline;

    expect(timeline).toMatchObject({ id, outcome, durationMs, cameraPreset });
    expect(contactTimeMs).toBeGreaterThan(0);
    expect(contactTimeMs).toBeLessThan(netHitTimeMs);
    expect(netHitTimeMs).toBeLessThanOrEqual(durationMs);
    expect(timeline.shakeTrauma).toBeGreaterThanOrEqual(0);
    expect(timeline.shakeTrauma).toBeLessThanOrEqual(1);

    const opening = sampleAnimationTimeline(id, 0);
    expect(opening.phase).toBe("anticipation");
    expect(opening.striker).toMatchObject({
      worldX: timeline.strikerStartX,
      worldY: timeline.strikerStartY,
    });
    expect(opening.keeper).toEqual({ worldX: 1780, worldY: 300, pose: "ready" });
    expect(sampleAnimationTimeline(id, -20)).toEqual(opening);
    expect(sampleAnimationTimeline(id, contactTimeMs).phase).toBe("strike");
    const flightStartMs = contactTimeMs + (timeline.strikeHitStopMs ?? 0) + (timeline.strikeImpactFrameMs ?? 0);
    expect(sampleAnimationTimeline(id, (flightStartMs + netHitTimeMs) / 2))
      .toMatchObject({ phase: "flight", impactTriggered: false, netRipple: 0 });
    const impact = sampleAnimationTimeline(id, netHitTimeMs);
    expect(impact).toMatchObject({ phase: "impact", impactTriggered: true });
    expect(sampleAnimationTimeline(id, durationMs - 1).completed).toBe(false);
    const end = sampleAnimationTimeline(id, durationMs);
    expect(end).toMatchObject({
      phase: isGoal ? "celebration" : "impact",
      completed: true,
      netRipple: 0,
    });
    expect(sampleAnimationTimeline(id, durationMs + 20)).toEqual(end);

    for (let elapsedMs = 0; elapsedMs < durationMs; elapsedMs += 53.3) {
      const { striker, keeper, ball, cameraFocusWorldX, netRipple } =
        sampleAnimationTimeline(id, elapsedMs);
      expect([
        striker.worldX, striker.worldY, keeper.worldX, keeper.worldY,
        ball.worldX, ball.worldY, ball.elevationPx, ball.spinStep, cameraFocusWorldX,
      ].every(Number.isInteger)).toBe(true);
      expect(netRipple).toBeGreaterThanOrEqual(0);
      expect(netRipple).toBeLessThanOrEqual(timeline.netPreset === "none" ? 0 : 1);
      expect(ball.trailIntensity).toBeGreaterThanOrEqual(0);
      expect(ball.trailIntensity).toBeLessThanOrEqual(1);
    }
  });

  const halfField = GOAL_ANIMATION_LIST.filter(({ outcome }) => outcome === "half_field");
  it.each(halfField)("$id tracks the ball from halfway to the goal", ({ id, durationMs, cameraPreset, impactAtMs }) => {
    const opening = sampleAnimationTimeline(id, 0);
    expect(opening.striker.worldX).toBeLessThanOrEqual(300);

    let camera = setCameraPreset(createCameraState(false), cameraPreset, opening.cameraFocusWorldX, opening);
    let reduced = setCameraPreset(createCameraState(true), cameraPreset, opening.cameraFocusWorldX, opening);
    expect(camera.x).toBe(0);
    expect(reduced.x).toBe(0);
    let previousX = 0;
    let reducedCutCount = 0;
    let sawPan = false;

    for (let elapsedMs = 16; elapsedMs <= durationMs; elapsedMs += 16) {
      const sample = sampleAnimationTimeline(id, elapsedMs);
      const { ball, phase, impactTriggered } = sample;
      camera = stepCamera(setCameraPreset(camera, cameraPreset, sample.cameraFocusWorldX, sample), 16, elapsedMs / 1000);
      expect(camera.x).toBeGreaterThanOrEqual(previousX);
      expect(Number.isInteger(camera.x)).toBe(true);
      if (phase === "flight" && sample.cameraX === undefined) {
        expect(ball.worldX).toBeGreaterThanOrEqual(camera.x);
        expect(ball.worldX).toBeLessThan(camera.x + VIEWPORT_WIDTH);
      }
      sawPan ||= camera.x > 0 && camera.x < 1280;
      previousX = camera.x;

      const previousReducedX = reduced.x;
      const reducedSample = sampleAnimationTimeline(id, elapsedMs, true);
      reduced = setCameraPreset(reduced, cameraPreset, reducedSample.cameraFocusWorldX, reducedSample);
      if (impactTriggered) reduced = addCameraTrauma(reduced, 1);
      reduced = stepCamera(reduced, 16, elapsedMs / 1000);
      if (reduced.x !== previousReducedX) reducedCutCount++;
      expect(reduced.x).toBe(elapsedMs < impactAtMs - 300 ? 0 : 1280);
      expect(reduced.zoom).toBe(1);
      expect(reduced.x).toBe(reduced.targetX);
      expect(reduced.shakeOffsetX).toBe(0);
      expect(reduced.shakeOffsetY).toBe(0);
    }

    expect(sawPan).toBe(true);
    expect(camera.x).toBe(1280);
    expect(reducedCutCount).toBe(1);
    expect(reduced.x).toBe(1280);
  });

  it("parries the rebound poach back to the striker before the finish", () => {
    const id = "tap_in_rebound_poach";
    const parryFrame = sampleAnimationTimeline(id, 500);
    expect(parryFrame.keeper.pose).toBe("parry");
    expect(parryFrame.isFreezeFrame).toBe(true);
    expect(sampleAnimationTimeline(id, 532).ball).toEqual(parryFrame.ball);
    expect(sampleAnimationTimeline(id, 533).isFreezeFrame).toBe(false);
    const { contactTimeMs, netHitTimeMs } = ANIMATION_TIMELINES[id];
    const parry = parryFrame.ball;
    const strike = sampleAnimationTimeline(id, contactTimeMs).ball;
    const net = sampleAnimationTimeline(id, netHitTimeMs).ball;
    expect(parry.worldX).toBeGreaterThan(strike.worldX);
    expect(net.worldX).toBeGreaterThan(parry.worldX);
  });

  it("uses the diving-header pose and holds at head contact", () => {
    const id = "inside_box_acrobatic_header_chip";
    const { contactTimeMs, impactAtMs } = ANIMATION_TIMELINES[id];
    const strike = sampleAnimationTimeline(id, contactTimeMs);
    expect(strike).toMatchObject({ striker: { pose: "header_dive" }, isFreezeFrame: true });
    expect(sampleAnimationTimeline(id, contactTimeMs + 49).ball).toEqual(strike.ball);
    expect(sampleAnimationTimeline(id, impactAtMs).ball.worldY).toBeGreaterThan(strike.ball.worldY);
  });

  it("holds the bicycle strike in an acrobatic pose", () => {
    const id = "screamer_bicycle_scorpion_kick";
    const { contactTimeMs } = ANIMATION_TIMELINES[id];
    expect(sampleAnimationTimeline(id, contactTimeMs)).toMatchObject({
      striker: { pose: "acrobatic" },
      isFreezeFrame: true,
    });
  });

  it("shows the meteor's charge before contact and a lightning trail during flight", () => {
    const id = "half_field_halfway_meteor_strike";
    const { contactTimeMs, netHitTimeMs } = ANIMATION_TIMELINES[id];
    expect(sampleAnimationTimeline(id, contactTimeMs - 1).fxFlags.chargeAura).toBe(true);
    expect(sampleAnimationTimeline(id, (contactTimeMs + netHitTimeMs) / 2).ball)
      .toMatchObject({ trailStyle: "krillion_comet", hasLightning: true });
    expect(sampleAnimationTimeline(id, netHitTimeMs).fxFlags.fireworks).toBe(true);
  });

  it("sends the thunderbastard in off the underside of the bar", () => {
    const id = "screamer_30_yard_thunderbastard";
    const { netHitTimeMs, shakeTrauma } = ANIMATION_TIMELINES[id];
    const clang = sampleAnimationTimeline(id, netHitTimeMs);
    const goal = sampleAnimationTimeline(id, netHitTimeMs + 250);
    expect(shakeTrauma).toBeGreaterThan(0.7);
    expect(clang).toMatchObject({ impactTriggered: true, isFreezeFrame: true, fxFlags: { woodworkClang: true } });
    expect(clang.ball.worldY).toBeLessThan(goal.ball.worldY);
    expect(goal.ball.worldX).toBeGreaterThan(1812);
  });

  it("deflects the fingertip save up and across the roof net", () => {
    const id = "miss_fingertip_save";
    const { netHitTimeMs } = ANIMATION_TIMELINES[id];
    const save = sampleAnimationTimeline(id, netHitTimeMs);
    const deflection = sampleAnimationTimeline(id, netHitTimeMs + 300);
    expect(save.keeper.pose).toBe("save");
    expect(save.ball).toMatchObject({ worldX: 1836, worldY: 197, visible: true });
    expect(sampleAnimationTimeline(id, netHitTimeMs + 199).netRipple).toBe(0);
    expect(sampleAnimationTimeline(id, netHitTimeMs + 200)).toMatchObject({ netPreset: "brush", netRipple: 1 });
    expect(deflection.ball.worldX).toBeGreaterThan(save.ball.worldX);
    expect(deflection.ball.worldY).toBeLessThan(save.ball.worldY);
    expect(deflection.fxFlags.woodworkClang).toBe(false);
  });

  it("ricochets the woodwork miss back off the crossbar with a clang", () => {
    const id = "miss_hit_the_woodwork";
    const { netHitTimeMs, shakeTrauma } = ANIMATION_TIMELINES[id];
    const bar = sampleAnimationTimeline(id, netHitTimeMs);
    const rebound = sampleAnimationTimeline(id, netHitTimeMs + 200);
    expect(bar.ball).toMatchObject({ worldX: 1812, worldY: 250 });
    expect(bar.fxFlags.woodworkClang).toBe(true);
    expect(shakeTrauma).toBe(0.5);
    expect(rebound.ball.worldX).toBeLessThan(1796);
  });

  it("sends the skied miss over the bar and removes it once it reaches the stands", () => {
    const id = "miss_skied_over_the_bar";
    const { netHitTimeMs, durationMs } = ANIMATION_TIMELINES[id];
    const overBar = sampleAnimationTimeline(id, netHitTimeMs);
    const stand = sampleAnimationTimeline(id, durationMs);
    expect(overBar.ball.worldY).toBeLessThan(196);
    expect(overBar.ball.worldX).toBeGreaterThanOrEqual(1812);
    expect(overBar.fxFlags.woodworkClang).toBe(false);
    expect(stand.ball.worldX).toBe(overBar.ball.worldX);
    expect(stand.ball.visible).toBe(false);
  });
});

describe("stage art assets", () => {
  it("maps composite posters and parallax planes, with pixel-anchored actor fallbacks", () => {
    const matchday = resolveStageAssetPaths("matchday");
    const christmas = resolveStageAssetPaths("christmas");
    expect(matchday.background.path).toBe("/art/stadiums/matchday-bg.png");
    expect(christmas.background.path).toBe("/art/stadiums/christmas-bg.png");
    expect(matchday.planes.p4.path).toBe("/art/stadiums/matchday/p4-pitch.png");
    expect(christmas.planes.p0.path).toBe("/art/stadiums/christmas/p0-sky.png");

    for (const { background, striker, goalkeeper } of [matchday, christmas]) {
      expect(background).toMatchObject({ width: 640, height: 360 });
      expect(isValidArtAssetPath(background.path)).toBe(true);
      expect(striker).toMatchObject({
        path: "/art/sprites/striker-default.png", frameWidth: 96, frameHeight: 112,
        anchor: { x: 48, y: 108 }, fallback: "PLACEHOLDER_ART",
        atlas: { path: "/art/sprites/striker.png", dataPath: "/art/sprites/striker.json" },
        acrobaticFrame: { frameWidth: 128, frameHeight: 128, anchor: { x: 64, y: 124 } },
      });
      expect(goalkeeper).toMatchObject({
        path: "/art/sprites/goalkeeper-default.png", frameWidth: 128, frameHeight: 112,
        anchor: { x: 64, y: 108 }, fallback: "PLACEHOLDER_ART",
        atlas: { path: "/art/sprites/keeper.png", dataPath: "/art/sprites/keeper.json" },
      });
      for (const actor of [striker, goalkeeper]) {
        expect(Object.keys(actor.layers)).toEqual(["body", "head_mascot", "jersey_number"]);
        expect(isValidArtAssetPath(actor.atlas.path)).toBe(true);
      }
    }
  });

  it.each([
    "", "/art/ball.jpg", "/art/ball.PNG", "/art/.png", "/art/../ball.png", "/art//ball.png",
    "/art/%2e%2e/ball.png", "/art/ball.png?theme=night", "/art/ball.png\n",
    "public/art/ball.png", "/art/ball.png#frame", "/art/goal\\ball.png",
    "//example.com/art/ball.png",
  ])("rejects a path outside the canonical art PNG namespace (%j)", (path) => {
    expect(isValidArtAssetPath(path)).toBe(false);
  });
});

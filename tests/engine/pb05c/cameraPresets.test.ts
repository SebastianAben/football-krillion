import { describe, expect, it } from "vitest";
import { GOAL_ANIMATIONS, type GoalAnimationId } from "@/contracts/game";
import { createBackViewCamera, REDUCED_MOTION_DOLLY_BALL_GAP_M } from "@/engine/stage/backViewCamera";
import {
  CONTACT_BOOT_PX, frameBackViewTimeline, getAuthoredBackViewTimeline, getBackViewTimeline, OPTION_A_CONTACT_BOOT_DX,
} from "@/engine/stage/backViewTimeline";
import {
  evaluateHybridClipCamera, getHybridBackViewTimeline, HYBRID_LENS_INTENTS, hybridReducedMotionCutMs,
  resolveHybridCameraPreset, sampleHybridClipFrame, solveHybridWideLens,
} from "@/engine/stage/hybrid/cameraPresets";
import { sampleHybridBallTrack } from "@/engine/stage/hybrid/ballTrack";
import { hybridClipTickTimesMs, resolveHybridClipAnchors } from "@/engine/stage/hybrid/clipAnchors";
import {
  hybridBallBox, hybridGoalFrameBox, hybridGoalMouthRect, hybridRectOverflowPx,
} from "@/engine/stage/hybrid/framingCheck";
import { resolveHybridGimmickPlan } from "@/engine/stage/hybrid/gimmickActors";
import { resolveHybridKeeperLod } from "@/engine/stage/hybrid/perspectiveLod";
import { createGimmickSampleScratch, sampleGimmicks } from "@/engine/stage/gimmicks/sampleGimmicks";
import { buildKeeperGimmickSpriteBuffer } from "@/engine/stage/gimmicks/npcSpriteFactory";
import type { GimmickKeeperOverride } from "@/engine/stage/gimmicks/gimmickTypes";
import type { HybridCameraState } from "@/engine/stage/hybrid/types";
import { projectPitch } from "@/engine/stage/pitchProjection";
import { PixelBuffer } from "@/engine/stage/pixelArtFactory";
import atlas from "../../../public/art/sprites/option-a/atlas-manifest.json";
import { decodeShippedRgbaPng } from "../decodeTestPng";
import { harnessProviders } from "./harnessProviders";

const png = decodeShippedRgbaPng("public/art/sprites/option-a/keeper-option-a-sheet.png");
const keeperSheet = new PixelBuffer(png.width, png.height);
keeperSheet.data.set(png.data);
const artCache = new Map<string, ReturnType<typeof buildKeeperGimmickSpriteBuffer>>();

function overrideBox(override: GimmickKeeperOverride, cam: HybridCameraState) {
  const p = projectPitch(override.position, cam);
  const { bucket, drawScale } = resolveHybridKeeperLod(p.scale);
  const key = override.pose + bucket;
  let art = artCache.get(key);
  if (!art) {
    art = buildKeeperGimmickSpriteBuffer(override.pose, bucket, "matchday", { manifest: atlas as never, keeperSheet });
    artCache.set(key, art);
  }
  return {
    left: p.screenX - art.anchorPxX * drawScale,
    right: p.screenX + (art.buffer.width - art.anchorPxX) * drawScale,
    top: p.screenY - Math.round(art.buffer.height * drawScale),
    bottom: p.screenY,
  };
}

const targets: Record<GoalAnimationId, [wide: number, dolly?: number]> = {
  // Shorter focal lengths track the tap-in run-ups into a 249 px goal at contact.
  tap_in_back_post: [193],
  tap_in_rebound_poach: [204],
  // Pushes in from 218 to 266 px while he runs; reduced motion holds 252 px (`calmWidths`).
  tap_in_goal_line_walk_in: [218],
  inside_box_near_post_drive: [200],
  inside_box_penalty_finesse: [200],
  inside_box_acrobatic_header_chip: [200],
  outside_box_top_bins_curler: [159],
  outside_box_dipping_knuckleball: [159],
  outside_box_edge_half_volley: [159],
  screamer_30_yard_thunderbastard: [84, 123],
  screamer_bicycle_scorpion_kick: [84, 123],
  screamer_banana_trivela_rocket: [84, 123],
  half_field_center_circle_lob: [56, 190],
  half_field_halfway_meteor_strike: [56, 190],
  half_field_no_look_rabona_wonder: [56, 190],
  miss_fingertip_save: [175, 228],
  miss_hit_the_woodwork: [175, 228],
  miss_skied_over_the_bar: [175],
};
const calmWidths: Partial<Record<GoalAnimationId, number>> = { tap_in_goal_line_walk_in: 252 };
const ids = Object.keys(targets) as GoalAnimationId[];
const rigs = ["striker", "bear"] as const;
const modes = [[false, "hold_wide"], [true, "hold_wide"], [true, "cut"]] as const;
const goalWidth = (camera: HybridCameraState) => {
  const mouth = hybridGoalMouthRect(camera);
  return mouth.right - mouth.left;
};

describe("PB05c S4 lens coverage", () => {
  it("keeps the idle APR anchors on both motion settings", () => {
    for (const rm of [false, true]) {
      expect(hybridGoalMouthRect(createBackViewCamera(rm))).toMatchObject({ top: 183, bottom: 222 });
    }
  });

  it("resolves every production id with both rig framings and an isolated cache", () => {
    expect(Object.keys(HYBRID_LENS_INTENTS).sort()).toEqual(Object.keys(GOAL_ANIMATIONS).sort());
    for (const id of ids) {
      for (const rig of rigs) {
        const legacy = getBackViewTimeline(id, rig);
        const timeline = getHybridBackViewTimeline(id, rig);
        expect(timeline).not.toBe(legacy);
        expect(getHybridBackViewTimeline(id, rig)).toBe(timeline);
        expect(getBackViewTimeline(id, rig)).toBe(legacy);
        const preset = resolveHybridCameraPreset(timeline);
        expect(preset.perRig?.[rig]?.camX).toBe(timeline.framingCamX);
        const cam = evaluateHybridClipCamera(preset, timeline, resolveHybridClipAnchors(timeline, false), rig, timeline.contactTimeMs);
        if (timeline.airborneContact) {
          expect(timeline.ballStart).toEqual(legacy.ballStart);
        } else if (id === "tap_in_goal_line_walk_in") {
          // Authored: the ball waits on the line and he plays it with his other boot, facing us.
          expect(timeline.ballStart).toEqual({ xM: 1.66, yM: 0.11, zM: 0.2 });
        } else {
          const dx = OPTION_A_CONTACT_BOOT_DX[rig][id] ?? CONTACT_BOOT_PX.dx;
          const px = projectPitch(timeline.ballStart, cam).screenX - projectPitch(timeline.strikerContact, cam).screenX;
          expect(px).toBe(timeline.mirror ? -dx : dx);
        }
        if (id === "tap_in_goal_line_walk_in") {
          expect(preset).toMatchObject({ strikerScale: 1, follow: "static", wide: { focalLength: 432, gapM: 12, camY: 4, horizonY: 122 } });
        }
      }
    }
    const drive = "inside_box_near_post_drive";
    expect(getHybridBackViewTimeline(drive, "striker").framingCamX).not.toBe(getHybridBackViewTimeline(drive, "bear").framingCamX);
  });

  it.each([
    ["tap_in_back_post", 7.7],
    ["tap_in_rebound_poach", 7.807518796992482],
  ] as const)("%s tracks the run-up and preserves the S4 boot contact and finish", (id, gapM) => {
    const source = getAuthoredBackViewTimeline(id);
    for (const rig of rigs) {
      const before = frameBackViewTimeline(source, rig, 0, 0, { wide: { focalLength: 400, gapM } });
      const timeline = getHybridBackViewTimeline(id, rig);
      const preset = resolveHybridCameraPreset(timeline);
      expect(preset).toMatchObject({ strikerScale: 1.2, follow: "track_striker_z" });
      expect(timeline.ballStart).toEqual(before.ballStart);
      expect(HYBRID_LENS_INTENTS[id].entryMs).toBeUndefined();
      for (const [rm, policy] of modes) {
        const anchors = resolveHybridClipAnchors(timeline, rm);
        for (const ms of [0, ...hybridClipTickTimesMs(timeline.contactTimeMs)]) {
          const cam = evaluateHybridClipCamera(preset, timeline, anchors, rig, ms, policy);
          const frame = sampleHybridClipFrame(timeline, ms, rm, cam);
          expect(frame.striker.projected.scale).toBeCloseTo(55.5, 8);
        }
        for (const ms of [500, ...hybridClipTickTimesMs(timeline.durationMs).filter((t) => t > 500)]) {
          expect(sampleHybridBallTrack(timeline, ms, rm)).toEqual(sampleHybridBallTrack(before, ms, rm));
        }
      }
    }
  });

  it.each(rigs)("#3 %s pushes in while he runs, stands still from the backheel on, and holds still under reduced motion", (rig) => {
    const timeline = getHybridBackViewTimeline("tap_in_goal_line_walk_in", rig);
    const preset = resolveHybridCameraPreset(timeline);
    const zs = (rm: boolean) => [0, ...hybridClipTickTimesMs(timeline.durationMs)].map((t) =>
      ({ t, z: evaluateHybridClipCamera(preset, timeline, resolveHybridClipAnchors(timeline, rm), rig, t).camZ }));
    const moving = zs(false);
    for (let i = 1; i < moving.length; i += 1) {
      const step = moving[i - 1]!.z - moving[i]!.z;
      expect(step, `${moving[i]!.t}`).toBeGreaterThanOrEqual(0);
      // No lurch: at most 10 m/s, and settled before he turns round.
      expect(step).toBeLessThanOrEqual(0.17);
      if (moving[i]!.t > 550) expect(step).toBeLessThanOrEqual(0.02);
      if (moving[i]!.t > timeline.contactTimeMs + 17) expect(step).toBe(0);
    }
    expect(new Set(zs(true).map(({ z }) => z)).size).toBe(1);
  });

  it.each(rigs)("#8 %s shows the run-up and box without moving the D2 knuckleball", (rig) => {
    const timeline = getHybridBackViewTimeline("outside_box_dipping_knuckleball", rig);
    // World-space contact from the S4 lens, before raising the camera.
    expect(timeline.ballStart).toEqual({
      xM: rig === "bear" ? 1.5978455242254992 : 1.5628219495416733, yM: 0.11, zM: 20.5,
    });
    expect(timeline.ballPath).toMatchObject({ type: "dip", apexYM: 4.2 });
    expect(timeline.ballTarget).toEqual({ xM: -0.45, yM: 0.92, zM: -2.2 });
    const preset = resolveHybridCameraPreset(timeline);
    const cam = evaluateHybridClipCamera(preset, timeline, resolveHybridClipAnchors(timeline, false), rig, timeline.contactTimeMs);
    expect(cam.camY).toBeGreaterThanOrEqual(3);
    expect(projectPitch(timeline.ballStart, cam).screenY - hybridGoalMouthRect(cam).bottom).toBeGreaterThanOrEqual(64);
  });

  it.each([
    "tap_in_back_post",
    "tap_in_rebound_poach",
    "inside_box_near_post_drive",
    "inside_box_penalty_finesse",
    "inside_box_acrobatic_header_chip",
    "miss_fingertip_save",
    "miss_hit_the_woodwork",
  ] as const)("%s keeps field players at human scale beside the native striker", (id) => {
    for (const rig of rigs) {
      const timeline = getHybridBackViewTimeline(id, rig);
      const preset = resolveHybridCameraPreset(timeline);
      for (const [rm, policy] of modes) {
        const anchors = resolveHybridClipAnchors(timeline, rm);
        const camera = evaluateHybridClipCamera(preset, timeline, anchors, rig, timeline.contactTimeMs, policy);
        expect(projectPitch(timeline.strikerContact, camera).scale).toBeGreaterThanOrEqual(55);
      }
    }
  });

  it.each([
    ["inside_box_near_post_drive", 27.3, 0.1],
    ["inside_box_penalty_finesse", 27.3, -0.1],
    ["inside_box_acrobatic_header_chip", 27.3, 0],
    ["miss_fingertip_save", 23.9, 0],
    ["miss_hit_the_woodwork", 23.9, 0],
    ["miss_skied_over_the_bar", 23.9, 0],
  ] as const)("Wave B %s preserves the S4 world track through the new lens", (id, goalScale, bearX) => {
    const source = getAuthoredBackViewTimeline(id);
    const wide = solveHybridWideLens(source.strikerContact.zM, goalScale);
    for (const rig of rigs) {
      const before = frameBackViewTimeline(source, rig, rig === "bear" ? bearX : 0, 0, { wide });
      const after = getHybridBackViewTimeline(id, rig);
      expect(after.ballStart).toEqual(before.ballStart);
      for (const rm of [false, true]) {
        for (const t of [0, ...hybridClipTickTimesMs(before.durationMs)]) {
          expect(sampleHybridBallTrack(after, t, rm)).toEqual(sampleHybridBallTrack(before, t, rm));
        }
      }
    }
  });

  it("cuts by default, blends for 200 ms on request and always cuts under RM", () => {
    for (const id of ids) {
      const timeline = getHybridBackViewTimeline(id);
      const preset = resolveHybridCameraPreset(timeline);
      for (const rm of [false, true]) {
        const anchors = resolveHybridClipAnchors(timeline, rm);
        const at = (t: number, transition?: "cut" | "blend") =>
          evaluateHybridClipCamera(preset, timeline, anchors, "striker", t, undefined, transition);
        expect(at(0)).toEqual(at(0, "cut"));
        expect(at(200, "blend")).toEqual(at(200));
        if (rm) expect(at(100, "blend")).toEqual(at(100));
        else {
          expect(at(100, "blend")).not.toEqual(at(100));
          for (const t of [0, ...hybridClipTickTimesMs(200)]) {
            const cam = at(t,"blend");
            const sample = sampleHybridClipFrame(timeline, t, false, cam);
            expect(sample.striker.projected.visible).toBe(true);
            expect(hybridRectOverflowPx(hybridGoalFrameBox(cam))).toBeLessThanOrEqual(0);
          }
        }
      }
    }
  });

  it("re-solves focal length and gap after a contact-depth change", () => {
    const t = getHybridBackViewTimeline("screamer_30_yard_thunderbastard");
    const a = resolveHybridCameraPreset(t).wide;
    const b = resolveHybridCameraPreset({ ...t, strikerContact: { ...t.strikerContact, zM: 35.4 } }).wide;
    expect(b.focalLength).toBeGreaterThan(a.focalLength);
    expect(b.focalLength / b.gapM).toBeCloseTo(a.focalLength / a.gapM, 9);
    expect(b.focalLength / (35.4 + b.gapM)).toBeCloseTo(11.5, 9);
  });

  it.each(ids)("C1b %s at every tick, exact beats and cuts", (id) => {
    const [wideTarget, endTarget] = targets[id];
    const widths = new Set<number>();
    const calm = new Set<number>();
    const endWidths = new Set<number>();
    for (const rig of rigs) {
      const timeline = getHybridBackViewTimeline(id, rig);
      const preset = resolveHybridCameraPreset(timeline);
      const plan = resolveHybridGimmickPlan(timeline);
      const scratch = createGimmickSampleScratch();
      const cut = hybridReducedMotionCutMs(preset, timeline, rig);
      if (!endTarget || timeline.outcome === "miss") expect(cut).toBeNull();
      else {
        expect(cut).not.toBeNull();
        const ball = sampleHybridBallTrack(timeline, cut!, true);
        const cam = evaluateHybridClipCamera(preset, timeline, resolveHybridClipAnchors(timeline, true), rig, cut!, "cut");
        expect(cam.presetLabel).toBe("cut");
        expect(cam.camZ - ball.position.zM).toBeGreaterThanOrEqual(REDUCED_MOTION_DOLLY_BALL_GAP_M);
      }
      for (const [rm, policy] of modes) {
        const providers = harnessProviders(id, rig, rm);
        const anchors = resolveHybridClipAnchors(timeline, rm);
        const times = new Set([0, ...hybridClipTickTimesMs(timeline.durationMs), ...Object.values(anchors.wall)]);
        if (cut !== null) times.add(cut);
        let seen = false;
        let gone = false;
        for (const t of [...times].sort((a,b) => a-b)) {
          const cam = evaluateHybridClipCamera(preset, timeline, anchors, rig, t, policy);
          const sample = sampleHybridClipFrame(timeline, t, rm, cam);
          const label = [id, rig, rm, policy, t].join("/");
          if (t === 0) (rm && calmWidths[id] ? calm : widths).add(goalWidth(cam));
          if (t === timeline.impactAtMs && !rm && endTarget) endWidths.add(goalWidth(cam));
          if (rm && (policy === "hold_wide" || !anchors.goal)) expect(cam.presetLabel, label).toBe("wide");
          if (t >= anchors.wall.cut) expect(cam.presetLabel, label).toBe("wide");
          const { shakeOffsetX: sx, shakeOffsetY: sy } = sample.camera;
          expect(sample.camera.zoom).toBe(1);
          const ball = sampleHybridBallTrack(timeline, t, rm);
          const ballBox = hybridBallBox(ball.position, cam);
          // D2: never truncate the clearance track. A pass may enter or a rebound may leave
          // once, but no protected point may be suppressed and every shot must be continuous.
          if (ball.visible && !sample.ball.visible) {
            expect(hybridRectOverflowPx(ballBox, sx, sy), label).toBeGreaterThan(0);
            if (!seen) expect(ball.segment).toBe("approach");
            else {
              expect(id).toBe("miss_hit_the_woodwork");
              expect(ball.segment).toBe("after_impact");
              gone = true;
            }
          }
          if (sample.ball.visible) {
            expect(gone, label).toBe(false);
            seen = true;
          }
          if (t >= timeline.contactTimeMs && t < timeline.impactAtMs) expect(sample.ball.visible, label).toBe(true);
          if (cam.presetLabel === "wide") {
            const striker = providers.strikerBox!(sample, cam, t);
            expect(striker, label).not.toBeNull();
            expect(hybridRectOverflowPx(striker!, sx, sy), label).toBeLessThanOrEqual(0);
          }
          const keeper = providers.keeperBox!(sample, cam)!;
          const boxes = [hybridGoalFrameBox(cam), keeper, sample.ball.visible ? ballBox : null];
          if (timeline.outcome === "half_field") {
            sampleGimmicks(plan, t, sample.animClockMs, cam.camZ, rm, 42, false, false, scratch);
            if (scratch.keeperOverride.active) boxes[1] = overrideBox(scratch.keeperOverride, cam);
          }
          boxes.forEach((box, index) => {
            if (!box) return;
            const margin = -hybridRectOverflowPx(box, sx, sy);
            expect(margin, label + "/" + index).toBeGreaterThanOrEqual(0);
          });
        }
        expect(seen).toBe(true);
      }
    }
    for (const width of widths) expect(Math.abs(width - wideTarget)).toBeLessThanOrEqual(2);
    expect(calm.size > 0).toBe(calmWidths[id] !== undefined);
    for (const width of calm) expect(Math.abs(width - calmWidths[id]!)).toBeLessThanOrEqual(2);
    if (endTarget) {
      expect(endWidths.size).toBeGreaterThan(0);
      for (const width of endWidths) expect(Math.abs(width - endTarget)).toBeLessThanOrEqual(2);
    }
  });
});

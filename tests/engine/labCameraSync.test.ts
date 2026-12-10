import { describe, expect, it } from "vitest";
import {
  CAMERA_HEIGHT_M,
  FOCAL_LENGTH_PX,
  HORIZON_Y,
  projectPitch,
  type PitchPoint,
} from "@/engine/stage/pitchProjection";
import {
  BICYCLE_OPTION_A_FRAMES,
  CURLER_OPTION_A_FRAMES,
  LAB_BONE_NAMES,
  LAB_DURATION_MS,
  computeOptionASharedLiftPx,
  createSyncedLabThreeCamera,
  evaluateCameraAtTime,
  evaluateLabSample,
  poseTime,
  projectPointWithThreeCamera,
  selectOptionAFrameSpec,
  syncLabThreeCamera,
  type LabActionId,
  type LabPlaybackState,
  type LabSkinId,
} from "@/prototypes/animation-lab";

function makeState(overrides: Partial<LabPlaybackState> = {}): LabPlaybackState {
  return {
    action: "curler",
    skin: "human_10",
    timeMs: 0,
    durationMs: LAB_DURATION_MS,
    playing: false,
    loop: true,
    speed: 1,
    cadence: "stepped_12",
    dollyCamera: false,
    reducedMotion: false,
    blinkOverlay: false,
    ...overrides,
  };
}

describe("Animation Lab — Camera Sync (Three.js PerspectiveCamera vs projectPitch)", () => {
  it("matches exact crown row 231, feet row 327, 96px height at 7.7m depth, and 18-yard line row 270 at camZ=28.9", () => {
    const camZ = 28.9;
    const stageCam = {
      camX: 0,
      camY: CAMERA_HEIGHT_M,
      camZ,
      focalLength: FOCAL_LENGTH_PX,
      horizonY: HORIZON_Y,
    };
    const threeCam = createSyncedLabThreeCamera();
    syncLabThreeCamera(threeCam, stageCam);

    // Striker standing at depth 7.7m (z = 21.2 when camZ = 28.9)
    const feetPt: PitchPoint = { xM: -2.0, yM: 0, zM: 21.2 };
    const crownPt: PitchPoint = { xM: -2.0, yM: 1.85, zM: 21.2 };
    const boxLinePt: PitchPoint = { xM: 0, yM: 0, zM: 16.5 };

    const feetPitch = projectPitch(feetPt, stageCam);
    const crownPitch = projectPitch(crownPt, stageCam);
    const boxPitch = projectPitch(boxLinePt, stageCam);

    const feetThree = projectPointWithThreeCamera(feetPt, threeCam);
    const crownThree = projectPointWithThreeCamera(crownPt, threeCam);
    const boxThree = projectPointWithThreeCamera(boxLinePt, threeCam);

    expect(feetPitch.screenY).toBe(327);
    expect(crownPitch.screenY).toBe(231);
    expect(feetPitch.screenY - crownPitch.screenY).toBe(96);
    expect(boxPitch.screenY).toBe(270);

    // 0px drift between Three.js PerspectiveCamera and projectPitch!
    expect(feetThree.screenX).toBe(feetPitch.screenX);
    expect(feetThree.screenY).toBe(feetPitch.screenY);
    expect(crownThree.screenX).toBe(crownPitch.screenX);
    expect(crownThree.screenY).toBe(crownPitch.screenY);
    expect(boxThree.screenX).toBe(boxPitch.screenX);
    expect(boxThree.screenY).toBe(boxPitch.screenY);
  });

  it("maintains 0px projection drift across the full pitch at multiple camera depths", () => {
    const threeCam = createSyncedLabThreeCamera();
    const testCamZs = [18.0, 28.7, 28.9, 37.3];
    const samplePoints: readonly PitchPoint[] = [
      { xM: -3.66, yM: 0, zM: 0 },
      { xM: 3.66, yM: 2.44, zM: 0 },
      { xM: 3.45, yM: 2.01, zM: -0.8 },
      { xM: -1.4, yM: 0, zM: 21.0 },
      { xM: -1.4, yM: 1.85, zM: 21.0 },
      { xM: -0.6, yM: 1.9, zM: 29.2 },
      { xM: 0, yM: 0, zM: 11.0 },
      { xM: 0, yM: 0, zM: 16.5 },
    ];

    for (const camZ of testCamZs) {
      const stageCam = {
        camX: 0,
        camY: CAMERA_HEIGHT_M,
        camZ,
        focalLength: FOCAL_LENGTH_PX,
        horizonY: HORIZON_Y,
      };
      syncLabThreeCamera(threeCam, stageCam);

      for (const pt of samplePoints) {
        if (camZ - pt.zM < 0.6) continue;
        const p2d = projectPitch(pt, stageCam);
        const p3d = projectPointWithThreeCamera(pt, threeCam);
        expect(p3d.screenX).toBe(p2d.screenX);
        expect(p3d.screenY).toBe(p2d.screenY);
      }
    }
  });
});

describe("Animation Lab — poseTime() Hit-Stops & 12 FPS Lock Anchoring", () => {
  it("never skips curler contact (550ms) or impact (1150ms) in 12 FPS stepped mode", () => {
    // Contact hold [550, 600)
    expect(poseTime(550, "curler", true, false)).toBe(550);
    expect(poseTime(575, "curler", true, false)).toBe(550);
    expect(poseTime(599, "curler", true, false)).toBe(550);
    // Contact release lock key 600
    expect(poseTime(600, "curler", true, false)).toBe(600);
    // Impact hold [1150, 1217)
    expect(poseTime(1150, "curler", true, false)).toBe(1150);
    expect(poseTime(1180, "curler", true, false)).toBe(1150);
    expect(poseTime(1216, "curler", true, false)).toBe(1150);
    // Celebration hop lock key 1300
    expect(poseTime(1300, "curler", true, false)).toBe(1300);
  });

  it("never skips bicycle contact (800ms) or impact (1133ms) and respects reducedMotion hold caps", () => {
    // Normal mode: contact hold 800..933ms (133ms), impact hold 1133..1233ms (100ms)
    expect(poseTime(800, "bicycle", true, false)).toBe(800);
    expect(poseTime(900, "bicycle", true, false)).toBe(800);
    expect(poseTime(932, "bicycle", true, false)).toBe(800);
    expect(poseTime(933, "bicycle", true, false)).toBe(933);

    expect(poseTime(1133, "bicycle", true, false)).toBe(1133);
    expect(poseTime(1200, "bicycle", true, false)).toBe(1133);
    expect(poseTime(1232, "bicycle", true, false)).toBe(1133);
    expect(poseTime(1400, "bicycle", true, false)).toBe(1400);

    // Reduced motion caps holds to 83ms (800..883ms and 1133..1216ms)
    expect(poseTime(882, "bicycle", false, true)).toBe(800);
    expect(poseTime(884, "bicycle", false, true)).toBe(884);
    expect(poseTime(1215, "bicycle", false, true)).toBe(1133);
    expect(poseTime(1217, "bicycle", false, true)).toBe(1217);
  });
});

describe("Animation Lab — Shared Choreography (Curler & Bicycle x Human & Bear)", () => {
  it("evaluates finite coordinates and unit quaternions across 0..2200ms for both actions and skins", () => {
    const actions: readonly LabActionId[] = ["curler", "bicycle"];
    const skins: readonly LabSkinId[] = ["human_10", "bear_9"];

    for (const action of actions) {
      for (const skin of skins) {
        for (let t = 0; t <= LAB_DURATION_MS; t += 25) {
          const sample = evaluateLabSample(
            makeState({ action, skin, timeMs: t, cadence: "smooth_60" })
          );

          expect(Number.isFinite(sample.groundPos.xM)).toBe(true);
          expect(Number.isFinite(sample.groundPos.zM)).toBe(true);
          expect(Number.isFinite(sample.camera.camZ)).toBe(true);
          expect(Number.isFinite(sample.ball.position.xM)).toBe(true);
          expect(Number.isFinite(sample.ball.position.yM)).toBe(true);
          expect(Number.isFinite(sample.ball.position.zM)).toBe(true);
          expect(Number.isFinite(sample.keeper.position.xM)).toBe(true);
          expect(Number.isFinite(sample.keeper.position.yM)).toBe(true);
          expect(Number.isFinite(sample.pose.pelvisDy)).toBe(true);

          for (const bone of LAB_BONE_NAMES) {
            const q = sample.pose.rotations[bone];
            const len = Math.hypot(q[0], q[1], q[2], q[3]);
            expect(len).toBeCloseTo(1, 4);
          }
        }
      }
    }
  });

  it("matches exact curler & bicycle trajectory landmarks and optional dolly camera", () => {
    // Curler landmarks
    const cStart = evaluateLabSample(makeState({ action: "curler", timeMs: 0 }));
    const cPlant = evaluateLabSample(makeState({ action: "curler", timeMs: 420 }));
    const cMidFlight = evaluateLabSample(makeState({ action: "curler", timeMs: 875 }));
    const cImpact = evaluateLabSample(makeState({ action: "curler", timeMs: 1150 }));
    const cSettled = evaluateLabSample(makeState({ action: "curler", timeMs: 1900 }));

    expect(cStart.groundPos.xM).toBeCloseTo(-2.0, 4);
    expect(cStart.groundPos.zM).toBeCloseTo(21.2, 4);
    expect(cStart.camera.camZ).toBeCloseTo(28.9, 4);

    expect(cPlant.groundPos.xM).toBeCloseTo(-1.4, 4);
    expect(cPlant.groundPos.zM).toBeCloseTo(21.0, 4);
    expect(cPlant.camera.camZ).toBeCloseTo(28.7, 4);

    // Mid-flight apex ~3.4m & positive right bend
    expect(cMidFlight.ball.position.yM).toBeCloseTo(3.4, 1);
    expect(cMidFlight.ball.position.xM).toBeGreaterThan(2.5);

    expect(cImpact.ball.position.xM).toBeCloseTo(3.45, 3);
    expect(cImpact.ball.position.yM).toBeCloseTo(2.01, 3);
    expect(cImpact.ball.position.zM).toBeCloseTo(-0.8, 3);
    expect(cImpact.netImpact.triggered).toBe(true);

    expect(cSettled.ball.position.xM).toBeCloseTo(3.3, 2);
    expect(cSettled.ball.position.yM).toBeCloseTo(0.11, 2);
    expect(cSettled.ball.position.zM).toBeCloseTo(-1.6, 2);

    // Bicycle landmarks + dolly camera
    const bContact = evaluateLabSample(makeState({ action: "bicycle", timeMs: 800 }));
    const bImpact = evaluateLabSample(makeState({ action: "bicycle", timeMs: 1133 }));
    const bCamLocked = evaluateCameraAtTime("bicycle", 1800, false, false);
    const bCamDolly = evaluateCameraAtTime("bicycle", 1800, true, false);

    expect(bContact.groundPos.xM).toBeCloseTo(-0.8, 4);
    expect(bContact.groundPos.zM).toBeCloseTo(29.6, 4);
    expect(bContact.camera.camZ).toBeCloseTo(37.3, 4);
    expect(bContact.ball.position.xM).toBeCloseTo(-0.6, 3);
    expect(bContact.ball.position.yM).toBeCloseTo(1.9, 3);
    expect(bContact.ball.position.zM).toBeCloseTo(29.2, 3);

    expect(bImpact.ball.position.xM).toBeCloseTo(2.4, 3);
    expect(bImpact.ball.position.yM).toBeCloseTo(1.9, 3);
    expect(bImpact.ball.position.zM).toBeCloseTo(-2.2, 3);

    expect(bCamLocked.camZ).toBeCloseTo(37.3, 4);
    expect(bCamDolly.camZ).toBeCloseTo(18.0, 2);
  });
});

describe("Animation Lab — Option A Frame Selection & Shared Lift Rule", () => {
  it("covers all 6 Curler (C1..C6) and 4 Bicycle (K1..K4) frames cleanly", () => {
    const curlerSeen = new Set<string>();
    for (let t = 0; t <= LAB_DURATION_MS; t += 10) {
      curlerSeen.add(selectOptionAFrameSpec("curler", t).id);
    }
    expect(Array.from(curlerSeen)).toEqual(CURLER_OPTION_A_FRAMES.map((f) => f.id));
    expect(curlerSeen.size).toBe(6);

    // Spot check exact boundaries for curler
    expect(selectOptionAFrameSpec("curler", 0).id).toBe("C1");
    expect(selectOptionAFrameSpec("curler", 250).id).toBe("C2");
    expect(selectOptionAFrameSpec("curler", 500).id).toBe("C3");
    expect(selectOptionAFrameSpec("curler", 560).id).toBe("C4");
    expect(selectOptionAFrameSpec("curler", 800).id).toBe("C5");
    expect(selectOptionAFrameSpec("curler", 1300).id).toBe("C6");

    const bicycleSeen = new Set<string>();
    for (let t = 0; t <= LAB_DURATION_MS; t += 10) {
      bicycleSeen.add(selectOptionAFrameSpec("bicycle", t).id);
    }
    expect(Array.from(bicycleSeen)).toEqual(BICYCLE_OPTION_A_FRAMES.map((f) => f.id));
    expect(bicycleSeen.size).toBe(4);

    // Spot check exact boundaries for bicycle
    expect(selectOptionAFrameSpec("bicycle", 200).id).toBe("K1");
    expect(selectOptionAFrameSpec("bicycle", 700).id).toBe("K2");
    expect(selectOptionAFrameSpec("bicycle", 850).id).toBe("K3");
    expect(selectOptionAFrameSpec("bicycle", 1600).id).toBe("K4");
  });

  it("computes exact Shared Lift Rule offset (0px at frame keyTime, positive lift during airborne hop/overhead)", () => {
    expect(computeOptionASharedLiftPx("curler", "human_10", 1300, 1300, false)).toBe(0);
    // At 1300ms hop (+0.26m) vs 1450ms land (-0.04m): lift difference is ~+16px
    const hopLift = computeOptionASharedLiftPx("curler", "human_10", 1300, 1450, false);
    expect(hopLift).toBe(Math.round(51.948 * (0.26 - -0.04)));

    // Bicycle at 800ms overhead (+0.46m) vs 450ms crouch (-0.24m): lift difference is ~+36px
    const overheadLift = computeOptionASharedLiftPx("bicycle", "bear_9", 800, 450, false);
    expect(overheadLift).toBe(Math.round(51.948 * (0.46 - -0.24)));
  });
});

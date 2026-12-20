/**
 * PB05c D2a (owner, 20 Dec 2026): hybrid-only curl override for #7 `outside_box_top_bins_curler`
 * (`src/engine/stage/hybrid/ballTrack.ts`). The production path (`backViewTimeline`) and the legacy
 * director stay byte-identical. Only the hybrid flight x changes.
 *
 * Required shape: a right-footed INSIDE-FOOT curler into the top-right corner. The ball sets off to
 * the RIGHT of the straight start-to-target line (wide of the far post), passes the wall's open right
 * end, is outside the frame in the wall-to-goal stretch, then hooks back LEFT late into the corner.
 * The owner rejected the first version ("the curl looks like a trivela"): an early drift LEFT round
 * the wall's left end, then a break right. `insideFootCurlerFailures` runs both shapes (and the
 * too-weak production bend) through the same predicates; the rejected one must fail them.
 *
 * Screen direction is measured against the projection of the straight start-to-target line with the
 * SAME y and z, never against the start-to-end chord: the chord mixes the height arc (apex 3.4 m)
 * into the sideways reading, so the production path reads "left of the chord" although its world
 * bend is to the right.
 */
import { describe, expect, it } from "vitest";
import type { GoalAnimationId } from "@/contracts/game";
import { GOAL_ANIMATIONS } from "@/contracts/game";
import {
  computeAnimClockMs,
  getBackViewTimeline,
  sampleBallFlight,
  warpBallFlightT,
  type BackViewAnimationTimeline,
} from "@/engine/stage/backViewTimeline";
import { HYBRID_CURL_OVERRIDES, sampleHybridBallFlight, sampleHybridBallTrack } from "@/engine/stage/hybrid/ballTrack";
import {
  evaluateHybridClipCamera,
  getHybridBackViewTimeline,
  resolveHybridCameraPreset,
  sampleHybridClipFrame,
} from "@/engine/stage/hybrid/cameraPresets";
import { resolveHybridClipAnchors } from "@/engine/stage/hybrid/clipAnchors";
import { OUTSIDE_BOX_TOP_BINS_CURLER_SQUAD } from "@/engine/stage/hybrid/clips";
import { runHybridClipHarness } from "@/engine/stage/hybrid/constraintHarness";
import { hybridBallBox, type ScreenBox } from "@/engine/stage/hybrid/framingCheck";
import { createHybridGimmickContext, resolveHybridGimmickPlan, sampleHybridGimmickHumans } from "@/engine/stage/hybrid/gimmickActors";
import { HYBRID_BALL_RADIUS_M, HYBRID_NPC_BALL_CLEARANCE_M, hybridNpcBody } from "@/engine/stage/hybrid/npcBodyVolumes";
import type { HybridRigKind } from "@/engine/stage/hybrid/types";
import { GOAL_HALF_WIDTH_M, GOAL_HEIGHT_M, projectPitch, type PitchPoint } from "@/engine/stage/pitchProjection";
import { harnessProviders, keeperBoxProvider } from "./harnessProviders";

const CURLER: GoalAnimationId = "outside_box_top_bins_curler";
const BANANA: GoalAnimationId = "screamer_banana_trivela_rocket";
const IDS = Object.keys(GOAL_ANIMATIONS) as GoalAnimationId[];
const RIGS: readonly HybridRigKind[] = ["striker", "bear"];
const WALL_Z_M = 11.35;
/** Half of a real 0.12 m goal post, on the drawn post axis x = GOAL_HALF_WIDTH_M. */
const POST_HALF_WIDTH_M = 0.06;
/** The last 150 ms of the flight: "the final segment" for the direction checks. */
const FINAL_SEGMENT_MS = 150;

type Sampler = (timeline: BackViewAnimationTimeline, ms: number) => PitchPoint;

/** Every integer ms of the flight, plus the exact endpoints. */
function flightMs(timeline: BackViewAnimationTimeline): number[] {
  const out: number[] = [];
  for (let ms = timeline.flightStartMs; ms <= timeline.impactAtMs; ms += 1) out.push(ms);
  return out;
}

function warpedT(timeline: BackViewAnimationTimeline, ms: number): number {
  return warpBallFlightT("curl", (ms - timeline.flightStartMs) / (timeline.impactAtMs - timeline.flightStartMs));
}

/** Same y and z as the sampled ball, x on the straight start-to-target line at the same progress. */
function straightLine(timeline: BackViewAnimationTimeline, ms: number, ball: PitchPoint): PitchPoint {
  const { ballStart: s, ballTarget: e } = timeline;
  return { ...ball, xM: s.xM + (e.xM - s.xM) * warpedT(timeline, ms) };
}

/**
 * The REJECTED first override (owner: "looks like a trivela"), re-implemented as a negative control:
 * x = x0 + (xLegacy - x0) * smootherstep((t - 0.3) / 0.55) - 0.6 * A(t / 0.85) for t < 0.85, else
 * xLegacy; A(u) = 6.75 u (1 - u)^2.
 */
const rejectedTrivela: Sampler = (timeline, ms) => {
  const legacy = sampleBallFlight(timeline, ms);
  const t = warpedT(timeline, ms);
  if (ms <= timeline.flightStartMs || ms >= timeline.impactAtMs || t >= 0.85) return legacy;
  const v = Math.max(0, Math.min(1, (t - 0.3) / 0.55));
  const smoother = v * v * v * (v * (6 * v - 15) + 10);
  const u = t / 0.85;
  const x0 = timeline.ballStart.xM;
  return { ...legacy, xM: x0 + (legacy.xM - x0) * smoother - 0.6 * 6.75 * u * (1 - u) * (1 - u) };
};

interface TracePoint {
  readonly ms: number;
  readonly ball: PitchPoint;
  /** Drawn ball screen x, and the screen x of the straight line with the same y/z. */
  readonly sx: number;
  readonly straightSx: number;
}

/** Flight trace through the clip's hybrid camera (hold_wide, static on #7). */
function trace(rig: HybridRigKind, sampler: Sampler): TracePoint[] {
  const timeline = getHybridBackViewTimeline(CURLER, rig);
  const preset = resolveHybridCameraPreset(timeline);
  const anchors = resolveHybridClipAnchors(timeline, false);
  return flightMs(timeline).map((ms) => {
    const camera = evaluateHybridClipCamera(preset, timeline, anchors, rig, ms, "hold_wide");
    const ball = sampler(timeline, ms);
    return {
      ms,
      ball,
      sx: projectPitch(ball, camera).screenX,
      straightSx: projectPitch(straightLine(timeline, ms, ball), camera).screenX,
    };
  });
}

interface CurlMetrics {
  /** Lowest world x minus the start x (< 0: the ball drifts left first). */
  readonly minXFromStartM: number;
  /** Lowest world x minus the straight line (< 0: left of the straight line somewhere). */
  readonly minRightOfStraightM: number;
  /** Most negative / largest screen offset right of the straight line (px). */
  readonly minScreenRightPx: number;
  readonly maxScreenRightPx: number;
  /** World x max minus the target x (the hook-back), and where the max is. */
  readonly hookBackM: number;
  readonly peakMs: number;
  /** World x rises anywhere between its max and impact. */
  readonly worldRisesAfterPeak: boolean;
  /** Screen x max minus screen x at impact (px), and where the screen max is. */
  readonly screenHookPx: number;
  readonly screenPeakMs: number;
  /** Screen x rises anywhere after its max. */
  readonly screenRisesAfterPeak: boolean;
  /** Screen x at impact minus screen x FINAL_SEGMENT_MS earlier (< 0: right-to-left). */
  readonly finalSegmentScreenDxPx: number;
  /** World x at impact minus world x FINAL_SEGMENT_MS earlier (< 0: right-to-left). */
  readonly finalSegmentWorldDxM: number;
}

function curlMetrics(rig: HybridRigKind, sampler: Sampler): CurlMetrics {
  const timeline = getHybridBackViewTimeline(CURLER, rig);
  const pts = trace(rig, sampler);
  const last = pts.at(-1)!;
  const segStart = pts.find((p) => p.ms === timeline.impactAtMs - FINAL_SEGMENT_MS)!;
  const xs = pts.map((p) => p.ball.xM);
  const peak = pts[xs.indexOf(Math.max(...xs))]!;
  const sxs = pts.map((p) => p.sx);
  const screenPeak = pts[sxs.indexOf(Math.max(...sxs))]!;
  const risesAfter = (from: TracePoint, value: (p: TracePoint) => number) =>
    pts.slice(pts.indexOf(from) + 1).some((p, i, rest) => value(p) > value(i === 0 ? from : rest[i - 1]!));
  return {
    minXFromStartM: Math.min(...xs) - timeline.ballStart.xM,
    minRightOfStraightM: Math.min(...pts.map((p) => p.ball.xM - straightLine(timeline, p.ms, p.ball).xM)),
    minScreenRightPx: Math.min(...pts.map((p) => p.sx - p.straightSx)),
    maxScreenRightPx: Math.max(...pts.map((p) => p.sx - p.straightSx)),
    hookBackM: peak.ball.xM - timeline.ballTarget.xM,
    peakMs: peak.ms,
    worldRisesAfterPeak: risesAfter(peak, (p) => p.ball.xM),
    screenHookPx: screenPeak.sx - last.sx,
    screenPeakMs: screenPeak.ms,
    screenRisesAfterPeak: risesAfter(screenPeak, (p) => p.sx),
    finalSegmentScreenDxPx: last.sx - segStart.sx,
    finalSegmentWorldDxM: last.ball.xM - segStart.ball.xM,
  };
}

type ShapeFailure =
  | "drifts_left_first"
  | "left_of_straight_line"
  | "no_right_bulge_on_screen"
  | "no_hook_back"
  | "final_segment_left_to_right";

/** Empty for a right-footed inside-foot curler into the top-right corner that reads on screen. */
function insideFootCurlerFailures(m: CurlMetrics): ShapeFailure[] {
  const out: ShapeFailure[] = [];
  if (m.minXFromStartM < 0) out.push("drifts_left_first");
  if (m.minRightOfStraightM < 0) out.push("left_of_straight_line");
  if (m.minScreenRightPx < 0 || m.maxScreenRightPx < 40) out.push("no_right_bulge_on_screen");
  if (m.hookBackM < 1) out.push("no_hook_back");
  if (m.worldRisesAfterPeak || m.screenRisesAfterPeak || m.screenHookPx < 40 || m.finalSegmentScreenDxPx > -10 || m.finalSegmentWorldDxM >= 0) {
    out.push("final_segment_left_to_right");
  }
  return out;
}

describe("D2a hybrid curl override (#7): contract", () => {
  it("is selected for #7 only; every other clip (incl. #12) flies the production path on every ms", () => {
    expect(Object.keys(HYBRID_CURL_OVERRIDES)).toEqual([CURLER]);
    for (const id of IDS) {
      if (id === CURLER) continue;
      for (const rig of RIGS) {
        const timeline = getHybridBackViewTimeline(id, rig);
        for (const ms of flightMs(timeline)) {
          expect(sampleHybridBallFlight(timeline, ms), `${id}/${rig}/${ms}`).toEqual(sampleBallFlight(timeline, ms));
        }
      }
    }
  });

  it("keeps the start, the target and the contact / flightStart / impact times of the production timeline", () => {
    for (const rig of RIGS) {
      const hybrid = getHybridBackViewTimeline(CURLER, rig);
      const legacy = getBackViewTimeline(CURLER, rig);
      expect([hybrid.contactTimeMs, hybrid.flightStartMs, hybrid.impactAtMs]).toEqual([legacy.contactTimeMs, legacy.flightStartMs, legacy.impactAtMs]);
      // The hybrid timeline's kick spot is re-framed for the hybrid lens (pre-existing S4
      // `frameBackViewTimeline`, < 1 mm here); D2a keeps that timeline's own endpoints exactly.
      expect(hybrid.ballTarget).toEqual(legacy.ballTarget);
      expect(hybrid.ballTarget).toEqual({ xM: 3.43, yM: 2.01, zM: -0.8 });
      expect(sampleHybridBallFlight(hybrid, hybrid.contactTimeMs)).toEqual(hybrid.ballStart);
      expect(sampleHybridBallFlight(hybrid, hybrid.flightStartMs)).toEqual(hybrid.ballStart);
      expect(sampleHybridBallFlight(hybrid, hybrid.impactAtMs)).toEqual(hybrid.ballTarget);
      // Continuous into both endpoints (no jump on the first / last flight ms).
      expect(Math.abs(sampleHybridBallFlight(hybrid, hybrid.flightStartMs + 1).xM - hybrid.ballStart.xM)).toBeLessThan(0.05);
      expect(Math.abs(sampleHybridBallFlight(hybrid, hybrid.impactAtMs - 1).xM - hybrid.ballTarget.xM)).toBeLessThan(0.01);
    }
  });

  it("changes x only: y and z are the production values bit for bit, so every depth crossing is unchanged", () => {
    for (const rig of RIGS) {
      const timeline = getHybridBackViewTimeline(CURLER, rig);
      let changed = 0;
      for (const ms of flightMs(timeline)) {
        const hybrid = sampleHybridBallFlight(timeline, ms);
        const legacy = sampleBallFlight(timeline, ms);
        expect({ yM: hybrid.yM, zM: hybrid.zM }).toEqual({ yM: legacy.yM, zM: legacy.zM });
        if (hybrid.xM !== legacy.xM) changed += 1;
      }
      expect(changed).toBe(timeline.impactAtMs - timeline.flightStartMs - 1); // every interior ms
      // Same gimmick pass time and plan as production (C12 inputs).
      expect(resolveHybridGimmickPlan(timeline)!.tPassMs).toBe(798);
    }
  });

  it("enters the goal through the mouth: clears the far post, inside it and under the bar at the goal line", () => {
    for (const rig of RIGS) {
      const timeline = getHybridBackViewTimeline(CURLER, rig);
      const line = flightMs(timeline).map((ms) => sampleHybridBallFlight(timeline, ms)).find((p) => p.zM <= 0)!;
      // MEASURED: x 3.439, y 2.14 at the first ms behind the line (production x 3.401).
      expect(line.xM + HYBRID_BALL_RADIUS_M).toBeLessThanOrEqual(GOAL_HALF_WIDTH_M - 0.1);
      expect(line.xM).toBeGreaterThan(timeline.ballTarget.xM); // still coming in from the right
      expect(line.yM + HYBRID_BALL_RADIUS_M).toBeLessThanOrEqual(GOAL_HEIGHT_M);
      // The post is drawn on its axis x = 3.66 (3 px stroke, ~0.14 m at goal depth); a real post is
      // 0.12 m. Ball surface to post surface over the last 2 m before the line and through the net
      // depth: MEASURED 0.051 m (production 0.090 m). Ending the hook on the goal line instead clipped
      // the post (-0.026 m) and a hook ending at impact entered through the side netting.
      let clearance = Infinity;
      for (const ms of flightMs(timeline)) {
        const p = sampleHybridBallFlight(timeline, ms);
        if (p.zM < 2 && p.zM > -0.3) clearance = Math.min(clearance, Math.hypot(p.xM - GOAL_HALF_WIDTH_M, p.zM) - HYBRID_BALL_RADIUS_M - POST_HALF_WIDTH_M);
        if (p.zM <= 0) expect(p.xM + HYBRID_BALL_RADIUS_M + POST_HALF_WIDTH_M, `${rig}/${ms}`).toBeLessThan(GOAL_HALF_WIDTH_M);
      }
      expect(clearance, rig).toBeGreaterThanOrEqual(0.04);
    }
  });

  it("is what the hybrid stage draws and what the C4 sweep checks (sampleHybridClipFrame, sampleHybridBallTrack)", () => {
    for (const rig of RIGS) {
      for (const rm of [false, true]) {
        const timeline = getHybridBackViewTimeline(CURLER, rig);
        const preset = resolveHybridCameraPreset(timeline);
        const anchors = resolveHybridClipAnchors(timeline, rm);
        for (const ms of [650, 750, 850, 950, 1050, 1130]) {
          const camera = evaluateHybridClipCamera(preset, timeline, anchors, rig, ms, "hold_wide");
          const frame = sampleHybridClipFrame(timeline, ms, rm, camera);
          const expected = sampleHybridBallFlight(timeline, ms);
          expect(frame.ball.position).toEqual(expected);
          expect(frame.ball.projected).toEqual(projectPitch(expected, frame.camera));
          expect(frame.ball.visible).toBe(true);
          expect(sampleHybridBallTrack(timeline, ms, rm).position).toEqual(expected);
        }
      }
    }
  });
});

describe("D2a hybrid curl override (#7): a right-footed inside-foot curler", () => {
  it("bulges RIGHT of the straight line (world and screen), goes wide of the far post, then hooks back LEFT", () => {
    for (const rig of RIGS) {
      const timeline = getHybridBackViewTimeline(CURLER, rig);
      const m = curlMetrics(rig, sampleHybridBallFlight);
      expect(insideFootCurlerFailures(m), rig).toEqual([]);
      // Sets off right: never left of the start x or of the straight line, already right at +17 ms.
      expect(m.minXFromStartM).toBeGreaterThanOrEqual(0);
      expect(m.minRightOfStraightM).toBeGreaterThanOrEqual(0);
      const first = sampleHybridBallFlight(timeline, timeline.flightStartMs + 17);
      expect(first.xM).toBeGreaterThan(straightLine(timeline, timeline.flightStartMs + 17, first).xM);
      // MEASURED (both rigs): screen offset right of the straight line up to 80 px (production 29 px),
      // never left of it.
      expect(m.minScreenRightPx).toBeGreaterThanOrEqual(0);
      expect(m.maxScreenRightPx).toBeGreaterThanOrEqual(60);
      // MEASURED: world x max 4.89 at 960 ms, hook-back 1.46 m into the target.
      expect(m.hookBackM).toBeGreaterThanOrEqual(1.3);
      expect(m.hookBackM).toBeLessThanOrEqual(2);
      // Outside the frame for most of the wall-to-goal stretch (MEASURED 839-1071 ms, 233 ms).
      const wide = flightMs(timeline).filter((ms) => {
        const p = sampleHybridBallFlight(timeline, ms);
        return p.zM < WALL_Z_M && p.zM > 0 && p.xM - HYBRID_BALL_RADIUS_M > GOAL_HALF_WIDTH_M;
      });
      expect(wide.length).toBeGreaterThanOrEqual(200);
    }
  });

  it("hooks late and visibly on screen: right-to-left from the screen peak into the corner", () => {
    for (const rig of RIGS) {
      const timeline = getHybridBackViewTimeline(CURLER, rig);
      const m = curlMetrics(rig, sampleHybridBallFlight);
      // MEASURED: screen peak at 903 ms (55 % of the flight), 55 px right of the corner's screen x,
      // then non-increasing to impact. World peak at 960 ms (65 %), then monotonic to the target.
      expect(m.screenHookPx).toBeGreaterThanOrEqual(45);
      expect(m.screenPeakMs).toBeGreaterThanOrEqual(timeline.flightStartMs + 0.5 * (timeline.impactAtMs - timeline.flightStartMs));
      expect(m.screenRisesAfterPeak).toBe(false);
      expect(m.worldRisesAfterPeak).toBe(false);
      expect(m.peakMs).toBeGreaterThanOrEqual(timeline.flightStartMs + 0.65 * (timeline.impactAtMs - timeline.flightStartMs));
      // Final 150 ms: right-to-left on screen and in the world (MEASURED -44 px / -1.32 m; production
      // -3 px / +0.33 m).
      expect(m.finalSegmentScreenDxPx).toBeLessThanOrEqual(-30);
      expect(m.finalSegmentWorldDxM).toBeLessThan(-0.5);
    }
  });

  it("REGRESSION: the rejected trivela shape (drift left, then break right) fails the inside-foot predicates", () => {
    for (const rig of RIGS) {
      const trivela = curlMetrics(rig, rejectedTrivela);
      const failures = insideFootCurlerFailures(trivela);
      // Initial leftward drift (MEASURED min x 0.6 m left of the start) ...
      expect(failures).toContain("drifts_left_first");
      expect(failures).toContain("left_of_straight_line");
      expect(trivela.minXFromStartM).toBeLessThan(-0.4);
      expect(trivela.minScreenRightPx).toBeLessThan(-40); // MEASURED 75 px LEFT of the straight line on screen
      // ... and the final segment moving left-to-right in the world: it never gets right of the
      // target and is still moving right at impact (MEASURED +0.40 m over the last 150 ms).
      expect(failures).toContain("final_segment_left_to_right");
      expect(failures).toContain("no_hook_back");
      expect(trivela.finalSegmentWorldDxM).toBeGreaterThan(0);
      expect(trivela.worldRisesAfterPeak || trivela.hookBackM <= 0).toBe(true);
      // The weak production bend is not enough either (the reason D2a exists).
      const legacy = insideFootCurlerFailures(curlMetrics(rig, sampleBallFlight));
      expect(legacy).toContain("no_hook_back");
      expect(legacy).toContain("no_right_bulge_on_screen");
    }
  });

  it("#12 trivela keeps its production curl (not flat: 78 % of the lateral travel in the last 40 % of flight time)", () => {
    const timeline = getHybridBackViewTimeline(BANANA, "striker");
    const at60 = sampleBallFlight(timeline, timeline.flightStartMs + 0.6 * (timeline.impactAtMs - timeline.flightStartMs));
    const lateShare = (timeline.ballTarget.xM - at60.xM) / (timeline.ballTarget.xM - timeline.ballStart.xM);
    expect(lateShare).toBeGreaterThan(0.7);
    expect(HYBRID_CURL_OVERRIDES[BANANA]).toBeUndefined();
  });
});

describe("D2a hybrid curl override (#7): keeper and wall still read", () => {
  const boxGap = (a: ScreenBox, b: ScreenBox) => Math.max(a.left - b.right, b.left - a.right, a.top - b.bottom, b.top - a.bottom);

  it("never meets the diving keeper's box earlier or deeper than the production ball (push to impact)", () => {
    const keeperBox = keeperBoxProvider();
    for (const rig of RIGS) {
      for (const rm of [false, true]) {
        const timeline = getHybridBackViewTimeline(CURLER, rig);
        const preset = resolveHybridCameraPreset(timeline);
        const anchors = resolveHybridClipAnchors(timeline, rm);
        let pushed = false;
        let hybridMin = Infinity;
        let legacyMin = Infinity;
        let hybridFirstOverlapMs = Infinity;
        let legacyFirstOverlapMs = Infinity;
        for (const ms of flightMs(timeline)) {
          const camera = evaluateHybridClipCamera(preset, timeline, anchors, rig, ms, "hold_wide");
          const frame = sampleHybridClipFrame(timeline, ms, rm, camera);
          pushed ||= /^(push|dive|save)/.test(String(frame.keeper.frameId));
          if (!pushed) continue;
          const keeper = keeperBox(frame, camera)!;
          const hybridGap = boxGap(hybridBallBox(frame.ball.position, camera), keeper);
          const legacyGap = boxGap(hybridBallBox(sampleBallFlight(timeline, ms), camera), keeper);
          hybridMin = Math.min(hybridMin, hybridGap);
          legacyMin = Math.min(legacyMin, legacyGap);
          if (hybridGap < 0) hybridFirstOverlapMs = Math.min(hybridFirstOverlapMs, ms);
          if (legacyGap < 0) legacyFirstOverlapMs = Math.min(legacyFirstOverlapMs, ms);
        }
        expect(pushed).toBe(true);
        // MEASURED: both -6.1 px at ~1145 ms (fingertips at the corner), where the paths are < 1 cm apart;
        // first overlap 1102 ms (production 1085 ms).
        expect(hybridMin, `${rig}/rm=${rm}`).toBeGreaterThanOrEqual(legacyMin);
        expect(hybridFirstOverlapMs, `${rig}/rm=${rm}`).toBeGreaterThanOrEqual(legacyFirstOverlapMs);
      }
    }
  });

  it("passes the regulated wall on its open RIGHT end at the production height; C1-C12 green, zonal defender clear", () => {
    for (const rig of RIGS) {
      const timeline = getHybridBackViewTimeline(CURLER, rig);
      const plan = resolveHybridGimmickPlan(timeline)!;
      const ctx = createHybridGimmickContext(timeline, OUTSIDE_BOX_TOP_BINS_CURLER_SQUAD.gimmick);
      const anchors = resolveHybridClipAnchors(timeline, false);
      const camera = evaluateHybridClipCamera(resolveHybridCameraPreset(timeline), timeline, anchors, rig, plan.tPassMs, "hold_wide");
      const wall = sampleHybridGimmickHumans(ctx, plan.tPassMs, computeAnimClockMs(timeline, plan.tPassMs, false), camera.camZ, false, 0, camera)
        .filter((actor) => actor.role === "defender");
      expect(wall).toHaveLength(4);
      // The wall itself is the production wall (positions unchanged; pins in the S3 harness test).
      const slotXs = wall.map((actor) => actor.xM);
      expect(Math.min(...slotXs)).toBeCloseTo(0.19, 2);
      expect(Math.max(...slotXs)).toBeCloseTo(1.75, 2);
      const pass = sampleHybridBallFlight(timeline, plan.tPassMs);
      expect(pass.yM).toBe(sampleBallFlight(timeline, plan.tPassMs).yM); // production height
      // Right of the outermost slot's hop reach (MEASURED 0.60 m; production ball over slots 2-3).
      const rightOfWall = pass.xM - HYBRID_BALL_RADIUS_M - (Math.max(...slotXs) + hybridNpcBody("def_hop_air").halfWidthM);
      expect(rightOfWall).toBeGreaterThanOrEqual(0.3);
      const atWall = flightMs(timeline).map((ms) => sampleHybridBallFlight(timeline, ms)).find((p) => p.zM <= WALL_Z_M)!;
      expect(atWall.xM).toBeGreaterThan(Math.max(...slotXs) + 0.8); // MEASURED 3.04 m
      for (const rm of [false, true]) {
        for (const policy of ["hold_wide", "cut"] as const) {
          const r = runHybridClipHarness({
            spec: OUTSIDE_BOX_TOP_BINS_CURLER_SQUAD, rig, reducedMotion: rm, policy,
            providers: harnessProviders(CURLER, rig, rm),
          });
          expect(r.violations, `${rig}/rm=${rm}/${policy}`).toEqual([]);
          for (const [id, gap] of Object.entries(r.c4.perActorGapM)) {
            expect(gap, id).toBeGreaterThanOrEqual(HYBRID_NPC_BALL_CLEARANCE_M);
          }
          // The zonal defender (far left edge) is nowhere near the right-side curler.
          expect(r.c4.perActorGapM.t3_rival_edge).toBeGreaterThan(2);
          // Ball inside the phone PAR on every tick (MEASURED 4.5 px margin: the bulge is PAR-bound).
          expect(r.c1.ballPx).toBeLessThanOrEqual(0);
          // Pinned wall coverage (Q13a) does not grow: the wall draws as before.
          expect(r.c2.withWallT0).toBeLessThanOrEqual(0.31);
          expect(r.c2.withWallMeanPostKick).toBeLessThanOrEqual(0.351);
        }
      }
    }
  });
});

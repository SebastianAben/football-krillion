import { sampleCameraShake, TRAUMA_DECAY_PER_SEC } from "@/engine/stage/cameraController";
import { projectPitch } from "@/engine/stage/pitchProjection";
import type { PitchPoint } from "@/engine/stage/pitchProjection";
import { AB_TICK_MS, getClipBeats } from "./abClock";
import { sampleHybridBallPos, solveHybridClip } from "./abSolver";
import type { AbClipId, AbSampleHybrid, AbSkinId, HybridWallActorSample, SquashPair } from "./abTypes";
import { clamp01, easeOutCubic } from "@/engine/stage/hybrid/easing";
import { selectHybridArtBucket } from "@/engine/stage/hybrid/perspectiveLod";
import { sampleHybridSquad } from "./hybridSquad";
import {
  evaluateHybridCamera,
  HYBRID_REACTION_DELAY_MS,
  HYBRID_WORLD_LAYOUT,
  hybridStrikerPlantScreen,
} from "./hybridFraming";

const ZERO = [0, 0] as const;
const STRIDES = ["sprint_0", "sprint_1", "sprint_2", "sprint_3"] as const;
/**
 * Airplane loop as offsets from the wide-camera striker plant. The plant sits near the bottom of
 * the PAR on both lenses, so the loop swings out to camera-left and slightly upfield (never below
 * the plant row) to keep the whole figure inside the production PAR.
 */
const AIRPLANE_OFFSETS = [
  { x: -34, y: -4 }, { x: -60, y: -10 }, { x: -48, y: -18 },
  { x: -26, y: -14 }, { x: -20, y: -8 },
] as const;
const lerp = (from: number, to: number, u: number) => from + (to - from) * u;
const rounded = (px: number) => Math.round(px) || 0;
const scaleSquash = ([w, h]: SquashPair, scale: number): SquashPair => [
  Math.sign(w) * Math.round(Math.abs(w) * scale) || 0,
  Math.sign(h) * Math.round(Math.abs(h) * scale) || 0,
];

function getTimeline(clip: AbClipId, reducedMotion: boolean) {
  const beats = getClipBeats(clip, reducedMotion);
  const c = beats.leadB;
  const f = c + beats.contactHitstopB;
  const i = f + beats.flightB;
  const iEnd = i + beats.impactHitstopB;
  const reaction = i + HYBRID_REACTION_DELAY_MS;
  const thunder = clip === "ab_thunder_linked";
  return { c, f, i, iEnd, reaction, celebration: thunder ? reaction : iEnd, thunder, duration: beats.durationMs };
}

type Timeline = ReturnType<typeof getTimeline>;
type Striker = Pick<AbSampleHybrid,
  "strikerWorld" | "strikerScreenOverride" | "strikerCellId" | "strikerMirror" |
  "strikerSquash" | "strikerLiftPx" | "strikerLeanPx" | "strikerFace" |
  "strikerCheekCols" | "activePoseLabel">;

function sampleAirplane(elapsed: number, plant: { readonly x: number; readonly y: number }) {
  const path = AIRPLANE_OFFSETS.map((o) => ({ x: plant.x + o.x, y: plant.y + o.y }));
  let remaining = Math.max(0, elapsed) / AB_TICK_MS * 1.8;
  for (let step = 1; step < path.length; step += 1) {
    const from = path[step - 1]!;
    const to = path[step]!;
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    if (remaining <= length) {
      const u = remaining / length;
      return {
        point: {
          x: Math.max(plant.x - 86, Math.min(plant.x - 5, rounded(lerp(from.x, to.x, u)))),
          y: Math.min(plant.y, rounded(lerp(from.y, to.y, u))),
        },
        bank: step > 1 && remaining < 1.8,
      };
    }
    remaining -= length;
  }
  return { point: path[path.length - 1]!, bank: false };
}

function sampleStriker(t: number, clip: AbClipId, skin: AbSkinId, rm: boolean, timeline: Timeline): Striker {
  const { c, f, i, celebration, thunder, duration } = timeline;
  const { strikerStart, strikerPlant } = HYBRID_WORLD_LAYOUT[clip];
  const coil = thunder ? "backswing_power" : "windup_34";
  const follow = thunder ? "laces_follow" : "wrap_follow";
  const base = {
    strikerWorld: strikerPlant,
    strikerScreenOverride: null,
    strikerMirror: false,
    strikerLiftPx: 0,
    strikerLeanPx: 0,
    strikerCheekCols: 0 as const,
    strikerFace: "none" as const,
  };
  function pose(
    strikerCellId: Striker["strikerCellId"],
    activePoseLabel: string,
    squash: SquashPair = ZERO,
    extra: Partial<Striker> = {},
  ): Striker {
    return { ...base, strikerCellId, activePoseLabel, strikerSquash: squash, ...extra };
  }

  const runEnd = c - 240;
  const coilPeak = c - 150;
  if (t < coilPeak) {
    const u = t < runEnd ? 0.85 * t / runEnd : 0.85 + 0.15 * easeOutCubic((t - runEnd) / 90);
    const strikerWorld = {
      xM: lerp(strikerStart.xM, strikerPlant.xM, u),
      yM: 0,
      zM: lerp(strikerStart.zM, strikerPlant.zM, u),
    };
    if (t < runEnd) {
      const step = Math.min(3, Math.floor(t / (runEnd / 4)));
      return pose(STRIDES[step]!, STRIDES[step]!, step % 2 === 0 ? [2, -4] : [-2, 4], { strikerWorld });
    }
    return pose(coil, "coil_load", [4, -5], { strikerWorld, strikerFace: "grit", strikerCheekCols: 4 });
  }
  if (t < c - 60) {
    return pose(coil, "coil_peak", thunder ? [6, -11] : [5, -9], { strikerFace: "grit", strikerCheekCols: 4 });
  }
  if (t < c) {
    const smearA = t < c - 60 + 2 * AB_TICK_MS;
    return pose(thunder ? "laces_smear" : "smear_instep", smearA ? "smear_a" : "smear_b", smearA ? [-2, 4] : [-4, 5]);
  }
  if (t < f) {
    return pose(thunder ? "laces_contact" : "contact_instep", "contact_hitstop", [-4, 5], {
      strikerFace: "wide", strikerCheekCols: 4,
    });
  }
  if (t < f + 40) return pose(follow, "follow_high", [-2, 4], { strikerFace: "grit", strikerCheekCols: 7 });
  if (t < f + 80) return pose(follow, "recoil", [2, -4], { strikerFace: "grit", strikerCheekCols: 7 });
  if (t < f + 120) return pose("idle_1", "settle");
  if (t < celebration) {
    const watchTime = (t >= i && t < timeline.iEnd ? i - 1e-6 : t) - (f + 120);
    const lookUp = Math.floor(watchTime / 83) % 2 === 0;
    return pose(lookUp ? "look_up" : "idle_1", t >= i ? "impact_watch" : lookUp ? "watch_a" : "watch_b",
      lookUp ? [2, -2] : ZERO, { strikerFace: "wide", strikerCheekCols: t >= i - 150 ? 7 : 4 });
  }

  const elapsed = t - celebration;
  const tick = Math.floor(elapsed / AB_TICK_MS + 1e-9);
  const grin = { strikerFace: "grin" as const };
  const happy = { strikerFace: "happy" as const };
  if (tick === 0) return pose("wrap_follow", "celeb_turn_profile", ZERO, { ...grin, strikerCheekCols: 7 });
  if (tick === 1) return pose("swagger_0", "celeb_turn_front", ZERO, grin);
  if (elapsed < 50) return pose("swagger_0", "celeb_crouch", [4, -5], grin);
  if (elapsed < 67) return pose("celebrate_point", "celeb_launch", [-4, 7], { ...happy, strikerLiftPx: 2 });
  if (elapsed < 350) {
    const u = (elapsed - 67) / 283;
    const strikerMirror = elapsed >= 150 && elapsed < 250;
    return pose("celebrate_point", strikerMirror ? "celeb_pump_right" : "celeb_pump_left", ZERO, {
      ...happy, strikerMirror, strikerLiftPx: rounded((skin === "bear_10" ? 42 : 40) * 4 * u * (1 - u)),
    });
  }
  if (elapsed < 400) return pose("swagger_0", "celeb_land", [5, -5], grin);

  const post = elapsed - 400;
  const plant = hybridStrikerPlantScreen(clip);
  // One anchored weight shift per 150 ms keeps a settled celebration alive.
  const shift = t < duration - AB_TICK_MS && Math.floor(post / 150) % 2 === 1;
  if (thunder) {
    const u = easeOutCubic(post / 520);
    const pumpCycle = Math.floor(post / 180) % 2 === 0;
    const bouncePx = rm ? 0 : Math.floor(post / 90) % 2 === 0 ? 3 : 0;
    // Clean, anatomically accurate Option A power victory strut + fist pump (zero fake folded knees)
    return pose(
      rm ? "celeb_front_knee_slide" : pumpCycle ? "celebrate_point" : "swagger_1",
      "celeb_knee_slide",
      shift ? [1, -1] : ZERO,
      {
        ...happy,
        strikerMirror: !rm && Math.floor(post / 360) % 2 === 1,
        strikerLiftPx: bouncePx,
        // Victory strut drifts camera-left from the plant, staying on/above the plant row (PAR).
        strikerScreenOverride: {
          x: rounded(lerp(plant.x - 18, plant.x - 40, rm ? 0 : u)),
          y: rounded(lerp(plant.y - 6, plant.y, rm ? 0 : u)),
        },
      }
    );
  }
  const airplane = sampleAirplane(rm ? 0 : post, plant);
  const runBobPx = rm ? 0 : Math.floor(post / 90) % 2 === 0 ? 2 : 0;
  // Alternate clean Option A swagger_0 <-> swagger_1 for joyful strut (no Franken-arms); hold in reduced motion
  const strutPhase = rm || Math.floor(post / 160) % 2 === 0;
  return pose(
    strutPhase ? "celeb_front_airplane" : "swagger_0",
    "celeb_airplane",
    airplane.bank ? [2, -2] : shift ? [1, -1] : ZERO,
    {
      ...happy,
      strikerScreenOverride: airplane.point,
      strikerLiftPx: runBobPx,
    }
  );
}

/** T3 4-man free-kick wall (T4 is open play: its squad lives in hybridSquad, no wall). */
function sampleWalls(t: number, timeline: Timeline, pass: number): HybridWallActorSample[] {
  const { c, iEnd, thunder } = timeline;
  if (thunder) return [];
  const layout = HYBRID_WORLD_LAYOUT.ab_curler_wall;
  return layout.wallXs.map((baseX, slotIndex) => {
    const delay = 17 * slotIndex;
    const snap = pass + delay;
    const age = t - snap;
    const wall: HybridWallActorSample = {
      slotIndex, xM: baseX, zM: layout.wallZ,
      swayPx: t < c - 180 ? rounded(Math.sin(t * 2 * Math.PI / 300 + slotIndex)) : 0,
      liftPx: 0, pose: "def_ready", mirror: false,
      squash: t >= c - 180 && t < c ? scaleSquash([1, -1], 0.6) : ZERO,
      face: t < c - 180 ? "focus" : age < 0 ? "brace" : "shock",
      icon: age >= 0 && age < 351 ? "bang" : null,
      iconSizePx: age < 0 || age >= 351 ? 0 : age < 17 ? 5 : age < 51 ? 9 : 7,
      dazedFrame: 0, drawBehindBall: false,
    };
    if (age >= -117 && age < -100) return { ...wall, pose: "def_hop_load", squash: scaleSquash([1, -2], 0.6) };
    if (age >= -100 && age < 100) {
      const fromApex = clamp01((Math.abs(age) - AB_TICK_MS) / (100 - AB_TICK_MS));
      // Hold forward hop pose through apex, switch to look-back on descent!
      return {
        ...wall,
        pose: age < 45 ? "def_hop_air" : "def_look_back",
        liftPx: fromApex === 0 ? 12 : Math.min(11, rounded(12 * (1 - fromApex ** 2))),
      };
    }
    if (age >= 100) {
      return {
        ...wall,
        pose: t >= iEnd + 300 && (slotIndex === 1 || slotIndex === 2) ? "def_hands_hips" : "def_look_back",
        squash: age < 150 ? scaleSquash([1, -1], 0.6) : ZERO,
      };
    }
    return wall;
  });
}

function sampleKeeper(t: number, timeline: Timeline, base: PitchPoint, camera: AbSampleHybrid["camera"]): Pick<AbSampleHybrid,
  "keeperWorld" | "keeperFrameId" | "keeperSquash" | "keeperFace"> {
  const { c, f, i, iEnd, thunder } = timeline;
  const after = t - iEnd;
  const keeperFace: AbSampleHybrid["keeperFace"] =
    t < c - 180 ? "focus" : t < i ? "brace" : t < iEnd ? "shock" : after < 250 ? "dazed" : "despair";
  const pose = (keeperFrameId: string, keeperWorld = base, squash: SquashPair = ZERO) => {
    const bucket = selectHybridArtBucket("keeper", projectPitch({ ...keeperWorld, yM: 0 }, camera).scale);
    return { keeperFrameId, keeperWorld, keeperFace, keeperSquash: scaleSquash(squash, bucket <= 44 ? 0.6 : 1) };
  };

  if (t < c - 180) {
    const up = Math.floor(t / 125) % 2 === 1;
    return pose(up ? "ready_1" : "ready_0", { ...base, yM: up ? 0.08 : 0 });
  }
  if (t < f) return pose("set", base, [1, -1]);
  if (thunder) {
    if (t < i - 180) return pose("ready_0");
    if (t < iEnd) {
      // Real rightward dive attempt toward the top-right screamer!
      const dive = easeOutCubic((t - (i - 180)) / 180);
      return pose(
        t < i - 120 ? "dive_high_r" : "save_stretch_r",
        { ...base, xM: lerp(base.xM, 1.85, dive), yM: 1.2 * dive },
        t < i - 120 ? [-1, 2] : ZERO
      );
    }
    const fall = clamp01(after / 220);
    const yM = 1.2 * (1 - fall ** 2);
    const sadSigh = t < timeline.duration - AB_TICK_MS && after >= 260 && Math.floor((after - 260) / 260) % 2 === 1;
    // Delay land_slide_r until keeper nears turf (yM <= 0.4)
    const frame = yM > 0.4 ? "save_stretch_r" : after < 240 ? "land_slide_r" : "lie_beaten_r";
    return pose(
      frame,
      { ...base, xM: lerp(1.85, 2.0, clamp01(after / 180)), yM, zM: base.zM - 0.35 * easeOutCubic(after / 220) },
      sadSigh ? [1, -1] : ZERO
    );
  }
  if (t < i - 200) {
    return pose("shuffle_l", { ...base, xM: lerp(base.xM, -2.25, clamp01((t - f) / (i - 200 - f))) });
  }
  if (t < iEnd) {
    const dive = easeOutCubic((t - i + 200) / 200);
    return pose(t < i - 150 ? "dive_high_l" : "save_stretch_l",
      { ...base, xM: lerp(-2.25, -2.7, dive), yM: CURLER_DIVE_LIFT_M * dive }, t < i - 150 ? [-1, 2] : ZERO);
  }
  const fall = clamp01(after / 250);
  const yM = CURLER_DIVE_LIFT_M * (1 - fall ** 2);
  const bounce = after >= 250 && after < 317;
  const sadSigh = t < timeline.duration - AB_TICK_MS && after >= 317 && Math.floor((after - 317) / 260) % 2 === 1;
  // Delay land_slide_l until keeper actually reaches turf height (yM <= 0.4)
  const kFrame = yM > 0.4 ? "save_stretch_l" : after < 250 ? "land_slide_l" : "lie_beaten_l";
  return pose(kFrame,
    { ...base, xM: lerp(-2.7, -2.55, easeOutCubic(after / 100)), yM: yM + (bounce ? 0.14 * Math.sin(Math.PI * (after - 250) / 67) : 0) },
    bounce ? [2, -2] : sadSigh ? [1, -1] : ZERO);
}

/**
 * Curler keeper dive lift. 1.05 m keeps the outstretched b44 dive art under the PAR top on the
 * 37 deg T3 lens (1.45 m reached 6.5 px above it); shuffle -> dive -> landing all sit 0.25 m
 * farther left than before (-2.25 / -2.7 / -2.55 m) so every keeper frame keeps >= 8 px from wall slot 0.
 */
const CURLER_DIVE_LIFT_M = 1.05;

function inHitstop(t: number, { c, f, i, iEnd }: Timeline): boolean {
  return (t >= c && t < f) || (t >= i && t < iEnd);
}

const holdCache = new Map<string, number>();

export function computeLongestPoseHoldHybrid(clip: AbClipId, reducedMotion: boolean): number {
  const key = `${clip}:${reducedMotion}`;
  const cached = holdCache.get(key);
  if (cached !== undefined) return cached;
  const timeline = getTimeline(clip, reducedMotion);
  let last = "";
  let start = 0;
  let longest = 0;
  for (let tick = 0; tick * AB_TICK_MS < timeline.duration; tick += 1) {
    const t = tick * AB_TICK_MS;
    if (inHitstop(t, timeline)) {
      last = "";
      continue;
    }
    const s = sampleStriker(t, clip, "human_10", reducedMotion, timeline);
    const signature = [s.strikerCellId, s.strikerMirror, ...s.strikerSquash, s.strikerLiftPx, s.strikerFace].join(":");
    if (signature !== last) {
      start = t;
      last = signature;
    }
    longest = Math.max(longest, Math.min(t + AB_TICK_MS, timeline.duration) - start);
  }
  holdCache.set(key, longest);
  return longest;
}

export function getHybridConfettiCount(clip: AbClipId, reducedMotion: boolean): number {
  return reducedMotion ? 12 : clip === "ab_curler_wall" ? 36 : 48;
}

export function sampleHybrid(localMs: number, clip: AbClipId, skin: AbSkinId, reducedMotion: boolean): AbSampleHybrid {
  const timeline = getTimeline(clip, reducedMotion);
  const { c, f, i, iEnd, reaction, thunder, duration } = timeline;
  const t = Number.isFinite(localMs) ? Math.max(0, Math.min(duration, localMs)) : 0;
  const layout = HYBRID_WORLD_LAYOUT[clip];
  const solver = solveHybridClip(clip, reducedMotion);
  const camera = evaluateHybridCamera(clip, t, reducedMotion);
  const impactAge = t - iEnd;
  const u = clamp01((t - f) / (i - f));
  const ballInFlight = t >= f && t < i;
  const samplePostImpactBall = (ageMs: number): PitchPoint => {
    const a = Math.max(0, ageMs);
    const zDrop = lerp(solver.p2.zM, -1.25, clamp01(a / 320));
    if (a < 220) {
      // Fall down the back net with gravity acceleration
      const p = a / 220;
      return { xM: solver.p2.xM, yM: Math.max(0.11, lerp(solver.p2.yM, 0.11, p * p)), zM: zDrop };
    }
    if (a < 420) {
      // First turf bounce inside the goal
      const p = (a - 220) / 200;
      return { xM: solver.p2.xM, yM: 0.11 + 0.55 * Math.sin(Math.PI * p), zM: zDrop };
    }
    if (a < 560) {
      // Second smaller turf bounce
      const p = (a - 420) / 140;
      return { xM: solver.p2.xM, yM: 0.11 + 0.2 * Math.sin(Math.PI * p), zM: zDrop };
    }
    return { xM: solver.p2.xM, yM: 0.11, zM: -1.25 };
  };

  const ballPos = t < i ? sampleHybridBallPos(solver, u, clip) : samplePostImpactBall(impactAge);
  const trail: PitchPoint[] = [];
  if (thunder && t >= f && t < iEnd) {
    // Oldest -> newest so opacity tapers cleanly toward the tail (persists through impact hit-stop!)
    const trailT = Math.min(t, i);
    for (let k = 4; k >= 1; k -= 1) {
      if (trailT - k * AB_TICK_MS >= f) {
        trail.push(sampleHybridBallPos(solver, (trailT - f - k * AB_TICK_MS) / (i - f), clip));
      }
    }
  }
  const ballPrevPos = t <= i
    ? sampleHybridBallPos(solver, (t - f - AB_TICK_MS) / (i - f), clip)
    : samplePostImpactBall(impactAge - AB_TICK_MS);
  const striker = sampleStriker(t, clip, skin, reducedMotion, timeline);
  const watch = striker.activePoseLabel === "watch_a" || striker.activePoseLabel === "watch_b";
  const ballX = projectPitch(ballPos, camera).screenX;
  const strikerX = projectPitch(striker.strikerWorld, camera).screenX;

  const excluderPose = t >= iEnd + 67 ? "exc_facepalm" : t >= solver.tPassMs + 34 ? "exc_look" : "exc_lie";
  const managerPose = t < reaction || t >= reaction + 667 ? "mgr_turn" :
    Math.floor(Math.max(0, t - reaction) / 150) % 2 === 0 ? "mgr_hands_head_0" : "mgr_hands_head_1";
  const peak = thunder ? 8 : 6;
  const overshoot = thunder ? -3 : -2;
  let netBulgePx = 0;
  if (t >= i && t < iEnd) netBulgePx = peak;
  if (impactAge >= 0 && impactAge < 80) {
    netBulgePx = rounded(reducedMotion ? lerp(peak, 0, impactAge / 80) :
      impactAge < 40 ? lerp(peak, overshoot, impactAge / 40) : lerp(overshoot, 0, (impactAge - 40) / 40));
  }
  let cameraPunchPx: SquashPair = ZERO;
  let cameraShakePx: SquashPair = ZERO;
  if (!reducedMotion) {
    if (t >= c && t < c + 2 * AB_TICK_MS + 100) {
      const wide = evaluateHybridCamera(clip, 0, false);
      const start = projectPitch(solver.p0, wide);
      const end = projectPitch(solver.p2, wide);
      const dx = start.screenX - end.screenX;
      const dy = start.screenY - end.screenY;
      const mag = (thunder ? 6 : 4) * (1 - easeOutCubic((t - c - 2 * AB_TICK_MS) / 100));
      cameraPunchPx = [rounded(dx * mag / Math.hypot(dx, dy)), rounded(dy * mag / Math.hypot(dx, dy))];
    }
    if (t >= i) {
      const trauma = Math.max(0, (thunder ? 0.6 : 0.4) - (t - i) / 1000 * TRAUMA_DECAY_PER_SEC);
      const { shakeOffsetX, shakeOffsetY } = sampleCameraShake(trauma, t / 1000);
      cameraShakePx = [shakeOffsetX, shakeOffsetY];
    }
  }

  return {
    localMs: t, inHitstop: inHitstop(t, timeline), camera, ...striker,
    strikerLeanPx: watch ? Math.sign(ballX - strikerX) : 0,
    showBootFlash: t >= c && t < f,
    ballPos, ballPrevPos, ballInFlight,
    ballStretchVariant: t >= c && t < f ? "squashH" : !ballInFlight ? "round" :
      t - f < 2 * AB_TICK_MS ? "stretchStrong" :
      t - f < 4 * AB_TICK_MS || i - t <= 2 * AB_TICK_MS ? "stretchLight" : "round",
    showSpeedlines: ballInFlight && u <= 0.45, ballTrail: trail,
    ...sampleKeeper(t, timeline, layout.keeper, camera),
    wallActors: sampleWalls(t >= i && t < iEnd ? i : t, timeline, solver.tPassMs),
    fieldActors: sampleHybridSquad(t, clip, reducedMotion, camera),
    excluder: {
      visible: !thunder, xM: layout.excluder.xM, zM: layout.excluder.zM, pose: excluderPose,
      // exc_look turns the head toward the goal (back of head to camera) -> no face.
      face: excluderPose === "exc_lie" ? "focus" : excluderPose === "exc_look" ? "none" : "despair",
      gagBucketBump: !thunder && excluderPose !== "exc_lie",
    },
    manager: {
      visible: false, xM: layout.manager.xM, zM: layout.manager.zM, pose: managerPose,
      face: "none", gagBucketBump: false,
    },
    netBulgePx, netRingActive: t >= i && t - i < 2 * AB_TICK_MS, netImpactWorld: solver.p2,
    cameraPunchPx, cameraShakePx,
    confettiElapsedMs: impactAge >= 0 && impactAge < 600 ? impactAge : -1,
    fireworkElapsedMs: thunder && !reducedMotion && impactAge >= 0 && impactAge < 420 ? impactAge : -1,
    ledText: thunder ? "SCREAMER!" : "TOP BINS!",
    ledPulseActive: impactAge >= 0 && impactAge < 750,
    longestHoldMs: computeLongestPoseHoldHybrid(clip, reducedMotion),
  };
}

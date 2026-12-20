import { describe, expect, it } from "vitest";
import { AB_TICK_MS, getClipBeats } from "@/prototypes/animation-lab/arcadeAB/abClock";
import { BOX_HALF_W_M, BOX_Z_M, GOAL_HALF_WIDTH_M, GOAL_HEIGHT_M, NEAR_PLANE_M, PENALTY_SPOT_Z_M, projectPitch } from "@/engine/stage/pitchProjection";
import { STAGE_PROTECTED_RECT } from "@/engine/stage/fitStage";
import { PixelBuffer } from "@/engine/stage/pixelArtFactory";
import { HYBRID_THUNDER_GAP_EDGES_M, sampleHybridBallPos, solveHybridClip } from "@/prototypes/animation-lab/arcadeAB/abSolver";
import { ALLOWED_FACE_OVERLAY_HEXES, NPC_HEAD_SKIN_BOXES, stampNpcPoseFace } from "@/prototypes/animation-lab/arcadeAB/faceOverlay";
import { computeLongestPoseHoldHybrid, getHybridConfettiCount, sampleHybrid } from "@/prototypes/animation-lab/arcadeAB/hybridChoreography";
import atlas from "../../public/art/sprites/option-a/atlas-manifest.json";
import {
  checkHybridFraming,
  evaluateHybridCamera,
  HYBRID_PENALTY_BOX,
  HYBRID_WORLD_LAYOUT,
  hybridKeeperAnchor,
  hybridKeeperRenderedBox,
  hybridParOverflowPx,
  hybridStrikerPlantScreen,
  hybridStrikerRenderedHeightPx,
} from "@/prototypes/animation-lab/arcadeAB/hybridFraming";
import { HYBRID_PAR, hybridFieldActorBox } from "@/engine/stage/hybrid/framingCheck";
import {
  HYBRID_ACTOR_HEIGHT_M,
  HYBRID_STRIKER_DRAWN_HEIGHT_PX,
  HYBRID_UPRIGHT_REFERENCE_PX,
  hybridDrawScale,
  hybridNpcRenderedHeightPx,
  hybridSpriteRect,
  selectHybridArtBucket,
  selectHybridBallSizePx,
  shouldCullHybridActor,
} from "@/engine/stage/hybrid/perspectiveLod";
import { HYBRID_T4_SQUAD } from "@/prototypes/animation-lab/arcadeAB/hybridSquadLayout";
import {
  clipProjectGroundSegment,
  computeHybridMarkingSegments,
  computeHybridPenaltySpot,
  computeHybridTurfBands,
  type HybridPitchCamera,
} from "@/engine/stage/hybrid/pitchMarkings";

const curler = "ab_curler_wall";
const thunder = "ab_thunder_linked";
const clips = [curler, thunder] as const;
const skins = ["human_10", "bear_10"] as const;

describe.each(clips)("%s hybrid", (clip) => {
  const beats = getClipBeats(clip, false);
  const flight = beats.leadB + beats.contactHitstopB;
  const impact = flight + beats.flightB;
  const celebration = impact + (clip === curler ? beats.impactHitstopB : 350);

  it.each(skins)("keeps static framing within the required gaps and PAR for %s", (skin) => {
    for (const reducedMotion of [false, true]) {
      const framing = checkHybridFraming(clip, skin, reducedMotion);
      expect(framing.passed, JSON.stringify(framing)).toBe(true);
    }
  });

  it("crosses the wall at the solved time on the eased trajectory", () => {
    const solved = solveHybridClip(clip, false);
    const ball = sampleHybridBallPos(solved, (solved.tPassMs - flight) / beats.flightB, clip);
    // T3 crosses the wall plane; T4 (open play, no wall) crosses the centre-back line.
    expect(ball.zM).toBeCloseTo(HYBRID_WORLD_LAYOUT[clip].passZ, 6);
    expect(solved.clearancePassed).toBe(true);
    if (clip === curler) {
      expect(ball.yM - (1.83 + 0.56)).toBeGreaterThanOrEqual(0.10);
    } else {
      // Waist-to-chest high through the high-line lane (z 24 m, ~1.05 m), ball surface >= 0.10 m
      // inside both centre-backs' reach (was > 1.2 m when the pair stood on the 18-yard line).
      expect(ball.yM).toBeGreaterThan(0.9);
      expect(ball.yM).toBeLessThan(1.85);
      const [left, right] = HYBRID_THUNDER_GAP_EDGES_M;
      expect(Math.min(ball.xM - left, right - ball.xM) - 0.11).toBeGreaterThanOrEqual(0.10);
    }
  });

  it.each(skins)("turns to face the camera over two ticks for %s", (skin) => {
    expect(sampleHybrid(celebration, clip, skin, false)).toMatchObject({
      strikerCellId: "wrap_follow", strikerCheekCols: 7, strikerFace: "grin",
    });
    expect(sampleHybrid(celebration + AB_TICK_MS, clip, skin, false)).toMatchObject({
      strikerCellId: "swagger_0", strikerCheekCols: 0, strikerFace: "grin",
    });
  });

  it.each([false, true])("settles all integer squash pairs with reduced motion %s", (rm) => {
    expect(computeLongestPoseHoldHybrid(clip, rm)).toBeLessThanOrEqual(250);
    for (let tick = 0; tick * AB_TICK_MS <= beats.durationMs; tick += 1) {
      const sample = sampleHybrid(tick * AB_TICK_MS, clip, "bear_10", rm);
      for (const pair of [sample.strikerSquash, sample.keeperSquash, ...sample.wallActors.map((wall) => wall.squash),
        ...sample.fieldActors.map((actor) => actor.squash)]) {
        expect(pair.every(Number.isInteger)).toBe(true);
      }
      expect(sample.fieldActors.every((actor) => Number.isInteger(actor.liftPx))).toBe(true);
      if (rm) {
        expect(sample.cameraPunchPx).toEqual([0, 0]);
        expect(sample.cameraShakePx).toEqual([0, 0]);
      }
    }
    expect(sampleHybrid(flight + 90, clip, "bear_10", rm).strikerSquash).toEqual([0, 0]);
    const end = sampleHybrid(beats.durationMs, clip, "bear_10", rm);
    expect(end.strikerSquash).toEqual([0, 0]);
    expect(end.keeperSquash).toEqual([0, 0]);
    expect(end.wallActors.every(({ squash }) => squash[0] === 0 && squash[1] === 0)).toBe(true);
    // The squad settles too: no squash and no bob / hop lift on the final frame.
    expect(end.fieldActors.length).toBeGreaterThan(0);
    expect(end.fieldActors.every(({ squash, liftPx }) => squash[0] === 0 && squash[1] === 0 && liftPx === 0)).toBe(true);
  });
});

it("push-zoom dollies T4 between the specified cameras and holds wide in reduced motion", () => {
  const { leadB, contactHitstopB, flightB } = getClipBeats(thunder, false);
  const f = leadB + contactHitstopB;
  const i = f + flightB;
  const wideT4 = { camX: 0, camY: 3.05, camZ: 44.0, focalLength: 506, horizonY: 156, presetLabel: "wide" };
  expect(evaluateHybridCamera(thunder, f - 1, false)).toMatchObject(wideT4);
  // Reduced motion: no dolly and no hard cut; the wide long-range shot holds the whole clip.
  for (let t = 0; t <= getClipBeats(thunder, true).durationMs; t += AB_TICK_MS) {
    expect(evaluateHybridCamera(thunder, t, true)).toMatchObject(wideT4);
  }
  // Ease-in-out midpoint: half way along the 6 m push and the 506 -> 640 zoom.
  const mid = evaluateHybridCamera(thunder, f + flightB / 2, false);
  expect(mid.camZ).toBeCloseTo(41.0);
  expect(mid.focalLength).toBeCloseTo(573);
  expect(mid.presetLabel).toBe("dolly");
  expect(evaluateHybridCamera(thunder, i + 349, false)).toMatchObject({ camX: 0.45, camY: 2.7, camZ: 38, focalLength: 640, horizonY: 160 });
  expect(evaluateHybridCamera(thunder, i + 350, false)).toMatchObject(wideT4);
  expect(evaluateHybridCamera(curler, 0, false)).toMatchObject({ camX: 0, camY: 3.3, camZ: 43.75, focalLength: 952, horizonY: 147 });
});

it("holds the reduced-motion airplane at its starting point", () => {
  const first = sampleHybrid(1500, curler, "human_10", true);
  const last = sampleHybrid(2400, curler, "human_10", true);
  expect(first.strikerCellId).toBe("celeb_front_airplane");
  expect(last.strikerCellId).toBe(first.strikerCellId);
  // The airplane loop starts 34 px camera-left and 4 px upfield of the wide-camera plant.
  const plant = hybridStrikerPlantScreen(curler);
  expect(plant).toEqual({ x: 305, y: 343 });
  expect(first.strikerScreenOverride).toEqual({ x: plant.x - 34, y: plant.y - 4 });
  expect(last.strikerScreenOverride).toEqual(first.strikerScreenOverride);
});

it("culls fly-past actors at the specified bounds", () => {
  expect(shouldCullHybridActor(0.5, 355, 144)).toBe(false);
  expect(shouldCullHybridActor(0.49, 355, 144)).toBe(true);
  expect(shouldCullHybridActor(0.5, 356, 144)).toBe(true);
  expect(shouldCullHybridActor(0.5, 355, 145)).toBe(true);
});

it("times the curler hop, Excluder reaction and net spring", () => {
  const beats = getClipBeats(curler, false);
  const impact = beats.leadB + beats.contactHitstopB + beats.flightB;
  const release = impact + beats.impactHitstopB;
  const { tPassMs } = solveHybridClip(curler, false);
  const at = (t: number) => sampleHybrid(t, curler, "human_10", false);
  expect(at(tPassMs).wallActors[0]).toMatchObject({ liftPx: 12, pose: "def_hop_air", iconSizePx: 5 });
  expect(at(tPassMs + 17).wallActors[1]).toMatchObject({ liftPx: 12, pose: "def_hop_air", iconSizePx: 5 });
  expect(at(tPassMs + 50).wallActors[0]).toMatchObject({ pose: "def_look_back" });
  expect(at(tPassMs + 34).excluder).toMatchObject({ pose: "exc_look", gagBucketBump: true });
  expect(at(impact)).toMatchObject({ netBulgePx: 6, netRingActive: true });
  expect(at(impact + 2 * AB_TICK_MS + 0.001).netRingActive).toBe(false);
  expect(at(release + 40).netBulgePx).toBe(-2);
  expect(at(release + 80).netBulgePx).toBe(0);
  expect(at(release + 67).excluder.pose).toBe("exc_facepalm");
});

it("plays T4 as open play: no wall, the near-miss centre-back flinches, rivals slump and mates celebrate", () => {
  const beats = getClipBeats(thunder, false);
  const impact = beats.leadB + beats.contactHitstopB + beats.flightB;
  const iEnd = impact + beats.impactHitstopB;
  const { tPassMs } = solveHybridClip(thunder, false);
  const at = (t: number) => sampleHybrid(t, thunder, "bear_10", false);
  const actor = (t: number, id: string) => at(t).fieldActors.find((a) => a.id === id)!;
  expect(at(impact)).toMatchObject({ netBulgePx: 8, netRingActive: true });
  expect(at(iEnd + 40)).toMatchObject({
    netBulgePx: -3, fireworkElapsedMs: 40, confettiElapsedMs: 40,
  });
  // The 6-man linked wall is gone for every tick.
  for (let t = 0; t <= beats.durationMs; t += AB_TICK_MS) expect(at(t).wallActors).toHaveLength(0);
  // The right centre-back the rocket whistles past ducks away as it passes his depth, scrambles a
  // step clear and turns to watch; his partner on the other side of the lane just turns.
  expect(actor(tPassMs, "t4_cb_right")).toMatchObject({ pose: "ref_duck", face: "shock", icon: "bang" });
  const f = beats.leadB + beats.contactHitstopB;
  expect(actor(f + 560, "t4_cb_right")).toMatchObject({ pose: "def_look_back", back: true, face: "none" });
  expect(actor(iEnd + 20, "t4_cb_left")).toMatchObject({ pose: "def_look_back", back: true, face: "none" });
  // After the reaction cut (impact + 350 ms) rivals slump and teammates celebrate front-on.
  const late = at(beats.durationMs - 200);
  expect(late.fieldActors.filter((a) => a.team === "rival").every((a) =>
    ["def_hands_hips", "mgr_hands_head_0", "mgr_hands_head_1", "def_look_back"].includes(a.pose))).toBe(true);
  expect(late.fieldActors.filter((a) => a.team === "mate").every((a) =>
    ["def_hop_air", "def_hop_load"].includes(a.pose) && !a.back)).toBe(true);
  expect(at(iEnd + 240).manager.visible).toBe(false);
  expect(getHybridConfettiCount(curler, false)).toBe(36);
  expect(getHybridConfettiCount(thunder, false)).toBe(48);
  expect(getHybridConfettiCount(thunder, true)).toBe(12);
});

describe("lens proportions and long-range distance read (Codex projection audit)", () => {
  const groundY = (clip: typeof clips[number], zM: number, camera = evaluateHybridCamera(clip, 0, false)) =>
    projectPitch({ xM: 0, yM: 0, zM }, camera);

  it.each([
    [curler, 219, 271, 343],
    [thunder, 191, 233, 338],
  ] as const)("%s keeps goal, pass line and striker on their verified screen rows", (clip, goalY, passY, strikerY) => {
    const layout = HYBRID_WORLD_LAYOUT[clip];
    expect(groundY(clip, 0).screenY).toBe(goalY);
    expect(Math.abs(groundY(clip, layout.passZ).screenY - passY)).toBeLessThanOrEqual(1);
    expect(Math.abs(groundY(clip, layout.strikerPlant.zM).screenY - strikerY)).toBeLessThanOrEqual(1);
    // Thunderbastard starts visibly farther from the goal than Top-Bins Curler.
    expect(HYBRID_WORLD_LAYOUT.ab_thunder_linked.strikerPlant.zM)
      .toBeGreaterThan(HYBRID_WORLD_LAYOUT.ab_curler_wall.strikerPlant.zM + 7);
    // LOD art nearest the true height: ~70 px T3 wall from b68 art, ~47 px T4 high-line
    // centre-backs (24 m) from b44; keeper from b44 (T3, ~41 px) or the atlas b30 (T4, ~22 px).
    expect(selectHybridArtBucket("npc", groundY(clip, layout.passZ).scale)).toBe(clip === curler ? 68 : 44);
    expect(selectHybridArtBucket("keeper", groundY(clip, layout.keeper.zM).scale)).toBe(clip === curler ? 44 : 30);
  });

  it("reads T4 as clearly farther than T3: wider lens, half-size goal, landmarks in view", () => {
    const geometry = (clip: typeof clips[number]) => {
      const cam = evaluateHybridCamera(clip, 0, false);
      const p = (xM: number, zM: number, yM = 0) => projectPitch({ xM, yM, zM }, cam);
      return {
        hfov: 2 * Math.atan(320 / cam.focalLength) * 180 / Math.PI,
        mouthPx: p(GOAL_HALF_WIDTH_M, 0).screenX - p(-GOAL_HALF_WIDTH_M, 0).screenX,
        strikerPx: HYBRID_ACTOR_HEIGHT_M * p(0, HYBRID_WORLD_LAYOUT[clip].strikerPlant.zM).scale,
        dChord: [p(-7.31, BOX_Z_M).screenX, p(7.31, BOX_Z_M).screenX],
        boxFrontY: p(0, BOX_Z_M).screenY,
      };
    };
    const t3 = geometry(curler);
    const t4 = geometry(thunder);
    // Same hero striker size (1:1 art, perspective-true ~110 px) in both clips...
    expect(Math.abs(t3.strikerPx - 110)).toBeLessThan(2);
    expect(Math.abs(t4.strikerPx - 110)).toBeLessThan(2);
    // ...but T4 sits on a much wider lens, so the goal collapses to about half of T3's.
    expect(t4.hfov - t3.hfov).toBeGreaterThan(20);
    expect(t4.mouthPx / t3.mouthPx).toBeLessThan(0.6);
    // The whole D chord and the 18-yard line sit inside the phone PAR on the T4 wide shot.
    expect(t4.dChord[0]).toBeGreaterThanOrEqual(STAGE_PROTECTED_RECT.left);
    expect(t4.dChord[1]).toBeLessThanOrEqual(STAGE_PROTECTED_RECT.right);
    expect(t4.boxFrontY).toBeGreaterThan(STAGE_PROTECTED_RECT.top);
    for (const clip of clips) {
      const cam = evaluateHybridCamera(clip, 0, false);
      expect(computeHybridMarkingSegments(cam).length).toBeGreaterThan(20);
      const spot = computeHybridPenaltySpot(cam)!;
      expect(spot.y).toBeGreaterThan(STAGE_PROTECTED_RECT.top);
      expect(spot.y).toBeLessThan(STAGE_PROTECTED_RECT.bottom);
    }
  });

  it("push-zoom dollies T4 toward the net (+40% goal) with monotonic squad LOD and slides the striker off-screen", () => {
    const { leadB, contactHitstopB, flightB } = getClipBeats(thunder, false);
    const f = leadB + contactHitstopB;
    const layout = HYBRID_WORLD_LAYOUT.ab_thunder_linked;
    const wideGoalPx = GOAL_HEIGHT_M * groundY(thunder, 0).scale;
    const dollyCam = evaluateHybridCamera(thunder, f + flightB - 1, false);
    const dollyGoalPx = GOAL_HEIGHT_M * groundY(thunder, 0, dollyCam).scale;
    // 6 m push + 506 -> 640 zoom grows the goal mouth by > 40%.
    expect(dollyGoalPx / wideGoalPx).toBeGreaterThan(1.4);
    // Keeper LOD never upscales > 10 %: far b30 on the wide shot, b44 (with its face stamp) at impact.
    expect(selectHybridArtBucket("keeper", groundY(thunder, layout.keeper.zM).scale)).toBe(30);
    expect(selectHybridArtBucket("keeper", groundY(thunder, layout.keeper.zM, dollyCam).scale)).toBe(44);
    // Every squad NPC only grows during the push-in: its LOD (stateless hysteresis seeded from the
    // wide bucket) steps up monotonically, never back down, and an NPC that culls never returns
    // mid-shot. Reduced motion holds the wide shot, so no LOD changes at all.
    for (const rm of [false, true]) {
      const wide = evaluateHybridCamera(thunder, 0, rm);
      const seen = new Map<string, number[]>();
      const culled = new Set<string>();
      for (let t = f; t <= f + flightB + 349; t += AB_TICK_MS) {
        const sample = sampleHybrid(t, thunder, "human_10", rm);
        for (const actor of sample.fieldActors) {
          const box = hybridFieldActorBox(actor, sample.camera, wide);
          if (box.culled) {
            culled.add(actor.id);
            continue;
          }
          expect(culled.has(actor.id), `${actor.id} reappeared t=${t}`).toBe(false);
          const buckets = seen.get(actor.id) ?? [];
          if (buckets.at(-1) !== box.bucket) buckets.push(box.bucket);
          seen.set(actor.id, buckets);
          // Never drawn past the 144 px giant-sprite cap.
          expect(box.trueHeightPx, `${actor.id} t=${t}`).toBeLessThanOrEqual(144);
        }
      }
      for (const [id, buckets] of seen) {
        expect([...buckets].sort((a, b) => a - b), id).toEqual(buckets);
        if (rm) expect(buckets, id).toHaveLength(1);
      }
    }
    // The 1:1 striker culls on its drawn height, so it is not popped mid-frame; by the end of
    // the push its head is below the canvas.
    const strikerAtEnd = groundY(thunder, layout.strikerPlant.zM, dollyCam);
    expect(shouldCullHybridActor(strikerAtEnd.depthM, strikerAtEnd.screenY - 115, HYBRID_STRIKER_DRAWN_HEIGHT_PX)).toBe(true);
    expect(strikerAtEnd.screenY - 115).toBeGreaterThanOrEqual(356);
  });

  it.each(clips)("%s ball steps down from boot -> wall -> goal", (clip) => {
    const solved = solveHybridClip(clip, false);
    const beats = getClipBeats(clip, false);
    const f = beats.leadB + beats.contactHitstopB;
    const size = (zM: number, t = 0) =>
      selectHybridBallSizePx(projectPitch({ xM: 0, yM: 0.11, zM }, evaluateHybridCamera(clip, t, false)).scale);
    expect(size(solved.p0.zM)).toBe(12);
    // Projection-true at each pass line: T3 wall (18.5 m, 9 px) vs the T4 centre-back lane (17.2 m
    // on the wide lens, optically as far as the goal: 5 px).
    expect(size(HYBRID_WORLD_LAYOUT[clip].passZ)).toBe(clip === curler ? 9 : 5);
    expect(size(0)).toBe(5);
    expect(size(solved.p2.zM, f + beats.flightB - 1)).toBe(5);
  });
});

describe("pose-aware NPC faces", () => {
  const SKIN = "#CC7F48";
  const HAIR = "#473A37";
  const OUTLINE = "#0E1528";
  const KIT = "#415D70";
  const hexAt = (buf: PixelBuffer, x: number, y: number) => {
    const i = (y * buf.width + x) * 4;
    if ((buf.data[i + 3] ?? 0) < 128) return null;
    return `#${[0, 1, 2].map((k) => buf.data[i + k]!.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
  };
  /** A b68 def_ready-like head: hair row, 4 skin rows inside the measured box, outline + kit around. */
  function makeHead(): PixelBuffer {
    const buf = new PixelBuffer(40, 60);
    buf.fillRect(13, 4, 14, 8, OUTLINE);
    buf.fillRect(14, 5, 12, 1, HAIR);
    buf.fillRect(15, 6, 10, 1, SKIN);
    buf.fillRect(16, 7, 8, 2, SKIN);
    buf.fillRect(18, 9, 4, 2, SKIN);
    buf.fillRect(10, 10, 8, 10, KIT);
    buf.fillRect(22, 10, 8, 10, KIT);
    return buf;
  }
  const states = ["focus", "brace", "shock", "dazed", "despair", "wide"] as const;

  it.each(states)("paints %s only onto existing skin pixels inside the head box", (state) => {
    const before = makeHead();
    const after = before.clone();
    expect(stampNpcPoseFace(after, "def_ready", 68, state)).toBe(true);
    let changed = 0;
    for (let y = 0; y < after.height; y += 1) {
      for (let x = 0; x < after.width; x += 1) {
        const a = hexAt(before, x, y);
        const b = hexAt(after, x, y);
        if (a === b) continue;
        changed += 1;
        expect(a).toBe(SKIN);
        const [x0, x1, y0, y1] = NPC_HEAD_SKIN_BOXES.def_ready![68];
        expect(x >= x0 && x <= x1 && y >= y0 && y <= y1).toBe(true);
        expect(ALLOWED_FACE_OVERLAY_HEXES.has(b!)).toBe(true);
      }
    }
    expect(changed).toBeGreaterThanOrEqual(4);
  });

  it("skips rear-facing poses, the none state and unknown poses", () => {
    for (const [pose, state] of [["def_look_back", "shock"], ["mgr_turn", "despair"], ["def_ready", "none"], ["exc_foo", "focus"]] as const) {
      const buf = makeHead();
      const copy = buf.clone();
      expect(stampNpcPoseFace(buf, pose, 68, state)).toBe(false);
      expect(Array.from(buf.data)).toEqual(Array.from(copy.data));
    }
  });

  it("maps the Excluder face to focus / none (looking back) / despair", () => {
    const beats = getClipBeats(curler, false);
    const iEnd = beats.leadB + beats.contactHitstopB + beats.flightB + beats.impactHitstopB;
    const { tPassMs } = solveHybridClip(curler, false);
    const at = (t: number) => sampleHybrid(t, curler, "human_10", false).excluder;
    expect(at(0)).toMatchObject({ pose: "exc_lie", face: "focus", zM: 18.1 });
    expect(at(tPassMs + 34)).toMatchObject({ pose: "exc_look", face: "none" });
    expect(at(iEnd + 67)).toMatchObject({ pose: "exc_facepalm", face: "despair" });
  });
});

describe("perspective-true sprite scaling (Codex pixel-height audit)", () => {
  const ground = (xM: number, zM: number) => ({ xM, yM: 0, zM });

  it("uses measured upright references and boot-row keeper anchors", () => {
    const buckets = atlas.keeper.buckets as unknown as Record<string, { bboxes: Record<string, number[]> }>;
    for (const bucket of [30, 44, 68, 96] as const) {
      const [, top, , bottom] = buckets[String(bucket)]!.bboxes.ready_0!;
      expect(HYBRID_UPRIGHT_REFERENCE_PX.keeper[bucket]).toBe(bottom! - top! + 1);
      // Boots land on the ground row (no +3..7 px downward foot drift from the atlas ay).
      expect(hybridKeeperAnchor(bucket).ay).toBe(bottom! + 1);
    }
    // NPCs gained the b30 LOD (far T4 box players ~24-32 px), measured like the keeper's.
    expect(HYBRID_UPRIGHT_REFERENCE_PX.npc).toEqual({ 30: 27, 44: 39, 68: 60, 96: 84 });
    // Uniform scale about the foot pivot: the bottom edge stays on the ground row.
    const rect = hybridSpriteRect(300, 216, 28, 88, 61, 88, 0.93);
    expect(rect.y + rect.h).toBe(216);
    expect(rect.h).toBe(Math.round(88 * 0.93));
  });

  it.each(clips)("%s keeps striker > every NPC > keeper and keeper < goal mouth on every tick", (clip) => {
    for (const skin of skins) for (const rm of [false, true]) {
      const beats = getClipBeats(clip, rm);
      const wide = evaluateHybridCamera(clip, 0, rm);
      for (let tick = 0; tick * AB_TICK_MS <= beats.durationMs; tick += 1) {
        const sample = sampleHybrid(tick * AB_TICK_MS, clip, skin, rm);
        const cam = sample.camera;
        const keeperScale = projectPitch({ ...sample.keeperWorld, yM: 0 }, cam).scale;
        const wallPx = sample.wallActors.map((actor) => hybridNpcRenderedHeightPx(actor.pose,
          projectPitch(ground(actor.xM, actor.zM), cam).scale, actor.squash[1],
          selectHybridArtBucket("npc", projectPitch(ground(actor.xM, actor.zM), wide).scale)));
        // Squad NPCs that are drawn (near-plane / 144 px culled ones are not on screen).
        const squad = sample.fieldActors.map((actor) => ({ actor, box: hybridFieldActorBox(actor, cam, wide) }))
          .filter(({ box }) => !box.culled);
        const keeperPx = hybridKeeperRenderedBox(sample.keeperFrameId, keeperScale, sample.keeperSquash).heightPx;
        const strikerPx = hybridStrikerRenderedHeightPx(sample, skin);
        const label = `${clip} ${skin} rm=${rm} t=${tick * AB_TICK_MS}`;
        // Both clips always have NPCs on screen: guards against a vacuous Math.max(...[]).
        expect(wallPx.length + squad.length, label).toBeGreaterThan(0);
        if (cam.dollyU === 0) {
          // Striker > nearer NPC > farther NPC: compared on the upright (pose-free) projection.
          const uprightNpc = [...sample.wallActors, ...sample.fieldActors].map((actor) =>
            HYBRID_ACTOR_HEIGHT_M * projectPitch(ground(actor.xM, actor.zM), cam).scale);
          expect(strikerPx, label).toBeGreaterThan(Math.max(...wallPx, ...uprightNpc));
        }
        if (wallPx.length > 0) expect(Math.min(...wallPx), label).toBeGreaterThan(keeperPx);
        const uprightKeeper = hybridKeeperRenderedBox("ready_0", keeperScale).heightPx;
        for (const { actor, box } of squad) {
          // Every NPC stands nearer the camera than the keeper, so it is taller upright.
          expect(hybridNpcRenderedHeightPx("def_ready", projectPitch(ground(actor.xM, actor.zM), cam).scale), `${label} ${actor.id}`)
            .toBeGreaterThan(uprightKeeper);
          // Perspective-true: the pose's art height scaled from the chosen LOD tracks 1.85 m * scale.
          const upright = hybridNpcRenderedHeightPx("def_ready", projectPitch(ground(actor.xM, actor.zM), cam).scale, 0,
            selectHybridArtBucket("npc", projectPitch(ground(actor.xM, actor.zM), wide).scale));
          expect(Math.abs(upright - box.trueHeightPx), `${label} ${actor.id}`).toBeLessThanOrEqual(1);
        }
        // Upright references follow the projector exactly.
        const passScale = projectPitch(ground(0, HYBRID_WORLD_LAYOUT[clip].passZ), cam).scale;
        const uprightPass = hybridNpcRenderedHeightPx("def_ready", passScale);
        const goalMouth = projectPitch(ground(0, 0), cam).screenY -
          projectPitch({ xM: 0, yM: GOAL_HEIGHT_M, zM: 0 }, cam).screenY;
        expect(Math.abs(uprightPass - HYBRID_ACTOR_HEIGHT_M * passScale), label).toBeLessThanOrEqual(1);
        expect(Math.abs(uprightKeeper - HYBRID_ACTOR_HEIGHT_M * keeperScale), label).toBeLessThanOrEqual(1);
        expect(uprightKeeper / goalMouth, label).toBeGreaterThanOrEqual(0.72);
        expect(uprightKeeper / goalMouth, label).toBeLessThan(0.82);
      }
    }
  });

  it("matches the audited T4 heights across the 623-706 ms crouch window and full dolly", () => {
    const layout = HYBRID_WORLD_LAYOUT.ab_thunder_linked;
    const { leadB, contactHitstopB, flightB } = getClipBeats(thunder, false);
    const f = leadB + contactHitstopB;
    const heights = (t: number) => {
      const cam = evaluateHybridCamera(thunder, t, false);
      const scale = (zM: number) => projectPitch(ground(0, zM), cam).scale;
      return {
        striker: HYBRID_ACTOR_HEIGHT_M * scale(layout.strikerPlant.zM),
        lane: hybridNpcRenderedHeightPx("def_ready", scale(layout.passZ)),
        keeper: hybridKeeperRenderedBox("ready_0", scale(layout.keeper.zM)).heightPx,
        goal: GOAL_HEIGHT_M * scale(0),
      };
    };
    const wide = heights(0);
    expect(wide.striker).toBeCloseTo(110.1, 0);
    // High-line centre-backs (24 m; 35 px when they stood on the 18-yard line at 17.2 m).
    expect(wide.lane).toBe(47);
    expect(wide.keeper).toBe(22);
    expect(wide.goal).toBeCloseTo(28.1, 0);
    const dollied = heights(f + flightB - 1);
    expect(dollied.lane).toBeGreaterThanOrEqual(50);
    expect(dollied.keeper).toBe(32);
    expect(dollied.goal).toBeCloseTo(41.1, 0);
    const wideCam = evaluateHybridCamera(thunder, 0, false);
    for (let t = 623; t <= 706; t += 1) {
      const sample = sampleHybrid(t, thunder, "human_10", false);
      const cam = sample.camera;
      const keeperPx = hybridKeeperRenderedBox(sample.keeperFrameId,
        projectPitch({ ...sample.keeperWorld, yM: 0 }, cam).scale, sample.keeperSquash).heightPx;
      expect(sample.fieldActors.length).toBeGreaterThan(0);
      for (const actor of sample.fieldActors) {
        const box = hybridFieldActorBox(actor, cam, wideCam);
        if (box.culled) continue;
        // The NPC's actual rendered pose height (incl. the ducking centre-back's crouch and any
        // squash) stays taller than the keeper's current frame.
        expect(box.bottom - box.top, `t=${t} ${actor.id} ${actor.pose}`).toBeGreaterThan(keeperPx);
      }
    }
  });

  it("places the Top-Bins Curler wall, Excluder and striker outside the IFAB 18-yard box", () => {
    const layout = HYBRID_WORLD_LAYOUT.ab_curler_wall;
    const solved = solveHybridClip(curler, false);
    expect(HYBRID_PENALTY_BOX).toEqual({ halfWidthM: BOX_HALF_W_M, depthM: BOX_Z_M });
    expect(HYBRID_PENALTY_BOX.halfWidthM).toBeCloseTo(20.16, 6);
    expect(layout.wallZ).toBeGreaterThan(BOX_Z_M);
    expect(layout.excluder.zM).toBeGreaterThan(BOX_Z_M);
    expect(layout.strikerPlant.zM).toBeGreaterThan(layout.wallZ);
    expect(solved.p0.zM - layout.wallZ).toBeCloseTo(9.15, 6);
    const cam = evaluateHybridCamera(curler, 0, false);
    const y = (zM: number) => projectPitch(ground(0, zM), cam).screenY;
    expect(y(BOX_Z_M)).toBe(262);
    expect(y(layout.wallZ)).toBe(271);
    expect(y(layout.excluder.zM)).toBe(269);
    expect(y(layout.wallZ)).toBeGreaterThan(y(BOX_Z_M));
    expect(y(layout.excluder.zM)).toBeGreaterThan(y(BOX_Z_M));
    expect(y(layout.strikerPlant.zM)).toBeGreaterThan(y(layout.wallZ));
  });

  it("keeps both solver clearances and the Thunderbastard screen lane", () => {
    const curled = solveHybridClip(curler, false);
    expect(curled.ballAtWall.yM - (1.83 + 0.56)).toBeGreaterThanOrEqual(0.10);
    const rocket = solveHybridClip(thunder, false);
    const [left, right] = HYBRID_THUNDER_GAP_EDGES_M;
    expect(Math.min(rocket.ballAtWall.xM - left, right - rocket.ballAtWall.xM) - 0.11).toBeGreaterThanOrEqual(0.10);
    // Lane edges follow the measured reach of the pose each centre-back holds around the crossing
    // (left still set: def_ready 0.62 m; right in the flinch duck: ref_duck 0.52 m).
    const cb = (id: string) => HYBRID_T4_SQUAD.find((spec) => spec.id === id)!.start[0];
    expect(left).toBeCloseTo(cb("t4_cb_left") + (20 / 60) * 1.85, 6);
    expect(right).toBeCloseTo(cb("t4_cb_right") - (17 / 60) * 1.85, 6);
    for (const rm of [false, true]) {
      const framing = checkHybridFraming(thunder, "human_10", rm);
      expect(framing.gapClearPx).toBeGreaterThanOrEqual(framing.ballPx + 6);
    }
    // Scaled draw keeps the sprite on the projected height for the chosen LOD.
    const scale = projectPitch(ground(0, 16), evaluateHybridCamera(thunder, 0, false)).scale;
    expect(hybridDrawScale("npc", 96, scale) * 84).toBeCloseTo(HYBRID_ACTOR_HEIGHT_M * scale, 6);
  });
});

describe("turf near-plane clipping (QA root cause: one band behind the camera)", () => {
  const STAGE_BOTTOM = 390;
  // The exact pre-fix T4 dolly-end camera that produced the solid green rect (camZ 43.5 m).
  const oldDollyEnd: HybridPitchCamera = { camX: 0.55, camY: 3.3, camZ: 43.5, focalLength: 1300, horizonY: 46 };

  function expectHealthyBands(cam: HybridPitchCamera, label: string, stripeM?: number, maxBandShare = 0.75) {
    const bands = computeHybridTurfBands(cam, { bottomRow: STAGE_BOTTOM, stripeM });
    expect(bands.length, label).toBeGreaterThanOrEqual(3);
    for (let k = 0; k < bands.length; k += 1) {
      const band = bands[k]!;
      expect(Number.isFinite(band.yTop) && Number.isFinite(band.yBottom), label).toBe(true);
      expect(band.yTop, label).toBeGreaterThanOrEqual(cam.horizonY);
      expect(band.yBottom, label).toBeLessThanOrEqual(STAGE_BOTTOM);
      expect(band.yBottom, label).toBeGreaterThan(band.yTop);
      expect(band.zNearM, label).toBeLessThanOrEqual(cam.camZ - NEAR_PLANE_M);
      // Shade follows the WORLD stripe index, so it can never swap mid-dolly.
      expect(band.light, label).toBe(Math.floor(band.zFarM / (stripeM ?? 5.5) + 1e-9) % 2 === 0);
      if (k > 0) {
        // Contiguous: no gaps, no overlap. Adjacent equal shades only where a sub-pixel stripe
        // between them collapsed to zero rows (far, grazing cameras).
        expect(band.yTop, label).toBe(bands[k - 1]!.yBottom);
        if (band.light === bands[k - 1]!.light) expect(band.zFarM, label).toBeGreaterThan(bands[k - 1]!.zNearM);
      }
    }
    // The nearest band reaches the overscanned bottom edge; no band spans the whole turf.
    expect(bands.at(-1)!.yBottom, label).toBe(STAGE_BOTTOM);
    const turf = STAGE_BOTTOM - bands[0]!.yTop;
    for (const band of bands) expect(band.yBottom - band.yTop, label).toBeLessThan(turf * maxBandShare);
  }

  it("clips the 40-44 m stripe that straddles the near plane at the old dolly end", () => {
    // The old fixed 4 m stripes: [40, 44] has its far end in front of and its near end behind
    // the camera (43.5 - 0.5 = 43 m). It must clip to a bounded band, not y=0.
    expectHealthyBands(oldDollyEnd, "old dolly end, 4 m stripes", 4);
    expectHealthyBands(oldDollyEnd, "old dolly end, 5.5 m stripes");
    // Stripes now stop at the nearest visible ground row (~31 m here), so the 40-44 m stripe
    // that used to straddle the near plane is never projected at all.
    const bands = computeHybridTurfBands(oldDollyEnd, { bottomRow: STAGE_BOTTOM, stripeM: 4 });
    expect(bands.at(-1)!.zNearM).toBeCloseTo(43.5 - (3.3 * 1300) / (STAGE_BOTTOM - 46), 6);
    expect(bands.some((band) => band.zNearM > 40)).toBe(false);
    // A camera so low that the near plane (not the bottom row) limits the ground: the stripe
    // crossing camZ - 0.5 m is clipped there and still yields a bounded band.
    const grazing: HybridPitchCamera = { ...oldDollyEnd, camY: 0.1 };
    // 10 cm above the grass the nearest stripe legitimately fills most rows; only bounds matter.
    expectHealthyBands(grazing, "grazing camera", 4, 1);
    const straddling = computeHybridTurfBands(grazing, { bottomRow: STAGE_BOTTOM, stripeM: 4 }).at(-1)!;
    expect(straddling.zFarM).toBe(40);
    expect(straddling.zNearM).toBeCloseTo(43.5 - NEAR_PLANE_M, 6);
  });

  it.each([false, true])("keeps every T3/T4 frame striped with reduced motion %s", (rm) => {
    for (const clip of clips) {
      const beats = getClipBeats(clip, rm);
      for (let t = 0; t <= beats.durationMs; t += AB_TICK_MS) {
        expectHealthyBands(evaluateHybridCamera(clip, t, rm), `${clip} rm=${rm} t=${t}`);
      }
    }
  });

  it("clips a ground line with one endpoint behind the camera instead of projecting y=0", () => {
    const behind = clipProjectGroundSegment(oldDollyEnd, { xM: -5, zM: 30 }, { xM: 5, zM: 50 });
    expect(behind).not.toBeNull();
    expect(Number.isFinite(behind!.x1) && Number.isFinite(behind!.y1)).toBe(true);
    // The clipped end sits at the near plane: far below the canvas, never at the top (y=0).
    expect(behind!.y1).toBeGreaterThan(360);
    expect(behind!.y0).toBe(projectPitch({ xM: -5, yM: 0, zM: 30 }, oldDollyEnd).screenY);
    expect(clipProjectGroundSegment(oldDollyEnd, { xM: 0, zM: 44 }, { xM: 1, zM: 60 })).toBeNull();
    expect(computeHybridPenaltySpot({ ...oldDollyEnd, camZ: PENALTY_SPOT_Z_M + 0.2 })).toBeNull();
  });
});

describe("production PAR framing (fitStage STAGE_PROTECTED_RECT)", () => {
  it("checks against the production PAR, not the loose lab rectangle", () => {
    expect(HYBRID_PAR).toEqual(STAGE_PROTECTED_RECT);
  });

  it.each(clips)("%s keeps the goal frame, keeper and striker plant inside the PAR on the wide shot", (clip) => {
    const cam = evaluateHybridCamera(clip, 0, false);
    const p = (xM: number, zM: number, yM = 0) => projectPitch({ xM, yM, zM }, cam);
    const { left, right, top, bottom } = STAGE_PROTECTED_RECT;
    // Goal frame including the 3 px stroke + outline.
    expect(p(-GOAL_HALF_WIDTH_M, 0).screenX - 3).toBeGreaterThanOrEqual(left);
    expect(p(GOAL_HALF_WIDTH_M, 0).screenX + 3).toBeLessThanOrEqual(right);
    expect(p(0, 0, GOAL_HEIGHT_M).screenY - 3).toBeGreaterThanOrEqual(top);
    const plant = hybridStrikerPlantScreen(clip);
    expect(plant.y).toBeLessThanOrEqual(bottom);
    expect(plant.y - 115).toBeGreaterThanOrEqual(top);
  });

  it("reports zero PAR overflow for every clip, skin and motion setting", () => {
    for (const clip of clips) for (const skin of skins) for (const rm of [false, true]) {
      const framing = checkHybridFraming(clip, skin, rm);
      expect(framing.parOverflowX, `${clip} ${skin} ${rm} ${framing.worstParBox}`).toBeLessThanOrEqual(0);
      expect(framing.parOverflowY, `${clip} ${skin} ${rm} ${framing.worstParBox}`).toBeLessThanOrEqual(0);
      expect(framing.dollyOverflowPx).toBeLessThanOrEqual(0);
      expect(hybridParOverflowPx(clip, skin, rm)).toBe(0);
    }
  });
});

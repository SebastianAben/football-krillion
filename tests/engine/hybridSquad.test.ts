import { describe, expect, it } from "vitest";
import atlas from "../../public/art/sprites/option-a/atlas-manifest.json";
import { decodeShippedRgbaPng } from "./decodeTestPng";
import {
  buildNpcKitRamps,
  buildNpcSpriteBuffer,
  NPC_REAR_VIEW_HEIGHT_PX,
  NPC_REAR_VIEW_POSES,
  npcRearViewHeightKey,
} from "@/engine/stage/gimmicks/npcSpriteFactory";
import type { NpcPoseId } from "@/engine/stage/gimmicks/gimmickTypes";
import { projectPitch } from "@/engine/stage/pitchProjection";
import { PixelBuffer } from "@/engine/stage/pixelArtFactory";
import { buildHueShiftedKitRamp } from "@/engine/stage/stagePalette";
import { AB_TICK_MS, getClipBeats } from "@/prototypes/animation-lab/arcadeAB/abClock";
import { hybridBallCrossTimeMs, sampleHybridBallPos, solveHybridClip } from "@/prototypes/animation-lab/arcadeAB/abSolver";
import { sampleHybrid } from "@/prototypes/animation-lab/arcadeAB/hybridChoreography";
import { evaluateHybridCamera, hybridKeeperRenderedBox } from "@/prototypes/animation-lab/arcadeAB/hybridFraming";
import { hybridDepthKey } from "@/engine/stage/hybrid/depthOrder";
import { HYBRID_PAR, hybridFieldActorBox } from "@/engine/stage/hybrid/framingCheck";
import { NPC_POSE_HEIGHT_PX, selectHybridBallSizePx } from "@/engine/stage/hybrid/perspectiveLod";
import {
  computeHybridSquadBallClearances,
  FLINCH_LEAD_MS,
  hybridSquadTimeline,
  hybridUsesRearView,
  hybridWallUsesRearView,
  squadBallCrossTimeMs,
  squadPositionAt,
} from "@/prototypes/animation-lab/arcadeAB/hybridSquad";
import {
  HYBRID_BALL_RADIUS_M,
  HYBRID_NPC_BALL_CLEARANCE_M,
  HYBRID_NPC_BODY_M,
  hybridNpcBody,
} from "@/engine/stage/hybrid/npcBodyVolumes";
import {
  HYBRID_MAX_NPCS_PER_CLIP,
  HYBRID_SQUADS,
  HYBRID_STRIKER_RIGS,
  HYBRID_T3_WALL_SHIRT_NUMBERS,
  HYBRID_T4_NEAR_MISS_ID,
  HYBRID_T4_NEAR_MISS_M,
  hybridTeamKit,
} from "@/prototypes/animation-lab/arcadeAB/hybridSquadLayout";

const curler = "ab_curler_wall";
const thunder = "ab_thunder_linked";
const clips = [curler, thunder] as const;
const skins = ["human_10", "bear_10"] as const;

function realKeeperSource() {
  const decoded = decodeShippedRgbaPng("public/art/sprites/option-a/keeper-option-a-sheet.png");
  const keeperSheet = new PixelBuffer(decoded.width, decoded.height);
  keeperSheet.data.set(decoded.data);
  // npc-pass.png (owner 2026-12-20, #9 pass-in): the passer's chip poses.
  const pass = decodeShippedRgbaPng("public/art/sprites/option-a/npc-pass.png");
  const npcPassSheet = new PixelBuffer(pass.width, pass.height);
  npcPassSheet.data.set(pass.data);
  // npc-shoot.png (PB05c S8, #2 first shooter): the rear-view shot poses.
  const shoot = decodeShippedRgbaPng("public/art/sprites/option-a/npc-shoot.png");
  const npcShootSheet = new PixelBuffer(shoot.width, shoot.height);
  npcShootSheet.data.set(shoot.data);
  return { manifest: atlas as never, keeperSheet, npcPassSheet, npcShootSheet };
}

const hexAt = (buf: PixelBuffer, i: number) =>
  `#${[0, 1, 2].map((k) => buf.data[i * 4 + k]!.toString(16).padStart(2, "0")).join("").toUpperCase()}`;

function opaqueHexes(buf: PixelBuffer): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i < buf.width * buf.height; i += 1) if ((buf.data[i * 4 + 3] ?? 0) >= 128) out.add(hexAt(buf, i));
  return out;
}

describe("squad NPC art (real keeper sheet)", () => {
  const source = realKeeperSource();

  it("pose heights used for perspective sizing match the built buffers at every LOD", () => {
    for (const [pose, byBucket] of Object.entries(NPC_POSE_HEIGHT_PX)) {
      // Synthetic poses: the seated slump is a renderer squash of hop_load; exc_lie is the prone gag.
      if (pose === "def_sit_dazed") continue;
      for (const [bucket, height] of Object.entries(byBucket)) {
        const entry = buildNpcSpriteBuffer(pose as NpcPoseId, Number(bucket) as 30 | 44 | 68 | 96, "matchday", source,
          { roleOverride: "defender" });
        expect(entry.buffer.height, `${pose} b${bucket}`).toBe(height);
      }
    }
  });

  it("body volumes for ball clearance are the measured b68 reach and height (60 px = 1.85 m)", () => {
    for (const [pose, body] of Object.entries(HYBRID_NPC_BODY_M)) {
      const entry = buildNpcSpriteBuffer(pose as NpcPoseId, 68, "matchday", source, { roleOverride: "defender" });
      const b = entry.buffer;
      let minX = b.width;
      let maxX = -1;
      for (let y = 0; y < b.height; y += 1) for (let x = 0; x < b.width; x += 1) {
        if ((b.data[(y * b.width + x) * 4 + 3] ?? 0) >= 128) {
          minX = Math.min(minX, x);
          maxX = Math.max(maxX, x);
        }
      }
      const reachPx = Math.max(entry.anchorPxX - minX, maxX + 1 - entry.anchorPxX);
      expect(body!.halfWidthM, pose).toBeCloseTo((reachPx / 60) * 1.85, 6);
      expect(body!.heightM, pose).toBeCloseTo((b.height / 60) * 1.85, 6);
    }
  });

  it("is additive: a build without the new options is byte-identical to the legacy call", () => {
    for (const pose of ["def_ready", "def_look_back", "exc_lie", "def_close_run_0"] as const) {
      const legacy = buildNpcSpriteBuffer(pose, 68, "matchday", source, { skinToneIdx: 1 });
      const withUndefined = buildNpcSpriteBuffer(pose, 68, "matchday", source, {
        skinToneIdx: 1, kit: undefined, back: undefined, rearView: undefined, shirtNumber: undefined,
      });
      expect(Array.from(withUndefined.buffer.data)).toEqual(Array.from(legacy.buffer.data));
      // rearView: false (and a stray shirt number) is the legacy path too.
      const optedOut = buildNpcSpriteBuffer(pose, 68, "matchday", source, { skinToneIdx: 1, rearView: false, shirtNumber: 7 });
      expect(Array.from(optedOut.buffer.data)).toEqual(Array.from(legacy.buffer.data));
    }
    // Poses without rear art ignore the opt-in.
    const block = buildNpcSpriteBuffer("def_block", 68, "matchday", source, { skinToneIdx: 1, back: true });
    const blockRear = buildNpcSpriteBuffer("def_block", 68, "matchday", source, { skinToneIdx: 1, back: true, rearView: true });
    expect(Array.from(blockRear.buffer.data)).toEqual(Array.from(block.buffer.data));
  });

  it.each(skins)("dresses teammates in the equipped striker's kit for %s (human teammates, rig colours)", (skin) => {
    const kit = hybridTeamKit(skin);
    expect(kit.primaryHex).toBe(HYBRID_STRIKER_RIGS[skin].jerseyPrimaryHex);
    const ramps = buildNpcKitRamps(kit);
    const striker = buildHueShiftedKitRamp(HYBRID_STRIKER_RIGS[skin].jerseyPrimaryHex);
    // Same hue-shifted ramp the Option A striker recolour uses (steps 1..4 onto the 4 cel bands).
    expect(ramps.shirt).toEqual(striker.slice(1));
    const rival = opaqueHexes(buildNpcSpriteBuffer("def_ready", 68, "matchday", source, { skinToneIdx: 0 }).buffer);
    const mate = opaqueHexes(buildNpcSpriteBuffer("def_ready", 68, "matchday", source, { skinToneIdx: 0, kit }).buffer);
    const kitHexes = new Set([...ramps.shirt, ...ramps.sock].map((h) => h.toUpperCase()));
    expect([...mate].filter((h) => kitHexes.has(h)).length).toBeGreaterThanOrEqual(3);
    // No rival slate in a teammate, no team red in a rival.
    for (const slate of ["#415D70", "#5E898C"]) {
      expect(rival.has(slate)).toBe(true);
      expect(mate.has(slate)).toBe(false);
    }
    expect([...rival].some((h) => kitHexes.has(h))).toBe(false);
    // Bear skin: still a human teammate (skin-tone face pixels, no bear fur ramp).
    expect(mate.has("#CC7F48") || mate.has("#A47A59")).toBe(true);
  });

  it("varies hair independently of skin tone and supports a rear-view variant", () => {
    const base = buildNpcSpriteBuffer("def_ready", 68, "matchday", source, { skinToneIdx: 2 });
    const hair = buildNpcSpriteBuffer("def_ready", 68, "matchday", source, { skinToneIdx: 2, hairToneIdx: 0 });
    expect(Array.from(hair.buffer.data)).not.toEqual(Array.from(base.buffer.data));
    const back = opaqueHexes(buildNpcSpriteBuffer("def_close_run_0", 68, "matchday", source, { back: true }).buffer);
    const front = opaqueHexes(buildNpcSpriteBuffer("def_close_run_0", 68, "matchday", source, {}).buffer);
    // The rear view paints the face area with hair: fewer skin hexes on show.
    const skinHexes = ["#E6AF83", "#F2BF94", "#CC7F48"];
    expect(skinHexes.filter((h) => back.has(h)).length).toBeLessThanOrEqual(skinHexes.filter((h) => front.has(h)).length);
  });
});

describe("squad formations", () => {
  it("fields an open-play T4 (no wall) and a busy T3 free kick inside the mobile NPC budget", () => {
    const at0 = (clip: typeof clips[number]) => sampleHybrid(0, clip, "human_10", false);
    const t4 = at0(thunder);
    expect(t4.wallActors).toHaveLength(0);
    expect(t4.fieldActors.filter((a) => a.team === "rival")).toHaveLength(7);
    expect(t4.fieldActors.filter((a) => a.team === "mate")).toHaveLength(5);
    const t3 = at0(curler);
    expect(t3.wallActors).toHaveLength(4);
    expect(t3.excluder.visible).toBe(true);
    expect(t3.fieldActors.filter((a) => a.team === "rival")).toHaveLength(4);
    expect(t3.fieldActors.filter((a) => a.team === "mate")).toHaveLength(4);
    for (const sample of [t3, t4]) {
      const npcs = sample.wallActors.length + sample.fieldActors.length + (sample.excluder.visible ? 1 : 0);
      expect(npcs).toBeLessThanOrEqual(HYBRID_MAX_NPCS_PER_CLIP);
      expect(new Set(sample.fieldActors.map((a) => a.id)).size).toBe(sample.fieldActors.length);
    }
  });

  it("spreads T4 across the phone crop: flank to flank on the wide shot, 6-yard line to the striker", () => {
    // Phone-safe spread (was: > 18 m of world x, which put the wingers outside the crop). The
    // wide shot at kick-off fills >= 75 % of the crop width, with players on both flanks.
    const wide = evaluateHybridCamera(thunder, 0, false);
    const sx = HYBRID_SQUADS[thunder].map((s) => projectPitch({ xM: s.start[0], yM: 0, zM: s.start[1] }, wide).screenX);
    expect(Math.max(...sx) - Math.min(...sx)).toBeGreaterThanOrEqual(0.75 * HYBRID_PAR.width);
    expect(sx.filter((x) => x < 320 - 60).length).toBeGreaterThanOrEqual(3);
    expect(sx.filter((x) => x > 320 + 60).length).toBeGreaterThanOrEqual(3);
    const xs = HYBRID_SQUADS[thunder].map((s) => s.start[0]);
    const zs = HYBRID_SQUADS[thunder].map((s) => s.start[1]);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(10);
    expect(Math.max(...zs) - Math.min(...zs)).toBeGreaterThan(15);
    // Not a line: no more than 3 players share any 3 m depth band.
    for (let z = 0; z < 36; z += 1) {
      expect(zs.filter((v) => v >= z && v < z + 3).length, `band ${z}`).toBeLessThanOrEqual(3);
    }
  });

  it("varies skin, hair and mirroring so no two neighbours are identical clones", () => {
    for (const clip of clips) {
      const specs = HYBRID_SQUADS[clip];
      for (let a = 0; a < specs.length; a += 1) for (let b = a + 1; b < specs.length; b += 1) {
        const [sa, sb] = [specs[a]!, specs[b]!];
        const near = Math.hypot(sa.start[0] - sb.start[0], sa.start[1] - sb.start[1]) < 2.5;
        if (!near || sa.team !== sb.team) continue;
        const same = sa.skinToneIdx === sb.skinToneIdx && sa.hairToneIdx === sb.hairToneIdx && sa.mirror === sb.mirror;
        expect(same, `${sa.id} vs ${sb.id}`).toBe(false);
      }
    }
  });
});

describe("squad timing, ball path and depth", () => {
  it.each(clips)("%s: every NPC clears the ball by >= 0.10 m (3D) when it passes their depth", (clip) => {
    for (const rm of [false, true]) {
      const clearances = computeHybridSquadBallClearances(clip, rm);
      expect(clearances.length).toBe(HYBRID_SQUADS[clip].length);
      for (const c of clearances) {
        expect(c.clearanceM, `${c.id} ${c.pose} @${c.crossMs}`).toBeGreaterThanOrEqual(HYBRID_NPC_BALL_CLEARANCE_M);
      }
    }
  });

  it.each(clips)("%s: reactions stagger with distance (farther from the striker reacts later)", (clip) => {
    const tl = hybridSquadTimeline(clip, false);
    const crossings = HYBRID_SQUADS[clip]
      .map((spec) => {
        const t = squadBallCrossTimeMs(clip, false, spec)!;
        // Depth where the ball actually meets the (possibly running) actor.
        return { id: spec.id, z: squadPositionAt(spec, t, tl).zM, t };
      })
      .sort((a, b) => b.z - a.z);
    for (let k = 1; k < crossings.length; k += 1) {
      expect(crossings[k]!.t, `${crossings[k - 1]!.id} -> ${crossings[k]!.id}`).toBeGreaterThan(crossings[k - 1]!.t);
    }
    const { f, i } = tl;
    for (const c of crossings) {
      expect(c.t).toBeGreaterThanOrEqual(f);
      expect(c.t).toBeLessThanOrEqual(i);
    }
    expect(hybridBallCrossTimeMs(clip, false, 40)).toBeNull();
  });

  it.each(clips)("%s: the ball never hides behind a nearer NPC for more than 2 ticks in flight", (clip) => {
    for (const rm of [false, true]) {
      const beats = getClipBeats(clip, rm);
      const wide = evaluateHybridCamera(clip, 0, rm);
      const run = new Map<string, number>();
      for (let t = 0; t <= beats.durationMs; t += AB_TICK_MS) {
        const sample = sampleHybrid(t, clip, "human_10", rm);
        if (!sample.ballInFlight) continue;
        const ball = projectPitch(sample.ballPos, sample.camera);
        const r = selectHybridBallSizePx(ball.scale) / 2;
        for (const actor of sample.fieldActors) {
          const box = hybridFieldActorBox(actor, sample.camera, wide);
          const covered = !box.culled && actor.zM > sample.ballPos.zM + 0.1 &&
            ball.screenX - r > box.left && ball.screenX + r < box.right && ball.screenY - r > box.top && ball.screenY + r < box.bottom;
          run.set(actor.id, covered ? (run.get(actor.id) ?? 0) + 1 : 0);
          expect(run.get(actor.id)!, `${clip} rm=${rm} ${actor.id} t=${t.toFixed(0)}`).toBeLessThanOrEqual(2);
        }
      }
    }
  });

  it.each(clips)("%s: no NPC drawn in front of the keeper covers him during the dive and impact", (clip) => {
    for (const rm of [false, true]) {
      const beats = getClipBeats(clip, rm);
      const wide = evaluateHybridCamera(clip, 0, rm);
      const impact = beats.leadB + beats.contactHitstopB + beats.flightB;
      for (let t = impact - 220; t <= impact + beats.impactHitstopB + 300; t += AB_TICK_MS) {
        const sample = sampleHybrid(t, clip, "human_10", rm);
        const cam = sample.camera;
        const keeper = projectPitch(sample.keeperWorld, cam);
        const kp = hybridKeeperRenderedBox(sample.keeperFrameId, projectPitch({ ...sample.keeperWorld, yM: 0 }, cam).scale, sample.keeperSquash);
        const kBox = { left: keeper.screenX + kp.leftPx, right: keeper.screenX + kp.rightPx, top: keeper.screenY + kp.bottomPx - kp.heightPx, bottom: keeper.screenY + kp.bottomPx };
        for (const actor of sample.fieldActors) {
          const box = hybridFieldActorBox(actor, cam, wide);
          if (box.culled) continue;
          const overlap = Math.min(box.right, kBox.right) - Math.max(box.left, kBox.left) > 0 &&
            Math.min(box.bottom, kBox.bottom) - Math.max(box.top, kBox.top) > 0;
          expect(overlap, `${clip} rm=${rm} ${actor.id} t=${t.toFixed(0)}`).toBe(false);
        }
      }
    }
  });

  it.each(clips)("%s: an NPC only culls once it has left the canvas (no visible pop); T4 never culls", (clip) => {
    // T4 used to cull its wide-left support runner during the push-in; the phone-safe formation
    // keeps every player on screen, so T4 now asserts no cull at all.
    for (const rm of [false, true]) {
      const beats = getClipBeats(clip, rm);
      const wide = evaluateHybridCamera(clip, 0, rm);
      const prev = new Map<string, ReturnType<typeof hybridFieldActorBox>>();
      for (let t = 0; t <= beats.durationMs; t += AB_TICK_MS) {
        const sample = sampleHybrid(t, clip, "human_10", rm);
        for (const actor of sample.fieldActors) {
          const box = hybridFieldActorBox(actor, sample.camera, wide);
          const before = prev.get(actor.id);
          if (before && !before.culled && box.culled) {
            expect(before.offCanvas, `${actor.id} popped at t=${t.toFixed(0)}`).toBe(true);
          }
          if (clip === thunder) expect(box.culled, `${actor.id} culled rm=${rm} t=${t.toFixed(0)}`).toBe(false);
          prev.set(actor.id, box);
        }
      }
    }
  });

  it.each(clips)("%s: one painter's key orders ball, keeper, striker and every NPC by true depth", (clip) => {
    const beats = getClipBeats(clip, false);
    for (let t = 0; t <= beats.durationMs; t += 4 * AB_TICK_MS) {
      const sample = sampleHybrid(t, clip, "human_10", false);
      const items = [
        { id: "ball", zM: sample.ballPos.zM, key: hybridDepthKey(sample.ballPos.zM, "ball") },
        { id: "keeper", zM: sample.keeperWorld.zM, key: hybridDepthKey(sample.keeperWorld.zM) },
        { id: "striker", zM: sample.strikerWorld.zM, key: hybridDepthKey(sample.strikerWorld.zM) },
        ...sample.wallActors.map((a) => ({ id: `wall${a.slotIndex}`, zM: a.zM, key: hybridDepthKey(a.zM) })),
        ...sample.fieldActors.map((a) => ({ id: a.id, zM: a.zM, key: hybridDepthKey(a.zM) })),
      ];
      const drawn = [...items].sort((a, b) => a.key - b.key);
      for (let k = 1; k < drawn.length; k += 1) {
        // Painter's order: anything drawn later is nearer the camera (or within the 0.1 m ball bias).
        expect(drawn[k]!.zM, `${clip} t=${t.toFixed(0)} ${drawn[k - 1]!.id} -> ${drawn[k]!.id}`)
          .toBeGreaterThanOrEqual(drawn[k - 1]!.zM - 0.11);
      }
    }
  });
});

describe("squad idle life and reduced motion", () => {
  it.each(clips)("%s: idle NPCs bob 1 px on the 167 ms rhythm with staggered phases and freeze in hit-stop", (clip) => {
    const { c, f, i, iEnd } = hybridSquadTimeline(clip, false);
    const lifts = (t: number) => sampleHybrid(t, clip, "human_10", false).fieldActors.map((a) => a.liftPx);
    // Not frozen statues: over the first 334 ms every standing NPC changes its lift.
    const standing = HYBRID_SQUADS[clip].filter((spec) => spec.legs.every((leg) => leg.from[0] !== "start"));
    expect(standing.length).toBeGreaterThan(0);
    const series = [0, 83, 167, 250, 334].map(lifts);
    for (const spec of standing) {
      const k = HYBRID_SQUADS[clip].indexOf(spec);
      expect(new Set(series.map((row) => row[k])).size, spec.id).toBe(2);
    }
    // Staggered: at one instant both lift states are present.
    expect(new Set(lifts(40)).size).toBe(2);
    // Hit-stops freeze the whole squad.
    expect(sampleHybrid(c + 1, clip, "human_10", false).fieldActors).toEqual(sampleHybrid(f - 1, clip, "human_10", false).fieldActors);
    expect(sampleHybrid(i + 1, clip, "human_10", false).fieldActors).toEqual(sampleHybrid(iEnd - 1, clip, "human_10", false).fieldActors);
  });

  it.each(clips)("%s: reduced motion drops bob and hop loops (reactions are hard pose changes)", (clip) => {
    const beats = getClipBeats(clip, true);
    for (let t = 0; t <= beats.durationMs; t += AB_TICK_MS) {
      const sample = sampleHybrid(t, clip, "human_10", true);
      for (const actor of sample.fieldActors) {
        // No idle bob, no stride bounce, no celebration hops: strides and reactions stay as poses.
        expect(actor.liftPx, `${actor.id} t=${t}`).toBe(0);
      }
    }
  });

  it("gives shock icons to at most 3 NPCs per clip, the ones nearest the ball path", () => {
    for (const clip of clips) {
      const iconIds = new Set<string>();
      const beats = getClipBeats(clip, false);
      for (let t = 0; t <= beats.durationMs; t += AB_TICK_MS) {
        for (const actor of sampleHybrid(t, clip, "human_10", false).fieldActors) if (actor.icon) iconIds.add(actor.id);
      }
      expect(iconIds.size, clip).toBeGreaterThan(0);
      expect(iconIds.size, clip).toBeLessThanOrEqual(3);
    }
    expect(solveHybridClip(thunder, false).clearancePassed).toBe(true);
  });
});

describe("rear-view art (opt-in procedural back view, teammates and rivals)", () => {
  const source = realKeeperSource();
  const kit = hybridTeamKit("human_10");
  const buckets = [30, 44, 68, 96] as const;
  const rear = (pose: (typeof NPC_REAR_VIEW_POSES)[number], bucket: (typeof buckets)[number], extra = {}) =>
    buildNpcSpriteBuffer(pose, bucket, "matchday", source, { skinToneIdx: 1, hairToneIdx: 1, kit, rearView: true, ...extra });

  it("stands exactly as tall as the front art it replaces at every lab bucket, never reaching wider", () => {
    for (const pose of NPC_REAR_VIEW_POSES) {
      const front = NPC_POSE_HEIGHT_PX[pose]!;
      const table = NPC_REAR_VIEW_HEIGHT_PX[npcRearViewHeightKey(pose)];
      const reachM = HYBRID_NPC_BODY_M[pose]!.halfWidthM;
      for (const bucket of buckets) {
        const entry = rear(pose, bucket);
        expect(table[bucket], `${pose} b${bucket}`).toBe(front[bucket]);
        expect(entry.buffer.height, `${pose} b${bucket}`).toBe(front[bucket]);
        // Feet on the ground point, body centred over them.
        expect(entry.anchorY).toBe(1);
        const reachPx = Math.max(entry.anchorPxX, entry.buffer.width - entry.anchorPxX);
        // The baked shot poses replace no front art, so they have no reach to stay inside.
        if (pose.startsWith("def_shoot_")) continue;
        // Upright reference: 1.85 m = def_ready height of the bucket.
        const reach = (reachPx / NPC_POSE_HEIGHT_PX.def_ready![bucket]) * 1.85;
        expect(reach, `${pose} b${bucket}`).toBeLessThanOrEqual(reachM + 1e-9);
      }
    }
  });

  it("shows the back of the head (hair crown, skin only at the nape/ears), kit back, shorts and socks", () => {
    const ramps = buildNpcKitRamps(kit);
    const kitHexes = new Set([...ramps.shirt, ...ramps.sock].map((h) => h.toUpperCase()));
    const shortsHexes = new Set(ramps.shorts.map((h) => h.toUpperCase()));
    const skin = new Set(["#6A3A28", "#7A5040", "#9C5F38", "#B98052", "#C9956A"]);
    const hair = new Set(["#120D0D", "#30241D", "#474533", "#5C5A44"]);
    for (const pose of NPC_REAR_VIEW_POSES) {
      for (const bucket of buckets) {
        const b = rear(pose, bucket).buffer;
        const hexes = opaqueHexes(b);
        expect([...hexes].filter((h) => kitHexes.has(h)).length, `${pose} b${bucket} kit`).toBeGreaterThanOrEqual(2);
        expect([...hexes].some((h) => shortsHexes.has(h)), `${pose} b${bucket} shorts`).toBe(true);
        expect([...hexes].some((h) => hair.has(h)), `${pose} b${bucket} hair`).toBe(true);
        // No rival slate in a teammate.
        expect(hexes.has("#415D70") || hexes.has("#5E898C")).toBe(false);
        // Top of the head is hair, not a face: the first 3 rows below the outline carry no skin.
        let skinTop = 0;
        let hairTop = 0;
        for (let y = 0; y < Math.min(b.height, Math.ceil(b.height * 0.07)); y += 1) {
          for (let x = 0; x < b.width; x += 1) {
            if ((b.data[(y * b.width + x) * 4 + 3] ?? 0) < 128) continue;
            const hex = hexAt(b, y * b.width + x);
            if (skin.has(hex)) skinTop += 1;
            if (hair.has(hex)) hairTop += 1;
          }
        }
        expect(skinTop, `${pose} b${bucket} skin on the crown`).toBe(0);
        expect(hairTop, `${pose} b${bucket} hair on the crown`).toBeGreaterThan(0);
      }
    }
  });

  it("draws a 2-frame run cycle, a set stance and a watch pose, each frame distinct, with the shirt number at b96", () => {
    expect(NPC_REAR_VIEW_POSES).toEqual([
      "def_ready", "def_close_run_0", "def_close_run_1", "def_look_back",
      "def_shoot_plant", "def_shoot_swing", "def_shoot_contact", "def_shoot_follow",
    ]);
    for (const bucket of buckets) {
      const [ready, run0, run1, look] = NPC_REAR_VIEW_POSES.map((pose) => Array.from(rear(pose, bucket).buffer.data));
      expect(run0).not.toEqual(run1);
      expect(run0).not.toEqual(ready);
      expect(look).not.toEqual(ready);
      const numbered = opaqueHexes(rear("def_ready", bucket, { shirtNumber: 9 }).buffer);
      expect(numbered.has("#F3F6F5"), `b${bucket}`).toBe(bucket >= 96);
    }
  });

  it("uses the same procedural pipeline at b14/b20 and in the Christmas theme (snow on the crown)", () => {
    for (const bucket of [14, 20] as const) {
      const entry = buildNpcSpriteBuffer("def_ready", bucket, "matchday", source, { kit, rearView: true });
      expect(entry.buffer.height).toBe(NPC_REAR_VIEW_HEIGHT_PX.ready[bucket]);
      // The watch pose matches the front def_look_back it replaces at the small buckets too.
      const look = buildNpcSpriteBuffer("def_look_back", bucket, "matchday", source, { rearView: true });
      const front = buildNpcSpriteBuffer("def_look_back", bucket, "matchday", source, { roleOverride: "defender" });
      expect(look.buffer.height).toBe(NPC_REAR_VIEW_HEIGHT_PX.look[bucket]);
      expect(look.buffer.height).toBe(front.buffer.height);
    }
    const xmas = opaqueHexes(buildNpcSpriteBuffer("def_close_run_0", 68, "christmas", source, { kit, rearView: true }).buffer);
    expect(xmas.has("#F2F7F7")).toBe(true);
  });

  it("dresses rivals in the slate kit from behind, numbers at b96 only, hair texture on the crown", () => {
    const ramps = buildNpcKitRamps(kit);
    const teamHexes = new Set([...ramps.shirt, ...ramps.sock].map((h) => h.toUpperCase()));
    for (const pose of NPC_REAR_VIEW_POSES) {
      for (const bucket of buckets) {
        const plain = buildNpcSpriteBuffer(pose, bucket, "matchday", source, { skinToneIdx: 0, hairToneIdx: 2, rearView: true });
        const hexes = opaqueHexes(plain.buffer);
        expect(hexes.has("#415D70") && hexes.has("#5E898C"), `${pose} b${bucket} slate`).toBe(true);
        expect([...hexes].some((h) => teamHexes.has(h)), `${pose} b${bucket} no team red`).toBe(false);
        // Rival shorts are already goal-frame white, so compare with and without the number.
        const numbered = buildNpcSpriteBuffer(pose, bucket, "matchday", source, {
          skinToneIdx: 0, hairToneIdx: 2, rearView: true, shirtNumber: 15,
        });
        const differs = Array.from(numbered.buffer.data).some((v, i) => v !== plain.buffer.data[i]);
        expect(differs, `${pose} b${bucket} number`).toBe(bucket >= 96);
      }
    }
    // Hair reads as hair, not a black helmet: with the darkest hair ramp, the near-outline
    // bottom step is kept to the shadow rim (< 20 % of the hair; the untextured cap was 25-30 %),
    // clumps use at least 3 steps, and at b68 the sheen shows at least 3 px (untextured: 2).
    const darkHair = ["#0E0E16", "#1A1820", "#2A2630", "#3C3640"] as const;
    for (const bucket of [44, 68] as const) {
      for (const pose of ["def_ready", "def_look_back"] as const) {
        const b = buildNpcSpriteBuffer(pose, bucket, "matchday", source, { hairToneIdx: 2, rearView: true }).buffer;
        const counts = darkHair.map(() => 0);
        for (let i = 0; i < b.width * b.height; i += 1) {
          if ((b.data[i * 4 + 3] ?? 0) < 128) continue;
          const step = (darkHair as readonly string[]).indexOf(hexAt(b, i));
          if (step >= 0) counts[step]! += 1;
        }
        const total = counts.reduce((a, n) => a + n, 0);
        const tag = `${pose} b${bucket} ${counts.join("/")}`;
        expect(counts[0]! / total, tag).toBeLessThan(0.2);
        expect(counts.filter((n) => n > 0).length, tag).toBeGreaterThanOrEqual(3);
        if (bucket === 68) expect(counts[3], tag).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("is used by anyone facing the goal in a pose with rear art (teammates and rivals), never by celebrations", () => {
    for (const clip of clips) {
      for (const rm of [false, true]) {
        const counts = { mateIdle: 0, mateRun: 0, rivalLook: 0, rivalRun: 0, wallLook: 0 };
        const beats = getClipBeats(clip, rm);
        for (let t = 0; t <= beats.durationMs; t += AB_TICK_MS) {
          const sample = sampleHybrid(t, clip, "bear_10", rm);
          for (const actor of sample.fieldActors) {
            expect(actor.rearView).toBe(hybridUsesRearView(actor.back, actor.pose));
            if (!actor.back) expect(actor.rearView).toBe(false);
            // A rival turned away always gets the rear art (no more face painted as hair).
            if (actor.back && actor.pose === "def_look_back") expect(actor.rearView).toBe(true);
            if (actor.rearView) {
              expect(NPC_REAR_VIEW_POSES as readonly string[]).toContain(actor.pose);
              // Never flipped (the shirt number must read the right way round).
              expect(actor.mirror).toBe(false);
              expect(actor.shirtNumber).not.toBeNull();
              if (actor.team === "mate") {
                if (actor.pose === "def_ready") counts.mateIdle += 1;
                else counts.mateRun += 1;
              } else if (actor.pose === "def_look_back") counts.rivalLook += 1;
              else counts.rivalRun += 1;
            }
          }
          for (const wall of sample.wallActors) {
            expect(hybridWallUsesRearView(wall.pose)).toBe(wall.pose === "def_look_back");
            if (hybridWallUsesRearView(wall.pose)) {
              counts.wallLook += 1;
              expect(HYBRID_T3_WALL_SHIRT_NUMBERS[wall.slotIndex]).toBeDefined();
            }
          }
        }
        const tag = `${clip} rm=${rm}`;
        expect(counts.mateIdle, tag).toBeGreaterThan(0);
        expect(counts.rivalLook, tag).toBeGreaterThan(0);
        if (clip === thunder) {
          expect(counts.mateRun, tag).toBeGreaterThan(0);
          expect(counts.rivalRun, tag).toBeGreaterThan(0);
        } else {
          expect(counts.wallLook, tag).toBeGreaterThan(0);
        }
      }
    }
  });

  it("numbers every player once per team per clip (wall included in T3)", () => {
    for (const clip of clips) {
      for (const team of ["mate", "rival"] as const) {
        const nums = HYBRID_SQUADS[clip].filter((spec) => spec.team === team).map((spec) => spec.shirtNumber);
        if (clip === curler && team === "rival") nums.push(...HYBRID_T3_WALL_SHIRT_NUMBERS);
        expect(nums.every((n) => n !== undefined && n >= 1 && n <= 99), `${clip} ${team}`).toBe(true);
        expect(new Set(nums).size, `${clip} ${team}`).toBe(nums.length);
      }
    }
  });
});

describe("T4 phone-safe spread and near miss", () => {
  it("keeps every T4 squad member's feet and body inside the phone crop on every tick (wide + dolly)", () => {
    for (const rm of [false, true]) {
      for (const skin of skins) {
        const beats = getClipBeats(thunder, rm);
        const f = beats.leadB + beats.contactHitstopB;
        const wide = evaluateHybridCamera(thunder, 0, rm);
        const ts: number[] = [];
        for (let t = 0; t <= beats.durationMs; t += AB_TICK_MS) ts.push(t);
        // Exact dolly start, dolly end and the reaction cut back to wide.
        ts.push(f, f + beats.flightB - 0.001, f + beats.flightB + 349.999, beats.durationMs);
        for (const t of ts) {
          const sample = sampleHybrid(t, thunder, skin, rm);
          // The renderer shifts the whole frame by the rounded camera punch + shake.
          const dx = Math.round(sample.cameraPunchPx[0] + sample.cameraShakePx[0]);
          const dy = Math.round(sample.cameraPunchPx[1] + sample.cameraShakePx[1]);
          expect(sample.fieldActors).toHaveLength(12);
          for (const actor of sample.fieldActors) {
            const box = hybridFieldActorBox(actor, sample.camera, wide);
            const label = `${actor.id} ${actor.pose} rm=${rm} ${skin} t=${t.toFixed(1)}`;
            expect(box.culled, label).toBe(false);
            expect(box.left + dx, label).toBeGreaterThanOrEqual(HYBRID_PAR.left);
            expect(box.right + dx, label).toBeLessThanOrEqual(HYBRID_PAR.right);
            expect(box.top + dy, label).toBeGreaterThanOrEqual(HYBRID_PAR.top);
            expect(box.bottom + dy, label).toBeLessThanOrEqual(HYBRID_PAR.bottom);
          }
        }
      }
    }
  });

  it("splits the centre-backs with a ~0.2 m near miss on the right one, solver and squad agreeing", () => {
    for (const rm of [false, true]) {
      const clearances = computeHybridSquadBallClearances(thunder, rm);
      const closest = clearances.reduce((a, b) => (b.clearanceM < a.clearanceM ? b : a));
      expect(closest.id).toBe(HYBRID_T4_NEAR_MISS_ID);
      expect(closest.clearanceM).toBeGreaterThanOrEqual(HYBRID_T4_NEAR_MISS_M.min);
      expect(closest.clearanceM).toBeLessThanOrEqual(HYBRID_T4_NEAR_MISS_M.max);
      // Every other NPC still clears comfortably.
      for (const c of clearances) if (c.id !== closest.id) expect(c.clearanceM, c.id).toBeGreaterThanOrEqual(0.4);
      // The HUD "clear=" readout (lane solver) reports the same near miss.
      expect(solveHybridClip(thunder, rm).clearanceM).toBeCloseTo(closest.clearanceM, 6);
    }
  });

  it.each(clips)("%s: the ball never intersects any squad body along the whole flight (1 ms sweep)", (clip) => {
    // Body = box around the feet: pose reach (x), pose height + lift (y), 0.15 m half-depth (z).
    const HALF_DEPTH_M = 0.15;
    for (const rm of [false, true]) {
      const beats = getClipBeats(clip, rm);
      const f = beats.leadB + beats.contactHitstopB;
      const solver = solveHybridClip(clip, rm);
      let minGap = Infinity;
      for (let t = f; t <= f + beats.flightB; t += 1) {
        const ball = sampleHybridBallPos(solver, (t - f) / beats.flightB, clip);
        for (const actor of sampleHybrid(t, clip, "human_10", rm).fieldActors) {
          const body = hybridNpcBody(actor.pose);
          const scale = projectPitch({ xM: actor.xM, yM: 0, zM: actor.zM }, evaluateHybridCamera(clip, t, rm)).scale;
          const liftM = actor.liftPx / Math.max(1e-6, scale);
          const gx = Math.abs(ball.xM - actor.xM) - body.halfWidthM - HYBRID_BALL_RADIUS_M;
          const gy = ball.yM - HYBRID_BALL_RADIUS_M - (body.heightM + liftM);
          const gz = Math.abs(ball.zM - actor.zM) - HALF_DEPTH_M - HYBRID_BALL_RADIUS_M;
          const gap = Math.max(gx, gy, gz);
          minGap = Math.min(minGap, gap);
          expect(gap, `${clip} rm=${rm} ${actor.id} ${actor.pose} t=${t}`).toBeGreaterThan(0);
        }
      }
      expect(minGap).toBeGreaterThan(0);
    }
  });

  it("times the flinch to the pass: hunch 2 ticks early, duck + shock on the pass, scramble, turn", () => {
    const spec = HYBRID_SQUADS[thunder].find((s) => s.id === HYBRID_T4_NEAR_MISS_ID)!;
    expect(spec.reaction).toBe("flinch");
    for (const rm of [false, true]) {
      const cross = squadBallCrossTimeMs(thunder, rm, spec)!;
      const tl = hybridSquadTimeline(thunder, rm);
      const at = (t: number) => sampleHybrid(t, thunder, "human_10", rm).fieldActors.find((a) => a.id === spec.id)!;
      expect(at(cross - FLINCH_LEAD_MS - AB_TICK_MS).pose).toBe("def_ready");
      const hunch = at(cross - AB_TICK_MS);
      expect(hunch.pose).toBe("ref_duck");
      expect(hunch.squash).toEqual(rm ? [0, 0] : [1, -1]);
      expect(at(cross + 1)).toMatchObject({ pose: "ref_duck", face: "shock", icon: "bang", squash: [0, 0], liftPx: 0 });
      // He stays put through the pass and only scrambles clear afterwards.
      const legStart = tl.f + spec.legs[0]!.from[1];
      expect(legStart).toBeGreaterThan(cross + 50);
      expect(at(cross + 1).xM).toBe(spec.start[0]);
      expect(at(tl.f + spec.legs[0]!.to[1] + 20)).toMatchObject({ pose: "def_look_back", back: true });
    }
  });
});

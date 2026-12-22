/**
 * Owner request 2026-12-20 on #9 `outside_box_edge_half_volley`: "a teammate should pass the ball in,
 * so it does not drop out of the sky". Hybrid path only (`HYBRID_APPROACH_OVERRIDES`): the squad
 * teammate `t3v_layoff` steps onto the ball and chips it to the striker, who meets it on the half
 * volley at the unchanged contact time and point. Pins: the ball leaves the passer's boot at the
 * release, the arc is continuous and still falling into contact, the passer and the ball stay on
 * the phone crop, the pass poses are timed on the release, and nothing from contact on changes
 * (D2 drive, legacy director).
 */
import { describe, expect, it } from "vitest";
import {
  getBackViewTimeline,
  sampleBackViewAnimation,
  sampleBallApproach,
  type StrikerRigKind,
} from "@/engine/stage/backViewTimeline";
import { HYBRID_APPROACH_OVERRIDES, sampleHybridBallApproach, sampleHybridBallTrack } from "@/engine/stage/hybrid/ballTrack";
import {
  evaluateHybridClipCamera,
  getHybridBackViewTimeline,
  resolveHybridCameraPreset,
  sampleHybridClipFrame,
} from "@/engine/stage/hybrid/cameraPresets";
import { hybridClipTickTimesMs, resolveHybridClipAnchors } from "@/engine/stage/hybrid/clipAnchors";
import { HYBRID_CLIP_SQUADS, OUTSIDE_BOX_EDGE_HALF_VOLLEY_SQUAD } from "@/engine/stage/hybrid/clips";
import {
  hybridBallBox,
  hybridFieldActorBox,
  hybridGoalMouthRect,
  hybridRectOverflowPx,
} from "@/engine/stage/hybrid/framingCheck";
import { hybridBallBodyGapM } from "@/engine/stage/hybrid/ballClearance";
import { HYBRID_NPC_BALL_CLEARANCE_M } from "@/engine/stage/hybrid/npcBodyVolumes";
import {
  createHybridSquadContext,
  HYBRID_PASS_FOLLOW_FROM_MS,
  HYBRID_PASS_FOLLOW_MS,
  HYBRID_PASS_LOAD_MS,
  HYBRID_PASS_STRIKE_LEAD_MS,
  HYBRID_PASS_SWING_LEAD_MS,
  hybridSquadPositionAt,
  sampleHybridSquadActors,
} from "@/engine/stage/hybrid/squadSampler";
import { HYBRID_CLIPS } from "@/engine/stage/hybrid/hybridRollout";
import { applyHybridStrikerLeadIn, HYBRID_STRIKER_LEAD_INS } from "@/engine/stage/hybrid/strikerLeadIn";
import { selectOptionAFrame } from "@/engine/stage/optionAFrameTimeline";

const GOAL_CONTACT_MS = 800;

const CLIP = "outside_box_edge_half_volley" as const;
const RIGS: readonly StrikerRigKind[] = ["striker", "bear"];
const PASS = HYBRID_APPROACH_OVERRIDES[CLIP]!;
const SPEC = OUTSIDE_BOX_EDGE_HALF_VOLLEY_SQUAD;
const PASSER = SPEC.actors.find((actor) => actor.id === PASS.passerId)!;

describe("#6 teammate cross into the diving header", () => {
  const clip = "inside_box_acrobatic_header_chip";
  const spec = HYBRID_CLIP_SQUADS[clip]!;
  const pass = HYBRID_APPROACH_OVERRIDES[clip]!;

  it("clears the smear behind the approaching ball for the last 50 ms only", () => {
    for (const rigKind of RIGS) {
      for (const ms of [520, 549, 550, 583, 600, 650]) {
        const frame = selectOptionAFrame(clip, ms, { rigKind, reducedMotion: false });
        const resolved = applyHybridStrikerLeadIn(clip, ms, frame);
        if (ms >= 550 && ms < 600) {
          expect(frame.frameId).toBe("header_strike_smear");
          expect(resolved.frameId).toBe("header_strike_smear_clean");
        } else expect(resolved).toEqual(frame);
      }
    }
  });

  it.each(RIGS)("%s sees the right-foot chip from the first frame through the header", (rig) => {
    const timeline = getHybridBackViewTimeline(clip, rig);
    expect(HYBRID_CLIPS.has(clip)).toBe(true);
    expect(timeline.contactTimeMs).toBe(600);
    expect(timeline.ballStart).toEqual({ xM: -0.85, yM: 1.05, zM: 11.2 });
    expect(pass.releaseMs).toBe(200);
    const preset = resolveHybridCameraPreset(timeline);
    for (const [rm, policy] of [[false, "hold_wide"], [true, "hold_wide"], [true, "cut"]] as const) {
      const ctx = createHybridSquadContext(spec, timeline, rm);
      const cameraAt = (t: number) => evaluateHybridClipCamera(preset, timeline, ctx.anchors, rig, t, policy);
      const passerAt = (t: number) => sampleHybridSquadActors(ctx, t, cameraAt(t)).find((a) => a.id === pass.passerId)!;
      const wide = cameraAt(0);
      for (const t of [0, ...hybridClipTickTimesMs(600), 600]) {
        const camera = cameraAt(t);
        const frame = sampleHybridClipFrame(timeline, t, rm, camera);
        expect(frame.ball.visible).toBe(true);
        expect(frame.ball.position).toEqual(sampleHybridBallTrack(timeline, t, rm).position);
        expect(hybridRectOverflowPx(hybridBallBox(frame.ball.position, camera))).toBeLessThanOrEqual(0);
        const passer = passerAt(t);
        expect(hybridRectOverflowPx(hybridFieldActorBox(passer, camera, wide))).toBeLessThanOrEqual(0);
        if (t < 600) expect(passer).toMatchObject({ team: "mate", back: false, mirror: false });
        if (t <= pass.releaseMs) expect(frame.ball.position).toEqual({ ...pass.from, yM: 0.11 });
      }
      expect(passerAt(100).pose).toBe("def_pass_plant");
      expect(passerAt(150).pose).toBe("def_pass_swing");
      const kick = passerAt(pass.releaseMs);
      expect(kick.pose).toBe("def_pass_contact");
      expect(kick.xM - pass.from.xM).toBeCloseTo(0.37);
      expect(pass.from.zM - kick.zM).toBeCloseTo(0.38);
      expect(passerAt(285).pose).toBe("def_pass_follow");
      expect(passerAt(1700)).toMatchObject({ pose: "def_hop_air", back: false });
      expect(passerAt(1700).xM).toBeLessThan(kick.xM);
    }

    let previous = sampleHybridBallApproach(timeline, pass.releaseMs);
    let peak = previous.yM;
    for (let t = pass.releaseMs + 1; t <= timeline.contactTimeMs; ++t) {
      const ball = sampleHybridBallApproach(timeline, t);
      expect(ball.xM).toBeLessThan(previous.xM);
      expect(ball.zM).toBeGreaterThan(previous.zM);
      expect(Math.abs(ball.yM - previous.yM)).toBeLessThan(0.02);
      peak = Math.max(peak, ball.yM);
      previous = ball;
    }
    expect(peak).toBeCloseTo(pass.apexYM, 3);
    expect(sampleHybridBallApproach(timeline, 583).yM).toBeGreaterThan(timeline.ballStart.yM);
    expect(previous).toEqual(timeline.ballStart);
  });
});

describe("#9 teammate pass-in (owner 2026-12-20, hybrid only)", () => {
  it("limits the overrides to #1, #2, #6 and #9 and keeps the #9 teammate pass live", () => {
    expect(Object.keys(HYBRID_APPROACH_OVERRIDES).sort()).toEqual([
      "inside_box_acrobatic_header_chip", CLIP, "tap_in_back_post", "tap_in_rebound_poach",
    ]);
    expect(PASSER).toBeDefined();
    expect(PASSER.team).toBe("mate");
    expect(HYBRID_CLIPS.has(CLIP)).toBe(true);
  });

  it("rests at the passer's boot until the release, then leaves it: 0.40 m toward the camera, 0.15 m to his right", () => {
    for (const rig of RIGS) {
      for (const rm of [false, true]) {
        const timeline = getHybridBackViewTimeline(CLIP, rig);
        const anchors = resolveHybridClipAnchors(timeline, rm);
        // No hit-stop before contact: the anim clock is the wall clock there.
        expect(anchors.anim.contact).toBe(timeline.contactTimeMs);
        const atRelease = hybridSquadPositionAt(PASSER, PASS.releaseMs, anchors);
        // The passer has stopped on the ball by the load and stays put through the follow-through.
        for (const ms of [PASS.releaseMs - HYBRID_PASS_LOAD_MS, PASS.releaseMs + HYBRID_PASS_FOLLOW_MS]) {
          const p = hybridSquadPositionAt(PASSER, ms, anchors);
          expect(Math.hypot(p.xM - atRelease.xM, p.zM - atRelease.zM)).toBeLessThan(0.02);
        }
        expect(PASS.from.zM - atRelease.zM).toBeCloseTo(0.4, 2);
        expect(PASS.from.xM - atRelease.xM).toBeCloseTo(-0.15, 2);
        for (const ms of [0, 100, PASS.releaseMs]) {
          expect(sampleHybridBallTrack(timeline, ms, rm).position).toEqual({ xM: PASS.from.xM, yM: timeline.ballStart.yM, zM: PASS.from.zM });
        }
        const after = sampleHybridBallTrack(timeline, PASS.releaseMs + 17, rm).position;
        expect(after.yM).toBeGreaterThan(timeline.ballStart.yM);
        expect(after.xM).toBeLessThan(PASS.from.xM);
        expect(after.zM).toBeGreaterThan(PASS.from.zM);
      }
    }
  });

  it("flies a continuous chip that is still falling when it lands on the contact point at the contact time", () => {
    for (const rig of RIGS) {
      const timeline = getHybridBackViewTimeline(CLIP, rig);
      let previous = sampleHybridBallApproach(timeline, 0);
      let apex = previous.yM;
      for (let ms = 1; ms <= timeline.contactTimeMs; ms += 1) {
        const p = sampleHybridBallTrack(timeline, ms, false).position;
        // <= 2 cm per ms (20 m/s) everywhere, no jump into the contact frame.
        expect(Math.hypot(p.xM - previous.xM, p.yM - previous.yM, p.zM - previous.zM), `${rig}/${ms}`).toBeLessThan(0.02);
        apex = Math.max(apex, p.yM);
        previous = p;
      }
      expect(sampleHybridBallTrack(timeline, timeline.contactTimeMs, false).position).toEqual(timeline.ballStart);
      expect(apex).toBeCloseTo(PASS.apexYM, 1);
      // Falling into contact: the half volley meets a dropping ball.
      const late = sampleHybridBallApproach(timeline, timeline.contactTimeMs - 17);
      expect(late.yM).toBeGreaterThan(timeline.ballStart.yM);
      expect((late.yM - timeline.ballStart.yM) / 17).toBeGreaterThan(0.004); // > 4 m/s downward
    }
  });

  it("keeps the passer's body clear of the chip (C4 >= 0.10 m, no exemption)", () => {
    for (const rig of RIGS) {
      const timeline = getHybridBackViewTimeline(CLIP, rig);
      const ctx = createHybridSquadContext(SPEC, timeline, false);
      const preset = resolveHybridCameraPreset(timeline);
      let min = Infinity;
      for (let ms = 0; ms <= timeline.contactTimeMs; ms += 1) {
        const camera = evaluateHybridClipCamera(preset, timeline, ctx.anchors, rig, ms, "hold_wide");
        const passer = sampleHybridSquadActors(ctx, ms, camera).find((a) => a.id === PASS.passerId)!;
        const ball = sampleHybridBallTrack(timeline, ms, false).position;
        min = Math.min(min, hybridBallBodyGapM(ball, { ...passer, liftM: passer.liftM }));
      }
      expect(min).toBeGreaterThanOrEqual(HYBRID_NPC_BALL_CLEARANCE_M);
    }
  });

  it("shows the passer and the ball on the phone crop from t = 0, and the pass poses face the striker", () => {
    for (const rig of RIGS) {
      for (const [rm, policy] of [[false, "hold_wide"], [true, "hold_wide"], [true, "cut"]] as const) {
        const timeline = getHybridBackViewTimeline(CLIP, rig);
        const ctx = createHybridSquadContext(SPEC, timeline, rm);
        const preset = resolveHybridCameraPreset(timeline);
        const wide = evaluateHybridClipCamera(preset, timeline, ctx.anchors, rig, 0, policy);
        const poses = new Map<number, string>();
        for (const t of [0, ...hybridClipTickTimesMs(timeline.durationMs)].filter((ms) => ms < timeline.contactTimeMs)) {
          const label = `${rig}/rm=${rm}/${policy}/${t}`;
          const camera = evaluateHybridClipCamera(preset, timeline, ctx.anchors, rig, t, policy);
          const frame = sampleHybridClipFrame(timeline, t, rm, camera);
          // The ball is drawn from the first frame (no off-frame entry any more) and inside the PAR.
          expect(frame.ball.visible, label).toBe(true);
          expect(frame.ball.position, label).toEqual(sampleHybridBallTrack(timeline, t, rm).position);
          expect(hybridRectOverflowPx(hybridBallBox(frame.ball.position, camera), 0, 0), label).toBeLessThanOrEqual(0);
          const passer = sampleHybridSquadActors(ctx, t, camera).find((a) => a.id === PASS.passerId)!;
          const box = hybridFieldActorBox(passer, camera, wide);
          expect(box.culled || box.offCanvas, label).toBe(false);
          expect(hybridRectOverflowPx(box, 0, 0), label).toBeLessThanOrEqual(0);
          if (t === 0) {
            // C2 t0: clear of the goal mouth's screen columns.
            expect(box.left, label).toBeGreaterThanOrEqual(hybridGoalMouthRect(camera).right);
          }
          const since = t - PASS.releaseMs;
          if (since >= -HYBRID_PASS_LOAD_MS && since < HYBRID_PASS_FOLLOW_MS) {
            expect(passer.back, label).toBe(false);
            expect(passer.rearView, label).toBe(false);
            poses.set(t, passer.pose);
          }
        }
        const at = (ms: number) => [...poses.entries()].filter(([t]) => t >= ms).sort((a, b) => a[0] - b[0])[0]![1];
        // Dedicated npc-pass.png poses (owner 2026-12-20): plant, swing, contact, follow-through.
        expect(at(PASS.releaseMs - HYBRID_PASS_LOAD_MS)).toBe("def_pass_plant");
        expect(at(PASS.releaseMs - HYBRID_PASS_SWING_LEAD_MS)).toBe("def_pass_swing");
        expect(at(PASS.releaseMs - HYBRID_PASS_STRIKE_LEAD_MS)).toBe("def_pass_contact");
        expect(at(PASS.releaseMs)).toBe("def_pass_contact");
        expect(at(PASS.releaseMs + HYBRID_PASS_FOLLOW_FROM_MS)).toBe("def_pass_follow");
        expect([...poses.values()]).not.toContain("def_block");
      }
    }
  });

  it("faces the striker on every tick before contact and turns round once before the celebration (no facing flicker)", () => {
    for (const rig of RIGS) {
      for (const rm of [false, true]) {
        const timeline = getHybridBackViewTimeline(CLIP, rig);
        const ctx = createHybridSquadContext(SPEC, timeline, rm);
        const preset = resolveHybridCameraPreset(timeline);
        let previous: boolean | null = null;
        let flips = 0;
        // The goal celebration (post beat) faces the camera again, like every teammate's.
        for (const t of [0, ...hybridClipTickTimesMs(timeline.durationMs)].filter((ms) => ms < ctx.anchors.wall.post)) {
          const camera = evaluateHybridClipCamera(preset, timeline, ctx.anchors, rig, t, "hold_wide");
          const passer = sampleHybridSquadActors(ctx, t, camera).find((a) => a.id === PASS.passerId)!;
          if (t < timeline.contactTimeMs) expect(passer.back, `${rig}/rm=${rm}/${t}`).toBe(false);
          if (previous !== null && passer.back !== previous) flips += 1;
          previous = passer.back;
        }
        expect(flips, `${rig}/rm=${rm}`).toBeLessThanOrEqual(1);
      }
    }
  });

  it("celebrates the goal by running up toward the striker and jumping, facing the camera (owner 2026-12-20)", () => {
    for (const rig of RIGS) {
      for (const rm of [false, true]) {
        const timeline = getHybridBackViewTimeline(CLIP, rig);
        const ctx = createHybridSquadContext(SPEC, timeline, rm);
        const preset = resolveHybridCameraPreset(timeline);
        const strikerX = timeline.strikerContact.xM;
        const strikerZ = timeline.strikerContact.zM;
        const at = (t: number) => {
          const camera = evaluateHybridClipCamera(preset, timeline, ctx.anchors, rig, t, "hold_wide");
          return sampleHybridSquadActors(ctx, t, camera).find((a) => a.id === PASS.passerId)!;
        };
        const before = at(ctx.anchors.wall.post);
        const end = at(timeline.durationMs - 34);
        const gap = (a: { xM: number; zM: number }) => Math.hypot(a.xM - strikerX, a.zM - strikerZ);
        // Runs up toward the striker (>= 2 m closer, toward the camera) and never nearer than z 20.4 (C5).
        expect(gap(before) - gap(end), `${rig}/${rm}`).toBeGreaterThan(2);
        let ran = false;
        let jumped = false;
        for (const t of hybridClipTickTimesMs(timeline.durationMs).filter((ms) => ms >= ctx.anchors.wall.post)) {
          const a = at(t);
          expect(a.zM).toBeLessThanOrEqual(20.4);
          if (a.pose.startsWith("def_close_run")) {
            ran = true;
            expect(a.back, `${rig}/${rm}/${t}`).toBe(false);
          }
          if (a.pose === "def_hop_air" || a.pose === "def_hop_load") jumped = true;
        }
        expect(ran).toBe(true);
        expect(jumped).toBe(true);
      }
    }
  });

  it("the striker meets the chip on the half volley: no chest trap on the hybrid path, production frames elsewhere", () => {
    for (const rig of RIGS) {
      for (const rm of [false, true]) {
        const frames = new Map<number, string>();
        for (let t = 0; t <= 1480; t += 1) {
          const legacy = selectOptionAFrame(CLIP, t, { rigKind: rig, reducedMotion: rm });
          const hybrid = applyHybridStrikerLeadIn(CLIP, t, legacy);
          frames.set(t, hybrid.frameId);
          expect(hybrid.frameId, `${rig}/${rm}/${t}`).not.toBe("chest_control");
          // Lift, mirror, overlays and the contact window are the production values.
          expect({ ...hybrid, frameId: legacy.frameId, rawFrameId: legacy.rawFrameId }).toEqual(legacy);
          if (t < 500 || t >= 720) expect(hybrid).toEqual(legacy);
        }
        expect(frames.get(500)).toBe("look_up");
        expect(frames.get(616)).toBe("look_up");
        expect(frames.get(617)).toBe("windup_34");
        expect(frames.get(719)).toBe("windup_34");
        expect(frames.get(720)).toMatch(/^volley_smear/);
        expect(frames.get(GOAL_CONTACT_MS)).toBe("volley_smear_clean");
        // The legacy director still plays the production chest trap.
        expect(selectOptionAFrame(CLIP, 560, { rigKind: rig, reducedMotion: rm }).frameId).toBe("chest_control");
      }
    }
    expect(Object.keys(HYBRID_STRIKER_LEAD_INS).sort()).toEqual(["inside_box_acrobatic_header_chip", CLIP]);
  });

  it("changes nothing from contact on (D2 drive, golden events) and leaves the legacy approach alone", () => {
    for (const rig of RIGS) {
      for (const rm of [false, true]) {
        const timeline = getBackViewTimeline(CLIP, rig);
        for (const t of [0, ...hybridClipTickTimesMs(timeline.durationMs)]) {
          const legacy = sampleBackViewAnimation(CLIP, t, rm, rig).ball.position;
          if (t >= timeline.contactTimeMs) expect(sampleHybridBallTrack(timeline, t, rm).position, `${rig}/${t}`).toEqual(legacy);
          // Legacy director: still the production clearance from behind the camera.
          else expect(legacy, `${rig}/${t}`).toEqual(sampleBallApproach(timeline, t));
        }
        expect(sampleBallApproach(timeline, 0)).toEqual(timeline.approach!.from);
        expect(sampleHybridBallTrack(timeline, timeline.impactAtMs - 1, rm).position.zM).toBeLessThan(0.1);
        expect(timeline.ballTarget).toEqual({ xM: 1.6, yM: 1.3, zM: -2.2 });
      }
    }
  });
});

describe.each(["tap_in_back_post", "tap_in_rebound_poach"] as const)("%s first delivery", (clip) => {
  const shot = clip === "tap_in_rebound_poach";

  it.each(RIGS)("%s sees the boot, release and first arrival in the phone crop", (rig) => {
    const pass = HYBRID_APPROACH_OVERRIDES[clip]!;
    expect(pass).toBeDefined();
    const spec = HYBRID_CLIP_SQUADS[clip]!;
    const timeline = getHybridBackViewTimeline(clip, rig);
    const preset = resolveHybridCameraPreset(timeline);
    const target = pass.arrival === "parry" ? pass.parryAt : timeline.ballStart;
    const release = pass.releaseMs;
    expect(release).toBe(shot ? 233 : 167);
    expect(sampleHybridBallApproach(timeline, 500)).toEqual(target);
    const beforeArrival = sampleHybridBallApproach(timeline, 499);
    expect(Math.hypot(beforeArrival.xM - target.xM, beforeArrival.zM - target.zM)).toBeLessThan(0.02);
    for (const rm of [false, true]) {
      const ctx = createHybridSquadContext(spec, timeline, rm);
      const cameraAt = (ms: number) => evaluateHybridClipCamera(preset, timeline, ctx.anchors, rig, ms);
      const actorAt = (ms: number) => sampleHybridSquadActors(ctx, ms, cameraAt(ms)).find((a) => a.id === pass.passerId)!;
      for (const t of [0, ...hybridClipTickTimesMs(500), release, 500]) {
        const camera = cameraAt(t);
        const frame = sampleHybridClipFrame(timeline, t, rm, camera);
        expect(frame.ball.visible).toBe(true);
        expect(frame.ball.position).toEqual(sampleHybridBallTrack(timeline, t, rm).position);
        for (const box of [hybridBallBox(frame.ball.position, camera), hybridFieldActorBox(actorAt(t), camera, cameraAt(0))]) {
          expect(box.left).toBeGreaterThanOrEqual(192);
          expect(box.right).toBeLessThanOrEqual(448);
        }
        if (t <= release) expect(frame.ball.position).toEqual({ ...pass.from, yM: 0.11 });
        if (!shot) expect(frame.ball.position.yM).toBeLessThan(0.25);
      }
      expect(actorAt(ctx.anchors.wall.post + 250)).toMatchObject({ back: false, face: "wide" });
      const kick = actorAt(release);
      expect(kick.team).toBe("mate");
      expect(Math.hypot(kick.xM - pass.from.xM, kick.zM - pass.from.zM)).toBeLessThan(0.65);
      expect(shot ? kick.xM : -kick.xM).toBeGreaterThan(0);
      for (const [offset, phase] of [[-100, "plant"], [-50, "swing"], [0, "contact"], [100, "follow"]] as const) {
        expect(actorAt(release + offset)).toMatchObject({
          pose: `def_${shot ? "shoot" : "pass"}_${phase}`, mirror: !shot, rearView: shot,
        });
      }
      expect(actorAt(timeline.durationMs)).toMatchObject({ pose: "def_hop_air", back: false });
    }
    if (shot) {
      // Held on the gloves through the production parry stop, then a continuous rebound to the
      // unchanged contact point.
      const heldUntil = timeline.parry!.atMs + timeline.parry!.hitStopMs;
      let previous = sampleHybridBallApproach(timeline, 500);
      for (let ms = 501; ms <= timeline.contactTimeMs; ms++) {
        const ball = sampleHybridBallApproach(timeline, ms);
        if (ms <= heldUntil) expect(ball).toEqual(target);
        expect(Math.hypot(ball.xM - previous.xM, ball.yM - previous.yM, ball.zM - previous.zM)).toBeLessThan(0.03);
        previous = ball;
      }
      // The ball meets the gloves of the drawn keeper, not the air below him.
      const camera = evaluateHybridClipCamera(preset, timeline, createHybridSquadContext(spec, timeline, false).anchors, rig, 500);
      const ball = hybridBallBox(target, camera);
      const { keeper } = sampleHybridClipFrame(timeline, 500, false, camera);
      expect((ball.left + ball.right) / 2 - keeper.projected.screenX).toBeGreaterThan(24);
      expect(keeper.projected.screenY - (ball.top + ball.bottom) / 2).toBeGreaterThan(24);
    }
    expect(sampleHybridBallApproach(timeline, timeline.contactTimeMs)).toEqual(timeline.ballStart);
  });
});

/**
 * PB05c S8 (#3 `tap_in_goal_line_walk_in`, "The Wait", owner's choice 2026-12-22). What has to stay
 * true for the joke to read: the production times, a ball you can always see, a dead stop on the
 * line, a wait in which something always moves, feet that never skate and four men in the phone crop.
 */
import { describe, expect, it } from "vitest";
import smallJson from "../../../public/art/sprites/option-a/striker-small.json";
import { decodeShippedRgbaPng } from "../decodeTestPng";
import { computeAnimClockMs, getAuthoredBackViewTimeline } from "@/engine/stage/backViewTimeline";
import { getOptionAKeeperFrameClass, type OptionAKeeperFrameId } from "@/engine/stage/optionAFrameIds";
import { evaluateHybridClipCamera, getHybridBackViewTimeline, resolveHybridCameraPreset, sampleHybridClipFrame } from "@/engine/stage/hybrid/cameraPresets";
import { HYBRID_CLIP_ACTING, sampleHybridKeeperActing, sampleHybridStrikerActing } from "@/engine/stage/hybrid/clipActing";
import { hybridClipTickTimesMs } from "@/engine/stage/hybrid/clipAnchors";
import { HYBRID_CLIP_SQUADS } from "@/engine/stage/hybrid/clips";
import { isStrikerSmallFrontFrame } from "@/engine/stage/hybrid/faceOverlay";
import { hybridFieldActorBox, HYBRID_PAR, type ScreenBox } from "@/engine/stage/hybrid/framingCheck";
import { createHybridSquadContext, hybridSquadPositionAt, sampleHybridSquadActors } from "@/engine/stage/hybrid/squadSampler";
import { STRIKER_SMALL_AX, STRIKER_SMALL_AY, STRIKER_SMALL_CELL, type StrikerSmallFrame, type StrikerSmallManifest } from "@/engine/stage/strikerSmall";
import { harnessProviders } from "./harnessProviders";

const CLIP = "tap_in_goal_line_walk_in" as const;
const RIGS = ["striker", "bear"] as const;
const CASES = RIGS.flatMap((rig) => [false, true].map((rm) => [rig, rm] as const));
const manifest = smallJson as unknown as StrikerSmallManifest;
const sheet = decodeShippedRgbaPng("public/art/sprites/option-a/striker-small.png");
const spec = HYBRID_CLIP_SQUADS[CLIP]!;

function scene(rig: (typeof RIGS)[number], rm: boolean) {
  const timeline = getHybridBackViewTimeline(CLIP, rig);
  const ctx = createHybridSquadContext(spec, timeline, rm);
  const preset = resolveHybridCameraPreset(timeline);
  const boxes = harnessProviders(CLIP, rig, rm);
  const at = (ms: number) => {
    const camera = evaluateHybridClipCamera(preset, timeline, ctx.anchors, rig, ms, "hold_wide");
    const sample = sampleHybridClipFrame(timeline, ms, rm, camera);
    const acting = sampleHybridStrikerActing(CLIP, sample.animClockMs, rm)!;
    const squad = sampleHybridSquadActors(ctx, ms, camera);
    return {
      ms, camera, sample, acting, squad,
      striker: boxes.strikerBox!(sample, camera, ms)!, keeper: boxes.keeperBox!(sample, camera)!,
      chaser: hybridFieldActorBox(squad[0]!, camera, camera), trailer: hybridFieldActorBox(squad[1]!, camera, camera),
    };
  };
  return { timeline, ctx, at, ticks: [0, ...hybridClipTickTimesMs(timeline.durationMs)] };
}
type Shot = ReturnType<ReturnType<typeof scene>["at"]>;

/** Striker pixel at a screen point (he is always drawn over the ball). */
function strikerCovers(shot: Shot, rig: (typeof RIGS)[number], x: number, y: number): boolean {
  const { screenX, screenY } = shot.sample.striker.projected;
  const cx = Math.round(x - Math.round(screenX) + STRIKER_SMALL_AX);
  const cy = Math.round(y - Math.round(screenY) + STRIKER_SMALL_AY);
  if (cx < 0 || cy < 0 || cx >= STRIKER_SMALL_CELL || cy >= STRIKER_SMALL_CELL) return false;
  const [rx, ry] = manifest[rig][shot.acting.frame].rect;
  return sheet.data[((ry + cy) * sheet.width + rx + cx) * 4 + 3]! > 0;
}

/** Share of the 12 px ball that nobody covers. */
function ballShown(shot: Shot, rig: (typeof RIGS)[number]): number {
  const { screenX, screenY } = shot.sample.ball.projected;
  const inBox = (b: ScreenBox, x: number, y: number) => x >= b.left && x < b.right && y >= b.top && y < b.bottom;
  let shown = 0;
  let all = 0;
  for (let dy = -6; dy < 6; dy += 1) for (let dx = -6; dx < 6; dx += 1) {
    if (Math.hypot(dx + 0.5, dy + 0.5) > 6) continue;
    all += 1;
    const [x, y] = [Math.round(screenX) + dx, Math.round(screenY) + dy];
    if (!strikerCovers(shot, rig, x, y) && !inBox(shot.chaser, x, y) && !inBox(shot.trailer, x, y) && !inBox(shot.keeper, x, y)) shown += 1;
  }
  return shown / all;
}

describe("#3 The Wait: times and ball", () => {
  it("keeps every production time", () => {
    const source = getAuthoredBackViewTimeline(CLIP);
    for (const rig of RIGS) {
      const t = getHybridBackViewTimeline(CLIP, rig);
      expect([t.touchesMs, t.contactTimeMs, t.impactAtMs, t.durationMs]).toEqual([[150, 550], 1100, 1300, 1900]);
      expect([t.touchesMs, t.contactTimeMs, t.flightStartMs, t.impactAtMs, t.durationMs])
        .toEqual([source.touchesMs, source.contactTimeMs, source.flightStartMs, source.impactAtMs, source.durationMs]);
    }
  });

  it.each(CASES)("%s rm=%s: the ball is dead on the line from the stop to the backheel, then rolls over it", (rig, rm) => {
    const s = scene(rig, rm);
    const wait = s.ticks.filter((t) => t >= 550 && t <= 1100).map(s.at);
    expect(wait.length).toBeGreaterThan(30);
    for (const shot of wait) {
      expect(shot.sample.ball.position).toEqual({ xM: 1.66, yM: 0.11, zM: 0.2 });
      expect(Math.abs(shot.sample.ball.projected.screenX - wait[0]!.sample.ball.projected.screenX)).toBeLessThanOrEqual(1);
    }
    // Still in front of the line while he waits, wholly behind it at the impact.
    expect(0.2 - 0.11).toBeGreaterThan(0);
    const net = s.at(1300).sample.ball.position;
    expect(net.zM).toBeLessThan(-0.11);
    expect(net.yM).toBeCloseTo(0.11, 2);
  });

  it.each(CASES)("%s rm=%s: the ball can be read under the sole and is in the open around the backheel", (rig, rm) => {
    const s = scene(rig, rm);
    for (const t of s.ticks) {
      const shot = s.at(t);
      expect(shot.sample.ball.visible, `${t}`).toBe(true);
      const shown = ballShown(shot, rig);
      const label = `${t} ${shot.acting.frame} ${shown.toFixed(2)}`;
      // Playing it: his boot may hide part of it for the tick or two he touches it.
      expect(shown, label).toBeGreaterThan(0.35);
      if (t >= 549 && t < 1100) expect(shown, label).toBeGreaterThanOrEqual(t < 716 ? 0.4 : 0.45);
      if (t >= 1016 && t < 1100) expect(shown, label).toBeGreaterThanOrEqual(0.8);
      if (t > 1150) expect(shown, label).toBeGreaterThanOrEqual(0.7);
    }
  });
});

describe("#3 The Wait: the striker", () => {
  const FACING: Readonly<Record<StrikerSmallFrame, "away" | "side" | "us">> = {
    sprint_0: "away", carry_tap: "away", sprint_1: "away", sprint_2: "away", sprint_3: "away",
    line_brake: "away", sole_stop: "away", turn_back: "away", turn_side: "side", turn_front: "us",
    line_wait: "us", line_glance: "us", line_shrug_rise: "us", line_shrug: "us",
    heel_load: "us", heel_hit: "us", heel_follow: "us", arms_rise: "us", arms_wide: "us", arms_wide_high: "us",
  };

  it.each(CASES)("%s rm=%s: runs with his back to us, turns through every quarter, then faces us", (rig, rm) => {
    const s = scene(rig, rm);
    const shots = s.ticks.map(s.at);
    const facing = (t: number) => FACING[s.at(t).acting.frame];
    for (const { ms, acting } of shots) {
      if (ms < 616) expect(FACING[acting.frame], `${ms}`).toBe("away");
      if (ms > 684) expect(FACING[acting.frame], `${ms}`).toBe("us");
      // A face exactly when he looks at us.
      expect(acting.face !== "none", `${ms}`).toBe(FACING[acting.frame] === "us");
      expect(isStrikerSmallFrontFrame(acting.frame), `${ms}`).toBe(FACING[acting.frame] === "us");
    }
    // The turn is three in-betweens of two ticks each, not a flip.
    const turn = shots.filter(({ ms }) => ms > 610 && ms < 710).map(({ acting }) => acting.frame);
    for (const frame of ["turn_back", "turn_side", "turn_front"] as const) {
      expect(turn.filter((f) => f === frame), frame).toHaveLength(2);
    }
    expect([facing(1100), facing(1300), facing(1900)]).toEqual(["us", "us", "us"]);
    expect(s.at(1100).acting.frame).toBe("heel_hit");
    expect(s.at(1300).acting).toMatchObject({ frame: "arms_wide", face: "wide" });
  });

  it("is never a frozen sprite while he waits: a new pose at least every 117 ms", () => {
    const beats = HYBRID_CLIP_ACTING[CLIP]!.striker;
    const wait = beats.filter((b, i) => b.startMs < 1100 && (beats[i + 1]?.startMs ?? Infinity) > 550);
    wait.forEach((beat) => {
      const next = beats[beats.indexOf(beat) + 1]!;
      expect(next.frame).not.toBe(beat.frame);
      expect(next.startMs - beat.startMs, beat.frame).toBeLessThanOrEqual(117);
    });
    expect(new Set(wait.map((b) => b.frame)).size).toBeGreaterThanOrEqual(9);
  });

  it.each(RIGS)("%s: every metre is run by a running frame, at one steady pace, and standing frames stand", (rig) => {
    const { timeline } = scene(rig, false);
    const acting = HYBRID_CLIP_ACTING[CLIP]!;
    const path = Math.hypot(timeline.strikerContact.xM - acting.strikerStart.xM, timeline.strikerContact.zM - acting.strikerStart.zM);
    const run = acting.striker.reduce((sum, b) => sum + b.moveM, 0);
    expect(Math.abs(run - path)).toBeLessThan(0.02);
    acting.striker.forEach((beat, i) => {
      const seconds = ((acting.striker[i + 1]?.startMs ?? timeline.durationMs) - beat.startMs) / 1000;
      const running = /^(sprint|carry)/.test(beat.frame);
      if (running) {
        // One stride per frame: 0.6-0.8 m, 6-8 m/s.
        expect(beat.moveM, beat.frame).toBeGreaterThanOrEqual(0.6);
        expect(beat.moveM, beat.frame).toBeLessThanOrEqual(0.8);
        expect(beat.moveM / seconds, beat.frame).toBeGreaterThan(6);
        expect(beat.moveM / seconds, beat.frame).toBeLessThan(8.1);
      } else if (beat.frame === "line_brake") expect(beat.moveM / seconds).toBeLessThan(4.5);
      else expect(beat.moveM, beat.frame).toBe(0);
    });
    // Ahead, not sideways: a rear-view run cycle cannot cover a lateral skate.
    expect(Math.abs(timeline.strikerContact.xM - acting.strikerStart.xM) / path).toBeLessThan(0.32);
    const s = scene(rig, false);
    for (const t of s.ticks.filter((ms) => ms >= 551)) {
      const { xM, zM } = s.at(t).sample.striker.position;
      expect(Math.hypot(xM - timeline.strikerContact.xM, zM - timeline.strikerContact.zM)).toBeLessThan(1e-9);
    }
  });
});

describe("#3 The Wait: the others", () => {
  it.each(CASES)("%s rm=%s: the keeper goes for the ball, misses, stays down on the turf and ends in despair", (rig, rm) => {
    const s = scene(rig, rm);
    const cls = (shot: Shot) => getOptionAKeeperFrameClass(shot.sample.keeper.frameId as OptionAKeeperFrameId);
    // He only leaves his feet once the ball has been played past him, and toward the side it went.
    for (const t of s.ticks.filter((ms) => ms < 150)) expect(cls(s.at(t)), `${t}`).toBe("UPRIGHT");
    expect(s.at(150).sample.ball.position.xM).toBeGreaterThan(s.at(150).sample.keeper.position.xM + 1);
    expect(s.at(400).sample.keeper.position.xM).toBeGreaterThan(s.at(150).sample.keeper.position.xM + 0.3);
    for (const t of s.ticks.filter((ms) => ms >= 400)) {
      expect(cls(s.at(t)), `${t}`).toBe("LYING");
      expect(s.at(t).sample.keeper.position.yM, `${t}`).toBeCloseTo(0, 6);
    }
    for (const t of s.ticks.filter((ms) => ms >= 1301)) {
      expect(sampleHybridKeeperActing(CLIP, s.at(t).sample.animClockMs, rm)!.face, `${t}`).toBe("despair");
    }
    // Calm mode does not beat the turf.
    const late = new Set(s.ticks.filter((ms) => ms > 1400).map((t) => s.at(t).sample.keeper.frameId));
    expect(late.size).toBe(rm ? 1 : 2);
  });

  it.each(CASES)("%s rm=%s: #5 chases, goes down through a fall and slides to a stop short of the striker", (rig, rm) => {
    const s = scene(rig, rm);
    const pose = (t: number) => s.at(t).squad[0]!.pose;
    for (const t of s.ticks.filter((ms) => ms < 833)) expect(pose(t), `${t}`).toMatch(/^def_close_run/);
    expect([pose(834), pose(867), pose(884), pose(1200), pose(1500)])
      .toEqual(["def_recoil", "def_recoil", "def_tackle", "def_tackle", "def_tackle_beaten"]);
    const chaser = spec.actors[0]!;
    const speed = (t: number) => {
      const [a, b] = [hybridSquadPositionAt(chaser, t, s.ctx.anchors), hybridSquadPositionAt(chaser, t + 16, s.ctx.anchors)];
      return Math.hypot(b.xM - a.xM, b.zM - a.zM) / 0.016;
    };
    // The slide only ever slows down, from no faster than his run.
    for (let t = 840; t < 1220; t += 16) expect(speed(t + 16), `${t}`).toBeLessThanOrEqual(speed(t) + 1e-6);
    expect(speed(1240)).toBe(0);
    // Too late: his boots stay clear of the striker's standing boot (13 px left of his anchor).
    for (const t of s.ticks.filter((ms) => ms > 884)) {
      expect(s.at(t).sample.striker.projected.screenX - 24 - s.at(t).chaser.right, `${t}`).toBeGreaterThan(0);
    }
  });

  it("both supporters step by distance, so their stride follows their speed", () => {
    for (const actor of spec.actors) {
      expect(actor.strideM).toBe(0.5);
      const s = scene("striker", false);
      const index = spec.actors.indexOf(actor);
      const from = s.ticks.filter((t) => t < 820).map((t) => s.at(t).squad[index]!);
      let steps = 0;
      let metres = 0;
      for (let i = 1; i < from.length; i += 1) {
        if (from[i]!.pose !== from[i - 1]!.pose) steps += 1;
        metres += Math.hypot(from[i]!.xM - from[i - 1]!.xM, from[i]!.zM - from[i - 1]!.zM);
      }
      expect(Math.abs(steps - metres / 0.5), actor.id).toBeLessThanOrEqual(1);
    }
  });

  it.each(CASES)("%s rm=%s: #9 runs home, then celebrates on the impact, facing us", (rig, rm) => {
    const s = scene(rig, rm);
    const mate = (t: number) => s.at(t).squad[1]!;
    for (const t of s.ticks.filter((ms) => ms < 1300)) expect(mate(t).back, `${t}`).toBe(true);
    for (const t of s.ticks.filter((ms) => computeAnimClockMs(s.timeline, ms, rm) >= 1301)) {
      expect(mate(t), `${t}`).toMatchObject({ back: false, face: "wide" });
    }
  });
});

describe("#3 The Wait: the frame", () => {
  it.each(CASES)("%s rm=%s: all four men and the ball are inside the phone crop on every tick", (rig, rm) => {
    const s = scene(rig, rm);
    for (const t of s.ticks) {
      const shot = s.at(t);
      expect(shot.squad).toHaveLength(2);
      for (const name of ["striker", "keeper", "chaser", "trailer"] as const) {
        const b = shot[name];
        expect(b.left, `${name} ${t}`).toBeGreaterThanOrEqual(HYBRID_PAR.left);
        expect(b.right, `${name} ${t}`).toBeLessThanOrEqual(HYBRID_PAR.right);
        expect(b.bottom, `${name} ${t}`).toBeLessThanOrEqual(HYBRID_PAR.bottom);
      }
      const { screenX } = shot.sample.ball.projected;
      expect(screenX - 6).toBeGreaterThanOrEqual(HYBRID_PAR.left);
      expect(screenX + 6).toBeLessThanOrEqual(HYBRID_PAR.right);
    }
  });

  it.each(CASES)("%s rm=%s: nobody stands in front of the striker", (rig, rm) => {
    const s = scene(rig, rm);
    for (const t of s.ticks) {
      const shot = s.at(t);
      // His pixels under another man's box. Boxes touch at open hands; bodies never do.
      const { screenX, screenY } = shot.sample.striker.projected;
      let own = 0;
      const under = { keeper: 0, chaser: 0, trailer: 0 };
      for (let y = 0; y < STRIKER_SMALL_CELL; y += 1) for (let x = 0; x < STRIKER_SMALL_CELL; x += 1) {
        const [px, py] = [Math.round(screenX) + x - STRIKER_SMALL_AX, Math.round(screenY) + y - STRIKER_SMALL_AY];
        if (!strikerCovers(shot, rig, px, py)) continue;
        own += 1;
        for (const name of ["keeper", "chaser", "trailer"] as const) {
          const b = shot[name];
          if (px >= b.left && px < b.right && py >= b.top && py < b.bottom) under[name] += 1;
        }
      }
      for (const [name, n] of Object.entries(under)) expect(n / own, `${name} ${t}`).toBeLessThanOrEqual(0.03);
    }
  });
});

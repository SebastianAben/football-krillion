// @vitest-environment node

/**
 * Acceptance tests for docs/pb04-animation-revision-spec.md §F (F1–F7) and Task 2
 * (back number rides the torso). Samples every 1/60 s for all 18 clips on both rigs.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { GOAL_ANIMATION_LIST, type GoalAnimationId } from "@/contracts/game";
import {
  OPTION_A_CONTACT_BOOT_DX,
  STRIKER_PX_PER_M,
  getBackViewTimeline,
  getKeeperDiveTiming,
  sampleBackViewAnimation,
  type StrikerRigKind,
} from "@/engine/stage/backViewTimeline";
import {
  OPTION_A_CLIP_BEATS,
  getApproachPathLengthM,
  getTotalBeatMoveM,
} from "@/engine/stage/optionABeats";
import {
  OPTION_A_KEEPER_FRAME_IDS,
  OPTION_A_KEEPER_SMALL_BUCKET_FRAME_IDS,
  OPTION_A_STRIKER_FRAME_IDS,
  OPTION_A_UPRIGHT_NUMBER_FRAMES,
  getOptionAKeeperFrameClass,
  getOptionAStrikerFrameClass,
  isForbiddenKeeperClassTransition,
  type OptionAKeeperFrameClass,
  type OptionAStrikerFrameId,
} from "@/engine/stage/optionAFrameIds";
import {
  buildOptionAAnimationSchedule,
  resolveKeeperFrameForBucket,
  selectOptionAFrame,
} from "@/engine/stage/optionAFrameTimeline";
import type { ModularSpriteRigSpec } from "@/contracts/skins";
import {
  buildOptionANumberMaskClip,
  recolorOptionAFrameBuffer,
  type OptionAAtlasManifest,
  type OptionAFrameMeta,
} from "@/engine/stage/optionAAtlas";
import { FRONT_FACING_OPTION_A_FRAMES } from "@/engine/stage/optionAFrameTimeline";
import {
  PIXEL_FONT_6X9_CONDENSED,
  PIXEL_FONT_7X9,
  PixelBuffer,
  resolveBackNumberColors,
} from "@/engine/stage/pixelArtFactory";
import { OPTION_A_JERSEY_CORAL_PACKED_INDEX, packRgbKey } from "@/engine/stage/optionAPixelOps";
import { KEEPER_SIZE_BUCKETS, selectBallSizePx } from "@/engine/stage/pitchProjection";
import { decodeShippedRgbaPng } from "./decodeTestPng";

const TICK_MS = 1000 / 60;
const RIGS: readonly StrikerRigKind[] = ["striker", "bear"];
const OPTION_A_DIR = "public/art/sprites/option-a";
const manifest = JSON.parse(
  readFileSync(join(OPTION_A_DIR, "atlas-manifest.json"), "utf8")
) as OptionAAtlasManifest;

function ticks(durationMs: number): number[] {
  const out: number[] = [];
  for (let ms = 0; ms <= durationMs + 1e-6; ms += TICK_MS) out.push(Math.min(durationMs, ms));
  return out;
}

function groundDistM(a: { xM: number; zM: number }, b: { xM: number; zM: number }): number {
  return Math.hypot(a.xM - b.xM, a.zM - b.zM);
}

type LocoBand = "sprint" | "jog" | "walk" | "chop" | "lunge";
function locoBand(frame: OptionAStrikerFrameId): LocoBand {
  if (frame.startsWith("sprint_")) return "sprint";
  if (frame.startsWith("walk_")) return "walk";
  if (frame.startsWith("chop_")) return "chop";
  if (frame === "dart_lunge") return "lunge";
  return "jog";
}
const BAND_M: Record<LocoBand, readonly [number, number]> = {
  sprint: [0.64, 0.96],
  jog: [0.4, 0.6],
  walk: [0.24, 0.36],
  chop: [0.08, 0.16],
  lunge: [0.6, 0.7],
};
const BAND_MS: Record<LocoBand, readonly [number, number]> = {
  sprint: [83, 117],
  jog: [83, 117],
  walk: [150, 200],
  chop: [67, 100],
  lunge: [100, 117],
};

/** Contact / impact / reaction ledger (§C.6): only the walk-in contact moves (600 → 1100). */
const LEDGER: Record<GoalAnimationId, readonly [c: number, f: number, i: number, r: number, d: number]> = {
  tap_in_back_post: [500, 500, 700, 880, 1800],
  tap_in_rebound_poach: [833, 833, 1033, 1213, 1800],
  tap_in_goal_line_walk_in: [1100, 1100, 1300, 1480, 1900],
  inside_box_near_post_drive: [450, 450, 650, 830, 2000],
  inside_box_penalty_finesse: [500, 500, 800, 980, 2000],
  inside_box_acrobatic_header_chip: [600, 650, 850, 1030, 2100],
  outside_box_top_bins_curler: [550, 600, 1150, 1330, 2300],
  outside_box_dipping_knuckleball: [550, 600, 1200, 1380, 2300],
  outside_box_edge_half_volley: [800, 850, 1300, 1480, 2400],
  screamer_30_yard_thunderbastard: [700, 750, 1000, 1650, 2700],
  screamer_bicycle_scorpion_kick: [800, 933, 1133, 1650, 2800],
  screamer_banana_trivela_rocket: [650, 700, 1250, 1800, 2700],
  half_field_center_circle_lob: [500, 567, 2067, 2900, 3400],
  half_field_halfway_meteor_strike: [600, 667, 1867, 2700, 3500],
  half_field_no_look_rabona_wonder: [700, 767, 2267, 3000, 3500],
  miss_fingertip_save: [400, 400, 700, 1000, 1700],
  miss_hit_the_woodwork: [400, 400, 620, 920, 1700],
  miss_skied_over_the_bar: [400, 400, 1000, 1000, 1700],
};

describe("PB04 animation revision (docs/pb04-animation-revision-spec.md §F)", () => {
  it("beat tables are contiguous, distance-exact (1 %) and end on the authored contact frame", () => {
    for (const { id, durationMs } of GOAL_ANIMATION_LIST) {
      const clip = OPTION_A_CLIP_BEATS[id];
      const tl = getBackViewTimeline(id);
      expect(clip.beats[0]!.startMs, id).toBe(0);
      for (let k = 1; k < clip.beats.length; k += 1) {
        expect(clip.beats[k]!.startMs, `${id} gap at ${k}`).toBe(clip.beats[k - 1]!.endMs);
      }
      const last = clip.beats.at(-1)!.endMs;
      expect(last, id).toBe(clip.coversReaction ? durationMs : LEDGER[id][3]);
      const path = getApproachPathLengthM(clip.approach);
      const total = getTotalBeatMoveM(clip);
      if (path > 0) expect(Math.abs(total - path) / path, `${id} 1 % rule`).toBeLessThanOrEqual(0.01);
      else expect(total, id).toBe(0);
      expect(clip.approach.at(-1), id).toEqual({ dxM: 0, dzM: 0 });
      const contact = clip.beats.find((b) => b.isContactWindow)!;
      expect(contact.frame, id).toBe(clip.contactFrame);
      expect(contact.startMs <= tl.contactTimeMs && contact.endMs >= tl.flightStartMs, id).toBe(true);
    }
  });

  it("F1: run-ups are unique; tail tuples repeat in ≤ 2 clips; windup_34 in ≤ 2 clips", () => {
    const sequences = new Map<string, GoalAnimationId>();
    const tuples = new Map<string, number>();
    let windupClips = 0;
    for (const { id } of GOAL_ANIMATION_LIST) {
      const clip = OPTION_A_CLIP_BEATS[id];
      const c = getBackViewTimeline(id).contactTimeMs;
      const pre: string[] = [];
      for (const b of clip.beats) {
        if (b.startMs >= c || b.isContactWindow) continue;
        if (pre.at(-1) !== b.frame) pre.push(b.frame);
      }
      const key = pre.join(">");
      expect(sequences.has(key), `${id} repeats ${sequences.get(key)}`).toBe(false);
      sequences.set(key, id);
      const distinct = [...new Set(pre)];
      const tuple = [...distinct.slice(-2), clip.contactFrame].join(">");
      tuples.set(tuple, (tuples.get(tuple) ?? 0) + 1);
      if (pre.includes("windup_34")) windupClips += 1;
    }
    for (const [tuple, count] of tuples) expect(count, tuple).toBeLessThanOrEqual(2);
    expect(windupClips).toBeLessThanOrEqual(2);
  });

  it("F2: every LOCO/AIR window moves its moveM (±10 %) and LOCO frames stay in their class band", () => {
    for (const rig of RIGS) {
      for (const { id } of GOAL_ANIMATION_LIST) {
        for (const beat of OPTION_A_CLIP_BEATS[id].beats) {
          if (beat.cls === "HOLD" || beat.moveM === 0) continue;
          const a = sampleBackViewAnimation(id, beat.startMs, false, rig).striker.position;
          const b = sampleBackViewAnimation(id, beat.endMs, false, rig).striker.position;
          const moved = groundDistM(a, b);
          expect(Math.abs(moved - beat.moveM), `${rig} ${id} ${beat.frame}@${beat.startMs}`).toBeLessThanOrEqual(
            beat.moveM * 0.1
          );
          if (beat.cls === "LOCO") {
            const [lo, hi] = BAND_M[locoBand(beat.frame)];
            expect(beat.moveM, `${id} ${beat.frame} band`).toBeGreaterThanOrEqual(lo);
            expect(beat.moveM, `${id} ${beat.frame} band`).toBeLessThanOrEqual(hi);
            expect(moved, `${id} ${beat.frame} treadmill`).toBeGreaterThanOrEqual(0.05);
          }
        }
      }
    }
  });

  it("F3: no foot glide — every HOLD frame window moves the striker ≤ 0.02 m (≤ 1 px)", () => {
    for (const rig of RIGS) {
      for (const reducedMotion of [false, true]) {
        for (const { id } of GOAL_ANIMATION_LIST) {
          const schedule = buildOptionAAnimationSchedule(id, { rigKind: rig, reducedMotion });
          for (const win of schedule.windows) {
            if (win.content.kind !== "frame") continue;
            if (getOptionAStrikerFrameClass(win.content.frameId) !== "HOLD") continue;
            const start = sampleBackViewAnimation(id, win.startMs, reducedMotion, rig).striker;
            for (let ms = win.startMs; ms < win.endMs; ms += TICK_MS) {
              const s = sampleBackViewAnimation(id, ms, reducedMotion, rig).striker;
              const d = groundDistM(start.position, s.position);
              expect(d, `${rig} rm=${reducedMotion} ${id} ${win.content.frameId}@${Math.round(ms)}`).toBeLessThanOrEqual(0.02);
              const lateralPx = Math.abs(s.position.xM - start.position.xM) * STRIKER_PX_PER_M;
              expect(lateralPx, `${id} ${win.content.frameId} px`).toBeLessThanOrEqual(1);
            }
          }
        }
      }
    }
  });

  it("F4: LOCO tempo ranges and 1/60 s multiples; pre-contact HOLDs ≤ 200 ms (listed ≤ 350 ms)", () => {
    const longHolds = new Set<OptionAStrikerFrameId>([
      "poach_ready",
      "charge_crouch",
      "bicycle_shift",
      "bicycle_load",
      "look_up",
    ]);
    for (const { id } of GOAL_ANIMATION_LIST) {
      const c = getBackViewTimeline(id).contactTimeMs;
      for (const beat of OPTION_A_CLIP_BEATS[id].beats) {
        const dur = beat.endMs - beat.startMs;
        if (beat.cls === "LOCO") {
          const [lo, hi] = beat.frame === "hurry_lean_back" ? [167, 167] : BAND_MS[locoBand(beat.frame)];
          expect(dur, `${id} ${beat.frame}`).toBeGreaterThanOrEqual(lo - 1);
          expect(dur, `${id} ${beat.frame}`).toBeLessThanOrEqual(hi + 1);
          const ticksF = dur / TICK_MS;
          expect(Math.abs(ticksF - Math.round(ticksF)) * TICK_MS, `${id} ${beat.frame} tick`).toBeLessThanOrEqual(1);
        }
        if (beat.cls === "HOLD" && beat.startMs < c && !beat.isContactWindow) {
          expect(dur, `${id} ${beat.frame} hold`).toBeLessThanOrEqual(longHolds.has(beat.frame) ? 350 : 200);
        }
      }
    }
  });

  it("F5: timing ledger (c, f, i, r, duration) and the contact frame at contactTimeMs", () => {
    for (const rig of RIGS) {
      for (const { id } of GOAL_ANIMATION_LIST) {
        const tl = getBackViewTimeline(id, rig);
        const schedule = buildOptionAAnimationSchedule(id, { rigKind: rig });
        const [c, f, i, r, d] = LEDGER[id];
        expect([tl.contactTimeMs, tl.flightStartMs, tl.impactAtMs, schedule.reactionAtMs, tl.durationMs], id).toEqual([
          c,
          f,
          i,
          r,
          d,
        ]);
        const atContact = selectOptionAFrame(id, c, { rigKind: rig });
        expect(atContact.rawFrameId, id).toBe(OPTION_A_CLIP_BEATS[id].contactFrame);
        expect(atContact.isContactWindow, id).toBe(true);
      }
    }
  });

  it("C.5: pre-contact ball size follows its projected scale (16 px only at the boot)", () => {
    for (const { id } of GOAL_ANIMATION_LIST) {
      const s = sampleBackViewAnimation(id, 0);
      const order = [16, 12, 9, 7, 5];
      const want = order.indexOf(selectBallSizePx(s.ball.projected.scale));
      expect(Math.abs(order.indexOf(s.ball.sizePx) - want), id).toBeLessThanOrEqual(1);
    }
    // Thunderbastard starts 4.35 m behind the ball: no longer drawn at the 16 px boot size.
    expect(sampleBackViewAnimation("screamer_30_yard_thunderbastard", 0).ball.sizePx).toBeLessThan(16);
  });

  it("revised contact frames put the ball on the baked boot column at contact (x ±3 px; y within one ball, both rigs)", () => {
    for (const rig of RIGS) {
      const body = rig === "bear" ? manifest.bear : manifest.striker;
      for (const [id, dx] of Object.entries(OPTION_A_CONTACT_BOOT_DX[rig]) as [GoalAnimationId, number][]) {
        const frame = body.frames[OPTION_A_CLIP_BEATS[id].contactFrame];
        expect(frame.contact, `${rig} ${id} contact probe`).not.toBeNull();
        expect(dx, `${rig} ${id} pinned boot dx`).toBe(frame.contact!.cx - body.ax);
        const tl = getBackViewTimeline(id, rig);
        const s = sampleBackViewAnimation(id, tl.contactTimeMs, false, rig);
        expect(
          Math.abs(s.ball.projected.screenX - (s.striker.projected.screenX + dx)),
          `${rig} ${id}`
        ).toBeLessThanOrEqual(3);
        // Vertical: only x is aligned. The ball sits 0.5 m (0.45 m walk-in) ahead of the striker,
        // so its centre is drawn above a boot that is planted near the turf. Known gap, pinned so it
        // cannot grow: within one 16 px ball diameter above the baked boot point.
        const bootY = s.striker.projected.screenY + frame.contact!.cy - body.ay;
        const dy = s.ball.projected.screenY - bootY;
        expect(dy, `${rig} ${id} ball-above-boot`).toBeLessThanOrEqual(1);
        expect(dy, `${rig} ${id} ball-above-boot`).toBeGreaterThanOrEqual(-16);
      }
    }
  });

  describe("F6: keeper", () => {
    const goalClips = GOAL_ANIMATION_LIST.filter(({ isGoal }) => isGoal);

    it("F6a: no forbidden orientation-class transition in any bucket (incl. 14/20 after the dolly cut)", () => {
      for (const reducedMotion of [false, true]) {
        for (const { id, durationMs } of GOAL_ANIMATION_LIST) {
          for (const bucket of KEEPER_SIZE_BUCKETS) {
            let prev: OptionAKeeperFrameClass | null = null;
            let prevId = "";
            for (const ms of ticks(durationMs)) {
              const k = sampleBackViewAnimation(id, ms, reducedMotion).keeper;
              const frame = resolveKeeperFrameForBucket(k.frameId, bucket);
              if (bucket === 20 || bucket === 14) {
                expect(OPTION_A_KEEPER_SMALL_BUCKET_FRAME_IDS, `${id} ${frame}`).toContain(frame);
              }
              const cls = getOptionAKeeperFrameClass(frame);
              if (prev !== null) {
                expect(
                  isForbiddenKeeperClassTransition(prev, cls),
                  `${id} b${bucket} rm=${reducedMotion} @${Math.round(ms)} ${prevId}(${prev}) -> ${frame}(${cls})`
                ).toBe(false);
              }
              prev = cls;
              prevId = frame;
            }
          }
        }
      }
    });

    it("F6b: no grounded horizontal frame, ≤ 4 px/tick grounded slide, ballistic x during air", () => {
      for (const { id, durationMs } of GOAL_ANIMATION_LIST) {
        const tl = getBackViewTimeline(id);
        let prev: ReturnType<typeof sampleBackViewAnimation> | null = null;
        for (const ms of ticks(durationMs)) {
          const s = sampleBackViewAnimation(id, ms);
          const k = s.keeper;
          if (k.cls === "HORIZONTAL") {
            expect(k.position.yM, `${id} @${Math.round(ms)} ${k.frameId}`).toBeGreaterThanOrEqual(0.02);
          }
          const cut = prev !== null && Math.abs(prev.camera.camZ - s.camera.camZ) > 1;
          if (prev && !cut && k.position.yM === 0 && prev.keeper.position.yM === 0 && k.projected.visible) {
            expect(
              Math.abs(k.projected.screenX - prev.keeper.projected.screenX),
              `${id} @${Math.round(ms)} grounded skate (${k.frameId})`
            ).toBeLessThanOrEqual(4);
          }
          // Ballistic: goal dives use PB05b §A.5 explosive launch 1 - (1 - u)^2.2; miss dives stay linear.
          const action = tl.keeper.action;
          if (k.airProgress > 0 && "to" in action && action.kind !== "jump") {
            const startX = sampleBackViewAnimation(id, 0).keeper.position.xM;
            const trackEndX = tl.keeper.track ? tl.keeper.track.to.xM : startX;
            const fromX = tl.keeper.track ? trackEndX : tl.keeper.start.xM;
            const isGoalDive =
              tl.outcome !== "miss" &&
              (action.kind === "dive_low" || action.kind === "dive_high");
            const airCurve = isGoalDive
              ? 1 - (1 - k.airProgress) ** 2.2
              : k.airProgress;
            const expected = fromX + (action.to.xM - fromX) * (0.12 + 0.88 * airCurve);
            expect(Math.abs(k.position.xM - expected), `${id} @${Math.round(ms)} air x`).toBeLessThanOrEqual(0.05);
          }
          prev = s;
        }
      }
    });

    it("F6c: airborne at impact in every goal clip with a dive or jump (except walk-in and rebound)", () => {
      for (const { id, impactAtMs } of goalClips) {
        if (id === "tap_in_goal_line_walk_in" || id === "tap_in_rebound_poach") continue;
        const k = sampleBackViewAnimation(id, impactAtMs).keeper;
        expect(k.position.yM, `${id} yM at impact (${k.frameId})`).toBeGreaterThan(0.05);
      }
    });

    it("F6d: set (never ready) during [c - 120, c]; push before c only in finesse (walk-in/rebound react to other touches)", () => {
      for (const { id } of GOAL_ANIMATION_LIST) {
        const tl = getBackViewTimeline(id);
        for (let ms = tl.contactTimeMs - 120; ms <= tl.contactTimeMs; ms += 1) {
          const k = sampleBackViewAnimation(id, ms).keeper;
          expect(k.frameId.startsWith("ready_"), `${id} @${ms} ${k.frameId}`).toBe(false);
        }
        const dive = getKeeperDiveTiming(tl);
        if (dive.isDiving && dive.diveStartMs < tl.contactTimeMs) {
          expect(
            ["inside_box_penalty_finesse", "tap_in_goal_line_walk_in", "tap_in_rebound_poach"],
            id
          ).toContain(id);
        }
      }
    });

    it("F6e: after a goal landing the keeper stays down (LYING/LOW), or beaten only after a jump", () => {
      for (const { id, durationMs } of goalClips) {
        const tl = getBackViewTimeline(id);
        const dive = getKeeperDiveTiming(tl);
        if (!dive.isDiving) continue;
        let landed = false;
        for (const ms of ticks(durationMs)) {
          const k = sampleBackViewAnimation(id, ms).keeper;
          if (!landed && ms > dive.airStartMs && k.position.yM === 0 && k.airProgress === 0) landed = true;
          if (!landed) continue;
          if (dive.actionKind === "jump") {
            expect(k.frameId, `${id} @${Math.round(ms)}`).toBe("beaten");
          } else {
            expect(["LYING", "LOW"], `${id} @${Math.round(ms)} ${k.frameId}`).toContain(k.cls);
          }
        }
      }
    });

    it("F6f: walk-in bboxes are disjoint whenever the keeper is not behind the striker (layer order), both rigs", () => {
      // The keeper layer draws under the striker. Over [450, 1900) the boxes may only touch while
      // the striker is still nearer the camera; once the striker walks past the keeper's depth
      // (z 1.2, ~810 ms) they must be disjoint, and they never touch again.
      const id = "tap_in_goal_line_walk_in";
      for (const rig of RIGS) {
        const body = rig === "bear" ? manifest.bear : manifest.striker;
        let passedKeeperDepth = false;
        for (let ms = 450; ms < 1900; ms += TICK_MS) {
          const s = sampleBackViewAnimation(id, ms, false, rig);
          if (s.striker.position.zM <= s.keeper.position.zM + 0.1) passedKeeperDepth = true;
          if (!passedKeeperDepth) continue;
          const sel = selectOptionAFrame(id, ms, { rigKind: rig });
          const fb = body.frames[sel.frameId].bbox;
          const sx = s.striker.projected.screenX;
          const sy = s.striker.projected.screenY - sel.liftPx;
          const sBox = [sx + fb[0] - body.ax, sy + fb[1] - body.ay, sx + fb[2] - body.ax, sy + fb[3] - body.ay];
          const bucket = manifest.keeper.buckets[String(s.keeper.sizeBucket)]!;
          const kFrame = resolveKeeperFrameForBucket(s.keeper.frameId, s.keeper.sizeBucket);
          const kb = bucket.bboxes![kFrame]!;
          const kx = s.keeper.projected.screenX;
          const ky = s.keeper.projected.screenY + s.keeper.bobY;
          const kBox = [kx + kb[0] - bucket.ax, ky + kb[1] - bucket.ay, kx + kb[2] - bucket.ax, ky + kb[3] - bucket.ay];
          const overlap = sBox[0]! <= kBox[2]! && kBox[0]! <= sBox[2]! && sBox[1]! <= kBox[3]! && kBox[1]! <= sBox[3]!;
          expect(overlap, `${rig} @${Math.round(ms)} ${sel.frameId} vs ${kFrame}`).toBe(false);
        }
        expect(passedKeeperDepth, `${rig} striker walks past the keeper`).toBe(true);
      }
    });

    it("walk-in beats: feint at 350, smother lands, keeper ends kneeling; no celebrate_jump or lateral run", () => {
      const id = "tap_in_goal_line_walk_in";
      expect(selectOptionAFrame(id, 400).rawFrameId).toBe("chop_1");
      expect(sampleBackViewAnimation(id, 500).keeper.frameId).toBe("smother_l");
      expect(sampleBackViewAnimation(id, 1500).keeper.frameId).toBe("kneel_beaten");
      for (const ms of ticks(1900)) {
        expect(selectOptionAFrame(id, ms).rawFrameId).not.toBe("celebrate_jump");
        expect(sampleBackViewAnimation(id, ms).striker.isLateralRunning).toBe(false);
      }
      expect(selectOptionAFrame(id, 1200).rawFrameId).toBe("celebrate_point");
      // The ball rests under the sole from 1017 until the toe-tap at 1100.
      const rest = sampleBackViewAnimation(id, 1017).ball.position;
      expect(sampleBackViewAnimation(id, 1090).ball.position).toEqual(rest);
    });

    it("set reads lower than ready_0 at bucket 96 (≥ 8 px head drop)", () => {
      const b = manifest.keeper.buckets["96"]!;
      expect(b.bboxes!.set![1] - b.bboxes!.ready_0![1]).toBeGreaterThanOrEqual(8);
    });
  });

  it("TAIL only on genuinely curling shots (decision Q5)", () => {
    const withTail = GOAL_ANIMATION_LIST.filter(
      ({ id }) => buildOptionAAnimationSchedule(id).overlays.tail !== null
    ).map(({ id }) => id);
    expect(withTail.sort()).toEqual(
      [
        "half_field_no_look_rabona_wonder",
        "inside_box_penalty_finesse",
        "miss_hit_the_woodwork",
        "outside_box_top_bins_curler",
        "screamer_banana_trivela_rocket",
      ].sort()
    );
  });

  it("silent touches are scheduled before contact (walk-in 150/550, woodwork sole drag)", () => {
    expect(getBackViewTimeline("tap_in_goal_line_walk_in").touchesMs).toEqual([150, 550]);
    expect(getBackViewTimeline("miss_hit_the_woodwork").touchesMs).toEqual([50]);
    for (const { id } of GOAL_ANIMATION_LIST) {
      const tl = getBackViewTimeline(id);
      for (const t of tl.touchesMs) expect(t).toBeLessThan(tl.contactTimeMs);
    }
  });

  it("F7: sheet budgets and frame counts (75 striker/bear, 32 keeper, 24 small-bucket)", () => {
    const striker = decodeShippedRgbaPng(join(OPTION_A_DIR, "striker-option-a-sheet.png"));
    const bear = decodeShippedRgbaPng(join(OPTION_A_DIR, "bear-option-a-sheet.png"));
    const keeper = decodeShippedRgbaPng(join(OPTION_A_DIR, "keeper-option-a-sheet.png"));
    for (const sheet of [striker, bear]) {
      expect(sheet.width).toBeLessThanOrEqual(1408);
      expect(sheet.height).toBeLessThanOrEqual(1760);
    }
    // Spec cap 1152 x 1260; the 20 px bucket grew 4 px per row to keep the 2 px clip guard.
    expect(keeper.width).toBeLessThanOrEqual(1152);
    expect(keeper.height).toBeLessThanOrEqual(1272);
    for (const sheet of [striker, bear, keeper]) {
      expect(Math.max(sheet.width, sheet.height)).toBeLessThanOrEqual(2048);
    }
    expect(OPTION_A_STRIKER_FRAME_IDS).toHaveLength(75);
    expect(Object.keys(manifest.striker.frames)).toHaveLength(75);
    expect(Object.keys(manifest.bear.frames)).toHaveLength(75);
    expect(OPTION_A_KEEPER_FRAME_IDS).toHaveLength(32);
    for (const bucket of ["96", "68", "44", "30"]) {
      expect(manifest.keeper.buckets[bucket]!.frames).toHaveLength(32);
    }
    for (const bucket of ["20", "14"]) {
      expect(manifest.keeper.buckets[bucket]!.frames).toHaveLength(24);
    }
    for (const id of OPTION_A_STRIKER_FRAME_IDS) {
      expect(manifest.striker.frames[id].cls, id).toBe(getOptionAStrikerFrameClass(id));
    }
  });
});

describe("Task 2: the back number rides the torso", () => {
  /** Independent landmark: topmost row starting 3 consecutive jersey pixels, median of nx-1..nx+1. */
  function jerseyTop(
    sheet: ReturnType<typeof decodeShippedRgbaPng>,
    rect: readonly [number, number, number, number],
    nx: number
  ): number | null {
    const [rx, ry, , rh] = rect;
    const isJersey = (x: number, y: number) => {
      const i = ((ry + y) * sheet.width + (rx + x)) * 4;
      return (
        (sheet.data[i + 3] ?? 0) >= 128 &&
        OPTION_A_JERSEY_CORAL_PACKED_INDEX.has(packRgbKey(sheet.data[i]!, sheet.data[i + 1]!, sheet.data[i + 2]!))
      );
    };
    const tops: number[] = [];
    for (let x = nx - 1; x <= nx + 1; x += 1) {
      for (let y = 0; y < rh - 2; y += 1) {
        if (isJersey(x, y) && isJersey(x, y + 1) && isJersey(x, y + 2)) {
          tops.push(y);
          break;
        }
      }
    }
    if (tops.length === 0) return null;
    tops.sort((a, b) => a - b);
    return tops[Math.floor(tops.length / 2)]!;
  }

  for (const body of ["striker", "bear"] as const) {
    it(`${body}: number-to-torso offset is constant across idle, run, sprint, walk and chop cycles`, () => {
      const sheet = decodeShippedRgbaPng(join(OPTION_A_DIR, `${body}-option-a-sheet.png`));
      const meta = body === "bear" ? manifest.bear : manifest.striker;
      const offsets = new Map<string, number>();
      for (const id of OPTION_A_UPRIGHT_NUMBER_FRAMES) {
        const f = meta.frames[id];
        expect(f.showNumber, `${body} ${id} showNumber`).toBe(true);
        const top = jerseyTop(sheet, f.rect, f.nx);
        expect(top, `${body} ${id} jersey top`).not.toBeNull();
        offsets.set(id, f.ny - top!);
      }
      const values = [...new Set(offsets.values())];
      expect(values, `${body} offsets ${JSON.stringify(Object.fromEntries(offsets))}`).toHaveLength(1);

      // idle_0 -> idle_1: the number drops exactly as far as the torso does.
      const torsoDrop =
        jerseyTop(sheet, meta.frames.idle_1.rect, meta.frames.idle_1.nx)! -
        jerseyTop(sheet, meta.frames.idle_0.rect, meta.frames.idle_0.nx)!;
      expect(meta.frames.idle_1.ny - meta.frames.idle_0.ny).toBe(torsoDrop);

      // Every other frame showing a number rides the same landmark measured on the shirt BACK
      // (the baked decal mask, §H) with the same offset, within 1 px. The landmark used to be read
      // from any jersey hex, which counts a raised sleeve as the "top" of the shirt; the decal mask
      // excludes sleeves/arms, so the assertion keeps its ±1 px strength on the right surface.
      for (const id of OPTION_A_STRIKER_FRAME_IDS) {
        const f = meta.frames[id];
        if (!f.showNumber || offsets.has(id)) continue;
        const top = decalMaskTop(f, manifest.cell);
        expect(top, `${body} ${id} decal top`).not.toBeNull();
        expect(Math.abs(f.ny - top! - values[0]!), `${body} ${id} offset`).toBeLessThanOrEqual(1);
      }
    });
  }
});

/** Topmost decal-mask row with 3 consecutive set bits, median over columns nx-1..nx+1. */
function decalMaskTop(f: OptionAFrameMeta, cell: number): number | null {
  const on = buildOptionANumberMaskClip(f, cell, false);
  const tops: number[] = [];
  for (let x = f.nx - 1; x <= f.nx + 1; x += 1) {
    for (let y = f.numberMask.y; y < f.numberMask.y + f.numberMask.h - 2; y += 1) {
      if (on(x, y) && on(x, y + 1) && on(x, y + 2)) {
        tops.push(y);
        break;
      }
    }
  }
  if (tops.length === 0) return null;
  tops.sort((a, b) => a - b);
  return tops[Math.floor(tops.length / 2)]!;
}

describe("§H: the back number is a jersey decal, not a per-frame sticker", () => {
  // Documented two-tier rule (docs/pb04-animation-revision-spec.md §H, scripts/option-a-baker/baker.ts).
  const SHOW_BACK_DOT = 0.15;
  const SHOW_BACK_DOT_DEAD_BAND = [0.05, 0.19] as const;
  const FULL_BACK_DOT = 0.37;
  const FULL_BACK_DOT_DEAD_BAND = [0.355, 0.385] as const;
  const MAX_ROLL_DEG = 90;
  const ROLL_DEAD_BAND = [75, 100] as const;
  const MIN_COVERAGE = 0.35;
  const COVERAGE_DEAD_BAND = [0.15, 0.45] as const;
  /**
   * On full-tier frames (backDot >= 0.37), each digit keeps at least 75 % of its glyph ink
   * (measured >= 0.79 on #10 and #19). On the documented partial side-on tier (0.15 <= backDot < 0.37:
   * wrap_follow, lean_back_strike, volley_follow), digits may be partly clipped by the shirt-back
   * mask while still showing visible ink for each digit (measured >= 0.60 unmirrored).
   */
  const MIN_DIGIT_SHARE = 0.75;
  const BODIES = ["striker", "bear"] as const;
  const inBand = (v: number, band: readonly [number, number]) => v > band[0] && v < band[1];
  const bodyMeta = (body: (typeof BODIES)[number]) => (body === "bear" ? manifest.bear : manifest.striker);

  /** Share of the two-digit rect (glyphs + outline) that lands on shirt back. */
  function coverage(f: OptionAFrameMeta): number {
    const on = buildOptionANumberMaskClip(f, manifest.cell, false);
    const rectW = f.numberNarrow ? 15 : 17;
    const x0 = Math.round(f.nx - (rectW - 2) / 2) - 1;
    let n = 0;
    for (let dy = -1; dy <= 9; dy += 1) {
      for (let dx = 0; dx < rectW; dx += 1) if (on(x0 + dx, f.ny + dy)) n += 1;
    }
    return n / (rectW * 11);
  }
  function rule(id: OptionAStrikerFrameId) {
    const s = manifest.striker.frames[id];
    const b = manifest.bear.frames[id];
    return {
      dot: Math.min(s.backDot, b.backDot),
      roll: Math.max(Math.abs(s.torsoRollDeg), Math.abs(b.torsoRollDeg)),
      cov: Math.min(coverage(s), coverage(b)),
    };
  }
  function isPartialTier(id: OptionAStrikerFrameId): boolean {
    const { dot, roll, cov } = rule(id);
    return dot >= SHOW_BACK_DOT && dot < FULL_BACK_DOT && roll <= MAX_ROLL_DEG && cov >= MIN_COVERAGE;
  }

  it("striker and bear agree on every frame, visibility follows the two-tier rule, dead bands are empty", () => {
    for (const id of OPTION_A_STRIKER_FRAME_IDS) {
      const s = manifest.striker.frames[id];
      const b = manifest.bear.frames[id];
      expect(b.showNumber, `${id}: bear agrees with striker`).toBe(s.showNumber);
      const { dot, roll, cov } = rule(id);
      expect(s.showNumber, id).toBe(dot >= SHOW_BACK_DOT && roll <= MAX_ROLL_DEG && cov >= MIN_COVERAGE);
      expect(inBand(dot, SHOW_BACK_DOT_DEAD_BAND), `${id} backDot ${dot} in show dead band`).toBe(false);
      expect(inBand(dot, FULL_BACK_DOT_DEAD_BAND), `${id} backDot ${dot} in full-tier dead band`).toBe(false);
      if (dot >= SHOW_BACK_DOT) {
        expect(inBand(roll, ROLL_DEAD_BAND), `${id} roll ${roll} in dead band`).toBe(false);
        if (roll <= MAX_ROLL_DEG) expect(inBand(cov, COVERAGE_DEAD_BAND), `${id} coverage ${cov}`).toBe(false);
      }
    }
  });

  it("every upright back-facing/side-on frame shows the number (incl. partial tier); only front-facing/inverted frames hide it (11/75)", () => {
    const hidden: OptionAStrikerFrameId[] = [];
    const partial: OptionAStrikerFrameId[] = [];
    for (const id of OPTION_A_STRIKER_FRAME_IDS) {
      const { dot, roll, cov } = rule(id);
      if (dot >= SHOW_BACK_DOT && roll <= MAX_ROLL_DEG) {
        // Legibility never hides an upright back-facing or partial side-on frame: occlusion is clipped by numberMask.
        expect(cov, `${id} decal coverage`).toBeGreaterThanOrEqual(MIN_COVERAGE);
        for (const body of BODIES) expect(bodyMeta(body).frames[id].showNumber, `${body} ${id}`).toBe(true);
        if (dot < FULL_BACK_DOT) partial.push(id);
      } else {
        hidden.push(id);
        for (const body of BODIES) expect(bodyMeta(body).frames[id].showNumber, `${body} ${id} hidden`).toBe(false);
      }
    }
    expect([...partial].sort()).toEqual(["lean_back_strike", "volley_follow", "wrap_follow"]);
    expect(new Set(hidden)).toEqual(FRONT_FACING_OPTION_A_FRAMES);
    expect(hidden).toHaveLength(11);
  });

  it("no clip ever pops the number (zero visible → hidden → visible transitions across all 18 clips, both rigs, normal + RM)", () => {
    for (const { id, durationMs } of GOAL_ANIMATION_LIST) {
      for (const rigKind of RIGS) {
        for (const reducedMotion of [false, true]) {
          const meta = bodyMeta(rigKind === "bear" ? "bear" : "striker");
          const seq: OptionAStrikerFrameId[] = [];
          for (const t of ticks(durationMs)) {
            const frame = selectOptionAFrame(id, t, { rigKind, reducedMotion }).frameId;
            if (seq.at(-1) !== frame) seq.push(frame);
          }
          let lastVisible = -1;
          for (let k = 0; k < seq.length; k += 1) {
            if (!meta.frames[seq[k]!].showNumber) continue;
            if (lastVisible >= 0 && lastVisible < k - 1) {
              const gap = seq.slice(lastVisible + 1, k);
              expect(
                gap,
                `${id} ${rigKind} rm=${reducedMotion}: ${seq[lastVisible]} → ${gap.join(",")} → ${seq[k]} pops`
              ).toEqual([]);
            }
            lastVisible = k;
          }
        }
      }
    }
  });

  function kitRig(overrides: Partial<ModularSpriteRigSpec>): ModularSpriteRigSpec {
    return {
      rigVersion: "v2",
      frameWidth: 96,
      frameHeight: 128,
      bodyLayer: "body_animal_stout",
      headMascotLayer: "bear_grizzly",
      jerseyLayer: "jersey_classic_v1",
      jerseyPrimaryHex: "#1E88E5",
      jerseySecondaryHex: "#F5F7FA",
      jerseyNumber: 10,
      fxLayer: null,
      ...overrides,
    };
  }
  const RIG_VARIANTS = [
    kitRig({}),
    kitRig({ jerseyNumber: 7, jerseyPrimaryHex: "#DA291C", jerseySecondaryHex: "#111111" }),
    kitRig({ jerseyNumber: 19, jerseyLayer: "jersey_stripes_sky_white", jerseyPrimaryHex: "#6CC5F0", jerseySecondaryHex: "#F9F9F6" }),
  ];
  const glyphInk = (digits: string, narrow: boolean) =>
    [...digits].reduce(
      (n, d) => n + (narrow ? PIXEL_FONT_6X9_CONDENSED : PIXEL_FONT_7X9)[d]!.join("").split("#").length - 1,
      0
    );

  for (const body of BODIES) {
    it(`${body}: number pixels only ever land on shirt-back jersey pixels (10 / 7 / 19, mirrored too) and stay legible`, () => {
      const raw = decodeShippedRgbaPng(join(OPTION_A_DIR, `${body}-option-a-sheet.png`));
      const sheet = new PixelBuffer(raw.width, raw.height, raw.data);
      const meta = bodyMeta(body);
      const cell = manifest.cell;
      const isRawJersey = (f: OptionAFrameMeta, x: number, y: number) => {
        const i = ((f.rect[1] + y) * raw.width + (f.rect[0] + x)) * 4;
        return (
          (raw.data[i + 3] ?? 0) >= 128 &&
          OPTION_A_JERSEY_CORAL_PACKED_INDEX.has(packRgbKey(raw.data[i]!, raw.data[i + 1]!, raw.data[i + 2]!))
        );
      };
      for (const id of OPTION_A_STRIKER_FRAME_IDS) {
        const f = meta.frames[id];
        // The baked mask itself is a subset of the raw sheet's jersey pixels.
        const on = buildOptionANumberMaskClip(f, cell, false);
        for (let y = f.numberMask.y; y < f.numberMask.y + f.numberMask.h; y += 1) {
          for (let x = f.numberMask.x; x < f.numberMask.x + f.numberMask.w; x += 1) {
            if (on(x, y)) expect(isRawJersey(f, x, y), `${body} ${id} mask bit (${x},${y})`).toBe(true);
          }
        }
        if (!f.showNumber) continue;
        for (const rig of RIG_VARIANTS) {
          for (const mirrored of [false, true]) {
            const withNum = recolorOptionAFrameBuffer(sheet, f, cell, rig, { mirrored });
            const without = recolorOptionAFrameBuffer(sheet, f, cell, rig, { mirrored, includeBackNumber: false });
            const ink = hexToPacked(resolveBackNumberColors(rig).inkHex);
            let inkCount = 0;
            for (let y = 0; y < cell; y += 1) {
              for (let x = 0; x < cell; x += 1) {
                const i = (y * cell + x) * 4;
                if (
                  withNum.data[i] === without.data[i] &&
                  withNum.data[i + 1] === without.data[i + 1] &&
                  withNum.data[i + 2] === without.data[i + 2] &&
                  withNum.data[i + 3] === without.data[i + 3]
                ) {
                  continue;
                }
                const sx = mirrored ? cell - 1 - x : x;
                expect(isRawJersey(f, sx, y), `${body} ${id} #${rig.jerseyNumber} m=${mirrored} (${x},${y})`).toBe(true);
                if (packRgbKey(withNum.data[i]!, withNum.data[i + 1]!, withNum.data[i + 2]!) === ink) inkCount += 1;
              }
            }
            const digits = String(rig.jerseyNumber);
            const expected = glyphInk(digits, f.numberNarrow);
            // Upright bob frames keep every glyph pixel; held/rolled poses may be partly occluded.
            const minShare = OPTION_A_UPRIGHT_NUMBER_FRAMES.includes(id) ? 1 : 0.35;
            expect(inkCount / expected, `${body} ${id} #${digits} m=${mirrored} legible ink`).toBeGreaterThanOrEqual(minShare);
          }
        }
      }
    });
  }

  for (const body of BODIES) {
    it(`${body}: every digit of a two-digit number stays ≥ 75 % legible on full-tier frames and keeps visible ink on the partial tier`, () => {
      const raw = decodeShippedRgbaPng(join(OPTION_A_DIR, `${body}-option-a-sheet.png`));
      const sheet = new PixelBuffer(raw.width, raw.height, raw.data);
      const meta = bodyMeta(body);
      const cell = manifest.cell;
      // Mirrored textures only ever play in mirrored clips (rabona): check exactly those frames mirrored.
      const mirroredFrames = new Set<OptionAStrikerFrameId>();
      for (const { id: clip, durationMs } of GOAL_ANIMATION_LIST) {
        for (const t of ticks(durationMs)) {
          const sel = selectOptionAFrame(clip, t, { rigKind: body === "bear" ? "bear" : "striker" });
          if (sel.mirror) mirroredFrames.add(sel.frameId);
        }
      }
      expect(mirroredFrames.size).toBeGreaterThan(0);
      const failures: string[] = [];
      for (const id of OPTION_A_STRIKER_FRAME_IDS) {
        const f = meta.frames[id];
        if (!f.showNumber) continue;
        const partial = isPartialTier(id);
        for (const number of [10, 19]) {
          const rig = kitRig({ jerseyNumber: number });
          const ink = hexToPacked(resolveBackNumberColors(rig).inkHex);
          for (const mirrored of mirroredFrames.has(id) ? [false, true] : [false]) {
            const buf = recolorOptionAFrameBuffer(sheet, f, cell, rig, { mirrored });
            const digits = String(number);
            const font = f.numberNarrow ? PIXEL_FONT_6X9_CONDENSED : PIXEL_FONT_7X9;
            const dw = f.numberNarrow ? 6 : 7;
            const totalW = digits.length * dw + (digits.length - 1);
            const cx = mirrored ? cell - 1 - f.nx : f.nx;
            const shear = mirrored ? -f.numberShear : f.numberShear;
            const startX = Math.round(cx - totalW / 2);
            [...digits].forEach((d, di) => {
              let total = 0;
              let seen = 0;
              font[d]!.forEach((row, gy) => {
                [...row].forEach((ch, gx) => {
                  if (ch !== "#") return;
                  total += 1;
                  const x = startX + di * (dw + 1) + gx + (gy < 4 ? shear : 0);
                  const i = ((f.ny + gy) * cell + x) * 4;
                  if (packRgbKey(buf.data[i]!, buf.data[i + 1]!, buf.data[i + 2]!) === ink) seen += 1;
                });
              });
              if (partial) {
                if (seen <= 0) {
                  failures.push(`${id} (partial) #${number} m=${mirrored} digit "${d}" has 0 visible ink`);
                }
              } else if (seen / total < MIN_DIGIT_SHARE) {
                failures.push(`${id} #${number} m=${mirrored} digit "${d}" ${(seen / total).toFixed(2)}`);
              }
            });
          }
        }
      }
      expect(failures, failures.join("\n")).toEqual([]);
    });
  }

  it("condensed 6×9 digits are 6 wide, 9 tall and all ten stay distinct", () => {
    const seen = new Set<string>();
    for (const d of "0123456789") {
      const g = PIXEL_FONT_6X9_CONDENSED[d]!;
      expect(g).toHaveLength(9);
      for (const row of g) expect(row).toHaveLength(6);
      seen.add(g.join("|"));
    }
    expect(seen.size).toBe(10);
  });
});

function hexToPacked(hex: string): number {
  const h = hex.replace("#", "");
  return packRgbKey(parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16));
}

describe("Bear silhouette sanity (clean grizzly in a jersey from behind)", () => {
  const hexSet = (hexes: readonly string[]) => new Set(hexes.map(hexToPacked));
  const FUR = hexSet(["#4A2A22", "#6E3F2A", "#94603A", "#D2B47E", "#B58A55"]);
  const NAVY = hexSet(["#0E0E1A", "#1B1E3E", "#293A5F", "#476886"]);
  const COLLAR = hexSet(["#8A8E9E", "#DEDBC4", "#F4F2E8", "#FFFFFF"]);
  const bear = decodeShippedRgbaPng(join(OPTION_A_DIR, "bear-option-a-sheet.png"));
  const human = decodeShippedRgbaPng(join(OPTION_A_DIR, "striker-option-a-sheet.png"));

  function reader(sheet: typeof bear, rect: readonly [number, number, number, number]) {
    const [rx, ry, w, h] = rect;
    const alpha = (x: number, y: number) =>
      x < 0 || y < 0 || x >= w || y >= h ? 0 : (sheet.data[((ry + y) * sheet.width + (rx + x)) * 4 + 3] ?? 0);
    const color = (x: number, y: number): number | null => {
      if (alpha(x, y) < 128) return null;
      const i = ((ry + y) * sheet.width + (rx + x)) * 4;
      return packRgbKey(sheet.data[i]!, sheet.data[i + 1]!, sheet.data[i + 2]!);
    };
    const is = (set: ReadonlySet<number>, x: number, y: number) => {
      const c = color(x, y);
      return c !== null && set.has(c);
    };
    return { w, h, alpha, is };
  }
  const near = (fn: (k: number) => boolean, n: number) => Array.from({ length: n }, (_, k) => k + 1).some(fn);

  it("no tail blob on the shorts and no fur wedged into the shirt on upright frames", () => {
    let tail = 0;
    let wedged = 0;
    for (const id of OPTION_A_UPRIGHT_NUMBER_FRAMES) {
      const r = reader(bear, manifest.bear.frames[id].rect);
      let frameTail = 0;
      for (let y = 0; y < r.h; y += 1) {
        for (let x = 0; x < r.w; x += 1) {
          if (!r.is(FUR, x, y)) continue;
          if (near((k) => r.is(NAVY, x - k, y), 6) && near((k) => r.is(NAVY, x + k, y), 6)) frameTail += 1;
          const jer = (xx: number) => {
            const i = ((manifest.bear.frames[id].rect[1] + y) * bear.width + (manifest.bear.frames[id].rect[0] + xx)) * 4;
            return (
              r.alpha(xx, y) >= 128 &&
              OPTION_A_JERSEY_CORAL_PACKED_INDEX.has(packRgbKey(bear.data[i]!, bear.data[i + 1]!, bear.data[i + 2]!))
            );
          };
          if (near((k) => jer(x - k), 4) && near((k) => jer(x + k), 4)) wedged += 1;
        }
      }
      // Only the 1–2 px of inner thigh between the shorts legs may read as fur-inside-navy.
      expect(frameTail, `${id} fur enclosed by shorts`).toBeLessThanOrEqual(2);
      tail += frameTail;
    }
    expect(tail, "total fur enclosed by shorts (old bear: 520)").toBeLessThanOrEqual(16);
    expect(wedged, "fur pixels wedged between jersey pixels (old bear: 87)").toBeLessThanOrEqual(30);
  });

  it("smooth outline: no more 1-px silhouette spikes than the human on upright frames", () => {
    const spikes = (sheet: typeof bear, body: "bear" | "striker") => {
      let n = 0;
      for (const id of OPTION_A_UPRIGHT_NUMBER_FRAMES) {
        const r = reader(sheet, (body === "bear" ? manifest.bear : manifest.striker).frames[id].rect);
        for (let y = 0; y < r.h; y += 1) {
          for (let x = 0; x < r.w; x += 1) {
            if (r.alpha(x, y) < 128) continue;
            const empty = [r.alpha(x + 1, y), r.alpha(x - 1, y), r.alpha(x, y + 1), r.alpha(x, y - 1)].filter((a) => a < 128).length;
            if (empty >= 3) n += 1;
          }
        }
      }
      return n;
    };
    // Old bear (shoulder/elbow/calf tufts, claws): 77 spikes vs human 67.
    expect(spikes(bear, "bear")).toBeLessThanOrEqual(spikes(human, "striker"));
  });

  it("readable head on a neck: the collar shows at the centre and the neck is narrower than the head", () => {
    for (const id of OPTION_A_UPRIGHT_NUMBER_FRAMES) {
      const f = manifest.bear.frames[id];
      const r = reader(bear, f.rect);
      const jerseyAt = (x: number, y: number) => {
        const i = ((f.rect[1] + y) * bear.width + (f.rect[0] + x)) * 4;
        return r.alpha(x, y) >= 128 && OPTION_A_JERSEY_CORAL_PACKED_INDEX.has(packRgbKey(bear.data[i]!, bear.data[i + 1]!, bear.data[i + 2]!));
      };
      let jt = 0;
      while (jt < r.h && !jerseyAt(f.nx, jt)) jt += 1;
      let collarTop = jt;
      while (collarTop > 0 && r.is(COLLAR, f.nx, collarTop - 1)) collarTop -= 1;
      // Old bear: the shoulder hump covered the collar (fur sat directly on the shirt).
      expect(collarTop, `${id} collar visible above the shirt`).toBeLessThan(jt);
      const furWidth = (y: number) => {
        let lo = Infinity;
        let hi = -Infinity;
        for (let x = 0; x < r.w; x += 1) {
          if (r.is(FUR, x, y)) {
            lo = Math.min(lo, x);
            hi = Math.max(hi, x);
          }
        }
        return hi >= lo ? hi - lo + 1 : 0;
      };
      const neck = Math.max(...[1, 2, 3].map((k) => furWidth(collarTop - k)));
      let head = 0;
      for (let y = 0; y < collarTop - 4; y += 1) head = Math.max(head, furWidth(y));
      expect(neck / head, `${id} neck ${neck} px vs head ${head} px`).toBeLessThanOrEqual(0.75);
    }
  });
});

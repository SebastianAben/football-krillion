import { describe, expect, it } from "vitest";
import {
  AB_TICK_MS,
  getClipBeats,
  quantizeToTickMs,
  REDUCED_MOTION_HITSTOP_CAP_MS,
} from "@/prototypes/animation-lab/arcadeAB/abClock";
import {
  clamp01,
  easeInOutCubic,
  easeOutCubic,
  easeOutPow,
  invertEaseOutPow,
} from "@/engine/stage/hybrid/easing";
import { computeScreenVelocityOctant } from "@/engine/stage/hybrid/screenMath";
import {
  projectOblique,
  unprojectObliqueGround,
} from "@/prototypes/animation-lab/arcadeAB/obliqueProjection";

const CLIPS = ["ab_curler_wall", "ab_thunder_linked"] as const;

describe("Arcade Feel — easing (AC7)", () => {
  it("inverts easeOutPow accurately across u in [0, 1]", () => {
    const powers = [1.2, 1.25, 1.5, 1.6];
    for (const p of powers) {
      for (let step = 0; step <= 20; step += 1) {
        const u = step / 20;
        const eased = easeOutPow(u, p);
        const recovered = invertEaseOutPow(eased, p);
        expect(recovered).toBeCloseTo(u, 10);
      }
    }
  });

  it("clamps and evaluates cubic easings at boundary values", () => {
    expect(clamp01(-0.5)).toBe(0);
    expect(clamp01(1.5)).toBe(1);
    expect(clamp01(Number.NaN)).toBe(0);
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(0.5)).toBe(0.5);
    expect(easeInOutCubic(1)).toBe(1);
  });
});

describe("Arcade Feel — abClock (AC2, AC6, AC7)", () => {
  it("quantizes playback within one tick of contact", () => {
    for (const clip of CLIPS) {
      const beats = getClipBeats(clip, false);
      expect(Math.abs(quantizeToTickMs(beats.leadB) - beats.leadB)).toBeLessThanOrEqual(
        AB_TICK_MS
      );
    }
  });

  it("clamps negative time and caps reduced-motion hitstops at 83 ms", () => {
    expect(quantizeToTickMs(-5)).toBe(0);
    for (const clip of CLIPS) {
      const beats = getClipBeats(clip, true);
      expect(beats.contactHitstopB).toBeLessThanOrEqual(REDUCED_MOTION_HITSTOP_CAP_MS);
      expect(beats.impactHitstopB).toBeLessThanOrEqual(REDUCED_MOTION_HITSTOP_CAP_MS);
    }
  });
});

describe("Arcade Feel — obliqueProjection (AC7)", () => {
  it("round-trips projectOblique <-> unprojectObliqueGround within < 1e-6", () => {
    const samples = [
      { f: 0, l: 0 },
      { f: -2.4, l: 0.6 },
      { f: 6.5, l: 0 },
      { f: 14.5, l: -3.2 },
      { f: 20, l: 2.6 },
      { f: 8, l: 7 },
    ];
    for (const pt of samples) {
      const screen = projectOblique({ f: pt.f, l: pt.l, h: 0 });
      const back = unprojectObliqueGround(screen.sx, screen.sy);
      expect(Math.abs(back.f - pt.f)).toBeLessThan(1e-6);
      expect(Math.abs(back.l - pt.l)).toBeLessThan(1e-6);
    }
  });

  it("matches §4.1 reference anchor coordinates and octant snapping", () => {
    expect(projectOblique({ f: 0, l: 0, h: 0 })).toEqual({ sx: 200, sy: 316 });
    const manager = projectOblique({ f: 8, l: 7, h: 0 });
    expect(Math.round(manager.sx)).toBe(388);
    expect(Math.round(manager.sy)).toBe(314);

    expect(computeScreenVelocityOctant(10, 0)).toBe(0);
    expect(computeScreenVelocityOctant(10, 10)).toBe(1);
    expect(computeScreenVelocityOctant(0, 10)).toBe(2);
    expect(computeScreenVelocityOctant(-10, 0)).toBe(4);
    expect(computeScreenVelocityOctant(10, -10)).toBe(7);
  });
});

import { describe, it, expect, vi, afterEach } from "vitest";
import { scene13 } from "@/engine/stage/hybrid/scenes/scene13";
import { sampleScene } from "@/engine/stage/hybrid/scenes";
import { getHybridBackViewTimeline } from "@/engine/stage/hybrid/cameraPresets";
import { measureScene, sceneSheets } from "./sceneHarness";
import { loadSceneLibrary } from "@/engine/stage/hybridPixi/scenes";
import { placeBody } from "@/engine/stage/hybrid/scenes/geometry";
import { projectPitch } from "@/engine/stage/pitchProjection";
import { pitchPoint } from "@/engine/stage/hybrid/scenes/types";

const geometry = sceneSheets(scene13);
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

// Menunggu persetujuan pemilik. The centre-circle view shows players outside the phone crop.
// The ball and goal travel above the old PAR. Keep measuring raw violations until review.
// Returning past the squad caps b96 at 1.25 as players enter through the bottom edge.
const flyPast = { m0: 9.02, m1: 8.88, m2: 6.65, r0: 14.08, r1: 2.13, r2: 4.86 };
const opening = { m0: 3, m1: 29, m2: 6, r0: 47, r1: 34, r2: 42 };
const held = { m0: 47, m1: 98, m2: 0, r0: 24, r1: 51, r2: 100, "r2:icon": 82, "r1:icon": 28, "r0:icon": 14 };
describe("Kejar Bola", () => {
  for (const rig of ["striker", "bear"] as const)
    for (const [rm, policy] of [
      [false, "hold_wide"],
      [true, "hold_wide"],
      [true, "cut"],
    ] as const) {
      it(`scene constraints ${rig} ${rm} ${policy}`, () => {
        vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
        const report = measureScene(scene13, geometry, rig, rm, policy);
        const { c1, c4, c5 } = report;
        const limits: Record<string, number> = rm ? held : opening;
        expect(Object.keys(c1.worstByTarget).sort()).toEqual(Object.keys(limits).sort());
        for (const [id, value] of Object.entries(c1.worstByTarget))
          expect(value, id).toBeLessThanOrEqual(limits[id]!);
        expect(c1.goalPx).toBeLessThanOrEqual(rm ? 75 : 86);
        expect(c1.ballPx).toBeLessThanOrEqual(rm ? 144 : 130);
        expect(c1.keeperPx).toBeLessThanOrEqual(rm ? 70.62 : 65.18);
        expect(c1.strikerPx).toBeLessThanOrEqual(0);
        expect(c4.samples).toBe(3401);
        expect(Object.keys(c4.perActorGapM)).toHaveLength(6);
        for (const [id, limit] of Object.entries(flyPast))
          expect(c5.heightByActor[id], id).toBeLessThanOrEqual(rm ? 1 : limit);
        const pins = Object.entries(c1.worstByTarget)
          .filter(([, v]) => v > 0)
          .map(([id, v]) => `C1 ${id} overflows the PAR by ${v} px`);
        for (const [target, px] of [
          ["goal frame", c1.goalPx],
          ["ball", c1.ballPx],
          ["keeper", c1.keeperPx],
        ] as const)
          if (px > 0) pins.push(`C1b ${target} overflows the PAR by ${px} px`);
        if (!rm && c5.maxHeightErrorPx > 1) pins.push(`C5 drawn height off by ${c5.maxHeightErrorPx.toFixed(2)} px`);
        expect(report.violations).toEqual(pins);
      }, 60000);
      it(`C8 seeks, sheet bounds and peak visibility ${rig} ${rm} ${policy}`, () => {
        const timeline = getHybridBackViewTimeline(scene13.clip, rig);
        const at = (ms: number) => sampleScene(scene13, timeline, ms, rig, rm);
        const times = [0, 500, 567, 1080, 1340, 1880, 2067, 2370, 2900, 3400];
        const first = times.map(at);
        expect([...times].reverse().map(at).reverse()).toEqual(first);
        expect(at(4400)).toEqual(at(3400));
        expect(at(2370).frame.keeper.icon).toBe("dazed");
        expect(at(500).frame.striker.frame).toBe("chip_contact");
        let last = at(2450).frame.camera;
        for (let ms = 0; ms <= 3400; ms += 5) {
          const { frame } = at(ms);
          const p = projectPitch(pitchPoint(frame.ball), frame.camera);
          expect(p.screenY - frame.ball.sizePx / 2).toBeGreaterThanOrEqual(15);
          if (rm)
            expect(frame.camera).toEqual(
              expect.objectContaining({ camZ: last.camZ, camY: last.camY, focalLength: last.focalLength }),
            );
          if (ms >= 2450) {
            expect(Math.abs(frame.camera.camZ - last.camZ)).toBeLessThan(0.8);
            last = frame.camera;
          }
          for (const kind of ["striker", "keeper"] as const) {
            const placed = placeBody(geometry, kind, frame[kind], frame.camera, rig);
            if (placed) {
              const [x, y, w, h] = placed.m.rect;
              const sheet = kind === "keeper" ? geometry.keeperSheet : geometry.strikerSheet;
              expect(x + w).toBeLessThanOrEqual(sheet.width);
              expect(y + h).toBeLessThanOrEqual(sheet.height);
            }
          }
        }
      });
    }
  it("skips disabled scenes and falls back on failed sheet requests", async () => {
    const request = vi.fn().mockRejectedValue(new Error("missing sheet"));
    vi.stubGlobal("fetch", request);
    expect(await loadSceneLibrary(() => false)).toEqual({});
    expect(request).not.toHaveBeenCalled();
    expect(await loadSceneLibrary((clip) => clip === scene13.clip)).toEqual({});
    expect(request).toHaveBeenCalled();
  });
});

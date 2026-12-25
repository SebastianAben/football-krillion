/** PB07: a skin's own celebration poses, from the beats to the pictures the stage asks for. */
import { describe, expect, it } from "vitest";
import {
  celebrationEndMs, createCelebrationSampleScratch, resolveCelebration, sampleCelebration, signatureBeatAt,
} from "@/engine/stage/celebrationPlan";
import { HYBRID_FACE_HEX, dropStampedMouth } from "@/engine/stage/hybrid/faceOverlay";
import { PixelBuffer } from "@/engine/stage/pixelArtFactory";
import { SIGNATURE_REGISTRY } from "@/engine/stage/signatureRegistry";
import { hasSignaturePoses, SIGNATURE_FRAME_PREFIX, type SignatureCell, type SignatureSheet } from "@/engine/stage/signatureSheet";

const plan = (family: string, signatureStartMs?: number) => resolveCelebration({
  animationId: signatureStartMs === undefined ? "screamer_30_yard_thunderbastard" : "half_field_center_circle_lob",
  tier: signatureStartMs === undefined ? "screamer" : "half_field",
  startMs: 1000, skinFamily: family, registry: SIGNATURE_REGISTRY, signatureStartMs,
})!;
const at = (family: string, ms: number, reduced = false) => {
  const out = createCelebrationSampleScratch();
  sampleCelebration(plan(family), 1000 + ms, 320, reduced, out);
  return out;
};

describe("PB07 signature poses", () => {
  it("one jump runs over several poses and lands with the last of them", () => {
    const beats = [
      { atMs: 0, frame: "a" }, { atMs: 200, frame: "b", hopM: 0.8, airMs: 400 },
      { atMs: 300, frame: "c" }, { atMs: 600, frame: "d" },
    ];
    const lift = (ms: number) => signatureBeatAt(beats, ms, 1000).liftM;
    expect(lift(100)).toBe(0);
    expect(lift(400)).toBeCloseTo(0.8);
    expect(signatureBeatAt(beats, 400, 1000).beat.frame).toBe("c");
    expect(lift(600)).toBeCloseTo(0);
    expect(lift(900)).toBeCloseTo(0);
  });

  it("the penguin travels one way, stays where the slide ends, and stands still in reduced motion", () => {
    const xs = Array.from({ length: 30 }, (_, i) => at("animal_penguin", i * 50).lateralOffsetM);
    for (let i = 1; i < xs.length; i += 1) expect(xs[i]!).toBeGreaterThanOrEqual(xs[i - 1]!);
    expect(xs.at(-1)).toBeCloseTo(1.7);
    const still = at("animal_penguin", 700, true);
    expect([still.lateralOffsetM, still.liftM, still.emitSlideSpray]).toEqual([0, 0, false]);
    expect(still.signatureFrame).toBe("sig_slide");
  });

  it("a pose from behind has no face", () => {
    expect(at("homage_ronaldo", 300).signatureFace).toBe("grin");
    expect(at("homage_ronaldo", 900)).toMatchObject({ signatureFrame: "sig_stand", signatureFace: "none", smashZoom: true });
    expect(at("homage_ronaldo", 900, true).smashZoom).toBe(false);
  });

  it("in a closing shot the confetti keeps its own time and the signature gets its full length", () => {
    const late = plan("homage_ronaldo", 2900);
    expect(celebrationEndMs(late)).toBe(4300);
    const out = createCelebrationSampleScratch();
    expect(sampleCelebration(late, 1200, 320, false, out)).toBe(true);
    expect([out.confettiActive, out.signatureFrame]).toEqual([true, null]);
  });

  it("asks for the skin's own sheet only when every pose is there", () => {
    const hook = SIGNATURE_REGISTRY.get("homage_ronaldo")!;
    const sheet = (frames: string[]): SignatureSheet => ({
      head: "sky_seven", cells: Object.fromEntries(frames.map((f) => [`striker:116:${f}`, {} as SignatureCell])),
    });
    const frames = hook.beats.map((b) => b.frame);
    expect(frames.every((f) => f.startsWith(SIGNATURE_FRAME_PREFIX))).toBe(true);
    expect(hasSignaturePoses(hook, null)).toBe(false);
    expect(hasSignaturePoses(hook, sheet(frames.slice(1)))).toBe(false);
    expect(hasSignaturePoses(hook, sheet(frames))).toBe(true);
  });

  it("a beak keeps the eyes of a stamped face and loses the mouth", () => {
    const patch = new PixelBuffer(4, 5);
    patch.setPixel(1, 1, HYBRID_FACE_HEX.ink);
    patch.setPixel(0, 1, HYBRID_FACE_HEX.eyeWhite);
    patch.setPixel(1, 4, HYBRID_FACE_HEX.teeth);
    dropStampedMouth(patch);
    expect([patch.hasPixel(0, 1), patch.hasPixel(1, 1), patch.hasPixel(1, 4)]).toEqual([true, true, false]);
  });
});

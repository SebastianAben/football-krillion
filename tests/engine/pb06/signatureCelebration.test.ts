/**
 * PB06 signature hook on the real stage, with a test-only signature: it replaces the generic
 * celebration on #10-#12, closes #13 and #14, leaves the #15 selfie alone, and never shows on
 * another skin. The shipped registry is checked against every baked sheet.
 */
import { bootMocks, pixi } from "../pb05c/controllerHarness";
import { sceneSheets } from "../pb05c/sceneHarness";
import { decodeShippedRgbaPng } from "../decodeTestPng";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { SignatureCelebrationHook } from "@/contracts/celebrations";
import { GOAL_ANIMATIONS, type GoalAnimationId } from "@/contracts/game";
import { validateSignatureRegistry } from "@/engine/stage/celebrationPlan";
import { HYBRID_SCENES } from "@/engine/stage/hybrid/scenes";
import { PixelBuffer } from "@/engine/stage/pixelArtFactory";
import { SIGNATURE_REGISTRY } from "@/engine/stage/signatureRegistry";
import { SHIPPED_SIGNATURES, SIGNATURE_FRAME_PREFIX, signaturePath } from "@/engine/stage/signatureSheet";
import { SIGNATURE_HEIGHTS, SIGNATURE_POSES } from "../../../scripts/option-a-baker/signaturePoses";
import { StadiumStageController } from "@/engine/stage/stadiumStageController";
import type { OptionAStrikerFrameId } from "@/engine/stage/optionAFrameIds";
import { SKIN_ROSTER as skins } from "@/repositories/local/skinRoster";

const base = "public/art/sprites/option-a/";
const json = (name: string) => JSON.parse(readFileSync(`${base}${name}.json`, "utf8"));
const sheet = (name: string) => {
  const png = decodeShippedRgbaPng(`${base}${name}.png`);
  return new PixelBuffer(png.width, png.height, png.data);
};
const scenes = Object.fromEntries(Object.values(HYBRID_SCENES).map((scene) => [scene.clip, sceneSheets(scene)]));

const HOOK: SignatureCelebrationHook = {
  celebrationId: "skyward_point",
  ownerSkinFamily: "test_family",
  exclusive: true,
  tiers: ["screamer", "half_field"],
  durationMs: 1100,
  beats: [
    { atMs: 0, frame: "charge_crouch" },
    { atMs: 200, frame: "celebrate_jump", hopM: 0.7, cue: "cheer_swell" },
    { atMs: 600, frame: "swagger_0", dust: true },
  ],
  sceneBeats: [
    { atMs: 0, frame: "arms_wide", face: "grin" },
    { atMs: 250, frame: "arms_wide_high", face: "happy", hopM: 0.5 },
    { atMs: 700, frame: "arms_rise", face: "happy" },
  ],
};

async function run(clip: GoalAnimationId, celebrationFamily: string | null, reducedMotion = false, hook = HOOK) {
  bootMocks({
    manifest: json("atlas-manifest"), strikerSheet: sheet("striker-option-a-sheet"),
    bearSheet: sheet("bear-option-a-sheet"), keeperSheet: sheet("keeper-option-a-sheet"),
  });
  const cues: string[] = [];
  const stage = new StadiumStageController({
    pauseOnHidden: false, theme: "matchday", reducedMotion,
    signatureRegistry: new Map([[hook.ownerSkinFamily, hook]]),
    onAnimationEvent: (e) => { if (e.type === "cue" && e.cueId) cues.push(e.cueId); },
  });
  await stage.init(document.createElement("div"));
  stage["sceneLibrary"] = scenes;
  const rig = { ...skins[0]!.rig, celebrationFamily };
  stage.dispatch({ type: "SET_SKIN", skinId: "s", rig });
  stage.dispatch({
    type: "PLAY_ANIMATION", animationId: clip, outcome: GOAL_ANIMATIONS[clip].outcome,
    pointsAwarded: 0, skinBonusPoints: 0, cosmeticSeed: 42,
  });
  const set = stage["optionAStrikerCache"]!.getOrBuild(rig, false);
  const named = (frame: string) => set.getFrame(frame as OptionAStrikerFrameId);
  const shots: { ms: number; frame: string; face?: string; y: number; confetti: boolean }[] = [];
  const renderer = stage["hybridRenderer"]!;
  const render = renderer.render.bind(renderer);
  let drawn: Parameters<typeof render>[0] | null = null;
  renderer.render = (frame) => { drawn = frame; render(frame); };
  for (let i = 0; i < 400 && stage.getHybridDebugInfo().active; i += 1) {
    pixi.tick({ deltaMS: 1000 / 60, FPS: 60 });
    const run = stage["activeAnimation"] ?? stage["epilogue"];
    if (!run || !drawn) continue;
    const scene = (drawn as Parameters<typeof render>[0]).scene;
    const sprite = stage["strikerSprite"]!;
    const body = scene?.frame.striker;
    shots.push({
      ms: run.elapsedMs,
      frame: body ? body.frame : HOOK.beats.find((b) => named(b.frame) === sprite.texture)?.frame ?? "other",
      face: body?.face,
      y: body ? body.y : sprite.y,
      confetti: stage["celebrationScratch"].confettiActive,
    });
  }
  const phase = stage.getState().phase;
  stage.destroy();
  return { shots, cues, phase };
}
const changes = (frames: readonly string[]) => frames.filter((f, i) => f !== frames[i - 1]);

describe("PB06 signature hook", () => {
  it.each(["screamer_30_yard_thunderbastard", "screamer_bicycle_scorpion_kick", "screamer_banana_trivela_rocket"] as const)(
    "%s: the signature plays beat by beat instead of the generic celebration, then the clip ends", async (clip) => {
      const { shots, cues, phase } = await run(clip, "test_family");
      const reaction = shots.filter((s) => s.ms >= (clip.endsWith("rocket") ? 1800 : 1650) + 20 && s.ms < (clip.endsWith("rocket") ? 1800 : 1650) + 1080);
      expect(changes(reaction.map((s) => s.frame))).toEqual(["charge_crouch", "celebrate_jump", "swagger_0"]);
      const y = (frame: string) => reaction.filter((s) => s.frame === frame).map((s) => s.y);
      expect(Math.min(...y("celebrate_jump"))).toBeLessThan(Math.min(...y("swagger_0")) - 20);
      expect(cues).toContain("cheer_swell");
      expect(phase).toBe("idle");
    }, 30_000);

  it.each([["half_field_center_circle_lob", 2700], ["half_field_halfway_meteor_strike", 3270]] as const)(
    "%s: the scene keeps its story and only the closing pose changes", async (clip, closing) => {
      const [own, signed] = [await run(clip, null), await run(clip, "test_family")];
      const before = (r: typeof own) => r.shots.filter((s) => s.ms < closing - 20).map((s) => `${s.frame} ${s.face} ${s.y}`);
      expect(before(signed)).toEqual(before(own));
      const after = signed.shots.filter((s) => s.ms > closing + 20);
      expect(changes(after.map((s) => s.frame))).toEqual(["arms_wide", "arms_wide_high", "arms_rise"]);
      expect(Math.max(...after.map((s) => s.y))).toBeGreaterThan(0.4);
      // Confetti and fireworks of a Half Field goal stay.
      // A signature may run on longer than the clip's own ending; the shared part is the same.
      const shared = Math.min(signed.shots.length, own.shots.length);
      expect(shared).toBeGreaterThanOrEqual(own.shots.length);
      expect(signed.shots.slice(0, shared).map((s) => s.confetti)).toEqual(own.shots.slice(0, shared).map((s) => s.confetti));
      expect(signed.cues.filter((c) => c === "firework_pop")).toEqual(own.cues.filter((c) => c === "firework_pop"));
    }, 60_000);

  it("#15 keeps its selfie", async () => {
    const [own, signed] = [await run("half_field_no_look_rabona_wonder", null), await run("half_field_no_look_rabona_wonder", "test_family")];
    expect(signed.shots.map((s) => `${s.frame} ${s.face} ${s.y}`)).toEqual(own.shots.map((s) => `${s.frame} ${s.face} ${s.y}`));
  }, 60_000);

  it("no jump and no zoom in reduced motion", async () => {
    const { shots } = await run("half_field_center_circle_lob", "test_family", true);
    expect(Math.max(...shots.filter((s) => s.ms > 2700).map((s) => s.y))).toBe(0);
  }, 30_000);

  it("rejects beats that are out of order, late, or name a frame no body has", () => {
    const check = (over: Partial<SignatureCelebrationHook>) => () => validateSignatureRegistry(new Map([["test_family", { ...HOOK, ...over }]]));
    expect(check({})).not.toThrow();
    expect(check({ beats: [] })).toThrow(/first beat at 0/);
    expect(check({ beats: [{ atMs: 0, frame: "idle_0" }, { atMs: 0, frame: "idle_1" }] })).toThrow(/in order/);
    expect(check({ beats: [{ atMs: 0, frame: "idle_0" }, { atMs: 1100, frame: "idle_1" }] })).toThrow(/before its end/);
    expect(check({ beats: [{ atMs: 0, frame: "moonwalk" }] })).toThrow(/unknown frame/);
  });

  it("the shipped registry is valid and every pose of its own is baked by one skin at each size", () => {
    validateSignatureRegistry(SIGNATURE_REGISTRY);
    const closing = Object.values(HYBRID_SCENES).filter((s) => s.closingMs !== undefined);
    expect(closing.map((s) => s.sheet)).toEqual(["scene13", "scene14"]);
    const isOwn = (frame: string) => frame.startsWith(SIGNATURE_FRAME_PREFIX);
    for (const hook of SIGNATURE_REGISTRY.values()) {
      for (const { frame } of (hook.sceneBeats ?? []).filter((b) => !isOwn(b.frame))) for (const scene of closing) {
        const { striker, heights } = scenes[scene.clip]!;
        for (const rig of ["striker", "bear"]) for (const h of heights) expect(striker, `${rig}:${h}:${frame}`).toHaveProperty([`${rig}:${h}:${frame}`]);
      }
      const own = [...hook.beats, ...(hook.sceneBeats ?? [])].map((b) => b.frame).filter(isOwn);
      const authored = Object.values(SIGNATURE_POSES).map((poses) => new Set(poses.map(([id]) => id)));
      expect(authored.some((ids) => own.every((frame) => ids.has(frame))), hook.celebrationId).toBe(true);
    }
    for (const head of SHIPPED_SIGNATURES) {
      const cells = JSON.parse(readFileSync(`public${signaturePath(head)}.json`, "utf8"));
      const skin = head === "human" ? "playmaker" : head;
      for (const [id] of SIGNATURE_POSES[skin]!) for (const h of SIGNATURE_HEIGHTS) {
        expect(cells).toHaveProperty([`${head === "bear" ? "bear" : "striker"}:${h}:${id}`]);
      }
    }
  });
});

// @vitest-environment node
/**
 * PB05c §1.4 rule 3: the pure hybrid modules never import `pixi.js`, never touch the DOM and never
 * read the atlas JSON from `public/` (spec §1.2 import trap). Two independent checks:
 * - a static walk of each module's runtime import closure (type-only imports are erased), and
 * - a real import in the `node` environment with `pixi.js` mocked to throw, so a transitive Pixi
 *   import fails loudly instead of loading silently.
 */
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { isInside, runtimeImportClosure, SRC_ROOT } from "./importGraph";

vi.mock("pixi.js", () => {
  throw new Error("pixi.js must not be imported by a pure hybrid module (PB05c §1.4 rule 3)");
});

const HYBRID_DIR = join(SRC_ROOT, "engine/stage/hybrid");

/**
 * S1 extraction set (spec §1.2 targets whose lab source is already clip-agnostic and Pixi-free)
 * plus the S3 clip model (ball track, clearance, anchors, squad spec + sampler, camera presets,
 * gimmick humans, constraint harness) and the S5 pure pieces (face stamps +
 * schedule). The Pixi side of S5 lives in `src/engine/stage/hybridPixi/`.
 */
const PURE_MODULES = [
  "ballClearance",
  "ballTrack",
  "cameraPresets",
  // Owner 2026-12-22: hybrid-only striker and keeper beats for #3 ("The Wait").
  "clipActing",
  "clipAnchors",
  "constraintHarness",
  "depthOrder",
  "easing",
  "faceOverlay",
  "faceSchedule",
  "framingCheck",
  "gimmickActors",
  "npcBodyVolumes",
  "perspectiveLod",
  "pitchMarkings",
  // Owner 2026-12-22: rivals pick a kit that differs from the equipped skin.
  "rivalKit",
  // PB06: NPC shirt numbers (PRD §5.1a).
  "shirtDigits",
  "shirtNumberRoster",
  "shirtNumbers",
  "squadSampler",
  "squadTypes",
  // Owner 2026-12-22: hybrid-only staging for #3 (the ball waits on the line).
  "stagingOverrides",
  // Owner 2026-12-20: hybrid-only striker lead-in for #9 (no chest trap before the half volley).
  "strikerLeadIn",
  "types",
] as const;

/** Wave A through C per-clip squad specs (`hybrid/clips/`). */
const CLIP_MODULES = [
  "index", "insideBoxAcrobaticHeaderChip", "insideBoxNearPostDrive", "insideBoxPenaltyFinesse",
  "missFingertipSave", "missHitTheWoodwork", "missSkiedOverTheBar",
  "outsideBoxDippingKnuckleball", "outsideBoxEdgeHalfVolley", "outsideBoxTopBinsCurler",
  "screamerBananaTrivelaRocket", "screamerBicycleScorpionKick", "screamerThunderbastard",
  "tapInBackPost", "tapInGoalLineWalkIn", "tapInReboundPoach",
] as const;

/** Static loaders (Vite cannot analyse a templated dynamic import). */
const LOADERS: Readonly<Record<(typeof PURE_MODULES)[number], () => Promise<unknown>>> = {
  ballClearance: () => import("@/engine/stage/hybrid/ballClearance"),
  ballTrack: () => import("@/engine/stage/hybrid/ballTrack"),
  cameraPresets: () => import("@/engine/stage/hybrid/cameraPresets"),
  clipActing: () => import("@/engine/stage/hybrid/clipActing"),
  clipAnchors: () => import("@/engine/stage/hybrid/clipAnchors"),
  faceOverlay: () => import("@/engine/stage/hybrid/faceOverlay"),
  faceSchedule: () => import("@/engine/stage/hybrid/faceSchedule"),
  constraintHarness: () => import("@/engine/stage/hybrid/constraintHarness"),
  gimmickActors: () => import("@/engine/stage/hybrid/gimmickActors"),
  squadSampler: () => import("@/engine/stage/hybrid/squadSampler"),
  squadTypes: () => import("@/engine/stage/hybrid/squadTypes"),
  strikerLeadIn: () => import("@/engine/stage/hybrid/strikerLeadIn"),
  depthOrder: () => import("@/engine/stage/hybrid/depthOrder"),
  easing: () => import("@/engine/stage/hybrid/easing"),
  framingCheck: () => import("@/engine/stage/hybrid/framingCheck"),
  npcBodyVolumes: () => import("@/engine/stage/hybrid/npcBodyVolumes"),
  perspectiveLod: () => import("@/engine/stage/hybrid/perspectiveLod"),
  pitchMarkings: () => import("@/engine/stage/hybrid/pitchMarkings"),
  rivalKit: () => import("@/engine/stage/hybrid/rivalKit"),
  shirtDigits: () => import("@/engine/stage/hybrid/shirtDigits"),
  shirtNumberRoster: () => import("@/engine/stage/hybrid/shirtNumberRoster"),
  shirtNumbers: () => import("@/engine/stage/hybrid/shirtNumbers"),
  stagingOverrides: () => import("@/engine/stage/hybrid/stagingOverrides"),
  types: () => import("@/engine/stage/hybrid/types"),
};

const FORBIDDEN_PACKAGES = /^(pixi\.js|three|react|react-dom|next)(\/|$)/;

describe("PB05c S1: pure hybrid modules", () => {
  it("src/engine/stage/hybrid/ holds exactly the expected pure module set", () => {
    const files = readdirSync(HYBRID_DIR).filter((name) => /\.(ts|tsx)$/.test(name)).sort();
    expect(files).toEqual(PURE_MODULES.map((name) => `${name}.ts`));
    const dirs = readdirSync(HYBRID_DIR, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
    expect(dirs.sort()).toEqual(["clips", "scenes"]);
    const clipFiles = readdirSync(join(HYBRID_DIR, "clips")).filter((name) => /\.(ts|tsx)$/.test(name)).sort();
    expect(clipFiles).toEqual(CLIP_MODULES.map((name) => `${name}.ts`));
  });

  const extraPure = [
    ...readdirSync(join(HYBRID_DIR, "scenes")).filter(name => name.endsWith(".ts")).map(name => join(HYBRID_DIR, "scenes", name)),
    ...CLIP_MODULES.map((name) => join(HYBRID_DIR, "clips", `${name}.ts`)),
    // S3: the rear-view metadata split out of the Pixi-backed npcSpriteFactory.
    join(SRC_ROOT, "engine/stage/gimmicks/npcRearViewPoses.ts"),
  ];
  for (const file of extraPure) {
    it(`${file.split("/src/")[1]}: runtime import closure stays pure (no Pixi/DOM/JSON/prototypes)`, () => {
      const closure = runtimeImportClosure(file);
      expect(closure.packages).toEqual([]);
      const outside = closure.files.filter((dep) => !isInside(dep, "src/engine") && !isInside(dep, "src/contracts"));
      expect(outside).toEqual([]);
      expect(closure.files.filter((dep) => isInside(dep, "src/prototypes"))).toEqual([]);
    });
  }

  it("the clip specs and the rear-view module import in node with pixi.js mocked to throw", async () => {
    const clips = await import("@/engine/stage/hybrid/clips");
    expect(Object.keys(clips.HYBRID_CLIP_SQUADS)).toHaveLength(CLIP_MODULES.length - 1);
    const rear = await import("@/engine/stage/gimmicks/npcRearViewPoses");
    expect(rear.hasNpcRearView("def_look_back")).toBe(true);
  });

  it("the constraint harness runs end to end in node (no Pixi, no DOM)", async () => {
    const { runHybridClipHarness } = await import("@/engine/stage/hybrid/constraintHarness");
    const { SCREAMER_THUNDERBASTARD_SQUAD } = await import("@/engine/stage/hybrid/clips");
    const report = runHybridClipHarness({ spec: SCREAMER_THUNDERBASTARD_SQUAD, rig: "striker", reducedMotion: false, policy: "hold_wide", clearanceStepMs: 5 });
    expect(report.c4.nearMissGapM).toBeGreaterThan(0.15);
  });

  for (const name of PURE_MODULES) {
    it(`${name}: runtime import closure stays inside src/engine + src/contracts, no Pixi/DOM/JSON`, () => {
      const closure = runtimeImportClosure(join(HYBRID_DIR, `${name}.ts`));
      expect(closure.packages.filter((pkg) => FORBIDDEN_PACKAGES.test(pkg))).toEqual([]);
      expect(closure.packages).toEqual([]);
      const outside = closure.files.filter((file) => !isInside(file, "src/engine") && !isInside(file, "src/contracts"));
      expect(outside).toEqual([]);
      expect(closure.files.filter((file) => file.endsWith(".json") || file.startsWith("public/"))).toEqual([]);
      expect(closure.files.filter((file) => isInside(file, "src/prototypes"))).toEqual([]);
    });

    it(`${name}: imports in a node environment (no window/document, pixi.js mocked to throw)`, async () => {
      expect(typeof window).toBe("undefined");
      expect(typeof document).toBe("undefined");
      const mod = await LOADERS[name]();
      expect(mod).toBeTypeOf("object");
    });
  }

  it("the static walker would catch a Pixi-backed module (self-check against npcSpriteFactory)", () => {
    const closure = runtimeImportClosure(join(SRC_ROOT, "engine/stage/gimmicks/npcSpriteFactory.ts"));
    expect(closure.packages).toContain("pixi.js");
  });

  it("the throwing pixi.js mock is live (self-check: importing a Pixi-backed module rejects)", async () => {
    // Without the mock this import succeeds under node; vitest wraps the factory error it throws.
    await expect(import("@/engine/stage/gimmicks/npcSpriteFactory")).rejects.toThrow(/pixi\.js must not be imported|error when mocking a module/);
  });

  it("the pure modules actually compute in node (smoke: LOD, depth key, easing, markings)", async () => {
    const lod = await import("@/engine/stage/hybrid/perspectiveLod");
    const depth = await import("@/engine/stage/hybrid/depthOrder");
    const easing = await import("@/engine/stage/hybrid/easing");
    const markings = await import("@/engine/stage/hybrid/pitchMarkings");
    expect(lod.selectHybridArtBucket("npc", 60 / 1.85)).toBe(68);
    expect(depth.hybridDepthKey(18.5, "ball")).toBe(1860);
    expect(easing.easeInOutCubic(0.5)).toBe(0.5);
    expect([-0.5, 1.5, Number.NaN].map(easing.clamp01)).toEqual([0, 1, 0]);
    for (const ease of [easing.easeOutCubic, easing.easeInOutCubic]) expect([ease(0), ease(1)]).toEqual([0, 1]);
    const camera = { camX: 0, camY: 3.05, camZ: 44, focalLength: 506, horizonY: 156 };
    expect(markings.computeHybridMarkingSegments(camera).length).toBeGreaterThan(0);
  });
});

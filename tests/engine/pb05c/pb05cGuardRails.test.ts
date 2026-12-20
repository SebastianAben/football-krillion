/**
 * PB05c S0 guard rails (spec §1.4 rules 1–2, §1.5, §7.1 S0):
 * 1. Production code never imports `src/prototypes/**` (only the /animation-lab route may).
 *    ESLint enforces the same rule (`no-restricted-imports` in eslint.config.mjs); this test greps.
 * 2. S2 allows only the legacy NPC renderer to use the shared perspective LOD module.
 * 3. C12 baseline: the golden stage event list of all 18 clips × 2 rigs × reduced motion, built
 *    from the pure timeline / gimmick / celebration samplers.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { GOAL_ANIMATIONS, type GoalAnimationId } from "@/contracts/game";
import { buildGoldenStageEventList, type GoldenClipCase } from "./goldenStageEvents";
import {
  extractImports,
  isInside,
  listSourceFiles,
  repoRelative,
  resolveSpecifier,
  SRC_ROOT,
} from "./importGraph";

const PROTOTYPES_DIR = "src/prototypes";
const LAB_ROUTE_DIR = "src/app/animation-lab";
const HYBRID_DIR = "src/engine/stage/hybrid";
const HYBRID_PIXI_DIR = "src/engine/stage/hybridPixi";

function importTargets(file: string): string[] {
  return extractImports(readFileSync(file, "utf8"))
    .map((ref) => resolveSpecifier(file, ref.specifier))
    .filter((target): target is string => target !== null);
}

const productionFiles = listSourceFiles(SRC_ROOT).filter(
  (file) => !isInside(file, PROTOTYPES_DIR) && !isInside(file, LAB_ROUTE_DIR),
);

describe("PB05c S0: production ↛ prototypes boundary", () => {
  it("the scanner sees every import form (self-check, so the boundary test cannot pass vacuously)", () => {
    const probe = [
      'import { a } from "@/prototypes/animation-lab/arcadeAB/abClock";',
      "import type { B } from '../../prototypes/animation-lab/types';",
      'export * from "../prototypes/x";',
      'import "@/prototypes/side-effect";',
      'const lazy = import("@/prototypes/lazy");',
      "import {\n  c,\n  d,\n} from \"@/engine/stage/hybrid/easing\";",
    ].join("\n");
    expect(extractImports(probe).map((ref) => ref.specifier)).toEqual([
      "@/prototypes/animation-lab/arcadeAB/abClock",
      "../../prototypes/animation-lab/types",
      "../prototypes/x",
      "@/prototypes/side-effect",
      "@/prototypes/lazy",
      "@/engine/stage/hybrid/easing",
    ]);
    const fakeEngineFile = join(SRC_ROOT, "engine/stage/fake.ts");
    expect(isInside(resolveSpecifier(fakeEngineFile, "../../prototypes/animation-lab/types")!, PROTOTYPES_DIR)).toBe(true);
    expect(isInside(resolveSpecifier(fakeEngineFile, "@/prototypes/animation-lab/types")!, PROTOTYPES_DIR)).toBe(true);
  });

  it("scans a real production tree (engine, components, app, server, contracts)", () => {
    const roots = new Set(productionFiles.map((file) => repoRelative(file).split("/").slice(0, 2).join("/")));
    for (const root of ["src/engine", "src/components", "src/app", "src/server", "src/contracts"]) {
      expect(roots.has(root)).toBe(true);
    }
    expect(productionFiles.length).toBeGreaterThan(50);
  });

  it("no production file (src/** except src/prototypes and the /animation-lab route) imports src/prototypes/**", () => {
    const offenders = productionFiles.flatMap((file) =>
      importTargets(file)
        .filter((target) => isInside(target, PROTOTYPES_DIR))
        .map((target) => `${repoRelative(file)} -> ${repoRelative(target)}`),
    );
    expect(offenders).toEqual([]);
  });

  it("the /animation-lab route is the only app entry allowed to mount the lab", () => {
    const labRouteImports = listSourceFiles(join(SRC_ROOT, "app/animation-lab")).flatMap(importTargets);
    expect(labRouteImports.some((target) => isInside(target, PROTOTYPES_DIR))).toBe(true);
  });

  it("eslint.config.mjs carries the prototypes ban next to the OA-1 Three.js ban", () => {
    const config = readFileSync(join(SRC_ROOT, "../eslint.config.mjs"), "utf8");
    expect(config).toContain("PROTOTYPES_PATTERNS");
    expect(config).toContain('name: "three"');
    expect(config).toMatch(/files: \[ANIMATION_LAB_ROUTE\]/);
  });
});

describe("PB05c S2/S5: production hybrid imports", () => {
  it("hybrid/ enters production only through the S2 LOD helper, the S5 ClipDirector seam and hybridPixi/", () => {
    const imports = productionFiles
      .filter((file) => !isInside(file, HYBRID_DIR) && !isInside(file, HYBRID_PIXI_DIR))
      .flatMap((file) =>
        importTargets(file)
          .filter((target) => isInside(target, HYBRID_DIR) || isInside(target, HYBRID_PIXI_DIR))
          .map((target) => `${repoRelative(file)} -> ${repoRelative(target)}`),
      )
      .sort();
    expect(imports).toEqual([
      // S5 debug flag parse (`/?debug=1&hybrid=all`), ignored without debug=1.
      "src/components/stage/PixelStadiumStage.tsx -> src/engine/stage/hybrid/hybridRollout.ts",
      "src/engine/stage/productionNpcLod.ts -> src/engine/stage/hybrid/perspectiveLod.ts",
      // S5 ClipDirector seam: contract, rollout switch, gimmick ownership, hybrid director/renderer.
      "src/engine/stage/stadiumStageController.ts -> src/engine/stage/hybrid/clipDirector.ts",
      "src/engine/stage/stadiumStageController.ts -> src/engine/stage/hybrid/gimmickActors.ts",
      "src/engine/stage/stadiumStageController.ts -> src/engine/stage/hybrid/hybridRollout.ts",
      // S5: hybrid lenses size the host ball with the shared C1b gain (hybrid director only).
      "src/engine/stage/stadiumStageController.ts -> src/engine/stage/hybrid/perspectiveLod.ts",
      "src/engine/stage/stadiumStageController.ts -> src/engine/stage/hybridPixi/hybridDirector.ts",
      "src/engine/stage/stadiumStageController.ts -> src/engine/stage/hybridPixi/hybridRenderer.ts",
    ]);
  });

  it("hybridPixi/ never imports the lab (it may import hybrid/ and the stage)", () => {
    const bad = listSourceFiles(join(SRC_ROOT, "engine/stage/hybridPixi"))
      .flatMap((file) => importTargets(file).filter((target) => isInside(target, PROTOTYPES_DIR)));
    expect(bad).toEqual([]);
  });

  it("the src/engine/stage barrel does not re-export the hybrid modules", () => {
    const barrel = join(SRC_ROOT, "engine/stage/index.ts");
    expect(importTargets(barrel).filter((target) => isInside(target, HYBRID_DIR))).toEqual([]);
  });
});

/** One case per line keeps the golden file reviewable in a diff. */
function serializeGolden(cases: readonly GoldenClipCase[]): string {
  const lines = cases.map((entry) => {
    const { events, ...head } = entry;
    return `  {"case":${JSON.stringify(head)},\n   "events":[\n${events.map((event) => `    ${JSON.stringify(event)}`).join(",\n")}\n  ]}`;
  });
  return `[\n${lines.join(",\n")}\n]\n`;
}

describe("PB05c S0: C12 golden stage event list (pure sources)", () => {
  const cases = buildGoldenStageEventList();
  const ids = Object.keys(GOAL_ANIMATIONS) as GoalAnimationId[];

  it("covers 18 clips × {striker, bear} × reduced motion {off, on} (+ forced-cat T5 runs)", () => {
    expect(ids).toHaveLength(18);
    const base = cases.filter((entry) => !entry.forceCatCameo);
    expect(base).toHaveLength(18 * 2 * 2);
    for (const id of ids) {
      for (const rig of ["striker", "bear"] as const) {
        for (const reducedMotion of [false, true]) {
          expect(base.filter((entry) => entry.animationId === id && entry.rig === rig && entry.reducedMotion === reducedMotion)).toHaveLength(1);
        }
      }
    }
    expect(cases.filter((entry) => entry.forceCatCameo)).toHaveLength(3 * 2);
  });

  it("every case emits touch × N, then contact, impact and complete once at the contract times", () => {
    for (const entry of cases) {
      const label = `${entry.animationId}/${entry.rig}/rm=${entry.reducedMotion}`;
      const of = (type: string) => entry.events.filter((event) => event.type === type);
      expect(of("contact"), label).toHaveLength(1);
      expect(of("impact"), label).toHaveLength(1);
      expect(of("complete"), label).toHaveLength(1);
      expect(of("touch").map((event) => event.atMs), label).toEqual(entry.touchesMs);
      expect(entry.impactAtMs, label).toBe(GOAL_ANIMATIONS[entry.animationId].impactAtMs);
      expect(entry.durationMs, label).toBe(GOAL_ANIMATIONS[entry.animationId].durationMs);
      const contact = of("contact")[0]!;
      const impact = of("impact")[0]!;
      const complete = of("complete")[0]!;
      expect(contact.atMs, label).toBe(entry.contactTimeMs);
      // Emitted on the first 60 Hz tick whose ACCUMULATED clock (n additions of 1000/60, exactly as
      // the controller does) reaches the authored time. Float accumulation can land just under an
      // exact multiple (e.g. 42 ticks = 699.99… < 700), which delays the event by one tick: that is
      // legacy behaviour the hybrid director must reproduce, so the bound is one tick + 1 µs rounding.
      const oneTick = 1000 / 60 + 0.001;
      expect(contact.tickMs, label).toBeGreaterThanOrEqual(entry.contactTimeMs);
      expect(contact.tickMs - entry.contactTimeMs, label).toBeLessThanOrEqual(oneTick);
      expect(impact.tickMs, label).toBeGreaterThanOrEqual(entry.impactAtMs);
      expect(impact.tickMs - entry.impactAtMs, label).toBeLessThanOrEqual(oneTick);
      expect(complete.tickMs, label).toBe(entry.durationMs);
      const cueKeys = of("cue").map((event) => event.cueKey);
      expect(new Set(cueKeys).size, label).toBe(cueKeys.length);
      for (let i = 1; i < entry.events.length; i += 1) {
        expect(entry.events[i]!.tickMs, label).toBeGreaterThanOrEqual(entry.events[i - 1]!.tickMs);
      }
    }
  });

  it("matches the committed golden file (regenerate only for an intended contract change)", async () => {
    await expect(serializeGolden(cases)).toMatchFileSnapshot("./__golden__/pb05c-stage-events.golden.json");
  });
});

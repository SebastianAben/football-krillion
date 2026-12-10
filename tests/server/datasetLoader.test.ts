import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { GOAL_TIER_BASE_POINTS, type GoalTier } from "@/contracts/game";
import {
  clearDatasetCache,
  loadCuratedDataset,
  validateCuratedDataset,
  type CuratedEntityRecord,
  type CuratedPromptRecord,
} from "@/server/trivia/datasetLoader";

function buildValidEntity(
  id: string,
  canonicalName: string,
  aliases: readonly string[] = []
): CuratedEntityRecord {
  return {
    id,
    canonicalName,
    normalizedCanonical: canonicalName.toLowerCase(),
    aliases,
    subtitle: "Europe · Player",
    category: "player",
  };
}

function buildValidPrompt(
  overrides: Partial<CuratedPromptRecord> = {}
): CuratedPromptRecord {
  const tiers: { tier: GoalTier; name: string; aliases: string[] }[] = [
    { tier: "tap_in", name: "Alpha One", aliases: ["A1"] },
    { tier: "inside_box", name: "Beta Two", aliases: ["B2"] },
    { tier: "outside_box", name: "Gamma Three", aliases: ["G3"] },
    { tier: "screamer", name: "Delta Four", aliases: ["D4"] },
    { tier: "half_field", name: "Epsilon Five", aliases: ["E5"] },
  ];

  return {
    id: "prompt-valid-1",
    promptText: "Name a test player for validation",
    questionText: "Name a test player for validation",
    cutoffNote: "Up to 2025/26 season",
    eraConstraint: "Up to 2025/26 season",
    category: "player",
    answerEntityType: "player",
    modePools: ["daily", "casual", "ranked"],
    scheduledDate: null,
    sourceNote: "Verified football records",
    verifiedAt: "2026-12-10",
    packId: "curated-core",
    packLabel: "Curated Core",
    hintMetadataAvailable: true,
    answers: tiers.map((entry, idx) => ({
      id: `prompt-valid-1-ans-${idx + 1}`,
      promptId: "prompt-valid-1",
      canonicalName: entry.name,
      normalizedCanonical: entry.name.toLowerCase(),
      aliases: entry.aliases,
      rarityTier: entry.tier,
      basePoints: GOAL_TIER_BASE_POINTS[entry.tier],
      pickCount: 100 - idx * 20,
      hintCountry: "Spain",
      hintEra: "2010s",
    })),
    ...overrides,
  };
}

function buildValidEntities(): CuratedEntityRecord[] {
  return [
    buildValidEntity("ent-1", "Alpha One", ["A1"]),
    buildValidEntity("ent-2", "Beta Two", ["B2"]),
    buildValidEntity("ent-3", "Gamma Three", ["G3"]),
    buildValidEntity("ent-4", "Delta Four", ["D4"]),
    buildValidEntity("ent-5", "Epsilon Five", ["E5"]),
  ];
}

describe("validateCuratedDataset", () => {
  it("passes a well-formed dataset with all 5 tiers and matching entities", () => {
    const result = validateCuratedDataset(
      [buildValidPrompt()],
      buildValidEntities()
    );
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.stats).toEqual({
      promptCount: 1,
      answerCount: 5,
      entityCount: 5,
    });
  });

  it("flags prompts missing any of the 5 GoalTiers", () => {
    const prompt = buildValidPrompt();
    const missingHalfField: CuratedPromptRecord = {
      ...prompt,
      answers: prompt.answers.filter((a) => a.rarityTier !== "half_field"),
    };

    const result = validateCuratedDataset(
      [missingHalfField],
      buildValidEntities()
    );
    expect(result.valid).toBe(false);
    expect(
      result.errors.some(
        (e) => e.code === "MISSING_TIER" && e.message.includes("half_field")
      )
    ).toBe(true);
  });

  it("flags duplicate normalized canonical names and duplicate aliases within a prompt", () => {
    const prompt = buildValidPrompt();
    const withDuplicateAlias: CuratedPromptRecord = {
      ...prompt,
      answers: prompt.answers.map((ans, idx) =>
        idx === 1 ? { ...ans, aliases: ["a1"] } : ans
      ),
    };

    const result = validateCuratedDataset(
      [withDuplicateAlias],
      buildValidEntities()
    );
    expect(result.valid).toBe(false);
    expect(
      result.errors.some((e) => e.code === "DUPLICATE_NORMALIZED_KEY")
    ).toBe(true);
  });

  it("flags prompt canonical answers that do not exist in the entities catalog", () => {
    const entitiesMissingOne = buildValidEntities().filter(
      (e) => e.canonicalName !== "Epsilon Five"
    );

    const result = validateCuratedDataset(
      [buildValidPrompt()],
      entitiesMissingOne
    );
    expect(result.valid).toBe(false);
    expect(
      result.errors.some(
        (e) =>
          e.code === "MISSING_CATALOG_ENTITY" &&
          e.message.includes("Epsilon Five")
      )
    ).toBe(true);
  });

  it("flags missing cutoffNote, sourceNote, verifiedAt, invalid modePools, and missing hints", () => {
    const base = buildValidPrompt();
    const invalidPrompt: CuratedPromptRecord = {
      ...base,
      cutoffNote: "   ",
      sourceNote: "",
      verifiedAt: "",
      modePools: [],
      answers: base.answers.map((ans, idx) =>
        idx === 0 ? { ...ans, hintCountry: "", hintEra: "" } : ans
      ),
    };

    const result = validateCuratedDataset(
      [invalidPrompt],
      buildValidEntities()
    );
    expect(result.valid).toBe(false);
    const codes = new Set(result.errors.map((e) => e.code));
    expect(codes.has("MISSING_CUTOFF_NOTE")).toBe(true);
    expect(codes.has("MISSING_SOURCE_NOTE")).toBe(true);
    expect(codes.has("MISSING_VERIFIED_AT")).toBe(true);
    expect(codes.has("INVALID_MODE_POOLS")).toBe(true);
    expect(codes.has("MISSING_HINT_METADATA")).toBe(true);
  });
});

describe("loadCuratedDataset", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    clearDatasetCache();
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  it("falls back gracefully to SYNTHETIC_FIXTURE when JSON files do not exist", () => {
    const emptyDir = mkdtempSync(join(tmpdir(), "fk-empty-trivia-"));
    tempDirs.push(emptyDir);

    const loaded = loadCuratedDataset({ dataDir: emptyDir, bypassCache: true });
    expect(loaded.isSyntheticFallback).toBe(true);
    expect(loaded.prompts.length).toBeGreaterThanOrEqual(7);
    expect(loaded.entities.length).toBeGreaterThan(0);

    const validation = validateCuratedDataset(loaded.prompts, loaded.entities);
    expect(validation.valid).toBe(true);
  });

  it("loads curated prompts.json and entities.json when present on disk", () => {
    const dir = mkdtempSync(join(tmpdir(), "fk-curated-trivia-"));
    tempDirs.push(dir);

    const samplePrompt = buildValidPrompt();
    const sampleEntities = buildValidEntities();

    writeFileSync(
      join(dir, "prompts.json"),
      JSON.stringify([samplePrompt]),
      "utf-8"
    );
    writeFileSync(
      join(dir, "entities.json"),
      JSON.stringify(sampleEntities),
      "utf-8"
    );

    const loaded = loadCuratedDataset({ dataDir: dir, bypassCache: true });
    expect(loaded.isSyntheticFallback).toBe(false);
    expect(loaded.prompts).toHaveLength(1);
    expect(loaded.prompts[0]?.id).toBe("prompt-valid-1");
    expect(loaded.entities).toHaveLength(5);
  });
});

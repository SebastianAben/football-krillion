import { describe, expect, it } from "vitest";
import { GOAL_ANIMATIONS, MATCH_CONFIG } from "@/contracts/game";
import { SKIN_CATEGORIES } from "@/contracts/skins";
import {
  SYNTHETIC_FIXTURE_SKINS,
  createLocalSkinInventoryRepository,
  createLocalTriviaRepository,
} from "@/repositories/local";

describe("local-first synthetic fixture adapters", () => {
  it("provides 7 public prompts without leaking answer lists or rarity tiers", async () => {
    const triviaRepo = createLocalTriviaRepository();
    const pack = await triviaRepo.getDailyPack("2026-12-10");

    expect(pack).toHaveLength(MATCH_CONFIG.promptsPerMatch);
    for (const prompt of pack) {
      expect(prompt.isSyntheticFixture).toBe(true);
      expect("answers" in prompt).toBe(false);
      expect("rarityTier" in prompt).toBe(false);
    }
  });

  it("covers all 4 skin categories in starter synthetic fixture roster", async () => {
    const skinRepo = createLocalSkinInventoryRepository();
    const skins = await skinRepo.listAllSkins();

    expect(skins.length).toBeGreaterThanOrEqual(4);
    for (const skin of skins) {
      expect(skin.isSyntheticFixture).toBe(true);
    }

    const categories = new Set(skins.map((skin) => skin.category));
    for (const requiredCategory of SKIN_CATEGORIES) {
      expect(categories.has(requiredCategory)).toBe(true);
    }
  });

  it("applies skin bonus only in Casual mode and strictly 0 bonus in Ranked/Daily", async () => {
    const triviaRepo = createLocalTriviaRepository();
    const pack = await triviaRepo.getDailyPack("2026-12-10");
    const firstPrompt = pack[0];
    expect(firstPrompt).toBeDefined();

    const legendarySkin = SYNTHETIC_FIXTURE_SKINS.find(
      (skin) => skin.rarity === "SSR"
    );
    expect(legendarySkin).toBeDefined();

    const rankedEval = await triviaRepo.evaluateAnswer({
      matchId: "match-ranked-1",
      mode: "ranked",
      promptId: firstPrompt!.id,
      promptIndex: 0,
      rawInput: "Fixture Half Field Answer 1",
      submittedAtMs: 4000,
      equippedSkinId: legendarySkin!.id,
    });
    expect(rankedEval.isCorrect).toBe(true);
    expect(rankedEval.basePoints).toBe(100);
    expect(rankedEval.skinBonusPoints).toBe(0);
    expect(rankedEval.totalPoints).toBe(100);
    expect(GOAL_ANIMATIONS[rankedEval.animationId].outcome).toBe("half_field");

    const casualEval = await triviaRepo.evaluateAnswer({
      matchId: "match-casual-1",
      mode: "casual",
      promptId: firstPrompt!.id,
      promptIndex: 0,
      rawInput: "Fixture Half Field Answer 1",
      submittedAtMs: 4000,
      equippedSkinId: legendarySkin!.id,
    });
    expect(casualEval.isCorrect).toBe(true);
    expect(casualEval.basePoints).toBe(100);
    expect(casualEval.skinBonusPoints).toBeGreaterThan(0);
    expect(casualEval.totalPoints).toBe(
      casualEval.basePoints + casualEval.skinBonusPoints
    );
  });
});

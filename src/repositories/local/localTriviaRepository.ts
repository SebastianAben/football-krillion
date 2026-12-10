import {
  GOAL_TIER_BASE_POINTS,
  getAnimationsForOutcome,
  type GameMode,
  type GoalAnimationId,
  type GoalOutcome,
} from "@/contracts/game";
import type { TriviaRepository } from "@/contracts/repositories";
import {
  isSkinBonusActive,
  resolveEffectiveSkinBonuses,
} from "@/contracts/skins";
import type {
  AnswerEvaluationResult,
  AnswerSubmission,
  TriviaPromptPublic,
  TriviaPromptServerRecord,
} from "@/contracts/trivia";
import {
  SYNTHETIC_FIXTURE_PROMPTS,
  SYNTHETIC_FIXTURE_SKINS,
} from "./syntheticFixtures";

function normalizeAnswerText(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function toPublicPrompt(prompt: TriviaPromptServerRecord): TriviaPromptPublic {
  return {
    id: prompt.id,
    promptText: prompt.promptText,
    category: prompt.category,
    eraConstraint: prompt.eraConstraint,
    packId: prompt.packId,
    packLabel: prompt.packLabel,
    hintMetadataAvailable: prompt.hintMetadataAvailable,
    isSyntheticFixture: prompt.isSyntheticFixture,
  };
}

function selectDeterministicAnimationId(
  outcome: GoalOutcome,
  promptIndex: number
): GoalAnimationId {
  const candidates = getAnimationsForOutcome(outcome);
  const selected = candidates[promptIndex % candidates.length] ?? candidates[0];
  if (!selected) {
    throw new Error(`No goal animations configured for outcome: ${outcome}`);
  }
  return selected.id;
}

export function createLocalTriviaRepository(
  prompts: readonly TriviaPromptServerRecord[] = SYNTHETIC_FIXTURE_PROMPTS
): TriviaRepository {
  const promptIndexById = new Map(prompts.map((p) => [p.id, p]));
  const skinIndexById = new Map(SYNTHETIC_FIXTURE_SKINS.map((s) => [s.id, s]));

  return {
    async getDailyPack(_dailyDateUtc: string): Promise<readonly TriviaPromptPublic[]> {
      void _dailyDateUtc;
      return prompts.map(toPublicPrompt);
    },

    async getRandomPack(
      _mode: GameMode,
      _packId?: string
    ): Promise<readonly TriviaPromptPublic[]> {
      void _mode;
      void _packId;
      return prompts.map(toPublicPrompt);
    },

    async getPromptById(promptId: string): Promise<TriviaPromptPublic | null> {
      const prompt = promptIndexById.get(promptId);
      return prompt ? toPublicPrompt(prompt) : null;
    },

    async evaluateAnswer(
      submission: AnswerSubmission
    ): Promise<AnswerEvaluationResult> {
      const prompt = promptIndexById.get(submission.promptId);
      const normalizedInput = normalizeAnswerText(submission.rawInput);
      const evaluatedAtIso = new Date().toISOString();

      if (!prompt || normalizedInput.length === 0) {
        return {
          promptId: submission.promptId,
          promptIndex: submission.promptIndex,
          isCorrect: false,
          normalizedInput,
          matchedCanonicalName: null,
          outcome: "miss",
          basePoints: 0,
          skinBonusPoints: 0,
          totalPoints: 0,
          communityPickPercentage: null,
          animationId: selectDeterministicAnimationId(
            "miss",
            submission.promptIndex
          ),
          timedOut: normalizedInput.length === 0,
          evaluatedAtIso,
        };
      }

      const matched = prompt.answers.find((answer) => {
        if (normalizeAnswerText(answer.canonicalName) === normalizedInput) {
          return true;
        }
        return answer.aliases.some(
          (alias) => normalizeAnswerText(alias) === normalizedInput
        );
      });

      if (!matched) {
        return {
          promptId: submission.promptId,
          promptIndex: submission.promptIndex,
          isCorrect: false,
          normalizedInput,
          matchedCanonicalName: null,
          outcome: "miss",
          basePoints: 0,
          skinBonusPoints: 0,
          totalPoints: 0,
          communityPickPercentage: null,
          animationId: selectDeterministicAnimationId(
            "miss",
            submission.promptIndex
          ),
          timedOut: false,
          evaluatedAtIso,
        };
      }

      const basePoints = GOAL_TIER_BASE_POINTS[matched.rarityTier];
      let skinBonusPoints = 0;

      if (isSkinBonusActive(submission.mode) && submission.equippedSkinId) {
        const equippedSkin = skinIndexById.get(submission.equippedSkinId) ?? null;
        const effectiveBonuses = resolveEffectiveSkinBonuses(
          submission.mode,
          equippedSkin
        );
        const scorePercentBonus = effectiveBonuses
          .filter((effect) => effect.type === "score_percent")
          .reduce((sum, effect) => sum + effect.value, 0);
        skinBonusPoints = Math.round((basePoints * scorePercentBonus) / 100);
      }

      const totalPicks = prompt.answers.reduce(
        (sum, answer) => sum + answer.pickCount,
        0
      );
      const communityPickPercentage =
        totalPicks > 0
          ? Number(((matched.pickCount / totalPicks) * 100).toFixed(1))
          : null;

      return {
        promptId: submission.promptId,
        promptIndex: submission.promptIndex,
        isCorrect: true,
        normalizedInput,
        matchedCanonicalName: matched.canonicalName,
        outcome: matched.rarityTier,
        basePoints,
        skinBonusPoints,
        totalPoints: basePoints + skinBonusPoints,
        communityPickPercentage,
        animationId: selectDeterministicAnimationId(
          matched.rarityTier,
          submission.promptIndex
        ),
        timedOut: false,
        evaluatedAtIso,
      };
    },
  };
}

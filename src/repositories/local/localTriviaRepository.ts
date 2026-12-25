import {
  GOAL_TIER_BASE_POINTS,
  getAnimationsForOutcome,
  type GameMode,
  type GoalAnimationId,
  type GoalOutcome,
} from "@/contracts/game";
import type {
  MatchHintPayload,
  MissingAnswerReportInput,
  PostMatchRareExample,
  TriviaRepository,
} from "@/contracts/repositories";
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
import { normalizeFootballText } from "@/engine/match/normalize";
import { createSafeLocalStorage, type KeyValueStore } from "./storage";
import { SKIN_ROSTER } from "./skinRoster";
import { SYNTHETIC_FIXTURE_PROMPTS } from "./syntheticFixtures";

export const LOCAL_REPORTS_STORAGE_KEY = "fk_reports";

export interface StoredMissingAnswerReport extends MissingAnswerReportInput {
  readonly submittedAtIso: string;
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
  prompts: readonly TriviaPromptServerRecord[] = SYNTHETIC_FIXTURE_PROMPTS,
  store: KeyValueStore = createSafeLocalStorage()
): TriviaRepository {
  const promptIndexById = new Map(prompts.map((p) => [p.id, p]));
  const skinIndexById = new Map(SKIN_ROSTER.map((s) => [s.id, s]));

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
      const normalizedInput = normalizeFootballText(submission.rawInput);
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
        if (normalizeFootballText(answer.canonicalName) === normalizedInput) {
          return true;
        }
        return answer.aliases.some(
          (alias) => normalizeFootballText(alias) === normalizedInput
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

    async requestHint(
      _matchId: string,
      promptId: string
    ): Promise<MatchHintPayload | null> {
      void _matchId;
      const prompt = promptIndexById.get(promptId);
      if (!prompt || !prompt.hintMetadataAvailable || prompt.answers.length === 0) {
        return null;
      }

      // Pick the highest pickCount answer so the hint narrows the field without pointing at a rare answer.
      let mostPicked = prompt.answers[0]!;
      for (let i = 1; i < prompt.answers.length; i += 1) {
        const candidate = prompt.answers[i]!;
        if (candidate.pickCount > mostPicked.pickCount) {
          mostPicked = candidate;
        }
      }

      const country = mostPicked.hintCountry?.trim();
      if (country && country.length > 0) {
        return { kind: "country", value: country };
      }

      const era = mostPicked.hintEra?.trim();
      if (era && era.length > 0) {
        return { kind: "era", value: era };
      }

      return null;
    },

    async reportMissingAnswer(input: MissingAnswerReportInput): Promise<void> {
      const answer = input.answer.trim();
      if (answer.length === 0) {
        return;
      }

      let existing: StoredMissingAnswerReport[] = [];
      const raw = store.getItem(LOCAL_REPORTS_STORAGE_KEY);
      if (raw) {
        try {
          const parsed: unknown = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            existing = parsed as StoredMissingAnswerReport[];
          }
        } catch {
          existing = [];
        }
      }

      const entry: StoredMissingAnswerReport = {
        matchId: input.matchId,
        promptId: input.promptId,
        answer,
        note: input.note.trim(),
        submittedAtIso: new Date().toISOString(),
      };

      store.setItem(
        LOCAL_REPORTS_STORAGE_KEY,
        JSON.stringify([...existing, entry])
      );
    },

    async getPostMatchRareExamples(
      mode: GameMode,
      promptIds: readonly string[]
    ): Promise<Readonly<Record<string, PostMatchRareExample>>> {
      // Anti-spoiler invariant (PO decision O5): strictly hidden in Daily Challenge.
      if (mode === "daily") {
        return {};
      }

      const examples: Record<string, PostMatchRareExample> = {};
      for (const promptId of promptIds) {
        const prompt = promptIndexById.get(promptId);
        if (!prompt || prompt.answers.length === 0) {
          continue;
        }

        let rarest = prompt.answers[0]!;
        for (let i = 1; i < prompt.answers.length; i += 1) {
          const candidate = prompt.answers[i]!;
          const candidatePts = GOAL_TIER_BASE_POINTS[candidate.rarityTier];
          const rarestPts = GOAL_TIER_BASE_POINTS[rarest.rarityTier];
          if (
            candidatePts > rarestPts ||
            (candidatePts === rarestPts && candidate.pickCount < rarest.pickCount)
          ) {
            rarest = candidate;
          }
        }

        examples[promptId] = {
          canonicalName: rarest.canonicalName,
          tier: rarest.rarityTier,
        };
      }

      return examples;
    },
  };
}

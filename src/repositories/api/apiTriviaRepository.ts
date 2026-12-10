import type { GameMode } from "@/contracts/game";
import type {
  MatchHintPayload,
  MissingAnswerReportInput,
  PostMatchRareExample,
  TriviaRepository,
} from "@/contracts/repositories";
import type {
  AnswerEvaluationResult,
  AnswerSubmission,
  TriviaPromptPublic,
} from "@/contracts/trivia";
import {
  apiRequest,
  getDefaultApiSessionBridge,
  makeEvaluatedPromptKey,
  makePromptListKey,
  type ApiClientOptions,
  type ApiMatchSessionBridge,
} from "./apiClient";

export interface ApiTriviaRepositoryOptions extends ApiClientOptions {
  readonly bridge?: ApiMatchSessionBridge;
}

interface CreateMatchPackPayload {
  readonly matchId: string;
  readonly prompts: readonly TriviaPromptPublic[];
}

interface HintApiResponse {
  readonly hint: MatchHintPayload | null;
}

export function createApiTriviaRepository(
  options: ApiTriviaRepositoryOptions = {}
): TriviaRepository {
  const bridge = options.bridge ?? getDefaultApiSessionBridge();

  function cachePrompts(prompts: readonly TriviaPromptPublic[]): void {
    for (const prompt of prompts) {
      bridge.promptsById.set(prompt.id, prompt);
    }
  }

  return {
    async getDailyPack(
      dailyDateUtc: string
    ): Promise<readonly TriviaPromptPublic[]> {
      const data = await apiRequest<CreateMatchPackPayload>(
        "/api/matches",
        {
          method: "POST",
          body: JSON.stringify({
            mode: "daily",
            dailyDateUtc,
          }),
        },
        options
      );
      cachePrompts(data.prompts);
      return data.prompts;
    },

    async getRandomPack(
      mode: GameMode,
      packId?: string
    ): Promise<readonly TriviaPromptPublic[]> {
      const data = await apiRequest<CreateMatchPackPayload>(
        "/api/matches",
        {
          method: "POST",
          body: JSON.stringify({
            mode,
            packId,
          }),
        },
        options
      );
      cachePrompts(data.prompts);
      return data.prompts;
    },

    async getPromptById(promptId: string): Promise<TriviaPromptPublic | null> {
      return bridge.promptsById.get(promptId) ?? null;
    },

    async evaluateAnswer(
      submission: AnswerSubmission
    ): Promise<AnswerEvaluationResult> {
      const evaluation = await apiRequest<AnswerEvaluationResult>(
        `/api/matches/${encodeURIComponent(submission.matchId)}/answer`,
        {
          method: "POST",
          body: JSON.stringify({
            promptId: submission.promptId,
            rawInput: submission.rawInput,
            timedOut: false,
          }),
        },
        options
      );

      bridge.evaluatedPromptKeys.add(
        makeEvaluatedPromptKey(submission.matchId, evaluation.promptIndex)
      );
      return evaluation;
    },

    async requestHint(
      matchId: string,
      promptId: string
    ): Promise<MatchHintPayload | null> {
      const data = await apiRequest<HintApiResponse>(
        `/api/matches/${encodeURIComponent(matchId)}/hint`,
        {
          method: "POST",
          body: JSON.stringify({ promptId }),
        },
        options
      );
      return data.hint;
    },

    async reportMissingAnswer(input: MissingAnswerReportInput): Promise<void> {
      const trimmedAnswer = input.answer.trim();
      if (trimmedAnswer.length === 0) {
        return;
      }
      await apiRequest<{ readonly ok: true }>(
        "/api/reports",
        {
          method: "POST",
          body: JSON.stringify({
            matchId: input.matchId,
            promptId: input.promptId,
            answer: trimmedAnswer,
            note: input.note.trim(),
          }),
        },
        options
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

      const key = makePromptListKey(promptIds);
      const cached = bridge.rareExamplesByPromptKey.get(key);
      if (cached) {
        return cached;
      }

      const matchId = bridge.matchIdByPromptKey.get(key);
      if (!matchId) {
        return {};
      }

      const inFlight = bridge.completionPromisesByMatchId.get(matchId);
      if (inFlight) {
        const completed = await inFlight;
        return completed.rareExamples;
      }

      return {};
    },
  };
}

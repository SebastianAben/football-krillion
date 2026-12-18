import type { GameMode } from "@/contracts/game";
import type {
  DailyStatus,
  MatchRepository,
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
import { getDeviceId } from "@/repositories/local/deviceId";
import {
  apiRequest,
  getDefaultApiSessionBridge,
  getMatchClientHeaders,
  makeEvaluatedPromptKey,
  makePromptListKey,
  type ApiClientOptions,
  type ApiMatchSessionBridge,
} from "./apiClient";
import { createApiMatchRepository } from "./apiMatchRepository";

export interface ApiTriviaRepositoryOptions extends ApiClientOptions {
  readonly bridge?: ApiMatchSessionBridge;
}

export interface ApiDailyStatus extends DailyStatus {
  readonly serverNowMs?: number;
}

export interface ApiTriviaRepository extends TriviaRepository {
  createMatch: MatchRepository["createMatch"];
  getDailyStatus(clientId?: string): Promise<ApiDailyStatus>;
}

interface HintApiResponse {
  readonly hint: MatchHintPayload | null;
}

export function createApiTriviaRepository(
  options: ApiTriviaRepositoryOptions = {}
): ApiTriviaRepository {
  const bridge = options.bridge ?? getDefaultApiSessionBridge();
  const { createMatch } = createApiMatchRepository({ ...options, bridge });

  return {
    createMatch,

    async getDailyStatus(clientId) {
      const deviceId = clientId ?? getDeviceId();
      const query = deviceId === null
        ? ""
        : `?${new URLSearchParams({ clientId: deviceId })}`;
      let serverNowMs = NaN;
      const status = await apiRequest<DailyStatus>(
        `/api/matches/daily-status${query}`,
        { method: "GET" },
        options,
        (response) => {
          serverNowMs = Date.parse(response.headers.get("date") ?? "");
        }
      );
      return Number.isFinite(serverNowMs) ? { ...status, serverNowMs } : status;
    },

    async getDailyPack(
      dailyDateUtc: string
    ): Promise<readonly TriviaPromptPublic[]> {
      // This starts today's attempt. The lobby uses getDailyStatus instead.
      return (await createMatch({
        mode: "daily", theme: "matchday", equippedSkinId: null, clientDailyDateUtc: dailyDateUtc,
      })).prompts;
    },

    async getRandomPack(
      mode: GameMode,
      packId?: string
    ): Promise<readonly TriviaPromptPublic[]> {
      return (await createMatch({ mode, theme: "matchday", equippedSkinId: null, packId })).prompts;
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
          headers: getMatchClientHeaders(bridge, submission.matchId),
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
          headers: getMatchClientHeaders(bridge, matchId),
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
          headers: getMatchClientHeaders(bridge, input.matchId),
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

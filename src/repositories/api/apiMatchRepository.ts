import type { GameMode, ThemeId } from "@/contracts/game";
import type {
  CompleteMatchOptions,
  CreateMatchInput,
  MatchRepository,
} from "@/contracts/repositories";
import type {
  AnswerEvaluationResult,
  MatchState,
  MatchSummary,
  TriviaPromptPublic,
} from "@/contracts/trivia";
import { getDeviceId } from "@/repositories/local/deviceId";
import {
  ApiRequestError,
  apiRequest,
  getDefaultApiSessionBridge,
  getMatchClientHeaders,
  makeEvaluatedPromptKey,
  makePromptListKey,
  type ApiClientOptions,
  type ApiMatchSessionBridge,
  type CompletedMatchBundle,
  type ServerMatchTiming,
} from "./apiClient";

export interface ApiMatchRepositoryOptions extends ApiClientOptions {
  readonly bridge?: ApiMatchSessionBridge;
}

interface CreateMatchApiResponse {
  readonly matchId: string;
  readonly mode: GameMode;
  readonly theme: ThemeId;
  readonly equippedSkinId: string | null;
  readonly skinBonusActive: boolean;
  readonly prompts: readonly TriviaPromptPublic[];
  readonly currentPromptIndex: number;
  readonly totalPrompts: number;
  readonly previewEndsAtIso: string;
  readonly answerDeadlineIso: string;
  readonly answerDurationMs: number;
  readonly dailyDateUtc: string | null;
  readonly dailyNumber: number | null;
  readonly nextResetAtUtcIso: string | null;
  readonly startedAtIso: string;
}

export interface AdvanceMatchPromptResponse extends ServerMatchTiming {
  readonly matchId: string;
}

export interface ApiMatchRepository extends MatchRepository {
  advancePrompt(
    matchId: string,
    fromPromptIndex?: number
  ): Promise<AdvanceMatchPromptResponse>;
  getMatchTiming(matchId: string): ServerMatchTiming | null;
}

export function createApiMatchRepository(
  options: ApiMatchRepositoryOptions = {}
): ApiMatchRepository {
  const bridge = options.bridge ?? getDefaultApiSessionBridge();

  return {
    async createMatch(input: CreateMatchInput): Promise<MatchState> {
      const clientId = input.clientId ?? getDeviceId() ?? undefined;
      const created = await apiRequest<CreateMatchApiResponse>(
        "/api/matches",
        {
          method: "POST",
          body: JSON.stringify({
            mode: input.mode,
            theme: input.theme,
            equippedSkinId: input.equippedSkinId,
            clientId,
            clientDailyDateUtc: input.mode === "daily"
              ? input.clientDailyDateUtc ?? input.dailyDateUtc
              : undefined,
            recentPromptIds: input.mode === "casual" ? input.recentPromptIds : undefined,
            packId: input.packId,
          }),
        },
        options
      );

      if (clientId) {
        bridge.clientIdsByMatchId.set(created.matchId, clientId);
      }
      for (const prompt of created.prompts) {
        bridge.promptsById.set(prompt.id, prompt);
      }

      const promptKey = makePromptListKey(created.prompts.map((p) => p.id));
      bridge.matchIdByPromptKey.set(promptKey, created.matchId);
      bridge.timingsByMatchId.set(created.matchId, {
        currentPromptIndex: created.currentPromptIndex,
        previewEndsAtIso: created.previewEndsAtIso,
        answerDeadlineIso: created.answerDeadlineIso,
        answerDurationMs: created.answerDurationMs,
      });

      const matchState: MatchState = {
        matchId: created.matchId,
        mode: created.mode,
        theme: created.theme,
        phase: "preview",
        currentPromptIndex: created.currentPromptIndex,
        totalPrompts: created.totalPrompts,
        prompts: created.prompts,
        results: [],
        equippedSkinId: created.equippedSkinId,
        skinBonusActive: created.skinBonusActive,
        baseScore: 0,
        skinBonusScore: 0,
        totalScore: 0,
        dailyDateUtc: created.dailyDateUtc,
        dailyNumber: created.dailyNumber,
        nextResetAtUtcIso: created.nextResetAtUtcIso,
        startedAtIso: created.startedAtIso,
        promptStartedAtIso: created.startedAtIso,
        completedAtIso: null,
      };

      bridge.matchesById.set(created.matchId, matchState);
      return matchState;
    },

    async getMatch(matchId: string): Promise<MatchState | null> {
      try {
        const state = await apiRequest<MatchState>(
          `/api/matches/${encodeURIComponent(matchId)}`,
          { method: "GET", headers: getMatchClientHeaders(bridge, matchId) },
          options
        );
        bridge.matchesById.set(matchId, state);
        return state;
      } catch (error) {
        if (error instanceof ApiRequestError && error.status === 404) {
          return null;
        }
        throw error;
      }
    },

    async advancePrompt(
      matchId: string,
      fromPromptIndex?: number
    ): Promise<AdvanceMatchPromptResponse> {
      const advanced = await apiRequest<AdvanceMatchPromptResponse>(
        `/api/matches/${encodeURIComponent(matchId)}/advance`,
        {
          method: "POST",
          headers: getMatchClientHeaders(bridge, matchId),
          body:
            fromPromptIndex !== undefined
              ? JSON.stringify({ fromPromptIndex })
              : undefined,
        },
        options
      );

      bridge.timingsByMatchId.set(matchId, {
        currentPromptIndex: advanced.currentPromptIndex,
        previewEndsAtIso: advanced.previewEndsAtIso,
        answerDeadlineIso: advanced.answerDeadlineIso,
        answerDurationMs: advanced.answerDurationMs,
      });

      const cached = bridge.matchesById.get(matchId);
      if (cached) {
        bridge.matchesById.set(matchId, {
          ...cached,
          phase: "preview",
          currentPromptIndex: advanced.currentPromptIndex,
        });
      }

      return advanced;
    },

    getMatchTiming(matchId: string): ServerMatchTiming | null {
      return bridge.timingsByMatchId.get(matchId) ?? null;
    },

    async recordAnswerResult(
      matchId: string,
      result: AnswerEvaluationResult
    ): Promise<MatchState> {
      const evalKey = makeEvaluatedPromptKey(matchId, result.promptIndex);

      // Sync client-detected timeouts to the authoritative server if not already evaluated.
      if (result.timedOut && !bridge.evaluatedPromptKeys.has(evalKey)) {
        try {
          await apiRequest<AnswerEvaluationResult>(
            `/api/matches/${encodeURIComponent(matchId)}/answer`,
            {
              method: "POST",
              headers: getMatchClientHeaders(bridge, matchId),
              body: JSON.stringify({
                promptId: result.promptId,
                rawInput: result.normalizedInput,
                timedOut: true,
                animationId: result.animationId,
              }),
            },
            options
          );
          bridge.evaluatedPromptKeys.add(evalKey);
        } catch (error) {
          if (
            error instanceof ApiRequestError &&
            error.status === 409 &&
            (error.code === "PROMPT_ALREADY_ANSWERED" ||
              error.code === "MATCH_COMPLETED")
          ) {
            bridge.evaluatedPromptKeys.add(evalKey);
          } else {
            throw error;
          }
        }
      }

      const cached = bridge.matchesById.get(matchId);
      if (cached) {
        const alreadyRecorded = cached.results.some(
          (r) => r.promptIndex === result.promptIndex
        );
        const nextResults = alreadyRecorded
          ? cached.results
          : [...cached.results, result];
        const baseScore = nextResults.reduce((sum, r) => sum + r.basePoints, 0);
        const skinBonusScore = nextResults.reduce(
          (sum, r) => sum + r.skinBonusPoints,
          0
        );
        const updated: MatchState = {
          ...cached,
          phase: "celebrating",
          results: nextResults,
          baseScore,
          skinBonusScore,
          totalScore: baseScore + skinBonusScore,
        };
        bridge.matchesById.set(matchId, updated);
        return updated;
      }

      const fetched = await this.getMatch(matchId);
      if (!fetched) {
        throw new Error(`Match not found: ${matchId}`);
      }
      return fetched;
    },

    async completeMatch(matchId: string, completion?: CompleteMatchOptions): Promise<MatchSummary> {
      let promise = bridge.completionPromisesByMatchId.get(matchId);
      if (!promise) {
        promise = apiRequest<CompletedMatchBundle>(
          `/api/matches/${encodeURIComponent(matchId)}/complete`,
          {
            method: "POST",
            headers: getMatchClientHeaders(bridge, matchId),
            body: completion ? JSON.stringify(completion) : undefined,
          },
          options
        ).then((bundle) => {
          const cached = bridge.matchesById.get(matchId);
          if (cached) {
            const promptKey = makePromptListKey(
              cached.prompts.map((p) => p.id)
            );
            bridge.rareExamplesByPromptKey.set(promptKey, bundle.rareExamples);
            bridge.matchesById.set(matchId, {
              ...cached,
              phase: "summary",
              results: bundle.summary.results,
              completedAtIso: bundle.summary.completedAtIso,
              baseScore: bundle.summary.baseScore,
              skinBonusScore: bundle.summary.skinBonusScore,
              totalScore: bundle.summary.totalScore,
            });
          }
          return bundle;
        });

        bridge.completionPromisesByMatchId.set(matchId, promise);
        promise.catch(() => {
          bridge.completionPromisesByMatchId.delete(matchId);
        });
      }

      const completed = await promise;
      return completed.summary;
    },

    async listRecentMatches(limit = 5): Promise<readonly MatchSummary[]> {
      const safeLimit = Math.max(0, Math.min(50, Math.floor(limit)));
      const query = new URLSearchParams({ limit: String(safeLimit) });
      const clientId = getDeviceId();
      if (clientId) query.set("clientId", clientId);
      const data = await apiRequest<{ readonly matches: readonly MatchSummary[] }>(
        `/api/matches?${query}`,
        { method: "GET" },
        options
      );
      return data.matches;
    },
  };
}

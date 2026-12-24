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
  forgetOldMatches,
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
  readonly serverNowIso?: string;
  readonly previewEndsAtIso: string;
  readonly answerDeadlineIso: string;
  readonly answerDurationMs: number;
  readonly dailyDateUtc: string | null;
  readonly dailyNumber: number | null;
  readonly nextResetAtUtcIso: string | null;
  readonly startedAtIso: string;
}

interface ResumeMatchApiResponse extends CreateMatchApiResponse {
  readonly results: readonly AnswerEvaluationResult[];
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

  function rememberMatch(
    started: CreateMatchApiResponse,
    results: readonly AnswerEvaluationResult[]
  ): MatchState {
    for (const prompt of started.prompts) {
      bridge.promptsById.set(prompt.id, prompt);
    }
    const promptKey = makePromptListKey(started.prompts.map((p) => p.id));
    bridge.matchIdByPromptKey.set(promptKey, started.matchId);
    bridge.timingsByMatchId.set(started.matchId, {
      currentPromptIndex: started.currentPromptIndex,
      serverNowIso: started.serverNowIso,
      previewEndsAtIso: started.previewEndsAtIso,
      answerDeadlineIso: started.answerDeadlineIso,
      answerDurationMs: started.answerDurationMs,
    });

    const baseScore = results.reduce((sum, r) => sum + r.basePoints, 0);
    const skinBonusScore = results.reduce((sum, r) => sum + r.skinBonusPoints, 0);
    const matchState: MatchState = {
      matchId: started.matchId,
      mode: started.mode,
      theme: started.theme,
      phase: "preview",
      currentPromptIndex: started.currentPromptIndex,
      totalPrompts: started.totalPrompts,
      prompts: started.prompts,
      results,
      equippedSkinId: started.equippedSkinId,
      skinBonusActive: started.skinBonusActive,
      baseScore,
      skinBonusScore,
      totalScore: baseScore + skinBonusScore,
      dailyDateUtc: started.dailyDateUtc,
      dailyNumber: started.dailyNumber,
      nextResetAtUtcIso: started.nextResetAtUtcIso,
      startedAtIso: started.startedAtIso,
      promptStartedAtIso: started.startedAtIso,
      completedAtIso: null,
    };
    bridge.matchesById.set(started.matchId, matchState);
    forgetOldMatches(bridge);
    return matchState;
  }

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
      return rememberMatch(created, []);
    },

    async resumeMatch(matchId: string): Promise<MatchState> {
      const resumed = await apiRequest<ResumeMatchApiResponse>(
        `/api/matches/${encodeURIComponent(matchId)}/resume`,
        {
          method: "POST",
          headers: getMatchClientHeaders(bridge, matchId),
          body: "{}",
        },
        options
      );
      for (const result of resumed.results) {
        bridge.evaluatedPromptKeys.add(makeEvaluatedPromptKey(matchId, result.promptIndex));
      }
      return rememberMatch(resumed, resumed.results);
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
          body: JSON.stringify({ fromPromptIndex }),
        },
        options
      );

      bridge.timingsByMatchId.set(matchId, {
        currentPromptIndex: advanced.currentPromptIndex,
        serverNowIso: advanced.serverNowIso,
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
            body: JSON.stringify(completion ?? {}),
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

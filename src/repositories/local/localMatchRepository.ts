import { getAnimationsForOutcome, MATCH_CONFIG } from "@/contracts/game";
import type {
  CreateMatchInput,
  MatchRepository,
  TriviaRepository,
} from "@/contracts/repositories";
import { isSkinBonusActive } from "@/contracts/skins";
import type {
  AnswerEvaluationResult,
  MatchState,
  MatchSummary,
} from "@/contracts/trivia";
import { calculateKrillCoinsReward } from "@/engine/match/casualBonus";
import { createLocalTriviaRepository } from "./localTriviaRepository";
import { createSafeLocalStorage, type KeyValueStore } from "./storage";
import { SKIN_ROSTER } from "./skinRoster";

export const LOCAL_RECENT_MATCHES_STORAGE_KEY =
  "football_krillion:recent_matches:v1";

const COMPLETED_MATCH_STORAGE_PREFIX = "football_krillion:completed_local_match:v1:";
const MAX_STORED_RECENT_MATCHES = 20;
const MISS_ANIMATIONS = getAnimationsForOutcome("miss");

function padForfeitResults(
  match: MatchState,
  evaluatedAtIso: string
): readonly AnswerEvaluationResult[] {
  const resultsByIndex = new Map(match.results.map((result) => [result.promptIndex, result]));
  return match.prompts.map((prompt, promptIndex) =>
    resultsByIndex.get(promptIndex) ?? {
      promptId: prompt.id,
      promptIndex,
      isCorrect: false,
      normalizedInput: "",
      matchedCanonicalName: null,
      outcome: "miss",
      basePoints: 0,
      skinBonusPoints: 0,
      totalPoints: 0,
      communityPickPercentage: null,
      animationId: MISS_ANIMATIONS[promptIndex % MISS_ANIMATIONS.length]!.id,
      timedOut: true,
      evaluatedAtIso,
    }
  );
}

function generateLocalMatchId(mode: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `local-${mode}-${Date.now()}-${rand}`;
}

export function createLocalMatchRepository(
  triviaRepo: TriviaRepository = createLocalTriviaRepository(),
  store: KeyValueStore = createSafeLocalStorage()
): MatchRepository {
  const activeMatches = new Map<string, MatchState>();
  const skinIndexById = new Map(SKIN_ROSTER.map((s) => [s.id, s]));

  function readRecentMatches(): MatchSummary[] {
    const raw = store.getItem(LOCAL_RECENT_MATCHES_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    try {
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed)
        ? (parsed as (MatchSummary | null)[]).filter(
            (item): item is MatchSummary =>
              typeof item?.matchId === "string" &&
              typeof item.completedAtIso === "string" &&
              Array.isArray(item.results)
          )
        : [];
    } catch {
      return [];
    }
  }

  function saveRecentMatch(summary: MatchSummary): void {
    const existing = readRecentMatches().filter(
      (item) => item && item.matchId !== summary.matchId
    );
    const next = [summary, ...existing].slice(0, MAX_STORED_RECENT_MATCHES);
    store.setItem(LOCAL_RECENT_MATCHES_STORAGE_KEY, JSON.stringify(next));
  }

  function readCompletedSummary(matchId: string): MatchSummary | undefined {
    const raw = store.getItem(COMPLETED_MATCH_STORAGE_PREFIX + matchId);
    if (raw) {
      try {
        const summary = JSON.parse(raw) as MatchSummary | null;
        if (summary?.matchId === matchId) {
          return summary;
        }
      } catch {
        // Try the recent matches cache if this copy is unreadable.
      }
    }
    return readRecentMatches().find((item) => item?.matchId === matchId);
  }

  return {
    async createMatch(input: CreateMatchInput): Promise<MatchState> {
      const nowIso = new Date().toISOString();
      const dailyDateUtc =
        input.mode === "daily"
          ? input.dailyDateUtc ?? nowIso.slice(0, 10)
          : null;

      const prompts =
        input.mode === "daily" && dailyDateUtc
          ? await triviaRepo.getDailyPack(dailyDateUtc)
          : await triviaRepo.getRandomPack(input.mode, input.packId);

      const matchId = generateLocalMatchId(input.mode);
      const state: MatchState = {
        matchId,
        mode: input.mode,
        theme: input.theme,
        phase: "preview",
        currentPromptIndex: 0,
        totalPrompts: prompts.length,
        prompts,
        results: [],
        equippedSkinId: input.equippedSkinId,
        skinBonusActive: isSkinBonusActive(input.mode),
        baseScore: 0,
        skinBonusScore: 0,
        totalScore: 0,
        dailyDateUtc,
        startedAtIso: nowIso,
        promptStartedAtIso: nowIso,
        completedAtIso: null,
      };

      activeMatches.set(matchId, state);
      return state;
    },

    async getMatch(matchId: string): Promise<MatchState | null> {
      return activeMatches.get(matchId) ?? null;
    },

    async recordAnswerResult(
      matchId: string,
      result: AnswerEvaluationResult
    ): Promise<MatchState> {
      const existing = activeMatches.get(matchId);
      if (!existing) {
        throw new Error(`Match not found: ${matchId}`);
      }

      const alreadyRecorded = existing.results.some(
        (r) => r.promptIndex === result.promptIndex
      );
      if (alreadyRecorded || existing.phase === "summary") {
        return existing;
      }

      const nextResults = [...existing.results, result];
      const baseScore = nextResults.reduce((sum, r) => sum + r.basePoints, 0);
      const skinBonusScore = nextResults.reduce(
        (sum, r) => sum + r.skinBonusPoints,
        0
      );

      const updated: MatchState = {
        ...existing,
        phase: "celebrating",
        results: nextResults,
        baseScore,
        skinBonusScore,
        totalScore: baseScore + skinBonusScore,
      };
      activeMatches.set(matchId, updated);
      return updated;
    },

    async completeMatch(matchId, options): Promise<MatchSummary> {
      const previous = readCompletedSummary(matchId);
      if (previous) {
        return previous;
      }

      const existing = activeMatches.get(matchId);
      if (!existing) {
        throw new Error(`Match not found: ${matchId}`);
      }

      const forfeit = options?.forfeit === true;
      if (!forfeit && existing.results.length !== existing.totalPrompts) {
        throw new Error(`Complete all ${existing.totalPrompts} prompts before finishing the match.`);
      }

      const equippedSkin = existing.equippedSkinId
        ? skinIndexById.get(existing.equippedSkinId) ?? null
        : null;
      const completedAllPrompts =
        !forfeit && existing.results.length === existing.totalPrompts;
      const hasSubmittedAnswer = existing.results.some((result) => !result.timedOut);
      const krillCoins = calculateKrillCoinsReward(
        existing.mode,
        existing.baseScore,
        equippedSkin,
        { completedAllPrompts, hasSubmittedAnswer }
      );
      const forfeitedWithoutAnswers = forfeit && (
        existing.mode === "daily"
          ? existing.results.every((result) => result.timedOut)
          : existing.results.length === 0
      );
      const krillCoinsEarned = forfeitedWithoutAnswers ? 0 : krillCoins.totalCoins;
      const krillCoinsDailyBonus =
        !forfeitedWithoutAnswers && krillCoins.dailyBonusCoins > 0
          ? krillCoins.dailyBonusCoins
          : undefined;
      const completedAtIso = new Date().toISOString();
      const results = forfeit ? padForfeitResults(existing, completedAtIso) : existing.results;

      const summary: MatchSummary = {
        matchId: existing.matchId,
        mode: existing.mode,
        totalPrompts: existing.totalPrompts,
        correctCount: results.filter((r) => r.isCorrect).length,
        baseScore: existing.baseScore,
        skinBonusScore: existing.skinBonusScore,
        totalScore: existing.totalScore,
        maxBaseScore:
          existing.totalPrompts * MATCH_CONFIG.maxBasePointsPerPrompt,
        skinBonusActive: existing.skinBonusActive,
        equippedSkinId: existing.equippedSkinId,
        krillCoinsEarned,
        ...(krillCoinsDailyBonus !== undefined ? { krillCoinsDailyBonus } : {}),
        ...(!forfeitedWithoutAnswers && krillCoins.skinBonusCoins > 0
          ? { krillCoinsSkinBonus: krillCoins.skinBonusCoins }
          : {}),
        ...(forfeitedWithoutAnswers ? { forfeitedWithoutAnswers } : {}),
        gachaTicketsEarned: 0,
        results,
        dailyDateUtc: existing.dailyDateUtc,
        completedAtIso,
      };

      saveRecentMatch(summary);
      store.setItem(COMPLETED_MATCH_STORAGE_PREFIX + matchId, JSON.stringify(summary));
      activeMatches.set(matchId, {
        ...existing,
        phase: "summary",
        results,
        completedAtIso,
      });
      return summary;
    },

    async listRecentMatches(limit = 5): Promise<readonly MatchSummary[]> {
      const safeLimit = Math.max(0, Math.floor(limit));
      return readRecentMatches().slice(0, safeLimit);
    },
  };
}

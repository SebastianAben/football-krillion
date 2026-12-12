import { randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import {
  getDailyNumber,
  getNextUtcMidnightMs,
  getUtcDateKey,
  isUtcDateKey,
} from "@/contracts/daily";
import {
  GOAL_OUTCOME_BASE_POINTS,
  GOAL_TIER_BASE_POINTS,
  MATCH_CONFIG,
  THEME_IDS,
  type GameMode,
  type ThemeId,
} from "@/contracts/game";
import {
  DEVICE_ID_PATTERN,
  type CompleteMatchOptions,
  type DailyStatus,
  type MatchHintPayload,
  type MissingAnswerReportInput,
  type PostMatchRareExample,
} from "@/contracts/repositories";
import { isSkinBonusActive, type SkinDefinition } from "@/contracts/skins";
import type {
  AnswerEvaluationResult,
  MatchPhase,
  MatchState,
  MatchSummary,
  PromptCategory,
  TriviaPromptPublic,
} from "@/contracts/trivia";
import {
  createAnimationSelectorState,
  selectNextGoalAnimation,
  type AnimationSelectorState,
} from "@/engine/match/animationSelector";
import {
  applyRarityUpgradeIfAvailable,
  calculateKrillCoinsReward,
  calculateScoreBreakdown,
  getEffectiveAnswerDurationMs,
  hasAvailableMatchHint,
} from "@/engine/match/casualBonus";
import {
  normalizeFootballText,
  type AutocompleteEntity,
} from "@/engine/match/normalize";
import { SYNTHETIC_FIXTURE_SKINS } from "@/repositories/local/syntheticFixtures";
import {
  isGameMode,
  loadCuratedDataset,
  toClientAutocompleteEntity,
  toPublicTriviaPrompt,
  type CuratedPromptRecord,
  type LoadedTriviaDataset,
} from "./datasetLoader";

const THEME_SET = new Set<string>(THEME_IDS);
const MAX_STORED_RECENT_MATCHES = 50;
const MAX_STORED_ACTIVE_MATCHES = 500;
const PREVIEW_CLOCK_TOLERANCE_MS = 500;
const SERVICE_VERSION = 2;

export type TriviaServiceStatusCode = 400 | 403 | 404 | 409 | 413;

export class TriviaServiceError extends Error {
  readonly statusCode: TriviaServiceStatusCode;
  readonly code: string;

  constructor(
    statusCode: TriviaServiceStatusCode,
    code: string,
    message: string,
    readonly details?: Readonly<Record<string, unknown>>
  ) {
    super(message);
    this.name = "TriviaServiceError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface StoredServerMatch {
  readonly matchId: string;
  readonly clientId: string | null;
  readonly mode: GameMode;
  readonly theme: ThemeId;
  readonly equippedSkinId: string | null;
  readonly skinBonusActive: boolean;
  readonly promptIds: readonly string[];
  readonly currentPromptIndex: number;
  readonly promptStartedAtMs: number;
  readonly previewEndsAtMs: number;
  readonly answerDeadlineMs: number;
  readonly answerDurationMs: number;
  readonly hintUsed: boolean;
  readonly rarityUpgradeUsed: boolean;
  readonly animationSelector: AnimationSelectorState;
  readonly results: readonly AnswerEvaluationResult[];
  readonly baseScore: number;
  readonly skinBonusScore: number;
  readonly totalScore: number;
  readonly dailyDateUtc: string | null;
  readonly startedAtIso: string;
  readonly completedAtIso: string | null;
  readonly summary: MatchSummary | null;
}

export interface StoredServerMissingAnswerReport {
  readonly id: string;
  readonly matchId: string;
  readonly promptId: string;
  readonly submittedAnswer: string;
  readonly note: string;
  readonly createdAtIso: string;
}

export interface ServerTriviaStore {
  getMatch(matchId: string): StoredServerMatch | null;
  saveMatch(match: StoredServerMatch): void;
  getDailyAttempt(clientId: string, dailyDateUtc: string): DailyStatus["attempt"];
  listRecentPromptIds(
    clientId: string,
    mode: "casual",
    matchCount: number
  ): readonly string[];
  listCompletedSummaries(clientId: string, limit?: number): readonly MatchSummary[];
  getPickCount(
    promptId: string,
    normalizedCanonical: string,
    baseline: number
  ): number;
  incrementPickCount(
    promptId: string,
    normalizedCanonical: string,
    baseline: number
  ): number;
  saveMissingAnswerReport(report: StoredServerMissingAnswerReport): void;
  listMissingAnswerReports(): readonly StoredServerMissingAnswerReport[];
}

interface LocalPersistedState {
  readonly matches: Record<string, StoredServerMatch>;
  readonly pickCounts: Record<string, number>;
  readonly reports: StoredServerMissingAnswerReport[];
}

export interface CreateLocalServerStoreOptions {
  /**
   * Path to local JSON persistence file (defaults to `.data/local-state.json`
   * outside test runs; set `null` for pure in-memory store).
   */
  readonly persistFilePath?: string | null;
}

function makePickKey(promptId: string, normalizedCanonical: string): string {
  return `${promptId}::${normalizedCanonical}`;
}

function resolveDefaultPersistPath(): string | null {
  if (process.env.NODE_ENV === "test" || process.env.VITEST) {
    return null;
  }
  return join(process.cwd(), ".data", "local-state.json");
}

/**
 * Local-first server store backed by in-memory maps + optional atomic JSON file
 * persistence (`.data/local-state.json`). Designed behind `ServerTriviaStore`
 * so PostgreSQL/Drizzle persistence plugs in cleanly when DATABASE_URL is active.
 */
export function createLocalServerStore(
  options: CreateLocalServerStoreOptions = {}
): ServerTriviaStore {
  const persistFilePath =
    options.persistFilePath === undefined
      ? resolveDefaultPersistPath()
      : options.persistFilePath;

  const matchesMap = new Map<string, StoredServerMatch>();
  const pickCountsMap = new Map<string, number>();
  const reportsList: StoredServerMissingAnswerReport[] = [];

  if (persistFilePath && existsSync(persistFilePath)) {
    try {
      const raw = readFileSync(persistFilePath, "utf-8");
      const parsed = JSON.parse(raw) as Partial<LocalPersistedState>;
      if (parsed.matches && typeof parsed.matches === "object") {
        for (const [id, match] of Object.entries(parsed.matches)) {
          if (match && typeof match === "object" && match.matchId === id) {
            matchesMap.set(id, { ...match, clientId: match.clientId ?? null });
          }
        }
      }
      if (parsed.pickCounts && typeof parsed.pickCounts === "object") {
        for (const [key, count] of Object.entries(parsed.pickCounts)) {
          if (typeof count === "number" && Number.isFinite(count) && count >= 0) {
            pickCountsMap.set(key, Math.floor(count));
          }
        }
      }
      if (Array.isArray(parsed.reports)) {
        for (const report of parsed.reports) {
          if (report && typeof report === "object" && typeof report.id === "string") {
            reportsList.push(report);
          }
        }
      }
    } catch {
      // Corrupt local dev state should not crash server startup; start fresh.
    }
  }

  function persistToDisk(): void {
    if (!persistFilePath) {
      return;
    }
    try {
      mkdirSync(dirname(persistFilePath), { recursive: true });
      const payload: LocalPersistedState = {
        matches: Object.fromEntries(matchesMap.entries()),
        pickCounts: Object.fromEntries(pickCountsMap.entries()),
        reports: reportsList,
      };
      const tmpPath = `${persistFilePath}.${process.pid}.${Date.now()}.tmp`;
      writeFileSync(tmpPath, JSON.stringify(payload, null, 2), "utf-8");
      renameSync(tmpPath, persistFilePath);
    } catch {
      // Non-fatal in read-only or ephemeral containers; in-memory state remains authoritative.
    }
  }

  function pruneOldMatchesIfNeeded(referenceDateUtc: string): void {
    if (matchesMap.size <= MAX_STORED_ACTIVE_MATCHES) {
      return;
    }
    // Keep today's device attempts recoverable, even after heavy Casual traffic.
    const entries = [...matchesMap.values()].filter(
      (match) => !match.clientId || !match.dailyDateUtc || match.dailyDateUtc < referenceDateUtc
    );
    const excess = entries.length - MAX_STORED_ACTIVE_MATCHES;
    if (excess > 0) {
      entries.sort((a, b) => a.startedAtIso.localeCompare(b.startedAtIso));
      for (const oldest of entries.slice(0, excess)) {
        matchesMap.delete(oldest.matchId);
      }
    }
  }

  return {
    getMatch(matchId: string): StoredServerMatch | null {
      return matchesMap.get(matchId) ?? null;
    },

    saveMatch(match: StoredServerMatch): void {
      matchesMap.set(match.matchId, match);
      pruneOldMatchesIfNeeded((match.completedAtIso ?? match.startedAtIso).slice(0, 10));
      persistToDisk();
    },

    getDailyAttempt(clientId, dailyDateUtc) {
      for (const match of matchesMap.values()) {
        if (
          match.mode === "daily" &&
          match.clientId === clientId &&
          match.dailyDateUtc === dailyDateUtc
        ) {
          return { matchId: match.matchId, summary: match.summary };
        }
      }
      return null;
    },

    listRecentPromptIds(clientId, mode, matchCount) {
      return [...matchesMap.values()].reverse()
        .filter((match) => match.clientId === clientId && match.mode === mode)
        .slice(0, matchCount)
        .flatMap((match) => match.promptIds);
    },

    listCompletedSummaries(clientId, limit = 5): readonly MatchSummary[] {
      const safeLimit = Math.max(
        0,
        Math.min(MAX_STORED_RECENT_MATCHES, Math.floor(limit))
      );
      if (safeLimit === 0) {
        return [];
      }
      const completed: MatchSummary[] = [];
      for (const match of matchesMap.values()) {
        if (match.clientId === clientId && match.summary) {
          completed.push(match.summary);
        }
      }
      completed.sort((a, b) =>
        b.completedAtIso.localeCompare(a.completedAtIso)
      );
      return completed.slice(0, safeLimit);
    },

    getPickCount(
      promptId: string,
      normalizedCanonical: string,
      baseline: number
    ): number {
      const key = makePickKey(promptId, normalizedCanonical);
      const stored = pickCountsMap.get(key);
      return stored !== undefined ? stored : Math.max(0, baseline);
    },

    incrementPickCount(
      promptId: string,
      normalizedCanonical: string,
      baseline: number
    ): number {
      const key = makePickKey(promptId, normalizedCanonical);
      const current = pickCountsMap.get(key) ?? Math.max(0, baseline);
      const next = current + 1;
      pickCountsMap.set(key, next);
      persistToDisk();
      return next;
    },

    saveMissingAnswerReport(report: StoredServerMissingAnswerReport): void {
      reportsList.push(report);
      persistToDisk();
    },

    listMissingAnswerReports(): readonly StoredServerMissingAnswerReport[] {
      return [...reportsList];
    },
  };
}

/**
 * Deterministic 32-bit FNV-1a hash + Mulberry32 PRNG for Daily Challenge packs.
 */
function hashSeedString(seed: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy;
}

function isFestivePrompt(prompt: CuratedPromptRecord): boolean {
  return (
    prompt.festivePool === true ||
    prompt.category === "christmas_special" ||
    prompt.packId.toLowerCase().includes("christmas") ||
    prompt.packId.toLowerCase().includes("festive")
  );
}

function getDailyClockInfo(nowMs: number): Omit<DailyStatus, "attempt"> {
  const serverDailyDateUtc = getUtcDateKey(nowMs);
  return {
    serverDailyDateUtc,
    dailyNumber: getDailyNumber(serverDailyDateUtc),
    nextResetAtUtcIso: new Date(getNextUtcMidnightMs(nowMs)).toISOString(),
  };
}

export function parseOptionalClientId(value: unknown): string | null {
  if (value === undefined) {
    return null;
  }
  if (typeof value !== "string" || !DEVICE_ID_PATTERN.test(value)) {
    throw new TriviaServiceError(400, "INVALID_CLIENT_ID", "clientId must be a device UUID.");
  }
  return value.toLowerCase();
}

function computeCommunityPickPercentage(
  pickCount: number,
  totalPicks: number
): number | null {
  if (totalPicks <= 0 || pickCount <= 0) {
    return null;
  }
  const rawPct = (pickCount / totalPicks) * 100;
  if (rawPct > 0 && rawPct < 0.1) {
    // Preserve sub-0.1% signal so UI renders "Picked by under 0.1% of players"
    return 0.05;
  }
  return Number(rawPct.toFixed(1));
}

export interface CreateServerMatchInput {
  readonly mode: GameMode;
  readonly theme?: ThemeId;
  readonly equippedSkinId?: string | null;
  readonly dailyDateUtc?: string | null;
  readonly clientDailyDateUtc?: string | null;
  readonly clientId?: string;
  readonly recentPromptIds?: readonly string[];
  readonly packId?: string;
}

export interface CreateServerMatchResponse {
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

export interface AdvancePromptResponse {
  readonly matchId: string;
  readonly currentPromptIndex: number;
  readonly previewEndsAtIso: string;
  readonly answerDeadlineIso: string;
  readonly answerDurationMs: number;
}

export interface EvaluateServerAnswerInput {
  readonly promptId: string;
  readonly rawInput: string;
  readonly timedOut?: boolean;
}

export interface CompleteServerMatchResponse {
  readonly summary: MatchSummary;
  readonly rareExamples: Readonly<Record<string, PostMatchRareExample>>;
}

export interface ServerEntitiesResponse {
  readonly entities: readonly AutocompleteEntity[];
  readonly isSyntheticFallback: boolean;
}

export interface ServerTriviaService {
  getEntities(category?: PromptCategory): ServerEntitiesResponse;
  getDailyPack(dailyDateUtc: string): readonly TriviaPromptPublic[];
  getDailyStatus(clientId?: string): DailyStatus;
  getPromptById(promptId: string): TriviaPromptPublic | null;
  createMatch(input: CreateServerMatchInput): CreateServerMatchResponse;
  getMatchPublicState(matchId: string, clientId?: string): MatchState | null;
  listRecentMatches(limit?: number, clientId?: string): readonly MatchSummary[];
  advancePrompt(matchId: string, clientId?: string): AdvancePromptResponse;
  evaluateAnswer(
    matchId: string,
    input: EvaluateServerAnswerInput,
    clientId?: string
  ): AnswerEvaluationResult;
  requestHint(matchId: string, promptId: string, clientId?: string): MatchHintPayload | null;
  getPostMatchRareExamples(
    mode: GameMode,
    promptIds: readonly string[]
  ): Readonly<Record<string, PostMatchRareExample>>;
  completeMatch(matchId: string, options?: CompleteMatchOptions, clientId?: string): CompleteServerMatchResponse;
  reportMissingAnswer(input: MissingAnswerReportInput): {
    readonly ok: true;
    readonly id: string;
  };
}

export interface CreateServerTriviaServiceOptions {
  readonly dataset?: LoadedTriviaDataset;
  readonly store?: ServerTriviaStore;
  readonly skins?: readonly SkinDefinition[];
  readonly now?: Date | (() => number);
  readonly rng?: () => number;
}

export function createServerTriviaService(
  options: CreateServerTriviaServiceOptions = {}
): ServerTriviaService {
  const dataset = options.dataset ?? loadCuratedDataset();
  const store = options.store ?? createLocalServerStore();
  const skins = options.skins ?? SYNTHETIC_FIXTURE_SKINS;
  const injectedClock = options.now;
  const now = typeof injectedClock === "function"
    ? injectedClock
    : () => injectedClock?.getTime() ?? Date.now();
  const rng = options.rng ?? (() => Math.random());

  const promptById = new Map(dataset.prompts.map((p) => [p.id, p]));
  const skinById = new Map(skins.map((s) => [s.id, s]));

  function resolveSkin(skinId: string | null): SkinDefinition | null {
    if (!skinId) {
      return null;
    }
    return skinById.get(skinId) ?? null;
  }

  function selectDailyPrompts(dailyDateUtc: string): readonly CuratedPromptRecord[] {
    const targetCount = Math.min(
      MATCH_CONFIG.promptsPerMatch,
      dataset.prompts.length
    );

    // 1. Honor any explicitly scheduled prompts for this exact UTC date first.
    const scheduled = dataset.prompts
      .filter((p) => p.scheduledDate === dailyDateUtc)
      .sort((a, b) => a.id.localeCompare(b.id, "en"));

    if (scheduled.length >= targetCount) {
      return scheduled.slice(0, targetCount);
    }

    const chosen: CuratedPromptRecord[] = [...scheduled];
    const chosenIds = new Set(chosen.map((p) => p.id));

    const dailyPool = dataset.prompts.filter(
      (p) => !chosenIds.has(p.id) && p.modePools.includes("daily")
    );
    const fallbackPool = dataset.prompts.filter((p) => !chosenIds.has(p.id));
    const effectivePool =
      dailyPool.length >= targetCount - chosen.length ? dailyPool : fallbackPool;

    // Sort canonically before deterministic shuffle so ordering never depends on file layout.
    const canonicalSorted = [...effectivePool].sort((a, b) =>
      a.id.localeCompare(b.id, "en")
    );
    const seededRng = createMulberry32(
      hashSeedString(`fk-daily-v1:${dailyDateUtc}`)
    );
    const shuffled = shuffleWithRng(canonicalSorted, seededRng);

    // Prefer category variety when selecting from a large pool.
    const usedCategories = new Set(chosen.map((p) => p.category));
    const remaining: CuratedPromptRecord[] = [];
    for (const candidate of shuffled) {
      if (chosen.length >= targetCount) {
        break;
      }
      if (!usedCategories.has(candidate.category)) {
        chosen.push(candidate);
        usedCategories.add(candidate.category);
      } else {
        remaining.push(candidate);
      }
    }

    for (const candidate of remaining) {
      if (chosen.length >= targetCount) {
        break;
      }
      chosen.push(candidate);
    }

    return chosen;
  }

  function selectPoolPrompts(
    mode: Exclude<GameMode, "daily">,
    theme: ThemeId,
    packId: string | undefined,
    clientId: string | null,
    recentPromptIds: readonly string[] = []
  ): readonly CuratedPromptRecord[] {
    const targetCount = Math.min(
      MATCH_CONFIG.promptsPerMatch,
      dataset.prompts.length
    );
    const modePool = dataset.prompts.filter((p) => p.modePools.includes(mode));
    const effectivePool = modePool.length >= targetCount ? modePool : dataset.prompts;
    const history = mode === "casual" && clientId
      ? store.listRecentPromptIds(clientId, "casual", 2)
      : [];
    const clientHistory = mode === "casual"
      ? recentPromptIds.slice(0, 2 * MATCH_CONFIG.promptsPerMatch)
      : [];
    const excluded = new Set([...history, ...clientHistory]);
    const lastMatch = new Set(
      (history.length > 0 ? history : clientHistory).slice(0, MATCH_CONFIG.promptsPerMatch)
    );
    // Fill from the least recently played groups first, even when no group can fill the pack.
    const fresh = effectivePool.filter((prompt) => !excluded.has(prompt.id));
    const previous = effectivePool.filter(
      (prompt) => excluded.has(prompt.id) && !lastMatch.has(prompt.id)
    );
    const latest = effectivePool.filter((prompt) => lastMatch.has(prompt.id));

    const chosen: CuratedPromptRecord[] = [];
    const normalizedPack = packId?.trim().toLowerCase();
    for (const group of [fresh, previous, latest]) {
      if (chosen.length >= targetCount) {
        break;
      }
      const remainingCount = targetCount - chosen.length;
      let preferred: CuratedPromptRecord[] = [];
      if (normalizedPack) {
        preferred = shuffleWithRng(group.filter(
          (prompt) => prompt.packId.toLowerCase() === normalizedPack ||
            (normalizedPack === "christmas" && isFestivePrompt(prompt))
        ), rng).slice(0, remainingCount);
      } else if (theme === "christmas") {
        const festiveSlots = Math.max(0, 3 - chosen.filter(isFestivePrompt).length);
        preferred = shuffleWithRng(group.filter(isFestivePrompt), rng)
          .slice(0, Math.min(festiveSlots, remainingCount));
      }
      const preferredIds = new Set(preferred.map(({ id }) => id));
      const rest = shuffleWithRng(group.filter(({ id }) => !preferredIds.has(id)), rng);
      chosen.push(...preferred, ...rest.slice(0, remainingCount - preferred.length));
    }

    // Shuffle final selection so festive prompts aren't always prompts 1..3
    return shuffleWithRng(chosen, rng);
  }

  function requireMatch(matchId: string): StoredServerMatch {
    const match = store.getMatch(matchId);
    if (!match) {
      throw new TriviaServiceError(
        404,
        "MATCH_NOT_FOUND",
        `Match "${matchId}" was not found.`
      );
    }
    return match;
  }

  function assertMatchAccess(match: StoredServerMatch, clientId?: string): void {
    const allowed = match.clientId
      ? match.clientId === clientId?.toLowerCase()
      : match.mode !== "daily";
    if (!allowed) {
      throw new TriviaServiceError(403, "FORBIDDEN", "This device cannot access the match.");
    }
  }

  function buildMiss(
    promptId: string,
    promptIndex: number,
    animationSelector: AnimationSelectorState,
    evaluatedAtIso: string,
    normalizedInput = "",
    timedOut = true
  ) {
    const { animation, nextState } = selectNextGoalAnimation(animationSelector, "miss", rng);
    const result: AnswerEvaluationResult = {
      promptId,
      promptIndex,
      isCorrect: false,
      normalizedInput,
      matchedCanonicalName: null,
      outcome: "miss",
      basePoints: 0,
      skinBonusPoints: 0,
      totalPoints: 0,
      communityPickPercentage: null,
      animationId: animation.id,
      timedOut,
      evaluatedAtIso,
    };
    return { result, nextState };
  }

  function getPostMatchRareExamples(
    mode: GameMode,
    promptIds: readonly string[]
  ): Readonly<Record<string, PostMatchRareExample>> {
    // Anti-spoiler invariant (PO decision O5): strictly hidden in Daily Challenge.
    if (mode === "daily") {
      return {};
    }

    const examples: Record<string, PostMatchRareExample> = {};
    for (const promptId of promptIds) {
      const prompt = promptById.get(promptId);
      if (!prompt || prompt.answers.length === 0) {
        continue;
      }

      let rarest = prompt.answers[0]!;
      let rarestPicks = store.getPickCount(
        prompt.id,
        rarest.normalizedCanonical,
        rarest.pickCount
      );

      for (let i = 1; i < prompt.answers.length; i += 1) {
        const candidate = prompt.answers[i]!;
        const candidatePts = GOAL_TIER_BASE_POINTS[candidate.rarityTier];
        const rarestPts = GOAL_TIER_BASE_POINTS[rarest.rarityTier];
        const candidatePicks = store.getPickCount(
          prompt.id,
          candidate.normalizedCanonical,
          candidate.pickCount
        );
        if (
          candidatePts > rarestPts ||
          (candidatePts === rarestPts && candidatePicks < rarestPicks)
        ) {
          rarest = candidate;
          rarestPicks = candidatePicks;
        }
      }

      examples[promptId] = {
        canonicalName: rarest.canonicalName,
        tier: rarest.rarityTier,
      };
    }

    return examples;
  }

  function toPublicMatchState(match: StoredServerMatch): MatchState {
    const prompts = match.promptIds
      .map((id) => promptById.get(id))
      .filter((p): p is CuratedPromptRecord => p !== undefined)
      .map(toPublicTriviaPrompt);

    let phase: MatchPhase = "preview";
    if (match.completedAtIso) {
      phase = "summary";
    } else if (match.results.length > match.currentPromptIndex) {
      phase = "celebrating";
    } else if (now() >= match.previewEndsAtMs) {
      phase = "answering";
    }

    return {
      matchId: match.matchId,
      mode: match.mode,
      theme: match.theme,
      phase,
      currentPromptIndex: match.currentPromptIndex,
      totalPrompts: match.promptIds.length,
      prompts,
      results: match.results,
      equippedSkinId: match.equippedSkinId,
      skinBonusActive: match.skinBonusActive,
      baseScore: match.baseScore,
      skinBonusScore: match.skinBonusScore,
      totalScore: match.totalScore,
      dailyDateUtc: match.dailyDateUtc,
      dailyNumber: match.dailyDateUtc ? getDailyNumber(match.dailyDateUtc) : null,
      nextResetAtUtcIso: match.dailyDateUtc
        ? new Date(getNextUtcMidnightMs(Date.parse(match.startedAtIso))).toISOString()
        : null,
      startedAtIso: match.startedAtIso,
      promptStartedAtIso: new Date(match.promptStartedAtMs).toISOString(),
      completedAtIso: match.completedAtIso,
    };
  }

  return {
    getEntities(category?: PromptCategory): ServerEntitiesResponse {
      const filtered = category
        ? dataset.entities.filter((e) => e.category === category)
        : dataset.entities;
      return {
        entities: filtered.map(toClientAutocompleteEntity),
        isSyntheticFallback: dataset.isSyntheticFallback,
      };
    },

    getDailyPack(dailyDateUtc: string): readonly TriviaPromptPublic[] {
      if (!isUtcDateKey(dailyDateUtc)) {
        throw new TriviaServiceError(
          400,
          "INVALID_DAILY_DATE",
          "dailyDateUtc must be a valid YYYY-MM-DD UTC date."
        );
      }
      return selectDailyPrompts(dailyDateUtc).map(toPublicTriviaPrompt);
    },

    getDailyStatus(clientId): DailyStatus {
      const deviceId = parseOptionalClientId(clientId);
      const clock = getDailyClockInfo(now());
      return {
        ...clock,
        attempt: deviceId ? store.getDailyAttempt(deviceId, clock.serverDailyDateUtc) : null,
      };
    },

    getPromptById(promptId: string): TriviaPromptPublic | null {
      const prompt = promptById.get(promptId);
      return prompt ? toPublicTriviaPrompt(prompt) : null;
    },

    createMatch(input: CreateServerMatchInput): CreateServerMatchResponse {
      if (!isGameMode(input.mode)) {
        throw new TriviaServiceError(
          400,
          "INVALID_MODE",
          `Unsupported game mode "${String(input.mode)}".`
        );
      }

      const theme: ThemeId = input.theme ?? "matchday";
      if (!THEME_SET.has(theme)) {
        throw new TriviaServiceError(
          400,
          "INVALID_THEME",
          `Unsupported theme "${String(theme)}".`
        );
      }

      const nowMs = now();
      const clientId = parseOptionalClientId(
        input.mode === "daily" && input.clientId?.trim() === "" ? undefined : input.clientId
      );
      const dailyClock = input.mode === "daily" ? getDailyClockInfo(nowMs) : null;
      const dailyDateUtc = dailyClock?.serverDailyDateUtc ?? null;
      if (dailyClock) {
        if (!clientId) {
          throw new TriviaServiceError(
            400, "CLIENT_ID_REQUIRED", "A clientId is required to start a Daily Challenge."
          );
        }
        const requestedDate = input.clientDailyDateUtc ?? input.dailyDateUtc;
        if (requestedDate != null && !isUtcDateKey(requestedDate)) {
          throw new TriviaServiceError(
            400,
            "INVALID_DAILY_DATE",
            "dailyDateUtc must be a valid YYYY-MM-DD UTC date."
          );
        }
        if (requestedDate != null && requestedDate !== dailyClock.serverDailyDateUtc) {
          throw new TriviaServiceError(
            409,
            "DAILY_DATE_ROLLED",
            "A new Daily just started. Refreshing…",
            { serverDailyDateUtc: dailyClock.serverDailyDateUtc }
          );
        }
        // Guest device IDs prevent accidental replays. Accounts will enforce the lock by user ID.
        const existing = store.getDailyAttempt(clientId, dailyClock.serverDailyDateUtc);
        if (existing) {
          throw new TriviaServiceError(
            409,
            "DAILY_ALREADY_PLAYED",
            "You've already played today's Daily.",
            {
              existingMatchId: existing.matchId,
              ...(existing.summary ? { summary: existing.summary } : {}),
            }
          );
        }
      }

      const selectedPrompts =
        input.mode === "daily" && dailyDateUtc
          ? selectDailyPrompts(dailyDateUtc)
          : selectPoolPrompts(
              input.mode as Exclude<GameMode, "daily">,
              theme,
              input.packId,
              clientId,
              input.recentPromptIds
            );

      if (selectedPrompts.length === 0) {
        throw new TriviaServiceError(
          409,
          "NO_PROMPTS_AVAILABLE",
          "No trivia prompts are available to start a match."
        );
      }

      const equippedSkinId = input.equippedSkinId ?? null;
      const equippedSkin = resolveSkin(equippedSkinId);
      const skinBonusActive = isSkinBonusActive(input.mode);
      const answerDurationMs = getEffectiveAnswerDurationMs(
        input.mode,
        equippedSkin
      );

      const previewEndsAtMs = nowMs + MATCH_CONFIG.previewDurationMs;
      const answerDeadlineMs = previewEndsAtMs + answerDurationMs;
      const startedAtIso = new Date(nowMs).toISOString();
      const matchId = `fk-${input.mode}-${randomUUID()}`;

      const stored: StoredServerMatch = {
        matchId,
        clientId,
        mode: input.mode,
        theme,
        equippedSkinId,
        skinBonusActive,
        promptIds: selectedPrompts.map((p) => p.id),
        currentPromptIndex: 0,
        promptStartedAtMs: nowMs,
        previewEndsAtMs,
        answerDeadlineMs,
        answerDurationMs,
        hintUsed: false,
        rarityUpgradeUsed: false,
        animationSelector: createAnimationSelectorState(),
        results: [],
        baseScore: 0,
        skinBonusScore: 0,
        totalScore: 0,
        dailyDateUtc,
        startedAtIso,
        completedAtIso: null,
        summary: null,
      };

      store.saveMatch(stored);

      return {
        matchId,
        mode: stored.mode,
        theme: stored.theme,
        equippedSkinId: stored.equippedSkinId,
        skinBonusActive: stored.skinBonusActive,
        prompts: selectedPrompts.map(toPublicTriviaPrompt),
        currentPromptIndex: 0,
        totalPrompts: selectedPrompts.length,
        previewEndsAtIso: new Date(previewEndsAtMs).toISOString(),
        answerDeadlineIso: new Date(answerDeadlineMs).toISOString(),
        answerDurationMs,
        dailyDateUtc,
        dailyNumber: dailyClock?.dailyNumber ?? null,
        nextResetAtUtcIso: dailyClock?.nextResetAtUtcIso ?? null,
        startedAtIso,
      };
    },

    getMatchPublicState(matchId, clientId): MatchState | null {
      const match = store.getMatch(matchId);
      if (!match) return null;
      assertMatchAccess(match, clientId);
      return toPublicMatchState(match);
    },

    listRecentMatches(limit = 5, clientId): readonly MatchSummary[] {
      const deviceId = clientId?.trim() ? parseOptionalClientId(clientId) : null;
      return deviceId ? store.listCompletedSummaries(deviceId, limit) : [];
    },

    advancePrompt(matchId, clientId): AdvancePromptResponse {
      const match = requireMatch(matchId);
      assertMatchAccess(match, clientId);

      if (match.completedAtIso) {
        throw new TriviaServiceError(
          409,
          "MATCH_COMPLETED",
          "Cannot advance a match that is already completed."
        );
      }

      if (match.results.length <= match.currentPromptIndex) {
        throw new TriviaServiceError(
          409,
          "PROMPT_NOT_ANSWERED",
          "Current prompt must be evaluated before advancing."
        );
      }

      const nextIndex = match.currentPromptIndex + 1;
      if (nextIndex >= match.promptIds.length) {
        throw new TriviaServiceError(
          409,
          "NO_MORE_PROMPTS",
          "All prompts have been played; complete the match instead."
        );
      }

      const nowMs = now();
      const previewEndsAtMs = nowMs + MATCH_CONFIG.previewDurationMs;
      const answerDeadlineMs = previewEndsAtMs + match.answerDurationMs;

      const updated: StoredServerMatch = {
        ...match,
        currentPromptIndex: nextIndex,
        promptStartedAtMs: nowMs,
        previewEndsAtMs,
        answerDeadlineMs,
      };
      store.saveMatch(updated);

      return {
        matchId: updated.matchId,
        currentPromptIndex: updated.currentPromptIndex,
        previewEndsAtIso: new Date(previewEndsAtMs).toISOString(),
        answerDeadlineIso: new Date(answerDeadlineMs).toISOString(),
        answerDurationMs: updated.answerDurationMs,
      };
    },

    evaluateAnswer(
      matchId: string,
      input: EvaluateServerAnswerInput,
      clientId?: string
    ): AnswerEvaluationResult {
      const match = requireMatch(matchId);
      assertMatchAccess(match, clientId);

      if (match.completedAtIso) {
        throw new TriviaServiceError(
          409,
          "MATCH_COMPLETED",
          "Cannot evaluate an answer for a completed match."
        );
      }

      if (match.results.length > match.currentPromptIndex) {
        throw new TriviaServiceError(
          409,
          "PROMPT_ALREADY_ANSWERED",
          "The current prompt has already been evaluated."
        );
      }

      const expectedPromptId = match.promptIds[match.currentPromptIndex];
      if (!expectedPromptId || input.promptId !== expectedPromptId) {
        throw new TriviaServiceError(
          400,
          "PROMPT_MISMATCH",
          "Submitted promptId does not match the active prompt."
        );
      }

      const prompt = promptById.get(expectedPromptId);
      if (!prompt) {
        throw new TriviaServiceError(
          404,
          "PROMPT_NOT_FOUND",
          `Prompt "${expectedPromptId}" was not found.`
        );
      }

      const nowMs = now();
      if (nowMs < match.previewEndsAtMs - PREVIEW_CLOCK_TOLERANCE_MS) {
        throw new TriviaServiceError(409, "PREVIEW_ACTIVE", "Prompt preview is still active.");
      }
      const evaluatedAtIso = new Date(nowMs).toISOString();
      const normalizedInput = normalizeFootballText(input.rawInput);

      // Authoritative server deadline check (PRD §8: +1500ms latency tolerance).
      const serverExpired =
        nowMs > match.answerDeadlineMs + MATCH_CONFIG.serverLatencyToleranceMs;
      const clientTimedOut = Boolean(input.timedOut);

      if (serverExpired || clientTimedOut || normalizedInput.length === 0) {
        const { result, nextState } = buildMiss(
          prompt.id, match.currentPromptIndex, match.animationSelector, evaluatedAtIso, normalizedInput
        );

        store.saveMatch({
          ...match,
          animationSelector: nextState,
          results: [...match.results, result],
        });

        return result;
      }

      const matched = prompt.answers.find((answer) => {
        if (answer.normalizedCanonical === normalizedInput) {
          return true;
        }
        return answer.aliases.some(
          (alias) => normalizeFootballText(alias) === normalizedInput
        );
      });

      if (!matched) {
        const { result, nextState } = buildMiss(
          prompt.id, match.currentPromptIndex, match.animationSelector, evaluatedAtIso, normalizedInput, false
        );

        store.saveMatch({
          ...match,
          animationSelector: nextState,
          results: [...match.results, result],
        });

        return result;
      }

      // Increment server-side community pick count and compute live pick percentage.
      const updatedPickCount = store.incrementPickCount(
        prompt.id,
        matched.normalizedCanonical,
        matched.pickCount
      );
      const totalPicks = prompt.answers.reduce(
        (sum, ans) =>
          sum +
          store.getPickCount(prompt.id, ans.normalizedCanonical, ans.pickCount),
        0
      );
      const communityPickPercentage = computeCommunityPickPercentage(
        updatedPickCount,
        totalPicks
      );

      const equippedSkin = resolveSkin(match.equippedSkinId);

      // Strict Casual-only UR rarity upgrade (auto on first non-half_field goal; disabled in Daily & Ranked).
      const upgrade = applyRarityUpgradeIfAvailable(
        match.mode,
        matched.rarityTier,
        equippedSkin,
        match.rarityUpgradeUsed
      );
      const effectiveOutcome = upgrade.outcome;
      const effectiveBasePoints = GOAL_OUTCOME_BASE_POINTS[effectiveOutcome];

      // Strict Casual-only score bonus (0 in Daily & Ranked).
      const score = calculateScoreBreakdown(
        match.mode,
        effectiveBasePoints,
        equippedSkin
      );

      const { animation, nextState: nextAnimationSelector } =
        selectNextGoalAnimation(match.animationSelector, effectiveOutcome, rng);

      const result: AnswerEvaluationResult = {
        promptId: prompt.id,
        promptIndex: match.currentPromptIndex,
        isCorrect: true,
        normalizedInput,
        matchedCanonicalName: matched.canonicalName,
        outcome: effectiveOutcome,
        basePoints: score.basePoints,
        skinBonusPoints: score.skinBonusPoints,
        totalPoints: score.totalPoints,
        communityPickPercentage,
        animationId: animation.id,
        upgradedFromTier:
          isSkinBonusActive(match.mode) && upgrade.upgraded
            ? upgrade.upgradedFromTier
            : undefined,
        timedOut: false,
        evaluatedAtIso,
      };

      const nextBaseScore = match.baseScore + score.basePoints;
      const nextSkinBonusScore = match.skinBonusScore + score.skinBonusPoints;

      store.saveMatch({
        ...match,
        rarityUpgradeUsed: match.rarityUpgradeUsed || upgrade.consumedUpgrade,
        animationSelector: nextAnimationSelector,
        results: [...match.results, result],
        baseScore: nextBaseScore,
        skinBonusScore: nextSkinBonusScore,
        totalScore: nextBaseScore + nextSkinBonusScore,
      });

      return result;
    },

    requestHint(matchId, promptId, clientId): MatchHintPayload | null {
      const match = requireMatch(matchId);
      assertMatchAccess(match, clientId);

      if (match.completedAtIso) {
        throw new TriviaServiceError(
          409,
          "MATCH_COMPLETED",
          "Cannot request a hint for a completed match."
        );
      }

      const activePromptId = match.promptIds[match.currentPromptIndex];
      if (!activePromptId || promptId !== activePromptId) {
        throw new TriviaServiceError(
          400,
          "PROMPT_MISMATCH",
          "Hint requested for a prompt that is not currently active."
        );
      }

      // Integrity invariant: hints are strictly Casual-only (0 gameplay bonus in Daily & Ranked).
      if (!isSkinBonusActive(match.mode)) {
        return null;
      }

      const equippedSkin = resolveSkin(match.equippedSkinId);
      if (!hasAvailableMatchHint(match.mode, equippedSkin, match.hintUsed)) {
        return null;
      }

      const prompt = promptById.get(promptId);
      if (!prompt || !prompt.hintMetadataAvailable || prompt.answers.length === 0) {
        return null;
      }

      // Select highest pick-count answer so the hint narrows the field without spoiling rare answers.
      let mostPicked = prompt.answers[0]!;
      let mostPickedCount = store.getPickCount(
        prompt.id,
        mostPicked.normalizedCanonical,
        mostPicked.pickCount
      );
      for (let i = 1; i < prompt.answers.length; i += 1) {
        const candidate = prompt.answers[i]!;
        const candidateCount = store.getPickCount(
          prompt.id,
          candidate.normalizedCanonical,
          candidate.pickCount
        );
        if (candidateCount > mostPickedCount) {
          mostPicked = candidate;
          mostPickedCount = candidateCount;
        }
      }

      const country = mostPicked.hintCountry?.trim();
      const era = mostPicked.hintEra?.trim();
      const hintPayload: MatchHintPayload | null =
        country && country.length > 0
          ? { kind: "country", value: country }
          : era && era.length > 0
            ? { kind: "era", value: era }
            : null;

      if (!hintPayload) {
        return null;
      }

      store.saveMatch({
        ...match,
        hintUsed: true,
      });

      return hintPayload;
    },

    getPostMatchRareExamples,

    completeMatch(matchId, options = {}, clientId): CompleteServerMatchResponse {
      const match = requireMatch(matchId);
      assertMatchAccess(match, clientId);
      if (!match.summary && !options.forfeit && match.results.length !== match.promptIds.length) {
        throw new TriviaServiceError(
          409, "MATCH_INCOMPLETE", "Complete all 7 prompts before finishing the match."
        );
      }
      const rareExamples = getPostMatchRareExamples(match.mode, match.promptIds);

      if (match.summary) {
        return {
          summary: match.summary,
          rareExamples,
        };
      }

      const forfeitedWithoutAnswers = options.forfeit === true && match.results.length === 0;
      const krillCoinsEarned = forfeitedWithoutAnswers
        ? 0
        : calculateKrillCoinsReward(match.mode, match.baseScore, resolveSkin(match.equippedSkinId)).totalCoins;
      const completedAtIso = new Date(now()).toISOString();
      const results = [...match.results];
      let animationSelector = match.animationSelector;
      if (options.forfeit) {
        for (const promptId of match.promptIds.slice(results.length)) {
          const { result, nextState } = buildMiss(
            promptId, results.length, animationSelector, completedAtIso
          );
          results.push(result);
          animationSelector = nextState;
        }
      }

      const summary: MatchSummary = {
        matchId: match.matchId,
        mode: match.mode,
        totalPrompts: match.promptIds.length,
        correctCount: results.filter((r) => r.isCorrect).length,
        baseScore: match.baseScore,
        skinBonusScore: match.skinBonusScore,
        totalScore: match.totalScore,
        maxBaseScore:
          match.promptIds.length * MATCH_CONFIG.maxBasePointsPerPrompt,
        skinBonusActive: match.skinBonusActive,
        equippedSkinId: match.equippedSkinId,
        krillCoinsEarned,
        ...(forfeitedWithoutAnswers ? { forfeitedWithoutAnswers } : {}),
        gachaTicketsEarned: 0,
        results,
        dailyDateUtc: match.dailyDateUtc,
        completedAtIso,
      };

      store.saveMatch({
        ...match,
        results,
        animationSelector,
        completedAtIso,
        summary,
      });

      return {
        summary,
        rareExamples,
      };
    },

    reportMissingAnswer(input: MissingAnswerReportInput): {
      readonly ok: true;
      readonly id: string;
    } {
      const matchId = input.matchId.trim();
      const promptId = input.promptId.trim();
      const submittedAnswer = input.answer.trim();
      const note = input.note.trim();

      if (matchId.length === 0 || matchId.length > 128) {
        throw new TriviaServiceError(
          400,
          "INVALID_MATCH_ID",
          "A valid matchId is required."
        );
      }
      if (promptId.length === 0 || promptId.length > 128) {
        throw new TriviaServiceError(
          400,
          "INVALID_PROMPT_ID",
          "A valid promptId is required."
        );
      }
      if (submittedAnswer.length === 0 || submittedAnswer.length > 200) {
        throw new TriviaServiceError(
          400,
          "INVALID_ANSWER",
          "An answer between 1 and 200 characters is required."
        );
      }
      if (note.length > 1000) {
        throw new TriviaServiceError(
          400,
          "INVALID_NOTE",
          "Note must be 1000 characters or fewer."
        );
      }

      const match = requireMatch(matchId);
      if (!match.promptIds.includes(promptId)) {
        throw new TriviaServiceError(400, "PROMPT_MISMATCH", "The prompt does not belong to this match.");
      }

      const id = `rpt-${randomUUID()}`;
      store.saveMissingAnswerReport({
        id,
        matchId,
        promptId,
        submittedAnswer,
        note,
        createdAtIso: new Date(now()).toISOString(),
      });

      return { ok: true, id };
    },
  };
}

interface GlobalTriviaServiceContainer {
  __fkServerTriviaService?: ServerTriviaService & { readonly __serviceVersion: number };
}

const globalForService = globalThis as unknown as GlobalTriviaServiceContainer;

export function getServerTriviaService(): ServerTriviaService {
  const existing = globalForService.__fkServerTriviaService;
  if (existing?.__serviceVersion === SERVICE_VERSION && typeof existing.getDailyStatus === "function") {
    return existing;
  }
  const service = Object.assign(createServerTriviaService(), { __serviceVersion: SERVICE_VERSION });
  globalForService.__fkServerTriviaService = service;
  return service;
}

export function setServerTriviaServiceForTesting(
  service: ServerTriviaService | undefined
): void {
  globalForService.__fkServerTriviaService = service
    ? Object.assign(service, { __serviceVersion: SERVICE_VERSION })
    : undefined;
}

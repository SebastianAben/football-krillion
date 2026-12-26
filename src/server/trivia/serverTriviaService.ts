import { randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import {
  getDailyNumber,
  getNextUtcMidnightMs,
  getUtcDateKey,
  isUtcDateKey,
} from "@/contracts/daily";
import { GACHA_ECONOMY } from "@/contracts/gacha";
import {
  GOAL_ANIMATIONS,
  GOAL_OUTCOME_BASE_POINTS,
  GOAL_TIER_BASE_POINTS,
  MATCH_CONFIG,
  THEME_IDS,
  type GameMode,
  type GoalAnimationId,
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
import { buildMatchHint } from "@/engine/match/matchHint";
import {
  normalizeFootballText,
  type AutocompleteEntity,
} from "@/engine/match/normalize";
import { SKIN_ROSTER } from "@/repositories/local/skinRoster";
import { acquireFileLock, releaseFileLock } from "../wallet/fileLock";
import {
  TRIVIA_SERVICE_ERROR_BRAND,
  TriviaServiceError,
  isTriviaServiceError,
  type TriviaServiceStatusCode,
} from "../wallet/serviceError";
import {
  getServerWalletService,
  type PendingCoinMatch,
  type WalletService,
} from "../wallet/walletService";
import {
  isGameMode,
  loadCuratedDataset,
  toClientAutocompleteEntity,
  toPublicTriviaPrompt,
  type CuratedPromptRecord,
  type LoadedTriviaDataset,
} from "./datasetLoader";

export {
  TRIVIA_SERVICE_ERROR_BRAND,
  TriviaServiceError,
  isTriviaServiceError,
  type TriviaServiceStatusCode,
};

const THEME_SET = new Set<string>(THEME_IDS);
const MAX_STORED_RECENT_MATCHES = 50;
const MAX_STORED_ACTIVE_MATCHES = 500;
const ABANDONED_MATCH_INACTIVITY_MS = 2 * 60 * 60 * 1000;
const MAX_PRUNED_MATCH_IDS = 1_000;
const PREVIEW_CLOCK_TOLERANCE_MS = 500;
// Bump when the public shape or on-disk data changes across dev hot reloads.
const SERVICE_VERSION = 11;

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
  readonly playerSubmittedAnswer?: boolean;
  readonly animationSelector: AnimationSelectorState;
  readonly results: readonly AnswerEvaluationResult[];
  readonly baseScore: number;
  readonly skinBonusScore: number;
  readonly totalScore: number;
  readonly dailyDateUtc: string | null;
  readonly startedAtIso: string;
  readonly completedAtIso: string | null;
  readonly summary: MatchSummary | null;
  readonly coinsPending?: boolean;
  readonly spentHint?: { readonly promptId: string; readonly text: string };
  /** Quit before the last prompt: paid for its points, but not shown among the played matches. */
  readonly leftEarly?: boolean;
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
  listPendingCoinMatches(clientId: string): readonly PendingCoinMatch[];
  clearMatchCoinsPending(matchId: string): void;
  /** Matches with every prompt answered whose completion request never arrived. */
  listPlayedUnfinishedMatchIds(clientId: string): readonly string[];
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
  /** Maximum matches retained before completed history is pruned (default 500). */
  readonly maxStoredMatches?: number;
  /** Inactivity window (ms) after which abandoned in-progress matches expire (default 2h). */
  readonly abandonedMatchInactivityMs?: number;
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

function getMatchLastActivityMs(match: StoredServerMatch): number {
  let latest = Number.isFinite(match.promptStartedAtMs) ? match.promptStartedAtMs : 0;
  const startedMs = Date.parse(match.startedAtIso);
  if (Number.isFinite(startedMs)) latest = Math.max(latest, startedMs);
  if (Number.isFinite(match.answerDeadlineMs)) {
    latest = Math.max(latest, match.answerDeadlineMs);
  }
  const lastResult = match.results[match.results.length - 1];
  if (lastResult) {
    const evalMs = Date.parse(lastResult.evaluatedAtIso);
    if (Number.isFinite(evalMs)) latest = Math.max(latest, evalMs);
  }
  if (match.completedAtIso) {
    const completedMs = Date.parse(match.completedAtIso);
    if (Number.isFinite(completedMs)) latest = Math.max(latest, completedMs);
  }
  return latest;
}

/** A Daily is paid once per day, even if the file with the matches is lost; any other match once per match. */
function getMatchPayKey(match: StoredServerMatch): string {
  return match.mode === "daily" && match.dailyDateUtc ? `daily:${match.dailyDateUtc}` : match.matchId;
}

function isMoreAdvancedMatch(
  candidate: StoredServerMatch,
  existing: StoredServerMatch
): boolean {
  if (Boolean(candidate.completedAtIso) !== Boolean(existing.completedAtIso)) {
    return Boolean(candidate.completedAtIso);
  }
  if (
    candidate.completedAtIso &&
    existing.completedAtIso &&
    Boolean(candidate.coinsPending) !== Boolean(existing.coinsPending)
  ) {
    return !candidate.coinsPending;
  }
  if (candidate.results.length !== existing.results.length) {
    return candidate.results.length > existing.results.length;
  }
  if (candidate.currentPromptIndex !== existing.currentPromptIndex) {
    return candidate.currentPromptIndex > existing.currentPromptIndex;
  }
  if (candidate.hintUsed !== existing.hintUsed) {
    return candidate.hintUsed;
  }
  if (candidate.rarityUpgradeUsed !== existing.rarityUpgradeUsed) {
    return candidate.rarityUpgradeUsed;
  }
  return getMatchLastActivityMs(candidate) >= getMatchLastActivityMs(existing);
}

/**
 * Local-first dev & single-host home-server store backed by in-memory maps +
 * optional JSON file persistence (`.data/local-state.json`).
 *
 * Uses an exclusive lockfile (`<file>.lock`) with stale-lock recovery,
 * merge-on-write, and atomic temp-file rename so concurrent local instances
 * never silently clobber each other's writes.
 *
 * Production / multi-instance deployments use PostgreSQL via Drizzle
 * (`DATABASE_URL`) behind the same `ServerTriviaStore` interface.
 */
export function createLocalServerStore(
  options: CreateLocalServerStoreOptions = {}
): ServerTriviaStore {
  const persistFilePath =
    options.persistFilePath === undefined
      ? resolveDefaultPersistPath()
      : options.persistFilePath;
  const maxStoredMatches = Math.max(
    1,
    Math.floor(options.maxStoredMatches ?? MAX_STORED_ACTIVE_MATCHES)
  );
  const abandonedMatchInactivityMs = Math.max(
    1,
    Math.floor(options.abandonedMatchInactivityMs ?? ABANDONED_MATCH_INACTIVITY_MS)
  );
  const lockFilePath = persistFilePath ? `${persistFilePath}.lock` : null;

  const matchesMap = new Map<string, StoredServerMatch>();
  const pickCountsMap = new Map<string, number>();
  const reportsById = new Map<string, StoredServerMissingAnswerReport>();
  // Ids another instance may still have on disk. Bounded: an old id coming back is only pruned again.
  const prunedMatchIds = new Set<string>();

  function dropMatch(matchId: string): void {
    matchesMap.delete(matchId);
    if (!persistFilePath) return;
    prunedMatchIds.add(matchId);
    if (prunedMatchIds.size > MAX_PRUNED_MATCH_IDS) {
      prunedMatchIds.delete(prunedMatchIds.values().next().value!);
    }
  }

  let lastDiskIno = -1;
  let lastDiskMtimeMs = -1;
  let lastDiskSize = -1;

  function mergePersistedSnapshot(parsed: Partial<LocalPersistedState>): void {
    if (parsed.matches && typeof parsed.matches === "object") {
      for (const [id, rawMatch] of Object.entries(parsed.matches)) {
        if (!rawMatch || typeof rawMatch !== "object" || rawMatch.matchId !== id) {
          continue;
        }
        if (prunedMatchIds.has(id)) {
          continue;
        }
        const normalized: StoredServerMatch = {
          ...rawMatch,
          clientId: rawMatch.clientId ?? null,
          playerSubmittedAnswer:
            rawMatch.playerSubmittedAnswer ??
            (Array.isArray(rawMatch.results)
              ? rawMatch.results.some((r) => !r.timedOut)
              : false),
        };
        const existing = matchesMap.get(id);
        if (!existing || isMoreAdvancedMatch(normalized, existing)) {
          matchesMap.set(id, normalized);
        }
      }
    }
    if (parsed.pickCounts && typeof parsed.pickCounts === "object") {
      for (const [key, count] of Object.entries(parsed.pickCounts)) {
        if (typeof count === "number" && Number.isFinite(count) && count >= 0) {
          const floored = Math.floor(count);
          const existing = pickCountsMap.get(key);
          if (existing === undefined || floored > existing) {
            pickCountsMap.set(key, floored);
          }
        }
      }
    }
    if (Array.isArray(parsed.reports)) {
      for (const report of parsed.reports) {
        if (
          report &&
          typeof report === "object" &&
          typeof report.id === "string" &&
          !reportsById.has(report.id)
        ) {
          reportsById.set(report.id, report);
        }
      }
    }
  }

  function syncFromDisk(force = false): void {
    if (!persistFilePath || !existsSync(persistFilePath)) {
      return;
    }
    try {
      const stat = statSync(persistFilePath);
      if (
        !force &&
        stat.ino === lastDiskIno &&
        stat.mtimeMs === lastDiskMtimeMs &&
        stat.size === lastDiskSize
      ) {
        return;
      }
      const raw = readFileSync(persistFilePath, "utf-8");
      const parsed = JSON.parse(raw) as Partial<LocalPersistedState>;
      mergePersistedSnapshot(parsed);
      lastDiskIno = stat.ino;
      lastDiskMtimeMs = stat.mtimeMs;
      lastDiskSize = stat.size;
    } catch {
      // Corrupt or transient disk state should not crash server startup or reads.
    }
  }

  function withLockedPersist<T>(mutate: () => T): T {
    if (!persistFilePath || !lockFilePath) {
      return mutate();
    }
    const locked = acquireFileLock(lockFilePath) === "acquired";
    try {
      syncFromDisk(true);
      const result = mutate();
      if (!locked) {
        // Another instance is writing. Keep the change in memory; the next save writes it.
        return result;
      }
      try {
        mkdirSync(dirname(persistFilePath), { recursive: true });
        const payload: LocalPersistedState = {
          matches: Object.fromEntries(matchesMap.entries()),
          pickCounts: Object.fromEntries(pickCountsMap.entries()),
          reports: [...reportsById.values()],
        };
        const tmpPath = `${persistFilePath}.${process.pid}.${randomUUID()}.tmp`;
        writeFileSync(tmpPath, JSON.stringify(payload, null, 2), "utf-8");
        renameSync(tmpPath, persistFilePath);
        const stat = statSync(persistFilePath);
        lastDiskIno = stat.ino;
        lastDiskMtimeMs = stat.mtimeMs;
        lastDiskSize = stat.size;
      } catch {
        // Non-fatal in read-only or ephemeral containers; in-memory state remains authoritative.
      }
      return result;
    } finally {
      if (locked) {
        releaseFileLock(lockFilePath);
      }
    }
  }

  // Hydrate initial snapshot on startup.
  syncFromDisk(true);

  function isProtectedTodayDaily(
    match: StoredServerMatch,
    referenceDateUtc: string
  ): boolean {
    return Boolean(
      match.clientId &&
        match.mode === "daily" &&
        match.dailyDateUtc &&
        match.dailyDateUtc >= referenceDateUtc
    );
  }

  function pruneOldMatchesIfNeeded(
    referenceNowMs: number,
    referenceDateUtc: string,
    preserveMatchId?: string
  ): void {
    // 1. Expire abandoned in-progress matches via inactivity policy first.
    for (const match of [...matchesMap.values()]) {
      if (
        match.matchId === preserveMatchId ||
        match.completedAtIso !== null ||
        isProtectedTodayDaily(match, referenceDateUtc)
      ) {
        continue;
      }
      if (referenceNowMs - getMatchLastActivityMs(match) > abandonedMatchInactivityMs) {
        dropMatch(match.matchId);
      }
    }

    if (matchesMap.size <= maxStoredMatches) {
      return;
    }

    // 2. Prune completed history BEFORE touching live in-progress matches.
    const completedCandidates = [...matchesMap.values()]
      .filter(
        (match) =>
          match.matchId !== preserveMatchId &&
          match.completedAtIso !== null &&
          match.coinsPending !== true &&
          !isProtectedTodayDaily(match, referenceDateUtc)
      )
      .sort((a, b) =>
        (a.completedAtIso ?? a.startedAtIso).localeCompare(
          b.completedAtIso ?? b.startedAtIso
        )
      );

    for (const oldest of completedCandidates) {
      if (matchesMap.size <= maxStoredMatches) {
        return;
      }
      dropMatch(oldest.matchId);
    }

    if (matchesMap.size <= maxStoredMatches) {
      return;
    }

    // 3. Only if live matches alone still exceed the cap, evict least-recently-active live matches.
    const liveCandidates = [...matchesMap.values()]
      .filter(
        (match) =>
          match.matchId !== preserveMatchId &&
          match.completedAtIso === null &&
          !isProtectedTodayDaily(match, referenceDateUtc)
      )
      .sort((a, b) => getMatchLastActivityMs(a) - getMatchLastActivityMs(b));

    for (const oldestLive of liveCandidates) {
      if (matchesMap.size <= maxStoredMatches) {
        return;
      }
      dropMatch(oldestLive.matchId);
    }
  }

  return {
    getMatch(matchId: string): StoredServerMatch | null {
      syncFromDisk();
      return matchesMap.get(matchId) ?? null;
    },

    saveMatch(match: StoredServerMatch): void {
      withLockedPersist(() => {
        prunedMatchIds.delete(match.matchId);
        matchesMap.set(match.matchId, match);
        const referenceNowMs = getMatchLastActivityMs(match);
        const referenceDateUtc = (match.completedAtIso ?? match.startedAtIso).slice(0, 10);
        pruneOldMatchesIfNeeded(referenceNowMs, referenceDateUtc, match.matchId);
      });
    },

    getDailyAttempt(clientId, dailyDateUtc) {
      syncFromDisk();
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
      syncFromDisk();
      return [...matchesMap.values()]
        .filter((match) => match.clientId === clientId && match.mode === mode)
        .reverse()
        .slice(0, matchCount)
        .flatMap((match) => match.promptIds);
    },

    listCompletedSummaries(clientId, limit = 5): readonly MatchSummary[] {
      syncFromDisk();
      const safeLimit = Math.max(
        0,
        Math.min(MAX_STORED_RECENT_MATCHES, Math.floor(limit))
      );
      if (safeLimit === 0) {
        return [];
      }
      const completed: MatchSummary[] = [];
      for (const match of matchesMap.values()) {
        if (match.clientId === clientId && match.summary && !match.leftEarly) {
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
      syncFromDisk();
      const key = makePickKey(promptId, normalizedCanonical);
      const stored = pickCountsMap.get(key);
      return stored !== undefined ? stored : Math.max(0, baseline);
    },

    incrementPickCount(
      promptId: string,
      normalizedCanonical: string,
      baseline: number
    ): number {
      return withLockedPersist(() => {
        const key = makePickKey(promptId, normalizedCanonical);
        const current = pickCountsMap.get(key) ?? Math.max(0, baseline);
        const next = current + 1;
        pickCountsMap.set(key, next);
        return next;
      });
    },

    saveMissingAnswerReport(report: StoredServerMissingAnswerReport): void {
      withLockedPersist(() => {
        reportsById.set(report.id, report);
      });
    },

    listMissingAnswerReports(): readonly StoredServerMissingAnswerReport[] {
      syncFromDisk();
      return [...reportsById.values()];
    },

    listPendingCoinMatches(clientId: string): readonly PendingCoinMatch[] {
      syncFromDisk();
      const normalized = clientId.toLowerCase();
      const pending: PendingCoinMatch[] = [];
      for (const match of matchesMap.values()) {
        if (
          match.clientId === normalized &&
          match.coinsPending === true &&
          match.summary &&
          match.summary.krillCoinsEarned > 0
        ) {
          pending.push({
            matchId: match.matchId,
            coins: match.summary.krillCoinsEarned,
            payKey: getMatchPayKey(match),
          });
        }
      }
      return pending;
    },

    clearMatchCoinsPending(matchId: string): void {
      withLockedPersist(() => {
        const match = matchesMap.get(matchId);
        if (!match || !match.coinsPending) return;
        matchesMap.set(matchId, { ...match, coinsPending: false });
      });
    },

    listPlayedUnfinishedMatchIds(clientId: string): readonly string[] {
      syncFromDisk();
      const normalized = clientId.toLowerCase();
      return [...matchesMap.values()]
        .filter(
          (match) =>
            match.clientId === normalized &&
            !match.summary &&
            match.results.length === match.promptIds.length
        )
        .map((match) => match.matchId);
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
  /** The server clock when this response was built, so clients can tell how much time is left. */
  readonly serverNowIso: string;
  readonly previewEndsAtIso: string;
  readonly answerDeadlineIso: string;
  readonly answerDurationMs: number;
  readonly dailyDateUtc: string | null;
  readonly dailyNumber: number | null;
  readonly nextResetAtUtcIso: string | null;
  readonly startedAtIso: string;
}

export interface ResumeServerMatchResponse extends CreateServerMatchResponse {
  /** Every prompt already played. As long as `prompts` once the match only needs completing. */
  readonly results: readonly AnswerEvaluationResult[];
}

export interface AdvancePromptResponse {
  readonly matchId: string;
  readonly currentPromptIndex: number;
  /** The server clock when this response was built, so clients can tell how much time is left. */
  readonly serverNowIso: string;
  readonly previewEndsAtIso: string;
  readonly answerDeadlineIso: string;
  readonly answerDurationMs: number;
}

export interface AdvancePromptOptions {
  readonly fromPromptIndex?: number;
}

export interface EvaluateServerAnswerInput {
  readonly promptId: string;
  readonly rawInput: string;
  readonly timedOut?: boolean;
  readonly animationId?: string;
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
  advancePrompt(
    matchId: string,
    clientId?: string,
    options?: AdvancePromptOptions
  ): AdvancePromptResponse;
  resumeMatch(matchId: string, clientId?: string): ResumeServerMatchResponse;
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
  /** Completes and pays matches whose last request was lost on the way. */
  settlePlayedMatches(clientId: string): void;
  reportMissingAnswer(input: MissingAnswerReportInput, clientId?: string): {
    readonly ok: true;
    readonly id: string;
  };
}

export interface CreateServerTriviaServiceOptions {
  readonly dataset?: LoadedTriviaDataset;
  readonly store?: ServerTriviaStore;
  readonly wallet?: WalletService;
  readonly skins?: readonly SkinDefinition[];
  readonly now?: Date | (() => number);
  readonly rng?: () => number;
}

export function createServerTriviaService(
  options: CreateServerTriviaServiceOptions = {}
): ServerTriviaService {
  const dataset = options.dataset ?? loadCuratedDataset();
  const store = options.store ?? createLocalServerStore();
  const wallet = options.wallet;
  if (wallet) {
    wallet.attachPendingCoinsSource(store);
  }
  const skins = options.skins ?? SKIN_ROSTER;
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

  function getTodayDailyPromptIds(referenceMs = now()): ReadonlySet<string> {
    return new Set(
      selectDailyPrompts(getUtcDateKey(referenceMs)).map((prompt) => prompt.id)
    );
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
    const todayDailyIds = getTodayDailyPromptIds();
    const modePool = dataset.prompts.filter((p) => p.modePools.includes(mode));
    const nonDailyModePool = modePool.filter((p) => !todayDailyIds.has(p.id));
    const nonDailyAllPool = dataset.prompts.filter((p) => !todayDailyIds.has(p.id));
    // Anti-spoiler invariant: exclude today's Daily prompts from Casual/Ranked whenever enough non-Daily prompts exist.
    const effectivePool =
      nonDailyModePool.length >= targetCount
        ? nonDailyModePool
        : nonDailyAllPool.length >= targetCount
          ? nonDailyAllPool
          : modePool.length >= targetCount
            ? modePool
            : dataset.prompts;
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
    timedOut = true,
    preferredAnimationId?: string
  ) {
    const requestedAnim =
      preferredAnimationId && preferredAnimationId in GOAL_ANIMATIONS
        ? GOAL_ANIMATIONS[preferredAnimationId as GoalAnimationId]
        : undefined;
    const { animation, nextState } =
      requestedAnim?.outcome === "miss"
        ? {
            animation: requestedAnim,
            nextState: {
              lastVariant: requestedAnim.variant,
              lastAnimationByOutcome: {
                ...animationSelector.lastAnimationByOutcome,
                miss: requestedAnim.id,
              },
            },
          }
        : selectNextGoalAnimation(animationSelector, "miss", rng);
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

    // Second anti-spoiler guard: strip today's Daily prompts from rare examples until 00:00 UTC.
    const todayDailyIds = getTodayDailyPromptIds();
    const examples: Record<string, PostMatchRareExample> = {};
    for (const promptId of promptIds) {
      if (todayDailyIds.has(promptId)) {
        continue;
      }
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

  /** Everything a client needs to show the match's current prompt with the right clock. */
  function toStartPayload(match: StoredServerMatch, nowMs: number): CreateServerMatchResponse {
    const state = toPublicMatchState(match);
    return {
      matchId: match.matchId,
      mode: match.mode,
      theme: match.theme,
      equippedSkinId: match.equippedSkinId,
      skinBonusActive: match.skinBonusActive,
      prompts: state.prompts,
      currentPromptIndex: match.currentPromptIndex,
      totalPrompts: match.promptIds.length,
      serverNowIso: new Date(nowMs).toISOString(),
      previewEndsAtIso: new Date(match.previewEndsAtMs).toISOString(),
      answerDeadlineIso: new Date(match.answerDeadlineMs).toISOString(),
      answerDurationMs: match.answerDurationMs,
      dailyDateUtc: match.dailyDateUtc,
      dailyNumber: state.dailyNumber ?? null,
      nextResetAtUtcIso: state.nextResetAtUtcIso ?? null,
      startedAtIso: match.startedAtIso,
    };
  }

  /** Books the current prompt as "no answer" once its deadline has passed. */
  function recordExpiredPrompt(match: StoredServerMatch, nowMs: number): StoredServerMatch {
    const promptId = match.promptIds[match.currentPromptIndex];
    if (
      !promptId ||
      match.results.length > match.currentPromptIndex ||
      nowMs <= match.answerDeadlineMs + MATCH_CONFIG.serverLatencyToleranceMs
    ) {
      return match;
    }
    const { result, nextState } = buildMiss(
      promptId,
      match.currentPromptIndex,
      match.animationSelector,
      new Date(nowMs).toISOString(),
      "",
      true
    );
    return {
      ...match,
      animationSelector: nextState,
      results: [...match.results, result],
    };
  }

  function toNextPrompt(match: StoredServerMatch, nowMs: number): StoredServerMatch {
    const previewEndsAtMs = nowMs + MATCH_CONFIG.previewDurationMs;
    return {
      ...match,
      currentPromptIndex: match.currentPromptIndex + 1,
      promptStartedAtMs: nowMs,
      previewEndsAtMs,
      answerDeadlineMs: previewEndsAtMs + match.answerDurationMs,
    };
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
          if (!existing.summary) {
            throw new TriviaServiceError(
              409,
              "DAILY_IN_PROGRESS",
              "You already have today's Daily in progress.",
              {
                matchId: existing.matchId,
                existingMatchId: existing.matchId,
              }
            );
          }
          throw new TriviaServiceError(
            409,
            "DAILY_ALREADY_PLAYED",
            "You've already played today's Daily.",
            {
              matchId: existing.matchId,
              existingMatchId: existing.matchId,
              summary: existing.summary,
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

      let equippedSkinId = input.equippedSkinId ?? null;
      if (wallet) {
        if (!clientId) {
          equippedSkinId = GACHA_ECONOMY.starterSkinId;
        } else {
          try {
            const deviceWallet = wallet.getWallet(clientId);
            equippedSkinId =
              equippedSkinId &&
              deviceWallet.ownedSkinIds.includes(equippedSkinId)
                ? equippedSkinId
                : deviceWallet.equippedSkinId;
          } catch {
            equippedSkinId = GACHA_ECONOMY.starterSkinId;
          }
        }
      }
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
        playerSubmittedAnswer: false,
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

      return toStartPayload(stored, nowMs);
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

    advancePrompt(matchId, clientId, options = {}): AdvancePromptResponse {
      let match = requireMatch(matchId);
      assertMatchAccess(match, clientId);

      if (match.completedAtIso) {
        throw new TriviaServiceError(
          409,
          "MATCH_COMPLETED",
          "Cannot advance a match that is already completed."
        );
      }

      const nowMs = now();
      const toTimingResponse = (m: StoredServerMatch): AdvancePromptResponse => ({
        matchId: m.matchId,
        currentPromptIndex: m.currentPromptIndex,
        serverNowIso: new Date(nowMs).toISOString(),
        previewEndsAtIso: new Date(m.previewEndsAtMs).toISOString(),
        answerDeadlineIso: new Date(m.answerDeadlineMs).toISOString(),
        answerDurationMs: m.answerDurationMs,
      });

      // Idempotent advance retry: client sends the prompt index it is advancing from.
      if (options.fromPromptIndex !== undefined) {
        if (options.fromPromptIndex === match.currentPromptIndex - 1) {
          return toTimingResponse(match);
        }
        if (options.fromPromptIndex !== match.currentPromptIndex) {
          throw new TriviaServiceError(
            400,
            "PROMPT_MISMATCH",
            "fromPromptIndex does not match the active prompt."
          );
        }
      }

      if (match.results.length <= match.currentPromptIndex) {
        // Legacy/no-body idempotent retry while still in the newly-advanced prompt's preview window.
        if (
          options.fromPromptIndex === undefined &&
          match.currentPromptIndex > 0 &&
          nowMs < match.previewEndsAtMs
        ) {
          return toTimingResponse(match);
        }

        // Auto-record an expired timeout miss if the server deadline + tolerance has elapsed.
        match = recordExpiredPrompt(match, nowMs);
        if (match.results.length <= match.currentPromptIndex) {
          throw new TriviaServiceError(
            409,
            "PROMPT_NOT_ANSWERED",
            "Current prompt must be evaluated before advancing."
          );
        }
      }

      const nextIndex = match.currentPromptIndex + 1;
      if (nextIndex >= match.promptIds.length) {
        // Persist any auto-recorded final prompt timeout before signaling completion.
        store.saveMatch(match);
        throw new TriviaServiceError(
          409,
          "NO_MORE_PROMPTS",
          "All prompts have been played; complete the match instead."
        );
      }

      const updated = toNextPrompt(match, nowMs);
      store.saveMatch(updated);

      return toTimingResponse(updated);
    },

    resumeMatch(matchId, clientId): ResumeServerMatchResponse {
      const stored = requireMatch(matchId);
      assertMatchAccess(stored, clientId);

      if (stored.completedAtIso) {
        throw new TriviaServiceError(
          409,
          "MATCH_COMPLETED",
          "Cannot resume a match that is already completed."
        );
      }
      if (stored.mode !== "daily") {
        throw new TriviaServiceError(
          409,
          "RESUME_NOT_SUPPORTED",
          "Only the Daily Challenge can be resumed."
        );
      }

      // The clock kept running while the player was away.
      const nowMs = now();
      let match = recordExpiredPrompt(stored, nowMs);
      if (
        match.results.length > match.currentPromptIndex &&
        match.currentPromptIndex + 1 < match.promptIds.length
      ) {
        match = toNextPrompt(match, nowMs);
      }
      if (match !== stored) {
        store.saveMatch(match);
      }

      return { ...toStartPayload(match, nowMs), results: match.results };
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

      const normalizedInput = normalizeFootballText(input.rawInput);
      const clientTimedOut = Boolean(input.timedOut);

      // Idempotent retry: return the stored result when retrying the same evaluated prompt submission/timeout.
      const existingResult = match.results.find((r) => r.promptId === input.promptId);
      if (existingResult) {
        if (
          existingResult.normalizedInput === normalizedInput ||
          (existingResult.timedOut && clientTimedOut)
        ) {
          return existingResult;
        }
        throw new TriviaServiceError(
          409,
          "PROMPT_ALREADY_ANSWERED",
          "The current prompt has already been evaluated."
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

      // Authoritative server deadline check (PRD §8: +1500ms latency tolerance).
      const serverExpired =
        nowMs > match.answerDeadlineMs + MATCH_CONFIG.serverLatencyToleranceMs;
      const playerSubmitted = !clientTimedOut && normalizedInput.length > 0;
      const nextPlayerSubmittedAnswer =
        Boolean(match.playerSubmittedAnswer) || playerSubmitted;

      if (serverExpired || clientTimedOut || normalizedInput.length === 0) {
        const { result, nextState } = buildMiss(
          prompt.id,
          match.currentPromptIndex,
          match.animationSelector,
          evaluatedAtIso,
          normalizedInput,
          true,
          clientTimedOut || serverExpired ? input.animationId : undefined
        );

        store.saveMatch({
          ...match,
          playerSubmittedAnswer: nextPlayerSubmittedAnswer,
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
          prompt.id,
          match.currentPromptIndex,
          match.animationSelector,
          evaluatedAtIso,
          normalizedInput,
          false
        );

        store.saveMatch({
          ...match,
          playerSubmittedAnswer: true,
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

      // Strict Casual-only score bonus (0 in Daily & Ranked).
      const score = calculateScoreBreakdown(
        match.mode,
        GOAL_OUTCOME_BASE_POINTS[matched.rarityTier],
        equippedSkin,
        GOAL_OUTCOME_BASE_POINTS[effectiveOutcome]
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
        playerSubmittedAnswer: true,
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

      // Hints are only allowed on an unresolved prompt during the authoritative answering window.
      if (match.results.length > match.currentPromptIndex) {
        throw new TriviaServiceError(
          409,
          "PROMPT_ALREADY_ANSWERED",
          "Cannot request a hint after the prompt has been answered."
        );
      }

      const nowMs = now();
      if (nowMs < match.previewEndsAtMs - PREVIEW_CLOCK_TOLERANCE_MS) {
        throw new TriviaServiceError(
          409,
          "PREVIEW_ACTIVE",
          "Prompt preview is still active."
        );
      }
      if (nowMs > match.answerDeadlineMs + MATCH_CONFIG.serverLatencyToleranceMs) {
        throw new TriviaServiceError(
          409,
          "ANSWER_WINDOW_EXPIRED",
          "The answering window for this prompt has expired."
        );
      }

      // The answer to the first request may have been lost: the same question gets the same hint.
      if (match.spentHint?.promptId === promptId) {
        return { text: match.spentHint.text };
      }
      const equippedSkin = resolveSkin(match.equippedSkinId);
      if (!hasAvailableMatchHint(match.mode, equippedSkin, match.hintUsed)) {
        return null;
      }

      // Second anti-spoiler guard: never give a hint for a prompt in today's Daily pack.
      if (getTodayDailyPromptIds(nowMs).has(promptId)) {
        return null;
      }

      const prompt = promptById.get(promptId);
      if (!prompt || !prompt.hintMetadataAvailable || prompt.answers.length === 0) {
        return null;
      }

      const text = buildMatchHint({
        ...prompt,
        answers: prompt.answers.map((answer) => ({
          ...answer,
          pickCount: store.getPickCount(prompt.id, answer.normalizedCanonical, answer.pickCount),
        })),
      });
      if (!text) {
        return null;
      }

      store.saveMatch({
        ...match,
        hintUsed: true,
        spentHint: { promptId, text },
      });

      return { text };
    },

    getPostMatchRareExamples,

    completeMatch(matchId, options = {}, clientId): CompleteServerMatchResponse {
      let match = requireMatch(matchId);
      assertMatchAccess(match, clientId);
      // Nothing is left to give up once every prompt is answered: that is a finished match.
      const forfeit = options.forfeit === true && match.results.length < match.promptIds.length;
      const nowMs = now();

      // Auto-record the final prompt's timeout miss if its authoritative deadline + tolerance elapsed.
      if (
        !match.summary &&
        !forfeit &&
        match.results.length === match.promptIds.length - 1 &&
        match.currentPromptIndex === match.promptIds.length - 1 &&
        nowMs > match.answerDeadlineMs + MATCH_CONFIG.serverLatencyToleranceMs
      ) {
        const finalPromptId = match.promptIds[match.currentPromptIndex];
        if (finalPromptId) {
          const { result, nextState } = buildMiss(
            finalPromptId,
            match.currentPromptIndex,
            match.animationSelector,
            new Date(nowMs).toISOString(),
            "",
            true
          );
          match = {
            ...match,
            animationSelector: nextState,
            results: [...match.results, result],
          };
        }
      }

      if (!match.summary && !forfeit && match.results.length !== match.promptIds.length) {
        throw new TriviaServiceError(
          409, "MATCH_INCOMPLETE", "Complete all 7 prompts before finishing the match."
        );
      }
      const rareExamples = getPostMatchRareExamples(match.mode, match.promptIds);

      if (match.summary) {
        if (
          match.coinsPending === true &&
          wallet &&
          match.clientId &&
          match.summary.krillCoinsEarned > 0
        ) {
          try {
            wallet.creditMatchCoins(
              match.clientId,
              getMatchPayKey(match),
              match.summary.krillCoinsEarned
            );
            store.clearMatchCoinsPending(match.matchId);
          } catch {
            // Leave coinsPending set so a later retry or wallet read settles it.
          }
        }
        return {
          summary: match.summary,
          rareExamples,
        };
      }

      // Rule: a Daily where the player never submitted an answer (0 results or only timeouts) then quits = forfeit (0 coins, no streak).
      const hasSubmittedAnswer =
        match.playerSubmittedAnswer ?? match.results.some((r) => !r.timedOut);
      const forfeitedWithoutAnswers =
        forfeit && !hasSubmittedAnswer;
      const completedAllPrompts =
        !forfeit && match.results.length === match.promptIds.length;
      const coinReward = forfeitedWithoutAnswers
        ? { baseCoins: 0, dailyBonusCoins: 0, skinBonusCoins: 0, totalCoins: 0, bonusPercent: 0 }
        : calculateKrillCoinsReward(
            match.mode,
            match.baseScore,
            resolveSkin(match.equippedSkinId),
            { completedAllPrompts, hasSubmittedAnswer }
          );
      const krillCoinsEarned = coinReward.totalCoins;
      const krillCoinsDailyBonus =
        coinReward.dailyBonusCoins > 0 ? coinReward.dailyBonusCoins : undefined;
      const krillCoinsSkinBonus = coinReward.skinBonusCoins || undefined;
      const completedAtIso = new Date(nowMs).toISOString();
      const results = [...match.results];
      let animationSelector = match.animationSelector;
      if (forfeit) {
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
        ...(krillCoinsDailyBonus !== undefined ? { krillCoinsDailyBonus } : {}),
        ...(krillCoinsSkinBonus !== undefined ? { krillCoinsSkinBonus } : {}),
        ...(forfeitedWithoutAnswers ? { forfeitedWithoutAnswers } : {}),
        gachaTicketsEarned: 0,
        results,
        dailyDateUtc: match.dailyDateUtc,
        completedAtIso,
      };

      // Save first with the coins still owed: if anything stops here, the next wallet read pays them.
      const owesCoins = Boolean(wallet && match.clientId && krillCoinsEarned > 0);
      store.saveMatch({
        ...match,
        results,
        animationSelector,
        completedAtIso,
        summary,
        ...(forfeit && match.mode !== "daily" ? { leftEarly: true } : {}),
        ...(owesCoins ? { coinsPending: true } : {}),
      });
      if (owesCoins) {
        try {
          wallet!.creditMatchCoins(match.clientId!, getMatchPayKey(match), krillCoinsEarned);
          store.clearMatchCoinsPending(match.matchId);
        } catch {
          // Leave coinsPending set so a later retry or wallet read settles it.
        }
      }

      return {
        summary,
        rareExamples,
      };
    },

    settlePlayedMatches(clientId): void {
      for (const matchId of store.listPlayedUnfinishedMatchIds(clientId)) {
        this.completeMatch(matchId, {}, clientId);
      }
    },

    reportMissingAnswer(
      input: MissingAnswerReportInput,
      clientId?: string
    ): {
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
      if (submittedAnswer.length === 0 || submittedAnswer.length > MATCH_CONFIG.maxAnswerLength) {
        throw new TriviaServiceError(
          400,
          "INVALID_ANSWER",
          `An answer between 1 and ${MATCH_CONFIG.maxAnswerLength} characters is required.`
        );
      }
      if (note.length > MATCH_CONFIG.maxReportNoteLength) {
        throw new TriviaServiceError(
          400,
          "INVALID_NOTE",
          `Note must be ${MATCH_CONFIG.maxReportNoteLength} characters or fewer.`
        );
      }

      const match = requireMatch(matchId);
      assertMatchAccess(match, clientId);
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
  __fkServerTriviaStore?: ServerTriviaStore;
}

const globalForService = globalThis as unknown as GlobalTriviaServiceContainer;

export function getSharedLocalTriviaStore(): ServerTriviaStore {
  // A store from before a dev hot reload may miss newer methods.
  if (typeof globalForService.__fkServerTriviaStore?.listPlayedUnfinishedMatchIds !== "function") {
    globalForService.__fkServerTriviaStore = createLocalServerStore();
  }
  return globalForService.__fkServerTriviaStore;
}

export function getServerTriviaService(): ServerTriviaService {
  const existing = globalForService.__fkServerTriviaService;
  if (existing?.__serviceVersion === SERVICE_VERSION && typeof existing.getDailyStatus === "function") {
    return existing;
  }
  const store = getSharedLocalTriviaStore();
  // The module-level JSON cache can outlive the previous HMR singleton.
  const dataset = loadCuratedDataset({ bypassCache: true });
  const service = Object.assign(
    createServerTriviaService({
      store,
      dataset,
      wallet: getServerWalletService(),
    }),
    {
      __serviceVersion: SERVICE_VERSION,
    }
  );
  globalForService.__fkServerTriviaService = service;
  return service;
}

export function setServerTriviaServiceForTesting(
  service: ServerTriviaService | undefined
): void {
  if (!service) {
    globalForService.__fkServerTriviaService = undefined;
    globalForService.__fkServerTriviaStore = undefined;
    return;
  }
  globalForService.__fkServerTriviaService = Object.assign(service, {
    __serviceVersion: SERVICE_VERSION,
  });
}

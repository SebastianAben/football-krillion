import {
  diffUtcDays,
  formatCountdown,
  getNextUtcMidnightMs,
  isUtcDateKey,
} from "@/contracts/daily";
import { GOAL_OUTCOMES, MATCH_CONFIG, type GoalOutcome } from "@/contracts/game";
import type {
  DailyEntry,
  DailyProgress,
  DailyProgressRepository,
} from "@/contracts/repositories";
import { createSafeLocalStorage, type KeyValueStore } from "./storage";

export const LOCAL_DAILY_PROGRESS_STORAGE_KEY = "football_krillion:daily_progress:v1";
const MAX_DAILY_ENTRIES = 30;
const MAX_RECENT_CASUAL_PROMPTS = 2 * MATCH_CONFIG.promptsPerMatch;

function emptyProgress(): DailyProgress {
  return {
    version: 1,
    currentStreak: 0,
    bestStreak: 0,
    lastCompletedDateUtc: null,
    recentCasualPromptIds: [],
    completedByDateUtc: {},
  };
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isDailyEntry(value: unknown, dateUtc: string): value is DailyEntry {
  if (!value || typeof value !== "object") {
    return false;
  }
  const entry = value as Partial<DailyEntry>;
  return (
    entry.dateUtc === dateUtc &&
    entry.mode === "daily" &&
    typeof entry.matchId === "string" &&
    isNonNegativeInteger(entry.dailyNumber) &&
    isNonNegativeInteger(entry.totalScore) &&
    isNonNegativeInteger(entry.baseScore) &&
    (entry.forfeitedWithoutAnswers === undefined || typeof entry.forfeitedWithoutAnswers === "boolean") &&
    (entry.provisional === undefined || typeof entry.provisional === "boolean") &&
    typeof entry.completedAtIso === "string" &&
    Number.isFinite(Date.parse(entry.completedAtIso)) &&
    Array.isArray(entry.outcomes) &&
    entry.outcomes.length === MATCH_CONFIG.promptsPerMatch &&
    entry.outcomes.every((outcome: GoalOutcome) => GOAL_OUTCOMES.includes(outcome))
  );
}

function isZeroAnswerForfeit(entry: DailyEntry): boolean {
  return Boolean(entry.forfeitedWithoutAnswers);
}

export function applyDailyCompletion(progress: DailyProgress, entry: DailyEntry): DailyProgress {
  const existing = progress.completedByDateUtc[entry.dateUtc];

  if (existing) {
    // Allow a confirmed (non-provisional) server entry for the same matchId to replace a provisional offline entry.
    if (!existing.provisional || entry.provisional || existing.matchId !== entry.matchId) {
      return progress;
    }

    const { provisional: _dropProvisional, ...confirmedEntry } = entry;
    void _dropProvisional;
    const entries = Object.entries({
      ...progress.completedByDateUtc,
      [entry.dateUtc]: confirmedEntry,
    })
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-MAX_DAILY_ENTRIES);
    const completedByDateUtc = Object.fromEntries(entries);

    const existingCountedForStreak = !isZeroAnswerForfeit(existing);
    const confirmedCountedForStreak = !isZeroAnswerForfeit(confirmedEntry);

    // Streak already reconciled identically (both counted once, or neither counted).
    if (existingCountedForStreak === confirmedCountedForStreak) {
      return { ...progress, completedByDateUtc };
    }

    // Provisional was zero-answer forfeit (did not count), server confirmed real play -> reconcile streak ONCE.
    if (!existingCountedForStreak && confirmedCountedForStreak) {
      const elapsedDays = progress.lastCompletedDateUtc
        ? diffUtcDays(progress.lastCompletedDateUtc, confirmedEntry.dateUtc)
        : Infinity;
      const currentStreak =
        elapsedDays < 0
          ? progress.currentStreak
          : elapsedDays === 1
            ? progress.currentStreak + 1
            : 1;
      return {
        ...progress,
        currentStreak,
        bestStreak: Math.max(progress.bestStreak, currentStreak),
        lastCompletedDateUtc:
          elapsedDays < 0 ? progress.lastCompletedDateUtc : confirmedEntry.dateUtc,
        completedByDateUtc,
      };
    }

    // Provisional counted for streak, server confirmed zero-answer forfeit -> roll back that day's streak.
    if (progress.lastCompletedDateUtc === confirmedEntry.dateUtc) {
      const priorNonForfeitDates = Object.values(completedByDateUtc)
        .filter((item) => item.dateUtc < confirmedEntry.dateUtc && !isZeroAnswerForfeit(item))
        .map((item) => item.dateUtc)
        .sort();
      const prevDate = priorNonForfeitDates[priorNonForfeitDates.length - 1] ?? null;
      const rolledBackStreak =
        prevDate && diffUtcDays(prevDate, confirmedEntry.dateUtc) === 1
          ? Math.max(1, progress.currentStreak - 1)
          : 0;
      return {
        ...progress,
        currentStreak: rolledBackStreak,
        lastCompletedDateUtc: prevDate,
        completedByDateUtc,
      };
    }

    return { ...progress, completedByDateUtc };
  }

  if (entry.dateUtc === progress.lastCompletedDateUtc) {
    return progress;
  }

  const entries = Object.entries({ ...progress.completedByDateUtc, [entry.dateUtc]: entry })
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-MAX_DAILY_ENTRIES);
  const completedByDateUtc = Object.fromEntries(entries);
  if (isZeroAnswerForfeit(entry)) {
    return { ...progress, completedByDateUtc };
  }

  const elapsedDays = progress.lastCompletedDateUtc
    ? diffUtcDays(progress.lastCompletedDateUtc, entry.dateUtc)
    : Infinity;
  const currentStreak = elapsedDays < 0
    ? progress.currentStreak
    : elapsedDays === 1 ? progress.currentStreak + 1 : 1;

  return {
    ...progress,
    currentStreak,
    bestStreak: Math.max(progress.bestStreak, currentStreak),
    lastCompletedDateUtc: elapsedDays < 0 ? progress.lastCompletedDateUtc : entry.dateUtc,
    completedByDateUtc,
  };
}

export function resolveStreakForDisplay(progress: DailyProgress, todayKey: string) {
  const elapsedDays = progress.lastCompletedDateUtc
    ? diffUtcDays(progress.lastCompletedDateUtc, todayKey)
    : Infinity;
  const alive = elapsedDays === 0 || elapsedDays === 1;
  return { current: alive ? progress.currentStreak : 0, best: progress.bestStreak, alive };
}

export function formatUtcResetCountdown(nowMs: number): string {
  return formatCountdown(getNextUtcMidnightMs(nowMs) - nowMs);
}

export function createLocalDailyProgressRepository(
  store: KeyValueStore = createSafeLocalStorage()
): DailyProgressRepository {
  function readProgress(): DailyProgress {
    try {
      const raw = store.getItem(LOCAL_DAILY_PROGRESS_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) as Partial<DailyProgress> | null : null;
      if (
        parsed?.version !== 1 ||
        !isNonNegativeInteger(parsed.currentStreak) ||
        !isNonNegativeInteger(parsed.bestStreak) ||
        (parsed.lastCompletedDateUtc !== null && !isUtcDateKey(parsed.lastCompletedDateUtc))
      ) {
        return emptyProgress();
      }
      const completedByDateUtc = Object.fromEntries(
        Object.entries(parsed.completedByDateUtc ?? {})
          .filter(([date, entry]) => isUtcDateKey(date) && isDailyEntry(entry, date))
          .sort(([a], [b]) => a.localeCompare(b))
          .slice(-MAX_DAILY_ENTRIES)
      );
      return {
        version: 1,
        currentStreak: parsed.currentStreak,
        bestStreak: Math.max(parsed.currentStreak, parsed.bestStreak),
        lastCompletedDateUtc: parsed.lastCompletedDateUtc,
        completedByDateUtc,
        recentCasualPromptIds: Array.isArray(parsed.recentCasualPromptIds)
          ? parsed.recentCasualPromptIds.filter((id) => typeof id === "string").slice(0, MAX_RECENT_CASUAL_PROMPTS)
          : [],
      };
    } catch {
      return emptyProgress();
    }
  }

  function writeProgress(progress: DailyProgress): DailyProgress {
    store.setItem(LOCAL_DAILY_PROGRESS_STORAGE_KEY, JSON.stringify(progress));
    return progress;
  }

  return {
    async getProgress() {
      return readProgress();
    },
    async recordCompletion(entry) {
      if (!isUtcDateKey(entry.dateUtc) || !isDailyEntry(entry, entry.dateUtc)) {
        throw new Error("Expected a completed Daily entry with seven outcomes.");
      }
      const current = readProgress();
      const next = applyDailyCompletion(current, entry);
      return next === current ? current : writeProgress(next);
    },
    async recordCasualMatch(promptIds) {
      const current = readProgress();
      const recentCasualPromptIds = [
        ...promptIds.slice(0, MATCH_CONFIG.promptsPerMatch),
        ...current.recentCasualPromptIds.slice(0, MATCH_CONFIG.promptsPerMatch),
      ];
      return writeProgress({ ...current, recentCasualPromptIds });
    },
  };
}

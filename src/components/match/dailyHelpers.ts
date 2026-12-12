import { getDailyNumber } from "@/contracts/daily";
import {
  GOAL_OUTCOME_BASE_POINTS,
  MATCH_CONFIG,
  getAnimationsForOutcome,
  type GoalOutcome,
} from "@/contracts/game";
import type { DailyEntry } from "@/contracts/repositories";
import type { AnswerEvaluationResult, MatchSummary } from "@/contracts/trivia";
import { formatMatchShareText } from "@/engine/match";

const UTC_MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

function parseUtcDateParts(dateUtc: string): { day: number; monthIdx: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateUtc);
  if (!match) {
    return null;
  }
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (monthIdx < 0 || monthIdx > 11 || day < 1 || day > 31) {
    return null;
  }
  return { day, monthIdx };
}

/** Formats "2026-12-12" -> "12 DEC UTC" strictly via UTC fields. */
export function formatUtcDateBadge(dateUtc: string): string {
  const parts = parseUtcDateParts(dateUtc);
  if (!parts) {
    return `${dateUtc} UTC`;
  }
  const dayStr = String(parts.day).padStart(2, "0");
  return `${dayStr} ${UTC_MONTHS_SHORT[parts.monthIdx]!.toUpperCase()} UTC`;
}

/** Formats "2026-12-12" -> "12 Dec UTC" strictly via UTC fields. */
export function formatUtcDateLabel(dateUtc: string): string {
  const parts = parseUtcDateParts(dateUtc);
  if (!parts) {
    return `${dateUtc} UTC`;
  }
  return `${parts.day} ${UTC_MONTHS_SHORT[parts.monthIdx]!} UTC`;
}

/** Minute-granularity spoken countdown for screen readers (avoids per-second chatter). */
export function formatCountdownSpoken(ms: number): string {
  const clampedMs = Math.max(0, ms);
  const totalMinutes = Math.ceil(clampedMs / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0 && minutes > 0) {
    return `${hours} ${hours === 1 ? "hour" : "hours"} ${minutes} ${
      minutes === 1 ? "minute" : "minutes"
    }`;
  }
  if (hours > 0) {
    return `${hours} ${hours === 1 ? "hour" : "hours"}`;
  }
  return `${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
}

/** Converts a completed (or forfeited) Daily MatchSummary into a 7-outcome DailyEntry. */
export function summaryToDailyEntry(
  summary: MatchSummary,
  fallbackDateUtc: string
): DailyEntry {
  const dateUtc = summary.dailyDateUtc ?? fallbackDateUtc;
  const outcomes: GoalOutcome[] = summary.results
    .slice(0, MATCH_CONFIG.promptsPerMatch)
    .map((result) => result.outcome);
  while (outcomes.length < MATCH_CONFIG.promptsPerMatch) {
    outcomes.push("miss");
  }

  return {
    dateUtc,
    matchId: summary.matchId,
    dailyNumber: getDailyNumber(dateUtc),
    totalScore: summary.totalScore,
    baseScore: summary.baseScore,
    mode: "daily",
    outcomes,
    completedAtIso: summary.completedAtIso,
    forfeitedWithoutAnswers: summary.forfeitedWithoutAnswers,
  };
}

/**
 * Formats match share text, annotating Daily Challenge with `Daily #N` on line 1
 * while preserving the canonical title and anti-spoiler guarantees.
 */
export function formatMatchShareTextWithDailyNumber(summary: MatchSummary): string {
  const raw = formatMatchShareText(summary);
  if (summary.mode !== "daily" || !summary.dailyDateUtc) {
    return raw;
  }
  const dailyNumber = getDailyNumber(summary.dailyDateUtc);
  const [firstLine, ...rest] = raw.split("\n");
  if (!firstLine) {
    return raw;
  }
  return [`${firstLine} · Daily #${dailyNumber}`, ...rest].join("\n");
}

/** Adapts a stored DailyEntry into a MatchSummary for spoiler-free sharing from the Lobby. */
export function formatDailyEntryShareText(entry: DailyEntry): string {
  const results: AnswerEvaluationResult[] = entry.outcomes.map((outcome, idx) => {
    const isCorrect = outcome !== "miss";
    const pts = GOAL_OUTCOME_BASE_POINTS[outcome];
    return {
      promptId: `daily-${entry.dateUtc}-${idx}`,
      promptIndex: idx,
      isCorrect,
      normalizedInput: "",
      matchedCanonicalName: null,
      outcome,
      basePoints: pts,
      skinBonusPoints: 0,
      totalPoints: pts,
      communityPickPercentage: null,
      animationId: getAnimationsForOutcome(outcome)[0]!.id,
      timedOut: !isCorrect,
      evaluatedAtIso: entry.completedAtIso,
    };
  });

  const summary: MatchSummary = {
    matchId: entry.matchId,
    mode: "daily",
    totalPrompts: MATCH_CONFIG.promptsPerMatch,
    correctCount: entry.outcomes.filter((outcome) => outcome !== "miss").length,
    baseScore: entry.baseScore,
    skinBonusScore: 0,
    totalScore: entry.totalScore,
    maxBaseScore: MATCH_CONFIG.promptsPerMatch * MATCH_CONFIG.maxBasePointsPerPrompt,
    skinBonusActive: false,
    equippedSkinId: null,
    krillCoinsEarned: 0,
    gachaTicketsEarned: 0,
    results,
    dailyDateUtc: entry.dateUtc,
    completedAtIso: entry.completedAtIso,
  };

  return formatMatchShareTextWithDailyNumber(summary);
}

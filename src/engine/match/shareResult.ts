import type { GameMode, GoalOutcome } from "@/contracts/game";
import type { AnswerEvaluationResult, MatchSummary } from "@/contracts/trivia";

export const GOAL_OUTCOME_SHARE_SYMBOLS: Readonly<Record<GoalOutcome, string>> =
  {
    miss: "❌",
    tap_in: "⚽",
    inside_box: "🟢",
    outside_box: "🔵",
    screamer: "🔥",
    half_field: "🌟",
  } as const;

export interface ShareSummaryStats {
  readonly shotStrip: string;
  readonly correctCount: number;
  readonly screamerCount: number;
  readonly halfFieldCount: number;
  readonly screamerPlusCount: number;
}

const MODE_SHARE_TITLES: Readonly<Record<GameMode, string>> = {
  daily: "Football Krillion — Daily Challenge",
  casual: "Football Krillion — Casual Mode",
  ranked: "Football Krillion — Ranked Mode",
} as const;

export function getShareSummaryStats(
  results: readonly AnswerEvaluationResult[]
): ShareSummaryStats {
  let correctCount = 0;
  let screamerCount = 0;
  let halfFieldCount = 0;

  const symbols = results.map((result) => {
    if (result.isCorrect) {
      correctCount += 1;
    }
    if (result.outcome === "screamer") {
      screamerCount += 1;
    } else if (result.outcome === "half_field") {
      halfFieldCount += 1;
    }
    return GOAL_OUTCOME_SHARE_SYMBOLS[result.outcome];
  });

  return {
    shotStrip: symbols.join(""),
    correctCount,
    screamerCount,
    halfFieldCount,
    screamerPlusCount: screamerCount + halfFieldCount,
  };
}

function formatHighlightsLine(stats: ShareSummaryStats): string {
  const halfFieldWord =
    stats.halfFieldCount === 1 ? "Half Field Shot" : "Half Field Shots";

  if (stats.halfFieldCount > 0) {
    return `Highlights: ${stats.screamerPlusCount} Screamer+ (${stats.halfFieldCount} ${halfFieldWord})`;
  }
  if (stats.screamerPlusCount > 0) {
    return `Highlights: ${stats.screamerPlusCount} Screamer+`;
  }
  return "Highlights: 0 Screamer+ · 0 Half Field Shots";
}

/**
 * Formats a spoiler-free English Full Time share card for clipboard/social sharing.
 * Security invariant: Never includes prompt text, submitted inputs, or answer names.
 */
export function formatMatchShareText(summary: MatchSummary): string {
  const stats = getShareSummaryStats(summary.results);
  const baseTitle = MODE_SHARE_TITLES[summary.mode];
  const titleLine =
    summary.mode === "daily" && summary.dailyDateUtc
      ? `${baseTitle} (${summary.dailyDateUtc})`
      : baseTitle;

  const goalsFraction = `${summary.correctCount}/${summary.totalPrompts} goals`;

  const scoreLine = summary.skinBonusActive
    ? summary.skinBonusScore > 0
      ? `Full time: ${summary.totalScore} pts (${summary.baseScore} Base + ${summary.skinBonusScore} Skin bonus | ${goalsFraction})`
      : `Full time: ${summary.baseScore} / ${summary.maxBaseScore} pts (+0 Skin bonus | ${goalsFraction})`
    : `Full time: ${summary.baseScore} / ${summary.maxBaseScore} pts (${goalsFraction})`;

  const lines = [
    titleLine,
    stats.shotStrip,
    scoreLine,
    formatHighlightsLine(stats),
  ];

  return lines.join("\n");
}

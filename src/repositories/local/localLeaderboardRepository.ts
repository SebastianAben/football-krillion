import type {
  DailyLeaderboardEntry,
  GlobalLeaderboardEntry,
  WeeklyRankedEntry,
  WeeklyResetWindow,
} from "@/contracts/leaderboard";
import type { LeaderboardRepository } from "@/contracts/repositories";
import {
  SYNTHETIC_FIXTURE_DAILY_LEADERBOARD,
  SYNTHETIC_FIXTURE_GLOBAL_LEADERBOARD,
  SYNTHETIC_FIXTURE_WEEKLY_RANKED,
} from "./syntheticFixtures";

function computeIsoWeekId(mondayUtc: Date): string {
  const thursday = new Date(mondayUtc.getTime());
  thursday.setUTCDate(mondayUtc.getUTCDate() + 3);
  const yearStart = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 1));
  const weekNumber = Math.ceil(
    ((thursday.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7
  );
  return `${thursday.getUTCFullYear()}-W${String(weekNumber).padStart(2, "0")}`;
}

export function computeUtcWeeklyResetWindow(nowUtc: Date = new Date()): WeeklyResetWindow {
  const dayOfWeek = nowUtc.getUTCDay(); // 0 = Sun, 1 = Mon, ...
  const daysSinceMonday = (dayOfWeek + 6) % 7;

  const startsAt = new Date(
    Date.UTC(
      nowUtc.getUTCFullYear(),
      nowUtc.getUTCMonth(),
      nowUtc.getUTCDate() - daysSinceMonday,
      0,
      0,
      0,
      0
    )
  );
  const endsAt = new Date(startsAt.getTime() + 7 * 86_400_000);

  return {
    weekId: computeIsoWeekId(startsAt),
    startsAtUtcIso: startsAt.toISOString(),
    endsAtUtcIso: endsAt.toISOString(),
    resetDayUtc: "monday",
    resetHourUtc: 0,
  };
}

export function createLocalLeaderboardRepository(): LeaderboardRepository {
  return {
    async getDailyLeaderboard(
      _dailyDateUtc: string,
      limit = 50,
      offset = 0
    ): Promise<readonly DailyLeaderboardEntry[]> {
      void _dailyDateUtc;
      return SYNTHETIC_FIXTURE_DAILY_LEADERBOARD.slice(offset, offset + limit);
    },

    async getWeeklyRankedLeaderboard(
      _weekId: string,
      limit = 50,
      offset = 0
    ): Promise<readonly WeeklyRankedEntry[]> {
      void _weekId;
      return SYNTHETIC_FIXTURE_WEEKLY_RANKED.slice(offset, offset + limit);
    },

    async getGlobalLeaderboard(
      limit = 50,
      offset = 0
    ): Promise<readonly GlobalLeaderboardEntry[]> {
      return SYNTHETIC_FIXTURE_GLOBAL_LEADERBOARD.slice(offset, offset + limit);
    },

    async getCurrentWeeklyResetWindow(
      nowUtc: Date = new Date()
    ): Promise<WeeklyResetWindow> {
      return computeUtcWeeklyResetWindow(nowUtc);
    },
  };
}

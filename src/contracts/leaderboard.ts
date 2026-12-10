export type RankedDivision =
  | "sunday_league"
  | "amateur"
  | "semi_pro"
  | "pro"
  | "world_class"
  | "krillion_legend";

export interface RankedDivisionMetadata {
  readonly id: RankedDivision;
  readonly label: string;
  readonly minRating: number;
  readonly weeklyTicketReward: number;
}

export const RANKED_DIVISIONS: readonly RankedDivisionMetadata[] = [
  {
    id: "sunday_league",
    label: "Sunday League",
    minRating: 0,
    weeklyTicketReward: 1,
  },
  {
    id: "amateur",
    label: "Amateur",
    minRating: 800,
    weeklyTicketReward: 2,
  },
  {
    id: "semi_pro",
    label: "Semi-Pro",
    minRating: 1100,
    weeklyTicketReward: 3,
  },
  {
    id: "pro",
    label: "Pro",
    minRating: 1400,
    weeklyTicketReward: 5,
  },
  {
    id: "world_class",
    label: "World Class",
    minRating: 1750,
    weeklyTicketReward: 7,
  },
  {
    id: "krillion_legend",
    label: "Krillion Legend",
    minRating: 2100,
    weeklyTicketReward: 10,
  },
] as const;

export interface DailyLeaderboardEntry {
  readonly rank: number;
  readonly playerId: string;
  readonly displayName: string;
  readonly equippedSkinId: string | null;
  readonly dailyDateUtc: string;
  readonly score: number;
  readonly correctCount: number;
  readonly halfFieldCount: number;
  readonly screamerCount: number;
  readonly completedAtIso: string;
  readonly isSyntheticFixture?: boolean;
}

export interface WeeklyRankedEntry {
  readonly rank: number;
  readonly playerId: string;
  readonly displayName: string;
  readonly equippedSkinId: string | null;
  readonly weekId: string;
  readonly division: RankedDivision;
  readonly rating: number;
  readonly bestScore: number;
  readonly matchesPlayed: number;
  readonly averageBaseScore: number;
  readonly updatedAtIso: string;
  readonly isSyntheticFixture?: boolean;
}

export interface GlobalLeaderboardEntry {
  readonly rank: number;
  readonly playerId: string;
  readonly displayName: string;
  readonly equippedSkinId: string | null;
  readonly careerRating: number;
  readonly averageRarityScore: number;
  readonly totalMatches: number;
  readonly dailyStreakBest: number;
  readonly highestDivision: RankedDivision;
  readonly updatedAtIso: string;
  readonly isSyntheticFixture?: boolean;
}

export interface WeeklyResetWindow {
  readonly weekId: string;
  readonly startsAtUtcIso: string;
  readonly endsAtUtcIso: string;
  readonly resetDayUtc: "monday";
  readonly resetHourUtc: 0;
}

"use client";

import { useEffect, useMemo, useState } from "react";
import type {
  DailyLeaderboardEntry,
  GlobalLeaderboardEntry,
  WeeklyRankedEntry,
} from "@/contracts/leaderboard";
import type { MatchRepository } from "@/contracts/repositories";
import type { MatchSummary } from "@/contracts/trivia";
import { MODE_DISPLAY_META } from "@/components/match/ModeCard";
import {
  createLocalLeaderboardRepository,
  createLocalMatchRepository,
} from "@/repositories/local";
import { tintedChipBackground } from "@/ui/tokens";
import { RoadmapNote } from "./RoadmapNote";

type BoardTab = "daily" | "weekly_ranked" | "global";

export interface LeaderboardPreviewProps {
  readonly matchRepo?: MatchRepository;
  readonly refreshKey?: number;
}

const BOARD_TABS: readonly { readonly id: BoardTab; readonly label: string }[] = [
  { id: "daily", label: "Daily" },
  { id: "weekly_ranked", label: "Weekly Ranked" },
  { id: "global", label: "Global" },
];

export function LeaderboardPreview({
  matchRepo: providedMatchRepo,
  refreshKey = 0,
}: LeaderboardPreviewProps) {
  const leaderboardRepo = useMemo(() => createLocalLeaderboardRepository(), []);
  const defaultMatchRepo = useMemo(() => createLocalMatchRepository(), []);
  const matchRepo = providedMatchRepo ?? defaultMatchRepo;

  const [activeTab, setActiveTab] = useState<BoardTab>("daily");
  const [dailyRows, setDailyRows] = useState<readonly DailyLeaderboardEntry[]>(
    []
  );
  const [weeklyRows, setWeeklyRows] = useState<readonly WeeklyRankedEntry[]>(
    []
  );
  const [globalRows, setGlobalRows] = useState<
    readonly GlobalLeaderboardEntry[]
  >([]);
  const [recentMatches, setRecentMatches] = useState<readonly MatchSummary[]>(
    []
  );

  useEffect(() => {
    let cancelled = false;
    const todayUtc = new Date().toISOString().slice(0, 10);

    void Promise.all([
      leaderboardRepo.getDailyLeaderboard(todayUtc, 10),
      leaderboardRepo
        .getCurrentWeeklyResetWindow()
        .then((win) => leaderboardRepo.getWeeklyRankedLeaderboard(win.weekId, 10)),
      leaderboardRepo.getGlobalLeaderboard(10),
      matchRepo.listRecentMatches(5).catch(() => [] as readonly MatchSummary[]),
    ]).then(([daily, weekly, global, recent]) => {
      if (cancelled) {
        return;
      }
      setDailyRows(daily);
      setWeeklyRows(weekly);
      setGlobalRows(global);
      setRecentMatches(recent);
    });

    return () => {
      cancelled = true;
    };
  }, [leaderboardRepo, matchRepo, refreshKey]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2 border-b border-line pb-2.5">
        <h2 className="font-display text-display-1 text-gold uppercase">
          Leaderboard
        </h2>
        <span className="notch-chip border border-line-strong bg-raised px-2 py-0.5 text-xs font-semibold text-fg-secondary">
          Sample data
        </span>
      </div>

      {/* Segmented Tabs */}
      <div
        role="tablist"
        aria-label="Leaderboard views"
        className="grid grid-cols-3 gap-1.5"
      >
        {BOARD_TABS.map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveTab(tab.id)}
              className={`tactile-press notch-chip h-11 border px-2 text-xs font-semibold ${
                selected
                  ? "border-gold bg-overlay text-gold"
                  : "border-line-strong bg-raised text-fg-secondary hover:text-fg"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Sample Leaderboard Table */}
      <div className="rounded-control border border-line bg-raised p-2">
        {activeTab === "daily" ? (
          <ul className="space-y-1">
            {dailyRows.map((row) => (
              <li
                key={row.playerId}
                className="flex items-center justify-between gap-2 rounded-[4px] bg-surface px-2.5 py-2 text-sm"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="tabular w-5 font-bold text-gold">
                    #{row.rank}
                  </span>
                  <span className="truncate font-semibold text-fg">
                    {row.displayName}
                  </span>
                </div>
                <span className="tabular font-bold text-fg">
                  {row.score} pts
                </span>
              </li>
            ))}
          </ul>
        ) : null}

        {activeTab === "weekly_ranked" ? (
          <ul className="space-y-1">
            {weeklyRows.map((row) => (
              <li
                key={row.playerId}
                className="flex items-center justify-between gap-2 rounded-[4px] bg-surface px-2.5 py-2 text-sm"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="tabular w-5 font-bold text-gold">
                    #{row.rank}
                  </span>
                  <span className="truncate font-semibold text-fg">
                    {row.displayName}
                  </span>
                </div>
                <span className="tabular font-bold text-fg">
                  {row.rating} MMR
                </span>
              </li>
            ))}
          </ul>
        ) : null}

        {activeTab === "global" ? (
          <ul className="space-y-1">
            {globalRows.map((row) => (
              <li
                key={row.playerId}
                className="flex items-center justify-between gap-2 rounded-[4px] bg-surface px-2.5 py-2 text-sm"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="tabular w-5 font-bold text-gold">
                    #{row.rank}
                  </span>
                  <span className="truncate font-semibold text-fg">
                    {row.displayName}
                  </span>
                </div>
                <span className="tabular font-bold text-fg">
                  {row.careerRating} Rating
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      {/* Real local recent matches */}
      <div className="space-y-2 rounded-control border border-line bg-raised p-3">
        <p className="text-xs font-semibold text-fg-secondary">
          Your recent matches (this device)
        </p>
        {recentMatches.length === 0 ? (
          <p className="text-xs text-fg-muted">
            No completed matches on this device yet.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {recentMatches.map((match) => {
              const modeMeta = MODE_DISPLAY_META[match.mode];
              const dateLabel = match.completedAtIso.slice(0, 10);
              return (
                <li
                  key={match.matchId}
                  className="flex items-center justify-between gap-2 rounded-[4px] bg-surface px-2.5 py-2 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="notch-chip border px-1.5 py-0.5 font-display text-display-1 uppercase"
                      style={{
                        color: modeMeta.accentVar,
                        borderColor: modeMeta.accentVar,
                        backgroundColor: tintedChipBackground(
                          modeMeta.accentVar
                        ),
                      }}
                    >
                      {modeMeta.chip}
                    </span>
                    <span className="tabular text-fg-muted">{dateLabel}</span>
                  </div>
                  <span className="tabular font-bold text-gold">
                    {match.totalScore} pts
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <RoadmapNote text="Live rankings arrive with accounts in PB10–PB12." />
    </div>
  );
}

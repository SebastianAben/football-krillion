import type { GameMode, GoalOutcome, GoalTier, ThemeId } from "./game";
import type {
  DailyLeaderboardEntry,
  GlobalLeaderboardEntry,
  WeeklyRankedEntry,
  WeeklyResetWindow,
} from "./leaderboard";
import type {
  GachaBanner,
  PlayerSkinInventory,
  SkinDefinition,
} from "./skins";
import type {
  AnswerEvaluationResult,
  AnswerSubmission,
  MatchState,
  MatchSummary,
  TriviaPromptPublic,
} from "./trivia";

export const DEVICE_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface UserPreferences {
  readonly theme: ThemeId;
  readonly isMuted: boolean;
  readonly equippedSkinId: string | null;
  readonly reducedMotion: boolean;
  readonly lastMode?: GameMode;
  readonly updatedAtIso: string;
}

export type UserPreferencesPatch = Partial<
  Omit<UserPreferences, "updatedAtIso">
>;

export interface UserPreferencesRepository {
  getPreferences(): Promise<UserPreferences>;
  savePreferences(patch: UserPreferencesPatch): Promise<UserPreferences>;
  resetPreferences(): Promise<UserPreferences>;
}

export interface MatchHintPayload {
  readonly kind: "country" | "era";
  readonly value: string;
}

export interface MissingAnswerReportInput {
  readonly matchId: string;
  readonly promptId: string;
  readonly answer: string;
  readonly note: string;
}

export interface PostMatchRareExample {
  readonly canonicalName: string;
  readonly tier: GoalTier;
}

export interface TriviaRepository {
  getDailyPack(dailyDateUtc: string): Promise<readonly TriviaPromptPublic[]>;
  getRandomPack(
    mode: GameMode,
    packId?: string
  ): Promise<readonly TriviaPromptPublic[]>;
  getPromptById(promptId: string): Promise<TriviaPromptPublic | null>;
  evaluateAnswer(submission: AnswerSubmission): Promise<AnswerEvaluationResult>;
  requestHint(
    matchId: string,
    promptId: string
  ): Promise<MatchHintPayload | null>;
  reportMissingAnswer(input: MissingAnswerReportInput): Promise<void>;
  getPostMatchRareExamples(
    mode: GameMode,
    promptIds: readonly string[]
  ): Promise<Readonly<Record<string, PostMatchRareExample>>>;
}

export interface CreateMatchInput {
  readonly mode: GameMode;
  readonly theme: ThemeId;
  readonly equippedSkinId: string | null;
  readonly dailyDateUtc?: string | null;
  readonly clientDailyDateUtc?: string | null;
  readonly clientId?: string;
  /** Most recent Casual match first, followed by the preceding match. */
  readonly recentPromptIds?: readonly string[];
  readonly packId?: string;
}

export interface CompleteMatchOptions {
  readonly forfeit?: boolean;
}

export interface DailyStatus {
  readonly serverDailyDateUtc: string;
  readonly dailyNumber: number;
  readonly nextResetAtUtcIso: string;
  readonly attempt: { readonly matchId: string; readonly summary: MatchSummary | null } | null;
}

export interface DailyDateRolledDetails {
  readonly serverDailyDateUtc: string;
}

export interface DailyAlreadyPlayedDetails {
  readonly existingMatchId: string;
  readonly matchId?: string;
  readonly summary?: MatchSummary;
}

export interface DailyInProgressDetails {
  readonly matchId: string;
  readonly existingMatchId?: string;
}

export interface DailyEntry {
  readonly dateUtc: string;
  readonly matchId: string;
  readonly dailyNumber: number;
  readonly totalScore: number;
  readonly baseScore: number;
  readonly mode: "daily";
  readonly outcomes: readonly GoalOutcome[];
  readonly forfeitedWithoutAnswers?: boolean;
  readonly provisional?: boolean;
  readonly completedAtIso: string;
}

export interface DailyProgress {
  readonly version: 1;
  readonly currentStreak: number;
  readonly bestStreak: number;
  readonly lastCompletedDateUtc: string | null;
  readonly recentCasualPromptIds: readonly string[];
  readonly completedByDateUtc: Readonly<Record<string, DailyEntry>>;
}

export interface DailyProgressRepository {
  getProgress(): Promise<DailyProgress>;
  recordCompletion(entry: DailyEntry): Promise<DailyProgress>;
  recordCasualMatch(promptIds: readonly string[]): Promise<DailyProgress>;
}

export interface MatchRepository {
  createMatch(input: CreateMatchInput): Promise<MatchState>;
  getMatch(matchId: string): Promise<MatchState | null>;
  /** Picks up an interrupted Daily at its current prompt. The clock kept running meanwhile. */
  resumeMatch?(matchId: string): Promise<MatchState>;
  recordAnswerResult(
    matchId: string,
    result: AnswerEvaluationResult
  ): Promise<MatchState>;
  completeMatch(matchId: string, options?: CompleteMatchOptions): Promise<MatchSummary>;
  listRecentMatches(limit?: number): Promise<readonly MatchSummary[]>;
}

export interface SkinInventoryRepository {
  listAllSkins(): Promise<readonly SkinDefinition[]>;
  getSkinById(skinId: string): Promise<SkinDefinition | null>;
  getInventory(playerId?: string): Promise<PlayerSkinInventory>;
  creditKrillCoins(matchId: string, amount: number): Promise<PlayerSkinInventory>;
  equipSkin(
    skinId: string | null,
    playerId?: string
  ): Promise<PlayerSkinInventory>;
  listActiveBanners(): Promise<readonly GachaBanner[]>;
}

export interface LeaderboardRepository {
  getDailyLeaderboard(
    dailyDateUtc: string,
    limit?: number,
    offset?: number
  ): Promise<readonly DailyLeaderboardEntry[]>;
  getWeeklyRankedLeaderboard(
    weekId: string,
    limit?: number,
    offset?: number
  ): Promise<readonly WeeklyRankedEntry[]>;
  getGlobalLeaderboard(
    limit?: number,
    offset?: number
  ): Promise<readonly GlobalLeaderboardEntry[]>;
  getCurrentWeeklyResetWindow(nowUtc?: Date): Promise<WeeklyResetWindow>;
}

import type { GameMode, ThemeId } from "./game";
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

export interface UserPreferences {
  readonly theme: ThemeId;
  readonly isMuted: boolean;
  readonly equippedSkinId: string | null;
  readonly reducedMotion: boolean;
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

export interface TriviaRepository {
  getDailyPack(dailyDateUtc: string): Promise<readonly TriviaPromptPublic[]>;
  getRandomPack(
    mode: GameMode,
    packId?: string
  ): Promise<readonly TriviaPromptPublic[]>;
  getPromptById(promptId: string): Promise<TriviaPromptPublic | null>;
  evaluateAnswer(submission: AnswerSubmission): Promise<AnswerEvaluationResult>;
}

export interface CreateMatchInput {
  readonly mode: GameMode;
  readonly theme: ThemeId;
  readonly equippedSkinId: string | null;
  readonly dailyDateUtc?: string | null;
  readonly packId?: string;
}

export interface MatchRepository {
  createMatch(input: CreateMatchInput): Promise<MatchState>;
  getMatch(matchId: string): Promise<MatchState | null>;
  recordAnswerResult(
    matchId: string,
    result: AnswerEvaluationResult
  ): Promise<MatchState>;
  completeMatch(matchId: string): Promise<MatchSummary>;
  listRecentMatches(limit?: number): Promise<readonly MatchSummary[]>;
}

export interface SkinInventoryRepository {
  listAllSkins(): Promise<readonly SkinDefinition[]>;
  getSkinById(skinId: string): Promise<SkinDefinition | null>;
  getInventory(playerId?: string): Promise<PlayerSkinInventory>;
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

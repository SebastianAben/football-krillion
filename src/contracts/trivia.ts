import type {
  GameMode,
  GoalAnimationId,
  GoalOutcome,
  GoalTier,
  ThemeId,
} from "./game";

export type PromptCategory =
  | "player"
  | "club"
  | "manager"
  | "country"
  | "tournament"
  | "transfer"
  | "record"
  | "trophy"
  | "stadium"
  | "christmas_special";

/** Public competition scope only, independent of answer membership. */
export interface TriviaPromptContext {
  readonly gender: "men" | "women";
  readonly eraFrom: number;
  readonly eraTo: number;
}

/**
 * Client-safe trivia prompt shape.
 * Security invariant: MUST NEVER include valid answer lists, aliases,
 * or rarity tiers before server-side lock-in evaluation.
 */
export interface TriviaPromptPublic {
  readonly id: string;
  readonly promptText: string;
  readonly category: PromptCategory;
  readonly answerEntityType?: PromptCategory;
  readonly context?: TriviaPromptContext;
  readonly eraConstraint: string | null;
  readonly packId: string;
  readonly packLabel: string;
  readonly hintMetadataAvailable: boolean;
  readonly isSyntheticFixture?: boolean;
}

/**
 * Server-authoritative valid answer record.
 * MUST NOT be serialized raw to browser clients prior to answer evaluation.
 */
export interface TriviaPromptAnswerRecord {
  readonly id: string;
  readonly promptId: string;
  readonly canonicalName: string;
  readonly aliases: readonly string[];
  readonly rarityTier: GoalTier;
  readonly basePoints: number;
  readonly pickCount: number;
  readonly hintCountry?: string;
  readonly hintEra?: string;
}

export interface TriviaPromptServerRecord extends TriviaPromptPublic {
  readonly answers: readonly TriviaPromptAnswerRecord[];
}

export interface AnswerSubmission {
  readonly matchId: string;
  readonly mode: GameMode;
  readonly promptId: string;
  readonly promptIndex: number;
  readonly rawInput: string;
  readonly submittedAtMs: number;
  readonly equippedSkinId: string | null;
  readonly usedHint?: boolean;
  readonly usedRarityUpgrade?: boolean;
}

export interface AnswerEvaluationResult {
  readonly promptId: string;
  readonly promptIndex: number;
  readonly isCorrect: boolean;
  readonly normalizedInput: string;
  readonly matchedCanonicalName: string | null;
  readonly outcome: GoalOutcome;
  /** What the answer itself is worth, also after a rarity upgrade. */
  readonly basePoints: number;
  readonly skinBonusPoints: number;
  readonly totalPoints: number;
  readonly communityPickPercentage: number | null;
  readonly animationId: GoalAnimationId;
  readonly upgradedFromTier?: GoalTier;
  readonly timedOut: boolean;
  readonly evaluatedAtIso: string;
}

export type MatchPhase =
  | "idle"
  | "preview"
  | "answering"
  | "celebrating"
  | "summary";

export interface MatchState {
  readonly matchId: string;
  readonly mode: GameMode;
  readonly theme: ThemeId;
  readonly phase: MatchPhase;
  readonly currentPromptIndex: number;
  readonly totalPrompts: number;
  readonly prompts: readonly TriviaPromptPublic[];
  readonly results: readonly AnswerEvaluationResult[];
  readonly equippedSkinId: string | null;
  readonly skinBonusActive: boolean;
  readonly baseScore: number;
  readonly skinBonusScore: number;
  readonly totalScore: number;
  readonly dailyDateUtc: string | null;
  readonly dailyNumber?: number | null;
  readonly nextResetAtUtcIso?: string | null;
  readonly startedAtIso: string;
  readonly promptStartedAtIso: string | null;
  readonly completedAtIso: string | null;
}

export interface MatchSummary {
  readonly matchId: string;
  readonly mode: GameMode;
  readonly totalPrompts: number;
  readonly correctCount: number;
  readonly baseScore: number;
  readonly skinBonusScore: number;
  readonly totalScore: number;
  readonly maxBaseScore: number;
  readonly skinBonusActive: boolean;
  readonly equippedSkinId: string | null;
  readonly krillCoinsEarned: number;
  readonly krillCoinsDailyBonus?: number;
  /** Part of krillCoinsEarned that the equipped skin added (Casual only). */
  readonly krillCoinsSkinBonus?: number;
  readonly gachaTicketsEarned: number;
  readonly results: readonly AnswerEvaluationResult[];
  readonly dailyDateUtc: string | null;
  readonly forfeitedWithoutAnswers?: boolean;
  readonly provisional?: boolean;
  readonly completedAtIso: string;
}

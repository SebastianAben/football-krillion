import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { relations, sql, type InferInsertModel, type InferSelectModel } from "drizzle-orm";
import type { GameMode, GoalTier, ThemeId } from "@/contracts/game";
import type { AnswerEvaluationResult, PromptCategory, TriviaPromptContext } from "@/contracts/trivia";

/**
 * Curated football trivia prompts (PRD §4, §8).
 * Server-authoritative: never expose joined answers or rarity tiers before lock-in.
 */
export const prompts = pgTable(
  "prompts",
  {
    id: text("id").primaryKey(),
    questionText: text("question_text").notNull(),
    cutoffNote: text("cutoff_note").notNull(),
    category: text("category").$type<PromptCategory>().notNull(),
    answerEntityType: text("answer_entity_type").$type<PromptCategory>().notNull(),
    modePools: text("mode_pools").array().$type<GameMode[]>().notNull(),
    /** Gender and years the prompt covers. Alias rules need them. */
    context: jsonb("context").$type<TriviaPromptContext>(),
    festivePool: boolean("festive_pool").notNull().default(false),
    scheduledDate: text("scheduled_date"),
    sourceNote: text("source_note").notNull(),
    verifiedAt: text("verified_at").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("prompts_category_idx").on(table.category),
    index("prompts_scheduled_date_idx").on(table.scheduledDate),
  ]
);

/**
 * Fixed editorial rarity answers for each trivia prompt.
 * Server-authoritative only — indexed by prompt_id and normalized_canonical
 * for O(log N) lookup and community pick-rate updates.
 */
export const promptAnswers = pgTable(
  "prompt_answers",
  {
    id: text("id").primaryKey(),
    promptId: text("prompt_id")
      .notNull()
      .references(() => prompts.id, { onDelete: "cascade" }),
    canonicalName: text("canonical_name").notNull(),
    normalizedCanonical: text("normalized_canonical").notNull(),
    aliases: text("aliases").array().notNull(),
    rarityTier: text("rarity_tier").$type<GoalTier>().notNull(),
    basePoints: integer("base_points").notNull(),
    hintCountry: text("hint_country"),
    hintEra: text("hint_era"),
    pickCount: integer("pick_count").default(0).notNull(),
  },
  (table) => [
    index("prompt_answers_prompt_id_idx").on(table.promptId),
    index("prompt_answers_normalized_canonical_idx").on(table.normalizedCanonical),
    uniqueIndex("prompt_answers_prompt_canonical_uq").on(
      table.promptId,
      table.normalizedCanonical
    ),
  ]
);

/**
 * Client-safe autocomplete entity catalog (players, clubs, managers, countries, stadiums, etc.).
 * Contains zero prompt mappings or rarity scores.
 */
export const entities = pgTable(
  "entities",
  {
    id: text("id").primaryKey(),
    canonicalName: text("canonical_name").notNull(),
    normalizedCanonical: text("normalized_canonical").notNull(),
    aliases: text("aliases").array().notNull(),
    subtitle: text("subtitle"),
    category: text("category").$type<PromptCategory>().notNull(),
  },
  (table) => [
    index("entities_normalized_canonical_idx").on(table.normalizedCanonical),
    index("entities_category_idx").on(table.category),
    uniqueIndex("entities_category_canonical_uq").on(
      table.category,
      table.normalizedCanonical
    ),
  ]
);

/**
 * Server-authoritative 7-prompt match sessions with authoritative deadlines and scores.
 */
export const matches = pgTable(
  "matches",
  {
    id: text("id").primaryKey(),
    clientId: text("client_id"),
    mode: text("mode").$type<GameMode>().notNull(),
    theme: text("theme").$type<ThemeId>().notNull(),
    equippedSkinId: text("equipped_skin_id"),
    promptIds: text("prompt_ids").array().notNull(),
    currentPromptIndex: integer("current_prompt_index").default(0).notNull(),
    promptStartedAt: timestamp("prompt_started_at", { withTimezone: true }),
    answerDeadlineAt: timestamp("answer_deadline_at", { withTimezone: true }),
    hintUsed: boolean("hint_used").default(false).notNull(),
    rarityUpgradeUsed: boolean("rarity_upgrade_used").default(false).notNull(),
    baseScore: integer("base_score").default(0).notNull(),
    skinBonusScore: integer("skin_bonus_score").default(0).notNull(),
    totalScore: integer("total_score").default(0).notNull(),
    resultsJson: jsonb("results_json")
      .$type<AnswerEvaluationResult[]>()
      .default([])
      .notNull(),
    dailyDateUtc: text("daily_date_utc"),
    startedAt: timestamp("started_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (table) => [
    index("matches_mode_idx").on(table.mode),
    index("matches_daily_date_idx").on(table.dailyDateUtc),
    uniqueIndex("matches_daily_client_date_uq")
      .on(table.clientId, table.dailyDateUtc)
      .where(sql`${table.mode} = 'daily' AND ${table.clientId} IS NOT NULL`),
    index("matches_started_at_idx").on(table.startedAt),
  ]
);

/**
 * Post-match community reports for missing valid football trivia answers.
 */
export const missingAnswerReports = pgTable(
  "missing_answer_reports",
  {
    id: text("id").primaryKey(),
    matchId: text("match_id").notNull(),
    promptId: text("prompt_id").notNull(),
    submittedAnswer: text("submitted_answer").notNull(),
    note: text("note").default("").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("missing_answer_reports_match_id_idx").on(table.matchId),
    index("missing_answer_reports_prompt_id_idx").on(table.promptId),
  ]
);

export const promptsRelations = relations(prompts, ({ many }) => ({
  answers: many(promptAnswers),
}));

export const promptAnswersRelations = relations(promptAnswers, ({ one }) => ({
  prompt: one(prompts, {
    fields: [promptAnswers.promptId],
    references: [prompts.id],
  }),
}));

export type PromptRow = InferSelectModel<typeof prompts>;
export type NewPromptRow = InferInsertModel<typeof prompts>;
export type PromptAnswerRow = InferSelectModel<typeof promptAnswers>;
export type NewPromptAnswerRow = InferInsertModel<typeof promptAnswers>;
export type EntityRow = InferSelectModel<typeof entities>;
export type NewEntityRow = InferInsertModel<typeof entities>;
export type MatchRow = InferSelectModel<typeof matches>;
export type NewMatchRow = InferInsertModel<typeof matches>;
export type MissingAnswerReportRow = InferSelectModel<typeof missingAnswerReports>;
export type NewMissingAnswerReportRow = InferInsertModel<
  typeof missingAnswerReports
>;

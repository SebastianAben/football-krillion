import { fileURLToPath } from "node:url";
import { sql } from "drizzle-orm";
import { closeDb, entities, getDb, promptAnswers, prompts } from "./index";
import {
  loadCuratedDataset,
  validateCuratedDataset,
} from "@/server/trivia/datasetLoader";

export interface SeedResult {
  readonly promptCount: number;
  readonly answerCount: number;
  readonly entityCount: number;
  readonly isSyntheticFallback: boolean;
}

/**
 * Seeds PostgreSQL tables (`entities`, `prompts`, `prompt_answers`) from
 * `src/data/trivia/prompts.json` and `src/data/trivia/entities.json`.
 * Idempotent: safe to re-run when curated packs are updated on a home server.
 */
export async function seedDatabase(options?: {
  dataDir?: string;
  allowSyntheticFallback?: boolean;
}): Promise<SeedResult> {
  const db = getDb();
  if (!db) {
    throw new Error(
      "DATABASE_URL is not configured. Set DATABASE_URL to seed PostgreSQL."
    );
  }

  const dataset = loadCuratedDataset({
    dataDir: options?.dataDir,
    bypassCache: true,
  });

  if (dataset.isSyntheticFallback && !options?.allowSyntheticFallback) {
    throw new Error(
      "Curated JSON files (src/data/trivia/prompts.json & entities.json) were not found. Refusing to seed SYNTHETIC_FIXTURE data into PostgreSQL unless allowSyntheticFallback=true."
    );
  }

  const validation = validateCuratedDataset(dataset.prompts, dataset.entities);
  if (!validation.valid) {
    const preview = validation.errors
      .slice(0, 10)
      .map((err) => `[${err.code}] ${err.message}`)
      .join("\n");
    throw new Error(
      `Curated dataset failed validation with ${validation.errors.length} error(s):\n${preview}`
    );
  }

  await db.transaction(async (tx) => {
    if (dataset.entities.length > 0) {
      await tx
        .insert(entities)
        .values(
          dataset.entities.map((ent) => ({
            id: ent.id,
            canonicalName: ent.canonicalName,
            normalizedCanonical: ent.normalizedCanonical,
            aliases: [...ent.aliases],
            subtitle: ent.subtitle ?? null,
            category: ent.category,
          }))
        )
        .onConflictDoUpdate({
          target: entities.id,
          set: {
            canonicalName: sql`excluded.canonical_name`,
            normalizedCanonical: sql`excluded.normalized_canonical`,
            aliases: sql`excluded.aliases`,
            subtitle: sql`excluded.subtitle`,
            category: sql`excluded.category`,
          },
        });
    }

    if (dataset.prompts.length > 0) {
      await tx
        .insert(prompts)
        .values(
          dataset.prompts.map((prompt) => ({
            id: prompt.id,
            questionText: prompt.questionText,
            cutoffNote: prompt.cutoffNote,
            category: prompt.category,
            answerEntityType: prompt.answerEntityType,
            modePools: [...prompt.modePools],
            context: prompt.context ?? null,
            festivePool: prompt.festivePool ?? false,
            scheduledDate: prompt.scheduledDate,
            sourceNote: prompt.sourceNote,
            verifiedAt: prompt.verifiedAt,
          }))
        )
        .onConflictDoUpdate({
          target: prompts.id,
          set: {
            questionText: sql`excluded.question_text`,
            cutoffNote: sql`excluded.cutoff_note`,
            category: sql`excluded.category`,
            answerEntityType: sql`excluded.answer_entity_type`,
            modePools: sql`excluded.mode_pools`,
            context: sql`excluded.context`,
            festivePool: sql`excluded.festive_pool`,
            scheduledDate: sql`excluded.scheduled_date`,
            sourceNote: sql`excluded.source_note`,
            verifiedAt: sql`excluded.verified_at`,
          },
        });
    }

    const answerRows = dataset.prompts.flatMap((prompt) =>
      prompt.answers.map((ans) => ({
        id: ans.id,
        promptId: prompt.id,
        canonicalName: ans.canonicalName,
        normalizedCanonical: ans.normalizedCanonical,
        aliases: [...ans.aliases],
        rarityTier: ans.rarityTier,
        basePoints: ans.basePoints,
        hintCountry: ans.hintCountry ?? null,
        hintEra: ans.hintEra ?? null,
        pickCount: ans.pickCount,
      }))
    );

    if (answerRows.length > 0) {
      await tx
        .insert(promptAnswers)
        .values(answerRows)
        .onConflictDoUpdate({
          target: promptAnswers.id,
          set: {
            promptId: sql`excluded.prompt_id`,
            canonicalName: sql`excluded.canonical_name`,
            normalizedCanonical: sql`excluded.normalized_canonical`,
            aliases: sql`excluded.aliases`,
            rarityTier: sql`excluded.rarity_tier`,
            basePoints: sql`excluded.base_points`,
            hintCountry: sql`excluded.hint_country`,
            hintEra: sql`excluded.hint_era`,
          },
        });
    }
  });

  return {
    promptCount: validation.stats.promptCount,
    answerCount: validation.stats.answerCount,
    entityCount: validation.stats.entityCount,
    isSyntheticFallback: dataset.isSyntheticFallback,
  };
}

const isDirectExecution =
  process.argv[1] !== undefined &&
  fileURLToPath(import.meta.url) === process.argv[1];

if (isDirectExecution) {
  seedDatabase()
    .then((result) => {
      console.log(
        `Seeded PostgreSQL: ${result.promptCount} prompts, ${result.answerCount} answers, ${result.entityCount} entities.`
      );
    })
    .catch((error: unknown) => {
      console.error("Failed to seed PostgreSQL:", error);
      process.exitCode = 1;
    })
    .finally(() => closeDb());
}

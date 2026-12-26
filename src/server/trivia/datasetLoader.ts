import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  GAME_MODES,
  GOAL_TIERS,
  GOAL_TIER_BASE_POINTS,
  type GameMode,
  type GoalTier,
} from "@/contracts/game";
import type {
  PromptCategory,
  TriviaPromptAnswerRecord,
  TriviaPromptContext,
  TriviaPromptPublic,
  TriviaPromptServerRecord,
} from "@/contracts/trivia";
import { SYNTHETIC_ENTITY_CATALOG } from "@/engine/match/entityCatalog";
import {
  normalizeFootballText,
  type AutocompleteEntity,
} from "@/engine/match/normalize";
import { SYNTHETIC_FIXTURE_PROMPTS } from "@/repositories/local/syntheticFixtures";

export const VALID_PROMPT_CATEGORIES: readonly PromptCategory[] = [
  "player",
  "club",
  "manager",
  "country",
  "tournament",
  "transfer",
  "record",
  "trophy",
  "stadium",
  "christmas_special",
] as const;

const PROMPT_CATEGORY_SET = new Set<string>(VALID_PROMPT_CATEGORIES);
const GAME_MODE_SET = new Set<string>(GAME_MODES);
const GOAL_TIER_SET = new Set<string>(GOAL_TIERS);

export interface CuratedPromptAnswer extends TriviaPromptAnswerRecord {
  readonly normalizedCanonical: string;
}

export interface CuratedPromptRecord extends TriviaPromptServerRecord {
  readonly questionText: string;
  readonly cutoffNote: string;
  readonly answerEntityType: PromptCategory;
  readonly modePools: readonly GameMode[];
  readonly festivePool?: boolean;
  readonly scheduledDate: string | null;
  readonly sourceNote: string;
  readonly verifiedAt: string;
  readonly answers: readonly CuratedPromptAnswer[];
}

export interface CuratedEntityRecord extends AutocompleteEntity {
  readonly normalizedCanonical: string;
}

export interface LoadedTriviaDataset {
  readonly prompts: readonly CuratedPromptRecord[];
  readonly entities: readonly CuratedEntityRecord[];
  readonly isSyntheticFallback: boolean;
}

export type DatasetValidationErrorCode =
  | "DUPLICATE_PROMPT_ID"
  | "INVALID_CATEGORY"
  | "INVALID_ANSWER_ENTITY_TYPE"
  | "MISSING_QUESTION_TEXT"
  | "MISSING_CUTOFF_NOTE"
  | "MISSING_SOURCE_NOTE"
  | "MISSING_VERIFIED_AT"
  | "INVALID_MODE_POOLS"
  | "INVALID_TIER"
  | "INVALID_BASE_POINTS"
  | "MISSING_TIER"
  | "DUPLICATE_NORMALIZED_KEY"
  | "MISSING_CATALOG_ENTITY"
  | "MISSING_HINT_METADATA"
  | "EMPTY_CANONICAL_NAME"
  | "DUPLICATE_ENTITY_ID";

export interface DatasetValidationError {
  readonly code: DatasetValidationErrorCode;
  readonly promptId?: string;
  readonly answerId?: string;
  readonly entityId?: string;
  readonly message: string;
}

export interface DatasetValidationResult {
  readonly valid: boolean;
  readonly errors: readonly DatasetValidationError[];
  readonly stats: {
    readonly promptCount: number;
    readonly answerCount: number;
    readonly entityCount: number;
  };
}

export interface LoadCuratedDatasetOptions {
  readonly dataDir?: string;
  readonly bypassCache?: boolean;
}

const DEFAULT_DATA_DIR = join(process.cwd(), "src", "data", "trivia");

let cachedDataset: LoadedTriviaDataset | null = null;
let cachedDataDir: string | null = null;

export function clearDatasetCache(): void {
  cachedDataset = null;
  cachedDataDir = null;
}

export function isPromptCategory(value: unknown): value is PromptCategory {
  return typeof value === "string" && PROMPT_CATEGORY_SET.has(value);
}

export function isGameMode(value: unknown): value is GameMode {
  return typeof value === "string" && GAME_MODE_SET.has(value);
}

export function isGoalTier(value: unknown): value is GoalTier {
  return typeof value === "string" && GOAL_TIER_SET.has(value);
}

export function toPublicTriviaPrompt(
  prompt: CuratedPromptRecord
): TriviaPromptPublic {
  return {
    id: prompt.id,
    promptText: prompt.promptText,
    category: prompt.category,
    answerEntityType: prompt.answerEntityType,
    context: parsePromptContext(prompt.context, prompt.id),
    eraConstraint: prompt.eraConstraint,
    packId: prompt.packId,
    packLabel: prompt.packLabel,
    hintMetadataAvailable: prompt.hintMetadataAvailable,
    isSyntheticFixture: prompt.isSyntheticFixture,
  };
}

export function toClientAutocompleteEntity(
  entity: CuratedEntityRecord
): AutocompleteEntity {
  return {
    id: entity.id,
    canonicalName: entity.canonicalName,
    aliases: [...entity.aliases],
    subtitle: entity.subtitle,
    category: entity.category,
    isSyntheticFixture: entity.isSyntheticFixture,
  };
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((item): item is string => typeof item === "string");
}

function unwrapArray(raw: unknown, key: "prompts" | "entities"): unknown[] {
  if (Array.isArray(raw)) {
    return raw;
  }
  if (raw && typeof raw === "object" && key in raw) {
    const nested = (raw as Record<string, unknown>)[key];
    if (Array.isArray(nested)) {
      return nested;
    }
  }
  throw new Error(`Invalid ${key}.json format: expected an array or { ${key}: [] }.`);
}

function parseRawEntity(raw: unknown, index: number): CuratedEntityRecord {
  if (!raw || typeof raw !== "object") {
    throw new Error(`Invalid entity entry at index ${index}`);
  }
  const rec = raw as Record<string, unknown>;
  const canonicalName = asString(rec.canonicalName).trim();
  const rawCategory = asString(rec.category);
  const category: PromptCategory = isPromptCategory(rawCategory)
    ? rawCategory
    : "player";
  const normalizedCanonical =
    asString(rec.normalizedCanonical).trim() ||
    normalizeFootballText(canonicalName);
  const id =
    asString(rec.id).trim() ||
    `ent-${category}-${normalizedCanonical.replace(/\s+/g, "-") || index}`;
  const subtitle = asString(rec.subtitle).trim() || undefined;

  return {
    id,
    canonicalName,
    normalizedCanonical,
    aliases: asStringArray(rec.aliases)
      .map((a) => a.trim())
      .filter((a) => a.length > 0),
    subtitle,
    category,
    isSyntheticFixture:
      typeof rec.isSyntheticFixture === "boolean"
        ? rec.isSyntheticFixture
        : undefined,
  };
}

function parseRawPromptAnswer(
  raw: unknown,
  promptId: string,
  index: number
): CuratedPromptAnswer {
  if (!raw || typeof raw !== "object") {
    throw new Error(`Invalid answer entry at index ${index} for prompt ${promptId}`);
  }
  const rec = raw as Record<string, unknown>;
  const canonicalName = asString(rec.canonicalName).trim();
  const normalizedCanonical =
    asString(rec.normalizedCanonical).trim() ||
    normalizeFootballText(canonicalName);
  const rawTier = asString(rec.rarityTier);
  const rarityTier = rawTier as GoalTier;
  const derivedBasePoints = isGoalTier(rarityTier)
    ? GOAL_TIER_BASE_POINTS[rarityTier]
    : 0;
  const basePoints =
    typeof rec.basePoints === "number" && Number.isFinite(rec.basePoints)
      ? rec.basePoints
      : derivedBasePoints;
  const rawPickCount =
    typeof rec.pickCount === "number" && Number.isFinite(rec.pickCount)
      ? rec.pickCount
      : typeof rec.seedPickCount === "number" &&
          Number.isFinite(rec.seedPickCount)
        ? rec.seedPickCount
        : 0;
  const pickCount = rawPickCount >= 0 ? Math.floor(rawPickCount) : 0;
  const id =
    asString(rec.id).trim() || `${promptId}-ans-${index + 1}`;
  const hintCountry = asString(rec.hintCountry).trim() || undefined;
  const hintEra = asString(rec.hintEra).trim() || undefined;

  return {
    id,
    promptId,
    canonicalName,
    normalizedCanonical,
    aliases: asStringArray(rec.aliases)
      .map((a) => a.trim())
      .filter((a) => a.length > 0),
    rarityTier,
    basePoints,
    pickCount,
    hintCountry,
    hintEra,
  };
}

function parsePromptContext(raw: unknown, id: string): TriviaPromptContext | undefined {
  if (raw === undefined) return undefined; // Legacy packs and synthetic fixtures.
  const { gender, eraFrom, eraTo } = (raw ?? {}) as Record<string, unknown>;
  if (
    (gender !== "men" && gender !== "women") ||
    typeof eraFrom !== "number" || !Number.isInteger(eraFrom) ||
    typeof eraTo !== "number" || !Number.isInteger(eraTo) ||
    eraFrom > eraTo
  ) {
    throw new Error(`Invalid public context for prompt "${id}".`);
  }
  // Never pass arbitrary nested fields from the private dataset to the client.
  return { gender, eraFrom, eraTo };
}

function parseRawPrompt(raw: unknown, index: number): CuratedPromptRecord {
  if (!raw || typeof raw !== "object") {
    throw new Error(`Invalid prompt entry at index ${index}`);
  }
  const rec = raw as Record<string, unknown>;
  const id = asString(rec.id).trim() || `prompt-${index + 1}`;
  const questionText = (
    asString(rec.questionText) || asString(rec.promptText)
  ).trim();
  const cutoffNote = (
    asString(rec.cutoffNote) || asString(rec.eraConstraint)
  ).trim();
  const category = asString(rec.category) as PromptCategory;
  const answerEntityType = (
    asString(rec.answerEntityType) || asString(rec.category)
  ) as PromptCategory;
  const rawModePools = asStringArray(rec.modePools);
  const hasChristmasPool = rawModePools.includes("christmas");
  const modePools = rawModePools.filter(
    (entry) => entry !== "christmas"
  ) as GameMode[];
  const scheduledDateRaw = asString(rec.scheduledDate).trim();
  const scheduledDate = scheduledDateRaw.length > 0 ? scheduledDateRaw : null;
  const sourceNote = asString(rec.sourceNote).trim();
  const verifiedAt = asString(rec.verifiedAt).trim();

  const rawAnswers = Array.isArray(rec.answers) ? rec.answers : [];
  const answers = rawAnswers.map((ans, ansIdx) =>
    parseRawPromptAnswer(ans, id, ansIdx)
  );

  const isFestive =
    hasChristmasPool ||
    category === "christmas_special" ||
    asString(rec.packId).toLowerCase().includes("christmas");
  const packId =
    asString(rec.packId).trim() ||
    (isFestive ? "christmas-special" : "curated-core");
  const packLabel =
    asString(rec.packLabel).trim() ||
    (isFestive ? "Winter Krillion Pack" : "Curated Football Trivia");

  const hasHintMeta = answers.some(
    (ans) =>
      Boolean(ans.hintCountry && ans.hintCountry.trim().length > 0) ||
      Boolean(ans.hintEra && ans.hintEra.trim().length > 0)
  );
  const hintMetadataAvailable =
    typeof rec.hintMetadataAvailable === "boolean"
      ? rec.hintMetadataAvailable
      : hasHintMeta;

  return {
    id,
    promptText: questionText,
    questionText,
    cutoffNote,
    context: parsePromptContext(rec.context, id),
    eraConstraint: cutoffNote.length > 0 ? cutoffNote : null,
    category,
    answerEntityType,
    modePools,
    festivePool: isFestive,
    scheduledDate,
    sourceNote,
    verifiedAt,
    packId,
    packLabel,
    hintMetadataAvailable,
    isSyntheticFixture:
      typeof rec.isSyntheticFixture === "boolean"
        ? rec.isSyntheticFixture
        : false,
    answers,
  };
}

function buildSyntheticFallbackDataset(): LoadedTriviaDataset {
  const entities: CuratedEntityRecord[] = SYNTHETIC_ENTITY_CATALOG.map((ent) => ({
    ...ent,
    normalizedCanonical: normalizeFootballText(ent.canonicalName),
    isSyntheticFixture: true,
  }));

  const prompts: CuratedPromptRecord[] = SYNTHETIC_FIXTURE_PROMPTS.map(
    (prompt) => ({
      ...prompt,
      questionText: prompt.promptText,
      cutoffNote: prompt.eraConstraint ?? "SYNTHETIC_FIXTURE",
      answerEntityType: prompt.category,
      modePools: ["daily", "casual", "ranked"],
      scheduledDate: null,
      sourceNote: "SYNTHETIC_FIXTURE",
      verifiedAt: "SYNTHETIC_FIXTURE",
      isSyntheticFixture: true,
      answers: prompt.answers.map((ans) => ({
        ...ans,
        normalizedCanonical: normalizeFootballText(ans.canonicalName),
      })),
    })
  );

  return {
    prompts,
    entities,
    isSyntheticFallback: true,
  };
}

/**
 * Loads curated prompts & entities from disk on the server.
 * Falls back to SYNTHETIC_FIXTURE_PROMPTS only when JSON files do not exist yet.
 */
/** Some questions leave out the continent of a country that another question gives. The hint needs it. */
function withKnownContinents(prompts: readonly CuratedPromptRecord[]): readonly CuratedPromptRecord[] {
  const isCountry = (p: CuratedPromptRecord) => p.answerEntityType === "country";
  const continents = new Map(
    prompts.filter(isCountry).flatMap((p) => p.answers)
      .filter((a) => a.hintCountry)
      .map((a) => [a.canonicalName, a.hintCountry] as const)
  );
  return prompts.map((p) => !isCountry(p) ? p : {
    ...p,
    answers: p.answers.map((a) => a.hintCountry ? a : { ...a, hintCountry: continents.get(a.canonicalName) }),
  });
}

export function loadCuratedDataset(
  options: LoadCuratedDatasetOptions = {}
): LoadedTriviaDataset {
  const dataDir = options.dataDir ?? DEFAULT_DATA_DIR;
  if (!options.bypassCache && cachedDataset && cachedDataDir === dataDir) {
    return cachedDataset;
  }

  const promptsPath = join(dataDir, "prompts.json");
  const entitiesPath = join(dataDir, "entities.json");

  if (!existsSync(promptsPath) || !existsSync(entitiesPath)) {
    const fallback = buildSyntheticFallbackDataset();
    if (!options.bypassCache) {
      cachedDataset = fallback;
      cachedDataDir = dataDir;
    }
    return fallback;
  }

  const rawPromptsJson: unknown = JSON.parse(readFileSync(promptsPath, "utf-8"));
  const rawEntitiesJson: unknown = JSON.parse(readFileSync(entitiesPath, "utf-8"));

  const prompts = unwrapArray(rawPromptsJson, "prompts").map((item, idx) =>
    parseRawPrompt(item, idx)
  );
  const entities = unwrapArray(rawEntitiesJson, "entities").map((item, idx) =>
    parseRawEntity(item, idx)
  );

  const loaded: LoadedTriviaDataset = {
    prompts: withKnownContinents(prompts),
    entities,
    isSyntheticFallback: false,
  };

  if (!options.bypassCache) {
    cachedDataset = loaded;
    cachedDataDir = dataDir;
  }

  return loaded;
}

/**
 * Validates curated dataset structural, anti-duplicate, and catalog-integrity invariants.
 */
export function validateCuratedDataset(
  prompts: readonly CuratedPromptRecord[],
  entities: readonly CuratedEntityRecord[]
): DatasetValidationResult {
  const errors: DatasetValidationError[] = [];
  const entityIds = new Set<string>();
  const entityNormalizedCanonicalSet = new Set<string>();

  for (const entity of entities) {
    if (entityIds.has(entity.id)) {
      errors.push({
        code: "DUPLICATE_ENTITY_ID",
        entityId: entity.id,
        message: `Duplicate entity id "${entity.id}".`,
      });
    } else {
      entityIds.add(entity.id);
    }

    const norm = normalizeFootballText(entity.canonicalName);
    if (norm.length === 0) {
      errors.push({
        code: "EMPTY_CANONICAL_NAME",
        entityId: entity.id,
        message: `Entity "${entity.id}" has an empty canonicalName.`,
      });
    } else {
      entityNormalizedCanonicalSet.add(norm);
    }
  }

  const seenPromptIds = new Set<string>();
  let totalAnswers = 0;

  for (const prompt of prompts) {
    if (seenPromptIds.has(prompt.id)) {
      errors.push({
        code: "DUPLICATE_PROMPT_ID",
        promptId: prompt.id,
        message: `Duplicate prompt id "${prompt.id}".`,
      });
    } else {
      seenPromptIds.add(prompt.id);
    }

    if (!prompt.questionText || prompt.questionText.trim().length === 0) {
      errors.push({
        code: "MISSING_QUESTION_TEXT",
        promptId: prompt.id,
        message: `Prompt "${prompt.id}" is missing questionText.`,
      });
    }

    if (!prompt.cutoffNote || prompt.cutoffNote.trim().length === 0) {
      errors.push({
        code: "MISSING_CUTOFF_NOTE",
        promptId: prompt.id,
        message: `Prompt "${prompt.id}" is missing cutoffNote.`,
      });
    }

    if (!prompt.sourceNote || prompt.sourceNote.trim().length === 0) {
      errors.push({
        code: "MISSING_SOURCE_NOTE",
        promptId: prompt.id,
        message: `Prompt "${prompt.id}" is missing sourceNote.`,
      });
    }

    if (!prompt.verifiedAt || prompt.verifiedAt.trim().length === 0) {
      errors.push({
        code: "MISSING_VERIFIED_AT",
        promptId: prompt.id,
        message: `Prompt "${prompt.id}" is missing verifiedAt.`,
      });
    }

    if (!isPromptCategory(prompt.category)) {
      errors.push({
        code: "INVALID_CATEGORY",
        promptId: prompt.id,
        message: `Prompt "${prompt.id}" has invalid category "${String(prompt.category)}".`,
      });
    }

    if (!isPromptCategory(prompt.answerEntityType)) {
      errors.push({
        code: "INVALID_ANSWER_ENTITY_TYPE",
        promptId: prompt.id,
        message: `Prompt "${prompt.id}" has invalid answerEntityType "${String(prompt.answerEntityType)}".`,
      });
    }

    const validModePools = Array.isArray(prompt.modePools)
      ? prompt.modePools.filter((mode) => isGameMode(mode))
      : [];
    const hasInvalidModePool =
      !Array.isArray(prompt.modePools) ||
      prompt.modePools.some(
        (mode) => !isGameMode(mode) && (mode as string) !== "christmas"
      );

    if (validModePools.length === 0 || hasInvalidModePool) {
      errors.push({
        code: "INVALID_MODE_POOLS",
        promptId: prompt.id,
        message: `Prompt "${prompt.id}" must have at least one valid mode in modePools.`,
      });
    }

    const tiersPresent = new Set<GoalTier>();
    const seenNormalizedInPrompt = new Map<
      string,
      { readonly answerId: string; readonly label: string }
    >();

    for (const answer of prompt.answers) {
      totalAnswers += 1;

      if (!isGoalTier(answer.rarityTier)) {
        errors.push({
          code: "INVALID_TIER",
          promptId: prompt.id,
          answerId: answer.id,
          message: `Answer "${answer.id}" in prompt "${prompt.id}" has invalid rarityTier "${String(answer.rarityTier)}".`,
        });
      } else {
        tiersPresent.add(answer.rarityTier);
        const expectedPoints = GOAL_TIER_BASE_POINTS[answer.rarityTier];
        if (answer.basePoints !== expectedPoints) {
          errors.push({
            code: "INVALID_BASE_POINTS",
            promptId: prompt.id,
            answerId: answer.id,
            message: `Answer "${answer.id}" has basePoints=${answer.basePoints}, expected ${expectedPoints} for tier "${answer.rarityTier}".`,
          });
        }
      }

      const normCanonical = normalizeFootballText(answer.canonicalName);
      if (normCanonical.length === 0) {
        errors.push({
          code: "EMPTY_CANONICAL_NAME",
          promptId: prompt.id,
          answerId: answer.id,
          message: `Answer "${answer.id}" in prompt "${prompt.id}" has empty canonicalName.`,
        });
      } else {
        const existingOwner = seenNormalizedInPrompt.get(normCanonical);
        if (existingOwner) {
          errors.push({
            code: "DUPLICATE_NORMALIZED_KEY",
            promptId: prompt.id,
            answerId: answer.id,
            message: `Duplicate normalized key "${normCanonical}" in prompt "${prompt.id}" (already claimed by "${existingOwner.label}").`,
          });
        } else {
          seenNormalizedInPrompt.set(normCanonical, {
            answerId: answer.id,
            label: answer.canonicalName,
          });
        }

        if (!entityNormalizedCanonicalSet.has(normCanonical)) {
          errors.push({
            code: "MISSING_CATALOG_ENTITY",
            promptId: prompt.id,
            answerId: answer.id,
            message: `Answer "${answer.canonicalName}" in prompt "${prompt.id}" does not exist in entities catalog.`,
          });
        }
      }

      for (const alias of answer.aliases) {
        const normAlias = normalizeFootballText(alias);
        if (normAlias.length === 0 || normAlias === normCanonical) {
          continue;
        }
        const existingOwner = seenNormalizedInPrompt.get(normAlias);
        if (existingOwner && existingOwner.answerId !== answer.id) {
          errors.push({
            code: "DUPLICATE_NORMALIZED_KEY",
            promptId: prompt.id,
            answerId: answer.id,
            message: `Duplicate normalized alias "${normAlias}" in prompt "${prompt.id}" (already claimed by "${existingOwner.label}").`,
          });
        } else if (!existingOwner) {
          seenNormalizedInPrompt.set(normAlias, {
            answerId: answer.id,
            label: `${answer.canonicalName} (alias)`,
          });
        }
      }

      const hasCountry = Boolean(
        answer.hintCountry && answer.hintCountry.trim().length > 0
      );
      const hasEra = Boolean(answer.hintEra && answer.hintEra.trim().length > 0);
      if (!hasCountry && !hasEra) {
        errors.push({
          code: "MISSING_HINT_METADATA",
          promptId: prompt.id,
          answerId: answer.id,
          message: `Answer "${answer.canonicalName}" in prompt "${prompt.id}" is missing both hintCountry and hintEra.`,
        });
      }
    }

    for (const tier of GOAL_TIERS) {
      if (!tiersPresent.has(tier)) {
        errors.push({
          code: "MISSING_TIER",
          promptId: prompt.id,
          message: `Prompt "${prompt.id}" is missing required GoalTier "${tier}".`,
        });
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    stats: {
      promptCount: prompts.length,
      answerCount: totalAnswers,
      entityCount: entities.length,
    },
  };
}

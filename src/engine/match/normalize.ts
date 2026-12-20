import type { PromptCategory, TriviaPromptContext } from "@/contracts/trivia";
import { isLabelInContext } from "./aliasContext";

export interface AutocompleteEntity {
  readonly id: string;
  readonly canonicalName: string;
  readonly aliases: readonly string[];
  readonly subtitle?: string;
  readonly category: PromptCategory;
  readonly isSyntheticFixture?: boolean;
}

export interface TextHighlightRange {
  readonly start: number;
  readonly end: number;
}

export type AutocompleteMatchKind =
  | "exact_canonical"
  | "exact_alias"
  | "prefix_canonical"
  | "prefix_alias"
  | "word_prefix_canonical"
  | "word_prefix_alias"
  | "substring_canonical"
  | "substring_alias"
  | "fuzzy_canonical"
  | "fuzzy_alias";

export interface AutocompleteSuggestion {
  readonly entity: AutocompleteEntity;
  readonly score: number;
  readonly matchKind: AutocompleteMatchKind;
  readonly matchedAlias?: string;
  readonly highlightRanges: readonly TextHighlightRange[];
  readonly aliasHighlightRanges?: readonly TextHighlightRange[];
}

export interface AutocompleteRankOptions {
  readonly category?: PromptCategory;
  readonly context?: TriviaPromptContext;
  readonly limit?: number;
}

const DEFAULT_SUGGESTION_LIMIT = 8;

const FOOTBALL_TRANSLITERATIONS: Readonly<Record<string, string>> = {
  ø: "o",
  Ø: "o",
  ł: "l",
  Ł: "l",
  ß: "ss",
  ẞ: "ss",
  æ: "ae",
  Æ: "ae",
  đ: "d",
  Đ: "d",
  ı: "i",
  İ: "i",
  œ: "oe",
  Œ: "oe",
  ð: "d",
  Ð: "d",
  þ: "th",
  Þ: "th",
};

const APOSTROPHE_CHARS = new Set(["'", "’", "‘", "`", "ʼ"]);

interface NormalizedSpanMap {
  readonly normalized: string;
  readonly charStarts: readonly number[];
  readonly charEnds: readonly number[];
}

function isCombiningMark(char: string): boolean {
  const code = char.charCodeAt(0);
  return code >= 0x0300 && code <= 0x036f;
}

function normalizeWithSpanMap(raw: string): NormalizedSpanMap {
  const chars: string[] = [];
  const starts: number[] = [];
  const ends: number[] = [];

  let pendingSpace = false;
  let pendingSpaceStart = -1;
  let pendingSpaceEnd = -1;

  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (!ch) {
      continue;
    }

    if (isCombiningMark(ch)) {
      // Attach combining diacritic to the previous emitted char end boundary
      if (ends.length > 0 && !pendingSpace) {
        const lastIdx = ends.length - 1;
        ends[lastIdx] = i + 1;
      }
      continue;
    }

    if (APOSTROPHE_CHARS.has(ch)) {
      // Strip apostrophes cleanly without inserting a space (e.g. N'Golo -> ngolo)
      continue;
    }

    const mapped = FOOTBALL_TRANSLITERATIONS[ch];
    const decomposed =
      mapped !== undefined
        ? mapped
        : ch
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase();

    // Advance end index past any immediate combining marks in the original raw string
    let spanEnd = i + 1;
    while (spanEnd < raw.length) {
      const nextCh = raw[spanEnd];
      if (nextCh && isCombiningMark(nextCh)) {
        spanEnd += 1;
      } else {
        break;
      }
    }

    let emittedAlphaNum = false;
    for (let j = 0; j < decomposed.length; j += 1) {
      const outCh = decomposed[j];
      if (!outCh) {
        continue;
      }
      const code = outCh.charCodeAt(0);
      const isAlphaNum =
        (code >= 97 && code <= 122) || (code >= 48 && code <= 57);
      if (isAlphaNum) {
        if (pendingSpace && chars.length > 0) {
          chars.push(" ");
          starts.push(pendingSpaceStart);
          ends.push(pendingSpaceEnd);
        }
        pendingSpace = false;
        chars.push(outCh);
        starts.push(i);
        ends.push(spanEnd);
        emittedAlphaNum = true;
      }
    }

    if (!emittedAlphaNum && chars.length > 0) {
      if (!pendingSpace) {
        pendingSpace = true;
        pendingSpaceStart = i;
      }
      pendingSpaceEnd = spanEnd;
    }

    if (spanEnd > i + 1) {
      i = spanEnd - 1;
    }
  }

  return {
    normalized: chars.join(""),
    charStarts: starts,
    charEnds: ends,
  };
}

/**
 * Normalizes football names, clubs, and trivia inputs for deterministic comparison:
 * - Lowercases, trims, collapses whitespace
 * - Strips Unicode NFD diacritics (Mbappé -> mbappe, Özil -> ozil, Müller -> muller)
 * - Applies football-specific Latin transliterations (ø -> o, ł -> l, ß -> ss, æ -> ae, đ -> d, ı/İ -> i)
 * - Removes apostrophes cleanly (N'Golo -> ngolo) and normalizes periods/hyphens (St. Etienne -> st etienne)
 */
export function normalizeFootballText(raw: string): string {
  return normalizeWithSpanMap(raw).normalized;
}

function mapNormalizedRangeToOriginal(
  map: NormalizedSpanMap,
  normStart: number,
  normEnd: number
): readonly TextHighlightRange[] {
  if (
    normStart < 0 ||
    normEnd <= normStart ||
    normEnd > map.normalized.length
  ) {
    return [];
  }
  const origStart = map.charStarts[normStart];
  const origEnd = map.charEnds[normEnd - 1];
  if (origStart === undefined || origEnd === undefined || origEnd <= origStart) {
    return [];
  }
  return [{ start: origStart, end: origEnd }];
}

function getWordStartIndices(normalized: string): readonly number[] {
  const starts: number[] = [];
  if (normalized.length === 0) {
    return starts;
  }
  starts.push(0);
  for (let i = 1; i < normalized.length; i += 1) {
    if (normalized[i - 1] === " " && normalized[i] !== " ") {
      starts.push(i);
    }
  }
  return starts;
}

interface WordToken {
  readonly text: string;
  readonly start: number;
  readonly end: number;
}

function getWordTokens(normalized: string): readonly WordToken[] {
  const tokens: WordToken[] = [];
  let tokenStart = -1;

  for (let i = 0; i <= normalized.length; i += 1) {
    const ch = normalized[i];
    if (ch && ch !== " ") {
      if (tokenStart === -1) {
        tokenStart = i;
      }
    } else if (tokenStart !== -1) {
      tokens.push({
        text: normalized.slice(tokenStart, i),
        start: tokenStart,
        end: i,
      });
      tokenStart = -1;
    }
  }

  return tokens;
}

function boundedLevenshtein(
  a: string,
  b: string,
  maxDistance: number
): number | null {
  const lenA = a.length;
  const lenB = b.length;
  if (Math.abs(lenA - lenB) > maxDistance) {
    return null;
  }
  if (lenA === 0) {
    return lenB <= maxDistance ? lenB : null;
  }
  if (lenB === 0) {
    return lenA <= maxDistance ? lenA : null;
  }

  let prev = new Array<number>(lenB + 1);
  let curr = new Array<number>(lenB + 1);
  for (let j = 0; j <= lenB; j += 1) {
    prev[j] = j;
  }

  for (let i = 1; i <= lenA; i += 1) {
    curr[0] = i;
    let rowMin = curr[0]!;
    const charA = a[i - 1];

    for (let j = 1; j <= lenB; j += 1) {
      const cost = charA === b[j - 1] ? 0 : 1;
      const deletion = (prev[j] ?? maxDistance + 1) + 1;
      const insertion = (curr[j - 1] ?? maxDistance + 1) + 1;
      const substitution = (prev[j - 1] ?? maxDistance + 1) + cost;
      const best = Math.min(deletion, insertion, substitution);
      curr[j] = best;
      if (best < rowMin) {
        rowMin = best;
      }
    }

    if (rowMin > maxDistance) {
      return null;
    }

    const swap = prev;
    prev = curr;
    curr = swap;
  }

  const finalDistance = prev[lenB] ?? maxDistance + 1;
  return finalDistance <= maxDistance ? finalDistance : null;
}

interface CandidateScore {
  readonly score: number;
  readonly matchKind: AutocompleteMatchKind;
  readonly ranges: readonly TextHighlightRange[];
}

function evaluateTargetMatch(
  normalizedQuery: string,
  targetMap: NormalizedSpanMap,
  isAlias: boolean
): CandidateScore | null {
  const target = targetMap.normalized;
  if (target.length === 0) {
    return null;
  }

  const qLen = normalizedQuery.length;
  const closenessBonus = Math.max(0, 40 - Math.abs(target.length - qLen));

  // 1. Exact match
  if (target === normalizedQuery) {
    return {
      score: isAlias ? 900 : 1000,
      matchKind: isAlias ? "exact_alias" : "exact_canonical",
      ranges: mapNormalizedRangeToOriginal(targetMap, 0, target.length),
    };
  }

  // 2. Prefix match
  if (target.startsWith(normalizedQuery)) {
    return {
      score: (isAlias ? 700 : 800) + closenessBonus,
      matchKind: isAlias ? "prefix_alias" : "prefix_canonical",
      ranges: mapNormalizedRangeToOriginal(targetMap, 0, qLen),
    };
  }

  // 3. Word-boundary prefix match (non-leading words)
  const wordStarts = getWordStartIndices(target);
  for (let i = 1; i < wordStarts.length; i += 1) {
    const startIdx = wordStarts[i];
    if (startIdx !== undefined && target.startsWith(normalizedQuery, startIdx)) {
      return {
        score: (isAlias ? 550 : 600) + closenessBonus,
        matchKind: isAlias ? "word_prefix_alias" : "word_prefix_canonical",
        ranges: mapNormalizedRangeToOriginal(
          targetMap,
          startIdx,
          startIdx + qLen
        ),
      };
    }
  }

  // 4. Substring match (only for queries >= 2 chars to avoid single-char noise)
  if (qLen >= 2) {
    const subIdx = target.indexOf(normalizedQuery);
    if (subIdx >= 0) {
      return {
        score: (isAlias ? 400 : 450) + Math.max(0, 20 - subIdx),
        matchKind: isAlias ? "substring_alias" : "substring_canonical",
        ranges: mapNormalizedRangeToOriginal(targetMap, subIdx, subIdx + qLen),
      };
    }
  }

  // 5. Bounded typo-tolerant fuzzy match (strictly for queries >= 3 chars)
  if (qLen >= 3) {
    const maxDist = qLen <= 5 ? 1 : 2;
    let bestDist: number | null = null;
    let bestStart = 0;
    let bestEnd = target.length;

    const fullDist = boundedLevenshtein(normalizedQuery, target, maxDist);
    if (fullDist !== null) {
      bestDist = fullDist;
      bestStart = 0;
      bestEnd = target.length;
    }

    const tokens = getWordTokens(target);
    for (const token of tokens) {
      if (token.text.length < 3) {
        continue;
      }
      const tokenDist = boundedLevenshtein(
        normalizedQuery,
        token.text,
        maxDist
      );
      if (tokenDist !== null && (bestDist === null || tokenDist < bestDist)) {
        bestDist = tokenDist;
        bestStart = token.start;
        bestEnd = token.end;
      }
    }

    if (bestDist !== null) {
      const distancePenalty = bestDist * 30;
      return {
        score: (isAlias ? 200 : 250) - distancePenalty,
        matchKind: isAlias ? "fuzzy_alias" : "fuzzy_canonical",
        ranges: mapNormalizedRangeToOriginal(targetMap, bestStart, bestEnd),
      };
    }
  }

  return null;
}

/**
 * Pure, deterministic, client-safe autocomplete ranker.
 * Never depends on answer keys or rarity tiers.
 */
export function rankAutocompleteSuggestions(
  query: string,
  catalog: readonly AutocompleteEntity[],
  options: AutocompleteRankOptions = {}
): AutocompleteSuggestion[] {
  const normalizedQuery = normalizeFootballText(query);
  if (normalizedQuery.length === 0) {
    return [];
  }

  const limit =
    options.limit !== undefined
      ? Math.max(0, Math.floor(options.limit))
      : DEFAULT_SUGGESTION_LIMIT;
  if (limit === 0) {
    return [];
  }

  const scored: AutocompleteSuggestion[] = [];

  for (const entity of catalog) {
    if (options.category && entity.category !== options.category) {
      continue;
    }

    const canonicalMap = normalizeWithSpanMap(entity.canonicalName);
    if (options.context && !isLabelInContext(entity.category, canonicalMap.normalized, options.context)) {
      continue;
    }
    const canonicalMatch = evaluateTargetMatch(
      normalizedQuery,
      canonicalMap,
      false
    );

    let bestAliasMatch: {
      readonly alias: string;
      readonly candidate: CandidateScore;
    } | null = null;

    let restrictedExactMatch = false;
    for (const alias of entity.aliases) {
      const aliasMap = normalizeWithSpanMap(alias);
      if (options.context && !isLabelInContext(entity.category, aliasMap.normalized, options.context)) {
        // A former spelling can be one edit away from the canonical name.
        // Never silently turn an exact restricted alias into a fuzzy lock-in.
        if (aliasMap.normalized === normalizedQuery) {
          restrictedExactMatch = true;
          break;
        }
        continue;
      }
      const aliasCandidate = evaluateTargetMatch(
        normalizedQuery,
        aliasMap,
        true
      );
      if (
        aliasCandidate &&
        (!bestAliasMatch ||
          aliasCandidate.score > bestAliasMatch.candidate.score)
      ) {
        bestAliasMatch = { alias, candidate: aliasCandidate };
      }
    }

    if (restrictedExactMatch) continue;

    const useAlias =
      bestAliasMatch !== null &&
      (canonicalMatch === null ||
        bestAliasMatch.candidate.score > canonicalMatch.score);

    if (useAlias && bestAliasMatch) {
      scored.push({
        entity,
        score: bestAliasMatch.candidate.score,
        matchKind: bestAliasMatch.candidate.matchKind,
        matchedAlias: bestAliasMatch.alias,
        highlightRanges: canonicalMatch ? canonicalMatch.ranges : [],
        aliasHighlightRanges: bestAliasMatch.candidate.ranges,
      });
    } else if (canonicalMatch) {
      scored.push({
        entity,
        score: canonicalMatch.score,
        matchKind: canonicalMatch.matchKind,
        highlightRanges: canonicalMatch.ranges,
      });
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    if (a.entity.canonicalName.length !== b.entity.canonicalName.length) {
      return a.entity.canonicalName.length - b.entity.canonicalName.length;
    }
    const nameCompare = a.entity.canonicalName.localeCompare(
      b.entity.canonicalName,
      "en"
    );
    if (nameCompare !== 0) {
      return nameCompare;
    }
    return a.entity.id.localeCompare(b.entity.id, "en");
  });

  return scored.slice(0, limit);
}

import type {
  DailyAlreadyPlayedDetails,
  DailyDateRolledDetails,
  DailyInProgressDetails,
  PostMatchRareExample,
} from "@/contracts/repositories";
import type {
  MatchState,
  MatchSummary,
  TriviaPromptPublic,
} from "@/contracts/trivia";
import { getDeviceId } from "@/repositories/local/deviceId";

export class ApiRequestError<Details extends object = Readonly<Record<string, unknown>>> extends Error {
  readonly status: number;
  readonly code: string;

  constructor(
    status: number,
    code: string,
    message: string,
    readonly details?: Details
  ) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
    this.code = code;
  }
}

export class DailyDateRolledError extends ApiRequestError<DailyDateRolledDetails> {
  declare readonly code: "DAILY_DATE_ROLLED";
  declare readonly details: DailyDateRolledDetails;

  constructor(message: string, details: DailyDateRolledDetails) {
    super(409, "DAILY_DATE_ROLLED", message, details);
    this.name = "DailyDateRolledError";
  }
}

export class DailyAlreadyPlayedError extends ApiRequestError<DailyAlreadyPlayedDetails> {
  declare readonly code: "DAILY_ALREADY_PLAYED";
  declare readonly details: DailyAlreadyPlayedDetails;

  constructor(message: string, details: DailyAlreadyPlayedDetails) {
    super(409, "DAILY_ALREADY_PLAYED", message, details);
    this.name = "DailyAlreadyPlayedError";
  }
}

export class DailyInProgressError extends ApiRequestError<DailyInProgressDetails> {
  declare readonly code: "DAILY_IN_PROGRESS";
  declare readonly details: DailyInProgressDetails;

  constructor(message: string, details: DailyInProgressDetails) {
    super(409, "DAILY_IN_PROGRESS", message, details);
    this.name = "DailyInProgressError";
  }
}

export interface ApiClientOptions {
  readonly baseUrl?: string;
  readonly fetchImpl?: typeof fetch;
}

/** A request that hangs must end in an error, or the match waits without ever offering Retry. */
export const API_REQUEST_TIMEOUT_MS = 10_000;
/** The current match and the few before it. Older ones are not read again in this session. */
const MAX_REMEMBERED_MATCHES = 4;

export interface ServerMatchTiming {
  readonly currentPromptIndex: number;
  /** Server clock at the moment of the response. A retried advance returns the original, older deadlines. */
  readonly serverNowIso?: string;
  readonly previewEndsAtIso: string;
  readonly answerDeadlineIso: string;
  readonly answerDurationMs: number;
}

export interface CompletedMatchBundle {
  readonly summary: MatchSummary;
  readonly rareExamples: Readonly<Record<string, PostMatchRareExample>>;
}

export interface ApiMatchSessionBridge {
  readonly clientIdsByMatchId: Map<string, string>;
  readonly matchesById: Map<string, MatchState>;
  readonly timingsByMatchId: Map<string, ServerMatchTiming>;
  readonly promptsById: Map<string, TriviaPromptPublic>;
  readonly evaluatedPromptKeys: Set<string>;
  readonly matchIdByPromptKey: Map<string, string>;
  readonly completionPromisesByMatchId: Map<
    string,
    Promise<CompletedMatchBundle>
  >;
  readonly rareExamplesByPromptKey: Map<
    string,
    Readonly<Record<string, PostMatchRareExample>>
  >;
}

export function createApiMatchSessionBridge(): ApiMatchSessionBridge {
  return {
    clientIdsByMatchId: new Map(),
    matchesById: new Map(),
    timingsByMatchId: new Map(),
    promptsById: new Map(),
    evaluatedPromptKeys: new Set(),
    matchIdByPromptKey: new Map(),
    completionPromisesByMatchId: new Map(),
    rareExamplesByPromptKey: new Map(),
  };
}

export function getMatchClientHeaders(bridge: ApiMatchSessionBridge, matchId: string): HeadersInit | undefined {
  const clientId = bridge.clientIdsByMatchId.get(matchId) ?? getDeviceId();
  return clientId ? { "x-fk-client-id": clientId } : undefined;
}

/** Drops everything kept for older matches, so a long session does not grow. */
export function forgetOldMatches(bridge: ApiMatchSessionBridge): void {
  const matches = [...bridge.matchesById.values()];
  for (const match of matches.slice(0, Math.max(0, matches.length - MAX_REMEMBERED_MATCHES))) {
    const { matchId } = match;
    const promptKey = makePromptListKey(match.prompts.map((prompt) => prompt.id));
    bridge.matchesById.delete(matchId);
    bridge.clientIdsByMatchId.delete(matchId);
    bridge.timingsByMatchId.delete(matchId);
    bridge.completionPromisesByMatchId.delete(matchId);
    match.prompts.forEach((_, index) =>
      bridge.evaluatedPromptKeys.delete(makeEvaluatedPromptKey(matchId, index))
    );
    if (bridge.matchIdByPromptKey.get(promptKey) === matchId) {
      bridge.matchIdByPromptKey.delete(promptKey);
      bridge.rareExamplesByPromptKey.delete(promptKey);
    }
  }
}

let defaultBridge: ApiMatchSessionBridge | null = null;

export function getDefaultApiSessionBridge(): ApiMatchSessionBridge {
  if (!defaultBridge) {
    defaultBridge = createApiMatchSessionBridge();
  }
  return defaultBridge;
}

export function makePromptListKey(promptIds: readonly string[]): string {
  return promptIds.join(",");
}

export function makeEvaluatedPromptKey(
  matchId: string,
  promptIndex: number
): string {
  return `${matchId}::${promptIndex}`;
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
  options: ApiClientOptions = {},
  onResponse?: (response: Response) => void
): Promise<T> {
  const fetchFn = options.fetchImpl ?? globalThis.fetch;
  if (typeof fetchFn !== "function") {
    throw new ApiRequestError(
      0,
      "FETCH_UNAVAILABLE",
      "Fetch API is not available in this environment."
    );
  }

  const baseUrl = (options.baseUrl ?? "").replace(/\/$/, "");
  const url = `${baseUrl}${path}`;

  const headers = new Headers(init.headers);
  if (init.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), API_REQUEST_TIMEOUT_MS);
  try {
    return await readResponse<T>(
      await fetchFn(url, { ...init, headers, cache: "no-store", signal: controller.signal }),
      onResponse
    );
  } catch (error) {
    if (controller.signal.aborted) {
      throw new ApiRequestError(0, "REQUEST_TIMEOUT", "The server took too long to answer.");
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

async function readResponse<T>(
  response: Response,
  onResponse?: (response: Response) => void
): Promise<T> {

  if (!response.ok) {
    let code = "REQUEST_FAILED";
    let message = `Request failed with status ${response.status}.`;
    let details: Readonly<Record<string, unknown>> | undefined;
    try {
      const errorPayload = (await response.json()) as {
        error?: { code?: string; message?: string; details?: Readonly<Record<string, unknown>> };
      };
      if (errorPayload?.error?.code) {
        code = errorPayload.error.code;
      }
      if (errorPayload?.error?.message) {
        message = errorPayload.error.message;
      }
      details = errorPayload?.error?.details;
    } catch {
      // Fall back to generic status message when response body is not JSON.
    }
    if (response.status === 409) {
      if (code === "DAILY_DATE_ROLLED" && typeof details?.serverDailyDateUtc === "string") {
        throw new DailyDateRolledError(message, { serverDailyDateUtc: details.serverDailyDateUtc });
      }
      if (code === "DAILY_IN_PROGRESS") {
        const matchId =
          typeof details?.matchId === "string"
            ? details.matchId
            : typeof details?.existingMatchId === "string"
              ? details.existingMatchId
              : null;
        if (matchId) {
          throw new DailyInProgressError(message, {
            matchId,
            existingMatchId: matchId,
          });
        }
      }
      if (code === "DAILY_ALREADY_PLAYED") {
        const existingMatchId =
          typeof details?.existingMatchId === "string"
            ? details.existingMatchId
            : typeof details?.matchId === "string"
              ? details.matchId
              : null;
        if (existingMatchId) {
          throw new DailyAlreadyPlayedError(message, {
            existingMatchId,
            matchId: existingMatchId,
            ...(details?.summary ? { summary: details.summary as MatchSummary } : {}),
          });
        }
      }
    }
    throw new ApiRequestError(response.status, code, message, details);
  }

  onResponse?.(response);
  return (await response.json()) as T;
}

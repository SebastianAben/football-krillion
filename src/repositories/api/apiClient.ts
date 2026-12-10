import type { PostMatchRareExample } from "@/contracts/repositories";
import type {
  MatchState,
  MatchSummary,
  TriviaPromptPublic,
} from "@/contracts/trivia";

export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
    this.code = code;
  }
}

export interface ApiClientOptions {
  readonly baseUrl?: string;
  readonly fetchImpl?: typeof fetch;
}

export interface ServerMatchTiming {
  readonly currentPromptIndex: number;
  readonly previewEndsAtIso: string;
  readonly answerDeadlineIso: string;
  readonly answerDurationMs: number;
}

export interface CompletedMatchBundle {
  readonly summary: MatchSummary;
  readonly rareExamples: Readonly<Record<string, PostMatchRareExample>>;
}

export interface ApiMatchSessionBridge {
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
    matchesById: new Map(),
    timingsByMatchId: new Map(),
    promptsById: new Map(),
    evaluatedPromptKeys: new Set(),
    matchIdByPromptKey: new Map(),
    completionPromisesByMatchId: new Map(),
    rareExamplesByPromptKey: new Map(),
  };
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
  options: ApiClientOptions = {}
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

  const response = await fetchFn(url, {
    ...init,
    headers,
    cache: "no-store",
  });

  if (!response.ok) {
    let code = "REQUEST_FAILED";
    let message = `Request failed with status ${response.status}.`;
    try {
      const errorPayload = (await response.json()) as {
        error?: { code?: string; message?: string };
      };
      if (errorPayload?.error?.code) {
        code = errorPayload.error.code;
      }
      if (errorPayload?.error?.message) {
        message = errorPayload.error.message;
      }
    } catch {
      // Fall back to generic status message when response body is not JSON.
    }
    throw new ApiRequestError(response.status, code, message);
  }

  return (await response.json()) as T;
}

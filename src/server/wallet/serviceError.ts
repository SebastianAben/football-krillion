export const TRIVIA_SERVICE_ERROR_BRAND = Symbol.for(
  "football_krillion.TriviaServiceError"
);

const VALID_SERVICE_STATUS_CODES = new Set<number>([
  400, 403, 404, 409, 413, 503,
]);

export type TriviaServiceStatusCode = 400 | 403 | 404 | 409 | 413 | 503;

export class TriviaServiceError extends Error {
  readonly [TRIVIA_SERVICE_ERROR_BRAND] = true;
  readonly statusCode: TriviaServiceStatusCode;
  readonly code: string;

  constructor(
    statusCode: TriviaServiceStatusCode,
    code: string,
    message: string,
    readonly details?: Readonly<Record<string, unknown>>
  ) {
    super(message);
    this.name = "TriviaServiceError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function isTriviaServiceError(
  error: unknown
): error is TriviaServiceError {
  if (error instanceof TriviaServiceError) {
    return true;
  }
  if (!error || typeof error !== "object") {
    return false;
  }
  const candidate = error as Partial<TriviaServiceError> & {
    readonly [TRIVIA_SERVICE_ERROR_BRAND]?: unknown;
  };
  return (
    (candidate[TRIVIA_SERVICE_ERROR_BRAND] === true ||
      candidate.name === "TriviaServiceError") &&
    typeof candidate.statusCode === "number" &&
    VALID_SERVICE_STATUS_CODES.has(candidate.statusCode) &&
    typeof candidate.code === "string" &&
    typeof candidate.message === "string"
  );
}

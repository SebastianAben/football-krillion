import { NextResponse } from "next/server";
import { TriviaServiceError } from "./serverTriviaService";

export function jsonNoStore<T>(body: T, status = 200): NextResponse<T> {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}

export async function parseJsonObject(
  request: Request
): Promise<Record<string, unknown>> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new TriviaServiceError(
      400,
      "INVALID_JSON",
      "Request body must be valid JSON."
    );
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new TriviaServiceError(
      400,
      "INVALID_BODY",
      "Request body must be a JSON object."
    );
  }
  return raw as Record<string, unknown>;
}

export function handleRouteError(error: unknown): NextResponse {
  if (error instanceof TriviaServiceError) {
    return jsonNoStore(
      {
        error: {
          code: error.code,
          message: error.message,
        },
      },
      error.statusCode
    );
  }

  return jsonNoStore(
    {
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected server error occurred.",
      },
    },
    500
  );
}

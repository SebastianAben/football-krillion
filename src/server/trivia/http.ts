import { NextResponse, type NextRequest } from "next/server";
import { DEVICE_ID_PATTERN } from "@/contracts/repositories";
import { TriviaServiceError, isTriviaServiceError } from "./serverTriviaService";

const MAX_JSON_BODY_BYTES = 64 * 1024;

export function jsonNoStore<T>(body: T, status = 200): NextResponse<T> {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}

export function getMatchClientId(request: NextRequest): string | undefined {
  return request.headers.get("x-fk-client-id") ?? request.nextUrl.searchParams.get("clientId") ?? undefined;
}

export function requireClientId(request: NextRequest): string {
  const raw = getMatchClientId(request);
  if (typeof raw !== "string" || !DEVICE_ID_PATTERN.test(raw)) {
    throw new TriviaServiceError(
      400,
      "INVALID_CLIENT_ID",
      "A valid device UUID is required in the x-fk-client-id header."
    );
  }
  return raw.toLowerCase();
}

async function readBodyText(request: Request): Promise<string> {
  if (!request.body) return "";

  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let bytesRead = 0;
  let body = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytesRead += value.byteLength;
      if (bytesRead > MAX_JSON_BODY_BYTES) {
        void reader.cancel().catch(() => {});
        throw new TriviaServiceError(413, "PAYLOAD_TOO_LARGE", "Request body must be 64 KiB or fewer.");
      }
      body += decoder.decode(value, { stream: true });
    }
    return body + decoder.decode();
  } finally {
    reader.releaseLock();
  }
}

/**
 * Over real HTTP a request without a body still has a non-null, empty `request.body` stream.
 * Pass `optional` where the body may be left out, instead of testing `request.body`.
 */
export async function parseJsonObject(
  request: Request,
  { optional = false }: { readonly optional?: boolean } = {}
): Promise<Record<string, unknown>> {
  let raw: unknown;
  try {
    const text = await readBodyText(request);
    if (optional && text.trim().length === 0) return {};
    raw = JSON.parse(text);
  } catch (error) {
    if (isTriviaServiceError(error)) throw error;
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
  if (isTriviaServiceError(error)) {
    return jsonNoStore(
      {
        error: {
          code: error.code,
          message: error.message,
          ...(error.details ? { details: error.details } : {}),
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

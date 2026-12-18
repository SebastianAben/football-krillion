import type { NextRequest } from "next/server";
import {
  TriviaServiceError,
  getMatchClientId,
  getServerTriviaService,
  handleRouteError,
  jsonNoStore,
  parseJsonObject,
} from "@/server/trivia";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await parseJsonObject(request);

    if (typeof body.matchId !== "string" || body.matchId.trim().length === 0) {
      throw new TriviaServiceError(
        400,
        "INVALID_MATCH_ID",
        "matchId must be a non-empty string."
      );
    }
    if (typeof body.promptId !== "string" || body.promptId.trim().length === 0) {
      throw new TriviaServiceError(
        400,
        "INVALID_PROMPT_ID",
        "promptId must be a non-empty string."
      );
    }
    if (typeof body.answer !== "string" || body.answer.trim().length === 0) {
      throw new TriviaServiceError(
        400,
        "INVALID_ANSWER",
        "answer must be a non-empty string."
      );
    }
    if (body.note !== undefined && typeof body.note !== "string") {
      throw new TriviaServiceError(
        400,
        "INVALID_NOTE",
        "note must be a string."
      );
    }

    const service = getServerTriviaService();
    service.reportMissingAnswer(
      {
        matchId: body.matchId,
        promptId: body.promptId,
        answer: body.answer,
        note: body.note ?? "",
      },
      getMatchClientId(request)
    );

    return jsonNoStore({ ok: true as const }, 201);
  } catch (error) {
    return handleRouteError(error);
  }
}

import type { NextRequest } from "next/server";
import { MATCH_CONFIG } from "@/contracts/game";
import {
  TriviaServiceError,
  getMatchClientId,
  getServerTriviaService,
  handleRouteError,
  jsonNoStore,
  parseJsonObject,
} from "@/server/trivia";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ matchId: string }> }
) {
  try {
    const { matchId } = await context.params;
    const trimmedId = matchId.trim();
    if (trimmedId.length === 0) {
      throw new TriviaServiceError(
        400,
        "INVALID_MATCH_ID",
        "matchId is required."
      );
    }

    const body = await parseJsonObject(request);
    if (typeof body.promptId !== "string" || body.promptId.trim().length === 0) {
      throw new TriviaServiceError(
        400,
        "INVALID_PROMPT_ID",
        "promptId must be a non-empty string."
      );
    }
    if (typeof body.rawInput !== "string") {
      throw new TriviaServiceError(
        400,
        "INVALID_RAW_INPUT",
        "rawInput must be a string."
      );
    }
    if (body.rawInput.length > MATCH_CONFIG.maxAnswerLength) {
      throw new TriviaServiceError(
        400,
        "INPUT_TOO_LONG",
        `rawInput must be ${MATCH_CONFIG.maxAnswerLength} characters or fewer.`
      );
    }
    if (body.timedOut !== undefined && typeof body.timedOut !== "boolean") {
      throw new TriviaServiceError(
        400,
        "INVALID_TIMED_OUT",
        "timedOut must be a boolean when provided."
      );
    }
    if (body.animationId !== undefined && typeof body.animationId !== "string") {
      throw new TriviaServiceError(
        400,
        "INVALID_ANIMATION_ID",
        "animationId must be a string when provided."
      );
    }

    const service = getServerTriviaService();
    const evaluation = service.evaluateAnswer(trimmedId, {
      promptId: body.promptId.trim(),
      rawInput: body.rawInput,
      timedOut: body.timedOut,
      animationId: body.animationId,
    }, getMatchClientId(request));

    return jsonNoStore(evaluation, 200);
  } catch (error) {
    return handleRouteError(error);
  }
}

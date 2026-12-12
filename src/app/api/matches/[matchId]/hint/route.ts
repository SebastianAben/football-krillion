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

    const service = getServerTriviaService();
    const hint = service.requestHint(trimmedId, body.promptId.trim(), getMatchClientId(request));
    return jsonNoStore({ hint }, 200);
  } catch (error) {
    return handleRouteError(error);
  }
}

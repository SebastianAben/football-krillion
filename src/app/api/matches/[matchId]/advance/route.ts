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

    const { fromPromptIndex } = await parseJsonObject(request, { optional: true });
    if (
      fromPromptIndex !== undefined &&
      (typeof fromPromptIndex !== "number" ||
        !Number.isInteger(fromPromptIndex) ||
        fromPromptIndex < 0)
    ) {
      throw new TriviaServiceError(
        400,
        "INVALID_PROMPT_INDEX",
        "fromPromptIndex must be a non-negative integer."
      );
    }

    const service = getServerTriviaService();
    const advanced = service.advancePrompt(
      trimmedId,
      getMatchClientId(request),
      fromPromptIndex !== undefined ? { fromPromptIndex } : undefined
    );
    return jsonNoStore(advanced, 200);
  } catch (error) {
    return handleRouteError(error);
  }
}

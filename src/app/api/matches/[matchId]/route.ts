import type { NextRequest } from "next/server";
import {
  TriviaServiceError,
  getServerTriviaService,
  handleRouteError,
  jsonNoStore,
} from "@/server/trivia";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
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

    const service = getServerTriviaService();
    const state = service.getMatchPublicState(trimmedId);
    if (!state) {
      throw new TriviaServiceError(
        404,
        "MATCH_NOT_FOUND",
        `Match "${trimmedId}" was not found.`
      );
    }

    return jsonNoStore(state, 200);
  } catch (error) {
    return handleRouteError(error);
  }
}

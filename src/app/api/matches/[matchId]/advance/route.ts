import type { NextRequest } from "next/server";
import {
  TriviaServiceError,
  getMatchClientId,
  getServerTriviaService,
  handleRouteError,
  jsonNoStore,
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

    const service = getServerTriviaService();
    const advanced = service.advancePrompt(trimmedId, getMatchClientId(request));
    return jsonNoStore(advanced, 200);
  } catch (error) {
    return handleRouteError(error);
  }
}

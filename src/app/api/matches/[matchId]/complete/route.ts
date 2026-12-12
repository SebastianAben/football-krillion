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

    let forfeit: boolean | undefined;
    if (request.body) {
      const body = await parseJsonObject(request);
      if (body.forfeit !== undefined && typeof body.forfeit !== "boolean") {
        throw new TriviaServiceError(400, "INVALID_FORFEIT", "forfeit must be a boolean.");
      }
      forfeit = body.forfeit;
    }
    const service = getServerTriviaService();
    const completed = service.completeMatch(trimmedId, { forfeit }, getMatchClientId(request));
    return jsonNoStore(completed, 200);
  } catch (error) {
    return handleRouteError(error);
  }
}

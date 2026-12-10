import type { NextRequest } from "next/server";
import {
  TriviaServiceError,
  getServerTriviaService,
  handleRouteError,
  isPromptCategory,
  jsonNoStore,
} from "@/server/trivia";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const categoryParam = request.nextUrl.searchParams.get("category");
    let category = undefined;

    if (categoryParam !== null && categoryParam.trim().length > 0) {
      const normalized = categoryParam.trim();
      if (!isPromptCategory(normalized)) {
        throw new TriviaServiceError(
          400,
          "INVALID_CATEGORY",
          `Invalid entity category "${normalized}".`
        );
      }
      category = normalized;
    }

    const service = getServerTriviaService();
    const payload = service.getEntities(category);
    return jsonNoStore(payload, 200);
  } catch (error) {
    return handleRouteError(error);
  }
}

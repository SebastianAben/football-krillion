import type { NextRequest } from "next/server";
import type { WalletDevAction } from "@/contracts/gacha";
import {
  TriviaServiceError,
  handleRouteError,
  jsonNoStore,
  parseJsonObject,
  requireClientId,
} from "@/server/trivia";
import { getServerWalletService } from "@/server/wallet";

export const dynamic = "force-dynamic";

const DEV_ACTIONS = new Set<string>(["unlock_all", "add_coins", "reset"]);

export async function POST(request: NextRequest) {
  try {
    if (
      process.env.NODE_ENV === "production" &&
      process.env.FK_DEV_TOOLS !== "1"
    ) {
      throw new TriviaServiceError(404, "NOT_FOUND", "Not found.");
    }

    const deviceId = requireClientId(request);
    const body = await parseJsonObject(request);

    if (typeof body.action !== "string" || !DEV_ACTIONS.has(body.action)) {
      throw new TriviaServiceError(
        400,
        "INVALID_DEV_ACTION",
        'action must be "unlock_all", "add_coins", or "reset".'
      );
    }

    const result = getServerWalletService().runDevActionResponse(
      deviceId,
      body.action as WalletDevAction
    );
    return jsonNoStore(result, 200);
  } catch (error) {
    return handleRouteError(error);
  }
}

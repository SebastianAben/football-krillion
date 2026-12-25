import type { NextRequest } from "next/server";
import {
  TriviaServiceError,
  handleRouteError,
  jsonNoStore,
  parseJsonObject,
  requireClientId,
} from "@/server/trivia";
import { getServerWalletService } from "@/server/wallet";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const deviceId = requireClientId(request);
    const body = await parseJsonObject(request);

    if (
      typeof body.krillCoins !== "number" ||
      !Number.isSafeInteger(body.krillCoins) ||
      body.krillCoins < 0
    ) {
      throw new TriviaServiceError(
        400,
        "INVALID_COINS",
        "krillCoins must be a non-negative integer."
      );
    }

    const result = getServerWalletService().importLegacyWalletResponse(
      deviceId,
      { krillCoins: body.krillCoins }
    );
    return jsonNoStore(result, 200);
  } catch (error) {
    return handleRouteError(error);
  }
}

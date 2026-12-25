import type { NextRequest } from "next/server";
import { DEVICE_ID_PATTERN } from "@/contracts/repositories";
import {
  TriviaServiceError,
  handleRouteError,
  jsonNoStore,
  parseJsonObject,
  requireClientId,
} from "@/server/trivia";
import { getServerWalletService } from "@/server/wallet";

export const dynamic = "force-dynamic";

const ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

export async function POST(request: NextRequest) {
  try {
    const deviceId = requireClientId(request);
    const body = await parseJsonObject(request);

    if (typeof body.skinId !== "string" || !ID_PATTERN.test(body.skinId)) {
      throw new TriviaServiceError(
        400,
        "INVALID_SKIN_ID",
        "skinId must be a 1–64 character ID using letters, digits, underscores, or hyphens."
      );
    }

    if (
      typeof body.requestId !== "string" ||
      !DEVICE_ID_PATTERN.test(body.requestId)
    ) {
      throw new TriviaServiceError(
        400,
        "INVALID_REQUEST_ID",
        "requestId must be a valid UUID."
      );
    }

    const result = getServerWalletService().buyWithShardsResponse(deviceId, {
      skinId: body.skinId,
      requestId: body.requestId,
    });
    return jsonNoStore(result, 200);
  } catch (error) {
    return handleRouteError(error);
  }
}

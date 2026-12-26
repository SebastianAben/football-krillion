import type { NextRequest } from "next/server";
import { DEVICE_ID_COOKIE } from "@/contracts/gacha";
import {
  getServerTriviaService,
  getSharedLocalTriviaStore,
  handleRouteError,
  jsonNoStore,
  requireClientId,
} from "@/server/trivia";
import {
  getServerWalletService,
  isDefaultServerWalletService,
} from "@/server/wallet";

export const dynamic = "force-dynamic";

const DEVICE_COOKIE_MAX_AGE_SECONDS = 400 * 24 * 60 * 60;

function isHttpsRequest(request: NextRequest): boolean {
  const forwardedProto = request.headers.get("x-forwarded-proto");
  if (forwardedProto) {
    const firstProto = forwardedProto.split(",")[0]?.trim().toLowerCase();
    if (firstProto === "https") return true;
    if (firstProto === "http") return false;
  }
  return request.nextUrl.protocol === "https:";
}

export async function GET(request: NextRequest) {
  try {
    const deviceId = requireClientId(request);
    const walletService = getServerWalletService();
    if (isDefaultServerWalletService(walletService)) {
      walletService.attachPendingCoinsSource(getSharedLocalTriviaStore());
      getServerTriviaService().settlePlayedMatches(deviceId);
    }

    const response = jsonNoStore(walletService.getWalletResponse(deviceId), 200);
    response.cookies.set(DEVICE_ID_COOKIE, deviceId, {
      maxAge: DEVICE_COOKIE_MAX_AGE_SECONDS,
      path: "/",
      sameSite: "lax",
      secure: isHttpsRequest(request),
      // Browser JS reads this cookie back if localStorage is cleared by Safari ITP.
      httpOnly: false,
    });
    return response;
  } catch (error) {
    return handleRouteError(error);
  }
}

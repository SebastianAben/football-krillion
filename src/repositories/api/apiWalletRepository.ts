import type {
  GachaPullResponse,
  WalletRepository,
  WalletResponse,
  WalletView,
} from "@/contracts/gacha";
import { getDeviceId } from "@/repositories/local/deviceId";
import { createSafeLocalStorage, type KeyValueStore } from "@/repositories/local/storage";
import { LOCAL_PREFERENCES_STORAGE_KEY } from "@/repositories/local/userPreferencesRepository";
import { ApiRequestError, apiRequest, type ApiClientOptions } from "./apiClient";

/** Where the browser kept its own coins before PB08. Only read, for the one-time move. */
export const OLD_INVENTORY_STORAGE_KEY = "football_krillion:skin_inventory:v1";
/** Set once the coins from before PB08 are on the server, or when there were none to move. */
export const WALLET_IMPORT_STORAGE_KEY = "football_krillion:wallet_import:v1";
/** Last answer of the server, shown until the next one arrives. Never sent back. */
export const WALLET_CACHE_STORAGE_KEY = "football_krillion:wallet_view:v1";

export interface ApiWalletRepositoryOptions extends ApiClientOptions {
  readonly store?: KeyValueStore;
  readonly deviceId?: () => string | null;
}

export type ApiWalletRepository = Required<WalletRepository>;

function isWalletView(value: unknown): value is WalletView {
  const wallet = value as Partial<WalletView> | null;
  return Boolean(wallet) && Array.isArray(wallet!.ownedSkinIds) && typeof wallet!.equippedSkinId === "string" &&
    [wallet!.krillCoins, wallet!.gachaTickets, wallet!.jerseyShards].every((n) => Number.isSafeInteger(n));
}

export function createApiWalletRepository({
  store = createSafeLocalStorage(),
  deviceId = getDeviceId,
  ...client
}: ApiWalletRepositoryOptions = {}): ApiWalletRepository {
  async function call<T>(path: string, body?: unknown): Promise<T> {
    const id = deviceId();
    if (!id) throw new ApiRequestError(0, "NO_DEVICE_ID", "This browser cannot keep a wallet.");
    return apiRequest<T>(path, {
      method: body === undefined ? "GET" : "POST",
      headers: { "x-fk-client-id": id },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }, client);
  }

  function keep(wallet: WalletView): WalletView {
    store.setItem(WALLET_CACHE_STORAGE_KEY, JSON.stringify(wallet));
    return wallet;
  }

  /** Coins of a browser that played before PB08, or null when it never did. */
  function readOldCoins(): number | null {
    const saved = store.getItem(OLD_INVENTORY_STORAGE_KEY);
    if (saved) {
      try {
        const { krillCoins } = JSON.parse(saved) as { krillCoins?: unknown };
        if (Number.isSafeInteger(krillCoins) && (krillCoins as number) >= 0) return krillCoins as number;
      } catch {
        // An unreadable inventory still belongs to somebody who played before.
      }
      return 0;
    }
    return store.getItem(LOCAL_PREFERENCES_STORAGE_KEY) ? 0 : null;
  }

  let importing: Promise<void> | null = null;
  /** Rejects when the server cannot be reached; the next visit tries again. */
  function importOnce(): Promise<void> {
    if (store.getItem(WALLET_IMPORT_STORAGE_KEY)) return Promise.resolve();
    importing ??= (async () => {
      const krillCoins = readOldCoins();
      if (krillCoins !== null) await call<WalletResponse>("/api/wallet/import", { krillCoins });
      store.setItem(WALLET_IMPORT_STORAGE_KEY, "1");
    })().finally(() => {
      importing = null;
    });
    return importing;
  }

  return {
    getCachedWallet() {
      try {
        const cached: unknown = JSON.parse(store.getItem(WALLET_CACHE_STORAGE_KEY) ?? "null");
        return isWalletView(cached) ? cached : null;
      } catch {
        return null;
      }
    },
    async getWallet() {
      await importOnce();
      return keep((await call<WalletResponse>("/api/wallet")).wallet);
    },
    async equipSkin(skinId) {
      return keep((await call<WalletResponse>("/api/wallet/equip", { skinId })).wallet);
    },
    async pull(request) {
      const response = await call<GachaPullResponse>("/api/gacha/pull", request);
      keep(response.wallet);
      return response;
    },
    async buyWithShards(request) {
      return keep((await call<WalletResponse>("/api/gacha/shop", request)).wallet);
    },
    async runDevAction(action) {
      return keep((await call<WalletResponse>("/api/wallet/dev", { action })).wallet);
    },
  };
}

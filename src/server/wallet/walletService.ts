import {
  GACHA_ECONOMY,
  type GachaPullRequest,
  type GachaPullResponse,
  type ShardPurchaseRequest,
  type WalletDevAction,
  type WalletImportRequest,
  type WalletResponse,
  type WalletView,
} from "@/contracts/gacha";
import { DEVICE_ID_PATTERN } from "@/contracts/repositories";
import type { GachaBanner, PityState, SkinDefinition } from "@/contracts/skins";
import { GACHA_BANNERS } from "@/repositories/local/gachaBanners";
import { SKIN_ROSTER } from "@/repositories/local/skinRoster";
import { executeGachaPulls, type RandomIntFn } from "./gachaPull";
import { TriviaServiceError, isTriviaServiceError } from "./serviceError";
import {
  MAX_PAID_MATCH_IDS,
  MAX_RECENT_REQUESTS,
  createDefaultWallet,
  createLocalWalletStore,
  type StoredWallet,
  type StoredWalletRequest,
  type WalletStore,
} from "./walletStore";

const WALLET_SERVICE_VERSION = 3;
const DEV_ADD_COINS_AMOUNT = 1_000;
const DEV_ADD_SHARDS_AMOUNT = 500;

const EMPTY_PITY: PityState = {
  pullsSinceLastEpicOrHigher: 0,
  pullsSinceLastLegendaryOrHigher: 0,
  totalPulls: 0,
};

export interface PendingCoinMatch {
  readonly matchId: string;
  readonly coins: number;
  /** What the wallet remembers as paid. */
  readonly payKey: string;
}

export interface PendingCoinsSource {
  listPendingCoinMatches(clientId: string): readonly PendingCoinMatch[];
  clearMatchCoinsPending(matchId: string): void;
}

export interface WalletService {
  getActiveBanners(): readonly GachaBanner[];
  getWallet(deviceId: string): WalletView;
  getWalletResponse(deviceId: string): WalletResponse;
  importLegacyWallet(
    deviceId: string,
    request: WalletImportRequest
  ): WalletView;
  importLegacyWalletResponse(
    deviceId: string,
    request: WalletImportRequest
  ): WalletResponse;
  equipSkin(deviceId: string, skinId: string): WalletView;
  equipSkinResponse(deviceId: string, skinId: string): WalletResponse;
  pull(deviceId: string, request: GachaPullRequest): GachaPullResponse;
  buyWithShards(deviceId: string, request: ShardPurchaseRequest): WalletView;
  buyWithShardsResponse(
    deviceId: string,
    request: ShardPurchaseRequest
  ): WalletResponse;
  creditMatchCoins(
    deviceId: string,
    payKey: string,
    amount: number
  ): { readonly credited: boolean; readonly wallet: WalletView };
  runDevAction(deviceId: string, action: WalletDevAction): WalletView;
  runDevActionResponse(
    deviceId: string,
    action: WalletDevAction
  ): WalletResponse;
  attachPendingCoinsSource(source: PendingCoinsSource): void;
}

export interface CreateWalletServiceOptions {
  readonly store?: WalletStore;
  readonly skins?: readonly SkinDefinition[];
  readonly banners?: readonly GachaBanner[];
  readonly randomInt?: RandomIntFn;
}

function normalizeDeviceId(deviceId: string): string {
  if (typeof deviceId !== "string" || !DEVICE_ID_PATTERN.test(deviceId)) {
    throw new TriviaServiceError(
      400,
      "INVALID_CLIENT_ID",
      "A valid device UUID is required."
    );
  }
  return deviceId.toLowerCase();
}

function normalizeRequestId(requestId: string): string {
  if (typeof requestId !== "string" || !DEVICE_ID_PATTERN.test(requestId)) {
    throw new TriviaServiceError(
      400,
      "INVALID_REQUEST_ID",
      "requestId must be a valid UUID."
    );
  }
  return requestId.toLowerCase();
}

function toWalletView(wallet: StoredWallet): WalletView {
  return {
    ownedSkinIds: [...wallet.ownedSkinIds],
    equippedSkinId: wallet.equippedSkinId,
    krillCoins: wallet.krillCoins,
    gachaTickets: wallet.gachaTickets,
    jerseyShards: wallet.jerseyShards,
    pityByBanner: Object.fromEntries(
      Object.entries(wallet.pityByBanner).map(([k, v]) => [k, { ...v }])
    ),
  };
}

function appendRecentRequest(
  existing: readonly StoredWalletRequest[],
  entry: StoredWalletRequest
): readonly StoredWalletRequest[] {
  return [...existing, entry].slice(-MAX_RECENT_REQUESTS);
}

export function createWalletService(
  options: CreateWalletServiceOptions = {}
): WalletService {
  const store = options.store ?? createLocalWalletStore();
  const skins = options.skins ?? SKIN_ROSTER;
  const banners = options.banners ?? GACHA_BANNERS;
  const randomInt = options.randomInt;

  const skinById = new Map(skins.map((s) => [s.id, s]));
  const bannerById = new Map(banners.map((b) => [b.id, b]));
  const pendingSources = new Set<PendingCoinsSource>();

  function getActiveBanners(): readonly GachaBanner[] {
    return banners.filter((banner) => banner.isActive);
  }

  function creditMatchCoins(
    rawDeviceId: string,
    payKey: string,
    amount: number
  ): { readonly credited: boolean; readonly wallet: WalletView } {
    const deviceId = normalizeDeviceId(rawDeviceId);
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      const current = store.getWallet(deviceId) ?? createDefaultWallet();
      return { credited: false, wallet: toWalletView(current) };
    }

    return store.updateWallet<{
      readonly credited: boolean;
      readonly wallet: WalletView;
    }>(deviceId, (existing) => {
      const wallet = existing ?? createDefaultWallet();
      if (wallet.paidMatchIds.includes(payKey)) {
        return {
          wallet,
          value: { credited: false, wallet: toWalletView(wallet) },
          changed: false,
        };
      }
      const nextWallet: StoredWallet = {
        ...wallet,
        krillCoins: wallet.krillCoins + amount,
        paidMatchIds: [...wallet.paidMatchIds, payKey].slice(
          -MAX_PAID_MATCH_IDS
        ),
      };
      return {
        wallet: nextWallet,
        value: { credited: true, wallet: toWalletView(nextWallet) },
        changed: true,
      };
    });
  }

  function flushPendingCoins(deviceId: string): void {
    for (const source of pendingSources) {
      const pending = source.listPendingCoinMatches(deviceId);
      for (const item of pending) {
        try {
          creditMatchCoins(deviceId, item.payKey, item.coins);
          source.clearMatchCoinsPending(item.matchId);
        } catch (error) {
          if (isTriviaServiceError(error) && error.code === "WALLET_BUSY") {
            // Keep pending for the next read or completion retry; still allow the read below.
            return;
          }
          throw error;
        }
      }
    }
  }

  function getWallet(rawDeviceId: string): WalletView {
    const deviceId = normalizeDeviceId(rawDeviceId);
    flushPendingCoins(deviceId);
    const wallet = store.getWallet(deviceId) ?? createDefaultWallet();
    return toWalletView(wallet);
  }

  function importLegacyWallet(
    rawDeviceId: string,
    request: WalletImportRequest
  ): WalletView {
    const deviceId = normalizeDeviceId(rawDeviceId);
    if (
      typeof request.krillCoins !== "number" ||
      !Number.isSafeInteger(request.krillCoins) ||
      request.krillCoins < 0
    ) {
      throw new TriviaServiceError(
        400,
        "INVALID_COINS",
        "krillCoins must be a non-negative integer."
      );
    }

    return store.updateWallet<WalletView>(deviceId, (existing) => {
      const wallet = existing ?? createDefaultWallet();
      if (wallet.importedLegacy) {
        return {
          wallet,
          value: toWalletView(wallet),
          changed: false,
        };
      }

      const cappedCoins = Math.min(
        request.krillCoins,
        GACHA_ECONOMY.maxImportedKrillCoins
      );
      const coinDelta = Math.max(
        0,
        cappedCoins - GACHA_ECONOMY.startingKrillCoins
      );
      const ownedSkinIds = wallet.ownedSkinIds.includes(
        GACHA_ECONOMY.legacyStarterSkinId
      )
        ? [...wallet.ownedSkinIds]
        : [...wallet.ownedSkinIds, GACHA_ECONOMY.legacyStarterSkinId];
      const equippedSkinId =
        wallet.equippedSkinId === GACHA_ECONOMY.starterSkinId
          ? GACHA_ECONOMY.legacyStarterSkinId
          : wallet.equippedSkinId;

      const nextWallet: StoredWallet = {
        ...wallet,
        krillCoins: wallet.krillCoins + coinDelta,
        ownedSkinIds,
        equippedSkinId,
        importedLegacy: true,
      };
      return {
        wallet: nextWallet,
        value: toWalletView(nextWallet),
        changed: true,
      };
    });
  }

  function equipSkin(rawDeviceId: string, skinId: string): WalletView {
    const deviceId = normalizeDeviceId(rawDeviceId);
    if (typeof skinId !== "string" || skinId.length === 0) {
      throw new TriviaServiceError(
        400,
        "INVALID_SKIN_ID",
        "skinId must be a non-empty string."
      );
    }

    return store.updateWallet<WalletView>(deviceId, (existing) => {
      const wallet = existing ?? createDefaultWallet();
      if (!wallet.ownedSkinIds.includes(skinId)) {
        throw new TriviaServiceError(
          403,
          "SKIN_NOT_OWNED",
          `Skin "${skinId}" is not owned by this wallet.`
        );
      }
      if (wallet.equippedSkinId === skinId) {
        return {
          wallet,
          value: toWalletView(wallet),
          changed: false,
        };
      }
      const nextWallet: StoredWallet = {
        ...wallet,
        equippedSkinId: skinId,
      };
      return {
        wallet: nextWallet,
        value: toWalletView(nextWallet),
        changed: true,
      };
    });
  }

  function pull(
    rawDeviceId: string,
    request: GachaPullRequest
  ): GachaPullResponse {
    const deviceId = normalizeDeviceId(rawDeviceId);
    const requestId = normalizeRequestId(request.requestId);
    if (request.count !== 1 && request.count !== 10) {
      throw new TriviaServiceError(
        400,
        "INVALID_PULL_COUNT",
        "count must be 1 or 10."
      );
    }
    if (
      request.payWith !== "krill_coins" &&
      request.payWith !== "gacha_tickets"
    ) {
      throw new TriviaServiceError(
        400,
        "INVALID_PAYMENT",
        'payWith must be "krill_coins" or "gacha_tickets".'
      );
    }

    const fingerprint = JSON.stringify({
      kind: "pull",
      bannerId: request.bannerId,
      count: request.count,
      payWith: request.payWith,
    });

    return store.updateWallet<GachaPullResponse>(deviceId, (existing) => {
      const wallet = existing ?? createDefaultWallet();

      const prior = wallet.recentRequests.find(
        (entry) => entry.requestId === requestId
      );
      if (prior) {
        if (prior.kind === "pull" && prior.fingerprint === fingerprint) {
          return {
            wallet,
            value: {
              items: prior.items,
              wallet: toWalletView(wallet),
            },
            changed: false,
          };
        }
        throw new TriviaServiceError(
          409,
          "REQUEST_ID_REUSED",
          "requestId was already used for a different request."
        );
      }

      const banner = bannerById.get(request.bannerId);
      if (!banner || !banner.isActive) {
        throw new TriviaServiceError(
          404,
          "BANNER_NOT_FOUND",
          `Banner "${request.bannerId}" was not found.`
        );
      }

      // A pull from another tab may have found the last skin. Its coins are kept for the next ones (PB08 D8).
      if (banner.poolSkinIds.every((id) => wallet.ownedSkinIds.includes(id))) {
        throw new TriviaServiceError(
          409,
          "COLLECTION_COMPLETE",
          "Every skin of this banner is already owned."
        );
      }

      let nextCoins = wallet.krillCoins;
      let nextTickets = wallet.gachaTickets;
      if (request.payWith === "krill_coins") {
        const cost =
          request.count === 10
            ? Math.round(
                banner.costKrillCoins *
                  10 *
                  (1 - banner.tenPullDiscountPercent / 100)
              )
            : banner.costKrillCoins;
        if (wallet.krillCoins < cost) {
          throw new TriviaServiceError(
            409,
            "NOT_ENOUGH_COINS",
            `Need ${cost} Krill Coins to pull.`
          );
        }
        nextCoins -= cost;
      } else {
        const cost = banner.costGachaTickets * request.count;
        if (wallet.gachaTickets < cost) {
          throw new TriviaServiceError(
            409,
            "NOT_ENOUGH_TICKETS",
            `Need ${cost} Gacha Tickets to pull.`
          );
        }
        nextTickets -= cost;
      }

      const currentPity = wallet.pityByBanner[banner.id] ?? EMPTY_PITY;
      const pullResult = executeGachaPulls({
        banner,
        skins,
        count: request.count,
        ownedSkinIds: wallet.ownedSkinIds,
        pity: currentPity,
        randomInt,
      });

      const nextWallet: StoredWallet = {
        ...wallet,
        krillCoins: nextCoins,
        gachaTickets: nextTickets,
        jerseyShards: wallet.jerseyShards + pullResult.shardsEarned,
        ownedSkinIds: [...wallet.ownedSkinIds, ...pullResult.newSkinIds],
        pityByBanner: {
          ...wallet.pityByBanner,
          [banner.id]: pullResult.updatedPity,
        },
        recentRequests: appendRecentRequest(wallet.recentRequests, {
          requestId,
          fingerprint,
          kind: "pull",
          items: pullResult.items,
        }),
      };

      return {
        wallet: nextWallet,
        value: {
          items: pullResult.items,
          wallet: toWalletView(nextWallet),
        },
        changed: true,
      };
    });
  }

  function buyWithShards(
    rawDeviceId: string,
    request: ShardPurchaseRequest
  ): WalletView {
    const deviceId = normalizeDeviceId(rawDeviceId);
    const requestId = normalizeRequestId(request.requestId);
    const fingerprint = JSON.stringify({
      kind: "shop",
      skinId: request.skinId,
    });

    return store.updateWallet<WalletView>(deviceId, (existing) => {
      const wallet = existing ?? createDefaultWallet();

      const prior = wallet.recentRequests.find(
        (entry) => entry.requestId === requestId
      );
      if (prior) {
        if (prior.kind === "shop" && prior.fingerprint === fingerprint) {
          return {
            wallet,
            value: toWalletView(wallet),
            changed: false,
          };
        }
        throw new TriviaServiceError(
          409,
          "REQUEST_ID_REUSED",
          "requestId was already used for a different request."
        );
      }

      const skin = skinById.get(request.skinId);
      if (!skin) {
        throw new TriviaServiceError(
          404,
          "SKIN_NOT_FOUND",
          `Skin "${request.skinId}" was not found.`
        );
      }

      if (wallet.ownedSkinIds.includes(skin.id)) {
        throw new TriviaServiceError(
          409,
          "ALREADY_OWNED",
          `Skin "${skin.id}" is already owned.`
        );
      }

      const price = GACHA_ECONOMY.shopPrices[skin.rarity];
      if (wallet.jerseyShards < price) {
        throw new TriviaServiceError(
          409,
          "NOT_ENOUGH_SHARDS",
          `Need ${price} Jersey Shards to buy "${skin.id}".`
        );
      }

      const nextWallet: StoredWallet = {
        ...wallet,
        jerseyShards: wallet.jerseyShards - price,
        ownedSkinIds: [...wallet.ownedSkinIds, skin.id],
        recentRequests: appendRecentRequest(wallet.recentRequests, {
          requestId,
          fingerprint,
          kind: "shop",
        }),
      };

      return {
        wallet: nextWallet,
        value: toWalletView(nextWallet),
        changed: true,
      };
    });
  }

  function runDevAction(
    rawDeviceId: string,
    action: WalletDevAction
  ): WalletView {
    const deviceId = normalizeDeviceId(rawDeviceId);
    return store.updateWallet<WalletView>(deviceId, (existing) => {
      const wallet = existing ?? createDefaultWallet();
      let nextWallet: StoredWallet;
      if (action === "add_coins") {
        nextWallet = {
          ...wallet,
          krillCoins: wallet.krillCoins + DEV_ADD_COINS_AMOUNT,
          jerseyShards: wallet.jerseyShards + DEV_ADD_SHARDS_AMOUNT,
        };
      } else if (action === "unlock_all") {
        const allIds = [...new Set([...wallet.ownedSkinIds, ...skins.map((s) => s.id)])];
        nextWallet = {
          ...wallet,
          ownedSkinIds: allIds,
        };
      } else if (action === "reset") {
        nextWallet = createDefaultWallet();
      } else {
        throw new TriviaServiceError(
          400,
          "INVALID_DEV_ACTION",
          'action must be "unlock_all", "add_coins", or "reset".'
        );
      }

      return {
        wallet: nextWallet,
        value: toWalletView(nextWallet),
        changed: true,
      };
    });
  }

  function wrapResponse(wallet: WalletView): WalletResponse {
    return {
      wallet,
      banners: getActiveBanners(),
    };
  }

  return {
    getActiveBanners,
    getWallet,
    getWalletResponse: (deviceId) => wrapResponse(getWallet(deviceId)),
    importLegacyWallet,
    importLegacyWalletResponse: (deviceId, request) =>
      wrapResponse(importLegacyWallet(deviceId, request)),
    equipSkin,
    equipSkinResponse: (deviceId, skinId) =>
      wrapResponse(equipSkin(deviceId, skinId)),
    pull,
    buyWithShards,
    buyWithShardsResponse: (deviceId, request) =>
      wrapResponse(buyWithShards(deviceId, request)),
    creditMatchCoins,
    runDevAction,
    runDevActionResponse: (deviceId, action) =>
      wrapResponse(runDevAction(deviceId, action)),
    attachPendingCoinsSource(source: PendingCoinsSource): void {
      pendingSources.add(source);
    },
  };
}

interface GlobalWalletServiceContainer {
  __fkServerWalletService?: WalletService & {
    readonly __serviceVersion: number;
    readonly __isDefaultSingleton?: boolean;
  };
  __fkServerWalletStore?: WalletStore;
}

const globalForWallet = globalThis as unknown as GlobalWalletServiceContainer;

export function getServerWalletService(): WalletService {
  const existing = globalForWallet.__fkServerWalletService;
  if (existing?.__serviceVersion === WALLET_SERVICE_VERSION) {
    return existing;
  }
  const store =
    globalForWallet.__fkServerWalletStore ?? createLocalWalletStore();
  globalForWallet.__fkServerWalletStore = store;
  const service = Object.assign(createWalletService({ store }), {
    __serviceVersion: WALLET_SERVICE_VERSION,
    __isDefaultSingleton: true,
  });
  globalForWallet.__fkServerWalletService = service;
  return service;
}

export function isDefaultServerWalletService(service: WalletService): boolean {
  return (
    (service as { readonly __isDefaultSingleton?: boolean })
      .__isDefaultSingleton === true
  );
}

export function setServerWalletServiceForTesting(
  service: WalletService | undefined
): void {
  if (!service) {
    globalForWallet.__fkServerWalletService = undefined;
    globalForWallet.__fkServerWalletStore = undefined;
    return;
  }
  globalForWallet.__fkServerWalletService = Object.assign(service, {
    __serviceVersion: WALLET_SERVICE_VERSION,
    __isDefaultSingleton: false,
  });
}

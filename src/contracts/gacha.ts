import type { GachaBanner, GachaPullItem, PityState, SkinRarity } from "./skins";

/**
 * PB08 economy, approved by the owner on 25 December 2026 (`docs/pb08-gacha-spec.md` §5 and §6).
 * `scripts/gacha-economy/config.json` simulates the same numbers. Shards for a duplicate are each
 * skin's own `shardConversionValue`.
 */
export const GACHA_ECONOMY = {
  startingKrillCoins: 300,
  startingGachaTickets: 1,
  starterSkinId: "skin-penguin",
  /** What everyone wore before PB08. Kept by players who already had it. */
  legacyStarterSkinId: "fixture-skin-direct-player",
  /** Coins from the browser can be edited, so the one-time move stops here. */
  maxImportedKrillCoins: 2000,
  dailyFinishedBonusCoins: 80,
  shopPrices: { C: 80, R: 160, SR: 400, SSR: 1000, UR: 2000 },
} as const satisfies {
  readonly shopPrices: Readonly<Record<SkinRarity, number>>;
  readonly [key: string]: unknown;
};

/** Long-run rates once both promises are counted in, from the simulator's exact model. */
export const EFFECTIVE_DROP_RATES: Readonly<Record<SkinRarity, number>> = {
  C: 0.5296,
  R: 0.26,
  SR: 0.1476,
  SSR: 0.0528,
  UR: 0.01,
};

/** What the browser may know about the player's wallet. The server is the only one that changes it. */
export interface WalletView {
  readonly ownedSkinIds: readonly string[];
  readonly equippedSkinId: string;
  readonly krillCoins: number;
  readonly gachaTickets: number;
  readonly jerseyShards: number;
  readonly pityByBanner: Readonly<Record<string, PityState>>;
}

export type GachaPayment = "krill_coins" | "gacha_tickets";

export interface GachaPullRequest {
  readonly bannerId: string;
  readonly count: 1 | 10;
  readonly payWith: GachaPayment;
  /** UUID made by the browser. Repeating it returns the first result and spends nothing. */
  readonly requestId: string;
}

export interface GachaPullResponse {
  /** In the order they were rolled. */
  readonly items: readonly GachaPullItem[];
  readonly wallet: WalletView;
}

export interface ShardPurchaseRequest {
  readonly skinId: string;
  readonly requestId: string;
}

/** The old browser-only inventory, sent once. */
export interface WalletImportRequest {
  readonly krillCoins: number;
}

export interface WalletResponse {
  readonly wallet: WalletView;
  readonly banners: readonly GachaBanner[];
}

/** Development only: fill, empty or complete the wallet from the debug drawer. */
export type WalletDevAction = "unlock_all" | "add_coins" | "reset";

export interface WalletRepository {
  getWallet(): Promise<WalletView>;
  equipSkin(skinId: string): Promise<WalletView>;
  pull(request: GachaPullRequest): Promise<GachaPullResponse>;
  buyWithShards(request: ShardPurchaseRequest): Promise<WalletView>;
  runDevAction?(action: WalletDevAction): Promise<WalletView>;
  /** The last answer of the server, kept in the browser. For showing only. */
  getCachedWallet?(): WalletView | null;
}

/** Set by the server, read by the browser when its own storage was cleared (Safari does after 7 days). */
export const DEVICE_ID_COOKIE = "fk_device_id";

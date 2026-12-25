import { vi } from "vitest";
import { GACHA_ECONOMY, type WalletRepository, type WalletView } from "@/contracts/gacha";

/** A wallet that lives where the server's would: only `change` moves its coins. */
export function createMemoryWallet(start: Partial<WalletView> = {}) {
  let wallet: WalletView = {
    ownedSkinIds: [GACHA_ECONOMY.starterSkinId],
    equippedSkinId: GACHA_ECONOMY.starterSkinId,
    krillCoins: GACHA_ECONOMY.startingKrillCoins,
    gachaTickets: GACHA_ECONOMY.startingGachaTickets,
    jerseyShards: 0,
    pityByBanner: {},
    ...start,
  };
  const change = (patch: Partial<WalletView>) => (wallet = { ...wallet, ...patch });
  const repo = {
    getWallet: vi.fn<WalletRepository["getWallet"]>(async () => wallet),
    equipSkin: vi.fn<WalletRepository["equipSkin"]>(async (equippedSkinId) => change({ equippedSkinId })),
    pull: vi.fn<WalletRepository["pull"]>(),
    buyWithShards: vi.fn<WalletRepository["buyWithShards"]>(),
  };
  return { repo, change, current: () => wallet };
}

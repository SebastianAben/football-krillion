import { describe, expect, it, vi } from "vitest";
import { DEVICE_ID_COOKIE } from "@/contracts/gacha";
import {
  OLD_INVENTORY_STORAGE_KEY,
  WALLET_CACHE_STORAGE_KEY,
  createApiWalletRepository,
} from "@/repositories/api";
import { DEVICE_ID_STORAGE_KEY, getDeviceId } from "@/repositories/local/deviceId";
import { LOCAL_PREFERENCES_STORAGE_KEY } from "@/repositories/local/userPreferencesRepository";

const wallet = {
  ownedSkinIds: ["skin-penguin"], equippedSkinId: "skin-penguin",
  krillCoins: 300, gachaTickets: 1, jerseyShards: 0, pityByBanner: {},
};
const DEVICE = "123e4567-e89b-42d3-a456-426614174000";

function setup(saved: Readonly<Record<string, string>> = {}, answer = () => Response.json({ wallet, banners: [] })) {
  const values = new Map(Object.entries(saved));
  const store = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
  const fetchImpl = vi.fn<typeof fetch>(async () => answer());
  const repo = createApiWalletRepository({ store, fetchImpl, deviceId: () => DEVICE });
  const calls = () => fetchImpl.mock.calls.map(([url, init]) => [String(url), init?.body ? JSON.parse(String(init.body)) : null]);
  return { repo, values, fetchImpl, calls };
}

describe("wallet in the browser", () => {
  it("moves the old coins once, before the first look at the wallet", async () => {
    const { repo, calls } = setup({ [OLD_INVENTORY_STORAGE_KEY]: JSON.stringify({ krillCoins: 870 }) });
    await Promise.all([repo.getWallet(), repo.getWallet()]);
    await repo.getWallet();
    expect(calls().filter(([url]) => url === "/api/wallet/import")).toEqual([["/api/wallet/import", { krillCoins: 870 }]]);
    expect(calls()[0]![0]).toBe("/api/wallet/import");
  });

  it("moves nothing for a new player, but keeps Playmaker for one who only changed a setting", async () => {
    const fresh = setup();
    await fresh.repo.getWallet();
    expect(fresh.calls().map(([url]) => url)).toEqual(["/api/wallet"]);
    const known = setup({ [LOCAL_PREFERENCES_STORAGE_KEY]: "{}" });
    await known.repo.getWallet();
    expect(known.calls()[0]).toEqual(["/api/wallet/import", { krillCoins: 0 }]);
  });

  it("tries the move again when the server did not answer", async () => {
    let up = false;
    const { repo, calls } = setup(
      { [OLD_INVENTORY_STORAGE_KEY]: JSON.stringify({ krillCoins: 500 }) },
      () => (up ? Response.json({ wallet, banners: [] }) : Response.json({}, { status: 503 })),
    );
    await expect(repo.getWallet()).rejects.toThrow();
    up = true;
    await expect(repo.getWallet()).resolves.toEqual(wallet);
    expect(calls().map(([url]) => url)).toEqual(["/api/wallet/import", "/api/wallet/import", "/api/wallet"]);
  });

  it("remembers the last answer, and ignores a damaged copy", async () => {
    const { repo, values } = setup();
    expect(repo.getCachedWallet()).toBeNull();
    await repo.getWallet();
    expect(repo.getCachedWallet()).toEqual(wallet);
    for (const bad of ["{", "null", '{"krillCoins":5}']) {
      values.set(WALLET_CACHE_STORAGE_KEY, bad);
      expect(repo.getCachedWallet()).toBeNull();
    }
  });

  it("takes the device id back from the cookie when the browser cleared its storage", () => {
    localStorage.clear();
    document.cookie = `${DEVICE_ID_COOKIE}=${DEVICE}; path=/`;
    expect(getDeviceId()).toBe(DEVICE);
    expect(localStorage.getItem(DEVICE_ID_STORAGE_KEY)).toBe(DEVICE);
    document.cookie = `${DEVICE_ID_COOKIE}=; path=/; max-age=0`;
    localStorage.clear();
  });
});

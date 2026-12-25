import {
  chmodSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { GACHA_ECONOMY } from "@/contracts/gacha";
import { ALL_STAR_MIX } from "@/repositories/local/gachaBanners";
import { SKIN_ROSTER } from "@/repositories/local/skinRoster";
import {
  createLocalWalletStore,
  createWalletService,
} from "@/server/wallet";

const DEVICE_A = "14f8422c-53e9-4734-9b39-033bd511f232";
const DEVICE_B = "fd08f555-0c6d-42cc-9e2c-06a771647cbb";
const REQ_1 = "11111111-1111-4111-8111-111111111111";
const REQ_2 = "22222222-2222-4222-8222-222222222222";
const REQ_3 = "33333333-3333-4333-8333-333333333333";

const tempDirs: string[] = [];

function makeTempDir(prefix = "fk-wallet-"): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    try {
      chmodSync(dir, 0o755);
    } catch {
      // Ignore cleanup permission restore errors.
    }
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("WalletStore & WalletService", () => {
  it("reads default wallet without writing to disk until the first mutation", () => {
    const dir = makeTempDir();
    const file = join(dir, "wallets.json");
    const store = createLocalWalletStore({ persistFilePath: file });
    const service = createWalletService({ store });

    const wallet = service.getWallet(DEVICE_A.toUpperCase());
    expect(wallet).toEqual({
      ownedSkinIds: [GACHA_ECONOMY.starterSkinId],
      equippedSkinId: GACHA_ECONOMY.starterSkinId,
      krillCoins: GACHA_ECONOMY.startingKrillCoins,
      gachaTickets: GACHA_ECONOMY.startingGachaTickets,
      jerseyShards: 0,
      pityByBanner: {},
    });
    expect(existsSync(file)).toBe(false);
  });

  it("spends exact coins or tickets (never mixed) and spends nothing on failure paths", () => {
    const store = createLocalWalletStore({ persistFilePath: null });
    const service = createWalletService({ store, randomInt: () => 0 });

    // Default has 300 coins and 1 ticket.
    // 1) Pull x1 with ticket -> spends 1 ticket, 0 coins
    const ticketPull = service.pull(DEVICE_A, {
      bannerId: ALL_STAR_MIX.id,
      count: 1,
      payWith: "gacha_tickets",
      requestId: REQ_1,
    });
    expect(ticketPull.items).toHaveLength(1);
    expect(ticketPull.wallet.gachaTickets).toBe(0);
    expect(ticketPull.wallet.krillCoins).toBe(300);

    // 2) Second ticket pull -> 409 NOT_ENOUGH_TICKETS, coins untouched (never mixed)
    expect(() =>
      service.pull(DEVICE_A, {
        bannerId: ALL_STAR_MIX.id,
        count: 1,
        payWith: "gacha_tickets",
        requestId: REQ_2,
      })
    ).toThrow(expect.objectContaining({ statusCode: 409, code: "NOT_ENOUGH_TICKETS" }));
    expect(service.getWallet(DEVICE_A).krillCoins).toBe(300);
    expect(service.getWallet(DEVICE_A).gachaTickets).toBe(0);

    // 3) Pull x10 with only 300 coins -> 409 NOT_ENOUGH_COINS, nothing spent
    expect(() =>
      service.pull(DEVICE_A, {
        bannerId: ALL_STAR_MIX.id,
        count: 10,
        payWith: "krill_coins",
        requestId: REQ_2,
      })
    ).toThrow(expect.objectContaining({ statusCode: 409, code: "NOT_ENOUGH_COINS" }));
    expect(service.getWallet(DEVICE_A).krillCoins).toBe(300);

    // 4) Unknown banner -> 404 BANNER_NOT_FOUND, nothing spent
    expect(() =>
      service.pull(DEVICE_A, {
        bannerId: "no-such-banner",
        count: 1,
        payWith: "krill_coins",
        requestId: REQ_2,
      })
    ).toThrow(expect.objectContaining({ statusCode: 404, code: "BANNER_NOT_FOUND" }));
    expect(service.getWallet(DEVICE_A).krillCoins).toBe(300);

    // 5) Pull x1 with coins -> spends 100 coins -> 200 left
    const coinPull = service.pull(DEVICE_A, {
      bannerId: ALL_STAR_MIX.id,
      count: 1,
      payWith: "krill_coins",
      requestId: REQ_2,
    });
    expect(coinPull.wallet.krillCoins).toBe(200);

    // 6) Add coins and pull x10 -> spends 1000 coins
    service.creditMatchCoins(DEVICE_A, "match-rich", 1000);
    const tenPull = service.pull(DEVICE_A, {
      bannerId: ALL_STAR_MIX.id,
      count: 10,
      payWith: "krill_coins",
      requestId: REQ_3,
    });
    expect(tenPull.items).toHaveLength(10);
    expect(tenPull.wallet.krillCoins).toBe(200);
  });

  it("handles requestId repeat (returns stored result with current wallet) and reuse with different body (409 REQUEST_ID_REUSED)", () => {
    const store = createLocalWalletStore({ persistFilePath: null });
    const service = createWalletService({ store, randomInt: () => 0 });

    const first = service.pull(DEVICE_A, {
      bannerId: ALL_STAR_MIX.id,
      count: 1,
      payWith: "krill_coins",
      requestId: REQ_1,
    });
    expect(first.wallet.krillCoins).toBe(200);

    // Wallet changes after the first pull
    service.creditMatchCoins(DEVICE_A, "m-after-pull", 50);

    // Repeat with same requestId (even uppercase) and same body -> returns stored items + CURRENT wallet (250 coins), spends nothing
    const repeat = service.pull(DEVICE_A, {
      bannerId: ALL_STAR_MIX.id,
      count: 1,
      payWith: "krill_coins",
      requestId: REQ_1.toUpperCase(),
    });
    expect(repeat.items).toEqual(first.items);
    expect(repeat.wallet.krillCoins).toBe(250);

    // Reuse REQ_1 with a different body (different count or payWith) -> 409 REQUEST_ID_REUSED, spends nothing
    expect(() =>
      service.pull(DEVICE_A, {
        bannerId: ALL_STAR_MIX.id,
        count: 1,
        payWith: "gacha_tickets",
        requestId: REQ_1,
      })
    ).toThrow(expect.objectContaining({ statusCode: 409, code: "REQUEST_ID_REUSED" }));
    expect(service.getWallet(DEVICE_A).gachaTickets).toBe(1);
    expect(service.getWallet(DEVICE_A).krillCoins).toBe(250);

    // Reuse pull REQ_1 in shop -> 409 REQUEST_ID_REUSED
    service.runDevAction(DEVICE_A, "add_coins");
    expect(() =>
      service.buyWithShards(DEVICE_A, { skinId: "skin-gorilla", requestId: REQ_1 })
    ).toThrow(expect.objectContaining({ statusCode: 409, code: "REQUEST_ID_REUSED" }));

    // Shop purchase idempotency: first pull rolled duplicate skin-penguin (+10 shards) + 500 dev shards = 510;
    // buy skin-gorilla (80 shards) -> 430 left; repeat REQ_2 -> 200 with CURRENT wallet, not ALREADY_OWNED
    const bought = service.buyWithShards(DEVICE_A, { skinId: "skin-gorilla", requestId: REQ_2 });
    expect(bought.ownedSkinIds).toContain("skin-gorilla");
    expect(bought.jerseyShards).toBe(430);

    service.creditMatchCoins(DEVICE_A, "m-after-shop", 25);
    const repeatBuy = service.buyWithShards(DEVICE_A, { skinId: "skin-gorilla", requestId: REQ_2 });
    expect(repeatBuy.jerseyShards).toBe(430);
    expect(repeatBuy.krillCoins).toBe(bought.krillCoins + 25);

    // Reuse shop REQ_2 for a different skin -> 409 REQUEST_ID_REUSED
    expect(() =>
      service.buyWithShards(DEVICE_A, { skinId: "skin-dino-blast", requestId: REQ_2 })
    ).toThrow(expect.objectContaining({ statusCode: 409, code: "REQUEST_ID_REUSED" }));
  });

  it("enforces shop pricing, ALREADY_OWNED, NOT_ENOUGH_SHARDS, unknown skin 404, and equip ownership 403", () => {
    const store = createLocalWalletStore({ persistFilePath: null });
    const service = createWalletService({ store });

    // Unknown skin -> 404
    expect(() =>
      service.buyWithShards(DEVICE_A, { skinId: "skin-does-not-exist", requestId: REQ_1 })
    ).toThrow(expect.objectContaining({ statusCode: 404, code: "SKIN_NOT_FOUND" }));

    // Starter skin already owned -> 409 ALREADY_OWNED
    expect(() =>
      service.buyWithShards(DEVICE_A, { skinId: GACHA_ECONOMY.starterSkinId, requestId: REQ_1 })
    ).toThrow(expect.objectContaining({ statusCode: 409, code: "ALREADY_OWNED" }));

    // Not enough shards -> 409 NOT_ENOUGH_SHARDS
    expect(() =>
      service.buyWithShards(DEVICE_A, { skinId: "skin-gorilla", requestId: REQ_1 })
    ).toThrow(expect.objectContaining({ statusCode: 409, code: "NOT_ENOUGH_SHARDS" }));

    // Equip unowned skin -> 403 SKIN_NOT_OWNED
    expect(() => service.equipSkin(DEVICE_A, "skin-gorilla")).toThrow(
      expect.objectContaining({ statusCode: 403, code: "SKIN_NOT_OWNED" })
    );

    // Give 500 shards -> buy Common (80) and Epic (400) -> 20 left; equip works
    service.runDevAction(DEVICE_A, "add_coins");
    const afterCommon = service.buyWithShards(DEVICE_A, { skinId: "skin-gorilla", requestId: REQ_1 });
    expect(afterCommon.jerseyShards).toBe(420);
    const afterEpic = service.buyWithShards(DEVICE_A, { skinId: "skin-samba-star", requestId: REQ_2 });
    expect(afterEpic.jerseyShards).toBe(20);
    expect(afterEpic.ownedSkinIds).toContain("skin-samba-star");

    // Equip owned skin
    const equipped = service.equipSkin(DEVICE_A, "skin-samba-star");
    expect(equipped.equippedSkinId).toBe("skin-samba-star");
  });

  it("imports legacy inventory once with coin cap, legacy starter equip rule, and works after match coins", () => {
    const store = createLocalWalletStore({ persistFilePath: null });
    const service = createWalletService({ store });

    // Receive match coins FIRST -> wallet exists on disk, still allowed to import once
    service.creditMatchCoins(DEVICE_A, "match-1", 40);
    expect(service.getWallet(DEVICE_A).krillCoins).toBe(340);

    // Import 5000 coins -> capped at maxImportedKrillCoins (2000), delta = 2000 - 300 = 1700 -> total 2040
    const imported = service.importLegacyWallet(DEVICE_A, { krillCoins: 5000 });
    expect(imported.krillCoins).toBe(340 + (GACHA_ECONOMY.maxImportedKrillCoins - GACHA_ECONOMY.startingKrillCoins));
    expect(imported.ownedSkinIds).toContain(GACHA_ECONOMY.starterSkinId);
    expect(imported.ownedSkinIds).toContain(GACHA_ECONOMY.legacyStarterSkinId);
    expect(imported.equippedSkinId).toBe(GACHA_ECONOMY.legacyStarterSkinId);

    // Second import does nothing and returns wallet (not an error)
    const secondImport = service.importLegacyWallet(DEVICE_A, { krillCoins: 2000 });
    expect(secondImport).toEqual(imported);

    // If player already equipped another skin before importing, keep their equipped skin
    service.runDevAction(DEVICE_B, "add_coins");
    service.buyWithShards(DEVICE_B, { skinId: "skin-gorilla", requestId: REQ_1 });
    service.equipSkin(DEVICE_B, "skin-gorilla");
    const importedB = service.importLegacyWallet(DEVICE_B, { krillCoins: 200 });
    // krillCoins <= startingKrillCoins -> delta 0
    expect(importedB.krillCoins).toBe(1300);
    expect(importedB.ownedSkinIds).toContain(GACHA_ECONOMY.legacyStarterSkinId);
    expect(importedB.equippedSkinId).toBe("skin-gorilla");
  });

  it("keeps corrupt wallet file untouched, refuses reads and writes with 503 WALLET_UNAVAILABLE, and saves .bak before rename", () => {
    const dir = makeTempDir();
    const file = join(dir, "wallets.json");
    const store = createLocalWalletStore({ persistFilePath: file });
    const service = createWalletService({ store });

    // First write creates wallets.json; second write creates wallets.json.bak with first version
    service.creditMatchCoins(DEVICE_A, "m1", 50);
    const firstSnapshot = readFileSync(file, "utf-8");
    expect(existsSync(`${file}.bak`)).toBe(false);

    service.creditMatchCoins(DEVICE_A, "m2", 25);
    expect(existsSync(`${file}.bak`)).toBe(true);
    expect(readFileSync(`${file}.bak`, "utf-8")).toBe(firstSnapshot);

    // Corrupt the file on disk -> never overwritten, both read and write throw 503 WALLET_UNAVAILABLE
    const corruptContent = '{"version": 1, "wallets": "not-an-object"}';
    writeFileSync(file, corruptContent, "utf-8");

    expect(() => service.getWallet(DEVICE_A)).toThrow(
      expect.objectContaining({ statusCode: 503, code: "WALLET_UNAVAILABLE" })
    );
    expect(() => service.creditMatchCoins(DEVICE_A, "m3", 10)).toThrow(
      expect.objectContaining({ statusCode: 503, code: "WALLET_UNAVAILABLE" })
    );
    expect(readFileSync(file, "utf-8")).toBe(corruptContent);
  });

  it("surfaces 503 on failed write and never leaves a changed wallet in memory", () => {
    const dir = makeTempDir();
    const file = join(dir, "wallets.json");
    let failWrite = false;
    const store = createLocalWalletStore({
      persistFilePath: file,
      writeFileAtomicHook: () => {
        if (failWrite) {
          throw new Error("ENOSPC: no space left on device");
        }
      },
    });
    const service = createWalletService({ store });

    service.creditMatchCoins(DEVICE_A, "m1", 100);
    expect(service.getWallet(DEVICE_A).krillCoins).toBe(400);

    failWrite = true;
    expect(() =>
      service.pull(DEVICE_A, {
        bannerId: ALL_STAR_MIX.id,
        count: 1,
        payWith: "krill_coins",
        requestId: REQ_1,
      })
    ).toThrow(expect.objectContaining({ statusCode: 503, code: "WALLET_UNAVAILABLE" }));

    // Wallet remains unchanged (400 coins, 1 ticket, 0 pulls)
    failWrite = false;
    const afterFailure = service.getWallet(DEVICE_A);
    expect(afterFailure.krillCoins).toBe(400);
    expect(afterFailure.pityByBanner).toEqual({});

    // Real OS-level unwritable path (parent is a regular file -> ENOTDIR) also surfaces 503
    const blockerFile = join(dir, "not-a-directory");
    writeFileSync(blockerFile, "file", "utf-8");
    const unwritableService = createWalletService({
      store: createLocalWalletStore({
        persistFilePath: join(blockerFile, "wallets.json"),
      }),
    });
    expect(() => unwritableService.creditMatchCoins(DEVICE_A, "m-fail", 50)).toThrow(
      expect.objectContaining({ statusCode: 503, code: "WALLET_UNAVAILABLE" })
    );
  });

  it("refuses with 409 WALLET_BUSY when lock is held, recovers stale locks, and preserves both writes across two store instances", () => {
    const dir = makeTempDir();
    const file = join(dir, "wallets.json");
    const lock = `${file}.lock`;

    // Active lock -> 409 WALLET_BUSY, nothing written
    writeFileSync(lock, JSON.stringify({ pid: 999999, createdAtMs: Date.now() }));
    const busyStore = createLocalWalletStore({
      persistFilePath: file,
      lockWaitTimeoutMs: 40,
    });
    const busyService = createWalletService({ store: busyStore });
    expect(() => busyService.creditMatchCoins(DEVICE_A, "m1", 50)).toThrow(
      expect.objectContaining({ statusCode: 409, code: "WALLET_BUSY" })
    );
    expect(existsSync(file)).toBe(false);

    // Make lock stale -> automatically recovered
    const staleDate = new Date(Date.now() - 60_000);
    utimesSync(lock, staleDate, staleDate);

    const store1 = createLocalWalletStore({ persistFilePath: file });
    const store2 = createLocalWalletStore({ persistFilePath: file });
    const service1 = createWalletService({ store: store1 });
    const service2 = createWalletService({ store: store2 });

    service1.creditMatchCoins(DEVICE_A, "match-a", 100);
    service2.creditMatchCoins(DEVICE_B, "match-b", 200);

    const reopened = createWalletService({
      store: createLocalWalletStore({ persistFilePath: file }),
    });
    expect(reopened.getWallet(DEVICE_A).krillCoins).toBe(400);
    expect(reopened.getWallet(DEVICE_B).krillCoins).toBe(500);
    expect(SKIN_ROSTER.length).toBeGreaterThan(0);
  });

  it("retains at least 1,000 newest paid match ids and last 20 request ids", () => {
    const store = createLocalWalletStore({ persistFilePath: null });
    const service = createWalletService({ store, randomInt: () => 0 });

    // Credit 1,005 distinct matches -> newest 1,000 must still be deduplicated
    for (let i = 1; i <= 1005; i += 1) {
      service.creditMatchCoins(DEVICE_A, `m-${i}`, 1);
    }
    expect(service.getWallet(DEVICE_A).krillCoins).toBe(300 + 1005);

    // Repeating match #6 (the 1,000th newest) must NOT pay again
    service.creditMatchCoins(DEVICE_A, "m-6", 100);
    expect(service.getWallet(DEVICE_A).krillCoins).toBe(300 + 1005);

    // 20 pull requests -> 1st of the 20 is still remembered
    service.creditMatchCoins(DEVICE_A, "m-fund", 5000);
    const reqIds = Array.from({ length: 20 }, (_, idx) =>
      `00000000-0000-4000-8000-${String(idx + 1).padStart(12, "0")}`
    );
    const firstRes = service.pull(DEVICE_A, {
      bannerId: ALL_STAR_MIX.id,
      count: 1,
      payWith: "krill_coins",
      requestId: reqIds[0]!,
    });
    for (let i = 1; i < 20; i += 1) {
      service.pull(DEVICE_A, {
        bannerId: ALL_STAR_MIX.id,
        count: 1,
        payWith: "krill_coins",
        requestId: reqIds[i]!,
      });
    }
    const coinsBeforeRepeat = service.getWallet(DEVICE_A).krillCoins;
    const repeated = service.pull(DEVICE_A, {
      bannerId: ALL_STAR_MIX.id,
      count: 1,
      payWith: "krill_coins",
      requestId: reqIds[0]!,
    });
    expect(repeated.items).toEqual(firstRes.items);
    expect(repeated.wallet.krillCoins).toBe(coinsBeforeRepeat);
  });
});

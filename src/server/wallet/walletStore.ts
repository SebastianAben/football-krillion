import { randomUUID } from "node:crypto";
import {
  closeSync,
  copyFileSync,
  existsSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { GACHA_ECONOMY } from "@/contracts/gacha";
import {
  SKIN_RARITIES,
  type GachaPullItem,
  type PityState,
} from "@/contracts/skins";
import { acquireFileLock, releaseFileLock } from "./fileLock";
import { TriviaServiceError } from "./serviceError";

export const MAX_PAID_MATCH_IDS = 1_000;
export const MAX_RECENT_REQUESTS = 100;

const RARITY_SET = new Set<string>(SKIN_RARITIES);
const TRIGGERED_PITY_SET = new Set<string>(["none", "epic_10", "legendary_50"]);

export type StoredWalletRequest =
  | {
      readonly requestId: string;
      readonly fingerprint: string;
      readonly kind: "pull";
      readonly items: readonly GachaPullItem[];
    }
  | {
      readonly requestId: string;
      readonly fingerprint: string;
      readonly kind: "shop";
    };

export interface StoredWallet {
  readonly krillCoins: number;
  readonly gachaTickets: number;
  readonly jerseyShards: number;
  readonly ownedSkinIds: readonly string[];
  readonly equippedSkinId: string;
  readonly pityByBanner: Readonly<Record<string, PityState>>;
  readonly importedLegacy: boolean;
  readonly paidMatchIds: readonly string[];
  readonly recentRequests: readonly StoredWalletRequest[];
}

export interface WalletUpdateResult<T> {
  readonly wallet: StoredWallet;
  readonly value: T;
  readonly changed?: boolean;
}

export interface WalletStore {
  getWallet(deviceId: string): StoredWallet | null;
  updateWallet<T>(
    deviceId: string,
    mutator: (current: StoredWallet | null) => WalletUpdateResult<T>
  ): T;
}

interface PersistedWalletFile {
  readonly version: 1;
  readonly wallets: Record<string, StoredWallet>;
}

export interface CreateLocalWalletStoreOptions {
  /**
   * Path to local JSON file (defaults to `.data/wallets.json` outside test runs;
   * pass `null` for an in-memory store).
   */
  readonly persistFilePath?: string | null;
  readonly lockWaitTimeoutMs?: number;
  readonly lockStaleMs?: number;
  /** Test-only hook invoked right before writing the temp file so failed writes can be simulated. */
  readonly writeFileAtomicHook?: (tmpPath: string) => void;
}

export function createDefaultWallet(): StoredWallet {
  return {
    krillCoins: GACHA_ECONOMY.startingKrillCoins,
    gachaTickets: GACHA_ECONOMY.startingGachaTickets,
    jerseyShards: 0,
    ownedSkinIds: [GACHA_ECONOMY.starterSkinId],
    equippedSkinId: GACHA_ECONOMY.starterSkinId,
    pityByBanner: {},
    importedLegacy: false,
    paidMatchIds: [],
    recentRequests: [],
  };
}

function cloneWallet(wallet: StoredWallet): StoredWallet {
  return {
    krillCoins: wallet.krillCoins,
    gachaTickets: wallet.gachaTickets,
    jerseyShards: wallet.jerseyShards,
    ownedSkinIds: [...wallet.ownedSkinIds],
    equippedSkinId: wallet.equippedSkinId,
    pityByBanner: Object.fromEntries(
      Object.entries(wallet.pityByBanner).map(([k, v]) => [k, { ...v }])
    ),
    importedLegacy: wallet.importedLegacy,
    paidMatchIds: [...wallet.paidMatchIds],
    recentRequests: wallet.recentRequests.map((req) =>
      req.kind === "pull"
        ? { ...req, items: req.items.map((item) => ({ ...item })) }
        : { ...req }
    ),
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonNegativeInt(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isValidPityState(value: unknown): value is PityState {
  if (!isPlainObject(value)) return false;
  return (
    isNonNegativeInt(value.pullsSinceLastEpicOrHigher) &&
    isNonNegativeInt(value.pullsSinceLastLegendaryOrHigher) &&
    isNonNegativeInt(value.totalPulls)
  );
}

function isValidPullItem(value: unknown): value is GachaPullItem {
  if (!isPlainObject(value)) return false;
  return (
    typeof value.skinId === "string" &&
    value.skinId.length > 0 &&
    typeof value.rarity === "string" &&
    RARITY_SET.has(value.rarity) &&
    typeof value.isNew === "boolean" &&
    typeof value.isDuplicate === "boolean" &&
    isNonNegativeInt(value.shardsAwarded) &&
    typeof value.triggeredPity === "string" &&
    TRIGGERED_PITY_SET.has(value.triggeredPity)
  );
}

function isValidStoredRequest(value: unknown): value is StoredWalletRequest {
  if (!isPlainObject(value)) return false;
  if (
    typeof value.requestId !== "string" ||
    value.requestId.length === 0 ||
    typeof value.fingerprint !== "string"
  ) {
    return false;
  }
  if (value.kind === "shop") {
    return true;
  }
  if (value.kind === "pull") {
    return Array.isArray(value.items) && value.items.every(isValidPullItem);
  }
  return false;
}

function isValidStoredWallet(value: unknown): value is StoredWallet {
  if (!isPlainObject(value)) return false;
  if (
    !isNonNegativeInt(value.krillCoins) ||
    !isNonNegativeInt(value.gachaTickets) ||
    !isNonNegativeInt(value.jerseyShards) ||
    !Array.isArray(value.ownedSkinIds) ||
    !value.ownedSkinIds.every((id) => typeof id === "string" && id.length > 0) ||
    typeof value.equippedSkinId !== "string" ||
    value.equippedSkinId.length === 0 ||
    !isPlainObject(value.pityByBanner) ||
    !Object.values(value.pityByBanner).every(isValidPityState) ||
    typeof value.importedLegacy !== "boolean" ||
    !Array.isArray(value.paidMatchIds) ||
    !value.paidMatchIds.every((id) => typeof id === "string" && id.length > 0) ||
    !Array.isArray(value.recentRequests) ||
    !value.recentRequests.every(isValidStoredRequest)
  ) {
    return false;
  }
  return true;
}

function parsePersistedWalletFile(raw: string): PersistedWalletFile {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new TriviaServiceError(
      503,
      "WALLET_UNAVAILABLE",
      "Wallet storage is unreadable."
    );
  }

  if (
    !isPlainObject(parsed) ||
    parsed.version !== 1 ||
    !isPlainObject(parsed.wallets)
  ) {
    throw new TriviaServiceError(
      503,
      "WALLET_UNAVAILABLE",
      "Wallet storage has an invalid format."
    );
  }

  const wallets: Record<string, StoredWallet> = {};
  for (const [key, wallet] of Object.entries(parsed.wallets)) {
    if (!isValidStoredWallet(wallet)) {
      throw new TriviaServiceError(
        503,
        "WALLET_UNAVAILABLE",
        "Wallet storage contains invalid wallet data."
      );
    }
    wallets[key] = wallet;
  }

  return { version: 1, wallets };
}

function resolveDefaultWalletPersistPath(): string | null {
  if (process.env.NODE_ENV === "test" || process.env.VITEST) {
    return null;
  }
  return join(process.cwd(), ".data", "wallets.json");
}

export function createLocalWalletStore(
  options: CreateLocalWalletStoreOptions = {}
): WalletStore {
  const persistFilePath =
    options.persistFilePath === undefined
      ? resolveDefaultWalletPersistPath()
      : options.persistFilePath;
  const lockFilePath = persistFilePath ? `${persistFilePath}.lock` : null;
  const lockOptions = {
    waitTimeoutMs: options.lockWaitTimeoutMs,
    staleMs: options.lockStaleMs,
  };

  // Used only when persistFilePath is null (in-memory test store).
  const memoryWallets = new Map<string, StoredWallet>();

  function readDiskFile(): PersistedWalletFile {
    if (!persistFilePath) {
      return { version: 1, wallets: {} };
    }
    let raw: string;
    try {
      raw = readFileSync(persistFilePath, "utf-8");
    } catch (error) {
      // Only a file that is not there means "no wallets yet". One that cannot be opened must not be replaced.
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        return { version: 1, wallets: {} };
      }
      throw new TriviaServiceError(
        503,
        "WALLET_UNAVAILABLE",
        "Wallet storage could not be read."
      );
    }
    return parsePersistedWalletFile(raw);
  }

  function writeDiskFileAtomic(data: PersistedWalletFile): void {
    if (!persistFilePath) return;
    const tmpPath = `${persistFilePath}.${process.pid}.${randomUUID()}.tmp`;
    const serialized = `${JSON.stringify(data, null, 2)}\n`;
    try {
      mkdirSync(dirname(persistFilePath), { recursive: true });
      options.writeFileAtomicHook?.(tmpPath);
      const fd = openSync(tmpPath, "w");
      try {
        writeFileSync(fd, serialized, "utf-8");
        fsyncSync(fd);
      } finally {
        closeSync(fd);
      }
      if (existsSync(persistFilePath)) {
        copyFileSync(persistFilePath, `${persistFilePath}.bak`);
      }
      renameSync(tmpPath, persistFilePath);
    } catch {
      try {
        if (existsSync(tmpPath)) {
          unlinkSync(tmpPath);
        }
      } catch {
        // Ignore cleanup failure for partial temp file.
      }
      throw new TriviaServiceError(
        503,
        "WALLET_UNAVAILABLE",
        "Wallet storage could not be saved."
      );
    }
  }

  return {
    getWallet(deviceId: string): StoredWallet | null {
      const key = deviceId.toLowerCase();
      if (!persistFilePath) {
        const stored = memoryWallets.get(key);
        return stored ? cloneWallet(stored) : null;
      }
      const file = readDiskFile();
      const stored = file.wallets[key];
      return stored ? cloneWallet(stored) : null;
    },

    updateWallet<T>(
      deviceId: string,
      mutator: (current: StoredWallet | null) => WalletUpdateResult<T>
    ): T {
      const key = deviceId.toLowerCase();
      if (!persistFilePath) {
        const current = memoryWallets.get(key) ?? null;
        const outcome = mutator(current ? cloneWallet(current) : null);
        if (outcome.changed !== false) {
          memoryWallets.set(key, cloneWallet(outcome.wallet));
        }
        return outcome.value;
      }

      const lockStatus = acquireFileLock(lockFilePath!, lockOptions);
      if (lockStatus === "busy") {
        throw new TriviaServiceError(
          409,
          "WALLET_BUSY",
          "Wallet is busy. Please try again."
        );
      }
      if (lockStatus === "error") {
        throw new TriviaServiceError(
          503,
          "WALLET_UNAVAILABLE",
          "Wallet storage is unavailable."
        );
      }

      try {
        const file = readDiskFile();
        const current = file.wallets[key] ?? null;
        const outcome = mutator(current ? cloneWallet(current) : null);
        if (outcome.changed !== false) {
          const nextFile: PersistedWalletFile = {
            version: 1,
            wallets: {
              ...file.wallets,
              [key]: outcome.wallet,
            },
          };
          writeDiskFileAtomic(nextFile);
        }
        return outcome.value;
      } finally {
        releaseFileLock(lockFilePath!);
      }
    },
  };
}

import type { SkinInventoryRepository } from "@/contracts/repositories";
import type {
  GachaBanner,
  PlayerSkinInventory,
  SkinDefinition,
} from "@/contracts/skins";
import { createSafeLocalStorage, type KeyValueStore } from "./storage";
import { SKIN_ROSTER } from "./skinRoster";
import { SYNTHETIC_FIXTURE_BANNERS } from "./syntheticFixtures";

export const LOCAL_SKIN_INVENTORY_STORAGE_KEY =
  "football_krillion:skin_inventory:v1";

function isCurrencyAmount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function createDefaultInventory(
  skins: readonly SkinDefinition[]
): PlayerSkinInventory {
  const starterSkinId = skins[0]?.id ?? null;
  return {
    ownedSkinIds: starterSkinId ? [starterSkinId] : [],
    equippedSkinId: starterSkinId,
    krillCoins: 300,
    creditedMatchIds: [],
    gachaTickets: 1,
    jerseyShards: 0,
    pityByBanner: {},
  };
}

export function createLocalSkinInventoryRepository(
  store: KeyValueStore = createSafeLocalStorage(),
  skins: readonly SkinDefinition[] = SKIN_ROSTER,
  banners: readonly GachaBanner[] = SYNTHETIC_FIXTURE_BANNERS
): SkinInventoryRepository {
  const skinById = new Map(skins.map((skin) => [skin.id, skin]));

  function readInventory(): PlayerSkinInventory {
    const serialized = store.getItem(LOCAL_SKIN_INVENTORY_STORAGE_KEY);
    if (!serialized) {
      return createDefaultInventory(skins);
    }

    try {
      const parsed = JSON.parse(serialized) as Partial<PlayerSkinInventory>;
      const defaults = createDefaultInventory(skins);
      return {
        ownedSkinIds: Array.isArray(parsed.ownedSkinIds)
          ? parsed.ownedSkinIds.filter(
              (id): id is string => typeof id === "string"
            )
          : defaults.ownedSkinIds,
        equippedSkinId:
          typeof parsed.equippedSkinId === "string" ||
          parsed.equippedSkinId === null
            ? parsed.equippedSkinId
            : defaults.equippedSkinId,
        krillCoins:
          isCurrencyAmount(parsed.krillCoins)
            ? parsed.krillCoins
            : defaults.krillCoins,
        creditedMatchIds: Array.isArray(parsed.creditedMatchIds)
          ? parsed.creditedMatchIds.filter((id) => typeof id === "string")
          : defaults.creditedMatchIds,
        gachaTickets:
          isCurrencyAmount(parsed.gachaTickets)
            ? parsed.gachaTickets
            : defaults.gachaTickets,
        jerseyShards:
          isCurrencyAmount(parsed.jerseyShards)
            ? parsed.jerseyShards
            : defaults.jerseyShards,
        pityByBanner:
          parsed.pityByBanner && typeof parsed.pityByBanner === "object"
            ? parsed.pityByBanner
            : defaults.pityByBanner,
      };
    } catch {
      return createDefaultInventory(skins);
    }
  }

  function mutateInventory(
    update: (inventory: PlayerSkinInventory) => PlayerSkinInventory
  ): PlayerSkinInventory | Promise<PlayerSkinInventory> {
    function write() {
      const current = readInventory();
      const next = update(current);
      if (current !== next) {
        store.setItem(LOCAL_SKIN_INVENTORY_STORAGE_KEY, JSON.stringify(next));
      }
      return next;
    }

    // Serialize writes across tabs where available. The fallback runs synchronously.
    return typeof navigator !== "undefined" && navigator.locks
      ? navigator.locks.request(LOCAL_SKIN_INVENTORY_STORAGE_KEY, write)
      : write();
  }

  return {
    async listAllSkins(): Promise<readonly SkinDefinition[]> {
      return skins;
    },

    async getSkinById(skinId: string): Promise<SkinDefinition | null> {
      return skinById.get(skinId) ?? null;
    },

    async getInventory(): Promise<PlayerSkinInventory> {
      return readInventory();
    },

    async creditKrillCoins(matchId, amount) {
      if (!matchId.trim() || !isCurrencyAmount(amount)) {
        throw new Error("A match ID and non-negative integer coin amount are required.");
      }

      return mutateInventory((current) => {
        if (current.creditedMatchIds.includes(matchId)) {
          return current;
        }
        const krillCoins = current.krillCoins + amount;
        if (!isCurrencyAmount(krillCoins)) {
          throw new Error("The resulting coin balance exceeds the supported range.");
        }
        return {
          ...current,
          krillCoins,
          // Retain old credits so replays of old summaries remain idempotent.
          creditedMatchIds: [...current.creditedMatchIds, matchId],
        };
      });
    },

    async equipSkin(skinId: string | null): Promise<PlayerSkinInventory> {
      return mutateInventory((current) => {
        if (skinId !== null && !current.ownedSkinIds.includes(skinId)) {
          throw new Error(`Cannot equip unowned skin: ${skinId}`);
        }
        return { ...current, equippedSkinId: skinId };
      });
    },

    async listActiveBanners(): Promise<readonly GachaBanner[]> {
      return banners.filter((banner) => banner.isActive);
    },
  };
}

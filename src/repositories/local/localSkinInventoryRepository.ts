import type { SkinInventoryRepository } from "@/contracts/repositories";
import type {
  GachaBanner,
  PlayerSkinInventory,
  SkinDefinition,
} from "@/contracts/skins";
import { createSafeLocalStorage, type KeyValueStore } from "./storage";
import {
  SYNTHETIC_FIXTURE_BANNERS,
  SYNTHETIC_FIXTURE_SKINS,
} from "./syntheticFixtures";

export const LOCAL_SKIN_INVENTORY_STORAGE_KEY =
  "football_krillion:skin_inventory:v1";

function createDefaultInventory(
  skins: readonly SkinDefinition[]
): PlayerSkinInventory {
  const starterSkinId = skins[0]?.id ?? null;
  return {
    ownedSkinIds: starterSkinId ? [starterSkinId] : [],
    equippedSkinId: starterSkinId,
    krillCoins: 300,
    gachaTickets: 1,
    jerseyShards: 0,
    pityByBanner: {},
  };
}

export function createLocalSkinInventoryRepository(
  store: KeyValueStore = createSafeLocalStorage(),
  skins: readonly SkinDefinition[] = SYNTHETIC_FIXTURE_SKINS,
  banners: readonly GachaBanner[] = SYNTHETIC_FIXTURE_BANNERS
): SkinInventoryRepository {
  const skinById = new Map(skins.map((skin) => [skin.id, skin]));

  return {
    async listAllSkins(): Promise<readonly SkinDefinition[]> {
      return skins;
    },

    async getSkinById(skinId: string): Promise<SkinDefinition | null> {
      return skinById.get(skinId) ?? null;
    },

    async getInventory(_playerId?: string): Promise<PlayerSkinInventory> {
      void _playerId;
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
            typeof parsed.krillCoins === "number"
              ? parsed.krillCoins
              : defaults.krillCoins,
          gachaTickets:
            typeof parsed.gachaTickets === "number"
              ? parsed.gachaTickets
              : defaults.gachaTickets,
          jerseyShards:
            typeof parsed.jerseyShards === "number"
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
    },

    async equipSkin(
      skinId: string | null,
      playerId?: string
    ): Promise<PlayerSkinInventory> {
      const current = await this.getInventory(playerId);
      if (skinId !== null && !current.ownedSkinIds.includes(skinId)) {
        throw new Error(`Cannot equip unowned skin: ${skinId}`);
      }

      const updated: PlayerSkinInventory = {
        ...current,
        equippedSkinId: skinId,
      };
      store.setItem(LOCAL_SKIN_INVENTORY_STORAGE_KEY, JSON.stringify(updated));
      return updated;
    },

    async listActiveBanners(): Promise<readonly GachaBanner[]> {
      return banners.filter((banner) => banner.isActive);
    },
  };
}

import type { GameMode } from "./game";

export type SkinCategory =
  | "direct_player"
  | "animal_jersey"
  | "team_entity"
  | "mascot_player_jersey";

export const SKIN_CATEGORIES: readonly SkinCategory[] = [
  "direct_player",
  "animal_jersey",
  "team_entity",
  "mascot_player_jersey",
] as const;

export type SkinRarity = "C" | "R" | "SR" | "SSR" | "UR";

export const SKIN_RARITIES: readonly SkinRarity[] = [
  "C",
  "R",
  "SR",
  "SSR",
  "UR",
] as const;

export const SKIN_RARITY_DROP_RATES: Readonly<Record<SkinRarity, number>> = {
  C: 0.55,
  R: 0.27,
  SR: 0.12,
  SSR: 0.05,
  UR: 0.01,
} as const;

export const SKIN_RARITY_LABELS: Readonly<Record<SkinRarity, string>> = {
  C: "Common",
  R: "Rare",
  SR: "Epic",
  SSR: "Legendary",
  UR: "Mythic",
} as const;

export const GACHA_PITY_CONFIG = {
  epicGuaranteeThreshold: 10,
  legendaryHardPityThreshold: 50,
} as const;

export type CasualBonusType =
  | "score_percent"
  | "extra_time_seconds"
  | "krill_coins_percent"
  | "match_hint"
  | "rarity_upgrade_once";

export interface CasualSkinBonusEffect {
  readonly type: CasualBonusType;
  readonly value: number;
  readonly description: string;
}

export interface ModularSpriteRigSpec {
  readonly rigVersion: string;
  readonly frameWidth: 64 | 96;
  readonly frameHeight: 64 | 96 | 128;
  readonly bodyLayer: string;
  readonly headMascotLayer: string;
  readonly jerseyLayer: string;
  readonly jerseyPrimaryHex: string;
  readonly jerseySecondaryHex: string;
  readonly jerseyNumber: number | null;
  readonly fxLayer: string | null;
  /** Owner key of an exclusive Signature Celebration; absent = generic celebrations. */
  readonly celebrationFamily?: string | null;
}

export interface SkinDefinition {
  readonly id: string;
  readonly name: string;
  readonly category: SkinCategory;
  readonly rarity: SkinRarity;
  readonly homageTag: string;
  readonly description: string;
  readonly isSeasonalChristmas: boolean;
  readonly isSyntheticFixture?: boolean;
  readonly casualBonuses: readonly CasualSkinBonusEffect[];
  readonly rig: ModularSpriteRigSpec;
  readonly shardConversionValue: number;
}

export type GachaCurrency = "krill_coins" | "gacha_tickets" | "jersey_shards";

export type GachaBannerType =
  | "all_star_mix"
  | "team_entity"
  | "signature_crossover"
  | "christmas_limited";

export interface GachaBanner {
  readonly id: string;
  readonly name: string;
  readonly type: GachaBannerType;
  readonly description: string;
  readonly featuredSkinIds: readonly string[];
  readonly poolSkinIds: readonly string[];
  readonly costKrillCoins: number;
  readonly costGachaTickets: number;
  readonly tenPullDiscountPercent: number;
  readonly isActive: boolean;
  readonly startsAtIso: string;
  readonly endsAtIso: string | null;
}

export interface PityState {
  readonly pullsSinceLastEpicOrHigher: number;
  readonly pullsSinceLastLegendaryOrHigher: number;
  readonly totalPulls: number;
}

export interface GachaPullItem {
  readonly skinId: string;
  readonly rarity: SkinRarity;
  readonly isNew: boolean;
  readonly isDuplicate: boolean;
  readonly shardsAwarded: number;
  readonly triggeredPity: "none" | "epic_10" | "legendary_50";
}

export interface GachaPullResult {
  readonly bannerId: string;
  readonly pullCount: 1 | 10;
  readonly items: readonly GachaPullItem[];
  readonly updatedPity: PityState;
  readonly pulledAtIso: string;
}

export interface PlayerSkinInventory {
  readonly ownedSkinIds: readonly string[];
  readonly equippedSkinId: string | null;
  readonly krillCoins: number;
  readonly creditedMatchIds: readonly string[];
  readonly gachaTickets: number;
  readonly jerseyShards: number;
  readonly pityByBanner: Readonly<Record<string, PityState>>;
}

/**
 * Product integrity invariant:
 * Skin gameplay bonuses are STRICTLY active only in Casual Mode.
 * Ranked Mode and Daily Challenge allow skins purely as cosmetics (0 gameplay bonus).
 */
export function isSkinBonusActive(mode: GameMode): boolean {
  return mode === "casual";
}

export function resolveEffectiveSkinBonuses(
  mode: GameMode,
  skin: SkinDefinition | null
): readonly CasualSkinBonusEffect[] {
  if (!isSkinBonusActive(mode) || !skin) {
    return [];
  }
  return skin.casualBonuses;
}

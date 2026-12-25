import type { GachaBanner } from "@/contracts/skins";
import { SKIN_ROSTER } from "./skinRoster";

/** The other banners of PRD §5.3 wait until their category has a skin of every rarity. */
export const ALL_STAR_MIX: GachaBanner = {
  id: "all-star-mix",
  name: "All-Star Mix",
  type: "all_star_mix",
  description: "Every skin in the game.",
  featuredSkinIds: [],
  poolSkinIds: SKIN_ROSTER.map((skin) => skin.id),
  costKrillCoins: 100,
  costGachaTickets: 1,
  tenPullDiscountPercent: 0,
  isActive: true,
  startsAtIso: "2026-12-25T00:00:00.000Z",
  endsAtIso: null,
};

export const GACHA_BANNERS: readonly GachaBanner[] = [ALL_STAR_MIX];

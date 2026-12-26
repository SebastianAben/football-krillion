import type { CasualSkinBonusEffect, ModularSpriteRigSpec, SkinDefinition, SkinRarity } from "@/contracts/skins";

const MORE_COINS: CasualSkinBonusEffect = { type: "krill_coins_percent", value: 10, description: "+10% Krill Coins" };

/** Casual bonus of each rarity (PRD §5.2). The texts follow "In Casual:". */
const BONUSES: Readonly<Record<SkinRarity, readonly CasualSkinBonusEffect[]>> = {
  C: [{ type: "score_percent", value: 3, description: "+3% score" }],
  R: [{ type: "score_percent", value: 6, description: "+6% score" }],
  SR: [
    { type: "score_percent", value: 10, description: "+10% score" },
    MORE_COINS,
  ],
  SSR: [
    { type: "score_percent", value: 15, description: "+15% score" },
    MORE_COINS,
    { type: "match_hint", value: 1, description: "1 hint per match" },
  ],
  UR: [
    { type: "score_percent", value: 20, description: "+20% score" },
    MORE_COINS,
    { type: "rarity_upgrade_once", value: 1, description: "1 rarity upgrade per match" },
  ],
};
/** The Rare skin that trades half of its score for time to think. */
const TIME_BONUS: readonly CasualSkinBonusEffect[] = [
  { type: "score_percent", value: 3, description: "+3% score" },
  { type: "extra_time_seconds", value: 2, description: "+2 seconds to answer" },
];
const SHARDS: Readonly<Record<SkinRarity, number>> = { C: 10, R: 20, SR: 50, SSR: 120, UR: 250 };
const FX: Readonly<Record<SkinRarity, string | null>> = {
  C: null, R: null, SR: "fx_epic_spark", SSR: "fx_legendary_gold_trail", UR: "fx_mythic_prism",
};

const skin = (
  { alias, casualBonuses, ...rest }: Pick<SkinDefinition, "id" | "category" | "rarity" | "homageTag" | "description">
    & Partial<Pick<SkinDefinition, "casualBonuses">> & { readonly alias: string },
  rig: Pick<ModularSpriteRigSpec, "bodyLayer" | "headMascotLayer" | "jerseyPrimaryHex" | "jerseySecondaryHex" | "celebrationFamily"> &
    { readonly jerseyNumber: number; readonly jerseyLayer?: string },
): SkinDefinition => ({
  ...rest,
  name: `${alias} #${rig.jerseyNumber}`,
  isSeasonalChristmas: false,
  casualBonuses: casualBonuses ?? BONUSES[rest.rarity],
  shardConversionValue: SHARDS[rest.rarity],
  rig: {
    rigVersion: "1.0", frameWidth: 64, frameHeight: 128,
    jerseyLayer: "jersey_classic_v1", fxLayer: FX[rest.rarity], ...rig,
  },
});

/**
 * The skins of the game (`docs/pb07-roster-signature-spec.md`). The first four keep the ids they had
 * as samples: saves on players' devices and matches on the server name them.
 */
export const SKIN_ROSTER: readonly SkinDefinition[] = [
  skin({
    id: "fixture-skin-direct-player", alias: "Playmaker", category: "direct_player", rarity: "SR", homageTag: "homage_messi",
    description: "Every goal is for someone up there.",
  }, {
    bodyLayer: "body_human_striker", headMascotLayer: "head_human_playmaker", jerseyLayer: "jersey_stripes_sky_white",
    jerseyPrimaryHex: "#75AADB", jerseySecondaryHex: "#FFFFFF", jerseyNumber: 10, celebrationFamily: "homage_messi",
  }),
  skin({
    id: "fixture-skin-animal-jersey", alias: "Bear", category: "animal_jersey", rarity: "R", homageTag: "homage_messi",
    description: "Big paws, soft touch, very loud roar.",
  }, {
    bodyLayer: "body_animal_stout", headMascotLayer: "bear_grizzly",
    jerseyPrimaryHex: "#1E88E5", jerseySecondaryHex: "#F5F7FA", jerseyNumber: 10, celebrationFamily: "animal_bear",
  }),
  skin({
    id: "fixture-skin-team-entity", alias: "Crimson Imp", category: "team_entity", rarity: "SSR", homageTag: "homage_man_united",
    description: "Small horns, big trouble for defenders.",
  }, {
    bodyLayer: "body_mascot_agile", headMascotLayer: "head_red_imp", jerseyLayer: "jersey_crimson_home",
    jerseyPrimaryHex: "#DA291C", jerseySecondaryHex: "#111111", jerseyNumber: 7, celebrationFamily: "club_imp",
  }),
  skin({
    id: "fixture-skin-mascot-crossover", alias: "Wildcat", category: "mascot_player_jersey", rarity: "UR", homageTag: "homage_yamal",
    description: "Young, quick and always first to the ball.",
  }, {
    bodyLayer: "body_mascot_agile", headMascotLayer: "head_wildcat_crossover", jerseyLayer: "jersey_blaugrana_stripes",
    jerseyPrimaryHex: "#A50044", jerseySecondaryHex: "#004D98", jerseyNumber: 19, celebrationFamily: "crossover_wildcat",
  }),
  skin({
    id: "skin-sky-seven", alias: "Sky Seven", category: "direct_player", rarity: "SSR", homageTag: "homage_ronaldo",
    description: "Leaps, spins and lands with the number seven to the crowd.",
  }, {
    bodyLayer: "body_human_striker", headMascotLayer: "head_human_sky_seven",
    jerseyPrimaryHex: "#F4F4F0", jerseySecondaryHex: "#1B2A5C", jerseyNumber: 7, celebrationFamily: "homage_ronaldo",
  }),
  skin({
    id: "skin-penguin", alias: "Penguin", category: "animal_jersey", rarity: "C", homageTag: "homage_cruyff",
    description: "Waddles up to the ball and slides away on the belly.",
  }, {
    bodyLayer: "body_mascot_agile", headMascotLayer: "head_penguin",
    jerseyPrimaryHex: "#F36C21", jerseySecondaryHex: "#151515", jerseyNumber: 14, celebrationFamily: "animal_penguin",
  }),
  skin({
    id: "skin-samba-star", alias: "Samba Star", category: "direct_player", rarity: "SR", homageTag: "homage_ronaldinho",
    description: "Every goal ends in a little dance and a salute.",
  }, {
    bodyLayer: "body_human_striker", headMascotLayer: "head_human_samba_star",
    jerseyPrimaryHex: "#F7D117", jerseySecondaryHex: "#1B7A3E", jerseyNumber: 10, celebrationFamily: "homage_ronaldinho",
  }),
  skin({
    id: "skin-cool-blue", alias: "Cool Blue", category: "direct_player", rarity: "R", homageTag: "homage_palmer",
    description: "Scores, shivers and shrugs as if it was nothing.", casualBonuses: TIME_BONUS,
  }, {
    bodyLayer: "body_human_striker", headMascotLayer: "head_human_cool_blue",
    jerseyPrimaryHex: "#1746A2", jerseySecondaryHex: "#FFFFFF", jerseyNumber: 20, celebrationFamily: "homage_palmer",
  }),
  skin({
    id: "skin-gorilla", alias: "Gorilla", category: "animal_jersey", rarity: "C", homageTag: "homage_haaland",
    description: "A calm finisher until it is time to beat the chest.",
  }, {
    bodyLayer: "body_mascot_agile", headMascotLayer: "head_gorilla",
    jerseyPrimaryHex: "#7CC4EE", jerseySecondaryHex: "#1B2A5C", jerseyNumber: 9, celebrationFamily: "animal_gorilla",
  }),
  skin({
    id: "skin-dino-blast", alias: "Dino Blast", category: "team_entity", rarity: "C", homageTag: "homage_arsenal",
    description: "Stomps the turf and roars after every big goal.",
  }, {
    bodyLayer: "body_mascot_agile", headMascotLayer: "head_dino_blast",
    jerseyPrimaryHex: "#D8202F", jerseySecondaryHex: "#FFFFFF", jerseyNumber: 12, celebrationFamily: "club_dino",
  }),
  skin({
    id: "skin-blue-lion", alias: "Blue Lion", category: "team_entity", rarity: "C", homageTag: "homage_chelsea",
    description: "Waits low in the grass, then pounces on every loose ball.",
  }, {
    bodyLayer: "body_mascot_agile", headMascotLayer: "head_blue_lion",
    jerseyPrimaryHex: "#14286E", jerseySecondaryHex: "#F2C230", jerseyNumber: 8, celebrationFamily: "club_lion",
  }),
  skin({
    id: "skin-royal-guard", alias: "Royal Guard", category: "team_entity", rarity: "R", homageTag: "homage_real_madrid",
    description: "Serves the crown and bows after every great goal.",
  }, {
    bodyLayer: "body_mascot_agile", headMascotLayer: "head_royal_guard",
    jerseyPrimaryHex: "#F7F7F2", jerseySecondaryHex: "#D9A62E", jerseyNumber: 5, celebrationFamily: "club_royal",
  }),
  skin({
    id: "skin-boxer-imp", alias: "Boxer Imp", category: "mascot_player_jersey", rarity: "SR", homageTag: "homage_man_united_rooney",
    description: "Hits hard, falls harder and always gets back up.",
  }, {
    bodyLayer: "body_mascot_agile", headMascotLayer: "head_boxer_imp",
    jerseyPrimaryHex: "#26262E", jerseySecondaryHex: "#DA291C", jerseyNumber: 10, celebrationFamily: "crossover_boxer",
  }),
  skin({
    id: "skin-red-heron", alias: "Red Heron", category: "mascot_player_jersey", rarity: "SSR", homageTag: "homage_liverpool_salah",
    description: "Finds perfect calm on one leg, even in a final.",
  }, {
    bodyLayer: "body_mascot_agile", headMascotLayer: "head_red_heron",
    jerseyPrimaryHex: "#C2182B", jerseySecondaryHex: "#F4C430", jerseyNumber: 11, celebrationFamily: "crossover_heron",
  }),
];

import { GOAL_TIER_BASE_POINTS } from "@/contracts/game";
import type {
  DailyLeaderboardEntry,
  GlobalLeaderboardEntry,
  WeeklyRankedEntry,
} from "@/contracts/leaderboard";
import type { GachaBanner, SkinDefinition } from "@/contracts/skins";
import type { TriviaPromptServerRecord } from "@/contracts/trivia";

/**
 * SYNTHETIC_FIXTURE DATA ONLY (PB01 Stage & Contract Verification).
 * Per .agent/rules.md §4.2, these records are explicitly labeled synthetic fixtures
 * and MUST NOT be treated as verified production football trivia or final game balance.
 */
export const SYNTHETIC_FIXTURE_MARKER = "SYNTHETIC_FIXTURE" as const;

export const SYNTHETIC_FIXTURE_SKINS: readonly SkinDefinition[] = [
  {
    id: "fixture-skin-direct-player",
    name: "Playmaker #10 (SYNTHETIC_FIXTURE)",
    category: "direct_player",
    rarity: "SR",
    homageTag: "SYNTHETIC_FIXTURE",
    description:
      "Starter synthetic direct-player striker rig for PB01 verification.",
    isSeasonalChristmas: false,
    isSyntheticFixture: true,
    casualBonuses: [
      {
        type: "score_percent",
        value: 10,
        description: "+10% Casual Score Bonus",
      },
      {
        type: "krill_coins_percent",
        value: 10,
        description: "+10% Krill Coins in Casual Mode",
      },
    ],
    rig: {
      rigVersion: "1.0",
      frameWidth: 64,
      frameHeight: 64,
      bodyLayer: "body_human_striker",
      headMascotLayer: "head_human_playmaker",
      jerseyLayer: "jersey_stripes_sky_white",
      jerseyPrimaryHex: "#75AADB",
      jerseySecondaryHex: "#FFFFFF",
      jerseyNumber: 10,
      fxLayer: "fx_epic_spark",
    },
    shardConversionValue: 50,
  },
  {
    id: "fixture-skin-animal-jersey",
    name: "Bear #10 (SYNTHETIC_FIXTURE)",
    category: "animal_jersey",
    rarity: "R",
    homageTag: "SYNTHETIC_FIXTURE",
    description:
      "Starter synthetic animal-in-jersey rig for PB01 verification.",
    isSeasonalChristmas: false,
    isSyntheticFixture: true,
    casualBonuses: [
      {
        type: "score_percent",
        value: 6,
        description: "+6% Casual Score Bonus",
      },
    ],
    rig: {
      rigVersion: "1.0",
      frameWidth: 64,
      frameHeight: 64,
      bodyLayer: "body_animal_stout",
      headMascotLayer: "head_bear_classic",
      jerseyLayer: "jersey_classic_v1",
      jerseyPrimaryHex: "#1E88E5",
      jerseySecondaryHex: "#F5F7FA",
      jerseyNumber: 10,
      fxLayer: null,
    },
    shardConversionValue: 20,
  },
  {
    id: "fixture-skin-team-entity",
    name: "Crimson Imp (SYNTHETIC_FIXTURE)",
    category: "team_entity",
    rarity: "SSR",
    homageTag: "SYNTHETIC_FIXTURE",
    description:
      "Starter synthetic club-entity mascot rig for PB01 verification.",
    isSeasonalChristmas: false,
    isSyntheticFixture: true,
    casualBonuses: [
      {
        type: "score_percent",
        value: 15,
        description: "+15% Casual Score Bonus",
      },
      {
        type: "match_hint",
        value: 1,
        description: "1x Country/Era Hint per Casual match",
      },
    ],
    rig: {
      rigVersion: "1.0",
      frameWidth: 64,
      frameHeight: 64,
      bodyLayer: "body_mascot_agile",
      headMascotLayer: "head_red_imp",
      jerseyLayer: "jersey_crimson_home",
      jerseyPrimaryHex: "#DA291C",
      jerseySecondaryHex: "#111111",
      jerseyNumber: 7,
      fxLayer: "fx_legendary_gold_trail",
    },
    shardConversionValue: 120,
  },
  {
    id: "fixture-skin-mascot-crossover",
    name: "Wildcat #19 (SYNTHETIC_FIXTURE)",
    category: "mascot_player_jersey",
    rarity: "UR",
    homageTag: "SYNTHETIC_FIXTURE",
    description:
      "Starter synthetic mascot-player crossover rig for PB01 verification.",
    isSeasonalChristmas: false,
    isSyntheticFixture: true,
    casualBonuses: [
      {
        type: "score_percent",
        value: 20,
        description: "+20% Casual Score Bonus",
      },
      {
        type: "rarity_upgrade_once",
        value: 1,
        description: "1x Rarity Upgrade per Casual match",
      },
    ],
    rig: {
      rigVersion: "1.0",
      frameWidth: 64,
      frameHeight: 64,
      bodyLayer: "body_mascot_agile",
      headMascotLayer: "head_wildcat_crossover",
      jerseyLayer: "jersey_blaugrana_stripes",
      jerseyPrimaryHex: "#A50044",
      jerseySecondaryHex: "#004D98",
      jerseyNumber: 19,
      fxLayer: "fx_mythic_prism",
    },
    shardConversionValue: 250,
  },
] as const;

export const SYNTHETIC_FIXTURE_BANNERS: readonly GachaBanner[] = [
  {
    id: "fixture-banner-starter",
    name: "Starter Mix (SYNTHETIC_FIXTURE)",
    type: "all_star_mix",
    description: "Synthetic starter banner for PB01 contract verification.",
    featuredSkinIds: [
      "fixture-skin-team-entity",
      "fixture-skin-mascot-crossover",
    ],
    poolSkinIds: SYNTHETIC_FIXTURE_SKINS.map((skin) => skin.id),
    costKrillCoins: 100,
    costGachaTickets: 1,
    tenPullDiscountPercent: 0,
    isActive: true,
    startsAtIso: "2026-12-01T00:00:00.000Z",
    endsAtIso: null,
  },
] as const;

function createSyntheticPrompt(index: number): TriviaPromptServerRecord {
  const id = `fixture-prompt-${index}`;
  return {
    id,
    promptText: `[SYNTHETIC_FIXTURE #${index}] Name a synthetic test football answer for PB01 verification`,
    category: "player",
    eraConstraint: "SYNTHETIC_FIXTURE",
    packId: "fixture-pack-pb01",
    packLabel: "PB01 Verification Pack (SYNTHETIC_FIXTURE)",
    hintMetadataAvailable: true,
    isSyntheticFixture: true,
    answers: [
      {
        id: `${id}-ans-common`,
        promptId: id,
        canonicalName: `Fixture Tap In Answer ${index}`,
        aliases: [`tapin ${index}`, `common ${index}`],
        rarityTier: "tap_in",
        basePoints: GOAL_TIER_BASE_POINTS.tap_in,
        pickCount: 520,
        hintCountry: "Fixtureland",
        hintEra: "2020s",
      },
      {
        id: `${id}-ans-uncommon`,
        promptId: id,
        canonicalName: `Fixture Inside Box Answer ${index}`,
        aliases: [`inside ${index}`, `uncommon ${index}`],
        rarityTier: "inside_box",
        basePoints: GOAL_TIER_BASE_POINTS.inside_box,
        pickCount: 240,
        hintCountry: "Fixtureland",
        hintEra: "2010s",
      },
      {
        id: `${id}-ans-rare`,
        promptId: id,
        canonicalName: `Fixture Outside Box Answer ${index}`,
        aliases: [`outside ${index}`, `rare ${index}`],
        rarityTier: "outside_box",
        basePoints: GOAL_TIER_BASE_POINTS.outside_box,
        pickCount: 120,
        hintCountry: "Fixtureland",
        hintEra: "2000s",
      },
      {
        id: `${id}-ans-very-rare`,
        promptId: id,
        canonicalName: `Fixture Screamer Answer ${index}`,
        aliases: [`screamer ${index}`, `veryrare ${index}`],
        rarityTier: "screamer",
        basePoints: GOAL_TIER_BASE_POINTS.screamer,
        pickCount: 45,
        hintCountry: "Fixtureland",
        hintEra: "1990s",
      },
      {
        id: `${id}-ans-krillion`,
        promptId: id,
        canonicalName: `Fixture Half Field Answer ${index}`,
        aliases: [`halffield ${index}`, `krillion ${index}`],
        rarityTier: "half_field",
        basePoints: GOAL_TIER_BASE_POINTS.half_field,
        pickCount: 5,
        hintCountry: "Fixtureland",
        hintEra: "1980s",
      },
    ],
  };
}

export const SYNTHETIC_FIXTURE_PROMPTS: readonly TriviaPromptServerRecord[] = [
  createSyntheticPrompt(1),
  createSyntheticPrompt(2),
  createSyntheticPrompt(3),
  createSyntheticPrompt(4),
  createSyntheticPrompt(5),
  createSyntheticPrompt(6),
  createSyntheticPrompt(7),
];

export const SYNTHETIC_FIXTURE_DAILY_LEADERBOARD: readonly DailyLeaderboardEntry[] =
  [
    {
      rank: 1,
      playerId: "fixture-player-1",
      displayName: "FixtureStriker01",
      equippedSkinId: "fixture-skin-mascot-crossover",
      dailyDateUtc: "2026-12-10",
      score: 625,
      correctCount: 7,
      halfFieldCount: 4,
      screamerCount: 3,
      completedAtIso: "2026-12-10T01:15:00.000Z",
      isSyntheticFixture: true,
    },
  ] as const;

export const SYNTHETIC_FIXTURE_WEEKLY_RANKED: readonly WeeklyRankedEntry[] = [
  {
    rank: 1,
    playerId: "fixture-player-1",
    displayName: "FixtureStriker01",
    equippedSkinId: "fixture-skin-team-entity",
    weekId: "2026-W50",
    division: "pro",
    rating: 1480,
    bestScore: 625,
    matchesPlayed: 5,
    averageBaseScore: 540,
    updatedAtIso: "2026-12-10T01:15:00.000Z",
    isSyntheticFixture: true,
  },
] as const;

export const SYNTHETIC_FIXTURE_GLOBAL_LEADERBOARD: readonly GlobalLeaderboardEntry[] =
  [
    {
      rank: 1,
      playerId: "fixture-player-1",
      displayName: "FixtureStriker01",
      equippedSkinId: "fixture-skin-team-entity",
      careerRating: 1620,
      averageRarityScore: 77.1,
      totalMatches: 24,
      dailyStreakBest: 7,
      highestDivision: "pro",
      updatedAtIso: "2026-12-10T01:15:00.000Z",
      isSyntheticFixture: true,
    },
  ] as const;

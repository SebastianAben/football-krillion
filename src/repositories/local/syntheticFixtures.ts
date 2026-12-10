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

interface SyntheticAnswerSeed {
  readonly canonicalName: string;
  readonly aliases: readonly string[];
  readonly hintCountry: string;
  readonly hintEra: string;
}

interface SyntheticPromptSeed {
  readonly index: number;
  readonly category: TriviaPromptServerRecord["category"];
  readonly promptText: string;
  readonly tiers: {
    readonly tap_in: SyntheticAnswerSeed;
    readonly inside_box: SyntheticAnswerSeed;
    readonly outside_box: SyntheticAnswerSeed;
    readonly screamer: SyntheticAnswerSeed;
    readonly half_field: SyntheticAnswerSeed;
  };
}

function buildSyntheticPrompt(seed: SyntheticPromptSeed): TriviaPromptServerRecord {
  const id = `fixture-prompt-${seed.index}`;
  const n = seed.index;
  return {
    id,
    promptText: `[SYNTHETIC_FIXTURE #${n}] ${seed.promptText}`,
    category: seed.category,
    eraConstraint: "SYNTHETIC_FIXTURE",
    packId: "fixture-pack-pb01",
    packLabel: "PB01/PB02 Verification Pack (SYNTHETIC_FIXTURE)",
    hintMetadataAvailable: true,
    isSyntheticFixture: true,
    answers: [
      {
        id: `${id}-ans-common`,
        promptId: id,
        canonicalName: seed.tiers.tap_in.canonicalName,
        aliases: [
          ...seed.tiers.tap_in.aliases,
          `Fixture Tap In Answer ${n}`,
          `tapin ${n}`,
          `common ${n}`,
        ],
        rarityTier: "tap_in",
        basePoints: GOAL_TIER_BASE_POINTS.tap_in,
        pickCount: 520,
        hintCountry: seed.tiers.tap_in.hintCountry,
        hintEra: seed.tiers.tap_in.hintEra,
      },
      {
        id: `${id}-ans-uncommon`,
        promptId: id,
        canonicalName: seed.tiers.inside_box.canonicalName,
        aliases: [
          ...seed.tiers.inside_box.aliases,
          `Fixture Inside Box Answer ${n}`,
          `inside ${n}`,
          `uncommon ${n}`,
        ],
        rarityTier: "inside_box",
        basePoints: GOAL_TIER_BASE_POINTS.inside_box,
        pickCount: 240,
        hintCountry: seed.tiers.inside_box.hintCountry,
        hintEra: seed.tiers.inside_box.hintEra,
      },
      {
        id: `${id}-ans-rare`,
        promptId: id,
        canonicalName: seed.tiers.outside_box.canonicalName,
        aliases: [
          ...seed.tiers.outside_box.aliases,
          `Fixture Outside Box Answer ${n}`,
          `outside ${n}`,
          `rare ${n}`,
        ],
        rarityTier: "outside_box",
        basePoints: GOAL_TIER_BASE_POINTS.outside_box,
        pickCount: 120,
        hintCountry: seed.tiers.outside_box.hintCountry,
        hintEra: seed.tiers.outside_box.hintEra,
      },
      {
        id: `${id}-ans-very-rare`,
        promptId: id,
        canonicalName: seed.tiers.screamer.canonicalName,
        aliases: [
          ...seed.tiers.screamer.aliases,
          `Fixture Screamer Answer ${n}`,
          `screamer ${n}`,
          `veryrare ${n}`,
        ],
        rarityTier: "screamer",
        basePoints: GOAL_TIER_BASE_POINTS.screamer,
        pickCount: 45,
        hintCountry: seed.tiers.screamer.hintCountry,
        hintEra: seed.tiers.screamer.hintEra,
      },
      {
        id: `${id}-ans-krillion`,
        promptId: id,
        canonicalName: seed.tiers.half_field.canonicalName,
        aliases: [
          ...seed.tiers.half_field.aliases,
          `Fixture Half Field Answer ${n}`,
          `halffield ${n}`,
          `krillion ${n}`,
        ],
        rarityTier: "half_field",
        basePoints: GOAL_TIER_BASE_POINTS.half_field,
        pickCount: 5,
        hintCountry: seed.tiers.half_field.hintCountry,
        hintEra: seed.tiers.half_field.hintEra,
      },
    ],
  };
}

export const SYNTHETIC_FIXTURE_PROMPTS: readonly TriviaPromptServerRecord[] = [
  buildSyntheticPrompt({
    index: 1,
    category: "player",
    promptText:
      "Name a synthetic test football player for PB02 match flow verification",
    tiers: {
      tap_in: {
        canonicalName: "Kylian Mbappé",
        aliases: ["Mbappe", "KM7", "KM9"],
        hintCountry: "France",
        hintEra: "2020s",
      },
      inside_box: {
        canonicalName: "Cristiano Ronaldo",
        aliases: ["CR7", "Ronaldo"],
        hintCountry: "Portugal",
        hintEra: "2010s",
      },
      outside_box: {
        canonicalName: "Mesut Özil",
        aliases: ["Ozil"],
        hintCountry: "Germany",
        hintEra: "2010s",
      },
      screamer: {
        canonicalName: "N'Golo Kanté",
        aliases: ["Kante", "NGolo", "N'Golo"],
        hintCountry: "France",
        hintEra: "2010s",
      },
      half_field: {
        canonicalName: "Martin Ødegaard",
        aliases: ["Odegaard"],
        hintCountry: "Norway",
        hintEra: "2020s",
      },
    },
  }),
  buildSyntheticPrompt({
    index: 2,
    category: "club",
    promptText:
      "Name a synthetic test football club for PB02 match flow verification",
    tiers: {
      tap_in: {
        canonicalName: "Manchester United",
        aliases: ["MU", "Man Utd", "Man United", "MUFC"],
        hintCountry: "England",
        hintEra: "Modern",
      },
      inside_box: {
        canonicalName: "FC Barcelona",
        aliases: ["Barca", "Barça", "FCB"],
        hintCountry: "Spain",
        hintEra: "Modern",
      },
      outside_box: {
        canonicalName: "Paris Saint-Germain",
        aliases: ["PSG", "Paris SG"],
        hintCountry: "France",
        hintEra: "Modern",
      },
      screamer: {
        canonicalName: "AS Saint-Étienne",
        aliases: ["St. Etienne", "Saint Etienne", "ASSE"],
        hintCountry: "France",
        hintEra: "Classic",
      },
      half_field: {
        canonicalName: "Borussia Mönchengladbach",
        aliases: ["Gladbach", "BMG", "Monchengladbach"],
        hintCountry: "Germany",
        hintEra: "Classic",
      },
    },
  }),
  buildSyntheticPrompt({
    index: 3,
    category: "country",
    promptText:
      "Name a synthetic test national team for PB02 match flow verification",
    tiers: {
      tap_in: {
        canonicalName: "Brazil",
        aliases: ["BRA", "Selecao"],
        hintCountry: "CONMEBOL",
        hintEra: "All-Time",
      },
      inside_box: {
        canonicalName: "France",
        aliases: ["FRA", "Les Bleus"],
        hintCountry: "UEFA",
        hintEra: "All-Time",
      },
      outside_box: {
        canonicalName: "Argentina",
        aliases: ["ARG", "Albiceleste"],
        hintCountry: "CONMEBOL",
        hintEra: "All-Time",
      },
      screamer: {
        canonicalName: "Croatia",
        aliases: ["CRO", "Hrvatska"],
        hintCountry: "UEFA",
        hintEra: "Modern",
      },
      half_field: {
        canonicalName: "Côte d'Ivoire",
        aliases: ["Ivory Coast", "CIV"],
        hintCountry: "CAF",
        hintEra: "Modern",
      },
    },
  }),
  buildSyntheticPrompt({
    index: 4,
    category: "manager",
    promptText:
      "Name a synthetic test football manager for PB02 match flow verification",
    tiers: {
      tap_in: {
        canonicalName: "Pep Guardiola",
        aliases: ["Guardiola", "Pep"],
        hintCountry: "Spain",
        hintEra: "2010s-2020s",
      },
      inside_box: {
        canonicalName: "Jürgen Klopp",
        aliases: ["Jurgen Klopp", "Klopp"],
        hintCountry: "Germany",
        hintEra: "2010s-2020s",
      },
      outside_box: {
        canonicalName: "José Mourinho",
        aliases: ["Jose Mourinho", "Mourinho", "Mou"],
        hintCountry: "Portugal",
        hintEra: "2000s-2020s",
      },
      screamer: {
        canonicalName: "Arsène Wenger",
        aliases: ["Arsene Wenger", "Wenger"],
        hintCountry: "France",
        hintEra: "1990s-2010s",
      },
      half_field: {
        canonicalName: "Carlo Ancelotti",
        aliases: ["Ancelotti", "Don Carlo"],
        hintCountry: "Italy",
        hintEra: "2000s-2020s",
      },
    },
  }),
  buildSyntheticPrompt({
    index: 5,
    category: "stadium",
    promptText:
      "Name a synthetic test football stadium for PB02 match flow verification",
    tiers: {
      tap_in: {
        canonicalName: "Wembley Stadium",
        aliases: ["Wembley"],
        hintCountry: "England",
        hintEra: "Iconic",
      },
      inside_box: {
        canonicalName: "Camp Nou",
        aliases: ["Nou Camp"],
        hintCountry: "Spain",
        hintEra: "Iconic",
      },
      outside_box: {
        canonicalName: "Old Trafford",
        aliases: ["Theatre of Dreams"],
        hintCountry: "England",
        hintEra: "Iconic",
      },
      screamer: {
        canonicalName: "San Siro",
        aliases: ["Giuseppe Meazza"],
        hintCountry: "Italy",
        hintEra: "Iconic",
      },
      half_field: {
        canonicalName: "Estádio do Maracanã",
        aliases: ["Maracana", "Maracanã"],
        hintCountry: "Brazil",
        hintEra: "Iconic",
      },
    },
  }),
  buildSyntheticPrompt({
    index: 6,
    category: "tournament",
    promptText:
      "Name a synthetic test football competition for PB02 match flow verification",
    tiers: {
      tap_in: {
        canonicalName: "UEFA Champions League",
        aliases: ["UCL", "Champions League"],
        hintCountry: "Europe",
        hintEra: "Annual",
      },
      inside_box: {
        canonicalName: "FIFA World Cup",
        aliases: ["World Cup", "WC"],
        hintCountry: "Global",
        hintEra: "Quadrennial",
      },
      outside_box: {
        canonicalName: "Premier League",
        aliases: ["EPL", "PL"],
        hintCountry: "England",
        hintEra: "Annual",
      },
      screamer: {
        canonicalName: "UEFA Europa League",
        aliases: ["UEL", "Europa League"],
        hintCountry: "Europe",
        hintEra: "Annual",
      },
      half_field: {
        canonicalName: "Copa Libertadores",
        aliases: ["Libertadores"],
        hintCountry: "South America",
        hintEra: "Annual",
      },
    },
  }),
  buildSyntheticPrompt({
    index: 7,
    category: "trophy",
    promptText:
      "Name a synthetic test football trophy or award for PB02 match flow verification",
    tiers: {
      tap_in: {
        canonicalName: "Ballon d'Or",
        aliases: ["Ballon dOr", "Golden Ball"],
        hintCountry: "Global",
        hintEra: "Annual",
      },
      inside_box: {
        canonicalName: "FIFA World Cup Trophy",
        aliases: ["World Cup Trophy", "Jules Rimet"],
        hintCountry: "Global",
        hintEra: "Quadrennial",
      },
      outside_box: {
        canonicalName: "European Golden Shoe",
        aliases: ["Golden Boot", "Golden Shoe"],
        hintCountry: "Europe",
        hintEra: "Annual",
      },
      screamer: {
        canonicalName: "FIFA Puskás Award",
        aliases: ["Puskas Award", "Puskas"],
        hintCountry: "Global",
        hintEra: "Annual",
      },
      half_field: {
        canonicalName: "Yashin Trophy",
        aliases: ["Lev Yashin Trophy"],
        hintCountry: "Global",
        hintEra: "Annual",
      },
    },
  }),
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

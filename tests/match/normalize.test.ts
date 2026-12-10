import { describe, expect, it } from "vitest";
import {
  SYNTHETIC_ENTITY_CATALOG,
  SYNTHETIC_ENTITY_CATALOG_META,
  getSyntheticEntitiesByCategory,
} from "@/engine/match/entityCatalog";
import {
  normalizeFootballText,
  rankAutocompleteSuggestions,
  type AutocompleteEntity,
} from "@/engine/match/normalize";
import { SYNTHETIC_FIXTURE_PROMPTS } from "@/repositories/local/syntheticFixtures";

const TEST_CATALOG: readonly AutocompleteEntity[] = [
  {
    id: "club-man-utd",
    canonicalName: "Manchester United",
    aliases: ["MU", "Man Utd", "Man United", "MUFC"],
    subtitle: "England · Premier League",
    category: "club",
  },
  {
    id: "club-man-city",
    canonicalName: "Manchester City",
    aliases: ["Man City", "MCFC"],
    subtitle: "England · Premier League",
    category: "club",
  },
  {
    id: "club-barca",
    canonicalName: "FC Barcelona",
    aliases: ["Barca", "Barça", "FCB"],
    subtitle: "Spain · La Liga",
    category: "club",
  },
  {
    id: "club-psg",
    canonicalName: "Paris Saint-Germain",
    aliases: ["PSG", "Paris SG"],
    subtitle: "France · Ligue 1",
    category: "club",
  },
  {
    id: "club-st-etienne",
    canonicalName: "AS Saint-Étienne",
    aliases: ["St. Etienne", "Saint Etienne", "ASSE"],
    subtitle: "France · Ligue 1",
    category: "club",
  },
  {
    id: "player-cr7",
    canonicalName: "Cristiano Ronaldo",
    aliases: ["CR7", "Ronaldo"],
    subtitle: "Portugal · Forward",
    category: "player",
  },
  {
    id: "player-mbappe",
    canonicalName: "Kylian Mbappé",
    aliases: ["Mbappe", "Donatello"],
    subtitle: "France · Forward",
    category: "player",
  },
  {
    id: "player-ozil",
    canonicalName: "Mesut Özil",
    aliases: ["Ozil"],
    subtitle: "Germany · Midfielder",
    category: "player",
  },
  {
    id: "player-odegaard",
    canonicalName: "Martin Ødegaard",
    aliases: ["Odegaard"],
    subtitle: "Norway · Midfielder",
    category: "player",
  },
  {
    id: "player-kante",
    canonicalName: "N'Golo Kanté",
    aliases: ["Kante", "NGolo Kante"],
    subtitle: "France · Midfielder",
    category: "player",
  },
  {
    id: "player-blaszczykowski",
    canonicalName: "Jakub Błaszczykowski",
    aliases: ["Kuba", "Blaszczykowski"],
    subtitle: "Poland · Midfielder",
    category: "player",
  },
  {
    id: "player-gross",
    canonicalName: "Pascal Groß",
    aliases: ["Gross"],
    subtitle: "Germany · Midfielder",
    category: "player",
  },
];

describe("normalizeFootballText", () => {
  it("strips Unicode diacritics and lowercases football names", () => {
    expect(normalizeFootballText("Kylian Mbappé")).toBe("kylian mbappe");
    expect(normalizeFootballText("Mesut Özil")).toBe("mesut ozil");
    expect(normalizeFootballText("Thomas Müller")).toBe("thomas muller");
    expect(normalizeFootballText("  FC   Barça  ")).toBe("fc barca");
  });

  it("handles football-specific Latin transliterations", () => {
    expect(normalizeFootballText("Martin Ødegaard")).toBe("martin odegaard");
    expect(normalizeFootballText("Øresund")).toBe("oresund");
    expect(normalizeFootballText("Łukasz Piszczek")).toBe("lukasz piszczek");
    expect(normalizeFootballText("Jakub Błaszczykowski")).toBe(
      "jakub blaszczykowski"
    );
    expect(normalizeFootballText("Pascal Groß")).toBe("pascal gross");
    expect(normalizeFootballText("Ærø Bærum")).toBe("aero baerum");
    expect(normalizeFootballText("Đorđe Đuričić")).toBe("dorde duricic");
    expect(normalizeFootballText("İlkay Gündoğan")).toBe("ilkay gundogan");
    expect(normalizeFootballText("Işıklı")).toBe("isikli");
  });

  it("strips apostrophes without splitting and normalizes periods and hyphens", () => {
    expect(normalizeFootballText("N'Golo Kanté")).toBe("ngolo kante");
    expect(normalizeFootballText("N’Golo Kanté")).toBe("ngolo kante");
    expect(normalizeFootballText("Samuel Eto'o")).toBe("samuel etoo");
    expect(normalizeFootballText("St. Etienne")).toBe("st etienne");
    expect(normalizeFootballText("AS Saint-Étienne")).toBe("as saint etienne");
    expect(normalizeFootballText("Trent Alexander-Arnold")).toBe(
      "trent alexander arnold"
    );
  });

  it("returns empty string for empty or punctuation-only input", () => {
    expect(normalizeFootballText("")).toBe("");
    expect(normalizeFootballText("   ...---''   ")).toBe("");
  });
});

describe("rankAutocompleteSuggestions", () => {
  it("matches diacritic-heavy canonical names from plain ASCII queries with valid highlight ranges", () => {
    const mbappe = rankAutocompleteSuggestions("mbappe", TEST_CATALOG);
    expect(mbappe[0]?.entity.id).toBe("player-mbappe");

    const ozil = rankAutocompleteSuggestions("Mesut Ozil", TEST_CATALOG);
    expect(ozil[0]?.entity.id).toBe("player-ozil");
    expect(ozil[0]?.matchKind).toBe("exact_canonical");
    expect(ozil[0]?.highlightRanges).toEqual([{ start: 0, end: 10 }]);

    const odegaard = rankAutocompleteSuggestions("Martin Ode", TEST_CATALOG);
    expect(odegaard[0]?.entity.id).toBe("player-odegaard");
    expect(odegaard[0]?.matchKind).toBe("prefix_canonical");
    const range = odegaard[0]!.highlightRanges[0]!;
    expect(odegaard[0]!.entity.canonicalName.slice(range.start, range.end)).toBe(
      "Martin Øde"
    );

    const kante = rankAutocompleteSuggestions("ngolo", TEST_CATALOG);
    expect(kante[0]?.entity.id).toBe("player-kante");
    const kanteRange = kante[0]!.highlightRanges[0]!;
    expect(
      kante[0]!.entity.canonicalName.slice(kanteRange.start, kanteRange.end)
    ).toBe("N'Golo");
  });

  it("matches popular aliases (MU, Man Utd, Barca, PSG, CR7) and reports matchedAlias", () => {
    const mu = rankAutocompleteSuggestions("MU", TEST_CATALOG);
    expect(mu[0]?.entity.id).toBe("club-man-utd");
    expect(mu[0]?.matchKind).toBe("exact_alias");
    expect(mu[0]?.matchedAlias).toBe("MU");

    const manUtd = rankAutocompleteSuggestions("Man Utd", TEST_CATALOG);
    expect(manUtd[0]?.entity.id).toBe("club-man-utd");
    expect(manUtd[0]?.matchedAlias).toBe("Man Utd");

    const barca = rankAutocompleteSuggestions("Barca", TEST_CATALOG);
    expect(barca[0]?.entity.id).toBe("club-barca");
    expect(barca[0]?.matchedAlias).toBe("Barca");

    const psg = rankAutocompleteSuggestions("PSG", TEST_CATALOG);
    expect(psg[0]?.entity.id).toBe("club-psg");
    expect(psg[0]?.matchedAlias).toBe("PSG");

    const cr7 = rankAutocompleteSuggestions("CR7", TEST_CATALOG);
    expect(cr7[0]?.entity.id).toBe("player-cr7");
    expect(cr7[0]?.matchedAlias).toBe("CR7");
  });

  it("enforces strict ranking priority: exact canonical > exact alias > canonical prefix > alias prefix > word prefix > substring > fuzzy", () => {
    const syntheticRankCatalog: readonly AutocompleteEntity[] = [
      {
        id: "exact-canonical",
        canonicalName: "Ronaldo",
        aliases: [],
        category: "player",
      },
      {
        id: "exact-alias",
        canonicalName: "Cristiano Aveiro",
        aliases: ["Ronaldo"],
        category: "player",
      },
      {
        id: "prefix-canonical",
        canonicalName: "Ronaldo Nazario",
        aliases: [],
        category: "player",
      },
      {
        id: "prefix-alias",
        canonicalName: "El Fenomeno",
        aliases: ["Ronaldo9"],
        category: "player",
      },
      {
        id: "word-prefix-canonical",
        canonicalName: "Luiz Ronaldo",
        aliases: [],
        category: "player",
      },
      {
        id: "substring-canonical",
        canonicalName: "Superonaldo",
        aliases: [],
        category: "player",
      },
      {
        id: "fuzzy-canonical",
        canonicalName: "Ronldo",
        aliases: [],
        category: "player",
      },
    ];

    const results = rankAutocompleteSuggestions("ronaldo", syntheticRankCatalog, {
      limit: 10,
    });
    expect(results.map((item) => item.entity.id)).toEqual([
      "exact-canonical",
      "exact-alias",
      "prefix-canonical",
      "prefix-alias",
      "word-prefix-canonical",
      "substring-canonical",
      "fuzzy-canonical",
    ]);
  });

  it("supports bounded typo tolerance for queries >= 3 chars without noisy matches on short inputs", () => {
    const typoMbappe = rankAutocompleteSuggestions("mbape", TEST_CATALOG);
    expect(typoMbappe[0]?.entity.id).toBe("player-mbappe");
    expect(typoMbappe[0]?.matchKind).toBe("fuzzy_canonical");

    const typoOdegaard = rankAutocompleteSuggestions("odegard", TEST_CATALOG);
    expect(typoOdegaard[0]?.entity.id).toBe("player-odegaard");

    // 2-char non-matching query must NOT trigger noisy fuzzy matches
    const shortNoise = rankAutocompleteSuggestions("xz", TEST_CATALOG);
    expect(shortNoise).toEqual([]);

    // 1-char query should only match prefix / word prefix, not noisy fuzzy/substring
    const singleChar = rankAutocompleteSuggestions("z", TEST_CATALOG);
    expect(singleChar).toEqual([]);
  });

  it("filters by category and respects limit deterministically", () => {
    const clubsOnly = rankAutocompleteSuggestions("man", TEST_CATALOG, {
      category: "club",
      limit: 1,
    });
    expect(clubsOnly).toHaveLength(1);
    expect(clubsOnly[0]?.entity.category).toBe("club");

    const playersOnly = rankAutocompleteSuggestions("man", TEST_CATALOG, {
      category: "player",
    });
    expect(playersOnly).toEqual([]);
  });
});

describe("SYNTHETIC_ENTITY_CATALOG", () => {
  it("explicitly marks all entities as SYNTHETIC_FIXTURE and leaks no answer keys or rarity tiers", () => {
    expect(SYNTHETIC_ENTITY_CATALOG_META.isSyntheticFixture).toBe(true);
    expect(SYNTHETIC_ENTITY_CATALOG_META.marker).toBe("SYNTHETIC_FIXTURE");
    expect(SYNTHETIC_ENTITY_CATALOG.length).toBeGreaterThan(50);

    for (const entity of SYNTHETIC_ENTITY_CATALOG) {
      expect(entity.isSyntheticFixture).toBe(true);
      expect("rarityTier" in entity).toBe(false);
      expect("basePoints" in entity).toBe(false);
      expect("isCorrect" in entity).toBe(false);
    }
  });

  it("covers all 7 local synthetic fixture prompts with decoys per category", () => {
    for (const prompt of SYNTHETIC_FIXTURE_PROMPTS) {
      const categoryEntities = getSyntheticEntitiesByCategory(prompt.category);
      const catalogNames = new Set(
        categoryEntities.map((entity) =>
          normalizeFootballText(entity.canonicalName)
        )
      );

      // Every answer in the synthetic prompt must exist in the client-safe catalog
      for (const answer of prompt.answers) {
        expect(catalogNames.has(normalizeFootballText(answer.canonicalName))).toBe(
          true
        );
      }

      // Catalog must include decoy entities beyond the prompt's valid answers
      expect(categoryEntities.length).toBeGreaterThan(prompt.answers.length);
    }
  });
});

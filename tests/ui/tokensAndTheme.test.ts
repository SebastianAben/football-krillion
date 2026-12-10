import { describe, expect, it } from "vitest";
import { GOAL_TIERS } from "@/contracts/game";
import { SKIN_RARITIES } from "@/contracts/skins";
import {
  createLocalUserPreferencesRepository,
  type KeyValueStore,
} from "@/repositories/local";
import {
  THEME_COOKIE_NAME,
  getDefaultThemeForDate,
  readCookieValue,
  resolveEffectiveReducedMotion,
  resolveInitialTheme,
  setClientTheme,
} from "@/ui/theme";
import {
  COUNTDOWN_TOKENS,
  GOAL_OUTCOME_TOKENS,
  GOAL_TIER_COLOR,
  GOAL_TIER_TOKENS,
  RARITY_COLOR,
  SKIN_RARITY_TOKENS,
  countdownState,
} from "@/ui/tokens";

describe("design tokens (goal tiers, skin rarities & countdown states)", () => {
  it("maps all 5 goal tiers with heat CSS variables, pip counts 1..5, and exact English banners", () => {
    expect(GOAL_TIERS).toEqual([
      "tap_in",
      "inside_box",
      "outside_box",
      "screamer",
      "half_field",
    ]);

    expect(GOAL_TIER_TOKENS.tap_in).toMatchObject({
      colorVar: "var(--fk-tier-tap-in)",
      label: "TAP IN!",
      points: 10,
      pips: 1,
    });
    expect(GOAL_TIER_TOKENS.inside_box).toMatchObject({
      colorVar: "var(--fk-tier-inside-box)",
      label: "INSIDE THE BOX!",
      points: 25,
      pips: 2,
    });
    expect(GOAL_TIER_TOKENS.outside_box).toMatchObject({
      colorVar: "var(--fk-tier-outside-box)",
      label: "OUTSIDE THE BOX!",
      points: 50,
      pips: 3,
    });
    expect(GOAL_TIER_TOKENS.screamer).toMatchObject({
      colorVar: "var(--fk-tier-screamer)",
      label: "SCREAMER!",
      points: 75,
      pips: 4,
    });
    expect(GOAL_TIER_TOKENS.half_field).toMatchObject({
      colorVar: "var(--fk-tier-half-field)",
      label: "HALF FIELD SHOT!",
      points: 100,
      pips: 5,
    });

    for (const tier of GOAL_TIERS) {
      expect(GOAL_TIER_COLOR[tier]).toBe(GOAL_TIER_TOKENS[tier].colorVar);
    }

    expect(GOAL_OUTCOME_TOKENS.miss.pips).toBe(0);
    expect(GOAL_OUTCOME_TOKENS.miss.points).toBe(0);
    expect(GOAL_OUTCOME_TOKENS.miss.colorVar).toBe("var(--fk-text-muted)");
  });

  it("maps all 5 skin rarities with CSS variables, distinct glyphs, and labels", () => {
    expect(SKIN_RARITIES).toEqual(["C", "R", "SR", "SSR", "UR"]);

    expect(SKIN_RARITY_TOKENS.C).toMatchObject({
      colorVar: "var(--fk-rarity-c)",
      glyph: "■",
      label: "Common (C)",
    });
    expect(SKIN_RARITY_TOKENS.R).toMatchObject({
      colorVar: "var(--fk-rarity-r)",
      glyph: "◆",
      label: "Rare (R)",
    });
    expect(SKIN_RARITY_TOKENS.SR).toMatchObject({
      colorVar: "var(--fk-rarity-sr)",
      glyph: "▲",
      label: "Epic (SR)",
    });
    expect(SKIN_RARITY_TOKENS.SSR).toMatchObject({
      colorVar: "var(--fk-rarity-ssr)",
      glyph: "★",
      label: "Legendary (SSR)",
    });
    expect(SKIN_RARITY_TOKENS.UR).toMatchObject({
      colorVar: "var(--fk-rarity-ur)",
      glyph: "✦",
      label: "Mythic (UR)",
      hasGradientFrame: true,
    });

    for (const rarity of SKIN_RARITIES) {
      expect(RARITY_COLOR[rarity]).toBe(SKIN_RARITY_TOKENS[rarity].colorVar);
    }
  });

  it("resolves countdown states cleanly across safe / warning / critical thresholds", () => {
    expect(countdownState(25_000)).toBe("safe");
    expect(countdownState(10_001)).toBe("safe");
    expect(countdownState(10_000)).toBe("warning");
    expect(countdownState(5_001)).toBe("warning");
    expect(countdownState(5_000)).toBe("critical");
    expect(countdownState(0)).toBe("critical");

    expect(COUNTDOWN_TOKENS.safe.colorVar).toBe("var(--fk-clock-safe)");
    expect(COUNTDOWN_TOKENS.warning.hasNotches).toBe(true);
    expect(COUNTDOWN_TOKENS.critical.hasHazardStripes).toBe(true);
  });
});

describe("theme resolution & persistence", () => {
  it("defaults to christmas during December and matchday outside December", () => {
    const december = new Date("2026-12-10T07:00:00.000Z");
    const july = new Date("2026-07-15T12:00:00.000Z");

    expect(getDefaultThemeForDate(december)).toBe("christmas");
    expect(getDefaultThemeForDate(july)).toBe("matchday");

    expect(resolveInitialTheme(undefined, december)).toBe("christmas");
    expect(resolveInitialTheme(null, july)).toBe("matchday");
    expect(resolveInitialTheme("invalid-theme", december)).toBe("christmas");
  });

  it("honors explicit fk_theme cookie overrides in any month", () => {
    const december = new Date("2026-12-20T00:00:00.000Z");
    const july = new Date("2026-07-15T12:00:00.000Z");

    expect(resolveInitialTheme("matchday", december)).toBe("matchday");
    expect(resolveInitialTheme("christmas", july)).toBe("christmas");
  });

  it("writes fk_theme cookie, updates data-theme attribute, and mirrors to UserPreferencesRepository", async () => {
    const map = new Map<string, string>();
    const memoryStore: KeyValueStore = {
      getItem: (key) => map.get(key) ?? null,
      setItem: (key, value) => {
        map.set(key, value);
      },
      removeItem: (key) => {
        map.delete(key);
      },
    };
    const repo = createLocalUserPreferencesRepository(memoryStore);

    await setClientTheme("christmas", repo);
    expect(document.documentElement.dataset.theme).toBe("christmas");
    expect(readCookieValue(document.cookie, THEME_COOKIE_NAME)).toBe(
      "christmas"
    );
    expect((await repo.getPreferences()).theme).toBe("christmas");

    await setClientTheme("matchday", repo);
    expect(document.documentElement.dataset.theme).toBe("matchday");
    expect(readCookieValue(document.cookie, THEME_COOKIE_NAME)).toBe(
      "matchday"
    );
    expect((await repo.getPreferences()).theme).toBe("matchday");
  });

  it("resolves effective reduced motion from system/reduce/full preference", () => {
    expect(resolveEffectiveReducedMotion("system", true)).toBe(true);
    expect(resolveEffectiveReducedMotion("system", false)).toBe(false);
    expect(resolveEffectiveReducedMotion("reduce", false)).toBe(true);
    expect(resolveEffectiveReducedMotion("full", true)).toBe(false);
  });
});

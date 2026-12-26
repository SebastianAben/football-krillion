import { describe, expect, it } from "vitest";
import { buildMatchHint, type HintAnswer } from "@/engine/match/matchHint";
import { normalizeFootballText } from "@/engine/match/normalize";
import { loadCuratedDataset } from "@/server/trivia";

const answer = (canonicalName: string, rarityTier: HintAnswer["rarityTier"], pickCount: number, hintCountry?: string): HintAnswer =>
  ({ canonicalName, rarityTier, pickCount, hintCountry });
const ask = (answerEntityType: string, promptText: string, answers: readonly HintAnswer[]) =>
  buildMatchHint({ promptText, answerEntityType, answers });

describe("buildMatchHint", () => {
  it("points to the most picked Inside the Box answer, never to the easiest or a rarer one", () => {
    expect(ask("manager", "Name a manager who won the title", [
      answer("Alex Ferguson", "tap_in", 900, "Scotland"),
      answer("Antonio Conte", "inside_box", 10, "Italy"),
      answer("Jürgen Klopp", "inside_box", 40, "Germany"),
      answer("Kenny Dalglish", "half_field", 999, "Scotland"),
    ])).toBe("Initials J.K. · Germany");
  });

  it("says the first letter of a one word name and leaves out a country that does not narrow the answers", () => {
    expect(ask("club", "Name a club that has won the English top-flight title", [
      answer("Liverpool", "tap_in", 9, "England"), answer("Arsenal", "inside_box", 5, "England"),
    ])).toBe("Starts with A");
  });

  it("leaves out a country the question already says", () => {
    expect(ask("club", "Name a club from Spain or Italy", [
      answer("Juventus", "tap_in", 9, "Italy"), answer("Real Betis", "inside_box", 5, "Spain"),
    ])).toBe("Initials R.B.");
  });

  it("never gives the initial of a country, only its letters", () => {
    expect(ask("country", "Name a nation that has won the World Cup", [
      answer("Brazil", "tap_in", 9, "South America"), answer("Germany", "inside_box", 5, "Europe"),
    ])).toBe("7 letters · Europe");
    expect(ask("country", "Name a nation", [
      answer("Brazil", "tap_in", 9, "South America"), answer("South Korea", "inside_box", 5, "South Korea"),
    ])).toBe("10 letters");
  });

  it("reads names with accents, small words, hyphens, brackets and signs", () => {
    const hint = (name: string) => ask("player", "Name one", [answer(name, "inside_box", 1)]);
    expect(hint("Ángel Di María")).toBe("Initials A.D.M.");
    expect(hint("Paris Saint-Germain")).toBe("Initials P.S.G.");
    expect(hint("Spartak Stadium (Moscow)")).toBe("Initials S.S.");
    expect(hint("Brighton & Hove Albion")).toBe("Initials B.H.A.");
    expect(hint("N'Golo Kanté")).toBe("Initials N.K.");
  });

  it("skips an answer whose initials are an accepted answer, unless every answer is like that", () => {
    const psg = { ...answer("Paris Saint-Germain", "inside_box", 9), aliases: ["PSG"] };
    expect(ask("club", "Name a club", [psg, answer("Real Betis", "inside_box", 1)])).toBe("Initials R.B.");
    expect(ask("club", "Name a club", [psg])).toBe("Initials P.S.G.");
  });

  it("gives the continent of a country when the answers come from several, also where the question's data leaves it out", () => {
    const hint = (id: string) => buildMatchHint(loadCuratedDataset().prompts.find((p) => p.id === id)!);
    expect(hint("prompt-2014-world-cup-quarter-finals")).toBe("9 letters · South America");
    expect(hint("prompt-euro-2024-round-of-16")).toBe("7 letters");
  });

  it("falls back to the easiest answer, and to nothing without answers", () => {
    expect(ask("player", "Name one", [answer("Lionel Messi", "tap_in", 1), answer("Rare Man", "screamer", 5)])).toBe("Initials L.M.");
    expect(ask("player", "Name one", [])).toBeNull();
  });

  it("gives every Casual question a hint, never names an answer, and never the initial of a country", () => {
    const prompts = loadCuratedDataset().prompts.filter((p) => p.modePools.includes("casual"));
    expect(prompts.length).toBeGreaterThan(100);
    for (const p of prompts) {
      const hint = buildMatchHint(p)!;
      expect(hint, p.id).toMatch(/^(Initials (\p{Lu}\.)+|Starts with \p{Lu}|\d+ letters)( · .+)?$/u);
      if (p.answerEntityType === "country") expect(hint, p.id).toMatch(/^\d+ letters/);
      const words = ` ${normalizeFootballText(hint)} `;
      for (const a of p.answers) expect(words.includes(` ${normalizeFootballText(a.canonicalName)} `), `${p.id}: ${hint}`).toBe(false);
    }
  });
});

import type { GoalTier } from "@/contracts/game";
import { normalizeFootballText } from "./normalize";

export interface HintAnswer {
  readonly canonicalName: string;
  readonly aliases?: readonly string[];
  readonly rarityTier: GoalTier;
  readonly pickCount: number;
  readonly hintCountry?: string;
}

export interface HintPrompt {
  readonly promptText: string;
  readonly answerEntityType?: string;
  readonly answers: readonly HintAnswer[];
}

/** An answer worth 25 points: better than the first idea, but it gives no rare answer away. */
const HINT_TIERS: readonly GoalTier[] = ["inside_box", "tap_in"];

/** "Spartak Stadium (Moscow)" is asked for without its bracket. "N'Golo" is one word, "Saint-Germain" two. */
const wordsOf = (name: string) =>
  name.replace(/\(.*?\)/g, " ").split(/[\s-]+/).filter((word) => /^\p{L}/u.test(word));
const initialsOf = (name: string) => wordsOf(name).map((word) => word[0]!.normalize("NFD")[0]!.toUpperCase());
const initialsAreAnswer = ({ canonicalName, aliases }: HintAnswer) => {
  const initials = normalizeFootballText(initialsOf(canonicalName).join(""));
  return initials !== "" && (aliases ?? []).some((alias) => normalizeFootballText(alias) === initials);
};

/**
 * The text of the Legendary hint (docs/pb09-casual-bonus-spec.md, D2): the initials of an answer, or
 * for a country only its number of letters, then the answer's country when that narrows the answers.
 */
export function buildMatchHint({ promptText, answerEntityType, answers }: HintPrompt): string | null {
  const tier = HINT_TIERS.find((t) => answers.some((a) => a.rarityTier === t));
  const target = answers
    .filter((a) => tier === undefined || a.rarityTier === tier)
    // "P.S.G." would be the answer itself.
    .filter((a, _, all) => !initialsAreAnswer(a) || all.every(initialsAreAnswer))
    .reduce<HintAnswer | null>((best, a) => (best && best.pickCount >= a.pickCount ? best : a), null);
  if (!target) return null;

  const words = wordsOf(target.canonicalName);
  if (words.length === 0) return null;
  const initials = initialsOf(target.canonicalName);
  const name = answerEntityType === "country"
    ? `${words.join("").match(/\p{L}/gu)!.length} letters`
    : initials.length === 1 ? `Starts with ${initials[0]}` : `Initials ${initials.join(".")}.`;

  const country = target.hintCountry?.trim();
  const says = (text: string, part: string) => ` ${normalizeFootballText(text)} `.includes(` ${normalizeFootballText(part)} `);
  const narrows = country
    && answers.some((a) => a.hintCountry?.trim() !== country && (a.hintCountry || answerEntityType !== "country"))
    && !says(promptText, country)
    && !answers.some((a) => says(country, a.canonicalName));
  return narrows ? `${name} · ${country}` : name;
}

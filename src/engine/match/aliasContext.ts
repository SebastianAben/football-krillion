import type { PromptCategory, TriviaPromptContext } from "@/contracts/trivia";

// Normalized catalog labels only. Rules apply to every candidate of the given
// type, including distractors. Never derive these lists from a prompt's answers.
const mensNicknames: Partial<Record<PromptCategory, ReadonlySet<string>>> = {
  country: new Set([
    "all whites", "atlas lions", "azzurri", "bafana bafana", "black stars",
    "chipolopolo", "indomitable lions", "les bleus", "lions of teranga",
    "red devils belgium", "samurai blue", "socceroos", "super eagles",
    "three lions", "usmnt", "vatreni",
  ]),
  club: new Set(["giallorossi", "rossoneri", "nerazzurri", "bianconeri", "los blancos"]),
};

type Years = { from?: number; through?: number };

// Windows overlap inclusively. A multi-edition question can span a rename.
// For a change after a tournament, use the first eligible tournament year
// (e.g. the Gazprom deal came after the 2018 World Cup).
const eras: Partial<Record<PromptCategory, Readonly<Record<string, Years>>>> = {
  country: {
    "west germany": { from: 1949, through: 1990 },
    "united arab republic": { from: 1958, through: 1971 },
    uar: { from: 1958, through: 1971 },
    zaire: { from: 1971, through: 1997 },
    czechoslovakia: { through: 1993 },
    "czech republic": { from: 1993 },
    czechia: { from: 1993 },
  },
  club: {
    "atletico paranaense": { through: 2018 },
    "parma calcio": { from: 2015 },
  },
  stadium: {
    "camping world stadium": { from: 2016 },
    "stade bollaert delelis": { from: 2012 },
    "stade chaban delmas": { from: 2001 },
    "nissan stadium": { from: 2005 },
    "daegu stadium": { from: 2008 },
    neckarstadion: { through: 1993 },
    "mercedes benz arena stuttgart": { from: 2008 },
    "red bull arena leipzig": { from: 2010 },
    "max morlock stadion": { from: 2017 },
    "groupama stadium": { from: 2017 },
    "gazprom arena": { from: 2019 },
    "amsterdam arena": { through: 2018 },
    "fifa world cup stadium munich": { from: 2006, through: 2006 },
    "fifa world cup stadium dortmund": { from: 2006, through: 2006 },
  },
};

export function isLabelInContext(
  category: PromptCategory,
  normalizedLabel: string,
  context: TriviaPromptContext
): boolean {
  if (context.gender === "women" && mensNicknames[category]?.has(normalizedLabel)) {
    return false;
  }
  const years = eras[category]?.[normalizedLabel];
  return !years || (
    (years.from === undefined || context.eraTo >= years.from) &&
    (years.through === undefined || context.eraFrom <= years.through)
  );
}

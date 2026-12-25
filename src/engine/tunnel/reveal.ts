/** When each thing happens after a pull, in milliseconds. Pure: the player draws it, the tests read it. */
import { SKIN_RARITIES, type SkinRarity } from "@/contracts/skins";
import type { FigurePx } from "./cast";

export type RevealPace = "full" | "quick";

export interface RevealTimeline {
  /** The board shows the shirt number. */
  readonly numberAt: number;
  /** The real rarity, at once. The lights never pass through another rarity on the way. */
  readonly rarityAt: number;
  /** The player is on the grass: name, celebration. */
  readonly outAt: number;
  /** The result card. */
  readonly cardAt: number;
}

/** Epic and better: a longer entrance, confetti and coloured light. */
export const isBigRarity = (rarity: SkinRarity) => SKIN_RARITIES.indexOf(rarity) >= SKIN_RARITIES.indexOf("SR");

export function revealTimeline(rarity: SkinRarity, pace: RevealPace): RevealTimeline {
  if (pace === "quick") return { numberAt: 0, rarityAt: 200, outAt: 450, cardAt: 700 };
  const outAt = isBigRarity(rarity) ? 1500 : 1050;
  return { numberAt: 400, rarityAt: 850, outAt, cardAt: outAt + 250 };
}

export interface RevealMoment {
  readonly board: "waiting" | "number" | "rarity" | "name";
  /** Share of the ceiling lamps that are on. */
  readonly lit: number;
  readonly showsRarity: boolean;
  readonly power: number;
  /** The dark player: his size, and how many rows above the finish he runs. Null before and after. */
  readonly runner: { readonly px: FigurePx; readonly above: number } | null;
  /** Since he stepped out. */
  readonly celebrationMs: number | null;
}

const between = (t: number, from: number, to: number) => Math.max(0, Math.min(1, (t - from) / (to - from)));

export function sampleRevealAt(t: number, timeline: RevealTimeline): RevealMoment {
  const { numberAt, rarityAt, outAt } = timeline;
  const out = t >= outAt;
  const showsRarity = t >= rarityAt;
  // The far size, the middle one, then full size from the moment the rarity is known.
  const farUntil = rarityAt / 2;
  const startsAt = Math.min(100, farUntil / 2);
  const runner = out || t < startsAt
    ? null
    : t < farUntil
      ? { px: 56 as const, above: Math.round(52 - 12 * between(t, startsAt, farUntil)) }
      : !showsRarity
        ? { px: 78 as const, above: Math.round(38 - 16 * between(t, farUntil, rarityAt)) }
        : { px: 116 as const, above: Math.round(20 * (1 - between(t, rarityAt, outAt))) };
  return {
    board: out ? "name" : showsRarity ? "rarity" : t >= numberAt ? "number" : "waiting",
    lit: between(t, 0, farUntil),
    showsRarity,
    power: out ? 1 + 0.35 * (1 - between(t, outAt, outAt + 250)) : 0.7 + 0.3 * between(t, rarityAt, outAt),
    runner,
    celebrationMs: out ? t - outAt : null,
  };
}

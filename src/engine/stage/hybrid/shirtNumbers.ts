/**
 * PB06 shirt-number allocator (PRD §5.1a, pure). Every NPC number on the stage comes from here:
 * - mates draw from 2-99, never the equipped skin's number and never a goalkeeper's;
 * - rivals are unique within their own team (they may share a number with the striker's team);
 * - the same clip and skin number always give the same numbers. The cosmetic seed of a match is
 *   deliberately not an input, so replays, screenshots and tests agree.
 *
 * Numbers look like football: attackers mostly get attackers' numbers and defenders defenders',
 * with a few squad numbers (12-30) mixed in. Higher numbers only appear once those run out.
 */
import type { GoalAnimationId } from "@/contracts/game";
import type { HybridSquadTeam } from "./types";

export const MIN_NPC_SHIRT_NUMBER = 2;
export const MAX_SHIRT_NUMBER = 99;
/** Worn by both goalkeepers, so no outfield player gets it. */
export const KEEPER_SHIRT_NUMBER = 1;

/** Mates attack the goal and rivals defend it in every clip. */
const CLASSIC_NUMBERS: Readonly<Record<HybridSquadTeam, readonly number[]>> = {
  mate: [7, 8, 9, 10, 11],
  rival: [2, 3, 4, 5, 6, 8],
};
const LAST_SQUAD_NUMBER = 30;
/** Share of players who wear a squad number (12-30) although a classic one is still free. */
const SQUAD_NUMBER_SHARE = 0.3;

export interface ShirtNumberAllocationInput {
  readonly clip: GoalAnimationId;
  /** `rig.jerseyNumber` of the equipped skin; null = the striker wears no number. */
  readonly strikerNumber: number | null;
  /** Null = no keeper number to avoid beyond the usual #1. */
  readonly keeperNumber: number | null;
  /** Actor ids in a fixed order (spec order). */
  readonly mates: readonly string[];
  readonly rivals: readonly string[];
}

/** FNV-1a. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/** Mulberry32: [0, 1). */
function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(numbers: readonly number[], rng: () => number): number[] {
  const out = [...numbers];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

function allocateTeam(team: HybridSquadTeam, ids: readonly string[], input: ShirtNumberAllocationInput): [string, number][] {
  const taken = new Set<number | null>([KEEPER_SHIRT_NUMBER, input.keeperNumber]);
  if (team === "mate") taken.add(input.strikerNumber);
  const rng = random(hash(`${input.clip}|${input.strikerNumber ?? "none"}|${team}`));
  const free = (numbers: readonly number[]) => shuffled(numbers.filter((n) => !taken.has(n)), rng);
  const classic = free(CLASSIC_NUMBERS[team]);
  const squad = free(range(12, LAST_SQUAD_NUMBER));
  const rest = free([
    ...range(MIN_NPC_SHIRT_NUMBER, 11).filter((n) => !CLASSIC_NUMBERS[team].includes(n)),
    ...range(LAST_SQUAD_NUMBER + 1, MAX_SHIRT_NUMBER),
  ]);
  return ids.map((id) => {
    const first = rng() < SQUAD_NUMBER_SHARE ? [squad, classic] : [classic, squad];
    const n = [...first, rest].find((pool) => pool.length > 0)?.pop();
    if (n === undefined) throw new Error(`No shirt number left for ${id} (${input.clip})`);
    return [id, n];
  });
}

export function allocateShirtNumbers(input: ShirtNumberAllocationInput): ReadonlyMap<string, number> {
  const ids = [...input.mates, ...input.rivals];
  if (new Set(ids).size !== ids.length) throw new Error(`Duplicate actor id in ${input.clip}`);
  return new Map([...allocateTeam("mate", input.mates, input), ...allocateTeam("rival", input.rivals, input)]);
}

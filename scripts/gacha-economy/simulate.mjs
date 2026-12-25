/**
 * PB08 gacha economy model. No dependencies, fixed seeds.
 *
 *   node scripts/gacha-economy/simulate.mjs                 proposed values, writes result.json
 *   node scripts/gacha-economy/simulate.mjs --sweep         candidates side by side, writes nothing
 *   node scripts/gacha-economy/simulate.mjs --set price=120 try one value, writes nothing
 *
 * Values live in config.json. Player habits there are assumptions: there is no play data yet.
 */
import { readFileSync, writeFileSync } from "node:fs";

const here = new URL(".", import.meta.url);
const config = JSON.parse(readFileSync(new URL("config.json", here), "utf8"));
const RARITIES = ["C", "R", "SR", "SSR", "UR"];
const RANK = Object.fromEntries(RARITIES.map((r, i) => [r, i]));

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Roll the published rate, then lift the result to the promised rarity. A lift never lowers it. */
export function roll(rand, pity, p) {
  let x = rand();
  let rarity = "UR";
  for (const r of RARITIES) {
    if (x < p.rates[r]) { rarity = r; break; }
    x -= p.rates[r];
  }
  if (pity.legendary + 1 >= p.legendaryPity && RANK[rarity] < RANK.SSR) rarity = "SSR";
  else if (pity.epic + 1 >= p.epicPity && RANK[rarity] < RANK.SR) rarity = "SR";
  pity.epic = RANK[rarity] >= RANK.SR ? 0 : pity.epic + 1;
  pity.legendary = RANK[rarity] >= RANK.SSR ? 0 : pity.legendary + 1;
  return rarity;
}

/** Exact long-run rates, from the stationary distribution over both counters. */
function exactRates(p) {
  let state = new Map([["0,0", 1]]);
  const out = Object.fromEntries(RARITIES.map((r) => [r, 0]));
  const steps = 1_500, keep = 500;
  // A counter without a promise never matters, so it stays at 0 and the state space stays small.
  const count = (n, limit) => (limit === Infinity ? 0 : n);
  for (let i = 0; i < steps; i += 1) {
    const next = new Map();
    for (const [key, mass] of state) {
      const [epic, legendary] = key.split(",").map(Number);
      for (const r of RARITIES) {
        let to = r;
        if (legendary + 1 >= p.legendaryPity && RANK[r] < RANK.SSR) to = "SSR";
        else if (epic + 1 >= p.epicPity && RANK[r] < RANK.SR) to = "SR";
        const m = mass * p.rates[r];
        const k = `${RANK[to] >= RANK.SR ? 0 : count(epic + 1, p.epicPity)},${RANK[to] >= RANK.SSR ? 0 : count(legendary + 1, p.legendaryPity)}`;
        next.set(k, (next.get(k) ?? 0) + m);
        if (i >= keep) out[to] += m / (steps - keep);
      }
    }
    state = next;
  }
  return out;
}

const matchCoins = (p, score) => p.matchBase + Math.floor(score / p.pointsPerCoin);

function playOne(rand, p, player) {
  const owned = new Set([p.starter]);
  const pity = { epic: 0, legendary: 0 };
  let { startCoins: coins, startTickets: tickets } = p;
  let shards = 0, pulls = 0, bought = 0, streak = 0;
  const log = { firstSSR: null, complete: null, completePulls: null, at: {}, pulls: {}, worstNewGap: 0 };
  const total = Object.values(p.pool).flat().length;
  let sinceNew = 0;

  const add = (id) => { owned.add(id); sinceNew = 0; };
  const pull = (day) => {
    pulls += 1;
    sinceNew += 1;
    const promised = p.promisePicksMissing && pity.legendary + 1 >= p.legendaryPity;
    const rarity = roll(rand, pity, p);
    const missing = p.pool[rarity].filter((id) => !owned.has(id));
    const ids = promised && rarity === "SSR" && missing.length ? missing : p.pool[rarity];
    const id = ids[Math.floor(rand() * ids.length)];
    if (owned.has(id)) shards += p.shards[rarity];
    else add(id);
    if (owned.size < total) log.worstNewGap = Math.max(log.worstNewGap, sinceNew);
    if (RANK[rarity] >= RANK.SSR) log.firstSSR ??= day;
  };
  /** `saveForRarest`: waits for the rarest skin still missing. Otherwise buys the cheapest one as soon as possible. */
  const shop = () => {
    for (;;) {
      const missing = (p.saveForRarest ? [...RARITIES].reverse() : RARITIES).flatMap((r) => p.pool[r].filter((id) => !owned.has(id)).map((id) => [r, id]));
      if (!missing.length || shards < p.shop[missing[0][0]]) return;
      shards -= p.shop[missing[0][0]];
      bought += 1;
      add(missing[0][1]);
    }
  };

  for (let day = 1; day <= p.days; day += 1) {
    if (day === 1 || rand() < player.daysPerWeek / 7) {
      const score = () => Math.max(0, Math.min(700, player.score * (0.5 + rand())));
      if (player.daily) {
        coins += matchCoins(p, score()) + p.dailyBonus;
        streak += 1;
        if (p.streakTicketEvery && streak % p.streakTicketEvery === 0) tickets += 1;
      }
      for (let i = 0; i < player.casual; i += 1) coins += matchCoins(p, score());
    } else streak = 0;
    while (tickets > 0) { tickets -= 1; pull(day); shop(); }
    while (owned.size < total && coins >= p.price) { coins -= p.price; pull(day); shop(); }
    if (owned.size === total && log.complete === null) { log.complete = day; log.completePulls = pulls; }
    if (p.marks.includes(day)) { log.at[day] = owned.size; log.pulls[day] = pulls; }
    if (log.complete !== null && day >= Math.max(...p.marks)) break;
  }
  return { ...log, bought };
}

const q = (xs, f) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(f * s.length))]; };
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;

function runSegment(p, name, player) {
  const runs = Array.from({ length: p.trials }, (_, i) => playOne(rng(p.seed + i * 7919), p, player));
  const never = p.days + 1;
  const pick = (f) => runs.map((r) => f(r) ?? never);
  const perDay = (player.daily ? matchCoins(p, player.score) + p.dailyBonus : 0) + player.casual * matchCoins(p, player.score);
  return {
    segment: name,
    coinsPerPlayedDay: perDay,
    pullsPerPlayedDay: +(perDay / p.price).toFixed(2),
    skins: Object.fromEntries(p.marks.map((d) => [`day${d}`, +mean(runs.map((r) => r.at[d])).toFixed(1)])),
    firstLegendaryDay: { median: q(pick((r) => r.firstSSR), 0.5), p90: q(pick((r) => r.firstSSR), 0.9) },
    completeDay: { p10: q(pick((r) => r.complete), 0.1), median: q(pick((r) => r.complete), 0.5), p90: q(pick((r) => r.complete), 0.9) },
    completePulls: { median: q(pick((r) => r.completePulls), 0.5), p90: q(pick((r) => r.completePulls), 0.9) },
    longestRunWithoutNewSkin: { median: q(runs.map((r) => r.worstNewGap), 0.5), p90: q(runs.map((r) => r.worstNewGap), 0.9) },
    boughtWithShards: +mean(runs.map((r) => r.bought)).toFixed(2),
  };
}

function check(p) {
  const fail = [];
  const expect = (ok, text) => { if (!ok) fail.push(text); };
  expect(Math.abs(RARITIES.reduce((a, r) => a + p.rates[r], 0) - 1) < 1e-9, "rates must add up to 1");
  // Known case 1: without promises the long-run rate is the published rate.
  const plain = exactRates({ ...p, epicPity: Infinity, legendaryPity: Infinity });
  for (const r of RARITIES) expect(Math.abs(plain[r] - p.rates[r]) < 1e-9, `plain ${r} rate`);
  // Known case 2, by hand: with only the Epic promise, one Epic or better every (1 - q^n) / (1 - q) pulls.
  const only = exactRates({ ...p, legendaryPity: Infinity }), miss = p.rates.C + p.rates.R;
  expect(Math.abs(only.SR + only.SSR + only.UR - (1 - miss) / (1 - miss ** p.epicPity)) < 1e-6, "Epic promise rate");
  // Simulation against the exact numbers, and both promises on every window of pulls.
  const exact = exactRates(p);
  const rand = rng(p.seed), pity = { epic: 0, legendary: 0 }, n = 1_000_000;
  const seen = Object.fromEntries(RARITIES.map((r) => [r, 0]));
  let e = 0, l = 0, worstE = 0, worstL = 0;
  for (let i = 0; i < n; i += 1) {
    const r = roll(rand, pity, p);
    seen[r] += 1;
    e = RANK[r] >= RANK.SR ? 0 : e + 1;
    l = RANK[r] >= RANK.SSR ? 0 : l + 1;
    worstE = Math.max(worstE, e);
    worstL = Math.max(worstL, l);
  }
  for (const r of RARITIES) expect(Math.abs(seen[r] / n - exact[r]) < 0.002, `${r}: simulated ${seen[r] / n}, exact ${exact[r]}`);
  expect(worstE === p.epicPity - 1, `longest run without Epic: ${worstE}`);
  expect(worstL === p.legendaryPity - 1, `longest run without Legendary: ${worstL}`);
  // A shop skin must cost more shards than its own duplicate returns, or duplicates would print skins.
  for (const r of RARITIES) expect(p.shop[r] > p.shards[r], `${r} shop price`);
  return { exact, fail };
}

function run(p) {
  const { exact, fail } = check(p);
  const perPull = RARITIES.reduce((a, r) => a + exact[r] * p.shards[r], 0);
  return {
    effectiveRates: Object.fromEntries(RARITIES.map((r) => [r, +(exact[r] * 100).toFixed(2)])),
    shardsPerDuplicatePull: +perPull.toFixed(1),
    checks: fail.length ? fail : "pass",
    segments: Object.entries(p.players).map(([name, player]) => runSegment(p, name, player)),
  };
}

function print(title, r) {
  console.log(`\n## ${title}\nchecks: ${JSON.stringify(r.checks)}  real rates %: ${JSON.stringify(r.effectiveRates)}  shards/dup: ${r.shardsPerDuplicatePull}`);
  console.table(r.segments.map((s) => ({
    who: s.segment, "coins/day": s.coinsPerPlayedDay, "pulls/day": s.pullsPerPlayedDay,
    ...s.skins, "SSR med/p90": `${s.firstLegendaryDay.median}/${s.firstLegendaryDay.p90}`,
    "all p10/med/p90": `${s.completeDay.p10}/${s.completeDay.median}/${s.completeDay.p90}`,
    "pulls med/p90": `${s.completePulls.median}/${s.completePulls.p90}`,
    "dry med/p90": `${s.longestRunWithoutNewSkin.median}/${s.longestRunWithoutNewSkin.p90}`, shop: s.boughtWithShards,
  })));
}

const args = process.argv.slice(2);
if (args.includes("--sweep")) {
  for (const [name, change] of Object.entries(config.candidates)) print(name, run({ ...config.proposed, ...change, trials: 3000 }));
} else {
  const changes = Object.fromEntries(args.flatMap((a, i) => (a === "--set" ? [args[i + 1].split("=")] : [])).map(([k, v]) => [k, JSON.parse(v)]));
  const result = run({ ...config.proposed, ...changes });
  print("proposed", result);
  if (!Object.keys(changes).length) writeFileSync(new URL("result.json", here), `${JSON.stringify({ seed: config.proposed.seed, trials: config.proposed.trials, ...result }, null, 2)}\n`);
  if (result.checks !== "pass") process.exitCode = 1;
}

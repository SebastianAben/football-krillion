// All times are injected monotonic milliseconds. No timers or accumulated frame deltas.
const tick = (ms: number) => Math.floor(ms * 0.012 + 1e-7);
const repeated = (pose: string, n: number) => Array<string>(n).fill(pose);
const pair = (...poses: string[]) => poses.flatMap((p) => [p, p]);
const actions = {
  heel_tap: ["rest", ...Array(4).fill(pair("heel", "rest")).flat()],
  sock_tug: [
    "rest",
    ...pair("bend", "down"),
    ...repeated("tug", 3),
    ...repeated("pull", 3),
    ...pair("down", "bend"),
    "rest",
  ],
  shirt_look: pair(
    "rest",
    "glance",
    "look",
    "nod",
    "nod",
    "look",
    "glance",
    "rest",
  ),
  ear_scratch: [
    "rest",
    ...repeated("elbow", 3),
    ...pair("ear", "scratch", "ear", "scratch", "ear"),
    ...repeated("elbow", 3),
    "rest",
  ],
  belly_breath: pair(
    "rest",
    "half",
    "inhale",
    "belly",
    "belly",
    "belly",
    "belly",
    "inhale",
    "inhale",
    "half",
    "rest",
    "rest",
  ),
};
const humanActions = ["sock_tug", "heel_tap", "shirt_look"] as const;
const bearActions = ["ear_scratch", "belly_breath", "shirt_look"] as const;
function jitter(seed: number, i: number) {
  let v = Math.imul(i + seed, 0x45d9f3b);
  v = Math.imul(v ^ (v >>> 16), 0x45d9f3b);
  return (v ^ (v >>> 16)) >>> 0;
}
export function idle(ms: number, bear: boolean, seed = 0) {
  const t = tick(Math.max(0, ms)),
    loop = bear ? 36 : 30;
  // A short offset inside each resting hold keeps the interval within 7–11 s.
  const period = bear ? 108 : 120,
    slot = Math.floor(t / period);
  const offset = jitter(seed, slot) % 10;
  const local = (t % period) - offset;
  const name = (bear ? bearActions : humanActions)[
    (slot - 1 + (seed >>> 0)) % 3
  ];
  const action =
    slot && name && local >= 0 && local < actions[name].length ? name : null;
  const breath = slot && local >= 0 && local < loop ? 0 : t % loop;
  const blink = (t % 48) - ((jitter(seed, Math.floor(t / 48)) % 12) + 30);
  const pose = action
    ? actions[action][local]!
    : breath < (bear ? 17 : 14)
      ? "rest"
      : breath < (bear ? 20 : 16) || breath >= loop - 4
        ? "half"
        : "inhale";
  return {
    pose,
    action,
    blink:
      (blink >= 0 && blink < 2) ||
      (action === "belly_breath" && local >= 18 && local < 21),
  };
}
export interface Change {
  shown: string;
  target: string;
  start: number;
  swap: number;
  reveal: number;
  end: number;
  pat: boolean;
  held: boolean;
}
export function still(id: string, now = 0): Change {
  return {
    shown: id,
    target: id,
    start: now,
    swap: now,
    reveal: now,
    end: now,
    pat: false,
    held: false,
  };
}
export function select(
  s: Change,
  id: string,
  now: number,
  reduced = false,
): Change {
  if (reduced) return still(id, now);
  if (now < s.reveal) {
    if (now < s.swap) return { ...s, target: id };
    return { ...s, target: id, reveal: now + 250, end: now + 1167, held: true };
  }
  if (id === s.target) return { ...still(id, now), pat: true, end: now + 834 };
  const skip = now < s.end && !s.pat;
  return {
    shown: s.target,
    target: id,
    start: now,
    swap: now + (skip ? 0 : 1000 / 6),
    reveal: now + (skip ? 167 : 333),
    end: now + (skip ? 1084 : 1250),
    pat: false,
    held: false,
  };
}
const pats = pair("lift", "pat", "away", "pat", "lift");
export function sample(
  s: Change,
  now: number,
  reduced = false,
  bear = false,
  seed = 0,
) {
  const body = reduced || now >= s.swap ? s.target : s.shown;
  const base = {
    body,
    pose: "rest",
    cloth: "folded",
    blink: false,
    grin: false,
    swing: 0,
    flight: 0,
  };
  if (reduced) return base;
  if (now >= s.end) return { ...base, ...idle(now - s.end, bear, seed) };
  if (now < s.swap)
    return {
      ...base,
      pose: "reach",
      cloth: now - s.start < 83 ? "reach" : "rise",
      swing: now - s.start < 83 ? 0 : 2,
    };
  const elapsed = now - s.reveal;
  if (elapsed < 0) {
    const peek = !s.held && elapsed >= -83;
    return {
      ...base,
      cloth: peek ? "peek" : "cover",
      swing: [2, 1, -1, -2, -1, 0][tick(now - s.swap)] ?? 0,
      flight: peek ? 2 : 0,
    };
  }
  if (!s.pat && elapsed < 250)
    return {
      ...base,
      pose: elapsed < 83 ? "gather" : "reach",
      cloth: elapsed < 83 ? "lap" : elapsed < 166 ? "bundle" : "folded",
      flight: elapsed < 83 ? 1 : 0,
      swing: -1,
    };
  const frame = tick(elapsed - (s.pat ? 0 : 250));
  return {
    ...base,
    pose: pats[frame] ?? "rest",
    grin: frame >= 2 && frame < 8,
  };
}

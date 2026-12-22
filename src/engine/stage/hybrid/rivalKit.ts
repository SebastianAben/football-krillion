/**
 * Kit clash guard (pure, PB05c §5.3; owner 2026-12-22). The striker's kit follows the equipped
 * skin, so the rivals pick theirs against it: the first strip in the list that is clearly different
 * from every colour the striker's team shows. The old fixed slate kit read as a sky-blue or navy
 * team mate on the night pitch, and as the keeper.
 *
 * Distances are Euclidean in OKLab (perceptual, lightness included).
 */
export interface RivalKit {
  readonly id: "red" | "yellow" | "blue";
  readonly primaryHex: string;
  readonly shortsHex: string;
}

/** White shorts throughout: mates always wear the striker's navy shorts. */
const WHITE_SHORTS = "#DDE3E8";

/** In order of preference. All three stay clear of the teal keeper and the turf. */
export const RIVAL_KITS: readonly RivalKit[] = [
  { id: "red", primaryHex: "#D7263D", shortsHex: WHITE_SHORTS },
  { id: "yellow", primaryHex: "#F2C21B", shortsHex: WHITE_SHORTS },
  { id: "blue", primaryHex: "#2456C8", shortsHex: WHITE_SHORTS },
];

/** Smallest OKLab distance that still reads as another team at sprite size. */
export const RIVAL_KIT_MIN_DISTANCE = 0.22;

type Lab = readonly [number, number, number];

function toOklab(hex: string): Lab {
  const value = Number.parseInt(hex.replace("#", ""), 16);
  const lin = [16, 8, 0].map((shift) => {
    const c = ((value >> shift) & 0xff) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const [r, g, b] = lin as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

export function kitColourDistance(a: string, b: string): number {
  const [p, q] = [toOklab(a), toOklab(b)];
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

/** `teamHexes`: every shirt colour the striker's team shows (both stripe colours of a striped kit). */
export function pickRivalKit(teamHexes: readonly string[]): RivalKit {
  const gap = (kit: RivalKit) => Math.min(...teamHexes.map((hex) => kitColourDistance(kit.primaryHex, hex)));
  return RIVAL_KITS.find((kit) => gap(kit) >= RIVAL_KIT_MIN_DISTANCE)
    ?? RIVAL_KITS.reduce((best, kit) => (gap(kit) > gap(best) ? kit : best));
}

/** Shirts this light need dark digits (a yellow or white kit); sky blue keeps white ones. */
export function kitNeedsDarkNumber(primaryHex: string): boolean {
  return toOklab(primaryHex)[0] >= 0.8;
}

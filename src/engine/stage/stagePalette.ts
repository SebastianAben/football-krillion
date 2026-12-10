import type { GoalOutcome, GoalTier, ThemeId } from "@/contracts/game";

/**
 * 4x4 Bayer threshold matrix (divide values by 16 for [0, 1)).
 * Used strictly in <=2px strips at band boundaries per docs/design-system.md §4.6.
 */
export const BAYER_4X4: readonly (readonly [number, number, number, number])[] = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
] as const;

export interface RgbTuple {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

export function hexToRgb(hex: string): RgbTuple {
  const clean = hex.startsWith("#") ? hex.slice(1) : hex;
  const full =
    clean.length === 3
      ? `${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`
      : clean;
  const value = Number.parseInt(full, 16);
  if (Number.isNaN(value)) {
    return { r: 255, g: 255, b: 255 };
  }
  return {
    r: (value >> 16) & 0xff,
    g: (value >> 8) & 0xff,
    b: value & 0xff,
  };
}

export function hexToNumber(hex: string): number {
  const clean = hex.startsWith("#") ? hex.slice(1) : hex;
  const parsed = Number.parseInt(clean, 16);
  return Number.isNaN(parsed) ? 0xffffff : parsed;
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function rgbToHex(r: number, g: number, b: number): string {
  const hr = clampByte(r).toString(16).padStart(2, "0");
  const hg = clampByte(g).toString(16).padStart(2, "0");
  const hb = clampByte(b).toString(16).padStart(2, "0");
  return `#${hr}${hg}${hb}`.toUpperCase();
}

/**
 * Generates a 5-step hue-shifted ramp around a base kit color (cool shadow -> warm highlight).
 */
export function buildHueShiftedKitRamp(
  baseHex: string
): readonly [string, string, string, string, string] {
  const { r, g, b } = hexToRgb(baseHex);
  const darkShadow = rgbToHex(r * 0.34, g * 0.3, b * 0.44);
  const shadow = rgbToHex(r * 0.65, g * 0.6, b * 0.72);
  const mid = rgbToHex(r, g, b);
  const lit = rgbToHex(r + (255 - r) * 0.28 + 10, g + (255 - g) * 0.24 + 6, b + (255 - b) * 0.14);
  const rim = rgbToHex(r + (255 - r) * 0.56 + 14, g + (255 - g) * 0.52 + 10, b + (255 - b) * 0.36);
  return [darkShadow, shadow, mid, lit, rim] as const;
}

/**
 * Theme A: Matchday Night exact hex ramps from docs/design-system.md §4.8.
 */
export const MATCHDAY_RAMPS = {
  backgroundHex: "#070B14",
  night_sky: ["#08080F", "#0E0E22", "#131A36", "#1D2C45", "#294052"] as const,
  floodlight_beam: [
    "#B7701F",
    "#ECA82C",
    "#FBD65D",
    "#F7EDA3",
    "#FAFAE0",
  ] as const,
  stand_concrete: [
    "#0F0F15",
    "#1F1F2D",
    "#2D2E46",
    "#3F485C",
    "#526370",
  ] as const,
  crowd_cool: ["#191925", "#2C344B", "#415D70", "#5E898C"] as const,
  crowd_home_coral: ["#481E2E", "#84262C", "#B85736", "#C29E70"] as const,
  board_casing: ["#0D0D11", "#1D202B", "#31393F"] as const,
  led_board_off: ["#15161E", "#262D35"] as const,
  turf: [
    "#102320",
    "#1A4231",
    "#206437",
    "#2A8331",
    "#4D9A3D",
    "#79AD52",
  ] as const,
  pitch_line_chalk: ["#93A993", "#C7CDBC", "#EDEDE8"] as const,
  goal_frame_white: ["#5D5D79", "#8A95A8", "#BFCCCF", "#F3F6F5"] as const,
  goal_net: ["#7B7D8E", "#A4ACB7", "#D3D8D9"] as const,
  keeper_kit_teal: [
    "#121F2B",
    "#1E505D",
    "#239589",
    "#3CB987",
    "#70C289",
  ] as const,
  keeper_gloves: ["#88372B", "#E7A22A", "#DDDD92"] as const,
  striker_kit_coral: [
    "#3C1628",
    "#741E2D",
    "#B42C1D",
    "#CF7842",
    "#D1B680",
  ] as const,
  striker_shorts_navy: ["#0E0E1A", "#1B1E3E", "#293A5F", "#415E77"] as const,
  jersey_number_ink: ["#BFAEA6", "#DFDCCA", "#F9F9F6"] as const,
  skin_tone_a: ["#8E4D48", "#BF785B", "#D2B08C", "#E0D8C2"] as const,
  skin_tone_b: ["#56302F", "#874E3A", "#B27D4D", "#BAA982"] as const,
  skin_tone_c: ["#261718", "#4B2D25", "#6D4F36", "#867651"] as const,
  hair_dark: ["#120D0D", "#30241D", "#474533"] as const,
  boots_dark: ["#0B0B0E", "#1F222D", "#384047"] as const,
  ball_classic: ["#58586A", "#858C9E", "#BBC5C9", "#F1F3F3"] as const,
} as const;

/**
 * Theme B: Winter Krillion exact overrides from docs/design-system.md §4.9.
 */
export const CHRISTMAS_RAMPS = {
  backgroundHex: "#05110F",
  xmas_night_sky: [
    "#07070E",
    "#0C111F",
    "#111F32",
    "#1A3240",
    "#24454C",
  ] as const,
  xmas_aurora_green: [
    "#133134",
    "#1B6A5E",
    "#1BA76F",
    "#34CB69",
    "#71CB7A",
  ] as const,
  xmas_aurora_violet_tail: ["#2A1A37", "#762682", "#AD529B"] as const,
  xmas_snow_pitch: [
    "#454A72",
    "#566C9F",
    "#7599BD",
    "#9EC2D1",
    "#CAE0E2",
    "#F2F7F7",
  ] as const,
  xmas_hivis_ball: [
    "#63100D",
    "#9C2B0C",
    "#DB5B06",
    "#EE9D2A",
    "#EACB66",
  ] as const,
  xmas_candy_crimson: ["#4D1931", "#8D1A36", "#C32427", "#CA735E"] as const,
  xmas_pine_tree: ["#0C1818", "#1A4235", "#296B3F", "#458745"] as const,
  xmas_fairy_gold: ["#FAAC38", "#FDF4B9"] as const,
  xmas_fairy_crimson: ["#F91F52", "#FC9F9C"] as const,
  xmas_fairy_pine: ["#13EC78", "#97F7AA"] as const,
  xmas_fairy_frost: ["#47B2F5", "#C5F6FC"] as const,
  xmas_snowflake: ["#878FAB", "#B9CCDA", "#F9FBFB"] as const,
} as const;

export const STAGE_TIER_HEX: Readonly<
  Record<ThemeId, Readonly<Record<GoalTier, string>>>
> = {
  matchday: {
    tap_in: "#A9B8CC",
    inside_box: "#8BE04E",
    outside_box: "#38CFE8",
    screamer: "#FF7A2F",
    half_field: "#FF5FC8",
  },
  christmas: {
    tap_in: "#B4C7D0",
    inside_box: "#8BE04E",
    outside_box: "#5ED6F0",
    screamer: "#FF8A3D",
    half_field: "#FF6FD0",
  },
} as const;

export function getStageBackgroundHex(theme: ThemeId): string {
  return theme === "christmas"
    ? CHRISTMAS_RAMPS.backgroundHex
    : MATCHDAY_RAMPS.backgroundHex;
}

export function getStageOutcomeHex(
  theme: ThemeId,
  outcome: GoalOutcome
): string {
  if (outcome === "miss") {
    return theme === "christmas" ? "#8FAEA3" : "#8D99B3";
  }
  return STAGE_TIER_HEX[theme][outcome];
}

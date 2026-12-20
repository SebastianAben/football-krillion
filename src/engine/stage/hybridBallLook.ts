/**
 * PB05c hybrid ball readability (owner feedback 20 Dec 2026, on the approved #7 D2a curl: "I like the
 * light-blue path, but as the ball gets farther away it just looks like a blue dot"). Pure: no Pixi,
 * no DOM. Used by the host (`stadiumStageController`) on the hybrid director only; the legacy
 * director keeps its own inline trail code byte for byte.
 *
 * Measured cause: the trail Graphics renders above the ball sprite (in front of the goal the ball
 * sits in `npc_on_pitch_layer`, the trail in the later `ball_in_front_layer`) and trail point 0 is
 * the ball's own position, so a saturated 2x2 cyan core was stamped on the centre of a 6 px ball.
 *
 * Rules for the hybrid trail (the ball is the object, the trail only says where it came from):
 * 1. Never touch the ball: a trail pixel inside the ball's footprint box + 1 px is not drawn.
 * 2. Never wider than the ball core: rect size capped per bucket (far buckets: 1 px).
 * 3. Never brighter than the ball core at depth, and desaturated towards a pale blue-grey as the
 *    ball recedes, so the hue (the light-blue path the owner likes) survives near the striker.
 * 4. At the far bucket (5), only a strong curl in flight leaves a trace.
 */
import type { ThemeId } from "@/contracts/game";
import type { TrailStyle } from "./animationTimeline";
import type { BackViewAnimationTimeline, BackViewAnimationSample } from "./backViewTimeline";
import { projectPitch, type BallSizePx, type PitchPoint } from "./pitchProjection";
import { MATCHDAY_RAMPS, hexToRgb } from "./stagePalette";

/** Opaque footprint (px) per ball bucket as drawn (mirrors `BALL_FOOTPRINT_PX` in pixelArtFactory). */
const FOOTPRINT_PX: Readonly<Record<BallSizePx, number>> = { 16: 16, 12: 12, 9: 10, 7: 8, 5: 6 };

/** Trail samples (newest first) the hybrid trail may draw per bucket. Legacy draws all (3-15). */
export const HYBRID_TRAIL_POINTS_BY_SIZE: Readonly<Record<BallSizePx, number>> = { 16: 15, 12: 15, 9: 10, 7: 6, 5: 5 };

/** Largest trail rect per bucket: never wider than the ball core (legacy cap was floor(size / 2)). */
export const HYBRID_TRAIL_MAX_RECT_PX: Readonly<Record<BallSizePx, number>> = { 16: 8, 12: 6, 9: 2, 7: 1, 5: 1 };

/** Depth factor per bucket: 0 near (original hue), 1 far. */
export const HYBRID_TRAIL_DEPTH_T: Readonly<Record<BallSizePx, number>> = { 16: 0, 12: 0, 9: 0.45, 7: 0.85, 5: 1 };

/** Pale, desaturated blue-grey the trail fades towards with depth. */
export const HYBRID_TRAIL_PALE_HEX = "#9FB0C0";

/** The far ball's core colour per theme (trail luma is capped below it at depth). */
export function hybridBallCoreHex(theme: ThemeId): string {
  return theme === "christmas" ? "#EE9D2A" : MATCHDAY_RAMPS.ball_classic[3];
}

/** Rec. 709 luma of an sRGB hex, 0..1 (perceived brightness, used by the cap and the tests). */
export function lumaOfHex(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

/** HSL saturation of an sRGB hex, 0..1. */
export function saturationOfHex(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  const l = (max + min) / 2;
  if (max === min) return 0;
  return l > 0.5 ? (max - min) / (2 - max - min) : (max - min) / (max + min);
}

function toHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`.toUpperCase();
}

/** Ball box (screen px, half-open) of the drawn footprint, centred on the projected ball. */
export interface ScreenRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export function ballFootprintRect(screenX: number, screenY: number, sizePx: BallSizePx): ScreenRect {
  const fp = FOOTPRINT_PX[sizePx];
  return { x: screenX - fp / 2, y: screenY - fp / 2, w: fp, h: fp };
}

/** The no-draw zone for the trail and flight FX: the ball footprint grown by 1 px on each side. */
export function ballExclusionRect(screenX: number, screenY: number, sizePx: BallSizePx): ScreenRect {
  const fp = ballFootprintRect(screenX, screenY, sizePx);
  return { x: fp.x - 1, y: fp.y - 1, w: fp.w + 2, h: fp.h + 2 };
}

export function rectsOverlap(a: ScreenRect, b: ScreenRect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** One trail stamp before the hybrid rules: the legacy band colour and size for this sample. */
export interface TrailBand {
  readonly hex: string;
  readonly size: number;
  /** Chalk streaks are 1 px tall horizontal dashes; every other style is a square. */
  readonly dash: boolean;
}

/**
 * Legacy band colour/size per style and sample fraction (same table as the legacy inline code in
 * `renderWorldAndScreenFx`, before its `floor(ballSizePx / 2)` cap).
 */
export function legacyTrailBand(style: Exclude<TrailStyle, "none">, theme: ThemeId, frac: number): TrailBand {
  switch (style) {
    case "chalk_streak": {
      const c = MATCHDAY_RAMPS.pitch_line_chalk;
      return { hex: frac < 0.34 ? c[2] : frac < 0.68 ? c[1] : c[0], size: 2, dash: true };
    }
    case "cyan_ribbon": {
      const core = theme === "christmas" ? "#5ED6F0" : "#38CFE8";
      return { hex: frac < 0.35 ? core : frac < 0.7 ? "#218CB8" : "#17577D", size: frac < 0.5 ? 2 : 1, dash: false };
    }
    case "grey_ribbon":
      return { hex: frac < 0.35 ? "#C7D2E0" : frac < 0.7 ? "#8D99B3" : "#5B657A", size: frac < 0.5 ? 2 : 1, dash: false };
    case "blaze": {
      const beam = MATCHDAY_RAMPS.floodlight_beam;
      const hex = frac < 0.2 ? beam[4] : frac < 0.45 ? beam[2] : frac < 0.75 ? beam[1] : "#FF7A2F";
      return { hex, size: frac < 0.25 ? 4 : frac < 0.55 ? 3 : frac < 0.8 ? 2 : 1, dash: false };
    }
    case "krillion_comet": {
      const pink = theme === "christmas" ? "#FF6FD0" : "#FF5FC8";
      const size = frac < 0.22 ? 5 : frac < 0.45 ? 4 : frac < 0.7 ? 3 : frac < 0.88 ? 2 : 1;
      return { hex: pink, size, dash: false };
    }
  }
}

/**
 * Trail colour at a bucket: mix towards the pale blue-grey by depth, then (at depth) scale down so
 * the luma stays at most `0.85 x` the ball core's. Near buckets keep the original hue under the core cap.
 */
export function hybridTrailHex(baseHex: string, theme: ThemeId, sizePx: BallSizePx): string {
  const t = HYBRID_TRAIL_DEPTH_T[sizePx];
  if (t <= 0) return capTrailLuma(baseHex, lumaOfHex(hybridBallCoreHex(theme)));
  const a = hexToRgb(baseHex);
  const p = hexToRgb(HYBRID_TRAIL_PALE_HEX);
  const k = 0.8 * t;
  const mixed = toHex(a.r + (p.r - a.r) * k, a.g + (p.g - a.g) * k, a.b + (p.b - a.b) * k);
  return capTrailLuma(mixed, 0.85 * lumaOfHex(hybridBallCoreHex(theme)));
}

// A brighter pale ink keeps single dots legible against the net on #12.
export function curlTrailHex(theme: ThemeId): string {
  return capTrailLuma("#BED1DE", 0.85 * lumaOfHex(hybridBallCoreHex(theme)));
}

function capTrailLuma(baseHex: string, cap: number): string {
  const luma = lumaOfHex(baseHex);
  if (luma <= cap) return baseHex.toUpperCase();
  let { r, g, b } = hexToRgb(baseHex);
  const s = cap / luma;
  r *= s;
  g *= s;
  b *= s;
  // Rounding can lift the luma a hair over the cap: step down until it is under.
  let hex = toHex(r, g, b);
  while (lumaOfHex(hex) > cap) {
    r -= 1;
    g -= 1;
    b -= 1;
    hex = toHex(r, g, b);
  }
  return hex;
}

/** A hybrid trail stamp in screen px, or null when the rules drop it. */
export interface HybridTrailStamp extends ScreenRect {
  readonly hex: string;
}

/**
 * The hybrid trail stamp for sample `index` (0 = newest) of `count`, projected at (sx, sy), with the
 * ball at bucket `sizePx`. `exclusion` is the ball's no-draw zone (null when the ball is hidden).
 */
export function hybridTrailStamp(
  style: Exclude<TrailStyle, "none">,
  theme: ThemeId,
  sizePx: BallSizePx,
  index: number,
  count: number,
  sx: number,
  sy: number,
  exclusion: ScreenRect | null,
): HybridTrailStamp | null {
  // The far budget is reserved for the spatially sampled curl below.
  if (sizePx === 5 || index >= HYBRID_TRAIL_POINTS_BY_SIZE[sizePx]) return null;
  const band = legacyTrailBand(style, theme, index / Math.max(1, count));
  const size = Math.min(HYBRID_TRAIL_MAX_RECT_PX[sizePx], band.size);
  const rect: ScreenRect = band.dash
    ? { x: sx - Math.floor(size / 2), y: sy, w: size, h: 1 }
    : { x: sx - Math.floor(size / 2), y: sy - Math.floor(size / 2), w: size, h: size };
  if (exclusion && rectsOverlap(rect, exclusion)) return null;
  return { ...rect, hex: hybridTrailHex(band.hex, theme, sizePx) };
}

/** Comet sparkles and meteor lightning are near-ball flourishes: off at the far buckets. */
export function hybridFlourishAllowed(sizePx: BallSizePx): boolean {
  return sizePx >= 9;
}

/**
 * Around the apex several consecutive 60 Hz positions round to the same
 * pixel. Walk the true path back through the current lens until we have
 * spaced dots, including the outgoing leg when the ball doubles back.
 * A weak finesse (0.6 m curve parameter) and dip wobble keep normal trails.
 */
export function sampleCurlTrail(
  timeline: BackViewAnimationTimeline,
  flightAt: (timeline: BackViewAnimationTimeline, ms: number) => PitchPoint,
  sample: BackViewAnimationSample,
  elapsedMs: number,
  zone: ScreenRect,
  reduced: boolean,
): ScreenRect[] | null {
  const { ballPath, flightStartMs, impactAtMs } = timeline;
  if (ballPath.type !== "curl" || Math.abs(ballPath.curveXM) < 1 ||
      elapsedMs <= flightStartMs || elapsedMs >= impactAtMs) return null;

  const dots: ScreenRect[] = [];
  const limit = reduced ? 2 : HYBRID_TRAIL_POINTS_BY_SIZE[5];
  for (let step = 1; step <= 24 && dots.length < limit; step++) {
    const ms = elapsedMs - step * (1000 / 120);
    if (ms < flightStartMs) break;
    const p = projectPitch(flightAt(timeline, ms), sample.camera);
    if (!p.visible) continue;
    const dot = { x: p.screenX, y: p.screenY, w: 1, h: 1 };
    if (rectsOverlap(dot, zone)) continue;
    if (dots.some((d) => Math.max(Math.abs(d.x - dot.x), Math.abs(d.y - dot.y)) < 3)) continue;
    dots.push(dot);
  }
  return dots;
}

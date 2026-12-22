/**
 * PB05c §4.6 shirt-number layer hook. PB06 implements the real allocator and the 3x5 mini font
 * (b44-b68); PB05c ships the placeholders that preserve the lab composition:
 * - `PlaceholderNumberSource`: the clip spec's `placeholderShirtNumbers` by `numberSlot`, never
 *   handing a teammate the equipped skin's `jerseyNumber` (the input exists so a future #7 homage
 *   skin cannot collide with the lab's #7 winger), unique within each team per clip.
 * - `B96OnlyGlyphs`: digits only at b96, 2 px strokes (the lab behaviour).
 *
 * Native-scale overlay rule (D5 x PRD §5.1a): the renderer draws the glyph as its own child sprite
 * at scale 1, on the resampled torso's back-panel anchor, and NEVER mirrors it. The body may be
 * resampled 0.80-1.25x; the digits never are.
 */
import type { GoalAnimationId } from "@/contracts/game";
import { REAR_DIGITS_3X5 } from "../gimmicks/npcSpriteFactory";
import { PixelBuffer } from "../pixelArtFactory";
import type { KeeperSizeBucket } from "../pitchProjection";
import type { ClipSquadSpec } from "../hybrid/squadTypes";

export interface ShirtNumberRequest {
  readonly clip: GoalAnimationId;
  readonly seed: number;
  readonly strikerNumber: number | null;
  readonly keeperNumber: number | null;
  /** Actor ids in spec order. */
  readonly mates: readonly string[];
  readonly rivals: readonly string[];
}

export interface ShirtNumberSource {
  numbersFor(input: ShirtNumberRequest): ReadonlyMap<string, number | null>;
}

export interface ShirtNumberGlyphs {
  /** null = no number at this bucket. */
  glyphFor(bucket: KeeperSizeBucket, n: number, darkInk?: boolean): PixelBuffer | null;
}

/** Spec placeholder numbers by `numberSlot`, skipping the striker's number for teammates. */
export class PlaceholderNumberSource implements ShirtNumberSource {
  constructor(private readonly spec: ClipSquadSpec | null) {}

  numbersFor(input: ShirtNumberRequest): ReadonlyMap<string, number | null> {
    const out = new Map<string, number | null>();
    const spec = this.spec;
    if (!spec) return out;
    const byId = new Map(spec.actors.map((actor) => [actor.id, actor]));
    const assign = (team: "mate" | "rival", ids: readonly string[]) => {
      const list = spec.placeholderShirtNumbers[team];
      const reserved = new Set<number>();
      if (team === "mate" && input.strikerNumber !== null) reserved.add(input.strikerNumber);
      if (team === "rival" && input.keeperNumber !== null) reserved.add(input.keeperNumber);
      const used = new Set<number>();
      for (const id of ids) {
        const actor = byId.get(id);
        const wanted = actor?.numberSlot === null || actor === undefined ? null : list[actor.numberSlot] ?? null;
        if (wanted === null) {
          out.set(id, null);
          continue;
        }
        let n = wanted;
        if (reserved.has(n) || used.has(n)) {
          // Next free number: first the rest of the team list, then 2..99 (1 is the keeper's).
          const pool = [...list, ...Array.from({ length: 98 }, (_, k) => k + 2)];
          n = pool.find((candidate) => !reserved.has(candidate) && !used.has(candidate)) ?? wanted;
        }
        used.add(n);
        out.set(id, n);
      }
    };
    assign("mate", input.mates);
    assign("rival", input.rivals);
    return out;
  }
}

/** Light shirt-number ink (`REAR_NUMBER_INK` lit step), the same white the factory stamps at b96. */
const GLYPH_INK = "#F3F6F5";
/** Same digits on a light shirt (boot ramp, darkest step). */
const GLYPH_INK_DARK = "#1C1D2B";

/** Digits only at b96, 2 px strokes, 2 px gap; null below (current glyph set, §4.6). */
export class B96OnlyGlyphs implements ShirtNumberGlyphs {
  private readonly cache = new Map<string, PixelBuffer>();

  glyphFor(bucket: KeeperSizeBucket, n: number, darkInk = false): PixelBuffer | null {
    if (bucket < 96) return null;
    const num = Math.max(0, Math.min(99, Math.round(n)));
    const key = `${num}:${darkInk}`;
    const hit = this.cache.get(key);
    if (hit) return hit;
    const digits = String(num);
    const k = 2;
    const width = digits.length * 3 * k + (digits.length - 1) * k;
    const buf = new PixelBuffer(width, 5 * k);
    for (let d = 0; d < digits.length; d += 1) {
      const glyph = REAR_DIGITS_3X5[digits[d]!]!;
      for (let gy = 0; gy < 5 * k; gy += 1) {
        for (let gx = 0; gx < 3 * k; gx += 1) {
          if (glyph[Math.floor(gy / k)]![Math.floor(gx / k)] === "#") buf.setPixel(d * (3 * k + k) + gx, gy, darkInk ? GLYPH_INK_DARK : GLYPH_INK);
        }
      }
    }
    this.cache.set(key, buf);
    return buf;
  }
}

/**
 * Screen origin of a native-scale glyph centred on the back-panel anchor of a resampled body.
 * `anchorX/anchorY` are the panel centre / top in native body pixels; `rect` is the body's
 * once-rounded destination rect at `drawScale`. Integer result, never mirrored.
 */
export function placeShirtNumberGlyph(
  rect: { readonly x: number; readonly y: number },
  anchorX: number,
  anchorY: number,
  drawScale: number,
  glyph: { readonly width: number },
): { readonly x: number; readonly y: number } {
  return {
    x: Math.round(rect.x + anchorX * drawScale - glyph.width / 2),
    y: Math.round(rect.y + anchorY * drawScale),
  };
}

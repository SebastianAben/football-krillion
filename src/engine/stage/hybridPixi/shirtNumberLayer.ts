/**
 * PB06 shirt-number layer (PRD §5.1a). The numbers come from `hybrid/shirtNumbers.ts`; this file
 * turns one into pixels for the actor's art size and places it.
 *
 * Native-scale overlay rule (D5 x PRD §5.1a): the renderer draws the glyph as its own child sprite
 * at scale 1, on the resampled torso's back-panel anchor, and NEVER mirrors it. The body may be
 * resampled 0.80-1.25x; the digits never are.
 */
import { REAR_DIGITS_3X5 } from "../gimmicks/npcSpriteFactory";
import { miniNumberRows } from "../hybrid/shirtDigits";
import { PIXEL_FONT_4X7_CONDENSED, PixelBuffer } from "../pixelArtFactory";
import type { KeeperSizeBucket } from "../pitchProjection";

/** Light shirt-number ink (`REAR_NUMBER_INK` lit step), the same white the factory stamps at b96. */
const GLYPH_INK = "#F3F6F5";
/** Same digits on a light shirt (boot ramp, darkest step). */
const GLYPH_INK_DARK = "#1C1D2B";

type DigitFont = Readonly<Record<string, readonly string[]>>;

/** Digits side by side; every font cell and the gap are `k` px. */
function fontRows(font: DigitFont, n: number, k: number): readonly string[] {
  const wide = (row: string) => [...row].map((c) => c.repeat(k)).join("");
  const digits = [...String(n)].map((d) => font[d]!);
  return digits[0]!.flatMap((_, y) => Array<string>(k).fill(wide(digits.map((glyph) => glyph[y]).join("."))));
}

/**
 * Digits by art size: none below b44, 3x5 at b44, 4x7 at b68 (owner 2026-12-25: 3x5 is lost on that
 * back), 3x5 with 2 px strokes at b96.
 */
export class ShirtNumberGlyphs {
  private readonly cache = new Map<string, PixelBuffer>();

  /** null = no number at this bucket. */
  glyphFor(bucket: KeeperSizeBucket, n: number, darkInk = false): PixelBuffer | null {
    if (bucket < 44) return null;
    const num = Math.max(0, Math.min(99, Math.round(n)));
    const key = `${bucket}:${num}:${darkInk}`;
    let buf = this.cache.get(key);
    if (!buf) {
      const rows = bucket >= 96
        ? fontRows(REAR_DIGITS_3X5, num, 2)
        : bucket >= 68 ? fontRows(PIXEL_FONT_4X7_CONDENSED, num, 1) : miniNumberRows(num);
      buf = new PixelBuffer(rows[0]!.length, rows.length);
      for (const [y, row] of rows.entries()) {
        for (let x = 0; x < row.length; x += 1) if (row[x] === "#") buf.setPixel(x, y, darkInk ? GLYPH_INK_DARK : GLYPH_INK);
      }
      this.cache.set(key, buf);
    }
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

/**
 * PB07: the celebration poses of one skin, baked by `scripts/bake-option-a.mjs --signature <skin>` into
 * its own `signature.png`. Cells are laid out like the scene sheets, so the same poses serve the
 * full-size striker of #10-#12 and the closing shots of #13 and #14.
 */
import type { SkinHead } from "./skinAppearance";
import type { PixelBuffer } from "./pixelArtFactory";
import type { OptionAFrameMeta } from "./optionAAtlas";
import type { SignatureCelebrationHook } from "@/contracts/celebrations";

/** Poses of the skin's own sheet carry this prefix; every other frame name is a shared pose. */
export const SIGNATURE_FRAME_PREFIX = "sig_";
export const SIGNATURE_FULL_HEIGHT = 116;

/** Skins whose sheet ships. Any other skin with a signature keeps the generic celebrations. */
export const SHIPPED_SIGNATURES: readonly SkinHead[] = ["sky_seven", "penguin", "samba_star", "cool_blue", "gorilla", "dino_blast", "human", "bear", "blue_lion", "royal_guard", "boxer_imp", "red_heron", "imp", "wildcat"];

type Pair = readonly [number, number];
/** One pose: where it is on the sheet, its kit measurements, and head and hands from the ground point. */
export type SignatureCell = Pick<
  OptionAFrameMeta,
  "rect" | "stripeX" | "showNumber" | "numberShear" | "numberNarrow" | "nx" | "ny" | "numberMask"
> & {
  readonly bbox: readonly [number, number, number, number];
  readonly head: Pair;
  readonly gr: Pair;
  readonly gl: Pair;
  readonly front: boolean;
  readonly sheet: PixelBuffer;
};

export interface SignatureSheet {
  readonly head: SkinHead;
  /** Keyed like a scene sheet: `striker:116:sig_load`. */
  readonly cells: Readonly<Record<string, SignatureCell>>;
}

export const signaturePath = (head: SkinHead): string =>
  `/art/sprites/option-a/${head === "human" ? "playmaker" : head}/signature`;

export async function loadSignatureSheet(
  head: SkinHead,
  loadImage: (src: string) => Promise<PixelBuffer | null>
): Promise<SignatureSheet | null> {
  try {
    const [sheet, res] = await Promise.all([loadImage(`${signaturePath(head)}.png`), fetch(`${signaturePath(head)}.json`)]);
    if (!sheet || !res.ok) return null;
    const cells = (await res.json()) as Record<string, Omit<SignatureCell, "sheet">>;
    return {
      head,
      cells: Object.fromEntries(Object.entries(cells).map(([key, cell]) => [key, { ...cell, sheet }])),
    };
  } catch {
    return null;
  }
}

/** True when every pose of its own that the signature asks for is in `sheet`. */
export function hasSignaturePoses(hook: SignatureCelebrationHook, sheet: SignatureSheet | null | undefined): boolean {
  const poses = new Set(Object.keys(sheet?.cells ?? {}).map((key) => key.split(":")[2]));
  return [...hook.beats, ...(hook.sceneBeats ?? [])].every(({ frame }) => !frame.startsWith(SIGNATURE_FRAME_PREFIX) || poses.has(frame));
}

/**
 * PB06 mascot heads. A mascot is the ordinary human striker with another head and its own skin
 * colours, baked by `scripts/bake-option-a.mjs --head <head>` into sheets with exactly the layout of
 * the human ones. So a mascot only swaps pictures: every rect, number spot and pose stays the same.
 */
import { resolveSkinAppearance, type MascotHead, type SkinHead } from "./skinAppearance";
import type { ModularSpriteRigSpec } from "@/contracts/skins";
import type { PixelBuffer } from "./pixelArtFactory";
import type { LoadedOptionAAtlasSources } from "./optionAAtlas";
import { loadSignatureSheet, SHIPPED_SIGNATURES, type SignatureSheet } from "./signatureSheet";

/** Heads whose sheets ship. A skin with any other head keeps the human one. */
export const SHIPPED_MASCOT_HEADS: readonly MascotHead[] = ["imp", "wildcat", "sky_seven", "penguin", "samba_star", "cool_blue", "gorilla", "dino_blast", "blue_lion", "royal_guard", "boxer_imp", "red_heron"];

const SHEETS = {
  striker: "striker-option-a-sheet",
  kneeSlide: "knee-slide",
  backflip: "backflip",
  strikerSmall: "striker-small",
  scene13: "scene13-striker",
  scene14: "scene14-striker",
  scene15: "scene15-striker",
} as const;
type SheetId = keyof typeof SHEETS;

export interface MascotHeadSheets {
  readonly head: MascotHead;
  readonly sheets: Readonly<Record<SheetId, PixelBuffer>>;
}

export function mascotHeadOf(rig: ModularSpriteRigSpec | null): MascotHead | null {
  const { head } = resolveSkinAppearance(rig);
  return head !== "human" && head !== "bear" && SHIPPED_MASCOT_HEADS.includes(head) ? head : null;
}

export const mascotSheetPath = (head: MascotHead, sheet: SheetId): string =>
  `/art/sprites/option-a/${head}/${SHEETS[sheet]}.png`;

/** All sheets or none: half a mascot would change heads between two clips. */
export async function loadMascotHead(
  head: MascotHead,
  load: (src: string) => Promise<PixelBuffer | null>
): Promise<MascotHeadSheets | null> {
  const ids = Object.keys(SHEETS) as SheetId[];
  const loaded = await Promise.all(ids.map((id) => load(mascotSheetPath(head, id))));
  if (loaded.some((sheet) => sheet === null)) return null;
  return { head, sheets: Object.fromEntries(ids.map((id, i) => [id, loaded[i]!])) as Record<SheetId, PixelBuffer> };
}

/** Every picture a skin has of its own. */
export interface SkinArt {
  readonly head: SkinHead;
  readonly mascot: MascotHeadSheets | null;
  readonly signature: SignatureSheet | null;
}

/** The skin's head if it has pictures of its own to load, else null. */
export function skinArtOf(rig: ModularSpriteRigSpec | null): SkinHead | null {
  const { head } = resolveSkinAppearance(rig);
  return mascotHeadOf(rig) ?? (SHIPPED_SIGNATURES.includes(head) ? head : null);
}

/** Null when the head cannot load. Without its poses a skin still plays, with the generic celebrations. */
export async function loadSkinArt(
  head: SkinHead,
  loadImage: (src: string) => Promise<PixelBuffer | null>
): Promise<SkinArt | null> {
  const isMascot = head !== "human" && head !== "bear";
  const [mascot, signature] = await Promise.all([
    isMascot ? loadMascotHead(head, loadImage) : null,
    SHIPPED_SIGNATURES.includes(head) ? loadSignatureSheet(head, loadImage) : null,
  ]);
  return isMascot && !mascot ? null : { head, mascot, signature };
}

/** The atlas with the mascot's pictures in place of the human striker's, and the skin's own poses. */
export function dressAtlas(
  plain: LoadedOptionAAtlasSources,
  mascot: MascotHeadSheets | null,
  signature: SignatureSheet | null = null
): LoadedOptionAAtlasSources {
  const base = signature ? { ...plain, signature } : plain;
  if (!mascot) return base;
  const { sheets } = mascot;
  return {
    ...base,
    strikerSheet: sheets.striker,
    kneeSlideSheet: base.kneeSlideSheet && sheets.kneeSlide,
    backflipSheet: base.backflipSheet && sheets.backflip,
    strikerSmall: base.strikerSmall && { ...base.strikerSmall, sheet: sheets.strikerSmall },
    mascot: { head: mascot.head, plain },
  };
}

/**
 * PB06 mascot heads. A mascot is the ordinary human striker with another head and its own skin
 * colours, baked by `scripts/bake-option-a.mjs --head <head>` into sheets with exactly the layout of
 * the human ones. So a mascot only swaps pictures: every rect, number spot and pose stays the same.
 */
import { resolveSkinAppearance, type MascotHead } from "./skinAppearance";
import type { ModularSpriteRigSpec } from "@/contracts/skins";
import type { PixelBuffer } from "./pixelArtFactory";
import type { LoadedOptionAAtlasSources } from "./optionAAtlas";

/** Heads whose sheets ship. A skin with any other head keeps the human one. */
export const SHIPPED_MASCOT_HEADS: readonly MascotHead[] = ["imp", "wildcat"];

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

/** The atlas with the mascot's pictures in place of the human striker's. */
export function dressAtlas(base: LoadedOptionAAtlasSources, mascot: MascotHeadSheets | null): LoadedOptionAAtlasSources {
  if (!mascot) return base;
  const { sheets } = mascot;
  return {
    ...base,
    strikerSheet: sheets.striker,
    kneeSlideSheet: base.kneeSlideSheet && sheets.kneeSlide,
    backflipSheet: base.backflipSheet && sheets.backflip,
    strikerSmall: base.strikerSmall && { ...base.strikerSmall, sheet: sheets.strikerSmall },
    mascot: { head: mascot.head, plain: base },
  };
}

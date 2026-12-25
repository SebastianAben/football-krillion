/** The skins as they stand and run in front of the tunnel, cut from the sheets the match already uses. */
import type { SignatureCelebrationHook } from "@/contracts/celebrations";
import type { SkinDefinition } from "@/contracts/skins";
import { stampFace, type Face } from "../stage/faceStamp";
import { mascotHeadOf, mascotSheetPath } from "../stage/mascotHeads";
import { loadImageToPixelBufferRaw, recolorOptionAFrameBuffer } from "../stage/optionAAtlas";
import { PixelBuffer } from "../stage/pixelArtFactory";
import { SIGNATURE_REGISTRY } from "../stage/signatureRegistry";
import { loadSignatureSheet, type SignatureCell } from "../stage/signatureSheet";
import { hasBeak, isBearRig, resolveSkinAppearance } from "../stage/skinAppearance";

export type FigurePx = 56 | 78 | 116;
export const RUN_FRAMES = ["run_0", "run_1", "run_2", "run_1"] as const;
const SHARED_FRAMES = ["run_0", "run_1", "run_2", "t_front"];
const CELL = 176;
/** The ground point inside a cell. */
export const ANCHOR_X = 88;
export const ANCHOR_Y = 154;
const HEAD_ORIGIN_Y = 150;
const SCENE_SHEET = "/art/sprites/option-a/scene13-striker";

export interface Figure {
  readonly art: HTMLCanvasElement;
  /** Columns of the cell that hold pixels. */
  readonly left: number;
  readonly right: number;
}

export interface CastMember {
  readonly skin: SkinDefinition;
  readonly signature: SignatureCelebrationHook | null;
  /** Null when that picture does not exist: 56 px has no celebration poses. */
  figure(frame: string, face: Face, px: FigurePx): Figure | null;
  /** The same figure as a dark shape with a one-pixel edge of light. */
  shadow(frame: string, px: FigurePx, edge: string): Figure | null;
}

type Cell = Pick<SignatureCell, "rect" | "stripeX" | "showNumber" | "numberShear" | "numberNarrow" | "nx" | "ny" | "numberMask" | "bbox" | "head" | "front">;

function canvasOf(width: number, height: number): CanvasRenderingContext2D {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext("2d")!;
}

function silhouette(source: HTMLCanvasElement, edge: string): HTMLCanvasElement {
  const { width, height } = source;
  const pixels = source.getContext("2d")!.getImageData(0, 0, width, height).data;
  const solid = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < width && y < height && pixels[(y * width + x) * 4 + 3]! > 0;
  const c = canvasOf(width, height);
  c.drawImage(source, 0, 0);
  c.globalCompositeOperation = "source-in";
  c.fillStyle = "#0A0D17";
  c.fillRect(0, 0, width, height);
  c.globalCompositeOperation = "source-over";
  c.fillStyle = edge;
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1)
      if (solid(x, y) && (!solid(x - 1, y) || !solid(x + 1, y) || !solid(x, y - 1))) c.fillRect(x, y, 1, 1);
  return c.canvas;
}

let sceneCells: Promise<Record<string, Cell>> | null = null;
function loadSceneCells(): Promise<Record<string, Cell>> {
  sceneCells ??= fetch(`${SCENE_SHEET}.json`)
    .then(async (res) => {
      if (!res.ok) throw new Error("Missing striker frame table");
      const table = (await res.json()) as { cells?: Record<string, Cell> } & Record<string, Cell>;
      return table.cells ?? table;
    })
    .catch((error: unknown) => {
      sceneCells = null;
      throw error;
    });
  return sceneCells;
}

async function loadMember(skin: SkinDefinition): Promise<CastMember> {
  const { head, celebrationFamily } = resolveSkinAppearance(skin.rig);
  const mascot = mascotHeadOf(skin.rig);
  const [cells, scene, signature] = await Promise.all([
    loadSceneCells(),
    loadImageToPixelBufferRaw(mascot ? mascotSheetPath(mascot, "scene13") : `${SCENE_SHEET}.png`),
    loadSignatureSheet(head, loadImageToPixelBufferRaw),
  ]);
  if (!scene) throw new Error(`No pictures for ${skin.name}`);
  const bear = isBearRig(skin.rig);
  const body = bear ? "bear" : "striker";
  // The whole sheet takes 11 MB once decoded. Keep the few cells the tunnel uses and let it go.
  const shared = new Map<string, { readonly sheet: PixelBuffer; readonly cell: Cell }>();
  for (const px of [56, 78, 116])
    for (const frame of SHARED_FRAMES) {
      const id = `${body}:${px}:${frame}`;
      const cell = cells[id];
      if (!cell) continue;
      const sheet = new PixelBuffer(CELL, CELL);
      sheet.blitFrom(scene, cell.rect[0], cell.rect[1], CELL, CELL, 0, 0);
      shared.set(id, { sheet, cell: { ...cell, rect: [0, 0, CELL, CELL] } });
    }
  const figures = new Map<string, Figure | null>();
  const shadows = new Map<string, Figure>();

  function cut(sheet: PixelBuffer, cell: Cell, face: Face, px: FigurePx): Figure {
    const buffer = recolorOptionAFrameBuffer(sheet, cell, CELL, skin.rig, { smallArt: px < 116 });
    if (cell.front) stampFace(buffer, ANCHOR_X + cell.head[0], HEAD_ORIGIN_Y + cell.head[1], px, face, bear, 0, hasBeak(skin.rig));
    const c = canvasOf(CELL, CELL);
    const image = c.createImageData(CELL, CELL);
    image.data.set(buffer.data);
    c.putImageData(image, 0, 0);
    return { art: c.canvas, left: cell.bbox[0], right: cell.bbox[2] };
  }

  function figure(frame: string, face: Face, px: FigurePx): Figure | null {
    const key = `${frame}:${face}:${px}`;
    if (!figures.has(key)) {
      const id = `${body}:${px}:${frame}`;
      const own = signature?.cells[id];
      const common = shared.get(id);
      figures.set(key, own ? cut(own.sheet, own, face, px) : common ? cut(common.sheet, common.cell, face, px) : null);
    }
    return figures.get(key) ?? null;
  }

  return {
    skin,
    signature: (signature && SIGNATURE_REGISTRY.get(celebrationFamily ?? "")) || null,
    figure,
    shadow(frame, px, edge) {
      const key = `${frame}:${px}:${edge}`;
      const known = shadows.get(key);
      if (known) return known;
      const source = figure(frame, "none", px);
      if (!source) return null;
      const made = { ...source, art: silhouette(source.art, edge) };
      shadows.set(key, made);
      return made;
    },
  };
}

/** Loads each skin once and keeps the newest few in memory. A pull shows at most ten. */
export function createCast(limit = 10) {
  const members = new Map<string, Promise<CastMember>>();
  return {
    load(skin: SkinDefinition): Promise<CastMember> {
      const known = members.get(skin.id);
      if (known) {
        members.delete(skin.id);
        members.set(skin.id, known);
        return known;
      }
      const loading = loadMember(skin).catch((error: unknown) => {
        members.delete(skin.id);
        throw error;
      });
      members.set(skin.id, loading);
      if (members.size > limit) members.delete(members.keys().next().value!);
      return loading;
    },
  };
}
export type Cast = ReturnType<typeof createCast>;

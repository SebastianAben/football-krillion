import { CanvasSource, Rectangle, Texture, TextureSource } from "pixi.js";
import type { GoalAnimationId } from "@/contracts/game";
import type { ModularSpriteRigSpec } from "@/contracts/skins";
import { BACKFLIP_COLS, BACKFLIP_POSES, BACKFLIP_ROWS } from "./backflip";
import { KNEE_SLIDE_FRAMES, type KneeSlideFrame, type KneeSlideLayout } from "./kneeSlide";
import { STRIKER_PX_PER_M, getBackViewTimeline } from "./backViewTimeline";
import {
  OPTION_A_STRIKER_FRAME_IDS,
  getMirroredOptionAFrameIds,
  type OptionAKeeperFrameClass,
  type OptionAKeeperFrameId,
  type OptionAStrikerFrameClass,
  type OptionAStrikerFrameId,
} from "./optionAFrameTimeline";
import {
  OPTION_A_JERSEY_CORAL_PACKED_INDEX,
  OPTION_A_SOCK_CORAL_PACKED_INDEX,
  OPTION_A_STRIKER_PALETTE_PACKED,
  buildImpactFlashBuffer,
  buildWrapTailOverlayBuffer,
  flipPixelBufferHorizontal,
  packRgbKey,
  packedRgbToHex,
} from "./optionAPixelOps";
import { KEEPER_SIZE_BUCKETS, type KeeperSizeBucket } from "./pitchProjection";
import {
  PixelBuffer,
  enforceBinaryAlpha,
  resolveBackNumberColors,
  stampPixelDigits7x9Outlined,
} from "./pixelArtFactory";
import { hasBeak, isBearRig, resolveSkinAppearance, type MascotHead } from "./skinAppearance";
import { SIGNATURE_FULL_HEIGHT, type SignatureSheet } from "./signatureSheet";
import { stampFace, type Face } from "./faceStamp";
import { buildHueShiftedKitRamp, hexToRgb } from "./stagePalette";
import {
  STRIKER_SMALL_AX,
  STRIKER_SMALL_AY,
  STRIKER_SMALL_CELL,
  STRIKER_SMALL_FRAMES,
  type StrikerSmallFrame,
  type StrikerSmallManifest,
} from "./strikerSmall";

export const OPTION_A_ASSET_PATHS = {
  kneeSlide: "/art/sprites/option-a/knee-slide.png",
  backflip: "/art/sprites/option-a/backflip.png",
  /** Outfield-NPC chip poses (owner 2026-12-20, #9 pass-in), keeper palette; layout in npcPass.ts. */
  npcPass: "/art/sprites/option-a/npc-pass.png",
  /** Rear-view outfield shot poses (PB05c S8, #2 first shooter), keeper palette; layout in npcShoot.ts. */
  npcShoot: "/art/sprites/option-a/npc-shoot.png",
  /** Small striker / bear for the hybrid #3 walk-in (PB05c S8); layout in strikerSmall.ts. */
  strikerSmall: "/art/sprites/option-a/striker-small.png",
  strikerSmallManifest: "/art/sprites/option-a/striker-small.json",
  manifest: "/art/sprites/option-a/atlas-manifest.json",
  striker: "/art/sprites/option-a/striker-option-a-sheet.png",
  bear: "/art/sprites/option-a/bear-option-a-sheet.png",
  keeper: "/art/sprites/option-a/keeper-option-a-sheet.png",
} as const;

export type OptionABodyKind = "striker" | "bear";

/**
 * Baked jersey-back decal mask around the number, in cell coordinates (§H). A set bit means the
 * pixel is shirt back (torso jersey, not a sleeve/arm in front of it). Rows are big-endian hex
 * bitfields of `w` bits, leftmost pixel = most significant bit.
 */
export interface OptionANumberMask {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly rows: readonly string[];
}

export interface OptionAFrameMeta {
  readonly i: number;
  readonly rect: readonly [x: number, y: number, w: number, h: number];
  readonly nx: number;
  readonly ny: number;
  /**
   * Baked decal visibility (§H): identical for striker and bear, false only when the back faces
   * away (backDot < 0.15), the torso is inverted (|roll| > 90°) or the decal mask hides most of it.
   * Frames with 0.15 ≤ backDot < 0.37 are the partial side-on tier (clipped cleanly by numberMask).
   */
  readonly showNumber: boolean;
  /** Chest back-normal · to-camera of the baked pose. */
  readonly backDot: number;
  readonly numberWidthScale: number;
  readonly torsoRollDeg: number;
  /** ±1 px lean of the top glyph rows (pre-mirror; mirrored frames negate it). */
  readonly numberShear: -1 | 0 | 1;
  /** Condensed 6×9 digits for a foreshortened back. */
  readonly numberNarrow: boolean;
  readonly numberMask: OptionANumberMask;
  readonly stripeX: number;
  readonly contact: { readonly cx: number; readonly cy: number } | null;
  readonly squash: readonly [number, number];
  readonly bbox: readonly [minX: number, minY: number, maxX: number, maxY: number];
  /** Striker motion class baked by the revision-spec baker (§E.4). */
  readonly cls?: OptionAStrikerFrameClass;
}

export interface OptionABodyAtlasMeta {
  readonly image: string;
  readonly ax: number;
  readonly ay: number;
  readonly frames: Readonly<Record<OptionAStrikerFrameId, OptionAFrameMeta>>;
}

export interface OptionAKeeperBucketMeta {
  readonly cellW: number;
  readonly cellH: number;
  readonly y0: number;
  readonly ax: number;
  readonly ay: number;
  readonly frames: readonly OptionAKeeperFrameId[];
  readonly rects: Readonly<Record<string, readonly [number, number, number, number]>>;
  /** Opaque bounds per frame inside its cell (used by layering tests, §F6f). */
  readonly bboxes?: Readonly<Record<string, readonly [number, number, number, number]>>;
  /** Orientation class per frame (§D.1). */
  readonly cls?: Readonly<Record<string, OptionAKeeperFrameClass>>;
}

export interface OptionAAtlasManifest {
  readonly version: 1;
  readonly kneeSlide?: KneeSlideLayout;
  readonly bakePxPerM: number;
  readonly labStrikerPixelHeight: number;
  readonly cell: number;
  readonly cols: number;
  readonly striker: OptionABodyAtlasMeta;
  readonly bear: OptionABodyAtlasMeta;
  readonly keeper: {
    readonly image: string;
    readonly cols: number;
    readonly buckets: Readonly<Record<string, OptionAKeeperBucketMeta>>;
  };
}

export interface LoadedOptionAAtlasSources {
  readonly manifest: OptionAAtlasManifest;
  readonly kneeSlideSheet?: PixelBuffer;
  readonly backflipSheet?: PixelBuffer;
  /** npc-pass.png (optional: NPC pass poses fall back to procedural art without it). */
  readonly npcPassSheet?: PixelBuffer;
  /** npc-shoot.png (optional: NPC shot poses fall back to the procedural rear art without it). */
  readonly npcShootSheet?: PixelBuffer;
  /** striker-small.png + .json (optional: hybrid #3 keeps the 116 px striker without them). */
  readonly strikerSmall?: { readonly sheet: PixelBuffer; readonly manifest: StrikerSmallManifest };
  readonly strikerSheet: PixelBuffer;
  readonly bearSheet: PixelBuffer;
  readonly keeperSheet: PixelBuffer;
  /** Set when the striker sheets above wear a mascot head; `plain` is the ordinary atlas. */
  readonly mascot?: { readonly head: MascotHead; readonly plain: LoadedOptionAAtlasSources };
  /** The equipped skin's own celebration poses. */
  readonly signature?: SignatureSheet;
}

export interface OptionAStrikerTextureSet {
  readonly body: OptionABodyKind;
  readonly cacheKey: string;
  readonly mirrored: boolean;
  readonly cell: number;
  readonly ax: number;
  readonly ay: number;
  readonly sheetSource: TextureSource;
  readonly sheetBuffer: PixelBuffer;
  /**
   * Packed frames. In a compact (mirrored) set, frames outside the packed subset are
   * `Texture.EMPTY` placeholders: renderers must bind through `getFrame`, never index this.
   */
  readonly frames: Readonly<Record<OptionAStrikerFrameId, Texture>>;
  /** True when `frameId` is packed in this set's sheet (no on-demand build needed). */
  readonly hasFrame: (frameId: OptionAStrikerFrameId) => boolean;
  /**
   * Always returns a drawable texture: the packed frame, or (safety net) a cell recolored on
   * demand and cached until `destroy()`. Never returns `Texture.EMPTY`.
   */
  readonly getFrame: (frameId: OptionAStrikerFrameId) => Texture;
  readonly getKneeSlideFrame: (id: KneeSlideFrame) => Texture | undefined;
  readonly getBackflipFrame: (index: number) => Texture | undefined;
  /** A pose of the skin's signature sheet with its face on; undefined when the skin has no such pose. */
  readonly getSignatureFrame: (frame: string, face: Face) => Texture | undefined;
  readonly getImpactFlashTexture: (frameId: OptionAStrikerFrameId) => Texture;
  readonly destroy: () => void;
}

export interface OptionAKeeperBucketTextures {
  readonly meta: OptionAKeeperBucketMeta;
  readonly frames: Readonly<Partial<Record<OptionAKeeperFrameId, Texture>>>;
}

export interface OptionAKeeperAtlasTextures {
  readonly sheetSource: TextureSource;
  readonly byBucket: Readonly<Record<KeeperSizeBucket, OptionAKeeperBucketTextures>>;
  readonly destroy: () => void;
}

export interface OptionAWrapTailTextureSet {
  readonly normal: { readonly texture: Texture; readonly anchorX: number; readonly anchorY: number };
  readonly mirrored: { readonly texture: Texture; readonly anchorX: number; readonly anchorY: number };
  readonly finesse: { readonly texture: Texture; readonly anchorX: number; readonly anchorY: number };
  readonly destroy: () => void;
}

export function isOptionAStripedKit(rig: ModularSpriteRigSpec | null): boolean {
  return resolveSkinAppearance(rig).pattern === "stripes";
}

/**
 * Dev-mode assertion (OA-2): verifies every opaque browser-decoded pixel in a
 * striker/bear sheet hits the exact §2.2 palette lookup (catches any color-space shift).
 */
export function assertOptionASheetPaletteExact(
  buf: PixelBuffer,
  label: string
): void {
  const data = buf.data;
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3] ?? 0;
    if (a !== 0 && a !== 255) {
      throw new Error(`[Option A] Non-binary alpha ${a} decoded in ${label}`);
    }
    if (a === 255) {
      const packed = packRgbKey(data[i]!, data[i + 1]!, data[i + 2]!);
      if (!OPTION_A_STRIKER_PALETTE_PACKED.has(packed)) {
        throw new Error(
          `[Option A] Color-space drift or off-palette pixel ${packedRgbToHex(packed)} decoded in ${label}`
        );
      }
    }
  }
}

/**
 * Decodes a frame's decal mask into a cell-space predicate. On mirrored frames the mask is
 * flipped with the pixels (x' = cell - 1 - x) while the digits themselves stay unflipped.
 */
export function buildOptionANumberMaskClip(
  frameMeta: Pick<OptionAFrameMeta, "numberMask">,
  cell: number,
  mirrored: boolean
): (x: number, y: number) => boolean {
  const { x: mx, y: my, w, h, rows } = frameMeta.numberMask;
  const bits = new Uint8Array(w * h);
  for (let r = 0; r < h; r += 1) {
    const hex = rows[r] ?? "";
    // Right-aligned w-bit word: the last hex digit holds the rightmost 4 pixels.
    for (let c = 0; c < w; c += 1) {
      const bitFromRight = w - 1 - c;
      const nibble = parseInt(hex.charAt(hex.length - 1 - (bitFromRight >> 2)) || "0", 16);
      bits[r * w + c] = (nibble >> (bitFromRight & 3)) & 1;
    }
  }
  return (x, y) => {
    const sx = mirrored ? cell - 1 - x : x;
    const lx = sx - mx;
    const ly = y - my;
    return lx >= 0 && lx < w && ly >= 0 && ly < h && bits[ly * w + lx] === 1;
  };
}

/**
 * Pure PixelBuffer recolor + optional pixel-mirror + unflipped 7x9 back number
 * stamping for a single Option A striker/bear cell (unit-testable in pure Node!).
 */
export function recolorOptionAFrameBuffer(
  sheet: PixelBuffer,
  frameMeta: Pick<OptionAFrameMeta, "rect" | "stripeX"> & (
    | { showNumber: false }
    | Pick<OptionAFrameMeta, "showNumber" | "numberShear" | "numberNarrow" | "nx" | "ny" | "numberMask">
  ),
  cell: number,
  rig: ModularSpriteRigSpec | null,
  options: {
    readonly mirrored?: boolean;
    readonly includeBackNumber?: boolean;
    /** Small striker art: 3 px kit stripes and 5x7 digits instead of 4 px and 7x9. */
    readonly smallArt?: boolean;
  } = {}
): PixelBuffer {
  const mirrored = options.mirrored === true;
  const stripePx = options.smallArt ? 3 : 4;
  const includeBackNumber = options.includeBackNumber !== false;
  const [rx, ry] = frameMeta.rect;

  // 1. Extract frame cell (and pixel-flip if mirrored BEFORE stripes & number stamping!)
  let cellBuf = new PixelBuffer(cell, cell);
  cellBuf.blitFrom(sheet, rx, ry, cell, cell, 0, 0);
  if (mirrored) {
    cellBuf = flipPixelBufferHorizontal(cellBuf);
  }
  enforceBinaryAlpha(cellBuf);

  const stripeX = mirrored ? cell - 1 - frameMeta.stripeX : frameMeta.stripeX;

  // 2. Exact-hex jersey & sock coral swap (spec §2.3)
  if (rig) {
    const primaryRgb = buildHueShiftedKitRamp(rig.jerseyPrimaryHex).map(hexToRgb);
    const secondaryRgb = buildHueShiftedKitRamp(rig.jerseySecondaryHex).map(hexToRgb);
    const stripedKit = isOptionAStripedKit(rig);

    const data = cellBuf.data;
    for (let y = 0; y < cell; y += 1) {
      for (let x = 0; x < cell; x += 1) {
        const idx = (y * cell + x) * 4;
        if ((data[idx + 3] ?? 0) < 128) continue;
        const packed = packRgbKey(data[idx]!, data[idx + 1]!, data[idx + 2]!);

        const jerseyBand = OPTION_A_JERSEY_CORAL_PACKED_INDEX.get(packed);
        if (jerseyBand !== undefined) {
          const useSecondary =
            stripedKit && (((Math.floor((x - stripeX) / stripePx) % 2) + 2) % 2) === 1;
          const col = (useSecondary ? secondaryRgb : primaryRgb)[jerseyBand]!;
          data[idx] = col.r;
          data[idx + 1] = col.g;
          data[idx + 2] = col.b;
          data[idx + 3] = 255;
          continue;
        }

        const sockBand = OPTION_A_SOCK_CORAL_PACKED_INDEX.get(packed);
        if (sockBand !== undefined) {
          // Socks ALWAYS use primaryRamp (NEVER vertical stripes!)
          const col = primaryRgb[sockBand]!;
          data[idx] = col.r;
          data[idx + 1] = col.g;
          data[idx + 2] = col.b;
          data[idx + 3] = 255;
        }
      }
    }

    // 3. Stamp crisp UNFLIPPED back number AFTER any horizontal mirror (§2.4), as a decal:
    //    clipped to the baked shirt-back mask so arms and sleeves occlude it (§H).
    if (includeBackNumber && frameMeta.showNumber && rig.jerseyNumber !== null) {
      const { inkHex, outlineHex } = resolveBackNumberColors(rig);
      const shear = (mirrored ? -frameMeta.numberShear : frameMeta.numberShear) as -1 | 0 | 1;
      stampPixelDigits7x9Outlined(
        cellBuf,
        mirrored ? cell - 1 - frameMeta.nx : frameMeta.nx,
        frameMeta.ny,
        String(rig.jerseyNumber),
        inkHex,
        outlineHex,
        {
          small: options.smallArt,
          narrow: frameMeta.numberNarrow,
          shear,
          clip: buildOptionANumberMaskClip(frameMeta, cell, mirrored),
        }
      );
    }
  }

  enforceBinaryAlpha(cellBuf);
  return cellBuf;
}

/**
 * Pure PixelBuffer recolor of an entire Option A striker/bear sheet (75 frames).
 */
export function recolorOptionASheetBuffer(
  sheet: PixelBuffer,
  manifest: OptionAAtlasManifest,
  body: OptionABodyKind,
  rig: ModularSpriteRigSpec | null,
  options: { readonly mirrored?: boolean; readonly includeBackNumber?: boolean } = {}
): PixelBuffer {
  const bodyMeta = body === "bear" ? manifest.bear : manifest.striker;
  const out = new PixelBuffer(sheet.width, sheet.height);
  for (const frameId of OPTION_A_STRIKER_FRAME_IDS) {
    const meta = bodyMeta.frames[frameId];
    const recoloredCell = recolorOptionAFrameBuffer(
      sheet,
      meta,
      manifest.cell,
      rig,
      options
    );
    out.blitFrom(
      recoloredCell,
      0,
      0,
      manifest.cell,
      manifest.cell,
      meta.rect[0],
      meta.rect[1]
    );
  }
  enforceBinaryAlpha(out);
  return out;
}

export function buildOptionAStrikerCacheKey(
  body: OptionABodyKind,
  rig: ModularSpriteRigSpec | null,
  mirrored: boolean
): string {
  if (!rig) {
    return `${body}|default|none|${mirrored ? "m" : "n"}`;
  }
  return [
    body,
    rig.jerseyLayer,
    rig.jerseyPrimaryHex.toUpperCase(),
    rig.jerseySecondaryHex.toUpperCase(),
    rig.jerseyNumber === null ? "null" : String(rig.jerseyNumber),
    mirrored ? "m" : "n",
  ].join("|");
}

const reportedMissingOptionAFrames = new Set<string>();

/**
 * Dev-only, once per (cache key, frame): a renderer asked for a frame the compact sheet did not
 * pack. The frame is built on demand so the striker never vanishes, but the packed subset
 * (`getMirroredOptionAFrameIds`) is missing an entry and should be fixed.
 */
function reportMissingOptionAFrame(cacheKey: string, frameId: OptionAStrikerFrameId): void {
  if (process.env.NODE_ENV === "production") return;
  const key = `${cacheKey}#${frameId}`;
  if (reportedMissingOptionAFrames.has(key)) return;
  reportedMissingOptionAFrames.add(key);
  console.error(
    `[optionAAtlas] Frame "${frameId}" is not packed in texture set "${cacheKey}"; built on demand. ` +
      "Add it to getMirroredOptionAFrameIds()."
  );
}

/**
 * Builds a PixiJS v8 Texture set for a single `(body, kit, jerseyNumber, mirrored)` key
 * backed by a single nearest-neighbor sheet TextureSource + frame sub-Textures.
 * When `frameIds` is provided, only those cells are recolored and packed into a compact sheet.
 */
export function buildOptionAStrikerTextureSet(
  sources: LoadedOptionAAtlasSources,
  body: OptionABodyKind,
  rig: ModularSpriteRigSpec | null,
  mirrored: boolean,
  options: { readonly frameIds?: readonly OptionAStrikerFrameId[] } = {}
): OptionAStrikerTextureSet {
  TextureSource.defaultOptions.scaleMode = "nearest";

  const rawSheet = body === "bear" ? sources.bearSheet : sources.strikerSheet;
  const bodyMeta = body === "bear" ? sources.manifest.bear : sources.manifest.striker;
  const cell = sources.manifest.cell;
  const cacheKey = buildOptionAStrikerCacheKey(body, rig, mirrored);

  const subset = options.frameIds;
  const frameRects = new Map<
    OptionAStrikerFrameId,
    readonly [number, number, number, number]
  >();
  let sheetBuffer: PixelBuffer;

  if (subset && subset.length > 0 && subset.length < OPTION_A_STRIKER_FRAME_IDS.length) {
    const compactWidth = cell * subset.length;
    sheetBuffer = new PixelBuffer(compactWidth, cell);
    for (let i = 0; i < subset.length; i += 1) {
      const frameId = subset[i]!;
      const meta = bodyMeta.frames[frameId];
      const recoloredCell = recolorOptionAFrameBuffer(rawSheet, meta, cell, rig, {
        mirrored,
        includeBackNumber: true,
      });
      const dx = i * cell;
      sheetBuffer.blitFrom(recoloredCell, 0, 0, cell, cell, dx, 0);
      frameRects.set(frameId, [dx, 0, cell, cell]);
    }
    enforceBinaryAlpha(sheetBuffer);
  } else {
    sheetBuffer = recolorOptionASheetBuffer(rawSheet, sources.manifest, body, rig, {
      mirrored,
      includeBackNumber: true,
    });
    for (const frameId of OPTION_A_STRIKER_FRAME_IDS) {
      frameRects.set(frameId, bodyMeta.frames[frameId].rect);
    }
  }

  const sheetSource = new CanvasSource({
    resource: sheetBuffer.toCanvas(),
    scaleMode: "nearest",
    resolution: 1,
  });

  const frames = {} as Record<OptionAStrikerFrameId, Texture>;
  const ownedSubTextures: Texture[] = [];
  for (const frameId of OPTION_A_STRIKER_FRAME_IDS) {
    const rect = frameRects.get(frameId);
    if (rect) {
      const tex = new Texture({
        source: sheetSource,
        frame: new Rectangle(rect[0], rect[1], rect[2], rect[3]),
      });
      frames[frameId] = tex;
      ownedSubTextures.push(tex);
    } else {
      frames[frameId] = Texture.EMPTY;
    }
  }

  const onDemandCache = new Map<OptionAStrikerFrameId, Texture>();
  const hasFrame = (frameId: OptionAStrikerFrameId): boolean => frameRects.has(frameId);
  const getFrame = (frameId: OptionAStrikerFrameId): Texture => {
    if (frameRects.has(frameId)) {
      return frames[frameId];
    }
    const existing = onDemandCache.get(frameId);
    if (existing) return existing;
    reportMissingOptionAFrame(cacheKey, frameId);
    const recoloredCell = recolorOptionAFrameBuffer(
      rawSheet,
      bodyMeta.frames[frameId],
      cell,
      rig,
      { mirrored, includeBackNumber: true }
    );
    const tex = recoloredCell.toTexture();
    onDemandCache.set(frameId, tex);
    return tex;
  };

  // Only the unmirrored #10 celebration needs this extra sheet. Recolour once
  // per kit and share one nearest-neighbour source across the entire turn.
  let flipSource: CanvasSource | undefined;
  const flipFrames: Texture[] = [];
  const getBackflipFrame = (index: number) => {
    const sheet = sources.backflipSheet;
    if (!sheet || mirrored) return undefined;
    if (!flipSource) {
      const y0 = body === "bear" ? BACKFLIP_ROWS * cell : 0;
      const strip = new PixelBuffer(BACKFLIP_COLS * cell, BACKFLIP_ROWS * cell);
      for (let i = 0; i < BACKFLIP_POSES.length; i++) {
        const x = (i % BACKFLIP_COLS) * cell;
        const y = Math.floor(i / BACKFLIP_COLS) * cell;
        const pose = recolorOptionAFrameBuffer(sheet, {
          rect: [x, y0 + y, cell, cell], stripeX: bodyMeta.ax, showNumber: false,
        }, cell, rig);
        strip.blitFrom(pose, 0, 0, cell, cell, x, y);
      }
      flipSource = new CanvasSource({ resource: strip.toCanvas(), scaleMode: "nearest", resolution: 1 });
      for (let i = 0; i < BACKFLIP_POSES.length; i++) {
        const frame = new Rectangle((i % BACKFLIP_COLS) * cell, Math.floor(i / BACKFLIP_COLS) * cell, cell, cell);
        flipFrames.push(new Texture({ source: flipSource, frame }));
      }
    }
    return flipFrames[index];
  };

  // One native-resolution strip per equipped kit and direction, shared by #7–9.
  let slideSource: CanvasSource | undefined;
  const slideFrames = new Map<KneeSlideFrame, Texture>();
  const getKneeSlideFrame = (id: KneeSlideFrame) => {
    const sheet = sources.kneeSlideSheet;
    const row = sources.manifest.kneeSlide?.[body];
    if (!sheet || !row) return undefined;
    if (!slideSource) {
      const strip = new PixelBuffer(KNEE_SLIDE_FRAMES.length * cell, cell);
      const y = body === "bear" ? cell : 0;
      for (const [i, key] of KNEE_SLIDE_FRAMES.entries()) {
        const x = i * cell;
        const pose = recolorOptionAFrameBuffer(sheet, {
          ...row[key], rect: [x, y, cell, cell], stripeX: row[key].nx, showNumber: true, numberShear: 0,
        }, cell, rig, { mirrored });
        strip.blitFrom(pose, 0, 0, cell, cell, x, 0);
      }
      slideSource = new CanvasSource({ resource: strip.toCanvas(), scaleMode: "nearest", resolution: 1 });
      for (const [i, key] of KNEE_SLIDE_FRAMES.entries()) {
        const frame = new Rectangle(i * cell, 0, cell, cell);
        slideFrames.set(key, new Texture({ source: slideSource, frame }));
      }
    }
    return slideFrames.get(id);
  };

  const signatureFrames = new Map<string, Texture>();
  const getSignatureFrame = (frame: string, face: Face) => {
    const meta = sources.signature?.cells[`${body}:${SIGNATURE_FULL_HEIGHT}:${frame}`];
    if (!meta?.sheet || mirrored) return undefined;
    const key = `${frame}:${face}`;
    let tex = signatureFrames.get(key);
    if (!tex) {
      const pose = recolorOptionAFrameBuffer(meta.sheet, meta, cell, rig);
      if (meta.front) {
        stampFace(pose, bodyMeta.ax + meta.head[0], bodyMeta.ay + meta.head[1], SIGNATURE_FULL_HEIGHT, face, body === "bear", 0, hasBeak(rig));
      }
      tex = pose.toTexture();
      signatureFrames.set(key, tex);
    }
    return tex;
  };

  const flashCache = new Map<OptionAStrikerFrameId, Texture>();
  const getImpactFlashTexture = (frameId: OptionAStrikerFrameId): Texture => {
    const existing = flashCache.get(frameId);
    if (existing) return existing;

    const rect = frameRects.get(frameId);
    const cellBuf = new PixelBuffer(cell, cell);
    if (rect) {
      cellBuf.blitFrom(sheetBuffer, rect[0], rect[1], cell, cell, 0, 0);
    } else {
      const recoloredCell = recolorOptionAFrameBuffer(
        rawSheet,
        bodyMeta.frames[frameId],
        cell,
        rig,
        { mirrored, includeBackNumber: true }
      );
      cellBuf.blitFrom(recoloredCell, 0, 0, cell, cell, 0, 0);
    }
    const flashBuf = buildImpactFlashBuffer(cellBuf);
    const tex = flashBuf.toTexture();
    flashCache.set(frameId, tex);
    return tex;
  };

  return {
    body,
    cacheKey,
    mirrored,
    cell,
    ax: bodyMeta.ax,
    ay: bodyMeta.ay,
    sheetSource,
    sheetBuffer,
    frames,
    hasFrame,
    getFrame,
    getBackflipFrame,
    getSignatureFrame,
    getKneeSlideFrame,
    getImpactFlashTexture,
    destroy: () => {
      for (const tex of slideFrames.values()) tex.destroy(false);
      slideSource?.destroy();
      for (const tex of signatureFrames.values()) tex.destroy(true);
      signatureFrames.clear();
      for (const tex of flipFrames) tex.destroy(false);
      flipSource?.destroy();
      for (const tex of flashCache.values()) {
        tex.destroy(true);
      }
      flashCache.clear();
      for (const tex of onDemandCache.values()) {
        tex.destroy(true);
      }
      onDemandCache.clear();
      for (const tex of ownedSubTextures) {
        tex.destroy(false);
      }
      sheetSource.destroy();
    },
  };
}

/** Kit-recoloured small striker frames (hybrid #3), one strip per body and kit. Never mirrored. */
export interface OptionAStrikerSmallTextureSet {
  readonly cell: number;
  readonly ax: number;
  readonly ay: number;
  readonly getFrame: (frameId: StrikerSmallFrame) => Texture;
  readonly destroy: () => void;
}

/** The whole strip recoloured in the equipped kit (pure). */
export function recolorStrikerSmallStrip(
  small: NonNullable<LoadedOptionAAtlasSources["strikerSmall"]>,
  body: OptionABodyKind,
  rig: ModularSpriteRigSpec | null
): PixelBuffer {
  const strip = new PixelBuffer(STRIKER_SMALL_FRAMES.length * STRIKER_SMALL_CELL, STRIKER_SMALL_CELL);
  STRIKER_SMALL_FRAMES.forEach((frameId, i) => {
    const pose = recolorOptionAFrameBuffer(small.sheet, small.manifest[body][frameId], STRIKER_SMALL_CELL, rig, { smallArt: true });
    strip.blitFrom(pose, 0, 0, STRIKER_SMALL_CELL, STRIKER_SMALL_CELL, i * STRIKER_SMALL_CELL, 0);
  });
  return strip;
}

function buildOptionAStrikerSmallTextureSet(
  small: NonNullable<LoadedOptionAAtlasSources["strikerSmall"]>,
  body: OptionABodyKind,
  rig: ModularSpriteRigSpec | null
): OptionAStrikerSmallTextureSet {
  const cell = STRIKER_SMALL_CELL;
  const source = new CanvasSource({
    resource: recolorStrikerSmallStrip(small, body, rig).toCanvas(), scaleMode: "nearest", resolution: 1,
  });
  const frames = new Map(STRIKER_SMALL_FRAMES.map((frameId, i) =>
    [frameId, new Texture({ source, frame: new Rectangle(i * cell, 0, cell, cell) })] as const));
  return {
    cell, ax: STRIKER_SMALL_AX, ay: STRIKER_SMALL_AY,
    getFrame: (frameId) => frames.get(frameId)!,
    destroy: () => {
      for (const tex of frames.values()) tex.destroy(false);
      source.destroy();
    },
  };
}

/**
 * Lazy kit-recolor cache (OA-7: zero per-frame texture rebuilds; destroy on kit change or teardown).
 */
export class OptionAStrikerTextureCache {
  private sources: LoadedOptionAAtlasSources;
  private readonly entries = new Map<string, OptionAStrikerTextureSet>();
  private readonly smallEntries = new Map<string, OptionAStrikerSmallTextureSet>();

  constructor(sources: LoadedOptionAAtlasSources) {
    this.sources = sources;
  }

  /** New striker pictures (a mascot head). Sets built from the old ones leave with `clearForKitChange`. */
  setSources(sources: LoadedOptionAAtlasSources): void {
    this.sources = sources;
  }

  private keyOf(rig: ModularSpriteRigSpec | null, mirrored: boolean): string {
    const key = buildOptionAStrikerCacheKey(isBearRig(rig) ? "bear" : "striker", rig, mirrored);
    const { mascot, signature } = this.sources;
    return `${key}${mascot ? `|${mascot.head}` : ""}${signature ? "|sig" : ""}`;
  }

  has(rig: ModularSpriteRigSpec | null, mirrored: boolean): boolean {
    return this.entries.has(this.keyOf(rig, mirrored));
  }

  getOrBuild(
    rig: ModularSpriteRigSpec | null,
    mirrored: boolean
  ): OptionAStrikerTextureSet {
    const body: OptionABodyKind = isBearRig(rig) ? "bear" : "striker";
    const key = this.keyOf(rig, mirrored);
    const cached = this.entries.get(key);
    if (cached) {
      return cached;
    }
    const built = buildOptionAStrikerTextureSet(
      this.sources,
      body,
      rig,
      mirrored,
      mirrored ? { frameIds: getMirroredOptionAFrameIds() } : undefined
    );
    this.entries.set(key, built);
    return built;
  }

  /** The small set in the equipped kit, or null when its sheet is not loaded. */
  getOrBuildSmall(rig: ModularSpriteRigSpec | null): OptionAStrikerSmallTextureSet | null {
    const small = this.sources.strikerSmall;
    if (!small) return null;
    const body: OptionABodyKind = isBearRig(rig) ? "bear" : "striker";
    const key = this.keyOf(rig, false);
    let set = this.smallEntries.get(key);
    if (!set) {
      set = buildOptionAStrikerSmallTextureSet(small, body, rig);
      this.smallEntries.set(key, set);
    }
    return set;
  }

  get size(): number {
    return this.entries.size;
  }

  clearForKitChange(activeRig: ModularSpriteRigSpec | null): void {
    const keepNormal = this.keyOf(activeRig, false);
    const keepMirror = this.keyOf(activeRig, true);
    for (const [key, entry] of this.entries) {
      if (key !== keepNormal && key !== keepMirror) {
        entry.destroy();
        this.entries.delete(key);
      }
    }
    for (const [key, entry] of this.smallEntries) {
      if (key !== keepNormal) {
        entry.destroy();
        this.smallEntries.delete(key);
      }
    }
  }

  destroy(): void {
    for (const entry of this.entries.values()) {
      entry.destroy();
    }
    this.entries.clear();
    for (const entry of this.smallEntries.values()) entry.destroy();
    this.smallEntries.clear();
  }
}

export function buildOptionAKeeperAtlasTextures(
  sources: LoadedOptionAAtlasSources
): OptionAKeeperAtlasTextures {
  TextureSource.defaultOptions.scaleMode = "nearest";

  const sheetSource = new CanvasSource({
    resource: sources.keeperSheet.toCanvas(),
    scaleMode: "nearest",
    resolution: 1,
  });

  const byBucket = {} as Record<KeeperSizeBucket, OptionAKeeperBucketTextures>;
  for (const bucket of KEEPER_SIZE_BUCKETS) {
    const meta = sources.manifest.keeper.buckets[String(bucket)];
    if (!meta) {
      throw new Error(`Missing Option A keeper bucket ${bucket} in atlas-manifest.json`);
    }
    const frames: Partial<Record<OptionAKeeperFrameId, Texture>> = {};
    for (const frameId of meta.frames) {
      const rect = meta.rects[frameId];
      if (!rect) continue;
      frames[frameId] = new Texture({
        source: sheetSource,
        frame: new Rectangle(rect[0], rect[1], rect[2], rect[3]),
      });
    }
    byBucket[bucket] = { meta, frames };
  }

  return {
    sheetSource,
    byBucket,
    destroy: () => {
      for (const bucket of KEEPER_SIZE_BUCKETS) {
        for (const tex of Object.values(byBucket[bucket].frames)) {
          tex?.destroy(false);
        }
      }
      sheetSource.destroy();
    },
  };
}

export function buildOptionAWrapTailTextures(): OptionAWrapTailTextureSet {
  TextureSource.defaultOptions.scaleMode = "nearest";
  const normal = buildWrapTailOverlayBuffer(96, { radius: 24, mirrored: false });
  const mirrored = buildWrapTailOverlayBuffer(96, { radius: 24, mirrored: true });
  const finesse = buildWrapTailOverlayBuffer(64, { radius: 14, mirrored: false });

  const normalTex = normal.buffer.toTexture();
  const mirroredTex = mirrored.buffer.toTexture();
  const finesseTex = finesse.buffer.toTexture();

  return {
    normal: { texture: normalTex, anchorX: normal.anchorX, anchorY: normal.anchorY },
    mirrored: { texture: mirroredTex, anchorX: mirrored.anchorX, anchorY: mirrored.anchorY },
    finesse: { texture: finesseTex, anchorX: finesse.anchorX, anchorY: finesse.anchorY },
    destroy: () => {
      normalTex.destroy(true);
      mirroredTex.destroy(true);
      finesseTex.destroy(true);
    },
  };
}

const AIRBORNE_LIFTS_CACHE = new WeakMap<
  OptionAAtlasManifest,
  Partial<
    Record<
      OptionABodyKind,
      { readonly headerContactLiftM: number; readonly bicycleContactLiftM: number }
    >
  >
>();

/**
 * Solves exact contact-frame vertical lift in metres for airborne contact animations
 * (`inside_box_acrobatic_header_chip` and `screamer_bicycle_scorpion_kick`, §4.2)
 * so the contact point (forehead / overhead boot) + lift hits the ball start within ±1px!
 * Memoized per `(manifest, body)`.
 */
export function solveOptionAAirborneContactLifts(
  manifest: OptionAAtlasManifest,
  body: OptionABodyKind
): { readonly headerContactLiftM: number; readonly bicycleContactLiftM: number } {
  let byBody = AIRBORNE_LIFTS_CACHE.get(manifest);
  const cached = byBody?.[body];
  if (cached) {
    return cached;
  }

  const bodyMeta = body === "bear" ? manifest.bear : manifest.striker;

  const solveFor = (
    animId: GoalAnimationId,
    frameId: OptionAStrikerFrameId,
    fallbackM: number
  ): number => {
    const contact = bodyMeta.frames[frameId].contact;
    if (!contact) return fallbackM;
    const timeline = getBackViewTimeline(animId, body);
    const ballYM = timeline.ballStart.yM;
    // Screen height above ground anchor: ballScreenDy = round(ballYM * STRIKER_PX_PER_M)
    // Sprite contact height above ground anchor: ay - contact.cy
    const solvedLiftPx = ballYM * STRIKER_PX_PER_M - (bodyMeta.ay - contact.cy);
    return Math.max(0, solvedLiftPx / STRIKER_PX_PER_M);
  };

  const result = {
    headerContactLiftM: solveFor(
      "inside_box_acrobatic_header_chip",
      "header_strike_smear_clean",
      0.12
    ),
    bicycleContactLiftM: solveFor(
      "screamer_bicycle_scorpion_kick",
      "bicycle_contact",
      0.46
    ),
  };

  if (!byBody) {
    byBody = {};
    AIRBORNE_LIFTS_CACHE.set(manifest, byBody);
  }
  byBody[body] = result;
  return result;
}

export async function loadImageToPixelBufferRaw(src: string): Promise<PixelBuffer | null> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return null;
  }
  return new Promise<PixelBuffer | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => {
      try {
        const w = img.naturalWidth;
        const h = img.naturalHeight;
        if (!w || !h) {
          resolve(null);
          return;
        }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, 0, 0, w, h);
        const imageData = ctx.getImageData(0, 0, w, h);
        resolve(new PixelBuffer(w, h, imageData.data));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** Optional sheet: any failure only means #3 keeps the 116 px striker. */
async function loadStrikerSmallManifest(): Promise<StrikerSmallManifest | null> {
  try {
    const res = await fetch(OPTION_A_ASSET_PATHS.strikerSmallManifest);
    const manifest = res.ok ? ((await res.json()) as StrikerSmallManifest) : null;
    return manifest?.version === 1 && manifest.striker && manifest.bear ? manifest : null;
  } catch {
    return null;
  }
}

/**
 * Loads `atlas-manifest.json` and all Option A static quantized PNG sheets
 * with `TextureSource.defaultOptions.scaleMode = "nearest"`.
 */
export async function loadOptionAAtlasSources(): Promise<LoadedOptionAAtlasSources | null> {
  if (typeof window === "undefined" || typeof fetch !== "function") {
    return null;
  }
  TextureSource.defaultOptions.scaleMode = "nearest";

  try {
    const [manifestRes, strikerSheet, bearSheet, keeperSheet, backflipSheet, kneeSlideSheet, npcPassSheet, npcShootSheet, strikerSmallSheet, strikerSmallManifest] = await Promise.all([
      fetch(OPTION_A_ASSET_PATHS.manifest),
      loadImageToPixelBufferRaw(OPTION_A_ASSET_PATHS.striker),
      loadImageToPixelBufferRaw(OPTION_A_ASSET_PATHS.bear),
      loadImageToPixelBufferRaw(OPTION_A_ASSET_PATHS.keeper),
      loadImageToPixelBufferRaw(OPTION_A_ASSET_PATHS.backflip),
      loadImageToPixelBufferRaw(OPTION_A_ASSET_PATHS.kneeSlide),
      loadImageToPixelBufferRaw(OPTION_A_ASSET_PATHS.npcPass),
      loadImageToPixelBufferRaw(OPTION_A_ASSET_PATHS.npcShoot),
      loadImageToPixelBufferRaw(OPTION_A_ASSET_PATHS.strikerSmall),
      loadStrikerSmallManifest(),
    ]);

    if (!manifestRes.ok || !strikerSheet || !bearSheet || !keeperSheet) {
      return null;
    }

    const manifest = (await manifestRes.json()) as OptionAAtlasManifest;
    if (manifest.version !== 1 || !manifest.striker || !manifest.bear || !manifest.keeper) {
      return null;
    }

    if (process.env.NODE_ENV !== "production") {
      assertOptionASheetPaletteExact(strikerSheet, "striker-option-a-sheet.png");
      assertOptionASheetPaletteExact(bearSheet, "bear-option-a-sheet.png");
      if (kneeSlideSheet) assertOptionASheetPaletteExact(kneeSlideSheet, "knee-slide.png");
      if (backflipSheet) assertOptionASheetPaletteExact(backflipSheet, "backflip.png");
      if (strikerSmallSheet) assertOptionASheetPaletteExact(strikerSmallSheet, "striker-small.png");
    }

    return {
      manifest,
      backflipSheet: backflipSheet ?? undefined,
      kneeSlideSheet: kneeSlideSheet ?? undefined,
      npcPassSheet: npcPassSheet ?? undefined,
      npcShootSheet: npcShootSheet ?? undefined,
      strikerSmall: strikerSmallSheet && strikerSmallManifest ? { sheet: strikerSmallSheet, manifest: strikerSmallManifest } : undefined,
      strikerSheet,
      bearSheet,
      keeperSheet,
    };
  } catch {
    return null;
  }
}

export * from "./optionAFrameTimeline";
export * from "./optionAPixelOps";

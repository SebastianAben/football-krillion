import { APRON_ROWS, PORTAL_ROWS, type TunnelShape } from "./art";

export interface TunnelView {
  /** CSS size of the canvas. */
  readonly width: number;
  readonly height: number;
  readonly dpr: number;
  /** CSS pixels at each edge that something else covers. */
  readonly inset?: { readonly top?: number; readonly right?: number; readonly bottom?: number };
}

/** What a scene needs around the point where the players stand, in art pixels. */
interface Room {
  readonly above: number;
  readonly below: number;
  readonly half: number;
  readonly maxHeight: number;
  readonly maxHalfWidth: number;
}

export type SceneKind = "cast" | "reveal" | "photo";

const FRAME_ROWS = APRON_ROWS + PORTAL_ROWS + 2;
const ROOMS: Readonly<Record<SceneKind, Room>> = {
  cast: { above: FRAME_ROWS + 98, below: 18, half: 86, maxHeight: 136, maxHalfWidth: 80 },
  reveal: { above: FRAME_ROWS + 98, below: 28, half: 61, maxHeight: 112, maxHalfWidth: 76 },
  photo: { above: FRAME_ROWS + 92, below: 10, half: 97, maxHeight: 104, maxHalfWidth: 86 },
};
/** A low box, such as the top of a phone screen: smaller players instead of smaller pixels. */
const LOW_CAST: Room = { ...ROOMS.cast, above: FRAME_ROWS + 62, below: 5 };
const LOW_BOX = 420;

export interface TunnelLayout extends TunnelShape {
  /** Device pixels per art pixel, always whole. */
  readonly scale: number;
  readonly low: boolean;
}

export function layoutTunnel(kind: SceneKind, { width, height, dpr, inset = {} }: TunnelView): TunnelLayout {
  const { top = 0, right = 0, bottom = 0 } = inset;
  const freeW = Math.max(1, (width - right) * dpr);
  const freeH = Math.max(1, (height - top - bottom) * dpr);
  const low = kind === "cast" && height < LOW_BOX;
  const room = low ? LOW_CAST : ROOMS[kind];
  const scale = Math.max(1, Math.min(
    Math.floor(freeH / (room.above + room.below)),
    Math.floor(freeW / (2 * room.half)),
  ));
  const w = Math.ceil((width * dpr) / scale);
  const h = Math.ceil((height * dpr) / scale);
  const feet = h - Math.round((bottom * dpr) / scale) - room.below;
  const ht = Math.max(56, Math.min(room.maxHeight, feet - Math.ceil((top * dpr) / scale) - FRAME_ROWS));
  const hw = Math.max(40, Math.min(room.maxHalfWidth, Math.floor(freeW / scale / 2) - 14));
  return { scale, w, h, cx: Math.round(freeW / scale / 2), feet, hw, ht, low };
}

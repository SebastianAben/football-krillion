import { PIXEL_FONT_5X7_BOLD as digits } from "../stage/pixelArtFactory";
import type { SkinDefinition } from "@/contracts/skins";
import { hasBeak, isBearRig, resolveSkinAppearance } from "../stage/skinAppearance";
import { buildHueShiftedKitRamp, hexToRgb } from "../stage/stagePalette";
import {
  OPTION_A_JERSEY_CORAL_PACKED_INDEX as kit,
  OPTION_A_SOCK_CORAL_PACKED_INDEX as sock,
  packRgbKey,
} from "../stage/optionAPixelOps";
export type Skin = SkinDefinition;
export function surface(width: number, height: number) {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  return c.getContext("2d")!;
}
export function palette({ rig }: Skin) {
  const p = buildHueShiftedKitRamp(rig.jerseyPrimaryHex),
    s = buildHueShiftedKitRamp(rig.jerseySecondaryHex);
  const stripes = resolveSkinAppearance(rig).pattern === "stripes";
  return (dx: number) => (stripes && Math.floor(dx / 4) & 1 ? s : p);
}
export const isBear = (skin: Skin) => isBearRig(skin.rig);
export type Frames = Record<
  string,
  { x: number; y: number; head: number; brow: number; stripe: number }
>;
export function figure(
  frames: Frames,
  sheet: HTMLImageElement,
  skin: Skin,
  pose: string,
  blink = false,
  grin = false,
) {
  const bear = isBear(skin);
  const key = (bear ? "bear-" : "human-") + pose;
  const f = frames[key]!;
  const c = surface(128, 150);
  c.drawImage(sheet, f.x, f.y, 128, 150, 0, 0, 128, 150);
  const img = c.getImageData(0, 0, 128, 150),
    d = img.data,
    colors = palette(skin);
  const primary = colors(0).map(hexToRgb),
    secondary = colors(-1).map(hexToRgb);
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const rgb = packRgbKey(d[i]!, d[i + 1]!, d[i + 2]!),
      band = kit.get(rgb),
      tone = band ?? sock.get(rgb);
    if (tone === undefined) continue;
    const stripe =
      band !== undefined && Math.floor((((i / 4) % 128) - f.stripe) / 4) & 1;
    const { r, g, b } = (stripe ? secondary : primary)[tone]!;
    d[i] = r;
    d[i + 1] = g;
    d[i + 2] = b;
  }
  c.putImageData(img, 0, 0);
  const down = [
    "down",
    "pull",
    "tug",
    "nod",
    "look",
    "bend",
    "gather",
    "reach",
    "glance",
  ].includes(pose);
  const dip = down ? Math.min(4, Math.round((f.brow - 37) / 4)) : 0;
  const x = f.head - 1 + Math.floor(dip / 2),
    y = f.brow + (bear ? -4 : 1) - dip;
  const ink = "#101529",
    white = "#fffef7";
  function dot(dx: number, dy: number, w: number, h: number, color = ink) {
    c.fillStyle = color;
    c.fillRect(x + dx, y + dy, w, h);
  }
  for (const a of [-6, 2]) {
    dot(a, -2, 4, 1, bear ? "#522932" : "#311c1b");
    if (blink) dot(a, 2, 4, 1);
    else {
      dot(a, 0, 4, 3, white);
      dot(a + 1, down ? 1 : 0, 2, down ? 2 : 3);
      if (!down) dot(a + 1, 0, 1, 1, "#9cbad4");
    }
  }
  if (hasBeak(skin.rig)) return c.canvas;
  const mouth = bear ? 11 : dip >= 3 ? 4 : 6;
  dot(-2, mouth, 4, 1, "#411c26");
  dot(2, mouth - 1, 1, 1, "#411c26");
  if (bear || grin) dot(-3, mouth - 1, 1, 1, "#411c26");
  if (grin) dot(-2, mouth - 1, 4, 1, white);
  return c.canvas;
}

export function shirt(skin: Skin) {
  const c = surface(23, 30),
    colors = palette(skin);
  const dark = "#0e1528",
    light = "#fafaf6";
  function px(x: number, y: number, color: string, w = 1, h = 1) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  for (let y = 0; y < 28; y++) {
    const edge = y < 12 ? Math.max(0, 8 - y) : 4;
    for (let x = edge; x <= 22 - edge; x++) {
      const level =
        x === edge
          ? 3
          : x === 4 || x === 18 || y >= 26 || x > 12 || (y > 19 && x === 8)
            ? 1
            : 2;
      px(x, y + 1, colors(x - 11)[level]!);
    }
  }
  px(8, 1, "#dedbc4", 7, 2);
  px(9, 2, "#4b2d25", 5);
  c.globalCompositeOperation = "destination-over";
  const copy = surface(23, 30);
  copy.drawImage(c.canvas, 0, 0);
  copy.globalCompositeOperation = "source-in";
  copy.fillStyle = dark;
  copy.fillRect(0, 0, 23, 30);
  for (const [x, y] of [
    [0, 1],
    [0, -1],
    [-1, 0],
    [1, 0],
  ] as const)
    c.drawImage(copy.canvas, x, y);
  c.globalCompositeOperation = "source-over";
  const number = String(skin.rig.jerseyNumber);
  const { r, g, b } = hexToRgb(skin.rig.jerseyPrimaryHex);
  const pale = r * 0.3 + g * 0.6 + b * 0.1 > 150;
  for (const outline of [true, false]) {
    const pad = outline ? 1 : 0;
    Array.from(number).forEach((ch, i) =>
      digits[ch]?.forEach((row, j) =>
        Array.from(row).forEach((v, k) => {
          if (v === "#")
            px(
              12 - 3 * number.length + i * 6 + k - pad,
              13 + j - pad,
              outline === pale ? light : dark,
              1 + 2 * pad,
              1 + 2 * pad,
            );
        }),
      ),
    );
  }
  return c.canvas;
}

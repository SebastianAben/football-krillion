/** The keeper wears teal. Against a teal or green team he changes into violet, so he never looks like one of them. */
import type { ModularSpriteRigSpec } from "@/contracts/skins";
import { isOptionAStripedKit } from "./optionAAtlas";
import type { PixelBuffer } from "./pixelArtFactory";
import { buildHueShiftedKitRamp, hexToRgb } from "./stagePalette";

/** Null is his own teal: the sheet as it is. */
export type KeeperKit = "violet" | null;
const KIT_HEX: Record<NonNullable<KeeperKit>, string> = { violet: "#7D26F0" };

/** The shirt and sock colours of the keeper sheets, darkest band first. */
const TEAL_BANDS: readonly (readonly number[])[] = [
  [0x205358, 0x236164],
  [0x24686a, 0x256f6f, 0x287975, 0x2b847c],
  [0x2e9185, 0x48897a, 0x2f998a, 0x2fa18f, 0x2ea28f],
  [0x4aa58f],
];

/**
 * The teal-green family: OKLab hue 120..225 with visible chroma. A plain distance cannot do this: sky blue
 * is 0.133 from his teal and emerald 0.126. By hue sky blue is 22 degrees outside.
 */
export function isTealOrGreen(hex: string): boolean {
  const { r, g, b } = hexToRgb(hex);
  const lin = (c: number) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B),
    m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B),
    s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  const green = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    blue = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const hue = ((Math.atan2(blue, green) * 180) / Math.PI + 360) % 360;
  return Math.hypot(green, blue) >= 0.05 && hue >= 120 && hue <= 225;
}

/** Both colours of a striped shirt count. No skin means the default red kit. */
export function pickKeeperKit(rig: ModularSpriteRigSpec | null): KeeperKit {
  if (!rig) return null;
  const shirt = isOptionAStripedKit(rig) ? [rig.jerseyPrimaryHex, rig.jerseySecondaryHex] : [rig.jerseyPrimaryHex];
  return shirt.some(isTealOrGreen) ? "violet" : null;
}

const swaps = new Map<string, ReadonlyMap<number, readonly [number, number, number]>>();
function swapFor(kit: NonNullable<KeeperKit>) {
  let map = swaps.get(kit);
  if (!map) {
    const ramp = buildHueShiftedKitRamp(KIT_HEX[kit]).slice(1).map(hexToRgb);
    map = new Map(
      TEAL_BANDS.flatMap((band, i) => band.map((from) => [from, [ramp[i]!.r, ramp[i]!.g, ramp[i]!.b] as const] as const)),
    );
    swaps.set(kit, map);
  }
  return map;
}
/** Recolours a cut of a keeper sheet in place. */
export function dressKeeper(buf: PixelBuffer, kit: KeeperKit): void {
  if (!kit) return;
  const swap = swapFor(kit),
    { data } = buf;
  for (let i = 0; i < data.length; i += 4) {
    const to = data[i + 3] ? swap.get((data[i]! << 16) | (data[i + 1]! << 8) | data[i + 2]!) : undefined;
    if (to) [data[i], data[i + 1], data[i + 2]] = to;
  }
}

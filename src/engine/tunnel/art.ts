/**
 * The players' tunnel seen from the pitch, one art pixel at a time, with the dithered ramps of the
 * locker room. Pure: it fills RGBA bytes, so it runs in tests and can be cached per lighting state.
 */
import type { SkinRarity } from "@/contracts/skins";

export interface TunnelShape {
  readonly w: number;
  readonly h: number;
  /** Middle of the opening. */
  readonly cx: number;
  /** Row the players stand on. */
  readonly feet: number;
  /** Half the width of the opening, and its height. */
  readonly hw: number;
  readonly ht: number;
}

export interface TunnelLight {
  /** null: the ordinary white lamps. Each rarity lights other lamps, so it also reads without colour. */
  readonly rarity: SkinRarity | null;
  /** How many of the ceiling lamps are on, 0 at the far end to 1. */
  readonly lit: number;
  /** 1 is the resting strength of the coloured light. */
  readonly power: number;
  readonly winter: boolean;
}

export const RARITY_LIGHT: Readonly<Record<SkinRarity, string>> = {
  C: "#B9C2D0",
  R: "#4DA3FF",
  SR: "#B886FF",
  SSR: "#FFB627",
  UR: "#FF8AE2",
};

/** Rows between the front edge of the tunnel and the players' feet, and from its top to the board's. */
export const APRON_ROWS = 26;
export const PORTAL_ROWS = 30;

type Rgb = readonly [number, number, number];
const rgb = (hex: string): Rgb => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];
const ramp = (...hex: string[]) => hex.map(rgb);
const RAMPS = {
  concrete: ramp("#0F0F15", "#191925", "#2C344B", "#3B4760", "#526370", "#7C8C9C", "#A9B8CC"),
  rubber: ramp("#08090F", "#0E0E22", "#131A36", "#1D2C45", "#294052", "#3F5A70", "#6E8CA0"),
  grass: ramp("#0B2016", "#123521", "#1A5230", "#206437", "#2A8331", "#4D9A3D", "#7FBF55"),
  snow: ramp("#1A3240", "#2B4A58", "#4A6E7C", "#7C9FAE", "#A9C6D2", "#D6E6EC", "#F3F8F6"),
  metal: ramp("#0B0B0E", "#1F222D", "#384047", "#5A656E", "#8A95A8", "#BFCCCF", "#F3F6F5"),
  wood: ramp("#120E12", "#241A1C", "#3A2A26", "#5A4030", "#8A6238", "#C08A48", "#E6B86E"),
  paint: ramp("#0A1020", "#101B36", "#182B54", "#214078", "#2E5AA0", "#5B86C4", "#A6C2E6"),
  lamp: ramp("#5A5648", "#8A8468", "#BDB48C", "#E4DBB0", "#FFF6D6", "#FFFBEA", "#FFFFFF"),
};
type Material = keyof typeof RAMPS;
const SHIRTS = ramp("#7A2A30", "#2A4A86", "#8E8A80", "#1F3A4E", "#7A6A2A", "#4A2A5A", "#2F6A48", "#A04A2A");
const FACES = ramp("#8A5A3E", "#B98260", "#5A3A2A", "#D0A07C");
const HAIR: Rgb = [30, 24, 24];
const RAINBOW = ramp("#FF6B6B", "#FFB627", "#FFE66B", "#5BE08A", "#4DA3FF", "#B886FF");
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => v / 16 - 0.47);

/** Seven steps from the colour in shadow to nearly white. */
function lightRamp(color: Rgb): readonly Rgb[] {
  const dark = (f: number): Rgb => [color[0] * f, color[1] * f, color[2] * f];
  const pale = (f: number): Rgb => [
    color[0] + (255 - color[0]) * f,
    color[1] + (255 - color[1]) * f,
    color[2] + (255 - color[2]) * f,
  ];
  return [dark(0.12), dark(0.26), dark(0.45), dark(0.7), color, pale(0.45), pale(0.8)];
}
const LIGHTS = Object.fromEntries(
  Object.entries(RARITY_LIGHT).map(([rarity, hex]) => [rarity, lightRamp(rgb(hex))]),
) as unknown as Readonly<Record<SkinRarity, readonly Rgb[]>>;
const RAINBOW_LIGHTS = RAINBOW.map(lightRamp);
/** Coloured light that falls out of the tunnel onto the grass. */
const SPILL: Readonly<Record<SkinRarity, number>> = { C: 0.12, R: 0.3, SR: 0.5, SSR: 0.95, UR: 0.95 };

function noise(a: number, b: number): number {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
}
const step = (v: number) => Math.max(0, Math.min(6, Math.round(v)));

export function paintTunnel(out: Uint8ClampedArray, shape: TunnelShape, light: TunnelLight): void {
  const { w, h, cx, feet, hw, ht } = shape;
  const { rarity, lit, power, winter } = light;
  const whole = rarity === "SSR" || rarity === "UR";
  const spill = rarity ? SPILL[rarity] * power : 0;
  const colors = LIGHTS[rarity ?? "C"];
  const mouth = feet - APRON_ROWS;
  const top = mouth - ht;
  const eye = mouth - Math.round(ht * 0.5);
  const up = eye - top;
  const down = mouth - eye;
  const far = 0.24;

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const dither = BAYER[(y % 4) * 4 + (x % 4)]!;
      const dx = x - cx;
      const ax = Math.abs(dx + 0.5);
      const dy = y + 0.5 - eye;
      let material: Material = "concrete";
      /** Step on the material's ramp, and strength of the coloured light. */
      let v = 1;
      let glow = 0;
      let exact: Rgb | null = null;
      let lights = colors;
      const inside = y >= top && y < mouth && ax < hw && !(y < top + 5 && ax > hw - 5 + (y - top));
      const portal = !inside && y >= top - PORTAL_ROWS && y < mouth && ax < hw + 13;

      if (y >= mouth) {
        const k = (y - mouth) / Math.max(1, h - mouth);
        if (y < mouth + 5) {
          v = y === mouth ? 5 : 3.4;
          if ((dx + 6400) % 32 === 0) v -= 1.4;
        } else {
          material = winter ? "snow" : "grass";
          const stripe = Math.floor((dx / (1 + k * 1.1) + 2600) / 26) % 2;
          v = (winter ? 2.7 : 2.8) + stripe * 0.75 - k * 0.6;
          if (y < mouth + 8) v -= 1.1;
          if (y === mouth + 17 || y === mouth + 18) v = winter ? 1.6 : 5.4;
          const e = ax / (hw * (1.05 + k * 1.1));
          if (e < 1) {
            v += 0.9 * (1 - e);
            glow = spill * (1 - k * 0.6) * (1 - e * e) * 1.05;
          }
        }
      } else if (inside) {
        const r = Math.max(ax / hw, dy < 0 ? -dy / up : dy / down);
        const z = 1 / Math.max(r, far);
        const depth = (z - 1) / (1 / far - 1);
        if (r <= far) {
          // The locker room at the far end: warm wood behind a lit doorway.
          const rx = dx / (hw * far);
          const ry = dy / ((dy < 0 ? up : down) * far);
          material = "wood";
          if (ry > 0.55) v = ry < 0.68 ? 4.9 : 1.6;
          else if (Math.abs(rx) > 0.9 || ry < -0.88) v = 2.2;
          else if (Math.abs(Math.round(rx * 3) - rx * 3) < 0.1) v = 2.4;
          else v = 3.9 - Math.abs(rx) * 0.8 + (ry < -0.35 && ry > -0.5 ? 1.2 : 0);
        } else {
          const panel = Math.floor(z * 2.6);
          const f = (z * 2.6) % 1;
          if (dy > 0 && dy / down >= ax / hw) {
            const across = ax / r / hw;
            material = "rubber";
            v = 2.9 - depth * 1.3;
            if (f < 0.09) v -= 1;
            if (across > 0.86) v += 1.1;
            if (across < 0.42) v += 1.1 * (1 - across / 0.42) * (0.3 + 0.7 * lit);
            glow = spill * (0.9 - across * 0.5) * (1 - depth * 0.45);
          } else if (dy < 0 && -dy / up >= ax / hw) {
            const across = Math.abs(dx / r / hw);
            v = 1.5 - depth * 0.7;
            if (f < 0.08) v -= 0.8;
            if (across < 0.3 && f > 0.28 && f < 0.68) {
              const on = 1 - depth * 0.8 <= lit + 0.21 && lit > 0 && (rarity !== "SR" || panel % 2 === 0);
              material = on ? "lamp" : "metal";
              v = on ? 4.2 - depth * 0.8 : 1.6;
              if (whole && on) glow = 1.7;
            } else if (across < 0.36 && f > 0.22 && f < 0.74) {
              material = "metal";
              v = 1.7;
            } else if (Math.abs(across - 0.68) < 0.09) {
              if (rarity === "R" || whole) glow = 1.9;
              else v -= 0.5;
            } else if (across < 0.55) v += 0.9;
          } else {
            // Painted lower wall, a handrail, and concrete panels above.
            const wall = dy / r / (dy < 0 ? up : down);
            material = wall > 0.02 ? "paint" : "concrete";
            v = (wall > 0.02 ? 2.9 : 3.3) - depth * 1.5 - (wall < 0 ? -wall * 0.7 : 0);
            if (f < 0.07) v -= 1.1;
            else if (f < 0.13) v += 0.4;
            if (Math.abs(wall - 0.02) < 0.035) v += 1.7;
            const rail = Math.abs(wall - 0.3) < 0.045;
            if (rail) {
              material = "metal";
              v = 4.7 - depth * 1.6;
            } else if (wall > 0.345 && wall < 0.45) v -= 1.1;
            if (wall > 0.9) v -= 1;
            if (rarity === "SR" && panel % 2 === 0 && f > 0.3 && f < 0.6 && wall < -0.05 && wall > -0.75) glow = 1.55;
            if (whole && f > 0.42 && f < 0.52) glow = 2.1;
            glow = Math.max(glow, spill * (0.85 - depth * 0.3) * (rail ? 1.2 : 0.8));
          }
          if (rarity === "UR") lights = RAINBOW_LIGHTS[(panel + (dy > 0 && dy / down >= ax / hw ? 1 : 0)) % 6]!;
        }
      } else if (portal) {
        v = 4.1;
        if (ax < hw + 3 && y >= top - 3) v = 1.5;
        else if (y < top - PORTAL_ROWS + 3) v = 5.6;
        else if (hw + 13 - ax < 2) v = dx < 0 ? 5.2 : 2.6;
        else if ((y - top + 2700) % 27 === 0) v -= 1.2;
        if (y > mouth - 22 && y < mouth - 19) v -= 0.8;
        if (ax < hw + 5 && y >= top - 5) glow = whole ? 1.5 : spill * 0.8;
      } else {
        const above = mouth - y;
        if (above <= 19) {
          const bx = (dx + 10400) % 104;
          const blue = Math.floor((dx + 10400) / 104) % 2 === 1;
          material = bx < 2 ? "metal" : blue ? "paint" : "wood";
          v = bx < 2 ? 0.6 : above === 19 ? 4.6 : above < 3 ? 1 : blue ? 2.5 : 0.9;
        } else if (above <= 31) {
          v = above > 29 ? 5 : 3 - (31 - above) * 0.05;
          if ((dx + 9200) % 46 === 0) v -= 1.1;
        } else if (above <= 39) {
          material = "metal";
          v = above === 38 || above === 37 ? 4.2 : (dx + 9000) % 15 === 0 ? 3.4 : 0.8;
        } else {
          const row = Math.floor((above - 39) / 9);
          const line = 8 - ((above - 39) % 9);
          // Counted from the tunnel, so the same people sit there at every window size.
          const seat = Math.floor((dx + 8000 + (row % 2) * 4) / 8);
          const sx = (dx + 8000 + (row % 2) * 4) % 8;
          const q = noise(seat + row * 37, row + 3);
          const cheering = whole && q > 0.45;
          const body = line + (cheering ? 1 : 0);
          material = "rubber";
          v = line === 8 ? 1.9 : 0.8;
          let person: Rgb | null = null;
          if (q < 0.86) {
            const face = FACES[Math.floor(noise(seat + 5, row) * 4)]!;
            if (body >= 1 && body <= 3 && sx >= 2 && sx <= 4) person = body === 1 ? HAIR : face;
            else if (body >= 4 && body <= 8 && sx >= 1 && sx <= 5) person = SHIRTS[Math.floor(noise(seat, row * 7 + 1) * 8)]!;
            else if (cheering && body > 0 && body < 4 && (sx === 1 || sx === 6)) person = face;
          }
          if (person) {
            const shade = Math.min(1, 0.5 + 0.3 * Math.min(1, (above - 39) / 90) - (whole ? 0.3 : 0));
            const s = 1 - shade + dither * 0.09;
            exact = [person[0] * s + 10 * (1 - s), person[1] * s + 13 * (1 - s), person[2] * s + 30 * (1 - s)];
          }
          // For a Mythic the stand holds up coloured cards.
          if (rarity === "UR" && q > 0.3 && sx >= 1 && sx <= 6 && line >= 2 && line <= 6) {
            const card = RAINBOW[Math.floor((seat + row) / 2) % 6]!;
            const s = 0.62 + dither * 0.2;
            exact = [card[0] * s, card[1] * s, card[2] * s];
          }
        }
      }

      const color = exact ?? (glow + dither * 0.34 > 0.5
        ? lights[step(glow * 2 + (v - 2) * 0.55 + dither * 0.7)]!
        : RAMPS[material][step(v + dither * 0.55)]!);
      const i = (y * w + x) * 4;
      out[i] = color[0];
      out[i + 1] = color[1];
      out[i + 2] = color[2];
      out[i + 3] = 255;
    }
  }
}

/** Names on the boards beside the pitch: left edge and text of every board that is fully in view. */
export function hoardings({ w, cx, feet, hw }: TunnelShape) {
  const list: { readonly x: number; readonly y: number; readonly text: string; readonly color: string }[] = [];
  for (let k = -8; k < 8; k += 1) {
    const text = (((k % 2) + 2) % 2) === 1 ? "FOOTBALL" : "KRILLION";
    const x = cx + k * 104 + Math.round((104 - text.length * 6) / 2);
    const right = x + text.length * 6;
    if (x < 0 || right > w || (right > cx - hw - 13 && x < cx + hw + 13)) continue;
    list.push({ x, y: feet - APRON_ROWS - 13, text, color: text === "FOOTBALL" ? "#DCE6F2" : "#FFC83D" });
  }
  return list;
}

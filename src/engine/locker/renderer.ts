import { sample, type Change } from "./motion";
import { towel } from "./towel";
import { mascotHeadOf } from "../stage/mascotHeads";
import { isBear, surface, figure, shirt, type Skin, type Frames } from "./art";
import { layout, pegs } from "./layout";
import type { ThemeId } from "@/contracts/game";
const glyph: Record<string, string> = {
  A: "0E11111F111111",
  B: "1E11111E11111E",
  C: "0E11101010110E",
  D: "1E11111111111E",
  E: "1F10101E10101F",
  I: "0E04040404040E",
  K: "11121418141211",
  L: "1010101010101F",
  M: "111B1515111111",
  N: "11191513111111",
  O: "0E11111111110E",
  P: "1E11111E101010",
  R: "1E11111E141211",
  S: "0F10100E01011E",
  T: "1F040404040404",
  W: "11111115151B11",
  Y: "11110A04040404",
  F: "1F10101E101010",
  G: "0E11101711110E",
  H: "1111111F111111",
  J: "0702020212120C",
  Q: "0E11111115120D",
  U: "1111111111110E",
  V: "11111111110A04",
  X: "11110A040A1111",
  Z: "1F01020408101F",
  "2": "0E11010204081F",
  "3": "1E01010E01011E",
  "4": "02060A121F0202",
  "5": "1F10101E01011E",
  "6": "0E10101E11110E",
  "8": "0E11110E11110E",
  "0": "0E11131519110E",
  "1": "040C040404040E",
  "7": "1F010204080808",
  "9": "0E11110F01020C",
  " ": "00000000000000",
};
const rarity = {
  C: "#BFCCCF",
  R: "#5AAEFF",
  SR: "#B886FF",
  SSR: "#FFB627",
  UR: "#FF8AE2",
};
export interface View {
  width: number;
  height: number;
  dpr: number;
  /** CSS width covered by a panel on the right. */
  side?: number;
  theme: ThemeId;
  reduced: boolean;
}
export function createLocker(
  canvas: HTMLCanvasElement,
  skins: readonly Skin[],
  invalidate: () => void,
) {
  const ctx = canvas.getContext("2d")!,
    c = surface(560, 270);
  const rooms: Partial<Record<ThemeId, HTMLImageElement>> = {};
  const shirts = new Map(skins.map((s) => [s, shirt(s)]));
  const bodies = new Map<string, HTMLCanvasElement>();
  const controller = new AbortController();
  const { signal } = controller;
  async function image(name: string) {
    const img = new Image();
    img.src = "/art/locker/" + name + ".png";
    await img.decode();
    return img;
  }
  // Decodes never paint directly. Invalidate asks the owner to draw its latest selection.
  const backgrounds = (["matchday", "christmas"] as const).map(async (t) => {
    const room = await image(t);
    if (!signal.aborted) {
      rooms[t] = room;
      invalidate();
    }
  });
  type Sheet = HTMLImageElement | null;
  let sprites: { sheet: HTMLImageElement; heads: Map<string | null, Sheet>; frames: Frames } | undefined;
  const heads = [...new Set(skins.map((s) => mascotHeadOf(s.rig)))].filter((h) => h !== null);
  const load = Promise.all([
    image("seated"),
    fetch("/art/locker/frames.json", { signal }).then((r) => {
      if (!r.ok) throw new Error("Missing locker frame table");
      return r.json() as Promise<Frames>;
    }),
    // A mascot head that fails to load leaves its skin with the ordinary one.
    Promise.all(heads.map(async (h) => [h, await image("seated-" + h).catch(() => null)] as const)),
  ]).then(([sheet, frames, mascots]) => {
    if (!signal.aborted) {
      sprites = { sheet, frames, heads: new Map(mascots) };
      invalidate();
    }
  });
  // Safari has no canvas `filter`, so shadows are cached black copies.
  const silhouettes = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
  function silhouette(art: HTMLCanvasElement) {
    let copy = silhouettes.get(art);
    if (!copy) {
      const s = surface(art.width, art.height);
      s.drawImage(art, 0, 0);
      s.globalCompositeOperation = "source-in";
      s.fillStyle = "#000";
      s.fillRect(0, 0, art.width, art.height);
      copy = s.canvas;
      silhouettes.set(art, copy);
    }
    return copy;
  }
  function box(x: number, y: number, w: number, h: number, color: string) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  function led(s: Skin) {
    const name = s.name.split(/ #| \(/)[0]!.toUpperCase();
    const number = String(s.rig.jerseyNumber);
    const label = name.slice(0, 12 - number.length) + " " + number;
    Array.from(label).forEach((ch, i) => {
      for (let j = 0; j < 7; j++) {
        const bits = parseInt(glyph[ch]?.slice(2 * j, 2 * j + 2) ?? "0", 16);
        for (let k = 0; k < 5; k++)
          if (bits & (16 >> k))
            box(
              210 - 3 * label.length + i * 6 + k,
              101 + j,
              1,
              1,
              rarity[s.rarity],
            );
      }
    });
  }
  function draw(state: Change, ms: number, view: View, seed = 0) {
    if (signal.aborted) return;
    const { w, h, x, y, scale } = layout(view.width, view.height, view.dpr, view.side);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    canvas.style.imageRendering = "pixelated";
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = "#101222";
    ctx.fillRect(0, 0, w, h);
    const room = rooms[view.theme];
    if (!room) return;
    c.drawImage(room, 0, 0);
    const skin = skins.find((s) => s.id === state.target);
    if (!skin) return;
    const frame = sample(state, ms, view.reduced, isBear(skin), seed);
    const shown = skins.find((s) => s.id === frame.body) ?? skin;
    const covered = frame.cloth === "cover" || frame.cloth === "peek";
    const t = view.reduced ? 0 : Math.floor(ms * 0.012);
    const draft =
      frame.swing || ([0, 1, 2, 2, 1, 0, -1, -1, 0][(t % 113) - 72] ?? 0);
    box(361, 134, 10, 12, "#163128");
    box(360, 133, 10, 11, "#d9d9b8");
    box(364, 133, 2, 2, "#ff7a6b");
    box(362, 138, 6, 1, "#898777");
    for (let i = 0; i < Math.abs(draft) * 2; i++)
      box(369 - i, 143 - i, 1, i + 1, "#929d8d");
    if (view.theme === "christmas") {
      if (!view.reduced)
        for (let i = 0; i < 30; i++)
          box(
            61 + ((i * 17 + Math.floor(t / 4)) % 42),
            115 + ((i * 31 + t * (1 + (i % 2))) % 114),
            1,
            1,
            "#fafafa",
          );
      if (Math.floor(t / 8) % 2)
        for (let i = 4; i < 192; i += 16) {
          const u = i % 46;
          box(
            114 + i,
            76 + Math.floor(7 * (1 - ((u - 23) / 23) ** 2)),
            2,
            2,
            "#fafae0",
          );
        }
    }
    pegs(skins, skin).forEach((s, i) => {
      const x = [130, 154, 266, 290][i]!;
      box(x - 1, 117, 3, 2, "#a9b8cc");
      box(x, 119, 1, 3, "#5a656e");
      if (s.id === (frame.cloth === "reach" ? state.shown : skin.id)) {
        for (let j = -8; j <= 8; j++)
          box(
            x + j + draft,
            122 + Math.floor(Math.abs(j) / 2),
            1,
            1,
            "#cf9962",
          );
        box(x - 8 + draft, 127, 17, 1, "#916239");
        if (frame.cloth === "rise" && s.id !== state.shown)
          c.drawImage(shirts.get(s)!, x - 11, 136);
      } else {
        const a = shirts.get(s)!;
        const old = s.id === state.shown && s !== skin;
        if (old && (frame.cloth === "rise" || frame.cloth === "cover")) {
          box(x - 8, 127, 17, 1, "#916239");
          for (let j = -8; j <= 8; j++)
            box(x + j, 122 + Math.floor(Math.abs(j) / 2), 1, 1, "#cf9962");
          return;
        }
        const lift = old ? frame.flight * 10 : 0;
        c.globalAlpha = 0.4;
        c.drawImage(silhouette(a), x - 9, 124 + lift);
        c.globalAlpha = 1;
        c.drawImage(a, x - 11, 120 + lift);
      }
    });
    if (frame.cloth === "folded" || frame.cloth === "reach")
      towel(c, frame.cloth, t);
    if (sprites?.frames?.[(isBear(shown) ? "bear-" : "human-") + frame.pose]) {
      if (!covered) led(shown);
      const key = [shown.id, frame.pose, frame.blink, frame.grin].join(":");
      if (!bodies.has(key))
        bodies.set(
          key,
          figure(
            sprites.frames,
            sprites.heads.get(mascotHeadOf(shown.rig)) ?? sprites.sheet,
            shown,
            frame.pose,
            frame.blink,
            frame.grin,
          ),
        );
      const a = bodies.get(key)!;
      c.save();
      c.beginPath();
      c.rect(170, 110, 80, 90);
      c.clip();
      c.globalAlpha = 0.34;
      c.drawImage(silhouette(a), 161, 103);
      c.restore();
      for (const [sx, sy, sw] of [
        [173, 236, 26],
        [202, 239, 20],
        [191, 201, 39],
      ] as const) {
        box(sx, sy, sw, 2, "#101124");
        box(sx + 3, sy - 1, sw - 6, 4, "#101124");
      }
      if (view.theme === "matchday") {
        c.globalAlpha = 0.3;
        for (let i = 0; i < 19; i += 2)
          c.drawImage(a, 0, 143 - i, 128, 1, 153, 243 + i, 128, 1);
        c.globalAlpha = 1;
      }
      c.drawImage(a, 153, 98);
      if (frame.cloth !== "folded" && frame.cloth !== "reach")
        towel(c, frame.cloth, t);
    }
    ctx.drawImage(c.canvas, x, y, 560 * scale, 270 * scale);
  }
  return {
    draw,
    ready: Promise.allSettled([...backgrounds, load]),
    dispose: () => controller.abort(),
  };
}

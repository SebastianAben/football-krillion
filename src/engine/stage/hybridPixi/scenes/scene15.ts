import { Container, Graphics, Rectangle, Sprite, Texture } from "pixi.js";
import { projectPitch } from "../../pitchProjection";
import { PixelBuffer } from "../../pixelArtFactory";
import { ballAt, CONTACT, FLASH, FLIGHT, IMPACT, PHOTO } from "../../hybrid/scenes/scene15";
import { pitchPoint, sceneDepth, type Face } from "../../hybrid/scenes/types";
import { hasBeak } from "../../skinAppearance";
import type { HybridRigKind } from "../../hybrid/types";
import type { SceneFxContext, SceneFxFactory } from "./types";

const CREAM = 0xfafae0,
  PINK = 0xff5fc8,
  INK = 0x0e1528;
const hash = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

// ---------------------------------------------------------------- face
type Pixels = readonly [x: number, y: number, w: number, h: number, hex: string];
/** Left eye, right eye, eye row, mouth column and row, from the baked forehead point. */
type Features = readonly [eyeL: number, eyeR: number, eyeY: number, mouthX: number, mouthY: number];
const FRONT: Record<HybridRigKind, Features> = { striker: [-4, 2, 0, -2, 4], bear: [-5, 3, -3, -2, 5] };
const SIDE: Record<HybridRigKind, Features> = { striker: [-5, 0, 0, -3, 4], bear: [-5, 1, -3, -2, 5] };
const MOUTH = "#54161F";
/** Eyes and mouth of a 92 px frame, relative to its head probe. A beak is the mouth: only the eyes then. */
export function scene15Face(frame: string, rig: HybridRigKind, face: Face, look: number, beak = false): Pixels[] {
  if (face === "none") return [];
  const [eyeL, eyeR, y, mx, my] = (frame === "n_side" ? SIDE : FRONT)[rig];
  // The turn passes through a profile: one eye, and for the human the corner of his mouth.
  if (frame === "n_cross")
    return rig === "bear"
      ? [[-1, -4, 2, 3, "#0E1528"], [0, -4, 1, 1, "#F4F8FF"]]
      : [[-4, 1, 2, 2, "#F4F8FF"], [-3, 1, 1, 2, "#0E1528"], [-4, 0, 2, 1, "#33201C"], ...(beak ? [] : [[-3, 5, 2, 1, MOUTH] as const])];
  const ink = "#0E1528",
    mouth = MOUTH,
    teeth = "#FAFAE0",
    bear = rig === "bear",
    out: Pixels[] = [];
  [eyeL, eyeR].forEach((x, right) => {
    if (face === "happy") {
      out.push([x, y + 1, 1, 1, ink], [x + 1, y, 1, 1, ink], [x + 2, y + 1, 1, 1, ink]);
      return;
    }
    if (bear) out.push([x, y, 2, 3, ink], [x + (look > 0 ? 1 : 0), y, 1, 1, "#F4F8FF"]);
    else out.push([x, y, 2, 2, "#F4F8FF"], [look > 0 ? x + 1 : look < 0 ? x : x + 1 - right, y, 1, 2, ink]);
    out.push([x, y - 1, 2, 1, bear ? "#2A1A1C" : "#33201C"]);
  });
  if (beak) return out;
  if (face === "focus") out.push([mx, my, 3, 1, mouth]);
  else if (face === "grin") out.push([mx, my, 4, 1, teeth], [mx + 4, my - 1, 1, 1, mouth], [mx - 1, my, 1, 1, mouth]);
  else out.push([mx - 1, my - 1, 6, 1, mouth], [mx, my, 4, 1, teeth]);
  return out;
}
/** The patch hangs 12 px left of and 8 px above the probe. */
const FACE_X = 12,
  FACE_Y = 8;
function faceArt(pixels: readonly Pixels[]): PixelBuffer {
  const buf = new PixelBuffer(24, 20);
  for (const [x, y, w, h, hex] of pixels) buf.fillRect(FACE_X + x, FACE_Y + y, w, h, hex);
  return buf;
}

// ---------------------------------------------------------------- fireworks
const HUES = [
  [0xff5fc8, 0xffc4ec],
  [0xffd45e, 0xfff3c4],
  [0x5ed6f0, 0xdcf8ff],
  [0xff8a4a, 0xffe0b8],
] as const;
/** [ms, x, y, radius, hue]. The last one is gone before the clip holds its final frame. */
const BURSTS = [
  [2290, 262, 62, 44, 0],
  [2400, 392, 54, 50, 1],
  [2480, 150, 58, 42, 2],
  [2540, 322, 44, 40, 2],
  [2600, 500, 60, 44, 0],
  [2660, 236, 54, 46, 3],
  [2700, 408, 58, 48, 0],
  [2730, 306, 50, 46, 1],
] as const;
const BURST_MS = 760;
function drawFireworks(g: Graphics, ms: number, reduced: boolean): void {
  for (const [i, [at, x, y, radius, hue]] of BURSTS.entries()) {
    const rise = at - ms,
      t = -rise,
      [colour, core] = HUES[hue];
    if (rise > 0 && rise < 170 && !reduced) {
      const top = Math.round(y + (rise / 170) * 60);
      g.rect(x, top, 2, 5).fill(CREAM);
      g.rect(x, top + 5, 2, 7).fill({ color: colour, alpha: 0.6 });
    }
    if (t < 0 || t > BURST_MS || (reduced && i > 2)) continue;
    const u = t / BURST_MS,
      grow = 1 - (1 - Math.min(1, t / 420)) ** 3;
    for (const [ring, [count, reach]] of ([[24, 1], [16, 0.68], [8, 0.36]] as const).entries())
      for (let k = 0; k < count; k += 1) {
        if (u > 0.62 && hash(k + ring * 31 + Math.floor(ms / 60)) < (u - 0.62) * 2.4) continue;
        const angle = (k / count) * Math.PI * 2 + ring * 0.2,
          tail = ring < 2 && u < 0.6 ? 5 - ring : 1;
        for (let j = 0; j < tail; j += 1) {
          const r = radius * reach * grow - j * 3;
          if (r < 2) continue;
          const size = j > 1 ? 1 : u < 0.35 && !j ? 3 : 2;
          g.rect(Math.round(x + Math.cos(angle) * r), Math.round(y + Math.sin(angle) * r + 16 * u * u), size, size).fill(
            j === 0 && (ring % 2 || k % 2 === 0) ? core : colour,
          );
        }
      }
  }
}

// ---------------------------------------------------------------- photo
const PICTURE = { x: 236, y: 128, w: 148, h: 134 } as const;
const PAPER_W = PICTURE.w + 14,
  PAPER_H = PICTURE.h + 31,
  TILT = -0.085,
  PAD = 14;
/** Three whole-pixel shears: every source pixel survives, so the tilted card stays crisp. */
export function tiltCard(src: ArrayLike<number>, w: number, h: number): PixelBuffer {
  const out = new PixelBuffer(w + PAD * 2, h + PAD * 2),
    t = -Math.tan(TILT / 2),
    s = Math.sin(TILT);
  for (let j = 0; j < h; j += 1)
    for (let i = 0; i < w; i += 1) {
      let x = i - (w >> 1),
        y = j - (h >> 1);
      x += Math.round(t * y);
      y += Math.round(s * x);
      x += Math.round(t * y);
      const to = ((y + (out.height >> 1)) * out.width + x + (out.width >> 1)) * 4,
        from = (j * w + i) * 4;
      for (let k = 0; k < 4; k += 1) out.data[to + k] = src[from + k]!;
    }
  return out;
}
const HEART = ["0110110", "1111111", "1111111", "0111110", "0011100", "0001000"];
/** Resting middle of the card: its top edge clears the outcome banner on a 390 px phone (canvas y 147) and on desktop. */
const CARD = { x: 320, y: 242 } as const;
/** Layers of the world that belong in the picture; everything the host adds on its own clock stays out. */
const HOST_LAYERS = new Set(["npc_behind_goal_layer", "keeper_frontview_layer", "world_fx_graphics", "world_fx_sprites"]);
const isSceneArt = (label: string | null | undefined) => /^(scene|hybrid)_/.test(label ?? "");

export const createScene15Fx: SceneFxFactory = (tools) => {
  const { world, backdrop, onPitch, behindGoal, shadows, screenOverlay, ledPulse } = tools.host;
  const sky = new Graphics(),
    net = new Graphics(),
    trail = new Graphics(),
    near = new Graphics(),
    ledHole = new Graphics(),
    card = new Container(),
    print = new Sprite(Texture.EMPTY),
    heart = new Graphics();
  sky.label = "scene_sky";
  net.label = "scene_net";
  trail.label = "scene_trail";
  near.label = "scene_near";
  card.label = "scene_photo";
  world.addChildAt(sky, world.getChildIndex(backdrop) + 1);
  behindGoal!.addChild(net);
  onPitch.addChild(trail, near);
  card.addChild(print, heart);
  card.visible = false;
  screenOverlay.addChild(card);
  let faceSprite: Sprite | null = null;

  function drawFace({ striker, frame, rig, rigSpec }: SceneFxContext): void {
    const { face, frame: pose, lookDir = 0, z } = frame.striker;
    faceSprite = null;
    if (!striker || face === "none") return;
    const texture = tools.texture(["face", pose, face, lookDir].join(":"), () =>
      faceArt(scene15Face(pose, rig, face, lookDir, hasBeak(rigSpec))),
    );
    const { x, y } = striker.head;
    faceSprite = tools.sprite(onPitch, texture, x - FACE_X, y - FACE_Y, sceneDepth(z) + 1);
  }

  function drawBall({ wallMs: ms, frame, reducedMotion }: SceneFxContext): void {
    const { ball, camera } = frame,
      head = projectPitch(pitchPoint(ball), camera),
      half = ball.sizePx / 2;
    trail.zIndex = sceneDepth(Math.max(0, ball.z)) + 3;
    net.zIndex = sceneDepth(ball.z) + 3;
    if (ms > FLIGHT && ms < IMPACT + 190) {
      // Once it is in, the trail also burns off from the ball end, so the ball stands clear in the net.
      const newest = Math.min(IMPACT, 2 * IMPACT - ms);
      const n = reducedMotion ? 8 : 34;
      let last = "";
      for (let i = n; i >= 1; i -= 1) {
        const t = ms - i * 11;
        if (t < FLIGHT || t > newest) continue;
        const at = ballAt(t),
          p = projectPitch(pitchPoint(at), camera),
          here = p.screenX + ":" + p.screenY;
        if (here === last) continue;
        last = here;
        const f = 1 - i / n,
          size = f > 0.72 ? 5 : f > 0.45 ? 4 : f > 0.2 ? 3 : 2;
        if (Math.hypot(p.screenX - head.screenX, p.screenY - head.screenY) < half + size / 2) continue;
        const g = at.z < 0 ? net : trail;
        g.rect(p.screenX - (size >> 1), p.screenY - (size >> 1), size, size).fill(f > 0.2 ? PINK : 0xb03a94);
        if (size >= 4) g.rect(p.screenX - 1, p.screenY - 1, 2, 2).fill(CREAM);
      }
    }
    if (ms > FLIGHT + 33 && ms < IMPACT)
      for (const [extra, alpha] of [[4, 0.22], [2, 0.4]] as const) {
        const r = Math.round(half) + extra,
          g = ball.z < 0 ? net : trail;
        for (let j = -r; j <= r; j += 1) {
          const w = Math.floor(Math.sqrt((r + 0.4) ** 2 - j * j));
          g.rect(head.screenX - w, head.screenY + j, 2 * w + 1, 1).fill({ color: PINK, alpha });
        }
      }
    // The net gives, then settles.
    const give = (ms - IMPACT) / 260;
    if (give < 0 || give >= 1) return;
    const hit = projectPitch(pitchPoint(ballAt(2330)), camera);
    for (let k = 0; k < 3; k += 1) {
      const r = Math.round(5 + k * 5 + give * 7),
        alpha = (1 - give) * (0.95 - k * 0.22);
      for (let i = -r; i <= r; i += 1) {
        if ((i + r) % 5 === 4) continue;
        const j = r - Math.abs(i);
        net.rect(hit.screenX + i, hit.screenY + j, 1, 1).rect(hit.screenX + i, hit.screenY - j, 1, 1);
        net.fill({ color: CREAM, alpha });
      }
    }
  }

  function drawKick({ wallMs: ms, frame, reducedMotion }: SceneFxContext): void {
    if (ms < 650 || ms >= 1000) return;
    const { screenX: x, screenY: y } = projectPitch(pitchPoint(frame.striker), frame.camera);
    if (ms < 830 && !reducedMotion) {
      // The swing goes round behind the standing leg.
      const from = Math.max(0, (ms - 740) / 90),
        to = Math.min(1, (ms - 640) / 70);
      for (let i = 0; i <= 60; i += 1) {
        const u = i / 60;
        if (u < from || u > to) continue;
        near
          .rect(Math.round(x - 4 + Math.cos(Math.PI * u) * 34), Math.round(y - 14 + Math.sin(Math.PI * u) * 13), 2, u > 0.35 ? 3 : u > 0.15 ? 2 : 1)
          .fill(u > 0.6 ? CREAM : PINK);
      }
    }
    if (ms < CONTACT) return;
    if (ms < 800) {
      const b = projectPitch(pitchPoint(ballAt(CONTACT)), frame.camera),
        r = ms < 734 ? 9 : 13;
      for (let ray = 0; ray < 8; ray += 1) {
        const a = (ray * Math.PI) / 4;
        for (let k = r - 4; k <= r; k += 1)
          near.rect(Math.round(b.screenX + Math.cos(a) * k), Math.round(b.screenY + Math.sin(a) * k), 1, 1).fill(k > r - 2 ? PINK : CREAM);
      }
    }
    if (reducedMotion) return;
    for (let i = 0; i < 12; i += 1) {
      const t = (ms - CONTACT) / 1000,
        bitY = y - 2 - (70 + hash(i + 9) * 90) * t + 420 * t * t;
      if (bitY < y + 6) near.rect(Math.round(x - 26 + (hash(i) * 110 - 70) * t), Math.round(bitY), 2, 2).fill(i % 3 ? 0x1f6a34 : 0x7ccf6a);
    }
  }

  function drawWind({ wallMs: ms, frame, reducedMotion }: SceneFxContext): void {
    if (ms < 1270 || ms >= 1720 || reducedMotion) return;
    const ref = frame.actors.find((a) => a.role === "referee")!;
    const { screenX: x, screenY: y } = projectPitch({ xM: ref.xM, yM: 1.5, zM: ref.zM }, frame.camera);
    for (let i = 0; i < 5; i += 1) {
      const u = ((ms - 1270) / 300 + i * 0.23) % 1;
      near.rect(Math.round(x + 16 - u * 44), Math.round(y - 16 + i * 8), 6 + ((i * 5) % 7), 1).fill(i % 2 ? CREAM : 0x9fb0c0);
    }
  }

  function drawPhone({ wallMs: ms, striker }: SceneFxContext): void {
    if (!striker || ms < 1350) return;
    const { x: left, y: top, ax, ay, m } = striker,
      x = left + ax + m.gl[0],
      y = top + ay + m.gl[1];
    // Its back faces us: dark case, pink cover, camera bump.
    near.rect(x - 5, y - 13, 11, 17).fill(INK);
    near.rect(x - 4, y - 12, 9, 15).fill(PINK);
    near.rect(x - 4, y - 12, 1, 15).fill(0xffc4ec);
    near.rect(x - 3, y - 11, 4, 4).fill(INK);
    near.rect(x - 2, y - 10, 1, 1).fill(CREAM);
    if (ms >= 1650 && ms < FLASH && Math.floor((ms - 1650) / 130) % 2 === 0) near.rect(x + 2, y - 10, 2, 2).fill(0xffd45e);
    const t = ms - FLASH;
    if (t < 0 || t >= 130) return;
    // One small star on the lens, never a full-screen flash.
    const reach = t < 50 ? 11 : 7;
    for (let k = -reach; k <= reach; k += 1) {
      const w = Math.abs(k) < reach / 3 ? 3 : 1;
      near.rect(x - 2 + k, y - 10 - (w >> 1), 1, w).rect(x - 2 - (w >> 1), y - 10 + k, w, 1).fill(0xffffff);
    }
  }

  function drawCard({ wallMs: ms, reducedMotion }: SceneFxContext): void {
    const t = ms - PHOTO;
    card.visible = t >= 0 && print.texture !== Texture.EMPTY;
    if (!card.visible) return;
    const rest = CARD.y - (print.height >> 1),
      u = reducedMotion ? 1 : Math.min(1, t / 170);
    card.position.set(
      CARD.x - (print.width >> 1),
      Math.round(u < 1 ? 360 - (365 - rest) * (1 - (1 - u) ** 2) : t < 230 && !reducedMotion ? rest - 3 : rest),
    );
    heart.clear();
    if (t < 250 && !reducedMotion) return;
    const size = t < 300 && !reducedMotion ? 3 : 2;
    HEART.forEach((row, j) =>
      [...row].forEach((bit, i) => {
        if (bit === "1")
          heart
            .rect(Math.round((print.width >> 1) - 52 + (i - 3.5) * size), print.height - 20 + (j - 3) * size, size, size)
            .fill(PINK);
      }),
    );
  }

  return {
    apply(context) {
      // A tripod gets a knock, not an earthquake.
      world.position.set(Math.max(-2, Math.min(2, world.x)), Math.max(-2, Math.min(2, world.y)));
      for (const g of [sky, net, trail, near]) g.clear();
      near.zIndex = sceneDepth(context.frame.striker.z) + 8;
      drawFireworks(sky, context.wallMs, context.reducedMotion);
      drawFace(context);
      drawBall(context);
      drawKick(context);
      drawWind(context);
      drawPhone(context);
      drawCard(context);
      if (!ledPulse?.parent) return;
      // The scoring strip keeps out of the goal mouth, so ball, net and keeper stay readable.
      if (ledHole.parent !== ledPulse.parent) {
        ledPulse.parent.addChild(ledHole);
        const post = (xM: number) => projectPitch({ xM, yM: 0, zM: 0 }, context.frame.camera).screenX;
        ledHole.clear().rect(-8, 0, post(-3.66) + 7, 360).rect(post(3.66) + 2, 0, 648, 360).fill(0xffffff);
      }
      ledPulse.mask = ledHole;
    },
    /** His phone's picture: him close up (his own sprite, 2x), the goal and #7 behind him (1x). */
    still({ striker, strikerSprite }) {
      const renderer = tools.host.app?.renderer;
      // No GPU picture (headless stage): the clip plays on without its card.
      if (typeof renderer?.generateTexture !== "function" || !striker || !strikerSprite) return;
      const hidden = [
        ...world.children.filter((n) => HOST_LAYERS.has(n.label)),
        ...[...onPitch.children, ...shadows.children].filter((n) => !isSceneArt(n.label)),
        near,
        strikerSprite,
        ...(faceSprite ? [faceSprite] : []),
      ].filter((n) => n.visible);
      for (const n of hidden) n.visible = false;
      const { x, y, w, h } = PICTURE;
      const view = renderer.generateTexture({ target: world, frame: new Rectangle(x, y, w, h), resolution: 1, antialias: false });
      for (const n of hidden) n.visible = true;
      view.source.scaleMode = "nearest";

      const paper = new Container(),
        him = new Container(),
        clip = new Graphics().rect(7, 7, w, h).fill(0xffffff),
        behind = new Sprite(view);
      behind.position.set(7, 7);
      for (const s of [strikerSprite, faceSprite]) {
        if (!s) continue;
        const copy = new Sprite(s.texture);
        copy.position.set(s.x - striker.x, s.y - striker.y);
        him.addChild(copy);
      }
      him.scale.set(2);
      him.position.set(105 - 2 * striker.ax, h - 77 - 2 * (striker.ay - 94));
      him.mask = clip;
      paper.addChild(
        new Graphics().rect(0, 0, PAPER_W, PAPER_H).fill(INK).rect(1, 1, PAPER_W - 2, PAPER_H - 2).fill(CREAM)
          .rect(1, PAPER_H - 4, PAPER_W - 2, 3).fill(0xc9c4a4).rect(6, 6, w + 2, h + 2).fill(INK),
        behind,
        him,
        clip,
      );
      const { pixels } = renderer.extract.pixels({ target: paper, frame: new Rectangle(0, 0, PAPER_W, PAPER_H), resolution: 1 });
      paper.destroy({ children: true });
      view.destroy(true);
      // Owned by the scene's texture cache, which the renderer empties when the clip ends.
      print.texture = tools.texture("photo", () => tiltCard(pixels, PAPER_W, PAPER_H));
    },
    destroy() {
      if (ledPulse?.mask === ledHole) ledPulse.mask = null;
      for (const g of [sky, net, trail, near, ledHole]) g.destroy();
      card.destroy({ children: true });
    },
  };
};

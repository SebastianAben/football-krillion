/**
 * He Caught It!: the ball drinks the floodlights, burns a lane down the pitch, glows in the keeper's gloves
 * and goes out when the lights return. Everything is redrawn from the wall clock, so a seek is the same picture.
 * Host nodes are only borrowed: `hold` remembers what they looked like and `destroy` puts it back.
 */
import { Container, Graphics, Sprite } from "pixi.js";
import { PixelBuffer } from "../../pixelArtFactory";
import { sceneDepth, type SceneActor } from "../../hybrid/scenes/types";
import {
  ballAt,
  cameraAt,
  CATCH,
  CHARGE,
  clamp,
  CONTACT,
  CUT,
  darkAt,
  GOAL_DRAG,
  goalHiddenAt,
  hitMs,
  keeperZ,
  LIGHTS_FULL,
  LIGHTS_ON,
  MEN,
  passMs,
} from "../../hybrid/scenes/scene14";
import type { SceneFxContext, SceneFxFactory } from "./types";

type Cam = SceneFxContext["frame"]["camera"];
interface Blob {
  x: number;
  y: number;
  r: number;
  age: number;
}
/** He holds it while it burns; after this it only smokes. */
const COOL = 2010;
const rnd = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const project = (cam: Cam, x: number, y: number, z: number) => {
  const d = cam.camZ - z;
  if (d < 0.8) return null;
  const s = cam.focalLength / d;
  return { x: 320 + (x - cam.camX) * s, y: cam.horizonY + (cam.camY - y) * s, s };
};
/** World depth of every screen row between two depths (far first). */
function* rows(cam: Cam, zFar: number, zNear: number) {
  const top = project(cam, 0, 0, zFar);
  if (!top) return;
  for (let y = Math.ceil(top.y); y < 372; y += 1) {
    const s = (y - cam.horizonY) / cam.camY;
    if (s <= 0) continue;
    const z = cam.camZ - cam.focalLength / s;
    if (z > zNear) return;
    if (z >= zFar) yield { y, s, z };
  }
}

/** Whole-pixel rectangles, one fill per colour. */
class Brush {
  private readonly runs = new Map<string, { color: number; alpha: number; rects: number[] }>();
  constructor(readonly g: Graphics) {}
  box(x: number, y: number, w: number, h: number, color: number, alpha = 1): void {
    const a = Math.round(alpha * 20) / 20;
    if (a <= 0 || w <= 0 || h <= 0) return;
    const key = color + ":" + a;
    let run = this.runs.get(key);
    if (!run) this.runs.set(key, (run = { color, alpha: a, rects: [] }));
    run.rects.push(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }
  disc(cx: number, cy: number, r: number, color: number, alpha = 1): void {
    const R = Math.round(r),
      x = Math.round(cx),
      y = Math.round(cy);
    for (let dy = -R; dy <= R; dy += 1) {
      const w = Math.floor(Math.sqrt((R + 0.35) ** 2 - dy * dy));
      this.box(x - w, y + dy, 2 * w + 1, 1, color, alpha);
    }
  }
  oval(cx: number, cy: number, rx: number, ry: number, color: number, alpha: number): void {
    for (let dy = -ry; dy <= ry; dy += 1) {
      const w = Math.round(rx * Math.sqrt(1 - (dy / (ry + 0.3)) ** 2));
      this.box(Math.round(cx) - w, Math.round(cy) + dy, 2 * w, 1, color, alpha);
    }
  }
  line(x0: number, y0: number, x1: number, y1: number, color: number, size = 1, alpha = 1): void {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) / size));
    if (n > 900) return;
    for (let i = 0; i <= n; i += 1)
      this.box(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, size, size, color, alpha);
  }
  flush(): void {
    for (const { color, alpha, rects } of this.runs.values()) {
      for (let i = 0; i < rects.length; i += 4) this.g.rect(rects[i]!, rects[i + 1]!, rects[i + 2]!, rects[i + 3]!);
      this.g.fill({ color, alpha });
    }
    this.runs.clear();
  }
}

/** Outer to core. The cool magenta rim is the Half Field tier colour. */
const FIRE = [
  { hex: 0x4a1c63, k: 1.28, fade: 0.25 },
  { hex: 0xc4316f, k: 1.04, fade: 0.5 },
  { hex: 0xff6a2c, k: 0.82, fade: 0.75 },
  { hex: 0xffb83a, k: 0.58, fade: 0.85 },
  { hex: 0xfff2b4, k: 0.34, fade: 0.8 },
] as const;
/** Blobs melted together: one run of pixels per row and colour, however many blobs lie on it. */
function fire(brush: Brush, blobs: readonly Blob[]): void {
  brush.flush();
  for (const { hex, k, fade } of FIRE) {
    const spans = new Map<number, [number, number][]>();
    for (const b of blobs) {
      const r = b.r * (k - fade * b.age);
      if (r <= 0.45) continue;
      const R = Math.round(r),
        cx = Math.round(b.x),
        cy = Math.round(b.y);
      for (let dy = -R; dy <= R; dy += 1) {
        const y = cy + dy;
        if (y < -12 || y > 380) continue;
        const w = Math.floor(Math.sqrt((R + 0.35) ** 2 - dy * dy));
        const row = spans.get(y);
        if (row) row.push([cx - w, cx + w + 1]);
        else spans.set(y, [[cx - w, cx + w + 1]]);
      }
    }
    for (const [y, row] of spans) {
      row.sort((a, b) => a[0] - b[0]);
      let [from, to] = row[0]!;
      for (const [a, b] of row) {
        if (a > to) {
          brush.box(from, y, to - from, 1, hex);
          from = a;
        }
        to = Math.max(to, b);
      }
      brush.box(from, y, to - from, 1, hex);
    }
    brush.flush();
  }
}

// ---------------------------------------------------------------- light
/** What stays of the floodlights when they are out. */
const LEFT = { sky: 0.45, stands: 0.3, pitch: 0.46, goal: 0.68, people: 0.78, keeper: 0.95 };
const channel = (hex: number, shift: number) => (hex >> shift) & 255;
/** Floodlight (cool when it goes) plus the ball's fire (warm). Full light is exactly white. */
export function litTint(flood: number, warm: number): number {
  const night = 0x18204a,
    add = [255, 214, 150],
    cap = [255, 234, 196];
  const mix = [16, 8, 0].map((shift, i) => {
    const base = Math.round(channel(night, shift) + (255 - channel(night, shift)) * clamp(flood));
    return Math.max(base, Math.min(cap[i]!, Math.round(base + add[i]! * warm * 0.75)));
  });
  return (mix[0]! << 16) | (mix[1]! << 8) | mix[2]!;
}
/** The ball as a lamp: full in flight, an ember while he shows it off, out when the lights are back. */
const ember = (ms: number) =>
  ms < CONTACT
    ? clamp((ms - CHARGE) / 340)
    : 1 - 0.3 * clamp((ms - 1880) / 160) - 0.7 * clamp((ms - LIGHTS_ON) / 200);
function warmAt(ms: number, x: number, z: number): number {
  const b = ballAt(ms);
  return clamp(1.2 - Math.hypot(b.x - x, (b.z - z) * 0.6) / 7) * ember(ms);
}

/** Forehead of the keeper-sheet poses the men borrow: [right, up] in px of the 96 px art. */
export const NATIVE_HEAD: Readonly<Record<string, readonly [number, number]>> = {
  shield_l: [-14, 72],
  shield_r: [14, 72],
  fly_l: [-36, 55],
  fly_r: [36, 55],
  push_l: [-21, 69],
  push_r: [20, 69],
  sat: [0, 47],
  set: [0, 62],
};
function manFace(px: number, dazed: boolean): PixelBuffer {
  const buf = new PixelBuffer(11, 9),
    big = px >= 66,
    ink = "#1A1420",
    white = "#F9F9F6";
  const eyes = big ? [1, 6] : [2, 6];
  for (const x of eyes) {
    if (dazed) {
      buf.fillRect(x, 3, big ? 3 : 2, 1, ink);
      if (big) buf.fillRect(x + 1, 2, 1, 3, ink);
      continue;
    }
    buf.fillRect(x, 2, big ? 3 : 2, big ? 3 : 2, white);
    buf.fillRect(x === eyes[0] ? x + 1 : x + (big ? 1 : 0), 3, 1, big ? 2 : 1, ink);
  }
  buf.fillRect(4, 6, 3, big ? 2 : 1, "#7A1F2B");
  return buf;
}

const FIREWORKS = [
  [2480, 250, 40, 0, 1],
  [2620, 402, 30, 1, 1],
  [2760, 236, 52, 1, 1.1],
  [2900, 398, 40, 0, 1.2],
  [3080, 318, 34, 2, 1.2],
  [3220, 262, 70, 0, 1],
  [3330, 404, 62, 1, 1],
] as const;
const SPARK = [
  [0xff5fc8, 0xffd0ee],
  [0x5ed6f0, 0xe8fbff],
  [0xfbd65d, 0xfff6cf],
] as const;
const TURF = {
  matchday: { singe: 0x1d3a22, char: 0x1a1620, tuft: 0x2f7a35, soil: 0x4a3222, dust: 0xb7cfa0, wash: 0x8fbf7a, clod: 0x24512b },
  christmas: { singe: 0x6f86a6, char: 0x2a2636, tuft: 0xe9f3fb, soil: 0x6a5a52, dust: 0xeaf4fc, wash: 0xeaf4fc, clod: 0xcfe0f0 },
};

type Held = Partial<Record<"tint" | "alpha" | "visible" | "zIndex", number | boolean>>;

export const createScene14Fx: SceneFxFactory = (tools) => {
  const { host } = tools;
  const { world, backdrop, pitch, onPitch } = host;
  const inNet = host.behindGoal!;
  const layer = () => new Brush(new Graphics());
  const sky = layer(),
    pool = layer(),
    ground = layer(),
    back = layer(),
    air = layer(),
    over = layer();
  const brushes = [sky, pool, ground, back, air, over];
  world.addChildAt(sky.g, world.getChildIndex(backdrop) + 1);
  world.addChildAt(pool.g, world.getChildIndex(pitch) + 1);
  world.addChildAt(ground.g, world.getChildIndex(pool.g) + 1);
  world.addChild(over.g);
  pool.g.blendMode = "add";

  const held = new Map<Container, Held>();
  /** Borrow one property of a node the scene does not own. */
  function hold<K extends keyof Held>(node: Container | null | undefined, key: K, value: Container[K]): void {
    if (!node) return;
    let was = held.get(node);
    if (!was) held.set(node, (was = {}));
    if (!(key in was)) was[key] = node[key];
    if (node[key] !== value) node[key] = value;
  }
  const named = (parent: Container, label: string) => parent.children.find((c) => c.label === label) ?? null;
  const goal = [named(world, "goal_back_net_layer"), named(world, "goal_front_frame_layer")];
  const sparks = [named(world, "world_fx_graphics"), named(world, "world_fx_sprites")];
  const rings = named(host.screenOverlay, "screen_fx_fireworks");
  const edge = named(host.screenOverlay, "contact_edge_flash");
  // Its first child is the Christmas aurora flash; Pixi labels a nameless sprite "Sprite".
  const first = host.screenOverlay.children[0];
  const aurora = first instanceof Sprite && (!first.label || first.label === "Sprite") ? first : null;

  function light({ wallMs: ms, reducedMotion: rm, frame, theme, keeperSprite, strikerSprite, ballSprite }: SceneFxContext) {
    const cam = frame.camera,
      depth = rm ? 0.5 : 1;
    // The stands go first and come back first; the people follow.
    const left = (floor: number, lead = 0) => 1 - (1 - floor) * depth * darkAt(ms + lead);
    const warm = (x: number, z: number) => darkAt(ms) * (rm ? 0.6 : 1) * warmAt(ms, x, z);
    const tint = (node: Container | null, value: number) => hold(node, "tint", value);
    tint(backdrop, litTint(left(LEFT.stands, 40), 0));
    tint(named(world, "hybrid_sky_fill"), litTint(left(LEFT.sky, 40), 0));
    tint(pitch, litTint(left(LEFT.pitch), 0));
    // The posts sink into the dark round him, so the lights can show them to him and to us.
    const hidden = goalHiddenAt(ms);
    for (const part of goal) {
      tint(part, litTint(left(LEFT.goal - 0.48 * hidden), 0.45 * (1 - hidden) * warm(0, -GOAL_DRAG)));
      hold(part, "alpha", 1 - 0.96 * hidden);
    }
    const person = (x: number, z: number, floor = LEFT.people) => litTint(left(floor, -20), warm(x, z));
    for (const parent of [onPitch, inNet])
      for (const node of parent.children) {
        // Icons and the scene's own pooled sprites keep their colours.
        if (!(node instanceof Sprite) || node === host.ledPulse) continue;
        if (node.label?.startsWith("scene_") || node.label?.startsWith("hybrid_npc_icon")) continue;
        const z = node.zIndex / 1000,
          s = cam.focalLength / Math.max(0.8, cam.camZ - z);
        tint(node, person(cam.camX + (node.x + node.width / 2 - 320) / s, z));
      }
    if (strikerSprite) strikerSprite.tint = person(frame.striker.x, frame.striker.z);
    if (keeperSprite) keeperSprite.tint = person(frame.keeper.x, frame.keeper.z, LEFT.keeper);
    if (ballSprite) ballSprite.tint = 0xffffff;

    // The host celebrates at 1867, but in this clip nobody knows yet: its bursts would light the dark.
    for (const node of sparks) hold(node, "visible", ms >= 2640);
    hold(rings, "visible", ms >= 2840);
    hold(edge, "visible", false);
    if (aurora && ms < CUT) hold(aurora, "visible", false);
    // Boards: steady once the lights are back, behind everybody, and no blinking.
    hold(host.ledPulse, "zIndex", -1e6);
    hold(host.ledPulse, "visible", theme === "matchday" && !rm && ms >= LIGHTS_FULL && ms < CUT);
  }

  /** Pool of ball light on the grass, true to the ground perspective. */
  function lightPool(cam: Cam, ms: number, rm: boolean) {
    const lit = darkAt(ms) * (rm ? 0.6 : 1) * ember(ms);
    if (lit <= 0.02) return;
    const ball = ballAt(ms);
    const k = ms < CONTACT ? 2.6 - 1.7 * clamp((ms - CHARGE) / 340) : ms < CATCH ? 1 : 0.8;
    for (const [r0, color] of [
      [6.6, 0x1a0f04],
      [4.6, 0x241507],
      [2.9, 0x321e09],
      [1.5, 0x40290d],
    ] as const) {
      const r = r0 * k;
      for (const { y, s, z } of rows(cam, ball.z - r, ball.z + r)) {
        const w = Math.sqrt(Math.max(0, r * r - (z - ball.z) ** 2)) * s + (y & 1 ? 2 : 0),
          x = 320 + (ball.x - cam.camX) * s;
        const x0 = Math.max(-8, x - w),
          x1 = Math.min(648, x + w);
        pool.box(x0, y, x1 - x0, 1, color, lit);
      }
      pool.flush();
    }
  }

  /** The floodlight itself, pulled out of the roof and down into the ball. */
  function drink(cam: Cam, ms: number) {
    if (ms < 240 || ms >= CONTACT) return;
    const b = ballAt(ms),
      p = project(cam, b.x, b.y, b.z)!;
    for (let i = 0; i < 44; i += 1) {
      const v = (ms - 240 - rnd(i + 3) * 170) / (150 + rnd(i + 21) * 40);
      if (v <= 0 || v >= 1.25) continue;
      const sx = 70 + ((i * 0.618) % 1) * 500,
        sy = cam.horizonY - 26 - rnd(i + 60) * 116,
        bend = (rnd(i + 90) - 0.5) * 60;
      const on = (q: number) => {
        const e = clamp(q) ** 1.8;
        return { x: sx + (p.x - sx) * e + bend * Math.sin(e * Math.PI), y: sy + (p.y - sy) * e };
      };
      const a = on(v),
        m = on(v - 0.12),
        t = on(v - 0.26);
      ground.line(t.x, t.y, m.x, m.y, 0xc9b27a, 1, 0.55);
      if (v < 1) ground.line(m.x, m.y, a.x, a.y, i % 4 ? 0xfff2b4 : 0xffb83a, i % 3 ? 1 : 2, 0.95);
    }
  }

  function bolts(brush: Brush, x: number, y: number, r0: number, len: number, t: number, n: number) {
    const slot = Math.floor(t / 100);
    for (let k = 0; k < n; k += 1) {
      const ang = (rnd(slot * 7 + k * 13) * 1.1 + (k / n) * 2) * Math.PI;
      let px = x + Math.cos(ang) * r0,
        py = y + Math.sin(ang) * r0 * 0.8;
      for (let i = 1; i <= 4; i += 1) {
        const d = r0 + (len * i) / 4,
          wob = (rnd(slot * 31 + k * 5 + i) - 0.5) * 0.9;
        const nx = x + Math.cos(ang + wob) * d,
          ny = y + Math.sin(ang + wob) * d * 0.8;
        brush.line(px, py, nx, ny, 0x8a7bff, 2, 0.9);
        brush.line(px, py, nx, ny, 0xd8f2ff);
        px = nx;
        py = ny;
      }
    }
  }

  function charge(cam: Cam, ms: number, rm: boolean) {
    if (ms < CHARGE || ms >= CONTACT) return;
    const u = clamp((ms - CHARGE) / 340),
      b = ballAt(ms),
      p = project(cam, b.x, b.y, b.z)!,
      floor = project(cam, b.x, 0, b.z)!,
      t = rm ? 0 : ms;
    for (const [k, color, alpha] of [
      [1, 0xc4316f, 0.2],
      [0.66, 0xff6a2c, 0.25],
      [0.36, 0xffb83a, 0.3],
    ] as const) {
      const rx = Math.round((0.35 + 1.5 * u) * k * floor.s);
      ground.oval(floor.x, floor.y, rx, Math.max(1, Math.round(rx * 0.3)), color, alpha);
    }
    for (let i = 0; i < (rm ? 10 : 34); i += 1) {
      const life = 260 + rnd(i) * 160,
        turn = (t + rnd(i + 7) * life) / life,
        ph = turn % 1;
      const ang = rnd(i + 11 + Math.floor(turn) * 31) * Math.PI * 2,
        r = 58 * (0.55 + 0.45 * rnd(i + 3)) * (0.5 + 0.5 * u) * (1 - ph) ** 1.6,
        r2 = r + 3 + 8 * (1 - ph);
      const cx = Math.cos(ang),
        cy = Math.sin(ang) * 0.72 - 0.1;
      if (p.y + cy * r > floor.y + 14) continue;
      over.line(p.x + cx * r, p.y + cy * r, p.x + cx * r2, p.y + cy * r2, [0xfff2b4, 0xffb83a, 0xff5fc8][i % 3]!, ph > 0.6 ? 1 : 2);
    }
    const R = (0.12 + 0.34 * u) * p.s;
    const blobs: Blob[] = [{ x: p.x, y: p.y, r: R, age: 0 }];
    for (let i = 0; i < 9; i += 1) {
      const w = Math.sin(t * 0.021 + i * 2.1);
      blobs.push({
        x: p.x + Math.cos(i * 0.7) * R * 0.55,
        y: p.y - R * 0.15 + Math.sin(i * 0.7) * R * 0.5 - Math.max(0, w) * R * 0.5,
        r: R * (0.62 + 0.18 * w),
        age: 0.1 + 0.25 * rnd(i),
      });
    }
    fire(air, blobs);
    if (u > 0.45) bolts(over, p.x, p.y, R * 0.8, 18 + 30 * u, t, 3);
  }

  /** Burnt lane, row by row: char on both sides and an ember core that cools as the ball gets away. */
  function scorch(cam: Cam, ms: number, theme: keyof typeof TURF) {
    if (ms < CONTACT) return;
    const { singe, char } = TURF[theme];
    for (const { y, s, z } of rows(cam, Math.max(ballAt(ms).z, 0.3), 51.15)) {
      const t = passMs(z),
        age = ms - t;
      if (age < 0) continue;
      const q = Math.floor(z * 3.2),
        jag = 0.7 + rnd(q) * 0.6;
      const x = Math.round(320 + (ballAt(t).x - cam.camX) * s) + Math.round((rnd(q + 50) - 0.5) * 0.12 * s);
      const w = Math.max(1, Math.round(0.34 * jag * s)),
        w2 = Math.max(1, Math.round(0.2 * jag * s));
      ground.box(x - w, y, w * 2, 1, singe);
      ground.box(x - w2, y, w2 * 2, 1, char);
      const heat = clamp(1 - age / 750) * (0.6 + 0.4 * rnd(q + 9));
      if (heat <= 0.08) continue;
      const w3 = Math.max(1, Math.round(0.13 * s * Math.min(1, heat * 1.6)));
      ground.box(x - w3, y, w3 * 2, 1, heat > 0.62 ? 0xffb83a : heat > 0.32 ? 0xff6a2c : 0x9c2c48);
    }
    ground.flush();
  }

  function meteor(cam: Cam, ms: number, rm: boolean) {
    const cool = clamp((ms - COOL) / 340);
    if (ms < CONTACT || cool >= 1) return;
    const b = ballAt(ms),
      p = project(cam, b.x, b.y, b.z);
    if (!p) return;
    // The head shrinks to a hot rim on the way in, so the fire never hides the catch.
    const near = clamp((ms - 1080) / 180),
      t = rm ? 0 : ms,
      blobs: Blob[] = [];
    if (ms < CATCH) {
      const life = (rm ? 170 : 230) * (1 - 0.55 * near);
      for (let te = Math.max(CONTACT, Math.ceil((ms - life) / 7) * 7); te <= ms; te += 7) {
        const k = Math.round(te / 7),
          age = (ms - te) / life,
          at = ballAt(te);
        const q = project(
          cam,
          at.x + (rnd(k) - 0.5) * (0.4 + 0.5 * age),
          Math.max(0.1, at.y + (rnd(k + 500) - 0.5) * (0.35 + 0.4 * age) + 0.12 * age),
          at.z,
        );
        // Sized off the head, not off the near camera: the tail tapers instead of swelling toward us.
        if (q)
          blobs.push({
            x: q.x,
            y: q.y,
            r: 0.62 * (1 - 0.5 * near) * (0.78 + 0.26 * rnd(k + 900)) * (1 - age) ** 0.9 * (p.s * 0.75 + q.s * 0.25),
            age: age * 0.8,
          });
      }
    }
    const R =
      near > 0
        ? cool >= 0.75
          ? 0
          : Math.max(7, (0.6 - 0.36 * near - 0.04 * clamp((ms - CATCH) / 90)) * p.s) * (1 - 0.7 * cool)
        : Math.max(9, 0.6 * p.s);
    if (R > 0) {
      for (let i = 0; i < 12; i += 1) {
        const ang = (i / 12) * Math.PI * 2 + 0.25 * Math.sin(t * 0.017 + i),
          l = 0.55 + 0.4 * Math.sin(t * 0.03 + i * 2.4),
          d = R * (0.55 + 0.45 * l);
        blobs.push({ x: p.x + Math.cos(ang) * d, y: p.y + Math.sin(ang) * d, r: R * 0.42 * (0.7 + 0.5 * l), age: 0.3 });
      }
      blobs.push({ x: p.x, y: p.y, r: R * 1.05, age: 0 });
    }
    fire(air, blobs);
    if (!rm && ms < 1890) bolts(near > 0.25 ? back : air, p.x, p.y, R, Math.min(110, Math.max(12, 1.5 * p.s)), t, 4);
    const floor = b.z > -0.5 ? project(cam, b.x, 0, b.z) : null;
    if (floor)
      for (const [k, alpha] of [
        [2.1, 0.15],
        [1.3, 0.2],
      ] as const) {
        const rx = Math.round(k * floor.s);
        ground.oval(floor.x, floor.y, rx, Math.max(1, Math.round(rx * 0.24)), 0xffb070, alpha);
      }
  }

  /** The pressure ring opens at each man's depth, reaches him, and only then he goes. */
  function pressure(cam: Cam, ms: number, theme: keyof typeof TURF) {
    for (const m of MEN) {
      const t0 = passMs(m.z),
        u = (ms - t0) / 260;
      if (u < 0 || u > 1) continue;
      const b = ballAt(t0),
        p = project(cam, b.x, b.y, m.z);
      if (!p) continue;
      const R = (0.5 + 5.2 * (1 - (1 - u) ** 1.6)) * p.s,
        n = Math.min(260, Math.max(24, Math.round(R * 4.4))),
        floor = cam.horizonY + cam.camY * p.s,
        size = u < 0.4 ? 2 : 1;
      for (let i = 0; i < n; i += 1) {
        if (u > 0.45 && (i & 3) > (u > 0.75 ? 0 : 1)) continue;
        const ang = (i / n) * Math.PI * 2,
          y = p.y + Math.sin(ang) * R;
        if (y <= floor) over.box(p.x + Math.cos(ang) * R, y, size, size, u < 0.35 ? 0xeaf7ff : 0x9fd0ff, 0.75 - 0.4 * u);
      }
      for (let i = 0; i < 14; i += 1)
        ground.disc(
          p.x + (i % 2 ? 1 : -1) * R * (0.75 + 0.3 * rnd(i + m.z)),
          floor - rnd(i) * 0.5 * p.s,
          (0.1 + 0.22 * u) * p.s * (1 - u * 0.5),
          TURF[theme].wash,
          0.55 * (1 - u),
        );
    }
  }

  function debris(cam: Cam, ms: number, theme: keyof typeof TURF) {
    const { tuft, soil, dust } = TURF[theme];
    for (let te = Math.max(CONTACT, Math.ceil((ms - 620) / 14) * 14); te <= ms; te += 14) {
      const b = ballAt(te);
      if (b.z < 1 || b.z > 50.9) continue;
      const k = Math.round(te / 14),
        s = (ms - te) / 1000;
      for (const i of [0, 1]) {
        const side = i ? 1 : -1,
          y = (2.4 + 4 * rnd(k + i * 31)) * s - 9 * s * s;
        const q = y < 0 ? null : project(cam, b.x + side * (0.2 + (1 + 3.4 * rnd(k + i * 77)) * s), y, b.z - 3 * s);
        if (!q || q.s > 160) continue;
        const size = Math.max(1, Math.round((0.05 + 0.08 * rnd(k + 5)) * q.s));
        over.box(q.x, q.y, size, size, rnd(k + i * 3) < 0.25 ? 0xff8a3a : rnd(k + i) < 0.6 ? tuft : soil);
      }
    }
    // Dust where men land and slide.
    for (const m of MEN) {
      const a = (ms - hitMs(m) - (m.fate === "fly" ? 370 : 60)) / 420;
      if (a < 0 || a > 1 || ms >= CUT) continue;
      const side = m.x < 0.3 ? -1 : 1,
        x = m.x + side * (m.fate === "fly" ? 1.9 : 0.9);
      for (let i = 0; i < 9; i += 1) {
        const u = clamp(a + (rnd(i) - 0.5) * 0.2),
          q = project(cam, x + (rnd(i + 4) - 0.5) * 1.6, 0.1 + 0.4 * u * rnd(i + 9), m.z - (m.fate === "fly" ? 1.3 : 0.4));
        if (q && q.s <= 90) over.disc(q.x, q.y, (0.1 + 0.16 * u) * q.s, dust, 0.55 * (1 - u));
      }
    }
  }

  /** Speed streaks fixed in the world: they only race because the camera does. */
  function wind(cam: Cam, ms: number) {
    const v = (cameraAt(ms - 16, false).camZ - cam.camZ) / 0.016;
    if (v < 12 || ms > 1950) return;
    for (let i = 0; i < 46; i += 1) {
      const z = 1 + rnd(i) * 56,
        x = 0.4 + (i % 2 ? 1 : -1) * (2.2 + 6 * rnd(i + 40)),
        y = 0.2 + 5.5 * rnd(i + 80);
      const a = project(cam, x, y, z),
        b = project(cam, x, y, z + 0.03 * v);
      if (a && b && a.s <= 130) over.line(a.x, a.y, b.x, b.y, 0xcfe6f4, 1, 0.5);
    }
  }

  /** While he holds it the fire splits round him and streams away behind. */
  function shield(cam: Cam, ms: number, rm: boolean) {
    const u = clamp((ms - CATCH) / 110) * (1 - clamp((ms - 1870) / 90));
    if (ms < CATCH || u <= 0) return;
    const b = ballAt(ms),
      s = project(cam, b.x, b.y, b.z)!.s,
      t = rm ? 0 : ms,
      blobs: Blob[] = [];
    for (let i = 0; i < 13; i += 1) {
      const ang = Math.PI * (-0.14 + (1.28 * i) / 12),
        reach = 1 + 0.16 * Math.sin(t * 0.023 + i * 2.3);
      for (let k = 0; k < 15; k += 1) {
        const v = (k + (rm ? 0.5 : (t / 27 + i * 0.37) % 1)) / 15,
          open = (0.45 + 0.85 * Math.sqrt(v)) * reach * u;
        const q = project(cam, b.x + Math.cos(ang) * open * 0.95, Math.max(0.1, b.y - 0.05 + Math.sin(ang) * open), b.z - 0.5 - 3.4 * v);
        if (q) blobs.push({ x: q.x, y: q.y, r: (0.36 - 0.26 * v) * s * u, age: 0.1 + 0.7 * v });
      }
    }
    fire(back, blobs);
  }

  /** Two boot furrows of torn turf from the catch to where he sits. */
  function furrows(cam: Cam, ms: number, rm: boolean, x0: number, theme: keyof typeof TURF) {
    if (ms < CATCH || ms >= CUT) return;
    const { tuft, soil, clod } = TURF[theme],
      zNow = keeperZ(ms) + 0.3;
    for (const side of [-1, 1]) {
      const wx = x0 + side * 0.42;
      for (const { y, s, z } of rows(cam, zNow, 7.05)) {
        const q = Math.floor(z * 5) + (side + 1) * 40;
        if (rnd(q + 300) < 0.14) continue;
        const w = Math.max(1, Math.round(0.085 * (0.55 + 0.9 * rnd(q)) * s)),
          x = Math.round(320 + (wx + (rnd(q + 90) - 0.5) * 0.09 - cam.camX) * s);
        ground.box(x - w, y, w * 2, 1, 0x2b2219);
        if (w > 1) ground.box(x + (side > 0 ? 0 : -w), y, w, 1, 0x1c1713);
      }
      ground.flush();
      for (let z = 6.9, i = 0; z > zNow; z -= 0.38, i += 1) {
        const q = project(cam, wx + side * (0.16 + 0.22 * rnd(i + side * 9 + 20)), 0, z);
        if (!q) continue;
        const size = Math.max(1, Math.round((0.05 + 0.05 * rnd(i + 70)) * q.s));
        ground.box(q.x, Math.round(q.y) - 1, size + 1, size, i % 3 ? 0x3d2f20 : clod);
      }
      if (rm || ms >= 1940) continue;
      for (let i = 0; i < 7; i += 1) {
        const ph = ((ms + i * 37) % 260) / 260;
        const q = project(cam, x0 + side * (0.45 + 1.1 * ph * rnd(i)), 0.1 + 3 * ph * (1 - ph) * rnd(i + 5), zNow + 0.8 * ph);
        if (!q) continue;
        const size = Math.max(1, Math.round(0.07 * q.s));
        over.box(q.x, q.y, size, size, i % 3 ? tuft : soil);
      }
    }
  }

  function smoke(cam: Cam, ms: number, rm: boolean) {
    if (ms <= COOL || ms >= 2440) return;
    const b = ballAt(ms),
      thin = 1 - clamp((ms - 2280) / 160);
    for (let i = 0; i < 9; i += 1) {
      const v = (ms - COOL) / 700,
        ph = rm ? i / 9 : (v + i / 9) % 1;
      if (v < ph) continue;
      const q = project(cam, b.x + 0.25 * Math.sin(i * 2 + ph * 4), b.y + 0.2 + 2.2 * ph, b.z);
      if (q) back.disc(q.x, q.y, (0.09 + 0.16 * ph) * q.s, ph < 0.3 ? 0x6d6a80 : 0x9a9bb0, 0.7 * (1 - ph) * thin);
    }
  }

  function fireworks(ms: number, rm: boolean) {
    for (const [t0, x, y, palette, size] of FIREWORKS) {
      const a = ms - t0,
        [color, hot] = SPARK[palette];
      if (a < 0 && a > -220 && !rm) {
        const top = y - (95 * a) / 220;
        sky.line(x, top, x, top + 7, 0xfff2b4);
      }
      if (a < 0 || a > 900) continue;
      const u = rm ? 0.55 : a / 900,
        R = 40 * size * (1 - (1 - Math.min(1, u * 1.25)) ** 3);
      for (let i = 0; i < 22; i += 1)
        for (const [k, px] of [
          [1, 2],
          [0.82, 1],
          [0.66, 1],
          [0.45, 1],
        ] as const) {
          if (u > 0.55 && rnd(i * 5 + k * 10 + Math.floor(a / 90)) < (u - 0.5) * 1.9) continue;
          const r = R * k * (i % 2 ? 1 : 0.72),
            ang = (i / 22) * Math.PI * 2;
          sky.box(x + Math.cos(ang) * r, y + Math.sin(ang) * r + 14 * u * u * k, px, px, k === 1 && u < 0.4 ? hot : color);
        }
    }
  }

  /** The referee's card is blown out of his hand and flutters off beside him. */
  function card(cam: Cam, ms: number) {
    const ref = MEN.find((m) => m.team === "ref")!,
      v = (ms - passMs(ref.z) - 45) / 420;
    if (v < 0 || v >= 1) return;
    const q = project(cam, ref.x + 0.5 + 3.4 * v, 1.7 + 2.2 * Math.sin(v * Math.PI * 0.8), ref.z - 2.5 * v);
    if (!q || q.s > 44) return;
    const flat = Math.abs(Math.cos(v * Math.PI * 4)),
      w = Math.max(1, Math.round(4 * flat));
    over.box(Math.round(q.x) - 1, Math.round(q.y) - 1, w + 2, 7, 0x0e1528);
    over.box(q.x, q.y, w, 5, flat > 0.5 ? 0xffd93b : 0xd9a520);
  }

  /** Last shot, far away: a lost ball beside him and his own little rain cloud. */
  function sulk({ frame, keeper, wallMs: ms, reducedMotion: rm, theme }: SceneFxContext) {
    if (ms < CUT || !keeper) return;
    const cam = frame.camera,
      p = project(cam, frame.ball.x, 0, frame.ball.z)!,
      x = Math.round(p.x) + 2,
      y = Math.round(p.y) - 4;
    const skin = theme === "christmas" ? [0xff8124, 0xffdc47] : [0xbbc5c9, 0xf9f9f6];
    air.box(x - 3, y + 3, 7, 1, 0x0e1528, 0.45);
    air.flush();
    air.box(x - 2, y - 3, 5, 7, 0x1a1420);
    air.box(x - 3, y - 2, 7, 5, 0x1a1420);
    air.flush();
    air.box(x - 1, y - 2, 3, 5, skin[0]!);
    air.box(x - 2, y - 1, 5, 3, skin[0]!);
    air.box(x - 1, y - 2, 3, 2, skin[1]!);
    air.box(x - 2, y - 1, 3, 2, skin[1]!);
    air.box(x, y, 1, 1, 0x3a3d52);
    air.flush();
    const cx = Math.round(keeper.head.x),
      cy = Math.round(keeper.head.y) - 14;
    for (const [dx, dy, w, h, color] of [
      [-7, -1, 15, 5, 0x0e1528],
      [-5, -3, 9, 8, 0x0e1528],
      [-6, 0, 13, 3, 0x6d7390],
      [-4, -2, 7, 4, 0x8d94b0],
    ] as const)
      air.box(cx + dx, cy + dy, w, h, color);
    air.flush();
    for (let i = 0; i < 3; i += 1) {
      const fall = rm ? 2 * (i % 2) : Math.floor(ms / 60 + i * 2) % 5;
      air.box(cx - 4 + i * 4, cy + 5 + fall, 1, 2, 0x9fd0ff);
    }
    air.flush();
  }

  /** The renderer has no face for keeper-sheet men, so the near ones get theirs here. */
  function face(cam: Cam, man: SceneActor) {
    const at = man.nativeFrame ? NATIVE_HEAD[man.nativeFrame] : undefined;
    if (!at || man.face === "none") return;
    const p = project(cam, man.xM, 0, man.zM);
    if (!p || p.x < -60 || p.x > 700) return;
    const k = Math.min(1.25, (1.85 * p.s) / 84),
      px = Math.round(k * 84);
    if (px < 40) return;
    const dazed = man.face === "dazed";
    const t = tools.texture(`man:${px >= 66}:${dazed}`, () => manFace(px, dazed));
    const node = tools.sprite(onPitch, t, p.x + at[0] * k - 5, p.y - man.liftPx - at[1] * k - 3, sceneDepth(man.zM) + 1);
    return node;
  }

  return {
    apply(context) {
      const { wallMs: ms, reducedMotion: rm, frame, theme } = context;
      const cam = frame.camera,
        turf = theme === "christmas" ? "christmas" : "matchday";
      for (const { g } of brushes) g.clear();
      const behind = frame.ball.z < -0.1 ? inNet : onPitch;
      for (const { g } of [air, back]) if (g.parent !== behind) behind.addChild(g);
      air.g.zIndex = sceneDepth(frame.ball.z) + 2;
      back.g.zIndex = sceneDepth(frame.keeper.z) - 1;
      light(context);
      for (const man of frame.actors) {
        const node = face(cam, man);
        const body = node && onPitch.children.find((c) => c.zIndex === sceneDepth(man.zM) && c.label?.startsWith("hybrid_npc_"));
        if (node && body) node.tint = body.tint;
      }
      if (ms < CUT) lightPool(cam, ms, rm);
      if (!rm) drink(cam, ms);
      scorch(cam, ms, turf);
      furrows(cam, ms, rm, frame.keeper.x, turf);
      charge(cam, ms, rm);
      if (ms < CUT) {
        shield(cam, ms, rm);
        meteor(cam, ms, rm);
        if (!rm && ms >= CONTACT) {
          pressure(cam, ms, turf);
          debris(cam, ms, turf);
          wind(cam, ms);
          card(cam, ms);
        }
        smoke(cam, ms, rm);
      }
      if (frame.keeper.frame.startsWith("sit_")) tools.shadow(frame.keeper.x, frame.keeper.z - 0.4, 0, 1.75, cam);
      fireworks(ms, rm);
      sulk(context);
      for (const b of brushes) b.flush();
    },
    destroy() {
      for (const [node, was] of held) if (!node.destroyed) Object.assign(node, was);
      held.clear();
      for (const { g } of brushes) g.destroy();
    },
  };
};

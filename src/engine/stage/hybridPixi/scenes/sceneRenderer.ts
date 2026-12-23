import { Container, Sprite, Texture } from "pixi.js";
import { PixelBuffer } from "../../pixelArtFactory";
import { projectPitch } from "../../pitchProjection";
import { dressKeeper } from "../../keeperKit";
import { recolorOptionAFrameBuffer } from "../../optionAAtlas";
import { buildHybridShadowEllipse } from "../fxSprites";
import type { HybridCameraState } from "../../hybrid/types";
import type { HybridRendererHost, HybridRendererOptions, HybridTextureFactory } from "../hybridRenderer";
import type { SceneSheets } from "./index";
import type { SceneDraw, SceneFxContext, SceneTools, SceneFxFactory } from "./types";
import { placeBody } from "../../hybrid/scenes/geometry";
import { pitchPoint, sceneBallDepth, sceneDepth, type Face } from "../../hybrid/scenes/types";
const INK = "#0E1528";
/** Football of any size: icosahedron patches on a turning sphere. */
function ballArt(d: number, step: number, glow: boolean, winter: boolean): PixelBuffer {
  const c = d + 4,
    buf = new PixelBuffer(c, c),
    r = d / 2,
    m = (c - 1) / 2;
  const phi = (1 + Math.sqrt(5)) / 2,
    L = Math.hypot(1, phi);
  const vs: [number, number, number][] = [];
  for (const a of [-1, 1])
    for (const b of [-phi, phi]) vs.push([0, a / L, b / L], [a / L, b / L, 0], [b / L, 0, a / L]);
  const ang = (step / 16) * Math.PI * 2,
    ca = Math.cos(ang),
    sa = Math.sin(ang);
  const cut = d <= 9 ? 0.95 : d <= 14 ? 0.92 : 0.915;
  for (let y = 0; y < c; y += 1)
    for (let x = 0; x < c; x += 1) {
      const nx = (x - m) / r,
        ny = (y - m) / r,
        q = nx * nx + ny * ny;
      if (q > 1.0) continue;
      const edge = Math.hypot(Math.abs(x - m) + 1, y - m) > r || Math.hypot(x - m, Math.abs(y - m) + 1) > r;
      if (edge) {
        buf.setPixel(x, y, glow ? "#FF5FC8" : "#2B2D3E");
        continue;
      }
      const nz = Math.sqrt(1 - q);
      const wy = ny * ca - nz * sa,
        wz = ny * sa + nz * ca,
        tx = nx * 0.94 + wy * 0.34,
        ty = wy * 0.94 - nx * 0.34;
      let best = -1;
      for (const v of vs) best = Math.max(best, v[0] * tx + v[1] * ty + v[2] * wz);
      const light = -0.45 * nx - 0.62 * ny + 0.64 * nz;
      if (best > cut) buf.setPixel(x, y, light > 0.55 ? "#58586A" : "#3A3D52");
      else if (winter) buf.setPixel(x, y, light > 0.42 ? "#FFDC47" : "#FF8124");
      else buf.setPixel(x, y, light > 0.42 ? "#F1F3F3" : light > 0.02 ? "#BBC5C9" : "#858C9E");
    }
  return buf;
}
/** "!!" or "?" above a head, `h` px tall. */
function iconArt(question: boolean, h: number): PixelBuffer {
  const w = question ? 7 : 9,
    u = h >= 12 ? 1 : 0,
    src = new PixelBuffer(w + 6, h + 4),
    gold = "#FBD65D",
    orange = "#FF7A2F",
    x0 = 3,
    t = 2 + u;
  if (question) {
    src.fillRect(x0, 3, 2, 2, gold);
    src.fillRect(x0 + 1, 2, 5, 2, gold);
    src.fillRect(x0 + 5, 3, 2, Math.round(h * 0.3), gold);
    src.fillRect(x0 + 3, 2 + Math.round(h * 0.38), 3, 2, gold);
    src.fillRect(x0 + 2, 3 + Math.round(h * 0.42), 2, Math.max(1, Math.round(h * 0.2)), gold);
    src.fillRect(x0 + 2, h, 2, 2, orange);
  } else
    for (const x of [x0, x0 + t + 2]) {
      src.fillRect(x, 2, t, h - 4, gold);
      src.fillRect(x, h, t, 2, orange);
    }
  const out = src.clone();
  for (let y = 0; y < src.height; y += 1)
    for (let x = 0; x < src.width; x += 1) {
      if (src.hasPixel(x, y)) continue;
      if (src.hasPixel(x - 1, y) || src.hasPixel(x + 1, y) || src.hasPixel(x, y - 1) || src.hasPixel(x, y + 1))
        out.setPixel(x, y, INK);
    }
  return out;
}

/** Eyes and mouth round the baked forehead point; only ever on top of the head. */
function stampFace(buf: PixelBuffer, hx: number, hy: number, px: number, face: Face, bear: boolean, look = 0): void {
  if (face === "none") return;
  const big = px >= 96,
    mid = px >= 68 && !big;
  const put = (x: number, y: number, w: number, h: number, hex: string) => {
    for (let j = 0; j < h; j += 1)
      for (let i = 0; i < w; i += 1)
        if (buf.hasPixel(hx + x + i, hy + y + j)) buf.setPixel(hx + x + i, hy + y + j, hex);
  };
  const ink = "#1A1420",
    white = bear ? "#F2E3C8" : "#F9F9F6",
    red = "#7A1F2B",
    teeth = "#F9F9F6",
    brow = bear ? "#2E1A12" : "#3A2218";
  if (!big && !mid) {
    if (px < 40) return;
    // 44 / 56 px: one pixel per eye.
    if (face === "shut" || face === "happy" || face === "calm") {
      put(-3, 0, 2, 1, ink);
      put(1, 0, 2, 1, ink);
    } else
      for (const x of [-3, 1]) {
        put(x, 0, 2, 1, white);
        put(x === 1 ? 1 : -2, 0, 1, 1, ink);
      }
    if (face === "wide" || face === "despair") put(-1, 2, 2, 1, red);
    else if (face === "happy" || face === "grin") put(-2, 2, 4, 1, teeth);
    return;
  }
  const e = big ? 3 : 2,
    L = big ? -6 : -4,
    R = big ? 3 : 1,
    y = big ? 1 : 0,
    my = big ? 7 : 3;
  for (const [x, right] of [
    [L, false],
    [R, true],
  ] as const) {
    if (face === "shut" || face === "calm") {
      put(x, y + 1, e, 1, ink);
      if (face === "calm") put(x, y - 1, e, 1, brow);
      continue;
    }
    if (face === "happy") {
      put(x, y + 1, 1, 1, ink);
      put(x + 1, y, e - 1, 1, ink);
      put(x + e, y + 1, 1, 1, ink);
      continue;
    }
    put(x, face === "wide" ? y - 1 : y, e, face === "wide" ? e + 1 : e, white);
    if (face === "despair") {
      put(x + (right ? 0 : 1), y + 1, e - 1, e - 1, ink);
      put(right ? x + 1 : x, y - 1, e - 1, 1, brow);
      put(right ? x : x + e - 1, y - 2, 1, 1, brow);
      continue;
    }
    put(
      x + (look ? (look > 0 ? e - (big ? 2 : 1) : 0) : right ? 0 : e - 1) - (big && !right && !look ? 1 : 0),
      y,
      big ? 2 : 1,
      face === "wide" ? e - 1 : e,
      ink,
    );
    put(x, face === "wide" ? y - 3 : y - 1, e, 1, brow);
  }
  if (face === "wide") put(-2, my, big ? 4 : 3, big ? 3 : 2, red);
  else if (face === "happy" || face === "grin") {
    put(big ? -4 : -3, my - 1, big ? 8 : 5, 1, teeth);
    put(big ? -3 : -2, my, big ? 6 : 3, 1, red);
  } else if (face === "despair") {
    put(-2, my, big ? 4 : 3, 1, red);
    put(big ? -3 : -3, my + 1, 1, 1, red);
    put(big ? 2 : 1, my + 1, 1, 1, red);
  } else if (face === "focus") put(-1, my, 2, 1, red);
}

export class SceneRenderer implements SceneTools {
  readonly icons: Sprite[] = [];
  private readonly tex = new Map<string, Texture>();
  private readonly pool: Sprite[] = [];
  private used = 0;
  private readonly fx;
  private context: SceneFxContext | null = null;
  wantsStill: boolean;
  private readonly sortable;
  constructor(
    readonly host: HybridRendererHost,
    readonly sheets: SceneSheets,
    factory: SceneFxFactory | null,
    private readonly icon: HybridRendererOptions["hostIcon"],
    private readonly textures: HybridTextureFactory,
  ) {
    this.sortable = host.behindGoal!.sortableChildren;
    host.behindGoal!.sortableChildren = true;
    this.fx = factory?.(this);
    this.wantsStill = this.fx?.still !== undefined;
  }
  texture(key: string, build: () => PixelBuffer): Texture {
    let t = this.tex.get(key);
    if (!t) {
      t = this.textures.fromBuffer(build());
      this.tex.set(key, t);
    }
    return t;
  }
  sprite(layer: Container, t: Texture, x: number, y: number, z: number, s = 1): Sprite {
    let sp = this.pool[this.used];
    if (!sp) {
      sp = new Sprite();
      sp.label = `scene_${this.used}`;
      this.pool[this.used] = sp;
    }
    this.used += 1;
    if (sp.parent !== layer) layer.addChild(sp);
    sp.tint = 0xffffff;
    sp.rotation = 0;
    sp.texture = t;
    sp.anchor.set(0, 0);
    sp.scale.set(s, s);
    sp.alpha = 1;
    sp.position.set(Math.round(x), Math.round(y));
    sp.zIndex = z;
    sp.visible = true;
    return sp;
  }
  hide(): void {
    for (const s of this.pool) s.visible = false;
  }

  shadow(x: number, z: number, y: number, widthM: number, cam: HybridCameraState): void {
    const p = projectPitch({ xM: x, yM: 0, zM: z }, cam);
    if (!p.visible || p.screenX < -60 || p.screenX > 700) return;
    const k = Math.max(0.45, 1 - y / 9),
      w = Math.max(3, Math.min(160, Math.round(widthM * p.scale * k)));
    const h = Math.max(2, Math.round(w * Math.min(0.42, Math.max(0.24, cam.camY / p.depthM + 0.06))));
    this.sprite(
      this.host.shadows,
      this.texture(`sh${w}x${h}`, () => buildHybridShadowEllipse(w, h)),
      p.screenX - w / 2 - 1,
      p.screenY - h / 2 - 1,
      0,
    );
  }

  private bodyTexture(kind: "keeper" | "striker", draw: SceneDraw, at: NonNullable<ReturnType<typeof placeBody>>): Texture {
    const { rig, rigSpec } = draw;
    const b = draw.frame[kind];
    const { bucket, m, key, ax, ay } = at;
    return this.texture([kind, key, b.face, b.lookDir].join(":"), () => {
      const [x, y, w, h] = m.rect;
      let buf: PixelBuffer;
      if (kind === "keeper") {
        buf = new PixelBuffer(w, h);
        buf.blitFrom(this.sheets.keeperSheet, x, y, w, h, 0, 0);
        dressKeeper(buf, draw.keeperKit ?? null);
      } else
        buf = recolorOptionAFrameBuffer(this.sheets.strikerSheet, this.sheets.striker[key]!, w, rigSpec, {
          smallArt: bucket < 100,
        });
      if (kind === "keeper" || this.sheets.striker[key]!.front)
        stampFace(
          buf,
          ax + m.head[0],
          ay + m.head[1],
          bucket,
          b.face,
          kind === "striker" && rig === "bear",
          b.lookDir,
        );
      return buf;
    });
  }

  /** Builds the two bodies' textures for a later moment, without drawing them. */
  prewarm(draw: SceneDraw): void {
    for (const kind of ["striker", "keeper"] as const) {
      const at = placeBody(this.sheets, kind, draw.frame[kind], draw.frame.camera, draw.rig);
      if (at) this.bodyTexture(kind, draw, at);
    }
  }

  private body(kind: "keeper" | "striker", draw: SceneDraw) {
    const { frame, rig, wallMs } = draw;
    const b = frame[kind];
    const at = placeBody(this.sheets, kind, b, frame.camera, rig);
    if (!at) return null;
    const { p, head } = at;
    const layer = (b.inNet ?? b.z < -0.1) ? this.host.behindGoal! : this.host.onPitch;
    const z = sceneDepth(b.z);
    const t = this.bodyTexture(kind, draw, at);
    this.shadow(b.x, b.z, b.y, b.shadowWidthM ?? 0.72, frame.camera);
    const sprite = this.sprite(layer, t, at.x, at.y, z, at.scale);
    if (b.icon) {
      const px = p.scale > 24 ? 13 : 9;
      const it =
        b.icon === "dazed"
          ? this.icon?.(b.icon, (Math.floor(wallMs / 100) % 2) as 0 | 1)
          : this.texture("icon:" + b.icon + px, () => iconArt(b.icon === "question", px));
      if (it)
        this.icons.push(
          this.sprite(
            layer,
            it,
            head.x - it.width / 2,
            head.y - 10 * at.scale - it.height - 1 - (Math.floor(wallMs / 120) % 2),
            z + 5,
          ),
        );
    }
    return { at, sprite };
  }
  apply(draw: SceneDraw) {
    this.icons.length = 0;
    this.hide();
    this.used = 0;
    const { frame, theme } = draw;
    const striker = this.body("striker", draw);
    const keeper = this.body("keeper", draw);
    const b = frame.ball;
    const p = projectPitch(pitchPoint(b), frame.camera);
    let ballSprite = null;
    if (b.visible && p.visible) {
      const d = b.sizePx,
        step = ((Math.round(b.spin * 2.2) % 16) + 16) % 16;
      const t = this.texture([theme, d, step, b.glow].join(":"), () =>
        ballArt(d, step, !!b.glow, theme === "christmas"),
      );
      const owner = b.behind && frame[b.behind];
      const net = owner ? (owner.inNet ?? owner.z < -0.1) : b.z < -0.1;
      this.shadow(b.x, b.z, b.y, 0.34 * Math.max(1.05, 1.9 - p.scale / 100), frame.camera);
      ballSprite = this.sprite(
        net ? this.host.behindGoal! : this.host.onPitch,
        t,
        p.screenX - t.width / 2,
        p.screenY - t.height / 2,
        sceneBallDepth(frame),
      );
    }
    this.context = {
      ...draw,
      striker: striker?.at ?? null,
      keeper: keeper?.at ?? null,
      keeperSprite: keeper?.sprite ?? null,
      strikerSprite: striker?.sprite ?? null,
      ballSprite,
    };
    this.fx?.apply(this.context);
  }
  takeStill(): void {
    this.wantsStill = false;
    if (this.context) this.fx?.still?.(this.context);
  }
  destroy(): void {
    this.fx?.destroy();
    this.host.behindGoal!.sortableChildren = this.sortable;
    for (const s of this.pool) s.destroy();
    for (const t of this.tex.values()) t.destroy(true);
    this.pool.length = 0;
    this.tex.clear();
  }
}

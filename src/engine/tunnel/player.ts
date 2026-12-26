/** Draws the tunnel on a canvas. The page owns every fact and button; this only shows them. */
import type { SkinDefinition, SkinRarity } from "@/contracts/skins";
import type { StageCueId } from "@/contracts/stage";
import { drawLedText, LED_ADVANCE } from "../locker/ledFont";
import { signatureBeatAt } from "../stage/celebrationPlan";
import type { Face } from "../stage/faceStamp";
import { SKIN_RARITY_TOKENS } from "@/ui/tokens";
import { hoardings, paintTunnel, RARITY_LIGHT, type TunnelLight } from "./art";
import { ANCHOR_X, ANCHOR_Y, createCast, RUN_FRAMES, type Cast, type CastMember, type FigurePx } from "./cast";
import { layoutTunnel, type SceneKind, type TunnelLayout, type TunnelView } from "./layout";
import { isBigRarity, revealTimeline, sampleRevealAt, type RevealPace } from "./reveal";

export type TunnelCue =
  | { readonly type: "lamp" | "step" | "board" }
  | { readonly type: "rarity" | "out"; readonly rarity: SkinRarity }
  | { readonly type: "stage"; readonly cueId: StageCueId; readonly rarity: SkinRarity };

export type TunnelScene =
  /** The page: three players in front of the tunnel. The middle one celebrates once. */
  | { readonly kind: "cast"; readonly skins: readonly [SkinDefinition, SkinDefinition, SkinDefinition]; readonly sign: string; readonly celebrate: boolean }
  | { readonly kind: "reveal"; readonly skin: SkinDefinition; readonly pace: RevealPace }
  /** Everyone from a ×10; `star` stands in front. */
  | { readonly kind: "photo"; readonly skins: readonly SkinDefinition[]; readonly star: number; readonly walkOn: boolean };

export interface TunnelOptions extends TunnelView {
  readonly winter: boolean;
  readonly reduced: boolean;
}

interface Callbacks {
  readonly onCue?: (cue: TunnelCue) => void;
  /** The result may be shown. Also called when the pictures cannot load. */
  readonly onSettled?: () => void;
}

const PX_PER_METRE = 116 / 1.8;
const REST_SIGN = "#FFC83D";
const MAX_CACHED_ROOMS = 24;

export const boardName = (skin: SkinDefinition): string => skin.name.replace(" #", " ").toUpperCase();

export function mountTunnel(
  canvas: HTMLCanvasElement,
  first: TunnelScene,
  options: TunnelOptions,
  { onCue, onSettled }: Callbacks = {},
  cast: Cast = createCast(),
) {
  const target = canvas.getContext("2d");
  if (!target) throw new Error("Canvas is not available");
  const ctx = target;
  const buffer = document.createElement("canvas");
  const c = buffer.getContext("2d")!;
  const rooms = new Map<string, HTMLCanvasElement>();

  let view = options;
  let scene = first;
  let members: readonly (CastMember | null)[] = [];
  /** Null until the pictures of the scene are there. */
  let startedAt: number | null = null;
  let settled = false;
  let skipped = false;
  let disposed = false;
  let raf = 0;
  let lastFrame = -1;
  const played = new Set<string>();
  let request = 0;

  const rarityOf = (): SkinRarity | null => {
    if (scene.kind === "reveal") return scene.skin.rarity;
    if (scene.kind === "photo") return scene.skins[scene.star]!.rarity;
    return null;
  };

  function room(shape: TunnelLayout, light: TunnelLight): HTMLCanvasElement {
    const key = [shape.w, shape.h, shape.cx, shape.feet, shape.hw, shape.ht, light.rarity, light.lit, light.power, light.winter].join();
    const known = rooms.get(key);
    if (known) return known;
    const made = document.createElement("canvas");
    made.width = shape.w;
    made.height = shape.h;
    const m = made.getContext("2d")!;
    const image = m.createImageData(shape.w, shape.h);
    paintTunnel(image.data, shape, light);
    m.putImageData(image, 0, 0);
    for (const board of hoardings(shape)) drawLedText(m, board.text, board.x, board.y, board.color);
    rooms.set(key, made);
    if (rooms.size > MAX_CACHED_ROOMS) rooms.delete(rooms.keys().next().value!);
    return made;
  }

  function sign(shape: TunnelLayout, label: string, color: string) {
    const width = Math.max(75, label.length * LED_ADVANCE + 13);
    const x = shape.cx - Math.floor(width / 2);
    const y = shape.feet - 26 - shape.ht - 24;
    for (const [inset, fill] of [[-1, "#0B0B0E"], [0, "#384047"], [1, "#0A0B12"]] as const) {
      c.fillStyle = fill;
      c.fillRect(x + inset, y + inset, width - 2 * inset, 15 - 2 * inset);
    }
    drawLedText(c, label, shape.cx - Math.floor((label.length * LED_ADVANCE - 1) / 2), y + 4, color);
  }

  function stand(member: CastMember | null, frame: string, face: Face, px: FigurePx, x: number, y: number, lift = 0) {
    const figure = member?.figure(frame, face, px) ?? member?.figure("t_front", "calm", px);
    if (!figure) return;
    const half = Math.max(10, Math.round((figure.right - figure.left) * 0.42 * (lift ? 0.7 : 1)));
    c.fillStyle = "rgb(7 9 15 / 0.5)";
    c.fillRect(x - half, y - 1, 2 * half, 2);
    c.fillRect(x - half + 3, y - 2, 2 * half - 6, 4);
    c.drawImage(figure.art, x - ANCHOR_X, y - ANCHOR_Y - lift);
  }

  /** The skin's own celebration, then its last pose. Travel is shortened when the frame is narrow. */
  function celebrate(member: CastMember | null, px: FigurePx, x: number, y: number, ms: number, space: number) {
    const signature = member?.signature;
    if (!signature) return stand(member, "t_front", "calm", px, x, y);
    const at = view.reduced ? signature.durationMs : Math.min(ms, signature.durationMs);
    const { beat, liftM, xM } = signatureBeatAt(signature.beats, at, signature.durationMs);
    const metre = PX_PER_METRE * (px / 116);
    const farthest = Math.max(...signature.beats.map((b) => Math.abs(b.xM ?? 0)));
    const travel = view.reduced || !farthest ? 0 : Math.min(metre, space / farthest);
    stand(member, beat.frame, beat.face ?? "none", px, x + Math.round(xM * travel), y, view.reduced ? 0 : Math.round(liftM * metre));
  }

  function confetti(shape: TunnelLayout, ms: number, color: string, count: number) {
    if (view.reduced || ms > 1800) return;
    let seed = 7;
    const next = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const t = ms / 1000;
    for (let i = 0; i < count; i += 1) {
      const angle = next() * 6.28;
      const speed = 60 + next() * 130;
      const x = Math.round(shape.cx + Math.cos(angle) * speed * t * 1.3);
      const y = Math.round(shape.feet - 70 + Math.sin(angle) * speed * t - 40 * t + 120 * t * t);
      const size = next() > 0.7 ? 2 : 1;
      if (y > shape.feet + 12) continue;
      c.fillStyle = [color, "#F3F6F5", "#8A5A00"][i % 3]!;
      c.fillRect(x, y, size, size);
    }
  }

  function snow(shape: TunnelLayout, now: number) {
    if (!view.winter) return;
    c.fillStyle = "#F3F8F6";
    const t = view.reduced ? 0 : now / 1000;
    for (let i = 0; i < 46; i += 1) {
      const y = (i * 53 + t * (14 + (i % 5) * 4)) % shape.h;
      c.fillRect(Math.round((i * 97 + Math.sin(t + i) * 5) % shape.w), Math.round(y), 1, 1);
    }
  }

  function cue(id: string, event: TunnelCue) {
    if (played.has(id)) return;
    played.add(id);
    onCue?.(event);
  }

  /** Cues of the celebration itself, once each. */
  function celebrationCues(member: CastMember | null, ms: number, rarity: SkinRarity) {
    const beats = member?.signature?.beats ?? [];
    beats.forEach((beat, i) => {
      if (beat.cue && ms >= beat.atMs) cue(`beat-${i}`, { type: "stage", cueId: beat.cue, rarity });
    });
  }

  function settle() {
    if (settled) return;
    settled = true;
    onSettled?.();
  }

  function draw(now: number) {
    const kind: SceneKind = scene.kind;
    const shape = layoutTunnel(kind, view);
    if (buffer.width !== shape.w || buffer.height !== shape.h) {
      buffer.width = shape.w;
      buffer.height = shape.h;
    }
    const ms = startedAt === null ? null : now - startedAt;
    const space = shape.w / 2 - 44;
    const rest = { rarity: null, lit: 1, power: 1, winter: view.winter } as const;

    if (scene.kind === "cast") {
      c.drawImage(room(shape, rest), 0, 0);
      sign(shape, scene.sign, REST_SIGN);
      if (ms !== null) {
        const [side, middle] = shape.low ? [56, 78] as const : [78, 116] as const;
        const gap = shape.low ? 46 : 58;
        for (const [i, dx] of [[0, -gap], [2, gap]] as const) {
          const member = members[i] ?? null;
          const last = member?.signature?.beats.at(-1);
          stand(member, last?.frame ?? "t_front", last?.face ?? "calm", side, shape.cx + dx, shape.feet - (shape.low ? 7 : 10));
        }
        celebrate(members[1] ?? null, middle, shape.cx, shape.feet, scene.celebrate ? ms : Infinity, shape.low ? 12 : 20);
      }
    } else if (scene.kind === "reveal") {
      const { skin, pace } = scene;
      const timeline = revealTimeline(skin.rarity, pace);
      const t = ms === null ? 0 : view.reduced ? Infinity : ms;
      const moment = sampleRevealAt(t, timeline);
      const color = RARITY_LIGHT[skin.rarity];
      c.drawImage(room(shape, {
        rarity: moment.showsRarity ? skin.rarity : null,
        lit: Math.round(moment.lit * 6) / 6,
        // Whole steps, so each lighting state is painted once.
        power: Math.round(moment.power * 10) / 10,
        winter: view.winter,
      }), 0, 0);
      const number = String(skin.rig.jerseyNumber ?? "");
      const mark = SKIN_RARITY_TOKENS[skin.rarity].glyph;
      sign(shape,
        moment.board === "name" ? boardName(skin)
          : moment.board === "rarity" ? `${mark} ${number} ${mark}`
          : moment.board === "number" ? number : "-",
        moment.showsRarity ? color : REST_SIGN);
      const member = members[0] ?? null;
      if (moment.runner) {
        const figure = member?.shadow(RUN_FRAMES[Math.floor(t / 95) % RUN_FRAMES.length]!, moment.runner.px,
          moment.showsRarity && isBigRarity(skin.rarity) ? color : "#5A6A84");
        if (figure) c.drawImage(figure.art, shape.cx - ANCHOR_X, shape.feet - moment.runner.above - ANCHOR_Y);
      }
      if (moment.celebrationMs !== null) {
        celebrate(member, 116, shape.cx, shape.feet, moment.celebrationMs, space);
        const pieces = { C: 0, R: 0, SR: 26, SSR: 72, UR: 96 }[skin.rarity];
        if (pieces) confetti(shape, moment.celebrationMs, color, pieces);
      }
      if (ms !== null && !view.reduced) {
        cue("lamp", { type: "lamp" });
        for (let i = 0; i < 6; i += 1) if (ms >= 100 + i * 190 && ms < timeline.outAt) cue(`step-${i}`, { type: "step" });
        if (ms >= timeline.numberAt && pace === "full") cue("board", { type: "board" });
        if (ms >= timeline.rarityAt) cue("rarity", { type: "rarity", rarity: skin.rarity });
        if (ms >= timeline.outAt) cue("out", { type: "out", rarity: skin.rarity });
        if (moment.celebrationMs !== null) celebrationCues(member, moment.celebrationMs, skin.rarity);
      }
      if (ms !== null && (view.reduced || ms >= timeline.cardAt)) settle();
    } else {
      const { skins, star, walkOn } = scene;
      const rarity = rarityOf()!;
      c.drawImage(room(shape, { rarity, lit: 1, power: 1, winter: view.winter }), 0, 0);
      sign(shape, "SQUAD PHOTO", RARITY_LIGHT[rarity]);
      if (ms !== null) {
        const others = skins.map((_, i) => i).filter((i) => i !== star);
        const gap = Math.min(46, Math.floor((Math.min(shape.w, 2 * shape.cx) - 36) / 4));
        const place = (i: number, slot: number, row: number) => {
          // They come out one after another, back row first.
          const order = row * 5 + slot;
          if (walkOn && !view.reduced && ms < order * 55) return;
          stand(members[i] ?? null, "t_front", "calm", 56, shape.cx + (slot - 2) * gap, shape.feet - (row === 0 ? 40 : 0));
        };
        others.slice(0, 5).forEach((i, slot) => place(i, slot, 0));
        others.slice(5).forEach((i, k) => place(i, k < 2 ? k : k + 1, 1));
        celebrate(members[star] ?? null, 78, shape.cx, shape.feet + 2, ms, gap - 20);
        celebrationCues(members[star] ?? null, ms, rarity);
        settle();
      }
    }
    snow(shape, now);

    const width = Math.round(view.width * view.dpr);
    const height = Math.round(view.height * view.dpr);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(buffer, 0, 0, shape.w * shape.scale, shape.h * shape.scale);
  }

  function loop() {
    if (disposed || document.hidden) return;
    const now = performance.now();
    // 30 drawings a second: hops stay smooth and the run keeps its hand-drawn steps.
    const frame = Math.floor(now / 33);
    if (frame !== lastFrame) {
      lastFrame = frame;
      draw(now);
    }
    if (!view.reduced || startedAt === null) raf = requestAnimationFrame(loop);
  }

  function refresh() {
    cancelAnimationFrame(raf);
    lastFrame = -1;
    loop();
  }

  function enter(next: TunnelScene) {
    const mine = ++request;
    // The players on the page stay until the next ones are ready.
    const keep = next.kind === scene.kind && next.kind !== "reveal" && startedAt !== null;
    const begin = () => {
      scene = next;
      settled = false;
      skipped = false;
      played.clear();
      startedAt = null;
    };
    if (!keep) begin();
    const skins = next.kind === "reveal" ? [next.skin] : next.skins;
    void Promise.all(skins.map((skin) => cast.load(skin).catch(() => null))).then((loaded) => {
      if (disposed || mine !== request) return;
      if (keep) begin();
      members = loaded;
      startedAt = performance.now() - (skipped ? skipMs() : 0);
      // Without the player there is nothing to wait for.
      if (loaded.every((member) => member === null)) settle();
      refresh();
    });
    refresh();
  }

  const skipMs = () => (scene.kind === "reveal" ? revealTimeline(scene.skin.rarity, scene.pace).cardAt : 0);

  // The entrance waits while nobody can see it.
  let hiddenAt: number | null = document.hidden ? performance.now() : null;
  function onVisibility() {
    const now = performance.now();
    if (document.hidden) {
      hiddenAt ??= now;
    } else if (hiddenAt !== null) {
      if (startedAt !== null) startedAt += now - Math.max(hiddenAt, startedAt);
      hiddenAt = null;
    }
    refresh();
  }
  document.addEventListener("visibilitychange", onVisibility);
  enter(first);

  return {
    show: enter,
    /** Straight to the result. */
    skip() {
      if (scene.kind !== "reveal" || settled) return;
      skipped = true;
      for (const id of ["lamp", "board", "rarity", ...Array.from({ length: 6 }, (_, i) => `step-${i}`)]) played.add(id);
      if (startedAt !== null) startedAt = performance.now() - skipMs();
      settle();
      refresh();
    },
    update(next: TunnelOptions) {
      view = next;
      refresh();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVisibility);
    },
  };
}

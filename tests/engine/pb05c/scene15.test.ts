import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Container, Graphics, Rectangle, Sprite, Texture, TextureSource } from "pixi.js";
import { END, FLASH, PHOTO, scene15 } from "@/engine/stage/hybrid/scenes/scene15";
import { sampleScene } from "@/engine/stage/hybrid/scenes";
import { placeBody } from "@/engine/stage/hybrid/scenes/geometry";
import type { HybridRigKind } from "@/engine/stage/hybrid/types";
import { getHybridBackViewTimeline } from "@/engine/stage/hybrid/cameraPresets";
import { HybridDirector } from "@/engine/stage/hybridPixi/hybridDirector";
import { HybridRenderer } from "@/engine/stage/hybridPixi/hybridRenderer";
import { PixelBuffer } from "@/engine/stage/pixelArtFactory";
import { scene15Face, tiltCard } from "@/engine/stage/hybridPixi/scenes/scene15";
import type { ModularSpriteRigSpec } from "@/contracts/skins";
import manifest from "../../../public/art/sprites/option-a/atlas-manifest.json";
import { decodeShippedRgbaPng } from "../decodeTestPng";
import { measureScene, sceneSheets } from "./sceneHarness";

const geometry = sceneSheets(scene15);
const sheets = new Map<string, PixelBuffer>();
/** The game's own atlas: the 96 px squad art is cut from it. */
function shipped(name: string): PixelBuffer {
  let sheet = sheets.get(name);
  if (!sheet) {
    const png = decodeShippedRgbaPng(`public/art/sprites/option-a/${name}.png`);
    sheets.set(name, (sheet = new PixelBuffer(png.width, png.height, png.data)));
  }
  return sheet;
}
const RIGS = ["striker", "bear"] as const;
/** What a 390 px phone shows of the 640 px canvas. */
const PHONE = { left: 184, right: 456 };
beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
});
afterEach(() => {
  vi.restoreAllMocks();
});
const at = (ms: number, rig: HybridRigKind = "striker", rm = false) =>
  sampleScene(scene15, getHybridBackViewTimeline(scene15.clip, rig), ms, rig, rm);

// Menunggu persetujuan pemilik. The still camera frames the far goal high in the picture, so goal, ball,
// keeper and the two hopping mates rise above the PAR. Nothing leaves it sideways.
const normal = { t5_ref: -3, t5_r4: -8, t5_r5: -9, t5_r8: -2, t5_m11: 19, t5_m9: 15, t5_m7: -6 };
const reduced = { t5_ref: -5, t5_r4: -8, t5_r5: -12, t5_r8: -6, t5_m11: 17, t5_m9: 13, t5_m7: -6 };

describe("The Selfie: constraints", () => {
  for (const rig of RIGS)
    for (const [rm, policy] of [
      [false, "hold_wide"],
      [true, "hold_wide"],
      [true, "cut"],
    ] as const)
      it(`${rig} reduced=${rm} ${policy}`, () => {
        const { c1, c2, c4, c5, violations } = measureScene(scene15, geometry, rig, rm, policy);
        const [goal, keeper, m11, m9] = rm ? [28, 19, 17, 13] : [32, 20, 19, 15];
        expect(c1.worstByTarget).toEqual(rm ? reduced : normal);
        expect(c1.strikerPx).toBeLessThanOrEqual(-9);
        expect(c2.t0).toBeLessThan(0.03);
        expect(c2.meanPostKick).toBeLessThan(0.03);
        expect(c4.samples).toBe(3501);
        expect(c4.minOtherGapM).toBeGreaterThan(1.1);
        expect(c5.maxHeightErrorPx).toBeLessThan(1);
        expect(violations).toEqual([
          `C1 t5_m11 overflows the PAR by ${m11} px`,
          `C1 t5_m9 overflows the PAR by ${m9} px`,
          `C1b goal frame overflows the PAR by ${goal} px`,
          "C1b ball overflows the PAR by 106.5 px",
          `C1b keeper overflows the PAR by ${keeper} px`,
        ]);
      }, 60000);
});

describe("The Selfie: staging", () => {
  it("C8: any seek order gives the same frame, and the end holds", () => {
    const times = [0, 467, 700, 767, 917, 1650, 2267, 2433, 2900, 3000, 3499];
    const first = times.map((ms) => at(ms));
    expect([...times].reverse().map((ms) => at(ms)).reverse()).toEqual(first);
    expect(at(4400)).toEqual(at(END));
  });

  it("the camera never moves and nobody is mirrored", () => {
    const { camera } = at(0).frame;
    for (let ms = 0; ms <= END; ms += 10) {
      const { frame } = at(ms);
      expect(frame.camera).toEqual(camera);
      expect(frame.actors.every((a) => a.mirror === false)).toBe(true);
    }
  });

  it.each(RIGS)("%s: every pose is inside its sheet and every face pixel is on the head", (rig) => {
    const seen = new Set<string>();
    for (let ms = 0; ms <= END; ms += 5) {
      const { frame } = at(ms, rig);
      const striker = placeBody(geometry, "striker", frame.striker, frame.camera, rig)!;
      const keeper = placeBody(geometry, "keeper", frame.keeper, frame.camera, rig)!;
      for (const [placed, sheet] of [
        [striker, geometry.strikerSheet],
        [keeper, geometry.keeperSheet],
      ] as const) {
        const [x, y, w, h] = placed.m.rect;
        expect(x + w).toBeLessThanOrEqual(sheet.width);
        expect(y + h).toBeLessThanOrEqual(sheet.height);
      }
      expect(striker.scale).toBe(1);
      const { frame: pose, face, lookDir = 0 } = frame.striker;
      // Seen from behind until the ball has gone; from the hop round to the end his face is on us.
      expect(face === "none", `${ms}`).toBe(ms < 950);
      const key = pose + face + lookDir;
      if (seen.has(key)) continue;
      seen.add(key);
      const [cx, cy, w, h] = striker.m.rect;
      for (const [dx, dy, pw, ph] of scene15Face(pose, rig, face, lookDir))
        for (let j = 0; j < ph; j += 1)
          for (let i = 0; i < pw; i += 1) {
            const u = striker.ax + striker.m.head[0] + dx + i,
              v = striker.ay + striker.m.head[1] + dy + j;
            expect(u >= 0 && v >= 0 && u < w && v < h && geometry.strikerSheet.hasPixel(cx + u, cy + v), key).toBe(true);
          }
    }
  });

  it.each(RIGS)("%s: the boot he stands on stays on one spot of grass", (rig) => {
    let last: { pose: string; x: number; y: number } | null = null;
    for (let ms = 500; ms <= END; ms += 5) {
      const { striker } = at(ms, rig).frame;
      // The one hop, where he swaps feet.
      if (ms > 900 && ms < 1035) {
        last = null;
        continue;
      }
      if (last?.pose === striker.frame) continue;
      const placed = placeBody(geometry, "striker", striker, at(ms, rig).frame.camera, rig)!;
      const [cx, cy, w, h] = placed.m.rect;
      let left = w,
        bottom = 0;
      for (let v = 0; v < h; v += 1)
        for (let u = 0; u < w; u += 1) if (geometry.strikerSheet.hasPixel(cx + u, cy + v)) bottom = v;
      for (let v = bottom - 3; v <= bottom; v += 1)
        for (let u = 0; u < left; u += 1) if (geometry.strikerSheet.hasPixel(cx + u, cy + v)) left = u;
      const now: { pose: string; x: number; y: number } = { pose: striker.frame, x: placed.x + left, y: placed.y + bottom };
      if (last) {
        // Redrawing the boot sole itself moves its edge by up to 2 px.
        expect(Math.abs(now.x - last.x), `${last.pose} > ${now.pose}`).toBeLessThanOrEqual(2);
        expect(Math.abs(now.y - last.y), `${last.pose} > ${now.pose}`).toBeLessThanOrEqual(2);
      }
      last = now;
    }
  });
});

const kit = (primary: string): ModularSpriteRigSpec => ({
  rigVersion: "test",
  frameWidth: 96,
  frameHeight: 128,
  bodyLayer: "human",
  headMascotLayer: "none",
  jerseyLayer: "plain",
  jerseyPrimaryHex: primary,
  jerseySecondaryHex: primary,
  jerseyNumber: 10,
  fxLayer: null,
});
/** First and last column with a pixel in it. */
const widths = new WeakMap<PixelBuffer, readonly [number, number]>();
function columns(buf: PixelBuffer): readonly [number, number] {
  let span = widths.get(buf);
  if (span) return span;
  let first = buf.width,
    last = 0;
  for (let y = 0; y < buf.height; y += 1)
    for (let x = 0; x < buf.width; x += 1)
      if (buf.hasPixel(x, y)) {
        first = Math.min(first, x);
        last = Math.max(last, x);
      }
  widths.set(buf, (span = [first, last]));
  return span;
}
const visible = (n: Container | null): boolean => !n || (n.visible && visible(n.parent));

/** The real director and renderer on a fake GPU that remembers what each photo was made of. */
function stage(withGpu = true) {
  const layer = () => new Container();
  const world = layer(),
    backdrop = new Sprite(),
    pitch = new Sprite(),
    shadows = layer(),
    behindGoal = layer(),
    onPitch = layer(),
    strikerLayer = layer(),
    screenOverlay = layer(),
    hostSprite = new Sprite(),
    ledPulse = new Sprite();
  world.addChild(backdrop, pitch, shadows, behindGoal, ledPulse, onPitch, strikerLayer);
  onPitch.sortableChildren = true;
  onPitch.addChild(hostSprite);
  const made = new Map<Texture, PixelBuffer>();
  const photos: { kit: Set<string>; hostSeen: boolean }[] = [];
  let hostSeen = false;
  const app = {
    renderer: {
      generateTexture: ({ frame }: { frame: Rectangle }) => {
        hostSeen = visible(hostSprite);
        return new Texture({ source: new TextureSource({ width: frame.width, height: frame.height }) });
      },
      extract: {
        pixels: ({ target, frame }: { target: Container; frame: Rectangle }) => {
          const him = target.children.find((n) => !(n instanceof Graphics) && !(n instanceof Sprite))!;
          const buf = made.get((him.children[0] as Sprite).texture)!;
          const colours = new Set<string>();
          for (let y = 0; y < buf.height; y += 1)
            for (let x = 0; x < buf.width; x += 1)
              if (buf.hasPixel(x, y)) {
                const i = (y * buf.width + x) * 4;
                colours.add("#" + [0, 1, 2].map((k) => buf.data[i + k]!.toString(16).padStart(2, "0")).join("").toUpperCase());
              }
          photos.push({ kit: colours, hostSeen });
          return { pixels: new Uint8ClampedArray(frame.width * frame.height * 4).fill(255), width: frame.width, height: frame.height };
        },
      },
    },
  };
  const renderer = new HybridRenderer(
    {
      app: (withGpu ? app : undefined) as never,
      world, backdrop, pitch, shadows, behindGoal, onPitch, strikerLayer, screenOverlay, keeper: null, ledPulse,
    },
    {
      scenes: { [scene15.clip]: geometry },
      theme: "matchday",
      skyTopHex: "#111111",
      atlas: {
        manifest: manifest as never,
        keeperSheet: shipped("keeper-option-a-sheet"),
        strikerSheet: shipped("striker-option-a-sheet"),
        bearSheet: shipped("bear-option-a-sheet"),
      },
      textures: {
        fromBuffer(buf) {
          const t = new Texture({ source: new TextureSource({ width: buf.width, height: buf.height }) });
          made.set(t, buf);
          return t;
        },
      },
    },
  );
  const skin = { current: null as ModularSpriteRigSpec | null };
  const director = new HybridDirector(renderer, () => skin.current);
  return {
    director, renderer, screenOverlay, ledPulse, made, photos, skin, hostSprite, onPitch, world,
    begin: (rig: HybridRigKind = "striker", rm = false) => director.begin(scene15.clip, rig, 42, rm),
    show(ms: number) {
      director.apply(director.sample(ms), ms, { keeperOverrideActive: false, windowBottom: 360, worldOffset: { x: 0, y: 0 } });
    },
    card: () => screenOverlay.children.find((n) => n.label === "scene_photo"),
    print() {
      return this.card()!.children[0] as Sprite;
    },
  };
}

describe("The Selfie: the photo", () => {
  it("is taken once, before the card is needed, without the host's own sprites", () => {
    const s = stage();
    s.begin();
    for (let ms = 0; ms <= END; ms += 1000 / 60) {
      s.show(ms);
      expect(s.photos).toHaveLength(ms >= 2900 ? 1 : 0);
      expect(s.card()!.visible).toBe(ms >= PHOTO);
      expect(s.hostSprite.visible).toBe(true);
    }
    expect(s.photos[0]!.hostSeen).toBe(false);
  });

  it.each(RIGS)("%s: a direct seek shows the same finished card as playback", (rig) => {
    const played = stage(),
      sought = stage();
    played.begin(rig);
    for (let ms = 0; ms <= 3400; ms += 20) played.show(ms);
    sought.begin(rig);
    sought.show(3400);
    expect(sought.photos).toEqual(played.photos);
    expect(sought.card()!.visible).toBe(true);
    expect(sought.card()!.position).toMatchObject({ x: played.card()!.x, y: played.card()!.y });
    expect(sought.made.get(sought.print().texture)!.data).toEqual(played.made.get(played.print().texture)!.data);
    // Going back hides it; coming again reuses the picture.
    sought.show(1000);
    expect(sought.card()!.visible).toBe(false);
    sought.show(3400);
    expect(sought.photos).toHaveLength(1);
  });

  it("pausing and the epilogue hold the card still, below the outcome banner", () => {
    const s = stage();
    s.begin();
    s.show(3400);
    const { x, y } = s.card()!,
      { texture } = s.print();
    for (const ms of [3400, END, 3700, 4400]) {
      s.show(ms);
      expect(s.card()!.visible).toBe(true);
      expect(s.card()!.position).toMatchObject({ x, y });
      expect(s.print().texture).toBe(texture);
    }
    // Nothing but the hidden debug overlay sits above it.
    const above = s.screenOverlay.children.slice(s.screenOverlay.children.indexOf(s.card()!) + 1);
    expect(above.filter((n) => n.visible).map((n) => n.label)).toEqual([]);
    // The outcome banner ends at canvas row 147 on a 390x844 phone.
    const art = s.made.get(texture)!;
    const rows = Array.from({ length: art.height }, (_, v) => v).filter((v) =>
      Array.from({ length: art.width }, (_, u) => u).some((u) => art.hasPixel(u, v)),
    );
    expect(y + rows[0]!).toBeGreaterThan(147);
    expect(y + rows.at(-1)!).toBeLessThan(345);
    const cols = Array.from({ length: art.width }, (_, u) => u).filter((u) => rows.some((v) => art.hasPixel(u, v)));
    expect(x + cols[0]!).toBeGreaterThan(PHONE.left);
    expect(x + cols.at(-1)!).toBeLessThan(PHONE.right);
  });

  it("replay and a new skin take a new photo in the new kit, and the old textures are released", () => {
    const s = stage();
    s.skin.current = kit("#12AB34");
    s.begin();
    s.show(3400);
    const old = s.print().texture;
    s.skin.current = kit("#C41E3A");
    s.begin();
    expect(old.destroyed).toBe(true);
    s.show(3400);
    expect(s.photos).toHaveLength(2);
    expect(s.photos[0]!.kit.has("#12AB34")).toBe(true);
    expect(s.photos[1]!.kit.has("#12AB34")).toBe(false);
    expect(s.photos[1]!.kit.has("#C41E3A")).toBe(true);
  });

  it("ending the clip leaves nothing behind", () => {
    const s = stage();
    s.begin();
    s.show(FLASH);
    expect(s.ledPulse.mask).toBeTruthy();
    s.show(3400);
    const photo = s.print().texture;
    const card = s.card()!;
    s.director.end();
    expect(photo.destroyed).toBe(true);
    expect(card.destroyed).toBe(true);
    expect(s.card()).toBeUndefined();
    expect(s.ledPulse.mask).toBeFalsy();
    const ours = (n: Container): string[] => [...(/^scene_/.test(n.label ?? "") ? [n.label] : []), ...n.children.flatMap(ours)];
    expect(ours(s.world)).toEqual([]);
    s.renderer.destroy();
    expect([...s.made.keys()].filter((t) => !t.destroyed)).toEqual([]);
  });

  it("reduced motion puts the card straight in its place, and no GPU means no card rather than a crash", () => {
    const s = stage();
    s.begin("striker", true);
    s.show(PHOTO);
    const { y } = s.card()!;
    s.show(3400);
    expect(s.card()!.y).toBe(y);
    const bare = stage(false);
    bare.begin();
    bare.show(3400);
    expect(bare.card()!.visible).toBe(false);
  });

  it("tilting keeps every pixel", () => {
    const w = 162,
      h = 165,
      out = tiltCard(new Uint8Array(w * h * 4).fill(255), w, h);
    let n = 0;
    for (let y = 0; y < out.height; y += 1) for (let x = 0; x < out.width; x += 1) n += Number(out.hasPixel(x, y));
    expect(n).toBe(w * h);
  });
});

describe("The Selfie: phone crop", () => {
  it("every player is whole inside a 390 px phone from the first frame", () => {
    const s = stage();
    s.begin();
    for (let ms = 0; ms < END; ms += 1000 / 60) {
      s.show(ms);
      for (const { id, body } of s.renderer.drawnActors) {
        const [first, last] = columns(s.made.get(body.texture)!);
        expect(body.x + first * body.scale.x, `${id} at ${ms}`).toBeGreaterThanOrEqual(PHONE.left);
        expect(body.x + (last + 1) * body.scale.x, `${id} at ${ms}`).toBeLessThanOrEqual(PHONE.right);
      }
      expect(s.renderer.drawnActors).toHaveLength(7);
      const { striker, camera } = at(ms).frame;
      const { box } = placeBody(geometry, "striker", striker, camera, "striker")!;
      expect(box.left).toBeGreaterThan(PHONE.left);
      expect(box.right).toBeLessThan(PHONE.right);
    }
  });
});

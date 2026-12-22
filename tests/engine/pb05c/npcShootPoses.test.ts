/**
 * PB05c S8 (#2 first shooter): rear-view shot poses baked into npc-shoot.png. Pins the sheet against
 * the keeper cells / palette, the rear-only contract (no face, never mirrored: C6), recolouring and
 * the shirt number; plus the C6 finding for #1: the front-facing `def_pass_*` poses may be mirrored.
 */
import { Container, Sprite, Texture } from "pixi.js";
import { describe, expect, it } from "vitest";
import atlas from "../../../public/art/sprites/option-a/atlas-manifest.json";
import { decodeShippedRgbaPng } from "../decodeTestPng";
import { buildNpcSpriteBuffer, NPC_HUMAN_POSES } from "@/engine/stage/gimmicks/npcSpriteFactory";
import { hasNpcRearView, isNpcShootPose } from "@/engine/stage/gimmicks/npcRearViewPoses";
import { stampNpcPoseFace } from "@/engine/stage/hybrid/faceOverlay";
import { HYBRID_NPC_BODY_M } from "@/engine/stage/hybrid/npcBodyVolumes";
import { NPC_POSE_HEIGHT_PX } from "@/engine/stage/hybrid/perspectiveLod";
import type { NpcFaceState } from "@/engine/stage/hybrid/types";
import { HybridRenderer, type HybridRenderActor } from "@/engine/stage/hybridPixi/hybridRenderer";
import { NPC_SHOOT_BUCKETS, NPC_SHOOT_FRAMES, NPC_SHOOT_SHEET_HEIGHT, NPC_SHOOT_SHEET_WIDTH, npcShootCell } from "@/engine/stage/npcShoot";
import { PixelBuffer } from "@/engine/stage/pixelArtFactory";

const load = (name: string) => {
  const d = decodeShippedRgbaPng(`public/art/sprites/option-a/${name}`);
  const buf = new PixelBuffer(d.width, d.height);
  buf.data.set(d.data);
  return buf;
};
const keeperSheet = load("keeper-option-a-sheet.png");
const npcShootSheet = load("npc-shoot.png");
const source = { manifest: atlas as never, keeperSheet, npcPassSheet: load("npc-pass.png"), npcShootSheet };
const SHOOT = ["def_shoot_plant", "def_shoot_swing", "def_shoot_contact", "def_shoot_follow"] as const;
const PASS = ["def_pass_plant", "def_pass_swing", "def_pass_contact", "def_pass_follow"] as const;
const bytes = (b: PixelBuffer) => Buffer.from(b.data);
const changed = (a: PixelBuffer, b: PixelBuffer) => {
  let n = 0;
  for (let i = 0; i < a.data.length; i += 4) if (a.data[i] !== b.data[i] || a.data[i + 1] !== b.data[i + 1] || a.data[i + 2] !== b.data[i + 2]) n += 1;
  return n;
};

describe("npc-shoot.png rear shot poses", () => {
  it("fills the keeper cells in keeper palette, grounded on ready_0's feet row, 2 px guard", () => {
    expect([npcShootSheet.width, npcShootSheet.height]).toEqual([NPC_SHOOT_SHEET_WIDTH, NPC_SHOOT_SHEET_HEIGHT]);
    const palette = new Set<number>();
    const rgb = (b: PixelBuffer, i: number) => (b.data[i]! << 16) | (b.data[i + 1]! << 8) | b.data[i + 2]!;
    for (let i = 0; i < keeperSheet.data.length; i += 4) if (keeperSheet.data[i + 3] === 255) palette.add(rgb(keeperSheet, i));
    const keeper = (atlas as unknown as { keeper: { buckets: Record<string, { cellW: number; cellH: number; ax: number; ay: number; bboxes: Record<string, number[]> }> } }).keeper.buckets;
    for (const layout of NPC_SHOOT_BUCKETS) {
      const k = keeper[String(layout.bucket)]!;
      expect([layout.cellW, layout.cellH, layout.ax, layout.ay]).toEqual([k.cellW, k.cellH, k.ax, k.ay]);
      for (const frame of NPC_SHOOT_FRAMES) {
        const [rx, ry, w, h] = npcShootCell(frame, layout.bucket)!.rect;
        let [x0, x1, y0, y1] = [w, -1, h, -1];
        for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
          const i = ((ry + y) * npcShootSheet.width + rx + x) * 4;
          const a = npcShootSheet.data[i + 3]!;
          if (a === 0) continue;
          if (a !== 255 || !palette.has(rgb(npcShootSheet, i))) throw new Error(`${frame} b${layout.bucket} off palette at ${x},${y}`);
          [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
        }
        const tag = `${frame} b${layout.bucket}`;
        expect(Math.min(x0, y0, w - 1 - x1, h - 1 - y1), tag).toBeGreaterThanOrEqual(2);
        expect(y1, tag).toBe(k.bboxes.ready_0![3]);
      }
    }
  });

  it("is registered in every pose table and builds four distinct, recolourable figures", () => {
    for (const pose of SHOOT) {
      expect(NPC_HUMAN_POSES as readonly string[]).toContain(pose);
      expect(isNpcShootPose(pose) && hasNpcRearView(pose)).toBe(true);
      expect(NPC_POSE_HEIGHT_PX[pose]).toBeDefined();
      expect(HYBRID_NPC_BODY_M[pose]).toBeDefined();
    }
    for (const bucket of [30, 44, 68, 96] as const) {
      const plain = SHOOT.map((pose) => buildNpcSpriteBuffer(pose, bucket, "matchday", source).buffer);
      expect(new Set(plain.map((b) => bytes(b).toString("base64"))).size).toBe(4);
      SHOOT.forEach((pose, i) => {
        for (const opts of [{ skinToneIdx: 2 as const, hairToneIdx: 2 as const }, { kit: { primaryHex: "#2B6CB0" } }]) {
          const b = buildNpcSpriteBuffer(pose, bucket, "matchday", source, opts).buffer;
          expect([b.width, b.height]).toEqual([plain[i]!.width, plain[i]!.height]);
          expect(changed(b, plain[i]!), `${pose} b${bucket}`).toBeGreaterThan(10);
        }
      });
    }
  });

  it("is rear art whatever the caller says: `back` / `rearView` change nothing and no face is ever stamped", () => {
    for (const pose of SHOOT) for (const bucket of [44, 68, 96] as const) {
      const base = buildNpcSpriteBuffer(pose, bucket, "matchday", source).buffer;
      for (const opts of [{ back: true }, { back: false }, { rearView: true }, { rearView: false }]) {
        expect(bytes(buildNpcSpriteBuffer(pose, bucket, "matchday", source, opts).buffer).equals(bytes(base))).toBe(true);
      }
      for (const face of ["focus", "wide", "happy"] as NpcFaceState[]) expect(stampNpcPoseFace(base.clone(), pose, bucket, face)).toBe(false);
    }
  });

  it("carries a legible two-digit number at b96 only, all but one pixel of it on the shirt", () => {
    // 88 = two 3x5 glyphs of 13 cells, doubled: 104 ink px.
    for (const pose of SHOOT) for (const bucket of [44, 68, 96] as const) {
      const [a, b] = [{}, { shirtNumber: 88 }].map((o) => buildNpcSpriteBuffer(pose, bucket, "matchday", source, { kit: { primaryHex: "#E84C3D" }, ...o }).buffer);
      if (bucket < 96) expect(changed(a!, b!)).toBe(0);
      else expect(changed(a!, b!), pose).toBeGreaterThanOrEqual(103);
    }
  });

  it("strikes with the right foot: heel up on the right, follow-through clear of the left hip", () => {
    const reach = (pose: (typeof SHOOT)[number]) => {
      const e = buildNpcSpriteBuffer(pose, 96, "matchday", source);
      // Lower 45 % of the figure = legs only.
      let [l, r] = [0, 0];
      for (let y = Math.round(e.buffer.height * 0.55); y < e.buffer.height; y += 1) for (let x = 0; x < e.buffer.width; x += 1) {
        if (!e.buffer.data[(y * e.buffer.width + x) * 4 + 3]) continue;
        l = Math.max(l, e.anchorPxX - x);
        r = Math.max(r, x + 1 - e.anchorPxX);
      }
      return { l, r };
    };
    for (const pose of SHOOT.slice(0, 3)) expect(reach(pose).r, pose).toBeGreaterThan(reach(pose).l + 6);
    expect(reach("def_shoot_follow").l).toBeGreaterThan(reach("def_shoot_follow").r + 8);
  });
});

describe("C6: mirroring the baked kick poses on the hybrid renderer", () => {
  const host = () => {
    const world = new Container();
    const [backdrop, pitch, shadows, onPitch, strikerLayer] = [new Sprite(), new Sprite(), new Container(), new Container(), new Container()];
    world.addChild(backdrop, pitch, shadows, onPitch, strikerLayer);
    return { world, backdrop, pitch, ledPulse: null, shadows, onPitch, strikerLayer, keeper: null, screenOverlay: new Container() };
  };
  const draw = (pose: (typeof SHOOT)[number] | (typeof PASS)[number], over: Partial<HybridRenderActor>) => {
    const renderer = new HybridRenderer(host(), {
      theme: "matchday", skyTopHex: "#000000", atlas: source as never,
      textures: { fromBuffer: (b) => new Texture({ frame: { x: 0, y: 0, width: b.width, height: b.height } as never }) },
    });
    // No 2D canvas here: the pitch surface is out of scope.
    (renderer as unknown as { renderPitchAndBackdrop: () => void }).renderPitchAndBackdrop = () => {};
    const camera = { camX: 0, camY: 3, camZ: 10, focalLength: 400, horizonY: 120, presetLabel: "wide" as const, dollyU: 0 };
    const actor = {
      kind: "squad", id: "a", team: "mate", xM: 0, zM: 1.2, pose, back: false, mirror: false, liftPx: 0, squash: [0, 0],
      face: "focus", icon: null, iconSizePx: 0, skinToneIdx: 0, hairToneIdx: 0, rearView: false, shirtNumber: 14, ...over,
    } as unknown as HybridRenderActor;
    renderer.render({
      camera, wideCamera: camera, actors: [actor], strikerZ: 5, keeper: null, numbers: new Map(), teamKit: { primaryHex: "#E84C3D" },
      nowMs: 0, frozen: false, cut: false, windowBottom: 360,
    });
    return renderer.drawnActors[0]!;
  };

  it.each(SHOOT)("%s is never mirrored and keeps an unmirrored native number", (pose) => {
    const d = draw(pose, { back: true, rearView: true, mirror: true });
    expect(d.bucket).toBe(96);
    expect(d.body.scale.x).toBeGreaterThan(0);
    expect(d.face).toBeNull();
    expect(d.number).not.toBeNull();
    expect([d.number!.scale.x, d.number!.scale.y]).toEqual([1, 1]);
  });

  // Front art shows the chest: it has no number in the texture and the overlay is rear-only, so a
  // pass toward screen RIGHT (#1) may flip the body; the native face flips with it.
  it.each(PASS)("%s may be mirrored: body and face flip together, no number is drawn", (pose) => {
    for (const mirror of [false, true]) {
      const d = draw(pose, { mirror });
      expect(Math.sign(d.body.scale.x)).toBe(mirror ? -1 : 1);
      expect(d.number).toBeNull();
      expect(d.face!.scale.x).toBe(mirror ? -1 : 1);
    }
    const [plain, numbered] = [{}, { shirtNumber: 88 }].map((o) => buildNpcSpriteBuffer(pose, 96, "matchday", source, o).buffer);
    expect(bytes(plain!).equals(bytes(numbered!))).toBe(true);
  });
});

/** NPC art on the real keeper sheet: pose heights, body volumes, kits, hair and the rear view. */
import { describe, expect, it } from "vitest";
import atlas from "../../../public/art/sprites/option-a/atlas-manifest.json";
import { decodeShippedRgbaPng } from "../decodeTestPng";
import {
  buildNpcKitRamps,
  buildNpcSpriteBuffer,
  NPC_REAR_VIEW_HEIGHT_PX,
  NPC_REAR_VIEW_POSES,
  npcRearViewHeightKey,
} from "@/engine/stage/gimmicks/npcSpriteFactory";
import type { NpcPoseId } from "@/engine/stage/gimmicks/gimmickTypes";
import { HYBRID_NPC_BODY_M } from "@/engine/stage/hybrid/npcBodyVolumes";
import { NPC_POSE_HEIGHT_PX } from "@/engine/stage/hybrid/perspectiveLod";
import { PixelBuffer } from "@/engine/stage/pixelArtFactory";
import { buildHueShiftedKitRamp } from "@/engine/stage/stagePalette";

/** The striker atlas's own red. */
const TEAM_KIT = { primaryHex: "#E84C3D" };

function realKeeperSource() {
  const decoded = decodeShippedRgbaPng("public/art/sprites/option-a/keeper-option-a-sheet.png");
  const keeperSheet = new PixelBuffer(decoded.width, decoded.height);
  keeperSheet.data.set(decoded.data);
  // npc-pass.png (owner 2026-12-20, #9 pass-in): the passer's chip poses.
  const pass = decodeShippedRgbaPng("public/art/sprites/option-a/npc-pass.png");
  const npcPassSheet = new PixelBuffer(pass.width, pass.height);
  npcPassSheet.data.set(pass.data);
  // npc-shoot.png (PB05c S8, #2 first shooter): the rear-view shot poses.
  const shoot = decodeShippedRgbaPng("public/art/sprites/option-a/npc-shoot.png");
  const npcShootSheet = new PixelBuffer(shoot.width, shoot.height);
  npcShootSheet.data.set(shoot.data);
  return { manifest: atlas as never, keeperSheet, npcPassSheet, npcShootSheet };
}

const hexAt = (buf: PixelBuffer, i: number) =>
  `#${[0, 1, 2].map((k) => buf.data[i * 4 + k]!.toString(16).padStart(2, "0")).join("").toUpperCase()}`;

function opaqueHexes(buf: PixelBuffer): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i < buf.width * buf.height; i += 1) if ((buf.data[i * 4 + 3] ?? 0) >= 128) out.add(hexAt(buf, i));
  return out;
}

describe("squad NPC art (real keeper sheet)", () => {
  const source = realKeeperSource();

  it("pose heights used for perspective sizing match the built buffers at every LOD", () => {
    for (const [pose, byBucket] of Object.entries(NPC_POSE_HEIGHT_PX)) {
      // Synthetic poses: the seated slump is a renderer squash of hop_load; exc_lie is the prone gag.
      if (pose === "def_sit_dazed") continue;
      for (const [bucket, height] of Object.entries(byBucket)) {
        const entry = buildNpcSpriteBuffer(pose as NpcPoseId, Number(bucket) as 30 | 44 | 68 | 96, "matchday", source,
          { roleOverride: "defender" });
        expect(entry.buffer.height, `${pose} b${bucket}`).toBe(height);
      }
    }
  });

  it("body volumes for ball clearance are the measured b68 reach and height (60 px = 1.85 m)", () => {
    for (const [pose, body] of Object.entries(HYBRID_NPC_BODY_M)) {
      const entry = buildNpcSpriteBuffer(pose as NpcPoseId, 68, "matchday", source, { roleOverride: "defender" });
      const b = entry.buffer;
      let minX = b.width;
      let maxX = -1;
      for (let y = 0; y < b.height; y += 1) for (let x = 0; x < b.width; x += 1) {
        if ((b.data[(y * b.width + x) * 4 + 3] ?? 0) >= 128) {
          minX = Math.min(minX, x);
          maxX = Math.max(maxX, x);
        }
      }
      const reachPx = Math.max(entry.anchorPxX - minX, maxX + 1 - entry.anchorPxX);
      expect(body!.halfWidthM, pose).toBeCloseTo((reachPx / 60) * 1.85, 6);
      expect(body!.heightM, pose).toBeCloseTo((b.height / 60) * 1.85, 6);
    }
  });

  it("is additive: a build without the new options is byte-identical to the plain call", () => {
    for (const pose of ["def_ready", "def_look_back", "exc_lie", "def_close_run_0"] as const) {
      const plain = buildNpcSpriteBuffer(pose, 68, "matchday", source, { skinToneIdx: 1 });
      const withUndefined = buildNpcSpriteBuffer(pose, 68, "matchday", source, {
        skinToneIdx: 1, kit: undefined, back: undefined, rearView: undefined, shirtNumber: undefined,
      });
      expect(Array.from(withUndefined.buffer.data)).toEqual(Array.from(plain.buffer.data));
      // rearView: false (and a stray shirt number) changes nothing either.
      const optedOut = buildNpcSpriteBuffer(pose, 68, "matchday", source, { skinToneIdx: 1, rearView: false, shirtNumber: 7 });
      expect(Array.from(optedOut.buffer.data)).toEqual(Array.from(plain.buffer.data));
    }
    // Poses without rear art ignore the opt-in.
    const block = buildNpcSpriteBuffer("def_block", 68, "matchday", source, { skinToneIdx: 1, back: true });
    const blockRear = buildNpcSpriteBuffer("def_block", 68, "matchday", source, { skinToneIdx: 1, back: true, rearView: true });
    expect(Array.from(blockRear.buffer.data)).toEqual(Array.from(block.buffer.data));
  });

  it("dresses teammates in the equipped striker's kit (rig colours)", () => {
    const kit = TEAM_KIT;
    const ramps = buildNpcKitRamps(kit);
    const striker = buildHueShiftedKitRamp(kit.primaryHex);
    // Same hue-shifted ramp the Option A striker recolour uses (steps 1..4 onto the 4 cel bands).
    expect(ramps.shirt).toEqual(striker.slice(1));
    const rival = opaqueHexes(buildNpcSpriteBuffer("def_ready", 68, "matchday", source, { skinToneIdx: 0 }).buffer);
    const mate = opaqueHexes(buildNpcSpriteBuffer("def_ready", 68, "matchday", source, { skinToneIdx: 0, kit }).buffer);
    const kitHexes = new Set([...ramps.shirt, ...ramps.sock].map((h) => h.toUpperCase()));
    expect([...mate].filter((h) => kitHexes.has(h)).length).toBeGreaterThanOrEqual(3);
    // No rival slate in a teammate, no team red in a rival.
    for (const slate of ["#415D70", "#5E898C"]) {
      expect(rival.has(slate)).toBe(true);
      expect(mate.has(slate)).toBe(false);
    }
    expect([...rival].some((h) => kitHexes.has(h))).toBe(false);
    // Teammates are human under every skin (skin-tone face pixels, no bear fur ramp).
    expect(mate.has("#CC7F48") || mate.has("#A47A59")).toBe(true);
  });

  it("varies hair independently of skin tone and supports a rear-view variant", () => {
    const base = buildNpcSpriteBuffer("def_ready", 68, "matchday", source, { skinToneIdx: 2 });
    const hair = buildNpcSpriteBuffer("def_ready", 68, "matchday", source, { skinToneIdx: 2, hairToneIdx: 0 });
    expect(Array.from(hair.buffer.data)).not.toEqual(Array.from(base.buffer.data));
    const back = opaqueHexes(buildNpcSpriteBuffer("def_close_run_0", 68, "matchday", source, { back: true }).buffer);
    const front = opaqueHexes(buildNpcSpriteBuffer("def_close_run_0", 68, "matchday", source, {}).buffer);
    // The rear view paints the face area with hair: fewer skin hexes on show.
    const skinHexes = ["#E6AF83", "#F2BF94", "#CC7F48"];
    expect(skinHexes.filter((h) => back.has(h)).length).toBeLessThanOrEqual(skinHexes.filter((h) => front.has(h)).length);
  });
});

describe("rear-view art (opt-in procedural back view, teammates and rivals)", () => {
  const source = realKeeperSource();
  const kit = TEAM_KIT;
  const buckets = [30, 44, 68, 96] as const;
  const rear = (pose: (typeof NPC_REAR_VIEW_POSES)[number], bucket: (typeof buckets)[number], extra = {}) =>
    buildNpcSpriteBuffer(pose, bucket, "matchday", source, { skinToneIdx: 1, hairToneIdx: 1, kit, rearView: true, ...extra });

  it("stands exactly as tall as the front art it replaces at every bucket, never reaching wider", () => {
    for (const pose of NPC_REAR_VIEW_POSES) {
      const front = NPC_POSE_HEIGHT_PX[pose]!;
      const table = NPC_REAR_VIEW_HEIGHT_PX[npcRearViewHeightKey(pose)];
      const reachM = HYBRID_NPC_BODY_M[pose]!.halfWidthM;
      for (const bucket of buckets) {
        const entry = rear(pose, bucket);
        expect(table[bucket], `${pose} b${bucket}`).toBe(front[bucket]);
        expect(entry.buffer.height, `${pose} b${bucket}`).toBe(front[bucket]);
        // Feet on the ground point, body centred over them.
        expect(entry.anchorY).toBe(1);
        const reachPx = Math.max(entry.anchorPxX, entry.buffer.width - entry.anchorPxX);
        // The baked shot poses replace no front art, so they have no reach to stay inside.
        if (pose.startsWith("def_shoot_")) continue;
        // Upright reference: 1.85 m = def_ready height of the bucket.
        const reach = (reachPx / NPC_POSE_HEIGHT_PX.def_ready![bucket]) * 1.85;
        expect(reach, `${pose} b${bucket}`).toBeLessThanOrEqual(reachM + 1e-9);
      }
    }
  });

  it("shows the back of the head (hair crown, skin only at the nape/ears), kit back, shorts and socks", () => {
    const ramps = buildNpcKitRamps(kit);
    const kitHexes = new Set([...ramps.shirt, ...ramps.sock].map((h) => h.toUpperCase()));
    const shortsHexes = new Set(ramps.shorts.map((h) => h.toUpperCase()));
    const skin = new Set(["#6A3A28", "#7A5040", "#9C5F38", "#B98052", "#C9956A"]);
    const hair = new Set(["#120D0D", "#30241D", "#474533", "#5C5A44"]);
    for (const pose of NPC_REAR_VIEW_POSES) {
      for (const bucket of buckets) {
        const b = rear(pose, bucket).buffer;
        const hexes = opaqueHexes(b);
        expect([...hexes].filter((h) => kitHexes.has(h)).length, `${pose} b${bucket} kit`).toBeGreaterThanOrEqual(2);
        expect([...hexes].some((h) => shortsHexes.has(h)), `${pose} b${bucket} shorts`).toBe(true);
        expect([...hexes].some((h) => hair.has(h)), `${pose} b${bucket} hair`).toBe(true);
        // No rival slate in a teammate.
        expect(hexes.has("#415D70") || hexes.has("#5E898C")).toBe(false);
        // Top of the head is hair, not a face: the first 3 rows below the outline carry no skin.
        let skinTop = 0;
        let hairTop = 0;
        for (let y = 0; y < Math.min(b.height, Math.ceil(b.height * 0.07)); y += 1) {
          for (let x = 0; x < b.width; x += 1) {
            if ((b.data[(y * b.width + x) * 4 + 3] ?? 0) < 128) continue;
            const hex = hexAt(b, y * b.width + x);
            if (skin.has(hex)) skinTop += 1;
            if (hair.has(hex)) hairTop += 1;
          }
        }
        expect(skinTop, `${pose} b${bucket} skin on the crown`).toBe(0);
        expect(hairTop, `${pose} b${bucket} hair on the crown`).toBeGreaterThan(0);
      }
    }
  });

  it("draws a 2-frame run cycle, a set stance and a watch pose, each frame distinct, with the shirt number at b96", () => {
    expect(NPC_REAR_VIEW_POSES).toEqual([
      "def_ready", "def_close_run_0", "def_close_run_1", "def_look_back",
      "def_shoot_plant", "def_shoot_swing", "def_shoot_contact", "def_shoot_follow",
    ]);
    for (const bucket of buckets) {
      const [ready, run0, run1, look] = NPC_REAR_VIEW_POSES.map((pose) => Array.from(rear(pose, bucket).buffer.data));
      expect(run0).not.toEqual(run1);
      expect(run0).not.toEqual(ready);
      expect(look).not.toEqual(ready);
      const numbered = opaqueHexes(rear("def_ready", bucket, { shirtNumber: 9 }).buffer);
      expect(numbered.has("#F3F6F5"), `b${bucket}`).toBe(bucket >= 96);
    }
  });

  it("uses the same procedural pipeline at b14/b20 and in the Christmas theme (snow on the crown)", () => {
    for (const bucket of [14, 20] as const) {
      const entry = buildNpcSpriteBuffer("def_ready", bucket, "matchday", source, { kit, rearView: true });
      expect(entry.buffer.height).toBe(NPC_REAR_VIEW_HEIGHT_PX.ready[bucket]);
      // The watch pose matches the front def_look_back it replaces at the small buckets too.
      const look = buildNpcSpriteBuffer("def_look_back", bucket, "matchday", source, { rearView: true });
      const front = buildNpcSpriteBuffer("def_look_back", bucket, "matchday", source, { roleOverride: "defender" });
      expect(look.buffer.height).toBe(NPC_REAR_VIEW_HEIGHT_PX.look[bucket]);
      expect(look.buffer.height).toBe(front.buffer.height);
    }
    const xmas = opaqueHexes(buildNpcSpriteBuffer("def_close_run_0", 68, "christmas", source, { kit, rearView: true }).buffer);
    expect(xmas.has("#F2F7F7")).toBe(true);
  });

  it("dresses rivals in the slate kit from behind, numbers at b96 only, hair texture on the crown", () => {
    const ramps = buildNpcKitRamps(kit);
    const teamHexes = new Set([...ramps.shirt, ...ramps.sock].map((h) => h.toUpperCase()));
    for (const pose of NPC_REAR_VIEW_POSES) {
      for (const bucket of buckets) {
        const plain = buildNpcSpriteBuffer(pose, bucket, "matchday", source, { skinToneIdx: 0, hairToneIdx: 2, rearView: true });
        const hexes = opaqueHexes(plain.buffer);
        expect(hexes.has("#415D70") && hexes.has("#5E898C"), `${pose} b${bucket} slate`).toBe(true);
        expect([...hexes].some((h) => teamHexes.has(h)), `${pose} b${bucket} no team red`).toBe(false);
        // Rival shorts are already goal-frame white, so compare with and without the number.
        const numbered = buildNpcSpriteBuffer(pose, bucket, "matchday", source, {
          skinToneIdx: 0, hairToneIdx: 2, rearView: true, shirtNumber: 15,
        });
        const differs = Array.from(numbered.buffer.data).some((v, i) => v !== plain.buffer.data[i]);
        expect(differs, `${pose} b${bucket} number`).toBe(bucket >= 96);
      }
    }
    // Hair reads as hair, not a black helmet: with the darkest hair ramp, the near-outline
    // bottom step is kept to the shadow rim (< 20 % of the hair; the untextured cap was 25-30 %),
    // clumps use at least 3 steps, and at b68 the sheen shows at least 3 px (untextured: 2).
    const darkHair = ["#0E0E16", "#1A1820", "#2A2630", "#3C3640"] as const;
    for (const bucket of [44, 68] as const) {
      for (const pose of ["def_ready", "def_look_back"] as const) {
        const b = buildNpcSpriteBuffer(pose, bucket, "matchday", source, { hairToneIdx: 2, rearView: true }).buffer;
        const counts = darkHair.map(() => 0);
        for (let i = 0; i < b.width * b.height; i += 1) {
          if ((b.data[i * 4 + 3] ?? 0) < 128) continue;
          const step = (darkHair as readonly string[]).indexOf(hexAt(b, i));
          if (step >= 0) counts[step]! += 1;
        }
        const total = counts.reduce((a, n) => a + n, 0);
        const tag = `${pose} b${bucket} ${counts.join("/")}`;
        expect(counts[0]! / total, tag).toBeLessThan(0.2);
        expect(counts.filter((n) => n > 0).length, tag).toBeGreaterThanOrEqual(3);
        if (bucket === 68) expect(counts[3], tag).toBeGreaterThanOrEqual(3);
      }
    }
  });
});

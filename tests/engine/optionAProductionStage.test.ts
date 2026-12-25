import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { GOAL_ANIMATIONS, type GoalAnimationId } from "@/contracts/game";
import type { ModularSpriteRigSpec } from "@/contracts/skins";
import {
  STRIKER_PX_PER_M,
  getBackViewTimeline,
  sampleBackViewAnimation,
} from "@/engine/stage/backViewTimeline";
import {
  FRONT_FACING_OPTION_A_FRAMES,
  OPTION_A_JERSEY_CORAL_PACKED_INDEX,
  OPTION_A_OUTLINE_HEX,
  OPTION_A_SMEAR_RAMPS,
  OPTION_A_SOCK_CORAL_PACKED_INDEX,
  OPTION_A_STRIKER_FRAME_IDS,
  OPTION_A_STRIKER_PALETTE_HEXES,
  OPTION_A_STRIKER_PALETTE_PACKED,
  SMEAR_TO_CLEAN_FRAME,
  assertOptionASheetPaletteExact,
  buildImpactFlashBuffer,
  buildOptionAAnimationSchedule,
  buildOptionAStrikerCacheKey,
  computeReactionAtMs,
  hexToPackedRgb,
  packRgbKey,
  packedRgbToHex,
  recolorOptionAFrameBuffer,
  recolorOptionASheetBuffer,
  selectOptionAFrame,
  selectOptionAKeeperFrame,
  selectOptionAKeeperIdleFrame,
  solveOptionAAirborneContactLifts,
  type OptionAAtlasManifest,
  type OptionAStrikerFrameId,
} from "@/engine/stage/optionAAtlas";
import {
  KEEPER_SIZE_BUCKETS,
  VIEWPORT_HEIGHT,
  VIEWPORT_WIDTH,
} from "@/engine/stage/pitchProjection";
import {
  PIXEL_FONT_7X9,
  PixelBuffer,
  resolveBackNumberColors,
} from "@/engine/stage/pixelArtFactory";
import { buildHueShiftedKitRamp } from "@/engine/stage/stagePalette";
import { decodeShippedRgbaPng } from "./decodeTestPng";

const ROOT = resolve(process.cwd());
const OPTION_A_DIR = join(ROOT, "public/art/sprites/option-a");
const MANIFEST_PATH = join(OPTION_A_DIR, "atlas-manifest.json");
const STRIKER_PNG_PATH = join(OPTION_A_DIR, "striker-option-a-sheet.png");
const BEAR_PNG_PATH = join(OPTION_A_DIR, "bear-option-a-sheet.png");
const KEEPER_PNG_PATH = join(OPTION_A_DIR, "keeper-option-a-sheet.png");
const KEEPER_REF_PNG_PATH = join(ROOT, "public/art/sprites/keeper-frontview.png");

const manifest = JSON.parse(readFileSync(MANIFEST_PATH, "utf8")) as OptionAAtlasManifest;
const strikerRaw = decodeShippedRgbaPng(STRIKER_PNG_PATH);
const bearRaw = decodeShippedRgbaPng(BEAR_PNG_PATH);
const keeperRaw = decodeShippedRgbaPng(KEEPER_PNG_PATH);
const keeperRefRaw = decodeShippedRgbaPng(KEEPER_REF_PNG_PATH);

const strikerBuf = new PixelBuffer(strikerRaw.width, strikerRaw.height, strikerRaw.data);
const bearBuf = new PixelBuffer(bearRaw.width, bearRaw.height, bearRaw.data);
const keeperBuf = new PixelBuffer(keeperRaw.width, keeperRaw.height, keeperRaw.data);

function listSourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      out.push(...listSourceFiles(full));
    } else if (/\.(ts|tsx|js|jsx|mjs|cjs)$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

const GOAL_ANIMATION_IDS = Object.keys(GOAL_ANIMATIONS) as GoalAnimationId[];

function makeKitRig(overrides: Partial<ModularSpriteRigSpec>): ModularSpriteRigSpec {
  return {
    rigVersion: "v2",
    frameWidth: 96,
    frameHeight: 128,
    bodyLayer: "body_human_athletic",
    headMascotLayer: "head_default",
    jerseyLayer: "jersey_solid",
    jerseyPrimaryHex: "#E84C3D",
    jerseySecondaryHex: "#F9F9F6",
    jerseyNumber: 10,
    fxLayer: null,
    ...overrides,
  };
}

describe("PB04 Option A Production Keyframe Sprite System (OA-1..OA-7)", () => {
  describe("OA-1: Zero Three.js at runtime", () => {
    it("contains zero imports of `three` across src/engine/stage, src/components, and src/app", () => {
      const roots = [
        join(ROOT, "src/engine/stage"),
        join(ROOT, "src/components"),
        join(ROOT, "src/app"),
      ];
      const importRegex = /(?:from\s+["']three(?:\/[^"']*)?["']|require\(\s*["']three(?:\/[^"']*)?["']\s*\)|import\(\s*["']three(?:\/[^"']*)?["']\s*\))/;
      const offenders: string[] = [];

      for (const rootDir of roots) {
        for (const file of listSourceFiles(rootDir)) {
          const text = readFileSync(file, "utf8");
          if (importRegex.test(text)) {
            offenders.push(file);
          }
        }
      }

      expect(offenders).toEqual([]);
    });
  });

  describe("OA-2: Strict binary alpha and exact indexed palette integrity", () => {
    it("striker and bear sheets have strict binary alpha {0,255} and 100% §2.2 palette pixels", () => {
      expect(() => assertOptionASheetPaletteExact(strikerBuf, "striker")).not.toThrow();
      expect(() => assertOptionASheetPaletteExact(bearBuf, "bear")).not.toThrow();
    });

    it("keeper sheet has strict binary alpha {0,255} and 100% keeper-frontview.png + #0E1528 palette", () => {
      const allowedKeeper = new Set<number>([hexToPackedRgb(OPTION_A_OUTLINE_HEX)]);
      for (let i = 0; i < keeperRefRaw.data.length; i += 4) {
        if ((keeperRefRaw.data[i + 3] ?? 0) >= 128) {
          allowedKeeper.add(
            packRgbKey(keeperRefRaw.data[i]!, keeperRefRaw.data[i + 1]!, keeperRefRaw.data[i + 2]!)
          );
        }
      }

      for (let i = 0; i < keeperBuf.data.length; i += 4) {
        const a = keeperBuf.data[i + 3] ?? 0;
        expect(a === 0 || a === 255).toBe(true);
        if (a === 255) {
          const packed = packRgbKey(
            keeperBuf.data[i]!,
            keeperBuf.data[i + 1]!,
            keeperBuf.data[i + 2]!
          );
          expect(
            allowedKeeper.has(packed),
            `Unexpected keeper pixel ${packedRgbToHex(packed)}`
          ).toBe(true);
        }
      }
    }, 60_000); // CPU-bound full-sheet palette scan; shares cores with other sheet checks in a full run.

    it("after runtime kit recolor + number stamping, every opaque pixel stays strictly in allowed ramps", () => {
      const rig = makeKitRig({
        jerseyLayer: "jersey_blaugrana_stripes",
        jerseyPrimaryHex: "#A81B38",
        jerseySecondaryHex: "#1B3F8B",
        jerseyNumber: 19,
      });
      const primaryRamp = buildHueShiftedKitRamp(rig.jerseyPrimaryHex);
      const secondaryRamp = buildHueShiftedKitRamp(rig.jerseySecondaryHex);
      const numCols = resolveBackNumberColors(rig);

      const allowed = new Set<number>([
        ...OPTION_A_STRIKER_PALETTE_PACKED,
        ...primaryRamp.map(hexToPackedRgb),
        ...secondaryRamp.map(hexToPackedRgb),
        hexToPackedRgb(numCols.inkHex),
        hexToPackedRgb(numCols.outlineHex),
      ]);

      const recolored = recolorOptionASheetBuffer(strikerBuf, manifest, "striker", rig);
      const offPalette = new Set<string>();
      for (let i = 0; i < recolored.data.length; i += 4) {
        const a = recolored.data[i + 3] ?? 0;
        if (a === 0) continue;
        const packed = packRgbKey(recolored.data[i]!, recolored.data[i + 1]!, recolored.data[i + 2]!);
        // An assertion for every pixel is slow; collect what is wrong instead.
        if (a !== 255 || !allowed.has(packed)) offPalette.add(`${packedRgbToHex(packed)} alpha ${a}`);
      }
      expect([...offPalette]).toEqual([]);
    }, 60_000); // ~3.9 s alone (CPU-bound recolor scan); same full-run core-sharing budget as above.
  });

  describe("OA-3: Zero clipped limbs and viewport containment", () => {
    it("has zero blank frames and zero opaque pixels in the outer 2px border across Human, Bear, and all 6 Keeper buckets", () => {
      const checkCell = (
        buf: PixelBuffer,
        rx: number,
        ry: number,
        w: number,
        h: number,
        label: string
      ) => {
        let opaqueCount = 0;
        for (let y = 0; y < h; y += 1) {
          for (let x = 0; x < w; x += 1) {
            const [, , , a] = buf.getRgba(rx + x, ry + y);
            if (a >= 128) {
              opaqueCount += 1;
              const clipped = x < 2 || y < 2 || x > w - 3 || y > h - 3;
              expect(clipped, `Clipped pixel at (${x},${y}) in ${label}`).toBe(false);
            }
          }
        }
        expect(opaqueCount, `Blank frame: ${label}`).toBeGreaterThan(20);
      };

      for (const frameId of OPTION_A_STRIKER_FRAME_IDS) {
        const hMeta = manifest.striker.frames[frameId];
        expect(hMeta, `Missing striker frame ${frameId}`).toBeDefined();
        checkCell(strikerBuf, ...hMeta.rect, `striker:${frameId}`);

        const bMeta = manifest.bear.frames[frameId];
        expect(bMeta, `Missing bear frame ${frameId}`).toBeDefined();
        checkCell(bearBuf, ...bMeta.rect, `bear:${frameId}`);
      }

      for (const bucket of KEEPER_SIZE_BUCKETS) {
        const bMeta = manifest.keeper.buckets[String(bucket)];
        expect(bMeta, `Missing keeper bucket ${bucket}`).toBeDefined();
        for (const frameId of bMeta!.frames) {
          const rect = bMeta!.rects[frameId];
          expect(rect, `Missing keeper rect ${bucket}:${frameId}`).toBeDefined();
          checkCell(keeperBuf, ...rect!, `keeper:${bucket}:${frameId}`);
        }
      }
    });

    it("keeps selected Option A frames inside cell bounds and striker inside 640x360 during strike windows across all 18 animations", () => {
      for (const id of GOAL_ANIMATION_IDS) {
        const timeline = getBackViewTimeline(id, "striker");
        const solvedLifts = solveOptionAAirborneContactLifts(manifest, "striker");

        for (let t = 0; t <= timeline.durationMs; t += 16) {
          const sel = selectOptionAFrame(id, t, {
            rigKind: "striker",
            reducedMotion: false,
            ...solvedLifts,
          });
          const frameMeta = manifest.striker.frames[sel.frameId];
          expect(frameMeta).toBeDefined();
          const [minX, minY, maxX, maxY] = frameMeta.bbox;
          expect(minX).toBeGreaterThanOrEqual(2);
          expect(minY).toBeGreaterThanOrEqual(2);
          expect(maxX).toBeLessThanOrEqual(manifest.cell - 3);
          expect(maxY).toBeLessThanOrEqual(manifest.cell - 3);

          const inStrikeBeat =
            t >= timeline.contactTimeMs &&
            t <= Math.max(timeline.flightStartMs, timeline.contactTimeMs);
          if (inStrikeBeat) {
            const sample = sampleBackViewAnimation(id, t, false, "striker");
            expect(sample.striker.visible, `${id} @ ${t}ms`).toBe(true);
            const sx = sample.striker.projected.screenX;
            const sy = sample.striker.projected.screenY - sel.liftPx;
            expect(sx).toBeGreaterThanOrEqual(0);
            expect(sx).toBeLessThanOrEqual(VIEWPORT_WIDTH);
            expect(sy).toBeGreaterThanOrEqual(0);
            expect(sy).toBeLessThanOrEqual(VIEWPORT_HEIGHT);
          }
        }
      }
    });
  });

  describe("OA-4: Exact-color kit recolor, sock stripe isolation, bear fur preservation, and unflipped 7x9 back numbers", () => {
    const kits: readonly { readonly name: string; readonly rig: ModularSpriteRigSpec }[] = [
      {
        name: "Solid Red #10",
        rig: makeKitRig({
          jerseyLayer: "jersey_solid",
          jerseyPrimaryHex: "#D62828",
          jerseySecondaryHex: "#F9F9F6",
          jerseyNumber: 10,
        }),
      },
      {
        name: "Argentina Stripes #10",
        rig: makeKitRig({
          jerseyLayer: "jersey_stripes_sky_white",
          jerseyPrimaryHex: "#6CC5F0",
          jerseySecondaryHex: "#F9F9F6",
          jerseyNumber: 10,
        }),
      },
      {
        name: "Brazil Solid #9",
        rig: makeKitRig({
          jerseyLayer: "jersey_solid",
          jerseyPrimaryHex: "#F2C929",
          jerseySecondaryHex: "#1B8C45",
          jerseyNumber: 9,
        }),
      },
      {
        name: "Barca Blaugrana #7",
        rig: makeKitRig({
          jerseyLayer: "jersey_blaugrana_stripes",
          jerseyPrimaryHex: "#A81B38",
          jerseySecondaryHex: "#1B3F8B",
          jerseyNumber: 7,
        }),
      },
      {
        name: "Bear Striped #19",
        rig: makeKitRig({
          bodyLayer: "body_animal_stout",
          headMascotLayer: "bear_grizzly",
          jerseyLayer: "jersey_stripes_sky_white",
          jerseyPrimaryHex: "#20A4F3",
          jerseySecondaryHex: "#FF9F1C",
          jerseyNumber: 19,
        }),
      },
    ];

    it("recolors jersey (with stripes on striped kits), keeps socks unstriped, and never mutates skin/hair/bear fur/shorts/smear pixels", () => {
      const smearPacked = new Set(OPTION_A_SMEAR_RAMPS.map(hexToPackedRgb));

      for (const { name, rig } of kits) {
        const isBear = rig.headMascotLayer === "bear_grizzly";
        const srcSheet = isBear ? bearBuf : strikerBuf;
        const bodyMeta = isBear ? manifest.bear : manifest.striker;
        const isStriped =
          rig.jerseyLayer.includes("stripe") || rig.jerseyLayer.includes("blaugrana");

        const primaryPacked = new Set(buildHueShiftedKitRamp(rig.jerseyPrimaryHex).map(hexToPackedRgb));
        const secondaryPacked = new Set(
          buildHueShiftedKitRamp(rig.jerseySecondaryHex).map(hexToPackedRgb)
        );

        let jerseyPrimaryHits = 0;
        let jerseySecondaryHits = 0;
        let sockPrimaryHits = 0;
        let smearUntouchedCount = 0;
        let nonKitUntouchedCount = 0;

        for (const frameId of ["idle_0", "smear_instep", "bicycle_contact"] as const) {
          const meta = bodyMeta.frames[frameId];
          const out = recolorOptionAFrameBuffer(srcSheet, meta, manifest.cell, rig, {
            includeBackNumber: false,
          });

          const [rx, ry] = meta.rect;
          for (let y = 0; y < manifest.cell; y += 1) {
            for (let x = 0; x < manifest.cell; x += 1) {
              const [sr, sg, sb, sa] = srcSheet.getRgba(rx + x, ry + y);
              const [dr, dg, db, da] = out.getRgba(x, y);
              expect(da).toBe(sa);
              if (sa < 128) continue;

              const sPacked = packRgbKey(sr, sg, sb);
              const dPacked = packRgbKey(dr, dg, db);

              if (OPTION_A_JERSEY_CORAL_PACKED_INDEX.has(sPacked)) {
                if (primaryPacked.has(dPacked)) jerseyPrimaryHits += 1;
                else if (secondaryPacked.has(dPacked)) jerseySecondaryHits += 1;
                else {
                  throw new Error(
                    `${name} (${frameId}): jersey pixel mapped to unexpected ${packedRgbToHex(dPacked)}`
                  );
                }
              } else if (OPTION_A_SOCK_CORAL_PACKED_INDEX.has(sPacked)) {
                // Socks MUST use primary ramp and NEVER secondary stripes!
                expect(
                  primaryPacked.has(dPacked),
                  `${name} (${frameId}): sock pixel must stay primary ramp, got ${packedRgbToHex(dPacked)}`
                ).toBe(true);
                sockPrimaryHits += 1;
              } else {
                // Skin, hair, bear fur, shorts, boots, smear, outline MUST be 100% untouched
                expect(
                  dPacked,
                  `${name} (${frameId}): non-kit pixel ${packedRgbToHex(sPacked)} mutated to ${packedRgbToHex(dPacked)}`
                ).toBe(sPacked);
                nonKitUntouchedCount += 1;
                if (smearPacked.has(sPacked)) smearUntouchedCount += 1;
              }
            }
          }
        }

        expect(jerseyPrimaryHits, `${name}: jersey primary hits`).toBeGreaterThan(200);
        if (isStriped) {
          expect(jerseySecondaryHits, `${name}: striped kit secondary hits`).toBeGreaterThan(100);
        } else {
          expect(jerseySecondaryHits, `${name}: solid kit should have 0 secondary hits`).toBe(0);
        }
        expect(sockPrimaryHits, `${name}: sock recolor hits`).toBeGreaterThan(10);
        expect(smearUntouchedCount, `${name}: smear pixels preserved`).toBeGreaterThan(50);
        expect(nonKitUntouchedCount).toBeGreaterThan(500);
      }
    });

    it("stamps crisp unflipped 7x9 back numbers on showNumber:true frames (including mirrored rabona) and hides them on front-facing/acrobatic frames", () => {
      const rig = makeKitRig({
        jerseyLayer: "jersey_stripes_sky_white",
        jerseyPrimaryHex: "#6CC5F0",
        jerseySecondaryHex: "#F9F9F6",
        jerseyNumber: 19,
      });
      const { inkHex } = resolveBackNumberColors(rig);
      const expectedInk = hexToPackedRgb(inkHex);

      // Verify unflipped digit "19" pixels on BOTH normal and mirrored frames
      for (const mirrored of [false, true]) {
        const meta = manifest.striker.frames.idle_0;
        expect(meta.showNumber).toBe(true);
        const cellBuf = recolorOptionAFrameBuffer(strikerBuf, meta, manifest.cell, rig, {
          mirrored,
          includeBackNumber: true,
        });

        const cx = mirrored ? manifest.cell - 1 - meta.nx : meta.nx;
        const topY = meta.ny;
        const digits = "19";
        const totalW = 7 + 1 + 7; // 15
        const startX = Math.round(cx - totalW / 2);

        for (let di = 0; di < digits.length; di += 1) {
          const glyph = PIXEL_FONT_7X9[digits[di]!]!;
          const ox = di * 8;
          for (let gy = 0; gy < 9; gy += 1) {
            for (let gx = 0; gx < 7; gx += 1) {
              if (glyph[gy]![gx] === "#") {
                const [r, g, b, a] = cellBuf.getRgba(startX + ox + gx, topY + gy);
                expect(a).toBe(255);
                expect(
                  packRgbKey(r, g, b),
                  `Digit pixel mismatch (mirrored=${mirrored}) at digit ${digits[di]} (${gx},${gy})`
                ).toBe(expectedInk);
              }
            }
          }
        }
      }

      // Every front-facing / acrobatic frame MUST have showNumber === false
      for (const frontId of FRONT_FACING_OPTION_A_FRAMES) {
        expect(manifest.striker.frames[frontId].showNumber, `striker:${frontId}`).toBe(false);
        expect(manifest.bear.frames[frontId].showNumber, `bear:${frontId}`).toBe(false);
      }
    });
  });

  describe("OA-5: Timing fidelity across all 18 animations and all keeper poses", () => {
    it("maps every single window of all 18 animations contiguously over [0, durationMs) to valid manifest frame IDs", () => {
      const validIds = new Set<string>(Object.keys(manifest.striker.frames));

      for (const id of GOAL_ANIMATION_IDS) {
        const timeline = getBackViewTimeline(id, "striker");
        const schedule = buildOptionAAnimationSchedule(id, { rigKind: "striker" });

        expect(schedule.windows.length).toBeGreaterThan(0);
        expect(schedule.windows[0]!.startMs).toBe(0);
        expect(schedule.windows[schedule.windows.length - 1]!.endMs).toBe(timeline.durationMs);

        for (let w = 0; w < schedule.windows.length; w += 1) {
          const cur = schedule.windows[w]!;
          expect(cur.endMs).toBeGreaterThan(cur.startMs);
          if (w > 0) {
            expect(cur.startMs).toBe(schedule.windows[w - 1]!.endMs);
          }
          if (cur.content.kind === "frame") {
            expect(validIds.has(cur.content.frameId), `${id}: invalid frame ${cur.content.frameId}`).toBe(
              true
            );
          } else {
            for (const fId of cur.content.frames) {
              expect(validIds.has(fId), `${id}: invalid cycle frame ${fId}`).toBe(true);
            }
          }
        }

        // Contact frame active at contactTimeMs and across all of [contactTimeMs, flightStartMs)
        const atContact = selectOptionAFrame(id, timeline.contactTimeMs);
        expect(atContact.isContactWindow).toBe(true);
        expect(atContact.frameId).toBe(schedule.contactFrameId);
        if (timeline.flightStartMs > timeline.contactTimeMs) {
          const beforeFlightEnd = selectOptionAFrame(id, timeline.flightStartMs - 1);
          expect(beforeFlightEnd.isContactWindow).toBe(true);
          expect(beforeFlightEnd.frameId).toBe(schedule.contactFrameId);
        }

        // Reaction frames start at exact production reactionAtMs
        const expectedReaction = computeReactionAtMs(timeline);
        expect(schedule.reactionAtMs).toBe(expectedReaction);
        if (expectedReaction < timeline.durationMs) {
          const beforeReaction = selectOptionAFrame(id, Math.max(0, expectedReaction - 1));
          const atReaction = selectOptionAFrame(id, expectedReaction);
          expect(beforeReaction.isReactionWindow).toBe(false);
          expect(atReaction.isReactionWindow).toBe(true);
        }
      }
    });

    it("aligns header & bicycle airborne contact points + solved lift with ball start within ±1px", () => {
      for (const body of ["striker", "bear"] as const) {
        const solved = solveOptionAAirborneContactLifts(manifest, body);
        const bodyMeta = body === "bear" ? manifest.bear : manifest.striker;

        for (const [animId, frameId] of [
          ["inside_box_acrobatic_header_chip", "header_strike_smear_clean"],
          ["screamer_bicycle_scorpion_kick", "bicycle_contact"],
        ] as const satisfies readonly [GoalAnimationId, OptionAStrikerFrameId][]) {
          const timeline = getBackViewTimeline(animId, body);
          const sel = selectOptionAFrame(animId, timeline.contactTimeMs, {
            rigKind: body,
            ...solved,
          });
          const contact = bodyMeta.frames[frameId].contact!;
          expect(contact).not.toBeNull();
          const contactAboveGroundPx = bodyMeta.ay - contact.cy + sel.liftPx;
          const ballAboveGroundPx = Math.round(timeline.ballStart.yM * STRIKER_PX_PER_M);
          expect(Math.abs(contactAboveGroundPx - ballAboveGroundPx)).toBeLessThanOrEqual(1);
        }
      }
    });

    it("maps every keeper phase frame of all 18 clips to a valid frame ID in all 6 keeper size buckets", () => {
      for (const bucket of KEEPER_SIZE_BUCKETS) {
        const validFrames = new Set<string>(manifest.keeper.buckets[String(bucket)]!.frames);
        for (const id of Object.keys(GOAL_ANIMATIONS) as GoalAnimationId[]) {
          const { durationMs } = getBackViewTimeline(id);
          for (let ms = 0; ms <= durationMs; ms += 1000 / 60) {
            const { keeper } = sampleBackViewAnimation(id, ms);
            const { frameId } = selectOptionAKeeperFrame(keeper, bucket);
            expect(
              validFrames.has(frameId),
              `Invalid keeper frame ${frameId} for bucket=${bucket} clip=${id} @${Math.round(ms)}`
            ).toBe(true);
          }
        }
        for (const clockMs of [0, 400, 800]) {
          expect(validFrames.has(selectOptionAKeeperIdleFrame(clockMs, bucket))).toBe(true);
        }
      }
    });
  });

  describe("OA-6: Smear windows, reduced motion clean swap, and 33ms 2-tone impact flash", () => {
    it("swaps every smear frame to its _clean sibling and disables TAIL/FLASH/AURA under reducedMotion", () => {
      const smearIds = new Set<string>(Object.keys(SMEAR_TO_CLEAN_FRAME));
      let smearSightingsStandard = 0;

      for (const id of GOAL_ANIMATION_IDS) {
        const timeline = getBackViewTimeline(id, "striker");
        for (let t = 0; t <= timeline.durationMs; t += 10) {
          const std = selectOptionAFrame(id, t, { reducedMotion: false });
          const rm = selectOptionAFrame(id, t, { reducedMotion: true });

          if (smearIds.has(std.frameId)) {
            smearSightingsStandard += 1;
            expect(rm.frameId).toBe(SMEAR_TO_CLEAN_FRAME[std.frameId]);
          }
          expect(smearIds.has(rm.frameId)).toBe(false);
          expect(rm.impactFlash).toBe(false);
          expect(rm.wrapTail).toBeNull();
          expect(rm.chargeAura).toBe(false);
        }
      }

      expect(smearSightingsStandard).toBeGreaterThan(20);
    });

    it("activates 2-tone FLASH for exactly 33ms [c, c+33) on all 6 Screamer/Half-Field IDs and never on other tiers", () => {
      const flashExpected = new Set<GoalAnimationId>([
        "screamer_30_yard_thunderbastard",
        "screamer_bicycle_scorpion_kick",
        "screamer_banana_trivela_rocket",
        "half_field_center_circle_lob",
        "half_field_halfway_meteor_strike",
        "half_field_no_look_rabona_wonder",
      ]);

      for (const id of GOAL_ANIMATION_IDS) {
        const timeline = getBackViewTimeline(id, "striker");
        const c = timeline.contactTimeMs;
        const shouldFlash = flashExpected.has(id);

        expect(selectOptionAFrame(id, c - 1).impactFlash).toBe(false);
        expect(selectOptionAFrame(id, c).impactFlash).toBe(shouldFlash);
        expect(selectOptionAFrame(id, c + 16).impactFlash).toBe(shouldFlash);
        expect(selectOptionAFrame(id, c + 32).impactFlash).toBe(shouldFlash);
        expect(selectOptionAFrame(id, c + 33).impactFlash).toBe(false);
      }

      // Verify 2-tone (+ mid accent) impact flash pixel palette
      const contactCell = recolorOptionAFrameBuffer(
        strikerBuf,
        manifest.striker.frames.bicycle_contact,
        manifest.cell,
        makeKitRig({})
      );
      const flashCell = buildImpactFlashBuffer(contactCell);
      const flashAllowed = new Set([
        hexToPackedRgb("#0E1528"),
        hexToPackedRgb("#FF7A2F"),
        hexToPackedRgb("#FAFAE0"),
      ]);
      let brightCount = 0;
      for (let i = 0; i < flashCell.data.length; i += 4) {
        const a = flashCell.data[i + 3] ?? 0;
        expect(a === 0 || a === 255).toBe(true);
        if (a === 255) {
          const p = packRgbKey(flashCell.data[i]!, flashCell.data[i + 1]!, flashCell.data[i + 2]!);
          expect(flashAllowed.has(p)).toBe(true);
          if (p === hexToPackedRgb("#FAFAE0")) brightCount += 1;
        }
      }
      expect(brightCount).toBeGreaterThan(20);
    });
  });

  describe("OA-7: Texture budget and stable cache key", () => {
    it("respects max texture budgets (striker/bear <= 1408x1760, all sheets <= 2048px per side)", () => {
      // Amended by docs/pb04-animation-revision-spec.md F7: 75 striker frames in 10 rows of 8.
      expect(strikerBuf.width).toBeLessThanOrEqual(1408);
      expect(strikerBuf.height).toBeLessThanOrEqual(1760);
      expect(bearBuf.width).toBeLessThanOrEqual(1408);
      expect(bearBuf.height).toBeLessThanOrEqual(1760);
      expect(keeperBuf.width).toBeLessThanOrEqual(2048);
      expect(keeperBuf.height).toBeLessThanOrEqual(2048);
      expect(Object.keys(manifest.striker.frames)).toHaveLength(75);
      expect(Object.keys(manifest.bear.frames)).toHaveLength(75);
      expect(Object.keys(manifest.keeper.buckets)).toHaveLength(6);
      expect(OPTION_A_STRIKER_PALETTE_HEXES.size).toBeGreaterThanOrEqual(45);
    });

    it("produces deterministic cache keys that separate body, kit, number, and mirror state", () => {
      const rigA = makeKitRig({ jerseyPrimaryHex: "#E84C3D", jerseyNumber: 10 });
      const rigB = makeKitRig({ jerseyPrimaryHex: "#6CC5F0", jerseyNumber: 10 });
      const rigNum = makeKitRig({ jerseyPrimaryHex: "#E84C3D", jerseyNumber: 7 });

      const kA1 = buildOptionAStrikerCacheKey("striker", rigA, false);
      const kA2 = buildOptionAStrikerCacheKey("striker", rigA, false);
      const kAMirror = buildOptionAStrikerCacheKey("striker", rigA, true);
      const kB = buildOptionAStrikerCacheKey("striker", rigB, false);
      const kNum = buildOptionAStrikerCacheKey("striker", rigNum, false);
      const kBear = buildOptionAStrikerCacheKey("bear", rigA, false);

      expect(kA1).toBe(kA2);
      expect(new Set([kA1, kAMirror, kB, kNum, kBear]).size).toBe(5);
    });
  });
});

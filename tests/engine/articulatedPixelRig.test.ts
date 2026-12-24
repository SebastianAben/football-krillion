// @vitest-environment node

import { describe, expect, it } from "vitest";
import {
  KEEPER_POSE_CYCLES,
  PADDED_BEAR_CANVAS,
  PADDED_KEEPER_CANVAS,
  PADDED_STRIKER_CANVAS,
  STRIKER_POSE_CYCLES,
  composeArticulatedPose,
  composeArticulatedPoseWithMeta,
  getStrikerPoseCyclesForRig,
  segmentActorBuffer,
  validatePoseAngleLimits,
  type ArticulatedPoseSpec,
  type RgbaPixelBuffer,
} from "@/engine/stage/articulatedPixelRig";
import {
  PixelBuffer,
  stampPixelDigits7x9Outlined,
} from "@/engine/stage/pixelArtFactory";
import { decodeShippedRgbaPng } from "./decodeTestPng";

function buildMockStriker96x128(): PixelBuffer {
  const buf = new PixelBuffer(96, 128);
  // Head + neck (y = 8..29)
  buf.fillEllipse(48, 17, 6, 8, "#232740");
  buf.fillRect(44, 24, 8, 5, "#E4AC91");
  // Torso jersey + shorts pelvis (y = 28..79)
  buf.fillRect(34, 28, 28, 40, "#EB5C5F");
  buf.fillRect(34, 68, 28, 11, "#2E3B5D");
  // Left arm (x = 20..35, y = 32..75)
  buf.fillRect(28, 32, 8, 14, "#EB5C5F");
  buf.fillRect(21, 46, 7, 29, "#E4AC91");
  // Right arm (x = 60..75, y = 32..75)
  buf.fillRect(60, 32, 8, 14, "#EB5C5F");
  buf.fillRect(68, 46, 7, 29, "#E4AC91");
  // Left leg (x = 22..44, y = 78..123)
  buf.fillRect(30, 78, 13, 10, "#2E3B5D");
  buf.fillRect(26, 88, 9, 10, "#E4AC91");
  buf.fillRect(25, 98, 8, 18, "#EB5C5F");
  buf.fillRect(19, 116, 11, 7, "#1A1E2F");
  // Right leg (x = 52..76, y = 78..123)
  buf.fillRect(53, 78, 13, 10, "#2E3B5D");
  buf.fillRect(61, 88, 9, 10, "#E4AC91");
  buf.fillRect(63, 98, 8, 18, "#EB5C5F");
  buf.fillRect(66, 116, 11, 7, "#1A1E2F");
  return buf;
}

function buildMockBear112x128(): PixelBuffer {
  const buf = new PixelBuffer(112, 128);
  // Bear ears + head (y = 6..28)
  buf.fillEllipse(46, 9, 3, 3, "#573124");
  buf.fillEllipse(66, 9, 3, 3, "#573124");
  buf.fillEllipse(56, 17, 11, 10, "#895D3E");
  // Torso jersey + stubby tail + shorts pelvis (y = 27..86)
  buf.fillRect(38, 27, 36, 44, "#1E88E5");
  buf.fillRect(37, 71, 38, 15, "#2E3D5C");
  buf.fillEllipse(56, 73, 4, 4, "#6E3F2A");
  // Left bear arm (x = 22..37, y = 32..80)
  buf.fillRect(29, 32, 9, 18, "#1E88E5");
  buf.fillRect(23, 50, 11, 29, "#573124");
  // Right bear arm (x = 74..89, y = 32..80)
  buf.fillRect(74, 32, 9, 18, "#1E88E5");
  buf.fillRect(78, 50, 11, 29, "#573124");
  // Left bear leg (y = 86..123, x < 56)
  buf.fillRect(36, 86, 15, 12, "#895D3E");
  buf.fillRect(35, 98, 11, 18, "#1E88E5");
  buf.fillRect(30, 116, 13, 7, "#1D202C");
  // Right bear leg (y = 86..123, x >= 56)
  buf.fillRect(61, 86, 15, 12, "#895D3E");
  buf.fillRect(66, 98, 11, 18, "#1E88E5");
  buf.fillRect(69, 116, 13, 7, "#1D202C");
  return buf;
}

function buildMockKeeper96x96(): PixelBuffer {
  const buf = new PixelBuffer(96, 96);
  // Head (y = 8..24)
  buf.fillEllipse(47, 16, 6, 7, "#E6BBA0");
  buf.fillRect(42, 9, 11, 4, "#5A3B28");
  // Torso + shorts (y = 24..60)
  buf.fillRect(35, 24, 24, 24, "#249A83");
  buf.fillRect(33, 48, 28, 11, "#2A2C34");
  // Left arm + orange glove (x = 16..34, y = 26..56)
  buf.fillRect(25, 26, 10, 16, "#249A83");
  buf.fillRect(17, 42, 9, 14, "#EE8A28");
  // Right arm + orange glove (x = 60..78, y = 26..56)
  buf.fillRect(59, 26, 10, 16, "#249A83");
  buf.fillRect(68, 42, 9, 14, "#EE8A28");
  // Left leg (y = 60..91, x < 47)
  buf.fillRect(29, 60, 12, 10, "#E6BBA0");
  buf.fillRect(26, 70, 8, 15, "#249A83");
  buf.fillRect(20, 85, 10, 6, "#1C1E26");
  // Right leg (y = 60..91, x >= 47)
  buf.fillRect(53, 60, 12, 10, "#E6BBA0");
  buf.fillRect(60, 70, 8, 15, "#249A83");
  buf.fillRect(64, 85, 10, 6, "#1C1E26");
  return buf;
}

function collectPalette(buf: RgbaPixelBuffer): Set<string> {
  const colors = new Set<string>();
  for (let i = 0; i < buf.data.length; i += 4) {
    if ((buf.data[i + 3] ?? 0) >= 128) {
      colors.add(`${buf.data[i]},${buf.data[i + 1]},${buf.data[i + 2]}`);
    }
  }
  return colors;
}

function assertStrictBinaryAlphaAndPalette(
  buf: RgbaPixelBuffer,
  allowedPalette: Set<string>
): number {
  let opaqueCount = 0;
  for (let i = 0; i < buf.data.length; i += 4) {
    const a = buf.data[i + 3] ?? 0;
    expect(a === 0 || a === 255).toBe(true);
    if (a === 255) {
      opaqueCount += 1;
      const key = `${buf.data[i]},${buf.data[i + 1]},${buf.data[i + 2]}`;
      expect(allowedPalette.has(key)).toBe(true);
    }
  }
  return opaqueCount;
}

function countPixelDiff(a: RgbaPixelBuffer, b: RgbaPixelBuffer): number {
  expect(a.width).toBe(b.width);
  expect(a.height).toBe(b.height);
  let diffs = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    if (
      a.data[i] !== b.data[i] ||
      a.data[i + 1] !== b.data[i + 1] ||
      a.data[i + 2] !== b.data[i + 2] ||
      a.data[i + 3] !== b.data[i + 3]
    ) {
      diffs += 1;
    }
  }
  return diffs;
}

describe("articulatedPixelRig (64-bit crisp articulated limb composer)", () => {
  it("segments Striker (96x128), Bear (112x128), and Keeper (96x96) into all 6 non-empty anatomical parts", () => {
    const cases = [
      { kind: "striker" as const, buf: buildMockStriker96x128() },
      { kind: "bear" as const, buf: buildMockBear112x128() },
      { kind: "keeper" as const, buf: buildMockKeeper96x96() },
    ];

    for (const { kind, buf } of cases) {
      const seg = segmentActorBuffer(buf, kind);
      expect(seg.parts.head.hasPixels).toBe(true);
      expect(seg.parts.torso.hasPixels).toBe(true);
      expect(seg.parts.leftArm.hasPixels).toBe(true);
      expect(seg.parts.rightArm.hasPixels).toBe(true);
      expect(seg.parts.leftLeg.hasPixels).toBe(true);
      expect(seg.parts.rightLeg.hasPixels).toBe(true);
      expect(seg.subParts.leftUpperArm.hasPixels).toBe(true);
      expect(seg.subParts.leftForearm.hasPixels).toBe(true);
      expect(seg.subParts.rightUpperArm.hasPixels).toBe(true);
      expect(seg.subParts.rightForearm.hasPixels).toBe(true);
      expect(seg.subParts.leftThigh.hasPixels).toBe(true);
      expect(seg.subParts.leftShin.hasPixels).toBe(true);
      expect(seg.subParts.rightThigh.hasPixels).toBe(true);
      expect(seg.subParts.rightShin.hasPixels).toBe(true);
    }
  });

  it("preserves strict binary alpha {0, 255} and exact source palette across EVERY Striker & Bear pose", () => {
    const actors = [
      { kind: "striker" as const, buf: buildMockStriker96x128() },
      { kind: "bear" as const, buf: buildMockBear112x128() },
    ];

    for (const { kind, buf } of actors) {
      const palette = collectPalette(buf);
      const seg = segmentActorBuffer(buf, kind);
      const allCycles: ReadonlyArray<readonly ArticulatedPoseSpec[]> =
        Object.values(STRIKER_POSE_CYCLES);

      for (const cycle of allCycles) {
        for (const pose of cycle) {
          const composed = composeArticulatedPose(seg, pose);
          const opaque = assertStrictBinaryAlphaAndPalette(composed, palette);
          expect(opaque).toBeGreaterThan(500);
        }
      }
    }
  }, 60_000); // CPU-bound; shares cores with the 75-frame Option A sheet checks in a full run.

  it("preserves strict binary alpha {0, 255} and exact source palette across EVERY Goalkeeper pose", () => {
    const keeperBuf = buildMockKeeper96x96();
    const palette = collectPalette(keeperBuf);
    const seg = segmentActorBuffer(keeperBuf, "keeper");

    for (const cycle of Object.values(KEEPER_POSE_CYCLES)) {
      for (const pose of cycle) {
        const composed = composeArticulatedPose(seg, pose, {
          outWidth: 128,
          outHeight: 116,
          canvasOffsetX: 16,
          canvasOffsetY: 16,
        });
        const opaque = assertStrictBinaryAlphaAndPalette(composed, palette);
        expect(opaque).toBeGreaterThan(400);
      }
    }
  });

  it("produces genuinely distinct athletic silhouettes across Striker, Bear, and Keeper pose cycles", () => {
    const strikerSeg = segmentActorBuffer(buildMockStriker96x128(), "striker");
    const bearSeg = segmentActorBuffer(buildMockBear112x128(), "bear");
    const keeperSeg = segmentActorBuffer(buildMockKeeper96x96(), "keeper");

    for (const seg of [strikerSeg, bearSeg]) {
      const pad = seg.kind === "bear" ? PADDED_BEAR_CANVAS : PADDED_STRIKER_CANVAS;
      const cycles = getStrikerPoseCyclesForRig(seg.kind === "bear" ? "bear" : "striker");
      const opts = {
        outWidth: pad.width,
        outHeight: pad.height,
        canvasOffsetX: pad.offsetX,
        canvasOffsetY: pad.offsetY,
      };
      const idle0Res = composeArticulatedPoseWithMeta(seg, cycles.idle[0]!, opts);
      const idle2Res = composeArticulatedPoseWithMeta(seg, cycles.idle[2]!, opts);
      const run0Res = composeArticulatedPoseWithMeta(seg, cycles.run[0]!, opts);
      const run2Res = composeArticulatedPoseWithMeta(seg, cycles.run[2]!, opts);
      const windupB = composeArticulatedPose(seg, cycles.windup[1]!, opts);
      const strike0 = composeArticulatedPose(seg, cycles.strike[0]!, opts);
      const celebrate1 = composeArticulatedPose(seg, cycles.celebrate[1]!, opts);
      const dejected2 = composeArticulatedPose(seg, cycles.dejected[2]!, opts);
      const header1 = composeArticulatedPose(seg, cycles.headerDive[1]!, opts);
      const scissorA3Res = composeArticulatedPoseWithMeta(seg, cycles.acrobatic[3]!, opts);

      // §7.3 Semantic replacement: idle breathes subtly (> 40 px) while planted boots stay locked on anchorY - 1
      expect(countPixelDiff(idle0Res.buffer, idle2Res.buffer)).toBeGreaterThan(40);
      expect(idle0Res.meta.bbox.maxY).toBe(pad.anchorY - 1);
      expect(idle2Res.meta.bbox.maxY).toBe(pad.anchorY - 1);

      // §7.3 Semantic replacement: run0 & run2 are mirror-symmetric in leg pitch with heel flick above knee
      expect(cycles.run[0]!.rightShinPitchDeg).toBe(cycles.run[2]!.leftShinPitchDeg);
      expect(cycles.run[0]!.leftThighPitchDeg).toBe(cycles.run[2]!.rightThighPitchDeg);
      expect(run0Res.meta.kickBoot!.dy).toBeLessThan(run0Res.meta.leftBoot!.dy - 15);
      expect(run2Res.meta.leftBoot!.dy).toBeLessThan(run2Res.meta.kickBoot!.dy - 15);
      expect(countPixelDiff(run0Res.buffer, run2Res.buffer)).toBeGreaterThan(300);

      expect(countPixelDiff(windupB, strike0)).toBeGreaterThan(500);
      expect(countPixelDiff(celebrate1, idle0Res.buffer)).toBeGreaterThan(700);
      expect(countPixelDiff(dejected2, idle0Res.buffer)).toBeGreaterThan(500);
      expect(countPixelDiff(header1, idle0Res.buffer)).toBeGreaterThan(1000);
      // §7.3 Semantic replacement: acrobatic A3 contact frame (re-indexed to 7-frame overhead scissor)
      expect(countPixelDiff(scissorA3Res.buffer, idle0Res.buffer)).toBeGreaterThan(1000);
      expect(Math.abs(cycles.acrobatic[3]!.bodyAngleDeg ?? 0)).toBeLessThanOrEqual(84);
    }

    const ready0 = composeArticulatedPose(
      keeperSeg,
      KEEPER_POSE_CYCLES.ready[0]!
    );
    const ready2 = composeArticulatedPose(
      keeperSeg,
      KEEPER_POSE_CYCLES.ready[2]!
    );
    const rush0 = composeArticulatedPose(keeperSeg, KEEPER_POSE_CYCLES.rush[0]!);
    const rush2 = composeArticulatedPose(keeperSeg, KEEPER_POSE_CYCLES.rush[2]!);
    const diveHighL0 = composeArticulatedPose(
      keeperSeg,
      KEEPER_POSE_CYCLES.diveHighLeft[0]!
    );
    const diveHighL1 = composeArticulatedPose(
      keeperSeg,
      KEEPER_POSE_CYCLES.diveHighLeft[1]!
    );
    const diveLowR1 = composeArticulatedPose(
      keeperSeg,
      KEEPER_POSE_CYCLES.diveLowRight[1]!
    );

    expect(countPixelDiff(ready0, ready2)).toBeGreaterThan(200);
    expect(countPixelDiff(rush0, rush2)).toBeGreaterThan(400);
    expect(countPixelDiff(diveHighL0, diveHighL1)).toBeGreaterThan(500);
    expect(countPixelDiff(diveHighL1, ready0)).toBeGreaterThan(800);
    expect(countPixelDiff(diveLowR1, ready0)).toBeGreaterThan(800);
  });

  it("stamps bold 7x9 back number UNFLIPPED onto both normal and mirrored rabona poses", () => {
    const seg = segmentActorBuffer(buildMockStriker96x128(), "striker");
    const stampTen = (out: RgbaPixelBuffer, cx: number, cy: number) => {
      stampPixelDigits7x9Outlined(out, cx, cy - 4, "10", "#F9F9F6", "#151929");
    };

    const mirrored = composeArticulatedPose(
      seg,
      { ...STRIKER_POSE_CYCLES.rabona[1]!, flipX: true },
      { stampBackNumber: stampTen }
    );

    // Count crisp white ink pixels (#F9F9F6) in left half vs right half of the number box
    // Digit "1" (left) has fewer white pixels than digit "0" (right)!
    let minInkX = mirrored.width;
    let maxInkX = -1;
    for (let y = 0; y < mirrored.height; y += 1) {
      for (let x = 0; x < mirrored.width; x += 1) {
        const idx = (y * mirrored.width + x) * 4;
        if (
          mirrored.data[idx] === 249 &&
          mirrored.data[idx + 1] === 249 &&
          mirrored.data[idx + 2] === 246 &&
          mirrored.data[idx + 3] === 255
        ) {
          if (x < minInkX) minInkX = x;
          if (x > maxInkX) maxInkX = x;
        }
      }
    }
    const midX = (minInkX + maxInkX) / 2;
    let leftInk = 0;
    let rightInk = 0;
    for (let y = 0; y < mirrored.height; y += 1) {
      for (let x = minInkX; x <= maxInkX; x += 1) {
        const idx = (y * mirrored.width + x) * 4;
        if (
          mirrored.data[idx] === 249 &&
          mirrored.data[idx + 1] === 249 &&
          mirrored.data[idx + 2] === 246
        ) {
          if (x < midX) leftInk += 1;
          else rightInk += 1;
        }
      }
    }
    // "1" on the left has ~24 ink px, "0" on the right has ~38 ink px -> proves NOT mirrored!
    expect(leftInk).toBeGreaterThan(15);
    expect(rightInk).toBeGreaterThan(leftInk + 6);
  });

  // T2: Grounding, zero edge-clipped frames, and lateral angle limits on REAL shipped PNGs
  it("T2: auto-grounds every real Striker, Bear, and Keeper pose on anchorY-1 with 0 clipped frames and valid angle limits", () => {
    const actors = [
      {
        kind: "striker" as const,
        png: decodeShippedRgbaPng("public/art/sprites/striker-backview.png"),
        pad: PADDED_STRIKER_CANVAS,
      },
      {
        kind: "bear" as const,
        png: decodeShippedRgbaPng("public/art/sprites/bear-backview.png"),
        pad: PADDED_BEAR_CANVAS,
      },
    ];

    for (const { kind, png, pad } of actors) {
      const seg = segmentActorBuffer(png, kind);
      const cycles = getStrikerPoseCyclesForRig(kind);

      for (const [cycleName, frames] of Object.entries(cycles)) {
        frames.forEach((pose, idx) => {
          expect(validatePoseAngleLimits(pose, kind), `${kind}.${cycleName}[${idx}]`).toEqual([]);

          const { meta } = composeArticulatedPoseWithMeta(seg, pose, {
            outWidth: pad.width,
            outHeight: pad.height,
            canvasOffsetX: pad.offsetX,
            canvasOffsetY: pad.offsetY,
            strictGrounding: true,
          });

          // Zero opaque pixels touching padded canvas edges (F2b)
          expect(meta.bbox.minX, `${kind}.${cycleName}[${idx}] minX`).toBeGreaterThan(0);
          expect(meta.bbox.minY, `${kind}.${cycleName}[${idx}] minY`).toBeGreaterThan(0);
          expect(meta.bbox.maxX, `${kind}.${cycleName}[${idx}] maxX`).toBeLessThan(pad.width - 1);
          expect(meta.bbox.maxY, `${kind}.${cycleName}[${idx}] maxY`).toBeLessThan(pad.height - 1);

          // Exact grounding target: anchorY - 1 (equivalent to source row 123) minus airOffsetPx
          const expectedBottom = pad.anchorY - 1 - meta.airOffsetPx;
          if (meta.support === "both" || meta.support === "left" || meta.support === "right") {
            expect(meta.bbox.maxY, `${kind}.${cycleName}[${idx}] grounded maxY`).toBe(pad.anchorY - 1);
          } else if (meta.support === "body") {
            expect(meta.bbox.maxY, `${kind}.${cycleName}[${idx}] body maxY`).toBe(pad.anchorY - 1);
          } else if (meta.support === "air") {
            // Lowest boot row sits at expectedBottom (arms/hands reaching lower in dives may extend below boots)
            if (cycleName !== "acrobatic" && cycleName !== "headerDive") {
              expect(meta.bbox.maxY, `${kind}.${cycleName}[${idx}] air maxY`).toBe(expectedBottom);
            }
          }
        });
      }
    }

    // Keeper real PNG: zero clipped frames across all dives, falls, landings, beaten & recover
    const keeperSeg = segmentActorBuffer(
      decodeShippedRgbaPng("public/art/sprites/keeper-frontview.png"),
      "keeper"
    );
    for (const [cycleName, frames] of Object.entries(KEEPER_POSE_CYCLES)) {
      frames.forEach((pose, idx) => {
        const { meta } = composeArticulatedPoseWithMeta(keeperSeg, pose, {
          outWidth: PADDED_KEEPER_CANVAS.width,
          outHeight: PADDED_KEEPER_CANVAS.height,
          canvasOffsetX: PADDED_KEEPER_CANVAS.offsetX,
          canvasOffsetY: PADDED_KEEPER_CANVAS.offsetY,
        });
        expect(meta.bbox.minX, `keeper.${cycleName}[${idx}] minX`).toBeGreaterThan(0);
        expect(meta.bbox.minY, `keeper.${cycleName}[${idx}] minY`).toBeGreaterThan(0);
        expect(meta.bbox.maxX, `keeper.${cycleName}[${idx}] maxX`).toBeLessThan(
          PADDED_KEEPER_CANVAS.width - 1
        );
        expect(meta.bbox.maxY, `keeper.${cycleName}[${idx}] maxY`).toBeLessThan(
          PADDED_KEEPER_CANVAS.height - 1
        );
        if (meta.support === "body" || meta.support === "both") {
          expect(meta.bbox.maxY, `keeper.${cycleName}[${idx}] grounded`).toBe(
            PADDED_KEEPER_CANVAS.anchorY - 1
          );
        }
      });
    }
  });

  // T3: Hip seam / shorts integrity on REAL shipped Striker & Bear PNGs
  it("T3: isolates shorts entirely onto the torso pelvis so zero leg segments write shorts pixels or tear the hem", () => {
    const actors = [
      {
        kind: "striker" as const,
        png: decodeShippedRgbaPng("public/art/sprites/striker-backview.png"),
        pad: PADDED_STRIKER_CANVAS,
      },
      {
        kind: "bear" as const,
        png: decodeShippedRgbaPng("public/art/sprites/bear-backview.png"),
        pad: PADDED_BEAR_CANVAS,
      },
    ];

    for (const { kind, png, pad } of actors) {
      const seg = segmentActorBuffer(png, kind);
      const maxHemY = Math.max(seg.hemYLeft, seg.hemYRight);
      expect(seg.shortsPalette.size).toBeGreaterThan(0);
      expect(seg.parts.torso.maxY).toBeGreaterThanOrEqual(maxHemY - 1);

      // 1. Neither leg segment may contain ANY shorts-palette pixel in the hip/thigh transition band
      for (const legPart of [seg.parts.leftLeg, seg.parts.rightLeg]) {
        for (let y = seg.crotchY; y <= maxHemY + 1; y += 1) {
          for (let x = legPart.minX; x <= legPart.maxX; x += 1) {
            const idx = (y * legPart.width + x) * 4;
            if ((legPart.data[idx + 3] ?? 0) < 128) continue;
            const key = `${legPart.data[idx]},${legPart.data[idx + 1]},${legPart.data[idx + 2]}`;
            expect(
              seg.shortsPalette.has(key),
              `${kind} ${legPart.name} leaked shorts color ${key} at (${x},${y})`
            ).toBe(false);
          }
        }
      }

      // 2. For upright poses without backward heel flicks overlapping shorts, torso shorts rows match idle pixel-for-pixel
      const cycles = getStrikerPoseCyclesForRig(kind);
      const opts = {
        outWidth: pad.width,
        outHeight: pad.height,
        canvasOffsetX: pad.offsetX,
        canvasOffsetY: pad.offsetY,
      };
      const idleRes = composeArticulatedPoseWithMeta(seg, cycles.idle[0]!, opts);

      for (const pose of [...cycles.idle, ...cycles.dejected, ...cycles.celebrate]) {
        const res = composeArticulatedPoseWithMeta(seg, pose, opts);
        const dyShift =
          (pose.bodyOffsetY ?? 0) +
          (pose.torsoOffsetY ?? 0) +
          res.meta.groundDy -
          idleRes.meta.groundDy;
        // Compare every torso shorts pixel in [crotchY .. maxHemY - 1]
        for (let sy = seg.crotchY; sy < maxHemY; sy += 1) {
          for (let sx = seg.parts.torso.minX; sx <= seg.parts.torso.maxX; sx += 1) {
            const ti = (sy * seg.width + sx) * 4;
            if ((seg.parts.torso.data[ti + 3] ?? 0) < 128) continue;
            const idleY = sy + pad.offsetY + idleRes.meta.groundDy;
            const poseY = idleY + dyShift;
            const px = sx + pad.offsetX;
            const ii = (idleY * pad.width + px) * 4;
            const pi = (poseY * pad.width + px) * 4;
            expect(res.buffer.data[pi]).toBe(idleRes.buffer.data[ii]);
            expect(res.buffer.data[pi + 1]).toBe(idleRes.buffer.data[ii + 1]);
            expect(res.buffer.data[pi + 2]).toBe(idleRes.buffer.data[ii + 2]);
          }
        }
      }
    }
  });

  // T6 (Rig invariants): Smooth reaction transitions <= 60°/limb & dejected hands on head
  it("T6 (rig): keeps every reaction pose-to-pose limb delta <= 60 deg and lands dejected hands on head", () => {
    const limbKeys: Array<keyof ArticulatedPoseSpec> = [
      "leftArmDeg",
      "rightArmDeg",
      "leftForearmDeg",
      "rightForearmDeg",
      "leftLegDeg",
      "rightLegDeg",
      "leftKneeDeg",
      "rightKneeDeg",
    ];

    for (const cfg of [
      {
        kind: "striker" as const,
        png: decodeShippedRgbaPng("public/art/sprites/striker-backview.png"),
        pad: PADDED_STRIKER_CANVAS,
      },
      {
        kind: "bear" as const,
        png: decodeShippedRgbaPng("public/art/sprites/bear-backview.png"),
        pad: PADDED_BEAR_CANVAS,
      },
    ]) {
      const cycles = getStrikerPoseCyclesForRig(cfg.kind);
      const pairs: Array<readonly [string, ArticulatedPoseSpec, ArticulatedPoseSpec]> = [
        ["settle -> celebrateRise[0]", cycles.strike[2]!, cycles.celebrateRise[0]!],
        ["celebrateRise[0] -> celebrateRise[1]", cycles.celebrateRise[0]!, cycles.celebrateRise[1]!],
        ["celebrateRise[1] -> celebrateRun[0]", cycles.celebrateRise[1]!, cycles.celebrateRun[0]!],
        ["celebrateRun[0] -> celebrate[0]", cycles.celebrateRun[0]!, cycles.celebrate[0]!],
        ["settle -> dejected[0]", cycles.strike[2]!, cycles.dejected[0]!],
        ["dejected[0] -> dejected[1]", cycles.dejected[0]!, cycles.dejected[1]!],
        ["dejected[1] -> dejected[2]", cycles.dejected[1]!, cycles.dejected[2]!],
      ];

      for (const [label, a, b] of pairs) {
        for (const key of limbKeys) {
          const av = (a[key] as number | undefined) ?? 0;
          const bv = (b[key] as number | undefined) ?? 0;
          expect(Math.abs(bv - av), `${cfg.kind} ${label} ${key}`).toBeLessThanOrEqual(60);
        }
      }

      // Dejected d2: both forearm tips inside head bbox within 3px of head-top row (§2.4.6)
      const seg = segmentActorBuffer(cfg.png, cfg.kind);
      const { meta } = composeArticulatedPoseWithMeta(seg, cycles.dejected[2]!, {
        outWidth: cfg.pad.width,
        outHeight: cfg.pad.height,
        canvasOffsetX: cfg.pad.offsetX,
        canvasOffsetY: cfg.pad.offsetY,
      });
      expect(meta.headBBox).not.toBeNull();
      expect(meta.leftForearmTip).not.toBeNull();
      expect(meta.rightForearmTip).not.toBeNull();
      const hb = meta.headBBox!;
      for (const tip of [meta.leftForearmTip!, meta.rightForearmTip!]) {
        expect(tip.x).toBeGreaterThanOrEqual(hb.minX);
        expect(tip.x).toBeLessThanOrEqual(hb.maxX);
        expect(Math.abs(tip.y - hb.minY)).toBeLessThanOrEqual(3);
      }
    }
  });

  // T7 (Rig invariants): Side-on overhead scissor kick (|bodyAngle| <= 84°, never inverted)
  it("T7 (rig): enforces side-on overhead scissor-kick invariants (<=84 deg roll, head above pelvis, A3 boot topmost)", () => {
    for (const cfg of [
      {
        kind: "striker" as const,
        png: decodeShippedRgbaPng("public/art/sprites/striker-backview.png"),
        pad: PADDED_STRIKER_CANVAS,
      },
      {
        kind: "bear" as const,
        png: decodeShippedRgbaPng("public/art/sprites/bear-backview.png"),
        pad: PADDED_BEAR_CANVAS,
      },
    ]) {
      const seg = segmentActorBuffer(cfg.png, cfg.kind);
      const acro = getStrikerPoseCyclesForRig(cfg.kind).acrobatic;
      expect(acro).toHaveLength(7);

      acro.forEach((pose, idx) => {
        expect(Math.abs(pose.bodyAngleDeg ?? 0)).toBeLessThanOrEqual(84);
        const { meta } = composeArticulatedPoseWithMeta(seg, pose, {
          outWidth: cfg.pad.width,
          outHeight: cfg.pad.height,
          canvasOffsetX: cfg.pad.offsetX,
          canvasOffsetY: cfg.pad.offsetY,
          strictGrounding: true,
        });
        expect(meta.headBBox).not.toBeNull();
        const headCenterY = Math.round((meta.headBBox!.minY + meta.headBBox!.maxY) / 2);
        expect(headCenterY - meta.pelvisCenterY, `${cfg.kind} A${idx} head vs pelvis`).toBeLessThanOrEqual(6);
        expect(meta.bbox.minX).toBeGreaterThan(0);
        expect(meta.bbox.minY).toBeGreaterThan(0);
        expect(meta.bbox.maxX).toBeLessThan(cfg.pad.width - 1);
        expect(meta.bbox.maxY).toBeLessThan(cfg.pad.height - 1);

        if (idx === 3) {
          // In A3 contact, kicking boot is the topmost opaque cluster (well above head!)
          expect(meta.kickBoot).not.toBeNull();
          const bootY = cfg.pad.anchorY + meta.kickBoot!.dy;
          expect(bootY).toBeLessThan(meta.headBBox!.minY);
          expect(bootY - meta.bbox.minY).toBeLessThanOrEqual(10);
        }
      });
    }
  });
});

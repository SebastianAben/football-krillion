// @vitest-environment node

import { isBearRig } from "@/engine/stage/skinAppearance";
import { describe, expect, it } from "vitest";
import { SYNTHETIC_FIXTURE_SKINS } from "@/repositories/local/syntheticFixtures";
import { createBackViewCamera } from "@/engine/stage/backViewCamera";
import { computeStageFit } from "@/engine/stage/fitStage";
import {
  GOAL_GEOMETRY,
  NET_SPRING_PRESETS,
  applyBackViewNetImpact,
  applyNetImpact,
  createBackViewNetLatticeState,
  createNetLatticeState,
  goalLineWorldX,
  isBallInsideGoal,
  resetBackViewNetLattice,
  resetNetLattice,
  resolvePresentTargetConfig,
  stepBackViewNetLattice,
  stepNetLattice,
} from "@/engine/stage/netLattice";
import {
  GOAL_HALF_WIDTH_M,
  HORIZON_Y,
  VIEWPORT_WIDTH,
  projectPitch,
} from "@/engine/stage/pitchProjection";
import {
  BACKVIEW_GOAL_CANVAS_HEIGHT,
  BACKVIEW_GOAL_CANVAS_Y,
  BACKVIEW_PITCH_HEIGHT,
  PixelBuffer,
  recolorStrikerFromPng,
  renderBackViewGoalBuffers,
  renderBackViewPitchBuffer,
} from "@/engine/stage/pixelArtFactory";

describe("netLattice damped-spring simulation (§5.6)", () => {
  it.each([
    "soft",
    "firm",
    "rip",
    "blast",
    "legend",
    "brush",
  ] as const)(
    "deforms on %s impact and cleanly settles back to exact rest positions",
    (preset) => {
      const lattice = createNetLatticeState();
      expect(lattice.active).toBe(false);

      applyNetImpact(lattice, preset, 1848, 240, false);
      expect(lattice.active).toBe(true);
      expect(lattice.dirty).toBe(true);

      // Verify at least one unpinned node displaced in +x into the net
      const maxInitialDx = Math.max(
        ...lattice.backWall.nodes.map((n) => n.x - n.x0),
        ...lattice.roof.nodes.map((n) => n.x - n.x0),
        ...lattice.nearSide.nodes.map((n) => n.x - n.x0)
      );
      expect(maxInitialDx).toBeGreaterThan(0);

      // Verify pinned boundary posts remain fixed
      for (const node of lattice.backWall.nodes) {
        if (node.pinned) {
          expect(node.x).toBe(node.x0);
          expect(node.y).toBe(node.y0);
        }
      }

      // Step at 60 Hz until settled (must settle well within 1.8s even for legend)
      let ticks = 0;
      while (lattice.active && ticks < 180) {
        stepNetLattice(lattice, 1 / 60);
        ticks += 1;
      }

      expect(lattice.active).toBe(false);
      expect(ticks).toBeGreaterThan(5);
      expect(ticks).toBeLessThan(180);

      // All nodes must be snapped back to exact rest coordinates with zero velocity
      for (const grid of [lattice.backWall, lattice.roof, lattice.nearSide]) {
        for (const node of grid.nodes) {
          expect(node.x).toBe(node.x0);
          expect(node.y).toBe(node.y0);
          expect(node.vx).toBe(0);
          expect(node.vy).toBe(0);
        }
      }
    }
  );

  it("halves net amplitude under reduced motion and respects resetNetLattice", () => {
    const standard = createNetLatticeState();
    const reduced = createNetLatticeState();

    applyNetImpact(standard, "legend", 1850, 235, false);
    applyNetImpact(reduced, "legend", 1850, 235, true);

    const stdMax = Math.max(...standard.backWall.nodes.map((n) => n.x - n.x0));
    const redMax = Math.max(...reduced.backWall.nodes.map((n) => n.x - n.x0));
    expect(redMax).toBeCloseTo(stdMax * 0.5, 4);
    expect(NET_SPRING_PRESETS.legend.amplitudePx).toBe(12);

    resetNetLattice(standard);
    expect(standard.active).toBe(false);
    expect(standard.backWall.nodes.every((n) => n.x === n.x0 && n.vx === 0)).toBe(
      true
    );
  });
});

describe("goal-mouth oblique geometry & keeper clearance (§1.2–1.4)", () => {
  it("matches locked post coordinates and keeps goalkeeper cleanly on field side", () => {
    expect(goalLineWorldX(GOAL_GEOMETRY.frontPostBaseY)).toBeCloseTo(1812, 4);
    expect(goalLineWorldX(GOAL_GEOMETRY.backPostBaseY)).toBeCloseTo(1844, 4);

    // Goalkeeper at (1780, 300) is 32px in front of front post — strictly outside goal
    expect(isBallInsideGoal(1780, 300)).toBe(false);
    // Scored ball at back net (1848, 280) is strictly inside goal
    expect(isBallInsideGoal(1848, 280)).toBe(true);
  });
});

describe("resolvePresentTargetConfig (hybrid integer / sharp-bilinear §4.2)", () => {
  it("dispatches direct 640x360 backbuffer in integer mode and 640*k x 360*k RenderTexture in sharp mode", () => {
    const fullWindow = { x: 0, y: 0, width: 640, height: 360 };
    const desktopInteger = computeStageFit(1280, 720, 1);
    expect(resolvePresentTargetConfig(desktopInteger)).toEqual({
      mode: "integer",
      scaleFactor: 1,
      backbufferWidth: 640,
      backbufferHeight: 360,
      usesRenderTexture: false,
      window: fullWindow,
    });

    const macbookSharp = computeStageFit(948, 788, 2);
    expect(resolvePresentTargetConfig(macbookSharp)).toEqual({
      mode: "sharp",
      scaleFactor: 3,
      backbufferWidth: 1920,
      backbufferHeight: 1080,
      usesRenderTexture: true,
      window: fullWindow,
    });

    const iphoneSharp = computeStageFit(390, 287, 3);
    expect(resolvePresentTargetConfig(iphoneSharp)).toEqual({
      mode: "sharp",
      scaleFactor: 2,
      backbufferWidth: 1280,
      backbufferHeight: 720,
      usesRenderTexture: true,
      window: fullWindow,
    });
  });
});

describe("recolorStrikerFromPng dynamic kit palette-swap", () => {
  it("recolors coral-red torso pixels while preserving skin & binary alpha {0, 255}", () => {
    const mockStriker = new PixelBuffer(96, 112);
    // Skin pixel in head region (y = 20)
    mockStriker.setPixel(50, 20, "#F8C7A3", 255);
    // Coral-red jersey pixel in torso (y = 48)
    mockStriker.setPixel(40, 48, "#EB5C5F", 255);
    // Semi-transparent halo test pixel (should quantize to 0)
    mockStriker.setPixel(10, 10, "#FF00FF", 60);

    const blueRig = SYNTHETIC_FIXTURE_SKINS[1]!.rig; // Bear #10 (#1E88E5)
    const recolored = recolorStrikerFromPng(mockStriker, blueRig);

    // Head skin pixel untouched
    expect(recolored.getRgba(50, 20)).toEqual([248, 199, 163, 255]);

    // Coral torso pixel replaced with blue ramp (blue channel > red channel)
    const [r, , b, a] = recolored.getRgba(40, 48);
    expect(a).toBe(255);
    expect(b).toBeGreaterThan(r);

    // Strict binary alpha across entire sprite (0 or 255 only)
    for (let i = 3; i < recolored.data.length; i += 4) {
      const alpha = recolored.data[i];
      expect(alpha === 0 || alpha === 255).toBe(true);
    }
    expect(recolored.getRgba(10, 10)[3]).toBe(0);
  });

  it("recolors bear-backview coral jersey while preserving grizzly fur, stubby tail, and bold 7x9 back number", () => {
    const mockBear = new PixelBuffer(112, 128);
    // Grizzly head fur (#895D3E) at y = 16
    mockBear.setPixel(56, 16, "#895D3E", 255);
    // Grizzly hairy arm fur (#573124) at torso height y = 48
    mockBear.setPixel(28, 48, "#573124", 255);
    // Stubby bear tail (#863E31) at y = 73
    mockBear.setPixel(56, 73, "#863E31", 255);
    // Coral-red jersey pixel (#E74948) on back outside the number box
    mockBear.setPixel(40, 34, "#E74948", 255);
    // Coral sock pixel (#E74948) at y = 104
    mockBear.setPixel(42, 104, "#E74948", 255);
    // Back-number center canvas area (coral jersey at x=48..64, y=40..51)
    mockBear.fillRect(45, 38, 22, 16, "#E74948", 255);

    const bearRig = SYNTHETIC_FIXTURE_SKINS[1]!.rig; // Bear #10 (#1E88E5)
    expect(isBearRig(bearRig)).toBe(true);
    const recolored = recolorStrikerFromPng(mockBear, bearRig);

    // Bear fur, arms, and stubby tail MUST remain untouched
    expect(recolored.getRgba(56, 16)).toEqual([137, 93, 62, 255]);
    expect(recolored.getRgba(28, 48)).toEqual([87, 49, 36, 255]);
    expect(recolored.getRgba(56, 73)).toEqual([134, 62, 49, 255]);

    // Coral jersey & socks MUST be recolored to blue ramp
    const [jr, , jb, ja] = recolored.getRgba(40, 34);
    expect(ja).toBe(255);
    expect(jb).toBeGreaterThan(jr);
    const [sr, , sb, sa] = recolored.getRgba(42, 104);
    expect(sa).toBe(255);
    expect(sb).toBeGreaterThan(sr);

    // Bold 7x9 back number "10" stamped in crisp white ink (#F9F9F6) with dark outline (#151929)
    let whiteInkCount = 0;
    let darkOutlineCount = 0;
    for (let y = 40; y <= 51; y += 1) {
      for (let x = 47; x <= 65; x += 1) {
        const [r, g, b] = recolored.getRgba(x, y);
        if (r === 249 && g === 249 && b === 246) whiteInkCount += 1;
        if (r === 21 && g === 25 && b === 41) darkOutlineCount += 1;
      }
    }
    expect(whiteInkCount).toBeGreaterThan(40);
    expect(darkOutlineCount).toBeGreaterThan(30);
  });

  it("supports vertical stripes on striker-backview without altering human skin or dark hair", () => {
    const mockHuman = new PixelBuffer(96, 128);
    mockHuman.setPixel(48, 16, "#232740", 255); // hair
    mockHuman.setPixel(26, 48, "#E4AC91", 255); // skin arm
    mockHuman.fillRect(32, 30, 32, 40, "#EC555C", 255); // blank coral torso

    const stripedRig = SYNTHETIC_FIXTURE_SKINS[0]!.rig; // Sky-blue / white stripes #10
    expect(isBearRig(stripedRig)).toBe(false);
    const recolored = recolorStrikerFromPng(mockHuman, stripedRig);

    expect(recolored.getRgba(48, 16)).toEqual([35, 39, 64, 255]);
    expect(recolored.getRgba(26, 48)).toEqual([228, 172, 145, 255]);

    // Adjacent 4px vertical stripe columns at y=34 must have distinct primary/secondary colors
    const stripeA = recolored.getRgba(48, 34);
    const stripeB = recolored.getRgba(52, 34);
    expect(stripeA).not.toEqual(stripeB);
  });
});

describe("Back-View 3D net lattice, pitch projection & flush goalpost alignment", () => {
  it("deforms 3D back-view net on impact and settles cleanly to rest", () => {
    const cam = createBackViewCamera(false, 18);
    const lattice = createBackViewNetLatticeState();
    applyBackViewNetImpact(
      lattice,
      "blast",
      { xM: 2.0, yM: 1.5, zM: -2.2 },
      cam,
      false
    );
    expect(lattice.active).toBe(true);
    const peakDisp = Math.max(
      ...lattice.backWall.nodes.map((n) => Math.hypot(n.dxPx, n.dyPx))
    );
    expect(peakDisp).toBeGreaterThan(0.5);

    let ticks = 0;
    while (lattice.active && ticks < 200) {
      stepBackViewNetLattice(lattice, 1 / 60);
      ticks += 1;
    }
    expect(lattice.active).toBe(false);
    expect(ticks).toBeLessThan(200);
    resetBackViewNetLattice(lattice);
    expect(lattice.backWall.nodes.every((n) => n.dxPx === 0 && n.dyPx === 0)).toBe(
      true
    );
  });

  it("renders front goalposts 100% flush on the projected horizontal goal line at every tier depth", () => {
    const pitchBuf = new PixelBuffer(VIEWPORT_WIDTH, BACKVIEW_PITCH_HEIGHT);
    const backGoalBuf = new PixelBuffer(VIEWPORT_WIDTH, BACKVIEW_GOAL_CANVAS_HEIGHT);
    const frontGoalBuf = new PixelBuffer(VIEWPORT_WIDTH, BACKVIEW_GOAL_CANVAS_HEIGHT);
    const lattice = createBackViewNetLatticeState();

    for (const camZ of [12.0, 19.9, 25.2, 28.9, 38.0, 59.2]) {
      const cam = createBackViewCamera(false, camZ);
      const leftPost = projectPitch({ xM: -GOAL_HALF_WIDTH_M, yM: 0, zM: 0 }, cam);
      const rightPost = projectPitch({ xM: GOAL_HALF_WIDTH_M, yM: 0, zM: 0 }, cam);
      const goalLine = projectPitch({ xM: 0, yM: 0, zM: 0 }, cam);

      expect(leftPost.screenY).toBe(goalLine.screenY);
      expect(rightPost.screenY).toBe(goalLine.screenY);

      renderBackViewPitchBuffer(pitchBuf, "matchday", cam);
      renderBackViewGoalBuffers(backGoalBuf, frontGoalBuf, lattice, "matchday", cam);

      // Verify goal-line chalk pixel exists on the exact projected goal-line row in pitchBuf
      const pitchGoalLocalY = goalLine.screenY - HORIZON_Y;
      const [cr, cg, cb] = pitchBuf.getRgba(320, pitchGoalLocalY);
      expect(cr).toBeGreaterThan(180);
      expect(cg).toBeGreaterThan(180);
      expect(cb).toBeGreaterThan(170);

      // Verify both front posts' bottom solid pixel sits directly on `goalLine.screenY`
      const postGoalLocalY = goalLine.screenY - BACKVIEW_GOAL_CANVAS_Y;
      expect(frontGoalBuf.getRgba(leftPost.screenX, postGoalLocalY)[3]).toBe(255);
      expect(frontGoalBuf.getRgba(rightPost.screenX, postGoalLocalY)[3]).toBe(255);
    }
  });

  it("renders Christmas snow pitch in cool slate-blue tones (never flat pure white) and candy-cane posts", () => {
    const cam = createBackViewCamera(false, 12.0);
    const pitchBuf = new PixelBuffer(VIEWPORT_WIDTH, BACKVIEW_PITCH_HEIGHT);
    const backGoalBuf = new PixelBuffer(VIEWPORT_WIDTH, BACKVIEW_GOAL_CANVAS_HEIGHT);
    const frontGoalBuf = new PixelBuffer(VIEWPORT_WIDTH, BACKVIEW_GOAL_CANVAS_HEIGHT);
    const lattice = createBackViewNetLatticeState();

    renderBackViewPitchBuffer(pitchBuf, "christmas", cam);
    renderBackViewGoalBuffers(backGoalBuf, frontGoalBuf, lattice, "christmas", cam);

    // Sample off-line snow pitch pixels — must stay slate-blue, never pure white #F2F7F7
    const [pr, pg, pb] = pitchBuf.getRgba(100, 140);
    expect(pb).toBeGreaterThanOrEqual(pr);
    expect(pr).toBeLessThan(220);
    expect(pg).toBeLessThan(230);

    // Sample left post lit face vertically — must contain both crimson and white candy-cane bands
    const leftPost = projectPitch({ xM: -GOAL_HALF_WIDTH_M, yM: 0, zM: 0 }, cam);
    const leftTop = projectPitch({ xM: -GOAL_HALF_WIDTH_M, yM: 2.44, zM: 0 }, cam);
    const leftFaceX = leftPost.screenX - 1;
    let sawCrimson = false;
    let sawWhite = false;
    for (
      let sy = leftTop.screenY - BACKVIEW_GOAL_CANVAS_Y;
      sy <= leftPost.screenY - BACKVIEW_GOAL_CANVAS_Y;
      sy += 1
    ) {
      const [r, g, b, a] = frontGoalBuf.getRgba(leftFaceX, sy);
      if (a === 255) {
        if (r > g + 30) sawCrimson = true;
        if (r > 180 && g > 180 && b > 180) sawWhite = true;
      }
    }
    expect(sawCrimson).toBe(true);
    expect(sawWhite).toBe(true);
  });
});

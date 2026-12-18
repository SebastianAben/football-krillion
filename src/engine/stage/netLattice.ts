import type { NetPreset } from "./animationTimeline";
import { STAGE_WORLD_ANCHORS } from "./cameraController";
import type { StageViewportWindow } from "@/contracts/stage";
import type { StageCoverFitResult, StageFitResult } from "./fitStage";
import {
  GOAL_DEPTH_M,
  GOAL_HALF_WIDTH_M,
  GOAL_HEIGHT_M,
  projectPitch,
  type BackViewCamera,
  type PitchPoint,
} from "./pitchProjection";

export interface NetSpringPresetConfig {
  readonly amplitudePx: number;
  readonly radiusPx: number;
  readonly frequencyHz: number;
  readonly dampingRatio: number;
}

/** Exact damped-spring presets from docs/pb04-64bit-stage-animations-spec.md §5.6. */
export const NET_SPRING_PRESETS: Readonly<
  Record<Exclude<NetPreset, "none">, NetSpringPresetConfig>
> = {
  soft: { amplitudePx: 2, radiusPx: 8, frequencyHz: 6, dampingRatio: 0.35 },
  firm: { amplitudePx: 4, radiusPx: 10, frequencyHz: 6, dampingRatio: 0.3 },
  rip: { amplitudePx: 6, radiusPx: 12, frequencyHz: 5, dampingRatio: 0.28 },
  blast: { amplitudePx: 9, radiusPx: 16, frequencyHz: 4.5, dampingRatio: 0.25 },
  legend: { amplitudePx: 12, radiusPx: 20, frequencyHz: 4, dampingRatio: 0.22 },
  brush: { amplitudePx: 2, radiusPx: 6, frequencyHz: 7, dampingRatio: 0.4 },
} as const;

export const GOAL_GEOMETRY = {
  frontPostX: STAGE_WORLD_ANCHORS.goal.frontPost.worldX, // 1812 (screen 532 @ 1280)
  frontPostBaseY: STAGE_WORLD_ANCHORS.goal.frontPost.worldY, // 304
  frontCrossbarY: STAGE_WORLD_ANCHORS.goal.crossbarY, // 196 (height = 108px)
  backPostX: STAGE_WORLD_ANCHORS.goal.backPost.worldX, // 1844 (screen 564 @ 1280)
  backPostBaseY: STAGE_WORLD_ANCHORS.goal.backPost.worldY, // 282
  backCrossbarY: STAGE_WORLD_ANCHORS.goal.crossbarY - 22, // 174
  netDepthX: 40,
  roofDropY: 22,
  /** Local bounding box for the net canvas in world coordinates. */
  canvasOriginX: 1808,
  canvasOriginY: 168,
  canvasWidth: 112,
  canvasHeight: 144,
} as const;

export interface NetNode {
  readonly x0: number;
  readonly y0: number;
  readonly pinned: boolean;
  readonly isRoof: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface NetMeshGrid {
  readonly cols: number;
  readonly rows: number;
  readonly nodes: NetNode[];
}

export interface NetLatticeState {
  readonly backWall: NetMeshGrid;
  readonly roof: NetMeshGrid;
  readonly nearSide: NetMeshGrid;
  active: boolean;
  dirty: boolean;
  frequencyHz: number;
  dampingRatio: number;
}

const NODE_SETTLE_VEL_PER_TICK = 0.05;
const NODE_SETTLE_DISP_PX = 0.15;
const FIXED_TICK_SEC = 1 / 60;

/**
 * Exact oblique goal line x in world coordinates as a function of ground y
 * (spec §1.3: goalLineScreenX(y) = 532 + (304 - y) * 32 / 22 at cameraX = 1280).
 */
export function goalLineWorldX(worldY: number): number {
  return (
    GOAL_GEOMETRY.frontPostX +
    ((GOAL_GEOMETRY.frontPostBaseY - worldY) * 32) / 22
  );
}

/**
 * Determines whether a ball at (worldX, groundY) has crossed the oblique goal line
 * so P5 sorts it behind `goal_front` and inside the net (spec §1.4).
 */
export function isBallInsideGoal(worldX: number, groundY: number): boolean {
  return worldX > goalLineWorldX(groundY);
}

function buildQuadGrid(
  cols: number,
  rows: number,
  topLeft: readonly [number, number],
  topRight: readonly [number, number],
  bottomLeft: readonly [number, number],
  bottomRight: readonly [number, number],
  isPinned: (c: number, r: number) => boolean,
  isRoof: boolean
): NetMeshGrid {
  const nodes: NetNode[] = [];
  for (let r = 0; r < rows; r += 1) {
    const v = rows > 1 ? r / (rows - 1) : 0;
    const leftX = topLeft[0] + (bottomLeft[0] - topLeft[0]) * v;
    const leftY = topLeft[1] + (bottomLeft[1] - topLeft[1]) * v;
    const rightX = topRight[0] + (bottomRight[0] - topRight[0]) * v;
    const rightY = topRight[1] + (bottomRight[1] - topRight[1]) * v;
    for (let c = 0; c < cols; c += 1) {
      const u = cols > 1 ? c / (cols - 1) : 0;
      const x0 = leftX + (rightX - leftX) * u;
      const y0 = leftY + (rightY - leftY) * u;
      nodes.push({
        x0,
        y0,
        pinned: isPinned(c, r),
        isRoof,
        x: x0,
        y: y0,
        vx: 0,
        vy: 0,
      });
    }
  }
  return { cols, rows, nodes };
}

/**
 * Builds the 3 runtime net meshes (back wall, roof, near side) spaced ~4px
 * apart in world coordinates per spec §5.6.
 */
export function createNetLatticeState(): NetLatticeState {
  const g = GOAL_GEOMETRY;
  const frontRearX = g.frontPostX + g.netDepthX; // 1852
  const backRearX = g.backPostX + g.netDepthX; // 1884
  const frontRearTopY = g.frontCrossbarY + g.roofDropY; // 218
  const backRearTopY = g.backCrossbarY + g.roofDropY; // 196

  // Back wall spans from back-post rear stanchion (1884) to front-post rear stanchion (1852)
  // plus far side net from back post (1844) to back rear stanchion (1884).
  // We combine back wall + far side cleanly as a continuous 4px-spaced lattice:
  // cols=11 (~4px along depth), rows=22 (~4px vertical)
  const backWall = buildQuadGrid(
    10,
    22,
    [g.backPostX, g.backCrossbarY],
    [backRearX, backRearTopY],
    [g.backPostX, g.backPostBaseY],
    [backRearX, g.backPostBaseY],
    (c, r) => c === 0 || r === 0 || r === 21,
    false
  );

  // Roof net from crossbar (frontPost..backPost) to rear roof bar (frontRear..backRear)
  const roof = buildQuadGrid(
    9,
    10,
    [g.frontPostX, g.frontCrossbarY],
    [g.backPostX, g.backCrossbarY],
    [frontRearX, frontRearTopY],
    [backRearX, backRearTopY],
    (_c, r) => r === 0,
    true
  );

  // Near side net from front post (1812) to near rear stanchion (1852)
  const nearSide = buildQuadGrid(
    10,
    22,
    [g.frontPostX, g.frontCrossbarY],
    [frontRearX, frontRearTopY],
    [g.frontPostX, g.frontPostBaseY],
    [frontRearX, g.frontPostBaseY],
    (c, r) => c === 0 || r === 21,
    false
  );

  return {
    backWall,
    roof,
    nearSide,
    active: false,
    dirty: true,
    frequencyHz: 6,
    dampingRatio: 0.35,
  };
}

function applyImpulseToMesh(
  grid: NetMeshGrid,
  impactX: number,
  impactY: number,
  amplitude: number,
  radius: number,
  omega: number
): void {
  const effectiveR = Math.max(radius * 2.2, 24);
  for (const node of grid.nodes) {
    if (node.pinned) {
      continue;
    }
    const dx = node.x0 - impactX;
    const dy = node.y0 - impactY;
    const dist = Math.hypot(dx, dy);
    if (dist < effectiveR) {
      const falloff = (1 - dist / effectiveR) ** 2;
      const pushX = amplitude * falloff;
      node.x += pushX;
      node.vx += pushX * omega * 0.45;
      if (node.isRoof) {
        const roofSag = amplitude * 0.3 * falloff;
        node.y += roofSag;
        node.vy += roofSag * omega * 0.35;
      } else {
        const spreadY = (dy / Math.max(4, dist)) * amplitude * 0.18 * falloff;
        node.y += spreadY;
        node.vy += spreadY * omega * 0.25;
      }
    } else if (node.isRoof) {
      // Subtle global roof sag on heavy hits (blast / legend)
      const globalSag = amplitude * 0.12;
      node.y += globalSag;
      node.vy += globalSag * omega * 0.2;
    }
  }
}

export function applyNetImpact(
  state: NetLatticeState,
  preset: NetPreset,
  impactWorldX: number,
  impactWorldY: number,
  reducedMotion: boolean
): void {
  if (preset === "none") {
    return;
  }
  const cfg = NET_SPRING_PRESETS[preset];
  const amplitude = cfg.amplitudePx * (reducedMotion ? 0.5 : 1);
  const omega = 2 * Math.PI * cfg.frequencyHz;

  state.frequencyHz = cfg.frequencyHz;
  state.dampingRatio = cfg.dampingRatio;
  state.active = true;
  state.dirty = true;

  // Clamp impact point near the goal net volume so spring impulses always deform visible strands
  const clampedX = Math.max(
    GOAL_GEOMETRY.frontPostX + 6,
    Math.min(GOAL_GEOMETRY.backPostX + GOAL_GEOMETRY.netDepthX, impactWorldX)
  );
  const clampedY = Math.max(
    GOAL_GEOMETRY.backCrossbarY + 4,
    Math.min(GOAL_GEOMETRY.frontPostBaseY - 4, impactWorldY)
  );

  applyImpulseToMesh(
    state.backWall,
    clampedX,
    clampedY,
    amplitude,
    cfg.radiusPx,
    omega
  );
  applyImpulseToMesh(
    state.roof,
    clampedX,
    clampedY,
    amplitude,
    cfg.radiusPx,
    omega
  );
  applyImpulseToMesh(
    state.nearSide,
    clampedX,
    clampedY,
    amplitude * 0.7,
    cfg.radiusPx,
    omega
  );
}

function stepMesh(
  grid: NetMeshGrid,
  dtSec: number,
  k: number,
  c: number
): { maxDisp: number; maxVelTick: number } {
  let maxDisp = 0;
  let maxVelTick = 0;
  for (const node of grid.nodes) {
    if (node.pinned) {
      continue;
    }
    const dispX = node.x - node.x0;
    const dispY = node.y - node.y0;
    const ax = -k * dispX - c * node.vx;
    const ay = -k * dispY - c * node.vy;
    node.vx += ax * dtSec;
    node.vy += ay * dtSec;
    node.x += node.vx * dtSec;
    node.y += node.vy * dtSec;

    const disp = Math.hypot(node.x - node.x0, node.y - node.y0);
    const velTick = Math.hypot(node.vx, node.vy) * FIXED_TICK_SEC;
    if (disp > maxDisp) {
      maxDisp = disp;
    }
    if (velTick > maxVelTick) {
      maxVelTick = velTick;
    }
  }
  return { maxDisp, maxVelTick };
}

function snapMeshToRest(grid: NetMeshGrid): void {
  for (const node of grid.nodes) {
    node.x = node.x0;
    node.y = node.y0;
    node.vx = 0;
    node.vy = 0;
  }
}

export function resetNetLattice(state: NetLatticeState): void {
  snapMeshToRest(state.backWall);
  snapMeshToRest(state.roof);
  snapMeshToRest(state.nearSide);
  state.active = false;
  state.dirty = true;
}

/**
 * Advances the damped-spring net lattice by `dtSec` (scaled by slow-mo when active).
 * Automatically snaps to exact rest positions once velocity & displacement drop below threshold.
 */
export function stepNetLattice(state: NetLatticeState, dtSec: number): boolean {
  if (!state.active || dtSec <= 0) {
    return false;
  }

  // Clamp substep for unconditional numerical stability at high spring frequencies
  const safeDt = Math.min(dtSec, 1 / 45);
  const omega = 2 * Math.PI * state.frequencyHz;
  const k = omega * omega;
  const c = 2 * state.dampingRatio * omega;

  const r1 = stepMesh(state.backWall, safeDt, k, c);
  const r2 = stepMesh(state.roof, safeDt, k, c);
  const r3 = stepMesh(state.nearSide, safeDt, k, c);

  const maxDisp = Math.max(r1.maxDisp, r2.maxDisp, r3.maxDisp);
  const maxVelTick = Math.max(r1.maxVelTick, r2.maxVelTick, r3.maxVelTick);

  if (maxVelTick < NODE_SETTLE_VEL_PER_TICK && maxDisp < NODE_SETTLE_DISP_PX) {
    resetNetLattice(state);
    return true;
  }

  state.dirty = true;
  return true;
}

export interface PresentTargetConfig {
  readonly mode: "integer" | "sharp";
  readonly scaleFactor: number;
  readonly backbufferWidth: number;
  readonly backbufferHeight: number;
  readonly usesRenderTexture: boolean;
  readonly window: StageViewportWindow;
}

/**
 * Pure helper computing the PixiJS v8 present pipeline configuration from a
 * `StageFitResult` or full-screen `StageCoverFitResult` (PB04 §4.2, PB05a §2.8).
 */
export function resolvePresentTargetConfig(
  fit: StageFitResult | StageCoverFitResult
): PresentTargetConfig {
  const win: StageViewportWindow =
    "window" in fit && fit.window
      ? fit.window
      : { x: 0, y: 0, width: fit.logicalWidth, height: fit.logicalHeight };
  if (fit.mode === "sharp") {
    return {
      mode: "sharp",
      scaleFactor: fit.scaleFactor,
      backbufferWidth: win.width * fit.scaleFactor,
      backbufferHeight: win.height * fit.scaleFactor,
      usesRenderTexture: true,
      window: win,
    };
  }
  return {
    mode: "integer",
    scaleFactor: 1,
    backbufferWidth: win.width,
    backbufferHeight: win.height,
    usesRenderTexture: false,
    window: win,
  };
}

// ============================================================================
// Back-View 3D-Projected Damped-Spring Pixel Net Lattice (spec §2.6.3)
// ============================================================================

export type BackViewNetPlaneKind = "back" | "roof" | "left" | "right";

export interface BackViewNetNode {
  readonly xM: number;
  readonly yM: number;
  readonly zM: number;
  readonly pinned: boolean;
  readonly plane: BackViewNetPlaneKind;
  dxPx: number;
  dyPx: number;
  vxPx: number;
  vyPx: number;
}

export interface BackViewNetGrid {
  readonly cols: number;
  readonly rows: number;
  readonly plane: BackViewNetPlaneKind;
  readonly nodes: BackViewNetNode[];
}

export interface BackViewNetLatticeState {
  readonly backWall: BackViewNetGrid;
  readonly roof: BackViewNetGrid;
  readonly leftSide: BackViewNetGrid;
  readonly rightSide: BackViewNetGrid;
  active: boolean;
  dirty: boolean;
  frequencyHz: number;
  dampingRatio: number;
}

function buildBackViewGrid(
  cols: number,
  rows: number,
  plane: BackViewNetPlaneKind,
  samplePoint: (u: number, v: number) => PitchPoint,
  isPinned: (c: number, r: number) => boolean
): BackViewNetGrid {
  const nodes: BackViewNetNode[] = [];
  for (let r = 0; r < rows; r += 1) {
    const v = rows > 1 ? r / (rows - 1) : 0;
    for (let c = 0; c < cols; c += 1) {
      const u = cols > 1 ? c / (cols - 1) : 0;
      const pt = samplePoint(u, v);
      nodes.push({
        xM: pt.xM,
        yM: pt.yM,
        zM: pt.zM,
        pinned: isPinned(c, r),
        plane,
        dxPx: 0,
        dyPx: 0,
        vxPx: 0,
        vyPx: 0,
      });
    }
  }
  return { cols, rows, plane, nodes };
}

/**
 * Builds the 3D back-view net meshes spaced ~0.25m in pitch metres per
 * docs/pb04-backview-stage-spec.md §2.6.3:
 * back wall (30x10), roof (30x9), left side (9x10), right side (9x10).
 */
export function createBackViewNetLatticeState(): BackViewNetLatticeState {
  const hw = GOAL_HALF_WIDTH_M;
  const h = GOAL_HEIGHT_M;
  const d = GOAL_DEPTH_M;

  const backWall = buildBackViewGrid(
    30,
    10,
    "back",
    (u, v) => ({
      xM: -hw + 2 * hw * u,
      yM: h * (1 - v),
      zM: -d,
    }),
    (c, r) => c === 0 || c === 29 || r === 0 || r === 9
  );

  const roof = buildBackViewGrid(
    30,
    9,
    "roof",
    (u, v) => ({
      xM: -hw + 2 * hw * u,
      yM: h,
      zM: -d * v,
    }),
    (c, r) => r === 0 || c === 0 || c === 29
  );

  const leftSide = buildBackViewGrid(
    9,
    10,
    "left",
    (u, v) => ({
      xM: -hw,
      yM: h * (1 - v),
      zM: -d * u,
    }),
    (c, r) => c === 0 || r === 0 || r === 9
  );

  const rightSide = buildBackViewGrid(
    9,
    10,
    "right",
    (u, v) => ({
      xM: hw,
      yM: h * (1 - v),
      zM: -d * u,
    }),
    (c, r) => c === 0 || r === 0 || r === 9
  );

  return {
    backWall,
    roof,
    leftSide,
    rightSide,
    active: false,
    dirty: true,
    frequencyHz: 6,
    dampingRatio: 0.35,
  };
}

function applyBackViewImpulseToGrid(
  grid: BackViewNetGrid,
  impactScreenX: number,
  impactScreenY: number,
  amplitudeEff: number,
  radiusEff: number,
  omega: number,
  cam: Pick<BackViewCamera, "camX" | "camY" | "camZ" | "focalLength" | "horizonY">
): void {
  for (const node of grid.nodes) {
    if (node.pinned) {
      continue;
    }
    const projected = projectPitch(
      { xM: node.xM, yM: node.yM, zM: node.zM },
      cam
    );
    if (!projected.visible) {
      continue;
    }
    const dx = impactScreenX - projected.screenX;
    const dy = impactScreenY - projected.screenY;
    const dist = Math.hypot(dx, dy);

    if (dist < radiusEff) {
      const falloff = (1 - dist / radiusEff) ** 2;
      let pushX = 0;
      let pushY = 0;

      if (node.plane === "left") {
        pushX = -amplitudeEff * 0.85 * falloff;
        pushY = (dist > 0.5 ? (dy / dist) : 0) * amplitudeEff * 0.35 * falloff;
      } else if (node.plane === "right") {
        pushX = amplitudeEff * 0.85 * falloff;
        pushY = (dist > 0.5 ? (dy / dist) : 0) * amplitudeEff * 0.35 * falloff;
      } else if (node.plane === "roof") {
        // Upward roof bulge visible above crossbar (spec §2.6.3)
        pushX = (dist > 0.5 ? (dx / dist) : 0) * amplitudeEff * 0.4 * falloff;
        pushY = -0.35 * amplitudeEff * falloff;
      } else {
        // Back wall: contraction toward P reads as pushed away from viewer
        const invDist = dist > 0.5 ? 1 / dist : 0;
        pushX = dx * invDist * amplitudeEff * falloff;
        pushY = dy * invDist * amplitudeEff * falloff - amplitudeEff * 0.15 * falloff;
      }

      node.dxPx += pushX;
      node.dyPx += pushY;
      node.vxPx += pushX * omega * 0.5;
      node.vyPx += pushY * omega * 0.5;
    } else if (node.plane === "roof") {
      // Subtle global roof ripple on heavy strikes
      const lift = -amplitudeEff * 0.12;
      node.dyPx += lift;
      node.vyPx += lift * omega * 0.25;
    }
  }
}

export function applyBackViewNetImpact(
  state: BackViewNetLatticeState,
  preset: NetPreset,
  impactPoint3D: PitchPoint,
  cam: Pick<BackViewCamera, "camX" | "camY" | "camZ" | "focalLength" | "horizonY">,
  reducedMotion: boolean
): void {
  if (preset === "none") {
    return;
  }
  const cfg = NET_SPRING_PRESETS[preset];
  const leftPost = projectPitch({ xM: -GOAL_HALF_WIDTH_M, yM: 0, zM: 0 }, cam);
  const rightPost = projectPitch({ xM: GOAL_HALF_WIDTH_M, yM: 0, zM: 0 }, cam);
  const mouthPx = Math.max(24, rightPost.screenX - leftPost.screenX);

  const scaleFactor = mouthPx / 150;
  const amplitudeEff =
    cfg.amplitudePx * scaleFactor * (reducedMotion ? 0.5 : 1);
  const radiusEff = Math.max(14, cfg.radiusPx * scaleFactor * 1.8);
  const omega = 2 * Math.PI * cfg.frequencyHz;

  const projectedImpact = projectPitch(impactPoint3D, cam);
  const impactX = projectedImpact.visible ? projectedImpact.screenX : 320;
  const impactY = projectedImpact.visible ? projectedImpact.screenY : 200;

  state.frequencyHz = cfg.frequencyHz;
  state.dampingRatio = cfg.dampingRatio;
  state.active = true;
  state.dirty = true;

  applyBackViewImpulseToGrid(
    state.backWall,
    impactX,
    impactY,
    amplitudeEff,
    radiusEff,
    omega,
    cam
  );
  applyBackViewImpulseToGrid(
    state.roof,
    impactX,
    impactY,
    amplitudeEff,
    radiusEff,
    omega,
    cam
  );
  applyBackViewImpulseToGrid(
    state.leftSide,
    impactX,
    impactY,
    amplitudeEff * 0.8,
    radiusEff,
    omega,
    cam
  );
  applyBackViewImpulseToGrid(
    state.rightSide,
    impactX,
    impactY,
    amplitudeEff * 0.8,
    radiusEff,
    omega,
    cam
  );
}

function stepBackViewGrid(
  grid: BackViewNetGrid,
  dtSec: number,
  k: number,
  c: number
): { maxDisp: number; maxVelTick: number } {
  let maxDisp = 0;
  let maxVelTick = 0;
  for (const node of grid.nodes) {
    if (node.pinned) {
      continue;
    }
    const ax = -k * node.dxPx - c * node.vxPx;
    const ay = -k * node.dyPx - c * node.vyPx;
    node.vxPx += ax * dtSec;
    node.vyPx += ay * dtSec;
    node.dxPx += node.vxPx * dtSec;
    node.dyPx += node.vyPx * dtSec;

    const disp = Math.hypot(node.dxPx, node.dyPx);
    const velTick = Math.hypot(node.vxPx, node.vyPx) * FIXED_TICK_SEC;
    if (disp > maxDisp) maxDisp = disp;
    if (velTick > maxVelTick) maxVelTick = velTick;
  }
  return { maxDisp, maxVelTick };
}

function snapBackViewGridToRest(grid: BackViewNetGrid): void {
  for (const node of grid.nodes) {
    node.dxPx = 0;
    node.dyPx = 0;
    node.vxPx = 0;
    node.vyPx = 0;
  }
}

export function resetBackViewNetLattice(state: BackViewNetLatticeState): void {
  snapBackViewGridToRest(state.backWall);
  snapBackViewGridToRest(state.roof);
  snapBackViewGridToRest(state.leftSide);
  snapBackViewGridToRest(state.rightSide);
  state.active = false;
  state.dirty = true;
}

export function stepBackViewNetLattice(
  state: BackViewNetLatticeState,
  dtSec: number
): boolean {
  if (!state.active || dtSec <= 0) {
    return false;
  }
  const safeDt = Math.min(dtSec, 1 / 45);
  const omega = 2 * Math.PI * state.frequencyHz;
  const k = omega * omega;
  const c = 2 * state.dampingRatio * omega;

  const r1 = stepBackViewGrid(state.backWall, safeDt, k, c);
  const r2 = stepBackViewGrid(state.roof, safeDt, k, c);
  const r3 = stepBackViewGrid(state.leftSide, safeDt, k, c);
  const r4 = stepBackViewGrid(state.rightSide, safeDt, k, c);

  const maxDisp = Math.max(r1.maxDisp, r2.maxDisp, r3.maxDisp, r4.maxDisp);
  const maxVelTick = Math.max(
    r1.maxVelTick,
    r2.maxVelTick,
    r3.maxVelTick,
    r4.maxVelTick
  );

  if (maxVelTick < NODE_SETTLE_VEL_PER_TICK && maxDisp < NODE_SETTLE_DISP_PX) {
    resetBackViewNetLattice(state);
    return true;
  }

  state.dirty = true;
  return true;
}

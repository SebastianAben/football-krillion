import type { KeeperPose, NetPreset } from "@/engine/stage/animationTimeline";
import {
  CAMERA_HEIGHT_M,
  FOCAL_LENGTH_PX,
  HORIZON_Y,
  computeBackdropOffsetY,
  type BackViewCamera,
  type PitchPoint,
} from "@/engine/stage/pitchProjection";
import {
  LAB_DURATION_MS,
  type LabActionId,
  type LabPlaybackState,
  type LabSkinId,
} from "./types";

export const LAB_STEP_12_MS = 1000 / 12;
export const LAB_CAMERA_DEPTH_LOCK_M = 7.7;

export const LAB_BONE_NAMES = [
  "pelvis",
  "spine",
  "chest",
  "head",
  "upperArmL",
  "foreArmL",
  "upperArmR",
  "foreArmR",
  "thighL",
  "shinL",
  "footL",
  "thighR",
  "shinR",
  "footR",
] as const;

export type LabBoneName = (typeof LAB_BONE_NAMES)[number];

/** Unit quaternion [x, y, z, w]. */
export type QuatTuple = readonly [number, number, number, number];
export type EulerDegTuple = readonly [number, number, number];

export interface LabRigPose {
  readonly pelvisDy: number;
  readonly rotations: Readonly<Record<LabBoneName, QuatTuple>>;
  readonly ikWeight: number;
  readonly ikTarget: PitchPoint | null;
  readonly smearActive: boolean;
  readonly smearStrength: number;
  readonly smearPhase: "downswing" | "wrap" | "scissor" | "none";
  readonly impactFlashActive: boolean;
  readonly phaseLabel: string;
}

export interface LabKeeperSample {
  readonly position: PitchPoint;
  readonly pose: KeeperPose;
  readonly diveKind: "low" | "high";
  readonly diveLeft: boolean;
  readonly poseClockMs: number;
}

export interface LabBallSample {
  readonly position: PitchPoint;
  readonly visible: boolean;
  readonly spinStep: number;
  readonly trailPoints3D: readonly PitchPoint[];
  readonly squashKind: "none" | "h" | "v";
}

export interface LabNetImpactSpec {
  readonly triggered: boolean;
  readonly impactAtMs: number;
  readonly preset: Exclude<NetPreset, "none">;
  readonly position: PitchPoint;
  readonly elapsedSinceImpactMs: number;
}

export interface LabChoreographySample {
  readonly action: LabActionId;
  readonly skin: LabSkinId;
  readonly timeMs: number;
  readonly effectivePoseTimeMs: number;
  readonly groundPos: { readonly xM: number; readonly zM: number };
  readonly camera: BackViewCamera;
  readonly pose: LabRigPose;
  readonly ball: LabBallSample;
  readonly keeper: LabKeeperSample;
  readonly netImpact: LabNetImpactSpec;
  readonly contactSparkActive: boolean;
}

const DEG2RAD = Math.PI / 180;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeOutCubic(t: number): number {
  const u = clamp(t, 0, 1);
  return 1 - (1 - u) ** 3;
}

function easeInOutCubic(t: number): number {
  const u = clamp(t, 0, 1);
  return u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2;
}

/**
 * Converts intrinsic YXZ Euler degrees (yaw Y, pitch X, roll Z) into a unit quaternion [x, y, z, w].
 * YXZ order makes pelvis yaw (180° turn for bicycle) apply cleanly before backward pitch (+X) and roll (Z).
 */
export function eulerDegYXZToQuat(deg: EulerDegTuple): QuatTuple {
  const x = deg[0] * DEG2RAD * 0.5;
  const y = deg[1] * DEG2RAD * 0.5;
  const z = deg[2] * DEG2RAD * 0.5;

  const c1 = Math.cos(x);
  const s1 = Math.sin(x);
  const c2 = Math.cos(y);
  const s2 = Math.sin(y);
  const c3 = Math.cos(z);
  const s3 = Math.sin(z);

  const qx = s1 * c2 * c3 + c1 * s2 * s3;
  const qy = c1 * s2 * c3 - s1 * c2 * s3;
  const qz = c1 * c2 * s3 - s1 * s2 * c3;
  const qw = c1 * c2 * c3 + s1 * s2 * s3;
  const len = Math.hypot(qx, qy, qz, qw) || 1;
  return [qx / len, qy / len, qz / len, qw / len];
}

export function slerpQuat(a: QuatTuple, b: QuatTuple, t: number): QuatTuple {
  const u = clamp(t, 0, 1);
  let bx = b[0];
  let by = b[1];
  let bz = b[2];
  let bw = b[3];

  let dot = a[0] * bx + a[1] * by + a[2] * bz + a[3] * bw;
  if (dot < 0) {
    dot = -dot;
    bx = -bx;
    by = -by;
    bz = -bz;
    bw = -bw;
  }

  if (dot > 0.9995) {
    const rx = lerp(a[0], bx, u);
    const ry = lerp(a[1], by, u);
    const rz = lerp(a[2], bz, u);
    const rw = lerp(a[3], bw, u);
    const len = Math.hypot(rx, ry, rz, rw) || 1;
    return [rx / len, ry / len, rz / len, rw / len];
  }

  const theta0 = Math.acos(clamp(dot, -1, 1));
  const sinTheta0 = Math.sin(theta0);
  const theta = theta0 * u;
  const s0 = Math.sin(theta0 - theta) / sinTheta0;
  const s1 = Math.sin(theta) / sinTheta0;

  return [
    a[0] * s0 + bx * s1,
    a[1] * s0 + by * s1,
    a[2] * s0 + bz * s1,
    a[3] * s0 + bw * s1,
  ];
}

interface RawBoneKeyframe {
  readonly tMs: number;
  readonly pelvisDy: number;
  readonly bones: Readonly<Partial<Record<LabBoneName, EulerDegTuple>>>;
}

interface BakedBoneKeyframe {
  readonly tMs: number;
  readonly pelvisDy: number;
  readonly rotations: Readonly<Record<LabBoneName, QuatTuple>>;
}

const IDENTITY_QUAT: QuatTuple = [0, 0, 0, 1];

function bakeKeyframes(raw: readonly RawBoneKeyframe[]): readonly BakedBoneKeyframe[] {
  return raw.map((kf) => {
    const rotations = {} as Record<LabBoneName, QuatTuple>;
    for (const bone of LAB_BONE_NAMES) {
      const deg = kf.bones[bone];
      rotations[bone] = deg ? eulerDegYXZToQuat(deg) : IDENTITY_QUAT;
    }
    return {
      tMs: kf.tMs,
      pelvisDy: kf.pelvisDy,
      rotations,
    };
  });
}

// ============================================================================
// CURLER 14-Bone Skeletal Keyframes (facing -Z toward goal)
// +X pitch: torso leans back / hanging leg kicks forward toward goal (-Z)
// -X pitch: torso leans forward / hanging leg cocks back (+Z), knee bends back
// +Y yaw: turns left (-X)  | -Y yaw: turns right (+X)
// +Z roll: tilts torso left (-X) / abducts hanging limb right (+X)
// ============================================================================
const CURLER_KEYFRAMES: readonly BakedBoneKeyframe[] = bakeKeyframes([
  {
    // 0ms: athletic angled run-up stride
    tMs: 0,
    pelvisDy: -0.05,
    bones: {
      pelvis: [-4, -10, 4],
      spine: [-10, -4, 2],
      chest: [-6, -6, 0],
      head: [10, 8, 0],
      thighL: [26, 0, -4],
      shinL: [-26, 0, 0],
      footL: [6, 0, 0],
      thighR: [-24, 0, 4],
      shinR: [-42, 0, 0],
      footR: [-14, 0, 0],
      upperArmL: [-22, 0, -18],
      foreArmL: [46, 0, 0],
      upperArmR: [28, 0, 18],
      foreArmR: [54, 0, 0],
    },
  },
  {
    // 420ms: deep plant & coiled windup
    tMs: 420,
    pelvisDy: -0.1,
    bones: {
      pelvis: [-6, -22, 10],
      spine: [-12, -10, 6],
      chest: [-8, -14, 4],
      head: [14, 28, -4],
      thighL: [24, 6, -10],
      shinL: [-32, 0, 0],
      footL: [8, 0, 0],
      thighR: [-56, -8, 12],
      shinR: [-74, 0, 0],
      footR: [-24, 0, 0],
      upperArmL: [18, 0, -56],
      foreArmL: [28, 0, 0],
      upperArmR: [-42, 0, 34],
      foreArmR: [44, 0, 0],
    },
  },
  {
    // 500ms: explosive downswing (smear peak)
    tMs: 500,
    pelvisDy: -0.06,
    bones: {
      pelvis: [-2, 6, 18],
      spine: [-6, 8, 12],
      chest: [-4, 10, 8],
      head: [8, -8, -12],
      thighL: [18, -4, -16],
      shinL: [-22, 0, 0],
      footL: [6, 0, 0],
      thighR: [22, 6, -4],
      shinR: [-44, 0, 0],
      footR: [-22, 12, 0],
      upperArmL: [10, 0, -72],
      foreArmL: [18, 0, 0],
      upperArmR: [-28, 0, 44],
      foreArmR: [36, 0, 0],
    },
  },
  {
    // 550ms: CONTACT (held to 600ms, right boot IK-snapped to ball)
    tMs: 550,
    pelvisDy: -0.04,
    bones: {
      pelvis: [2, 20, 22],
      spine: [-2, 12, 14],
      chest: [0, 14, 8],
      head: [6, -24, -16],
      thighL: [14, -10, -20],
      shinL: [-16, 0, 0],
      footL: [4, 0, 0],
      thighR: [50, 16, -16],
      shinR: [-12, 0, 0],
      footR: [-28, 22, 0],
      upperArmL: [14, 0, -78],
      foreArmL: [22, 0, 0],
      upperArmR: [-18, 0, 52],
      foreArmR: [32, 0, 0],
    },
  },
  {
    // 600ms: contact hold release
    tMs: 600,
    pelvisDy: -0.04,
    bones: {
      pelvis: [2, 20, 22],
      spine: [-2, 12, 14],
      chest: [0, 14, 8],
      head: [6, -24, -16],
      thighL: [14, -10, -20],
      shinL: [-16, 0, 0],
      footL: [4, 0, 0],
      thighR: [50, 16, -16],
      shinR: [-12, 0, 0],
      footR: [-28, 22, 0],
      upperArmL: [14, 0, -78],
      foreArmL: [22, 0, 0],
      upperArmR: [-18, 0, 52],
      foreArmR: [32, 0, 0],
    },
  },
  {
    // 750ms: iconic full-wrap follow-through across body
    tMs: 750,
    pelvisDy: 0.06,
    bones: {
      pelvis: [6, 36, 16],
      spine: [4, 18, 8],
      chest: [4, 24, 6],
      head: [8, -42, -10],
      thighL: [4, -12, -12],
      shinL: [-10, 0, 0],
      footL: [-8, 0, 0],
      thighR: [68, 28, -28],
      shinR: [-28, 0, 0],
      footR: [-24, 18, 0],
      upperArmL: [-24, 0, -68],
      foreArmL: [34, 0, 0],
      upperArmR: [42, 0, 42],
      foreArmR: [52, 0, 0],
    },
  },
  {
    // 1150ms: IMPACT HOLD (ball rips top corner — watching & starting celebration)
    tMs: 1150,
    pelvisDy: -0.02,
    bones: {
      pelvis: [0, 10, 4],
      spine: [4, 4, 0],
      chest: [4, 6, 0],
      head: [14, -12, 0],
      thighL: [10, 0, -8],
      shinL: [-14, 0, 0],
      footL: [4, 0, 0],
      thighR: [-6, 0, 10],
      shinR: [-10, 0, 0],
      footR: [4, 0, 0],
      upperArmL: [44, 0, -44],
      foreArmL: [24, 0, 0],
      upperArmR: [84, 0, 32],
      foreArmR: [18, 0, 0],
    },
  },
  {
    // 1217ms: impact hold end
    tMs: 1217,
    pelvisDy: -0.02,
    bones: {
      pelvis: [0, 10, 4],
      spine: [4, 4, 0],
      chest: [4, 6, 0],
      head: [14, -12, 0],
      thighL: [10, 0, -8],
      shinL: [-14, 0, 0],
      footL: [4, 0, 0],
      thighR: [-6, 0, 10],
      shinR: [-10, 0, 0],
      footR: [4, 0, 0],
      upperArmL: [44, 0, -44],
      foreArmL: [24, 0, 0],
      upperArmR: [84, 0, 32],
      foreArmR: [18, 0, 0],
    },
  },
  {
    // 1300ms: celebratory sky-point hop!
    tMs: 1300,
    pelvisDy: 0.26,
    bones: {
      pelvis: [4, 6, -4],
      spine: [8, 4, -2],
      chest: [6, 6, -4],
      head: [16, -6, 0],
      thighL: [22, 0, -10],
      shinL: [-38, 0, 0],
      footL: [-18, 0, 0],
      thighR: [28, 0, 10],
      shinR: [-44, 0, 0],
      footR: [-20, 0, 0],
      upperArmL: [72, 0, -48],
      foreArmL: [34, 0, 0],
      upperArmR: [152, 0, 22],
      foreArmR: [8, 0, 0],
    },
  },
  {
    // 1450ms: celebration land
    tMs: 1450,
    pelvisDy: -0.04,
    bones: {
      pelvis: [0, 8, -2],
      spine: [6, 2, 0],
      chest: [4, 4, -2],
      head: [12, -8, 0],
      thighL: [16, 0, -10],
      shinL: [-24, 0, 0],
      footL: [8, 0, 0],
      thighR: [12, 0, 10],
      shinR: [-20, 0, 0],
      footR: [8, 0, 0],
      upperArmL: [52, 0, -44],
      foreArmL: [28, 0, 0],
      upperArmR: [142, 0, 20],
      foreArmR: [10, 0, 0],
    },
  },
  {
    // 2200ms: heroic finish hold
    tMs: 2200,
    pelvisDy: 0.0,
    bones: {
      pelvis: [0, 6, 0],
      spine: [4, 2, 0],
      chest: [2, 2, 0],
      head: [8, -6, 0],
      thighL: [6, 0, -8],
      shinL: [-8, 0, 0],
      footL: [2, 0, 0],
      thighR: [6, 0, 8],
      shinR: [-8, 0, 0],
      footR: [2, 0, 0],
      upperArmL: [34, 0, -36],
      foreArmL: [24, 0, 0],
      upperArmR: [128, 0, 18],
      foreArmR: [12, 0, 0],
    },
  },
]);

// ============================================================================
// BICYCLE 14-Bone Skeletal Keyframes
// Root yaw = 180° (facing camera, back toward goal), root pitch + = falling
// backward head toward goal!
// ============================================================================
const BICYCLE_KEYFRAMES: readonly BakedBoneKeyframe[] = bakeKeyframes([
  {
    // 0ms: tracking cross facing camera
    tMs: 0,
    pelvisDy: -0.04,
    bones: {
      pelvis: [0, 180, 0],
      spine: [-6, -6, 0],
      chest: [-4, -8, 0],
      head: [18, -22, 0],
      thighL: [14, 0, -8],
      shinL: [-22, 0, 0],
      footL: [8, 0, 0],
      thighR: [14, 0, 8],
      shinR: [-22, 0, 0],
      footR: [8, 0, 0],
      upperArmL: [16, 0, -24],
      foreArmL: [34, 0, 0],
      upperArmR: [16, 0, 24],
      foreArmR: [34, 0, 0],
    },
  },
  {
    // 450ms: deep crouch load
    tMs: 450,
    pelvisDy: -0.24,
    bones: {
      pelvis: [-6, 180, 0],
      spine: [-18, 0, 0],
      chest: [-12, 0, 0],
      head: [28, -12, 0],
      thighL: [48, 0, -10],
      shinL: [-82, 0, 0],
      footL: [34, 0, 0],
      thighR: [46, 0, 10],
      shinR: [-78, 0, 0],
      footR: [32, 0, 0],
      upperArmL: [-34, 0, -28],
      foreArmL: [46, 0, 0],
      upperArmR: [-34, 0, 28],
      foreArmR: [46, 0, 0],
    },
  },
  {
    // 600ms: explosive takeoff (left leg pumps high first)
    tMs: 600,
    pelvisDy: 0.3,
    bones: {
      pelvis: [44, 180, -6],
      spine: [10, 0, -4],
      chest: [8, 0, -4],
      head: [-12, 0, 0],
      thighL: [78, 0, -10],
      shinL: [-36, 0, 0],
      footL: [-18, 0, 0],
      thighR: [-14, 0, 12],
      shinR: [-44, 0, 0],
      footR: [-20, 0, 0],
      upperArmL: [96, 0, -44],
      foreArmL: [26, 0, 0],
      upperArmR: [88, 0, 44],
      foreArmR: [26, 0, 0],
    },
  },
  {
    // 720ms: mid-air scissor switch (SMEAR PEAK)
    tMs: 720,
    pelvisDy: 0.48,
    bones: {
      pelvis: [98, 180, -12],
      spine: [12, 6, -6],
      chest: [10, 8, -4],
      head: [-24, 0, 0],
      thighL: [-24, 0, -14],
      shinL: [-22, 0, 0],
      footL: [-22, 0, 0],
      thighR: [36, 0, 10],
      shinR: [-62, 0, 0],
      footR: [-28, 0, 0],
      upperArmL: [44, 0, -64],
      foreArmL: [24, 0, 0],
      upperArmR: [28, 0, 68],
      foreArmR: [24, 0, 0],
    },
  },
  {
    // 800ms: OVERHEAD CONTACT HOLD (to 933ms, right boot IK-snapped to ball!)
    tMs: 800,
    pelvisDy: 0.46,
    bones: {
      pelvis: [126, 180, -14],
      spine: [14, 8, -6],
      chest: [10, 10, -4],
      head: [-28, 0, 0],
      thighL: [-44, 0, -16],
      shinL: [-38, 0, 0],
      footL: [-24, 0, 0],
      thighR: [76, -6, 6],
      shinR: [-8, 0, 0],
      footR: [-32, 0, 0],
      upperArmL: [22, 0, -68],
      foreArmL: [20, 0, 0],
      upperArmR: [12, 0, 72],
      foreArmR: [22, 0, 0],
    },
  },
  {
    // 933ms: contact hold release
    tMs: 933,
    pelvisDy: 0.46,
    bones: {
      pelvis: [126, 180, -14],
      spine: [14, 8, -6],
      chest: [10, 10, -4],
      head: [-28, 0, 0],
      thighL: [-44, 0, -16],
      shinL: [-38, 0, 0],
      footL: [-24, 0, 0],
      thighR: [76, -6, 6],
      shinR: [-8, 0, 0],
      footR: [-32, 0, 0],
      upperArmL: [22, 0, -68],
      foreArmL: [20, 0, 0],
      upperArmR: [12, 0, 72],
      foreArmR: [22, 0, 0],
    },
  },
  {
    // 1050ms: descending post-strike fall
    tMs: 1050,
    pelvisDy: 0.08,
    bones: {
      pelvis: [94, 180, -8],
      spine: [10, 4, -4],
      chest: [6, 4, -2],
      head: [-20, 0, 0],
      thighL: [-12, 0, -12],
      shinL: [-48, 0, 0],
      footL: [-14, 0, 0],
      thighR: [92, -4, 8],
      shinR: [-26, 0, 0],
      footR: [-22, 0, 0],
      upperArmL: [-22, 0, -52],
      foreArmL: [34, 0, 0],
      upperArmR: [-22, 0, 52],
      foreArmR: [34, 0, 0],
    },
  },
  {
    // 1133ms: LANDING IMPACT HOLD (to 1233ms)
    tMs: 1133,
    pelvisDy: -0.34,
    bones: {
      pelvis: [58, 180, -4],
      spine: [-10, 0, 0],
      chest: [-12, 0, 0],
      head: [-24, 0, 0],
      thighL: [54, 0, -12],
      shinL: [-72, 0, 0],
      footL: [14, 0, 0],
      thighR: [46, 0, 12],
      shinR: [-62, 0, 0],
      footR: [14, 0, 0],
      upperArmL: [-48, 0, -34],
      foreArmL: [22, 0, 0],
      upperArmR: [-48, 0, 34],
      foreArmR: [22, 0, 0],
    },
  },
  {
    // 1233ms: landing hold release
    tMs: 1233,
    pelvisDy: -0.34,
    bones: {
      pelvis: [58, 180, -4],
      spine: [-10, 0, 0],
      chest: [-12, 0, 0],
      head: [-24, 0, 0],
      thighL: [54, 0, -12],
      shinL: [-72, 0, 0],
      footL: [14, 0, 0],
      thighR: [46, 0, 12],
      shinR: [-62, 0, 0],
      footR: [14, 0, 0],
      upperArmL: [-48, 0, -34],
      foreArmL: [22, 0, 0],
      upperArmR: [-48, 0, 34],
      foreArmR: [22, 0, 0],
    },
  },
  {
    // 1400ms: springing back up
    tMs: 1400,
    pelvisDy: -0.14,
    bones: {
      pelvis: [16, 180, 0],
      spine: [-12, 0, 0],
      chest: [-6, 0, 0],
      head: [8, 0, 0],
      thighL: [34, 0, -10],
      shinL: [-54, 0, 0],
      footL: [20, 0, 0],
      thighR: [32, 0, 10],
      shinR: [-50, 0, 0],
      footR: [18, 0, 0],
      upperArmL: [42, 0, -48],
      foreArmL: [28, 0, 0],
      upperArmR: [42, 0, 48],
      foreArmR: [28, 0, 0],
    },
  },
  {
    // 1700ms: landed arms-up triumph!
    tMs: 1700,
    pelvisDy: 0.0,
    bones: {
      pelvis: [0, 180, 0],
      spine: [8, 0, 0],
      chest: [6, 0, 0],
      head: [14, 0, 0],
      thighL: [8, 0, -10],
      shinL: [-10, 0, 0],
      footL: [2, 0, 0],
      thighR: [8, 0, 10],
      shinR: [-10, 0, 0],
      footR: [2, 0, 0],
      upperArmL: [144, 0, -38],
      foreArmL: [12, 0, 0],
      upperArmR: [144, 0, 38],
      foreArmR: [12, 0, 0],
    },
  },
  {
    // 2000ms: proud chest-out hold
    tMs: 2000,
    pelvisDy: 0.02,
    bones: {
      pelvis: [0, 180, 0],
      spine: [6, 0, 0],
      chest: [4, 0, 0],
      head: [10, 0, 0],
      thighL: [6, 0, -10],
      shinL: [-8, 0, 0],
      footL: [2, 0, 0],
      thighR: [6, 0, 10],
      shinR: [-8, 0, 0],
      footR: [2, 0, 0],
      upperArmL: [138, 0, -34],
      foreArmL: [14, 0, 0],
      upperArmR: [138, 0, 34],
      foreArmR: [14, 0, 0],
    },
  },
  {
    // 2200ms: finish settle
    tMs: 2200,
    pelvisDy: 0.0,
    bones: {
      pelvis: [0, 180, 0],
      spine: [4, 0, 0],
      chest: [4, 0, 0],
      head: [8, 0, 0],
      thighL: [6, 0, -10],
      shinL: [-8, 0, 0],
      footL: [2, 0, 0],
      thighR: [6, 0, 10],
      shinR: [-8, 0, 0],
      footR: [2, 0, 0],
      upperArmL: [132, 0, -32],
      foreArmL: [16, 0, 0],
      upperArmR: [132, 0, 32],
      foreArmR: [16, 0, 0],
    },
  },
]);

/**
 * Evaluates effective pose clock in ms with exact hit-stop holds and
 * lock-anchored 12 FPS stepping so contact/impact poses NEVER skip.
 */
export function poseTime(
  tMs: number,
  action: LabActionId,
  stepped: boolean,
  reducedMotion: boolean
): number {
  const t = clamp(tMs, 0, LAB_DURATION_MS);

  let h = t;
  let locks: readonly number[];

  if (action === "curler") {
    // Contact hold 550..600ms (50ms), impact hold 1150..1217ms (67ms)
    if (t >= 550 && t < 600) {
      h = 550;
    } else if (t >= 1150 && t < 1217) {
      h = 1150;
    }
    locks = [0, 550, 600, 1150, 1300];
  } else {
    // Bicycle: contact hold 800..933ms (133ms; cap 83ms when reducedMotion),
    // impact hold 1133..1233ms (100ms; cap 83ms when reducedMotion).
    const contactHoldEnd = reducedMotion ? 883 : 933;
    const impactHoldEnd = reducedMotion ? 1216 : 1233;
    if (t >= 800 && t < contactHoldEnd) {
      h = 800;
    } else if (t >= 1133 && t < impactHoldEnd) {
      h = 1133;
    }
    locks = [0, 800, contactHoldEnd, 1133, 1400];
  }

  if (!stepped) {
    return h;
  }

  let anchor = 0;
  for (const lock of locks) {
    if (lock <= h) {
      anchor = lock;
    }
  }
  return anchor + Math.floor((h - anchor) / LAB_STEP_12_MS) * LAB_STEP_12_MS;
}

export function evaluateGroundPosAtTime(
  action: LabActionId,
  tMs: number
): { readonly xM: number; readonly zM: number } {
  const t = clamp(tMs, 0, LAB_DURATION_MS);
  if (action === "curler") {
    const u = easeOutCubic(t / 420);
    return {
      xM: lerp(-2.0, -1.4, u),
      zM: lerp(21.2, 21.0, u),
    };
  }
  return {
    xM: -0.8,
    zM: 29.6,
  };
}

export function evaluateCameraAtTime(
  action: LabActionId,
  tMs: number,
  dollyCamera: boolean,
  reducedMotion: boolean
): BackViewCamera {
  const t = clamp(tMs, 0, LAB_DURATION_MS);
  const ground = evaluateGroundPosAtTime(action, t);
  let camZ = ground.zM + LAB_CAMERA_DEPTH_LOCK_M;

  if (dollyCamera) {
    if (action === "bicycle") {
      // Ease bicycle camZ from 37.3 to 18.0 after contact
      const contactEnd = reducedMotion ? 883 : 933;
      if (t > contactEnd) {
        const u = easeInOutCubic((t - contactEnd) / (1750 - contactEnd));
        camZ = lerp(37.3, 18.0, u);
      }
    } else if (t > 600) {
      // Subtle follow-in dolly for curler when dolly toggle is enabled
      const u = easeInOutCubic((t - 600) / (1450 - 600));
      camZ = lerp(ground.zM + LAB_CAMERA_DEPTH_LOCK_M, 21.5, u);
    }
  }

  return {
    camX: 0,
    camY: CAMERA_HEIGHT_M,
    camZ,
    focalLength: FOCAL_LENGTH_PX,
    horizonY: HORIZON_Y,
    backdropOffsetY: computeBackdropOffsetY(camZ),
    zoom: 1,
    trauma: 0,
    shakeOffsetX: 0,
    shakeOffsetY: 0,
    reducedMotion,
  };
}

const CURLER_CONTACT_BALL: PitchPoint = { xM: -0.95, yM: 0.11, zM: 20.5 };
const CURLER_IMPACT_BALL: PitchPoint = { xM: 3.45, yM: 2.01, zM: -0.8 };
const CURLER_REST_BALL: PitchPoint = { xM: 3.3, yM: 0.11, zM: -1.6 };

const BICYCLE_CROSS_START: PitchPoint = { xM: -8.0, yM: 3.0, zM: 28.0 };
const BICYCLE_CONTACT_BALL: PitchPoint = { xM: -0.6, yM: 1.9, zM: 29.2 };
const BICYCLE_IMPACT_BALL: PitchPoint = { xM: 2.4, yM: 1.9, zM: -2.2 };
const BICYCLE_REST_BALL: PitchPoint = { xM: 2.25, yM: 0.11, zM: -2.0 };

function evaluateArcPoint(
  start: PitchPoint,
  end: PitchPoint,
  u: number,
  apexM: number,
  curveXM: number
): PitchPoint {
  const c = clamp(u, 0, 1);
  const midY = 0.5 * (start.yM + end.yM);
  const arcExtra = Math.max(0, apexM - midY);
  const parabola = 4 * c * (1 - c);
  return {
    xM: lerp(start.xM, end.xM, c) + Math.sin(Math.PI * c) * curveXM,
    yM: lerp(start.yM, end.yM, c) + parabola * arcExtra,
    zM: lerp(start.zM, end.zM, c),
  };
}

export function evaluateBallPosAtTime(
  action: LabActionId,
  tMs: number,
  reducedMotion: boolean
): { readonly position: PitchPoint; readonly inFlight: boolean; readonly visible: boolean } {
  const t = clamp(tMs, 0, LAB_DURATION_MS);

  if (action === "curler") {
    if (t <= 600) {
      return { position: CURLER_CONTACT_BALL, inFlight: false, visible: true };
    }
    if (t < 1150) {
      const u = (t - 600) / (1150 - 600);
      return {
        position: evaluateArcPoint(CURLER_CONTACT_BALL, CURLER_IMPACT_BALL, u, 3.4, 1.8),
        inFlight: true,
        visible: true,
      };
    }
    if (t < 1217) {
      return { position: CURLER_IMPACT_BALL, inFlight: false, visible: true };
    }
    if (t < 1727) {
      const u = (t - 1217) / (1727 - 1217);
      const drop = u * u;
      const bounce = u > 0.72 ? Math.sin(((u - 0.72) / 0.28) * Math.PI) * 0.22 : 0;
      return {
        position: {
          xM: lerp(CURLER_IMPACT_BALL.xM, CURLER_REST_BALL.xM, easeOutCubic(u)),
          yM: Math.max(0.11, lerp(CURLER_IMPACT_BALL.yM, CURLER_REST_BALL.yM, drop) + bounce),
          zM: lerp(CURLER_IMPACT_BALL.zM, CURLER_REST_BALL.zM, easeOutCubic(u)),
        },
        inFlight: false,
        visible: true,
      };
    }
    return { position: CURLER_REST_BALL, inFlight: false, visible: true };
  }

  // Bicycle kick ball choreography
  const contactEnd = reducedMotion ? 883 : 933;
  const impactEnd = reducedMotion ? 1216 : 1233;

  if (t < 150) {
    return { position: BICYCLE_CROSS_START, inFlight: false, visible: false };
  }
  if (t < 800) {
    const u = (t - 150) / (800 - 150);
    return {
      position: evaluateArcPoint(BICYCLE_CROSS_START, BICYCLE_CONTACT_BALL, u, 3.6, 0),
      inFlight: true,
      visible: true,
    };
  }
  if (t < contactEnd) {
    return { position: BICYCLE_CONTACT_BALL, inFlight: false, visible: true };
  }
  if (t < 1133) {
    const u = (t - contactEnd) / (1133 - contactEnd);
    return {
      position: evaluateArcPoint(BICYCLE_CONTACT_BALL, BICYCLE_IMPACT_BALL, u, 2.4, 0),
      inFlight: true,
      visible: true,
    };
  }
  if (t < impactEnd) {
    return { position: BICYCLE_IMPACT_BALL, inFlight: false, visible: true };
  }
  if (t < 1720) {
    const u = (t - impactEnd) / (1720 - impactEnd);
    const drop = u * u;
    const bounce = u > 0.75 ? Math.sin(((u - 0.75) / 0.25) * Math.PI) * 0.18 : 0;
    return {
      position: {
        xM: lerp(BICYCLE_IMPACT_BALL.xM, BICYCLE_REST_BALL.xM, easeOutCubic(u)),
        yM: Math.max(0.11, lerp(BICYCLE_IMPACT_BALL.yM, BICYCLE_REST_BALL.yM, drop) + bounce),
        zM: lerp(BICYCLE_IMPACT_BALL.zM, BICYCLE_REST_BALL.zM, easeOutCubic(u)),
      },
      inFlight: false,
      visible: true,
    };
  }
  return { position: BICYCLE_REST_BALL, inFlight: false, visible: true };
}

function evaluateKeeperAtTime(
  action: LabActionId,
  tMs: number,
  reducedMotion: boolean
): LabKeeperSample {
  const t = clamp(tMs, 0, LAB_DURATION_MS);

  if (action === "curler") {
    if (t < 420) {
      return {
        position: { xM: 0, yM: 0, zM: 0.9 },
        pose: "ready",
        diveKind: "high",
        diveLeft: false,
        poseClockMs: t,
      };
    }
    if (t < 640) {
      return {
        position: { xM: 0.12 * easeOutCubic((t - 420) / 220), yM: 0, zM: 0.9 },
        pose: "set",
        diveKind: "high",
        diveLeft: false,
        poseClockMs: t - 420,
      };
    }
    if (t < 1150) {
      const u = (t - 640) / (1150 - 640);
      const jump = Math.sin(Math.PI * clamp(u * 0.85, 0, 1)) * 1.05;
      return {
        position: {
          xM: lerp(0.12, 2.5, easeOutCubic(u)),
          yM: jump,
          zM: lerp(0.9, 0.7, u),
        },
        pose: "dive_high",
        diveKind: "high",
        diveLeft: false,
        poseClockMs: t - 640,
      };
    }
    if (t < 1360) {
      const u = (t - 1150) / 210;
      return {
        position: {
          xM: lerp(2.5, 2.85, u),
          yM: lerp(0.55, 0.08, u * u),
          zM: 0.7,
        },
        pose: "dive_fall",
        diveKind: "high",
        diveLeft: false,
        poseClockMs: t - 1150,
      };
    }
    if (t < 1600) {
      return {
        position: { xM: 2.9, yM: 0, zM: 0.7 },
        pose: "dive_land",
        diveKind: "high",
        diveLeft: false,
        poseClockMs: t - 1360,
      };
    }
    return {
      position: { xM: 2.9, yM: 0, zM: 0.7 },
      pose: "beaten",
      diveKind: "high",
      diveLeft: false,
      poseClockMs: t - 1600,
    };
  }

  // Bicycle keeper reaction
  const contactEnd = reducedMotion ? 883 : 933;
  if (t < 600) {
    const shift = easeInOutCubic(t / 600) * -0.4;
    return {
      position: { xM: shift, yM: 0, zM: 0.9 },
      pose: "ready",
      diveKind: "high",
      diveLeft: false,
      poseClockMs: t,
    };
  }
  if (t < contactEnd) {
    return {
      position: { xM: -0.4, yM: 0, zM: 0.9 },
      pose: "set",
      diveKind: "high",
      diveLeft: false,
      poseClockMs: t - 600,
    };
  }
  if (t < 1133) {
    const u = (t - contactEnd) / (1133 - contactEnd);
    const jump = Math.sin(Math.PI * clamp(u * 0.9, 0, 1)) * 0.95;
    return {
      position: {
        xM: lerp(-0.4, 1.85, easeOutCubic(u)),
        yM: jump,
        zM: lerp(0.9, 0.7, u),
      },
      pose: "dive_high",
      diveKind: "high",
      diveLeft: false,
      poseClockMs: t - contactEnd,
    };
  }
  if (t < 1360) {
    const u = (t - 1133) / (1360 - 1133);
    return {
      position: {
        xM: lerp(1.85, 2.2, u),
        yM: lerp(0.45, 0.06, u * u),
        zM: 0.7,
      },
      pose: "dive_fall",
      diveKind: "high",
      diveLeft: false,
      poseClockMs: t - 1133,
    };
  }
  if (t < 1600) {
    return {
      position: { xM: 2.25, yM: 0, zM: 0.7 },
      pose: "dive_land",
      diveKind: "high",
      diveLeft: false,
      poseClockMs: t - 1360,
    };
  }
  return {
    position: { xM: 2.25, yM: 0, zM: 0.7 },
    pose: "beaten",
    diveKind: "high",
    diveLeft: false,
    poseClockMs: t - 1600,
  };
}

function resolvePhaseLabel(action: LabActionId, t: number): string {
  if (action === "curler") {
    if (t < 200) return "Approach";
    if (t < 470) return "Plant & Windup";
    if (t < 550) return "Downswing Smear";
    if (t < 600) return "Contact IK";
    if (t < 1150) return "Wrap Follow";
    if (t < 1217) return "Impact Hold";
    if (t < 1450) return "Point Hop";
    return "Celebrate";
  }
  if (t < 560) return "Crouch Load";
  if (t < 800) return "Scissor Smear";
  if (t < 933) return "Overhead IK";
  if (t < 1133) return "Post-Strike Fall";
  if (t < 1233) return "Land Impact";
  if (t < 1650) return "Kip-Up Rise";
  return "Triumph";
}

/**
 * Evaluates the 14-bone skeletal rig pose at an arbitrary pose time `poseTimeMs`
 * using quaternion slerp with ease-in-out between authored keyframes.
 */
export function evaluatePoseAtTime(
  action: LabActionId,
  poseTimeMs: number,
  _skin: LabSkinId,
  reducedMotion = false
): LabRigPose {
  const t = clamp(poseTimeMs, 0, LAB_DURATION_MS);
  const kfs = action === "curler" ? CURLER_KEYFRAMES : BICYCLE_KEYFRAMES;

  let kfA = kfs[0]!;
  let kfB = kfs[kfs.length - 1]!;
  for (let i = 0; i < kfs.length - 1; i += 1) {
    const a = kfs[i]!;
    const b = kfs[i + 1]!;
    if (t >= a.tMs && t <= b.tMs) {
      kfA = a;
      kfB = b;
      break;
    }
  }

  const span = Math.max(1e-4, kfB.tMs - kfA.tMs);
  const u = kfA === kfB ? 0 : easeInOutCubic((t - kfA.tMs) / span);

  const rotations = {} as Record<LabBoneName, QuatTuple>;
  for (const bone of LAB_BONE_NAMES) {
    rotations[bone] = slerpQuat(kfA.rotations[bone], kfB.rotations[bone], u);
  }
  const pelvisDy = lerp(kfA.pelvisDy, kfB.pelvisDy, u);

  // Two-bone IK snap window around boot-to-ball contact
  let ikWeight = 0;
  let ikTarget: PitchPoint | null = null;
  if (action === "curler") {
    if (t >= 520 && t <= 630) {
      ikTarget = CURLER_CONTACT_BALL;
      if (t >= 550 && t <= 600) {
        ikWeight = 1;
      } else if (t < 550) {
        ikWeight = easeInOutCubic((t - 520) / 30);
      } else {
        ikWeight = 1 - easeInOutCubic((t - 600) / 30);
      }
    }
  } else {
    const contactEnd = reducedMotion ? 883 : 933;
    if (t >= 760 && t <= contactEnd + 40) {
      ikTarget = BICYCLE_CONTACT_BALL;
      if (t >= 800 && t <= contactEnd) {
        ikWeight = 1;
      } else if (t < 800) {
        ikWeight = easeInOutCubic((t - 760) / 40);
      } else {
        ikWeight = 1 - easeInOutCubic((t - contactEnd) / 40);
      }
    }
  }

  // Smear ribbon windows
  let smearActive = false;
  let smearStrength = 0;
  let smearPhase: LabRigPose["smearPhase"] = "none";
  if (action === "curler") {
    if (t >= 470 && t < 550) {
      smearActive = true;
      smearPhase = "downswing";
      smearStrength = Math.sin(clamp((t - 470) / 80, 0, 1) * Math.PI);
    } else if (t >= 600 && t <= 680) {
      smearActive = true;
      smearPhase = "wrap";
      smearStrength = 1 - clamp((t - 600) / 80, 0, 1);
    }
  } else if (t >= 720 && t <= 850) {
    smearActive = true;
    smearPhase = "scissor";
    smearStrength =
      t <= 800 ? clamp((t - 720) / 50, 0.35, 1) : 1 - clamp((t - 800) / 50, 0, 1);
  }

  const impactFlashActive =
    !reducedMotion && action === "bicycle" && t >= 900 && t <= 933;

  return {
    pelvisDy,
    rotations,
    ikWeight,
    ikTarget,
    smearActive,
    smearStrength,
    smearPhase,
    impactFlashActive,
    phaseLabel: resolvePhaseLabel(action, t),
  };
}

/**
 * Evaluates the complete shared choreography sample for both Option A and Option B panels.
 */
export function evaluateLabSample(state: LabPlaybackState): LabChoreographySample {
  const t = clamp(state.timeMs, 0, state.durationMs || LAB_DURATION_MS);
  const stepped = state.cadence === "stepped_12";
  const effectivePoseTimeMs = poseTime(t, state.action, stepped, state.reducedMotion);

  const groundPos = evaluateGroundPosAtTime(state.action, t);
  const camera = evaluateCameraAtTime(
    state.action,
    t,
    state.dollyCamera,
    state.reducedMotion
  );
  const pose = evaluatePoseAtTime(
    state.action,
    effectivePoseTimeMs,
    state.skin,
    state.reducedMotion
  );
  // Keep impactFlashActive synchronized with raw playback time t for bicycle 900..933ms
  const impactFlashAtRawTime =
    !state.reducedMotion && state.action === "bicycle" && t >= 900 && t <= 933;
  const poseWithFlash: LabRigPose =
    impactFlashAtRawTime !== pose.impactFlashActive
      ? { ...pose, impactFlashActive: impactFlashAtRawTime }
      : pose;

  const ballNow = evaluateBallPosAtTime(state.action, t, state.reducedMotion);
  const trailPoints3D: PitchPoint[] = [];
  if (ballNow.inFlight && !state.reducedMotion) {
    const sampleCount = state.action === "bicycle" ? 12 : 10;
    const stepMs = state.action === "bicycle" ? 14 : 18;
    for (let i = 1; i <= sampleCount; i += 1) {
      const prevT = t - i * stepMs;
      if (prevT < 0) break;
      const prevBall = evaluateBallPosAtTime(state.action, prevT, state.reducedMotion);
      if (!prevBall.inFlight) break;
      trailPoints3D.push(prevBall.position);
    }
  }

  let squashKind: "none" | "h" | "v" = "none";
  if (state.action === "curler") {
    if (t >= 550 && t < 615) squashKind = "h";
    else if (t >= 1150 && t < 1190) squashKind = "h";
  } else {
    if (t >= 800 && t < 860) squashKind = "h";
    else if (t >= 1133 && t < 1180) squashKind = "h";
  }

  const spinStep = Math.floor(t / (ballNow.inFlight ? 28 : 110)) % 8;
  const keeper = evaluateKeeperAtTime(state.action, t, state.reducedMotion);

  const impactAtMs = state.action === "curler" ? 1150 : 1133;
  const netImpact: LabNetImpactSpec = {
    triggered: t >= impactAtMs,
    impactAtMs,
    preset: state.action === "curler" ? "rip" : "blast",
    position: state.action === "curler" ? CURLER_IMPACT_BALL : BICYCLE_IMPACT_BALL,
    elapsedSinceImpactMs: Math.max(0, t - impactAtMs),
  };

  const contactSparkActive =
    state.action === "curler"
      ? t >= 550 && t <= 645
      : t >= 800 && t <= 933;

  return {
    action: state.action,
    skin: state.skin,
    timeMs: t,
    effectivePoseTimeMs,
    groundPos,
    camera,
    pose: poseWithFlash,
    ball: {
      position: ballNow.position,
      visible: ballNow.visible,
      spinStep,
      trailPoints3D,
      squashKind,
    },
    keeper,
    netImpact,
    contactSparkActive,
  };
}

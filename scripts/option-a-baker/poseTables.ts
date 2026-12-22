import {
  LAB_BONE_NAMES,
  eulerDegYXZToQuat,
  evaluatePoseAtTime,
  slerpQuat,
  type EulerDegTuple,
  type LabBoneName,
  type LabRigPose,
  type QuatTuple,
} from "../../src/prototypes/animation-lab/labChoreography";
import type { LabActionId, LabSkinId } from "../../src/prototypes/animation-lab/types";
import type {
  OptionAKeeperFrameId,
  OptionAStrikerFrameId,
} from "../../src/engine/stage/optionAFrameIds";
import type { NpcPassFrame } from "../../src/engine/stage/npcPass";
import type { NpcShootFrame } from "../../src/engine/stage/npcShoot";
import type { StrikerSmallOnlyFrame } from "../../src/engine/stage/strikerSmall";

export {
  OPTION_A_KEEPER_FRAME_IDS,
  OPTION_A_KEEPER_SMALL_BUCKET_FRAME_IDS,
  OPTION_A_STRIKER_FRAME_IDS,
  OPTION_A_UPRIGHT_NUMBER_FRAMES,
  getOptionAKeeperFrameClass,
  getOptionAStrikerFrameClass,
} from "../../src/engine/stage/optionAFrameIds";
export type {
  OptionAKeeperFrameId,
  OptionAStrikerFrameId,
} from "../../src/engine/stage/optionAFrameIds";

export type BoneEulerMap = Readonly<Partial<Record<LabBoneName, EulerDegTuple>>>;

export interface AuthoredPoseDef {
  readonly pelvisDy: number;
  readonly bones: BoneEulerMap;
}

export interface CrescentSpec {
  readonly pivot: "contact" | "anchor" | "forehead" | "glove_l" | "glove_r";
  readonly dx: number;
  readonly dy: number;
  readonly radius: number;
  readonly startDeg: number;
  readonly endDeg: number;
  readonly thickness: number;
  /** True when parameters were tuned at lab height (~96px) and should scale by 116/labH. */
  readonly scaleFromLab?: boolean;
  readonly behindOnly?: boolean;
}

/** Main-sheet frames plus the poses only `striker-small.png` has. */
export type StrikerBakeFrameId = OptionAStrikerFrameId | StrikerSmallOnlyFrame;

export interface StrikerFrameBakeSpec<Id extends StrikerBakeFrameId = OptionAStrikerFrameId> {
  readonly id: Id;
  readonly squash: readonly [dW: number, dH: number];
  readonly source:
    | { readonly kind: "lab"; readonly action: LabActionId; readonly tMs: number }
    | { readonly kind: "authored"; readonly pose: AuthoredPoseDef }
    | { readonly kind: "mirror"; readonly of: OptionAStrikerFrameId }
    | { readonly kind: "clean_of"; readonly of: OptionAStrikerFrameId };
  readonly contactProbe?: "boot_r" | "boot_l" | "forehead";
  /**
   * Revision-spec frames standing on the turf: the baker shifts the rig so its lowest sole
   * matches idle_0, so crouches never float or sink (flight / AIR frames keep their pose).
   */
  readonly ground?: true;
  readonly smear?:
    | {
        readonly kind: "lab_times";
        readonly action: LabActionId;
        readonly nearMs: number;
        readonly farMs: number;
        readonly crescents: readonly CrescentSpec[];
      }
    | {
        readonly kind: "slerp_prev";
        readonly prevFrameId: OptionAStrikerFrameId;
        readonly crescents: readonly CrescentSpec[];
      };
}

export interface KeeperFrameBakeSpec {
  readonly id: OptionAKeeperFrameId;
  readonly source:
    | { readonly kind: "authored"; readonly pose: AuthoredPoseDef }
    | { readonly kind: "pixel_mirror"; readonly of: OptionAKeeperFrameId };
  readonly crescent?: CrescentSpec;
  /**
   * Bake placement: `center` centers a horizontal body on the anchor; `lying` also grounds its
   * lowest pixel 2 px above the anchor (land_slide rule); `feet` grounds the lowest pixel on
   * ready_0's lowest row (new standing / kneeling frames).
   */
  readonly placement?: "center" | "lying" | "feet";
}

/**
 * Parses a revision-spec pose row:
 * `pDy | pelvis spine chest head | uaL faL uaR faR | thL shL ftL | thR shR ftR`.
 * A bone is `x,y,z` (Euler YXZ degrees) or a single number meaning `[n,0,0]`.
 */
export function parsePoseRow(row: string): AuthoredPoseDef {
  const groups = row.split("|").map((g) => g.trim());
  if (groups.length !== 5) throw new Error(`Pose row needs 5 groups: ${row}`);
  const bone = (tok: string): EulerDegTuple => {
    const parts = tok.split(",").map(Number);
    if (parts.some((n) => Number.isNaN(n))) throw new Error(`Bad bone token "${tok}" in ${row}`);
    if (parts.length === 1) return [parts[0]!, 0, 0];
    if (parts.length === 3) return [parts[0]!, parts[1]!, parts[2]!];
    throw new Error(`Bad bone token "${tok}" in ${row}`);
  };
  const tokens = (g: string, n: number) => {
    const out = g.split(/\s+/).filter(Boolean).map(bone);
    if (out.length !== n) throw new Error(`Expected ${n} bones in "${g}" (${row})`);
    return out;
  };
  const pDy = Number(groups[0]);
  const [pelvis, spine, chest, head] = tokens(groups[1]!, 4);
  const [upperArmL, foreArmL, upperArmR, foreArmR] = tokens(groups[2]!, 4);
  const [thighL, shinL, footL] = tokens(groups[3]!, 3);
  const [thighR, shinR, footR] = tokens(groups[4]!, 3);
  return makePose(
    pDy,
    pelvis!, spine!, chest!, head!,
    upperArmL!, foreArmL!, upperArmR!, foreArmR!,
    thighL!, shinL!, footL!,
    thighR!, shinR!, footR!
  );
}

function withBones(def: AuthoredPoseDef, bones: BoneEulerMap): AuthoredPoseDef {
  return { pelvisDy: def.pelvisDy, bones: { ...def.bones, ...bones } };
}

function makePose(
  pelvisDy: number,
  pelvis: EulerDegTuple,
  spine: EulerDegTuple,
  chest: EulerDegTuple,
  head: EulerDegTuple,
  upperArmL: EulerDegTuple,
  foreArmL: EulerDegTuple,
  upperArmR: EulerDegTuple,
  foreArmR: EulerDegTuple,
  thighL: EulerDegTuple,
  shinL: EulerDegTuple,
  footL: EulerDegTuple,
  thighR: EulerDegTuple,
  shinR: EulerDegTuple,
  footR: EulerDegTuple
): AuthoredPoseDef {
  return {
    pelvisDy,
    bones: {
      pelvis,
      spine,
      chest,
      head,
      upperArmL,
      foreArmL,
      upperArmR,
      foreArmR,
      thighL,
      shinL,
      footL,
      thighR,
      shinR,
      footR,
    },
  };
}

const IDENTITY_QUAT: QuatTuple = [0, 0, 0, 1];

export function authoredToRigPose(def: AuthoredPoseDef): LabRigPose {
  const rotations = {} as Record<LabBoneName, QuatTuple>;
  for (const name of LAB_BONE_NAMES) {
    const euler = def.bones[name];
    rotations[name] = euler ? eulerDegYXZToQuat(euler) : IDENTITY_QUAT;
  }
  return {
    pelvisDy: def.pelvisDy,
    rotations,
    ikWeight: 0,
    ikTarget: null,
    smearActive: false,
    smearStrength: 0,
    smearPhase: "none",
    impactFlashActive: false,
    phaseLabel: "Bake",
  };
}

function mirrorQuatYZ(q: QuatTuple): QuatTuple {
  // Mirroring across YZ plane negates Y and Z rotations: [qx, -qy, -qz, qw]
  return [q[0], -q[1], -q[2], q[3]];
}

export function mirrorRigPose(pose: LabRigPose): LabRigPose {
  const swap: Readonly<Record<LabBoneName, LabBoneName>> = {
    pelvis: "pelvis",
    spine: "spine",
    chest: "chest",
    head: "head",
    upperArmL: "upperArmR",
    upperArmR: "upperArmL",
    foreArmL: "foreArmR",
    foreArmR: "foreArmL",
    thighL: "thighR",
    thighR: "thighL",
    shinL: "shinR",
    shinR: "shinL",
    footL: "footR",
    footR: "footL",
  };
  const rotations = {} as Record<LabBoneName, QuatTuple>;
  for (const name of LAB_BONE_NAMES) {
    rotations[name] = mirrorQuatYZ(pose.rotations[swap[name]]);
  }
  return {
    ...pose,
    rotations,
    ikWeight: 0,
    ikTarget: null,
  };
}

export function slerpRigPoses(a: LabRigPose, b: LabRigPose, u: number): LabRigPose {
  const rotations = {} as Record<LabBoneName, QuatTuple>;
  for (const name of LAB_BONE_NAMES) {
    rotations[name] = slerpQuat(a.rotations[name], b.rotations[name], u);
  }
  return {
    pelvisDy: a.pelvisDy + (b.pelvisDy - a.pelvisDy) * u,
    rotations,
    ikWeight: 0,
    ikTarget: null,
    smearActive: false,
    smearStrength: 0,
    smearPhase: "none",
    impactFlashActive: false,
    phaseLabel: "Ghost",
  };
}

/**
 * Striker & Bear inventory: the 39 frames of docs/pb04-option-a-keyframes-spec.md §3 plus the
 * 36 frames and 2 re-authored jog frames of docs/pb04-animation-revision-spec.md §E.1 (75 total).
 */
export const STRIKER_BAKE_SPECS: readonly StrikerFrameBakeSpec[] = [
  {
    id: "idle_0",
    squash: [0, 0],
    source: {
      kind: "authored",
      pose: makePose(
        -0.04,
        [-4, 0, 0], [-8, 0, 0], [-4, 0, 0], [6, 0, 0],
        [-6, 0, -14], [30, 0, 0], [-6, 0, 14], [30, 0, 0],
        [12, 0, -6], [-22, 0, 0], [8, 0, 0],
        [12, 0, 6], [-22, 0, 0], [8, 0, 0]
      ),
    },
  },
  {
    id: "idle_1",
    squash: [1, -1],
    source: {
      kind: "authored",
      pose: makePose(
        -0.06,
        [-4, 0, 0], [-10, 0, 0], [-4, 0, 0], [8, 0, 0],
        [-6, 0, -14], [32, 0, 0], [-6, 0, 14], [32, 0, 0],
        [14, 0, -6], [-26, 0, 0], [9, 0, 0],
        [14, 0, 6], [-26, 0, 0], [9, 0, 0]
      ),
    },
  },
  // §E.1 re-authored jog: heel kick, elbow abduction, pelvis roll (frontal-plane readable).
  {
    id: "run_0",
    squash: [1, -1],
    ground: true,
    source: {
      kind: "authored",
      pose: parsePoseRow("-0.03 | -5,0,-3 -10 -4 8 | -34,0,-20 70 34,0,20 70 | 8,0,-3 -16 4 | -20,0,4 -80 -14"),
    },
  },
  {
    id: "run_1",
    squash: [0, 0],
    ground: true,
    source: {
      kind: "authored",
      pose: parsePoseRow("0 | -5 -10 -4 8 | 0,0,-18 70 0,0,18 70 | -24,0,-4 -70 -10 | 30,0,4 -50 0"),
    },
  },
  {
    id: "run_2",
    squash: [1, -1],
    ground: true,
    source: { kind: "mirror", of: "run_0" },
  },
  {
    id: "run_3",
    squash: [0, 0],
    ground: true,
    source: { kind: "mirror", of: "run_1" },
  },
  {
    id: "windup_34",
    squash: [2, -3],
    source: { kind: "lab", action: "curler", tMs: 420 },
  },
  {
    id: "smear_instep",
    squash: [0, 0],
    source: { kind: "lab", action: "curler", tMs: 500 },
    contactProbe: "boot_r",
    smear: {
      kind: "lab_times",
      action: "curler",
      nearMs: 474,
      farMs: 444,
      crescents: [
        { pivot: "contact", dx: -4, dy: -4, radius: 22, startDeg: -40, endDeg: 125, thickness: 4, scaleFromLab: true },
        { pivot: "contact", dx: -2, dy: -6, radius: 16, startDeg: -25, endDeg: 110, thickness: 2, scaleFromLab: true },
      ],
    },
  },
  {
    id: "contact_instep",
    squash: [0, 0],
    source: { kind: "lab", action: "curler", tMs: 550 },
    contactProbe: "boot_r",
  },
  {
    id: "wrap_follow",
    squash: [0, 0],
    source: { kind: "lab", action: "curler", tMs: 750 },
  },
  {
    id: "sidefoot_contact",
    squash: [0, 0],
    contactProbe: "boot_r",
    source: {
      kind: "authored",
      pose: makePose(
        -0.05,
        [-2, 14, 6], [-6, 6, 4], [-4, 8, 2], [14, -6, 0],
        [8, 0, -40], [24, 0, 0], [-16, 0, 36], [30, 0, 0],
        [10, -4, -10], [-20, 0, 0], [6, 0, 0],
        [30, -40, -6], [-18, 0, 0], [0, -60, 0]
      ),
    },
  },
  {
    id: "sidefoot_follow",
    squash: [0, 0],
    source: {
      kind: "authored",
      pose: makePose(
        -0.02,
        [0, 18, 6], [-4, 8, 4], [-2, 10, 2], [10, -8, 0],
        [10, 0, -34], [24, 0, 0], [-10, 0, 30], [30, 0, 0],
        [6, -4, -8], [-16, 0, 0], [4, 0, 0],
        [44, -36, -10], [-10, 0, 0], [0, -56, 0]
      ),
    },
  },
  {
    id: "trivela_windup",
    squash: [2, -3],
    source: {
      kind: "authored",
      pose: makePose(
        -0.1,
        [-6, 16, -8], [-12, 8, -4], [-8, 12, -2], [14, -20, 4],
        [-30, 0, -40], [40, 0, 0], [20, 0, 56], [28, 0, 0],
        [22, -6, 8], [-30, 0, 0], [8, 0, 0],
        [-50, 12, -6], [-70, 0, 0], [-20, 0, 0]
      ),
    },
  },
  {
    id: "trivela_smear",
    squash: [0, 0],
    contactProbe: "boot_r",
    source: {
      kind: "authored",
      pose: makePose(
        -0.06,
        [-2, -6, -14], [-6, -6, -10], [-4, -8, -6], [8, 10, 10],
        [-20, 0, -50], [32, 0, 0], [12, 0, 70], [20, 0, 0],
        [16, 6, 14], [-22, 0, 0], [6, 0, 0],
        [26, -4, -10], [-40, 0, 0], [-20, 40, 0]
      ),
    },
    smear: {
      kind: "slerp_prev",
      prevFrameId: "trivela_windup",
      crescents: [
        { pivot: "contact", dx: 4, dy: -4, radius: 22, startDeg: 55, endDeg: 220, thickness: 4 },
        { pivot: "contact", dx: 2, dy: -6, radius: 16, startDeg: 70, endDeg: 205, thickness: 2 },
      ],
    },
  },
  {
    id: "trivela_follow",
    squash: [0, 0],
    source: {
      kind: "authored",
      pose: makePose(
        0.0,
        [4, -26, -14], [4, -14, -8], [4, -18, -6], [8, 30, 8],
        [-10, 0, -62], [24, 0, 0], [10, 0, 76], [22, 0, 0],
        [6, 10, 10], [-12, 0, 0], [-6, 0, 0],
        [50, -10, 24], [-14, 0, 0], [-30, 44, 0]
      ),
    },
  },
  {
    id: "rabona_cross_smear",
    squash: [1, -2],
    contactProbe: "boot_r",
    source: {
      kind: "authored",
      pose: makePose(
        -0.08,
        [-4, -18, -6], [-10, -8, -4], [-6, -12, -2], [12, 22, 0],
        [30, 0, -60], [30, 0, 0], [-20, 0, 48], [36, 0, 0],
        [18, 4, -6], [-24, 0, 0], [6, 0, 0],
        [10, -10, -38], [-58, 0, 0], [-20, 0, 0]
      ),
    },
    smear: {
      kind: "slerp_prev",
      prevFrameId: "rabona_cross_load",
      crescents: [
        { pivot: "contact", dx: 0, dy: -2, radius: 20, startDeg: 160, endDeg: 20, thickness: 4, behindOnly: true },
      ],
    },
  },
  {
    id: "rabona_follow",
    squash: [0, 0],
    source: {
      kind: "authored",
      pose: makePose(
        0.0,
        [2, -30, -8], [0, -14, -4], [2, -16, -2], [6, 34, 0],
        [40, 0, -70], [24, 0, 0], [-10, 0, 56], [30, 0, 0],
        [10, 6, -4], [-18, 0, 0], [4, 0, 0],
        [48, -8, -44], [-16, 0, 0], [-26, 0, 0]
      ),
    },
  },
  {
    id: "chest_control",
    squash: [0, -1],
    source: {
      kind: "authored",
      pose: makePose(
        -0.02,
        [6, 0, 0], [14, 0, 0], [16, 0, 0], [-8, 0, 0],
        [30, 0, -50], [30, 0, 0], [30, 0, 50], [30, 0, 0],
        [8, 0, -6], [-18, 0, 0], [6, 0, 0],
        [10, 0, 6], [-20, 0, 0], [6, 0, 0]
      ),
    },
  },
  {
    id: "volley_smear",
    squash: [0, 0],
    contactProbe: "boot_r",
    source: {
      kind: "authored",
      pose: makePose(
        0.0,
        [4, 10, 24], [-2, 8, 16], [0, 10, 10], [8, -14, -12],
        [20, 0, -82], [20, 0, 0], [-10, 0, 60], [30, 0, 0],
        [10, -6, -18], [-20, 0, 0], [4, 0, 0],
        [58, 10, 34], [-30, 0, 0], [-24, 0, 0]
      ),
    },
    smear: {
      kind: "slerp_prev",
      prevFrameId: "chest_control",
      crescents: [
        { pivot: "contact", dx: -4, dy: -2, radius: 24, startDeg: -60, endDeg: 90, thickness: 4 },
        { pivot: "contact", dx: -2, dy: -4, radius: 17, startDeg: -45, endDeg: 75, thickness: 2 },
      ],
    },
  },
  {
    id: "volley_follow",
    squash: [0, 0],
    source: {
      kind: "authored",
      pose: makePose(
        0.0,
        [10, 30, 30], [10, 14, 18], [10, 18, 12], [4, -30, -14],
        [24, 0, -86], [18, 0, 0], [-4, 0, 64], [26, 0, 0],
        [4, -10, -20], [-14, 0, 0], [-6, 0, 0],
        [82, 22, 10], [-8, 0, 0], [-30, 0, 0]
      ),
    },
  },
  {
    id: "lean_back_strike",
    squash: [0, 0],
    contactProbe: "boot_r",
    source: {
      kind: "authored",
      pose: makePose(
        -0.02,
        [14, 10, 10], [18, 6, 6], [16, 8, 4], [-10, -10, -6],
        [40, 0, -70], [24, 0, 0], [30, 0, 60], [24, 0, 0],
        [10, -4, -12], [-22, 0, 0], [6, 0, 0],
        [74, 10, -8], [-6, 0, 0], [-34, 10, 0]
      ),
    },
  },
  {
    id: "header_launch",
    squash: [2, -3],
    source: {
      kind: "authored",
      pose: makePose(
        -0.12,
        [-24, -8, 0], [-20, 0, 0], [-14, 0, 0], [26, 0, 0],
        [-40, 0, -20], [40, 0, 0], [-40, 0, 20], [40, 0, 0],
        [40, 0, -6], [-70, 0, 0], [20, 0, 0],
        [-10, 0, 6], [-50, 0, 0], [-10, 0, 0]
      ),
    },
  },
  {
    id: "header_strike_smear",
    squash: [0, 0],
    contactProbe: "forehead",
    source: {
      kind: "authored",
      pose: makePose(
        -0.54,
        [-78, -6, -10], [-6, 0, 0], [-4, 0, 0], [60, 0, 0],
        [150, 0, -30], [10, 0, 0], [150, 0, 30], [10, 0, 0],
        [-8, 0, -8], [-20, 0, 0], [-30, 0, 0],
        [-14, 0, 8], [-30, 0, 0], [-30, 0, 0]
      ),
    },
    smear: {
      kind: "slerp_prev",
      prevFrameId: "header_launch",
      crescents: [
        { pivot: "forehead", dx: 0, dy: 0, radius: 18, startDeg: -120, endDeg: 0, thickness: 3 },
      ],
    },
  },
  {
    id: "bicycle_load",
    squash: [2, -4],
    source: { kind: "lab", action: "bicycle", tMs: 450 },
  },
  {
    id: "bicycle_smear",
    squash: [0, 0],
    source: { kind: "lab", action: "bicycle", tMs: 720 },
    smear: {
      kind: "lab_times",
      action: "bicycle",
      nearMs: 686,
      farMs: 652,
      crescents: [
        { pivot: "anchor", dx: 0, dy: -64, radius: 34, startDeg: -150, endDeg: -15, thickness: 4, scaleFromLab: true },
        { pivot: "anchor", dx: 4, dy: -58, radius: 26, startDeg: 20, endDeg: 155, thickness: 3, scaleFromLab: true },
      ],
    },
  },
  {
    id: "bicycle_contact",
    squash: [0, 0],
    contactProbe: "boot_r",
    source: { kind: "lab", action: "bicycle", tMs: 800 },
  },
  {
    id: "bicycle_land",
    squash: [0, 0],
    source: { kind: "lab", action: "bicycle", tMs: 1133 },
  },
  {
    id: "celebrate_jump",
    squash: [-2, 3],
    source: {
      kind: "authored",
      pose: makePose(
        0.0,
        [4, 0, 0], [6, 0, 0], [6, 0, 0], [-14, 0, 0],
        [164, 0, -24], [10, 0, 0], [164, 0, 24], [10, 0, 0],
        [-6, 0, -6], [-50, 0, 0], [-20, 0, 0],
        [20, 0, 6], [-80, 0, 0], [-10, 0, 0]
      ),
    },
  },
  {
    id: "celebrate_point",
    squash: [0, 0],
    source: {
      kind: "authored",
      pose: makePose(
        0.0,
        [0, 180, 0], [4, 0, 0], [6, 0, 0], [-16, 0, 0],
        [-10, 0, -20], [20, 0, 0], [170, 0, 14], [0, 0, 0],
        [4, 0, -6], [-6, 0, 0], [2, 0, 0],
        [4, 0, 6], [-6, 0, 0], [2, 0, 0]
      ),
    },
  },
  {
    id: "swagger_0",
    squash: [0, 0],
    source: {
      kind: "authored",
      pose: makePose(
        0.0,
        [0, 180, 0], [-2, 0, 0], [0, 0, 0], [-6, 0, 0],
        [12, 0, -10], [20, 0, 0], [-12, 0, 10], [20, 0, 0],
        [16, 0, -4], [-10, 0, 0], [4, 0, 0],
        [-12, 0, 4], [-24, 0, 0], [-6, 0, 0]
      ),
    },
  },
  {
    id: "swagger_1",
    squash: [0, 0],
    source: { kind: "mirror", of: "swagger_0" },
  },
  {
    id: "dejected_slump",
    squash: [1, -2],
    source: {
      kind: "authored",
      pose: makePose(
        -0.06,
        [0, 180, 0], [-18, 0, 0], [-14, 0, 0], [30, 0, 0],
        [-4, 0, -6], [6, 0, 0], [-4, 0, 6], [6, 0, 0],
        [6, 0, -4], [-14, 0, 0], [6, 0, 0],
        [6, 0, 4], [-14, 0, 0], [6, 0, 0]
      ),
    },
  },
  {
    id: "dejected_hands_head",
    squash: [0, 0],
    source: {
      kind: "authored",
      pose: makePose(
        0.0,
        [0, 180, 0], [6, 0, 0], [8, 0, 0], [-20, 0, 0],
        [150, 0, -60], [110, 0, 0], [150, 0, 60], [110, 0, 0],
        [2, 0, -4], [-4, 0, 0], [2, 0, 0],
        [2, 0, 4], [-4, 0, 0], [2, 0, 0]
      ),
    },
  },
  // 33..38 auto _clean siblings (same pose, skip ghosts & crescents)
  { id: "smear_instep_clean", squash: [0, 0], source: { kind: "clean_of", of: "smear_instep" }, contactProbe: "boot_r" },
  { id: "trivela_smear_clean", squash: [0, 0], source: { kind: "clean_of", of: "trivela_smear" }, contactProbe: "boot_r" },
  { id: "rabona_cross_smear_clean", squash: [1, -2], source: { kind: "clean_of", of: "rabona_cross_smear" }, contactProbe: "boot_r" },
  { id: "volley_smear_clean", squash: [0, 0], source: { kind: "clean_of", of: "volley_smear" }, contactProbe: "boot_r" },
  { id: "header_strike_smear_clean", squash: [0, 0], source: { kind: "clean_of", of: "header_strike_smear" }, contactProbe: "forehead" },
  { id: "bicycle_smear_clean", squash: [0, 0], source: { kind: "clean_of", of: "bicycle_smear" } },
  // ---- Revision spec §E.1: 36 new frames (both bodies) -------------------------------------
  { id: "sprint_0", squash: [1, -2], ground: true, source: { kind: "authored", pose: parsePoseRow("-0.04 | -10,0,-4 -16 -8 14 | -50,0,-24 70 50,0,20 90 | 10,0,-4 -20 6 | -30,0,6 -115 -20") } },
  { id: "sprint_1", squash: [-1, 2], source: { kind: "authored", pose: parsePoseRow("0 | -10 -16 -8 14 | 10,0,-18 80 -10,0,18 80 | -40,0,-4 -90 -10 | 50,0,4 -80 0") } },
  { id: "sprint_2", squash: [1, -2], ground: true, source: { kind: "mirror", of: "sprint_0" } },
  { id: "sprint_3", squash: [-1, 2], source: { kind: "mirror", of: "sprint_1" } },
  { id: "walk_0", squash: [0, 0], ground: true, source: { kind: "authored", pose: parsePoseRow("0 | 0,0,-2 -2 0 4 | -16,0,-10 20 16,0,10 20 | 18,0,-2 -6 10 | -16,0,2 -24 -20") } },
  { id: "walk_1", squash: [0, 0], ground: true, source: { kind: "authored", pose: parsePoseRow("0 | 0,0,2 0 4 4 | 0,0,-10 16 0,0,10 16 | 0,0,-2 -4 0 | 14,0,2 -44 -6") } },
  { id: "walk_2", squash: [0, 0], ground: true, source: { kind: "mirror", of: "walk_0" } },
  { id: "walk_3", squash: [0, 0], ground: true, source: { kind: "mirror", of: "walk_1" } },
  { id: "chop_0", squash: [1, -2], ground: true, source: { kind: "authored", pose: parsePoseRow("-0.08 | -6,0,4 -12,0,6 -6 10 | -10,0,-34 40 10,0,34 40 | 24,0,-6 -40 10 | 4,0,6 -36 -6") } },
  { id: "chop_1", squash: [1, -2], ground: true, source: { kind: "mirror", of: "chop_0" } },
  { id: "poach_ready", squash: [0, 0], ground: true, source: { kind: "authored", pose: parsePoseRow("-0.07 | -8 -12 -6 -6 | -6,0,-30 40 -6,0,30 40 | 22,0,-10 -38 14 | 18,0,10 -34 14") } },
  { id: "dart_lunge", squash: [0, 0], ground: true, source: { kind: "authored", pose: parsePoseRow("-0.10 | -10,-10,8 -8,0,6 -4,0,4 6,0,-6 | -20,0,-60 30 30,0,40 20 | 30,0,-6 -30 10 | -20,0,30 -40 -10") } },
  { id: "knuckle_stance", squash: [0, 0], ground: true, source: { kind: "authored", pose: parsePoseRow("-0.02 | 0 2 4 -4 | 0,0,-18 10 0,0,18 10 | 0,0,-18 -2 0 | 0,0,18 -2 0") } },
  { id: "look_up", squash: [0, 0], ground: true, source: { kind: "authored", pose: parsePoseRow("0 | 0 0 4 -22 | -4,0,-12 14 -4,0,12 14 | 2,0,-6 -4 0 | 10,0,6 -14 6") } },
  { id: "charge_crouch", squash: [2, -4], ground: true, source: { kind: "authored", pose: parsePoseRow("-0.22 | -20 -20 -10 20 | -70,0,-20 20 -70,0,20 20 | 50,0,-10 -90 20 | 30,0,10 -80 10") } },
  { id: "cut_drag", squash: [0, 0], ground: true, source: { kind: "authored", pose: parsePoseRow("-0.04 | -4,-10,-6 -6,0,-4 -2 8 | 0,0,-40 30 10,0,30 30 | 6,0,-6 -20 6 | 20,-20,-20 -30 30") } },
  { id: "backswing_power", squash: [2, -3], ground: true, source: { kind: "authored", pose: parsePoseRow("-0.06 | -6,-14,-6 -12,-6,-4 -6,-6,0 10,6,0 | 20,0,-70 20 -40,0,40 30 | 16,0,-8 -24 10 | -40,0,10 -120 -30") } },
  { id: "bound_air", squash: [0, 0], source: { kind: "authored", pose: parsePoseRow("0 | -12 -14 -6 12 | 30,0,-40 40 -30,0,40 40 | 40,0,-4 -60 0 | -36,0,6 -70 -10") } },
  { id: "stab_cock", squash: [0, 0], ground: true, source: { kind: "authored", pose: parsePoseRow("-0.03 | -4,-6,-2 -8 -4 8 | 0,0,-44 30 -10,0,30 30 | 10,0,-6 -16 6 | -12,0,6 -90 -20") } },
  { id: "rabona_cross_load", squash: [0, 0], ground: true, source: { kind: "authored", pose: parsePoseRow("-0.06 | -4,20,-4 -8,10,-2 -6,12,0 12,-20,0 | 10,0,-60 30 20,0,50 30 | 14,4,-4 -20 6 | -20,-14,-30 -90 -20") } },
  { id: "hurry_lean_back", squash: [0, 0], ground: true, source: { kind: "authored", pose: parsePoseRow("-0.02 | 10 14 8 -10 | 40,0,-60 30 20,0,70 40 | 20,0,-4 -20 8 | -20,0,4 -70 -10") } },
  {
    id: "laces_smear",
    squash: [0, 0],
    ground: true,
    contactProbe: "boot_r",
    source: { kind: "authored", pose: parsePoseRow("-0.06 | -8,-10,-6 -14,-4,-4 -8,-4,0 12,4,0 | 20,0,-80 20 -20,0,50 30 | 10,0,-8 -20 6 | 20,0,4 -60 -40") },
    smear: {
      kind: "slerp_prev",
      prevFrameId: "backswing_power",
      // Spec r20 / -20..120°, lifted 8 px so the lower arc keeps the 2 px clip guard.
      crescents: [{ pivot: "contact", dx: 0, dy: -8, radius: 18, startDeg: -20, endDeg: 120, thickness: 4 }],
    },
  },
  { id: "laces_smear_clean", squash: [0, 0], ground: true, contactProbe: "boot_r", source: { kind: "clean_of", of: "laces_smear" } },
  { id: "laces_contact", squash: [0, 0], ground: true, contactProbe: "boot_r", source: { kind: "authored", pose: parsePoseRow("-0.05 | -10,-8,-4 -16,-4,-2 -8,-4,0 14,4,0 | 20,0,-84 16 -24,0,56 30 | 8,0,-8 -18 6 | 40,0,2 -20 -50") } },
  { id: "laces_follow", squash: [0, 0], ground: true, source: { kind: "authored", pose: parsePoseRow("-0.04 | -12,-6,0 -14 -6 12 | 30,0,-70 20 -30,0,60 20 | -40,0,-4 -80 -20 | 14,0,4 -20 6") } },
  { id: "stab_contact", squash: [0, 0], ground: true, contactProbe: "boot_r", source: { kind: "authored", pose: parsePoseRow("-0.04 | -6,-6,-2 -10 -6 10 | 0,0,-50 30 -10,0,36 30 | 10,0,-6 -16 6 | 26,0,4 -30 -30") } },
  { id: "stab_follow", squash: [0, 0], ground: true, source: { kind: "authored", pose: parsePoseRow("-0.02 | -4,-4,0 -6 -2 8 | 0,0,-36 30 0,0,28 30 | 6,0,-6 -12 4 | 30,0,4 -50 -10") } },
  { id: "knuckle_contact", squash: [0, 0], ground: true, contactProbe: "boot_r", source: { kind: "authored", pose: parsePoseRow("-0.03 | 0 -2 0 10 | -10,0,-50 20 -10,0,50 20 | 8,0,-8 -10 6 | 34,0,0 -8 -50") } },
  { id: "knuckle_freeze", squash: [0, 0], ground: true, source: { kind: "authored", pose: parsePoseRow("-0.02 | 4 4 4 0 | 0,0,-70 10 0,0,70 10 | 4,0,-8 -8 4 | 40,0,2 -6 -40") } },
  { id: "chip_contact", squash: [0, 0], ground: true, contactProbe: "boot_r", source: { kind: "authored", pose: parsePoseRow("-0.05 | 6,-6,-2 8 4 4 | 10,0,-56 30 0,0,44 30 | 12,0,-6 -20 8 | 22,0,4 -34 10") } },
  { id: "chip_follow", squash: [0, 0], ground: true, source: { kind: "authored", pose: parsePoseRow("0 | 6 6 4 -18 | 0,0,-36 20 0,0,30 20 | 6,0,-6 -8 4 | 44,0,4 -20 6") } },
  { id: "touch_round", squash: [0, 0], ground: true, contactProbe: "boot_r", source: { kind: "authored", pose: parsePoseRow("-0.05 | -4,10,-8 -6,6,-6 -4,4,-2 8,-6,4 | 0,0,-46 30 10,0,30 30 | 8,0,-8 -18 6 | 10,30,20 -24 0,-40,0") } },
  { id: "carry_tap", squash: [0, 0], ground: true, source: { kind: "authored", pose: parsePoseRow("-0.02 | -5,-6,0 -10 -4 10 | 30,0,-22 60 -30,0,22 60 | -20,0,-4 -70 -10 | 20,-30,4 -20 0,60,0") } },
  { id: "sole_roll", squash: [0, 0], ground: true, source: { kind: "authored", pose: parsePoseRow("0 | 0 2 6 -8 | 0,0,-30 20 0,0,60 10 | 0,0,-4 -2 0 | 24,0,4 -40 30") } },
  { id: "toe_tap", squash: [0, 0], ground: true, contactProbe: "boot_r", source: { kind: "authored", pose: parsePoseRow("0 | 2 2 6 -10 | 0,0,-30 20 60,0,40 30 | 0,0,-4 -2 0 | 30,0,4 -20 -20") } },
  { id: "bicycle_shift", squash: [0, 0], source: { kind: "lab", action: "bicycle", tMs: 250 } },
];

/**
 * Poses of #3 "The Wait" (`striker-small.png` only: the 116 px sheets must not change). Yaw 180 faces
 * the camera; seen from the front the foot on the ball is his left, on the right of the screen.
 */
const waitPose = (id: StrikerSmallOnlyFrame, row: string): StrikerFrameBakeSpec<StrikerSmallOnlyFrame> =>
  ({ id, squash: [0, 0], ground: true, source: { kind: "authored", pose: parsePoseRow(row) } });
export const STRIKER_SMALL_POSE_SPECS: readonly StrikerFrameBakeSpec<StrikerSmallOnlyFrame>[] = [
  waitPose("line_brake", "-0.06 | 8,0,-3 6 2 4 | 20,0,-48 44 16,0,52 44 | 26,0,-6 -34 12 | 30,0,8 -78 20"),
  waitPose("sole_stop", "-0.03 | -2,0,-3 -4 0 10 | 0,0,-40 30 0,0,44 30 | 4,0,-5 -10 4 | 45,0,16 -63 20"),
  waitPose("turn_back", "-0.03 | -3,34,0 -4 -2 0,-10,0 | -14,0,-34 40 14,0,34 36 | 8,0,-6 -14 6 | 42,0,16 -62 20"),
  waitPose("turn_side", "-0.03 | -4,90,0 -4 -2 0,-30,0 | -30,0,-20 50 30,0,20 40 | 14,0,-4 -20 6 | 0,0,6 -52 6"),
  waitPose("turn_front", "-0.02 | -1,142,-2 0 0 -2,-16,0 | -26,0,-38 72 -20,0,38 72 | 44,0,-34 -66 20 | 0,0,5 -6 2"),
  waitPose("line_wait", "0 | 0,180,-3 2 2 -6,0,4 | -10,0,-56 30,0,92 -10,0,56 30,0,-92 | 58,0,-14 -78 20 | 0,0,5 -2 0"),
  waitPose("line_glance", "0 | 0,176,-5 2 3 -4,-34,3 | -10,0,-56 30,0,92 -10,0,56 30,0,-92 | 56,0,-15 -76 20 | 0,0,7 -2 0"),
  waitPose("line_shrug_rise", "0 | 0,180,-3 3 3 -8,0,6 | -14,0,-42 40,0,-44 -14,0,42 40,0,44 | 58,0,-14 -78 20 | 0,0,5 -2 0"),
  waitPose("line_shrug", "0 | 0,180,-3 4 4 -10,0,8 | 0,0,-34 0,0,-84 0,0,34 0,0,84 | 58,0,-14 -78 20 | 0,0,5 -2 0"),
  waitPose("heel_load", "-0.03 | 4,180,-3 4 2 -4,-14,0 | -10,0,-46 30 -20,0,40 30 | 76,0,-12 -56 16 | 4,0,5 -10 4"),
  waitPose("heel_hit", "-0.04 | -8,180,0 -6 -2 10,-20,0 | 20,0,-52 24 -26,0,40 30 | -8,0,-12 -46 -10 | 10,0,5 -18 8"),
  waitPose("heel_follow", "-0.05 | -12,180,0 -10 -4 12,-20,0 | 20,0,-60 24 -30,0,46 30 | -30,0,-10 -66 -20 | 12,0,5 -20 8"),
  waitPose("arms_rise", "-0.01 | -2,180,0 2 4 -8 | 0,0,-62 24 0,0,62 24 | 2,0,-9 -10 2 | 5,0,8 -8 3"),
  waitPose("arms_wide", "0 | 0,180,0 6 8 -14 | 0,0,-96 8 0,0,96 8 | 4,0,-9 -6 2 | 4,0,9 -6 2"),
  waitPose("arms_wide_high", "0 | 2,180,0 8 10 -20 | 0,0,-112 14 0,0,112 14 | 4,0,-9 -6 2 | 4,0,9 -6 2"),
];

const STRIKER_SPEC_BY_ID = new Map<StrikerBakeFrameId, StrikerFrameBakeSpec<StrikerBakeFrameId>>(
  [...STRIKER_BAKE_SPECS, ...STRIKER_SMALL_POSE_SPECS].map((s) => [s.id, s])
);

export function strikerFrameSpec(id: StrikerBakeFrameId): StrikerFrameBakeSpec<StrikerBakeFrameId> {
  return STRIKER_SPEC_BY_ID.get(id)!;
}

export function resolveStrikerFramePose(
  id: StrikerBakeFrameId,
  skin: LabSkinId
): { readonly pose: LabRigPose; readonly labAction?: LabActionId; readonly labTMs?: number } {
  const spec = strikerFrameSpec(id);
  switch (spec.source.kind) {
    case "lab": {
      const pose = evaluatePoseAtTime(spec.source.action, spec.source.tMs, skin, false);
      return { pose, labAction: spec.source.action, labTMs: spec.source.tMs };
    }
    case "authored":
      return { pose: authoredToRigPose(spec.source.pose) };
    case "mirror": {
      const base = resolveStrikerFramePose(spec.source.of, skin);
      return { pose: mirrorRigPose(base.pose) };
    }
    case "clean_of":
      return resolveStrikerFramePose(spec.source.of, skin);
  }
}

const KEEPER_DIVE_LOW_L = parsePoseRow(
  "0 | 0,180,-84 0,0,-6 0,0,-4 0,0,-8 | -10,0,-170 0 20,0,-150 0 | 0,0,-4 -20 0 | 0,0,14 -20 0"
);

/**
 * Front-facing Goalkeeper inventory: 15 frames from docs/pb04-option-a-keyframes-spec.md §5
 * plus 17 new and 2 re-authored frames from docs/pb04-animation-revision-spec.md §E.2 (32 total).
 */

/**
 * Owner request 2026-12-20 (#9 teammate pass-in): an outfield NPC chips the ball with the RIGHT
 * foot, rendered on the keeper rig from the front (pelvis yaw 180 + PASS_YAW_DEG turns him toward
 * screen left, the pass direction). Plant -> swing -> contact -> follow-through, authored from the
 * striker's backswing_power / laces_smear / chip_contact / chip_follow shapes. Baked into
 * npc-pass.png (src/engine/stage/npcPass.ts); the keeper sheet is untouched.
 */
const PASS_YAW_DEG = 180 - 35;
const passRow = (row: string) => parsePoseRow(row.replace(/YAW/g, String(PASS_YAW_DEG)));
export const NPC_PASS_BAKE_SPECS: readonly { readonly id: NpcPassFrame; readonly pose: AuthoredPoseDef }[] = [
  // Plant: left foot beside the ball, right leg drawn back, arms out for balance, eyes on the ball.
  { id: "pass_plant", pose: passRow("-0.08 | -6,YAW,-4 -12,-4,-4 -6,-4,0 16,4,0 | 10,0,-60 30 -30,0,50 30 | 18,0,-6 -28 10 | -36,0,8 -100 -26") },
  // Swing: right knee driving through, foot still low behind the knee.
  { id: "pass_swing", pose: passRow("-0.07 | -6,YAW,-4 -12,-4,-4 -6,-4,0 14,4,0 | 14,0,-70 24 -20,0,50 30 | 14,0,-6 -24 8 | 18,0,4 -70 -20") },
  // Contact: under the ball, leaning back a touch for the chip, leg extending forward.
  { id: "pass_contact", pose: passRow("-0.05 | 8,YAW,-2 6 4 6 | 10,0,-56 30 0,0,48 30 | 12,0,-6 -20 8 | 40,0,4 -26 10") },
  // Follow-through: kicking leg up and across, body back, arms balancing.
  { id: "pass_follow", pose: passRow("-0.02 | 10,YAW,4 8 4 -6 | 0,0,-40 20 0,0,36 20 | 6,0,-6 -8 4 | 62,0,4 -18 6") },
];

/**
 * PB05c S8 (#2 `tap_in_rebound_poach`, first shooter): an outfield NPC strikes at goal with the RIGHT
 * foot, seen from BEHIND on the keeper rig (pelvis yaw 0 = back square to the camera, + = turned
 * toward screen left). Baked into npc-shoot.png (src/engine/stage/npcShoot.ts). Rear art is never
 * mirrored: the right foot stays screen right.
 */
const SHOOT_YAW_DEG = 26;
const shootRow = (row: string) => parsePoseRow(row.replace(/YAW/g, String(SHOOT_YAW_DEG)));
export const NPC_SHOOT_BAKE_SPECS: readonly { readonly id: NpcShootFrame; readonly pose: AuthoredPoseDef }[] = [
  // Plant: left foot beside the ball, right heel drawn up behind (toward the camera), arms out.
  { id: "shoot_plant", pose: shootRow("-0.08 | -8,YAW,5 -14,-4,3 -6,-4,0 14,2,0 | 22,0,-52 34 -44,0,34 48 | 20,0,-6 -30 12 | -40,0,14 -96 -26") },
  // Swing: hips open, knee driving through, shin still trailing.
  { id: "shoot_swing", pose: shootRow("-0.08 | -8,YAW,4 -14,0,3 -6,0,0 14,0,0 | 8,0,-60 28 -24,0,42 42 | 18,0,-6 -28 10 | 12,0,14 -78 -22") },
  // Contact: laces through the ball, leg long and wide of the planted one, chest over it.
  { id: "shoot_contact", pose: shootRow("-0.06 | -4,YAW,6 -10,4,4 -4,4,0 14,-2,0 | -14,0,-58 26 14,0,44 34 | 10,0,-6 -18 8 | 38,0,24 -14 -24") },
  // Follow-through: kicking leg high and swung across, so shin and boot clear the left hip.
  { id: "shoot_follow", pose: shootRow("-0.02 | 4,YAW,0 -2,2,-2 0,2,0 6,0,2 | -22,0,-58 30 10,0,62 26 | 2,0,-6 -8 -8 | 66,0,-36 -14 -14") },
];

export const KEEPER_BAKE_SPECS: readonly KeeperFrameBakeSpec[] = [
  {
    id: "ready_0",
    source: {
      kind: "authored",
      pose: makePose(
        -0.08,
        [0, 180, 0], [-12, 0, 0], [-6, 0, 0], [10, 0, 0],
        [-20, 0, -40], [40, 0, 0], [-20, 0, 40], [40, 0, 0],
        [24, 0, -14], [-40, 0, 0], [14, 0, 0],
        [24, 0, 14], [-40, 0, 0], [14, 0, 0]
      ),
    },
  },
  {
    id: "ready_1",
    source: {
      kind: "authored",
      pose: makePose(
        -0.1,
        [0, 180, 0], [-12, 0, 0], [-6, 0, 0], [10, 0, 0],
        [-20, 0, -40], [40, 0, 0], [-20, 0, 40], [40, 0, 0],
        [28, 0, -14], [-46, 0, 0], [14, 0, 0],
        [28, 0, 14], [-46, 0, 0], [14, 0, 0]
      ),
    },
  },
  // §E.2 re-authored: ≥ 8 px lower head and ≥ 6 px wider knees than ready_0 at bucket 96.
  {
    id: "set",
    placement: "feet",
    source: {
      kind: "authored",
      pose: parsePoseRow("-0.24 | 0,180,0 -24 -10 18 | -30,0,-50 50 -30,0,50 50 | 30,0,-26 -64 22 | 30,0,26 -64 22"),
    },
  },
  {
    id: "rush_0",
    source: {
      kind: "authored",
      pose: makePose(
        -0.06,
        [-10, 180, 0], [-14, 0, 0], [-6, 0, 0], [12, 0, 0],
        [-30, 0, -50], [40, 0, 0], [-30, 0, 50], [40, 0, 0],
        [40, 0, -10], [-50, 0, 0], [10, 0, 0],
        [-14, 0, 10], [-30, 0, 0], [-6, 0, 0]
      ),
    },
  },
  // §E.2 re-authored: both arms reach past the head along the turf (no vertical arm).
  {
    id: "dive_low_l",
    placement: "center",
    source: { kind: "authored", pose: KEEPER_DIVE_LOW_L },
  },
  {
    id: "dive_high_l",
    placement: "center",
    source: {
      kind: "authored",
      pose: makePose(
        0.0,
        [0, 180, -58], [0, 0, -10], [0, 0, -8], [-6, 0, -12],
        [0, 0, -160], [0, 0, 0], [0, 0, -170], [0, 0, 0],
        [0, 0, -6], [-8, 0, 0], [0, 0, 0],
        [0, 0, 24], [-30, 0, 0], [0, 0, 0]
      ),
    },
    crescent: {
      pivot: "glove_l",
      dx: 4,
      dy: 2,
      radius: 14,
      startDeg: 130,
      endDeg: 250,
      thickness: 2,
    },
  },
  {
    id: "save_stretch_l",
    placement: "center",
    source: {
      kind: "authored",
      pose: makePose(
        0.0,
        [0, 180, -84], [0, 0, -6], [0, 0, -4], [0, 0, -8],
        [0, 0, -170], [0, 0, 0], [0, 0, -176], [0, 0, 0],
        [0, 0, -4], [-4, 0, 0], [0, 0, 0],
        [0, 0, 18], [-10, 0, 0], [0, 0, 0]
      ),
    },
  },
  {
    id: "parry",
    source: {
      kind: "authored",
      pose: makePose(
        -0.04,
        [0, 180, 0], [8, 0, 0], [6, 0, 0], [-10, 0, 0],
        [150, 0, -30], [20, 0, 0], [150, 0, 30], [20, 0, 0],
        [10, 0, -10], [-16, 0, 0], [4, 0, 0],
        [10, 0, 10], [-16, 0, 0], [4, 0, 0]
      ),
    },
  },
  {
    id: "land_slide_l",
    placement: "lying",
    source: {
      kind: "authored",
      pose: makePose(
        -0.4,
        [0, 180, -88], [0, 0, -4], [0, 0, -2], [10, 0, -6],
        [0, 0, -150], [30, 0, 0], [20, 0, -60], [40, 0, 0],
        [20, 0, -6], [-40, 0, 0], [0, 0, 0],
        [10, 0, 12], [-30, 0, 0], [0, 0, 0]
      ),
    },
  },
  {
    id: "recover",
    source: {
      kind: "authored",
      pose: makePose(
        -0.1,
        [0, 180, -10], [-20, 0, 0], [-10, 0, 0], [20, 0, 0],
        [-30, 0, -30], [60, 0, 0], [-30, 0, 30], [60, 0, 0],
        [40, 0, -10], [-70, 0, 0], [20, 0, 0],
        [20, 0, 10], [-40, 0, 0], [10, 0, 0]
      ),
    },
  },
  {
    id: "beaten",
    source: {
      kind: "authored",
      pose: makePose(
        0.0,
        [0, 150, 0], [-6, 0, 0], [-4, 0, 0], [-10, 40, 0],
        [-4, 0, -12], [10, 0, 0], [-4, 0, 12], [10, 0, 0],
        [4, 0, -4], [-6, 0, 0], [2, 0, 0],
        [4, 0, 4], [-6, 0, 0], [2, 0, 0]
      ),
    },
  },
  { id: "dive_low_r", source: { kind: "pixel_mirror", of: "dive_low_l" } },
  { id: "dive_high_r", source: { kind: "pixel_mirror", of: "dive_high_l" } },
  { id: "save_stretch_r", source: { kind: "pixel_mirror", of: "save_stretch_l" } },
  { id: "land_slide_r", source: { kind: "pixel_mirror", of: "land_slide_l" } },
  // ---- Revision spec §E.2: 17 new keeper frames ------------------------------------------
  {
    id: "push_l",
    placement: "feet",
    source: { kind: "authored", pose: parsePoseRow("-0.20 | 0,180,-24 -10,0,-8 -6,0,-6 0,0,-10 | 0,0,-120 20 -10,0,-60 30 | 50,0,-30 -90 20 | 10,0,10 -10 0") },
  },
  { id: "push_r", source: { kind: "pixel_mirror", of: "push_l" } },
  {
    id: "shuffle_l",
    placement: "feet",
    source: { kind: "authored", pose: parsePoseRow("-0.18 | 0,180,0 -18 -8 14 | -20,0,-56 44 -20,0,56 44 | 20,0,-34 -40 14 | 26,0,10 -56 18") },
  },
  { id: "shuffle_r", source: { kind: "pixel_mirror", of: "shuffle_l" } },
  {
    id: "backpedal_0",
    placement: "feet",
    source: { kind: "authored", pose: parsePoseRow("-0.06 | 0,180,0 8 6 -24 | 40,0,-50 30 20,0,40 30 | -20,0,-8 -30 10 | 24,0,8 -50 10") },
  },
  { id: "backpedal_1", source: { kind: "pixel_mirror", of: "backpedal_0" } },
  {
    id: "jump_reach",
    placement: "feet",
    source: { kind: "authored", pose: parsePoseRow("0 | 0,180,0 6 6 -14 | 150,0,-24 10 150,0,24 10 | 18,0,-8 -40 -20 | 4,0,8 -20 -20") },
  },
  {
    id: "parry_low_l",
    placement: "center",
    source: { kind: "authored", pose: withBones(KEEPER_DIVE_LOW_L, { upperArmR: [0, 0, -140], foreArmR: [-40, 0, 0] }) },
    crescent: { pivot: "glove_r", dx: 2, dy: -2, radius: 12, startDeg: 200, endDeg: 320, thickness: 2 },
  },
  { id: "parry_low_r", source: { kind: "pixel_mirror", of: "parry_low_l" } },
  {
    id: "smother_l",
    placement: "lying",
    source: { kind: "authored", pose: parsePoseRow("0 | 0,180,-86 20,0,-4 10,0,-2 0,0,-6 | 20,0,-170 0 40,0,-150 0 | 20,0,-6 -30 0 | 30,0,10 -50 0") },
  },
  { id: "smother_r", source: { kind: "pixel_mirror", of: "smother_l" } },
  {
    id: "lie_beaten_l",
    placement: "lying",
    source: { kind: "authored", pose: parsePoseRow("-0.42 | 0,180,-90 0,0,-2 0 30,30,-4 | 0,0,-160 40 30,0,-30 60 | 10,0,-6 -30 0 | 20,0,10 -50 0") },
  },
  { id: "lie_beaten_r", source: { kind: "pixel_mirror", of: "lie_beaten_l" } },
  {
    id: "get_up_l",
    placement: "feet",
    source: { kind: "authored", pose: parsePoseRow("-0.45 | 0,180,-18 -30,0,-6 -14 10 | 30,0,-20 -10 30,0,20 -10 | 90,0,-14 -100 20 | 60,0,10 -120 20") },
  },
  { id: "get_up_r", source: { kind: "pixel_mirror", of: "get_up_l" } },
  {
    id: "kneel_beaten",
    placement: "feet",
    source: { kind: "authored", pose: parsePoseRow("-0.48 | 0,160,0 -6 -4 -10,50,0 | -10,0,-20 20 -10,0,20 20 | 90,0,-10 -95 10 | 90,0,10 -95 10") },
  },
  {
    id: "watch_up",
    placement: "feet",
    source: { kind: "authored", pose: parsePoseRow("0 | 0,180,0 10 8 -30 | -6,0,-14 10 -6,0,14 10 | 4,0,-6 -6 2 | 4,0,6 -6 2") },
  },
];

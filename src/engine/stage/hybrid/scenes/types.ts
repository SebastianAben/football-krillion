import type { GoalAnimationId } from "@/contracts/game";
import type { Face } from "../../faceStamp";
import type { NpcRole, ShockIconId } from "../../gimmicks/gimmickTypes";
import type { HybridCameraState, HybridFieldActorSample, HybridRigKind } from "../types";

export interface SceneClock {
  wallMs: number;
  animMs: number;
  reducedMotion: boolean;
  rig: HybridRigKind;
}
export interface Point {
  x: number;
  y: number;
  z: number;
}
export type { Face };
export interface SceneBody extends Point {
  frame: string;
  face: Face;
  lookDir?: -1 | 0 | 1;
  icon?: ShockIconId | null;
  inNet?: boolean;
  heightPx?: number;
  shadowWidthM?: number;
  /** Set when the shadow is wide but not deep: legs apart, or lying across the view. */
  shadowDepthM?: number;
}
export interface SceneActor extends HybridFieldActorSample {
  role?: NpcRole;
  /** Optional keeper-sheet pose. pose remains the physical pose for C4. */
  nativeFrame?: string;
}
export interface SceneFrame {
  camera: HybridCameraState;
  striker: SceneBody;
  keeper: SceneBody;
  ball: Point & { sizePx: number; visible: boolean; spin: number; glow?: boolean; behind?: "keeper" | "striker" };
  actors: readonly SceneActor[];
  props: readonly (Point & { kind: string; rot: number })[];
  goalZM?: number;
}
export interface HybridScene {
  clip: GoalAnimationId;
  sheet: string;
  impact: Point;
  /** One picture of the clip at `atMs`, wanted by the effects from `fromMs` on, however that tick was reached (#15). */
  still?: { atMs: number; fromMs: number };
  /** Where the stadium cat sits down, if the sampler's own spot (1.8, 8) is out of this scene's picture. */
  catSpot?: { x: number; z: number };
  /** From here a Signature Celebration may take over the striker's poses (absent = never). */
  closingMs?: number;
  /** The closing shot finds the striker this much later: a signature waits for it. */
  signatureHoldMs?: number;
  sample(clock: SceneClock): SceneFrame;
}
export const pitchPoint = ({ x, y, z }: Point) => ({ xM: x, yM: y, zM: z });
export const sceneDepth = (z: number) => Math.round(z * 100) * 10;
export function sceneBallDepth({ ball, keeper, striker }: SceneFrame) {
  return ball.behind ? sceneDepth((ball.behind === "keeper" ? keeper : striker).z) - 1 : sceneDepth(ball.z) + 4;
}

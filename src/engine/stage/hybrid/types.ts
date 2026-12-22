/**
 * PB05c shared hybrid Back-View types (pure, type-only). Extracted verbatim from the lab
 * `src/prototypes/animation-lab/arcadeAB/abTypes.ts` in slice S1; the lab re-exports them.
 * Clip-keyed lab sample shapes (`AbClipId`, `AbSampleHybrid`, ...) stay in the lab until S12;
 * production code uses the `GoalAnimationId`-keyed types below (S3) and in `squadTypes.ts`.
 */
import type { StrikerRigKind } from "../backViewTimeline";
import type { NpcPoseId, ShockIconId } from "../gimmicks/gimmickTypes";

export type SquashPair = readonly [dW: number, dH: number];

export type StrikerFaceState =
  | "none"
  | "focus"
  | "grit"
  | "wide"
  | "grin"
  | "happy";

export type NpcFaceState =
  | "none"
  | "focus"
  | "brace"
  | "shock"
  | "dazed"
  | "wide"
  | "despair"
  | "happy";

export type HybridNpcPoseId = NpcPoseId | "def_sit_dazed";

export interface HybridCameraState {
  readonly camX: number;
  readonly camY: number;
  readonly camZ: number;
  readonly focalLength: number;
  readonly horizonY: number;
  readonly presetLabel: "wide" | "dolly" | "cut";
  readonly dollyU: number;
}

/** Open-play / free-kick squad member: rivals wear the rival slate kit, mates the striker's kit. */
export type HybridSquadTeam = "rival" | "mate";

export interface HybridFieldActorSample {
  /** Stable formation id (e.g. "t4_cb_left"); also seeds the sprite cache key. */
  readonly id: string;
  readonly team: HybridSquadTeam;
  readonly xM: number;
  readonly zM: number;
  readonly pose: HybridNpcPoseId;
  /** Back-of-head variant (facing the goal, away from the camera). */
  readonly back: boolean;
  readonly mirror: boolean;
  /** Screen px lift (idle bob / celebration hop), applied after perspective scaling. */
  readonly liftPx: number;
  readonly squash: SquashPair;
  readonly face: NpcFaceState;
  readonly icon: ShockIconId | null;
  readonly iconSizePx: number;
  readonly skinToneIdx: 0 | 1 | 2;
  readonly hairToneIdx: 0 | 1 | 2;
  /**
   * Draw the dedicated rear-view art (npcSpriteFactory `rearView`) instead of the front art with
   * the face painted as hair: any squad member (teammate or rival) facing the goal in a pose
   * that has rear art.
   */
  readonly rearView: boolean;
  /** Shirt number on the kit back (rear view only), or null. */
  readonly shirtNumber: number | null;
}

// ---------------------------------------------------------------------------------------------
// PB05c S3: production-keyed types (clip ids are `GoalAnimationId`, rigs are `StrikerRigKind`).
// ---------------------------------------------------------------------------------------------

/** Striker rig of the equipped skin: the human Option A striker or the bear mascot. */
export type HybridRigKind = StrikerRigKind;

/** Reduced-motion camera behaviour on dolly clips (spec D6 / §2.2). Owner default: `hold_wide`. */
export type ReducedMotionCameraPolicy = "hold_wide" | "cut";

/** Camera families of spec §2.3. */
export type CameraPresetFamily = "t1_prod_track" | "t2_box" | "t3_edge" | "t4_long" | "t5_halfway" | "miss_edge";

/**
 * Resolved per-clip camera preset (spec §2.2). `camZ` is never stored: it is always
 * `timeline.strikerContact.zM + wide.gapM`, so a distance change in `backViewTimeline` cannot
 * desync the camera.
 */
export interface CameraPreset {
  readonly family: CameraPresetFamily;
  readonly wide: {
    readonly camX: number;
    readonly camY: number;
    readonly gapM: number;
    readonly focalLength: number;
    readonly horizonY: number;
  };
  readonly follow: "static" | "track_striker_z" | "track_plant_scale";
  /** T1 keeps the 116 px art at the production launch scale (Q7). */
  readonly strikerScale: 1 | 1.2;
  /**
   * Ease in from `fromM` extra metres behind the wide camera to `midM` at `midAtMs`, then to the wide
   * camera at contact. Reduced motion holds one distance, `calmM` behind the preset camera.
   */
  readonly pushIn?: { readonly fromM: number; readonly midM: number; readonly midAtMs: number; readonly calmM: number };
  /** Starts at `flightStartMs` (+ delay), ends at `impactAtMs`, holds until the reaction cut. */
  readonly dolly?: {
    /** Goal px at the dolly end divided by goal px on the wide shot. */
    readonly endGoalScaleRatio: number;
    /** Camera push as a fraction of the wide camZ. */
    readonly pushFraction: number;
    readonly endCamY: number;
    readonly endHorizonY: number;
    readonly endCamX: number;
    readonly ease: "easeInOutCubic" | { readonly pow: number };
    readonly startDelayMs?: number;
    readonly holdUntilMs?: number;
  };
  /** Copied from the production timeline (contract with gimmick timings). */
  readonly reactionCutAtMs?: number;
  readonly perRig?: Partial<Record<HybridRigKind, { readonly camX: number }>>;
}

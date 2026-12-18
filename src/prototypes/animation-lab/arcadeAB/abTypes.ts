import type { OptionAStrikerFrameId } from "@/engine/stage/optionAFrameIds";
import type {
  NpcPoseId,
  ShockIconId,
} from "@/engine/stage/gimmicks/gimmickTypes";

export type AbClipId = "ab_curler_wall" | "ab_thunder_linked";
export type AbSkinId = "human_10" | "bear_10";
export type AbSpeed = 1 | 0.35;

export interface AbControlState {
  readonly clip: AbClipId;
  readonly skin: AbSkinId;
  readonly timeMs: number;
  readonly playing: boolean;
  readonly speed: AbSpeed;
  readonly loop: boolean;
  readonly silhouette: boolean;
  readonly phoneCrop: boolean;
  readonly debugOverlay: boolean;
  readonly reducedMotion: boolean;
}

export interface AbClipBeats {
  readonly leadB: number;
  readonly contactHitstopB: number;
  readonly flightB: number;
  readonly impactHitstopB: number;
  readonly durationMs: number;
  readonly impactMs: number;
}

export interface FlightPoint3D {
  readonly f: number;
  readonly l: number;
  readonly h: number;
}

export interface ScreenPoint2D {
  readonly sx: number;
  readonly sy: number;
}

export type SquashPair = readonly [dW: number, dH: number];

export interface AbPanelMetrics {
  readonly leadToContactMs: number;
  readonly longestPoseHoldMs: number;
  readonly impactToCelebrationMs: number;
  readonly maxActorJumpPxPerTick: number;
  readonly tPassMs: number;
  readonly tPassClearanceM: number;
  readonly clearanceThresholdM: number;
  readonly clearancePassed: boolean;
  readonly parOverflowPx: number;
  readonly activePoseLabel: string;
}

export type ChunkyStrikerPoseId =
  | "idle_bob"
  | "stride_1a"
  | "stride_1b"
  | "stride_2a"
  | "stride_2b"
  | "coil_load"
  | "coil_peak"
  | "smear_a"
  | "smear_b"
  | "contact"
  | "follow_high"
  | "recoil_land"
  | "settle"
  | "watch_a"
  | "watch_b"
  | "celeb_turn"
  | "celeb_crouch"
  | "celeb_launch"
  | "celeb_jump_a"
  | "celeb_jump_b"
  | "celeb_land"
  | "celeb_airplane"
  | "celeb_knee_slide";

export type ChunkyNpcPoseId =
  | "wall_shuffle_a"
  | "wall_shuffle_b"
  | "wall_brace"
  | "wall_hop_load"
  | "wall_hop_air"
  | "wall_head_snap"
  | "wall_land"
  | "wall_hands_hips"
  | "wall_linked_a"
  | "wall_linked_b"
  | "wall_knockback"
  | "wall_duck"
  | "wall_dazed"
  | "excluder_lie"
  | "excluder_look"
  | "excluder_facepalm"
  | "manager_watch"
  | "manager_hands_head_a"
  | "manager_hands_head_b"
  | "manager_turn";

export type ChunkyKeeperPoseId =
  | "ready_a"
  | "ready_b"
  | "set_step"
  | "shuffle"
  | "dive_stretch"
  | "tumble_land"
  | "flinch"
  | "blown_back";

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
  | "despair";

export type HybridStrikerCellId =
  | OptionAStrikerFrameId
  | "celeb_front_airplane"
  | "celeb_front_knee_slide";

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

export interface HybridWallActorSample {
  readonly slotIndex: number;
  readonly xM: number;
  readonly zM: number;
  readonly swayPx: number;
  readonly liftPx: number;
  readonly pose: HybridNpcPoseId;
  readonly mirror: boolean;
  readonly squash: SquashPair;
  readonly face: NpcFaceState;
  readonly icon: ShockIconId | null;
  readonly iconSizePx: number;
  readonly dazedFrame: number;
  readonly drawBehindBall: boolean;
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

export interface HybridSolverResult {
  readonly clip: AbClipId;
  readonly tPassMs: number;
  readonly sPass: number;
  readonly ballAtWall: { readonly xM: number; readonly yM: number; readonly zM: number };
  readonly p0: { readonly xM: number; readonly yM: number; readonly zM: number };
  readonly p1: { readonly xM: number; readonly yM: number; readonly zM: number };
  readonly p2: { readonly xM: number; readonly yM: number; readonly zM: number };
  readonly clearanceM: number;
  readonly clearanceThresholdM: number;
  readonly clearancePassed: boolean;
}

export interface AbSampleHybrid {
  readonly localMs: number;
  readonly inHitstop: boolean;
  readonly camera: HybridCameraState;
  readonly strikerWorld: { readonly xM: number; readonly yM: number; readonly zM: number };
  readonly strikerScreenOverride: { readonly x: number; readonly y: number } | null;
  readonly strikerCellId: HybridStrikerCellId;
  readonly strikerMirror: boolean;
  readonly strikerSquash: SquashPair;
  readonly strikerLiftPx: number;
  readonly strikerLeanPx: number;
  readonly strikerFace: StrikerFaceState;
  readonly strikerCheekCols: 0 | 4 | 7;
  readonly showBootFlash: boolean;
  readonly ballPos: { readonly xM: number; readonly yM: number; readonly zM: number };
  readonly ballPrevPos: { readonly xM: number; readonly yM: number; readonly zM: number };
  readonly ballInFlight: boolean;
  readonly ballStretchVariant: "squashH" | "stretchStrong" | "stretchLight" | "round";
  readonly showSpeedlines: boolean;
  readonly ballTrail: ReadonlyArray<{ readonly xM: number; readonly yM: number; readonly zM: number }>;
  readonly keeperWorld: { readonly xM: number; readonly yM: number; readonly zM: number };
  readonly keeperFrameId: string;
  readonly keeperSquash: SquashPair;
  readonly keeperFace: NpcFaceState;
  readonly wallActors: readonly HybridWallActorSample[];
  /** Rival defenders and teammates around the play (open play in T4, busy free kick in T3). */
  readonly fieldActors: readonly HybridFieldActorSample[];
  readonly excluder: {
    readonly visible: boolean;
    readonly xM: number;
    readonly zM: number;
    readonly pose: NpcPoseId;
    readonly face: NpcFaceState;
    readonly gagBucketBump: boolean;
  };
  readonly manager: {
    readonly visible: boolean;
    readonly xM: number;
    readonly zM: number;
    readonly pose: NpcPoseId;
    readonly face: NpcFaceState;
    readonly gagBucketBump: boolean;
  };
  readonly netBulgePx: number;
  readonly netRingActive: boolean;
  readonly netImpactWorld: { readonly xM: number; readonly yM: number; readonly zM: number };
  readonly cameraPunchPx: readonly [dx: number, dy: number];
  readonly cameraShakePx: readonly [dx: number, dy: number];
  readonly confettiElapsedMs: number;
  readonly fireworkElapsedMs: number;
  readonly ledText: string;
  readonly ledPulseActive: boolean;
  readonly activePoseLabel: string;
  readonly longestHoldMs: number;
}

import type { GoalAnimationId } from "@/contracts/game";
import type { StageCueId } from "@/contracts/stage";
import type { PitchPoint } from "../pitchProjection";

export type GimmickId =
  | "t3_free_kick_wall"
  | "t3_closing_pair"
  | "t3_led_cameraman"
  | "t4_linked_wall"
  | "t4_pigeons_flash"
  | "t4_drone_flash"
  | "t5_off_his_line"
  | "t5_wind_blast";

export type NpcRole =
  | "defender"
  | "excluder"
  | "cameraman"
  | "manager"
  | "photographer"
  | "referee"
  | "pigeon"
  | "drone"
  | "cat";

export type NpcPoseId =
  | "def_ready"
  | "def_hop_load"
  | "def_hop_air"
  | "def_look_back"
  | "def_linked"
  | "def_recoil"
  | "def_sprawl"
  | "def_hands_hips"
  | "def_close_run_0"
  | "def_close_run_1"
  | "def_block"
  | "def_slide"
  // Owner 2026-12-20 (#9 pass-in): outfield passer chip, baked in npc-pass.png (npcPass.ts).
  | "def_pass_plant"
  | "def_pass_swing"
  | "def_pass_contact"
  | "def_pass_follow"
  // PB05c S8 (#2 first shooter): rear-view shot, right foot, baked in npc-shoot.png (npcShoot.ts).
  | "def_shoot_plant"
  | "def_shoot_swing"
  | "def_shoot_contact"
  | "def_shoot_follow"
  // PB05c S8 (#3 "The Wait"): the sliding defender, prone on the turf.
  | "def_tackle"
  | "def_tackle_beaten"
  | "exc_lie"
  | "exc_look"
  | "exc_facepalm"
  | "cam_idle"
  | "cam_flinch"
  | "cam_fall"
  | "mgr_hands_head_0"
  | "mgr_hands_head_1"
  | "mgr_turn"
  | "photo_ready"
  | "photo_shoot"
  | "ref_watch_0"
  | "ref_watch_1"
  | "ref_blast_0"
  | "ref_blast_1"
  | "ref_duck"
  | "ref_card_lost_0"
  | "ref_card_lost_1"
  | "pigeon_idle_0"
  | "pigeon_idle_1"
  | "pigeon_flap_0"
  | "pigeon_flap_1"
  | "drone_hover_0"
  | "drone_hover_1"
  | "drone_tilt"
  | "cat_trot_0"
  | "cat_trot_1"
  | "cat_sit"
  | "cat_look"
  | "cat_blink";

export type ShockIconId = "bang" | "double_bang" | "question" | "dazed" | "sweat";

export type PropKind = "bottle" | "yellow_card" | "flash_glint";

export type KeeperGimmickPoseId =
  | "drink_0"
  | "drink_1"
  | "panic_turn"
  | "sprint_back_0"
  | "sprint_back_1"
  | "tumble_net"
  | "tangled_net_0"
  | "tangled_net_1"
  | "brace_wind"
  | "blown_back";

export interface GimmickActorState {
  active: boolean;
  role: NpcRole;
  pose: NpcPoseId;
  xM: number;
  yM: number;
  zM: number;
  mirror: boolean;
  /** Skin tone index 0..2 for human NPCs (seeded per slot). */
  skinToneIdx: 0 | 1 | 2;
  /** Optional shock icon displayed above this actor. */
  icon: ShockIconId | null;
  /** Tick phase for icon pop / orbit animation. */
  iconElapsedMs: number;
  /** True when actor sits behind the goal line (zM < 0) in npcBehindGoalLayer. */
  behindGoal: boolean;
}

export interface GimmickPropState {
  active: boolean;
  kind: PropKind;
  xM: number;
  yM: number;
  zM: number;
  frame: 0 | 1;
}

export interface GimmickKeeperOverride {
  active: boolean;
  pose: KeeperGimmickPoseId;
  position: PitchPoint;
  inNet: boolean;
  icon: ShockIconId | null;
  iconElapsedMs: number;
}

export interface KeeperCamCutInState {
  active: boolean;
  /** 1..3 horizontal wipe steps (3 = fully open). */
  wipeStep: 1 | 2 | 3;
  keeperPose: KeeperGimmickPoseId;
  showPanicIcon: boolean;
}

export interface GimmickCueEvent {
  readonly key: string;
  readonly cueId: StageCueId;
}

export interface GimmickSample {
  gimmickId: GimmickId | null;
  catActive: boolean;
  actorCount: number;
  readonly actors: GimmickActorState[];
  propCount: number;
  readonly props: GimmickPropState[];
  readonly keeperOverride: GimmickKeeperOverride;
  readonly keeperCam: KeeperCamCutInState;
  ledOverrideText: "TOP BINS!" | "WHAT A HIT!" | null;
  fireworksEnabled: boolean;
  confettiActive: boolean;
  cueCount: number;
  readonly cues: Array<{ key: string; cueId: StageCueId }>;
}

export const MAX_GIMMICK_ACTORS = 8;
export const MAX_GIMMICK_PROPS = 6;
export const MAX_GIMMICK_CUES = 4;

export const GIMMICK_BY_ANIMATION: Readonly<
  Partial<Record<GoalAnimationId, GimmickId>>
> = {
  outside_box_top_bins_curler: "t3_free_kick_wall",
  outside_box_edge_half_volley: "t3_closing_pair",
  outside_box_dipping_knuckleball: "t3_led_cameraman",
  screamer_30_yard_thunderbastard: "t4_linked_wall",
  screamer_bicycle_scorpion_kick: "t4_pigeons_flash",
  screamer_banana_trivela_rocket: "t4_drone_flash",
  half_field_center_circle_lob: "t5_off_his_line",
  half_field_halfway_meteor_strike: "t5_wind_blast",
  half_field_no_look_rabona_wonder: "t5_wind_blast",
};

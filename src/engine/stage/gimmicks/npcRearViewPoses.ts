/**
 * Rear-view NPC pose metadata (pure, no Pixi). PB05c S3: split verbatim out of
 * `npcSpriteFactory.ts` so the pure hybrid squad sampler can apply the rear-view rule without
 * importing the Pixi-backed sprite factory. `npcSpriteFactory` re-exports every symbol, so the
 * production art pipeline and its callers are unchanged.
 */
import type { KeeperSizeBucket } from "../pitchProjection";
import type { NpcPoseId } from "./gimmickTypes";

/**
 * Poses with dedicated rear-view art (`NpcSpriteBuildOptions.rearView`): the set stance, the
 * 2-frame run, and `def_look_back` (stood up tall, arms in, chin up, watching the ball go in),
 * drawn procedurally, plus the baked npc-shoot.png shot (PB05c S8, #2 first shooter), which has no
 * front art at all.
 */
export const NPC_REAR_VIEW_POSES = [
  "def_ready", "def_close_run_0", "def_close_run_1", "def_look_back",
  "def_shoot_plant", "def_shoot_swing", "def_shoot_contact", "def_shoot_follow",
] as const satisfies readonly NpcPoseId[];
export type NpcShootPoseId = "def_shoot_plant" | "def_shoot_swing" | "def_shoot_contact" | "def_shoot_follow";
export type NpcRearViewPoseId = (typeof NPC_REAR_VIEW_POSES)[number];
const REAR_VIEW_POSE_SET: ReadonlySet<string> = new Set<string>(NPC_REAR_VIEW_POSES);

export function hasNpcRearView(pose: NpcPoseId): pose is NpcRearViewPoseId {
  return REAR_VIEW_POSE_SET.has(pose);
}

/** Procedural rear stances share a row; each baked shot pose has its own. */
export type NpcRearViewHeightKey = "ready" | "run" | "look" | NpcShootPoseId;

/** The baked rear-view shot (npc-shoot.png): rear art only, whatever the caller's facing flags say. */
export function isNpcShootPose(pose: NpcPoseId): pose is NpcShootPoseId {
  return pose.startsWith("def_shoot_");
}

/**
 * Opaque height (px) per bucket = the shipped front art each rear pose stands in for (def_ready =
 * keeper `ready_0`, def_close_run_* = `rush_0`, def_look_back = `watch_up`), so perspective
 * sizing, PAR boxes and the pose tables stay valid when a player turns round. b14 / b20 of
 * ready / run keep the same height ratios; look is the measured front def_look_back at every bucket.
 */
export const NPC_REAR_VIEW_HEIGHT_PX: Readonly<Record<NpcRearViewHeightKey, Readonly<Record<KeeperSizeBucket, number>>>> = {
  ready: { 14: 12, 20: 18, 30: 27, 44: 39, 68: 60, 96: 84 },
  run: { 14: 12, 20: 17, 30: 26, 44: 38, 68: 57, 96: 80 },
  look: { 14: 15, 20: 20, 30: 29, 44: 42, 68: 64, 96: 90 },
  // npc-shoot.png, measured on the shipped sheet.
  def_shoot_plant: { 14: 14, 20: 19, 30: 29, 44: 41, 68: 63, 96: 89 },
  def_shoot_swing: { 14: 14, 20: 19, 30: 28, 44: 41, 68: 63, 96: 89 },
  def_shoot_contact: { 14: 14, 20: 19, 30: 29, 44: 41, 68: 63, 96: 89 },
  def_shoot_follow: { 14: 14, 20: 19, 30: 28, 44: 40, 68: 62, 96: 87 },
};

/** Height row of `NPC_REAR_VIEW_HEIGHT_PX` a rear pose is calibrated to. */
export function npcRearViewHeightKey(pose: NpcRearViewPoseId): NpcRearViewHeightKey {
  if (isNpcShootPose(pose)) return pose;
  return pose === "def_ready" ? "ready" : pose === "def_look_back" ? "look" : "run";
}

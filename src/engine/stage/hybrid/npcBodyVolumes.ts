/**
 * Measured NPC body volumes (metres) for ball-clearance checks, shared by the hybrid Back-View lab
 * and production (PB05c S1: moved verbatim from the lab `hybridSquadLayout.ts`).
 */
import type { HybridNpcPoseId } from "./types";

/**
 * Opaque half-width (widest arm/leg reach about the feet) and height of each squad pose, measured
 * on the b68 NPC buffers built from the shipped keeper sheet (60 px upright = 1.85 m), see the
 * "squad NPC art" test. Used for 3D ball clearance at the moment the ball passes an NPC's depth.
 */
export const HYBRID_NPC_BODY_M: Readonly<Partial<Record<HybridNpcPoseId, { readonly halfWidthM: number; readonly heightM: number }>>> = {
  def_ready: { halfWidthM: (20 / 60) * 1.85, heightM: (60 / 60) * 1.85 },
  def_look_back: { halfWidthM: (15 / 60) * 1.85, heightM: (64 / 60) * 1.85 },
  def_hands_hips: { halfWidthM: (18 / 60) * 1.85, heightM: (64 / 60) * 1.85 },
  def_close_run_0: { halfWidthM: (22 / 60) * 1.85, heightM: (57 / 60) * 1.85 },
  def_close_run_1: { halfWidthM: (22 / 60) * 1.85, heightM: (57 / 60) * 1.85 },
  def_block: { halfWidthM: (23 / 60) * 1.85, heightM: (63 / 60) * 1.85 },
  def_hop_load: { halfWidthM: (21 / 60) * 1.85, heightM: (53 / 60) * 1.85 },
  def_hop_air: { halfWidthM: (18 / 60) * 1.85, heightM: (70 / 60) * 1.85 },
  ref_duck: { halfWidthM: (17 / 60) * 1.85, heightM: (53 / 60) * 1.85 },
  mgr_hands_head_0: { halfWidthM: (21 / 60) * 1.85, heightM: (65 / 60) * 1.85 },
  mgr_hands_head_1: { halfWidthM: (22 / 60) * 1.85, heightM: (66 / 60) * 1.85 },
  // PB05c S3: the prone Excluder (t3_free_kick_wall) on the hybrid path; measured the same way.
  exc_lie: { halfWidthM: (36 / 60) * 1.85, heightM: (25 / 60) * 1.85 },
  exc_look: { halfWidthM: (36 / 60) * 1.85, heightM: (29 / 60) * 1.85 },
  exc_facepalm: { halfWidthM: (36 / 60) * 1.85, heightM: (25 / 60) * 1.85 },
  // Owner 2026-12-20 (#9 pass-in): the npc-pass.png chip poses, measured the same way.
  def_pass_plant: { halfWidthM: (17 / 60) * 1.85, heightM: (61 / 60) * 1.85 },
  def_pass_swing: { halfWidthM: (18 / 60) * 1.85, heightM: (62 / 60) * 1.85 },
  def_pass_contact: { halfWidthM: (22 / 60) * 1.85, heightM: (66 / 60) * 1.85 },
  def_pass_follow: { halfWidthM: (25 / 60) * 1.85, heightM: (66 / 60) * 1.85 },
};
export const HYBRID_BALL_RADIUS_M = 0.11;
/** Minimum 3D gap between the ball surface and any NPC body when it passes them (near miss). */
export const HYBRID_NPC_BALL_CLEARANCE_M = 0.1;

export function hybridNpcBody(pose: HybridNpcPoseId) {
  return HYBRID_NPC_BODY_M[pose] ?? HYBRID_NPC_BODY_M.def_ready!;
}

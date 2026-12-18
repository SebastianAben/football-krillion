/**
 * Squad formations for the Hybrid Back-View PoC (lab only, pure data — no solver / camera imports,
 * so the solver can read the T4 lane without an import cycle).
 *
 * World frame: goal line z = 0 (goal centre x = 0), +z toward the camera, metres. The camera sits
 * behind the striker, so rivals (defending the goal) face the camera and teammates (attacking the
 * goal) show their backs until they turn to celebrate.
 */
import type { ModularSpriteRigSpec } from "@/contracts/skins";
import type { NpcKitOverride } from "@/engine/stage/gimmicks/npcSpriteFactory";
import type { AbClipId, AbSkinId, HybridNpcPoseId, HybridSquadTeam } from "./abTypes";

// ---------------------------------------------------------------------------------------------
// Striker rigs (single source for the renderer and the teammate kit)
// ---------------------------------------------------------------------------------------------

export const HYBRID_STRIKER_RIGS: Readonly<Record<AbSkinId, ModularSpriteRigSpec>> = {
  human_10: {
    rigVersion: "1.0",
    frameWidth: 96,
    frameHeight: 128,
    bodyLayer: "striker_athletic",
    headMascotLayer: "human_classic",
    jerseyLayer: "solid_home",
    jerseyPrimaryHex: "#E84C3D",
    jerseySecondaryHex: "#E84C3D",
    jerseyNumber: 10,
    fxLayer: null,
  },
  bear_10: {
    rigVersion: "1.0",
    frameWidth: 96,
    frameHeight: 128,
    bodyLayer: "bear_striker",
    headMascotLayer: "bear_grizzly",
    jerseyLayer: "solid_home",
    jerseyPrimaryHex: "#E84C3D",
    jerseySecondaryHex: "#E84C3D",
    jerseyNumber: 10,
    fxLayer: null,
  },
};

/**
 * Teammate kit = the equipped striker's kit. Read from the rig (never a hard-coded red) so a
 * future skin with another kit colour dresses its teammates automatically. Bear skins still get
 * human teammates: only the kit is shared, never the mascot body.
 */
export function hybridTeamKit(skin: AbSkinId): NpcKitOverride {
  return { primaryHex: HYBRID_STRIKER_RIGS[skin].jerseyPrimaryHex };
}

// ---------------------------------------------------------------------------------------------
// Body volumes (metres) for ball-clearance checks
// ---------------------------------------------------------------------------------------------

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
};
export const HYBRID_BALL_RADIUS_M = 0.11;
/** Minimum 3D gap between the ball surface and any NPC body when it passes them (near miss). */
export const HYBRID_NPC_BALL_CLEARANCE_M = 0.1;

export function hybridNpcBody(pose: HybridNpcPoseId) {
  return HYBRID_NPC_BODY_M[pose] ?? HYBRID_NPC_BODY_M.def_ready!;
}

// ---------------------------------------------------------------------------------------------
// Formation specs
// ---------------------------------------------------------------------------------------------

/** Clip-relative time: an anchor beat plus an offset (ms). */
export type SquadAnchor = "start" | "c" | "f" | "i" | "iEnd" | "post";
export type SquadTime = readonly [anchor: SquadAnchor, offsetMs: number];

/** One leg of movement; legs run in order, the actor holds the last point between legs. */
export interface SquadLeg {
  readonly from: SquadTime;
  readonly to: SquadTime;
  readonly xM: number;
  readonly zM: number;
}

/**
 * - turn: snaps round to watch the ball fly past (rear view).
 * - duck: crouches under / away from the ball as it passes, then turns.
 * - block: late lunge toward the shot, then turns.
 * - watch: keeps watching (teammates already face the goal).
 * - flinch: near miss. Hunches 2 ticks before the ball arrives, ducks away from it as it
 *   whistles past (shock icon on the pass), then turns to watch it in.
 */
export type SquadReaction = "turn" | "duck" | "block" | "watch" | "flinch";
/** Post-goal beat. Rivals slump, teammates celebrate. */
export type SquadPost = "hands_hips" | "hands_head" | "stare" | "jump" | "arms_up";

export interface HybridSquadSpec {
  readonly id: string;
  readonly team: HybridSquadTeam;
  readonly role: string;
  readonly skinToneIdx: 0 | 1 | 2;
  readonly hairToneIdx: 0 | 1 | 2;
  readonly start: readonly [xM: number, zM: number];
  readonly legs: readonly SquadLeg[];
  readonly idle: "def_ready" | "def_block" | "def_hands_hips";
  readonly reaction: SquadReaction;
  /** Only the 2-3 NPCs nearest the ball path get a shock icon (keeps icons from colliding). */
  readonly icon: boolean;
  readonly post: SquadPost;
  /** Delay after the post anchor (celebration start) before the post beat. */
  readonly postDelayMs: number;
  /** Mirror the idle art (avoid identical clones side by side). */
  readonly mirror: boolean;
  /** Idle bob phase in 83 ms steps (0..3), staggering the 167 ms ready bob. */
  readonly bobPhase: 0 | 1 | 2 | 3;
  /** Number on the kit back, drawn by the rear-view art at b96 only (both teams). */
  readonly shirtNumber?: number;
}

/**
 * T4 30-Yard Thunderbastard — open-play long shot (no wall), phone-safe.
 * Striker plants at (-0.25, 35.5); ball (0.10, 35.4) rockets to the top-right corner
 * (2.35, 1.9, -0.6). Every player's feet and body stay inside the production phone crop
 * (`STAGE_PROTECTED_RECT`) on every tick: the wide shot and the push-in dolly, whose end frame
 * (camZ 38, f 640) is the binding one — about ±2 m of room at z 27, ±4 m at z 17, ±5.7 m at z 8.
 * The open-play read comes from depth staggering (never more than 3 players in a 3 m band) and
 * from the wide players starting out on the flanks and converging as the shot goes in.
 * Rivals (7): a centre-back pair holding a high line ~7 m outside the box with the shot lane
 * between them (the right one takes the near miss: the ball whistles ~0.2 m past his ducked
 * shoulder, he flinches, scrambles a step away and turns), a midfielder stepping out to close the
 * shooter, a holding midfielder dropping into the hole, a right back tracking back, a left back
 * following the centre-forward and a cover defender at the far post. The pair sits that high
 * because any defender within 0.3 m of the ball nearer the goal stands on the camera's line to
 * the keeper's dive (his head box meets the keeper's boots mid-dolly).
 * Teammates (5): centre-forward attacking the near post, a late runner in behind the line in
 * the left half-space, wide attackers arriving from both flanks and a trailing support player.
 */
export const HYBRID_T4_SQUAD: readonly HybridSquadSpec[] = [
  {
    id: "t4_closer", team: "rival", role: "midfielder stepping out to close the shooter down",
    skinToneIdx: 0, hairToneIdx: 1, start: [-2.1, 26.2], shirtNumber: 8,
    legs: [{ from: ["start", 60], to: ["c", -40], xM: -1.0, zM: 27.6 }],
    idle: "def_ready", reaction: "block", icon: true, post: "hands_hips", postDelayMs: 0, mirror: false, bobPhase: 0,
  },
  {
    id: "t4_cb_left", team: "rival", role: "left centre-back holding a high line",
    skinToneIdx: 2, hairToneIdx: 2, start: [-1.85, 23.4], shirtNumber: 4,
    legs: [],
    idle: "def_ready", reaction: "turn", icon: true, post: "hands_head", postDelayMs: 60, mirror: true, bobPhase: 2,
  },
  {
    // Near miss: static until the ball is past, then a scrambling step away from its line
    // (which also keeps him off the keeper's landing spot), then he turns to watch.
    id: "t4_cb_right", team: "rival", role: "right centre-back the rocket whistles past",
    skinToneIdx: 1, hairToneIdx: 0, start: [1.28, 24.0], shirtNumber: 5,
    legs: [{ from: ["f", 260], to: ["f", 540], xM: 2.23, zM: 24.0 }],
    idle: "def_ready", reaction: "flinch", icon: true, post: "hands_hips", postDelayMs: 120, mirror: false, bobPhase: 1,
  },
  {
    id: "t4_dm", team: "rival", role: "holding midfielder dropping into the hole",
    skinToneIdx: 0, hairToneIdx: 2, start: [3.6, 22.0], shirtNumber: 6,
    legs: [{ from: ["start", 120], to: ["c", 0], xM: 2.4, zM: 19.0 }],
    idle: "def_ready", reaction: "turn", icon: false, post: "stare", postDelayMs: 0, mirror: true, bobPhase: 3,
  },
  {
    id: "t4_rb", team: "rival", role: "right back tracking back",
    skinToneIdx: 2, hairToneIdx: 1, start: [5.0, 20.0], shirtNumber: 2,
    legs: [{ from: ["start", 0], to: ["i", 0], xM: 3.8, zM: 16.4 }],
    idle: "def_ready", reaction: "watch", icon: false, post: "hands_hips", postDelayMs: 200, mirror: false, bobPhase: 2,
  },
  {
    id: "t4_lb", team: "rival", role: "left back following the centre-forward",
    skinToneIdx: 1, hairToneIdx: 1, start: [-5.1, 15.4], shirtNumber: 3,
    legs: [{ from: ["c", -200], to: ["i", 120], xM: -4.15, zM: 11.2 }],
    idle: "def_ready", reaction: "turn", icon: false, post: "hands_head", postDelayMs: 140, mirror: true, bobPhase: 0,
  },
  {
    id: "t4_cover", team: "rival", role: "covering defender drifting back toward the far post",
    skinToneIdx: 0, hairToneIdx: 0, start: [5.9, 10.4], shirtNumber: 15,
    legs: [{ from: ["start", 0], to: ["i", 0], xM: 5.3, zM: 8.0 }],
    idle: "def_ready", reaction: "turn", icon: false, post: "hands_head", postDelayMs: 220, mirror: false, bobPhase: 3,
  },
  {
    id: "t4_cf", team: "mate", role: "centre-forward attacking the near post",
    skinToneIdx: 1, hairToneIdx: 0, start: [-4.2, 13.0], shirtNumber: 9,
    legs: [
      { from: ["start", 80], to: ["i", 100], xM: -3.7, zM: 9.0 },
      { from: ["post", 120], to: ["post", 900], xM: -3.2, zM: 14.0 },
    ],
    idle: "def_ready", reaction: "watch", icon: false, post: "jump", postDelayMs: 900, mirror: false, bobPhase: 1,
  },
  {
    id: "t4_runner", team: "mate", role: "late runner in behind the line, left half-space",
    skinToneIdx: 2, hairToneIdx: 0, start: [-2.6, 18.4], shirtNumber: 8,
    legs: [
      { from: ["c", -260], to: ["i", 60], xM: -1.4, zM: 16.8 },
      { from: ["post", 60], to: ["post", 700], xM: -0.6, zM: 21.6 },
    ],
    idle: "def_ready", reaction: "watch", icon: false, post: "jump", postDelayMs: 700, mirror: true, bobPhase: 3,
  },
  {
    id: "t4_winger", team: "mate", role: "right winger arriving from the flank",
    skinToneIdx: 0, hairToneIdx: 2, start: [6.0, 16.6], shirtNumber: 7,
    legs: [{ from: ["start", 0], to: ["i", 0], xM: 4.7, zM: 12.6 }],
    idle: "def_ready", reaction: "watch", icon: false, post: "arms_up", postDelayMs: 80, mirror: false, bobPhase: 0,
  },
  {
    id: "t4_left_wide", team: "mate", role: "left wide attacker running in",
    skinToneIdx: 2, hairToneIdx: 1, start: [-4.9, 20.9], shirtNumber: 11,
    legs: [{ from: ["start", 40], to: ["i", 80], xM: -3.3, zM: 16.0 }],
    idle: "def_ready", reaction: "watch", icon: false, post: "arms_up", postDelayMs: 160, mirror: true, bobPhase: 1,
  },
  {
    id: "t4_support", team: "mate", role: "trailing support behind the play",
    skinToneIdx: 1, hairToneIdx: 2, start: [2.0, 26.0], shirtNumber: 6,
    legs: [{ from: ["post", 0], to: ["post", 800], xM: 2.3, zM: 27.8 }],
    idle: "def_ready", reaction: "watch", icon: false, post: "jump", postDelayMs: 800, mirror: true, bobPhase: 2,
  },
];

/**
 * T3 Top-Bins Curler — busy direct free kick (the 4-man wall + Excluder stay as before).
 * Ball (0.10, 27.65), striker plant (-0.25, 27.75), wall z 18.5 (x -0.15..1.65), keeper
 * (-2.05, 0.8) diving left. The curler peaks ~2.7 m over the box and dips into the top-left
 * corner, so the box players stand right of the goal / outside the right post and in the left
 * channel, never in front of the keeper or the top-left corner. Marking pairs: rival goal-side
 * and half a step inside his man.
 */
export const HYBRID_T3_SQUAD: readonly HybridSquadSpec[] = [
  {
    id: "t3_dummy", team: "mate", role: "dummy runner beside the ball",
    skinToneIdx: 2, hairToneIdx: 0, start: [1.3, 26.2], shirtNumber: 8,
    legs: [
      { from: ["c", -330], to: ["c", -80], xM: 2.5, zM: 24.9 },
      { from: ["post", 80], to: ["post", 760], xM: 1.2, zM: 25.8 },
    ],
    idle: "def_ready", reaction: "watch", icon: false, post: "jump", postDelayMs: 760, mirror: false, bobPhase: 1,
  },
  {
    id: "t3_mate_post", team: "mate", role: "attacker outside the right post",
    skinToneIdx: 0, hairToneIdx: 1, start: [4.55, 6.4], shirtNumber: 9,
    legs: [{ from: ["f", 0], to: ["i", -60], xM: 4.1, zM: 5.0 }],
    idle: "def_ready", reaction: "watch", icon: false, post: "arms_up", postDelayMs: 40, mirror: false, bobPhase: 0,
  },
  {
    id: "t3_rival_post", team: "rival", role: "marker on the near-side post",
    skinToneIdx: 1, hairToneIdx: 2, start: [4.05, 5.6], shirtNumber: 2,
    legs: [{ from: ["f", 40], to: ["i", -40], xM: 3.7, zM: 4.5 }],
    idle: "def_ready", reaction: "turn", icon: false, post: "hands_head", postDelayMs: 100, mirror: true, bobPhase: 2,
  },
  {
    id: "t3_mate_right", team: "mate", role: "attacker on the right of the box",
    skinToneIdx: 1, hairToneIdx: 0, start: [6.3, 11.6], shirtNumber: 7,
    legs: [{ from: ["c", -120], to: ["i", -80], xM: 5.4, zM: 9.0 }],
    idle: "def_ready", reaction: "watch", icon: false, post: "jump", postDelayMs: 160, mirror: true, bobPhase: 3,
  },
  {
    id: "t3_rival_right", team: "rival", role: "marker goal-side on the right",
    skinToneIdx: 0, hairToneIdx: 1, start: [5.85, 10.8], shirtNumber: 3,
    legs: [{ from: ["c", -80], to: ["i", -60], xM: 5.0, zM: 8.4 }],
    idle: "def_block", reaction: "turn", icon: false, post: "hands_hips", postDelayMs: 60, mirror: false, bobPhase: 1,
  },
  {
    id: "t3_mate_left", team: "mate", role: "attacker in the left channel",
    skinToneIdx: 2, hairToneIdx: 1, start: [-4.9, 13.4], shirtNumber: 11,
    legs: [{ from: ["c", -60], to: ["i", -100], xM: -4.6, zM: 10.8 }],
    idle: "def_ready", reaction: "watch", icon: false, post: "arms_up", postDelayMs: 120, mirror: false, bobPhase: 2,
  },
  {
    id: "t3_rival_left", team: "rival", role: "marker goal-side in the left channel",
    skinToneIdx: 2, hairToneIdx: 2, start: [-4.45, 12.6], shirtNumber: 14,
    legs: [{ from: ["c", -40], to: ["i", -80], xM: -4.15, zM: 10.1 }],
    idle: "def_ready", reaction: "turn", icon: true, post: "hands_hips", postDelayMs: 40, mirror: true, bobPhase: 0,
  },
  {
    id: "t3_rival_edge", team: "rival", role: "zonal defender on the left edge of the box",
    skinToneIdx: 1, hairToneIdx: 0, start: [-6.7, 16.0], shirtNumber: 18,
    legs: [],
    idle: "def_ready", reaction: "turn", icon: false, post: "stare", postDelayMs: 0, mirror: false, bobPhase: 3,
  },
];

/**
 * T3 wall slots 0..3 (left to right): numbers on the slate kit back, shown when a wall player
 * turns round to watch the curler and the rear art is drawn at b96. Distinct from the T3 squad rivals.
 */
export const HYBRID_T3_WALL_SHIRT_NUMBERS: readonly number[] = [5, 4, 6, 15];

export const HYBRID_SQUADS: Readonly<Record<AbClipId, readonly HybridSquadSpec[]>> = {
  ab_curler_wall: HYBRID_T3_SQUAD,
  ab_thunder_linked: HYBRID_T4_SQUAD,
};

/** Mobile-performance budget: wall + Excluder + squad NPCs per clip (keeper/striker excluded). */
export const HYBRID_MAX_NPCS_PER_CLIP = 14;

/**
 * T4 shot lane between the high-line centre-back pair, measured at the right
 * centre-back's depth (the near miss) with the widest pose each holds on the ticks around the
 * crossing (left: still set before he turns, right: the flinch duck). `solveHybridClip` reads it, so its HUD
 * clearance equals the squad's 3D clearance for the near-miss defender.
 */
const cbLeft = HYBRID_T4_SQUAD.find((spec) => spec.id === "t4_cb_left")!;
const cbRight = HYBRID_T4_SQUAD.find((spec) => spec.id === "t4_cb_right")!;
export const HYBRID_T4_LANE = {
  zM: cbRight.start[1],
  leftEdgeM: cbLeft.start[0] + hybridNpcBody("def_ready").halfWidthM,
  rightEdgeM: cbRight.start[0] - hybridNpcBody("ref_duck").halfWidthM,
} as const;

/** Near-miss window for the T4 right centre-back: 3D gap between ball surface and body (m). */
export const HYBRID_T4_NEAR_MISS_M = { min: 0.15, max: 0.3 } as const;
export const HYBRID_T4_NEAR_MISS_ID = "t4_cb_right";

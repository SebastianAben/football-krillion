/**
 * PB05c §4.1 data-driven squad spec (pure, type-only). One `ClipSquadSpec` per production clip
 * (`hybrid/clips/*.ts`) generalises the two lab formations in `hybridSquadLayout.ts`.
 *
 * World frame (production `backViewTimeline`): goal line z = 0, goal centre x = 0, +z toward the
 * camera, metres. Rivals defend the goal (face the camera); teammates attack it (show their backs).
 */
import type { GoalAnimationId } from "@/contracts/game";
import type { GimmickId } from "../gimmicks/gimmickTypes";
import type { HybridRigKind, HybridSquadTeam } from "./types";

export type SquadLayoutType =
  | "scramble_six_yard"
  | "breakaway"
  | "box_open_play"
  | "penalty_setup"
  | "cross_into_box"
  | "free_kick_wall"
  | "edge_open_play"
  | "second_ball"
  | "open_play_long"
  | "cross_at_edge"
  | "halfway";

/**
 * Production anchors (spec §4.2), resolved per clip, rig and reduced-motion setting by
 * `resolveHybridClipAnchors`:
 * - `start` 0, `contact` = `contactTimeMs`, `flight` = `flightStartMs`, `impact` = `impactAtMs`
 * - `impactEnd` = impact + the active (RM-capped) impact hit-stop, read from `computeAnimClockMs`
 * - `cut` = the dolly `reactionCutAtMs` (lock clips: the production reaction time)
 * - `post` = goal: `celebrationPlan.startMs`; miss: `impactAtMs + impactRecoveryMs`
 */
export type SquadAnchor = "start" | "contact" | "flight" | "impact" | "impactEnd" | "cut" | "post";
export type SquadTime = readonly [anchor: SquadAnchor, offsetMs: number];

/** One leg of movement; legs run in order and the actor holds the last point between legs. */
export interface SquadLeg {
  readonly from: SquadTime;
  readonly to: SquadTime;
  readonly xM: number;
  readonly zM: number;
  /** Arrives here instead under reduced motion, whose fixed camera shows more grass at the sides. */
  readonly reducedMotionXM?: number;
  /** Speed profile: accelerate and brake (default), constant, or brake only (a slide). */
  readonly ease?: "linear" | "out";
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

/** Post beat. Goal: rivals slump, teammates celebrate. Miss: the roles invert. */
export type SquadPost = "relief" | "hands_hips" | "hands_head" | "stare" | "jump" | "arms_up";

export interface SquadActorSpec {
  /** Stable id: seeds sprite caches and the number slot. */
  readonly id: string;
  readonly team: HybridSquadTeam;
  /** Human-readable role, used in debug labels. */
  readonly role: string;
  readonly skinToneIdx: 0 | 1 | 2;
  readonly hairToneIdx: 0 | 1 | 2;
  readonly start: readonly [xM: number, zM: number];
  /** Start under reduced motion, whose fixed camera shows less grass at t = 0. */
  readonly reducedMotionStart?: readonly [xM: number, zM: number];
  readonly legs: readonly SquadLeg[];
  /** Metres per running step. Omitted = the shared 83 ms step, whatever the speed. */
  readonly strideM?: number;
  /** Goes down in a feet-first slide to the right at `from` and stays down. */
  readonly slide?: { readonly from: SquadTime; readonly beatenFrom: SquadTime };
  readonly idle: "def_ready" | "def_block" | "def_hands_hips";
  readonly reaction: SquadReaction;
  /** Shock icon on the ball pass. At most 3 per clip (icon-collision rule, C7). */
  readonly icon: boolean;
  /** Outcome-aware post beat (misses invert the roles). */
  readonly post: { readonly goal: SquadPost; readonly miss: SquadPost };
  /** Delay after the `post` anchor before the post beat starts. */
  readonly postDelayMs: number;
  /** Mirror the idle front art (no identical clones side by side). Ignored whenever rear art is drawn. */
  readonly mirrorIdle: boolean;
  /** Idle bob phase in 83 ms steps (0..3), staggering the 167 ms ready bob. */
  readonly bobPhase: 0 | 1 | 2 | 3;
  /** Index into the clip's team number list (`placeholderShirtNumbers`). NOT a shirt number (§4.6). */
  readonly numberSlot: number | null;
  /** Derived actor (e.g. an off-frame crosser) that must never be drawn. */
  readonly offFrame?: true;
}

/**
 * A known, owner-visible framing deviation (spec §2.5), pinned to its measured magnitude so it
 * cannot grow silently. `target` is a squad actor id or "striker"; the harness fails when the
 * measured overflow exceeds `maxPx` for that rig.
 */
export interface FramingException {
  readonly constraint: "C1";
  readonly target: string;
  readonly maxPx: Readonly<Record<HybridRigKind, number>>;
  /** C1 support lane. Stay wholly on this side of the PAR and inside the stage. */
  readonly wideSupport?: "left" | "right";
  readonly reason: string;
}

/** How the clip's PB05b gimmick appears on the hybrid path (spec §3 "How gimmicks attach"). */
/**
 * A constraint deviation the owner must rule on, pinned to its measured magnitude so it cannot
 * grow silently. Unlike `FramingException` these widen a spec gate for a named target:
 * - C2 target "wall": the free-kick wall is measured into the keeper-mouth coverage separately;
 *   the gate stays squad + striker + other gimmick humans <= the Q13 ceiling, and coverage WITH
 *   the wall must stay <= `max` (t0 / mean post-kick fractions).
 * - C7 target "gimmick_icons": total visible icons incl. gimmick humans <= `max.count`; the
 *   squad's own icons stay <= 3.
 * - C2 target "closing_pair": as "wall", for the production `t3_closing_pair` defenders (the
 *   closing pair + late slider stand in the shot lane by design).
 * - C3 target "closing_pair": the production closing pair may overlap the target-corner sightline
 *   by at most `max.overlapPx`; every other drawn actor still needs 0 px.
 * - C2 target "striker": the 1:1 striker art itself covers the keeper mouth beyond the Q13
 *   ceiling (the squad cannot remove it). The gate stays squad + gimmick humans <= the Q13
 *   ceiling, and coverage WITH the striker must stay <= `max`. `rig` scopes the pin to one rig
 *   (the other rig keeps the plain gate).
 */
export interface PinnedDeviation {
  readonly constraint: "C2" | "C3" | "C7";
  readonly target: "wall" | "gimmick_icons" | "striker" | "closing_pair";
  readonly rig?: HybridRigKind;
  readonly max: {
    readonly t0?: number;
    readonly meanPostKick?: number;
    readonly count?: number;
    readonly overlapPx?: number;
  };
  readonly reason: string;
}

export interface ClipGimmickAttachment {
  readonly id: GimmickId;
  /**
   * - drawn: the gimmick humans are drawn through the hybrid NPC path at their `sampleGimmicks`
   *   positions and timings (and count against the human budget).
   * - retired: the gimmick stays in `GIMMICK_BY_ANIMATION` (production cues unchanged) but the
   *   hybrid path never draws its actors (#10 linked wall, owner decision D3).
   */
  readonly mode: "drawn" | "retired";
  /** Back-of-shirt numbers of the gimmick humans in slot order (rival team), or empty. */
  readonly shirtNumbers: readonly number[];
}

export interface ClipSquadSpec {
  readonly clip: GoalAnimationId;
  readonly layout: SquadLayoutType;
  readonly actors: readonly SquadActorSpec[];
  readonly nearMiss?: { readonly actorId: string; readonly minM: 0.15; readonly maxM: 0.3 };
  readonly framingExceptions?: readonly FramingException[];
  readonly pinnedDeviations?: readonly PinnedDeviation[];
  readonly gimmick: ClipGimmickAttachment | null;
  /**
   * Containment of squad actors during the dolly (C1): `full_squad` keeps every player inside the
   * PAR through the dolly (owner-approved for #10 only); `fly_past` lets players leave through a
   * canvas edge.
   */
  readonly dollyContainment: "full_squad" | "fly_past";
  /**
   * PB05c `PlaceholderNumberSource` data: numbers per team, indexed by `numberSlot`. Teammate
   * lists never contain a shipped rig's jersey number (both rigs are #10). PB06 replaces it.
   */
  readonly placeholderShirtNumbers: { readonly rival: readonly number[]; readonly mate: readonly number[] };
}

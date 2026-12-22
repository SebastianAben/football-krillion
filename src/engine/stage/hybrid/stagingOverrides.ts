/**
 * Hybrid-only staging of a production timeline (pure): where the striker, keeper and ball go. Every
 * time stays the production value, so the stage events and sounds do not move.
 *
 * #3 `tap_in_goal_line_walk_in`, "The Wait". What the men do on these marks is in `clipActing.ts`:
 *
 *   0-150     the ball runs at his right boot while the keeper rushes out
 *   150       first touch: knocked past the keeper, who goes down for it a moment too late
 *   550       second touch: dead under his sole, just this side of the goal line, until contact
 *   1100      backheel (production contact)
 *   1300      over the line to the right of him, where nothing covers it
 */
import type { GoalAnimationId } from "@/contracts/game";
import { getAuthoredBackViewTimeline, type BackViewAnimationTimeline } from "../backViewTimeline";
import { HYBRID_CLIP_ACTING } from "./clipActing";
import { HYBRID_BALL_RADIUS_M } from "./npcBodyVolumes";

type Staging = Pick<BackViewAnimationTimeline, "strikerContact" | "ballStart" | "approach" | "ballTarget" | "keeper">;

const turf = (xM: number, zM: number) => ({ xM, yM: HYBRID_BALL_RADIUS_M, zM });
const ground = (xM: number, zM: number) => ({ xM, yM: 0, zM });

/** #3: the spot on the line where the ball waits, a boot's width right of the striker on both rigs. */
const WAIT_SPOT = turf(1.66, 0.2);

const HYBRID_STAGING: Readonly<Partial<Record<GoalAnimationId, Staging>>> = {
  tap_in_goal_line_walk_in: {
    strikerContact: ground(1.33, -0.1),
    ballStart: WAIT_SPOT,
    approach: {
      from: turf(0.6, 3.15),
      via: [
        { atMs: 150, to: turf(0.99, 2.2) },
        { atMs: 250, to: turf(1.26, 1.36) },
        { atMs: 400, to: turf(1.5, 0.68) },
        { atMs: 550, to: WAIT_SPOT },
      ],
    },
    ballTarget: turf(2.05, -1.45),
    keeper: {
      start: ground(-1.02, 2.45),
      setAtMs: 0,
      track: { kind: "rush", to: ground(-0.97, 2.85), startMs: 0, endMs: 150 },
      action: { kind: "smother", pushAtMs: 150, airMs: 150, apexYM: 0.16, to: ground(-0.45, 3.25) },
      aftermath: { kind: "lie" },
    },
  },
};

/** Clips whose resting ball is authored here, not derived from the contact boot. */
export function hasHybridBallStart(id: GoalAnimationId): boolean {
  return HYBRID_STAGING[id] !== undefined;
}

const cache = new Map<GoalAnimationId, BackViewAnimationTimeline>();

/** The authored production timeline with the hybrid staging applied (unframed, rig-neutral). */
export function getHybridAuthoredTimeline(id: GoalAnimationId): BackViewAnimationTimeline {
  const source = getAuthoredBackViewTimeline(id);
  const staging = HYBRID_STAGING[id];
  if (!staging) return source;
  const cached = cache.get(id);
  if (cached) return cached;
  const from = HYBRID_CLIP_ACTING[id]?.strikerStart;
  const staged = { ...source, ...staging, strikerStart: from ? { ...from, yM: 0 } : source.strikerStart };
  cache.set(id, staged);
  return staged;
}

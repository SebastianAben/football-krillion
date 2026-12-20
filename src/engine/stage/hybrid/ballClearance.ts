/**
 * PB05c C4 ball clearance (pure): a fixed-step sweep of the ball sphere against measured NPC body
 * volumes over the WHOLE ball track (approach + flight + rebound), plus the near-miss window.
 *
 * Body volume = a box around the feet: pose reach about the feet (x, `npcBodyVolumes`), pose
 * height + world lift (y), and `HYBRID_BODY_HALF_DEPTH_M` (z). The gap between the ball surface
 * and the box is the largest of the three axis gaps, so a positive gap means no contact.
 */
import type { PitchPoint } from "../pitchProjection";
import { HYBRID_BALL_RADIUS_M, HYBRID_NPC_BALL_CLEARANCE_M, hybridNpcBody } from "./npcBodyVolumes";
import type { HybridNpcPoseId } from "./types";

/** Body half-depth along z (m), as in the lab's 1 ms sweep test. */
export const HYBRID_BODY_HALF_DEPTH_M = 0.15;

export interface ClearanceBody {
  readonly id: string;
  readonly xM: number;
  readonly zM: number;
  readonly pose: HybridNpcPoseId;
  /** World lift of the feet (hop, bob) in metres. */
  readonly liftM: number;
}

/** Ball-surface to body-box gap (m); negative means the ball intersects the body. */
export function hybridBallBodyGapM(ball: PitchPoint, body: ClearanceBody): number {
  const volume = hybridNpcBody(body.pose);
  const gx = Math.abs(ball.xM - body.xM) - volume.halfWidthM - HYBRID_BALL_RADIUS_M;
  const gy = ball.yM - HYBRID_BALL_RADIUS_M - (volume.heightM + body.liftM);
  const gz = Math.abs(ball.zM - body.zM) - HYBRID_BODY_HALF_DEPTH_M - HYBRID_BALL_RADIUS_M;
  return Math.max(gx, gy, gz);
}

export interface ActorClearance {
  readonly id: string;
  readonly minGapM: number;
  readonly atMs: number;
  readonly pose: HybridNpcPoseId;
  readonly ball: PitchPoint;
}

export interface ClearanceSweepResult {
  readonly perActor: ReadonlyMap<string, ActorClearance>;
  /** Visible ball samples swept, total and per track segment (proves rebound coverage). */
  readonly samples: number;
  readonly samplesBySegment: Readonly<Record<string, number>>;
  /** Visible after-impact samples with the ball behind the goal line (z < -0.5 m). */
  readonly reboundSamplesBehindLine: number;
}

export interface ClearanceSweepInput {
  readonly startMs: number;
  readonly endMs: number;
  readonly stepMs: number;
  readonly ballAt: (wallMs: number) => { readonly position: PitchPoint; readonly visible: boolean; readonly segment: string };
  readonly bodiesAt: (wallMs: number) => readonly ClearanceBody[];
}

export function sweepHybridBallClearance(input: ClearanceSweepInput): ClearanceSweepResult {
  const perActor = new Map<string, ActorClearance>();
  const samplesBySegment: Record<string, number> = {};
  let samples = 0;
  let reboundSamplesBehindLine = 0;
  const steps = Math.floor((input.endMs - input.startMs) / input.stepMs + 1e-9);
  for (let step = 0; step <= steps; step += 1) {
    const ms = input.startMs + step * input.stepMs;
    const ball = input.ballAt(ms);
    if (!ball.visible) continue;
    samples += 1;
    samplesBySegment[ball.segment] = (samplesBySegment[ball.segment] ?? 0) + 1;
    if (ball.segment === "after_impact" && ball.position.zM < -0.5) reboundSamplesBehindLine += 1;
    for (const body of input.bodiesAt(ms)) {
      const gap = hybridBallBodyGapM(ball.position, body);
      const prev = perActor.get(body.id);
      if (!prev || gap < prev.minGapM) {
        perActor.set(body.id, { id: body.id, minGapM: gap, atMs: ms, pose: body.pose, ball: ball.position });
      }
    }
  }
  return { perActor, samples, samplesBySegment, reboundSamplesBehindLine };
}

export interface ClearanceVerdict {
  readonly ok: boolean;
  readonly violations: readonly string[];
  readonly nearMissGapM: number | null;
  readonly minOtherGapM: number;
}

/**
 * C4 verdict: every actor >= `HYBRID_NPC_BALL_CLEARANCE_M`; the declared near-miss actor inside
 * [minM, maxM] and the closest of all actors.
 */
export function judgeHybridBallClearance(
  sweep: ClearanceSweepResult,
  nearMiss?: { readonly actorId: string; readonly minM: number; readonly maxM: number },
): ClearanceVerdict {
  const violations: string[] = [];
  let minOther = Infinity;
  for (const entry of sweep.perActor.values()) {
    if (entry.minGapM < HYBRID_NPC_BALL_CLEARANCE_M) {
      violations.push(`C4 ${entry.id} gap ${entry.minGapM.toFixed(3)} m < ${HYBRID_NPC_BALL_CLEARANCE_M} at ${entry.atMs} ms (${entry.pose})`);
    }
    if (entry.id !== nearMiss?.actorId) minOther = Math.min(minOther, entry.minGapM);
  }
  let nearMissGapM: number | null = null;
  if (nearMiss) {
    const entry = sweep.perActor.get(nearMiss.actorId);
    if (!entry) {
      violations.push(`C4 near-miss actor ${nearMiss.actorId} never swept`);
    } else {
      nearMissGapM = entry.minGapM;
      if (entry.minGapM < nearMiss.minM || entry.minGapM > nearMiss.maxM) {
        violations.push(`C4 near miss ${nearMiss.actorId} ${entry.minGapM.toFixed(3)} m outside [${nearMiss.minM}, ${nearMiss.maxM}]`);
      }
      if (entry.minGapM > minOther) {
        violations.push(`C4 near-miss actor ${nearMiss.actorId} is not the closest (${minOther.toFixed(3)} m)`);
      }
    }
  }
  return { ok: violations.length === 0, violations, nearMissGapM, minOtherGapM: minOther };
}

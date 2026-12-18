import type { GoalAnimationId } from "@/contracts/game";
import type { PitchPoint } from "../pitchProjection";
import { GIMMICK_BY_ANIMATION, type GimmickId } from "./gimmickTypes";

/** Deterministic FNV-1a 32-bit hash for cosmetic rolls (never Math.random). */
export function fnv1a32(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Deterministic 1-in-8 (12.5%) Stadium Cat Easter egg roll for Half Field Shots (spec §B.3.3).
 */
export function rollStadiumCatCameo(
  animationId: GoalAnimationId,
  cosmeticSeed: number,
  forceCatCameo = false
): boolean {
  if (!animationId.startsWith("half_field_")) {
    return false;
  }
  if (forceCatCameo) {
    return true;
  }
  return fnv1a32(`${cosmeticSeed}:cat`) % 8 === 0;
}

export function getGimmickForAnimation(
  animationId: GoalAnimationId
): GimmickId | null {
  return GIMMICK_BY_ANIMATION[animationId] ?? null;
}

export interface BallFlightSampler {
  readonly flightStartMs: number;
  readonly impactAtMs: number;
  readonly sampleAtMs: (ms: number) => PitchPoint;
}

/**
 * Binary-searches the monotonic ball flight segment [flightStartMs, impactAtMs]
 * for the exact millisecond when `ball.zM` crosses `targetZM` (moving toward z=0).
 */
export function findBallCrossingMs(
  flight: BallFlightSampler,
  targetZM: number
): number {
  let lo = flight.flightStartMs;
  let hi = flight.impactAtMs;
  const startZ = flight.sampleAtMs(lo).zM;
  const endZ = flight.sampleAtMs(hi).zM;

  if (targetZM >= startZ) {
    return lo;
  }
  if (targetZM <= endZ) {
    return hi;
  }

  for (let iter = 0; iter < 18; iter += 1) {
    const mid = (lo + hi) * 0.5;
    const z = flight.sampleAtMs(mid).zM;
    if (z > targetZM) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return Math.round((lo + hi) * 0.5);
}

/**
 * Finds the millisecond when the ball reaches maximum `yM` during flight.
 */
export function findBallApexMs(flight: BallFlightSampler): number {
  const steps = 64;
  let bestMs = flight.flightStartMs;
  let bestY = -Infinity;
  const span = Math.max(1, flight.impactAtMs - flight.flightStartMs);
  for (let i = 0; i <= steps; i += 1) {
    const ms = flight.flightStartMs + (span * i) / steps;
    const y = flight.sampleAtMs(ms).yM;
    if (y > bestY) {
      bestY = y;
      bestMs = ms;
    }
  }
  return Math.round(bestMs);
}

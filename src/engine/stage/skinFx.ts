/**
 * PB06 skin effect hook. A skin names an effect in its data (`fxLayer`); an emitter here would throw
 * pixel particles round the striker while a clip plays. Nothing ships yet: the look needs the
 * owner's approval first, so the table is empty and no skin shows an effect.
 */
import type { SkinFx } from "./skinAppearance";

export interface ScreenPixelParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  size: number;
  color: number;
  lifeMs: number;
  maxLifeMs: number;
  readonly isStatic?: boolean;
}

export interface SkinFxMoment {
  /** Striker's feet on screen, in stage pixels. */
  readonly xPx: number;
  readonly yPx: number;
  readonly elapsedMs: number;
  readonly reducedMotion: boolean;
  readonly rng: () => number;
}

/** Particles born at this tick. */
export type SkinFxEmitter = (moment: SkinFxMoment) => readonly ScreenPixelParticle[];
export type SkinFxTable = Readonly<Partial<Record<SkinFx, SkinFxEmitter>>>;

export const SKIN_FX: SkinFxTable = {};

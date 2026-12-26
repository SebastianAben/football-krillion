/**
 * Skin effect hook (PB06, first effect in PB09). A skin names an effect in its data (`fxLayer`); the
 * painter here returns the pixels of one frame, drawn behind the striker while a clip plays. Effects
 * are only cosmetic, so they look the same in every mode.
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
}

export interface SkinFxPixel {
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly color: number;
}

export type SkinFxPainter = (moment: SkinFxMoment) => readonly SkinFxPixel[];
export type SkinFxTable = Readonly<Partial<Record<SkinFx, SkinFxPainter>>>;

const PRISM = [0xff5a5f, 0xffa53a, 0xffe45c, 0x5fe07a, 0x4aa8ff, 0xb77bff];
const CELL = 3;
/** Height of the ribbon's middle above the feet: the striker's hips. */
const HIPS = 54;
const MAX_LENGTH = 84;

/**
 * Mythic: a rainbow tail behind the striker, as long as the striker is fast. It is gone when the
 * striker stands still, after a cut to another shot, and with reduced motion.
 */
export function createMythicPrism(): SkinFxPainter {
  let last: SkinFxMoment | null = null;
  let vx = 0, vy = 0;
  return (moment) => {
    const { xPx, yPx, elapsedMs, reducedMotion } = moment;
    const dt = last ? elapsedMs - last.elapsedMs : -1;
    const dx = last ? xPx - last.xPx : 0, dy = last ? yPx - last.yPx : 0;
    if (dt < 0 || dt > 200 || Math.hypot(dx, dy) > 24) {
      vx = vy = 0;
    } else if (dt > 0) {
      const follow = 1 - Math.exp(-dt / 110);
      vx += (dx / dt * 1000 - vx) * follow;
      vy += (dy / dt * 1000 - vy) * follow;
    }
    last = moment;
    const speed = Math.hypot(vx, vy);
    const columns = Math.floor(Math.min(MAX_LENGTH, speed * 0.95) / CELL);
    if (reducedMotion || columns < 4) return [];
    const ux = vx / speed, uy = vy / speed;
    const redOnTop = ux < 0 ? -1 : 1;
    const pixels: SkinFxPixel[] = [];
    for (let i = 0; i < columns; i += 1) {
      const t = i / columns;
      const wave = Math.sin(i * 0.55 - elapsedMs / 70) * CELL * t;
      PRISM.forEach((color, band) => {
        // The end of the tail breaks up into single pixels.
        if (t > 0.55 && ((i * 7 + band * 5 + Math.floor(elapsedMs / 60)) % 9) / 9 < (t - 0.55) * 2) return;
        const across = (band - (PRISM.length - 1) / 2) * CELL + wave;
        pixels.push({
          x: Math.round(xPx - ux * i * CELL - uy * redOnTop * across),
          y: Math.round(yPx - HIPS - uy * i * CELL + ux * redOnTop * across),
          size: CELL, color,
        });
      });
    }
    return pixels;
  };
}

/** A painter remembers the striker's speed, so every stage needs its own. */
export const createSkinFx = (): SkinFxTable => ({ mythic_prism: createMythicPrism() });

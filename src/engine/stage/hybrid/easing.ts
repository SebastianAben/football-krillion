/**
 * Pure easing helpers shared by the hybrid Back-View lab and production (PB05c S1: moved verbatim
 * from `src/prototypes/animation-lab/arcadeAB/easing.ts`).
 */

export function clamp01(u: number): number {
  if (!Number.isFinite(u)) {
    return 0;
  }
  if (u <= 0) {
    return 0;
  }
  if (u >= 1) {
    return 1;
  }
  return u;
}

export function easeOutPow(u: number, p: number): number {
  const x = clamp01(u);
  return 1 - (1 - x) ** p;
}

export function invertEaseOutPow(tE: number, p: number): number {
  const y = clamp01(tE);
  return 1 - (1 - y) ** (1 / p);
}

export function easeOutCubic(u: number): number {
  const x = clamp01(u);
  return 1 - (1 - x) ** 3;
}

export function easeInOutCubic(u: number): number {
  const x = clamp01(u);
  return x < 0.5 ? 4 * x * x * x : 1 - ((-2 * x + 2) ** 3) / 2;
}

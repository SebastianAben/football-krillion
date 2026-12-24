/** Pure easing helpers for the hybrid Back-View. */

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

export function easeOutCubic(u: number): number {
  const x = clamp01(u);
  return 1 - (1 - x) ** 3;
}

export function easeInOutCubic(u: number): number {
  const x = clamp01(u);
  return x < 0.5 ? 4 * x * x * x : 1 - ((-2 * x + 2) ** 3) / 2;
}

/**
 * Pure screen-space helpers for the hybrid Back-View renderer (PB05c S1: `computeScreenVelocityOctant`
 * moved verbatim from the lab `obliqueProjection.ts`; the rest of that Prototype B projection stays
 * in the lab).
 */

/**
 * Snaps a screen-space velocity vector (dx, dy) to one of 8 octants (0..7),
 * where 0 = right (+x), 1 = down-right, 2 = down (+y), ..., 7 = up-right.
 */
export function computeScreenVelocityOctant(dx: number, dy: number): number {
  if (dx === 0 && dy === 0) {
    return 0;
  }
  const angle = Math.atan2(dy, dx);
  const octant = Math.round(angle / (Math.PI / 4));
  return ((octant % 8) + 8) % 8;
}

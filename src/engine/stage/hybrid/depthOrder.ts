/** Painter's-order depth key for the hybrid Back-View renderer (PB05c S1: moved verbatim from the lab `hybridFraming.ts`). */

/**
 * Painter's-order key shared by every depth-sorted draw (ball, keeper, striker, wall, squad,
 * goal frame): world z in cm, so nearer (larger z, closer to the camera) draws later. The ball
 * gets +10 (0.1 m) so it never vanishes behind a figure standing on exactly its depth.
 */
export function hybridDepthKey(zM: number, kind: "actor" | "ball" | "icon" = "actor"): number {
  return Math.round(zM * 100) + (kind === "ball" ? 10 : kind === "icon" ? 15 : 0);
}

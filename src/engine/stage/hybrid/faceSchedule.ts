/**
 * PB05c §3 face schedule (pure). Ported from the lab `hybridChoreography.ts` beats onto the
 * production anchors (§4.2), wall clock:
 * - striker: focus -> grit (coil) -> wide (contact, watching the flight) -> grin/happy (post),
 *   with the cheek reveal widening (4 -> 7 columns) once the ball is nearly in;
 * - keeper: focus -> brace (from 180 ms before contact) -> shock (impact freeze) -> dazed ->
 *   despair on a goal; a save/miss relaxes back to focus.
 * The lab timings are kept relative to the anchors (coil 240..60 ms before contact, follow-through
 * 0..80 ms after the flight starts).
 */
import type { HybridClipAnchors } from "./clipAnchors";
import type { NpcFaceState, StrikerFaceState } from "./types";

export interface HybridStrikerFace {
  readonly face: StrikerFaceState;
  /** Cheek-reveal columns (0 = no reveal, front face only on front-facing art). */
  readonly cheekCols: 0 | 4 | 7;
}

const NONE: HybridStrikerFace = { face: "none", cheekCols: 0 };

export function hybridStrikerFaceAt(anchors: HybridClipAnchors, wallMs: number): HybridStrikerFace {
  const { contact: c, flight: f, impact: i, post } = anchors.wall;
  if (wallMs < c - 240) return NONE;
  if (wallMs < c - 60) return { face: "grit", cheekCols: 4 };
  if (wallMs < c) return NONE; // smear frames: the head is a blur
  if (wallMs < f) return { face: "wide", cheekCols: 4 };
  if (wallMs < f + 80) return { face: "grit", cheekCols: 7 };
  if (wallMs < f + 120) return NONE;
  if (wallMs < post) return { face: "wide", cheekCols: wallMs >= i - 150 ? 7 : 4 };
  if (!anchors.goal) return { face: "wide", cheekCols: 7 };
  return { face: wallMs < post + 50 ? "grin" : "happy", cheekCols: wallMs < post + 34 ? 7 : 0 };
}

export function hybridKeeperFaceAt(anchors: HybridClipAnchors, wallMs: number): NpcFaceState {
  const { contact: c, impact: i, impactEnd } = anchors.wall;
  if (wallMs < c - 180) return "focus";
  if (wallMs < i) return "brace";
  if (wallMs < impactEnd) return "shock";
  if (!anchors.goal) return "focus";
  return wallMs - impactEnd < 250 ? "dazed" : "despair";
}

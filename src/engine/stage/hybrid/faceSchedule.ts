/**
 * PB05c §3 face schedule (pure). Ported from the lab `hybridChoreography.ts` beats onto the
 * production anchors (§4.2), wall clock:
 * - striker: focus -> grit (coil) -> wide (contact, watching the flight) -> grin/happy (post);
 * - keeper: focus -> brace (from 180 ms before contact) -> shock (impact freeze) -> dazed ->
 *   despair on a goal; a save/miss relaxes back to focus.
 * The lab timings are kept relative to the anchors (coil 240..60 ms before contact, follow-through
 * 0..80 ms after the flight starts).
 */
import type { HybridClipAnchors } from "./clipAnchors";
import type { NpcFaceState, StrikerFaceState } from "./types";

/** Shown only on front-facing art. */
export function hybridStrikerFaceAt(anchors: HybridClipAnchors, wallMs: number): StrikerFaceState {
  const { contact: c, flight: f, post } = anchors.wall;
  if (wallMs < c - 240) return "none";
  if (wallMs < c - 60) return "grit";
  if (wallMs < c) return "none"; // smear frames: the head is a blur
  if (wallMs < f) return "wide";
  if (wallMs < f + 80) return "grit";
  if (wallMs < f + 120) return "none";
  if (wallMs < post) return "wide";
  if (!anchors.goal) return "wide";
  return wallMs < post + 50 ? "grin" : "happy";
}

export function hybridKeeperFaceAt(anchors: HybridClipAnchors, wallMs: number): NpcFaceState {
  const { contact: c, impact: i, impactEnd } = anchors.wall;
  if (wallMs < c - 180) return "focus";
  if (wallMs < i) return "brace";
  if (wallMs < impactEnd) return "shock";
  if (!anchors.goal) return "focus";
  return wallMs - impactEnd < 250 ? "dazed" : "despair";
}

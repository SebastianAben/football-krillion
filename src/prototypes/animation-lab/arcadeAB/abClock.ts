/**
 * Clip beat tables and 60 Hz tick quantization for the arcade stage.
 */

import { AB_CLIP_DURATION_MS } from "../types";
import type { AbClipBeats, AbClipId } from "./abTypes";

export const AB_TICK_MS = 1000 / 60;
export const REDUCED_MOTION_HITSTOP_CAP_MS = 83;

interface RawClipBeats {
  readonly leadB: number;
  readonly contactHitstopB: number;
  readonly flightB: number;
  readonly impactHitstopB: number;
  readonly durationMs: number;
}

const RAW_CLIP_BEATS: Readonly<Record<AbClipId, RawClipBeats>> = {
  ab_curler_wall: {
    leadB: 420,
    contactHitstopB: 50,
    flightB: 520,
    impactHitstopB: 67,
    durationMs: AB_CLIP_DURATION_MS.ab_curler_wall,
  },
  ab_thunder_linked: {
    leadB: 460,
    contactHitstopB: 67,
    flightB: 300,
    impactHitstopB: 83,
    durationMs: AB_CLIP_DURATION_MS.ab_thunder_linked,
  },
};

function capHitstop(ms: number, reducedMotion: boolean): number {
  return reducedMotion ? Math.min(ms, REDUCED_MOTION_HITSTOP_CAP_MS) : ms;
}

export function getClipBeats(
  clip: AbClipId,
  reducedMotion: boolean
): AbClipBeats {
  const raw = RAW_CLIP_BEATS[clip];
  const contactHitstopB = capHitstop(raw.contactHitstopB, reducedMotion);
  const impactHitstopB = capHitstop(raw.impactHitstopB, reducedMotion);

  return {
    leadB: raw.leadB,
    contactHitstopB,
    flightB: raw.flightB,
    impactHitstopB,
    durationMs: raw.durationMs,
    impactMs: raw.leadB + contactHitstopB + raw.flightB,
  };
}

export function quantizeToTickMs(ms: number): number {
  if (!Number.isFinite(ms) || ms <= 0) {
    return 0;
  }
  const tickIndex = Math.floor((ms + 1e-9) / AB_TICK_MS);
  return tickIndex * AB_TICK_MS;
}

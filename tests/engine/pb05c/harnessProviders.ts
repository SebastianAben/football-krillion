/**
 * Test-side renderer-exact boxes for the PB05c constraint harness: the striker and keeper need the
 * Option A atlas bboxes, which production modules may not import (spec §1.2), so the tests inject
 * them. Striker: 1:1 art (never resampled) on the hybrid projection of the production striker
 * position, frame / mirror / lift from `selectOptionAFrame`. Keeper: the lab's perspective-true box
 * including ready bob and the production small-bucket fallback. #3 draws its striker from the small
 * sheet and sets a lying keeper on the turf by his own last row (`hybridRenderer.ts`).
 */
import atlas from "../../../public/art/sprites/option-a/atlas-manifest.json";
import small from "../../../public/art/sprites/option-a/striker-small.json";
import type { GoalAnimationId } from "@/contracts/game";
import type { BackViewAnimationSample } from "@/engine/stage/backViewTimeline";
import { getOptionAKeeperFrameClass, type OptionAKeeperFrameId } from "@/engine/stage/optionAFrameIds";
import { resolveKeeperFrameForBucket, selectOptionAFrame } from "@/engine/stage/optionAFrameTimeline";
import { projectPitch } from "@/engine/stage/pitchProjection";
import { sampleHybridKeeperActing, sampleHybridStrikerActing } from "@/engine/stage/hybrid/clipActing";
import type { HybridHarnessProviders } from "@/engine/stage/hybrid/constraintHarness";
import type { ScreenBox } from "@/engine/stage/hybrid/framingCheck";
import type { HybridCameraState, HybridRigKind } from "@/engine/stage/hybrid/types";
import { resolveHybridKeeperLod } from "@/engine/stage/hybrid/perspectiveLod";
import { applyHybridStrikerLeadIn } from "@/engine/stage/hybrid/strikerLeadIn";
import { STRIKER_SMALL_AX, STRIKER_SMALL_AY, type StrikerSmallManifest } from "@/engine/stage/strikerSmall";

type FrameMeta = { readonly bbox: readonly number[] };

export function strikerBoxProvider(clip: GoalAnimationId, rig: HybridRigKind, reducedMotion: boolean) {
  const art = rig === "bear" ? atlas.bear : atlas.striker;
  const frames = art.frames as unknown as Readonly<Record<string, FrameMeta>>;
  return (sample: BackViewAnimationSample, camera: HybridCameraState, wallMs: number): ScreenBox | null => {
    if (!sample.striker.visible) return null;
    const p = projectPitch(sample.striker.position, camera);
    if (!p.visible) return null;
    const acting = sampleHybridStrikerActing(clip, sample.animClockMs, reducedMotion);
    if (acting) {
      const [l, t, r, b] = (small as unknown as StrikerSmallManifest)[rig][acting.frame].bbox;
      return {
        left: p.screenX + l - STRIKER_SMALL_AX, right: p.screenX + r + 1 - STRIKER_SMALL_AX,
        top: p.screenY + t - STRIKER_SMALL_AY, bottom: p.screenY + b + 1 - STRIKER_SMALL_AY,
      };
    }
    // Hybrid striker lead-in (#9, owner 2026-12-20): the harness checks what the hybrid stage draws.
    const sel = applyHybridStrikerLeadIn(clip, wallMs, selectOptionAFrame(clip, wallMs, { rigKind: rig, reducedMotion }));
    const [left, top, right, bottom] = (frames[sel.frameId] ?? frames.idle_0!).bbox as [number, number, number, number];
    const feet = p.screenY - sel.liftPx;
    return {
      left: p.screenX + (sel.mirror ? art.ax - right : left - art.ax),
      right: p.screenX + (sel.mirror ? art.ax - left : right - art.ax),
      top: feet + top - art.ay,
      bottom: feet + Math.max(0, bottom - art.ay),
    };
  };
}

export function keeperBoxProvider(clip?: GoalAnimationId) {
  return (sample: BackViewAnimationSample, camera: HybridCameraState): ScreenBox | null => {
    const keeper = projectPitch(sample.keeper.position, camera);
    const { bucket, drawScale } = resolveHybridKeeperLod(keeper.scale);
    const art = atlas.keeper.buckets[bucket];
    const frame = resolveKeeperFrameForBucket(sample.keeper.frameId, bucket);
    const frames: Record<string, number[]> = art.bboxes;
    const [left, top, right, bottom] = frames[frame]! as [number, number, number, number];
    const ay = art.bboxes.ready_0[3]! + 1;
    const grounded = clip !== undefined && sampleHybridKeeperActing(clip, sample.animClockMs, false) !== null;
    const onTurf = grounded && getOptionAKeeperFrameClass(frame as OptionAKeeperFrameId) === "LYING";
    const foot = keeper.screenY + sample.keeper.bobY + (onTurf ? 0 : (bottom + 1 - ay) * drawScale);
    return {
      left: keeper.screenX + (left - art.ax) * drawScale,
      right: keeper.screenX + (right + 1 - art.ax) * drawScale,
      top: foot - Math.round((bottom - top + 1) * drawScale),
      bottom: foot,
    };
  };
}

export function harnessProviders(clip: GoalAnimationId, rig: HybridRigKind, reducedMotion: boolean): HybridHarnessProviders {
  return { strikerBox: strikerBoxProvider(clip, rig, reducedMotion), keeperBox: keeperBoxProvider(clip) };
}

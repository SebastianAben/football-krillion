/**
 * PB05c §1.5 `ClipDirector` seam (type-only). `StadiumStageController` picks one director per
 * `PLAY_ANIMATION`: `LegacyBackViewDirector` (today's code path, unchanged) or `HybridDirector`
 * (clips in `HYBRID_CLIPS`, or every clip under `/?debug=1&hybrid=all`).
 *
 * Deviation from the spec sketch (`apply(elapsedMs, animClockMs)` "writes sprites, emits the same
 * events"): the director supplies the per-tick SAMPLE and the extra sprite writes, while the host
 * keeps emitting every stage event (contact / impact / touch / cue / complete) from that sample on
 * its own running-sum clock. Event parity with the legacy director (C12) is therefore structural:
 * one emission path, two sample sources whose beats come from the same production timeline (D2).
 */
import type { GoalAnimationId } from "@/contracts/game";
import type { BackViewAnimationSample, StrikerRigKind } from "../backViewTimeline";

export interface ClipApplyContext {
  /** A T5 keeper override (gimmick) owns the keeper sprite this tick. */
  readonly keeperOverrideActive: boolean;
  /** Lowest window row in stage space (overscan), for the pitch surface height. */
  readonly windowBottom: number;
  /** World container shake/punch offset this frame (debug boxes). */
  readonly worldOffset: { readonly x: number; readonly y: number };
}

export interface ClipDirector {
  readonly kind: "legacy" | "hybrid";
  begin(clip: GoalAnimationId, rig: StrikerRigKind, seed: number, reducedMotion: boolean): void;
  /** The stage sample at wall-clock `elapsedMs` (host running-sum clock, 1000/60 per tick). */
  sample(elapsedMs: number): BackViewAnimationSample;
  /** Extra sprite writes after the host applied `sample` (legacy: none). */
  apply(sample: BackViewAnimationSample, elapsedMs: number, context: ClipApplyContext): void;
  /** RESET_STAGE / advance from `reveal_holding`: freeze on the current frame. */
  skipToEpilogueEnd(): void;
  /** Clip over (or reset): release the director's sprites and hand the host its layers back. */
  end(): void;
}

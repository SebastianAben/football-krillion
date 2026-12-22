/**
 * PB05c S5 `HybridDirector`: the `ClipDirector` for hybrid clips (impure, owns the renderer's clip
 * state). Per tick it evaluates the S4 camera preset, samples the production timeline through that
 * lens (`sampleHybridClipFrame`), and after the host applied the sample it draws the squad
 * (authored clips: #7, #10), the gimmick humans, the hybrid keeper LOD/face and the pitch/backdrop.
 *
 * Clips without an authored squad spec play with what exists (camera, ball, keeper, gimmick
 * humans); `squadAuthored` tells the lab to label them.
 */
import type { GoalAnimationId } from "@/contracts/game";
import type { ModularSpriteRigSpec } from "@/contracts/skins";
import type { BackViewAnimationSample, BackViewAnimationTimeline, StrikerRigKind } from "../backViewTimeline";
import { sampleHybridBallFlight } from "../hybrid/ballTrack";
import { sampleCurlTrail, type ScreenRect } from "../hybridBallLook";
import { GIMMICK_BY_ANIMATION } from "../gimmicks/gimmickTypes";
import {
  evaluateHybridClipCamera,
  getHybridBackViewTimeline,
  resolveHybridCameraPreset,
  sampleHybridClipFrame,
} from "../hybrid/cameraPresets";
import { hybridClipTickTimesMs, resolveHybridClipAnchors, type HybridClipAnchors } from "../hybrid/clipAnchors";
import type { ClipApplyContext, ClipDirector } from "../hybrid/clipDirector";
import { HYBRID_CLIP_SQUADS } from "../hybrid/clips";
import { hybridKeeperFaceAt, hybridStrikerFaceAt } from "../hybrid/faceSchedule";
import { applyHybridStrikerLeadIn } from "../hybrid/strikerLeadIn";
import type { OptionAFrameSelection } from "../optionAFrameTimeline";
import { createHybridGimmickContext, sampleHybridGimmickHumans, type HybridGimmickContext } from "../hybrid/gimmickActors";
import { createHybridSquadContext, sampleHybridSquadActors, type HybridSquadContext } from "../hybrid/squadSampler";
import type { ClipGimmickAttachment, ClipSquadSpec } from "../hybrid/squadTypes";
import type { CameraPreset, HybridCameraState, ReducedMotionCameraPolicy } from "../hybrid/types";
import type { HybridRenderActor, HybridRenderer } from "./hybridRenderer";
import { PlaceholderNumberSource, type ShirtNumberSource } from "./shirtNumberLayer";

export interface HybridDirectorSettings {
  /** D6 / Q5 owner decision: `hold_wide`. */
  readonly reducedMotionPolicy: ReducedMotionCameraPolicy;
  /** Q10 pending: hard cut by default, 200 ms lens blend behind this switch. */
  readonly transition: "cut" | "blend";
  readonly silhouette: boolean;
}

/** Kit + number baked into the Option A striker atlas (no equipped rig yet). */
const ATLAS_KIT_HEX = "#E84C3D";
const ATLAS_JERSEY_NUMBER = 10;

export const DEFAULT_HYBRID_DIRECTOR_SETTINGS: HybridDirectorSettings = {
  reducedMotionPolicy: "hold_wide",
  transition: "cut",
  silhouette: false,
};

interface ClipState {
  readonly clip: GoalAnimationId;
  readonly rig: StrikerRigKind;
  readonly seed: number;
  readonly reducedMotion: boolean;
  readonly timeline: BackViewAnimationTimeline;
  readonly preset: CameraPreset;
  readonly anchors: HybridClipAnchors;
  readonly spec: ClipSquadSpec | null;
  readonly squad: HybridSquadContext | null;
  readonly gimmicks: HybridGimmickContext;
  readonly numbers: ReadonlyMap<string, number | null>;
  readonly wideCamera: HybridCameraState;
}

/** The clip's gimmick on the hybrid path: the spec's attachment, else drawn as in PB05b. */
function attachmentFor(clip: GoalAnimationId, spec: ClipSquadSpec | null): ClipGimmickAttachment | null {
  if (spec) return spec.gimmick;
  const id = GIMMICK_BY_ANIMATION[clip];
  return id ? { id, mode: "drawn", shirtNumbers: [] } : null;
}

export class HybridDirector implements ClipDirector {
  readonly kind = "hybrid" as const;
  private state: ClipState | null = null;
  private camera: HybridCameraState | null = null;
  private lastLabel: HybridCameraState["presetLabel"] | null = null;
  private lastStrikerSelection: OptionAFrameSelection | null = null;
  private frozenAt: number | null = null;
  private prewarmTimer: ReturnType<typeof setTimeout> | null = null;
  settings: HybridDirectorSettings = DEFAULT_HYBRID_DIRECTOR_SETTINGS;

  constructor(
    private readonly renderer: HybridRenderer | null,
    private readonly getRig: () => ModularSpriteRigSpec | null,
    private readonly numberSource: (spec: ClipSquadSpec | null) => ShirtNumberSource = (spec) => new PlaceholderNumberSource(spec),
  ) {}

  /** True when the playing clip has an authored squad spec (S3/S6-S9). */
  get squadAuthored(): boolean {
    return (this.state?.spec ?? null) !== null;
  }

  get currentCamera(): HybridCameraState | null {
    return this.camera;
  }

  get timeline(): BackViewAnimationTimeline | null {
    return this.state?.timeline ?? null;
  }

  begin(clip: GoalAnimationId, rig: StrikerRigKind, seed: number, reducedMotion: boolean): void {
    this.cancelPrewarm();
    const timeline = getHybridBackViewTimeline(clip, rig);
    const preset = resolveHybridCameraPreset(timeline);
    const anchors = resolveHybridClipAnchors(timeline, reducedMotion);
    const spec = HYBRID_CLIP_SQUADS[clip] ?? null;
    const squad = spec ? createHybridSquadContext(spec, timeline, reducedMotion) : null;
    const gimmicks = createHybridGimmickContext(timeline, attachmentFor(clip, spec));
    const equipped = this.getRig();
    const numbers = this.numberSource(spec).numbersFor({
      clip, seed,
      strikerNumber: equipped ? equipped.jerseyNumber : ATLAS_JERSEY_NUMBER,
      keeperNumber: null,
      mates: spec ? spec.actors.filter((a) => a.team === "mate").map((a) => a.id) : [],
      rivals: spec ? spec.actors.filter((a) => a.team === "rival").map((a) => a.id) : [],
    });
    const wideCamera = evaluateHybridClipCamera(preset, timeline, anchors, rig, timeline.contactTimeMs, this.settings.reducedMotionPolicy);
    this.state = { clip, rig, seed, reducedMotion, timeline, preset, anchors, spec, squad, gimmicks, numbers, wideCamera };
    this.camera = null;
    this.lastLabel = null;
    this.lastStrikerSelection = null;
    this.frozenAt = null;
    this.renderer?.beginClip(`${clip}|${rig}|${equipped?.jerseyPrimaryHex ?? ATLAS_KIT_HEX}|${reducedMotion}`);
    this.schedulePrewarm();
  }

  private cameraAt(elapsedMs: number): HybridCameraState {
    const s = this.state!;
    return evaluateHybridClipCamera(
      s.preset, s.timeline, s.anchors, s.rig, elapsedMs,
      this.settings.reducedMotionPolicy, this.settings.transition,
    );
  }

  sample(elapsedMs: number): BackViewAnimationSample {
    const s = this.state;
    if (!s) throw new Error("HybridDirector.sample before begin");
    const camera = this.cameraAt(elapsedMs);
    this.camera = camera;
    return sampleHybridClipFrame(s.timeline, elapsedMs, s.reducedMotion, camera);
  }

  /** The trail follows the same flight override and lens as the ball. */
  curlTrailAt(sample: BackViewAnimationSample, elapsedMs: number, zone: ScreenRect): ScreenRect[] | null {
    const s = this.state;
    return s ? sampleCurlTrail(s.timeline, sampleHybridBallFlight, sample, elapsedMs, zone, s.reducedMotion) : null;
  }

  /**
   * Striker Option A frame on the hybrid path: the production selection with the hybrid lead-in
   * swapped in (#9, owner 2026-12-20: no chest trap before the chipped half volley).
   */
  strikerFrame(clip: GoalAnimationId, elapsedMs: number, selection: OptionAFrameSelection): OptionAFrameSelection {
    const resolved = applyHybridStrikerLeadIn(clip, elapsedMs, selection);
    this.lastStrikerSelection = resolved;
    return resolved;
  }

  /** Squad + gimmick humans at this tick (also used by prewarm and tests). */
  actorsAt(elapsedMs: number, animClockMs: number, camera: HybridCameraState): HybridRenderActor[] {
    const s = this.state;
    if (!s) return [];
    const out: HybridRenderActor[] = [];
    if (s.squad) {
      for (const a of sampleHybridSquadActors(s.squad, elapsedMs, camera)) out.push({ ...a, kind: "squad" });
    }
    for (const g of sampleHybridGimmickHumans(s.gimmicks, elapsedMs, animClockMs, camera.camZ, s.reducedMotion, s.seed, camera)) {
      out.push({ ...g, kind: "gimmick", role: g.role });
    }
    return out;
  }

  apply(sample: BackViewAnimationSample, elapsedMs: number, context: ClipApplyContext): void {
    const s = this.state;
    const camera = this.camera;
    if (!s || !camera || !this.renderer) return;
    // Epilogue ticks run past durationMs: the squad and gimmick humans hold the last clip frame.
    const at = Math.min(s.timeline.durationMs, this.frozenAt ?? elapsedMs);
    const label = camera.presetLabel;
    const cut = this.lastLabel !== null && label !== this.lastLabel && (label === "cut" || this.lastLabel === "dolly");
    this.lastLabel = label;
    const rig = this.getRig();
    const strikerFaceState = hybridStrikerFaceAt(s.anchors, at);
    const lookDir: -1 | 0 | 1 = sample.ball.projected.screenX === sample.striker.projected.screenX
      ? 0
      : sample.ball.projected.screenX > sample.striker.projected.screenX
        ? 1
        : -1;
    this.renderer.render({
      camera,
      wideCamera: s.wideCamera,
      actors: this.actorsAt(at, sample.animClockMs, camera),
      strikerZ: sample.striker.position.zM,
      striker: this.lastStrikerSelection
        ? {
            frameId: this.lastStrikerSelection.frameId,
            mirror: this.lastStrikerSelection.mirror,
            isBear: s.rig === "bear",
            face: strikerFaceState.face,
            cheekCols: strikerFaceState.cheekCols,
            lookDir,
          }
        : null,
      keeper: context.keeperOverrideActive || !sample.keeper.projected.visible
        ? null
        : {
            position: sample.keeper.position,
            frameId: sample.keeper.frameId,
            bobY: sample.keeper.bobY,
            face: hybridKeeperFaceAt(s.anchors, at),
          },
      numbers: s.numbers,
      teamKit: { primaryHex: rig?.jerseyPrimaryHex ?? ATLAS_KIT_HEX },
      nowMs: at,
      frozen: sample.isFreezeFrame,
      cut,
      windowBottom: context.windowBottom,
      reducedMotion: s.reducedMotion,
      silhouette: this.settings.silhouette,
      ball: { position: sample.ball.position, visible: sample.ball.visible },
      worldOffset: context.worldOffset,
    });
  }

  skipToEpilogueEnd(): void {
    if (this.state) this.frozenAt = this.state.timeline.durationMs;
  }

  end(): void {
    this.cancelPrewarm();
    this.state = null;
    this.camera = null;
    this.lastStrikerSelection = null;
    this.renderer?.endClip();
  }

  /** Builds the clip's squad textures in small chunks while the clip starts (lab `prewarmSquad`). */
  private schedulePrewarm(): void {
    const s = this.state;
    const renderer = this.renderer;
    if (!s || !renderer || !s.squad || typeof setTimeout !== "function") return;
    const ticks = hybridClipTickTimesMs(s.timeline.durationMs);
    const kit = { primaryHex: this.getRig()?.jerseyPrimaryHex ?? ATLAS_KIT_HEX };
    let i = 0;
    const step = () => {
      this.prewarmTimer = null;
      if (this.state !== s) return;
      const started = Date.now();
      while (i < ticks.length && Date.now() - started < 2) {
        const t = ticks[i]!;
        const camera = this.cameraAt(t);
        renderer.prewarm(this.actorsAt(t, t, camera), camera, s.wideCamera, kit);
        i += 3;
      }
      if (i < ticks.length) this.prewarmTimer = setTimeout(step, 0);
    };
    this.prewarmTimer = setTimeout(step, 0);
  }

  private cancelPrewarm(): void {
    if (this.prewarmTimer !== null) clearTimeout(this.prewarmTimer);
    this.prewarmTimer = null;
  }
}

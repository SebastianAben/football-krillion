/**
 * PB05c `HybridDirector`: runs every goal and miss clip (impure, owns the renderer's clip state).
 * The host (`StadiumStageController`) keeps the clock and emits every stage event from the samples
 * it gets here, so event timing always comes from the production timeline (C12, D2). Per tick it evaluates the S4 camera preset, samples the production timeline through that
 * lens (`sampleHybridClipFrame`), and after the host applied the sample it draws the squad
 * (authored clips: #7, #10), the gimmick humans, the hybrid keeper LOD/face and the pitch/backdrop.
 *
 * Clips without an authored squad spec play with what exists (camera, ball, keeper, gimmick
 * humans); `squadAuthored` tells the lab to label them.
 */
import { HYBRID_SCENES, sampleScene, type SceneSample } from "../hybrid/scenes";
import type { HybridScene } from "../hybrid/scenes/types";
import type { GoalAnimationId } from "@/contracts/game";
import type { SignatureCelebrationHook } from "@/contracts/celebrations";
import type { ModularSpriteRigSpec } from "@/contracts/skins";
import { signatureBeatAt } from "../celebrationPlan";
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
import { HYBRID_CLIP_SQUADS } from "../hybrid/clips";
import { hybridKeeperFaceAt, hybridStrikerFaceAt } from "../hybrid/faceSchedule";
import { sampleHybridKeeperActing, sampleHybridStrikerActing } from "../hybrid/clipActing";
import { applyHybridStrikerLeadIn } from "../hybrid/strikerLeadIn";
import type { OptionAFrameSelection } from "../optionAFrameTimeline";
import type { StrikerSmallFrame } from "../strikerSmall";
import { createHybridGimmickContext, sampleHybridGimmickHumans, type HybridGimmickContext } from "../hybrid/gimmickActors";
import { createHybridSquadContext, sampleHybridSquadActors, type HybridSquadContext } from "../hybrid/squadSampler";
import type { ClipGimmickAttachment, ClipSquadSpec } from "../hybrid/squadTypes";
import type { CameraPreset, HybridCameraState, ReducedMotionCameraPolicy } from "../hybrid/types";
import { pickRivalKit, type RivalKit } from "../hybrid/rivalKit";
import { shirtNumberRoster } from "../hybrid/shirtNumberRoster";
import { allocateShirtNumbers, KEEPER_SHIRT_NUMBER } from "../hybrid/shirtNumbers";
import { pickKeeperKit, type KeeperKit } from "../keeperKit";
import { isOptionAStripedKit } from "../optionAAtlas";
import type { HybridRenderActor, HybridRenderer, HybridRenderFrame } from "./hybridRenderer";

export interface HybridDirectorSettings {
  /** D6 / Q5 owner decision: `hold_wide`. */
  readonly reducedMotionPolicy: ReducedMotionCameraPolicy;
  readonly silhouette: boolean;
}

/** Kit + number baked into the Option A striker atlas (no equipped rig yet). */
const ATLAS_KIT_HEX = "#E84C3D";
const ATLAS_JERSEY_NUMBER = 10;

export const DEFAULT_HYBRID_DIRECTOR_SETTINGS: HybridDirectorSettings = {
  reducedMotionPolicy: "hold_wide",
  silhouette: false,
};

/** What the host knows and the director needs when it draws. */
interface ClipApplyContext {
  /** A T5 keeper override (gimmick) owns the keeper sprite this tick. */
  readonly keeperOverrideActive: boolean;
  /** Lowest window row in stage space (overscan), for the pitch surface height. */
  readonly windowBottom: number;
  /** World container shake/punch offset this frame (debug boxes). */
  readonly worldOffset: { readonly x: number; readonly y: number };
}

interface ClipState {
  readonly clip: GoalAnimationId;
  readonly rig: StrikerRigKind;
  readonly seed: number;
  readonly reducedMotion: boolean;
  readonly timeline: BackViewAnimationTimeline;
  readonly preset: CameraPreset;
  readonly anchors: HybridClipAnchors;
  readonly scene?: HybridScene;
  readonly spec: ClipSquadSpec | null;
  readonly squad: HybridSquadContext | null;
  readonly gimmicks: HybridGimmickContext;
  readonly numbers: ReadonlyMap<string, number>;
  readonly wideCamera: HybridCameraState;
  readonly signature?: SignatureCelebrationHook;
}

/** The clip's gimmick on the hybrid path: the spec's attachment, else drawn as in PB05b. */
function attachmentFor(clip: GoalAnimationId, spec: ClipSquadSpec | null): ClipGimmickAttachment | null {
  if (spec) return spec.gimmick;
  const id = GIMMICK_BY_ANIMATION[clip];
  return id ? { id, mode: "drawn" } : null;
}

export class HybridDirector {
  private state: ClipState | null = null;
  private draw: SceneSample | undefined;
  get sceneActive() {return !!this.state?.scene;}
  get catSpot() {return this.state?.scene?.catSpot;}
  get goalZM() {return this.draw?.frame.goalZM ?? 0;}
  private camera: HybridCameraState | null = null;
  private lastLabel: HybridCameraState["presetLabel"] | null = null;
  private lastStrikerSelection: Pick<OptionAFrameSelection, "frameId" | "mirror"> | null = null;
  /** The host drew a slide or backflip cell, which has no face. */
  private strikerFaceless = false;
  private frozenAt: number | null = null;
  private prewarmTimer: ReturnType<typeof setTimeout> | null = null;
  settings: HybridDirectorSettings = DEFAULT_HYBRID_DIRECTOR_SETTINGS;

  constructor(
    private readonly renderer: HybridRenderer | null,
    private readonly getRig: () => ModularSpriteRigSpec | null,
  ) {}

  /** True when the playing clip has an authored squad spec (S3/S6-S9). */
  get squadAuthored(): boolean {
    return this.sceneActive || (this.state?.spec ?? null) !== null;
  }

  get currentCamera(): HybridCameraState | null {
    return this.camera;
  }

  get timeline(): BackViewAnimationTimeline | null {
    return this.state?.timeline ?? null;
  }

  begin(clip: GoalAnimationId, rig: StrikerRigKind, seed: number, reducedMotion: boolean, signature?: SignatureCelebrationHook): void {
    this.cancelPrewarm();
    const timeline = getHybridBackViewTimeline(clip, rig);
    const preset = resolveHybridCameraPreset(timeline);
    const anchors = resolveHybridClipAnchors(timeline, reducedMotion);
    const spec = HYBRID_CLIP_SQUADS[clip] ?? null;
    const squad = spec ? createHybridSquadContext(spec, timeline, reducedMotion) : null;
    const gimmicks = createHybridGimmickContext(timeline, attachmentFor(clip, spec));
    const equipped = this.getRig();
    const scene = HYBRID_SCENES[clip] && this.renderer?.hasScene(clip) ? HYBRID_SCENES[clip] : undefined;
    const numbers = allocateShirtNumbers({
      clip,
      strikerNumber: equipped ? equipped.jerseyNumber : ATLAS_JERSEY_NUMBER,
      keeperNumber: KEEPER_SHIRT_NUMBER,
      ...shirtNumberRoster(clip, scene !== undefined),
    });
    const wideCamera = scene
      ? sampleScene(scene, timeline, 0, rig, reducedMotion).frame.camera
      : evaluateHybridClipCamera(
          preset,
          timeline,
          anchors,
          rig,
          timeline.contactTimeMs,
          this.settings.reducedMotionPolicy
        );
    this.state = {
      clip,
      rig,
      seed,
      reducedMotion,
      timeline,
      preset,
      anchors,
      spec,
      squad,
      gimmicks,
      numbers,
      wideCamera,
      scene,
      signature: signature?.tiers.includes("half_field") ? signature : undefined,
    };
    this.camera = null;
    this.lastLabel = null;
    this.lastStrikerSelection = null;
    this.strikerFaceless = false;
    this.frozenAt = null;
    this.renderer?.beginClip(`${clip}|${rig}|${equipped?.jerseyPrimaryHex ?? ATLAS_KIT_HEX}|${reducedMotion}`,scene);
    this.schedulePrewarm();
  }

  /** The setting can change while a clip plays. Camera, squad and scene effects follow from the next tick. */
  setReducedMotion(reducedMotion: boolean): void {
    const s = this.state;
    if (s && s.reducedMotion !== reducedMotion) this.begin(s.clip, s.rig, s.seed, reducedMotion, s.signature);
  }

  private cameraAt(elapsedMs: number): HybridCameraState {
    const s = this.state!;
    return evaluateHybridClipCamera(
      s.preset, s.timeline, s.anchors, s.rig, elapsedMs,
      this.settings.reducedMotionPolicy,
    );
  }

  sample(elapsedMs: number): BackViewAnimationSample {
    const s = this.state;
    if (!s) throw new Error("HybridDirector.sample before begin");
    this.draw = s.scene ? sampleScene(s.scene,s.timeline,elapsedMs,s.rig,s.reducedMotion) : undefined;
    const camera = this.draw?.frame.camera ?? this.cameraAt(elapsedMs);
    this.camera = camera;
    return sampleHybridClipFrame(s.timeline, elapsedMs, s.reducedMotion, camera, this.draw);
  }

  /** When the signature starts inside a scene of #13 or #14; null when the clip has none. */
  sceneSignatureStartMs(): number | null {
    const { scene, signature } = this.state!;
    return !signature?.sceneBeats?.length || scene?.closingMs === undefined ? null : scene.closingMs + (scene.signatureHoldMs ?? 0);
  }

  /** #13 and #14: the skin's signature takes over the striker's closing pose, on into the epilogue. */
  private withSignature<T extends SceneSample>(shot: T, elapsedMs: number): T {
    const { scene, signature, reducedMotion } = this.state!;
    if (!signature?.sceneBeats?.length || scene?.closingMs === undefined || elapsedMs < scene.closingMs) return shot;
    const localMs = Math.max(0, elapsedMs - this.sceneSignatureStartMs()!);
    const { beat, liftM, xM } = signatureBeatAt(signature.sceneBeats, localMs, signature.durationMs);
    const from = shot.frame.striker;
    const striker = { ...from, frame: beat.frame, face: beat.face, x: from.x + (reducedMotion ? 0 : xM), y: reducedMotion ? 0 : liftM, ...(beat.wide && { shadowWidthM: 1.6, shadowDepthM: 0.72 }) };
    return { ...shot, frame: { ...shot.frame, striker } };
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
    this.strikerFaceless = false;
    return resolved;
  }

  /** The celebration pose the host drew instead of the clip's frame; null for a slide or backflip cell. */
  celebrationFrame(frameId: OptionAFrameSelection["frameId"] | null, mirror: boolean): void {
    if (frameId) this.lastStrikerSelection = { frameId, mirror };
    this.strikerFaceless = frameId === null;
  }

  /** The small-sheet frame the host should draw at this tick, or null for the 116 px art (all but #3). */
  smallStrikerFrame(clip: GoalAnimationId, animClockMs: number): StrikerSmallFrame | null {
    return sampleHybridStrikerActing(clip, animClockMs, this.state?.reducedMotion ?? false)?.frame ?? null;
  }

  /** Squad + gimmick humans at this tick (also used by prewarm and tests). */
  actorsAt(elapsedMs: number, animClockMs: number, camera: HybridCameraState): HybridRenderActor[] {
    const s = this.state;
    if (!s) return [];
    if (s.scene) {
      const frame =
        this.draw?.wallMs === elapsedMs
          ? this.draw.frame
          : sampleScene(s.scene, s.timeline, elapsedMs, s.rig, s.reducedMotion).frame;
      return frame.actors.map((a) => ({ ...a, kind: a.role ? "gimmick" : "squad" }));
    }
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
    const strikerFace = hybridStrikerFaceAt(s.anchors, at);
    // Hybrid-only acting (#3) times its own poses and faces on the anim clock, like the squad.
    const strikerActing = sampleHybridStrikerActing(s.clip, sample.animClockMs, s.reducedMotion);
    const keeperActing = sampleHybridKeeperActing(s.clip, sample.animClockMs, s.reducedMotion);
    const lookDir: -1 | 0 | 1 = sample.ball.projected.screenX === sample.striker.projected.screenX
      ? 0
      : sample.ball.projected.screenX > sample.striker.projected.screenX
        ? 1
        : -1;
    const frame: HybridRenderFrame = {
      camera,
      wideCamera: s.wideCamera,
      halfField: s.clip.startsWith("half_field_"),
      actors: this.actorsAt(at, sample.animClockMs, camera),
      scene:this.draw ? {...this.withSignature(this.draw,elapsedMs),fxMs:elapsedMs,rigSpec:this.getRig(),keeperKit:this.kits().keeperKit} : undefined,
      strikerZ: this.draw ? Infinity : sample.striker.position.zM,
      striker: this.lastStrikerSelection
        ? {
            frameId: this.lastStrikerSelection.frameId,
            mirror: this.lastStrikerSelection.mirror,
            isBear: s.rig === "bear",
            face: this.strikerFaceless ? "none" : strikerFace,
            small: strikerActing,
            lookDir,
          }
        : null,
      keeper: this.draw || context.keeperOverrideActive || !sample.keeper.projected.visible
        ? null
        : {
            position: sample.keeper.position,
            frameId: sample.keeper.frameId,
            bobY: sample.keeper.bobY,
            face: keeperActing?.face ?? hybridKeeperFaceAt(s.anchors, at),
            grounded: keeperActing !== null,
          },
      numbers: s.numbers,
      ...this.kits(),
      nowMs: at,
      frozen: sample.isFreezeFrame,
      cut,
      windowBottom: context.windowBottom,
      reducedMotion: s.reducedMotion,
      silhouette: this.settings.silhouette,
      ball: { position: sample.ball.position, visible: sample.ball.visible, sizePx: this.draw?.frame.ball.sizePx ?? sample.ball.sizePx },
      worldOffset: context.worldOffset,
    };
    const still = s.scene?.still;
    if (s.scene && still && at >= still.fromMs && this.renderer.wantsStill) {
      const shot = sampleScene(s.scene, s.timeline, still.atMs, s.rig, s.reducedMotion);
      this.renderer.renderStill({
        ...frame,
        camera: shot.frame.camera,
        actors: this.actorsAt(still.atMs, shot.animMs, shot.frame.camera),
        scene: { ...shot, rigSpec: this.getRig(), keeperKit: this.kits().keeperKit },
        nowMs: still.atMs,
      });
    }
    this.renderer.render(frame);
  }

  /** Mates wear the equipped skin's jersey; the rivals' and the keeper's kits are chosen against it. */
  private kits(): { readonly teamKit: { readonly primaryHex: string }; readonly rivalKit: RivalKit; readonly keeperKit: KeeperKit } {
    const rig = this.getRig();
    const primaryHex = rig?.jerseyPrimaryHex ?? ATLAS_KIT_HEX;
    const team = rig && isOptionAStripedKit(rig) ? [primaryHex, rig.jerseySecondaryHex] : [primaryHex];
    return { teamKit: { primaryHex }, rivalKit: pickRivalKit(team), keeperKit: pickKeeperKit(rig) };
  }

  skipToEpilogueEnd(): void {
    if (this.state) this.frozenAt = this.state.timeline.durationMs;
  }

  end(): void {
    this.cancelPrewarm();
    this.draw=undefined;
    this.state = null;
    this.camera = null;
    this.lastStrikerSelection = null;
    this.strikerFaceless = false;
    this.renderer?.endClip();
  }

  /** Builds the clip's body textures in small chunks while the clip starts (lab `prewarmSquad`). */
  private schedulePrewarm(): void {
    const s = this.state;
    const renderer = this.renderer;
    if (!s || !renderer || !(s.squad || s.scene) || typeof setTimeout !== "function") return;
    const ticks = hybridClipTickTimesMs(s.timeline.durationMs);
    const { teamKit, rivalKit, keeperKit } = this.kits();
    let i = 0;
    const step = () => {
      this.prewarmTimer = null;
      if (this.state !== s) return;
      const deadline = performance.now() + 2;
      while (i < ticks.length && performance.now() < deadline) {
        const t = ticks[i]!;
        const shot = s.scene && sampleScene(s.scene, s.timeline, t, s.rig, s.reducedMotion);
        if (shot) renderer.prewarmScene({ ...this.withSignature(shot, t), rigSpec: this.getRig(), keeperKit });
        const camera = shot?.frame.camera ?? this.cameraAt(t);
        if (renderer.prewarm(this.actorsAt(t, t, camera), camera, s.wideCamera, teamKit, rivalKit, deadline)) i += 3;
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

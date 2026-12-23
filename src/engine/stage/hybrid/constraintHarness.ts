/**
 * PB05c §4.5 constraint harness (pure): runs C1-C7 and C9-C11 for one clip x rig x reduced
 * motion x RM camera policy on the production timeline, the hybrid camera preset, the clip's
 * squad spec and its gimmick humans. C8 (determinism) and C12 (event parity with the legacy
 * golden list) need two runs or the golden JSON and live in the PB05c tests.
 *
 * Every per-tick check runs at the controller's 60 Hz tick lattice (running sum) plus t = 0 and
 * the exact anchor times (contact, flight, impact, impact end, reaction cut, post, last frame).
 * The C4 sweep runs at `clearanceStepMs` (default 1 ms) over the WHOLE track (approach, flight,
 * impact hold, rebound).
 *
 * Renderer-exact striker / keeper boxes need the Option A atlas bboxes, which production modules
 * may not import (spec §1.2 import trap), so callers inject them (`providers`). Without a keeper
 * provider the keeper is checked as its foot point (as the lab's dolly check does).
 */
import { HYBRID_SCENES,sampleScene } from "./scenes";
import { pitchPoint,sceneBallDepth,sceneDepth } from "./scenes/types";
import { placeBody,type Geometry } from "./scenes/geometry";
import { GOAL_ANIMATIONS } from "@/contracts/game";
import {
  computeAnimClockMs,
  type BackViewAnimationSample,
  type BackViewAnimationTimeline,
} from "../backViewTimeline";
import { projectPitch, VIEWPORT_WIDTH, type PitchPoint } from "../pitchProjection";
import { judgeHybridBallClearance, sweepHybridBallClearance, type ClearanceBody } from "./ballClearance";
import { HYBRID_APPROACH_OVERRIDES, sampleHybridBallTrack } from "./ballTrack";
import { evaluateHybridClipCamera, getHybridBackViewTimeline, resolveHybridCameraPreset, sampleHybridClipFrame } from "./cameraPresets";
import { hybridClipTickTimesMs, resolveHybridClipAnchors } from "./clipAnchors";
import { hybridDepthKey } from "./depthOrder";
import {
  HYBRID_PAR,
  hybridBallBox,
  hybridBoxGap,
  hybridFieldActorBox,
  hybridGoalFrameBox,
  hybridGoalMouthCoverage,
  hybridGoalMouthRect,
  hybridIconBox,
  hybridImpactSightlineBox,
  hybridRectOverflowPx,
  type ScreenBox,
} from "./framingCheck";
import { createHybridGimmickContext, sampleHybridGimmickHumans } from "./gimmickActors";
import {
  HYBRID_ACTOR_HEIGHT_M,
  resolveHybridKeeperLod,
  hybridDrawScale,
  NPC_POSE_HEIGHT_PX,
  selectHybridArtBucket,
  stepHybridNpcLod,
  HYBRID_NPC_DRAW_SCALE_WINDOW,
  type HybridArtBucket,
  type HybridNpcLodState,
} from "./perspectiveLod";
import {
  createHybridSquadContext,
  HYBRID_FLINCH_HOLD_MS,
  HYBRID_FLINCH_LEAD_MS,
  HYBRID_REACTION_EARLIEST_MS,
  sampleHybridSquadActors,
  type HybridSquadActorSample,
} from "./squadSampler";
import type { ClipSquadSpec } from "./squadTypes";
import type { HybridCameraState, HybridFieldActorSample, HybridRigKind, ReducedMotionCameraPolicy } from "./types";

/** Owner decision Q13: keeper-mouth coverage ceiling (t0 and mean from contact to the end). */
export const HYBRID_C2_CEILING = { t0: 0.128, meanPostKick: 0.215 } as const;
/** C7 budgets. */
export const HYBRID_MAX_HUMANS_PER_CLIP = 14;
export const HYBRID_MAX_SQUAD_ICONS = 3;
/** C5 keeper upscale cap (the NPC window is `HYBRID_NPC_DRAW_SCALE_WINDOW`). */
export const HYBRID_KEEPER_MAX_DRAW_SCALE = 1.1;
/** Fixed cosmetic seed (same as the C12 golden list). */
export const HYBRID_HARNESS_SEED = 42;

export interface SceneActorDraw extends ScreenBox {
  lod: HybridNpcLodState;
  drawScale: number;
  icon?: ScreenBox;
  mirrored: boolean;
  zIndex: number;
}
export interface HybridHarnessProviders {
  /** Inject the real renderer at each 60 Hz/anchor tick, never Pixi in this module. */
  scene?: {
    geometry: Geometry;
    draw: (wallMs: number) => { bodies: ReadonlyMap<string, SceneActorDraw>; icons: readonly ScreenBox[] };
  };
  /** Renderer-exact striker box at this tick (feet anchored on the hybrid projection), or null. */
  readonly strikerBox?: (
    sample: BackViewAnimationSample,
    camera: HybridCameraState,
    wallMs: number
  ) => ScreenBox | null;
  /** Renderer-exact keeper box at this tick, or null to fall back to the foot point. */
  readonly keeperBox?: (sample: BackViewAnimationSample, camera: HybridCameraState) => ScreenBox | null;
}

export interface HybridHarnessInput {
  readonly spec: ClipSquadSpec;
  readonly rig: HybridRigKind;
  readonly reducedMotion: boolean;
  readonly policy: ReducedMotionCameraPolicy;
  readonly providers?: HybridHarnessProviders;
  readonly clearanceStepMs?: number;
}

export interface HybridHarnessReport {
  readonly clip: string;
  readonly rig: HybridRigKind;
  readonly reducedMotion: boolean;
  readonly policy: ReducedMotionCameraPolicy;
  readonly ticksChecked: number;
  readonly dollyTicks: number;
  readonly c1: {
    /** Worst PAR overflow (px, <= 0 means inside with that margin) per drawn human / icon target. */
    readonly worstByTarget: Readonly<Record<string, number>>;
    /** Largest overflow over all squad + gimmick humans and their icons (wide + contained dolly ticks). */
    readonly humansWorstPx: number;
    readonly humansWorstAt: string;
    readonly goalPx: number;
    readonly ballPx: number;
    readonly keeperPx: number;
    readonly strikerPx: number | null;
    readonly strikerWorstAt: string;
    /** First checked tick (wall ms) with the striker box fully inside the PAR, or null. */
    readonly strikerFirstInsideMs: number | null;
    readonly hidden: readonly string[];
  };
  readonly c2: {
    /**
     * Gate metric: squad + striker + gimmick humans (the wall only when no C2 "wall" pin exists; the
     * striker only when no C2 "striker" pin exists for this rig).
     */
    readonly t0: number;
    readonly meanPostKick: number;
    /** Lab-calibrated squad-only metric. */
    readonly squadOnlyT0: number;
    readonly squadOnlyMeanPostKick: number;
    /** Squad + striker + all gimmick humans incl. the wall (gated by the C2 "wall" pin when present). */
    readonly withWallT0: number;
    readonly withWallMeanPostKick: number;
    /** The striker box alone (proves a C2 "striker" pin is not caused by the squad). */
    readonly strikerOnlyT0: number;
    readonly strikerOnlyMeanPostKick: number;
    /** The gate with the striker always included (gated by a C2 "striker" pin when present for this rig). */
    readonly withStrikerT0: number;
    readonly withStrikerMeanPostKick: number;
  };
  readonly c3: {
    /** Unpinned actors (must be 0). */
    readonly overlapTicks: number;
    readonly worstOverlapPx: number;
    /** Actors covered by a C3 pin (production closing pair), gated by the pin's `overlapPx`. */
    readonly pinnedOverlapTicks: number;
    readonly pinnedWorstOverlapPx: number;
  };
  readonly c4: {
    readonly perActorGapM: Readonly<Record<string, number>>;
    readonly nearMissGapM: number | null;
    readonly minOtherGapM: number;
    readonly samples: number;
    readonly samplesBySegment: Readonly<Record<string, number>>;
    readonly reboundSamplesBehindLine: number;
    readonly hopCappedSlots: number;
  };
  readonly c5: {
    readonly minDrawScale: number;
    readonly maxDrawScale: number;
    readonly maxHeightErrorPx: number;
    readonly heightTarget:string;
    readonly heightByActor:Readonly<Record<string,number>>;
    readonly frozenSwaps:readonly string[];
    readonly hitStopSwaps: number;
    readonly quickReversals: number;
    readonly keeperMaxDrawScale: number;
  };
  readonly c6: { readonly violations: number };
  readonly c7: { readonly maxHumans: number; readonly maxSquadIcons: number; readonly maxTotalIcons: number };
  readonly c9: { readonly violations: number };
  readonly c10: { readonly overlaps: number };
  readonly c11: { readonly violations: number };
  readonly violations: readonly string[];
}

interface DrawnHuman {
  readonly actor: HybridFieldActorSample;
  readonly kind: "squad" | "wall" | "gimmick";
  readonly box: ReturnType<typeof hybridFieldActorBox>;
}

const ground = (xM: number, zM: number): PitchPoint => ({ xM, yM: 0, zM });

function tickTimes(timeline: BackViewAnimationTimeline, wall: Readonly<Record<string, number>>): number[] {
  const set = new Set<number>([0, ...hybridClipTickTimesMs(timeline.durationMs)]);
  for (const ms of Object.values(wall)) if (ms >= 0 && ms <= timeline.durationMs) set.add(ms);
  set.add(timeline.durationMs);
  return [...set].sort((a, b) => a - b);
}

export function runHybridClipHarness(input: HybridHarnessInput): HybridHarnessReport {
  const { spec, rig, reducedMotion, policy, providers = {} } = input;
  const timeline = getHybridBackViewTimeline(spec.clip, rig);
  const preset = resolveHybridCameraPreset(timeline);
  const anchors = resolveHybridClipAnchors(timeline, reducedMotion);
  const squadCtx = createHybridSquadContext(spec, timeline, reducedMotion);
  const gimmickCtx = createHybridGimmickContext(timeline, spec.gimmick);
  const scene = HYBRID_SCENES[spec.clip];
  if (scene && !providers.scene) throw new Error("Scene harness requires baked geometry and a renderer");
  const sceneAt = (ms: number) => (scene ? sampleScene(scene, timeline, ms, rig, reducedMotion) : undefined);
  const camAt = (ms: number) =>
    sceneAt(ms)?.frame.camera ?? evaluateHybridClipCamera(preset, timeline, anchors, rig, ms, policy);
  const wide = camAt(0);
  const violations: string[] = [];
  const exception = (target: string) =>
    spec.framingExceptions?.find((entry) => entry.constraint === "C1" && entry.target === target)?.maxPx[rig];

  // Support lanes (Waves B and C, owner approved). Unlike the #9 slider, these players
  // must never straddle a phone edge, even while running or celebrating.
  const supportLanes = new Map<string, ScreenBox>();
  for (const pin of spec.framingExceptions ?? []) {
    if (!pin.wideSupport) continue;
    const actor = spec.actors.find((a) => a.id === pin.target);
    if (!actor || actor.offFrame || actor.icon || actor.id === spec.nearMiss?.actorId ||
        actor.id === HYBRID_APPROACH_OVERRIDES[spec.clip]?.passerId || !pin.reason.trim()) {
      violations.push(`C1 invalid wide support ${pin.target}`);
      continue;
    }
    supportLanes.set(actor.id, pin.wideSupport === "left"
      ? { ...HYBRID_PAR, left: 0, right: HYBRID_PAR.left }
      : { ...HYBRID_PAR, left: HYBRID_PAR.right, right: VIEWPORT_WIDTH });
  }

  const worstByTarget: Record<string, number> = {};
  let humansWorstPx = -Infinity;
  let humansWorstAt = "";
  let goalPx = -Infinity;
  let ballPx = -Infinity;
  let keeperPx = -Infinity;
  let strikerPx: number | null = null;
  let strikerWorstAt = "";
  let strikerFirstInsideMs: number | null = null;
  const hidden: string[] = [];
  let ticksChecked = 0;
  let dollyTicks = 0;
  let c2t0 = 0;
  let c2Squad0 = 0;
  let c2Wall0 = 0;
  let c2Striker0 = 0;
  let c2WithStriker0 = 0;
  const c2Post: number[] = [];
  const c2SquadPost: number[] = [];
  const c2WallPost: number[] = [];
  const c2StrikerPost: number[] = [];
  const c2WithStrikerPost: number[] = [];
  let c3Ticks = 0;
  let c3Worst = 0;
  let c3PinnedTicks = 0;
  let c3PinnedWorst = 0;
  let minScale = Infinity;
  let maxScale = -Infinity;
  let maxHeightErr = 0;
  let heightTarget="";
  const heightByActor:Record<string,number>={};
  const frozenSwaps:string[]=[];
  let hitStopSwaps = 0;
  let quickReversals = 0;
  let keeperMaxScale = 0;
  let c6 = 0;
  let maxHumans = 0;
  let maxSquadIcons = 0;
  let maxTotalIcons = 0;
  let c9 = 0;
  let c10 = 0;
  let c11 = 0;
  let previousLabel: HybridCameraState["presetLabel"] | null = null;
  const lodStates = new Map<string, HybridNpcLodState>();
  const lastSwap = new Map<string, { from: HybridArtBucket; atMs: number }>();
  const impactSightPoints: PitchPoint[] = [scene ? pitchPoint(scene.impact) : timeline.ballTarget];
  const delayedNet = timeline.rebound?.via.find(({ atMs }) => atMs === timeline.netDelayMs);
  if (delayedNet) impactSightPoints.push(delayedNet.to);
  const inHitStop = (ms: number) =>
    (ms >= anchors.wall.contact && ms < anchors.wall.contact + anchors.strikeStopMs) ||
    (ms >= anchors.wall.impact && ms < anchors.wall.impactEnd);
  // The free-kick wall and the closing pair share one mechanism: production gimmick defenders that
  // stand in the shot lane by design, measured separately from the squad gate when pinned.
  const laneGimmick = spec.gimmick?.id === "t3_free_kick_wall" ? "wall" : spec.gimmick?.id === "t3_closing_pair" ? "closing_pair" : null;
  const wallPin = spec.pinnedDeviations?.find((entry) => entry.constraint === "C2" && entry.target === laneGimmick);
  const c3Pin = spec.pinnedDeviations?.find((entry) => entry.constraint === "C3" && entry.target === laneGimmick);
  const iconPin = spec.pinnedDeviations?.find((entry) => entry.constraint === "C7" && entry.target === "gimmick_icons");
  const strikerPin = spec.pinnedDeviations?.find((entry) =>
    entry.constraint === "C2" && entry.target === "striker" && (entry.rig === undefined || entry.rig === rig));
  const wallPinned = wallPin !== undefined;
  const isWall = (actor: HybridFieldActorSample) => actor.id.startsWith("gimmick_defender_") && laneGimmick !== null;

  for (const t of tickTimes(timeline, anchors.wall)) {
    ticksChecked += 1;
    const shot = sceneAt(t);
    const frame = shot?.frame;
    const camera = frame?.camera ?? camAt(t);
    const render = frame ? providers.scene!.draw(t) : undefined;
    const actual = render?.bodies;
    const sample = sampleHybridClipFrame(timeline, t, reducedMotion, camera, shot);
    const goalCamera = frame?.goalZM ? { ...camera, camZ: camera.camZ - frame.goalZM } : camera;
    const dolly = frame ? camera.presetLabel === "dolly" : camera.presetLabel !== "wide";
    if (dolly) dollyTicks += 1;
    const containSquad = !dolly || spec.dollyContainment === "full_squad";
    const sx = reducedMotion ? 0 : sample.camera.shakeOffsetX;
    const sy = reducedMotion ? 0 : sample.camera.shakeOffsetY;
    const label = `t=${t.toFixed(1)}${dolly ? `(${camera.presetLabel})` : ""}`;

    const squad = frame?.actors ?? sampleHybridSquadActors(squadCtx, t, camera);
    const gimmicks = frame ? [] : sampleHybridGimmickHumans(gimmickCtx, t, sample.animClockMs, camera.camZ, reducedMotion, HYBRID_HARNESS_SEED, camera);
    const drawn: DrawnHuman[] = [];
    for (const actor of [...squad, ...gimmicks]) {
      const estimated = hybridFieldActorBox(actor, camera, wide);
      const sprite = actual?.get(actor.id);
      const box = sprite
        ? {
            ...estimated,
            ...sprite,
            culled: false,
            offCanvas: sprite.right < 0 || sprite.left > 640 || sprite.top > 360 || sprite.bottom < 0,
          }
        : actual
          ? { ...estimated, culled: true }
          : estimated;
      const kind = squad.includes(actor as HybridSquadActorSample) ? "squad" : isWall(actor) ? "wall" : "gimmick";
      // C6: rear art and its number are never mirrored.
      if (actor.rearView && (actor.mirror || sprite?.mirrored)) {
        c6 += 1;
        violations.push(`C6 ${actor.id} mirrored rear art ${label}`);
      }
      const lane = supportLanes.get(actor.id);
      if (lane && (box.culled || hybridRectOverflowPx(box, sx, sy, lane) > 0)) {
        violations.push(`C1 ${actor.id} outside support lane ${label}`);
      }
      if (box.culled || box.offCanvas) {
        if (containSquad) {
          hidden.push(`${actor.id}@${label}`);
          violations.push(`C1c ${actor.id} not drawn (${box.culled ? "culled" : "off-canvas"}) ${label}`);
        } else if (box.culled && !box.offCanvas && box.left > 0 && box.right < 640 && box.top > 0 && box.bottom < 360) {
          violations.push(`C1c ${actor.id} popped mid-frame during the dolly ${label}`);
        }
        continue;
      }
      drawn.push({ actor, kind, box });
    }

    // C1 humans + icons (wide ticks, and dolly ticks when the clip keeps the squad contained).
    const icons: { id: string; box: ScreenBox; squad: boolean }[] = [];
    for (const { actor, box, kind } of drawn) {
      if (actor.icon) icons.push({ id: actor.id, box: actual?.get(actor.id)?.icon ?? hybridIconBox(box, actor.icon, actor.iconSizePx), squad: kind === "squad" });
      if (!containSquad) continue;
      const over = hybridRectOverflowPx(box, sx, sy);
      worstByTarget[actor.id] = Math.max(worstByTarget[actor.id] ?? -Infinity, over);
      if (over > humansWorstPx) {
        humansWorstPx = over;
        humansWorstAt = `${actor.id}:${actor.pose}@${label}`;
      }
    }
    for (const icon of icons) {
      if (!containSquad) continue;
      const over = hybridRectOverflowPx(icon.box, sx, sy);
      worstByTarget[`${icon.id}:icon`] = Math.max(worstByTarget[`${icon.id}:icon`] ?? -Infinity, over);
      if (over > humansWorstPx) {
        humansWorstPx = over;
        humansWorstAt = `${icon.id}:icon@${label}`;
      }
    }

    // C1b: goal frame, ball, keeper inside the PAR on every tick (dolly included).
    goalPx = Math.max(goalPx, hybridRectOverflowPx(hybridGoalFrameBox(goalCamera), sx, sy));
    const ball = sample.ball;
    if (ball.visible) {
      ballPx = Math.max(ballPx, hybridRectOverflowPx(hybridBallBox(ball.position, camera, frame?.ball.sizePx ?? ball.sizePx), sx, sy));
    }
    const keeperProjected = projectPitch(sample.keeper.position, camera);
    const keeperDraw = frame && placeBody(providers.scene!.geometry,"keeper",frame.keeper,camera,rig);
    if (frame && !keeperDraw) violations.push("C1b keeper missing "+label);
    const keeperBox = keeperDraw?.box ?? providers.keeperBox?.(sample, camera) ?? {
      left: keeperProjected.screenX, right: keeperProjected.screenX, top: keeperProjected.screenY, bottom: keeperProjected.screenY,
    };
    keeperPx = Math.max(keeperPx, hybridRectOverflowPx(keeperBox, sx, sy));
    const keeperScale = projectPitch({ ...sample.keeper.position, yM: 0 }, camera).scale;
    keeperMaxScale = Math.max(keeperMaxScale, keeperDraw?.scale ?? resolveHybridKeeperLod(keeperScale).drawScale);

    // Striker (renderer-exact box from the provider): wide ticks only; the dolly is a fly-past.
    const strikerBox = frame ? placeBody(providers.scene!.geometry,"striker",frame.striker,camera,rig)?.box : providers.strikerBox?.(sample, camera, t) ?? null;
    if (frame && !dolly && !strikerBox) violations.push("C1 striker missing "+label);
    if (strikerBox && !dolly) {
      const over = hybridRectOverflowPx(strikerBox, sx, sy);
      if (over <= 0 && strikerFirstInsideMs === null) strikerFirstInsideMs = t;
      if (strikerPx === null || over > strikerPx) {
        strikerPx = over;
        strikerWorstAt = label;
      }
    }

    // C2 keeper-mouth coverage.
    const mouth = hybridGoalMouthRect(goalCamera);
    const squadBoxes = drawn.filter((d) => d.kind === "squad").map((d) => d.box);
    const otherGimmickBoxes = drawn.filter((d) => d.kind === "gimmick").map((d) => d.box);
    const wallBoxes = drawn.filter((d) => d.kind === "wall").map((d) => d.box);
    const strikerBoxes = strikerBox ? [strikerBox] : [];
    const withStrikerBoxes = [...squadBoxes, ...otherGimmickBoxes, ...strikerBoxes, ...(wallPinned ? [] : wallBoxes)];
    const withStriker = hybridGoalMouthCoverage(mouth, withStrikerBoxes);
    const gate = strikerPin
      ? hybridGoalMouthCoverage(mouth, [...squadBoxes, ...otherGimmickBoxes, ...(wallPinned ? [] : wallBoxes)])
      : withStriker;
    const squadOnly = hybridGoalMouthCoverage(mouth, squadBoxes);
    const withWall = hybridGoalMouthCoverage(mouth, [...squadBoxes, ...otherGimmickBoxes, ...strikerBoxes, ...wallBoxes]);
    const strikerOnly = hybridGoalMouthCoverage(mouth, strikerBoxes);
    if (t === 0) {
      c2t0 = gate;
      c2Squad0 = squadOnly;
      c2Wall0 = withWall;
      c2Striker0 = strikerOnly;
      c2WithStriker0 = withStriker;
    }
    if (t >= anchors.wall.contact) {
      c2Post.push(gate);
      c2SquadPost.push(squadOnly);
      c2WallPost.push(withWall);
      c2StrikerPost.push(strikerOnly);
      c2WithStrikerPost.push(withStriker);
    }

    // C3 target-corner sightline from impact - 150 ms to the end.
    if (t >= anchors.wall.impact - 150) {
      let worst = 0;
      let pinnedWorst = 0;
      for (const point of impactSightPoints) {
        const sight = hybridImpactSightlineBox(point, camera);
        for (const { box, kind } of drawn) {
          const overlap = -hybridBoxGap(sight, box);
          if (c3Pin && kind === "wall") pinnedWorst = Math.max(pinnedWorst, overlap);
          else worst = Math.max(worst, overlap);
        }
      }
      if (worst > 0) {
        c3Ticks += 1;
        c3Worst = Math.max(c3Worst, worst);
      }
      if (pinnedWorst > 0) {
        c3PinnedTicks += 1;
        c3PinnedWorst = Math.max(c3PinnedWorst, pinnedWorst);
      }
    }

    // C5 LOD per squad actor: the production LOD state (`stepHybridNpcLod`: bounded hysteresis,
    // 300 ms hold, frozen through hit-stops, free re-selection on a hard camera cut).
    const cutTick = previousLabel !== null && previousLabel !== camera.presetLabel && camera.presetLabel !== "dolly";
    for (const { actor } of drawn) {
      if (actor.id.startsWith("gimmick_")) continue;
      const scale = projectPitch(ground(actor.xM, actor.zM), camera).scale;
      const wideBucket = selectHybridArtBucket("npc", projectPitch(ground(actor.xM, actor.zM), wide).scale);
      const sprite = actual?.get(actor.id);
      const state = sprite?.lod ?? stepHybridNpcLod(lodStates.get(actor.id) ?? null, scale, t, { initial: wideBucket, frozen: inHitStop(t), cut: cutTick });
      lodStates.set(actor.id, state);
      const drawScale = sprite?.drawScale ?? hybridDrawScale("npc", state.bucket, scale);
      minScale = Math.min(minScale, drawScale);
      maxScale = Math.max(maxScale, drawScale);
      // Upright (def_ready) drawn height on the bucket the stepper chose vs the true height.
      const heightErr = Math.abs(Math.round(NPC_POSE_HEIGHT_PX.def_ready![state.bucket] * drawScale) - HYBRID_ACTOR_HEIGHT_M * scale);
      heightByActor[actor.id] = Math.max(heightByActor[actor.id] ?? 0, heightErr);
      if (heightErr > maxHeightErr) {
        maxHeightErr = heightErr;
        heightTarget = actor.id + "@" + label;
      }
      if (state.swapped && inHitStop(t)) {
        hitStopSwaps += 1;
        frozenSwaps.push(actor.id + "@" + label);
      }
      if (state.swapped && !state.forced) {
        const last = lastSwap.get(actor.id);
        if (last && last.from === state.bucket && t - last.atMs < 300) quickReversals += 1;
      }
      if (state.swapped) lastSwap.set(actor.id, { from: state.previous!, atMs: t });
    }
    previousLabel = camera.presetLabel;

    // C7 budget.
    maxHumans = Math.max(maxHumans, drawn.length);
    maxSquadIcons = Math.max(maxSquadIcons, icons.filter((icon) => icon.squad).length);
    // Include icons drawn by scene bodies in both the total budget and C10.
    render?.icons.forEach((box,i)=>icons.push({id:"scene:"+i,box,squad:false}));
    maxTotalIcons = Math.max(maxTotalIcons, icons.length);

    // C9 painter's order: the ball never sorts behind a figure on its own depth; icons above their actor.
    for (const { actor } of drawn) {
      if (Math.round(ball.position.zM * 100) === Math.round(actor.zM * 100) &&
          (frame ? sceneBallDepth(frame) <= actual!.get(actor.id)!.zIndex : hybridDepthKey(ball.position.zM, "ball") <= hybridDepthKey(actor.zM))) c9 += 1;
      if (actor.icon && hybridDepthKey(actor.zM, "icon") <= hybridDepthKey(actor.zM)) c9 += 1;
    }

    if(frame) for (const kind of ["striker","keeper"] as const) {
      if (frame.ball.behind!==kind && sceneDepth(frame.ball.z)===sceneDepth(frame[kind].z) && sceneBallDepth(frame)<=sceneDepth(frame[kind].z)) c9++;
    }
    // C10 icon non-overlap.
    for (let i = 0; i < icons.length; i += 1) {
      for (let j = i + 1; j < icons.length; j += 1) {
        if (hybridBoxGap(icons[i]!.box, icons[j]!.box) < 0) {
          c10 += 1;
          violations.push(`C10 icons ${icons[i]!.id} / ${icons[j]!.id} overlap ${label}`);
        }
      }
    }

    // C11 reactions never precede the crossing (turn/duck/flinch/block), flinch inside its window.
    const a = computeAnimClockMs(timeline, t, reducedMotion);
    if (frame)
      for (const actor of frame.actors) {
        if (actor.team !== "rival" || (actor.pose !== "def_look_back" && actor.pose !== "ref_duck")) continue;
        const check = sceneAt(t + HYBRID_REACTION_EARLIEST_MS)!.frame;
        const rival = check.actors.find((a) => a.id === actor.id);
        if (!rival || check.ball.z > rival.zM) {
          c11++;
          violations.push("C11 " + actor.id + " before crossing " + label);
        }
      }
    else
      for (const actor of squad as readonly HybridSquadActorSample[]) {
        const specActor = spec.actors.find((entry) => entry.id === actor.id)!;
        if (specActor.team !== "rival" || specActor.reaction === "watch") continue;
        if (a >= anchors.anim.post + specActor.postDelayMs) continue;
        const cross = actor.crossAnimMs;
        const reacting = actor.pose === "def_look_back" || actor.pose === "ref_duck";
        if (!reacting) continue;
        const early = cross === null || a < cross - HYBRID_REACTION_EARLIEST_MS;
        const flinchOut =
          specActor.reaction === "flinch" &&
          actor.pose === "ref_duck" &&
          cross !== null &&
          (a < cross - HYBRID_FLINCH_LEAD_MS || a >= cross + HYBRID_FLINCH_HOLD_MS);
        if (early || flinchOut) {
          c11 += 1;
          violations.push(
            `C11 ${actor.id} ${actor.pose} at anim ${a.toFixed(1)} vs crossing ${cross?.toFixed(1)} ${label}`
          );
        }
      }
  }

  // C4 sweep over the whole ball track.
  const stepMs = input.clearanceStepMs ?? 1;
  const sweep = sweepHybridBallClearance({
    startMs: 0,
    endMs: timeline.durationMs,
    stepMs,
    ballAt: (ms) => {
      const track = sampleHybridBallTrack(timeline, ms, reducedMotion);
      const ball = sceneAt(ms)?.frame.ball;
      return ball ? { ...track, position: pitchPoint(ball), visible: ball.visible } : track;
    },
    bodiesAt: (ms) => {
      const frame = sceneAt(ms)?.frame;
      if (frame)
        return frame.actors.map((a) => ({
          id: a.id,
          xM: a.xM,
          zM: a.zM,
          pose: a.pose,
          liftM: a.liftPx / Math.max(1e-6, projectPitch(ground(a.xM, a.zM), frame.camera).scale),
        }));
      const camera = camAt(ms);
      const bodies: ClearanceBody[] = [];
      for (const actor of sampleHybridSquadActors(squadCtx, ms, camera)) {
        const scale = projectPitch(ground(actor.xM, actor.zM), camera).scale;
        bodies.push({
          id: actor.id,
          xM: actor.xM,
          zM: actor.zM,
          pose: actor.pose,
          liftM: Math.max(actor.liftM, actor.liftPx / Math.max(1e-6, scale)),
        });
      }
      const anim = computeAnimClockMs(timeline, ms, reducedMotion);
      for (const actor of sampleHybridGimmickHumans(
        gimmickCtx,
        ms,
        anim,
        camera.camZ,
        reducedMotion,
        HYBRID_HARNESS_SEED,
        camera
      )) {
        bodies.push({ id: actor.id, xM: actor.xM, zM: actor.zM, pose: actor.pose, liftM: actor.liftM });
      }
      return bodies;
    },
  });
  const verdict = judgeHybridBallClearance(sweep, spec.nearMiss);
  violations.push(...verdict.violations);
  if (sweep.samplesBySegment.after_impact === undefined && GOAL_ANIMATIONS[spec.clip].outcome !== "miss") {
    violations.push("C4 sweep never sampled the after-impact segment");
  }

  // Verdicts.
  const humanLimit = (target: string) => exception(target) ?? 0;
  for (const [target, over] of Object.entries(worstByTarget)) {
    if (over > humanLimit(target)) violations.push(`C1 ${target} overflows the PAR by ${over} px`);
  }
  if (goalPx > 0) violations.push(`C1b goal frame overflows the PAR by ${goalPx} px`);
  if (ballPx > 0) violations.push(`C1b ball overflows the PAR by ${ballPx} px`);
  if (keeperPx > 0) violations.push(`C1b keeper overflows the PAR by ${keeperPx} px`);
  if (strikerPx !== null && strikerPx > humanLimit("striker")) {
    violations.push(`C1 striker overflows the PAR by ${strikerPx} px at ${strikerWorstAt} (allowed ${humanLimit("striker")})`);
  }
  const mean = (values: readonly number[]) => (values.length === 0 ? 0 : values.reduce((s, v) => s + v, 0) / values.length);
  const meanPost = mean(c2Post);
  if (c2t0 > HYBRID_C2_CEILING.t0) violations.push(`C2 t0 coverage ${(100 * c2t0).toFixed(1)} % > ${100 * HYBRID_C2_CEILING.t0} %`);
  if (meanPost > HYBRID_C2_CEILING.meanPostKick) {
    violations.push(`C2 mean post-kick coverage ${(100 * meanPost).toFixed(1)} % > ${100 * HYBRID_C2_CEILING.meanPostKick} %`);
  }
  if (c3Ticks > 0) violations.push(`C3 target sightline overlapped on ${c3Ticks} ticks (worst ${c3Worst.toFixed(1)} px)`);
  if (c3Pin && c3PinnedWorst > (c3Pin.max.overlapPx ?? 0)) {
    violations.push(`C3 pinned ${c3Pin.target} overlaps the target sightline by ${c3PinnedWorst.toFixed(1)} px > pinned ${c3Pin.max.overlapPx ?? 0} px`);
  }
  if (minScale < HYBRID_NPC_DRAW_SCALE_WINDOW.min || maxScale > HYBRID_NPC_DRAW_SCALE_WINDOW.max) {
    violations.push(`C5 NPC draw scale ${minScale.toFixed(3)}..${maxScale.toFixed(3)} outside [0.80, 1.25]`);
  }
  if (maxHeightErr > 1) violations.push(`C5 drawn height off by ${maxHeightErr.toFixed(2)} px`);
  if (hitStopSwaps > 0) violations.push(`C5 ${hitStopSwaps} bucket swaps during hit-stop`);
  if (quickReversals > 0) violations.push(`C5 ${quickReversals} bucket reversals within 300 ms`);
  if (keeperMaxScale > HYBRID_KEEPER_MAX_DRAW_SCALE) violations.push(`C5 keeper upscaled x${keeperMaxScale.toFixed(3)}`);
  if (maxHumans > HYBRID_MAX_HUMANS_PER_CLIP) violations.push(`C7 ${maxHumans} humans drawn > ${HYBRID_MAX_HUMANS_PER_CLIP}`);
  if (maxSquadIcons > HYBRID_MAX_SQUAD_ICONS) violations.push(`C7 ${maxSquadIcons} squad icons visible > ${HYBRID_MAX_SQUAD_ICONS}`);
  const iconLimit = iconPin?.max.count ?? HYBRID_MAX_SQUAD_ICONS;
  if (maxTotalIcons > iconLimit) violations.push(`C7 ${maxTotalIcons} icons visible > ${iconLimit}${iconPin ? " (pinned)" : ""}`);
  if (wallPin) {
    const wallMean = mean(c2WallPost);
    if (c2Wall0 > (wallPin.max.t0 ?? 0)) violations.push(`C2 coverage with the wall at t0 ${(100 * c2Wall0).toFixed(1)} % > pinned ${(100 * (wallPin.max.t0 ?? 0)).toFixed(1)} %`);
    if (wallMean > (wallPin.max.meanPostKick ?? 0)) {
      violations.push(`C2 mean coverage with the wall ${(100 * wallMean).toFixed(1)} % > pinned ${(100 * (wallPin.max.meanPostKick ?? 0)).toFixed(1)} %`);
    }
  }
  if (strikerPin) {
    const strikerMean = mean(c2WithStrikerPost);
    if (c2WithStriker0 > (strikerPin.max.t0 ?? HYBRID_C2_CEILING.t0)) {
      violations.push(`C2 coverage with the striker at t0 ${(100 * c2WithStriker0).toFixed(1)} % > pinned ${(100 * (strikerPin.max.t0 ?? HYBRID_C2_CEILING.t0)).toFixed(1)} %`);
    }
    if (strikerMean > (strikerPin.max.meanPostKick ?? HYBRID_C2_CEILING.meanPostKick)) {
      violations.push(`C2 mean coverage with the striker ${(100 * strikerMean).toFixed(1)} % > pinned ${(100 * (strikerPin.max.meanPostKick ?? HYBRID_C2_CEILING.meanPostKick)).toFixed(1)} %`);
    }
  }
  if (spec.actors.filter((actor) => actor.icon).length > HYBRID_MAX_SQUAD_ICONS) violations.push("C7 more than 3 squad actors carry an icon");
  if (c9 > 0) violations.push(`C9 ${c9} painter's-order violations`);

  const perActorGapM: Record<string, number> = {};
  for (const [id, entry] of sweep.perActor) perActorGapM[id] = entry.minGapM;
  return {
    clip: spec.clip,
    rig,
    reducedMotion,
    policy,
    ticksChecked,
    dollyTicks,
    c1: { worstByTarget, humansWorstPx, humansWorstAt, goalPx, ballPx, keeperPx, strikerPx, strikerWorstAt, strikerFirstInsideMs, hidden },
    c2: {
      t0: c2t0,
      meanPostKick: meanPost,
      squadOnlyT0: c2Squad0,
      squadOnlyMeanPostKick: mean(c2SquadPost),
      withWallT0: c2Wall0,
      withWallMeanPostKick: mean(c2WallPost),
      strikerOnlyT0: c2Striker0,
      strikerOnlyMeanPostKick: mean(c2StrikerPost),
      withStrikerT0: c2WithStriker0,
      withStrikerMeanPostKick: mean(c2WithStrikerPost),
    },
    c3: { overlapTicks: c3Ticks, worstOverlapPx: c3Worst, pinnedOverlapTicks: c3PinnedTicks, pinnedWorstOverlapPx: c3PinnedWorst },
    c4: {
      perActorGapM,
      nearMissGapM: verdict.nearMissGapM,
      minOtherGapM: verdict.minOtherGapM,
      samples: sweep.samples,
      samplesBySegment: sweep.samplesBySegment,
      reboundSamplesBehindLine: sweep.reboundSamplesBehindLine,
      hopCappedSlots: gimmickCtx.cappedSlots.size,
    },
    c5: { minDrawScale: minScale, maxDrawScale: maxScale, maxHeightErrorPx: maxHeightErr, heightTarget,heightByActor,frozenSwaps,hitStopSwaps, quickReversals, keeperMaxDrawScale: keeperMaxScale },
    c6: { violations: c6 },
    c7: { maxHumans, maxSquadIcons, maxTotalIcons },
    c9: { violations: c9 },
    c10: { overlaps: c10 },
    c11: { violations: c11 },
    violations,
  };
}

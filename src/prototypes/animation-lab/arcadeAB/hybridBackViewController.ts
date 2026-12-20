import {
  buildNpcFixedSpriteBuffer,
  buildNpcSpriteBuffer,
  isNpcFixedSizePose,
  type NpcKitOverride,
  type NpcSkinToneIdx,
} from "@/engine/stage/gimmicks/npcSpriteFactory";
import type { NpcPoseId } from "@/engine/stage/gimmicks/gimmickTypes";
import type {
  OptionAKeeperFrameId,
  OptionAStrikerFrameId,
} from "@/engine/stage/optionAFrameIds";
import {
  loadOptionAAtlasSources,
  recolorOptionAFrameBuffer,
  type LoadedOptionAAtlasSources,
} from "@/engine/stage/optionAAtlas";
import { applyPixelSquashAnchored } from "@/engine/stage/optionAPixelOps";
import {
  GOAL_DEPTH_M,
  GOAL_HALF_WIDTH_M,
  GOAL_HEIGHT_M,
  projectPitch,
  type KeeperSizeBucket,
} from "@/engine/stage/pitchProjection";
import { PixelBuffer } from "@/engine/stage/pixelArtFactory";
import { hexToRgb } from "@/engine/stage/stagePalette";
import type {
  AbClipId,
  AbControlState,
  AbPanelMetrics,
  AbSampleHybrid,
  AbSkinId,
  HybridCameraState,
  HybridNpcPoseId,
  HybridStrikerCellId,
  NpcFaceState,
  SquashPair,
  StrikerFaceState,
} from "./abTypes";
import { getClipBeats } from "./abClock";
import { sampleHybridBallPos, solveHybridClip } from "./abSolver";
import { ChunkyRigAtlas, pixelBufferToCanvas } from "./chunkyRig";
import {
  composeFrontAirplaneBuffer,
  composeFrontKneeSlideBuffer,
  stampStrikerCheekReveal,
  stampNpcPoseFace,
  stampStrikerFrontFace,
} from "./faceOverlay";
import { sampleHybrid } from "./hybridChoreography";
import {
  evaluateHybridCamera,
  hybridParOverflowPx,
  hybridKeeperAnchor,
} from "./hybridFraming";
import { hybridDepthKey } from "@/engine/stage/hybrid/depthOrder";
import {
  HYBRID_ACTOR_HEIGHT_M,
  HYBRID_STRIKER_DRAWN_HEIGHT_PX,
  hybridDrawScale,
  hybridSpriteRect,
  selectHybridArtBucket,
  selectHybridBallSizePx,
  shouldCullHybridActor,
  type HybridArtBucket,
  type HybridDrawRect,
} from "@/engine/stage/hybrid/perspectiveLod";
import {
  computeHybridMarkingSegments,
  computeHybridPenaltySpot,
  computeHybridTurfBands,
  type ScreenSegment,
} from "@/engine/stage/hybrid/pitchMarkings";
import { computeScreenVelocityOctant } from "@/engine/stage/hybrid/screenMath";
import { hybridWallUsesRearView, sampleHybridSquad } from "./hybridSquad";
import { HYBRID_SQUADS, HYBRID_STRIKER_RIGS, HYBRID_T3_WALL_SHIRT_NUMBERS, hybridTeamKit } from "./hybridSquadLayout";

const STAGE_W = 640;
const STAGE_H = 360;
const PAR_LEFT = 184;
const PAR_RIGHT = 456;
const PAR_TOP = 160;
const PAR_BOTTOM = 356;

const CONFETTI_COLORS = ["#FF5FC8", "#38CFE8", "#FBD65D"] as const;
/** Ad boards 4.5 m behind the goal line (behind the 2.2 m net), 0.9 m tall. */
const AD_BOARD_Z_M = -4.5;
const AD_BOARD_H_M = 0.9;
/** Turf is drawn past the bottom edge so camera punch/shake never exposes the backdrop. */
const TURF_OVERSCAN_PX = 30;

/** Nearest-pixel line: 1 px runs along the major axis, `thicknessPx` across it (no anti-aliasing). */
function drawPixelSegment(c: CanvasRenderingContext2D, seg: ScreenSegment): void {
  const dx = seg.x1 - seg.x0;
  const dy = seg.y1 - seg.y0;
  const steps = Math.min(4000, Math.max(Math.abs(dx), Math.abs(dy)));
  const horizontal = Math.abs(dx) >= Math.abs(dy);
  for (let i = 0; i <= steps; i += 1) {
    const u = steps === 0 ? 0 : i / steps;
    const x = Math.round(seg.x0 + dx * u);
    const y = Math.round(seg.y0 + dy * u);
    if (x < -40 || x > STAGE_W + 40 || y < -40 || y > STAGE_H + 40) continue;
    if (horizontal) c.fillRect(x, y, 1, seg.thicknessPx);
    else c.fillRect(x, y, seg.thicknessPx, 1);
  }
}

interface ConfettiSeed {
  readonly vx: number;
  readonly vy: number;
  readonly color: string;
  readonly size: number;
}

function makeConfettiSeeds(count: number): readonly ConfettiSeed[] {
  const out: ConfettiSeed[] = [];
  let s = 4242;
  const next = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
  for (let i = 0; i < count; i += 1) {
    out.push({
      vx: (next() - 0.5) * 4.2,
      vy: -2.0 - next() * 3.2,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length]!,
      size: i % 3 === 0 ? 4 : 3,
    });
  }
  return out;
}

const CONFETTI_SEEDS = makeConfettiSeeds(48);

function applySilhouetteToBuffer(buf: PixelBuffer): void {
  const rgb = hexToRgb("#0E1528");
  const { data } = buf;
  for (let i = 0; i < data.length; i += 4) {
    if ((data[i + 3] ?? 0) >= 128) {
      data[i] = rgb.r;
      data[i + 1] = rgb.g;
      data[i + 2] = rgb.b;
      data[i + 3] = 255;
    }
  }
}

interface CachedCanvasSprite {
  readonly canvas: HTMLCanvasElement;
  readonly anchorX: number;
  readonly anchorY: number;
  readonly headTopOffsetPx: number;
}

interface DrawItem {
  readonly z: number;
  readonly draw: (ctx: CanvasRenderingContext2D) => void;
}

export interface HybridBackViewHandle {
  readonly render: (
    localMs: number,
    state: AbControlState
  ) => AbPanelMetrics;
  readonly destroy: () => void;
}

export async function mountHybridBackViewStage(
  host: HTMLElement
): Promise<HybridBackViewHandle> {
  const canvas = document.createElement("canvas");
  canvas.width = STAGE_W;
  canvas.height = STAGE_H;
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  canvas.style.display = "block";
  canvas.style.imageRendering = "pixelated";
  host.append(canvas);

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("2D canvas context unavailable");
  }
  ctx.imageSmoothingEnabled = false;

  const sources: LoadedOptionAAtlasSources | null =
    await loadOptionAAtlasSources();
  const fxAtlas = new ChunkyRigAtlas();

  const strikerCache = new Map<string, HTMLCanvasElement>();
  const keeperCache = new Map<string, CachedCanvasSprite>();
  const npcCache = new Map<string, CachedCanvasSprite>();

  let destroyed = false;
  let prevStrikerX = 0;
  let prevStrikerY = 0;
  let maxJumpPx = 0;
  let lastClip: AbClipId | null = null;

  function getStrikerCanvas(
    skin: AbSkinId,
    cellId: HybridStrikerCellId,
    mirror: boolean,
    squash: SquashPair,
    face: StrikerFaceState,
    cheekCols: 0 | 4 | 7,
    lookDir: -1 | 1,
    silhouette: boolean
  ): HTMLCanvasElement | null {
    if (!sources) return null;
    const key = `${skin}:${cellId}:${mirror ? 1 : 0}:${squash[0]}:${squash[1]}:${face}:${cheekCols}:${lookDir}:${silhouette ? 1 : 0}`;
    const hit = strikerCache.get(key);
    if (hit) return hit;

    const isBear = skin === "bear_10";
    const meta = isBear ? sources.manifest.bear : sources.manifest.striker;
    const sheet = isBear ? sources.bearSheet : sources.strikerSheet;
    const rig = HYBRID_STRIKER_RIGS[skin];

    let baseFrameId: OptionAStrikerFrameId;
    if (cellId === "celeb_front_airplane") baseFrameId = "swagger_1";
    else if (cellId === "celeb_front_knee_slide") baseFrameId = "swagger_0";
    else baseFrameId = cellId;

    const frameMeta = meta.frames[baseFrameId] ?? meta.frames.idle_0;
    let raw = recolorOptionAFrameBuffer(
      sheet,
      frameMeta,
      sources.manifest.cell,
      rig,
      { mirrored: mirror, includeBackNumber: true }
    );

    if (cellId === "celeb_front_airplane") {
      raw = composeFrontAirplaneBuffer(raw, isBear);
    } else if (cellId === "celeb_front_knee_slide") {
      raw = composeFrontKneeSlideBuffer(raw, isBear);
    }

    // Stamp face overlay BEFORE squash (§2.2) and skip in Silhouette mode (§4 H4)
    if (!silhouette && face !== "none") {
      if (cheekCols === 4 || cheekCols === 7) {
        stampStrikerCheekReveal(raw, face, isBear, cheekCols, lookDir);
      } else {
        stampStrikerFrontFace(raw, face, isBear, lookDir);
      }
    }

    const squashed = applyPixelSquashAnchored(raw, squash[0], squash[1]);
    if (silhouette) applySilhouetteToBuffer(squashed);

    const out = pixelBufferToCanvas(squashed);
    strikerCache.set(key, out);
    return out;
  }

  function getKeeperCanvas(
    frameId: OptionAKeeperFrameId,
    bucket: HybridArtBucket,
    squash: SquashPair,
    face: NpcFaceState,
    silhouette: boolean
  ): CachedCanvasSprite | null {
    if (!sources) return null;
    const key = `${frameId}:${bucket}:${squash[0]}:${squash[1]}:${face}:${silhouette ? 1 : 0}`;
    const hit = keeperCache.get(key);
    if (hit) return hit;

    const bucketMeta = sources.manifest.keeper.buckets[String(bucket)];
    if (!bucketMeta) return null;
    const rect = bucketMeta.rects[frameId] ?? bucketMeta.rects.ready_0;
    if (!rect) return null;

    const [rx, ry, rw, rh] = rect;
    const raw = new PixelBuffer(rw, rh);
    raw.blitFrom(sources.keeperSheet, rx, ry, rw, rh, 0, 0);
    // Pose-aware face strictly on the measured head skin, BEFORE squash; skipped in Silhouette.
    if (!silhouette) stampNpcPoseFace(raw, frameId, bucket, face);
    const squashed = applyPixelSquashAnchored(raw, squash[0], squash[1]);
    if (silhouette) applySilhouetteToBuffer(squashed);

    // Boots on the ground point: anchor just under ready_0's last opaque row (not the atlas ay).
    const anchor = hybridKeeperAnchor(bucket);
    const entry: CachedCanvasSprite = {
      canvas: pixelBufferToCanvas(squashed),
      anchorX: anchor.ax,
      anchorY: anchor.ay,
      headTopOffsetPx: rh,
    };
    keeperCache.set(key, entry);
    return entry;
  }

  function getNpcCanvas(
    pose: HybridNpcPoseId,
    bucket: KeeperSizeBucket,
    skinToneIdx: NpcSkinToneIdx,
    pxPerM: number,
    squash: SquashPair,
    face: NpcFaceState,
    mirror: boolean,
    silhouette: boolean,
    roleOverride?: "excluder" | "defender",
    squad?: {
      readonly kit?: NpcKitOverride;
      readonly back: boolean;
      /** Omitted (wall): the skin tone's own hair ramp. */
      readonly hairToneIdx?: NpcSkinToneIdx;
      readonly rearView: boolean;
      readonly shirtNumber: number | null;
    }
  ): CachedCanvasSprite {
    const mappedPose: NpcPoseId =
      pose === "def_sit_dazed" ? "ref_duck" : pose;
    const isFixed = isNpcFixedSizePose(mappedPose);
    const sizeClass = pxPerM < 16 ? "small" : "large";
    // Kit, facing and hair are part of the key: teammates and rivals never share a canvas.
    const squadKey = squad
      ? `${squad.kit?.primaryHex ?? "rival"}:${squad.rearView ? "r" : squad.back ? "b" : "f"}:${squad.hairToneIdx}:${squad.rearView ? squad.shirtNumber ?? "" : ""}`
      : "";
    const key = `${pose}:${bucket}:${skinToneIdx}:${sizeClass}:${squash[0]}:${squash[1]}:${face}:${mirror ? 1 : 0}:${silhouette ? 1 : 0}:${roleOverride ?? ""}:${squadKey}`;
    const hit = npcCache.get(key);
    if (hit) return hit;

    const built = isFixed
      ? buildNpcFixedSpriteBuffer(mappedPose, "matchday", sizeClass)
      : buildNpcSpriteBuffer(
          pose === "def_sit_dazed" ? "def_hop_load" : mappedPose,
          bucket,
          "matchday",
          sources,
          {
            skinToneIdx, roleOverride, kit: squad?.kit, back: squad?.back, hairToneIdx: squad?.hairToneIdx,
            rearView: squad?.rearView, shirtNumber: squad?.rearView ? squad.shirtNumber ?? undefined : undefined,
          }
        );

    let buf = built.buffer.clone();
    if (pose === "def_sit_dazed") {
      // Compact sitting-dazed silhouette (§3.3): lower torso slightly into a seated slump
      buf = applyPixelSquashAnchored(buf, 4, -8);
    }
    // Pose-aware face strictly on the measured head skin, BEFORE squash & mirror.
    // Skipped in Silhouette mode, for rear-facing poses (inside stampNpcPoseFace),
    // and for the seated-dazed slump (already squashed, stars read the state).
    if (!silhouette && pose !== "def_sit_dazed" && !isFixed && !squad?.back && !squad?.rearView) {
      stampNpcPoseFace(buf, mappedPose, bucket, face);
    }
    buf = applyPixelSquashAnchored(buf, squash[0], squash[1]);
    if (silhouette) applySilhouetteToBuffer(buf);

    const baseCanvas = pixelBufferToCanvas(buf);
    let finalCanvas = baseCanvas;
    if (mirror) {
      const flipped = document.createElement("canvas");
      flipped.width = baseCanvas.width;
      flipped.height = baseCanvas.height;
      const fctx = flipped.getContext("2d");
      if (fctx) {
        fctx.imageSmoothingEnabled = false;
        fctx.translate(flipped.width, 0);
        fctx.scale(-1, 1);
        fctx.drawImage(baseCanvas, 0, 0);
      }
      finalCanvas = flipped;
    }

    const entry: CachedCanvasSprite = {
      canvas: finalCanvas,
      anchorX: mirror ? buf.width - built.anchorPxX : built.anchorPxX,
      anchorY: built.anchorPxY,
      headTopOffsetPx: pose === "def_sit_dazed" ? Math.max(14, built.headTopOffsetPx - 10) : built.headTopOffsetPx,
    };
    npcCache.set(key, entry);
    return entry;
  }

  const drawShadow = (c: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number) => {
    c.fillStyle = "rgba(12, 32, 22, 0.36)";
    c.beginPath();
    c.ellipse(Math.round(cx), Math.round(cy), Math.max(3, Math.round(rx)), Math.max(1, Math.round(ry)), 0, 0, Math.PI * 2);
    c.fill();
  };

  function drawFieldActor(
    c: CanvasRenderingContext2D,
    drawList: DrawItem[],
    debugBoxes: Array<{ x: number; y: number; w: number; h: number; label: string }>,
    actor: AbSampleHybrid["fieldActors"][number],
    cam: HybridCameraState,
    wideCam: HybridCameraState,
    teamKit: NpcKitOverride,
    silhouette: boolean
  ): void {
    const proj = projectPitch({ xM: actor.xM, yM: 0, zM: actor.zM }, cam);
    if (!proj.visible) return;
    const trueHeightPx = proj.scale * HYBRID_ACTOR_HEIGHT_M;
    if (shouldCullHybridActor(proj.depthM, proj.screenY - trueHeightPx, trueHeightPx)) return;
    const wideBucket = selectHybridArtBucket("npc", projectPitch({ xM: actor.xM, yM: 0, zM: actor.zM }, wideCam).scale);
    const bucket = selectHybridArtBucket("npc", proj.scale, wideBucket);
    const drawScale = hybridDrawScale("npc", bucket, proj.scale);
    const entry = getNpcCanvas(
      actor.pose,
      bucket,
      actor.skinToneIdx,
      proj.scale,
      actor.squash,
      actor.face,
      actor.mirror,
      silhouette,
      "defender",
      {
        kit: actor.team === "mate" ? teamKit : undefined, back: actor.back, hairToneIdx: actor.hairToneIdx,
        rearView: actor.rearView, shirtNumber: actor.shirtNumber,
      }
    );
    const fx = Math.round(proj.screenX);
    const fy = Math.round(proj.screenY);
    const rect = hybridSpriteRect(fx, fy - actor.liftPx, entry.anchorX, entry.anchorY,
      entry.canvas.width, entry.canvas.height, drawScale);
    // Fully off-canvas (wide players near the frame edges, the support runner during the push-in).
    if (rect.x + rect.w < -8 || rect.x > STAGE_W + 8 || rect.y > STAGE_H + 8) return;
    const foot = bucket * drawScale;
    const shrink = Math.max(0.6, 1 - actor.liftPx / Math.max(12, trueHeightPx * 0.5));
    drawShadow(c, fx, fy - 1, foot * 0.16 * shrink, foot * 0.045 * shrink);
    const z = hybridDepthKey(actor.zM);
    drawList.push({ z, draw: (ctx2) => ctx2.drawImage(entry.canvas, rect.x, rect.y, rect.w, rect.h) });
    if (actor.icon && actor.iconSizePx > 0) {
      const bIdx = actor.iconSizePx >= 9 ? 1 : actor.iconSizePx >= 7 ? 2 : 0;
      const ic = fxAtlas.bangIcons[bIdx]!;
      drawList.push({
        z: hybridDepthKey(actor.zM, "icon"),
        draw: (ctx2) => ctx2.drawImage(ic, Math.round(fx - ic.width / 2), rect.y - 4 - ic.height),
      });
    }
    debugBoxes.push({ ...rect, label: `${actor.team === "mate" ? "M" : "R"}:${actor.id.replace(/^t[34]_/, "")}:b${bucket}` });
  }

  /**
   * Builds every squad canvas a clip will ask for (all ticks, current skin) in small idle chunks,
   * so the first play-through never hitches on ~60 recolours. Cache hits make re-runs free.
   */
  const prewarmed = new Set<string>();
  function prewarmSquad(clip: AbClipId, skin: AbSkinId, reducedMotion: boolean, silhouette: boolean): void {
    const key = `${clip}:${skin}:${reducedMotion}:${silhouette}`;
    if (prewarmed.has(key) || HYBRID_SQUADS[clip].length === 0) return;
    prewarmed.add(key);
    const { durationMs } = getClipBeats(clip, reducedMotion);
    const wideCam = evaluateHybridCamera(clip, 0, reducedMotion);
    const kit = hybridTeamKit(skin);
    let tick = 0;
    const step = () => {
      if (destroyed) return;
      for (let n = 0; n < 12 && tick * (1000 / 60) <= durationMs; n += 1, tick += 1) {
        const t = tick * (1000 / 60);
        const cam = evaluateHybridCamera(clip, t, reducedMotion);
        for (const actor of sampleHybridSquad(t, clip, reducedMotion, cam)) {
          const proj = projectPitch({ xM: actor.xM, yM: 0, zM: actor.zM }, cam);
          if (!proj.visible) continue;
          const wideBucket = selectHybridArtBucket("npc", projectPitch({ xM: actor.xM, yM: 0, zM: actor.zM }, wideCam).scale);
          getNpcCanvas(actor.pose, selectHybridArtBucket("npc", proj.scale, wideBucket), actor.skinToneIdx, proj.scale,
            actor.squash, actor.face, actor.mirror, silhouette, "defender",
            {
              kit: actor.team === "mate" ? kit : undefined, back: actor.back, hairToneIdx: actor.hairToneIdx,
              rearView: actor.rearView, shirtNumber: actor.shirtNumber,
            });
        }
      }
      if (tick * (1000 / 60) <= durationMs) window.setTimeout(step, 0);
    };
    window.setTimeout(step, 0);
  }

  function drawPitchAndGoal(
    c: CanvasRenderingContext2D,
    cam: HybridCameraState,
    sample: AbSampleHybrid,
    impactScreenX: number,
    impactScreenY: number
  ): void {
    const hY = cam.horizonY;
    // Ad boards stand AD_BOARD_Z_M behind the goal line; the stands rise from their top edge, so
    // the backdrop is projected with the same camera as the pitch (no fixed-row skyline).
    const adScale = cam.focalLength / (cam.camZ - AD_BOARD_Z_M);
    const adBottom = Math.round(hY + cam.camY * adScale);
    const adTop = Math.round(hY + (cam.camY - AD_BOARD_H_M) * adScale);
    c.fillStyle = "#0D1729";
    c.fillRect(-30, -30, STAGE_W + 60, adTop + 30);
    c.fillStyle = "#162238";
    c.fillRect(-30, 0, STAGE_W + 60, adTop);

    // Pixel-art crowd rows down to the board top; tier rails every 4 rows; the nearest rows
    // (just above the boards) get the warmest, densest fill.
    for (let row = 0; 6 + row * 12 < adTop - 6; row += 1) {
      const cy = 6 + row * 12;
      if (row % 4 === 3) {
        c.fillStyle = "#1F2D47";
        c.fillRect(-30, cy + 7, STAGE_W + 60, 2);
      }
      // Upper tiers fade back into the night so the stand reads as depth, not wallpaper.
      const depthFade = 0.4 + 0.6 * Math.min(1, cy / Math.max(1, adTop - 6));
      for (let cx = 6; cx < STAGE_W - 6; cx += 9) {
        const hash = (cx * 17 + row * 31) % 7;
        c.fillStyle =
          hash === 0
            ? `rgba(232,76,61,${(0.55 * depthFade).toFixed(2)})`
            : hash === 1
              ? `rgba(56,207,232,${(0.5 * depthFade).toFixed(2)})`
              : hash === 2
                ? `rgba(251,214,93,${(0.45 * depthFade).toFixed(2)})`
                : `rgba(210,176,140,${(0.35 * depthFade).toFixed(2)})`;
        c.fillRect(cx + (row % 2) * 3, cy, 4, Math.min(6, adTop - cy));
      }
    }

    // Stadium ad boards (projected height, alternating panels)
    const adH = Math.max(2, adBottom - adTop);
    for (let bx = 0; bx < STAGE_W; bx += 32) {
      c.fillStyle = (bx / 32) % 2 === 0 ? "#1B2E4B" : "#243B5E";
      c.fillRect(bx, adTop, 32, adH);
    }
    c.fillStyle = "#38CFE8";
    c.fillRect(-30, adTop, STAGE_W + 60, 1);

    // Mowed turf: 5.5 m world stripes (edges land on the 6-yard, spot and 18-yard lines), clipped
    // to the near plane / nearest visible ground row so a stripe that crosses behind the camera
    // can never collapse into one full-screen fill (see hybridPitchMarkings).
    c.fillStyle = "#206437";
    c.fillRect(-30, adBottom, STAGE_W + 60, STAGE_H + TURF_OVERSCAN_PX - adBottom);
    for (const band of computeHybridTurfBands(cam, { bottomRow: STAGE_H + TURF_OVERSCAN_PX, zStartM: AD_BOARD_Z_M })) {
      const top = Math.max(adBottom, band.yTop);
      if (band.yBottom <= top) continue;
      c.fillStyle = band.light ? "#2A8331" : "#206437";
      c.fillRect(-30, top, STAGE_W + 60, band.yBottom - top);
    }

    // Crisp 1-2 px pitch lines (goal line, 6-yard box, 18-yard box, D) + penalty spot, all
    // near-plane clipped and projected with the shared IFAB constants.
    c.fillStyle = "rgba(237,237,232,0.9)";
    for (const seg of computeHybridMarkingSegments(cam)) drawPixelSegment(c, seg);
    const spot = computeHybridPenaltySpot(cam);
    if (spot) c.fillRect(spot.x, spot.y, spot.w, spot.h);

    // LED board cleanly mounted on the top stadium rail (never obscured by goal)
    const lx = Math.round(STAGE_W / 2 - 74);
    const ly = 10;
    c.fillStyle = "#0E1528";
    c.fillRect(lx, ly, 148, 22);
    c.strokeStyle = sample.ledPulseActive ? "#FBD65D" : "#38CFE8";
    c.lineWidth = 2;
    c.strokeRect(lx, ly, 148, 22);
    c.fillStyle = sample.ledPulseActive ? "#FBD65D" : "#5E898C";
    c.font = "bold 12px monospace";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(sample.ledText, Math.round(STAGE_W / 2), ly + 12);

    // Goal back net & radial/upward Back-View net bulge (§3.3)
    const bLB = projectPitch({ xM: -GOAL_HALF_WIDTH_M, yM: 0, zM: -GOAL_DEPTH_M }, cam);
    const bLT = projectPitch({ xM: -GOAL_HALF_WIDTH_M, yM: GOAL_HEIGHT_M, zM: -GOAL_DEPTH_M }, cam);
    const bRB = projectPitch({ xM: GOAL_HALF_WIDTH_M, yM: 0, zM: -GOAL_DEPTH_M }, cam);
    const bRT = projectPitch({ xM: GOAL_HALF_WIDTH_M, yM: GOAL_HEIGHT_M, zM: -GOAL_DEPTH_M }, cam);

    c.fillStyle = "rgba(14,21,40,0.35)";
    c.beginPath();
    c.moveTo(bLB.screenX, bLB.screenY);
    c.lineTo(bLT.screenX, bLT.screenY);
    c.lineTo(bRT.screenX, bRT.screenY);
    c.lineTo(bRB.screenX, bRB.screenY);
    c.closePath();
    c.fill();

    const bulge = sample.netBulgePx;
    const radius = sample.ledText === "SCREAMER!" ? 18 : 14;
    const displace = (x: number, y: number): readonly [number, number] => {
      if (Math.abs(bulge) < 0.05) return [x, y];
      const dx = x - impactScreenX;
      const dy = y - impactScreenY;
      const dist = Math.hypot(dx, dy);
      if (dist >= radius * 2) return [x, y];
      const w = 1 - dist / (radius * 2);
      const ww = w * w;
      const nx = dist > 0.5 ? dx / dist : 0;
      const ny = dist > 0.5 ? dy / dist : -1;
      return [
        x + Math.round(nx * bulge * ww * 0.6),
        y + Math.round((ny * 0.5 - 0.7) * bulge * ww),
      ];
    };

    c.strokeStyle = "rgba(234,236,235,0.48)";
    c.lineWidth = 1;
    c.beginPath();
    const cols = 10;
    const rows = 5;
    for (let col = 0; col <= cols; col += 1) {
      const u = col / cols;
      const [tx, ty] = displace(
        bLT.screenX + (bRT.screenX - bLT.screenX) * u,
        bLT.screenY + (bRT.screenY - bLT.screenY) * u
      );
      const [bx, by] = displace(
        bLB.screenX + (bRB.screenX - bLB.screenX) * u,
        bLB.screenY + (bRB.screenY - bLB.screenY) * u
      );
      c.moveTo(tx, ty);
      c.lineTo(bx, by);
    }
    for (let r = 0; r <= rows; r += 1) {
      const v = r / rows;
      const [lx0, ly0] = displace(
        bLT.screenX + (bLB.screenX - bLT.screenX) * v,
        bLT.screenY + (bLB.screenY - bLT.screenY) * v
      );
      const [rx0, ry0] = displace(
        bRT.screenX + (bRB.screenX - bRT.screenX) * v,
        bRT.screenY + (bRB.screenY - bRT.screenY) * v
      );
      c.moveTo(lx0, ly0);
      c.lineTo(rx0, ry0);
    }
    c.stroke();

    // 2-tick #F3F6F5 net impact ring (§3.3)
    if (sample.netRingActive) {
      c.strokeStyle = "#F3F6F5";
      c.lineWidth = 1;
      c.beginPath();
      c.arc(Math.round(impactScreenX), Math.round(impactScreenY), 8, 0, Math.PI * 2);
      c.stroke();
    }
  }

  function drawGoalFrontFrame(
    c: CanvasRenderingContext2D,
    cam: HybridCameraState
  ): void {
    const pLB = projectPitch({ xM: -GOAL_HALF_WIDTH_M, yM: 0, zM: 0 }, cam);
    const pLT = projectPitch({ xM: -GOAL_HALF_WIDTH_M, yM: GOAL_HEIGHT_M, zM: 0 }, cam);
    const pRB = projectPitch({ xM: GOAL_HALF_WIDTH_M, yM: 0, zM: 0 }, cam);
    const pRT = projectPitch({ xM: GOAL_HALF_WIDTH_M, yM: GOAL_HEIGHT_M, zM: 0 }, cam);
    if (!pLB.visible || !pRB.visible) return;
    c.beginPath();
    c.moveTo(pLB.screenX, pLB.screenY);
    c.lineTo(pLT.screenX, pLT.screenY);
    c.lineTo(pRT.screenX, pRT.screenY);
    c.lineTo(pRB.screenX, pRB.screenY);
    c.strokeStyle = "#0E1528";
    c.lineWidth = 5;
    c.stroke();
    c.strokeStyle = "#F9F9F6";
    c.lineWidth = 3;
    c.stroke();
  }

  const ax = sources?.manifest.striker.ax ?? 88;
  const ay = sources?.manifest.striker.ay ?? 150;

  return {
    render(localMs: number, state: AbControlState): AbPanelMetrics {
      const solver = solveHybridClip(state.clip, state.reducedMotion);
      const beats = getClipBeats(state.clip, state.reducedMotion);
      if (destroyed) {
        return {
          leadToContactMs: beats.leadB,
          longestPoseHoldMs: 0,
          impactToCelebrationMs: beats.impactHitstopB,
          maxActorJumpPxPerTick: 0,
          tPassMs: Math.round(solver.tPassMs),
          tPassClearanceM: Math.round(solver.clearanceM * 100) / 100,
          clearanceThresholdM: solver.clearanceThresholdM,
          clearancePassed: solver.clearancePassed,
          parOverflowPx: 0,
          activePoseLabel: "destroyed",
        };
      }
      if (lastClip !== state.clip) {
        lastClip = state.clip;
        maxJumpPx = 0;
      }
      // Cheap set lookup: also prewarms after Skin / Reduced Motion / Silhouette toggles.
      prewarmSquad(state.clip, state.skin, state.reducedMotion, state.silhouette);

      const sample = sampleHybrid(
        localMs,
        state.clip,
        state.skin,
        state.reducedMotion
      );
      const cam = sample.camera;
      const wideCam = evaluateHybridCamera(state.clip, 0, state.reducedMotion);
      const impactProj = projectPitch(sample.netImpactWorld, cam);
      const camDx = Math.round(sample.cameraPunchPx[0] + sample.cameraShakePx[0]);
      const camDy = Math.round(sample.cameraPunchPx[1] + sample.cameraShakePx[1]);

      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = "#0D1729";
      ctx.fillRect(0, 0, STAGE_W, STAGE_H);
      ctx.translate(camDx, camDy);

      drawPitchAndGoal(ctx, cam, sample, impactProj.screenX, impactProj.screenY);

      const drawList: DrawItem[] = [];
      // Goal posts & crossbar sorted at z = 0 so ball/keeper inside the net (zM < 0) render BEHIND posts!
      drawList.push({
        z: 0,
        draw: (c) => drawGoalFrontFrame(c, cam),
      });
      const debugBoxes: Array<{ x: number; y: number; w: number; h: number; label: string }> = [];

      // Ball projection & screen-velocity octant (§3.2)
      const bProj = projectPitch(sample.ballPos, cam);
      const bPrevProj = projectPitch(sample.ballPrevPos, cam);
      const bGround = projectPitch(
        { xM: sample.ballPos.xM, yM: 0, zM: sample.ballPos.zM },
        cam
      );
      const bvx = bProj.screenX - bPrevProj.screenX;
      const bvy = bProj.screenY - bPrevProj.screenY;
      const octant = computeScreenVelocityOctant(bvx, bvy);

      // Striker position & fly-past cull
      const strProj = projectPitch(sample.strikerWorld, cam);
      const sx = sample.strikerScreenOverride
        ? Math.round(sample.strikerScreenOverride.x)
        : Math.round(strProj.screenX + sample.strikerLeanPx);
      const sy = sample.strikerScreenOverride
        ? Math.round(sample.strikerScreenOverride.y)
        : Math.round(strProj.screenY);
      const strikerCulled =
        !sample.strikerScreenOverride &&
        // The 1:1 striker art is never resampled, so it culls on its drawn height: during the T4
        // push-in it slides off the bottom edge instead of popping out mid-frame.
        shouldCullHybridActor(strProj.depthM, sy - 115, HYBRID_STRIKER_DRAWN_HEIGHT_PX);

      if (!strikerCulled) {
        if (localMs > 16) {
          const jump = Math.hypot(sx - prevStrikerX, sy - prevStrikerY);
          if (jump < 60) maxJumpPx = Math.max(maxJumpPx, jump);
        }
        prevStrikerX = sx;
        prevStrikerY = sy;

        const strShadow =
          state.skin === "bear_10" ? fxAtlas.shadowBear : fxAtlas.shadowStriker;
        const shScale = Math.max(0.55, 1 - sample.strikerLiftPx / 80);
        const sw = Math.round(strShadow.width * shScale);
        const sh = Math.round(strShadow.height * shScale);
        ctx.drawImage(strShadow, Math.round(sx - sw / 2), Math.round(sy - sh / 2), sw, sh);

        const lookDir: -1 | 1 = bProj.screenX >= sx ? 1 : -1;
        const strikerCanvas = getStrikerCanvas(
          state.skin,
          sample.strikerCellId,
          sample.strikerMirror,
          sample.strikerSquash,
          sample.strikerFace,
          sample.strikerCheekCols,
          lookDir,
          state.silhouette
        );
        if (strikerCanvas) {
          drawList.push({
            z: Math.round(sample.strikerWorld.zM * 100),
            draw: (c) =>
              c.drawImage(
                strikerCanvas,
                sx - ax,
                sy - Math.round(sample.strikerLiftPx) - ay
              ),
          });
          debugBoxes.push({
            x: sx - 24,
            y: sy - 115 - Math.round(sample.strikerLiftPx),
            w: 48,
            h: 115,
            label: `STR:${sample.strikerFace}`,
          });
        }
      }

      const drawContactShadow = (
        c: CanvasRenderingContext2D,
        cx: number,
        cy: number,
        rx: number,
        ry: number
      ) => {
        c.fillStyle = "rgba(12, 32, 22, 0.36)";
        c.beginPath();
        c.ellipse(Math.round(cx), Math.round(cy), Math.max(4, Math.round(rx)), Math.max(2, Math.round(ry)), 0, 0, Math.PI * 2);
        c.fill();
      };

      // Perspective-true sprite draw: one nearest-neighbour blit into a once-rounded rect.
      const blit = (c: CanvasRenderingContext2D, source: HTMLCanvasElement, rect: HybridDrawRect) =>
        c.drawImage(source, rect.x, rect.y, rect.w, rect.h);
      const spriteRect = (entry: CachedCanvasSprite, footX: number, footY: number, drawScale: number) =>
        hybridSpriteRect(footX, footY, entry.anchorX, entry.anchorY, entry.canvas.width, entry.canvas.height, drawScale);

      // Keeper: LOD art bucket nearest its true height, drawn at 1.85 m * proj.scale.
      const kpProj = projectPitch(sample.keeperWorld, cam);
      const kpGround = projectPitch(
        { xM: sample.keeperWorld.xM, yM: 0, zM: sample.keeperWorld.zM },
        cam
      );
      if (kpGround.visible) {
        const kpBucket = selectHybridArtBucket("keeper", kpGround.scale);
        const kpScale = hybridDrawScale("keeper", kpBucket, kpGround.scale);
        // Footprint in on-screen px (bucket-equivalent, so shadows track the scaled sprite).
        const kpFoot = kpBucket * kpScale;
        const isKeeperLying = sample.keeperFrameId.startsWith("lie_");
        drawContactShadow(
          ctx,
          kpGround.screenX,
          kpGround.screenY - 1,
          isKeeperLying ? kpFoot * 0.38 : kpFoot * 0.22,
          kpFoot * 0.06
        );
        const kpEntry = getKeeperCanvas(
          sample.keeperFrameId as OptionAKeeperFrameId,
          kpBucket,
          sample.keeperSquash,
          sample.keeperFace,
          state.silhouette
        );
        if (kpEntry) {
          const isSadLying = isKeeperLying && sample.keeperFace === "despair";
          const sadSighY = isSadLying && Math.floor(localMs / 300) % 2 === 1 ? 1 : 0;
          drawList.push({
            z: Math.round(sample.keeperWorld.zM * 100),
            draw: (c) => {
              blit(c, kpEntry.canvas,
                spriteRect(kpEntry, Math.round(kpProj.screenX), Math.round(kpProj.screenY) + sadSighY, kpScale));
              // Clear 64-bit arcade sad animation while lying down: teardrop + gloom anchored to lying head
              if (isSadLying && !state.silhouette && !state.reducedMotion) {
                const tearTick = Math.floor(localMs / 140) % 4;
                const headSide = sample.keeperFrameId.endsWith("_r") ? 0.22 : -0.22;
                const kx = Math.round(kpProj.screenX + kpFoot * headSide);
                const ky = Math.round(kpProj.screenY - kpFoot * 0.22 + sadSighY);
                c.fillStyle = "#38CFE8";
                c.fillRect(kx, ky + tearTick * 2, 2, 3);
                c.fillStyle = "#F9F9F6";
                c.fillRect(kx, ky + tearTick * 2, 1, 1);
                c.fillStyle = "rgba(155, 182, 201, 0.85)";
                const gloomY = ky - 9 - (tearTick % 2);
                c.fillRect(kx - 4, gloomY, 1, 4);
                c.fillRect(kx - 1, gloomY - 2, 1, 5);
                c.fillRect(kx + 2, gloomY, 1, 4);
              }
            },
          });
          const kpRect = spriteRect(kpEntry, Math.round(kpProj.screenX), Math.round(kpProj.screenY), kpScale);
          debugBoxes.push({
            ...kpRect,
            label: `KP:b${kpBucket}x${kpScale.toFixed(2)}:${sample.keeperFace}`,
          });
        }
      }

      // Wall NPCs (proportionally sized ground contact shadows under boots!)
      const ballZ = hybridDepthKey(sample.ballPos.zM, "ball");
      for (const actor of sample.wallActors) {
        const proj = projectPitch({ xM: actor.xM, yM: 0, zM: actor.zM }, cam);
        if (!proj.visible) continue;
        // Perspective-true wall: drawn at 1.85 m * proj.scale (~78-80 px vs the 116 px striker
        // and ~54 px keeper). The bucket only picks LOD art; stateless hysteresis seeded from
        // the wide camera keeps the T4 push-in from swapping art mid-dolly (any seek / load).
        const trueHeightPx = proj.scale * HYBRID_ACTOR_HEIGHT_M;
        const wideBucket = selectHybridArtBucket(
          "npc",
          projectPitch({ xM: actor.xM, yM: 0, zM: actor.zM }, wideCam).scale
        );
        const bucket = selectHybridArtBucket("npc", proj.scale, wideBucket);
        const drawScale = hybridDrawScale("npc", bucket, proj.scale);
        if (shouldCullHybridActor(proj.depthM, proj.screenY - trueHeightPx, trueHeightPx)) {
          continue;
        }
        const wx = Math.round(proj.screenX + actor.swayPx);
        const wy = Math.round(proj.screenY);
        const lift = Math.round(actor.liftPx);
        const foot = bucket * drawScale;

        const shadowShrink = Math.max(0.65, 1 - lift / 40);
        drawContactShadow(
          ctx,
          wx,
          wy - 1,
          foot * 0.16 * shadowShrink,
          foot * 0.045 * shadowShrink
        );

        // Turned round to watch the curler: rear-view art in the slate kit (never mirrored, no
        // face stamp). Every other wall pose keeps the front-art path untouched.
        const wallRear = hybridWallUsesRearView(actor.pose);
        const entry = getNpcCanvas(
          actor.pose,
          bucket,
          (actor.slotIndex % 3) as NpcSkinToneIdx,
          proj.scale,
          actor.squash,
          actor.face,
          wallRear ? false : actor.mirror,
          state.silhouette,
          undefined,
          wallRear
            ? { back: true, rearView: true, shirtNumber: HYBRID_T3_WALL_SHIRT_NUMBERS[actor.slotIndex] ?? null }
            : undefined
        );
        const wallRect = spriteRect(entry, wx, wy - lift, drawScale);
        const headTopY = wallRect.y;
        drawList.push({
          z: Math.round(actor.zM * 100),
          draw: (c) => blit(c, entry.canvas, wallRect),
        });

        if (actor.pose === "def_sit_dazed") {
          const stars = fxAtlas.dazedStars[actor.dazedFrame % 3]!;
          drawList.push({
            z: Math.round(actor.zM * 100) + 18,
            draw: (c) =>
              c.drawImage(
                stars,
                Math.round(wx - stars.width / 2),
                headTopY - 4
              ),
          });
        } else if (actor.icon && actor.iconSizePx > 0) {
          const bIdx = actor.iconSizePx >= 9 ? 1 : actor.iconSizePx >= 7 ? 2 : 0;
          const ic = fxAtlas.bangIcons[bIdx]!;
          drawList.push({
            z: Math.round(actor.zM * 100) + 15,
            draw: (c) =>
              c.drawImage(
                ic,
                Math.round(wx - ic.width / 2),
                headTopY - 4 - ic.height
              ),
          });
        }

        if (actor.slotIndex === 0 || actor.pose === "def_sit_dazed") {
          debugBoxes.push({
            ...wallRect,
            label: `W${actor.slotIndex}:b${bucket}x${drawScale.toFixed(2)}:${actor.face}`,
          });
        }
      }

      // Squad: rival defenders (slate kit) and teammates (the striker's kit) spread over the play.
      // Same perspective-true sizing, LOD hysteresis seeded from the wide camera, contact shadow,
      // near-plane / 144 px cull and true world-z sort as the wall.
      const teamKit = hybridTeamKit(state.skin);
      for (const actor of sample.fieldActors) {
        drawFieldActor(ctx, drawList, debugBoxes, actor, cam, wideCam, teamKit, state.silhouette);
      }

      // Draught Excluder:
      // Uses Option A atlas sprites (zero blocky rectangles!) with exact pixel anchors:
      // - exc_lie: lying flat behind wall heels
      // - exc_look: kneeling (`ref_duck` / kneel_beaten atlas base) looking toward goal
      // - exc_facepalm: kneeling (`ref_duck` / kneel_beaten atlas base) bowed in sad defeat + sigh bob
      if (sample.excluder.visible) {
        const exProj = projectPitch(
          { xM: sample.excluder.xM, yM: 0, zM: sample.excluder.zM },
          cam
        );
        if (exProj.visible) {
          const bucket = selectHybridArtBucket("npc", exProj.scale);
          const exScale = hybridDrawScale("npc", bucket, exProj.scale);
          const exFoot = bucket * exScale;
          const isKneelLook = sample.excluder.pose === "exc_look";
          const isKneelSad = sample.excluder.pose === "exc_facepalm";
          const renderPose: HybridNpcPoseId =
            isKneelLook || isKneelSad ? "ref_duck" : "exc_lie";
          const sadSighY =
            isKneelSad && !state.reducedMotion && Math.floor(localMs / 280) % 2 === 1
              ? 1
              : 0;
          const entry = getNpcCanvas(
            renderPose,
            bucket,
            1,
            exProj.scale,
            [0, 0],
            sample.excluder.face,
            false,
            state.silhouette,
            "excluder"
          );
          const groundY = Math.round(exProj.screenY);
          drawContactShadow(
            ctx,
            exProj.screenX,
            groundY - 1,
            isKneelLook || isKneelSad ? exFoot * 0.2 : exFoot * 0.34,
            exFoot * 0.05
          );
          const exRect = spriteRect(entry, Math.round(exProj.screenX), groundY + sadSighY, exScale);
          drawList.push({
            z: Math.round(sample.excluder.zM * 100),
            draw: (c) => blit(c, entry.canvas, exRect),
          });
        }
      }

      // Rival Manager (with §2.5 gag bucket bump 44 -> 68)
      if (sample.manager.visible) {
        const mProj = projectPitch(
          { xM: sample.manager.xM, yM: 0, zM: sample.manager.zM },
          cam
        );
        if (mProj.visible) {
          const rawBucket = selectHybridArtBucket("npc", mProj.scale);
          // Gag bump swaps in the richer art and pops the figure 1.25x for the reaction beat.
          const bucket: HybridArtBucket =
            sample.manager.gagBucketBump && rawBucket === 44 ? 68 : rawBucket;
          const mScale = hybridDrawScale("npc", bucket, mProj.scale) *
            (sample.manager.gagBucketBump ? 1.25 : 1);
          const mHeight = mProj.scale * HYBRID_ACTOR_HEIGHT_M;
          if (!shouldCullHybridActor(mProj.depthM, mProj.screenY - mHeight, mHeight)) {
            ctx.drawImage(
              fxAtlas.shadowNpc,
              Math.round(mProj.screenX - fxAtlas.shadowNpc.width / 2),
              Math.round(mProj.screenY - fxAtlas.shadowNpc.height / 2)
            );
            const entry = getNpcCanvas(
              sample.manager.pose,
              bucket,
              0,
              mProj.scale,
              [0, 0],
              sample.manager.face,
              false,
              state.silhouette
            );
            const mRect = spriteRect(entry, Math.round(mProj.screenX), Math.round(mProj.screenY), mScale);
            drawList.push({
              z: Math.round(sample.manager.zM * 100),
              draw: (c) => blit(c, entry.canvas, mRect),
            });
            debugBoxes.push({
              ...mRect,
              label: `MGR:b${bucket}:${sample.manager.face}`,
            });
          }
        }
      }

      // Ball & proportional ground shadow (telephoto scale calibrated so ball steps 12 -> 9 -> 7 px smoothly)
      const ballSizePx = selectHybridBallSizePx(bProj.scale);
      const ballShadowTex = fxAtlas.shadowBallBySize[ballSizePx];
      if (bGround.visible) {
        ctx.drawImage(
          ballShadowTex,
          Math.round(bGround.screenX - ballShadowTex.width / 2),
          Math.round(bGround.screenY - ballShadowTex.height / 2)
        );
      }
      if (bProj.visible) {
        const spinPhase = sample.ballInFlight ? Math.floor(localMs / 50) & 3 : 0;
        const ballTex = fxAtlas.getBallCanvas(
          ballSizePx,
          sample.ballStretchVariant,
          octant,
          spinPhase
        );
        // When ball arcs high over the wall, keep it cleanly in front of wall heads
        const ballZFinal =
          sample.ballInFlight && sample.ballPos.yM > 1.85
            ? Math.round(sample.ballPos.zM * 100) + 30
            : ballZ;
        drawList.push({
          z: ballZFinal,
          draw: (c) =>
            c.drawImage(
              ballTex,
              Math.round(bProj.screenX - ballTex.width / 2),
              Math.round(bProj.screenY - ballTex.height / 2)
            ),
        });
      }

      // Dust puffs (plant foot, celebration launch/land) & T4 knee-slide turf spray
      if (!state.reducedMotion) {
        if (
          sample.activePoseLabel === "coil_load" ||
          sample.activePoseLabel === "celeb_launch" ||
          sample.activePoseLabel === "celeb_land"
        ) {
          drawList.push({
            z: Math.round(sample.strikerWorld.zM * 100) + 5,
            draw: (c) => {
              c.fillStyle = "rgba(234,236,235,0.72)";
              c.fillRect(sx - 16, sy - 4, 4, 3);
              c.fillRect(sx - 10, sy - 6, 3, 3);
              c.fillRect(sx + 10, sy - 4, 4, 3);
            },
          });
        } else if (sample.activePoseLabel === "celeb_knee_slide") {
          const phase = Math.floor(localMs / 50) % 3;
          drawList.push({
            z: Math.round(sample.strikerWorld.zM * 100) + 6,
            draw: (c) => {
              c.fillStyle = "#2A8331";
              c.fillRect(sx + 8 + phase * 3, sy - 5 - phase, 3, 2);
              c.fillRect(sx + 14 + phase * 2, sy - 8, 2, 2);
              c.fillStyle = "#EAECEB";
              c.fillRect(sx + 6 + phase * 2, sy - 3, 3, 2);
              c.fillRect(sx - 14 - phase * 2, sy - 4, 3, 2);
            },
          });
        }
      }

      // Boot flash star + ground shockwave ring on contact (T4 gets double golden screamer shockwave!)
      if (sample.showBootFlash) {
        const isThunder = state.clip === "ab_thunder_linked";
        const bp = projectPitch(
          { xM: solver.p0.xM, yM: 0.25, zM: solver.p0.zM },
          cam
        );
        const bg = projectPitch(
          { xM: solver.p0.xM, yM: 0, zM: solver.p0.zM },
          cam
        );
        drawList.push({
          z: Math.round(solver.p0.zM * 100) + 50,
          draw: (c) => {
            if (isThunder) {
              c.strokeStyle = "rgba(255,122,47,0.75)";
              c.lineWidth = 3;
              c.beginPath();
              c.ellipse(Math.round(bg.screenX), Math.round(bg.screenY), 38, 12, 0, 0, Math.PI * 2);
              c.stroke();
              c.strokeStyle = "rgba(251,214,93,0.92)";
              c.lineWidth = 2;
              c.beginPath();
              c.ellipse(Math.round(bg.screenX), Math.round(bg.screenY), 26, 9, 0, 0, Math.PI * 2);
              c.stroke();
            } else {
              c.strokeStyle = "rgba(250,250,224,0.85)";
              c.lineWidth = 2;
              c.beginPath();
              c.ellipse(Math.round(bg.screenX), Math.round(bg.screenY), 24, 8, 0, 0, Math.PI * 2);
              c.stroke();
            }
            c.drawImage(
              fxAtlas.bootFlash,
              Math.round(bp.screenX - fxAtlas.bootFlash.width / 2),
              Math.round(bp.screenY - fxAtlas.bootFlash.height / 2)
            );
          },
        });
      }

      drawList.sort((a, b) => a.z - b.z);
      for (const item of drawList) item.draw(ctx);

      // T4 bold multi-layer tapered fire-rocket trail (orange glow -> gold flame -> white-hot core)
      if (sample.ballTrail.length >= 1) {
        const pts = [...sample.ballTrail, sample.ballPos];
        const segCount = pts.length - 1;
        ctx.lineCap = "round";
        for (let i = 1; i < pts.length; i += 1) {
          const a = projectPitch(pts[i - 1]!, cam);
          const b = projectPitch(pts[i]!, cam);
          if (!a.visible || !b.visible) continue;
          const frac = i / segCount;
          const ax0 = Math.round(a.screenX);
          const ay0 = Math.round(a.screenY);
          const bx0 = Math.round(b.screenX);
          const by0 = Math.round(b.screenY);
          // Outer orange fire glow
          ctx.lineWidth = Math.max(2, Math.round(2 + frac * 6));
          ctx.strokeStyle = `rgba(255,122,47,${(0.25 + frac * 0.65).toFixed(2)})`;
          ctx.beginPath();
          ctx.moveTo(ax0, ay0);
          ctx.lineTo(bx0, by0);
          ctx.stroke();
          // Mid golden flame
          ctx.lineWidth = Math.max(1, Math.round(1 + frac * 3.5));
          ctx.strokeStyle = `rgba(251,214,93,${(0.35 + frac * 0.6).toFixed(2)})`;
          ctx.beginPath();
          ctx.moveTo(ax0, ay0);
          ctx.lineTo(bx0, by0);
          ctx.stroke();
          // Inner white-hot core
          if (frac >= 0.5) {
            ctx.lineWidth = Math.max(1, Math.round(frac * 2));
            ctx.strokeStyle = `rgba(250,250,224,${(frac * 0.9).toFixed(2)})`;
            ctx.beginPath();
            ctx.moveTo(ax0, ay0);
            ctx.lineTo(bx0, by0);
            ctx.stroke();
          }
          // Trailing ember sparks along the rocket wake
          if (!state.reducedMotion && i < pts.length - 1) {
            const sparkOff = ((i * 7 + Math.floor(localMs / 34)) % 5) - 2;
            ctx.fillStyle = i % 2 === 0 ? "#FBD65D" : "#FF7A2F";
            ctx.fillRect(bx0 + sparkOff * 2, by0 - sparkOff, 2, 2);
          }
        }
        ctx.lineCap = "butt";
      }

      // Speedlines opposite to screen velocity (§3.2)
      if (sample.showSpeedlines && !state.reducedMotion && bProj.visible) {
        const speedLen = Math.max(0.001, Math.hypot(bvx, bvy));
        const ux = -bvx / speedLen;
        const uy = -bvy / speedLen;
        const px = -uy;
        const py = ux;
        ctx.strokeStyle =
          state.clip === "ab_thunder_linked" && Math.floor(localMs / 34) % 2 === 0
            ? "#FF7A2F"
            : "#FAFAE0";
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let i = 0; i < 3; i += 1) {
          const lateral = (i - 1) * 4;
          const len = 10 + i * 3;
          const x0 = Math.round(bProj.screenX + ux * 6 + px * lateral);
          const y0 = Math.round(bProj.screenY + uy * 6 + py * lateral);
          ctx.moveTo(x0, y0);
          ctx.lineTo(Math.round(x0 + ux * len), Math.round(y0 + uy * len));
        }
        ctx.stroke();
      }

      // T4 Firework rings
      if (
        sample.fireworkElapsedMs > 0 &&
        sample.fireworkElapsedMs <= 420 &&
        !state.reducedMotion
      ) {
        const p = sample.fireworkElapsedMs / 420;
        const alpha = Math.max(0, 1 - p).toFixed(2);
        ctx.lineWidth = 2;
        ctx.strokeStyle = `rgba(251,214,93,${alpha})`;
        ctx.beginPath();
        ctx.arc(Math.round(impactProj.screenX - 24), Math.round(impactProj.screenY - 22), Math.round(6 + p * 30), 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = `rgba(56,207,232,${alpha})`;
        ctx.beginPath();
        ctx.arc(Math.round(impactProj.screenX + 26), Math.round(impactProj.screenY - 16), Math.round(4 + p * 20), 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();

      // T4 Dramatic long-range chase overlay: subtle dark vignette + radial anime speedlines
      // during rocket flight, plus golden impact flash ring on net impact (disabled in reducedMotion).
      if (state.clip === "ab_thunder_linked" && !state.reducedMotion) {
        if (sample.ballInFlight) {
          // Soft stepped vignette: four 4 px rings of ~4% each, so no single hard edge can read
          // as the end of the turf (the old 22 px / 18 px solid bands did).
          const step = (0.035 + 0.015 * sample.camera.dollyU).toFixed(3);
          ctx.fillStyle = `rgba(8, 12, 24, ${step})`;
          for (let ring = 0; ring < 4; ring += 1) {
            const inset = ring * 4;
            const band = 16 - inset;
            ctx.fillRect(0, 0, STAGE_W, band);
            ctx.fillRect(0, STAGE_H - band, STAGE_W, band);
            ctx.fillRect(0, band, band, STAGE_H - 2 * band);
            ctx.fillRect(STAGE_W - band, band, band, STAGE_H - 2 * band);
          }

          // Radial speedlines darting from outer edges toward the goal vanishing point
          const cx = Math.round(impactProj.screenX);
          const cy = Math.round(impactProj.screenY);
          const phase = Math.floor(localMs / 50) % 2;
          ctx.lineWidth = 2;
          for (let k = 0; k < 12; k += 1) {
            const angle = (k / 12) * Math.PI * 2 + phase * 0.14;
            const cos = Math.cos(angle);
            const sin = Math.sin(angle);
            const rOuter = 360;
            const rInner = 215 + ((k * 19 + phase * 23) % 45);
            ctx.strokeStyle = k % 3 === 0 ? "rgba(251,214,93,0.45)" : "rgba(250,250,224,0.35)";
            ctx.beginPath();
            ctx.moveTo(Math.round(cx + cos * rOuter), Math.round(cy + sin * rOuter));
            ctx.lineTo(Math.round(cx + cos * rInner), Math.round(cy + sin * rInner));
            ctx.stroke();
          }
        }
        if (sample.netRingActive) {
          ctx.strokeStyle = "rgba(251, 214, 93, 0.85)";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(Math.round(impactProj.screenX), Math.round(impactProj.screenY), 18, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // Screen-space confetti burst (survives Clip-2 reaction cut, §3.3)
      if (sample.confettiElapsedMs > 0) {
        const count = state.reducedMotion
          ? 12
          : state.clip === "ab_curler_wall"
            ? 36
            : 48;
        // Bursts from the projected net impact point (follows any camera framing).
        const originX = impactProj.screenX + camDx;
        const originY = impactProj.screenY + camDy;
        const ticks = sample.confettiElapsedMs / (1000 / 60);
        for (let i = 0; i < count; i += 1) {
          const seed = CONFETTI_SEEDS[i % CONFETTI_SEEDS.length]!;
          const x = Math.round(originX + seed.vx * ticks);
          const y = Math.round(
            originY +
              (state.reducedMotion ? ticks * 0.8 : seed.vy * ticks + 0.12 * ticks * ticks)
          );
          if (y > STAGE_H + 40) continue;
          ctx.fillStyle = seed.color;
          ctx.fillRect(x, y, seed.size, seed.size - 1);
        }
      }

      // Phone Crop overlay (x 184–456 AND y 160–356 per §4)
      if (state.phoneCrop) {
        ctx.fillStyle = "rgba(5,8,17,0.62)";
        ctx.fillRect(0, 0, PAR_LEFT, STAGE_H);
        ctx.fillRect(PAR_RIGHT, 0, STAGE_W - PAR_RIGHT, STAGE_H);
        ctx.fillRect(PAR_LEFT, 0, PAR_RIGHT - PAR_LEFT, PAR_TOP);
        ctx.fillRect(PAR_LEFT, PAR_BOTTOM, PAR_RIGHT - PAR_LEFT, STAGE_H - PAR_BOTTOM);
        ctx.strokeStyle = "rgba(251,214,93,0.75)";
        ctx.lineWidth = 1;
        ctx.strokeRect(PAR_LEFT, PAR_TOP, PAR_RIGHT - PAR_LEFT, PAR_BOTTOM - PAR_TOP);
      }

      // Rich Hybrid Debug Overlay (§4)
      if (state.debugOverlay) {
        ctx.strokeStyle = "rgba(56,207,232,0.7)";
        ctx.lineWidth = 1;
        ctx.strokeRect(PAR_LEFT, PAR_TOP, PAR_RIGHT - PAR_LEFT, PAR_BOTTOM - PAR_TOP);

        // Eased ball path
        ctx.strokeStyle = "rgba(251,214,93,0.85)";
        ctx.beginPath();
        for (let i = 0; i <= 20; i += 1) {
          const pt = sampleHybridBallPos(solver, i / 20, state.clip);
          const pp = projectPitch(pt, cam);
          if (i === 0) ctx.moveTo(pp.screenX, pp.screenY);
          else ctx.lineTo(pp.screenX, pp.screenY);
        }
        ctx.stroke();

        // Actor boxes + face/bucket labels
        ctx.font = "9px monospace";
        ctx.textAlign = "left";
        ctx.textBaseline = "bottom";
        for (const box of debugBoxes) {
          ctx.strokeStyle = "rgba(255,95,200,0.75)";
          ctx.strokeRect(box.x, box.y, box.w, box.h);
          ctx.fillStyle = "#FAFAE0";
          ctx.fillText(box.label, box.x, Math.max(10, box.y - 2));
        }

        // Camera preset HUD tag
        ctx.fillStyle = "rgba(14,21,40,0.85)";
        ctx.fillRect(6, 6, 172, 18);
        ctx.fillStyle = "#38CFE8";
        ctx.textBaseline = "middle";
        ctx.fillText(
          `CAM:${cam.presetLabel} u=${cam.dollyU.toFixed(2)} clear=${solver.clearanceM.toFixed(2)}m`,
          10,
          15
        );
      }

      return {
        leadToContactMs: beats.leadB,
        longestPoseHoldMs: sample.longestHoldMs,
        impactToCelebrationMs: beats.impactHitstopB,
        maxActorJumpPxPerTick: Math.round(maxJumpPx * 10) / 10,
        tPassMs: Math.round(solver.tPassMs),
        tPassClearanceM: Math.round(solver.clearanceM * 100) / 100,
        clearanceThresholdM: solver.clearanceThresholdM,
        clearancePassed: solver.clearancePassed,
        parOverflowPx: hybridParOverflowPx(state.clip, state.skin, state.reducedMotion),
        activePoseLabel: `${sample.activePoseLabel} · ${sample.strikerFace}`,
      };
    },

    destroy() {
      if (destroyed) return;
      destroyed = true;
      strikerCache.clear();
      keeperCache.clear();
      npcCache.clear();
      fxAtlas.destroy();
      canvas.remove();
    },
  };
}

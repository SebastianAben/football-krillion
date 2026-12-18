import { Texture } from "pixi.js";
import type { KeeperPose } from "@/engine/stage/animationTimeline";
import {
  applyBackViewNetImpact,
  createBackViewNetLatticeState,
  resetBackViewNetLattice,
  stepBackViewNetLattice,
  type BackViewNetLatticeState,
} from "@/engine/stage/netLattice";
import {
  HORIZON_Y,
  projectPitch,
  selectBallSizePx,
  selectKeeperSizeBucket,
  type BackViewCamera,
  type BallSizePx,
  type KeeperSizeBucket,
  type PitchPoint,
} from "@/engine/stage/pitchProjection";
import {
  BACKVIEW_GOAL_CANVAS_HEIGHT,
  BACKVIEW_GOAL_CANVAS_Y,
  BACKVIEW_PITCH_HEIGHT,
  PixelBuffer,
  buildStadiumThemeTextures,
  loadRealStageArtSources,
  renderBackViewGoalBuffers,
  renderBackViewPitchBuffer,
  type StadiumThemeTextures,
} from "@/engine/stage/pixelArtFactory";
import { MATCHDAY_RAMPS } from "@/engine/stage/stagePalette";
import {
  evaluateLabSample,
  type LabChoreographySample,
} from "./labChoreography";
import {
  drawOptionAFrameToContext,
  getOrBuildOptionASpriteSheet,
  type OptionASpriteSheetSet,
} from "./optionASpriteFrames";
import {
  acquireSharedOptionBEngine,
  releaseSharedOptionBEngine,
  type OptionBThreeRigEngine,
} from "./optionBThreeRig";
import {
  LAB_LOGICAL_HEIGHT,
  LAB_LOGICAL_WIDTH,
  type LabPanelDiagnostics,
  type LabPlaybackState,
  type LabStageHandle,
  type LabStageMountOptions,
} from "./types";

const FIXED_NET_DT_SEC = 1 / 60;
const BLINK_PERIOD_MS = 500;

// Shared singleton Matchday textures (loaded once across all mounted lab panels)
let sharedMatchdayTexturesPromise: Promise<StadiumThemeTextures> | null = null;

function getSharedMatchdayTextures(): Promise<StadiumThemeTextures> {
  if (!sharedMatchdayTexturesPromise) {
    sharedMatchdayTexturesPromise = loadRealStageArtSources().then((sources) =>
      buildStadiumThemeTextures("matchday", sources)
    );
  }
  return sharedMatchdayTexturesPromise;
}

function textureToDrawable(tex: Texture | null | undefined): CanvasImageSource | null {
  if (!tex) return null;
  const res = tex.source?.resource as unknown;
  if (
    typeof HTMLCanvasElement !== "undefined" &&
    res instanceof HTMLCanvasElement
  ) {
    return res;
  }
  if (
    typeof HTMLImageElement !== "undefined" &&
    res instanceof HTMLImageElement
  ) {
    return res;
  }
  if (
    typeof ImageBitmap !== "undefined" &&
    res instanceof ImageBitmap
  ) {
    return res;
  }
  return null;
}

function resolveKeeperTexture(
  textures: StadiumThemeTextures,
  bucket: KeeperSizeBucket,
  pose: KeeperPose,
  diveKind: "low" | "high",
  poseClockMs: number,
  diveLeft: boolean,
  reducedMotion: boolean
): Texture {
  const k = textures.keeper?.byBucket[bucket];
  if (!k) {
    return Texture.EMPTY;
  }
  switch (pose) {
    case "ready": {
      if (reducedMotion) {
        return Math.floor(poseClockMs / 333) % 2 === 0 ? k.ready[0]! : k.ready[2]!;
      }
      const idx = Math.floor(poseClockMs / 167) % k.ready.length;
      return k.ready[idx]!;
    }
    case "set":
      return k.set;
    case "rush": {
      const idx = Math.floor(poseClockMs / 83) % k.rush.length;
      return k.rush[idx]!;
    }
    case "dive_low": {
      const frames = diveLeft ? k.diveLowLeft : k.diveLowRight;
      if (poseClockMs < 83) return frames[0]!;
      return Math.floor((poseClockMs - 83) / 167) % 2 === 0 ? frames[1]! : frames[2]!;
    }
    case "dive_high": {
      const frames = diveLeft ? k.diveHighLeft : k.diveHighRight;
      if (poseClockMs < 83) return frames[0]!;
      return Math.floor((poseClockMs - 83) / 167) % 2 === 0 ? frames[1]! : frames[2]!;
    }
    case "dive_fall":
      if (diveKind === "high") {
        return diveLeft ? k.diveFallHighLeft : k.diveFallHighRight;
      }
      return diveLeft ? k.diveFallLowLeft : k.diveFallLowRight;
    case "dive_land":
      if (diveKind === "high") {
        return diveLeft ? k.diveLandHighLeft : k.diveLandHighRight;
      }
      return diveLeft ? k.diveLandLowLeft : k.diveLandLowRight;
    case "save":
      return diveLeft ? k.saveLeft : k.saveRight;
    case "parry":
      return k.parry;
    case "beaten": {
      const frames = diveLeft ? k.beatenLeft : k.beatenRight;
      return poseClockMs >= 300 ? frames[1]! : frames[0]!;
    }
    case "recover":
      return k.recover;
  }
}

interface OffscreenSurface {
  readonly buf: PixelBuffer;
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly imageData: ImageData;
}

function createOffscreenSurface(width: number, height: number): OffscreenSurface {
  const buf = new PixelBuffer(width, height);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  const imageData = ctx.createImageData(width, height);
  return { buf, canvas, ctx, imageData };
}

function flushOffscreenSurface(surface: OffscreenSurface): void {
  surface.imageData.data.set(surface.buf.data);
  surface.ctx.putImageData(surface.imageData, 0, 0);
}

/**
 * Deterministically re-simulates the 3D damped-spring net lattice from `impactAtMs`
 * up to `timeMs` at 60 Hz so scrubbing forward or backward always produces exact net physics.
 */
function simulateNetLatticeDeterministically(
  lattice: BackViewNetLatticeState,
  sample: LabChoreographySample
): void {
  resetBackViewNetLattice(lattice);
  if (!sample.netImpact.triggered) {
    return;
  }
  applyBackViewNetImpact(
    lattice,
    sample.netImpact.preset,
    sample.netImpact.position,
    sample.camera,
    sample.camera.reducedMotion
  );
  const ticks = Math.min(
    180,
    Math.floor(sample.netImpact.elapsedSinceImpactMs / (1000 / 60))
  );
  for (let i = 0; i < ticks; i += 1) {
    stepBackViewNetLattice(lattice, FIXED_NET_DT_SEC);
  }
}

function drawBallTrail(
  ctx: CanvasRenderingContext2D,
  points3D: readonly PitchPoint[],
  cam: BackViewCamera,
  action: "curler" | "bicycle",
  behindGoalOnly: boolean
): void {
  if (points3D.length === 0) return;
  const colors =
    action === "bicycle"
      ? ["#FAFAE0", "#FBD65D", "#FF7A2F", "#B42C1D"]
      : ["#FAFAE0", "#D3F4FF", "#38CFE8", "#1E7FA3"];

  for (let i = points3D.length - 1; i >= 0; i -= 1) {
    const pt = points3D[i]!;
    const isBehind = pt.zM < 0;
    if (isBehind !== behindGoalOnly) continue;
    const proj = projectPitch(pt, cam);
    if (!proj.visible) continue;
    const u = i / Math.max(1, points3D.length);
    const size = Math.max(2, Math.round((1 - u) * (action === "bicycle" ? 7 : 5)));
    const colorIdx = Math.min(colors.length - 1, Math.floor(u * colors.length));
    ctx.fillStyle = colors[colorIdx]!;
    ctx.fillRect(
      Math.round(proj.screenX - size * 0.5),
      Math.round(proj.screenY - size * 0.5),
      size,
      size
    );
  }
}

function drawContactSpark(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  screenY: number,
  action: "curler" | "bicycle"
): void {
  const accent = action === "bicycle" ? "#FF7A2F" : "#38CFE8";
  const cx = Math.round(screenX);
  const cy = Math.round(screenY);
  // Crisp 7x7 4-ray + diagonal pixel star
  ctx.fillStyle = accent;
  ctx.fillRect(cx - 5, cy, 11, 1);
  ctx.fillRect(cx, cy - 5, 1, 11);
  ctx.fillRect(cx - 3, cy - 3, 2, 2);
  ctx.fillRect(cx + 2, cy - 3, 2, 2);
  ctx.fillRect(cx - 3, cy + 2, 2, 2);
  ctx.fillRect(cx + 2, cy + 2, 2, 2);
  ctx.fillStyle = "#FAFAE0";
  ctx.fillRect(cx - 2, cy, 5, 1);
  ctx.fillRect(cx, cy - 2, 1, 5);
  ctx.fillRect(cx - 1, cy - 1, 3, 3);
}

/**
 * Mounts an isolated 640x360 Football Krillion Matchday Back-View stage panel
 * comparing Option A (2D Multi-Pose Sprite Sheet + 2D Smear) vs Option B (3D Cel-Shaded Rig)
 * or A/B 500ms Blink Overlay using a single shared Three.js WebGL context.
 */
export async function mountLabStage(
  options: LabStageMountOptions
): Promise<LabStageHandle> {
  const { host, option, onDiagnostics } = options;

  let destroyed = false;
  let currentState: LabPlaybackState = { ...options.initialState };
  let engine: OptionBThreeRigEngine | null = null;
  let textures: StadiumThemeTextures | null = null;
  let activeOptionASheet: OptionASpriteSheetSet | null = null;
  let activeOptionASheetKey = "";
  let blinkIntervalId: ReturnType<typeof setInterval> | null = null;
  let lastBlinkSide: "option_a" | "option_b" = "option_a";
  let lastDiagSignature = "";

  // Main crisp 640x360 logical canvas
  const canvas = document.createElement("canvas");
  canvas.width = LAB_LOGICAL_WIDTH;
  canvas.height = LAB_LOGICAL_HEIGHT;
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  canvas.style.display = "block";
  canvas.style.imageRendering = "pixelated";
  canvas.setAttribute("data-testid", `lab-stage-${option}`);

  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
  }

  // Dirty-cached offscreen buffers for exact PB04 3D pitch & 3D goal/net
  const pitchSurface = createOffscreenSurface(
    LAB_LOGICAL_WIDTH,
    BACKVIEW_PITCH_HEIGHT
  );
  const goalBackSurface = createOffscreenSurface(
    LAB_LOGICAL_WIDTH,
    BACKVIEW_GOAL_CANVAS_HEIGHT
  );
  const goalFrontSurface = createOffscreenSurface(
    LAB_LOGICAL_WIDTH,
    BACKVIEW_GOAL_CANVAS_HEIGHT
  );
  const netLattice = createBackViewNetLatticeState();
  let lastPitchKey = "";
  let lastGoalKey = "";
  let lastBallSize: BallSizePx = 16;

  // Acquire singleton Three.js engine & Matchday stage textures
  engine = acquireSharedOptionBEngine();
  try {
    textures = await getSharedMatchdayTextures();
  } catch {
    textures = null;
  }

  if (destroyed) {
    releaseSharedOptionBEngine();
    engine = null;
    return {
      updateState: () => {},
      destroy: () => {},
    };
  }

  host.appendChild(canvas);

  const ensureOptionASheet = async (
    action: LabPlaybackState["action"],
    skin: LabPlaybackState["skin"]
  ): Promise<void> => {
    if (!engine) return;
    const key = `${action}:${skin}`;
    if (activeOptionASheetKey === key && activeOptionASheet) {
      return;
    }
    const sheet = await getOrBuildOptionASpriteSheet(action, skin, engine);
    if (destroyed) return;
    if (currentState.action === action && currentState.skin === skin) {
      activeOptionASheet = sheet;
      activeOptionASheetKey = key;
      renderFrame();
    }
  };

  const emitDiagnostics = (diag: LabPanelDiagnostics): void => {
    if (!onDiagnostics) return;
    const sig = `${diag.option}|${diag.activeFrameLabel}|${Math.round(
      diag.effectivePoseTimeMs
    )}|${diag.usingExternalSpriteSheet}|${diag.strikerPixelHeight}|${
      diag.feetRowPx
    }|${diag.activeBlinkSide ?? ""}`;
    if (sig === lastDiagSignature) return;
    lastDiagSignature = sig;
    onDiagnostics(diag);
  };

  const renderFrame = (): void => {
    if (destroyed || !ctx || !textures || !engine) {
      return;
    }

    const sample = evaluateLabSample(currentState);
    const cam = sample.camera;

    // 1. Sky top fill + Matchday Back-View backdrop (integer parallax 0/1/2 px)
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = textures.skyTopHex;
    ctx.fillRect(0, 0, LAB_LOGICAL_WIDTH, LAB_LOGICAL_HEIGHT);

    const backdropImg = textureToDrawable(textures.backdrop);
    if (backdropImg) {
      ctx.drawImage(backdropImg, 0, cam.backdropOffsetY);
    }

    // 2. Exact 3D projected Matchday pitch stripes & chalk lines (dirty-cached)
    const pitchKey = `${cam.camX.toFixed(3)}|${cam.camZ.toFixed(3)}|${cam.backdropOffsetY}`;
    if (pitchKey !== lastPitchKey) {
      renderBackViewPitchBuffer(pitchSurface.buf, "matchday", cam);
      flushOffscreenSurface(pitchSurface);
      lastPitchKey = pitchKey;
    }
    ctx.drawImage(pitchSurface.canvas, 0, HORIZON_Y);

    // 3. Deterministic 60 Hz damped-spring net lattice + 3D goal buffers
    const netTickBucket = sample.netImpact.triggered
      ? Math.floor(sample.netImpact.elapsedSinceImpactMs / (1000 / 60))
      : -1;
    const goalKey = `${cam.camX.toFixed(3)}|${cam.camZ.toFixed(3)}|${sample.action}|${netTickBucket}|${cam.reducedMotion}`;
    if (goalKey !== lastGoalKey) {
      simulateNetLatticeDeterministically(netLattice, sample);
      renderBackViewGoalBuffers(
        goalBackSurface.buf,
        goalFrontSurface.buf,
        netLattice,
        "matchday",
        cam,
        0,
        0
      );
      flushOffscreenSurface(goalBackSurface);
      flushOffscreenSurface(goalFrontSurface);
      lastGoalKey = goalKey;
    }

    // 4. Contact shadows (keeper, ball, striker)
    const keeperGround = projectPitch(
      { xM: sample.keeper.position.xM, yM: 0, zM: sample.keeper.position.zM },
      cam
    );
    const keeperProj = projectPitch(sample.keeper.position, cam);
    const keeperBucket: KeeperSizeBucket = keeperProj.visible
      ? selectKeeperSizeBucket(keeperProj.scale)
      : 30;
    const keeperShadowSet = textures.keeperShadows.byBucket[keeperBucket];
    const keeperSet = textures.keeper?.byBucket[keeperBucket];

    if (keeperProj.visible && keeperGround.visible) {
      const kShadowTex =
        sample.keeper.position.yM < 0.15
          ? keeperShadowSet.shadow
          : sample.keeper.position.yM < 0.5
            ? keeperShadowSet.shadowMid
            : keeperShadowSet.shadowSmall;
      const kShadowImg = textureToDrawable(kShadowTex);
      if (kShadowImg) {
        const sw = kShadowTex.width;
        const sh = kShadowTex.height;
        ctx.drawImage(
          kShadowImg,
          Math.round(keeperGround.screenX - sw * 0.5),
          Math.round(keeperGround.screenY - sh * 0.5)
        );
      }
    }

    const ballProj = projectPitch(sample.ball.position, cam);
    const ballGround = projectPitch(
      { xM: sample.ball.position.xM, yM: 0, zM: sample.ball.position.zM },
      cam
    );
    const ballSizePx: BallSizePx = ballProj.visible
      ? selectBallSizePx(ballProj.scale, lastBallSize)
      : lastBallSize;
    lastBallSize = ballSizePx;
    const ballLod = textures.ball.bySize[ballSizePx];

    if (
      sample.ball.visible &&
      ballGround.visible &&
      ballGround.screenY >= HORIZON_Y &&
      ballGround.screenY < LAB_LOGICAL_HEIGHT
    ) {
      const elev = Math.max(0, sample.ball.position.yM);
      const shadowSize: BallSizePx = elev > 3.5 ? 5 : elev > 1.8 ? 7 : ballSizePx;
      const bShadowTex = textures.ball.bySize[shadowSize].shadow;
      const bShadowImg = textureToDrawable(bShadowTex);
      if (bShadowImg) {
        ctx.drawImage(
          bShadowImg,
          Math.round(ballGround.screenX - bShadowTex.width * 0.5),
          Math.round(ballGround.screenY - bShadowTex.height * 0.5)
        );
      }
    }

    const strikerGround = projectPitch(
      { xM: sample.groundPos.xM, yM: 0, zM: sample.groundPos.zM },
      cam
    );
    if (strikerGround.visible) {
      const airM = Math.max(0, sample.pose.pelvisDy);
      const shadowIdx = airM > 0.25 ? 2 : airM > 0.08 ? 1 : 0;
      const sShadowTex =
        sample.skin === "bear_9"
          ? textures.strikerShadowsBear[shadowIdx]!
          : textures.strikerShadowsHuman[shadowIdx]!;
      const sShadowImg = textureToDrawable(sShadowTex);
      if (sShadowImg) {
        ctx.drawImage(
          sShadowImg,
          Math.round(strikerGround.screenX - sShadowTex.width * 0.5),
          Math.round(strikerGround.screenY - sShadowTex.height * 0.5)
        );
      }
    }

    // 5. Goal back net layer
    ctx.drawImage(goalBackSurface.canvas, 0, BACKVIEW_GOAL_CANVAS_Y);

    // 6. Ball behind goal (when zM < 0) + behind-goal trail
    const ballBehindGoal = sample.ball.position.zM < 0;
    drawBallTrail(ctx, sample.ball.trailPoints3D, cam, sample.action, true);
    const drawBallNow = () => {
      if (!sample.ball.visible || !ballProj.visible) return;
      const ballTex =
        sample.ball.squashKind === "h"
          ? ballLod.squashH
          : sample.ball.squashKind === "v"
            ? ballLod.squashV
            : ballLod.roll[sample.ball.spinStep % ballLod.roll.length]!;
      const ballImg = textureToDrawable(ballTex);
      if (ballImg) {
        ctx.drawImage(
          ballImg,
          Math.round(ballProj.screenX - ballTex.width * 0.5),
          Math.round(ballProj.screenY - ballTex.height * 0.5)
        );
      }
    };
    if (ballBehindGoal) {
      drawBallNow();
    }

    // 7. Goal front posts & crossbar
    ctx.drawImage(goalFrontSurface.canvas, 0, BACKVIEW_GOAL_CANVAS_Y);

    // 8. Front-facing Goalkeeper (exact discrete LOD bucket, scale 1:1)
    if (keeperProj.visible && keeperSet) {
      const keeperTex = resolveKeeperTexture(
        textures,
        keeperBucket,
        sample.keeper.pose,
        sample.keeper.diveKind,
        sample.keeper.poseClockMs,
        sample.keeper.diveLeft,
        cam.reducedMotion
      );
      const keeperImg = textureToDrawable(keeperTex);
      if (keeperImg) {
        const dx = Math.round(keeperProj.screenX - keeperSet.spec.cellW * 0.5);
        const dy = Math.round(keeperProj.screenY - keeperSet.spec.feetY);
        ctx.drawImage(keeperImg, dx, dy);
      }
    }

    // 9. Ball in front of goal (zM >= 0) + front trail + contact spark
    drawBallTrail(ctx, sample.ball.trailPoints3D, cam, sample.action, false);
    if (!ballBehindGoal) {
      drawBallNow();
    }
    if (sample.contactSparkActive && ballProj.visible && !cam.reducedMotion) {
      drawContactSpark(ctx, ballProj.screenX, ballProj.screenY, sample.action);
    }

    // 10. Bicycle 2-tone dark backdrop contrast pulse during impact flash (900..933ms)
    if (sample.pose.impactFlashActive && !cam.reducedMotion) {
      ctx.fillStyle = `${MATCHDAY_RAMPS.night_sky[0]}B8`;
      ctx.fillRect(0, 0, LAB_LOGICAL_WIDTH, LAB_LOGICAL_HEIGHT);
    }

    // 11. Striker Layer — ONLY layer that differs between Option A and Option B!
    const effectiveSide: "option_a" | "option_b" =
      option === "ab_blink"
        ? Math.floor(performance.now() / BLINK_PERIOD_MS) % 2 === 0
          ? "option_a"
          : "option_b"
        : option;
    lastBlinkSide = effectiveSide;

    if (effectiveSide === "option_a") {
      const sheetKey = `${sample.action}:${sample.skin}`;
      if (activeOptionASheet && activeOptionASheetKey === sheetKey) {
        const res = drawOptionAFrameToContext(ctx, activeOptionASheet, sample);
        emitDiagnostics({
          option,
          activeFrameLabel:
            option === "ab_blink" ? `[A] ${res.frameLabel}` : res.frameLabel,
          effectivePoseTimeMs: sample.effectivePoseTimeMs,
          usingExternalSpriteSheet: res.usingExternalSpriteSheet,
          strikerPixelHeight: res.strikerPixelHeight,
          feetRowPx: res.feetRowPx,
          ...(option === "ab_blink" ? { activeBlinkSide: "option_a" } : {}),
        });
      } else {
        // While async sheet check resolves on first frame, kick off load
        void ensureOptionASheet(sample.action, sample.skin);
      }
    } else {
      const metrics = engine.renderSample(sample, {
        includeSmear: true,
        includeImpactFlash: true,
      });
      ctx.drawImage(engine.domElement, 0, 0);

      const cadenceTag =
        currentState.cadence === "stepped_12" ? "12fps" : "60fps";
      const baseLabel = `3D Rig (${cadenceTag}) · ${sample.pose.phaseLabel}`;
      emitDiagnostics({
        option,
        activeFrameLabel: option === "ab_blink" ? `[B] ${baseLabel}` : baseLabel,
        effectivePoseTimeMs: sample.effectivePoseTimeMs,
        usingExternalSpriteSheet: false,
        strikerPixelHeight: metrics.strikerPixelHeight,
        feetRowPx: metrics.feetRowPx,
        ...(option === "ab_blink" ? { activeBlinkSide: "option_b" } : {}),
      });
    }
  };

  // Pre-warm Option A sheet if this panel renders Option A or AB Blink
  if (option === "option_a" || option === "ab_blink") {
    await ensureOptionASheet(currentState.action, currentState.skin);
  }

  if (!destroyed) {
    renderFrame();
  }

  // Keep ab_blink alternating every 500ms wall clock even while playback is paused
  if (option === "ab_blink" && !destroyed) {
    blinkIntervalId = setInterval(() => {
      if (destroyed) return;
      const side: "option_a" | "option_b" =
        Math.floor(performance.now() / BLINK_PERIOD_MS) % 2 === 0
          ? "option_a"
          : "option_b";
      if (side !== lastBlinkSide) {
        renderFrame();
      }
    }, 60);
  }

  return {
    updateState(nextState: LabPlaybackState) {
      if (destroyed) return;
      const needsSheet =
        (option === "option_a" || option === "ab_blink") &&
        (nextState.action !== currentState.action ||
          nextState.skin !== currentState.skin);
      currentState = { ...nextState };
      if (needsSheet) {
        void ensureOptionASheet(currentState.action, currentState.skin);
      }
      renderFrame();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      if (blinkIntervalId !== null) {
        clearInterval(blinkIntervalId);
        blinkIntervalId = null;
      }
      if (canvas.parentElement === host) {
        host.removeChild(canvas);
      }
      if (engine) {
        releaseSharedOptionBEngine();
        engine = null;
      }
    },
  };
}

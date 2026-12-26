import {
  Application,
  Container,
  Graphics,
  RenderTexture,
  Sprite,
  Texture,
  TextureSource,
  type Ticker,
} from "pixi.js";
import {
  GOAL_ANIMATIONS,
  type GoalAnimationId,
  type GoalOutcome,
  type ThemeId,
} from "@/contracts/game";
import {
  DEFAULT_STAGE_VIEWPORT_CONFIG,
  type StageCommand,
  type StageCueId,
  type StageRendererBackend,
  type StageState,
} from "@/contracts/stage";
import type { CelebrationPlan, SignatureCelebrationRegistry } from "@/contracts/celebrations";
import { KNEE_SLIDE_PX_PER_M } from "./kneeSlide";
import {
  CELEBRATION_EPILOGUE_MAX_MS,
  celebrationEndMs,
  createCelebrationSampleScratch,
  resolveCelebration,
  sampleCelebration,
  validateSignatureRegistry,
  type CelebrationSample,
} from "./celebrationPlan";
import { SIGNATURE_REGISTRY } from "./signatureRegistry";
import { createSkinFx, type ScreenPixelParticle, type SkinFxTable } from "./skinFx";
import { isBearRig, resolveSkinAppearance } from "./skinAppearance";
import {
  MAX_GIMMICK_ACTORS,
  MAX_GIMMICK_PROPS,
  type GimmickSample,
  type ShockIconId,
} from "./gimmicks/gimmickTypes";
import {
  createGimmickSampleScratch,
  resolveGimmickTimings,
  sampleGimmicks,
  type ResolvedGimmickTimings,
} from "./gimmicks/sampleGimmicks";
import {
  buildGimmickTextureAtlas,
  buildNpcSpriteBuffer,
  destroyGimmickTextureAtlas,
  isNpcFixedSizePose,
  type GimmickTextureAtlas,
} from "./gimmicks/npcSpriteFactory";
import { ProductionNpcFaces, placeNpcFace } from "./productionNpcFaces";
import { hybridOwnsGimmickActor } from "./hybrid/gimmickActors";
import { HYBRID_BALL_SCALE_GAIN, hybridSpriteRect, resolveHybridKeeperLod } from "./hybrid/perspectiveLod";
import {
  ballExclusionRect,
  hybridFlourishAllowed,
  hybridTrailStamp,
  hybridTrailHex,
  curlTrailHex,
  rectsOverlap,
  type ScreenRect,
} from "./hybridBallLook";
import { HybridDirector, type HybridDirectorSettings } from "./hybridPixi/hybridDirector";
import { dressScenes, HybridRenderer, isSceneClip, loadSceneLibrary, type SceneLibrary, type HybridRenderStats } from "./hybridPixi/hybridRenderer";
import { productionNpcRect, resolveProductionNpcLod, shouldCullProductionNpc } from "./productionNpcLod";
import type { KeeperPose, TrailStyle } from "./animationTimeline";
import {
  DEFAULT_BACKVIEW_CAM_Z,
  createBackViewCamera,
} from "./backViewCamera";
import {
  getBackViewTimeline,
  sampleBallFlight,
  type BackViewAnimationSample,
  type BackViewStrikerPose,
  type StrikerRigKind,
} from "./backViewTimeline";
import type { StageCoverFitResult, StageFitResult } from "./fitStage";
import {
  applyBackViewNetImpact,
  createBackViewNetLatticeState,
  resetBackViewNetLattice,
  resolvePresentTargetConfig,
  stepBackViewNetLattice,
  type BackViewNetLatticeState,
  type PresentTargetConfig,
} from "./netLattice";
import {
  GOAL_HALF_WIDTH_M,
  GOAL_HEIGHT_M,
  HORIZON_Y,
  KEEPER_SIZE_BUCKETS,
  projectPitch,
  selectBallSizePx,
  selectKeeperSizeBucket,
  type BackViewCamera,
  type BallSizePx,
  type KeeperSizeBucket,
  type PitchPoint,
} from "./pitchProjection";
import {
  PADDED_STRIKER_CANVAS,
} from "./articulatedPixelRig";
import {
  BACKVIEW_GOAL_CANVAS_Y,
  BACKVIEW_PITCH_HEIGHT,
  STAGE_EDGE_PAD,
  STAGE_LOGICAL_HEIGHT,
  STAGE_LOGICAL_WIDTH,
  buildHybridFarBallTextures,
  buildStadiumThemeTextures,
  buildStrikerRigTextures,
  createDynamicPixelSurface,
  destroyHybridFarBallTextures,
  destroyStadiumThemeTextures,
  destroyStrikerRigTextures,
  loadRealStageArtSources,
  renderBackViewGoal3D,
  renderBackViewPitch3D,
  type HybridFarBallTextures,
  type LoadedStageArtSources,
  type StadiumThemeTextures,
  type StrikerRigTextures,
} from "./pixelArtFactory";
import {
  OptionAStrikerTextureCache,
  buildOptionAKeeperAtlasTextures,
  buildOptionAWrapTailTextures,
  loadImageToPixelBufferRaw,
  loadOptionAAtlasSources,
  selectOptionAFrame,
  selectOptionAKeeperFrame,
  selectOptionAKeeperIdleFrame,
  solveOptionAAirborneContactLifts,
  type LoadedOptionAAtlasSources,
  type OptionAKeeperAtlasTextures,
  type OptionAWrapTailTextureSet,
} from "./optionAAtlas";
import {
  dressAtlas,
  loadSkinArt,
  skinArtOf,
  type SkinArt,
} from "./mascotHeads";
import { hasSignaturePoses } from "./signatureSheet";
import { dressKeeper, pickKeeperKit, type KeeperKit } from "./keeperKit";
import {
  CHRISTMAS_RAMPS,
  MATCHDAY_RAMPS,
  getStageBackgroundHex,
  getStageOutcomeHex,
  hexToNumber,
} from "./stagePalette";
import {
  completeStageAnimation,
  createInitialStageControllerState,
  createSeededRng,
  markStageError,
  markStageReady,
  reduceStageControllerState,
  toPublicStageState,
  type InitialStageControllerOptions,
  type StageControllerState,
} from "./stageState";

interface SnowParticle {
  readonly sprite: Sprite;
  readonly layer: "far" | "mid" | "near";
  x: number;
  y: number;
  readonly speedY: number;
  readonly windFactor: number;
}

interface FireworkRing {
  readonly x: number;
  readonly y: number;
  readonly colorPrimary: number;
  readonly colorSecondary: number;
  elapsedMs: number;
  readonly durationMs: number;
}

interface SpriteFxInstance {
  readonly sprite: Sprite;
  readonly frames: readonly Texture[];
  elapsedMs: number;
  readonly frameDurationMs: number;
}

interface KickSwooshFx {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  readonly bowDir: number;
  readonly tierColor: number;
  ticksRemaining: number;
  readonly reducedMotion: boolean;
}

interface ContactSparkFx {
  readonly x: number;
  readonly y: number;
  readonly tierColor: number;
  ticksRemaining: number;
  readonly reducedMotion: boolean;
}

interface ActiveStageAnimation {
  readonly animationId: GoalAnimationId;
  readonly outcome: GoalOutcome;
  elapsedMs: number;
  contactTriggered: boolean;
  touchesEmitted: number;
  parryTriggered: boolean;
  impactEmitted: boolean;
  netImpactApplied: boolean;
  fireworksTriggeredCount: number;
  /** Bit per celebration firework slot that already burst. */
  celebrationFireworksFired: number;
  squashTicksRemaining: number;
  squashKind: "none" | "h" | "v";
  woodworkRattleRemainingMs: number;
  woodworkRattleAxis: "x" | "y";
  ledPulseElapsedMs: number;
  auroraFlashRemainingMs: number;
  crowdReactRemainingMs: number;
  crowdReactDir: -1 | 0 | 1;
  trailTickCounter: number;
  trailPoints3D: PitchPoint[];
  keeperBucket: KeeperSizeBucket | null;
  lastKeeperSwapMs: number;
  lastKeeperSwapDir: number;
  ballSizePx: BallSizePx;
  lastStrikerPoseForSwoosh: BackViewStrikerPose | null;
  lastKickBootScreen: { readonly x: number; readonly y: number } | null;
  lastAcrobaticIdx: number;
  swooshes: KickSwooshFx[];
  contactSpark: ContactSparkFx | null;
  readonly gimmickPlan: ResolvedGimmickTimings | null;
  readonly celebrationPlan: CelebrationPlan | null;
  readonly cosmeticSeed: number;
  readonly forceCatCameo: boolean;
  readonly disableGimmicks: boolean;
  readonly emittedCueKeys: Set<string>;
  edgeFlashTicksRemaining: number;
  /** Set until drawn once: at 30 fps the tick after the flash runs before the picture is made. */
  edgeFlashPending: boolean;
  confettiSpawnAccumMs: number;
  slideBaseX: number | null;
  slideSprayTickCounter: number;
  npcBuckets: Array<KeeperSizeBucket | null>;
}

interface CelebrationEpilogueState {
  readonly animationId: GoalAnimationId;
  readonly outcome: GoalOutcome;
  readonly plan: CelebrationPlan;
  elapsedMs: number;
  readonly endMs: number;
  readonly frozenSample: BackViewAnimationSample;
  readonly emittedCueKeys: Set<string>;
  celebrationFireworksFired: number;
  confettiSpawnAccumMs: number;
  readonly slideBaseX: number | null;
}

export interface StageAnimationEvent {
  /** `touch` = dribble touch; `cue` = PB05b NPC gimmick / celebration SFX cue from sim clock. */
  readonly type: "touch" | "contact" | "impact" | "complete" | "cue";
  readonly animationId: GoalAnimationId;
  readonly contactAtMs?: number;
  readonly touchAtMs?: number;
  readonly cueId?: StageCueId;
}

export interface StageContactEvent {
  readonly animationId: GoalAnimationId;
  readonly contactAtMs: number;
}

export type StagePlayback =
  | { readonly status: "booting" | "idle" | "unavailable" }
  | {
      readonly status: "playing";
      readonly animationId: GoalAnimationId;
      readonly elapsedMs: number;
    };

export interface StadiumStageControllerOptions
  extends InitialStageControllerOptions {
  readonly onStateChange?: (state: StageState) => void;
  readonly onAnimationEvent?: (event: StageAnimationEvent) => void;
  readonly onContact?: (event: StageContactEvent) => void;
  readonly pauseOnHidden?: boolean;
  /** Emit periodic FPS updates through onStateChange (default false; enable only for debug HUD). */
  readonly reportFps?: boolean;
  /** Draw the hybrid debug overlay (PAR guides + actor boxes). */
  readonly hybridDebugOverlay?: boolean;
  /** Signature celebrations by skin family (default: the shipped registry). */
  readonly signatureRegistry?: SignatureCelebrationRegistry;
  readonly skinFx?: SkinFxTable;
}

/** Lab / debug readout of the hybrid director (PB05c S5). */
export interface HybridStageDebugInfo {
  readonly active: boolean;
  readonly animationId: GoalAnimationId | null;
  readonly squadAuthored: boolean;
  readonly cameraLabel: string | null;
  readonly stats: HybridRenderStats | null;
}

/** Master toggle for Option A 2D Multi-Pose Keyframe Sprite Sheets (spec §8.5). */
export const USE_OPTION_A_STAGE_ATLAS = true;

const FIXED_TICK_MS = 1000 / 60;
const FIXED_TICK_SEC = 1 / 60;
/** Rows from the top of the visible window to just under the score bar, on every screen size. */
const SLEIGH_BELOW_WINDOW_TOP = 40;
const AURORA_FLASH_BELOW_WINDOW_TOP = 30;
/** Where a body sliding on its front throws up turf, px from its ground point. */
const BODY_SLIDE_CONTACTS_PX = [-14, 16] as const;
const HELD_STEP_TICKS = 5; // 12 fps held animation steps
const FPS_SAMPLE_MS = 500;
/** Where sampleGimmicks ends the cat's trot. */
const STADIUM_CAT_SEAT_X_M = 1.8;
export const CONTEXT_LOSS_RECOVERY_TIMEOUT_MS = 2500;

// Idle Back-View staging (spec §1.7): camZ = 25.2m, striker at (0, 0, 17.5m)
const IDLE_STRIKER_POS: PitchPoint = { xM: 0, yM: 0, zM: 17.5 };
const IDLE_BALL_POS: PitchPoint = { xM: 0.45, yM: 0.11, zM: 17.0 };
const IDLE_KEEPER_POS: PitchPoint = { xM: 0, yM: 0, zM: 0.8 };

export class StadiumStageController {
  private app: Application | null = null;
  private initPromise: Promise<void> | null = null;
  private isAppInitializing = false;
  private pendingAnimation: Extract<StageCommand, { type: "PLAY_ANIMATION" }> | null = null;
  private pendingTheme: ThemeId | null = null;
  /** Skin switch received mid-clip; applied on reset/finish so the rig never swaps mid-timeline. */
  private pendingSkin: Extract<StageCommand, { type: "SET_SKIN" }> | null = null;
  private isInitialized = false;
  private isDestroyed = false;
  private isTabHidden = false;
  private isContextLost = false;
  private contextCanvas: HTMLCanvasElement | null = null;
  private contextLossTimer: ReturnType<typeof setTimeout> | null = null;
  private idlePrewarmCancel: (() => void) | null = null;
  private presentDirty = true;

  private state: StageControllerState;
  private readonly onStateChange?: (state: StageState) => void;
  private readonly onAnimationEvent?: (event: StageAnimationEvent) => void;
  private readonly onContact?: (event: StageContactEvent) => void;
  private readonly pauseOnHidden: boolean;
  private reportFps: boolean;

  private artSources: LoadedStageArtSources = {
    matchdayBackdrop: null,
    christmasBackdrop: null,
    strikerBackview: null,
    bearBackview: null,
    keeperFrontview: null,
  };
  private themeTextures: StadiumThemeTextures | null = null;
  private gimmickAtlas: GimmickTextureAtlas | null = null;
  private strikerTextures: StrikerRigTextures | null = null;
  private optionAAtlas: LoadedOptionAAtlasSources | null = null;
  private optionAStrikerCache: OptionAStrikerTextureCache | null = null;
  private optionAKeeperAtlas: OptionAKeeperAtlasTextures | null = null;
  private keeperKit: KeeperKit = null;
  private optionAWrapTail: OptionAWrapTailTextureSet | null = null;

  // Hybrid integer / sharp-bilinear present pipeline (§4.2) + PB05a windowed overscan (§2.8)
  private presentConfig: PresentTargetConfig = {
    mode: "integer",
    scaleFactor: 1,
    backbufferWidth: STAGE_LOGICAL_WIDTH,
    backbufferHeight: STAGE_LOGICAL_HEIGHT,
    usesRenderTexture: false,
    window: {
      x: 0,
      y: 0,
      width: STAGE_LOGICAL_WIDTH,
      height: STAGE_LOGICAL_HEIGHT,
    },
  };
  private pendingFit: StageFitResult | StageCoverFitResult | null = null;
  private sharpRenderTexture: RenderTexture | null = null;
  private presentSprite: Sprite | null = null;
  private lastSnowWindowKey = "";

  // 1x 640x360 logical scene root
  private sceneRoot: Container | null = null;
  private worldContainer: Container | null = null;
  private skyTopFillGraphics: Graphics | null = null;
  private backdropSprite: Sprite | null = null;
  private pitchSprite: Sprite | null = null;
  private shadowsLayer: Container | null = null;
  private goalBackSprite: Sprite | null = null;
  private ballBehindGoalLayer: Container | null = null;
  private ballTrailBehindGraphics: Graphics | null = null;
  private goalFrontSprite: Sprite | null = null;
  private keeperLayer: Container | null = null;
  private npcBehindGoalLayer: Container | null = null;
  private npcOnPitchLayer: Container | null = null;
  private ballInFrontLayer: Container | null = null;
  private ballTrailFrontGraphics: Graphics | null = null;
  private strikerLayer: Container | null = null;
  private worldFxGraphics: Graphics | null = null;
  private worldFxSprites: Container | null = null;
  private screenOverlayLayer: Container | null = null;
  private snowLayer: Container | null = null;
  private screenFxGraphics: Graphics | null = null;
  private impactFrameOverlay: Graphics | null = null;
  private edgeFlashGraphics: Graphics | null = null;
  private letterboxGraphics: Graphics | null = null;
  private keeperCamContainer: Container | null = null;
  private keeperCamMask: Graphics | null = null;
  private keeperCamLastWipeStep = 0;
  private keeperCamBgSprite: Sprite | null = null;
  private keeperCamKeeperSprite: Sprite | null = null;
  private keeperCamIconSprite: Sprite | null = null;
  private npcBehindSprites: Sprite[] = [];
  private npcOnPitchSprites: Sprite[] = [];
  private npcShadowSprites: Sprite[] = [];
  private npcFaces: ProductionNpcFaces | null = null;
  private readonly npcFaceSprites = new Map<Sprite, Sprite>();
  private propSprites: Sprite[] = [];
  private iconSprites: Sprite[] = [];
  private readonly gimmickScratch: GimmickSample = createGimmickSampleScratch();
  private readonly celebrationScratch: CelebrationSample =
    createCelebrationSampleScratch();
  private epilogue: CelebrationEpilogueState | null = null;
  private readonly signatureRegistry: SignatureCelebrationRegistry;
  private readonly skinFx: SkinFxTable;

  // Scene actor & overlay sprites
  private strikerShadowSprite: Sprite | null = null;
  private keeperShadowSprite: Sprite | null = null;
  private ballShadowSprite: Sprite | null = null;
  private keeperSprite: Sprite | null = null;
  private strikerSprite: Sprite | null = null;
  private skinFxGraphics: Graphics | null = null;
  private strikerWrapTailSprite: Sprite | null = null;
  private ballSprite: Sprite | null = null;
  /** PB05c hybrid far-ball art (buckets 5 / 7), built on first hybrid use per theme. */
  private hybridFarBall: { readonly theme: ThemeId; readonly textures: HybridFarBallTextures } | null = null;
  private auroraFlashSprite: Sprite | null = null;
  private sleighSprite: Sprite | null = null;
  private ledPulseSprite: Sprite | null = null;

  // Runtime Back-View simulation state
  private cameraState: BackViewCamera;
  private netLattice: BackViewNetLatticeState;
  private activeAnimation: ActiveStageAnimation | null = null;
  private snowParticles: SnowParticle[] = [];
  private fxParticles: ScreenPixelParticle[] = [];
  private fireworkRings: FireworkRing[] = [];
  private spriteFxInstances: SpriteFxInstance[] = [];

  // Dirty-cache keys so pitch & goal re-render strictly when needed
  private lastPitchCamKey = "";
  private lastGoalRenderKey = "";

  // Fixed-timestep 60 Hz simulation clocks
  private simAccumMs = 0;
  private simTickCount = 0;
  private windElapsedSec = 0;
  private fpsAccumMs = 0;
  private lastReportedFps = 0;
  private rng = createSeededRng(20261210);
  private pendingSimVisualSample: {
    readonly anim: ActiveStageAnimation;
    readonly sample: BackViewAnimationSample;
  } | null = null;
  private pendingIdleFrame: number | null = null;

  /** The director of the clip (or its epilogue) on stage; null while the stage is idle. */
  private clipDirector: HybridDirector | null = null;
  private hybridDebugOverlay: boolean;
  private hybridPhoneCrop = false;
  private sceneLibrary:SceneLibrary = {};
  /** Atlas and scenes as loaded; `optionAAtlas` / `sceneLibrary` are these with the skin's own art on. */
  private plainAtlas: LoadedOptionAAtlasSources | null = null;
  private plainScenes: SceneLibrary = {};
  private skinArt: SkinArt | null = null;
  /** What `optionAAtlas` and `sceneLibrary` wear now. */
  private dressedArt: SkinArt | null = null;
  private skinArtLoading: SkinArt["head"] | null = null;
  private readonly missingHeads = new Set<SkinArt["head"]>();
  private scenesLoading = false;
  private sceneGoal: StadiumThemeTextures["goal"] | null = null;
  private get sceneActive() { return this.clipDirector?.sceneActive === true; }
  private hybridRenderer: HybridRenderer | null = null;
  private hybridDirector: HybridDirector | null = null;
  private hybridSettings: Partial<HybridDirectorSettings> = {};
  /** Lab: scales the fixed-step accumulator (0.35x review speed). Production: always 1. */
  private debugTimeScale = 1;

  private readonly handleVisibilityChangeBound: () => void;
  private readonly handleTickBound: (ticker: Ticker) => void;
  private readonly handleContextLostBound: (event: Event) => void;
  private readonly handleContextRestoredBound: () => void;

  constructor(options: StadiumStageControllerOptions = {}) {
    this.state = createInitialStageControllerState(options);
    this.cameraState = createBackViewCamera(
      this.state.reducedMotion,
      DEFAULT_BACKVIEW_CAM_Z
    );
    this.netLattice = createBackViewNetLatticeState();
    this.onStateChange = options.onStateChange;
    this.onAnimationEvent = options.onAnimationEvent;
    this.onContact = options.onContact;
    this.pauseOnHidden =
      options.pauseOnHidden ?? DEFAULT_STAGE_VIEWPORT_CONFIG.pauseOnHidden;
    this.reportFps = options.reportFps ?? false;
    this.hybridDebugOverlay = options.hybridDebugOverlay ?? false;
    this.signatureRegistry = options.signatureRegistry ?? SIGNATURE_REGISTRY;
    validateSignatureRegistry(this.signatureRegistry);
    this.skinFx = options.skinFx ?? createSkinFx();

    this.handleVisibilityChangeBound = () => this.onVisibilityChange();
    this.handleTickBound = (ticker: Ticker) => this.onTick(ticker);
    this.handleContextLostBound = (event: Event) => this.onWebGLContextLost(event);
    this.handleContextRestoredBound = () => this.onWebGLContextRestored();
  }

  setReportFps(enabled: boolean): void {
    if (this.reportFps === enabled) {
      return;
    }
    this.reportFps = enabled;
    this.fpsAccumMs = 0;
    if (enabled && this.isInitialized && !this.isDestroyed) {
      this.emitState();
    }
  }

  getState(): StageState {
    return toPublicStageState(this.state);
  }

  getPlayback(): StagePlayback {
    if (
      this.isDestroyed ||
      this.isContextLost ||
      this.state.errorMessage !== null
    ) {
      return { status: "unavailable" };
    }
    if (!this.isInitialized || this.pendingAnimation) {
      return { status: "booting" };
    }
    const animation = this.activeAnimation;
    return animation
      ? { status: "playing", animationId: animation.animationId, elapsedMs: animation.elapsedMs }
      : { status: "idle" };
  }

  getCanvas(): HTMLCanvasElement | null {
    if (!this.isInitialized || !this.app) {
      return null;
    }
    return this.app.canvas;
  }

  getPresentConfig(): PresentTargetConfig {
    return this.presentConfig;
  }

  /**
   * Configures the Hybrid Integer / Sharp-Bilinear Present Pipeline (spec §4.2):
   * - "integer": 640x360 back buffer, scene renders directly to stage.
   * - "sharp": 1x 640x360 scene renders into nearest-neighbor RenderTexture, then
   *   1 present Sprite scaled by integer k into 640*k x 360*k back buffer.
   */
  setFitMode(fit: StageFitResult | StageCoverFitResult): void {
    this.pendingFit = fit;
    if (
      !this.isInitialized ||
      this.isDestroyed ||
      this.isContextLost ||
      !this.app ||
      !this.sceneRoot
    ) {
      return;
    }

    const next = resolvePresentTargetConfig(fit);
    const unchanged =
      next.mode === this.presentConfig.mode &&
      next.scaleFactor === this.presentConfig.scaleFactor &&
      next.backbufferWidth === this.presentConfig.backbufferWidth &&
      next.backbufferHeight === this.presentConfig.backbufferHeight &&
      next.window.x === this.presentConfig.window.x &&
      next.window.y === this.presentConfig.window.y &&
      next.window.width === this.presentConfig.window.width &&
      next.window.height === this.presentConfig.window.height;

    if (unchanged) {
      return;
    }

    this.presentConfig = next;
    this.applyPresentPipeline();
    this.renderPresentPass();
    this.app.render();
  }

  async init(hostElement: HTMLElement): Promise<HTMLCanvasElement | null> {
    if (this.isDestroyed) {
      return null;
    }
    if (this.initPromise) {
      await this.initPromise;
      return this.getCanvas();
    }

    const runInit = async () => {
      try {
        // Strictly enforce nearest-neighbor sampling BEFORE creating renderer or loading PNGs
        TextureSource.defaultOptions.scaleMode = "nearest";

        const app = new Application();
        this.app = app;

        this.isAppInitializing = true;
        await app.init({
          autoStart: false,
          width: STAGE_LOGICAL_WIDTH,
          height: STAGE_LOGICAL_HEIGHT,
          resolution: 1,
          autoDensity: false,
          antialias: false,
          roundPixels: true,
          background: getStageBackgroundHex(this.state.theme),
          preference: "webgl",
        });

        this.isAppInitializing = false;
        if (this.isDestroyed) {
          return;
        }

        const [loadedOptionA, backdropArt] = await Promise.all([
          USE_OPTION_A_STAGE_ATLAS ? loadOptionAAtlasSources() : null,
          loadRealStageArtSources({ includeLegacyActors: !USE_OPTION_A_STAGE_ATLAS }),
        ]);

        if (this.isDestroyed) {
          return;
        }

        // The Option A atlas failed: the old actor sheets stand in for it.
        const loadedArt = USE_OPTION_A_STAGE_ATLAS && !loadedOptionA
          ? await loadRealStageArtSources({ includeLegacyActors: true })
          : backdropArt;

        if (this.isDestroyed) {
          return;
        }

        this.artSources = loadedArt;
        this.plainAtlas = loadedOptionA;
        this.optionAAtlas = loadedOptionA;
        if (loadedOptionA) {
          const head = skinArtOf(this.state.equippedRig);
          if (head) this.skinArt = await loadSkinArt(head, loadImageToPixelBufferRaw);
          if (this.isDestroyed) return;
          this.optionAStrikerCache = new OptionAStrikerTextureCache(loadedOptionA);
          this.changeKeeperKit();
          this.optionAWrapTail = buildOptionAWrapTailTextures();
        }
        app.canvas.className = "stage-canvas";
        app.canvas.setAttribute("data-testid", "stadium-stage-canvas");
        this.contextCanvas = app.canvas;
        app.canvas.addEventListener(
          "webglcontextlost",
          this.handleContextLostBound,
          false
        );
        app.canvas.addEventListener(
          "webglcontextrestored",
          this.handleContextRestoredBound,
          false
        );
        hostElement.appendChild(app.canvas);

        this.buildSceneGraph();
        this.rebuildThemeAssets(this.state.theme);
        this.rebuildStrikerAssets();
        this.resetActorsToRest();

        if (this.pendingFit) {
          this.presentConfig = resolvePresentTargetConfig(this.pendingFit);
        }
        this.applyPresentPipeline();
        this.renderPresentPass();

        if (this.pauseOnHidden && typeof document !== "undefined") {
          this.isTabHidden = document.hidden;
          document.addEventListener(
            "visibilitychange",
            this.handleVisibilityChangeBound
          );
        }

        app.ticker.maxFPS = DEFAULT_STAGE_VIEWPORT_CONFIG.targetFps;
        app.ticker.add(this.handleTickBound);

        this.isInitialized = true;
        this.state = markStageReady(this.state, this.detectRendererBackend(app));
        this.syncTickerRunning();
        if (loadedOptionA) this.loadScenes();

        if (!this.playPendingAnimation()) this.emitState();
      } catch (err) {
        this.teardown();
        if (this.isDestroyed) {
          return;
        }
        const message =
          err instanceof Error
            ? err.message
            : "Unable to initialize PixiJS v8 WebGL stadium viewport.";
        this.state = markStageError(this.state, message);
        this.emitState();
      } finally {
        this.isAppInitializing = false;
        if (this.isDestroyed) {
          this.teardown();
        }
      }
    };

    this.initPromise = runInit();
    await this.initPromise;
    return this.getCanvas();
  }

  /** The sheets of #13-#15 load behind the first picture, so the stadium shows up sooner. */
  private loadScenes(): void {
    this.scenesLoading = true;
    void loadSceneLibrary().then((scenes) => {
      this.scenesLoading = false;
      if (this.isDestroyed) return;
      this.plainScenes = { ...scenes, ...this.plainScenes };
      this.dressSceneLibrary();
      this.playPendingAnimation();
    });
  }

  /**
   * Puts the equipped skin's head on the striker sheets, with its own poses. Art that is not in memory
   * loads first and the ordinary head stands in; a clip asked for meanwhile waits for it.
   */
  private syncSkinArt(): void {
    if (!this.plainAtlas || !this.optionAStrikerCache) return;
    const head = skinArtOf(this.state.equippedRig);
    if (this.skinArt && this.skinArt.head !== head) this.skinArt = null;
    if (this.dressedArt !== this.skinArt) {
      this.dressedArt = this.skinArt;
      this.optionAAtlas = dressAtlas(this.plainAtlas, this.skinArt?.mascot ?? null, this.skinArt?.signature);
      this.dressSceneLibrary();
      this.optionAStrikerCache.setSources(this.optionAAtlas);
    }
    if (!head || this.skinArt || this.missingHeads.has(head)) {
      // Nothing to load: art still on its way belongs to a skin that is no longer equipped.
      this.skinArtLoading = null;
      return;
    }
    if (this.skinArtLoading === head) return;
    this.skinArtLoading = head;
    void loadSkinArt(head, loadImageToPixelBufferRaw).then((art) => {
      if (this.skinArtLoading !== head) return;
      this.skinArtLoading = null;
      if (this.isDestroyed || !this.isInitialized) return;
      if (!art) this.missingHeads.add(head);
      this.skinArt = art;
      if (art && !this.activeAnimation && !this.epilogue) {
        this.rebuildStrikerAssets();
        this.renderIfPaused();
      }
      this.playPendingAnimation();
    });
  }

  /** The ticker is stopped while paused, so a change has to be drawn right away. */
  private renderIfPaused(): void {
    if (!this.state.isPaused || !this.app || this.isContextLost) return;
    this.renderPresentPass();
    this.presentDirty = false;
    this.app.render();
  }

  private dressSceneLibrary(): void {
    this.sceneLibrary = dressScenes(this.plainScenes, this.skinArt?.mascot?.sheets, this.skinArt?.signature);
  }

  private playPendingAnimation(): boolean {
    const pending = this.pendingAnimation;
    this.pendingAnimation = null;
    if (pending) this.dispatch(pending);
    return pending !== null;
  }

  /** A clip cannot start before the stage is up, nor before its own scene sheets are in. */
  private isWaitingForArt(animationId: GoalAnimationId): boolean {
    if (!this.isInitialized || this.skinArtLoading) return true;
    return this.scenesLoading && isSceneClip(animationId) && !this.sceneLibrary[animationId];
  }

  dispatch(command: StageCommand): void {
    if (this.isDestroyed) {
      return;
    }
    if (command.type === "PLAY_ANIMATION") {
      if (this.isInitialized && (this.pendingTheme !== null || this.pendingSkin !== null)) {
        // The running clip gives way: its waiting skin goes on first, so this clip waits for that art.
        this.cutEpilogueIfActive();
        this.resetActorsToRest();
      }
      this.pendingAnimation = this.isWaitingForArt(command.animationId) ? command : null;
      if (this.pendingAnimation) return;
    } else if (command.type === "RESET_STAGE" || command.type === "SET_PHASE") {
      this.pendingAnimation = null;
    }
    // The director still owns the squad and scene textures after the complete event.
    // Keep the whole clip (including a paused celebration) on one kit and theme.
    const clipInProgress = this.activeAnimation || this.epilogue;
    if (command.type === "SET_THEME" && clipInProgress) {
      this.pendingTheme = command.theme;
      return;
    }
    if (command.type === "SET_SKIN" && clipInProgress) {
      this.pendingSkin = command;
      return;
    }

    const prev = this.state;
    this.state = reduceStageControllerState(prev, command);

    if (this.isInitialized) {
      if (command.type === "SET_THEME" && prev.theme !== this.state.theme) {
        this.applyThemeChange(this.state.theme);
      } else if (command.type === "SET_SKIN") {
        this.rebuildStrikerAssets();
      } else if (command.type === "SET_PAUSED") {
        this.syncTickerRunning();
      } else if (command.type === "SET_REDUCED_MOTION") {
        if (this.epilogue) {
          this.cutEpilogueIfActive();
          this.state = { ...completeStageAnimation(this.state), phase: "idle" };
        }
        this.clipDirector?.setReducedMotion(this.state.reducedMotion);
        this.cameraState = {
          ...this.cameraState,
          reducedMotion: this.state.reducedMotion,
          ...(this.state.reducedMotion
            ? { trauma: 0, shakeOffsetX: 0, shakeOffsetY: 0, zoom: 1 }
            : {}),
        };
        this.syncReducedMotionVisuals();
        if (this.activeAnimation && this.clipDirector) {
          // The restarted director dropped the textures on screen: put this moment back at once.
          this.applyClipVisuals(this.clipDirector.sample(this.activeAnimation.elapsedMs), this.activeAnimation);
        }
      } else if (command.type === "SET_PHASE") {
        if (
          command.phase === "preview" ||
          command.phase === "answering" ||
          command.phase === "summary" ||
          command.phase === "idle"
        ) {
          this.cutEpilogueIfActive();
        }
      } else if (command.type === "PLAY_ANIMATION") {
        this.cutEpilogueIfActive();
        this.startGoalAnimation(command.animationId, command.outcome, {
          cosmeticSeed: command.cosmeticSeed,
          forceCatCameo: command.forceCatCameo,
          disableGimmicks: command.disableGimmicks,
        });
      } else if (command.type === "RESET_STAGE") {
        this.cutEpilogueIfActive();
        this.resetActorsToRest();
      }

      this.renderIfPaused();
      // A clip that waited for the previous skin's art may start now.
      if (command.type === "SET_SKIN" && this.playPendingAnimation()) return;
    }

    this.emitState();
  }

  destroy(): void {
    if (this.isDestroyed) {
      return;
    }
    this.isDestroyed = true;

    if (!this.isAppInitializing) {
      this.teardown();
    }
  }

  private clearContextLossTimer(): void {
    if (this.contextLossTimer !== null) {
      clearTimeout(this.contextLossTimer);
      this.contextLossTimer = null;
    }
  }

  private cancelIdlePrewarm(): void {
    if (this.idlePrewarmCancel) {
      this.idlePrewarmCancel();
      this.idlePrewarmCancel = null;
    }
  }

  /**
   * Prepares what a clip will ask for later, one piece per idle moment: the equipped kit's extra
   * sheets, then the players' figures that stand in nearly every opening shot.
   */
  private scheduleIdlePrewarm(step = 0): void {
    this.cancelIdlePrewarm();
    const cache = this.optionAStrikerCache;
    if (!cache || this.isDestroyed) {
      return;
    }
    const rig = this.state.equippedRig;
    const steps = [
      () => cache.getOrBuild(rig, true),
      () => cache.getOrBuild(rig, false).getKneeSlideFrame("load"),
      () => cache.getOrBuild(rig, true).getKneeSlideFrame("load"),
      () => cache.getOrBuild(rig, false).getBackflipFrame(0),
      ...([44, 68, 96] as const).flatMap((bucket) =>
        (["def_ready", "def_close_run_0"] as const).flatMap((pose) =>
          [false, true].map((rearView) => () => {
            buildNpcSpriteBuffer(pose, bucket, "matchday", this.optionAAtlas, { rearView });
          })
        )
      ),
    ];
    const runPrewarm = () => {
      this.idlePrewarmCancel = null;
      if (
        this.isDestroyed ||
        this.isContextLost ||
        this.optionAStrikerCache !== cache ||
        this.state.equippedRig !== rig
      ) {
        return;
      }
      steps[step]!();
      if (step + 1 < steps.length) this.scheduleIdlePrewarm(step + 1);
    };
    const g = globalThis as unknown as {
      requestIdleCallback?: (
        cb: () => void,
        opts?: { timeout: number }
      ) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof g.requestIdleCallback === "function") {
      const id = g.requestIdleCallback(runPrewarm, { timeout: 1000 });
      this.idlePrewarmCancel = () => {
        g.cancelIdleCallback?.(id);
      };
    } else {
      const id = setTimeout(runPrewarm, 50);
      this.idlePrewarmCancel = () => {
        clearTimeout(id);
      };
    }
  }

  private teardown(): void {
    this.clearContextLossTimer();
    this.cancelIdlePrewarm();
    if (this.contextCanvas) {
      this.contextCanvas.removeEventListener(
        "webglcontextlost",
        this.handleContextLostBound,
        false
      );
      this.contextCanvas.removeEventListener(
        "webglcontextrestored",
        this.handleContextRestoredBound,
        false
      );
      this.contextCanvas = null;
    }
    this.isContextLost = false;

    const app = this.app;
    if (!app) {
      return;
    }
    this.app = null;
    this.isInitialized = false;
    this.activeAnimation = null;
    this.pendingSimVisualSample = null;
    this.pendingIdleFrame = null;
    this.pendingAnimation = null;
    this.pendingTheme = null;
    if (this.pendingSkin) {
      // Keep the latest equipped skin in state so a re-init builds the right rig.
      this.state = reduceStageControllerState(this.state, this.pendingSkin);
      this.pendingSkin = null;
    }
    if (typeof document !== "undefined") {
      document.removeEventListener(
        "visibilitychange",
        this.handleVisibilityChangeBound
      );
    }

    app.ticker?.remove(this.handleTickBound);
    app.ticker?.stop();
    this.clearTransientFx();
    this.clearSnowParticles();
    this.destroySharpPresentTarget();
    destroyGimmickTextureAtlas(this.gimmickAtlas);
    this.gimmickAtlas = null;
    this.npcFaces?.destroy();
    this.npcFaces = null;
    this.npcFaceSprites.clear();
    this.epilogue = null;
    this.clipDirector?.end();
    this.clipDirector = null;
    this.hybridRenderer?.destroy();
    this.sceneLibrary={};
    this.plainScenes = {};
    this.plainAtlas = null;
    this.skinArt = null;
    this.dressedArt = null;
    this.skinArtLoading = null;
    this.sceneGoal?.back.texture.destroy(true);
    this.sceneGoal?.front.texture.destroy(true);
    this.sceneGoal=null;
    this.hybridRenderer = null;
    this.hybridDirector = null;

    // The scene may be detached for the sharp presentation path.
    this.sceneRoot?.destroy({ children: true });
    this.sceneRoot = null;

    // Application.init can reject before it assigns a renderer. Pixi's
    // Application.destroy assumes one exists.
    if (app.renderer) {
      app.destroy({ removeView: true }, { children: true });
    } else {
      app.stage.destroy({ children: true });
    }

    destroyStadiumThemeTextures(this.themeTextures);
    this.releaseHybridFarBall();
    destroyStrikerRigTextures(this.strikerTextures);
    this.optionAStrikerCache?.destroy();
    this.optionAKeeperAtlas?.destroy();
    this.optionAWrapTail?.destroy();
    this.themeTextures = null;
    this.strikerTextures = null;
    this.optionAAtlas = null;
    this.optionAStrikerCache = null;
    this.optionAKeeperAtlas = null;
    this.optionAWrapTail = null;
  }

  private destroySharpPresentTarget(): void {
    if (this.presentSprite) {
      this.presentSprite.parent?.removeChild(this.presentSprite);
      this.presentSprite.destroy();
      this.presentSprite = null;
    }
    if (this.sharpRenderTexture) {
      this.sharpRenderTexture.destroy(true);
      this.sharpRenderTexture = null;
    }
  }

  private applyPresentPipeline(): void {
    if (!this.app || !this.sceneRoot) {
      return;
    }
    const cfg = this.presentConfig;
    const win = cfg.window;
    this.app.renderer.resize(cfg.backbufferWidth, cfg.backbufferHeight, 1);
    this.sceneRoot.position.set(-win.x, -win.y);

    if (cfg.usesRenderTexture) {
      if (this.sceneRoot.parent === this.app.stage) {
        this.app.stage.removeChild(this.sceneRoot);
      }
      if (
        this.sharpRenderTexture &&
        (this.sharpRenderTexture.width !== win.width ||
          this.sharpRenderTexture.height !== win.height)
      ) {
        this.destroySharpPresentTarget();
      }
      if (!this.sharpRenderTexture) {
        this.sharpRenderTexture = RenderTexture.create({
          width: win.width,
          height: win.height,
          resolution: 1,
          scaleMode: "nearest",
        });
      }
      if (!this.presentSprite) {
        this.presentSprite = new Sprite(this.sharpRenderTexture);
        this.presentSprite.label = "sharp_present_sprite";
        this.presentSprite.position.set(0, 0);
        this.app.stage.addChild(this.presentSprite);
      }
      this.presentSprite.scale.set(cfg.scaleFactor, cfg.scaleFactor);
    } else {
      this.destroySharpPresentTarget();
      if (this.sceneRoot.parent !== this.app.stage) {
        this.app.stage.addChild(this.sceneRoot);
      }
    }

    this.syncWindowOverscanResources();
  }

  private getRequiredPitchHeight(): number {
    const win = this.presentConfig.window;
    const windowBottom = win.y + win.height;
    if (windowBottom <= STAGE_LOGICAL_HEIGHT) {
      return BACKVIEW_PITCH_HEIGHT;
    }
    return Math.max(BACKVIEW_PITCH_HEIGHT, windowBottom - HORIZON_Y + 16);
  }

  private syncWindowOverscanResources(): void {
    const win = this.presentConfig.window;

    if (this.themeTextures) {
      // 1. Pitch bottom overscan: extend pitch surface seamlessly past row 359
      const neededPitchH = this.getRequiredPitchHeight();
      if (this.themeTextures.pitch.buf.height !== neededPitchH) {
        const oldPitch = this.themeTextures.pitch;
        const nextPitch = createDynamicPixelSurface(
          STAGE_LOGICAL_WIDTH,
          neededPitchH,
          STAGE_EDGE_PAD
        );
        this.themeTextures.pitch = nextPitch;
        // A clip draws its own pitch. The idle one is still blank here and comes back when it ends.
        if (this.pitchSprite && !this.clipDirector) {
          this.pitchSprite.texture = nextPitch.texture;
        }
        oldPitch.texture.destroy(true);
        this.lastPitchCamKey = "";
        this.syncDynamicPitchAndGoal(this.cameraState, 0, 0, true);
      }

      // 2. Sky top overscan: extend solid sky fill upward if win.y < 0
      if (this.skyTopFillGraphics) {
        const skyTopY = Math.min(0, win.y - 16);
        this.skyTopFillGraphics
          .clear()
          .rect(-STAGE_EDGE_PAD, skyTopY, STAGE_LOGICAL_WIDTH + STAGE_EDGE_PAD * 2, 6 - skyTopY)
          .fill(hexToNumber(this.themeTextures.skyTopHex));
        this.drawSkyGlow(skyTopY, this.themeTextures.skyGlow);
      }
    }

    // 3. Scale Christmas snowfall density & wrap region to the active window
    const snowKey = `${win.x}|${win.y}|${win.width}|${win.height}`;
    if (
      this.state.theme === "christmas" &&
      this.themeTextures &&
      snowKey !== this.lastSnowWindowKey
    ) {
      this.rebuildSnowParticles();
    }
    this.presentDirty = true;
  }

  private renderPresentPass(): void {
    if (
      !this.app ||
      !this.sceneRoot ||
      !this.presentConfig.usesRenderTexture ||
      !this.sharpRenderTexture
    ) {
      return;
    }
    this.app.renderer.render({
      container: this.sceneRoot,
      target: this.sharpRenderTexture,
      clear: true,
    });
  }

  private detectRendererBackend(app: Application): StageRendererBackend {
    const rawName = String(app.renderer.name ?? "").toLowerCase();
    if (rawName.includes("webgpu")) {
      return "webgpu";
    }
    if (rawName.includes("webgl")) {
      return "webgl";
    }
    return "canvas";
  }

  /**
   * Builds the Back-View 640x360 depth-sorted scene graph (spec §2.1):
   * skyFill -> backdrop -> pitch3D -> shadows -> goalBackNet -> ballBehindGoal
   * -> goalFrontFrame -> keeper -> ballInFront -> striker (foreground!) -> FX -> overlays
   */
  private buildSceneGraph(): void {
    this.sceneRoot = new Container();
    this.sceneRoot.label = "scene_root_640x360";

    this.worldContainer = new Container();
    this.worldContainer.label = "backview_world_640x360";

    this.skyTopFillGraphics = new Graphics();
    this.skyTopFillGraphics.label = "sky_top_parallax_fill";

    this.backdropSprite = new Sprite(Texture.EMPTY);
    this.backdropSprite.label = "backview_backdrop_640x176";
    this.backdropSprite.position.set(0, 0);
    this.backdropSprite.pivot.x = STAGE_EDGE_PAD;

    this.pitchSprite = new Sprite(Texture.EMPTY);
    this.pitchSprite.label = "backview_pitch_3d_640x184";
    this.pitchSprite.position.set(0, HORIZON_Y);
    this.pitchSprite.pivot.x = STAGE_EDGE_PAD;

    this.shadowsLayer = new Container();
    this.shadowsLayer.label = "contact_shadows_layer";

    this.goalBackSprite = new Sprite(Texture.EMPTY);
    this.goalBackSprite.label = "goal_back_net_layer";
    this.goalBackSprite.position.set(0, BACKVIEW_GOAL_CANVAS_Y);

    this.ballBehindGoalLayer = new Container();
    this.ballBehindGoalLayer.label = "ball_behind_goal_layer";
    this.ballTrailBehindGraphics = new Graphics();
    this.ballBehindGoalLayer.addChild(this.ballTrailBehindGraphics);

    this.goalFrontSprite = new Sprite(Texture.EMPTY);
    this.goalFrontSprite.label = "goal_front_frame_layer";
    this.goalFrontSprite.position.set(0, BACKVIEW_GOAL_CANVAS_Y);

    this.keeperLayer = new Container();
    this.keeperLayer.label = "keeper_frontview_layer";

    this.npcBehindGoalLayer = new Container();
    this.npcBehindGoalLayer.label = "npc_behind_goal_layer";
    this.npcBehindGoalLayer.sortableChildren = true;

    this.npcOnPitchLayer = new Container();
    this.npcOnPitchLayer.label = "npc_on_pitch_layer";
    this.npcOnPitchLayer.sortableChildren = true;

    this.npcBehindSprites = [];
    for (let i = 0; i < MAX_GIMMICK_ACTORS; i += 1) {
      const s = new Sprite(Texture.EMPTY);
      s.anchor.set(0.5, 1);
      s.visible = false;
      const face = new Sprite(Texture.EMPTY);
      face.visible = false;
      this.npcFaceSprites.set(s, face);
      this.npcBehindGoalLayer.addChild(s, face);
      this.npcBehindSprites.push(s);
    }

    this.npcOnPitchSprites = [];
    for (let i = 0; i < MAX_GIMMICK_ACTORS; i += 1) {
      const s = new Sprite(Texture.EMPTY);
      s.anchor.set(0.5, 1);
      s.visible = false;
      const face = new Sprite(Texture.EMPTY);
      face.visible = false;
      this.npcFaceSprites.set(s, face);
      this.npcOnPitchLayer.addChild(s, face);
      this.npcOnPitchSprites.push(s);
    }

    this.propSprites = [];
    for (let i = 0; i < MAX_GIMMICK_PROPS; i += 1) {
      const s = new Sprite(Texture.EMPTY);
      s.anchor.set(0.5, 0.5);
      s.visible = false;
      this.npcOnPitchLayer.addChild(s);
      this.propSprites.push(s);
    }

    this.iconSprites = [];
    for (let i = 0; i < MAX_GIMMICK_ACTORS; i += 1) {
      const s = new Sprite(Texture.EMPTY);
      s.anchor.set(0.5, 1);
      s.visible = false;
      this.npcOnPitchLayer.addChild(s);
      this.iconSprites.push(s);
    }

    this.ballInFrontLayer = new Container();
    this.ballInFrontLayer.label = "ball_in_front_layer";
    this.ballTrailFrontGraphics = new Graphics();
    this.ballInFrontLayer.addChild(this.ballTrailFrontGraphics);

    this.strikerLayer = new Container();
    this.strikerLayer.label = "striker_backview_foreground";

    this.worldFxGraphics = new Graphics();
    this.worldFxGraphics.label = "world_fx_graphics";

    this.worldFxSprites = new Container();
    this.worldFxSprites.label = "world_fx_sprites";

    // Contact shadows
    this.strikerShadowSprite = new Sprite(Texture.EMPTY);
    this.strikerShadowSprite.anchor.set(0.5, 0.5);
    this.keeperShadowSprite = new Sprite(Texture.EMPTY);
    this.keeperShadowSprite.anchor.set(0.5, 0.5);
    this.ballShadowSprite = new Sprite(Texture.EMPTY);
    this.ballShadowSprite.anchor.set(0.5, 0.5);
    this.shadowsLayer.addChild(
      this.keeperShadowSprite,
      this.ballShadowSprite,
      this.strikerShadowSprite
    );

    this.npcShadowSprites = [];
    for (let i = 0; i < MAX_GIMMICK_ACTORS; i += 1) {
      const s = new Sprite(Texture.EMPTY);
      s.anchor.set(0.5, 0.5);
      s.visible = false;
      this.shadowsLayer.addChild(s);
      this.npcShadowSprites.push(s);
    }

    // Actors (strict scale ±1, zero fractional sprite scaling!)
    this.keeperSprite = new Sprite(Texture.EMPTY);
    this.keeperSprite.anchor.set(0.5, 34 / 36);
    this.keeperLayer.addChild(this.keeperSprite);

    this.ballSprite = new Sprite(Texture.EMPTY);
    this.ballSprite.anchor.set(0.5, 0.5);
    this.ballInFrontLayer.addChild(this.ballSprite);

    this.strikerSprite = new Sprite(Texture.EMPTY);
    this.strikerSprite.anchor.set(
      PADDED_STRIKER_CANVAS.anchorX / PADDED_STRIKER_CANVAS.width,
      PADDED_STRIKER_CANVAS.anchorY / PADDED_STRIKER_CANVAS.height
    );
    this.strikerWrapTailSprite = new Sprite(Texture.EMPTY);
    this.strikerWrapTailSprite.visible = false;
    this.strikerLayer.addChild(this.strikerSprite, this.strikerWrapTailSprite);

    // Light over the stands: the pitch, the goal and the people are drawn on top of it.
    this.auroraFlashSprite = new Sprite(Texture.EMPTY);
    this.auroraFlashSprite.label = "christmas_aurora_flash";
    this.auroraFlashSprite.pivot.x = STAGE_EDGE_PAD;
    this.auroraFlashSprite.blendMode = "add";
    this.auroraFlashSprite.visible = false;

    // The perimeter boards stand behind the goal, so everybody on the pitch covers them.
    this.ledPulseSprite = new Sprite(Texture.EMPTY);
    this.ledPulseSprite.label = "led_boards";
    this.ledPulseSprite.position.set(0, 162);
    this.ledPulseSprite.pivot.x = STAGE_EDGE_PAD;
    this.ledPulseSprite.zIndex = -1e6;
    this.ledPulseSprite.visible = false;
    this.npcBehindGoalLayer.addChildAt(this.ledPulseSprite, 0);

    // Exact Back-View draw order (PB04 §2.1 + PB05b §B.0.3 depth bands)
    this.worldContainer.addChild(
      this.skyTopFillGraphics,
      this.backdropSprite,
      this.auroraFlashSprite,
      this.pitchSprite,
      this.shadowsLayer,
      this.npcBehindGoalLayer,
      this.goalBackSprite,
      this.ballBehindGoalLayer,
      this.goalFrontSprite,
      this.keeperLayer,
      this.npcOnPitchLayer,
      this.ballInFrontLayer,
      this.strikerLayer,
      this.worldFxGraphics,
      this.worldFxSprites
    );

    // Screen-space overlays (640x360)
    this.screenOverlayLayer = new Container();
    this.screenOverlayLayer.label = "screen_overlay_640x360";

    this.sleighSprite = new Sprite(Texture.EMPTY);
    this.sleighSprite.label = "christmas_sleigh";
    this.sleighSprite.visible = false;

    this.snowLayer = new Container();
    this.snowLayer.label = "christmas_snow_layer";

    this.screenFxGraphics = new Graphics();
    this.screenFxGraphics.label = "screen_fx_fireworks";

    this.impactFrameOverlay = new Graphics();
    this.impactFrameOverlay.visible = false;

    this.edgeFlashGraphics = new Graphics();
    this.edgeFlashGraphics.label = "contact_edge_flash";

    this.keeperCamContainer = new Container();
    this.keeperCamContainer.label = "keeper_cam_cutin";
    this.keeperCamContainer.position.set(332, 68);
    this.keeperCamContainer.visible = false;
    this.keeperCamMask = new Graphics();
    this.keeperCamMask.rect(0, 0, 120, 76).fill(0xffffff);
    this.keeperCamLastWipeStep = 3;
    this.keeperCamContainer.mask = this.keeperCamMask;
    this.keeperCamBgSprite = new Sprite(Texture.EMPTY);
    this.keeperCamKeeperSprite = new Sprite(Texture.EMPTY);
    this.keeperCamKeeperSprite.anchor.set(0.5, 1);
    this.keeperCamKeeperSprite.position.set(60, 68);
    this.keeperCamIconSprite = new Sprite(Texture.EMPTY);
    this.keeperCamIconSprite.anchor.set(0.5, 1);
    this.keeperCamIconSprite.position.set(60, 24);
    this.keeperCamIconSprite.visible = false;
    this.keeperCamContainer.addChild(
      this.keeperCamMask,
      this.keeperCamBgSprite,
      this.keeperCamKeeperSprite,
      this.keeperCamIconSprite
    );

    this.letterboxGraphics = new Graphics();

    this.screenOverlayLayer.addChild(
      this.sleighSprite,
      this.snowLayer,
      this.screenFxGraphics,
      this.impactFrameOverlay,
      this.edgeFlashGraphics,
      this.keeperCamContainer,
      this.letterboxGraphics
    );

    this.sceneRoot.addChild(this.worldContainer, this.screenOverlayLayer);
  }

  private applyThemeChange(theme: ThemeId): void {
    if (!this.app) {
      return;
    }
    this.app.renderer.background.color = getStageBackgroundHex(theme);
    this.rebuildThemeAssets(theme);
  }

  private rebuildThemeAssets(theme: ThemeId): void {
    const oldTextures = this.themeTextures;
    const oldGimmickAtlas = this.gimmickAtlas;
    this.gimmickAtlas = buildGimmickTextureAtlas(theme, this.optionAAtlas);
    this.npcFaces?.destroy();
    this.npcFaces = new ProductionNpcFaces(theme, this.optionAAtlas);
    if (this.keeperCamBgSprite) {
      this.keeperCamBgSprite.texture = this.gimmickAtlas.keeperCamBackdrop;
    }
    const next = buildStadiumThemeTextures(theme, this.artSources, {
      includeLegacyKeeperAtlas: this.optionAKeeperAtlas === null,
      pitchHeight: this.getRequiredPitchHeight(),
    });
    this.themeTextures = next;

    this.lastPitchCamKey = "";
    this.lastGoalRenderKey = "";

    if (this.skyTopFillGraphics) {
      const skyTopY = Math.min(0, this.presentConfig.window.y - 16);
      this.skyTopFillGraphics
        .clear()
        .rect(-STAGE_EDGE_PAD, skyTopY, STAGE_LOGICAL_WIDTH + STAGE_EDGE_PAD * 2, 6 - skyTopY)
        .fill(hexToNumber(next.skyTopHex));
      this.drawSkyGlow(skyTopY, next.skyGlow);
    }
    if (this.backdropSprite) {
      this.backdropSprite.texture = next.backdrop;
    }
    if (this.pitchSprite) {
      this.pitchSprite.texture = next.pitch.texture;
    }
    if (this.goalBackSprite) {
      this.goalBackSprite.texture = next.goal.back.texture;
    }
    if (this.goalFrontSprite) {
      this.goalFrontSprite.texture = next.goal.front.texture;
    }
    if (this.auroraFlashSprite) {
      this.auroraFlashSprite.texture = next.auroraFlash ?? Texture.EMPTY;
      this.auroraFlashSprite.visible = false;
    }
    if (this.sleighSprite) {
      this.sleighSprite.texture = next.sleigh[0];
      this.sleighSprite.visible = false;
    }
    if (this.ledPulseSprite) {
      this.ledPulseSprite.texture = next.ledPulseScreamer;
      this.ledPulseSprite.visible = false;
    }
    if (this.strikerShadowSprite) {
      this.strikerShadowSprite.texture =
        this.getActiveRigKind() === "bear"
          ? next.strikerShadowBear
          : next.strikerShadowHuman;
    }

    this.netLattice.dirty = true;
    this.syncDynamicPitchAndGoal(this.cameraState, 0, 0, true);
    this.syncReducedMotionVisuals();
    this.rebuildSnowParticles();

    // Refresh idle actor textures if not currently playing an animation
    if (!this.activeAnimation) {
      this.renderIdleFrame(0);
    }

    this.presentDirty = true;

    if (oldTextures) {
      destroyStadiumThemeTextures(oldTextures);
    }
    if (oldGimmickAtlas) {
      destroyGimmickTextureAtlas(oldGimmickAtlas);
    }
    if (this.hybridFarBall && this.hybridFarBall.theme !== theme) {
      this.releaseHybridFarBall();
    }
  }

  /** Far-ball textures for the current theme (built on first use). */
  private getHybridFarBall(): HybridFarBallTextures {
    const theme = this.state.theme;
    if (!this.hybridFarBall || this.hybridFarBall.theme !== theme) {
      this.releaseHybridFarBall();
      this.hybridFarBall = { theme, textures: buildHybridFarBallTextures(theme) };
    }
    return this.hybridFarBall.textures;
  }

  private releaseHybridFarBall(): void {
    const held = this.hybridFarBall;
    if (!held) return;
    this.hybridFarBall = null;
    const ball = this.ballSprite;
    if (ball && !ball.destroyed) {
      for (const size of [5, 7] as const) {
        const set = held.textures[size];
        if ([...set.roll, set.knuckleA, set.knuckleB].includes(ball.texture)) ball.texture = Texture.EMPTY;
      }
    }
    destroyHybridFarBallTextures(held.textures);
  }

  /** Tall windows see over the backdrop picture: its aurora carries on up there. */
  private drawSkyGlow(skyTopY: number, glow: Texture | null): void {
    if (glow && skyTopY < -16) this.skyTopFillGraphics?.texture(glow, 0xffffff, -STAGE_EDGE_PAD, -glow.height);
  }

  /** Dresses the keeper against the equipped skin. Returns the atlas it replaced, for the caller to destroy. */
  private changeKeeperKit(): OptionAKeeperAtlasTextures | null {
    const sources = this.optionAAtlas;
    const kit = pickKeeperKit(this.state.equippedRig);
    if (!sources || (this.optionAKeeperAtlas && kit === this.keeperKit)) return null;
    const old = this.optionAKeeperAtlas;
    const keeperSheet = kit ? sources.keeperSheet.clone() : sources.keeperSheet;
    dressKeeper(keeperSheet, kit);
    this.optionAKeeperAtlas = buildOptionAKeeperAtlasTextures({ ...sources, keeperSheet });
    this.keeperKit = kit;
    return old;
  }

  private rebuildStrikerAssets(): void {
    this.syncSkinArt();
    const bearActive = isBearRig(this.state.equippedRig);

    if (this.optionAStrikerCache) {
      // Build + bind the new rig's texture BEFORE evicting old cache entries, so the sprite
      // never references a destroyed CanvasSource (destroy-before-rebind blanked the striker).
      const texSet = this.optionAStrikerCache.getOrBuild(
        this.state.equippedRig,
        false
      );
      if (this.strikerSprite) {
        this.strikerSprite.texture = texSet.getFrame("idle_0");
        this.strikerSprite.anchor.set(
          texSet.ax / texSet.cell,
          texSet.ay / texSet.cell
        );
        this.strikerSprite.scale.set(1, 1);
      }
      this.optionAStrikerCache.clearForKitChange(this.state.equippedRig);
      if (this.strikerShadowSprite && this.themeTextures) {
        this.strikerShadowSprite.texture = bearActive
          ? this.themeTextures.strikerShadowBear
          : this.themeTextures.strikerShadowHuman;
      }
      if (this.strikerTextures) {
        destroyStrikerRigTextures(this.strikerTextures);
        this.strikerTextures = null;
      }
      this.presentDirty = true;
      this.scheduleIdlePrewarm();
      const oldKeeper = this.changeKeeperKit();
      this.restoreIdleStrikerAfterSkinChange();
      // After the idle frame has put the keeper in his new kit.
      oldKeeper?.destroy();
      return;
    }

    const oldTextures = this.strikerTextures;
    const next = buildStrikerRigTextures(
      this.state.equippedRig,
      this.artSources
    );
    this.strikerTextures = next;

    if (this.strikerSprite) {
      this.strikerSprite.texture = next.idle[0]!;
      this.strikerSprite.anchor.set(
        next.anchorX / next.cellWidth,
        next.anchorY / next.cellHeight
      );
      this.strikerSprite.scale.set(1, 1);
    }
    if (this.strikerShadowSprite && this.themeTextures) {
      this.strikerShadowSprite.texture = next.isBear
        ? this.themeTextures.strikerShadowBear
        : this.themeTextures.strikerShadowHuman;
    }

    this.presentDirty = true;

    if (oldTextures) {
      destroyStrikerRigTextures(oldTextures);
    }
    this.restoreIdleStrikerAfterSkinChange();
  }

  /**
   * A skin switch while idle/paused (e.g. Locker Room pauses the stage) must leave the striker
   * drawn: restore visibility, idle anchor/position and shadow. Mid-clip switches are deferred
   * (`pendingSkin`), so this only runs when no clip or epilogue owns the striker sprite.
   */
  private restoreIdleStrikerAfterSkinChange(): void {
    if (this.activeAnimation || this.epilogue || !this.strikerSprite) {
      return;
    }
    this.renderIdleFrame(0);
    this.presentDirty = true;
  }

  private syncReducedMotionVisuals(): void {
    if (this.state.reducedMotion) {
      if (this.sleighSprite) {
        this.sleighSprite.visible = false;
      }
      if (this.auroraFlashSprite) {
        this.auroraFlashSprite.visible = false;
      }
      if (this.impactFrameOverlay) {
        this.impactFrameOverlay.visible = false;
      }
    }
    this.rebuildSnowParticles();
  }

  private clearSnowParticles(): void {
    for (const p of this.snowParticles) {
      p.sprite.parent?.removeChild(p.sprite);
      p.sprite.destroy();
    }
    this.snowParticles = [];
  }

  private rebuildSnowParticles(): void {
    this.clearSnowParticles();
    if (
      this.state.theme !== "christmas" ||
      !this.themeTextures ||
      !this.snowLayer
    ) {
      return;
    }

    const reduced = this.state.reducedMotion;
    const rng = createSeededRng(20261225);
    const win = this.presentConfig.window;
    this.lastSnowWindowKey = `${win.x}|${win.y}|${win.width}|${win.height}`;
    const areaScale = Math.max(
      0.5,
      Math.min(
        2.5,
        (win.width * win.height) / (STAGE_LOGICAL_WIDTH * STAGE_LOGICAL_HEIGHT)
      )
    );

    const specs: Array<{
      layer: "far" | "mid" | "near";
      count: number;
      speedY: number;
      windFactor: number;
      tex: Texture;
    }> = [
      {
        layer: "far",
        count: Math.round((reduced ? 20 : 75) * areaScale),
        speedY: reduced ? 10 : 16,
        windFactor: 0.35,
        tex: this.themeTextures.snowFar,
      },
      {
        layer: "mid",
        count: Math.round((reduced ? 14 : 52) * areaScale),
        speedY: reduced ? 16 : 28,
        windFactor: 0.65,
        tex: this.themeTextures.snowMid,
      },
      {
        layer: "near",
        count: reduced ? 0 : Math.round(22 * areaScale),
        speedY: 46,
        windFactor: 1.0,
        tex: this.themeTextures.snowNear,
      },
    ];

    for (const spec of specs) {
      for (let i = 0; i < spec.count; i += 1) {
        const x = win.x + rng() * win.width;
        const y = win.y + rng() * win.height;
        const sprite = new Sprite(spec.tex);
        sprite.position.set(Math.round(x), Math.round(y));
        this.snowLayer.addChild(sprite);
        this.snowParticles.push({
          sprite,
          layer: spec.layer,
          x,
          y,
          speedY: spec.speedY,
          windFactor: spec.windFactor,
        });
      }
    }
  }

  private clearTransientFx(): void {
    this.fxParticles = [];
    this.fireworkRings = [];
    for (const fx of this.spriteFxInstances) {
      fx.sprite.parent?.removeChild(fx.sprite);
      fx.sprite.destroy();
    }
    this.spriteFxInstances = [];
    this.ballTrailBehindGraphics?.clear();
    this.ballTrailFrontGraphics?.clear();
    this.worldFxGraphics?.clear();
    this.screenFxGraphics?.clear();
    this.impactFrameOverlay?.clear();
    if (this.impactFrameOverlay) {
      this.impactFrameOverlay.visible = false;
    }
    this.edgeFlashGraphics?.clear();
    if (this.keeperCamContainer) {
      this.keeperCamContainer.visible = false;
    }
    for (const s of this.npcBehindSprites) s.visible = false;
    for (const s of this.npcOnPitchSprites) s.visible = false;
    for (const s of this.npcShadowSprites) s.visible = false;
    for (const s of this.npcFaceSprites.values()) s.visible = false;
    for (const s of this.propSprites) s.visible = false;
    for (const s of this.iconSprites) s.visible = false;
    this.setKeeperInNet(false);
    this.letterboxGraphics?.clear();
    if (this.auroraFlashSprite) {
      this.auroraFlashSprite.visible = false;
    }
    if (this.sleighSprite) {
      this.sleighSprite.visible = false;
    }
    if (this.ledPulseSprite) {
      this.ledPulseSprite.visible = false;
    }
    if (this.strikerSprite) {
      this.strikerSprite.tint = 0xffffff;
    }
    if (this.strikerWrapTailSprite) {
      this.strikerWrapTailSprite.visible = false;
    }
    if (this.ballSprite) {
      this.ballSprite.tint = 0xffffff;
    }
    if (this.keeperSprite) {
      this.keeperSprite.tint = 0xffffff;
    }
  }

  private setBallBehindGoal(behindGoal: boolean): void {
    if (
      !this.ballSprite ||
      !this.ballBehindGoalLayer ||
      !this.npcOnPitchLayer
    ) {
      return;
    }
    const targetParent = behindGoal
      ? this.ballBehindGoalLayer
      : this.npcOnPitchLayer;
    if (this.ballSprite.parent !== targetParent) {
      this.ballSprite.parent?.removeChild(this.ballSprite);
      targetParent.addChild(this.ballSprite);
    }
  }

  /**
   * Re-projects the 3D perspective pitch and front-view goalpost/net strictly when
   * camera depth, theme, woodwork rattle, or spring lattice state changes.
   */
  private syncDynamicPitchAndGoal(
    cam: BackViewCamera,
    rattleX = 0,
    rattleY = 0,
    force = false
  ): void {
    if (!this.themeTextures) {
      return;
    }
    const camZKey = cam.camZ.toFixed(3);
    const camXKey = cam.camX.toFixed(3);
    const pitchKey = `${this.state.theme}|${camXKey}|${camZKey}|${cam.backdropOffsetY}`;
    // A clip owns the pitch sprite (variable-horizon surface); only the idle stage draws this one.
    if (!this.clipDirector && (force || pitchKey !== this.lastPitchCamKey)) {
      renderBackViewPitch3D(this.themeTextures.pitch, this.state.theme, cam);
      this.lastPitchCamKey = pitchKey;
    }

    const scene = this.sceneActive;
    if (scene && !this.sceneGoal)
      this.sceneGoal = { back: createDynamicPixelSurface(640, 376), front: createDynamicPixelSurface(640, 376) };
    const goal = scene ? this.sceneGoal! : this.themeTextures.goal;
    const lens = scene ? { ...cam, camZ: cam.camZ - this.clipDirector!.goalZM } : cam;
    const optics = scene ? `|${lens.camZ}|${cam.camY}|${cam.focalLength}|${cam.horizonY}` : "";
    const goalKey = `${this.state.theme}|${camXKey}|${camZKey}|${rattleX}|${rattleY}${optics}`;
    if (force || goalKey !== this.lastGoalRenderKey || this.netLattice.dirty) {
      if (this.goalFrontSprite && this.goalBackSprite) {
        this.goalFrontSprite.texture=goal.front.texture;
        this.goalBackSprite.texture=goal.back.texture;
        this.goalFrontSprite.y=this.goalBackSprite.y=scene ? 0 : BACKVIEW_GOAL_CANVAS_Y;
      }
      renderBackViewGoal3D(goal,this.netLattice,this.state.theme,lens,rattleX,rattleY,scene);
      this.lastGoalRenderKey = goalKey;
    }
  }

  private getActiveRigKind(): StrikerRigKind {
    if (this.optionAStrikerCache) {
      return isBearRig(this.state.equippedRig) ? "bear" : "striker";
    }
    return this.strikerTextures?.isBear ? "bear" : "striker";
  }

  private setKeeperInNet(inNet: boolean): void {
    if (!this.keeperSprite || !this.ballBehindGoalLayer || !this.npcOnPitchLayer) {
      return;
    }
    const targetParent = inNet ? this.ballBehindGoalLayer : this.npcOnPitchLayer;
    if (this.keeperSprite.parent !== targetParent) {
      this.keeperSprite.parent?.removeChild(this.keeperSprite);
      targetParent.addChild(this.keeperSprite);
    }
  }

  private cutEpilogueIfActive(): void {
    if (!this.epilogue) {
      return;
    }
    this.epilogue = null;
    this.resetActorsToRest();
  }

  private emitStageCueOnce(
    emitted: Set<string>,
    animationId: GoalAnimationId,
    key: string,
    cueId: StageCueId
  ): void {
    if (emitted.has(key)) {
      return;
    }
    emitted.add(key);
    this.onAnimationEvent?.({
      type: "cue",
      animationId,
      cueId,
    });
  }

  private spawnConfettiParticles(): void {
    const reduced = this.state.reducedMotion;
    const win = this.presentConfig.window;
    const count = reduced ? 4 : 12;
    const colors =
      this.state.theme === "christmas"
        ? [
            hexToNumber(CHRISTMAS_RAMPS.xmas_fairy_gold[0]),
            hexToNumber(CHRISTMAS_RAMPS.xmas_fairy_crimson[0]),
            hexToNumber(CHRISTMAS_RAMPS.xmas_fairy_pine[0]),
            hexToNumber(CHRISTMAS_RAMPS.xmas_snowflake[2]),
          ]
        : [0xff5fc8, 0x38cfe8, 0xfbd65d, 0xf3f6f5, 0x8be04e];

    for (let i = 0; i < count; i += 1) {
      if (this.fxParticles.length >= 160) {
        break;
      }
      this.fxParticles.push({
        x: win.x + 4 + this.rng() * Math.max(8, win.width - 8),
        y: win.y - 2,
        vx: reduced ? 0 : (this.rng() - 0.5) * 24,
        vy: reduced ? 30 : 40 + this.rng() * 30,
        gravity: 8,
        size: 2,
        color: colors[Math.floor(this.rng() * colors.length)]!,
        lifeMs: 0,
        maxLifeMs: 1200,
      });
    }
  }

  private startGoalAnimation(
    animationId: GoalAnimationId,
    outcome: GoalOutcome,
    options: {
      readonly cosmeticSeed?: number;
      readonly forceCatCameo?: boolean;
      readonly disableGimmicks?: boolean;
    } = {}
  ): void {
    const rigKind = this.getActiveRigKind();
    const timeline = getBackViewTimeline(animationId, rigKind);
    const cosmeticSeed =
      options.cosmeticSeed ?? this.state.animationSequence * 7919 + 42;
    this.clipDirector?.end();
    const director = this.ensureHybridDirector();
    this.clipDirector = director;
    const { celebrationFamily } = resolveSkinAppearance(this.state.equippedRig);
    const hook = celebrationFamily === null ? undefined : this.signatureRegistry.get(celebrationFamily);
    // Without its own poses in memory a skin plays the ordinary celebrations.
    const signature = hook && hasSignaturePoses(hook, this.skinArt?.signature) ? hook : undefined;
    director.begin(animationId, rigKind, cosmeticSeed, this.state.reducedMotion, signature);
    // #15 has no place for a signature: its selfie is the celebration, sounds and length included.
    const skinFamily = signature && !(director.sceneActive && director.sceneSignatureStartMs() === null) ? celebrationFamily : null;
    const initialSample = director.sample(0);

    this.epilogue = null;
    this.clearTransientFx();
    resetBackViewNetLattice(this.netLattice);
    this.cameraState = initialSample.camera;
    this.rng = createSeededRng(cosmeticSeed);

    const reactionAtMs =
      timeline.camera.mode === "dolly"
        ? timeline.camera.reactionCutAtMs
        : timeline.impactAtMs + (outcome !== "miss" ? 180 : 0);

    const gimmickPlan = resolveGimmickTimings(
      animationId,
      timeline.contactTimeMs,
      timeline.flightStartMs,
      timeline.impactAtMs,
      timeline.freezeFrameMs,
      reactionAtMs,
      timeline.durationMs,
      {
        flightStartMs: timeline.flightStartMs,
        impactAtMs: timeline.impactAtMs,
        sampleAtMs: (ms) => sampleBallFlight(timeline, ms),
      }
    );

    const celebrationPlan = resolveCelebration({
      animationId,
      tier: outcome,
      startMs: reactionAtMs,
      skinFamily,
      registry: this.signatureRegistry,
      signatureStartMs: director.sceneSignatureStartMs(),
    });

    if (celebrationPlan?.id === "acrobatic_backflip" && !this.state.reducedMotion) {
      // Prepare the kit-coloured strip before playback, outside the jump.
      this.optionAStrikerCache?.getOrBuild(this.state.equippedRig, false).getBackflipFrame(0);
    }

    this.activeAnimation = {
      animationId,
      outcome,
      elapsedMs: 0,
      contactTriggered: false,
      touchesEmitted: 0,
      parryTriggered: false,
      impactEmitted: false,
      netImpactApplied: false,
      fireworksTriggeredCount: 0,
      celebrationFireworksFired: 0,
      squashTicksRemaining: 0,
      squashKind: "none",
      woodworkRattleRemainingMs: 0,
      woodworkRattleAxis: "x",
      ledPulseElapsedMs: -1,
      auroraFlashRemainingMs: 0,
      crowdReactRemainingMs: 0,
      crowdReactDir: 0,
      trailTickCounter: 0,
      trailPoints3D: [],
      keeperBucket: initialSample.keeper.sizeBucket,
      lastKeeperSwapMs: -1000,
      lastKeeperSwapDir: 0,
      ballSizePx: initialSample.ball.sizePx,
      lastStrikerPoseForSwoosh: initialSample.striker.pose,
      lastKickBootScreen: null,
      lastAcrobaticIdx: -1,
      swooshes: [],
      contactSpark: null,
      gimmickPlan,
      celebrationPlan,
      cosmeticSeed,
      forceCatCameo: options.forceCatCameo ?? false,
      disableGimmicks: options.disableGimmicks ?? false,
      emittedCueKeys: new Set<string>(),
      edgeFlashTicksRemaining: 0,
      edgeFlashPending: false,
      confettiSpawnAccumMs: 0,
      slideBaseX: null,
      slideSprayTickCounter: 0,
      npcBuckets: Array.from({ length: MAX_GIMMICK_ACTORS }, () => null),
    };
    this.pendingSimVisualSample = null;
    this.pendingIdleFrame = null;

    this.applyClipVisuals(initialSample, this.activeAnimation);
  }

  private ensureHybridDirector(): HybridDirector {
    if (
      !this.worldContainer || !this.backdropSprite || !this.pitchSprite || !this.shadowsLayer ||
      !this.npcOnPitchLayer || !this.strikerLayer || !this.screenOverlayLayer
    ) {
      // No scene graph: the clip still keeps its clock and events, it just draws nothing.
      return new HybridDirector(null, () => this.state.equippedRig);
    }
    const options = {
      theme: this.state.theme,
      skyTopHex: this.themeTextures?.skyTopHex ?? "#0D1729",
      skyGlow: this.themeTextures?.skyGlow ?? null,
      atlas: this.optionAAtlas,
      scenes:this.sceneLibrary,
      hostIcon: (icon: ShockIconId,phase:0|1=0) => this.gimmickAtlas?.icons[icon]?.[phase] ?? null,
    };
    if (!this.hybridRenderer) {
      this.hybridRenderer = new HybridRenderer(
        {
          app:this.app ?? undefined,
          behindGoal:this.ballBehindGoalLayer ?? undefined,
          world: this.worldContainer,
          backdrop: this.backdropSprite,
          pitch: this.pitchSprite,
          ledPulse: this.ledPulseSprite,
          shadows: this.shadowsLayer,
          onPitch: this.npcOnPitchLayer,
          strikerLayer: this.strikerLayer,
          striker: this.strikerSprite,
          keeper: this.keeperSprite,
          keeperShadow: this.keeperShadowSprite,
          screenOverlay: this.screenOverlayLayer,
        },
        options
      );
    } else {
      this.hybridRenderer.setOptions(options);
    }
    this.hybridRenderer.debugEnabled = this.hybridDebugOverlay;
    this.hybridRenderer.phoneCrop = this.hybridPhoneCrop;
    if (!this.hybridDirector) {
      this.hybridDirector = new HybridDirector(this.hybridRenderer, () => this.state.equippedRig);
    }
    this.hybridDirector.settings = { ...this.hybridDirector.settings, ...this.hybridSettings };
    return this.hybridDirector;
  }

  /** Host visuals for the sample, then the active director's extra sprite writes. */
  private applyClipVisuals(sample: BackViewAnimationSample, anim: ActiveStageAnimation): void {
    this.applyAnimationSampleVisuals(sample, anim);
    this.applyDirectorExtras(sample, anim.elapsedMs);
  }

  /** The active director's extra sprite writes. Also runs during the epilogue. */
  private applyDirectorExtras(sample: BackViewAnimationSample, elapsedMs: number): void {
    if (!this.clipDirector) {
      return;
    }
    const win = this.presentConfig.window;
    const world = this.worldContainer;
    this.clipDirector.apply(sample, elapsedMs, {
      keeperOverrideActive: this.gimmickScratch.keeperOverride.active,
      windowBottom: (win.y + win.height - (world?.y ?? 0)) / (world?.scale.y ?? 1),
      worldOffset: { x: world?.x ?? 0, y: world?.y ?? 0 },
    });
    this.paintSkinFx(elapsedMs);
  }

  /** The equipped skin's own effect, behind the striker. #13-#15 draw the striker themselves and have none. */
  private paintSkinFx(elapsedMs: number): void {
    const { fx } = resolveSkinAppearance(this.state.equippedRig);
    const paint = fx && this.skinFx[fx];
    const striker = this.strikerSprite;
    this.skinFxGraphics?.clear();
    if (!paint || !striker?.visible) return;
    if (!this.skinFxGraphics) {
      this.skinFxGraphics = new Graphics();
      this.strikerLayer?.addChildAt(this.skinFxGraphics, 0);
    }
    for (const p of paint({ xPx: striker.x, yPx: striker.y, elapsedMs, reducedMotion: this.state.reducedMotion })) {
      this.skinFxGraphics.rect(p.x, p.y, p.size, p.size).fill(p.color);
    }
  }

  /** PB05c lab / debug: overlay, phone crop and director settings. */
  setHybridOptions(options: {
    readonly debugOverlay?: boolean;
    readonly phoneCrop?: boolean;
    readonly settings?: Partial<HybridDirectorSettings>;
  }): void {
    if (options.debugOverlay !== undefined) this.hybridDebugOverlay = options.debugOverlay;
    if (options.phoneCrop !== undefined) this.hybridPhoneCrop = options.phoneCrop;
    if (options.settings) this.hybridSettings = { ...this.hybridSettings, ...options.settings };
    if (this.hybridRenderer) {
      this.hybridRenderer.debugEnabled = this.hybridDebugOverlay;
      this.hybridRenderer.phoneCrop = this.hybridPhoneCrop;
    }
    if (this.hybridDirector) {
      this.hybridDirector.settings = { ...this.hybridDirector.settings, ...this.hybridSettings };
    }
  }

  getHybridDebugInfo(): HybridStageDebugInfo {
    const hybrid = this.clipDirector;
    return {
      active: hybrid !== null,
      animationId: this.activeAnimation?.animationId ?? this.epilogue?.animationId ?? null,
      squadAuthored: hybrid?.squadAuthored ?? false,
      cameraLabel: hybrid?.currentCamera?.presetLabel ?? null,
      stats: hybrid ? this.hybridRenderer?.stats ?? null : null,
    };
  }

  /** Lab review speed (e.g. 0.35). Never used by the game. */
  setDebugTimeScale(scale: number): void {
    this.debugTimeScale = Math.max(0.05, Math.min(1, scale));
  }

  /**
   * Lab scrubbing: restart the current clip and run the fixed 60 Hz simulation up to `elapsedMs`
   * synchronously (same running-sum clock as live play), then present that frame.
   */
  debugSeek(elapsedMs: number): void {
    const anim = this.activeAnimation ?? null;
    const id = anim?.animationId ?? this.epilogue?.animationId ?? null;
    const outcome = anim?.outcome ?? this.epilogue?.outcome ?? null;
    if (!this.isInitialized || id === null || outcome === null) return;
    this.cutEpilogueIfActive();
    this.startGoalAnimation(id, outcome, {
      cosmeticSeed: anim?.cosmeticSeed,
      forceCatCameo: anim?.forceCatCameo,
    });
    let guard = 0;
    while (this.activeAnimation && this.activeAnimation.elapsedMs + FIXED_TICK_MS <= elapsedMs + 1e-6 && guard < 2000) {
      this.stepSimulationTick();
      guard += 1;
    }
    const pending = this.pendingSimVisualSample as { readonly anim: ActiveStageAnimation; readonly sample: BackViewAnimationSample } | null;
    if (this.activeAnimation && pending && pending.anim === this.activeAnimation) {
      this.applyClipVisuals(pending.sample, this.activeAnimation);
    } else if (this.epilogue) {
      this.applyEpilogueVisuals(this.epilogue);
    }
    this.pendingSimVisualSample = null;
    this.hybridRenderer?.drainDestroyQueue();
    this.renderPresentPass();
    this.app?.render();
  }

  private resetActorsToRest(): void {
    if (this.clipDirector) {
      this.clipDirector.end();
      // The pitch surface may have been rebuilt (overscan resize) mid-clip: rebind the live one.
      if (this.pitchSprite && this.themeTextures) {
        this.pitchSprite.texture = this.themeTextures.pitch.texture;
        this.pitchSprite.y = HORIZON_Y;
      }
    }
    this.clipDirector = null;
    this.activeAnimation = null;
    this.pendingSimVisualSample = null;
    this.pendingIdleFrame = null;
    this.clearTransientFx();
    resetBackViewNetLattice(this.netLattice);

    this.cameraState = createBackViewCamera(
      this.state.reducedMotion,
      DEFAULT_BACKVIEW_CAM_Z
    );

    if (this.worldContainer) {
      this.worldContainer.scale.set(1, 1);
      this.worldContainer.position.set(0, 0);
    }

    const pendingSkin = this.pendingSkin;
    this.pendingSkin = null;
    if (pendingSkin) {
      this.state = reduceStageControllerState(this.state, pendingSkin);
      this.rebuildStrikerAssets();
    }

    const pendingTheme = this.pendingTheme;
    this.pendingTheme = null;
    if (pendingTheme !== null && pendingTheme !== this.state.theme) {
      this.state = reduceStageControllerState(this.state, {
        type: "SET_THEME",
        theme: pendingTheme,
      });
      this.applyThemeChange(pendingTheme);
    } else {
      this.syncDynamicPitchAndGoal(this.cameraState, 0, 0, true);
      this.renderIdleFrame(0);
    }
  }

  private renderIdleFrame(idleFrameIdx: number): void {
    this.skinFxGraphics?.clear();
    const cam = this.cameraState;
    if (this.backdropSprite) {
      this.backdropSprite.position.set(0, cam.backdropOffsetY);
    }

    const strikerProj = projectPitch(IDLE_STRIKER_POS, cam);
    let idleMeta = undefined;
    if (this.strikerWrapTailSprite) {
      this.strikerWrapTailSprite.visible = false;
    }
    if (this.strikerSprite && this.optionAStrikerCache) {
      const texSet = this.optionAStrikerCache.getOrBuild(
        this.state.equippedRig,
        false
      );
      const idleId = idleFrameIdx % 2 === 0 ? "idle_0" : "idle_1";
      this.strikerSprite.visible = true;
      this.strikerSprite.texture = texSet.getFrame(idleId);
      this.strikerSprite.anchor.set(
        texSet.ax / texSet.cell,
        texSet.ay / texSet.cell
      );
      this.strikerSprite.scale.set(1, 1);
      this.strikerSprite.position.set(strikerProj.screenX, strikerProj.screenY);
    } else if (this.strikerSprite && this.strikerTextures) {
      const idleFrames = this.strikerTextures.idle;
      const frame = idleFrames[idleFrameIdx % idleFrames.length]!;
      idleMeta = this.strikerTextures.frameMeta.get(frame);
      this.strikerSprite.visible = true;
      this.strikerSprite.texture = frame;
      this.strikerSprite.anchor.set(
        this.strikerTextures.anchorX / this.strikerTextures.cellWidth,
        this.strikerTextures.anchorY / this.strikerTextures.cellHeight
      );
      this.strikerSprite.scale.set(1, 1);
      this.strikerSprite.position.set(strikerProj.screenX, strikerProj.screenY);
    }
    if (this.strikerShadowSprite && this.themeTextures) {
      this.strikerShadowSprite.visible = true;
      this.strikerShadowSprite.texture =
        this.getActiveRigKind() === "bear"
          ? this.themeTextures.strikerShadowBear
          : this.themeTextures.strikerShadowHuman;
      this.strikerShadowSprite.position.set(
        strikerProj.screenX + (idleMeta?.groundContactDx ?? 0),
        strikerProj.screenY
      );
    }

    const keeperProj = projectPitch(IDLE_KEEPER_POS, cam);
    const keeperBucket = selectKeeperSizeBucket(keeperProj.scale);
    const keeperShadowSet = this.themeTextures?.keeperShadows.byBucket[keeperBucket];
    const keeperSet = this.themeTextures?.keeper?.byBucket[keeperBucket];
    const optKeeperBucket = this.optionAKeeperAtlas?.byBucket[keeperBucket];
    if (this.keeperSprite && optKeeperBucket) {
      const frameId = selectOptionAKeeperIdleFrame(idleFrameIdx * 400, keeperBucket);
      const tex =
        optKeeperBucket.frames[frameId] ?? optKeeperBucket.frames.ready_0;
      if (tex) {
        this.keeperSprite.visible = true;
        this.keeperSprite.texture = tex;
        this.keeperSprite.anchor.set(
          optKeeperBucket.meta.ax / optKeeperBucket.meta.cellW,
          optKeeperBucket.meta.ay / optKeeperBucket.meta.cellH
        );
        this.keeperSprite.scale.set(1, 1);
        this.keeperSprite.position.set(keeperProj.screenX, keeperProj.screenY);
      }
    } else if (this.keeperSprite && keeperSet) {
      const readyFrames = keeperSet.ready;
      this.keeperSprite.visible = true;
      this.keeperSprite.texture =
        readyFrames[idleFrameIdx % readyFrames.length]!;
      this.keeperSprite.anchor.set(
        0.5,
        keeperSet.spec.feetY / keeperSet.spec.cellH
      );
      this.keeperSprite.scale.set(1, 1);
      this.keeperSprite.position.set(keeperProj.screenX, keeperProj.screenY);
    }
    if (this.keeperShadowSprite && keeperShadowSet) {
      this.keeperShadowSprite.scale.set(1);
      this.keeperShadowSprite.visible = true;
      this.keeperShadowSprite.texture = keeperShadowSet.shadow;
      this.keeperShadowSprite.position.set(
        keeperProj.screenX,
        keeperProj.screenY
      );
    }

    const ballProj = projectPitch(IDLE_BALL_POS, cam);
    const ballGround = projectPitch(
      { xM: IDLE_BALL_POS.xM, yM: 0, zM: IDLE_BALL_POS.zM },
      cam
    );
    const ballLod = this.themeTextures?.ball.bySize[16];
    this.setBallBehindGoal(false);
    if (this.ballSprite && ballLod) {
      this.ballSprite.visible = true;
      this.ballSprite.texture = ballLod.roll[0]!;
      this.ballSprite.scale.set(1, 1);
      this.ballSprite.position.set(ballProj.screenX, ballProj.screenY);
    }
    if (this.ballShadowSprite && ballLod) {
      this.ballShadowSprite.visible = true;
      this.ballShadowSprite.texture = ballLod.shadow;
      this.ballShadowSprite.position.set(
        ballGround.screenX,
        ballGround.screenY
      );
    }
    this.presentDirty = true;
  }

  private onWebGLContextLost(event: Event): void {
    if (this.isDestroyed || !this.isInitialized) {
      return;
    }
    event.preventDefault();
    if (this.isContextLost) {
      return;
    }
    this.isContextLost = true;
    this.syncTickerRunning();

    this.clearContextLossTimer();
    this.contextLossTimer = setTimeout(() => {
      this.contextLossTimer = null;
      if (this.isDestroyed || !this.isContextLost) {
        return;
      }
      this.state = markStageError(
        this.state,
        "WebGL graphics context was lost and could not be restored."
      );
      this.emitState();
    }, CONTEXT_LOSS_RECOVERY_TIMEOUT_MS);
  }

  private onWebGLContextRestored(): void {
    if (this.isDestroyed || !this.isInitialized || !this.app) {
      return;
    }
    this.clearContextLossTimer();
    this.isContextLost = false;

    if (this.state.errorMessage !== null) {
      let recovered = markStageReady(
        this.state,
        this.detectRendererBackend(this.app)
      );
      if (this.activeAnimation && !recovered.isPaused) {
        recovered = {
          ...recovered,
          phase:
            this.activeAnimation.outcome === "miss"
              ? "animating_miss"
              : "animating_goal",
        };
      }
      this.state = recovered;
      this.emitState();
    }

    if (this.pendingFit) {
      const next = resolvePresentTargetConfig(this.pendingFit);
      const changed =
        next.mode !== this.presentConfig.mode ||
        next.scaleFactor !== this.presentConfig.scaleFactor ||
        next.backbufferWidth !== this.presentConfig.backbufferWidth ||
        next.backbufferHeight !== this.presentConfig.backbufferHeight;
      if (changed) {
        this.presentConfig = next;
        this.applyPresentPipeline();
      }
    }

    this.lastPitchCamKey = "";
    this.lastGoalRenderKey = "";
    this.netLattice.dirty = true;
    this.syncDynamicPitchAndGoal(this.cameraState, 0, 0, true);

    if (this.activeAnimation && this.clipDirector) {
      this.applyClipVisuals(this.clipDirector.sample(this.activeAnimation.elapsedMs), this.activeAnimation);
    } else if (this.epilogue) {
      this.applyEpilogueVisuals(this.epilogue);
    } else {
      this.renderIdleFrame(0);
    }

    this.renderPresentPass();
    this.presentDirty = false;
    this.app.render();
    this.syncTickerRunning();
  }

  private onVisibilityChange(): void {
    if (typeof document === "undefined") {
      return;
    }
    this.isTabHidden = document.hidden;
    this.syncTickerRunning();
  }

  private syncTickerRunning(): void {
    if (!this.app || !this.isInitialized) {
      return;
    }
    const shouldRun =
      !this.isContextLost &&
      !this.state.isPaused &&
      !(this.pauseOnHidden && this.isTabHidden);
    if (shouldRun) {
      if (!this.app.ticker.started) {
        this.app.ticker.start();
      }
    } else if (this.app.ticker.started) {
      this.app.ticker.stop();
    }
  }

  private syncSnowParticleSprites(): void {
    if (this.snowParticles.length === 0) {
      return;
    }
    const windDx =
      Math.sin((this.windElapsedSec / 6) * Math.PI * 2) *
      (this.state.reducedMotion ? 3 : 10);
    for (const p of this.snowParticles) {
      const drawX =
        (((p.x + windDx * p.windFactor) % STAGE_LOGICAL_WIDTH) +
          STAGE_LOGICAL_WIDTH) %
        STAGE_LOGICAL_WIDTH;
      p.sprite.position.set(Math.round(drawX), Math.round(p.y));
    }
    this.presentDirty = true;
  }

  private onTick(ticker: Ticker): void {
    if (this.isDestroyed || !this.isInitialized || this.isContextLost) {
      return;
    }

    // One bad frame time would otherwise stop the clock for good.
    const dtMs = ticker.deltaMS > 0 ? Math.min(50, ticker.deltaMS) : 0;

    if (this.reportFps) {
      this.fpsAccumMs += dtMs;
      if (this.fpsAccumMs >= FPS_SAMPLE_MS) {
        this.fpsAccumMs = 0;
        const sampled = Math.round(ticker.FPS);
        if (sampled !== this.lastReportedFps) {
          this.lastReportedFps = sampled;
          this.state = { ...this.state, fps: sampled };
          this.emitState();
        }
      }
    }

    // Fixed 60 Hz deterministic simulation accumulator; visuals apply ONCE per rAF below.
    this.pendingSimVisualSample = null;
    this.pendingIdleFrame = null;
    this.simAccumMs += dtMs * this.debugTimeScale;
    this.hybridRenderer?.drainDestroyQueue();
    let steps = 0;
    while (this.simAccumMs >= FIXED_TICK_MS && steps < 4) {
      this.simAccumMs -= FIXED_TICK_MS;
      this.stepSimulationTick();
      steps += 1;
      if (this.isDestroyed || !this.isInitialized || this.isContextLost) {
        return;
      }
    }

    if (steps > 0 && this.snowParticles.length > 0) {
      this.syncSnowParticleSprites();
    }

    const pendingSample = this.pendingSimVisualSample as {
      readonly anim: ActiveStageAnimation;
      readonly sample: BackViewAnimationSample;
    } | null;
    const pendingIdle = this.pendingIdleFrame as number | null;
    this.pendingSimVisualSample = null;
    this.pendingIdleFrame = null;

    if (
      this.activeAnimation &&
      pendingSample &&
      pendingSample.anim === this.activeAnimation
    ) {
      this.applyClipVisuals(pendingSample.sample, this.activeAnimation);
    } else if (this.epilogue) {
      this.applyEpilogueVisuals(this.epilogue);
    } else if (!this.activeAnimation && pendingIdle !== null) {
      this.renderIdleFrame(pendingIdle);
    }

    if (this.presentDirty) {
      this.renderPresentPass();
      this.presentDirty = false;
    }
  }

  private stepSimulationTick(): void {
    this.simTickCount += 1;

    // 1. Ambient Christmas 3-layer deterministic snowfall simulation
    if (this.snowParticles.length > 0) {
      this.windElapsedSec += FIXED_TICK_SEC;
      const win = this.presentConfig.window;
      const winBottom = win.y + win.height;
      for (const p of this.snowParticles) {
        p.y += p.speedY * FIXED_TICK_SEC;
        if (p.y >= winBottom) {
          p.y -= win.height;
        }
      }
    }

    // 2. Active Celebration Epilogue tick (PB05b §C.2, ≤ 1000 ms after clip complete)
    if (!this.activeAnimation && this.epilogue) {
      const ep = this.epilogue;
      ep.elapsedMs += FIXED_TICK_MS;
      const celebActive = sampleCelebration(
        ep.plan,
        ep.elapsedMs,
        ep.slideBaseX ?? ep.frozenSample.striker.projected.screenX,
        this.state.reducedMotion,
        this.celebrationScratch
      );
      if (celebActive) {
        if (this.celebrationScratch.cueKey && this.celebrationScratch.cueId) {
          this.emitStageCueOnce(
            ep.emittedCueKeys,
            ep.animationId,
            this.celebrationScratch.cueKey,
            this.celebrationScratch.cueId
          );
        }
        if (this.celebrationScratch.confettiActive) {
          ep.confettiSpawnAccumMs += FIXED_TICK_MS;
          if (ep.confettiSpawnAccumMs >= 100) {
            ep.confettiSpawnAccumMs -= 100;
            this.spawnConfettiParticles();
          }
        }
        this.spawnCelebrationFirework(ep);
      }
      for (let i = this.fxParticles.length - 1; i >= 0; i -= 1) {
        const p = this.fxParticles[i]!;
        p.lifeMs += FIXED_TICK_MS;
        if (p.lifeMs >= p.maxLifeMs) {
          this.fxParticles.splice(i, 1);
          continue;
        }
        p.vy += p.gravity * FIXED_TICK_SEC;
        p.x += p.vx * FIXED_TICK_SEC;
        p.y += p.vy * FIXED_TICK_SEC;
      }
      for (let i = this.fireworkRings.length - 1; i >= 0; i -= 1) {
        const fw = this.fireworkRings[i]!;
        fw.elapsedMs += FIXED_TICK_MS;
        if (fw.elapsedMs >= fw.durationMs) {
          this.fireworkRings.splice(i, 1);
        }
      }
      this.stepSpriteFx();
      this.presentDirty = true;
      if (ep.elapsedMs >= ep.endMs) {
        this.epilogue = null;
        this.resetActorsToRest();
        this.state = {
          ...completeStageAnimation(this.state),
          phase: "idle",
        };
        this.emitState();
      }
      return;
    }

    // 2b. Idle breathing & goalie bounce when no animation is playing (12 fps held-step clock)
    if (!this.activeAnimation || !this.clipDirector) {
      if (this.simTickCount % HELD_STEP_TICKS === 0) {
        const reduced = this.state.reducedMotion;
        const idleFrame = reduced
          ? Math.floor(this.simTickCount / (HELD_STEP_TICKS * 4)) % 2
          : Math.floor(this.simTickCount / (HELD_STEP_TICKS * 2)) % 4;
        this.pendingIdleFrame = idleFrame;
      }
      return;
    }

    // 3. Active Back-View animation tick (all 15 goals + 3 misses)
    const anim = this.activeAnimation;
    const rigKind = this.getActiveRigKind();
    const timeline = getBackViewTimeline(anim.animationId, rigKind);
    const reduced = this.state.reducedMotion;
    anim.elapsedMs = Math.min(
      timeline.durationMs,
      anim.elapsedMs + FIXED_TICK_MS
    );

    const sample = this.clipDirector.sample(anim.elapsedMs);
    this.cameraState = sample.camera;

    // 3a. Parry beat (tap_in_rebound_poach)
    if (
      timeline.parry &&
      !anim.parryTriggered &&
      anim.elapsedMs >= timeline.parry.atMs
    ) {
      anim.parryTriggered = true;
      anim.squashTicksRemaining = 1;
      anim.squashKind = "v";
      if (sample.ball.projected.visible) {
        this.spawnSpriteFx(
          this.themeTextures?.postSpark ?? [],
          sample.ball.projected.screenX,
          sample.ball.projected.screenY,
          45
        );
      }
    }

    // 3a'. Silent dribble touches: each emitted ONCE from the sim clock (touch SFX, decision Q2).
    while (
      anim.touchesEmitted < timeline.touchesMs.length &&
      anim.elapsedMs >= timeline.touchesMs[anim.touchesEmitted]!
    ) {
      const touchAtMs = timeline.touchesMs[anim.touchesEmitted]!;
      anim.touchesEmitted += 1;
      this.onAnimationEvent?.({
        type: "touch",
        animationId: anim.animationId,
        touchAtMs,
      });
    }

    // 3b. Strike beat cues (emits contact callback/event ONCE at exact boot-to-ball contact for PB05 SFX sync!)
    if (!anim.contactTriggered && sample.strikeTriggered) {
      anim.contactTriggered = true;
      this.onContact?.({
        animationId: anim.animationId,
        contactAtMs: timeline.contactTimeMs,
      });
      this.onAnimationEvent?.({
        type: "contact",
        animationId: anim.animationId,
        contactAtMs: timeline.contactTimeMs,
      });
      anim.squashTicksRemaining = 1;
      anim.squashKind = "h";

      // §2.5.3 Boot-to-ball contact spark (7x7 4-ray star for 2 ticks + 6 debris in 120° fan toward goal)
      if (sample.ball.projected.visible) {
        const tierHex = getStageOutcomeHex(this.state.theme, anim.outcome);
        const tierColor = hexToNumber(tierHex);
        const cx = sample.ball.projected.screenX;
        const cy = sample.ball.projected.screenY;
        anim.contactSpark = {
          x: cx,
          y: cy,
          tierColor,
          ticksRemaining: 3, // stepFxParticles runs before render -> 2 visible ticks
          reducedMotion: reduced,
        };
        if (!reduced) {
          for (let i = 0; i < 6; i += 1) {
            // 120° fan pointing up-toward-goal (-150° to -30° in screen space)
            const ang = ((-150 + i * 24) * Math.PI) / 180;
            const speed = 42 + this.rng() * 48;
            this.fxParticles.push({
              x: cx,
              y: cy,
              vx: Math.cos(ang) * speed,
              vy: Math.sin(ang) * speed,
              gravity: 90,
              size: 1,
              color: i % 2 === 0 ? 0xffffff : tierColor,
              lifeMs: 0,
              maxLifeMs: 4 * FIXED_TICK_MS,
            });
          }
        }
      }

      // Winter ambient snow_puff at striker's boots on boot-ball contact
      if (
        this.state.theme === "christmas" &&
        this.themeTextures &&
        sample.striker.projected.visible
      ) {
        const puffFrames =
          sample.striker.projected.depthM > 14
            ? this.themeTextures.snowPuffSmall
            : this.themeTextures.snowPuff;
        this.spawnSpriteFx(
          puffFrames,
          sample.striker.projected.screenX + 6,
          sample.striker.projected.screenY - 2,
          55
        );
      }
    }

    // 3c. Impact beat cues (emitted ONCE at exact impactAtMs!)
    if (!anim.impactEmitted && sample.impactTriggered) {
      anim.impactEmitted = true;
      this.onAnimationEvent?.({
        type: "impact",
        animationId: anim.animationId,
      });

      anim.squashTicksRemaining = 1;
      anim.squashKind =
        sample.fxFlags.woodworkClang || anim.outcome === "miss" ? "v" : "h";

      const isGoal = GOAL_ANIMATIONS[anim.animationId].isGoal;
      anim.crowdReactRemainingMs =
        anim.outcome === "screamer" || anim.outcome === "half_field"
          ? 1200
          : isGoal
            ? 600
            : 300;
      // Only downward dip or static (never upward seam-breaking shift on backdrop!)
      anim.crowdReactDir = isGoal ? 1 : -1;

      const impactX = sample.ball.projected.visible
        ? sample.ball.projected.screenX
        : 320;
      const impactY = sample.ball.projected.visible
        ? sample.ball.projected.screenY
        : 205;

      // Woodwork clang spark & frame rattle
      if (sample.fxFlags.woodworkClang) {
        anim.woodworkRattleRemainingMs =
          anim.animationId === "screamer_30_yard_thunderbastard" ? 300 : 250;
        anim.woodworkRattleAxis =
          anim.animationId === "screamer_30_yard_thunderbastard" ? "y" : "x";
        if (this.themeTextures) {
          this.spawnSpriteFx(
            this.themeTextures.postSpark,
            impactX,
            impactY,
            50
          );
        }
      }

      // Impact sparks or reduced-motion static_burst
      if (sample.fxFlags.staticBurst) {
        this.spawnStaticBurst(impactX, impactY, anim.outcome);
      } else if (sample.fxFlags.sparkBurst) {
        this.spawnImpactSparks(impactX, impactY, anim.outcome);
      }

      // Seasonal Christmas special FX
      if (this.state.theme === "christmas") {
        if (sample.fxFlags.christmasSnowburst) {
          this.spawnSnowburst(impactX, impactY);
        }
        if (sample.fxFlags.christmasAuroraFlash) {
          anim.auroraFlashRemainingMs = 700;
        }
      }

      // Matchday LED pulse on Screamer & Half Field
      if (
        this.state.theme === "matchday" &&
        !reduced &&
        sample.fxFlags.ledPulse
      ) {
        anim.ledPulseElapsedMs = 0;
        if (this.ledPulseSprite && this.themeTextures) {
          this.ledPulseSprite.texture =
            anim.outcome === "half_field"
              ? this.themeTextures.ledPulseHalfField
              : this.themeTextures.ledPulseScreamer;
        }
      }
    }

    // 3d. Apply Back-View 3D damped-spring net impact (+ Winter net_snow_shake)
    if (!anim.netImpactApplied && sample.netImpactTriggered) {
      anim.netImpactApplied = true;
      applyBackViewNetImpact(
        this.netLattice,
        sample.netPreset,
        sample.netImpactPosition,
        sample.camera,
        reduced
      );
      if (
        this.state.theme === "christmas" &&
        sample.fxFlags.christmasNetSnowShake
      ) {
        this.spawnNetSnowShake(sample.camera);
      }
    }

    // 3e. Scheduled fireworks (Winter screamer +100/+500ms, Meteor +150/+550ms)
    if (!reduced && anim.impactEmitted) {
      const sinceImpact = anim.elapsedMs - timeline.impactAtMs;
      const isWinterScreamer =
        this.state.theme === "christmas" && anim.outcome === "screamer";
      const isMeteor = timeline.fireworks === true;
      if (isWinterScreamer || isMeteor) {
        const t1 = isMeteor ? 150 : 100;
        const t2 = isMeteor ? 550 : 500;
        if (anim.fireworksTriggeredCount === 0 && sinceImpact >= t1) {
          anim.fireworksTriggeredCount = 1;
          this.spawnFireworkRing(
            isMeteor && this.state.theme === "matchday",
            0
          );
          if (!isMeteor) this.bringLastFireworkIntoView();
        } else if (anim.fireworksTriggeredCount === 1 && sinceImpact >= t2) {
          anim.fireworksTriggeredCount = 2;
          this.spawnFireworkRing(
            isMeteor && this.state.theme === "matchday",
            1
          );
          if (!isMeteor) this.bringLastFireworkIntoView();
        }
      }
    }

    // 3f. Step 3D damped-spring net lattice (respecting slow-motion dilation)
    stepBackViewNetLattice(
      this.netLattice,
      FIXED_TICK_SEC * sample.netTimeScale
    );

    // 3h. Update Aurora flash, LED pulse, woodwork rattle, crowd reaction timers
    if (anim.auroraFlashRemainingMs > 0) {
      anim.auroraFlashRemainingMs = Math.max(
        0,
        anim.auroraFlashRemainingMs - FIXED_TICK_MS
      );
    }

    if (anim.ledPulseElapsedMs >= 0) {
      anim.ledPulseElapsedMs += FIXED_TICK_MS;
      if (anim.ledPulseElapsedMs >= 1000) {
        anim.ledPulseElapsedMs = -1;
      }
    }

    if (anim.woodworkRattleRemainingMs > 0) {
      anim.woodworkRattleRemainingMs = Math.max(
        0,
        anim.woodworkRattleRemainingMs - FIXED_TICK_MS
      );
    }

    if (anim.crowdReactRemainingMs > 0) {
      anim.crowdReactRemainingMs = Math.max(
        0,
        anim.crowdReactRemainingMs - FIXED_TICK_MS
      );
    }

    // 3i. Step particles & 3D trail ring buffer; emit PB05b gimmick/celebration cues & confetti
    sampleGimmicks(
      anim.gimmickPlan,
      anim.elapsedMs,
      sample.animClockMs,
      sample.camera.camZ,
      reduced,
      anim.cosmeticSeed,
      anim.forceCatCameo,
      anim.disableGimmicks,
      this.gimmickScratch
    );
    for (let i = 0; i < this.gimmickScratch.cueCount; i += 1) {
      const c = this.gimmickScratch.cues[i]!;
      this.emitStageCueOnce(anim.emittedCueKeys, anim.animationId, c.key, c.cueId);
    }
    // The underlying timeline continues its outward celebration run. The slide
    // owns lateral travel from the reaction cut through the epilogue, even in RM.
    if (
      anim.celebrationPlan?.id === "knee_slide" &&
      anim.slideBaseX === null &&
      anim.elapsedMs >= anim.celebrationPlan.startMs
    ) {
      anim.slideBaseX = sample.striker.projected.screenX;
      this.optionAStrikerCache?.getOrBuild(this.state.equippedRig, anim.slideBaseX > 320).getKneeSlideFrame("load");
    }
    const celebActive = sampleCelebration(
      anim.celebrationPlan,
      anim.elapsedMs,
      anim.slideBaseX ?? sample.striker.projected.screenX,
      reduced,
      this.celebrationScratch
    );
    // A scene (#13, #14) draws its own striker, so a signature slide throws nothing up here.
    if (this.celebrationScratch.emitSlideSpray && (anim.slideBaseX !== null || !this.sceneActive)) {
      this.emitSlideSpray(
        this.celebrationScratch,
        anim.slideBaseX ?? sample.striker.projected.screenX,
        sample.striker.projected.screenY,
        anim.slideSprayTickCounter++
      );
    }
    if (celebActive && this.celebrationScratch.cueKey && this.celebrationScratch.cueId) {
      this.emitStageCueOnce(
        anim.emittedCueKeys,
        anim.animationId,
        this.celebrationScratch.cueKey,
        this.celebrationScratch.cueId
      );
    }
    if (
      !reduced &&
      anim.contactTriggered &&
      anim.elapsedMs - timeline.contactTimeMs < FIXED_TICK_MS * 1.5 &&
      (anim.outcome === "outside_box" ||
        anim.outcome === "screamer" ||
        anim.outcome === "half_field")
    ) {
      anim.edgeFlashTicksRemaining = 1;
      anim.edgeFlashPending = true;
    } else if (celebActive && this.celebrationScratch.roarPeakPulse) {
      anim.edgeFlashTicksRemaining = 1;
      anim.edgeFlashPending = true;
    } else if (anim.edgeFlashTicksRemaining > 0) {
      anim.edgeFlashTicksRemaining -= 1;
    }
    if (
      this.gimmickScratch.confettiActive ||
      (celebActive && this.celebrationScratch.confettiActive)
    ) {
      anim.confettiSpawnAccumMs += FIXED_TICK_MS;
      if (anim.confettiSpawnAccumMs >= 100) {
        anim.confettiSpawnAccumMs -= 100;
        this.spawnConfettiParticles();
      }
    }
    if (celebActive) {
      this.spawnCelebrationFirework(anim);
    }
    if (
      !reduced &&
      this.gimmickScratch.fireworksEnabled &&
      anim.impactEmitted &&
      timeline.fireworks !== true
    ) {
      const sinceImpact = anim.elapsedMs - timeline.impactAtMs;
      if (anim.fireworksTriggeredCount === 0 && sinceImpact >= 150) {
        anim.fireworksTriggeredCount = 1;
        this.spawnFireworkRing(this.state.theme === "matchday", 0);
      } else if (anim.fireworksTriggeredCount === 1 && sinceImpact >= 330) {
        anim.fireworksTriggeredCount = 2;
        this.spawnFireworkRing(this.state.theme === "matchday", 1);
      }
    }

    this.stepFxParticles(anim, sample);
    this.pendingSimVisualSample = { anim, sample };

    // 3j. Complete at unchanged durationMs; enter PB05b celebration epilogue if needed (§C.2)
    if (sample.completed) {
      const completedId = anim.animationId;
      const completedOutcome = anim.outcome;
      const celebPlan = anim.celebrationPlan;
      const celebEndMs = celebPlan
        ? Math.min(timeline.durationMs + CELEBRATION_EPILOGUE_MAX_MS, celebrationEndMs(celebPlan))
        : 0;
      const needsEpilogue =
        celebPlan !== null && celebEndMs > timeline.durationMs + FIXED_TICK_MS;

      if (needsEpilogue && celebPlan) {
        const emittedCueKeys = anim.emittedCueKeys;
        const confettiSpawnAccumMs = anim.confettiSpawnAccumMs;
        this.activeAnimation = null;
        this.pendingSimVisualSample = null;
        if(this.sceneActive) this.applyAnimationSampleVisuals(sample,anim);
        this.epilogue = {
          animationId: completedId,
          outcome: completedOutcome,
          plan: celebPlan,
          elapsedMs: timeline.durationMs,
          endMs: celebEndMs,
          frozenSample: sample,
          emittedCueKeys,
          confettiSpawnAccumMs,
          celebrationFireworksFired: anim.celebrationFireworksFired,
          slideBaseX: anim.slideBaseX,
        };
        this.state = {
          ...completeStageAnimation(this.state),
          phase: "celebrating",
        };
        this.emitState();
      } else {
        this.resetActorsToRest();
        this.state = completeStageAnimation(this.state);
        this.emitState();
      }
      this.onAnimationEvent?.({
        type: "complete",
        animationId: completedId,
      });
    }
  }

  private resolveStrikerTexture(
    sample: BackViewAnimationSample,
    anim: ActiveStageAnimation
  ): Texture {
    const tex = this.strikerTextures;
    if (!tex) {
      return Texture.EMPTY;
    }
    const timeline = getBackViewTimeline(anim.animationId, this.getActiveRigKind());
    const pose = sample.striker.pose;
    const poseClockMs = sample.striker.poseClockMs;
    const reduced = this.state.reducedMotion;
    const mirrored = timeline.mirror === true;

    const pick = <T,>(normal: readonly T[], flip: readonly T[]): readonly T[] =>
      mirrored ? flip : normal;

    switch (pose) {
      case "idle": {
        if (reduced) {
          const idx = Math.floor(poseClockMs / 333) % 2 === 0 ? 0 : 2;
          return tex.idle[idx]!;
        }
        const idx = Math.floor(poseClockMs / 167) % tex.idle.length;
        return tex.idle[idx]!;
      }
      case "run": {
        const frames = pick(tex.run, tex.runMirrored);
        const idx = Math.floor(poseClockMs / 83) % frames.length;
        return frames[idx]!;
      }
      case "windup": {
        const frames = pick(tex.windup, tex.windupMirrored);
        return poseClockMs >= 83 ? frames[1]! : frames[0]!;
      }
      case "windup_hold": {
        const frames = pick(tex.windup, tex.windupMirrored);
        return frames[1]!;
      }
      case "strike": {
        const frames = pick(tex.strike, tex.strikeMirrored);
        return frames[0]!;
      }
      case "sidefoot": {
        const frames = pick(tex.sidefoot, tex.sidefootMirrored);
        return frames[0]!;
      }
      case "trivela": {
        const frames = pick(tex.trivela, tex.trivelaMirrored);
        return frames[0]!;
      }
      case "volley": {
        const frames = pick(tex.volley, tex.volleyMirrored);
        return frames[0]!;
      }
      case "rabona": {
        const frames = pick(tex.rabona, tex.rabonaMirrored);
        return frames[0]!;
      }
      case "chest_control":
        return poseClockMs >= 75 ? tex.chestControl[1]! : tex.chestControl[0]!;
      case "lean_back":
        return poseClockMs >= 80 ? tex.leanBack[1]! : tex.leanBack[0]!;
      case "header_dive": {
        const frames = pick(tex.headerDive, tex.headerDiveMirrored);
        return sample.strikeTriggered ? frames[1]! : frames[0]!;
      }
      case "acrobatic": {
        const frames = pick(tex.acrobatic, tex.acrobaticMirrored);
        if (sample.strikeTriggered) {
          return frames[3]!; // A3 contact (held through hit-stop)
        }
        if (poseClockMs < 74) return frames[0]!; // A0 load
        if (poseClockMs < 141) return frames[1]!; // A1 spring
        return frames[2]!; // A2 layout
      }
      case "strike_follow": {
        const settleTex = pick(tex.strike, tex.strikeMirrored)[2]!;
        switch (timeline.strikePose) {
          case "acrobatic": {
            const frames = pick(tex.acrobatic, tex.acrobaticMirrored);
            if (poseClockMs < 100) return frames[4]!; // A4 follow
            if (poseClockMs < 240) return frames[5]!; // A5 land
            return frames[6]!; // A6 rise
          }
          case "sidefoot": {
            const follow = pick(tex.sidefoot, tex.sidefootMirrored)[1]!;
            return poseClockMs < 168 ? follow : settleTex;
          }
          case "trivela": {
            const frames = pick(tex.trivela, tex.trivelaMirrored);
            return poseClockMs < 168 ? frames[1]! : frames[2]!;
          }
          case "rabona": {
            const follow = pick(tex.rabona, tex.rabonaMirrored)[1]!;
            return poseClockMs < 168 ? follow : settleTex;
          }
          case "volley": {
            const follow = pick(tex.volley, tex.volleyMirrored)[1]!;
            return poseClockMs < 168 ? follow : settleTex;
          }
          case "header_dive": {
            const frames = pick(tex.headerDive, tex.headerDiveMirrored);
            return poseClockMs < 168 ? frames[1]! : frames[2]!;
          }
          case "run": {
            const frames = pick(tex.run, tex.runMirrored);
            return frames[1]!;
          }
          default: {
            const frames = pick(tex.strike, tex.strikeMirrored);
            return poseClockMs < 168 ? frames[1]! : frames[2]!;
          }
        }
      }
      case "aura_charge": {
        const idx = reduced ? 0 : Math.floor(poseClockMs / 83) % tex.auraCharge.length;
        return tex.auraCharge[idx]!;
      }
      case "celebrate_rise":
        return poseClockMs >= 83 ? tex.celebrateRise[1]! : tex.celebrateRise[0]!;
      case "celebrate_run": {
        const idx = Math.floor(poseClockMs / 100) % tex.celebrateRun.length;
        return tex.celebrateRun[idx]!;
      }
      case "celebrate_front": {
        if (reduced) {
          return Math.floor(poseClockMs / 333) % 2 === 0
            ? tex.celebrateFront[0]!
            : tex.celebrateFront[3]!;
        }
        const idx = Math.floor(poseClockMs / 83) % tex.celebrateFront.length;
        return tex.celebrateFront[idx]!;
      }
      case "dejected_front": {
        if (poseClockMs < 100) return tex.dejectedFront[0]!;
        if (poseClockMs < 200) return tex.dejectedFront[1]!;
        return tex.dejectedFront[2]!;
      }
      case "walk_front": {
        if (reduced) {
          return Math.floor(poseClockMs / 250) % 2 === 0
            ? tex.walkFront[0]!
            : tex.walkFront[2]!;
        }
        const idx = Math.floor(poseClockMs / 100) % tex.walkFront.length;
        return tex.walkFront[idx]!;
      }
    }
  }

  private resolveStableKeeperBucket(
    scale: number,
    anim: ActiveStageAnimation
  ): KeeperSizeBucket {
    const candidate = selectKeeperSizeBucket(
      scale,
      anim.keeperBucket ?? undefined
    );
    if (anim.keeperBucket === null || candidate === anim.keeperBucket) {
      anim.keeperBucket = candidate;
      return candidate;
    }
    const prevIdx = KEEPER_SIZE_BUCKETS.indexOf(anim.keeperBucket);
    const nextIdx = KEEPER_SIZE_BUCKETS.indexOf(candidate);
    const dir = Math.sign(nextIdx - prevIdx);
    const isReversal =
      dir !== 0 &&
      anim.lastKeeperSwapDir !== 0 &&
      dir !== anim.lastKeeperSwapDir &&
      anim.elapsedMs - anim.lastKeeperSwapMs < 300;
    if (isReversal) {
      return anim.keeperBucket;
    }
    anim.keeperBucket = candidate;
    anim.lastKeeperSwapMs = anim.elapsedMs;
    anim.lastKeeperSwapDir = dir;
    return candidate;
  }

  private resolveKeeperTexture(
    bucket: KeeperSizeBucket,
    pose: KeeperPose,
    diveKind: "low" | "high",
    poseClockMs: number,
    diveLeft: boolean
  ): Texture {
    const k = this.themeTextures?.keeper?.byBucket[bucket];
    if (!k) {
      return Texture.EMPTY;
    }
    const reduced = this.state.reducedMotion;

    switch (pose) {
      case "ready": {
        if (reduced) {
          return Math.floor(poseClockMs / 333) % 2 === 0
            ? k.ready[0]!
            : k.ready[2]!;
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
        // Alternate stretch <-> stretchReach every 167ms so no airborne frame exceeds 250ms (§2.7)
        return Math.floor((poseClockMs - 83) / 167) % 2 === 0
          ? frames[1]!
          : frames[2]!;
      }
      case "dive_high": {
        const frames = diveLeft ? k.diveHighLeft : k.diveHighRight;
        if (poseClockMs < 83) return frames[0]!;
        return Math.floor((poseClockMs - 83) / 167) % 2 === 0
          ? frames[1]!
          : frames[2]!;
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

  private resolveBallTexture(
    sample: BackViewAnimationSample,
    anim: ActiveStageAnimation
  ): Texture {
    if (sample.ball.pinnedToBoot) {
      anim.ballSizePx = sample.ball.sizePx;
    } else if (sample.ball.projected.visible) {
      // The clip lenses size the ball with the shared 0.81 gain (C1b boxes assume it).
      anim.ballSizePx = selectBallSizePx(
        sample.ball.projected.scale * HYBRID_BALL_SCALE_GAIN,
        anim.ballSizePx
      );
    }

    const lod = this.themeTextures?.ball.bySize[anim.ballSizePx];
    if (!lod) {
      return Texture.EMPTY;
    }

    // Far buckets: readable ball art (outline + white core + panel), same footprint.
    if (anim.ballSizePx === 5 || anim.ballSizePx === 7) {
      return this.resolveHybridFarBallTexture(sample, anim, anim.ballSizePx, lod.glowPink);
    }

    if (anim.squashTicksRemaining > 0) {
      anim.squashTicksRemaining -= 1;
      if (anim.squashKind === "h") {
        return lod.squashH;
      }
      if (anim.squashKind === "v") {
        return lod.squashV;
      }
    }

    if (
      anim.animationId === "outside_box_dipping_knuckleball" &&
      sample.phase === "flight"
    ) {
      return Math.floor(this.simTickCount / 6) % 2 === 0
        ? lod.knuckleA
        : lod.knuckleB;
    }

    if (
      anim.animationId === "half_field_halfway_meteor_strike" &&
      sample.fxFlags.chargeAura
    ) {
      return lod.glowPink;
    }

    const frameIdx = sample.ball.spinStep % lod.roll.length;
    return lod.roll[frameIdx]!;
  }

  /** Far-bucket ball frame; same squash clock and variant precedence as the near buckets. */
  private resolveHybridFarBallTexture(
    sample: BackViewAnimationSample,
    anim: ActiveStageAnimation,
    sizePx: 5 | 7,
    glowPink: Texture
  ): Texture {
    const far = this.getHybridFarBall()[sizePx];
    // Buckets below 9 have no squash art: roll[0] shows while the squash clock runs.
    if (anim.squashTicksRemaining > 0) {
      anim.squashTicksRemaining -= 1;
      return far.roll[0]!;
    }
    if (anim.animationId === "outside_box_dipping_knuckleball" && sample.phase === "flight") {
      return Math.floor(this.simTickCount / 6) % 2 === 0 ? far.knuckleA : far.knuckleB;
    }
    if (anim.animationId === "half_field_halfway_meteor_strike" && sample.fxFlags.chargeAura) {
      return glowPink;
    }
    return far.roll[sample.ball.spinStep % far.roll.length]!;
  }

  private applyHostActors(sample:BackViewAnimationSample,anim:ActiveStageAnimation):void {
    const cam=sample.camera;
    const reduced=this.state.reducedMotion;
    const timeline = getBackViewTimeline(anim.animationId, this.getActiveRigKind());
    // 5. Striker (Option A 2D Keyframe Sprite Sheets with Shared Lift + 33ms 2-tone flash + wrap tail!)
    let strikerMeta = undefined;
    let optAirLiftPx = 0;
    let optImpactFlashActive = false;
    let smallStrikerDrawn = false;
    const rigKind = this.getActiveRigKind();

    if (this.strikerSprite && this.optionAStrikerCache && this.optionAAtlas) {
      this.strikerSprite.visible = sample.striker.visible;
      if (this.strikerWrapTailSprite) {
        this.strikerWrapTailSprite.visible = false;
      }
      if (sample.striker.visible) {
        const solvedLifts = solveOptionAAirborneContactLifts(
          this.optionAAtlas.manifest,
          rigKind
        );
        const baseSel = selectOptionAFrame(anim.animationId, anim.elapsedMs, {
          rigKind,
          reducedMotion: reduced,
          headerContactLiftM: solvedLifts.headerContactLiftM,
          bicycleContactLiftM: solvedLifts.bicycleContactLiftM,
        });
        // PB05c: striker lead-in (#9: no chest trap before the chipped half volley).
        const optSel = this.clipDirector?.strikerFrame(anim.animationId, anim.elapsedMs, baseSel) ?? baseSel;
        optAirLiftPx = optSel.liftPx;
        optImpactFlashActive = optSel.impactFlash;

        // PB05c S8: #3 draws the native small striker (no sheet: the 116 px art as before).
        const smallFrame = this.clipDirector?.smallStrikerFrame(anim.animationId, sample.animClockMs) ?? null;
        const smallSet = smallFrame && this.optionAStrikerCache.getOrBuildSmall(this.state.equippedRig);
        smallStrikerDrawn = Boolean(smallSet);
        if (smallFrame && smallSet) {
          this.strikerSprite.texture = smallSet.getFrame(smallFrame);
          this.strikerSprite.anchor.set(smallSet.ax / smallSet.cell, smallSet.ay / smallSet.cell);
        } else {
          const texSet = this.optionAStrikerCache.getOrBuild(
            this.state.equippedRig,
            optSel.mirror
          );
          this.strikerSprite.texture = optSel.impactFlash
            ? texSet.getImpactFlashTexture(optSel.frameId)
            : texSet.getFrame(optSel.frameId);
          this.strikerSprite.anchor.set(
            texSet.ax / texSet.cell,
            texSet.ay / texSet.cell
          );
        }
        this.strikerSprite.scale.set(1, 1);
        this.strikerSprite.position.set(
          sample.striker.projected.screenX,
          sample.striker.projected.screenY - optSel.liftPx
        );

        // Fixed-palette wrap ribbon overlay (TAIL / TAIL⇄, spec §4.1)
        if (
          this.strikerWrapTailSprite &&
          this.optionAWrapTail &&
          optSel.wrapTail?.active
        ) {
          const bodyMeta =
            rigKind === "bear"
              ? this.optionAAtlas.manifest.bear
              : this.optionAAtlas.manifest.striker;
          const contactPt = bodyMeta.frames[optSel.contactFrameId].contact;
          const rawDx = contactPt ? contactPt.cx - bodyMeta.ax : 18;
          const rawDy = contactPt ? contactPt.cy - bodyMeta.ay : -12;
          const pivotDx = optSel.mirror ? -rawDx : rawDx;
          const tailAsset =
            optSel.wrapTail.radius <= 16
              ? this.optionAWrapTail.finesse
              : optSel.wrapTail.mirrored !== optSel.mirror
                ? this.optionAWrapTail.mirrored
                : this.optionAWrapTail.normal;
          const tailW = tailAsset.texture.width || 96;
          const tailH = tailAsset.texture.height || 96;
          this.strikerWrapTailSprite.texture = tailAsset.texture;
          this.strikerWrapTailSprite.anchor.set(
            tailAsset.anchorX / tailW,
            tailAsset.anchorY / tailH
          );
          this.strikerWrapTailSprite.scale.set(1, 1);
          this.strikerWrapTailSprite.position.set(
            sample.striker.projected.screenX + pivotDx,
            sample.striker.projected.screenY - optSel.liftPx + rawDy
          );
          this.strikerWrapTailSprite.visible = true;
        }
      }
    } else if (this.strikerSprite && this.strikerTextures) {
      this.strikerSprite.visible = sample.striker.visible;
      if (sample.striker.visible) {
        const strikerTex = this.resolveStrikerTexture(sample, anim);
        strikerMeta = this.strikerTextures.frameMeta.get(strikerTex);
        this.strikerSprite.texture = strikerTex;
        this.strikerSprite.anchor.set(
          this.strikerTextures.anchorX / this.strikerTextures.cellWidth,
          this.strikerTextures.anchorY / this.strikerTextures.cellHeight
        );
        this.strikerSprite.scale.set(1, 1);
        this.strikerSprite.position.set(
          sample.striker.projected.screenX,
          sample.striker.projected.screenY
        );

        // §2.5.3 Kick swoosh arc detection (fallback cutout rig only)
        const curBoot = strikerMeta?.kickBoot
          ? {
              x: sample.striker.projected.screenX + strikerMeta.kickBoot.dx,
              y: sample.striker.projected.screenY + strikerMeta.kickBoot.dy,
            }
          : null;
        const curPose = sample.striker.pose;
        const prevPose = anim.lastStrikerPoseForSwoosh;
        const tierColor = hexToNumber(
          getStageOutcomeHex(this.state.theme, anim.outcome)
        );
        const bowDir = timeline.mirror ? -1 : 1;

        if (curBoot && anim.lastKickBootScreen && prevPose !== null) {
          const isContactEntry =
            prevPose !== curPose &&
            (curPose === "strike" ||
              curPose === "sidefoot" ||
              curPose === "trivela" ||
              curPose === "volley" ||
              curPose === "rabona");
          const isFollowEntry =
            prevPose !== curPose &&
            curPose === "strike_follow" &&
            timeline.strikePose !== "acrobatic";

          let isAcrobaticArc = false;
          if (timeline.strikePose === "acrobatic") {
            const acroFrames = timeline.mirror
              ? this.strikerTextures.acrobaticMirrored
              : this.strikerTextures.acrobatic;
            const acroIdx = acroFrames.indexOf(strikerTex);
            if (
              acroIdx >= 3 &&
              acroIdx <= 4 &&
              anim.lastAcrobaticIdx >= 2 &&
              acroIdx !== anim.lastAcrobaticIdx
            ) {
              isAcrobaticArc = true;
            }
            if (acroIdx >= 0) anim.lastAcrobaticIdx = acroIdx;
          }

          if (isContactEntry || isFollowEntry || isAcrobaticArc) {
            anim.swooshes.push({
              x0: anim.lastKickBootScreen.x,
              y0: anim.lastKickBootScreen.y,
              x1: curBoot.x,
              y1: curBoot.y,
              bowDir,
              tierColor,
              ticksRemaining: reduced ? 1 : 3,
              reducedMotion: reduced,
            });
          }
        }
        anim.lastStrikerPoseForSwoosh = curPose;
        if (curBoot) {
          anim.lastKickBootScreen = curBoot;
        }
      }
    }
    if (this.strikerShadowSprite && this.themeTextures) {
      this.strikerShadowSprite.visible = sample.striker.visible;
      if (sample.striker.visible) {
        const airPx = this.optionAStrikerCache
          ? optAirLiftPx
          : (strikerMeta?.airOffsetPx ?? 0);
        const shadowIdx = airPx >= 12 ? 2 : airPx >= 4 ? 1 : 0;
        const shadows =
          rigKind === "bear"
            ? this.themeTextures.strikerShadowsBear
            : this.themeTextures.strikerShadowsHuman;
        this.strikerShadowSprite.texture = smallStrikerDrawn
          ? this.themeTextures.strikerShadowsSmall[rigKind === "bear" ? "bear" : "striker"]
          : shadows[shadowIdx]!;
        this.strikerShadowSprite.position.set(
          sample.striker.projected.screenX + (strikerMeta?.groundContactDx ?? 0),
          sample.striker.projected.screenY
        );
      }
    }

    // 6. Goalkeeper (Option A 6-bucket front-facing sprite sheet, strict scale (1, 1), ground shadow at yM=0!)
    const keeperVis = sample.keeper.projected.visible;
    const keeperBucket = keeperVis
      ? this.resolveStableKeeperBucket(sample.keeper.projected.scale, anim)
      : (anim.keeperBucket ?? 30);
    const keeperShadowSet = this.themeTextures?.keeperShadows.byBucket[keeperBucket];
    const keeperSet = this.themeTextures?.keeper?.byBucket[keeperBucket];
    const optKeeperBucket = this.optionAKeeperAtlas?.byBucket[keeperBucket];
    // §E.4: side comes from the current phase's direction of travel (back post shuffles left, dives right).
    const diveLeft = sample.keeper.side === "l";

    if (this.keeperSprite && optKeeperBucket) {
      this.keeperSprite.visible = keeperVis;
      if (keeperVis) {
        const { frameId, bobY } = selectOptionAKeeperFrame(sample.keeper, keeperBucket);
        const tex =
          optKeeperBucket.frames[frameId] ?? optKeeperBucket.frames.ready_0;
        if (tex) {
          this.keeperSprite.texture = tex;
          this.keeperSprite.anchor.set(
            optKeeperBucket.meta.ax / optKeeperBucket.meta.cellW,
            optKeeperBucket.meta.ay / optKeeperBucket.meta.cellH
          );
          this.keeperSprite.scale.set(1, 1);
          this.keeperSprite.position.set(
            sample.keeper.projected.screenX,
            sample.keeper.projected.screenY + bobY
          );
        }
      }
    } else if (this.keeperSprite && keeperSet) {
      this.keeperSprite.visible = keeperVis;
      if (keeperVis) {
        this.keeperSprite.texture = this.resolveKeeperTexture(
          keeperBucket,
          sample.keeper.pose,
          sample.keeper.diveKind,
          sample.keeper.poseClockMs,
          diveLeft
        );
        this.keeperSprite.anchor.set(
          0.5,
          keeperSet.spec.feetY / keeperSet.spec.cellH
        );
        this.keeperSprite.scale.set(1, 1);
        this.keeperSprite.position.set(
          sample.keeper.projected.screenX,
          sample.keeper.projected.screenY
        );
      }
    }
    if (this.keeperShadowSprite && keeperShadowSet) {
      const keeperGroundProj = projectPitch(
        {
          xM: sample.keeper.position.xM,
          yM: 0,
          zM: sample.keeper.position.zM,
        },
        cam
      );
      this.keeperShadowSprite.scale.set(1);
      this.keeperShadowSprite.visible = keeperVis && keeperGroundProj.visible;
      if (keeperVis && keeperGroundProj.visible) {
        const ky = sample.keeper.position.yM;
        this.keeperShadowSprite.texture =
          ky < 0.15
            ? keeperShadowSet.shadow
            : ky < 0.5
              ? keeperShadowSet.shadowMid
              : keeperShadowSet.shadowSmall;
        this.keeperShadowSprite.position.set(
          keeperGroundProj.screenX,
          keeperGroundProj.screenY
        );
      }
    }

    // 7. Ball (discrete 16/12/9/7/5 px LOD, strict scale (1, 1), sorted behind front posts when zM < 0!)
    const ballBehindGoal = sample.ball.position.zM < 0;
    this.setBallBehindGoal(ballBehindGoal);

    if (this.ballSprite) {
      this.ballSprite.visible = sample.ball.visible;
      if (sample.ball.visible) {
        this.ballSprite.texture = this.resolveBallTexture(sample, anim);
        this.ballSprite.scale.set(1, 1);
        this.ballSprite.position.set(
          sample.ball.projected.screenX,
          sample.ball.projected.screenY
        );
        this.ballSprite.zIndex = Math.round(sample.ball.position.zM * 100) * 10 + 1;
      }
    }

    if (this.ballShadowSprite && this.themeTextures) {
      const groundProj = projectPitch(
        { xM: sample.ball.position.xM, yM: 0, zM: sample.ball.position.zM },
        cam
      );
      const win = this.presentConfig.window;
      const showShadow =
        sample.ball.visible &&
        groundProj.visible &&
        groundProj.screenY >= cam.horizonY &&
        groundProj.screenY < win.y + win.height &&
        sample.ball.position.yM < 6;
      this.ballShadowSprite.visible = showShadow;
      if (showShadow) {
        const elev = Math.max(0, sample.ball.position.yM);
        const shadowSize: BallSizePx =
          elev > 3.5
            ? 5
            : elev > 1.8
              ? 7
              : anim.ballSizePx;
        this.ballShadowSprite.texture =
          this.themeTextures.ball.bySize[shadowSize].shadow;
        this.ballShadowSprite.position.set(
          groundProj.screenX,
          groundProj.screenY
        );
      }
    }

    // 8. Impact frame (2-tone silhouette flash on Bicycle & Meteor strike)
    if (this.impactFrameOverlay) {
      this.impactFrameOverlay.clear();
      if (sample.fxFlags.impactFrame && !reduced) {
        const tierNum = hexToNumber(
          getStageOutcomeHex(this.state.theme, anim.outcome)
        );
        const win = this.presentConfig.window;
        this.impactFrameOverlay
          .rect(win.x, win.y, win.width, win.height)
          .fill({
            color: hexToNumber(MATCHDAY_RAMPS.night_sky[0]),
            alpha: 0.72,
          });
        this.impactFrameOverlay.visible = true;
        if (this.strikerSprite) {
          // Keep Option A 2-tone flash sprite untinted so its exact #FAFAE0/#FF7A2F/#0E1528 pixels stay crisp!
          this.strikerSprite.tint = optImpactFlashActive ? 0xffffff : tierNum;
        }
        if (this.ballSprite) this.ballSprite.tint = tierNum;
      } else {
        this.impactFrameOverlay.visible = false;
        if (this.strikerSprite) this.strikerSprite.tint = 0xffffff;
        if (this.ballSprite) this.ballSprite.tint = 0xffffff;
      }
    }

  }

  private applyAnimationSampleVisuals(
    sample: BackViewAnimationSample,
    anim: ActiveStageAnimation
  ): void {
    const reduced = this.state.reducedMotion;
    const cam = sample.camera;

    // 1. Backdrop downward-only integer parallax (0/1/2 px) + subtle seam-safe crowd pulse
    if (this.backdropSprite) {
      const crowdDip =
        anim.crowdReactRemainingMs > 0 &&
        anim.crowdReactDir < 0 &&
        (reduced || Math.floor(this.simTickCount / 6) % 2 === 0)
          ? 1
          : 0;
      this.backdropSprite.position.set(
        0,
        Math.min(2, cam.backdropOffsetY + crowdDip)
      );
    }

    // 2. Woodwork rattle offset (strictly ±1 px integer)
    let rattleX = 0;
    let rattleY = 0;
    if (anim.woodworkRattleRemainingMs > 0 && !reduced) {
      const offset = Math.floor(this.simTickCount / 2) % 2 === 0 ? 1 : -1;
      if (anim.woodworkRattleAxis === "x") rattleX = offset;
      else rattleY = offset;
    }

    // 3. Dynamically re-project 3D pitch stripes/lines & 3D goalpost/net!
    this.syncDynamicPitchAndGoal(cam, rattleX, rattleY, false);

    // 4. Camera trauma² shake & integer 2x Rabona impact punch-in on worldContainer
    if (this.worldContainer) {
      if (cam.zoom === 2 && !reduced && sample.ball.projected.visible) {
        const win = this.presentConfig.window;
        const bx = sample.ball.projected.screenX;
        const by = sample.ball.projected.screenY;
        const centerX = win.x + win.width / 2;
        const centerY = win.y + win.height / 2;
        const offsetX =
          Math.round(centerX - bx * 2) + cam.shakeOffsetX * 2;
        const offsetY =
          Math.round(centerY - by * 2) + cam.shakeOffsetY * 2;
        this.worldContainer.scale.set(2, 2);
        this.worldContainer.position.set(offsetX, offsetY);
      } else {
        this.worldContainer.scale.set(1, 1);
        this.worldContainer.position.set(
          Math.round(cam.shakeOffsetX),
          Math.round(cam.shakeOffsetY)
        );
      }
    }

    if (this.sceneActive) {
      if (this.impactFrameOverlay) this.impactFrameOverlay.visible = false;
      for (const sprite of [
        this.strikerSprite,
        this.strikerShadowSprite,
        this.strikerWrapTailSprite,
        this.keeperSprite,
        this.keeperShadowSprite,
        this.ballSprite,
        this.ballShadowSprite,
      ]) {
        if (sprite) sprite.visible = false;
      }
    } else {
      this.applyHostActors(sample, anim);
    }

    // 8b. Sync sleigh, aurora flash, and LED pulse sprites once per rAF
    this.placeSleigh(anim.outcome, anim.celebrationPlan, anim.elapsedMs);
    if (this.auroraFlashSprite) {
      const left = anim.auroraFlashRemainingMs;
      this.auroraFlashSprite.visible = left > 0;
      if (left > 0) {
        this.auroraFlashSprite.y = this.presentConfig.window.y + AURORA_FLASH_BELOW_WINDOW_TOP;
        this.auroraFlashSprite.alpha = left > 600 || left < 120 ? 0.2 : left < 260 ? 0.35 : 0.5;
      }
    }
    if (this.ledPulseSprite) {
      const pulseOn =
        anim.ledPulseElapsedMs >= 0 &&
        ((anim.ledPulseElapsedMs >= 0 && anim.ledPulseElapsedMs < 250) ||
          (anim.ledPulseElapsedMs >= 500 && anim.ledPulseElapsedMs < 750));
      this.ledPulseSprite.visible = pulseOn;
      if (pulseOn) {
        this.ledPulseSprite.y = 162 + cam.backdropOffsetY;
      }
    }

    // 8c. PB05b NPC Gimmicks, Generic Tiered Celebrations & Contact Edge Flash
    this.applyGimmickAndCelebrationVisuals(sample, anim);

    // 9. Cinema Letterbox bars (from sample.letterboxPx)
    this.renderLetterboxBars(sample);

    // 10. Re-project 3D trails & render particles / charge aura / lightning / fireworks
    this.renderWorldAndScreenFx(sample, anim);
    this.presentDirty = true;
  }

  private applyGimmickAndCelebrationVisuals(
    sample: BackViewAnimationSample,
    anim: ActiveStageAnimation
  ): void {
    const atlas = this.gimmickAtlas;
    const cam = sample.camera;
    const reduced = this.state.reducedMotion;

    const scene=this.sceneActive;

    // 1. Sample & render NPC gimmicks (Tier 3–5 + Stadium Cat)
    sampleGimmicks(
      anim.gimmickPlan,
      anim.elapsedMs,
      sample.animClockMs,
      cam.camZ,
      reduced,
      anim.cosmeticSeed,
      anim.forceCatCameo,
      anim.disableGimmicks,
      this.gimmickScratch
    );

    for (const s of this.npcBehindSprites) s.visible = false;
    for (const s of this.npcOnPitchSprites) s.visible = false;
    for (const s of this.npcShadowSprites) s.visible = false;
    for (const s of this.npcFaceSprites.values()) s.visible = false;
    for (const s of this.propSprites) s.visible = false;
    for (const s of this.iconSprites) s.visible = false;

    if (this.keeperSprite) {
      this.keeperSprite.zIndex = Math.round(sample.keeper.position.zM * 100) * 10;
    }

    if (atlas) {
      let behindIdx = 0;
      let onPitchIdx = 0;
      let iconIdx = 0;
      let shadowIdx = 0;
      const win = this.presentConfig.window;
      const world = this.worldContainer;
      const windowBottom = (win.y + win.height - (world?.y ?? 0)) / (world?.scale.y ?? 1);

      for (let i = 0; i < this.gimmickScratch.actorCount; i += 1) {
        const actor = this.gimmickScratch.actors[i]!;
        if (!actor.active) continue;
        // The director draws (or retires, D3) on-pitch humans. Left for the host: people behind
        // the goal (cameraman, photographers), pigeons, the drone and the cat.
        if (scene ? actor.role !== "cat" : hybridOwnsGimmickActor(actor)) continue;
        const spot = scene ? this.clipDirector?.catSpot : undefined;
        const actorX = spot ? actor.xM - STADIUM_CAT_SEAT_X_M + spot.x : actor.xM;
        const actorZ = spot ? spot.z : actor.zM;
        const proj = projectPitch(
          { xM: actorX, yM: actor.yM, zM: actorZ },
          cam
        );
        if (!proj.visible) continue;

        const isFixed = isNpcFixedSizePose(actor.pose);
        const { bucket, drawScale } = isFixed
          ? { bucket: 20 as const, drawScale: 1 }
          : resolveProductionNpcLod(proj.scale, anim.npcBuckets[i] ?? null, sample.isFreezeFrame);
        anim.npcBuckets[i] = isFixed ? null : bucket;
        // These people have no shirt numbers. Only the body may be resampled.
        const split = !isFixed && bucket >= 44 ? this.npcFaces?.get(actor, bucket) : null;
        const entry = split ?? (isFixed
          ? atlas.getNpcFixedTexture(actor.pose, { pxPerM: proj.scale })
          : atlas.getNpcTexture(actor.pose, bucket, { skinToneIdx: actor.skinToneIdx }));
        // The cat keeps its fixed texture. At the dolly end it reads at native size,
        // while hold-wide needs a 4 px minimum to keep the ears and legs visible.
        const cat = actor.role === "cat";
        const rect = cat
          ? hybridSpriteRect(proj.screenX, proj.screenY, entry.anchorX * entry.texture.width,
              entry.texture.height, entry.texture.width, entry.texture.height,
              Math.min(1, Math.max(4, proj.scale * 0.36) / entry.texture.height))
          : productionNpcRect(proj, entry, actor.mirror, drawScale);

        const top = rect.y - (actor.icon ? atlas.icons[actor.icon][0].height + 3 : 0);
        if (!isFixed && shouldCullProductionNpc(proj, top, windowBottom)) continue;

        const sprite = actor.behindGoal
          ? this.npcBehindSprites[behindIdx++]
          : this.npcOnPitchSprites[onPitchIdx++];
        if (!sprite) continue;

        sprite.texture = entry.texture;
        sprite.anchor.set(0, 0);
        sprite.scale.set((actor.mirror ? -rect.w : rect.w) / entry.texture.width, rect.h / entry.texture.height);
        sprite.position.set(actor.mirror ? rect.x + rect.w : rect.x, rect.y);
        sprite.zIndex = Math.round(actorZ * 100) * 10;
        sprite.visible = true;

        // Paired siblings share a sort key so an overlapping player hides both layers.
        const face = this.npcFaceSprites.get(sprite);
        if (face) {
          face.zIndex = sprite.zIndex;
          if (split?.face) placeNpcFace(face, sprite, split.face);
        }

        // Ground contact shadow on shadowsLayer for grounded / hopping NPCs (never floating)
        if (
          this.themeTextures &&
          actor.role !== "pigeon" &&
          actor.role !== "drone" &&
          shadowIdx < this.npcShadowSprites.length
        ) {
          const groundProj = projectPitch(
            { xM: actorX, yM: 0, zM: actorZ },
            cam
          );
          if (groundProj.visible) {
            const shadowSet = this.themeTextures.keeperShadows.byBucket[bucket];
            const shSprite = this.npcShadowSprites[shadowIdx++]!;
            shSprite.texture =
              actor.yM < 0.12
                ? shadowSet.shadow
                : actor.yM < 0.4
                  ? shadowSet.shadowMid
                  : shadowSet.shadowSmall;
            shSprite.scale.set(cat ? rect.w * 0.65 / shSprite.texture.width : drawScale);
            shSprite.position.set(groundProj.screenX, groundProj.screenY);
            shSprite.visible = true;
          }
        }

        if (actor.icon && iconIdx < this.iconSprites.length) {
          const iconSprite = this.iconSprites[iconIdx++]!;
          const pair = atlas.icons[actor.icon];
          const phase = Math.floor(actor.iconElapsedMs / 100) % 2 === 0 ? 0 : 1;
          iconSprite.texture = pair[phase];
          iconSprite.scale.set(1, 1);
          iconSprite.position.set(
            proj.screenX,
            rect.y - 3
          );
          iconSprite.zIndex = Math.round(actor.zM * 100) * 10 + 2;
          iconSprite.visible = true;
        }
      }

      for (let i = 0; i < this.gimmickScratch.propCount; i += 1) {
        const prop = this.gimmickScratch.props[i]!;
        if (scene || !prop.active) continue;
        const sprite = this.propSprites[i];
        if (!sprite) continue;
        const proj = projectPitch(
          { xM: prop.xM, yM: prop.yM, zM: prop.zM },
          cam
        );
        if (!proj.visible) continue;
        sprite.texture = atlas.props[prop.kind][prop.frame];
        // 12 px cells include the transparent margin around the 10 px bottle / 8 px card.
        // Keep a four-pixel cell at distance so the edge-on yellow card survives nearest.
        const metres = prop.kind === "bottle" ? 0.36 : 0.24;
        const size = prop.kind !== "flash_glint"
          ? Math.min(12, Math.max(4, Math.round(proj.scale * metres))) : 12;
        sprite.scale.set(size / 12);
        sprite.position.set(proj.screenX, proj.screenY);
        sprite.zIndex = Math.round(prop.zM * 100) * 10 + 1;
        sprite.visible = true;
      }

      // Keeper override (Off-His-Line lob / Wind Blast meteor) — perspective bucketed!
      const kOv = this.gimmickScratch.keeperOverride;
      if (!scene && kOv.active && this.keeperSprite) {
        this.setKeeperInNet(kOv.inNet);
        const kProj = projectPitch(kOv.position, cam);
        if (kProj.visible) {
          const { bucket: kBucket, drawScale: keeperScale } = resolveHybridKeeperLod(kProj.scale);
          const kEntry = atlas.getKeeperGimmickTexture(kOv.pose, kBucket, true);
          this.keeperSprite.texture = kEntry.texture;
          this.keeperSprite.anchor.set(kEntry.anchorX, kEntry.anchorY);
          this.keeperSprite.scale.set(keeperScale);
          this.keeperSprite.position.set(kProj.screenX, kProj.screenY);
          this.keeperSprite.zIndex = Math.round(kOv.position.zM * 100) * 10;
          this.keeperSprite.visible = true;

          // The net also holds the trail and is not sortable. Order only this pair,
          // leaving the trail underneath and the host layer unchanged for other clips.
          const net = this.ballBehindGoalLayer;
          const ball = this.ballSprite;
          if (kOv.inNet && net && ball?.parent === net) {
            const ballIndex = net.getChildIndex(ball);
            const keeperIndex = net.getChildIndex(this.keeperSprite);
            if ((ballIndex > keeperIndex) !== (ball.zIndex > this.keeperSprite.zIndex)) {
              net.swapChildren(ball, this.keeperSprite);
            }
          }

          // Sync keeper contact shadow to overridden keeper position
          if (this.keeperShadowSprite && this.themeTextures) {
            const kGround = projectPitch(
              { xM: kOv.position.xM, yM: 0, zM: kOv.position.zM },
              cam
            );
            this.keeperShadowSprite.scale.set(keeperScale);
            this.keeperShadowSprite.visible = kGround.visible;
            if (kGround.visible) {
              const shadowSet = this.themeTextures.keeperShadows.byBucket[kBucket];
              this.keeperShadowSprite.texture =
                kOv.position.yM < 0.15
                  ? shadowSet.shadow
                  : kOv.position.yM < 0.5
                    ? shadowSet.shadowMid
                    : shadowSet.shadowSmall;
              this.keeperShadowSprite.position.set(
                kGround.screenX,
                kGround.screenY
              );
            }
          }

          if (kOv.icon && iconIdx < this.iconSprites.length) {
            const iconSprite = this.iconSprites[iconIdx++]!;
            const pair = atlas.icons[kOv.icon];
            const phase = Math.floor(kOv.iconElapsedMs / 100) % 2 === 0 ? 0 : 1;
            iconSprite.texture = pair[phase];
            iconSprite.scale.set(1, 1);
            iconSprite.position.set(
              kProj.screenX,
              kProj.screenY - Math.round(kEntry.headTopOffsetPx * keeperScale) - 3
            );
            iconSprite.zIndex = Math.round(kOv.position.zM * 100) * 10 + 2;
            iconSprite.visible = true;
          }
        }
      } else {
        this.setKeeperInNet(false);
      }

      // KEEPER CAM cut-in (Tier 5 Lob) — bucket 44 + 3-step horizontal wipe mask
      if (this.keeperCamContainer && this.keeperCamKeeperSprite) {
        const kc = this.gimmickScratch.keeperCam;
        this.keeperCamContainer.visible = !scene && kc.active;
        if (!scene && kc.active) {
          if (this.keeperCamMask && this.keeperCamLastWipeStep !== kc.wipeStep) {
            this.keeperCamLastWipeStep = kc.wipeStep;
            const wipeW = kc.wipeStep === 1 ? 40 : kc.wipeStep === 2 ? 80 : 120;
            this.keeperCamMask.clear().rect(0, 0, wipeW, 76).fill(0xffffff);
          }
          const camEntry = atlas.getKeeperGimmickTexture(kc.keeperPose, 44);
          this.keeperCamKeeperSprite.texture = camEntry.texture;
          this.keeperCamKeeperSprite.anchor.set(camEntry.anchorX, camEntry.anchorY);
          if (this.keeperCamIconSprite) {
            this.keeperCamIconSprite.visible = kc.showPanicIcon;
            if (kc.showPanicIcon) {
              this.keeperCamIconSprite.texture = atlas.icons.double_bang[0];
            }
          }
        }
      }

      // Tier 3 reaction LED override ("TOP BINS!" / "WHAT A HIT!")
      if (this.ledPulseSprite && this.gimmickScratch.ledOverrideText) {
        this.ledPulseSprite.texture =
          this.gimmickScratch.ledOverrideText === "TOP BINS!"
            ? atlas.ledTopBins
            : atlas.ledWhatAHit;
        const pulseWindow = anim.elapsedMs - getBackViewTimeline(anim.animationId, this.getActiveRigKind()).impactAtMs;
        const showLed =
          reduced
            ? pulseWindow >= 0 && pulseWindow < 750
            : (pulseWindow >= 0 && pulseWindow < 250) ||
              (pulseWindow >= 500 && pulseWindow < 750);
        this.ledPulseSprite.visible = showLed;
        if (showLed) {
          this.ledPulseSprite.y = 162 + cam.backdropOffsetY;
        }
      }
    }

    // 2. Generic Tiered Celebration overlay on striker + Tier 4 2x smash zoom (§C.3)
    const celebActive = sampleCelebration(
      anim.celebrationPlan,
      anim.elapsedMs,
      anim.slideBaseX ?? sample.striker.projected.screenX,
      reduced,
      this.celebrationScratch
    );
    if (!this.sceneActive && celebActive && this.strikerSprite && this.optionAStrikerCache) {
      const c = this.celebrationScratch;
      const sx = this.applyCelebrationStrikerPose(
        c,
        anim.slideBaseX ?? sample.striker.projected.screenX,
        sample.striker.projected.screenY,
        cam.shakeOffsetX,
        cam.shakeOffsetY,
        false
      );

      if (c.emitLandingDust && atlas && !reduced) {
        this.spawnSpriteFx(
          atlas.dustPuff,
          sx,
          sample.striker.projected.screenY - 2,
          34
        );
      }

    }

    // 3. Contact / Roar 2px tier-colored edge flash around PB05a fit window (§A.6.4)
    if (this.edgeFlashGraphics) {
      this.edgeFlashGraphics.clear();
      const flash = anim.edgeFlashTicksRemaining > 0 || anim.edgeFlashPending;
      anim.edgeFlashPending = false;
      if (flash && !reduced) {
        const win = this.presentConfig.window;
        const col = hexToNumber(
          getStageOutcomeHex(this.state.theme, anim.outcome)
        );
        this.edgeFlashGraphics
          .rect(win.x, win.y, win.width, 2)
          .rect(win.x, win.y + win.height - 2, win.width, 2)
          .rect(win.x, win.y, 2, win.height)
          .rect(win.x + win.width - 2, win.y, 2, win.height)
          .fill(col);
      }
    }
  }

  /** Fixed ticks so skipped renders and lab seeks leave the same two trails. */
  private emitSlideSpray(c: CelebrationSample, baseX: number, groundY: number, tick: number): void {
    if (tick % 2 !== 0) return;
    const body = this.getActiveRigKind() === "bear" ? "bear" : "striker";
    const knees = c.kneeSlideFrame
      ? this.optionAAtlas?.manifest.kneeSlide?.[body][c.kneeSlideFrame].knees
      : c.signatureFrame && BODY_SLIDE_CONTACTS_PX;
    if (!knees) return;
    const winter = this.state.theme === "christmas";
    const ramp = winter ? CHRISTMAS_RAMPS.xmas_snow_pitch : MATCHDAY_RAMPS.turf;
    const x = baseX + Math.round(c.lateralOffsetM * KNEE_SLIDE_PX_PER_M);
    // The first contact throws the largest clumps. Let the last few fall as the knees stop.
    const strength = Math.max(0, 1 - tick / 25);
    for (const knee of knees) {
      for (let i = 0; i < Math.ceil(3 * strength) && this.fxParticles.length < 160; i++) {
        const speedY = 34 + strength * (52 + this.rng() * 84);
        const gravity = 720;
        this.fxParticles.push({
          x: x + (c.mirror ? -1 - knee : knee),
          y: groundY + 2,
          vx: -c.travelDir * (24 + strength * (55 + this.rng() * 105)),
          vy: -speedY,
          gravity,
          size: i === 0 && strength > 0.55 ? 3 : 2,
          color: hexToNumber(ramp[i === 0 ? 5 : i === 1 ? 1 : winter ? 4 : 2]),
          lifeMs: 0,
          maxLifeMs: Math.min(300, 2000 * speedY / gravity),
        });
      }
    }
  }

  /**
   * Shared striker pose for generic celebrations, in-clip and in the epilogue (PB05b §C.3).
   * Always leaves the striker and its shadow visible, binds through `getFrame` (never
   * `Texture.EMPTY`), and applies the Tier 4 integer 2x smash zoom on the striker chest.
   * `resetZoomWhenIdle` resets the world zoom on non-smash beats (epilogue: no camera owns it).
   * Returns the striker's screen x.
   */
  private applyCelebrationStrikerPose(
    c: CelebrationSample,
    baseScreenX: number,
    groundScreenY: number,
    shakeX: number,
    shakeY: number,
    resetZoomWhenIdle: boolean
  ): number {
    const reduced = this.state.reducedMotion;
    const liftPx = Math.round(c.liftM * 52);
    const slideDxPx = Math.round(c.lateralOffsetM * KNEE_SLIDE_PX_PER_M);
    const sx = baseScreenX + slideDxPx;

    if (this.strikerSprite && this.optionAStrikerCache) {
      const texSet = this.optionAStrikerCache.getOrBuild(
        this.state.equippedRig,
        c.mirror
      );
      const flip = c.backflipFrame === null ? undefined : texSet.getBackflipFrame(c.backflipFrame);
      const slide = c.kneeSlideFrame ? texSet.getKneeSlideFrame(c.kneeSlideFrame) : undefined;
      const signature = c.signatureFrame ? texSet.getSignatureFrame(c.signatureFrame, c.signatureFace) : undefined;
      const own = signature ?? slide ?? flip;
      this.strikerSprite.texture = own ?? texSet.getFrame(c.frameId);
      this.clipDirector?.celebrationFrame(own ? null : c.frameId, c.mirror);
      this.strikerSprite.anchor.set(
        texSet.ax / texSet.cell,
        texSet.ay / texSet.cell
      );
      this.strikerSprite.scale.set(1, 1);
      this.strikerSprite.position.set(sx, groundScreenY - liftPx);
      this.strikerSprite.visible = true;
    }

    if (this.strikerShadowSprite && this.themeTextures) {
      const shadows =
        this.getActiveRigKind() === "bear"
          ? this.themeTextures.strikerShadowsBear
          : this.themeTextures.strikerShadowsHuman;
      const shadowIdx = liftPx >= 12 ? 2 : liftPx >= 4 ? 1 : 0;
      this.strikerShadowSprite.texture =
        c.wideShadow && shadowIdx === 0 ? this.themeTextures.strikerShadowWide : shadows[shadowIdx]!;
      this.strikerShadowSprite.position.set(sx, groundScreenY);
      this.strikerShadowSprite.visible = true;
    }

    if (this.worldContainer) {
      if (c.smashZoom && !reduced) {
        const win = this.presentConfig.window;
        const centerX = win.x + win.width / 2;
        const centerY = win.y + win.height / 2;
        const chestY = groundScreenY - 70;
        this.worldContainer.scale.set(2, 2);
        this.worldContainer.position.set(
          Math.round(centerX - sx * 2) + shakeX * 2,
          Math.round(centerY - chestY * 2) + shakeY * 2
        );
      } else if (resetZoomWhenIdle) {
        this.worldContainer.scale.set(1, 1);
        this.worldContainer.position.set(0, 0);
      }
    }
    return sx;
  }

  private applyEpilogueVisuals(ep: CelebrationEpilogueState): void {
    const reduced = this.state.reducedMotion;
    const sample = ep.frozenSample;
    const celebActive = sampleCelebration(
      ep.plan,
      ep.elapsedMs,
      ep.slideBaseX ?? sample.striker.projected.screenX,
      reduced,
      this.celebrationScratch
    );
    if (!this.sceneActive && celebActive && this.strikerSprite && this.optionAStrikerCache) {
      if (this.strikerWrapTailSprite) {
        this.strikerWrapTailSprite.visible = false;
      }
      // The clip's camera is over: no shake, and the 2x smash zoom is either re-applied for
      // this beat or reset, never left stale from the last clip tick.
      this.applyCelebrationStrikerPose(
        this.celebrationScratch,
        ep.slideBaseX ?? sample.striker.projected.screenX,
        sample.striker.projected.screenY,
        0,
        0,
        true
      );
    }
    // Hybrid clips keep their lens, pitch and squad through the epilogue: the squad plays its
    // post beats (mates celebrate, rivals slump) on the frozen clip camera.
    this.applyDirectorExtras(sample, ep.elapsedMs);
    this.placeSleigh(ep.outcome, ep.plan, ep.elapsedMs);

    // The clip's last picture of the particles stays behind in the world layer: they are drawn in
    // the screen layer from here on.
    this.worldFxGraphics?.clear();

    // Render active confetti particles & fireworks during epilogue
    if (this.screenFxGraphics) {
      this.screenFxGraphics.clear();
      for (const p of this.fxParticles) {
        this.screenFxGraphics
          .rect(Math.round(p.x), Math.round(p.y), p.size, p.size)
          .fill(p.color);
      }
      for (const fw of this.fireworkRings) {
        const progress = Math.min(1, fw.elapsedMs / fw.durationMs);
        const radius = Math.round(4 + progress * 24);
        const count = 8;
        for (let i = 0; i < count; i += 1) {
          const a = (i / count) * Math.PI * 2;
          const px = Math.round(fw.x + Math.cos(a) * radius);
          const py = Math.round(fw.y + Math.sin(a) * radius);
          this.screenFxGraphics
            .rect(px, py, 2, 2)
            .fill(i % 2 === 0 ? fw.colorPrimary : fw.colorSecondary);
        }
      }
    }
    this.presentDirty = true;
  }

  private renderLetterboxBars(sample: BackViewAnimationSample): void {
    const g = this.letterboxGraphics;
    if (!g) {
      return;
    }
    g.clear();
    const barH = sample.letterboxPx;
    if (barH <= 0) {
      return;
    }
    const win = this.presentConfig.window;
    const barColor = hexToNumber(getStageBackgroundHex(this.state.theme));
    g.rect(win.x, win.y, win.width, barH).fill(barColor);
    g.rect(win.x, win.y + win.height - barH, win.width, barH).fill(barColor);
  }

  private stepFxParticles(
    anim: ActiveStageAnimation,
    sample: BackViewAnimationSample
  ): void {
    const reduced = this.state.reducedMotion;

    // 1. Store ball trail samples in 3D pitch metres so trails stay glued through dollies (§2.11)
    if (
      sample.ball.visible &&
      sample.ball.trailIntensity > 0 &&
      sample.ball.trailStyle !== "none" &&
      !sample.isFreezeFrame
    ) {
      anim.trailTickCounter += 1;
      const stride = sample.ball.trailStyle === "chalk_streak" ? 2 : 1;
      if (anim.trailTickCounter % stride === 0) {
        const maxLen = this.getMaxTrailSamples(sample.ball.trailStyle, reduced);
        anim.trailPoints3D.unshift({ ...sample.ball.position });
        if (anim.trailPoints3D.length > maxLen) {
          anim.trailPoints3D.length = maxLen;
        }

        // Blaze falling 1px pixel embers
        if (
          sample.ball.trailStyle === "blaze" &&
          !reduced &&
          anim.trailTickCounter % 2 === 0 &&
          sample.ball.projected.visible
        ) {
          this.fxParticles.push({
            x:
              sample.ball.projected.screenX +
              Math.round((this.rng() - 0.5) * 6),
            y:
              sample.ball.projected.screenY +
              Math.round((this.rng() - 0.5) * 4),
            vx: (this.rng() - 0.5) * 28,
            vy: 14 + this.rng() * 18,
            gravity: 130,
            size: 1,
            color: hexToNumber(
              this.rng() < 0.5
                ? MATCHDAY_RAMPS.floodlight_beam[2]
                : "#FF7A2F"
            ),
            lifeMs: 0,
            maxLifeMs: 280,
          });
        }
      }
    } else if (
      sample.ball.trailIntensity <= 0 &&
      anim.trailPoints3D.length > 0
    ) {
      anim.trailPoints3D.pop();
    }

    // 2. Step screen-space pixel particles
    for (let i = this.fxParticles.length - 1; i >= 0; i -= 1) {
      const p = this.fxParticles[i]!;
      p.lifeMs += FIXED_TICK_MS;
      if (p.lifeMs >= p.maxLifeMs) {
        this.fxParticles.splice(i, 1);
        continue;
      }
      if (!p.isStatic) {
        p.vy += p.gravity * FIXED_TICK_SEC;
        p.x += p.vx * FIXED_TICK_SEC;
        p.y += p.vy * FIXED_TICK_SEC;
      }
    }

    // 3. Step sky firework rings
    for (let i = this.fireworkRings.length - 1; i >= 0; i -= 1) {
      const fw = this.fireworkRings[i]!;
      fw.elapsedMs += FIXED_TICK_MS;
      if (fw.elapsedMs >= fw.durationMs) {
        this.fireworkRings.splice(i, 1);
      }
    }

    // 4. Step sprite FX instances (snow_puff, post_spark)
    this.stepSpriteFx();

    // 5. Step kick swoosh arcs & boot-ball impact spark lifetimes
    for (let i = anim.swooshes.length - 1; i >= 0; i -= 1) {
      const sw = anim.swooshes[i]!;
      sw.ticksRemaining -= 1;
      if (sw.ticksRemaining <= 0) {
        anim.swooshes.splice(i, 1);
      }
    }
    if (anim.contactSpark) {
      anim.contactSpark.ticksRemaining -= 1;
      if (anim.contactSpark.ticksRemaining <= 0) {
        anim.contactSpark = null;
      }
    }
  }

  /** The ball's no-draw zone this frame, or null when no free ball is on screen. */
  private ballExclusion(sample: BackViewAnimationSample, anim: ActiveStageAnimation): ScreenRect | null {
    if (!sample.ball.visible || !sample.ball.projected.visible) return null;
    return ballExclusionRect(sample.ball.projected.screenX, sample.ball.projected.screenY, anim.ballSizePx);
  }

  /**
   * Ball trail, re-projected from its 3D ring buffer every frame and split across the goal plane.
   * Rules (hybridBallLook.ts): never on the ball, never wider or brighter than its core, desaturated and shorter
   * with depth, far dots only on strong curls. Comet sparkles and meteor lightning only near the camera.
   */
  private drawBallTrail(
    sample: BackViewAnimationSample,
    anim: ActiveStageAnimation,
    style: Exclude<TrailStyle, "none">,
    zone: ScreenRect | null,
    trailBehind: Graphics,
    trailFront: Graphics,
    wg: Graphics
  ): void {
    const reduced = this.state.reducedMotion;
    const theme = this.state.theme;
    const cam = sample.camera;
    const trail3D = anim.trailPoints3D;
    const sizePx = anim.ballSizePx;
    if (sizePx <= 7 && zone) {
      const dots = this.clipDirector?.curlTrailAt(sample, anim.elapsedMs, zone);
      if (dots) {
        const ink = hexToNumber(curlTrailHex(theme));
        for (const dot of dots) trailFront.rect(dot.x, dot.y, dot.w, dot.h).fill(ink);
        return;
      }
    }
    const flourish = hybridFlourishAllowed(sizePx);
    const glint = style === "krillion_comet" && flourish
      ? hexToNumber(hybridTrailHex("#FAFAE0", theme, sizePx)) : 0;
    let headScreen: { x: number; y: number } | null = null;
    let tailScreen: { x: number; y: number } | null = null;

    for (let i = 0; i < trail3D.length; i += 1) {
      const pt3D = trail3D[i]!;
      const proj = projectPitch(pt3D, cam);
      if (!proj.visible) continue;
      const stamp = hybridTrailStamp(style, theme, sizePx, i, trail3D.length, proj.screenX, proj.screenY, zone);
      if (!stamp) continue;
      const targetG = pt3D.zM < 0 ? trailBehind : trailFront;
      targetG.rect(stamp.x, stamp.y, stamp.w, stamp.h).fill(hexToNumber(stamp.hex));
      if (!headScreen) headScreen = { x: proj.screenX, y: proj.screenY };
      tailScreen = { x: proj.screenX, y: proj.screenY };

      if (style === "krillion_comet" && flourish) {
        if (stamp.w >= 3) {
          const core = { x: proj.screenX - 1, y: proj.screenY - 1, w: 2, h: 2 };
          if (!zone || !rectsOverlap(core, zone)) targetG.rect(core.x, core.y, 2, 2).fill(glint);
        }
        if (!reduced && i > 0 && i % 5 === 0) {
          const spx = proj.screenX + (i % 10 === 0 ? -4 : 4);
          const spy = proj.screenY + (i % 10 === 0 ? -4 : 4);
          const sparkle = { x: spx - 1, y: spy - 1, w: 3, h: 3 };
          if (!zone || !rectsOverlap(sparkle, zone)) {
            targetG.rect(spx - 1, spy, 3, 1).fill(glint);
            targetG.rect(spx, spy - 1, 1, 3).fill(glint);
          }
        }
      }
    }

    // Meteor lightning starts at the first drawn trail stamp (outside the ball zone), near buckets only.
    if (sample.ball.hasLightning && !reduced && flourish && headScreen && tailScreen && trail3D.length >= 4) {
      const variant = Math.floor(this.simTickCount / 4) % 2;
      const boltCol = hexToNumber("#FAFAE0");
      const glowCol = hexToNumber("#FF8AE2");
      const dx = tailScreen.x - headScreen.x;
      const dy = tailScreen.y - headScreen.y;
      const jitter = variant === 0 ? [5, -6, 6, -4] : [-5, 6, -5, 4];
      let px = headScreen.x;
      let py = headScreen.y;
      for (let seg = 1; seg <= 4; seg += 1) {
        const t = seg / 4;
        const nx = Math.round(headScreen.x + dx * t + jitter[seg - 1]!);
        const ny = Math.round(headScreen.y + dy * t + (seg % 2 === 0 ? -3 : 3));
        this.drawPixelSteppedLine(wg, px, py, nx, ny, glowCol, 2);
        this.drawPixelSteppedLine(wg, px, py, nx, ny, boltCol, 1);
        px = nx;
        py = ny;
      }
    }
  }

  private getMaxTrailSamples(style: TrailStyle, reduced: boolean): number {
    if (reduced) {
      return style === "none" ? 0 : 3;
    }
    switch (style) {
      case "none":
        return 0;
      case "chalk_streak":
        return 4;
      case "cyan_ribbon":
      case "grey_ribbon":
        return 7;
      case "blaze":
        return 11;
      case "krillion_comet":
        return 15;
    }
  }

  private renderWorldAndScreenFx(
    sample: BackViewAnimationSample,
    anim: ActiveStageAnimation
  ): void {
    const wg = this.worldFxGraphics;
    const sg = this.screenFxGraphics;
    const trailBehind = this.ballTrailBehindGraphics;
    const trailFront = this.ballTrailFrontGraphics;
    if (!wg || !sg || !trailBehind || !trailFront) {
      return;
    }
    wg.clear();
    sg.clear();
    trailBehind.clear();
    trailFront.clear();

    // 1. Charge aura rings on Halfway Meteor Strike
    if (!this.sceneActive && sample.fxFlags.chargeAura && sample.striker.visible) {
      const cx = sample.striker.projected.screenX;
      const cy = sample.striker.projected.screenY - 48;
      const step = Math.floor(this.simTickCount / 4) % 3;
      const radius = 16 + step * 10;
      const ringCol = hexToNumber("#FF5FC8");
      const coreCol = hexToNumber("#FAFAE0");
      for (let a = 0; a < 24; a += 1) {
        const ang = (a / 24) * Math.PI * 2;
        const px = Math.round(cx + Math.cos(ang) * radius);
        const py = Math.round(cy + Math.sin(ang) * radius * 0.8);
        wg.rect(px, py, 2, 2).fill(a % 4 === 0 ? coreCol : ringCol);
      }
    }

    // 2. Banded pixel trail re-projected from 3D every frame (split across goal plane!)
    const trail3D = anim.trailPoints3D;
    const style = sample.ball.trailStyle;
    // The trail and flight FX never touch the ball (see hybridBallLook.ts).
    const ballZone = this.ballExclusion(sample, anim);

    if (trail3D.length > 0 && style !== "none") {
      this.drawBallTrail(sample, anim, style, ballZone, trailBehind, trailFront, wg);
    }

    // 3. World pixel particles (sparks, embers, net_snow_shake, snowburst, static_burst)
    // In flight: embers spawned on the ball (blaze, ±3 px) wait until they fall clear of it.
    const flightZone = sample.phase === "flight" ? ballZone : null;
    for (const p of this.fxParticles) {
      if (flightZone && rectsOverlap({ x: Math.round(p.x), y: Math.round(p.y), w: p.size, h: p.size }, flightZone)) {
        continue;
      }
      wg.rect(Math.round(p.x), Math.round(p.y), p.size, p.size).fill(p.color);
    }

    // 3b. Kick swoosh crescent arcs (§2.5.3: 2-px crescent bowed 6px away from centreline)
    for (const sw of anim.swooshes) {
      const midX = (sw.x0 + sw.x1) / 2 + sw.bowDir * 6;
      const midY = (sw.y0 + sw.y1) / 2 + 2;
      const steps = Math.max(8, Math.ceil(Math.hypot(sw.x1 - sw.x0, sw.y1 - sw.y0)));
      for (let i = 0; i <= steps; i += 1) {
        const t = i / steps;
        const omt = 1 - t;
        const px = Math.round(omt * omt * sw.x0 + 2 * omt * t * midX + t * t * sw.x1);
        const py = Math.round(omt * omt * sw.y0 + 2 * omt * t * midY + t * t * sw.y1);
        // 1px dithered tail on the first third of the arc
        if (t < 0.35) {
          if (i % 2 === 0) {
            wg.rect(px, py, 1, 1).fill(sw.tierColor);
          }
          continue;
        }
        // White core #F4F8FF + outer pixel in tier colour
        wg.rect(px, py, 1, 1).fill(0xf4f8ff);
        wg.rect(px + sw.bowDir, py, 1, 1).fill(sw.tierColor);
      }
    }

    // 3c. Boot-ball contact spark (§2.5.3: 7x7 four-ray pixel star, core only in reduced motion)
    if (anim.contactSpark) {
      const sp = anim.contactSpark;
      const sx = Math.round(sp.x);
      const sy = Math.round(sp.y);
      wg.rect(sx, sy, 1, 1).fill(0xffffff);
      if (!sp.reducedMotion) {
        // Horizontal & vertical 3-px rays -> crisp 7x7 four-ray pixel star
        wg.rect(sx - 3, sy, 2, 1).fill(sp.tierColor);
        wg.rect(sx + 2, sy, 2, 1).fill(sp.tierColor);
        wg.rect(sx, sy - 3, 1, 2).fill(sp.tierColor);
        wg.rect(sx, sy + 2, 1, 2).fill(sp.tierColor);
        wg.rect(sx - 1, sy, 3, 1).fill(0xffffff);
        wg.rect(sx, sy - 1, 1, 3).fill(0xffffff);
      }
    }

    // 4. Sky firework rings (screen-space y 30..70, 5 held steps)
    for (const fw of this.fireworkRings) {
      const step = Math.min(4, Math.floor((fw.elapsedMs / fw.durationMs) * 5));
      const radius = 12 + step * 2.5;
      for (let i = 0; i < 16; i += 1) {
        const angle = (i / 16) * Math.PI * 2;
        const px = Math.round(fw.x + Math.cos(angle) * radius);
        const py = Math.round(fw.y + Math.sin(angle) * radius);
        const col = i % 2 === 0 ? fw.colorPrimary : fw.colorSecondary;
        const sz = step < 3 ? 2 : 1;
        sg.rect(px, py, sz, sz).fill(col);
      }
    }
  }

  private drawPixelSteppedLine(
    g: Graphics,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    color: number,
    size: number
  ): void {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    const stride = Math.max(1, size);
    for (let i = 0; i <= steps; i += stride) {
      const t = steps === 0 ? 0 : i / steps;
      const px = Math.round(x0 + (x1 - x0) * t);
      const py = Math.round(y0 + (y1 - y0) * t);
      g.rect(px, py, size, size).fill(color);
    }
  }

  private stepSpriteFx(): void {
    for (let i = this.spriteFxInstances.length - 1; i >= 0; i -= 1) {
      const fx = this.spriteFxInstances[i]!;
      fx.elapsedMs += FIXED_TICK_MS;
      const frameIdx = Math.floor(fx.elapsedMs / fx.frameDurationMs);
      if (frameIdx >= fx.frames.length) {
        fx.sprite.parent?.removeChild(fx.sprite);
        fx.sprite.destroy();
        this.spriteFxInstances.splice(i, 1);
      } else {
        fx.sprite.texture = fx.frames[frameIdx]!;
      }
    }
  }

  private spawnSpriteFx(
    frames: readonly Texture[],
    screenX: number,
    screenY: number,
    frameDurationMs: number
  ): void {
    if (!this.worldFxSprites || frames.length === 0) {
      return;
    }
    const sprite = new Sprite(frames[0]!);
    sprite.anchor.set(0.5, 0.5);
    sprite.position.set(Math.round(screenX), Math.round(screenY));
    this.worldFxSprites.addChild(sprite);
    this.spriteFxInstances.push({
      sprite,
      frames,
      elapsedMs: 0,
      frameDurationMs,
    });
  }

  private spawnImpactSparks(
    screenX: number,
    screenY: number,
    outcome: GoalOutcome
  ): void {
    const tierCol = hexToNumber(getStageOutcomeHex(this.state.theme, outcome));
    const accentCol = hexToNumber(
      this.state.theme === "christmas" ? "#FDF4B9" : "#FAFAE0"
    );
    const count =
      outcome === "half_field"
        ? 30
        : outcome === "screamer"
          ? 24
          : outcome === "outside_box"
            ? 16
            : outcome === "miss"
              ? 10
              : 12;

    for (let i = 0; i < count; i += 1) {
      const ang = this.rng() * Math.PI * 2;
      const speed = 42 + this.rng() * 110;
      this.fxParticles.push({
        x: screenX,
        y: screenY,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed - 35,
        gravity: 210,
        size: i % 3 === 0 ? 1 : 2,
        color: i % 3 === 0 ? accentCol : tierCol,
        lifeMs: 0,
        maxLifeMs: 420 + this.rng() * 320,
      });
    }
  }

  private spawnStaticBurst(
    screenX: number,
    screenY: number,
    outcome: GoalOutcome
  ): void {
    const tierCol = hexToNumber(getStageOutcomeHex(this.state.theme, outcome));
    const accentCol = hexToNumber("#FAFAE0");
    for (let i = 0; i < 16; i += 1) {
      const ang = (i / 16) * Math.PI * 2;
      const dist = 12 + (i % 2) * 10;
      this.fxParticles.push({
        x: Math.round(screenX + Math.cos(ang) * dist),
        y: Math.round(screenY + Math.sin(ang) * dist),
        vx: 0,
        vy: 0,
        gravity: 0,
        size: i % 2 === 0 ? 3 : 2,
        color: i % 2 === 0 ? tierCol : accentCol,
        lifeMs: 0,
        maxLifeMs: 600,
        isStatic: true,
      });
    }
  }

  private spawnNetSnowShake(cam: BackViewCamera): void {
    // 16 flakes falling from projected crossbar & roof nodes, gravity 240 px/s², 600ms (§2.11)
    const snow = CHRISTMAS_RAMPS.xmas_snowflake;
    const leftBar = projectPitch(
      { xM: -GOAL_HALF_WIDTH_M, yM: GOAL_HEIGHT_M, zM: 0 },
      cam
    );
    const rightBar = projectPitch(
      { xM: GOAL_HALF_WIDTH_M, yM: GOAL_HEIGHT_M, zM: 0 },
      cam
    );
    const minX = leftBar.visible ? leftBar.screenX : 260;
    const spanX =
      leftBar.visible && rightBar.visible
        ? Math.max(20, rightBar.screenX - leftBar.screenX)
        : 120;
    const barY = leftBar.visible ? leftBar.screenY : 183;

    for (let i = 0; i < 16; i += 1) {
      this.fxParticles.push({
        x: minX + Math.round(this.rng() * spanX),
        y: barY + Math.round(this.rng() * 8),
        vx: (this.rng() - 0.5) * 24,
        vy: 8 + this.rng() * 20,
        gravity: 240,
        size: i % 2 === 0 ? 2 : 1,
        color: hexToNumber(snow[1 + (i % 2)]!),
        lifeMs: 0,
        maxLifeMs: 600,
      });
    }
  }

  private spawnSnowburst(screenX: number, screenY: number): void {
    const snow = CHRISTMAS_RAMPS.xmas_snowflake;
    for (let i = 0; i < 28; i += 1) {
      const ang = this.rng() * Math.PI * 2;
      const speed = 60 + this.rng() * 80;
      this.fxParticles.push({
        x: screenX,
        y: screenY,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed - 40,
        gravity: 240,
        size: i % 2 === 0 ? 2 : 1,
        color: hexToNumber(snow[1 + (i % 2)]!),
        lifeMs: 0,
        maxLifeMs: 600,
      });
    }
  }

  /** Each slot of the celebration volley stays open for more than one tick and bursts once. */
  private spawnCelebrationFirework(run: { celebrationFireworksFired: number }): void {
    const slot = this.celebrationScratch.fireworkSlot;
    if (slot < 0 || this.state.reducedMotion || (run.celebrationFireworksFired & (1 << slot)) !== 0) {
      return;
    }
    run.celebrationFireworksFired |= 1 << slot;
    this.spawnFireworkRing(this.state.theme === "matchday", (slot % 2) as 0 | 1);
    this.bringLastFireworkIntoView();
  }

  /** Top of the boards behind the goal through the clip's lens; null without one. */
  private boardsTopY(): number | null {
    const camera = this.clipDirector?.currentCamera;
    return camera ? projectPitch({ xM: 0, yM: 1, zM: 0 }, camera).screenY : null;
  }

  /**
   * Santa crosses the visible window once while the scorer celebrates: just under the score bar,
   * where a phone sees him too. Views that show only grass there go without him.
   */
  private placeSleigh(outcome: GoalOutcome, plan: CelebrationPlan | null, elapsedMs: number): void {
    const sprite = this.sleighSprite;
    if (!sprite) return;
    const win = this.presentConfig.window;
    const top = win.y + SLEIGH_BELOW_WINDOW_TOP;
    const u = plan ? (elapsedMs - plan.startMs) / plan.durationMs : -1;
    const boards = this.boardsTopY();
    sprite.visible =
      this.state.theme === "christmas" && !this.state.reducedMotion && outcome === "half_field" &&
      u >= 0 && u < 1 && boards !== null && top < boards;
    if (!sprite.visible) return;
    const beat = Math.floor(elapsedMs / 100) % 2;
    const frames = this.themeTextures?.sleigh;
    if (frames) sprite.texture = frames[beat]!;
    sprite.position.set(
      Math.round(win.x + win.width - u * (win.width + sprite.width)),
      top + Math.round(Math.sin(elapsedMs / 240) * 2)
    );
  }

  /**
   * The rings' own spots lie behind the score bar, and beside the picture on a phone. Bring the
   * newest one into view, over the stands: never lower than the boards, where it would cover the players.
   */
  private bringLastFireworkIntoView(): void {
    const ring = this.fireworkRings.at(-1);
    const boardsTopY = this.boardsTopY();
    if (!ring || boardsTopY === null) {
      return;
    }
    const win = this.presentConfig.window;
    this.fireworkRings[this.fireworkRings.length - 1] = {
      ...ring,
      x: Math.max(win.x + 30, Math.min(win.x + win.width - 30, ring.x)),
      y: Math.max(ring.y, Math.min(win.y + 54, boardsTopY - 14)),
    };
  }

  private spawnFireworkRing(matchdayPink: boolean, idx: 0 | 1): void {
    const x = idx === 0 ? 186 : 454;
    const y = idx === 0 ? 44 : 56;
    const primary = matchdayPink
      ? "#FF5FC8"
      : CHRISTMAS_RAMPS.xmas_fairy_crimson[0];
    const secondary = CHRISTMAS_RAMPS.xmas_fairy_gold[1];
    this.fireworkRings.push({
      x,
      y,
      colorPrimary: hexToNumber(primary),
      colorSecondary: hexToNumber(secondary),
      elapsedMs: 0,
      durationMs: 420,
    });
  }

  private emitState(): void {
    this.onStateChange?.(toPublicStageState(this.state));
  }
}

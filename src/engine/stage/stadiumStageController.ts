import {
  Application,
  Container,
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
  type StageRendererBackend,
  type StageState,
} from "@/contracts/stage";
import {
  STAGE_LOGICAL_HEIGHT,
  STAGE_LOGICAL_WIDTH,
  buildSparkTexture,
  buildStadiumThemeTextures,
  buildStrikerRigTextures,
  destroyStadiumThemeTextures,
  destroyStrikerRigTextures,
  type StadiumThemeTextures,
  type StrikerRigTextures,
} from "./pixelArtFactory";
import { getStageBackgroundHex, getStageOutcomeHex } from "./stagePalette";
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

interface BurstParticle {
  readonly sprite: Sprite;
  x: number;
  y: number;
  vx: number;
  vy: number;
  lifeMs: number;
  maxLifeMs: number;
}

interface ActivePreviewAnimation {
  readonly animationId: GoalAnimationId;
  readonly outcome: GoalOutcome;
  elapsedMs: number;
  readonly durationMs: number;
  burstSpawned: boolean;
}

export interface StageAnimationEvent {
  readonly type: "impact" | "complete";
  readonly animationId: GoalAnimationId;
}

export interface StadiumStageControllerOptions
  extends InitialStageControllerOptions {
  readonly onStateChange?: (state: StageState) => void;
  readonly onAnimationEvent?: (event: StageAnimationEvent) => void;
  readonly pauseOnHidden?: boolean;
}

const HELD_STEP_MS = 1000 / 12; // 12 fps = 5 ticks at 60 Hz
const LED_SCROLL_STEP_MS = 1000 / 30; // 1 logical px every 2 ticks (30 px/s)
const FAIRY_SWAP_MS = 600;
const AURORA_SHIFT_MS = 250;
const FPS_SAMPLE_MS = 500;

// Default rest coordinates (docs/design-system.md §4.4)
const STRIKER_REST_X = 150;
const STRIKER_REST_Y = 158;
const KEEPER_REST_X = 264;
const KEEPER_REST_Y = 150;
const BALL_REST_X = 160;
const BALL_REST_Y = 156;

export class StadiumStageController {
  private app: Application | null = null;
  private initPromise: Promise<void> | null = null;
  private isInitialized = false;
  private isDestroyed = false;
  private isTabHidden = false;

  private state: StageControllerState;
  private readonly onStateChange?: (state: StageState) => void;
  private readonly onAnimationEvent?: (event: StageAnimationEvent) => void;
  private readonly pauseOnHidden: boolean;

  private themeTextures: StadiumThemeTextures | null = null;
  private strikerTextures: StrikerRigTextures | null = null;
  private sparkTextures: Texture[] = [];

  // Root world container (shifted only in whole logical pixels for shake)
  private worldRoot: Container | null = null;
  private p0Sky: Container | null = null;
  private p1Towers: Container | null = null;
  private p2Stands: Container | null = null;
  private p3Led: Container | null = null;
  private p4Pitch: Container | null = null;
  private p5BackGoal: Container | null = null;
  private p5Actors: Container | null = null;
  private p5FrontGoal: Container | null = null;
  private p6Cones: Container | null = null;
  private p7Fx: Container | null = null;

  // Dynamic sprites
  private skySprite: Sprite | null = null;
  private auroraSpriteA: Sprite | null = null;
  private auroraSpriteB: Sprite | null = null;
  private towersSprite: Sprite | null = null;
  private standsSprite: Sprite | null = null;
  private ledCasingSprite: Sprite | null = null;
  private ledStripSprite: Sprite | null = null;
  private pitchSprite: Sprite | null = null;
  private strikerReflectionSprite: Sprite | null = null;
  private keeperReflectionSprite: Sprite | null = null;
  private strikerShadowSprite: Sprite | null = null;
  private keeperShadowSprite: Sprite | null = null;
  private ballShadowSprite: Sprite | null = null;
  private goalBackNetSprite: Sprite | null = null;
  private goalFrontFrameSprite: Sprite | null = null;
  private keeperSprite: Sprite | null = null;
  private strikerSprite: Sprite | null = null;
  private ballSprite: Sprite | null = null;
  private conesSprite: Sprite | null = null;

  private snowParticles: SnowParticle[] = [];
  private burstParticles: BurstParticle[] = [];
  private activePreview: ActivePreviewAnimation | null = null;

  // Timers & deterministic accumulators
  private heldStepAccumMs = 0;
  private heldStepCount = 0;
  private ledScrollAccumMs = 0;
  private ledScrollPx = 0;
  private fairyAccumMs = 0;
  private fairyPhase: 0 | 1 = 0;
  private auroraAccumMs = 0;
  private auroraOffsetPx = 0;
  private windElapsedSec = 0;
  private fpsAccumMs = 0;
  private lastReportedFps = 0;
  private shakeTrauma = 0;
  private shakeClock = 0;

  private readonly handleVisibilityChangeBound: () => void;
  private readonly handleTickBound: (ticker: Ticker) => void;

  constructor(options: StadiumStageControllerOptions = {}) {
    this.state = createInitialStageControllerState(options);
    this.onStateChange = options.onStateChange;
    this.onAnimationEvent = options.onAnimationEvent;
    this.pauseOnHidden =
      options.pauseOnHidden ?? DEFAULT_STAGE_VIEWPORT_CONFIG.pauseOnHidden;

    this.handleVisibilityChangeBound = () => this.onVisibilityChange();
    this.handleTickBound = (ticker: Ticker) => this.onTick(ticker);
  }

  getState(): StageState {
    return toPublicStageState(this.state);
  }

  getCanvas(): HTMLCanvasElement | null {
    if (!this.isInitialized || !this.app) {
      return null;
    }
    return this.app.canvas;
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
        TextureSource.defaultOptions.scaleMode = "nearest";

        const app = new Application();
        this.app = app;

        await app.init({
          width: STAGE_LOGICAL_WIDTH,
          height: STAGE_LOGICAL_HEIGHT,
          resolution: 1,
          autoDensity: false,
          antialias: false,
          roundPixels: true,
          background: getStageBackgroundHex(this.state.theme),
          preference: "webgl",
        });

        // React 19 StrictMode unmount-during-init guard
        if (this.isDestroyed) {
          app.destroy(
            { removeView: true, releaseGlobalResources: true },
            { children: true, texture: true, textureSource: true }
          );
          this.app = null;
          return;
        }

        this.isInitialized = true;
        app.canvas.className = "stage-canvas";
        app.canvas.setAttribute("data-testid", "stadium-stage-canvas");
        hostElement.appendChild(app.canvas);

        this.buildSceneGraph(app);
        this.rebuildThemeAssets(this.state.theme);
        this.rebuildStrikerAssets();

        const backend = this.detectRendererBackend(app);
        this.state = markStageReady(this.state, backend);
        this.emitState();

        if (this.pauseOnHidden && typeof document !== "undefined") {
          this.isTabHidden = document.hidden;
          document.addEventListener(
            "visibilitychange",
            this.handleVisibilityChangeBound
          );
        }

        app.ticker.maxFPS = DEFAULT_STAGE_VIEWPORT_CONFIG.targetFps;
        app.ticker.add(this.handleTickBound);
        this.syncTickerRunning();
      } catch (err) {
        if (this.isDestroyed) {
          return;
        }
        const message =
          err instanceof Error
            ? err.message
            : "Unable to initialize PixiJS v8 WebGL stadium viewport.";
        this.state = markStageError(this.state, message);
        this.emitState();
      }
    };

    this.initPromise = runInit();
    await this.initPromise;
    return this.getCanvas();
  }

  dispatch(command: StageCommand): void {
    const prev = this.state;
    this.state = reduceStageControllerState(prev, command);

    if (this.isInitialized && !this.isDestroyed) {
      if (command.type === "SET_THEME" && prev.theme !== this.state.theme) {
        this.applyThemeChange(this.state.theme);
      } else if (command.type === "SET_SKIN") {
        this.rebuildStrikerAssets();
      } else if (command.type === "SET_PAUSED") {
        this.syncTickerRunning();
      } else if (command.type === "SET_REDUCED_MOTION") {
        this.syncReducedMotionVisuals();
      } else if (command.type === "PLAY_ANIMATION") {
        this.startPreviewAnimation(command.animationId, command.outcome);
      } else if (command.type === "RESET_STAGE") {
        this.resetActorsToRest();
      }
    }

    this.emitState();
  }

  destroy(): void {
    if (this.isDestroyed) {
      return;
    }
    this.isDestroyed = true;

    if (typeof document !== "undefined") {
      document.removeEventListener(
        "visibilitychange",
        this.handleVisibilityChangeBound
      );
    }

    const teardown = () => {
      if (this.app && this.isInitialized) {
        this.app.ticker.remove(this.handleTickBound);
        this.app.ticker.stop();
      }

      this.clearBurstParticles();
      this.clearSnowParticles();
      destroyStadiumThemeTextures(this.themeTextures);
      destroyStrikerRigTextures(this.strikerTextures);
      this.themeTextures = null;
      this.strikerTextures = null;

      if (this.app && this.isInitialized) {
        this.app.destroy(
          { removeView: true, releaseGlobalResources: true },
          { children: true, texture: true, textureSource: true }
        );
      }

      this.app = null;
      this.isInitialized = false;
    };

    if (this.initPromise && !this.isInitialized) {
      void this.initPromise.finally(() => {
        // If init saw isDestroyed=true, app was already cleaned up inside init.
        if (this.app && this.isInitialized) {
          teardown();
        }
      });
      return;
    }

    teardown();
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

  private buildSceneGraph(app: Application): void {
    this.worldRoot = new Container();
    this.worldRoot.label = "world_root";

    this.p0Sky = new Container();
    this.p1Towers = new Container();
    this.p2Stands = new Container();
    this.p3Led = new Container();
    this.p4Pitch = new Container();
    this.p5BackGoal = new Container();
    this.p5Actors = new Container();
    this.p5Actors.sortableChildren = true;
    this.p5FrontGoal = new Container();
    this.p6Cones = new Container();
    this.p7Fx = new Container();

    this.worldRoot.addChild(
      this.p0Sky,
      this.p1Towers,
      this.p2Stands,
      this.p3Led,
      this.p4Pitch,
      this.p5BackGoal,
      this.p5Actors,
      this.p5FrontGoal,
      this.p6Cones,
      this.p7Fx
    );
    app.stage.addChild(this.worldRoot);

    this.skySprite = new Sprite(Texture.EMPTY);
    this.skySprite.position.set(0, 0);

    this.auroraSpriteA = new Sprite(Texture.EMPTY);
    this.auroraSpriteA.position.set(0, 4);
    this.auroraSpriteA.visible = false;

    this.auroraSpriteB = new Sprite(Texture.EMPTY);
    this.auroraSpriteB.position.set(STAGE_LOGICAL_WIDTH, 4);
    this.auroraSpriteB.visible = false;

    this.p0Sky.addChild(this.skySprite, this.auroraSpriteA, this.auroraSpriteB);

    this.towersSprite = new Sprite(Texture.EMPTY);
    this.towersSprite.position.set(0, 0);
    this.p1Towers.addChild(this.towersSprite);

    this.standsSprite = new Sprite(Texture.EMPTY);
    this.standsSprite.position.set(0, 44);
    this.p2Stands.addChild(this.standsSprite);

    this.ledCasingSprite = new Sprite(Texture.EMPTY);
    this.ledCasingSprite.position.set(0, 84);
    this.ledStripSprite = new Sprite(Texture.EMPTY);
    this.ledStripSprite.position.set(0, 86);
    this.p3Led.addChild(this.ledCasingSprite, this.ledStripSprite);

    this.pitchSprite = new Sprite(Texture.EMPTY);
    this.pitchSprite.position.set(0, 96);

    this.strikerReflectionSprite = new Sprite(Texture.EMPTY);
    this.strikerReflectionSprite.anchor.set(0.5, 0);
    this.strikerReflectionSprite.position.set(STRIKER_REST_X, STRIKER_REST_Y);

    this.keeperReflectionSprite = new Sprite(Texture.EMPTY);
    this.keeperReflectionSprite.anchor.set(0.5, 0);
    this.keeperReflectionSprite.position.set(KEEPER_REST_X, KEEPER_REST_Y);

    this.strikerShadowSprite = new Sprite(Texture.EMPTY);
    this.strikerShadowSprite.anchor.set(0.5, 0.5);
    this.strikerShadowSprite.position.set(STRIKER_REST_X, STRIKER_REST_Y);

    this.keeperShadowSprite = new Sprite(Texture.EMPTY);
    this.keeperShadowSprite.anchor.set(0.5, 0.5);
    this.keeperShadowSprite.position.set(KEEPER_REST_X, KEEPER_REST_Y);

    this.ballShadowSprite = new Sprite(Texture.EMPTY);
    this.ballShadowSprite.anchor.set(0.5, 0.5);
    this.ballShadowSprite.position.set(BALL_REST_X, BALL_REST_Y + 3);

    this.p4Pitch.addChild(
      this.pitchSprite,
      this.strikerReflectionSprite,
      this.keeperReflectionSprite,
      this.strikerShadowSprite,
      this.keeperShadowSprite,
      this.ballShadowSprite
    );

    this.goalBackNetSprite = new Sprite(Texture.EMPTY);
    this.p5BackGoal.addChild(this.goalBackNetSprite);

    this.keeperSprite = new Sprite(Texture.EMPTY);
    this.keeperSprite.anchor.set(0.5, 0.9375); // feet anchor (32, 60) in 64x64 cell
    this.keeperSprite.position.set(KEEPER_REST_X, KEEPER_REST_Y);
    this.keeperSprite.zIndex = KEEPER_REST_Y;

    this.strikerSprite = new Sprite(Texture.EMPTY);
    this.strikerSprite.anchor.set(0.5, 0.9375);
    this.strikerSprite.position.set(STRIKER_REST_X, STRIKER_REST_Y);
    this.strikerSprite.zIndex = STRIKER_REST_Y;

    this.ballSprite = new Sprite(Texture.EMPTY);
    this.ballSprite.anchor.set(0.5, 0.5);
    this.ballSprite.position.set(BALL_REST_X, BALL_REST_Y);
    this.ballSprite.zIndex = BALL_REST_Y;

    this.p5Actors.addChild(
      this.keeperSprite,
      this.strikerSprite,
      this.ballSprite
    );

    this.goalFrontFrameSprite = new Sprite(Texture.EMPTY);
    this.p5FrontGoal.addChild(this.goalFrontFrameSprite);

    this.conesSprite = new Sprite(Texture.EMPTY);
    this.conesSprite.blendMode = "add";
    this.conesSprite.alpha = 0.16;
    this.p6Cones.addChild(this.conesSprite);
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
    const next = buildStadiumThemeTextures(theme);
    this.themeTextures = next;

    if (this.skySprite) {
      this.skySprite.texture = next.sky;
    }
    if (this.auroraSpriteA && this.auroraSpriteB) {
      if (next.aurora) {
        this.auroraSpriteA.texture = next.aurora;
        this.auroraSpriteB.texture = next.aurora;
        this.auroraSpriteA.visible = true;
        this.auroraSpriteB.visible = true;
      } else {
        this.auroraSpriteA.visible = false;
        this.auroraSpriteB.visible = false;
      }
    }
    if (this.towersSprite) {
      this.towersSprite.texture =
        this.fairyPhase === 0 ? next.towersA : next.towersB;
    }
    if (this.standsSprite) {
      this.standsSprite.texture = next.standsA;
    }
    if (this.ledCasingSprite) {
      this.ledCasingSprite.texture = next.ledCasing;
    }
    if (this.ledStripSprite) {
      this.ledStripSprite.texture = next.ledStrip;
      this.ledScrollPx = 0;
      this.ledStripSprite.x = 0;
    }
    if (this.pitchSprite) {
      this.pitchSprite.texture = next.pitch;
    }
    if (this.goalBackNetSprite) {
      this.goalBackNetSprite.texture = next.goalBackNet;
    }
    if (this.goalFrontFrameSprite) {
      this.goalFrontFrameSprite.texture = next.goalFrontFrame;
    }
    if (this.conesSprite) {
      this.conesSprite.texture = next.floodlightCones;
    }
    if (this.ballSprite) {
      this.ballSprite.texture = next.ball;
    }
    if (this.strikerShadowSprite && this.keeperShadowSprite) {
      this.strikerShadowSprite.texture = next.contactShadowActor;
      this.keeperShadowSprite.texture = next.contactShadowActor;
    }
    if (this.ballShadowSprite) {
      this.ballShadowSprite.texture = next.contactShadowSmall;
    }
    if (this.keeperSprite) {
      this.keeperSprite.texture = next.keeperIdleA;
    }
    if (this.keeperReflectionSprite) {
      this.keeperReflectionSprite.texture = next.keeperReflection;
    }

    this.syncReducedMotionVisuals();
    this.rebuildSnowParticles();

    if (oldTextures) {
      destroyStadiumThemeTextures(oldTextures);
    }
  }

  private rebuildStrikerAssets(): void {
    const oldTextures = this.strikerTextures;
    const next = buildStrikerRigTextures(this.state.equippedRig);
    this.strikerTextures = next;

    if (this.strikerSprite) {
      this.strikerSprite.texture = next.idleA;
    }
    if (this.strikerReflectionSprite) {
      this.strikerReflectionSprite.texture = next.reflection;
    }
    this.syncReducedMotionVisuals();

    if (oldTextures) {
      destroyStrikerRigTextures(oldTextures);
    }
  }

  private syncReducedMotionVisuals(): void {
    const showReflections =
      this.state.theme === "matchday" && !this.state.reducedMotion;
    if (this.strikerReflectionSprite) {
      this.strikerReflectionSprite.visible = showReflections;
    }
    if (this.keeperReflectionSprite) {
      this.keeperReflectionSprite.visible = showReflections;
    }
    if (this.state.reducedMotion) {
      this.shakeTrauma = 0;
      if (this.worldRoot) {
        this.worldRoot.position.set(0, 0);
      }
      if (this.standsSprite && this.themeTextures) {
        this.standsSprite.texture = this.themeTextures.standsA;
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
      !this.p2Stands ||
      !this.p4Pitch ||
      !this.p7Fx
    ) {
      return;
    }

    const reduced = this.state.reducedMotion;
    const rng = createSeededRng(20261225);

    // Exact snow counts & speeds from docs/design-system.md §4.9
    const specs: Array<{
      layer: "far" | "mid" | "near";
      count: number;
      speedY: number;
      windFactor: number;
      tex: Texture;
      container: Container;
    }> = [
      {
        layer: "far",
        count: reduced ? 15 : 60,
        speedY: reduced ? 5 : 8,
        windFactor: 0.35,
        tex: this.themeTextures.snowFar,
        container: this.p2Stands,
      },
      {
        layer: "mid",
        count: reduced ? 10 : 40,
        speedY: reduced ? 8 : 14,
        windFactor: 0.65,
        tex: this.themeTextures.snowMid,
        container: this.p4Pitch,
      },
      {
        layer: "near",
        count: reduced ? 0 : 16,
        speedY: 24,
        windFactor: 1.0,
        tex: this.themeTextures.snowNear,
        container: this.p7Fx,
      },
    ];

    for (const spec of specs) {
      for (let i = 0; i < spec.count; i += 1) {
        const x = rng() * STAGE_LOGICAL_WIDTH;
        const y = rng() * STAGE_LOGICAL_HEIGHT;
        const sprite = new Sprite(spec.tex);
        sprite.position.set(Math.round(x), Math.round(y));
        spec.container.addChild(sprite);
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

  private clearBurstParticles(): void {
    for (const p of this.burstParticles) {
      p.sprite.parent?.removeChild(p.sprite);
      p.sprite.destroy();
    }
    this.burstParticles = [];
    for (const tex of this.sparkTextures) {
      tex.destroy(true);
    }
    this.sparkTextures = [];
  }

  private spawnOutcomeBurst(outcome: GoalOutcome): void {
    if (!this.p7Fx) {
      return;
    }
    this.clearBurstParticles();

    const tierHex = getStageOutcomeHex(this.state.theme, outcome);
    const primaryTex = buildSparkTexture(tierHex, 2);
    const accentTex = buildSparkTexture(
      this.state.theme === "christmas" ? "#FDF4B9" : "#FAFAE0",
      1
    );
    this.sparkTextures.push(primaryTex, accentTex);

    const rng = createSeededRng(this.state.animationSequence * 7919 + 31);
    const originX = outcome === "miss" ? 260 : 272;
    const originY = outcome === "miss" ? 114 : 122;

    if (this.state.reducedMotion) {
      // Reduced motion (§5.4): static tier-colored pixel burst sprite held 600ms, zero flashes
      for (let i = 0; i < 12; i += 1) {
        const angle = (i / 12) * Math.PI * 2;
        const dist = 8 + (i % 2) * 5;
        const sprite = new Sprite(i % 2 === 0 ? primaryTex : accentTex);
        const px = originX + Math.cos(angle) * dist;
        const py = originY + Math.sin(angle) * dist;
        sprite.position.set(Math.round(px), Math.round(py));
        this.p7Fx.addChild(sprite);
        this.burstParticles.push({
          sprite,
          x: px,
          y: py,
          vx: 0,
          vy: 0,
          lifeMs: 0,
          maxLifeMs: 600,
        });
      }
      return;
    }

    const count =
      outcome === "half_field"
        ? 28
        : outcome === "screamer"
          ? 22
          : outcome === "miss"
            ? 8
            : 14;

    for (let i = 0; i < count; i += 1) {
      const angle = rng() * Math.PI * 2;
      const speed = 26 + rng() * 68;
      const sprite = new Sprite(i % 3 === 0 ? accentTex : primaryTex);
      sprite.position.set(Math.round(originX), Math.round(originY));
      this.p7Fx.addChild(sprite);
      this.burstParticles.push({
        sprite,
        x: originX,
        y: originY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 22,
        lifeMs: 0,
        maxLifeMs: 480 + rng() * 340,
      });
    }
  }

  private startPreviewAnimation(
    animationId: GoalAnimationId,
    outcome: GoalOutcome
  ): void {
    const meta = GOAL_ANIMATIONS[animationId];
    const durationMs = Math.min(1800, Math.max(1200, meta.durationMs * 0.65));
    this.activePreview = {
      animationId,
      outcome,
      elapsedMs: 0,
      durationMs,
      burstSpawned: false,
    };

    // Brighten Winter Aurora during Half Field Shot (docs/design-system.md §4.9)
    if (
      this.state.theme === "christmas" &&
      this.themeTextures?.auroraBright &&
      this.auroraSpriteA &&
      this.auroraSpriteB &&
      outcome === "half_field"
    ) {
      this.auroraSpriteA.texture = this.themeTextures.auroraBright;
      this.auroraSpriteB.texture = this.themeTextures.auroraBright;
    }
  }

  private resetActorsToRest(): void {
    this.activePreview = null;
    this.shakeTrauma = 0;
    this.clearBurstParticles();

    if (this.worldRoot) {
      this.worldRoot.position.set(0, 0);
    }
    if (this.strikerSprite && this.strikerTextures) {
      this.strikerSprite.texture = this.strikerTextures.idleA;
      this.strikerSprite.position.set(STRIKER_REST_X, STRIKER_REST_Y);
      this.strikerSprite.zIndex = STRIKER_REST_Y;
    }
    if (this.strikerShadowSprite) {
      this.strikerShadowSprite.position.set(STRIKER_REST_X, STRIKER_REST_Y);
    }
    if (this.strikerReflectionSprite) {
      this.strikerReflectionSprite.position.set(STRIKER_REST_X, STRIKER_REST_Y);
    }
    if (this.keeperSprite && this.themeTextures) {
      this.keeperSprite.texture = this.themeTextures.keeperIdleA;
      this.keeperSprite.position.set(KEEPER_REST_X, KEEPER_REST_Y);
      this.keeperSprite.zIndex = KEEPER_REST_Y;
    }
    if (this.keeperShadowSprite) {
      this.keeperShadowSprite.position.set(KEEPER_REST_X, KEEPER_REST_Y);
    }
    if (this.keeperReflectionSprite) {
      this.keeperReflectionSprite.position.set(KEEPER_REST_X, KEEPER_REST_Y);
    }
    if (this.ballSprite) {
      this.ballSprite.position.set(BALL_REST_X, BALL_REST_Y);
      this.ballSprite.zIndex = BALL_REST_Y;
    }
    if (this.ballShadowSprite) {
      this.ballShadowSprite.position.set(BALL_REST_X, BALL_REST_Y + 3);
    }
    if (
      this.state.theme === "christmas" &&
      this.themeTextures?.aurora &&
      this.auroraSpriteA &&
      this.auroraSpriteB
    ) {
      this.auroraSpriteA.texture = this.themeTextures.aurora;
      this.auroraSpriteB.texture = this.themeTextures.aurora;
    }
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
      !this.state.isPaused && !(this.pauseOnHidden && this.isTabHidden);
    if (shouldRun) {
      if (!this.app.ticker.started) {
        this.app.ticker.start();
      }
    } else if (this.app.ticker.started) {
      this.app.ticker.stop();
    }
  }

  private onTick(ticker: Ticker): void {
    if (this.isDestroyed || !this.isInitialized) {
      return;
    }

    const dtMs = Math.min(50, ticker.deltaMS);
    const dtSec = dtMs / 1000;

    // 1. Sample FPS periodically without spamming React renders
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

    // 2. Fixed held-step animation clock (12 fps = 5 ticks at 60 Hz)
    this.heldStepAccumMs += dtMs;
    if (this.heldStepAccumMs >= HELD_STEP_MS) {
      this.heldStepAccumMs -= HELD_STEP_MS;
      this.heldStepCount += 1;
      this.onHeldStep();
    }

    // 3. LED perimeter board scroll: 1 logical px every 2 ticks (paused on reducedMotion)
    if (
      !this.state.reducedMotion &&
      this.ledStripSprite &&
      this.themeTextures
    ) {
      this.ledScrollAccumMs += dtMs;
      while (this.ledScrollAccumMs >= LED_SCROLL_STEP_MS) {
        this.ledScrollAccumMs -= LED_SCROLL_STEP_MS;
        this.ledScrollPx =
          (this.ledScrollPx + 1) % this.themeTextures.ledStripWidth;
      }
      this.ledStripSprite.x = -Math.round(this.ledScrollPx);
    }

    // 4. Christmas fairy lights (held 2-state swap every 600ms) & Aurora (1px every 250ms)
    if (this.state.theme === "christmas" && this.themeTextures) {
      this.fairyAccumMs += dtMs;
      if (this.fairyAccumMs >= FAIRY_SWAP_MS) {
        this.fairyAccumMs -= FAIRY_SWAP_MS;
        this.fairyPhase = this.fairyPhase === 0 ? 1 : 0;
        if (this.towersSprite) {
          this.towersSprite.texture =
            this.fairyPhase === 0
              ? this.themeTextures.towersA
              : this.themeTextures.towersB;
        }
      }

      if (
        !this.state.reducedMotion &&
        this.auroraSpriteA &&
        this.auroraSpriteB
      ) {
        this.auroraAccumMs += dtMs;
        if (this.auroraAccumMs >= AURORA_SHIFT_MS) {
          this.auroraAccumMs -= AURORA_SHIFT_MS;
          this.auroraOffsetPx =
            (this.auroraOffsetPx + 1) % STAGE_LOGICAL_WIDTH;
          this.auroraSpriteA.x = -this.auroraOffsetPx;
          this.auroraSpriteB.x = STAGE_LOGICAL_WIDTH - this.auroraOffsetPx;
        }
      }
    }

    // 5. Deterministic 3-layer Christmas snowfall (shared slow sine wind, rounded to whole px)
    if (this.snowParticles.length > 0) {
      this.windElapsedSec += dtSec;
      const windDx =
        Math.sin((this.windElapsedSec / 6) * Math.PI * 2) *
        (this.state.reducedMotion ? 2 : 6);
      for (const p of this.snowParticles) {
        p.y += p.speedY * dtSec;
        if (p.y >= STAGE_LOGICAL_HEIGHT) {
          p.y -= STAGE_LOGICAL_HEIGHT;
        }
        const drawX =
          ((p.x + windDx * p.windFactor) % STAGE_LOGICAL_WIDTH +
            STAGE_LOGICAL_WIDTH) %
          STAGE_LOGICAL_WIDTH;
        p.sprite.position.set(Math.round(drawX), Math.round(p.y));
      }
    }

    // 6. Active PLAY_ANIMATION preview choreography
    if (this.activePreview) {
      this.updatePreviewAnimation(dtMs);
    }

    // 7. Burst sparks update
    if (this.burstParticles.length > 0) {
      for (let i = this.burstParticles.length - 1; i >= 0; i -= 1) {
        const p = this.burstParticles[i]!;
        p.lifeMs += dtMs;
        if (p.lifeMs >= p.maxLifeMs) {
          p.sprite.parent?.removeChild(p.sprite);
          p.sprite.destroy();
          this.burstParticles.splice(i, 1);
          continue;
        }
        if (!this.state.reducedMotion) {
          p.vy += 90 * dtSec;
          p.x += p.vx * dtSec;
          p.y += p.vy * dtSec;
          p.sprite.position.set(Math.round(p.x), Math.round(p.y));
        }
      }
    }

    // 8. Trauma-based integer-pixel screen shake (game-feel skill; off in reducedMotion)
    if (this.worldRoot) {
      if (this.shakeTrauma > 0 && !this.state.reducedMotion) {
        this.shakeTrauma = Math.max(0, this.shakeTrauma - dtSec * 3.4);
        this.shakeClock += dtSec * 38;
        const mag = this.shakeTrauma * this.shakeTrauma;
        const sx = Math.round(Math.sin(this.shakeClock * 1.7) * 3.5 * mag);
        const sy = Math.round(Math.sin(this.shakeClock * 2.3) * 2.5 * mag);
        this.worldRoot.position.set(sx, sy);
      } else {
        this.worldRoot.position.set(0, 0);
      }
    }
  }

  private onHeldStep(): void {
    if (!this.themeTextures || !this.strikerTextures) {
      return;
    }
    const idleToggle = Math.floor(this.heldStepCount / 4) % 2;

    // Crowd subtle bob (paused on reducedMotion)
    if (this.standsSprite && !this.state.reducedMotion) {
      const crowdToggle = Math.floor(this.heldStepCount / 6) % 2;
      this.standsSprite.texture =
        crowdToggle === 0
          ? this.themeTextures.standsA
          : this.themeTextures.standsB;
    }

    // Idle breathing when not playing an animation preview
    if (!this.activePreview) {
      if (this.strikerSprite) {
        this.strikerSprite.texture =
          idleToggle === 0
            ? this.strikerTextures.idleA
            : this.strikerTextures.idleB;
      }
      if (this.keeperSprite) {
        this.keeperSprite.texture =
          idleToggle === 0
            ? this.themeTextures.keeperIdleA
            : this.themeTextures.keeperIdleB;
      }
    }
  }

  private updatePreviewAnimation(dtMs: number): void {
    const anim = this.activePreview;
    if (
      !anim ||
      !this.strikerSprite ||
      !this.strikerTextures ||
      !this.keeperSprite ||
      !this.themeTextures ||
      !this.ballSprite ||
      !this.ballShadowSprite
    ) {
      return;
    }

    anim.elapsedMs += dtMs;
    const progress = Math.min(1, anim.elapsedMs / anim.durationMs);
    const isMiss = anim.outcome === "miss";

    if (progress < 0.22) {
      // Anticipation & strike contact
      this.strikerSprite.texture = this.strikerTextures.kick;
      const stepX = STRIKER_REST_X + Math.round((progress / 0.22) * 6);
      this.strikerSprite.position.set(stepX, STRIKER_REST_Y);
      this.strikerShadowSprite?.position.set(stepX, STRIKER_REST_Y);
      this.strikerReflectionSprite?.position.set(stepX, STRIKER_REST_Y);
      this.ballSprite.position.set(BALL_REST_X, BALL_REST_Y);
      this.ballShadowSprite.position.set(BALL_REST_X, BALL_REST_Y + 3);
    } else if (progress < 0.68) {
      // Ball flight toward goal / woodwork / over the bar
      const flightT = (progress - 0.22) / 0.46;
      const startX =
        anim.outcome === "half_field"
          ? 96
          : anim.outcome === "screamer"
            ? 124
            : BALL_REST_X;
      const targetX = isMiss
        ? anim.animationId === "miss_skied_over_the_bar"
          ? 274
          : 262
        : 274;
      const targetY = isMiss
        ? anim.animationId === "miss_skied_over_the_bar"
          ? 74
          : anim.animationId === "miss_hit_the_woodwork"
            ? 99
            : 124
        : anim.outcome === "half_field" || anim.outcome === "screamer"
          ? 110
          : anim.outcome === "outside_box"
            ? 118
            : 136;

      const arcHeight =
        anim.outcome === "half_field"
          ? 44
          : anim.outcome === "screamer"
            ? 24
            : anim.outcome === "outside_box"
              ? 18
              : 10;

      const bx = startX + (targetX - startX) * flightT;
      const linearY = BALL_REST_Y + (targetY - BALL_REST_Y) * flightT;
      const by = linearY - Math.sin(flightT * Math.PI) * arcHeight;

      this.ballSprite.position.set(Math.round(bx), Math.round(by));
      this.ballSprite.zIndex = Math.round(linearY);
      this.ballShadowSprite.position.set(
        Math.round(bx),
        Math.round(BALL_REST_Y + (146 - BALL_REST_Y) * flightT)
      );

      // Goalkeeper dives at flightT > 0.35
      if (flightT > 0.35) {
        this.keeperSprite.texture = this.themeTextures.keeperDive;
        const diveY = KEEPER_REST_Y - Math.round((flightT - 0.35) * 10);
        const diveX = KEEPER_REST_X - Math.round((flightT - 0.35) * 6);
        this.keeperSprite.position.set(diveX, diveY);
      }

      if (flightT > 0.85 && !anim.burstSpawned) {
        anim.burstSpawned = true;
        this.spawnOutcomeBurst(anim.outcome);
        this.onAnimationEvent?.({
          type: "impact",
          animationId: anim.animationId,
        });
        if (!isMiss && !this.state.reducedMotion) {
          if (anim.outcome === "half_field") {
            this.shakeTrauma = 1.0;
          } else if (anim.outcome === "screamer") {
            this.shakeTrauma = 0.78;
          } else if (anim.outcome === "outside_box") {
            this.shakeTrauma = 0.4;
          }
        }
      }
    } else {
      // Celebration or miss aftermath
      if (!anim.burstSpawned) {
        anim.burstSpawned = true;
        this.spawnOutcomeBurst(anim.outcome);
        this.onAnimationEvent?.({
          type: "impact",
          animationId: anim.animationId,
        });
      }
      this.strikerSprite.texture = isMiss
        ? this.strikerTextures.idleA
        : this.strikerTextures.celebrate;

      if (isMiss && anim.animationId !== "miss_skied_over_the_bar") {
        // Deflected ball bounces away from goal
        const postT = (progress - 0.68) / 0.32;
        const bx = 262 - postT * 26;
        const by = 122 + postT * 28;
        this.ballSprite.position.set(Math.round(bx), Math.round(by));
        this.ballShadowSprite.position.set(Math.round(bx), 152);
      } else if (!isMiss) {
        // Ball settles inside net
        const settleT = (progress - 0.68) / 0.32;
        const by = Math.min(144, 118 + settleT * 26);
        this.ballSprite.position.set(276, Math.round(by));
        this.ballShadowSprite.position.set(276, 146);
      }
    }

    if (progress >= 1) {
      const completedAnimationId = anim.animationId;
      this.resetActorsToRest();
      this.state = completeStageAnimation(this.state);
      this.emitState();
      this.onAnimationEvent?.({
        type: "complete",
        animationId: completedAnimationId,
      });
    }
  }

  private emitState(): void {
    this.onStateChange?.(toPublicStageState(this.state));
  }
}

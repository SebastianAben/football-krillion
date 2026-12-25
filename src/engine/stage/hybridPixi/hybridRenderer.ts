/**
 * PB05c S5 hybrid Back-View presentation (PixiJS v8, impure). Draws into the host
 * `StadiumStageController` world layers while a hybrid clip plays:
 *
 * - variable-horizon pitch surface (swapped onto the host pitch sprite) + backdrop anchored to the
 *   projected ad-board row, sky fill above it (`hybridPitch.ts`);
 * - squad + gimmick humans: perspective-true LOD (`stepHybridNpcLod`, C5), nearest resampled body
 *   at the once-rounded `hybridSpriteRect` (D5), native-scale face and shirt-number overlays
 *   (§4.6), rear art never mirrored (C6), depth-sorted with the host keeper/ball by the host key
 *   (z cm x 10, ball +1, icon +2), actors nearer than the striker in a front layer (C9);
 * - keeper: hybrid LOD bucket (small-bucket fallback, never > 1.10x) and draw scale, native face;
 * - debug overlay boxes.
 *
 * Texture rules (pixijs skill): every texture comes from `PixelBuffer` through one factory
 * (`nearest`), is owned by this renderer and destroyed by it (≤ 5 per frame from a queue). Budget
 * (spec §6.1): ≤ 128 NPC texture keys per clip (LRU beyond, never evicting a key drawn this frame),
 * pools of 16 on-pitch humans, 24 shadows, 8 icons.
 */
import { isBeakHead } from "../skinAppearance";
import type { Application } from "pixi.js";
import type { GoalAnimationId } from "@/contracts/game";
import type { HybridScene,SceneActor } from "../hybrid/scenes/types";
import { sceneEffects,type SceneLibrary } from "./scenes";
import { SceneRenderer } from "./scenes/sceneRenderer";
import type { SceneDraw } from "./scenes/types";
export {dressScenes,isSceneClip,loadSceneLibrary,type SceneLibrary} from "./scenes";
import { Container, Graphics, Sprite, Texture } from "pixi.js";
import type { ThemeId } from "@/contracts/game";
import { buildSceneNpcBuffer, buildNpcSpriteBuffer, type NpcKitOverride, type NpcSkinToneIdx } from "../gimmicks/npcSpriteFactory";
import type { NpcPoseId, NpcRole, ShockIconId } from "../gimmicks/gimmickTypes";
import { dressKeeper, type KeeperKit } from "../keeperKit";
import { hybridBallBox, hybridGoalFrameBox, type ScreenBox } from "../hybrid/framingCheck";
import {
  isStrikerSmallFrontFrame,
  stampNpcPoseFace,
  isDejectedFrame,
  stampStrikerDejectedFace,
  stampStrikerFrontFace,
  stampStrikerSmallFrontFace,
  RAISED_ARM_FACE,
  dropStampedMouth,
  recolorMascotFace,
} from "../hybrid/faceOverlay";
import {
  HYBRID_ACTOR_HEIGHT_M,
  HYBRID_NPC_DRAW_SCALE_WINDOW,
  hybridDrawScale,
  hybridSpriteRect,
  resolveHybridKeeperLod,
  selectHybridArtBucket,
  shouldCullHybridActor,
  stepHybridNpcLod,
  type HybridArtBucket,
  type HybridDrawRect,
  type HybridNpcLodState,
} from "../hybrid/perspectiveLod";
import type { HybridCameraState, NpcFaceState, StrikerFaceState } from "../hybrid/types";
import type { LoadedOptionAAtlasSources } from "../optionAAtlas";
import { kitNeedsDarkNumber } from "../hybrid/rivalKit";
import { getOptionAKeeperFrameClass, type OptionAKeeperFrameId } from "../optionAFrameIds";
import { applyPixelSquashAnchored, flipPixelBufferHorizontal } from "../optionAPixelOps";
import { productionNpcRect } from "../productionNpcLod";
import { projectPitch, type KeeperSizeBucket, type PitchPoint } from "../pitchProjection";
import { createDynamicPixelSurface, flushPixelSurface, PixelBuffer, STAGE_EDGE_PAD, type DynamicPixelSurface } from "../pixelArtFactory";
import { hexToNumber, hexToRgb } from "../stagePalette";
import type { HybridStrikerActing } from "../hybrid/clipActing";
import { HYBRID_PRONE_POSES } from "../hybrid/npcBodyVolumes";
import { STRIKER_SMALL_AX, STRIKER_SMALL_AY } from "../strikerSmall";
import { HybridDebugOverlay, type HybridDebugBox } from "./debugOverlay";
import { buildHybridBangIcon, buildHybridShadowEllipse } from "./fxSprites";
import {
  HYBRID_BACKDROP_LED_ROW,
  hybridBackdropY,
  hybridPitchOriginY,
  renderHybridPitchBuffer,
} from "./hybridPitch";
import { placeShirtNumberGlyph, ShirtNumberGlyphs } from "./shirtNumberLayer";

export const HYBRID_MAX_HUMAN_SPRITES = 16;
export const HYBRID_MAX_SHADOW_SPRITES = 24;
export const HYBRID_MAX_ICON_SPRITES = 8;
/** Spec §6.1 cap on NPC texture keys per clip per skin. */
export const HYBRID_NPC_TEXTURE_KEY_CAP = 128;
const DESTROYS_PER_FRAME = 5;
/** Idle frames after a clip before its textures are queued for destruction (~0.5 s). */
const IDLE_RELEASE_FRAMES = 30;
const SILHOUETTE_HEX = "#0E1528";

/** Turns a built `PixelBuffer` into a GPU texture. Tests inject a stub (jsdom has no 2D canvas). */
export interface HybridTextureFactory {
  fromBuffer(buf: PixelBuffer): Texture;
}

export const PIXEL_BUFFER_TEXTURES: HybridTextureFactory = { fromBuffer: (buf) => buf.toTexture() };

/** Host layers the renderer draws into (all owned by `StadiumStageController`). */
export interface HybridRendererHost {
  readonly app?:Application;
  readonly behindGoal?:Container;
  readonly world: Container;
  readonly backdrop: Sprite;
  readonly pitch: Sprite;
  readonly ledPulse: Sprite | null;
  readonly shadows: Container;
  /** Host on-pitch layer: sortable, keeper/ball/NPC keyed by z cm x 10. */
  readonly onPitch: Container;
  readonly strikerLayer: Container;
  readonly striker?: Sprite | null;
  readonly keeper: Sprite | null;
  readonly keeperShadow?: Sprite | null;
  /** Screen-space overlay parent for the debug overlay. */
  readonly screenOverlay: Container;
}

export interface HybridRendererOptions {
  readonly scenes?:SceneLibrary;
  readonly theme: ThemeId;
  readonly skyTopHex: string;
  /** Aurora above the backdrop picture; stands on its top edge. */
  readonly skyGlow?: Texture | null;
  readonly atlas: LoadedOptionAAtlasSources | null;
  readonly textures?: HybridTextureFactory;
  /** Host gimmick-atlas icon frames for non-bang icons (`?` / sweat / dazed). */
  readonly hostIcon?: (icon: ShockIconId,phase?:0|1) => Texture | null;
}

export interface HybridRenderActor extends SceneActor {
  readonly kind: "squad" | "gimmick";
  /** Gimmick role (factory role pick); squad actors are always outfield defenders/teammates. */
  readonly role?: NpcRole;
}

export interface HybridKeeperFrame {
  readonly position: PitchPoint;
  readonly frameId: string;
  readonly bobY: number;
  readonly face: NpcFaceState;
  /** #3: a man lying down touches the turf and shades it along his whole body. */
  readonly grounded?: boolean;
}

export interface HybridStrikerFrame {
  readonly frameId: string;
  readonly mirror: boolean;
  readonly isBear: boolean;
  readonly face: StrikerFaceState;
  readonly lookDir: -1 | 0 | 1;
  /** The host draws this clip's striker from the small sheet (#3, `clipActing.ts`). */
  readonly small?: HybridStrikerActing | null;
}

export interface HybridRenderFrame {
  readonly scene?:Omit<SceneDraw,"theme">;
  readonly camera: HybridCameraState;
  readonly wideCamera: HybridCameraState;
  readonly halfField?: boolean;
  readonly actors: readonly HybridRenderActor[];
  /** Striker depth: actors nearer the camera than this draw over the striker. */
  readonly strikerZ: number;
  /** Optional striker face overlay state for the hybrid path. */
  readonly striker?: HybridStrikerFrame | null;
  /** null = leave the host keeper untouched (e.g. a T5 keeper override is active). */
  readonly keeper: HybridKeeperFrame | null;
  readonly numbers: ReadonlyMap<string, number>;
  /** Mates' kit (the striker's jersey). */
  readonly teamKit: NpcKitOverride;
  /** Rivals' kit from the clash guard; omitted = the default slate kit. */
  readonly rivalKit?: NpcKitOverride;
  /** His second kit when the team wears teal or green; omitted = his own teal. */
  readonly keeperKit?: KeeperKit;
  readonly nowMs: number;
  /** Hit-stop: no LOD swap (C5). */
  readonly frozen: boolean;
  /** Hard camera cut this tick: LOD re-selects freely. */
  readonly cut: boolean;
  readonly windowBottom: number;
  readonly reducedMotion?: boolean;
  readonly silhouette?: boolean;
  readonly ball?: { readonly position: PitchPoint; readonly visible: boolean; readonly sizePx?: number };
  /** World container offset (shake/punch), for the debug overlay. */
  readonly worldOffset?: { readonly x: number; readonly y: number };
}

export interface HybridRenderStats {
  readonly humansDrawn: number;
  readonly culled: number;
  readonly npcTextureKeys: number;
  readonly keeperTextureKeys: number;
  /** Bytes of RGBA texel data owned right now (upper bound of the GPU footprint). */
  readonly textureBytes: number;
  readonly maxDrawScale: number;
  readonly minDrawScale: number;
}

interface NativePatch {
  readonly texture: Texture;
  /** Patch centre in native body pixels. */
  readonly x: number;
  readonly y: number;
}

interface NpcEntry {
  readonly texture: Texture;
  readonly width: number;
  readonly height: number;
  readonly anchorPxX: number;
  readonly anchorPxY: number;
  readonly face: NativePatch | null;
  readonly bytes: number;
  lastUsed: number;
}

interface KeeperEntry {
  readonly texture: Texture;
  readonly width: number;
  readonly height: number;
  readonly ax: number;
  readonly ay: number;
  /** Row under this frame's last opaque row, and its opaque width. */
  readonly bottomRow: number;
  readonly bodyWidth: number;
  readonly face: NativePatch | null;
  readonly bytes: number;
}

interface ActorSlot {
  readonly body: Sprite;
  readonly face: Sprite;
  readonly number: Sprite;
  readonly icon: Sprite;
}

/** Last drawn state of one actor, read by the debug overlay and the C6 renderer test. */
export interface HybridDrawnActor {
  readonly lod: HybridNpcLodState;
  readonly id: string;
  readonly team: "rival" | "mate";
  readonly rect: HybridDrawRect;
  readonly bucket: HybridArtBucket;
  readonly drawScale: number;
  readonly rearView: boolean;
  readonly body: Sprite;
  readonly number: Sprite | null;
  readonly icon: Sprite | null;
  readonly face: Sprite | null;
}

/** A lying man's shadow: a little shorter than he is, so no dark tail shows past boots and gloves. */
const proneShadowWidth = (bodyPx: number) => Math.round(bodyPx * 0.84);

/** Tucks that shadow under him: only its near edge shows below the body, so he lies on the turf. */
const proneShadowLift = (shadowPx: number) => Math.round(shadowPx * 0.75);

const opaqueAt = (data: Uint8ClampedArray, i: number) => (data[i * 4 + 3] ?? 0) >= 128;

/** Bounding box + pixels of `stamped` that differ from `base` (same size), as a native patch. */
function diffPatch(stamped: PixelBuffer, base: PixelBuffer): { buffer: PixelBuffer; x: number; y: number } | null {
  const a = new Uint32Array(stamped.data.buffer, stamped.data.byteOffset, stamped.width * stamped.height);
  const b = new Uint32Array(base.data.buffer, base.data.byteOffset, base.width * base.height);
  let left = stamped.width, right = -1, top = stamped.height, bottom = -1;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] === b[i]) continue;
    const x = i % stamped.width;
    const y = Math.floor(i / stamped.width);
    if (x < left) left = x;
    if (x > right) right = x;
    if (y < top) top = y;
    if (y > bottom) bottom = y;
  }
  if (right < 0) return null;
  const buffer = new PixelBuffer(right - left + 1, bottom - top + 1);
  const out = new Uint32Array(buffer.data.buffer);
  for (let y = top; y <= bottom; y += 1) {
    for (let x = left; x <= right; x += 1) {
      const i = y * stamped.width + x;
      if (a[i] !== b[i]) out[(y - top) * buffer.width + (x - left)] = a[i]!;
    }
  }
  return { buffer, x: left + buffer.width / 2, y: top + buffer.height / 2 };
}

function paintSilhouette(buf: PixelBuffer): void {
  const { r, g, b } = hexToRgb(SILHOUETTE_HEX);
  const d = buf.data;
  for (let i = 0; i < buf.width * buf.height; i += 1) {
    if (!opaqueAt(d, i)) continue;
    d[i * 4] = r;
    d[i * 4 + 1] = g;
    d[i * 4 + 2] = b;
    d[i * 4 + 3] = 255;
  }
}

export class HybridRenderer {
  private readonly textures: HybridTextureFactory;
  private readonly glyphs = new ShirtNumberGlyphs();
  private readonly originY = hybridPitchOriginY();
  private pitchSurface: DynamicPixelSurface | null = null;
  private pitchSurfaceOrigin = 0;
  private pitchKey = "";
  private readonly sky = new Graphics();
  private skyKey = "";
  private readonly front = new Container();
  private readonly debug = new HybridDebugOverlay();
  private readonly slots: ActorSlot[] = [];
  private readonly shadowSprites: Sprite[] = [];
  private readonly keeperFace = new Sprite(Texture.EMPTY);
  private readonly keeperGloom = new Graphics();
  private readonly strikerFace = new Sprite(Texture.EMPTY);
  private readonly strikerFaceEntries = new Map<string, NativePatch | null>();
  private readonly npcEntries = new Map<string, NpcEntry>();
  private readonly keeperEntries = new Map<string, KeeperEntry>();
  private readonly glyphTextures = new Map<PixelBuffer, Texture>();
  private readonly fxTextures = new Map<string, Texture>();
  private readonly numberAnchors = new Map<string, { x: number; y: number } | null>();
  private readonly lod = new Map<string, HybridNpcLodState>();
  private readonly destroyQueue: Texture[] = [];
  private attached = false;
  private cacheKey = "";
  /** Frames since the last clip ended (-1 = a clip is playing or nothing to release). */
  private idleFrames = -1;
  private savedPitch: { texture: Texture; y: number } | null = null;
  private frameNo = 0;
  private drawn: HybridDrawnActor[] = [];
  private lastStats: HybridRenderStats = {
    humansDrawn: 0, culled: 0, npcTextureKeys: 0, keeperTextureKeys: 0, textureBytes: 0, maxDrawScale: 0, minDrawScale: 0,
  };
  debugEnabled = false;

  constructor(private readonly host: HybridRendererHost, private options: HybridRendererOptions) {
    this.textures = options.textures ?? PIXEL_BUFFER_TEXTURES;
    this.sky.label = "hybrid_sky_fill";
    this.front.label = "hybrid_front_of_striker";
    this.front.sortableChildren = true;
    this.keeperFace.visible = false;
    this.keeperFace.label = "hybrid_keeper_face";
    this.keeperGloom.visible = false;
    this.keeperGloom.label = "hybrid_keeper_gloom";
    this.strikerFace.visible = false;
    this.strikerFace.label = "hybrid_striker_face";
  }

  get phoneCrop(): boolean {
    return this.debug.phoneCrop;
  }

  set phoneCrop(on: boolean) {
    this.debug.phoneCrop = on;
  }

  /** Theme / sky / atlas can change between clips (SET_THEME and SET_SKIN wait for the clip end). */
  setOptions(options: HybridRendererOptions): void {
    if (options.atlas !== this.options.atlas) this.numberAnchors.clear();
    const themeChanged = options.theme !== this.options.theme || options.atlas !== this.options.atlas;
    this.options = { ...options, textures: this.textures };
    if (themeChanged) this.releaseCaches();
    this.pitchKey = "";
    this.skyKey = "";
  }

  /**
   * Called at clip start: takes the pitch sprite and inserts the hybrid layers. `cacheKey` (clip +
   * rig + kit): a different key releases the previous clip's textures; the same key (lab scrubbing,
   * replay) keeps them.
   */
  private scene: SceneRenderer | null = null;
  hasScene(clip:GoalAnimationId) {return !!this.host.behindGoal && !!this.options.scenes?.[clip];}
  beginClip(cacheKey = "", scene?:HybridScene): void {
    this.scene?.destroy();
    this.scene = scene ? new SceneRenderer(this.host,this.options.scenes![scene.clip]!,sceneEffects[scene.sheet] ?? null,this.options.hostIcon,this.textures) : null;
    if (cacheKey !== this.cacheKey) {
      this.releaseCaches();
      this.cacheKey = cacheKey;
    }
    this.idleFrames = -1;
    this.lod.clear();
    this.pitchKey = "";
    this.skyKey = "";
    if (this.attached) return;
    const { world, backdrop, pitch, strikerLayer } = this.host;
    world.addChildAt(this.sky, Math.max(0, world.getChildIndex(backdrop)));
    world.addChildAt(this.front, world.getChildIndex(strikerLayer) + 1);
    this.host.screenOverlay.addChild(this.debug.container);
    this.savedPitch = { texture: pitch.texture, y: pitch.y };
    this.attached = true;
  }

  /** Clip end: hide everything, give the host its pitch back, queue this clip's textures. */
  endClip(): void {
    this.scene?.destroy(); this.scene=null;
    for (const slot of this.slots) {
      for (const s of [slot.body, slot.face, slot.number, slot.icon]) {
        s.visible = false;
        s.texture = Texture.EMPTY;
      }
    }
    for (const s of this.shadowSprites) {
      s.visible = false;
      s.texture = Texture.EMPTY;
    }
    this.keeperFace.visible = false;
    this.keeperFace.texture = Texture.EMPTY;
    this.keeperGloom.clear();
    this.keeperGloom.visible = false;
    this.strikerFace.visible = false;
    this.strikerFace.texture = Texture.EMPTY;
    if (this.host.keeper && this.isOwnKeeperTexture(this.host.keeper.texture)) this.host.keeper.texture = Texture.EMPTY;
    this.drawn = [];
    this.debug.clear();
    // Keep this clip's textures for a replay / scrub; release them once the stage idles.
    this.idleFrames = 0;
    if (this.attached) {
      this.sky.removeFromParent();
      this.front.removeFromParent();
      this.debug.container.removeFromParent();
      if (this.savedPitch) {
        this.host.pitch.texture = this.savedPitch.texture;
        this.host.pitch.y = this.savedPitch.y;
      }
      this.savedPitch = null;
      this.attached = false;
    }
  }

  /** Destroys at most 5 queued textures (call once per frame; also while idle). */
  drainDestroyQueue(max = DESTROYS_PER_FRAME): void {
    if (this.idleFrames >= 0 && ++this.idleFrames > IDLE_RELEASE_FRAMES) {
      this.idleFrames = -1;
      this.cacheKey = "";
      this.releaseCaches();
    }
    for (let i = 0; i < max && this.destroyQueue.length > 0; i += 1) this.destroyQueue.pop()!.destroy(true);
  }

  get stats(): HybridRenderStats {
    return this.lastStats;
  }

  get sceneIcons() {
    return this.scene?.icons ?? [];
  }

  get drawnActors(): readonly HybridDrawnActor[] {
    return this.drawn;
  }

  get wantsStill(): boolean {
    return this.scene?.wantsStill ?? false;
  }

  /** Draws `frame` for the scene's one still picture. The caller renders the live frame right after. */
  renderStill(frame: HybridRenderFrame): void {
    const live = [...this.lod];
    this.lod.clear();
    this.render(frame);
    this.scene?.takeStill();
    this.lod.clear();
    for (const [id, state] of live) this.lod.set(id, state);
  }

  render(frame: HybridRenderFrame): void {
    if (!this.attached) this.beginClip(this.cacheKey);
    this.frameNo += 1;
    const cam = frame.camera;
    this.renderPitchAndBackdrop(cam, frame.windowBottom);
    const debugBoxes: HybridDebugBox[] = [];
    this.renderActors(frame, debugBoxes);
    const keeperBox = frame.keeper ? this.renderKeeper(frame) : null;
    if (!frame.keeper) {
      this.keeperFace.visible = false;
      this.keeperGloom.visible = false;
    }
    this.renderStrikerFace(frame);
    if(frame.scene) this.scene?.apply({...frame.scene,theme:this.options.theme});
    this.evictOverBudget();
    if (this.debugEnabled) {
      debugBoxes.push({ ...hybridGoalFrameBox(cam), kind: "goal" });
      if (keeperBox) debugBoxes.push({ ...keeperBox, kind: "keeper" });
      if (frame.ball?.visible) debugBoxes.push({ ...hybridBallBox(frame.ball.position, cam, frame.ball.sizePx), kind: "ball" });
      this.debug.container.visible = true;
      this.debug.draw(debugBoxes, frame.worldOffset?.x ?? 0, frame.worldOffset?.y ?? 0);
    } else {
      this.debug.container.visible = false;
    }
  }

  destroy(): void {
    this.endClip();
    this.releaseCaches();
    for (const tex of this.fxTextures.values()) this.destroyQueue.push(tex);
    for (const tex of this.glyphTextures.values()) this.destroyQueue.push(tex);
    this.fxTextures.clear();
    this.glyphTextures.clear();
    this.drainDestroyQueue(Infinity);
    for (const slot of this.slots) for (const s of [slot.body, slot.face, slot.number, slot.icon]) s.destroy();
    for (const s of this.shadowSprites) s.destroy();
    this.slots.length = 0;
    this.shadowSprites.length = 0;
    this.keeperFace.destroy();
    this.keeperGloom.destroy();
    this.strikerFace.destroy();
    this.sky.destroy();
    this.front.destroy({ children: true });
    this.debug.destroy();
    if (this.pitchSurface) this.pitchSurface.texture.destroy(true);
    this.pitchSurface = null;
  }

  // -------------------------------------------------------------------------------------------
  // Pitch, backdrop, sky
  // -------------------------------------------------------------------------------------------

  private renderPitchAndBackdrop(cam: HybridCameraState, windowBottom: number): void {
    const origin = this.scene ? 0 : this.originY;
    const rows = Math.max(360, Math.ceil(windowBottom)) - origin;
    // Camera shake moves `windowBottom` every tick: 16 spare rows absorb it without a new canvas.
    if (!this.pitchSurface || this.pitchSurfaceOrigin !== origin || this.pitchSurface.buf.height < rows) {
      const old = this.pitchSurface;
      this.pitchSurface = createDynamicPixelSurface(640, rows + 16, STAGE_EDGE_PAD);
      this.host.pitch.pivot.x = STAGE_EDGE_PAD;
      this.pitchSurfaceOrigin = origin;
      if (old) this.destroyQueue.push(old.texture);
      this.pitchKey = "";
    }
    const key = `${this.options.theme}|${cam.camX.toFixed(3)}|${cam.camY.toFixed(3)}|${cam.camZ.toFixed(3)}|${cam.focalLength.toFixed(2)}|${cam.horizonY}`;
    if (key !== this.pitchKey) {
      renderHybridPitchBuffer(this.pitchSurface.buf, this.options.theme, cam, origin, !!this.scene);
      flushPixelSurface(this.pitchSurface);
      this.pitchKey = key;
    }
    const pitch = this.host.pitch;
    if (pitch.texture !== this.pitchSurface.texture) pitch.texture = this.pitchSurface.texture;
    pitch.y = origin;

    const backdropY = hybridBackdropY(cam);
    this.host.backdrop.position.set(0, backdropY);
    if (this.host.ledPulse) this.host.ledPulse.y = backdropY + HYBRID_BACKDROP_LED_ROW;
    const skyKey = `${backdropY}|${this.options.skyTopHex}`;
    if (skyKey !== this.skyKey) {
      this.skyKey = skyKey;
      this.sky.clear();
      // Tall lenses lift the stands off the top edge: fill the night sky above the PNG.
      if (backdropY > -64) this.sky.rect(-STAGE_EDGE_PAD, -128, 640 + STAGE_EDGE_PAD * 2, backdropY + 131).fill(hexToNumber(this.options.skyTopHex));
      const glow = this.options.skyGlow;
      if (glow && backdropY > 0) this.sky.texture(glow, 0xffffff, -STAGE_EDGE_PAD, backdropY - glow.height);
    }
  }

  // -------------------------------------------------------------------------------------------
  // Squad + gimmick humans
  // -------------------------------------------------------------------------------------------

  private slot(i: number): ActorSlot {
    let slot = this.slots[i];
    if (!slot) {
      const make = (label: string) => {
        const s = new Sprite(Texture.EMPTY);
        s.label = `hybrid_${label}_${i}`;
        s.visible = false;
        return s;
      };
      slot = { body: make("npc"), face: make("npc_face"), number: make("npc_number"), icon: make("npc_icon") };
      this.slots[i] = slot;
    }
    return slot;
  }

  private shadow(i: number): Sprite {
    let s = this.shadowSprites[i];
    if (!s) {
      s = new Sprite(Texture.EMPTY);
      s.label = `hybrid_npc_shadow_${i}`;
      s.visible = false;
      this.shadowSprites[i] = s;
      this.host.shadows.addChild(s);
    }
    return s;
  }

  private fx(key: string, build: () => PixelBuffer): Texture {
    let tex = this.fxTextures.get(key);
    if (!tex) {
      tex = this.textures.fromBuffer(build());
      this.fxTextures.set(key, tex);
    }
    return tex;
  }

  private renderActors(frame: HybridRenderFrame, boxes: HybridDebugBox[]): void {
    const cam = frame.camera;
    let slotIdx = 0;
    let shadowIdx = 0;
    let iconIdx = 0;
    let culled = 0;
    let minScale = Infinity;
    let maxScale = 0;
    const drawn: HybridDrawnActor[] = [];
    for (const actor of frame.actors) {
      const ground = { xM: actor.xM, yM: 0, zM: actor.zM };
      const proj = projectPitch(ground, cam);
      const trueHeightPx = proj.scale * HYBRID_ACTOR_HEIGHT_M;
      // On the T5 fly-past the referee still crosses the bottom edge at 144 px.
      // Hold the largest legal art until its actual top clears the overscan window.
      const flyPast = frame.halfField || actor.role === "referee";
      if (!proj.visible || (!flyPast && shouldCullHybridActor(proj.depthM, proj.screenY - trueHeightPx, trueHeightPx))) {
        culled += 1;
        continue;
      }
      if (slotIdx >= HYBRID_MAX_HUMAN_SPRITES) break;
      const initial = selectHybridArtBucket("npc", projectPitch(ground, frame.wideCamera).scale);
      const state = stepHybridNpcLod(this.lod.get(actor.id) ?? null, proj.scale, frame.nowMs, {
        initial, frozen: frame.frozen, cut: frame.cut,
      });
      this.lod.set(actor.id, state);
      const bucket = state.bucket;
      const scale = hybridDrawScale("npc", bucket, proj.scale);
      const drawScale = flyPast ? Math.min(HYBRID_NPC_DRAW_SCALE_WINDOW.max, scale) : scale;
      // C6: rear art (and its number) is never mirrored, whatever the sample says.
      const mirror = actor.mirror && !actor.rearView;
      const kit = actor.team === "mate" ? frame.teamKit : frame.rivalKit;
      const entry = this.npcEntry(actor, bucket, kit, frame.silhouette === true);
      const anchorX = mirror ? entry.width - entry.anchorPxX : entry.anchorPxX;
      const fx = Math.round(proj.screenX);
      const fy = Math.round(proj.screenY);
      // Small bodies can exceed D5 after rounding (e.g. 9 / 7). Bound the final
      // dimensions, with the pivot on the last opaque row through the entire dolly.
      const rect = flyPast || initial <= 20
        ? productionNpcRect({ ...proj, screenY: fy - actor.liftPx }, {
            texture: entry.texture, anchorX: entry.anchorPxX / entry.width,
            anchorY: 1, headTopOffsetPx: entry.height,
          }, mirror, drawScale)
        : hybridSpriteRect(fx, fy - actor.liftPx, anchorX, entry.anchorPxY, entry.width, entry.height, drawScale);
      if (rect.x + rect.w < -8 || rect.x > 648 || rect.y > (flyPast ? frame.windowBottom : 368)) {
        culled += 1;
        continue;
      }
      minScale = Math.min(minScale, drawScale);
      maxScale = Math.max(maxScale, drawScale);
      const slot = this.slot(slotIdx++);
      const layer = actor.zM > frame.strikerZ ? this.front : this.host.onPitch;
      const z = Math.round(actor.zM * 100) * 10;
      for (const s of [slot.body, slot.face, slot.number, slot.icon]) {
        if (s.parent !== layer) layer.addChild(s);
      }

      const body = slot.body;
      body.texture = entry.texture;
      body.anchor.set(0, 0);
      body.scale.set((mirror ? -rect.w : rect.w) / entry.width, rect.h / entry.height);
      body.position.set(mirror ? rect.x + rect.w : rect.x, rect.y);
      body.zIndex = z;
      body.visible = true;

      // Native face (front art, b44+): never resampled; mirrored with the body (front art only).
      const face = slot.face;
      if (entry.face) {
        const sign = mirror ? -1 : 1;
        face.texture = entry.face.texture;
        face.anchor.set(0, 0);
        face.scale.set(sign, 1);
        face.position.set(
          Math.round(body.x + entry.face.x * body.scale.x - (sign * entry.face.texture.width) / 2),
          Math.round(body.y + entry.face.y * body.scale.y - entry.face.texture.height / 2),
        );
        // Strictly above body (z) and below icon (z + 2) so Pixi sortChildren never hides the face behind hair.
        face.zIndex = z + 1;
        face.visible = true;
      } else {
        face.visible = false;
      }

      // Native shirt number (rear art only), scale exactly (1, 1), never mirrored (C6, §4.6).
      const number = slot.number;
      const n = frame.numbers.get(actor.id);
      const glyph = actor.rearView && n !== undefined && frame.silhouette !== true ? this.glyphs.glyphFor(bucket, n, kit !== undefined && kitNeedsDarkNumber(kit.primaryHex)) : null;
      const anchor = glyph ? this.numberAnchor(actor.pose, bucket) : null;
      if (glyph && anchor) {
        number.texture = this.glyphTexture(glyph);
        number.anchor.set(0, 0);
        number.scale.set(1, 1);
        const at = placeShirtNumberGlyph(rect, anchor.x, anchor.y, drawScale, glyph);
        number.position.set(at.x, at.y);
        number.zIndex = z + 1;
        number.visible = true;
      } else {
        number.visible = false;
      }

      // Shock icon above the head (bang by size; other icons from the host gimmick atlas).
      const icon = slot.icon;
      if (actor.icon && actor.iconSizePx > 0 && iconIdx < HYBRID_MAX_ICON_SPRITES) {
        iconIdx += 1;
        const size = actor.iconSizePx >= 9 ? 9 : actor.iconSizePx >= 7 ? 7 : 5;
        const tex = actor.icon === "bang" ? null : this.options.hostIcon?.(actor.icon) ?? null;
        icon.texture = tex ?? this.fx(`bang${size}`, () => buildHybridBangIcon(size));
        icon.anchor.set(0, 0);
        icon.scale.set(1, 1);
        icon.position.set(Math.round(fx - icon.texture.width / 2), rect.y - 4 - icon.texture.height);
        icon.zIndex = z + 2;
        icon.visible = true;
      } else {
        icon.visible = false;
      }

      // Ground shadow scaled with the same draw scale (shrinks with the hop).
      if (shadowIdx < HYBRID_MAX_SHADOW_SPRITES) {
        const foot = bucket * drawScale;
        const shrink = Math.max(0.6, 1 - actor.liftPx / Math.max(12, trueHeightPx * 0.5));
        const prone = HYBRID_PRONE_POSES.has(actor.pose);
        const w = prone ? proneShadowWidth(rect.w) : Math.max(3, Math.round(foot * 0.32 * shrink));
        const h = Math.max(1, Math.round(foot * 0.09 * shrink));
        const sh = this.shadow(shadowIdx++);
        sh.texture = this.fx(`shadow${w}x${h}`, () => buildHybridShadowEllipse(w, h));
        sh.anchor.set(0.5, 0.5);
        sh.position.set(prone ? Math.round(rect.x + rect.w / 2) : fx, fy - (prone ? proneShadowLift(h) : 1));
        sh.visible = true;
      }

      drawn.push({
        lod: state, id: actor.id, team: actor.team, rect, bucket, drawScale, rearView: actor.rearView, body,
        icon:icon.visible ? icon:null, number: number.visible ? number : null, face: face.visible ? face : null,
      });
      boxes.push({ left: rect.x, top: rect.y, right: rect.x + rect.w, bottom: rect.y + rect.h, kind: actor.team });
    }
    for (let i = slotIdx; i < this.slots.length; i += 1) {
      const slot = this.slots[i]!;
      slot.body.visible = slot.face.visible = slot.number.visible = slot.icon.visible = false;
    }
    for (let i = shadowIdx; i < this.shadowSprites.length; i += 1) this.shadowSprites[i]!.visible = false;
    this.drawn = drawn;
    this.lastStats = {
      humansDrawn: slotIdx,
      culled,
      npcTextureKeys: this.npcEntries.size,
      keeperTextureKeys: this.keeperEntries.size,
      textureBytes: this.textureBytes(),
      maxDrawScale: maxScale,
      minDrawScale: minScale === Infinity ? 0 : minScale,
    };
  }

  private npcEntry(actor: HybridRenderActor, bucket: HybridArtBucket, kit: NpcKitOverride | undefined, silhouette: boolean): NpcEntry {
    const facing = actor.rearView ? "r" : actor.back ? "b" : "f";
    const key = [
      actor.kind, actor.role ?? "", actor.nativeFrame ?? "", actor.pose, bucket, actor.skinToneIdx, actor.hairToneIdx, kit?.primaryHex ?? "slate",
      facing, actor.squash[0], actor.squash[1], actor.face, silhouette ? 1 : 0, this.options.theme,
    ].join(":");
    const hit = this.npcEntries.get(key);
    if (hit) {
      hit.lastUsed = this.frameNo;
      // LRU order: most recently used last.
      this.npcEntries.delete(key);
      this.npcEntries.set(key, hit);
      return hit;
    }
    const entry = this.buildNpcEntry(actor, bucket, kit, silhouette);
    this.npcEntries.set(key, entry);
    return entry;
  }

  private buildNpcEntry(actor: HybridRenderActor, bucket: HybridArtBucket, kit: NpcKitOverride | undefined, silhouette: boolean): NpcEntry {
    const atlas = this.options.atlas;
    const theme = this.options.theme;
    const seated = actor.pose === "def_sit_dazed";
    const pose: NpcPoseId = seated ? "def_hop_load" : actor.pose;
    const roleOverride: NpcRole | undefined = actor.kind === "squad" || actor.role === "defender" ? "defender" : undefined;
    const opts = {
      skinToneIdx: actor.skinToneIdx as NpcSkinToneIdx,
      roleOverride,
      kit,
      back: actor.rearView ? undefined : actor.back,
      hairToneIdx: actor.kind === "squad" ? (actor.hairToneIdx as NpcSkinToneIdx) : undefined,
      rearView: actor.rearView,
    };
    const sheets = this.scene?.sheets;
    const cell = actor.nativeFrame && sheets?.keeper.frames[actor.nativeFrame]?.[bucket];
    if (cell && sheets) {
      const built = buildSceneNpcBuffer(sheets.keeperSheet, cell.rect, sheets.keeper.cell.ax, bucket, theme, {
        ...opts,
        roleOverride: actor.role ?? "defender",
      });
      let buf = built.buffer;
      if (actor.squash[0] || actor.squash[1]) buf = applyPixelSquashAnchored(buf, actor.squash[0], actor.squash[1]);
      if (silhouette) paintSilhouette(buf);
      return {
        texture: this.textures.fromBuffer(buf),
        width: buf.width,
        height: buf.height,
        anchorPxX: built.anchorPxX,
        anchorPxY: built.anchorPxY,
        face: null,
        bytes: buf.data.byteLength,
        lastUsed: this.frameNo,
      };
    }
    const built = buildNpcSpriteBuffer(pose, bucket, theme, atlas, opts);
    let buf = seated ? applyPixelSquashAnchored(built.buffer, 4, -8) : built.buffer.clone();
    let face: NativePatch | null = null;
    const wantsFace = !silhouette && !seated && !actor.back && !actor.rearView && actor.face !== "none" && bucket >= 44;
    const squashed = actor.squash[0] !== 0 || actor.squash[1] !== 0;
    if (wantsFace && !squashed) {
      // Native face: the stamped face pixels become their own patch; the body keeps the
      // back-of-head (hair) underneath so the resampled body never shows a scaled face.
      const plain = theme === "matchday" ? built : buildNpcSpriteBuffer(pose, bucket, "matchday", atlas, opts);
      const back = buildNpcSpriteBuffer(pose, bucket, "matchday", atlas, { ...opts, back: true });
      const stamped = buf.clone();
      if (stampNpcPoseFace(stamped, pose, bucket, actor.face)) {
        face = this.splitFace(buf, stamped, plain.buffer, back.buffer, built.anchorPxX - plain.anchorPxX, built.anchorPxY - plain.anchorPxY);
      }
    } else if (wantsFace) {
      // 1-2 squash ticks (flinch/recoil): bake the face before the squash, like the lab.
      stampNpcPoseFace(buf, pose, bucket, actor.face);
    }
    if (squashed) buf = applyPixelSquashAnchored(buf, actor.squash[0], actor.squash[1]);
    if (silhouette) paintSilhouette(buf);
    return {
      texture: this.textures.fromBuffer(buf),
      width: buf.width,
      height: buf.height,
      anchorPxX: built.anchorPxX,
      anchorPxY: built.anchorPxY,
      face,
      bytes: buf.width * buf.height * 4 + (face ? face.texture.width * face.texture.height * 4 : 0),
      lastUsed: this.frameNo,
    };
  }

  /**
   * Face mask = where the plain front art differs from its back-of-head build (aligned by the foot
   * pivot). Inside it, `stamped` pixels move to the native patch and `body` gets the hair.
   */
  private splitFace(body: PixelBuffer, stamped: PixelBuffer, plain: PixelBuffer, back: PixelBuffer, dx: number, dy: number): NativePatch | null {
    const w = body.width;
    const px = new Uint32Array(body.data.buffer, body.data.byteOffset, w * body.height);
    const st = new Uint32Array(stamped.data.buffer, stamped.data.byteOffset, w * stamped.height);
    const pl = new Uint32Array(plain.data.buffer, plain.data.byteOffset, plain.width * plain.height);
    const bk = new Uint32Array(back.data.buffer, back.data.byteOffset, back.width * back.height);
    const patch = new PixelBuffer(w, body.height);
    const out = new Uint32Array(patch.data.buffer);
    let any = false;
    for (let i = 0; i < pl.length; i += 1) {
      if (pl[i] === bk[i]) continue;
      const x = (i % plain.width) + dx;
      const y = Math.floor(i / plain.width) + dy;
      if (x < 0 || y < 0 || x >= w || y >= body.height) continue;
      const j = y * w + x;
      // A Christmas hat (or a hand) over the face stays on the body.
      if (px[j] !== pl[i]) continue;
      out[j] = st[j]!;
      px[j] = bk[i]!;
      any = true;
    }
    if (!any) return null;
    const cropped = diffPatch(patch, new PixelBuffer(w, body.height));
    if (!cropped) return null;
    return { texture: this.textures.fromBuffer(cropped.buffer), x: cropped.x, y: cropped.y };
  }

  /** Back-panel anchor of a rear pose at a bucket: where the factory stamps its own number. */
  private numberAnchor(pose: string, bucket: HybridArtBucket): { x: number; y: number } | null {
    const key = `${pose}:${bucket}`;
    if (this.numberAnchors.has(key)) return this.numberAnchors.get(key)!;
    let anchor: { x: number; y: number } | null = null;
    if (bucket >= 44) {
      const opts = { roleOverride: "defender" as const, rearView: true, midNumber: true };
      const plain = buildNpcSpriteBuffer(pose as NpcPoseId, bucket, "matchday", this.options.atlas, opts);
      const numbered = buildNpcSpriteBuffer(pose as NpcPoseId, bucket, "matchday", this.options.atlas, { ...opts, shirtNumber: 88 });
      if (plain.buffer.width === numbered.buffer.width && plain.buffer.height === numbered.buffer.height) {
        const patch = diffPatch(numbered.buffer, plain.buffer);
        if (patch) anchor = { x: patch.x, y: patch.y - patch.buffer.height / 2 };
      }
    }
    this.numberAnchors.set(key, anchor);
    return anchor;
  }

  private glyphTexture(glyph: PixelBuffer): Texture {
    let tex = this.glyphTextures.get(glyph);
    if (!tex) {
      tex = this.textures.fromBuffer(glyph);
      this.glyphTextures.set(glyph, tex);
    }
    return tex;
  }

  // -------------------------------------------------------------------------------------------
  // Keeper
  // -------------------------------------------------------------------------------------------

  private isOwnKeeperTexture(texture: Texture): boolean {
    for (const entry of this.keeperEntries.values()) if (entry.texture === texture) return true;
    return false;
  }

  private renderKeeper(frame: HybridRenderFrame): ScreenBox | null {
    const sprite = this.host.keeper;
    const atlas = this.options.atlas;
    const k = frame.keeper!;
    if (!sprite || !atlas || !sprite.visible) {
      this.keeperFace.visible = false;
      this.keeperGloom.visible = false;
      return null;
    }
    const proj = projectPitch(k.position, frame.camera);
    if (!proj.visible) {
      this.keeperFace.visible = false;
      this.keeperGloom.visible = false;
      return null;
    }
    const { bucket, drawScale } = resolveHybridKeeperLod(proj.scale);
    const entry = this.keeperEntry(k.frameId, bucket, k.face, frame.silhouette === true, frame.keeperKit ?? null);
    if (!entry) return null;
    const isBeaten =
      k.frameId.startsWith("lie_beaten") ||
      k.frameId.startsWith("land_slide") ||
      k.frameId === "kneel_beaten" ||
      k.frameId === "beaten";
    const isSadBeaten = isBeaten && k.face === "despair" && !frame.silhouette && !frame.reducedMotion;
    const sadSighY = isSadBeaten && Math.floor(frame.nowMs / 300) % 2 === 1 ? 1 : 0;
    const lying = k.grounded === true && getOptionAKeeperFrameClass(k.frameId as OptionAKeeperFrameId) === "LYING";
    // Lying art ends a few rows above the boots of the standing art: set its own last row on the turf.
    const lyingDropPx = lying ? (entry.ay - entry.bottomRow) * drawScale : 0;
    const footY = proj.screenY + k.bobY + sadSighY + lyingDropPx;
    const rect = hybridSpriteRect(Math.round(proj.screenX), Math.round(footY), entry.ax, entry.ay, entry.width, entry.height, drawScale);
    sprite.texture = entry.texture;
    sprite.anchor.set(0, 0);
    sprite.scale.set(rect.w / entry.width, rect.h / entry.height);
    sprite.position.set(rect.x, rect.y);
    const shadow = this.host.keeperShadow;
    if (k.grounded && shadow?.visible) {
      const feet = projectPitch({ ...k.position, yM: 0 }, frame.camera);
      const prone = lying || getOptionAKeeperFrameClass(k.frameId as OptionAKeeperFrameId) === "HORIZONTAL";
      const foot = bucket * drawScale;
      const w = prone ? proneShadowWidth(entry.bodyWidth * drawScale) : Math.round(foot * 0.32);
      const h = Math.max(1, Math.round(foot * 0.09));
      shadow.texture = this.fx(`shadow${w}x${h}`, () => buildHybridShadowEllipse(w, h));
      shadow.anchor.set(0.5, 0.5);
      shadow.position.set(Math.round(feet.screenX), Math.round(feet.screenY) - (prone ? proneShadowLift(h) : 1));
    }
    const face = this.keeperFace;
    if (entry.face && sprite.parent) {
      if (face.parent !== sprite.parent) sprite.parent.addChild(face);
      face.texture = entry.face.texture;
      face.scale.set(1, 1);
      face.position.set(
        Math.round(rect.x + entry.face.x * sprite.scale.x - entry.face.texture.width / 2),
        Math.round(rect.y + entry.face.y * sprite.scale.y - entry.face.texture.height / 2),
      );
      // Strictly above keeper sprite so Pixi sortChildren never hides the keeper's expression.
      face.zIndex = sprite.zIndex + 1;
      face.visible = true;
    } else {
      face.visible = false;
    }
    // 64-bit arcade sad keeper cue (teardrop + gloom lines) while beaten on a goal.
    const gloom = this.keeperGloom;
    if (isSadBeaten && sprite.parent) {
      if (gloom.parent !== sprite.parent) sprite.parent.addChild(gloom);
      gloom.clear();
      const tearTick = Math.floor(frame.nowMs / 140) % 4;
      const kpFoot = bucket * drawScale;
      const headSide = k.frameId.endsWith("_r") ? 0.22 : k.frameId.endsWith("_l") ? -0.22 : 0;
      const kx = entry.face
        ? Math.round(rect.x + entry.face.x * sprite.scale.x)
        : Math.round(proj.screenX + kpFoot * headSide);
      const ky = entry.face
        ? Math.round(rect.y + entry.face.y * sprite.scale.y)
        : Math.round(footY - kpFoot * 0.22);
      gloom.rect(kx + 1, ky + 1 + tearTick * 2, 2, 3).fill(0x38cfe8);
      gloom.rect(kx + 1, ky + 1 + tearTick * 2, 1, 1).fill(0xf9f9f6);
      const gloomY = ky - 9 - (tearTick % 2);
      gloom.rect(kx - 4, gloomY, 1, 4).fill({ color: 0x9bb6c9, alpha: 0.85 });
      gloom.rect(kx - 1, gloomY - 2, 1, 5).fill({ color: 0x9bb6c9, alpha: 0.85 });
      gloom.rect(kx + 2, gloomY, 1, 4).fill({ color: 0x9bb6c9, alpha: 0.85 });
      gloom.zIndex = sprite.zIndex + 2;
      gloom.visible = true;
    } else {
      gloom.visible = false;
    }
    return { left: rect.x, top: rect.y, right: rect.x + rect.w, bottom: rect.y + rect.h };
  }

  private renderStrikerFace(frame: HybridRenderFrame): void {
    const sf = frame.striker;
    const sprite = this.host.striker;
    const atlas = this.options.atlas;
    if (!sf || !sprite || !atlas || !sprite.visible || frame.silhouette) {
      this.strikerFace.visible = false;
      return;
    }
    const smallFrame = this.options.atlas?.strikerSmall && sf.small ? sf.small : null;
    // After a miss the pose itself carries the mood, whatever the face schedule says.
    const dejected = !smallFrame && isDejectedFrame(sf.frameId);
    if (smallFrame ? smallFrame.face === "none" || !isStrikerSmallFrontFrame(smallFrame.frame) : sf.face === "none" && !dejected) {
      this.strikerFace.visible = false;
      return;
    }
    const isFrontCell =
      smallFrame !== null ||
      dejected ||
      sf.frameId === "swagger_0" ||
      sf.frameId === "swagger_1" ||
      sf.frameId === "celebrate_point" ||
      sf.frameId.startsWith("roar_") ||
      sf.frameId.startsWith("shrug_") ||
      sf.frameId.startsWith("fist_pump_");
    // Every other pose shows the back of the head.
    if (!isFrontCell) {
      this.strikerFace.visible = false;
      return;
    }
    const patch = this.strikerFaceEntry(sf);
    if (!patch) {
      this.strikerFace.visible = false;
      return;
    }
    const meta = this.smallStrikerCell(sf) ?? (sf.isBear ? atlas.manifest.bear : atlas.manifest.striker);
    if (this.strikerFace.parent !== this.host.strikerLayer) {
      this.host.strikerLayer.addChild(this.strikerFace);
    }
    this.strikerFace.texture = patch.texture;
    this.strikerFace.anchor.set(0, 0);
    this.strikerFace.scale.set(1, 1);
    const originX = sprite.x - meta.ax;
    const originY = sprite.y - meta.ay;
    this.strikerFace.position.set(
      Math.round(originX + patch.x - patch.texture.width / 2),
      Math.round(originY + patch.y - patch.texture.height / 2),
    );
    this.strikerFace.zIndex = sprite.zIndex + 1;
    this.strikerFace.visible = true;
  }

  /** Sheet, rect and anchor of the small cell when the host draws it at this tick. */
  private smallStrikerCell(sf: HybridStrikerFrame) {
    // Faces are stamped on the ordinary head: a mascot has the same face in the same place.
    const small = (this.options.atlas?.mascot?.plain ?? this.options.atlas)?.strikerSmall;
    if (!sf.small || !small) return null;
    return {
      sheet: small.sheet, rect: small.manifest[sf.isBear ? "bear" : "striker"][sf.small.frame].rect,
      ax: STRIKER_SMALL_AX, ay: STRIKER_SMALL_AY,
    };
  }

  private strikerFaceEntry(sf: HybridStrikerFrame): NativePatch | null {
    const small = this.smallStrikerCell(sf);
    const acting = small ? sf.small! : null;
    const key = acting ? `s${sf.isBear ? "b" : "h"}:${acting.frame}:${acting.face}:${acting.look}` : `${sf.isBear ? "b" : "h"}:${sf.frameId}:${sf.mirror ? 1 : 0}:${sf.face}:${sf.lookDir}`;
    if (this.strikerFaceEntries.has(key)) return this.strikerFaceEntries.get(key)!;
    const mascot = this.options.atlas!.mascot;
    const atlas = mascot?.plain ?? this.options.atlas!;
    const meta = sf.isBear ? atlas.manifest.bear : atlas.manifest.striker;
    const sheet = small ? small.sheet : sf.isBear ? atlas.bearSheet : atlas.strikerSheet;
    const entry = small ?? meta.frames[sf.frameId as keyof typeof meta.frames];
    if (!entry) {
      this.strikerFaceEntries.set(key, null);
      return null;
    }
    const [rx, ry, rw, rh] = entry.rect;
    const raw = new PixelBuffer(rw, rh);
    raw.blitFrom(sheet, rx, ry, rw, rh, 0, 0);
    const base = sf.mirror && !small ? flipPixelBufferHorizontal(raw) : raw;
    const stamped = base.clone();
    if (acting) {
      if (isStrikerSmallFrontFrame(acting.frame)) stampStrikerSmallFrontFace(stamped, acting.frame, acting.face, sf.isBear, acting.look);
    } else if (isDejectedFrame(sf.frameId)) {
      stampStrikerDejectedFace(stamped, sf.frameId, sf.isBear);
    } else {
      const at = RAISED_ARM_FACE[sf.frameId]?.[sf.isBear ? "bear" : "striker"];
      stampStrikerFrontFace(stamped, sf.face, sf.isBear, sf.lookDir, at && { ...at, fx: sf.mirror ? rw - 1 - at.fx : at.fx });
    }
    const diff = diffPatch(stamped, base);
    if (diff && mascot && !sf.isBear) {
      if (isBeakHead(mascot.head)) dropStampedMouth(diff.buffer);
      recolorMascotFace(diff.buffer, mascot.head);
    }
    const patch = diff ? { texture: this.textures.fromBuffer(diff.buffer), x: diff.x, y: diff.y } : null;
    this.strikerFaceEntries.set(key, patch);
    return patch;
  }

  private keeperEntry(frameId: string, bucket: KeeperSizeBucket, faceState: NpcFaceState, silhouette: boolean, kit: KeeperKit): KeeperEntry | null {
    const key = `${frameId}:${bucket}:${faceState}:${silhouette ? 1 : 0}:${kit ?? ""}`;
    const hit = this.keeperEntries.get(key);
    if (hit) return hit;
    const atlas = this.options.atlas!;
    const meta = atlas.manifest.keeper.buckets[String(bucket)];
    if (!meta) return null;
    const rect = meta.rects[frameId] ?? meta.rects.ready_0;
    if (!rect) return null;
    const [rx, ry, rw, rh] = rect;
    const raw = new PixelBuffer(rw, rh);
    raw.blitFrom(atlas.keeperSheet, rx, ry, rw, rh, 0, 0);
    dressKeeper(raw, kit);
    let face: NativePatch | null = null;
    if (!silhouette && faceState !== "none") {
      const stamped = raw.clone();
      if (stampNpcPoseFace(stamped, frameId, bucket, faceState)) {
        const patch = diffPatch(stamped, raw);
        if (patch) face = { texture: this.textures.fromBuffer(patch.buffer), x: patch.x, y: patch.y };
      }
    }
    if (silhouette) paintSilhouette(raw);
    const bbox = meta.bboxes?.[frameId] ?? [0, 0, rw - 1, meta.ay - 1];
    // Boots on the ground point: just under ready_0's last opaque row (the lab / harness anchor).
    const ready = meta.bboxes?.ready_0;
    const entry: KeeperEntry = {
      texture: this.textures.fromBuffer(raw),
      width: rw,
      height: rh,
      ax: meta.ax,
      ay: ready ? ready[3] + 1 : meta.ay,
      bottomRow: bbox[3]! + 1,
      bodyWidth: bbox[2]! + 1 - bbox[0]!,
      face,
      bytes: rw * rh * 4,
    };
    this.keeperEntries.set(key, entry);
    return entry;
  }

  // -------------------------------------------------------------------------------------------
  // Budget
  // -------------------------------------------------------------------------------------------

  private textureBytes(): number {
    let bytes = 0;
    for (const e of this.npcEntries.values()) bytes += e.bytes;
    for (const e of this.keeperEntries.values()) bytes += e.bytes;
    return bytes;
  }

  /** LRU beyond the §6.1 key cap; a key drawn this frame is never evicted. */
  private evictOverBudget(): void {
    if (this.npcEntries.size <= HYBRID_NPC_TEXTURE_KEY_CAP) return;
    for (const [key, entry] of this.npcEntries) {
      if (this.npcEntries.size <= HYBRID_NPC_TEXTURE_KEY_CAP) break;
      if (entry.lastUsed >= this.frameNo) continue;
      this.npcEntries.delete(key);
      this.destroyQueue.push(entry.texture);
      if (entry.face) this.destroyQueue.push(entry.face.texture);
    }
  }

  private releaseCaches(): void {
    for (const e of this.npcEntries.values()) {
      this.destroyQueue.push(e.texture);
      if (e.face) this.destroyQueue.push(e.face.texture);
    }
    for (const e of this.keeperEntries.values()) {
      this.destroyQueue.push(e.texture);
      if (e.face) this.destroyQueue.push(e.face.texture);
    }
    for (const p of this.strikerFaceEntries.values()) {
      if (p) this.destroyQueue.push(p.texture);
    }
    this.npcEntries.clear();
    this.keeperEntries.clear();
    this.strikerFaceEntries.clear();
  }

  /** Same for a scene's striker and keeper. */
  prewarmScene(draw: NonNullable<HybridRenderFrame["scene"]>): void {
    this.scene?.prewarm({ ...draw, theme: this.options.theme });
  }

  /**
   * Builds the NPC textures `actors` will need at `camera` (prewarm; no sprite writes). Returns false
   * when `deadline` (performance.now() ms) stopped it early: call again to go on where it stopped.
   */
  prewarm(
    actors: readonly HybridRenderActor[], camera: HybridCameraState, wideCamera: HybridCameraState,
    teamKit: NpcKitOverride, rivalKit: NpcKitOverride, deadline = Infinity,
  ): boolean {
    for (const actor of actors) {
      const ground = { xM: actor.xM, yM: 0, zM: actor.zM };
      const proj = projectPitch(ground, camera);
      if (!proj.visible) continue;
      const initial = selectHybridArtBucket("npc", projectPitch(ground, wideCamera).scale);
      const bucket = stepHybridNpcLod(null, proj.scale, 0, { initial }).bucket;
      const known = this.npcEntries.size;
      if (known >= HYBRID_NPC_TEXTURE_KEY_CAP) return true;
      this.npcEntry(actor, bucket, actor.team === "mate" ? teamKit : rivalKit, false);
      // Stop only after real work, so every call gets further even when the deadline has passed.
      if (this.npcEntries.size > known && performance.now() >= deadline) return false;
    }
    return true;
  }
}

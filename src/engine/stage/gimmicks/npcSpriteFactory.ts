import { Texture } from "pixi.js";
import type { ThemeId } from "@/contracts/game";
import type { LoadedOptionAAtlasSources } from "../optionAAtlas";
import { isNpcPassFrame, npcPassCell, type NpcPassFrame } from "../npcPass";
import { NPC_SHOOT_NUMBER_B96, isNpcShootFrame, npcShootCell, type NpcShootFrame } from "../npcShoot";
import {
  getOptionAKeeperFrameClass,
  resolveKeeperFrameForBucket,
  type OptionAKeeperFrameClass,
  type OptionAKeeperFrameId,
} from "../optionAFrameTimeline";
import { KEEPER_SIZE_BUCKETS, type KeeperSizeBucket } from "../pitchProjection";
import { PixelBuffer } from "../pixelArtFactory";
import {
  CHRISTMAS_RAMPS,
  MATCHDAY_RAMPS,
  STAGE_TIER_HEX,
  buildHueShiftedKitRamp,
  hexToRgb,
} from "../stagePalette";
import {
  NPC_REAR_VIEW_HEIGHT_PX,
  hasNpcRearView,
  isNpcShootPose,
  npcRearViewHeightKey,
  type NpcRearViewPoseId,
  type NpcShootPoseId,
} from "./npcRearViewPoses";
import type {
  KeeperGimmickPoseId,
  NpcPoseId,
  NpcRole,
  PropKind,
  ShockIconId,
} from "./gimmickTypes";

/*
 * PB05b NPC sprite factory — "Option B" (recoloured real Option A keeper frames).
 *
 * Human NPCs (rival defenders, excluder, referee, rival manager, cameraman, photographers) and
 * the keeper gimmick frames are cut from the shipped cel-shaded Option A keeper sheet at the
 * requested KEEPER_SIZE_BUCKET, segmented into materials (shirt, socks, shorts, boots, face,
 * legs, gloves, hair) per frame, optionally edited (arms redrawn, back-of-head, hand props) and
 * recoloured per role. Without a keeper sheet (headless tests / failed load) a procedural
 * cel-shaded figure in the same source palette goes through the identical pipeline.
 *
 * Integration notes (for the controller engineer):
 * - Textures are tight-cropped. `anchorY` is always 1: the bottom opaque row sits exactly on the
 *   projected ground point (0 px float). `anchorX` is the keeper manifest `ax` (body centre over
 *   the feet) in crop space, so 2-frame cycles and `scale.x = -1` mirroring do not jitter.
 * - The shipped keeper sprite uses the manifest `ay` (boot row) as its ground point, so its toes
 *   hang below the ground point by (bboxMaxY + 1 − ay) of ready_0: 2 px (b14) · 2 (b20) · 3 (b30)
 *   · 4 (b44) · 6 (b68) · 8 (b96). Keeper-gimmick entries are flush like every NPC entry; when the
 *   override replaces the keeper at the same bucket, shift it by that amount if a 1-frame pop is
 *   visible (or accept it — the override always starts on a pose change).
 * - Buckets are keeper buckets sized for 1.9 m. Humans are ~1.8 m; select with
 *   `heightPx = scale × 1.8` (audit) — never resample a texture (mixels).
 * - `headTopOffsetPx` = px from the feet point to the top opaque pixel (raised hands and
 *   hand-held props included), so a shock icon at `screenY − headTopOffsetPx − 3` never overlaps.
 * - Fixed-size actors (pigeon/robin, drone, cat) do not scale by bucket; see
 *   `NPC_FIXED_SIZE_PX` and `getNpcFixedTexture`.
 */

// ---------------------------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------------------------

/** Keeper sheet + manifest subset needed to cut Option A keeper frames (works on PixelBuffer). */
export type NpcKeeperSheetSource = Pick<LoadedOptionAAtlasSources, "manifest" | "keeperSheet"> &
  Partial<Pick<LoadedOptionAAtlasSources, "npcPassSheet" | "npcShootSheet">>;
/** Base art of an NPC pose: a keeper-sheet frame or a dedicated npc-pass.png / npc-shoot.png frame. */
type NpcBaseFrameId = OptionAKeeperFrameId | NpcPassFrame | NpcShootFrame;

export type NpcSkinToneIdx = 0 | 1 | 2;

export type NpcFixedSizeClass = "small" | "large";

export interface NpcSpriteTextureEntry {
  readonly texture: Texture;
  /** 0..1 — feet point (body centre over the feet). */
  readonly anchorX: number;
  /** 0..1 — always 1: the bottom opaque row is the ground row. */
  readonly anchorY: number;
  /** Px from the feet point to the top opaque pixel. */
  readonly headTopOffsetPx: number;
}

/** Pure pixel result behind every texture entry (unit-testable without a canvas). */
export interface NpcSpriteBufferEntry {
  readonly buffer: PixelBuffer;
  readonly anchorX: number;
  readonly anchorY: number;
  readonly headTopOffsetPx: number;
  /** Feet point in whole pixels inside `buffer` (x = column boundary, y = buffer height). */
  readonly anchorPxX: number;
  readonly anchorPxY: number;
}

export interface GimmickTextureAtlas {
  /** @deprecated Legacy single-size textures (humans: bucket 44, anchor exactly (0.5, 1)). */
  readonly npcByPose: Readonly<Record<NpcPoseId, Texture>>;
  /** @deprecated Legacy single-size keeper gimmick textures (bucket 44, anchor exactly (0.5, 1)). */
  readonly keeperGimmickByPose: Readonly<Record<KeeperGimmickPoseId, Texture>>;
  /**
   * Perspective-correct human NPC frame for a keeper size bucket. Built lazily and cached per
   * (pose, bucket, tone). Fixed-size poses (pigeon/drone/cat) ignore `bucket` and return the
   * `large` fixed texture.
   */
  readonly getNpcTexture: (
    pose: NpcPoseId,
    bucket: KeeperSizeBucket,
    opts?: { readonly skinToneIdx?: NpcSkinToneIdx }
  ) => NpcSpriteTextureEntry;
  /** Keeper gimmick frame (real keeper kit, bottle / cocoa mug prop) for a keeper size bucket. */
  readonly getKeeperGimmickTexture: (
    pose: KeeperGimmickPoseId,
    bucket: KeeperSizeBucket,
    hybrid?: boolean
  ) => NpcSpriteTextureEntry;
  /**
   * Fixed-size actors (pigeon/robin, drone, cat). `pxPerM` is the projected scale at the actor;
   * pigeons and drones switch to the `small` sprite below `NPC_FIXED_SMALL_BELOW_PX_PER_M`.
   * Human poses fall back to `getNpcTexture(pose, 44)`.
   */
  readonly getNpcFixedTexture: (
    pose: NpcPoseId,
    opts?: { readonly pxPerM?: number }
  ) => NpcSpriteTextureEntry;
  readonly icons: Readonly<Record<ShockIconId, readonly [Texture, Texture]>>;
  readonly props: Readonly<Record<PropKind, readonly [Texture, Texture]>>;
  readonly keeperCamBackdrop: Texture;
  readonly ledTopBins: Texture;
  readonly ledWhatAHit: Texture;
  readonly dustPuff: readonly Texture[];
  readonly confettiTexH: Texture;
  readonly confettiTexV: Texture;
}

/**
 * Intended on-screen sizes of fixed-size actors (px, opaque box incl. outline).
 * Real sizes: pigeon ≈ 0.32 m long, robin ≈ 0.14 m, camera drone ≈ 0.35 m wide.
 * - large: used while the actor's projected scale ≥ 16 px/m (depth ≤ 25 m at focal 400).
 *   At the t4 crossbar (18–25 m, 16–22 px/m) an 11 px pigeon reads as 0.5–0.7 m: a declared
 *   ≤ 2× readability cheat (pixelcore rule 10 floor), never the old 16 px "1.5 m bird".
 * - small: below 16 px/m (25–42 m) the 7 px pigeon / 9 px drone stay ≤ 0.6 m equivalent.
 * Cat: unchanged legacy 32×20 cell (art pending user decision E3).
 */
export const NPC_FIXED_SIZE_PX = {
  pigeon: { large: [11, 8], small: [7, 5] },
  drone: { large: [13, 8], small: [9, 5] },
  cat: { large: [32, 20], small: [32, 20] },
} as const;

export const NPC_FIXED_SMALL_BELOW_PX_PER_M = 16;

// ---------------------------------------------------------------------------------------------
// Pose inventory
// ---------------------------------------------------------------------------------------------

export const NPC_HUMAN_POSES = [
  "def_ready",
  "def_hop_load",
  "def_hop_air",
  "def_look_back",
  "def_linked",
  "def_recoil",
  "def_sprawl",
  "def_hands_hips",
  "def_close_run_0",
  "def_close_run_1",
  "def_block",
  "def_slide",
  "def_pass_plant",
  "def_pass_swing",
  "def_pass_contact",
  "def_pass_follow",
  "def_shoot_plant",
  "def_shoot_swing",
  "def_shoot_contact",
  "def_shoot_follow",
  "def_tackle",
  "def_tackle_beaten",
  "exc_lie",
  "exc_look",
  "exc_facepalm",
  "cam_idle",
  "cam_flinch",
  "cam_fall",
  "mgr_hands_head_0",
  "mgr_hands_head_1",
  "mgr_turn",
  "photo_ready",
  "photo_shoot",
  "ref_watch_0",
  "ref_watch_1",
  "ref_blast_0",
  "ref_blast_1",
  "ref_duck",
  "ref_card_lost_0",
  "ref_card_lost_1",
] as const satisfies readonly NpcPoseId[];

export type NpcHumanPoseId = (typeof NPC_HUMAN_POSES)[number];

export const NPC_FIXED_POSES = [
  "pigeon_idle_0",
  "pigeon_idle_1",
  "pigeon_flap_0",
  "pigeon_flap_1",
  "drone_hover_0",
  "drone_hover_1",
  "drone_tilt",
  "cat_trot_0",
  "cat_trot_1",
  "cat_sit",
  "cat_look",
  "cat_blink",
] as const satisfies readonly NpcPoseId[];

export type NpcFixedPoseId = (typeof NPC_FIXED_POSES)[number];

export const NPC_KEEPER_GIMMICK_POSES = [
  "drink_0",
  "drink_1",
  "panic_turn",
  "sprint_back_0",
  "sprint_back_1",
  "tumble_net",
  "tangled_net_0",
  "tangled_net_1",
  "brace_wind",
  "blown_back",
] as const satisfies readonly KeeperGimmickPoseId[];

const FIXED_POSE_SET: ReadonlySet<string> = new Set<string>(NPC_FIXED_POSES);

export function isNpcFixedSizePose(pose: NpcPoseId): pose is NpcFixedPoseId {
  return FIXED_POSE_SET.has(pose);
}

export function getNpcRoleForPose(pose: NpcPoseId): NpcRole {
  if (pose.startsWith("def_")) return "defender";
  if (pose.startsWith("exc_")) return "excluder";
  if (pose.startsWith("cam_")) return "cameraman";
  if (pose.startsWith("mgr_")) return "manager";
  if (pose.startsWith("photo_")) return "photographer";
  if (pose.startsWith("ref_")) return "referee";
  if (pose.startsWith("pigeon_")) return "pigeon";
  if (pose.startsWith("drone_")) return "drone";
  return "cat";
}

/** Opaque-silhouette class of a human/keeper-gimmick pose (tests and integrator heuristics). */
export function getNpcPoseSilhouetteClass(
  pose: NpcHumanPoseId | KeeperGimmickPoseId
): "upright" | "low" | "lying" | "airborne" {
  const recipe = (HUMAN_RECIPES as Record<string, PoseRecipe | undefined>)[pose] ??
    (KEEPER_RECIPES as Record<string, PoseRecipe | undefined>)[pose];
  return recipe?.silhouette ?? "upright";
}

type ArmGesture = "hips" | "head" | "scratch" | "drink" | "camera_shoulder" | "camera_eye" | "camera_chest";
type PropRecipeKind = "tv_camera" | "tv_camera_raised" | "tv_camera_ground" | "dslr_eye" | "dslr_chest" | "bottle_mouth" | "bottle_hand";

interface PoseRecipe {
  readonly base: NpcBaseFrameId;
  readonly mirror?: boolean;
  readonly back?: boolean;
  readonly arms?: ArmGesture;
  /** 1 px lift of the redrawn hands/elbows (2-frame anguish bob). */
  readonly armLift?: boolean;
  readonly facepalm?: boolean;
  readonly prop?: PropRecipeKind;
  readonly net?: boolean;
  readonly silhouette: "upright" | "low" | "lying" | "airborne";
}

/*
 * Pose map (keeper frame → NPC pose). Real keeper frames carry the cel shading; edits are
 * limited to arms (procedural limbs in the keeper ramp), back-of-head and hand props.
 */
const HUMAN_RECIPES: Readonly<Record<NpcHumanPoseId, PoseRecipe>> = {
  def_ready: { base: "ready_0", silhouette: "upright" },
  def_hop_load: { base: "set", silhouette: "upright" },
  def_hop_air: { base: "jump_reach", silhouette: "airborne" },
  def_look_back: { base: "watch_up", back: true, silhouette: "upright" },
  def_linked: { base: "backpedal_0", silhouette: "upright" },
  def_recoil: { base: "push_l", silhouette: "low" },
  def_sprawl: { base: "lie_beaten_l", silhouette: "lying" },
  def_hands_hips: { base: "watch_up", arms: "hips", silhouette: "upright" },
  def_close_run_0: { base: "rush_0", silhouette: "upright" },
  def_close_run_1: { base: "rush_0", mirror: true, silhouette: "upright" },
  def_block: { base: "backpedal_1", silhouette: "upright" },
  def_slide: { base: "land_slide_l", silhouette: "lying" },
  // Owner 2026-12-20 (#9 pass-in): dedicated chip poses from npc-pass.png (keeper rig, keeper palette).
  def_pass_plant: { base: "pass_plant", silhouette: "upright" },
  def_pass_swing: { base: "pass_swing", silhouette: "upright" },
  def_pass_contact: { base: "pass_contact", silhouette: "upright" },
  def_pass_follow: { base: "pass_follow", silhouette: "upright" },
  // PB05c S8 (#2): rear-view shot from npc-shoot.png; built by `buildNpcShootSpriteBuffer`.
  def_shoot_plant: { base: "shoot_plant", silhouette: "upright" },
  def_shoot_swing: { base: "shoot_swing", silhouette: "upright" },
  def_shoot_contact: { base: "shoot_contact", silhouette: "upright" },
  def_shoot_follow: { base: "shoot_follow", silhouette: "upright" },
  // PB05c S8 (#3): feet-first slide to the right, then flat on the turf.
  def_tackle: { base: "land_slide_l", silhouette: "lying" },
  def_tackle_beaten: { base: "lie_beaten_l", silhouette: "lying" },
  exc_lie: { base: "lie_beaten_l", silhouette: "lying" },
  exc_look: { base: "land_slide_l", silhouette: "lying" },
  exc_facepalm: { base: "lie_beaten_l", facepalm: true, silhouette: "lying" },
  cam_idle: { base: "watch_up", arms: "camera_shoulder", prop: "tv_camera", silhouette: "upright" },
  cam_flinch: { base: "beaten", arms: "camera_shoulder", prop: "tv_camera_raised", silhouette: "upright" },
  cam_fall: { base: "lie_beaten_r", prop: "tv_camera_ground", silhouette: "lying" },
  mgr_hands_head_0: { base: "watch_up", arms: "head", silhouette: "upright" },
  mgr_hands_head_1: { base: "watch_up", arms: "head", armLift: true, silhouette: "upright" },
  mgr_turn: { base: "watch_up", back: true, silhouette: "upright" },
  photo_ready: { base: "kneel_beaten", arms: "camera_chest", prop: "dslr_chest", silhouette: "low" },
  photo_shoot: { base: "kneel_beaten", arms: "camera_eye", prop: "dslr_eye", silhouette: "low" },
  ref_watch_0: { base: "watch_up", silhouette: "upright" },
  ref_watch_1: { base: "beaten", silhouette: "upright" },
  ref_blast_0: { base: "backpedal_0", silhouette: "upright" },
  ref_blast_1: { base: "backpedal_1", silhouette: "upright" },
  ref_duck: { base: "kneel_beaten", silhouette: "low" },
  ref_card_lost_0: { base: "watch_up", arms: "hips", silhouette: "upright" },
  ref_card_lost_1: { base: "watch_up", arms: "scratch", silhouette: "upright" },
};

const KEEPER_RECIPES: Readonly<Record<KeeperGimmickPoseId, PoseRecipe>> = {
  drink_0: { base: "watch_up", arms: "drink", prop: "bottle_mouth", silhouette: "upright" },
  drink_1: { base: "watch_up", prop: "bottle_hand", silhouette: "upright" },
  panic_turn: { base: "beaten", silhouette: "upright" },
  sprint_back_0: { base: "rush_0", back: true, silhouette: "upright" },
  sprint_back_1: { base: "rush_0", mirror: true, back: true, silhouette: "upright" },
  tumble_net: { base: "push_r", silhouette: "low" },
  tangled_net_0: { base: "lie_beaten_l", net: true, silhouette: "lying" },
  tangled_net_1: { base: "lie_beaten_r", net: true, silhouette: "lying" },
  brace_wind: { base: "set", silhouette: "upright" },
  blown_back: { base: "push_l", silhouette: "low" },
};

// ---------------------------------------------------------------------------------------------
// Source palette (Option A keeper sheet) and material labels
// ---------------------------------------------------------------------------------------------

const OUTLINE_HEX = "#0E1528";

const MAT_NONE = 0;
const MAT_OUTLINE = 1;
const MAT_SHIRT = 2;
const MAT_SOCK = 3;
const MAT_SHORTS = 4;
const MAT_BOOT = 5;
const MAT_FACE = 6;
const MAT_LEG = 7;
const MAT_GLOVE = 8;
const MAT_HAIR = 9;

const FAM_OUTLINE = 0;
const FAM_KIT = 1;
const FAM_DARK = 2;
const FAM_SKIN = 3;
const FAM_HAIR = 4;
/** #9A5E3A is both the hair rim and the glove/hand deep shadow. */
const FAM_HAIR_OR_SKIN = 5;

const FLAG_BOOT_ONLY = 1;
const FLAG_SHORTS_ONLY = 2;
const FLAG_GLOVE_MARK = 4;

interface SourceSwatch {
  readonly hex: string;
  readonly fam: number;
  readonly band: number;
  readonly flags: number;
}

/**
 * Every colour of keeper-option-a-sheet.png (29), verified against the shipped PNG. Bands:
 * kit 0 shadow · 1 mid · 2 light · 3 rim; dark 0..3; skin 0 deep · 1 shade · 2 mid · 3 light ·
 * 4 rim; hair 0..3. Shared hexes are resolved spatially by `labelKeeperFrame`.
 */
const KEEPER_SOURCE_SWATCHES: readonly SourceSwatch[] = [
  { hex: OUTLINE_HEX, fam: FAM_OUTLINE, band: 0, flags: 0 },
  { hex: "#205358", fam: FAM_KIT, band: 0, flags: 0 },
  { hex: "#236164", fam: FAM_KIT, band: 0, flags: 0 },
  { hex: "#24686A", fam: FAM_KIT, band: 1, flags: 0 },
  { hex: "#256F6F", fam: FAM_KIT, band: 1, flags: 0 },
  { hex: "#287975", fam: FAM_KIT, band: 1, flags: 0 },
  { hex: "#2B847C", fam: FAM_KIT, band: 1, flags: 0 },
  { hex: "#2E9185", fam: FAM_KIT, band: 2, flags: 0 },
  { hex: "#48897A", fam: FAM_KIT, band: 2, flags: 0 },
  { hex: "#2F998A", fam: FAM_KIT, band: 2, flags: 0 },
  { hex: "#2FA18F", fam: FAM_KIT, band: 2, flags: 0 },
  { hex: "#2EA28F", fam: FAM_KIT, band: 2, flags: 0 },
  { hex: "#4AA58F", fam: FAM_KIT, band: 3, flags: 0 },
  { hex: "#1C1D2B", fam: FAM_DARK, band: 0, flags: 0 },
  { hex: "#212630", fam: FAM_DARK, band: 1, flags: FLAG_SHORTS_ONLY },
  { hex: "#32333A", fam: FAM_DARK, band: 2, flags: FLAG_SHORTS_ONLY },
  { hex: "#393C42", fam: FAM_DARK, band: 3, flags: FLAG_SHORTS_ONLY },
  { hex: "#272831", fam: FAM_DARK, band: 1, flags: FLAG_BOOT_ONLY },
  { hex: "#394347", fam: FAM_DARK, band: 2, flags: FLAG_BOOT_ONLY },
  { hex: "#4D4C4A", fam: FAM_DARK, band: 3, flags: FLAG_BOOT_ONLY },
  { hex: "#9A5E3A", fam: FAM_HAIR_OR_SKIN, band: 0, flags: 0 },
  { hex: "#A47A59", fam: FAM_SKIN, band: 1, flags: 0 },
  { hex: "#CC7F48", fam: FAM_SKIN, band: 2, flags: 0 },
  { hex: "#E6AF83", fam: FAM_SKIN, band: 3, flags: 0 },
  { hex: "#E49548", fam: FAM_SKIN, band: 3, flags: FLAG_GLOVE_MARK },
  { hex: "#F2BF94", fam: FAM_SKIN, band: 4, flags: 0 },
  { hex: "#1F202D", fam: FAM_HAIR, band: 0, flags: 0 },
  { hex: "#473A37", fam: FAM_HAIR, band: 1, flags: 0 },
  { hex: "#735340", fam: FAM_HAIR, band: 2, flags: 0 },
];

const SWATCH_RGB = KEEPER_SOURCE_SWATCHES.map((s) => hexToRgb(s.hex));
const SWATCH_BY_KEY = new Map<number, number>(
  SWATCH_RGB.map((c, i) => [(c.r << 16) | (c.g << 8) | c.b, i] as const)
);

function swatchIndexFor(r: number, g: number, b: number): number {
  const exact = SWATCH_BY_KEY.get((r << 16) | (g << 8) | b);
  if (exact !== undefined) return exact;
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < SWATCH_RGB.length; i += 1) {
    const c = SWATCH_RGB[i]!;
    const d = (c.r - r) ** 2 + (c.g - g) ** 2 + (c.b - b) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

interface NpcLabelMap {
  readonly w: number;
  readonly h: number;
  readonly mat: Uint8Array;
  readonly band: Uint8Array;
}

interface PixelComponent {
  readonly pixels: number[];
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

function findComponents(w: number, h: number, pred: (i: number) => boolean): PixelComponent[] {
  const seen = new Uint8Array(w * h);
  const comps: PixelComponent[] = [];
  const stack: number[] = [];
  for (let start = 0; start < w * h; start += 1) {
    if (seen[start] || !pred(start)) continue;
    const comp: PixelComponent = { pixels: [], minX: w, minY: h, maxX: -1, maxY: -1 };
    seen[start] = 1;
    stack.push(start);
    while (stack.length > 0) {
      const i = stack.pop()!;
      comp.pixels.push(i);
      const x = i % w;
      const y = (i - x) / w;
      if (x < comp.minX) comp.minX = x;
      if (x > comp.maxX) comp.maxX = x;
      if (y < comp.minY) comp.minY = y;
      if (y > comp.maxY) comp.maxY = y;
      for (let dy = -1; dy <= 1; dy += 1) {
        const ny = y + dy;
        if (ny < 0 || ny >= h) continue;
        for (let dx = -1; dx <= 1; dx += 1) {
          const nx = x + dx;
          if ((dx === 0 && dy === 0) || nx < 0 || nx >= w) continue;
          const j = ny * w + nx;
          if (!seen[j] && pred(j)) {
            seen[j] = 1;
            stack.push(j);
          }
        }
      }
    }
    comps.push(comp);
  }
  return comps;
}

function forEachNeighbour8(i: number, w: number, h: number, fn: (j: number) => void): void {
  const x = i % w;
  const y = (i - x) / w;
  for (let dy = -1; dy <= 1; dy += 1) {
    const ny = y + dy;
    if (ny < 0 || ny >= h) continue;
    for (let dx = -1; dx <= 1; dx += 1) {
      const nx = x + dx;
      if ((dx === 0 && dy === 0) || nx < 0 || nx >= w) continue;
      fn(ny * w + nx);
    }
  }
}

function isUprightClass(cls: OptionAKeeperFrameClass): boolean {
  return cls === "UPRIGHT" || cls === "LOW" || cls === "VERT_AIR";
}

/**
 * Per-frame material segmentation. Hex alone is ambiguous (kit = shirt + socks, #1C1D2B =
 * shorts + boots, skin = face + legs + gloves, #9A5E3A = hair rim + glove shadow), so labels come
 * from connected components and what each component touches.
 */
function labelKeeperFrame(buf: PixelBuffer, cls: OptionAKeeperFrameClass): NpcLabelMap {
  const w = buf.width;
  const h = buf.height;
  const n = w * h;
  const data = buf.data;
  const sw = new Int16Array(n).fill(-1);
  for (let i = 0; i < n; i += 1) {
    if ((data[i * 4 + 3] ?? 0) >= 128) {
      sw[i] = swatchIndexFor(data[i * 4]!, data[i * 4 + 1]!, data[i * 4 + 2]!);
    }
  }
  const famOf = (i: number): number => {
    const s = sw[i]!;
    return s < 0 ? -1 : KEEPER_SOURCE_SWATCHES[s]!.fam;
  };
  const flagsOf = (i: number): number => {
    const s = sw[i]!;
    return s < 0 ? 0 : KEEPER_SOURCE_SWATCHES[s]!.flags;
  };
  const bandOf = (i: number): number => {
    const s = sw[i]!;
    return s < 0 ? 0 : KEEPER_SOURCE_SWATCHES[s]!.band;
  };

  const mat = new Uint8Array(n);
  const band = new Uint8Array(n);

  // Outline + unambiguous hair.
  for (let i = 0; i < n; i += 1) {
    const f = famOf(i);
    if (f === FAM_OUTLINE) mat[i] = MAT_OUTLINE;
    else if (f === FAM_HAIR) {
      mat[i] = MAT_HAIR;
      band[i] = bandOf(i);
    }
  }
  // #9A5E3A touching hair is the hair rim.
  for (let i = 0; i < n; i += 1) {
    if (famOf(i) !== FAM_HAIR_OR_SKIN) continue;
    let touchesHair = false;
    forEachNeighbour8(i, w, h, (j) => {
      if (famOf(j) === FAM_HAIR) touchesHair = true;
    });
    if (touchesHair) {
      mat[i] = MAT_HAIR;
      band[i] = 3;
    }
  }

  let shortsMinY = h;
  let shortsMaxY = -1;
  for (let i = 0; i < n; i += 1) {
    if (flagsOf(i) & FLAG_SHORTS_ONLY) {
      const y = Math.floor(i / w);
      if (y < shortsMinY) shortsMinY = y;
      if (y > shortsMaxY) shortsMaxY = y;
    }
  }
  const upright = isUprightClass(cls);

  // Kit: the largest component is shirt + sleeves; components touching boots (or below the
  // shorts on an upright frame) are socks.
  const kitComps = findComponents(w, h, (i) => famOf(i) === FAM_KIT);
  let largest = -1;
  let largestSize = 0;
  kitComps.forEach((c, idx) => {
    if (c.pixels.length > largestSize) {
      largestSize = c.pixels.length;
      largest = idx;
    }
  });
  kitComps.forEach((c, idx) => {
    let m = MAT_SHIRT;
    if (idx !== largest) {
      let touchesBoot = false;
      for (const i of c.pixels) {
        forEachNeighbour8(i, w, h, (j) => {
          if (flagsOf(j) & FLAG_BOOT_ONLY) touchesBoot = true;
        });
        if (touchesBoot) break;
      }
      const below = upright && shortsMaxY >= 0 && c.minY >= shortsMaxY;
      if (touchesBoot || below) m = MAT_SOCK;
    }
    for (const i of c.pixels) {
      mat[i] = m;
      band[i] = bandOf(i);
    }
  });

  // Dark: exclusive hexes first, the shared #1C1D2B inherits from the nearest labelled dark px.
  const queue: number[] = [];
  for (let i = 0; i < n; i += 1) {
    if (famOf(i) !== FAM_DARK) continue;
    band[i] = bandOf(i);
    const f = flagsOf(i);
    if (f & FLAG_BOOT_ONLY) {
      mat[i] = MAT_BOOT;
      queue.push(i);
    } else if (f & FLAG_SHORTS_ONLY) {
      mat[i] = MAT_SHORTS;
      queue.push(i);
    }
  }
  for (let q = 0; q < queue.length; q += 1) {
    const i = queue[q]!;
    forEachNeighbour8(i, w, h, (j) => {
      if (famOf(j) === FAM_DARK && mat[j] === MAT_NONE) {
        mat[j] = mat[i]!;
        queue.push(j);
      }
    });
  }
  for (let i = 0; i < n; i += 1) {
    if (famOf(i) !== FAM_DARK || mat[i] !== MAT_NONE) continue;
    let touchesSock = false;
    forEachNeighbour8(i, w, h, (j) => {
      if (mat[j] === MAT_SOCK) touchesSock = true;
    });
    mat[i] = touchesSock ? MAT_BOOT : MAT_SHORTS;
  }

  // Skin components: glove (contains #E49548 or hangs off a sleeve), face (touches hair), leg.
  const skinComps = findComponents(
    w,
    h,
    (i) => famOf(i) === FAM_SKIN || (famOf(i) === FAM_HAIR_OR_SKIN && mat[i] === MAT_NONE)
  );
  for (const c of skinComps) {
    let hasGloveMark = false;
    const touches = new Set<number>();
    for (const i of c.pixels) {
      if (flagsOf(i) & FLAG_GLOVE_MARK) hasGloveMark = true;
      forEachNeighbour8(i, w, h, (j) => {
        const m = mat[j]!;
        if (m !== MAT_NONE && m !== MAT_OUTLINE) touches.add(m);
      });
    }
    let m: number;
    if (hasGloveMark) m = MAT_GLOVE;
    else if (touches.has(MAT_HAIR)) m = MAT_FACE;
    else if (upright) {
      if (shortsMaxY >= 0 && c.minY >= shortsMaxY - 1) m = MAT_LEG;
      else if (touches.has(MAT_SHORTS) && c.maxY > shortsMaxY) m = MAT_LEG;
      else if (touches.has(MAT_SOCK)) m = MAT_LEG;
      else m = MAT_GLOVE;
    } else if (touches.has(MAT_SHORTS) || touches.has(MAT_SOCK) || touches.has(MAT_BOOT)) {
      m = MAT_LEG;
    } else if (touches.has(MAT_SHIRT)) {
      m = MAT_GLOVE;
    } else {
      m = nearestMaterialRole(c, mat, w, h);
    }
    for (const i of c.pixels) {
      mat[i] = m;
      band[i] = famOf(i) === FAM_HAIR_OR_SKIN ? 0 : bandOf(i);
    }
  }

  return { w, h, mat, band };
}

function nearestMaterialRole(c: PixelComponent, mat: Uint8Array, w: number, h: number): number {
  for (let r = 2; r <= 3; r += 1) {
    for (const i of c.pixels) {
      const x = i % w;
      const y = (i - x) / w;
      for (let dy = -r; dy <= r; dy += 1) {
        for (let dx = -r; dx <= r; dx += 1) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const m = mat[ny * w + nx]!;
          if (m === MAT_HAIR) return MAT_FACE;
          if (m === MAT_SHIRT) return MAT_GLOVE;
          if (m === MAT_SHORTS || m === MAT_SOCK || m === MAT_BOOT) return MAT_LEG;
        }
      }
    }
  }
  return MAT_GLOVE;
}

interface PixelBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  count: number;
  sumX: number;
  sumY: number;
}

function materialBounds(
  lab: NpcLabelMap,
  mats: readonly number[],
  filter?: (x: number, y: number) => boolean
): PixelBounds | null {
  const b: PixelBounds = { minX: lab.w, minY: lab.h, maxX: -1, maxY: -1, count: 0, sumX: 0, sumY: 0 };
  let wanted = 0;
  for (const m of mats) wanted |= 1 << m;
  for (let i = 0; i < lab.w * lab.h; i += 1) {
    if (!((wanted >> lab.mat[i]!) & 1)) continue;
    const x = i % lab.w;
    const y = (i - x) / lab.w;
    if (filter && !filter(x, y)) continue;
    if (x < b.minX) b.minX = x;
    if (x > b.maxX) b.maxX = x;
    if (y < b.minY) b.minY = y;
    if (y > b.maxY) b.maxY = y;
    b.count += 1;
    b.sumX += x;
    b.sumY += y;
  }
  return b.count > 0 ? b : null;
}

interface FigureGeometry {
  readonly shorts: PixelBounds | null;
  readonly shirt: PixelBounds | null;
  readonly face: PixelBounds | null;
  readonly head: PixelBounds | null;
  readonly body: PixelBounds | null;
  /** Torso (waist) columns, inclusive. */
  readonly torsoX0: number;
  readonly torsoX1: number;
  readonly shirtTopY: number;
  readonly gloveL: { x: number; y: number } | null;
  readonly gloveR: { x: number; y: number } | null;
}

function measureFigure(lab: NpcLabelMap, axPx: number): FigureGeometry {
  const shorts = materialBounds(lab, [MAT_SHORTS]);
  const shirt = materialBounds(lab, [MAT_SHIRT]);
  const face = materialBounds(lab, [MAT_FACE]);
  const head = materialBounds(lab, [MAT_FACE, MAT_HAIR]);
  const body = materialBounds(lab, [MAT_SHIRT, MAT_SOCK, MAT_SHORTS, MAT_BOOT, MAT_FACE, MAT_LEG, MAT_GLOVE, MAT_HAIR]);

  let torsoX0 = shirt ? shirt.minX : axPx - 2;
  let torsoX1 = shirt ? shirt.maxX : axPx + 2;
  if (shirt) {
    const rowY = shorts ? Math.max(shirt.minY, shorts.minY - 2) : shirt.maxY;
    const cx = Math.floor(axPx);
    let seed = -1;
    for (let d = 0; d <= 4 && seed < 0; d += 1) {
      for (const x of [cx - d, cx + d]) {
        if (x >= 0 && x < lab.w && lab.mat[rowY * lab.w + x] === MAT_SHIRT) {
          seed = x;
          break;
        }
      }
    }
    if (seed >= 0) {
      torsoX0 = seed;
      torsoX1 = seed;
      while (torsoX0 - 1 >= 0 && lab.mat[rowY * lab.w + torsoX0 - 1] === MAT_SHIRT) torsoX0 -= 1;
      while (torsoX1 + 1 < lab.w && lab.mat[rowY * lab.w + torsoX1 + 1] === MAT_SHIRT) torsoX1 += 1;
    }
  }
  const shirtTop = shirt
    ? materialBounds(lab, [MAT_SHIRT], (x) => x >= torsoX0 && x <= torsoX1)
    : null;

  const gloveL = materialBounds(lab, [MAT_GLOVE], (x) => x < axPx);
  const gloveR = materialBounds(lab, [MAT_GLOVE], (x) => x >= axPx);

  return {
    shorts,
    shirt,
    face,
    head,
    body,
    torsoX0,
    torsoX1,
    shirtTopY: shirtTop ? shirtTop.minY : shirt ? shirt.minY : 0,
    gloveL: gloveL ? { x: gloveL.sumX / gloveL.count, y: gloveL.sumY / gloveL.count } : null,
    gloveR: gloveR ? { x: gloveR.sumX / gloveR.count, y: gloveR.sumY / gloveR.count } : null,
  };
}

// ---------------------------------------------------------------------------------------------
// Pixel helpers (outline-aware primitives)
// ---------------------------------------------------------------------------------------------

type Tones3 = readonly [shadow: string, mid: string, light: string];

function isOpaque(buf: PixelBuffer, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= buf.width || y >= buf.height) return false;
  return (buf.data[(y * buf.width + x) * 4 + 3] ?? 0) >= 128;
}

const OUTLINE_RGB = hexToRgb(OUTLINE_HEX);

function isOutlinePx(buf: PixelBuffer, x: number, y: number): boolean {
  if (!isOpaque(buf, x, y)) return false;
  const i = (y * buf.width + x) * 4;
  return (
    buf.data[i] === OUTLINE_RGB.r &&
    buf.data[i + 1] === OUTLINE_RGB.g &&
    buf.data[i + 2] === OUTLINE_RGB.b
  );
}

function clearPx(buf: PixelBuffer, x: number, y: number): void {
  if (x < 0 || y < 0 || x >= buf.width || y >= buf.height) return;
  const i = (y * buf.width + x) * 4;
  buf.data[i] = 0;
  buf.data[i + 1] = 0;
  buf.data[i + 2] = 0;
  buf.data[i + 3] = 0;
}

/** Removes orphan outline px and closes the silhouette with a 1 px #0E1528 outline. */
function repairOutline(buf: PixelBuffer): void {
  const w = buf.width;
  const h = buf.height;
  const orphan: number[] = [];
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (!isOutlinePx(buf, x, y)) continue;
      let hasBody = false;
      for (let dy = -1; dy <= 1 && !hasBody; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if ((dx || dy) && isOpaque(buf, x + dx, y + dy) && !isOutlinePx(buf, x + dx, y + dy)) {
            hasBody = true;
            break;
          }
        }
      }
      if (!hasBody) orphan.push(y * w + x);
    }
  }
  for (const i of orphan) clearPx(buf, i % w, Math.floor(i / w));
  const add: number[] = [];
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (isOpaque(buf, x, y)) continue;
      const touches =
        (isOpaque(buf, x - 1, y) && !isOutlinePx(buf, x - 1, y)) ||
        (isOpaque(buf, x + 1, y) && !isOutlinePx(buf, x + 1, y)) ||
        (isOpaque(buf, x, y - 1) && !isOutlinePx(buf, x, y - 1)) ||
        (isOpaque(buf, x, y + 1) && !isOutlinePx(buf, x, y + 1));
      if (touches) add.push(y * w + x);
    }
  }
  for (const i of add) buf.setPixel(i % w, Math.floor(i / w), OUTLINE_HEX);
}

/**
 * Cel-shaded capsule (tapered limb) lit from the upper left, with a 1 px #0E1528 outline ring
 * painted first so limbs in front of the torso keep a separating line.
 */
function paintCapsule(
  buf: PixelBuffer,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  r0: number,
  r1: number,
  tones: Tones3,
  outline = true,
  fill = true
): void {
  const rMax = Math.max(r0, r1);
  const minX = Math.floor(Math.min(x0, x1) - rMax - 2);
  const maxX = Math.ceil(Math.max(x0, x1) + rMax + 2);
  const minY = Math.floor(Math.min(y0, y1) - rMax - 2);
  const maxY = Math.ceil(Math.max(y0, y1) + rMax + 2);
  const vx = x1 - x0;
  const vy = y1 - y0;
  const len2 = vx * vx + vy * vy;
  const sample = (px: number, py: number): { d: number; r: number; nx: number; ny: number } => {
    let t = len2 > 0 ? ((px - x0) * vx + (py - y0) * vy) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    const cx = x0 + vx * t;
    const cy = y0 + vy * t;
    const dx = px - cx;
    const dy = py - cy;
    const d = Math.hypot(dx, dy);
    const r = Math.max(0.5, r0 + (r1 - r0) * t);
    return { d, r, nx: d > 0 ? dx / d : 0, ny: d > 0 ? dy / d : 0 };
  };
  if (outline) {
    for (let y = minY; y <= maxY; y += 1) {
      for (let x = minX; x <= maxX; x += 1) {
        const s = sample(x + 0.5, y + 0.5);
        if (s.d > s.r && s.d <= s.r + 1) buf.setPixel(x, y, OUTLINE_HEX);
      }
    }
  }
  if (!fill) return;
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const s = sample(x + 0.5, y + 0.5);
      if (s.d > s.r) continue;
      const lit = (s.nx * -0.8 + s.ny * -0.6) * Math.min(1, s.d / Math.max(0.75, s.r));
      const tone = lit > 0.3 ? tones[2] : lit < -0.3 ? tones[0] : tones[1];
      buf.setPixel(x, y, tone);
    }
  }
}

/** Outlined box prop with a lit top-left edge and a shaded bottom row. */
function paintBox(buf: PixelBuffer, x: number, y: number, w: number, h: number, tones: Tones3): void {
  buf.fillRect(x - 1, y - 1, w + 2, h + 2, OUTLINE_HEX);
  buf.fillRect(x, y, w, h, tones[1]);
  if (h >= 2) buf.fillRect(x, y + h - 1, w, 1, tones[0]);
  buf.fillRect(x, y, w, 1, tones[2]);
  if (w >= 3 && h >= 3) buf.fillRect(x, y + 1, 1, h - 2, tones[2]);
}

function paintTemplate(rows: readonly string[], palette: Readonly<Record<string, string>>): PixelBuffer {
  const h = rows.length;
  const w = rows.reduce((m, r) => Math.max(m, r.length), 0);
  const buf = new PixelBuffer(w, h);
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x += 1) {
      const hex = palette[row[x]!];
      if (hex) buf.setPixel(x, y, hex);
    }
  });
  return buf;
}

// ---------------------------------------------------------------------------------------------
// Base frames: real Option A keeper cells, or the procedural fallback in the same palette
// ---------------------------------------------------------------------------------------------

interface BaseKeeperFrame {
  buf: PixelBuffer;
  axPx: number;
  readonly cls: OptionAKeeperFrameClass;
}

const FALLBACK_CELL_DIMS: Readonly<Record<KeeperSizeBucket, readonly [number, number]>> = {
  14: [22, 20],
  20: [30, 28],
  30: [46, 38],
  44: [66, 52],
  68: [102, 80],
  96: [144, 112],
};

function framePad(bucket: KeeperSizeBucket): number {
  return Math.ceil(bucket * 0.35) + 3;
}

/** npc-pass.png / npc-shoot.png cell (same cells / anchors as the keeper sheet), or null without the sheet. */
function cutNpcSheetFrame(sheet: PixelBuffer | undefined, cell: ReturnType<typeof npcPassCell>, bucket: KeeperSizeBucket): BaseKeeperFrame | null {
  if (!sheet || !cell) return null;
  const pad = framePad(bucket);
  const buf = new PixelBuffer(cell.cellW + pad * 2, cell.cellH + pad * 2);
  buf.blitFrom(sheet, cell.rect[0], cell.rect[1], cell.rect[2], cell.rect[3], pad, pad);
  for (let i = 3; i < buf.data.length; i += 4) {
    buf.data[i] = (buf.data[i] ?? 0) >= 128 ? 255 : 0;
  }
  return { buf, axPx: cell.ax + pad, cls: "UPRIGHT" };
}

function cutKeeperBaseFrame(
  source: NpcKeeperSheetSource,
  frameId: OptionAKeeperFrameId,
  bucket: KeeperSizeBucket
): BaseKeeperFrame | null {
  const meta = source.manifest.keeper.buckets[String(bucket)];
  if (!meta) return null;
  const resolved = resolveKeeperFrameForBucket(frameId, bucket);
  const id = meta.rects[resolved] ? resolved : frameId;
  const rect = meta.rects[id];
  if (!rect) return null;
  const pad = framePad(bucket);
  const buf = new PixelBuffer(meta.cellW + pad * 2, meta.cellH + pad * 2);
  buf.blitFrom(source.keeperSheet, rect[0], rect[1], rect[2], rect[3], pad, pad);
  for (let i = 3; i < buf.data.length; i += 4) {
    buf.data[i] = (buf.data[i] ?? 0) >= 128 ? 255 : 0;
  }
  const cls = (meta.cls?.[id] as OptionAKeeperFrameClass | undefined) ?? getOptionAKeeperFrameClass(id);
  return { buf, axPx: meta.ax + pad, cls };
}

type Joint = readonly [x: number, y: number];
interface Skeleton {
  head: Joint;
  neck: Joint;
  shL: Joint;
  shR: Joint;
  elL: Joint;
  elR: Joint;
  haL: Joint;
  haR: Joint;
  hiL: Joint;
  hiR: Joint;
  knL: Joint;
  knR: Joint;
  anL: Joint;
  anR: Joint;
}

const UPRIGHT_SKELETON: Skeleton = {
  head: [0, 0.915],
  neck: [0, 0.83],
  shL: [-0.12, 0.79],
  shR: [0.12, 0.79],
  elL: [-0.16, 0.64],
  elR: [0.16, 0.64],
  haL: [-0.17, 0.51],
  haR: [0.17, 0.51],
  hiL: [-0.065, 0.5],
  hiR: [0.065, 0.5],
  knL: [-0.075, 0.27],
  knR: [0.075, 0.27],
  anL: [-0.08, 0.05],
  anR: [0.08, 0.05],
};

function shiftUpper(s: Skeleton, dy: number): Skeleton {
  const m = (j: Joint): Joint => [j[0], j[1] - dy];
  return {
    ...s,
    head: m(s.head),
    neck: m(s.neck),
    shL: m(s.shL),
    shR: m(s.shR),
    elL: m(s.elL),
    elR: m(s.elR),
    haL: m(s.haL),
    haR: m(s.haR),
    hiL: m(s.hiL),
    hiR: m(s.hiR),
  };
}

function mapSkeleton(s: Skeleton, fn: (j: Joint) => Joint): Skeleton {
  return {
    head: fn(s.head),
    neck: fn(s.neck),
    shL: fn(s.shL),
    shR: fn(s.shR),
    elL: fn(s.elL),
    elR: fn(s.elR),
    haL: fn(s.haL),
    haR: fn(s.haR),
    hiL: fn(s.hiL),
    hiR: fn(s.hiR),
    knL: fn(s.knL),
    knR: fn(s.knR),
    anL: fn(s.anL),
    anR: fn(s.anR),
  };
}

function rotateSkeleton(s: Skeleton, deg: number, pivot: Joint): Skeleton {
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a);
  const sn = Math.sin(a);
  return mapSkeleton(s, ([x, y]) => {
    const dx = x - pivot[0];
    const dy = y - pivot[1];
    return [pivot[0] + dx * c - dy * sn, pivot[1] + dx * sn + dy * c];
  });
}

function mirrorSkeleton(s: Skeleton): Skeleton {
  const m = (j: Joint): Joint => [-j[0], j[1]];
  return {
    head: m(s.head),
    neck: m(s.neck),
    shL: m(s.shR),
    shR: m(s.shL),
    elL: m(s.elR),
    elR: m(s.elL),
    haL: m(s.haR),
    haR: m(s.haL),
    hiL: m(s.hiR),
    hiR: m(s.hiL),
    knL: m(s.knR),
    knR: m(s.knL),
    anL: m(s.anR),
    anR: m(s.anL),
  };
}

function groundSkeleton(s: Skeleton, clearance: number): Skeleton {
  const ys = Object.values(s).map((j: Joint) => j[1]);
  const minY = Math.min(...ys);
  return mapSkeleton(s, ([x, y]) => [x, y - minY + clearance]);
}

function proceduralSkeleton(frameId: NpcBaseFrameId): { s: Skeleton; cls: OptionAKeeperFrameClass } {
  const u = UPRIGHT_SKELETON;
  switch (frameId) {
    case "beaten":
      return { s: { ...u, elL: [-0.14, 0.64], elR: [0.14, 0.64], haL: [-0.13, 0.5], haR: [0.13, 0.5] }, cls: "UPRIGHT" };
    case "ready_0":
    case "ready_1":
    case "set": {
      const deep = frameId === "set" ? 0.07 : 0.04;
      const s = shiftUpper(u, deep);
      return {
        s: {
          ...s,
          elL: [-0.2, 0.62 - deep * 0.3],
          elR: [0.2, 0.62 - deep * 0.3],
          haL: [-0.25, 0.52 - deep * 0.3],
          haR: [0.25, 0.52 - deep * 0.3],
          knL: [-0.12 - deep * 0.3, 0.25],
          knR: [0.12 + deep * 0.3, 0.25],
          anL: [-0.13, 0.05],
          anR: [0.13, 0.05],
        },
        cls: "UPRIGHT",
      };
    }
    case "jump_reach":
      return { s: { ...u, elL: [-0.15, 0.97], elR: [0.15, 0.97], haL: [-0.17, 1.1], haR: [0.17, 1.1] }, cls: "VERT_AIR" };
    case "backpedal_0":
    case "backpedal_1": {
      const s: Skeleton = {
        ...u,
        elL: [-0.24, 0.75],
        elR: [0.24, 0.75],
        haL: [-0.33, 0.73],
        haR: [0.33, 0.73],
        knR: [0.09, 0.3],
        anR: [0.12, 0.12],
      };
      return { s: frameId === "backpedal_1" ? mirrorSkeleton(s) : s, cls: "UPRIGHT" };
    }
    case "rush_0":
      return {
        s: {
          ...u,
          knL: [-0.05, 0.33],
          anL: [-0.06, 0.15],
          elL: [-0.18, 0.68],
          haL: [-0.12, 0.58],
          elR: [0.19, 0.62],
          haR: [0.24, 0.7],
        },
        cls: "UPRIGHT",
      };
    case "push_l":
    case "push_r": {
      const lean = rotateSkeleton({ ...u, elL: [-0.22, 0.9], haL: [-0.28, 1.0], knR: [0.14, 0.3], anR: [0.22, 0.16] }, 22, [0, 0]);
      const s = groundSkeleton(lean, 0.05);
      return { s: frameId === "push_r" ? mirrorSkeleton(s) : s, cls: "LOW" };
    }
    case "kneel_beaten": {
      const s = shiftUpper(u, 0.17);
      return {
        s: { ...s, knL: [-0.09, 0.18], knR: [0.09, 0.18], anL: [-0.08, 0.04], anR: [0.08, 0.04], haL: [-0.13, 0.36], haR: [0.13, 0.36] },
        cls: "LOW",
      };
    }
    case "lie_beaten_l":
    case "lie_beaten_r":
    case "land_slide_l":
    case "land_slide_r": {
      const deg = frameId.startsWith("land_slide") ? 75 : 90;
      const s = groundSkeleton(rotateSkeleton({ ...u, elL: [-0.2, 0.7], haL: [-0.26, 0.82] }, deg, [0, 0.5]), 0.06);
      const centred = mapSkeleton(s, ([x, y]) => [x + 0.0, y]);
      return { s: frameId.endsWith("_r") ? mirrorSkeleton(centred) : centred, cls: "LYING" };
    }
    // Small shot fallback if the optional sheet failed to load. Keep the planted left
    // foot and draw the right heel rising, striking, then crossing the standing leg.
    case "shoot_plant":
    case "shoot_swing":
    case "shoot_contact":
    case "shoot_follow": {
      const leg = {
        shoot_plant: { knR: [0.1, 0.32], anR: [0.24, 0.18] },
        shoot_swing: { knR: [0.17, 0.28], anR: [0.32, 0.33] },
        shoot_contact: { knR: [0.16, 0.29], anR: [0.26, 0.08] },
        shoot_follow: { knR: [-0.16, 0.4], anR: [-0.34, 0.31] },
      } as const;
      return { s: { ...u, ...leg[frameId], haL: [-0.32, 0.61], haR: [0.31, 0.66] }, cls: "UPRIGHT" };
    }
    // Headless fallback for npc-pass.png (front view, right foot = screen left).
    case "pass_plant":
      return { s: { ...u, elL: [-0.2, 0.7], haL: [-0.3, 0.66], elR: [0.22, 0.68], haR: [0.3, 0.6], knL: [-0.04, 0.3], anL: [0.02, 0.16] }, cls: "UPRIGHT" };
    case "pass_swing":
      return { s: { ...u, elL: [-0.2, 0.7], haL: [-0.3, 0.64], elR: [0.22, 0.68], haR: [0.3, 0.6], knL: [-0.12, 0.32], anL: [-0.1, 0.12] }, cls: "UPRIGHT" };
    case "pass_contact":
      return { s: { ...u, elL: [-0.22, 0.7], haL: [-0.32, 0.68], elR: [0.22, 0.7], haR: [0.32, 0.66], knL: [-0.16, 0.3], anL: [-0.26, 0.14] }, cls: "UPRIGHT" };
    case "pass_follow":
      return { s: { ...u, elL: [-0.24, 0.72], haL: [-0.34, 0.7], elR: [0.22, 0.72], haR: [0.32, 0.7], knL: [-0.2, 0.42], anL: [-0.36, 0.34] }, cls: "UPRIGHT" };
    default:
      return { s: u, cls: "UPRIGHT" };
  }
}

const SRC_SHIRT: Tones3 = ["#205358", "#256F6F", "#2FA18F"];
const SRC_SOCK: Tones3 = ["#236164", "#287975", "#48897A"];
const SRC_SHORTS: Tones3 = ["#1C1D2B", "#212630", "#32333A"];
const SRC_BOOT: Tones3 = ["#272831", "#394347", "#4D4C4A"];
const SRC_SKIN: Tones3 = ["#A47A59", "#CC7F48", "#F2BF94"];
const SRC_GLOVE: Tones3 = ["#9A5E3A", "#E49548", "#F2BF94"];
const SRC_HAIR: Tones3 = ["#1F202D", "#473A37", "#735340"];

/** Headless fallback: a cel-shaded figure drawn in the keeper source palette. */
function drawProceduralBaseFrame(frameId: NpcBaseFrameId, bucket: KeeperSizeBucket): BaseKeeperFrame {
  const [cellW, cellH] = FALLBACK_CELL_DIMS[bucket];
  const pad = framePad(bucket);
  const buf = new PixelBuffer(cellW + pad * 2, cellH + pad * 2);
  const axPx = pad + Math.round(cellW / 2);
  const groundY = pad + cellH - Math.max(2, Math.round(cellH * 0.08));
  const S = bucket * 0.92;
  const { s, cls } = proceduralSkeleton(frameId);
  const P = (j: Joint): [number, number] => [axPx + j[0] * S, groundY - j[1] * S];
  const R = (u: number): number => Math.max(0.5, u * S);
  const limb = (a: Joint, b: Joint, ra: number, rb: number, tones: Tones3): void => {
    const [x0, y0] = P(a);
    const [x1, y1] = P(b);
    paintCapsule(buf, x0, y0, x1, y1, R(ra), R(rb), tones);
  };
  const mix = (a: Joint, b: Joint, t: number): Joint => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  // Legs: thigh skin, shin skin → sock, boot.
  for (const [hi, kn, an] of [
    [s.hiL, s.knL, s.anL],
    [s.hiR, s.knR, s.anR],
  ] as const) {
    limb(hi, kn, 0.045, 0.038, SRC_SKIN);
    const mid = mix(kn, an, 0.35);
    limb(kn, mid, 0.036, 0.034, SRC_SKIN);
    limb(mid, an, 0.036, 0.032, SRC_SOCK);
    limb(an, [an[0], an[1] - 0.02], 0.042, 0.04, SRC_BOOT);
  }
  // Shorts + torso.
  const hipC = mix(s.hiL, s.hiR, 0.5);
  limb(s.hiL, s.hiR, 0.075, 0.075, SRC_SHORTS);
  limb(mix(hipC, s.neck, 0.1), [hipC[0], hipC[1] - 0.05], 0.085, 0.08, SRC_SHORTS);
  limb(mix(s.neck, hipC, 0.12), mix(hipC, s.neck, 0.22), 0.105, 0.09, SRC_SHIRT);
  // Arms (long sleeves) + hands.
  for (const [sh, el, ha] of [
    [s.shL, s.elL, s.haL],
    [s.shR, s.elR, s.haR],
  ] as const) {
    limb(sh, el, 0.034, 0.031, SRC_SHIRT);
    limb(el, ha, 0.031, 0.028, SRC_SHIRT);
    limb(ha, ha, 0.042, 0.042, SRC_GLOVE);
  }
  // Neck + head with hair cap on the side away from the neck.
  limb(s.neck, mix(s.neck, s.head, 0.5), 0.03, 0.03, SRC_SKIN);
  const [hx, hy] = P(s.head);
  const hr = R(0.075);
  paintCapsule(buf, hx, hy, hx, hy, hr, hr, SRC_SKIN);
  const [nx, ny] = P(s.neck);
  const dirX = (hx - nx) / Math.max(0.001, Math.hypot(hx - nx, hy - ny));
  const dirY = (hy - ny) / Math.max(0.001, Math.hypot(hx - nx, hy - ny));
  for (let y = Math.floor(hy - hr - 1); y <= Math.ceil(hy + hr + 1); y += 1) {
    for (let x = Math.floor(hx - hr - 1); x <= Math.ceil(hx + hr + 1); x += 1) {
      const dx = x + 0.5 - hx;
      const dy = y + 0.5 - hy;
      const d = Math.hypot(dx, dy);
      if (d > hr) continue;
      if ((dx * dirX + dy * dirY) / hr > 0.05) {
        const lit = (dx * -0.8 + dy * -0.6) / hr;
        buf.setPixel(x, y, lit > 0.3 ? SRC_HAIR[2] : lit < -0.3 ? SRC_HAIR[0] : SRC_HAIR[1]);
      }
    }
  }
  repairOutline(buf);
  return { buf, axPx, cls };
}

function acquireBaseFrame(
  source: NpcKeeperSheetSource | null,
  frameId: NpcBaseFrameId,
  bucket: KeeperSizeBucket
): BaseKeeperFrame {
  if (source) {
    const real = isNpcPassFrame(frameId)
      ? cutNpcSheetFrame(source.npcPassSheet, npcPassCell(frameId, bucket), bucket)
      : isNpcShootFrame(frameId)
        ? cutNpcSheetFrame(source.npcShootSheet, npcShootCell(frameId, bucket), bucket)
        : cutKeeperBaseFrame(source, frameId, bucket);
    if (real) return real;
  }
  return drawProceduralBaseFrame(frameId, bucket);
}

/**
 * A base frame after every edit that does not depend on theme, kit, tone or hair. Segmenting and
 * measuring a frame costs far more than recolouring it, and one clip asks for the same frame in
 * many looks. Shared between builds: nothing may write to `lab` once it is in the cache.
 */
interface PreparedFrame {
  readonly lab: NpcLabelMap;
  readonly figure: FigureGeometry;
  readonly axPx: number;
  readonly upright: boolean;
}

/** Least recently used frames go first. One b96 frame is about 80 KB. */
const PREPARED_FRAME_BUDGET_BYTES = 8 * 1024 * 1024;
const preparedFrames = new Map<string, PreparedFrame>();
let preparedBytes = 0;
/** Sheets are told apart by identity; the id keeps the cache from holding a dropped sheet. */
const sheetIds = new WeakMap<object, number>();
let nextSheetId = 1;

function sheetId(sheet: object | null): number {
  if (!sheet) return 0;
  let id = sheetIds.get(sheet);
  if (id === undefined) {
    id = nextSheetId++;
    sheetIds.set(sheet, id);
  }
  return id;
}

function preparedFrame(
  key: string,
  build: () => { readonly lab: NpcLabelMap; readonly axPx: number; readonly cls: OptionAKeeperFrameClass }
): PreparedFrame {
  const hit = preparedFrames.get(key);
  if (hit) {
    preparedFrames.delete(key);
    preparedFrames.set(key, hit);
    return hit;
  }
  const { lab, axPx, cls } = build();
  const made: PreparedFrame = { lab, figure: measureFigure(lab, axPx), axPx, upright: isUprightClass(cls) };
  preparedFrames.set(key, made);
  preparedBytes += lab.mat.length * 2;
  for (const [oldKey, old] of preparedFrames) {
    if (preparedBytes <= PREPARED_FRAME_BUDGET_BYTES) break;
    preparedFrames.delete(oldKey);
    preparedBytes -= old.lab.mat.length * 2;
  }
  return made;
}

function flipBaseFrame(frame: BaseKeeperFrame): void {
  const src = frame.buf;
  const out = new PixelBuffer(src.width, src.height);
  out.blitFrom(src, 0, 0, src.width, src.height, 0, 0, true);
  frame.buf = out;
  frame.axPx = src.width - frame.axPx;
}

// ---------------------------------------------------------------------------------------------
// Edits: arms, facepalm, glove → hand size
// ---------------------------------------------------------------------------------------------

function applyArmGesture(
  frame: BaseKeeperFrame,
  lab: NpcLabelMap,
  gesture: ArmGesture,
  bucket: KeeperSizeBucket,
  keeperHands: boolean,
  lift: boolean
): void {
  const buf = frame.buf;
  const g = measureFigure(lab, frame.axPx);
  if (!g.shirt || !g.head) return;
  const b = bucket;
  const sides: Array<-1 | 1> =
    gesture === "scratch" || gesture === "drink" || gesture === "camera_shoulder" ? [1] : [-1, 1];
  const ax = frame.axPx;

  const r = Math.max(0.5, b * 0.03);
  const rHand = Math.max(0.6, b * 0.036);
  const shoulderY = g.shirtTopY + Math.max(1, b * 0.06);
  const keepTopY = shoulderY + r * 0.5;
  // Shoulder joints: outermost shirt px on the shoulder row (measured before erasing).
  const row = Math.round(shoulderY);
  let rowMinX = -1;
  let rowMaxX = -1;
  for (let x = 0; x < lab.w; x += 1) {
    if (lab.mat[row * lab.w + x] !== MAT_SHIRT) continue;
    if (rowMinX < 0) rowMinX = x;
    rowMaxX = x;
  }
  if (rowMinX < 0) {
    rowMinX = g.torsoX0;
    rowMaxX = g.torsoX1;
  }

  // Erase the replaced arms below the deltoids (sleeves outside the waist columns + hands).
  for (let y = 0; y < lab.h; y += 1) {
    for (let x = 0; x < lab.w; x += 1) {
      const m = lab.mat[y * lab.w + x]!;
      const side: -1 | 1 = x < ax ? -1 : 1;
      if (!sides.includes(side)) continue;
      const outside = x < g.torsoX0 || x > g.torsoX1;
      if (m === MAT_GLOVE || (m === MAT_SHIRT && outside && y > keepTopY)) clearPx(buf, x, y);
    }
  }
  repairOutline(buf);

  const headTop = g.head.minY;
  const headBot = g.face ? g.face.maxY : g.head.maxY;
  const headCx = (g.head.minX + g.head.maxX + 1) / 2;
  const headHalfW = (g.head.maxX - g.head.minX + 1) / 2;
  const waistY = g.shorts ? g.shorts.minY : g.shirt.maxY;
  const hipL = g.shorts ? g.shorts.minX + 0.5 : g.torsoX0;
  const hipR = g.shorts ? g.shorts.maxX + 0.5 : g.torsoX1 + 1;
  const liftPx = lift ? 1 : 0;
  const handTones = keeperHands ? SRC_GLOVE : SRC_SKIN;

  for (const side of sides) {
    const sx = side < 0 ? rowMinX + r * 0.9 : rowMaxX + 1 - r * 0.9;
    const sy = shoulderY;
    let ex: number;
    let ey: number;
    let hx: number;
    let hy: number;
    const mode: ArmGesture =
      gesture === "scratch" ? (side > 0 ? "head" : "hips") : gesture;
    switch (mode) {
      case "hips":
        ex = sx + side * b * 0.1;
        ey = sy + b * 0.13;
        hx = (side < 0 ? hipL : hipR) + side * r * 0.2;
        hy = waistY + b * 0.005;
        break;
      case "head":
        ex = sx + side * (b * 0.15 + liftPx);
        ey = (sy + headTop) / 2 - liftPx;
        hx = headCx + side * headHalfW * 0.55;
        hy = headTop + (headBot - headTop) * 0.2 - liftPx;
        break;
      case "drink":
        ex = sx + side * b * 0.09;
        ey = sy + b * 0.11;
        hx = headCx + side * headHalfW * 0.35;
        hy = headBot - b * 0.01;
        break;
      case "camera_shoulder":
        ex = sx + side * b * 0.1;
        ey = sy + b * 0.05;
        hx = headCx + side * headHalfW * 1.25;
        hy = headTop + (headBot - headTop) * 0.75;
        break;
      case "camera_eye":
        ex = sx + side * b * 0.1;
        ey = sy + b * 0.08;
        hx = headCx + side * headHalfW * 0.9;
        hy = headTop + (headBot - headTop) * 0.6;
        break;
      case "camera_chest":
      default:
        ex = sx + side * b * 0.09;
        ey = sy + b * 0.1;
        hx = headCx + side * headHalfW * 0.75;
        hy = headBot + b * 0.07;
        break;
    }
    paintCapsule(buf, sx, sy, ex, ey, r * 1.05, r, SRC_SHIRT);
    paintCapsule(buf, ex, ey, hx, hy, r, r * 0.95, SRC_SHIRT);
    paintCapsule(buf, hx, hy, hx, hy, rHand, rHand, handTones);
  }
  repairOutline(buf);
}

function applyFacepalm(frame: BaseKeeperFrame, lab: NpcLabelMap, bucket: KeeperSizeBucket): void {
  const g = measureFigure(lab, frame.axPx);
  if (!g.face || !g.body) return;
  const fx = g.face.sumX / g.face.count + 0.5;
  const fy = g.face.sumY / g.face.count;
  const bx = (g.body.minX + g.body.maxX) / 2;
  const r = Math.max(0.5, bucket * 0.028);
  const ex = fx + (bx - fx) * 0.35;
  const ey = fy - bucket * 0.06;
  paintCapsule(frame.buf, ex, ey, fx, fy, r, r, SRC_SHIRT);
  const rh = Math.max(0.6, bucket * 0.036);
  paintCapsule(frame.buf, fx, fy, fx, fy, rh, rh, SRC_SKIN);
  repairOutline(frame.buf);
}

const gloveShrinkPasses = (bucket: KeeperSizeBucket): number => (bucket >= 96 ? 2 : bucket >= 44 ? 1 : 0);

/** Keeper gloves are oversized for bare hands: shave `iterations` px off their silhouette. */
function shrinkGloves(buf: PixelBuffer, lab: NpcLabelMap, iterations: number): void {
  const w = lab.w;
  for (let it = 0; it < iterations; it += 1) {
    const toEdge: number[] = [];
    for (let i = 0; i < w * lab.h; i += 1) {
      if (lab.mat[i] !== MAT_GLOVE) continue;
      const x = i % w;
      const y = (i - x) / w;
      const exterior = (nx: number, ny: number): boolean => {
        if (!isOpaque(buf, nx, ny)) return true;
        if (!isOutlinePx(buf, nx, ny)) return false;
        for (let dy = -1; dy <= 1; dy += 1) {
          for (let dx = -1; dx <= 1; dx += 1) {
            if (!isOpaque(buf, nx + dx, ny + dy)) return true;
          }
        }
        return false;
      };
      if (exterior(x - 1, y) || exterior(x + 1, y) || exterior(x, y - 1) || exterior(x, y + 1)) toEdge.push(i);
    }
    const glovePx = materialBounds(lab, [MAT_GLOVE]);
    if (!glovePx || toEdge.length >= glovePx.count * 0.7) return;
    for (const i of toEdge) {
      lab.mat[i] = MAT_OUTLINE;
      buf.setPixel(i % w, Math.floor(i / w), OUTLINE_HEX);
    }
    for (let i = 0; i < w * lab.h; i += 1) {
      const x = i % w;
      const y = (i - x) / w;
      if (!isOutlinePx(buf, x, y)) continue;
      let body = false;
      for (let dy = -1; dy <= 1 && !body; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if ((dx || dy) && isOpaque(buf, x + dx, y + dy) && !isOutlinePx(buf, x + dx, y + dy)) {
            body = true;
            break;
          }
        }
      }
      if (!body) {
        clearPx(buf, x, y);
        lab.mat[i] = MAT_NONE;
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Role palettes
// ---------------------------------------------------------------------------------------------

type Ramp4 = readonly [string, string, string, string];
type Ramp5 = readonly [string, string, string, string, string];

/** Skin tone 0 = the keeper's own cel ramp; 1/2 = NEW hue-shifted ramps after skin_tone_b/c. */
const SKIN_TONES: readonly [Ramp5, Ramp5, Ramp5] = [
  ["#9A5E3A", "#A47A59", "#CC7F48", "#E6AF83", "#F2BF94"],
  ["#6A3A28", "#7A5040", "#9C5F38", "#B98052", "#C9956A"],
  ["#3A221E", "#4A3128", "#673F2C", "#84583C", "#98694A"],
];
const HAIR_TONES: readonly [Ramp4, Ramp4, Ramp4] = [
  ["#1F202D", "#473A37", "#735340", "#9A5E3A"],
  ["#120D0D", "#30241D", "#474533", "#5C5A44"],
  ["#0E0E16", "#1A1820", "#2A2630", "#3C3640"],
];

const RAMP = {
  keeperShirt: ["#205358", "#256F6F", "#2FA18F", "#4AA58F"],
  keeperSock: ["#236164", "#287975", "#2F998A", "#4AA58F"],
  keeperShorts: ["#1C1D2B", "#212630", "#32333A", "#393C42"],
  boots: ["#1C1D2B", "#272831", "#394347", "#4D4C4A"],
  /** crowd_cool + NEW rim step. */
  rivalShirt: ["#2C344B", "#415D70", "#5E898C", "#86ABA6"],
  rivalSock: ["#2C344B", "#415D70", "#5E898C", "#86ABA6"],
  /** goal_frame_white, shifted one step up so the shorts read white. */
  rivalShorts: ["#8A95A8", "#BFCCCF", "#F3F6F5", "#F3F6F5"],
  /** board_casing + 2 NEW lifted steps (charcoal must still read on the night pitch). */
  refShirt: ["#1D202B", "#31393F", "#454F57", "#5C6870"],
  refShorts: ["#0D0D11", "#1D202B", "#31393F", "#31393F"],
  refSock: ["#0D0D11", "#1D202B", "#31393F", "#454F57"],
  refTrim: ["#B7701F", "#ECA82C", "#FBD65D", "#F7EDA3"],
  hiVis: ["#B7701F", "#E7A22A", "#FBD65D", "#F7EDA3"],
  jacket: ["#1F1F2D", "#2D2E46", "#3F485C", "#526370"],
  trousers: ["#0F0F15", "#1F1F2D", "#2D2E46", "#3F485C"],
  coat: ["#1F1F2D", "#2D2E46", "#3F485C", "#526370"],
  scarf: ["#2C344B", "#415D70", "#5E898C", "#86ABA6"],
  beanie: ["#4D1931", "#8D1A36", "#C32427", "#CA735E"],
  snow: ["#9EC2D1", "#CAE0E2", "#F2F7F7", "#F2F7F7"],
  silver: ["#8A95A8", "#BFCCCF", "#F3F6F5", "#F3F6F5"],
} as const satisfies Record<string, Ramp4>;

type PaletteRole = "defender" | "referee" | "manager" | "media" | "keeper";

interface RolePalette {
  readonly shirt: Ramp4;
  readonly sock: Ramp4;
  readonly shorts: Ramp4;
  readonly boot: Ramp4;
  readonly skin: Ramp5;
  readonly hair: Ramp4;
  readonly glove: Ramp5;
  /** null = bare legs (skin). */
  readonly legs: Ramp4 | null;
}

function paletteFor(role: PaletteRole, tone: NpcSkinToneIdx): RolePalette {
  const skin = SKIN_TONES[tone];
  const hair = HAIR_TONES[tone];
  switch (role) {
    case "keeper":
      return {
        shirt: RAMP.keeperShirt,
        sock: RAMP.keeperSock,
        shorts: RAMP.keeperShorts,
        boot: RAMP.boots,
        skin: SKIN_TONES[0],
        hair: HAIR_TONES[0],
        glove: SKIN_TONES[0],
        legs: null,
      };
    case "referee":
      return { shirt: RAMP.refShirt, sock: RAMP.refSock, shorts: RAMP.refShorts, boot: RAMP.boots, skin, hair, glove: skin, legs: null };
    case "manager":
      return { shirt: RAMP.coat, sock: RAMP.trousers, shorts: RAMP.coat, boot: RAMP.boots, skin, hair, glove: skin, legs: RAMP.trousers };
    case "media":
      return { shirt: RAMP.jacket, sock: RAMP.trousers, shorts: RAMP.trousers, boot: RAMP.boots, skin, hair, glove: skin, legs: RAMP.trousers };
    case "defender":
    default:
      return { shirt: RAMP.rivalShirt, sock: RAMP.rivalSock, shorts: RAMP.rivalShorts, boot: RAMP.boots, skin, hair, glove: skin, legs: null };
  }
}

const SKIN5_TO_4 = [0, 0, 1, 2, 3] as const;
const SKIN5_TO_HAIR = [0, 1, 1, 2, 3] as const;

/** Bands run 0..4, so a (material, band) pair indexes a small table of packed RGBA pixels. */
const BAND_COUNT = 5;

function paletteHex(m: number, band: number, pal: RolePalette, back: boolean): string {
  switch (m) {
    case MAT_SHIRT:
      return pal.shirt[Math.min(3, band)]!;
    case MAT_SOCK:
      return pal.sock[Math.min(3, band)]!;
    case MAT_SHORTS:
      return pal.shorts[Math.min(3, band)]!;
    case MAT_BOOT:
      return pal.boot[Math.min(3, band)]!;
    case MAT_FACE:
      return back ? pal.hair[SKIN5_TO_HAIR[band]!]! : pal.skin[band]!;
    case MAT_LEG:
      return pal.legs ? pal.legs[SKIN5_TO_4[band]!]! : pal.skin[band]!;
    case MAT_GLOVE:
      return pal.glove[band]!;
    case MAT_HAIR:
      return pal.hair[Math.min(3, band)]!;
    default:
      return OUTLINE_HEX;
  }
}

function recolorFrame(lab: NpcLabelMap, pal: RolePalette, back: boolean): PixelBuffer {
  const out = new PixelBuffer(lab.w, lab.h);
  const rgba = new Uint8ClampedArray((MAT_HAIR + 1) * BAND_COUNT * 4);
  for (let m = MAT_OUTLINE; m <= MAT_HAIR; m += 1) {
    for (let band = 0; band < BAND_COUNT; band += 1) {
      const { r, g, b } = hexToRgb(paletteHex(m, band, pal, back));
      rgba.set([r, g, b, 255], (m * BAND_COUNT + band) * 4);
    }
  }
  const table = new Uint32Array(rgba.buffer);
  const px = new Uint32Array(out.data.buffer);
  for (let i = 0; i < px.length; i += 1) {
    const m = lab.mat[i]!;
    if (m !== MAT_NONE) px[i] = table[m * BAND_COUNT + Math.min(BAND_COUNT - 1, lab.band[i]!)]!;
  }
  return out;
}

function touchesMat(lab: NpcLabelMap, i: number, mats: readonly number[], radius = 1): boolean {
  const x = i % lab.w;
  const y = (i - x) / lab.w;
  for (let dy = -radius; dy <= radius; dy += 1) {
    for (let dx = -radius; dx <= radius; dx += 1) {
      if (!dx && !dy) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= lab.w || ny >= lab.h) continue;
      if (mats.includes(lab.mat[ny * lab.w + nx]!)) return true;
    }
  }
  return false;
}

function topEdge(lab: NpcLabelMap, i: number): boolean {
  if (i < lab.w) return true;
  const above = lab.mat[i - lab.w]!;
  return above === MAT_NONE || above === MAT_OUTLINE;
}

/** Role costume details that are regions, not hex swaps (bib, trim, scarf, coat, caps). */
function applyRoleDetails(
  out: PixelBuffer,
  frame: PreparedFrame,
  role: PaletteRole,
  theme: ThemeId,
  bucket: KeeperSizeBucket,
  back: boolean
): void {
  const { lab, figure: g, upright } = frame;
  const w = lab.w;
  const n = w * lab.h;
  const set = (i: number, hex: string): void => out.setPixel(i % w, Math.floor(i / w), hex);
  const winter = theme === "christmas";

  if (role === "referee") {
    for (let i = 0; i < n; i += 1) {
      const m = lab.mat[i]!;
      if (m === MAT_SHIRT && touchesMat(lab, i, back ? [MAT_GLOVE] : [MAT_FACE, MAT_GLOVE])) {
        set(i, RAMP.refTrim[Math.min(3, lab.band[i]! + 1)]!);
      } else if (m === MAT_SOCK && touchesMat(lab, i, [MAT_LEG])) {
        set(i, RAMP.refTrim[Math.min(3, lab.band[i]! + 1)]!);
      }
    }
  }

  if (role === "media" && g.shirt) {
    const bibTop = g.shirtTopY + (bucket >= 44 ? 1 : 0);
    const bibBot = g.shirt.maxY;
    const stripeY = bucket >= 30 ? Math.round(bibTop + (bibBot - bibTop) * 0.62) : -1;
    for (let i = 0; i < n; i += 1) {
      if (lab.mat[i] !== MAT_SHIRT) continue;
      const x = i % w;
      const y = (i - x) / w;
      const inBib = !upright || (x >= g.torsoX0 && x <= g.torsoX1 && y >= bibTop);
      if (!inBib) continue;
      set(i, y === stripeY ? RAMP.silver[Math.min(3, lab.band[i]! + 1)]! : RAMP.hiVis[Math.min(3, lab.band[i]!)]!);
    }
  }

  if (role === "manager") {
    const coatBottom = g.shorts ? g.shorts.maxY + Math.round(bucket * 0.12) : -1;
    const scarfR = bucket >= 96 ? 3 : bucket >= 44 ? 2 : 1;
    const faceMidY = g.face ? (g.face.minY + g.face.maxY) / 2 : -1;
    for (let i = 0; i < n; i += 1) {
      const m = lab.mat[i]!;
      const y = Math.floor(i / w);
      if (m === MAT_LEG && upright && y <= coatBottom) {
        set(i, RAMP.coat[SKIN5_TO_4[Math.min(4, lab.band[i]!)]!]!);
      } else if (m === MAT_SHIRT && g.face && y > faceMidY && touchesMat(lab, i, [MAT_FACE], scarfR)) {
        set(i, RAMP.scarf[Math.min(3, lab.band[i]! + 1)]!);
      }
    }
  }

  if (winter && role !== "keeper") {
    const hair = materialBounds(lab, [MAT_HAIR, ...(back ? [MAT_FACE] : [])]);
    if ((role === "manager" || role === "media") && hair) {
      // Beanie over the top 60 % of the hair.
      const capBottom = hair.minY + Math.max(1, Math.round((hair.maxY - hair.minY + 1) * 0.6)) - 1;
      for (let i = 0; i < n; i += 1) {
        const m = lab.mat[i]!;
        if (m !== MAT_HAIR && !(back && m === MAT_FACE)) continue;
        const y = Math.floor(i / w);
        if (y > capBottom) continue;
        const brim = y === capBottom && bucket >= 44;
        set(i, brim ? RAMP.beanie[3] : RAMP.beanie[Math.min(3, (m === MAT_HAIR ? lab.band[i]! : 1) + (y === hair.minY ? 0 : 0))]!);
      }
      if (bucket >= 44 && upright) {
        const cx = Math.round((hair.minX + hair.maxX) / 2);
        const pr = bucket >= 96 ? 1.6 : 1.1;
        paintCapsule(out, cx, hair.minY - pr, cx, hair.minY - pr, pr, pr, [RAMP.snow[0], RAMP.snow[1], RAMP.snow[2]]);
      }
    } else if (role === "defender" && hair) {
      const depth = bucket >= 44 ? 2 : 1;
      for (let i = 0; i < n; i += 1) {
        const m = lab.mat[i]!;
        if (m !== MAT_HAIR && !(back && m === MAT_FACE)) continue;
        const above1 = topEdge(lab, i);
        const above2 = depth > 1 && i >= w && topEdge(lab, i - w) && (lab.mat[i - w] === MAT_HAIR);
        if (above1 || above2) set(i, above1 ? RAMP.snow[2] : RAMP.snow[1]);
      }
      if (bucket >= 30 && g.shirt) {
        const limitY = g.shirtTopY + Math.max(1, Math.round(bucket * 0.06));
        for (let i = 0; i < n; i += 1) {
          if (lab.mat[i] !== MAT_SHIRT || !topEdge(lab, i)) continue;
          if (Math.floor(i / w) <= limitY) set(i, RAMP.snow[2]);
        }
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Hand props (drawn per bucket, after recolour)
// ---------------------------------------------------------------------------------------------

const CAMERA_BODY: Tones3 = ["#1F1F2D", "#3F485C", "#8A95A8"];
const DSLR_BODY: Tones3 = ["#0F0F15", "#1F222D", "#5D5D79"];
const BOTTLE_BODY: Tones3 = ["#8A95A8", "#BFCCCF", "#F3F6F5"];
const MUG_BODY: Tones3 = ["#4D1931", "#C32427", "#CA735E"];

function paintLens(buf: PixelBuffer, cx: number, cy: number, r: number): void {
  paintCapsule(buf, cx, cy, cx, cy, r, r, ["#08080F", "#131A36", "#47B2F5"]);
  if (r >= 1.4) buf.setPixel(Math.floor(cx - r * 0.35), Math.floor(cy - r * 0.35), "#F3F6F5");
}

function drawProp(
  out: PixelBuffer,
  g: FigureGeometry,
  kind: PropRecipeKind,
  bucket: KeeperSizeBucket,
  theme: ThemeId
): void {
  const b = bucket;
  const head = g.head;
  const winter = theme === "christmas";
  switch (kind) {
    case "tv_camera":
    case "tv_camera_raised": {
      if (!head) return;
      const cw = Math.max(4, Math.round(b * 0.24));
      const ch = Math.max(3, Math.round(b * 0.15));
      const raise = kind === "tv_camera_raised" ? Math.max(1, Math.round(b * 0.06)) : 0;
      const x0 = head.maxX - Math.round(b * 0.02);
      const y0 = Math.round(head.minY + (head.maxY - head.minY) * 0.45 - ch / 2) - raise;
      if (b >= 44) paintBox(out, x0 + Math.round(cw * 0.25), y0 - 2, Math.round(cw * 0.45), 1, CAMERA_BODY);
      paintBox(out, x0, y0, cw, ch, CAMERA_BODY);
      paintLens(out, x0 + cw * 0.42, y0 + ch * 0.55, Math.max(0.6, b * 0.045));
      if (b >= 30) out.setPixel(x0 + cw - 2, y0 + 1, "#F91F52");
      if (winter && b >= 44) out.fillRect(x0, y0 - 1, cw, 1, RAMP.snow[2]);
      return;
    }
    case "tv_camera_ground": {
      if (!g.body) return;
      const cw = Math.max(4, Math.round(b * 0.22));
      const ch = Math.max(3, Math.round(b * 0.13));
      const x0 = g.body.maxX - Math.round(cw * 0.4);
      const y0 = g.body.maxY - ch + 1 - 1;
      paintBox(out, x0, y0, cw, ch, CAMERA_BODY);
      paintLens(out, x0 + cw * 0.3, y0 + ch * 0.5, Math.max(0.6, b * 0.04));
      return;
    }
    case "dslr_eye":
    case "dslr_chest": {
      if (!head) return;
      const dw = Math.max(3, Math.round(b * 0.17));
      const dh = Math.max(2, Math.round(b * 0.1));
      const cx = (head.minX + head.maxX + 1) / 2;
      const faceBot = g.face ? g.face.maxY : head.maxY;
      const cy = kind === "dslr_eye" ? head.minY + (faceBot - head.minY) * 0.62 : faceBot + b * 0.08;
      const x0 = Math.round(cx - dw / 2);
      const y0 = Math.round(cy - dh / 2);
      paintBox(out, x0, y0, dw, dh, DSLR_BODY);
      if (b >= 30) out.fillRect(x0 + 1, y0 - 2, Math.max(1, Math.round(dw * 0.3)), 1, DSLR_BODY[1]);
      paintLens(out, cx, y0 + dh * 0.55, Math.max(0.6, b * 0.04));
      return;
    }
    case "bottle_mouth":
    case "bottle_hand": {
      const hand = g.gloveR ?? g.gloveL;
      if (!hand || !head) return;
      if (winter) {
        const mw = Math.max(3, Math.round(b * 0.075));
        const mh = Math.max(2, Math.round(b * 0.07));
        const mx = Math.round(hand.x - mw / 2);
        const my = kind === "bottle_mouth" ? Math.round((g.face ? g.face.maxY : hand.y) - mh) : Math.round(hand.y - mh / 2);
        paintBox(out, mx, my, mw, mh, MUG_BODY);
        out.setPixel(mx + mw + 1, my + Math.floor(mh / 2), OUTLINE_HEX);
        if (b >= 30) {
          out.fillRect(mx + 1, my - 3, 1, 2, CHRISTMAS_RAMPS.xmas_snowflake[1]);
          out.fillRect(mx + mw - 2, my - 5, 1, 2, CHRISTMAS_RAMPS.xmas_snowflake[1]);
        }
        return;
      }
      const bw = Math.max(2, Math.round(b * 0.055));
      const bh = Math.max(3, Math.round(b * 0.15));
      const bx = Math.round(hand.x - bw / 2);
      const by =
        kind === "bottle_mouth"
          ? Math.round((g.face ? g.face.maxY : hand.y) - bh + 1)
          : Math.round(hand.y - bh * 0.35);
      paintBox(out, bx, by, bw, bh, BOTTLE_BODY);
      const capRow = kind === "bottle_mouth" ? by + bh - 1 : by;
      out.fillRect(bx, capRow, bw, 1, MATCHDAY_RAMPS.keeper_kit_teal[3]);
      if (bh >= 6) out.fillRect(bx, by + Math.floor(bh / 2), bw, 1, MATCHDAY_RAMPS.keeper_kit_teal[2]);
      return;
    }
    default:
      return;
  }
}

function overlayNet(out: PixelBuffer, bucket: KeeperSizeBucket): void {
  const p = Math.max(3, Math.round(bucket / 9));
  for (let y = 0; y < out.height; y += 1) {
    for (let x = 0; x < out.width; x += 1) {
      if (!isOpaque(out, x, y)) continue;
      if ((x + y) % p !== 0 && (x - y + 4096) % p !== 0) continue;
      out.setPixel(x, y, isOutlinePx(out, x, y) ? MATCHDAY_RAMPS.goal_net[1] : MATCHDAY_RAMPS.goal_net[2]);
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Crop → entry
// ---------------------------------------------------------------------------------------------

function finalizeSpriteBuffer(buf: PixelBuffer, axPx: number): NpcSpriteBufferEntry {
  let minX = buf.width;
  let minY = buf.height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < buf.height; y += 1) {
    const row = y * buf.width;
    for (let x = 0; x < buf.width; x += 1) {
      if (buf.data[(row + x) * 4 + 3]! < 128) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      maxY = y;
    }
  }
  if (maxX < 0) {
    const empty = new PixelBuffer(1, 1);
    return { buffer: empty, anchorX: 0.5, anchorY: 1, headTopOffsetPx: 0, anchorPxX: 0, anchorPxY: 1 };
  }
  const ax = Math.round(axPx);
  minX = Math.min(minX, ax - 1);
  maxX = Math.max(maxX, ax);
  const w = maxX - minX + 1;
  const h = maxY - minY + 1;
  const out = new PixelBuffer(w, h);
  out.blitFrom(buf, minX, minY, w, h, 0, 0);
  const anchorPxX = ax - minX;
  return { buffer: out, anchorX: anchorPxX / w, anchorY: 1, headTopOffsetPx: h, anchorPxX, anchorPxY: h };
}

function paletteRoleOf(role: NpcRole): PaletteRole {
  switch (role) {
    case "referee":
      return "referee";
    case "manager":
      return "manager";
    case "cameraman":
    case "photographer":
      return "media";
    default:
      return "defender";
  }
}

function buildFromRecipe(
  recipe: PoseRecipe,
  paletteRole: PaletteRole,
  bucket: KeeperSizeBucket,
  theme: ThemeId,
  source: NpcKeeperSheetSource | null,
  tone: NpcSkinToneIdx,
  paletteOverride?: RolePalette
): NpcSpriteBufferEntry {
  const isKeeper = paletteRole === "keeper";
  const key = [
    sheetId(source), recipe.base, bucket, recipe.mirror === true, recipe.arms ?? "", recipe.armLift === true,
    recipe.facepalm === true, isKeeper,
  ].join("|");
  const frame = preparedFrame(key, () => {
    const base = acquireBaseFrame(source, recipe.base, bucket);
    if (recipe.mirror) flipBaseFrame(base);
    let lab = labelKeeperFrame(base.buf, base.cls);
    if (recipe.arms) {
      applyArmGesture(base, lab, recipe.arms, bucket, isKeeper, recipe.armLift === true);
      lab = labelKeeperFrame(base.buf, base.cls);
    }
    if (recipe.facepalm) {
      applyFacepalm(base, lab, bucket);
      lab = labelKeeperFrame(base.buf, base.cls);
    }
    if (!isKeeper) shrinkGloves(base.buf, lab, gloveShrinkPasses(bucket));
    return { lab, axPx: base.axPx, cls: base.cls };
  });
  const back = recipe.back === true;
  const out = recolorFrame(frame.lab, paletteOverride ?? paletteFor(paletteRole, tone), back);
  applyRoleDetails(out, frame, paletteRole, theme, bucket, back);
  if (recipe.prop) drawProp(out, frame.figure, recipe.prop, bucket, theme);
  if (recipe.net) overlayNet(out, bucket);
  return finalizeSpriteBuffer(out, frame.axPx);
}

/**
 * Team-kit override for an outfield NPC: the hero striker's own kit colours, so teammates read as
 * the same side. Shirt and socks use the same `buildHueShiftedKitRamp` the Option A striker
 * recolour uses (5 steps; the NPC's 4 cel bands take steps 1..4: shadow, mid, lit, rim), shorts
 * default to the striker's baked navy (`SHORTS_NAVY` in the Option A baker = keeper shorts ramp).
 */
export interface NpcKitOverride {
  readonly primaryHex: string;
  /** Optional shorts base colour; omitted = the striker's navy shorts ramp. */
  readonly shortsHex?: string;
}

/** The 4-band NPC ramps a kit override paints (exported for tests and lab legends). */
export function buildNpcKitRamps(kit: NpcKitOverride): { readonly shirt: Ramp4; readonly sock: Ramp4; readonly shorts: Ramp4 } {
  const [, shadow, mid, lit, rim] = buildHueShiftedKitRamp(kit.primaryHex);
  const shirt: Ramp4 = [shadow, mid, lit, rim];
  let shorts: Ramp4 = RAMP.keeperShorts;
  if (kit.shortsHex) {
    const [, sShadow, sMid, sLit, sRim] = buildHueShiftedKitRamp(kit.shortsHex);
    shorts = [sShadow, sMid, sLit, sRim];
  }
  return { shirt, sock: shirt, shorts };
}

export interface NpcSpriteBuildOptions {
  readonly skinToneIdx?: NpcSkinToneIdx;
  readonly roleOverride?: NpcRole;
  /** Additive: paint shirt / socks / shorts in a team kit (outfield roles only). */
  readonly kit?: NpcKitOverride;
  /** Additive: hair ramp independent of the skin tone (default: the tone's own hair ramp). */
  readonly hairToneIdx?: NpcSkinToneIdx;
  /** Additive: force the back-of-head (facing away from camera) variant of any pose. */
  readonly back?: boolean;
  /**
   * Additive, opt-in: dedicated rear-view art (back of the head, hair, nape, kit back, seat of the
   * shorts, calves, sock backs and boot heels) for `NPC_REAR_VIEW_POSES`, drawn by the procedural
   * capsule pipeline at every bucket. Ignored for other poses; supersedes `back` when it applies.
   */
  readonly rearView?: boolean;
  /**
   * Rear view only: 1-2 digit shirt number on the kit back, drawn at b96 only (2 px strokes).
   * Lab sprites are resampled 0.8-1.2x to their true height; 1 px b68 digits lose a row and garble.
   */
  readonly shirtNumber?: number;
}

/** Pure builder behind `getNpcTexture` for human NPC poses (fixed poses → `buildNpcFixedSpriteBuffer`). */
export function buildNpcSpriteBuffer(
  pose: NpcPoseId,
  bucket: KeeperSizeBucket,
  theme: ThemeId,
  source: NpcKeeperSheetSource | null,
  opts: NpcSpriteBuildOptions = {}
): NpcSpriteBufferEntry {
  if (isNpcFixedSizePose(pose)) return buildNpcFixedSpriteBuffer(pose, theme, "large");
  const entry = buildHumanSpriteBuffer(pose, bucket, theme, source, opts);
  // Only explicit hybrid facings. Host/legacy textures never request a facing.
  if (bucket <= 20 && (opts.back !== undefined || opts.rearView)) {
    const span = SMALL_HEAD_ROWS[pose]?.[bucket === 14 ? 0 : 1];
    if (span) {
      const [x, y] = span;
      const tone = opts.skinToneIdx ?? 0;
      const back = opts.rearView || opts.back;
      const hair = HAIR_TONES[opts.hairToneIdx ?? tone];
      const skin = SKIN_TONES[tone];
      entry.buffer.setPixel(x, y, back ? hair[2] : skin[4]);
      entry.buffer.setPixel(x + 1, y, back ? hair[1] : skin[3]);
    }
  }
  return entry;
}

// Left edge of the two-pixel face/nape in the shipped, cropped b14 and b20 frames.
// Hands touching the head can swallow the entire face during material labelling.
// The shot sheet supplies a hair cap by default, so only an explicit front view needs skin.
type SmallHeadRow = readonly [x: number, y: number];
const SMALL_HEAD_ROWS: Partial<Record<NpcHumanPoseId, readonly [SmallHeadRow, SmallHeadRow]>> = {
  def_recoil: [[1, 4], [1, 4]],
  def_sprawl: [[1, 1], [1, 1]],
  def_slide: [[1, 1], [1, 1]],
  def_tackle: [[1, 1], [1, 1]],
  def_tackle_beaten: [[1, 1], [1, 1]],
  exc_lie: [[1, 1], [1, 1]],
  exc_look: [[1, 1], [1, 1]],
  exc_facepalm: [[1, 1], [1, 1]],
  mgr_hands_head_0: [[4, 2], [6, 3]],
  mgr_hands_head_1: [[5, 3], [7, 4]],
  ref_card_lost_1: [[3, 2], [4, 3]],
  def_pass_contact: [[5, 2], [7, 2]],
  def_shoot_plant: [[4, 2], [6, 2]],
  def_shoot_swing: [[4, 2], [6, 2]],
  def_shoot_contact: [[4, 2], [5, 2]],
  def_shoot_follow: [[5, 2], [8, 2]],
};

function buildHumanSpriteBuffer(
  pose: NpcHumanPoseId, bucket: KeeperSizeBucket, theme: ThemeId,
  source: NpcKeeperSheetSource | null, opts: NpcSpriteBuildOptions,
): NpcSpriteBufferEntry {
  if (isNpcShootPose(pose)) return buildNpcShootSpriteBuffer(pose, bucket, theme, source, opts);
  if (opts.rearView === true && hasNpcRearView(pose)) return buildNpcRearViewSpriteBuffer(pose, bucket, theme, opts);
  const baseRecipe = HUMAN_RECIPES[pose as NpcHumanPoseId];
  const back = bucket <= 20 && opts.rearView ? true : opts.back;
  const recipe = back === undefined ? baseRecipe : { ...baseRecipe, back };
  const role = opts.roleOverride ?? getNpcRoleForPose(pose);
  const paletteRole = paletteRoleOf(role);
  const tone = opts.skinToneIdx ?? 0;
  if (opts.kit === undefined && opts.hairToneIdx === undefined) {
    return buildFromRecipe(recipe, paletteRole, bucket, theme, source, tone);
  }
  const base = paletteFor(paletteRole, tone);
  const kit = opts.kit && paletteRole === "defender" ? buildNpcKitRamps(opts.kit) : null;
  const palette: RolePalette = {
    ...base,
    ...(kit ? { shirt: kit.shirt, sock: kit.sock, shorts: kit.shorts } : {}),
    ...(opts.hairToneIdx !== undefined ? { hair: HAIR_TONES[opts.hairToneIdx] } : {}),
  };
  return buildFromRecipe(recipe, paletteRole, bucket, theme, source, tone, palette);
}

/** Pure builder behind `getKeeperGimmickTexture`. */
export function buildKeeperGimmickSpriteBuffer(
  pose: KeeperGimmickPoseId,
  bucket: KeeperSizeBucket,
  theme: ThemeId,
  source: NpcKeeperSheetSource | null,
  hybrid = false,
): NpcSpriteBufferEntry {
  const entry = buildFromRecipe(KEEPER_RECIPES[pose], "keeper", bucket, theme, source, 0);
  // The raised glove merges with the head on the two small atlases, so drawProp
  // cannot locate the bottle. Attach a tiny tilted drink to the mouth instead.
  if (hybrid && bucket <= 20 && pose === "drink_0") {
    const x = entry.anchorPxX + 1;
    const y = bucket === 14 ? 2 : 3;
    const tones = theme === "christmas" ? MUG_BODY : BOTTLE_BODY;
    const buf = entry.buffer;
    buf.fillRect(x, y, 3, 2, OUTLINE_HEX);
    buf.fillRect(x + 1, y - 1, 2, 2, tones[1]);
    buf.setPixel(x + 1, y - 1, tones[2]);
    buf.setPixel(x, y, theme === "christmas" ? tones[0] : MATCHDAY_RAMPS.keeper_kit_teal[3]);
  }
  return entry;
}

// ---------------------------------------------------------------------------------------------
// Rear view (opt-in): an outfield player seen from behind, set or running toward the goal
// ---------------------------------------------------------------------------------------------

// PB05c S3: rear-view pose metadata lives in the pure `npcRearViewPoses` module (no Pixi) so the
// hybrid squad sampler can use it; re-exported here so existing imports keep working.
export {
  NPC_REAR_VIEW_HEIGHT_PX,
  NPC_REAR_VIEW_POSES,
  hasNpcRearView,
  npcRearViewHeightKey,
} from "./npcRearViewPoses";
export type { NpcRearViewPoseId } from "./npcRearViewPoses";

/** Rear poses drawn by the capsule pipeline below; the shot poses are cut from npc-shoot.png. */
type NpcProceduralRearPoseId = Exclude<NpcRearViewPoseId, NpcShootPoseId>;

interface RearRig {
  readonly s: Skeleton;
  /** Arm driving forward: in front of the chest, so mostly hidden by the back. */
  readonly farArm: "L" | "R" | null;
  /** Leg kicked up behind the body: shin foreshortened toward the camera, boot sole showing. */
  readonly kickLeg: "L" | "R" | null;
  /**
   * Hairline height on the head disc (v, +1 = bottom): the nape shows below it. Chin up (looking
   * at the ball in the top of the net) tips the crown toward the camera and shortens the nape.
   */
  readonly napeV: number;
}

/** Rear skeletons (procedural unit space, y up). Seen from behind, the player's left is screen left. */
function rearRig(pose: NpcProceduralRearPoseId): RearRig {
  if (pose === "def_ready") {
    // Set, on the toes: feet a little wider than the hips, knees soft, hands off the hips.
    return {
      s: {
        head: [0, 0.893], neck: [0, 0.812], shL: [-0.135, 0.768], shR: [0.135, 0.768],
        elL: [-0.182, 0.628], elR: [0.182, 0.628], haL: [-0.196, 0.508], haR: [0.196, 0.508],
        hiL: [-0.058, 0.478], hiR: [0.058, 0.478], knL: [-0.09, 0.255], knR: [0.09, 0.255],
        anL: [-0.104, 0.045], anR: [0.104, 0.045],
      },
      farArm: null,
      kickLeg: null,
      napeV: 0.6,
    };
  }
  if (pose === "def_look_back") {
    // Turned round to watch: stood up tall, heels together, arms hanging in at the sides (the front
    // watch_up reach is narrow, 15/60 at b68), shoulders up a touch, chin up at the net.
    return {
      s: {
        head: [0.008, 0.9], neck: [0.004, 0.824], shL: [-0.118, 0.784], shR: [0.122, 0.784],
        elL: [-0.146, 0.645], elR: [0.15, 0.645], haL: [-0.14, 0.53], haR: [0.144, 0.53],
        hiL: [-0.052, 0.49], hiR: [0.054, 0.49], knL: [-0.062, 0.262], knR: [0.064, 0.262],
        anL: [-0.066, 0.045], anR: [0.068, 0.045],
      },
      farArm: null,
      kickLeg: null,
      napeV: 0.74,
    };
  }
  // Running away from the camera: left boot planted under the hips, right heel kicked up behind,
  // right arm driving forward, left arm swinging back past the hip. Frame 1 mirrors the skeleton
  // (not the pixels), so the key light stays upper left on both frames.
  const run0: Skeleton = {
    head: [0.012, 0.866], neck: [0.008, 0.786], shL: [-0.133, 0.746], shR: [0.139, 0.754],
    elL: [-0.196, 0.612], haL: [-0.152, 0.51], elR: [0.2, 0.655], haR: [0.12, 0.62],
    hiL: [-0.058, 0.466], hiR: [0.062, 0.466], knL: [-0.076, 0.255], anL: [-0.068, 0.045],
    knR: [0.09, 0.275], anR: [0.135, 0.36],
  };
  if (pose === "def_close_run_0") return { s: run0, farArm: "R", kickLeg: "R", napeV: 0.6 };
  return { s: mirrorSkeleton(run0), farArm: "L", kickLeg: "L", napeV: 0.6 };
}

interface RearBase {
  readonly frame: BaseKeeperFrame;
  readonly rig: RearRig;
  readonly S: number;
  readonly groundY: number;
}

const rearHairClumps = (bucket: KeeperSizeBucket): number => (bucket >= 96 ? 11 : bucket >= 68 ? 9 : 6);

/** Hair ramp step (3 = sheen) at head-disc position (u, v) of a rear head: clumps from a crown whorl. */
function rearHairBand(u: number, v: number, clumps: number): 0 | 1 | 2 | 3 {
  const r = Math.hypot(u, v);
  const angle = Math.atan2(v + 0.42, u - 0.14);
  const clump = Math.floor(((angle + Math.PI) / (2 * Math.PI)) * clumps) % 2;
  if (clump === 0 && u < -0.05 && v < -0.2 && r > 0.52 && r < 0.82) return 3;
  if (r > 0.86 && u + v > 0.35) return 0;
  // Clumps alternate between the two upper steps on the lit side and the two middle steps in the
  // shade; the darkest step is kept for the shadow rim only (darker than before would only make the
  // helmet heavier).
  const lit = -(u * 0.75 + v * 0.65);
  return lit > -0.05 ? (clump === 0 ? 2 : 1) : clump === 0 ? 1 : lit > -0.75 ? 1 : 0;
}

/** Cel-shaded back view in the keeper source palette (labelled + recoloured like every NPC). */
function drawRearBaseFrame(pose: NpcProceduralRearPoseId, bucket: KeeperSizeBucket, S: number): RearBase {
  const [cellW, cellH] = FALLBACK_CELL_DIMS[bucket];
  const pad = framePad(bucket);
  const buf = new PixelBuffer(cellW + pad * 2, cellH + pad * 2);
  const axPx = pad + Math.round(cellW / 2);
  const groundY = pad + cellH - Math.max(2, Math.round(cellH * 0.08));
  const rig = rearRig(pose);
  const { s } = rig;
  const P = (j: Joint): [number, number] => [axPx + j[0] * S, groundY - j[1] * S];
  const R = (u: number): number => Math.max(0.5, u * S);
  const mix = (a: Joint, b: Joint, t: number): Joint => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  type Seg = readonly [a: Joint, b: Joint, ra: number, rb: number, tones: Tones3];
  /**
   * One body part = a chain of capsules: every ring first, then every fill, so the part keeps a
   * 1 px #0E1528 line against whatever it overlaps without seams between its own segments.
   */
  const part = (segs: readonly Seg[]): void => {
    for (const [a, b, ra, rb, tones] of segs) paintCapsule(buf, ...P(a), ...P(b), R(ra), R(rb), tones, true, false);
    for (const [a, b, ra, rb, tones] of segs) paintCapsule(buf, ...P(a), ...P(b), R(ra), R(rb), tones, false, true);
  };
  const joints = (side: "L" | "R") =>
    side === "L"
      ? { sh: s.shL, el: s.elL, ha: s.haL, hi: s.hiL, kn: s.knL, an: s.anL }
      : { sh: s.shR, el: s.elR, ha: s.haR, hi: s.hiR, kn: s.knR, an: s.anR };
  const arm = (side: "L" | "R"): Seg[] => {
    const { sh, el, ha } = joints(side);
    return [
      [sh, el, 0.04, 0.034, SRC_SHIRT],
      [el, ha, 0.033, 0.029, SRC_SHIRT],
      [ha, ha, 0.031, 0.031, SRC_SKIN],
    ];
  };
  const plantedLeg = (side: "L" | "R"): Seg[] => {
    const { hi, kn, an } = joints(side);
    const calf = mix(kn, an, 0.28);
    const sock = mix(kn, an, 0.5);
    return [
      [hi, kn, 0.05, 0.04, SRC_SKIN],
      // Calf muscle bulges just under the knee when seen from behind.
      [kn, calf, 0.039, 0.045, SRC_SKIN],
      [calf, sock, 0.045, 0.036, SRC_SKIN],
      [sock, an, 0.037, 0.032, SRC_SOCK],
      // Boot heel counter, a touch wider than the ankle.
      [an, [an[0], an[1] - 0.02], 0.038, 0.043, SRC_BOOT],
    ];
  };
  const kickedLeg = (side: "L" | "R"): { thigh: Seg[]; shin: Seg[] } => {
    const { hi, kn, an } = joints(side);
    const sock = mix(kn, an, 0.42);
    const toe: Joint = [an[0] + (an[0] - kn[0]) * 0.15, an[1] + 0.05];
    return {
      thigh: [[hi, kn, 0.05, 0.043, SRC_SKIN]],
      // Shin folded up behind the knee, toward the camera: calf, sock back, then the boot with
      // its sole facing us (heel low, toe up).
      shin: [
        [kn, sock, 0.046, 0.042, SRC_SKIN],
        [sock, an, 0.04, 0.037, SRC_SOCK],
        [an, toe, 0.04, 0.034, SRC_BOOT],
      ],
    };
  };

  // Painter's order, far to near: forward arm, legs, shorts, kicked shin, back, side arms, head.
  if (rig.farArm) part(arm(rig.farArm));
  const kick = rig.kickLeg ? kickedLeg(rig.kickLeg) : null;
  for (const side of ["L", "R"] as const) part(side === rig.kickLeg ? kick!.thigh : plantedLeg(side));
  const hipC = mix(s.hiL, s.hiR, 0.5);
  const shorts: Seg[] = [
    [s.hiL, s.hiR, 0.074, 0.074, SRC_SHORTS],
    [[hipC[0], hipC[1] + 0.05], [hipC[0], hipC[1] - 0.02], 0.084, 0.078, SRC_SHORTS],
  ];
  for (const side of ["L", "R"] as const) {
    const { hi, kn } = joints(side);
    shorts.push([hi, mix(hi, kn, 0.3), 0.06, 0.056, SRC_SHORTS]);
  }
  part(shorts);
  if (kick) part(kick.shin);
  // Back: shoulder yoke + tapered torso as one part.
  const shC = mix(s.shL, s.shR, 0.5);
  part([
    [s.shL, s.shR, 0.05, 0.05, SRC_SHIRT],
    [[shC[0], shC[1] - 0.04], [hipC[0], hipC[1] + 0.1], 0.112, 0.088, SRC_SHIRT],
  ]);
  // Cel detail on the back (b44+): the hem shadow over the shorts, and at b68+ the spine valley
  // between the shoulder blades, both in the shirt's shadow step.
  if (bucket >= 44) {
    const shirtTones = new Set<string>(SRC_SHIRT);
    const hexAt = (x: number, y: number): string | null => {
      if (!isOpaque(buf, x, y)) return null;
      const i = (y * buf.width + x) * 4;
      return `#${[0, 1, 2].map((k) => buf.data[i + k]!.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
    };
    const waistY = P([0, hipC[1] + 0.03])[1];
    for (let y = Math.floor(waistY); y < buf.height - 1; y += 1) {
      for (let x = 0; x < buf.width; x += 1) {
        if (shirtTones.has(hexAt(x, y) ?? "") && isOutlinePx(buf, x, y + 1)) buf.setPixel(x, y, SRC_SHIRT[0]);
      }
    }
    if (bucket >= 68) {
      const [sx] = P(shC);
      const x = Math.round(sx);
      const [, y0] = P([0, shC[1] - 0.1]);
      const [, y1] = P([0, hipC[1] + 0.1]);
      for (let y = Math.round(y0); y <= Math.round(y1); y += 1) {
        if (shirtTones.has(hexAt(x, y) ?? "")) buf.setPixel(x, y, SRC_SHIRT[0]);
      }
    }
  }
  for (const side of ["L", "R"] as const) if (side !== rig.farArm) part(arm(side));

  // Neck, back collar, and the back of the head: hair cap, nape below the hairline, ears.
  part([[s.neck, mix(s.neck, s.head, 0.55), 0.032, 0.032, SRC_SKIN]]);
  const [nx, ny] = P(s.neck);
  if (bucket >= 44) {
    const half = Math.max(1, Math.round(R(0.042)));
    const y = Math.round(ny + R(0.01));
    for (let x = Math.round(nx) - half; x <= Math.round(nx) + half - 1; x += 1) {
      if (isOpaque(buf, x, y) && !isOutlinePx(buf, x, y)) buf.setPixel(x, y, SRC_SHIRT[0]);
    }
  }
  const [hx, hy] = P(s.head);
  const hr = R(0.086);
  paintCapsule(buf, hx, hy, hx, hy, hr, hr, SRC_HAIR);
  // Hair texture (b44+): a flat cel-shaded cap in the darkest ramps reads as a black helmet, so
  // the hair is laid as clumps fanning out from a crown whorl (upper right of the back of the
  // head): alternate clumps sit one ramp step apart, the lit (upper-left) side climbs a step, the
  // shadow rim drops to the darkest step, and the sheen is broken into dashes on the lit clumps.
  // At b68+ the hairline breaks into 2 px tufts over the nape. Everything stays in the source
  // hair swatches (#1F202D / #473A37 / #735340 + the #9A5E3A sheen, inside hair only), so the
  // labeller maps it onto whichever hair ramp the NPC wears.
  const clumps = rearHairClumps(bucket);
  const tuftBase = Math.round(hx - hr);
  for (let y = Math.floor(hy - hr - 1); y <= Math.ceil(hy + hr + 1); y += 1) {
    for (let x = Math.floor(hx - hr - 1); x <= Math.ceil(hx + hr + 1); x += 1) {
      const u = (x + 0.5 - hx) / hr;
      const v = (y + 0.5 - hy) / hr;
      if (u * u + v * v > 1 || isOutlinePx(buf, x, y)) continue;
      const tuft = bucket >= 68 && Math.floor((x - tuftBase) / 2) % 2 === 0 ? 0.14 : 0;
      if (v > rig.napeV + tuft && Math.abs(u) < 0.42) {
        // Nape under the hairline (lit from the left like everything else).
        buf.setPixel(x, y, u < -0.1 ? SRC_SKIN[2] : SRC_SKIN[1]);
      } else if (bucket >= 44 && v > 0.02 && v < 0.34 && Math.abs(u) > 0.86) {
        // Ears poking out of the hair.
        buf.setPixel(x, y, u < 0 ? SRC_SKIN[2] : SRC_SKIN[1]);
      } else if (bucket >= 44) {
        const band = rearHairBand(u, v, clumps);
        // The sheen #9A5E3A is hair only where it touches hair: it never reaches the outline ring.
        buf.setPixel(x, y, band === 3 ? "#9A5E3A" : SRC_HAIR[band]!);
      }
    }
  }
  repairOutline(buf);
  return { frame: { buf, axPx, cls: "UPRIGHT" }, rig, S, groundY };
}

function opaqueRowSpan(buf: PixelBuffer): number {
  let top = -1;
  let bottom = -1;
  for (let y = 0; y < buf.height; y += 1) {
    for (let x = 0; x < buf.width; x += 1) {
      if (!isOpaque(buf, x, y)) continue;
      if (top < 0) top = y;
      bottom = y;
      break;
    }
  }
  return top < 0 ? 0 : bottom - top + 1;
}

const rearBaseCache = new Map<string, RearBase>();

/** Rear base frame scaled so its opaque height equals `NPC_REAR_VIEW_HEIGHT_PX` exactly. */
function rearBaseFrame(pose: NpcProceduralRearPoseId, bucket: KeeperSizeBucket): RearBase {
  const key = `${pose}:${bucket}`;
  const hit = rearBaseCache.get(key);
  if (hit) return hit;
  const target = NPC_REAR_VIEW_HEIGHT_PX[npcRearViewHeightKey(pose)][bucket];
  let S = target;
  let best: RearBase | null = null;
  let bestErr = Infinity;
  for (let iter = 0; iter < 16 && bestErr > 0; iter += 1) {
    const base = drawRearBaseFrame(pose, bucket, S);
    const err = opaqueRowSpan(base.frame.buf) - target;
    if (Math.abs(err) < bestErr) {
      bestErr = Math.abs(err);
      best = base;
    }
    S -= err * (iter < 6 ? 0.85 : 0.3);
  }
  rearBaseCache.set(key, best!);
  return best!;
}

/** 3x5 shirt-number digits, doubled to 2 px strokes (b96). */
export const REAR_DIGITS_3X5: Readonly<Record<string, readonly string[]>> = {
  "0": ["###", "#.#", "#.#", "#.#", "###"],
  "1": [".#.", "##.", ".#.", ".#.", "###"],
  "2": ["###", "..#", "###", "#..", "###"],
  "3": ["###", "..#", ".##", "..#", "###"],
  "4": ["#.#", "#.#", "###", "..#", "..#"],
  "5": ["###", "#..", "###", "..#", "###"],
  "6": ["###", "#..", "###", "#.#", "###"],
  "7": ["###", "..#", "..#", ".#.", ".#."],
  "8": ["###", "#.#", "###", "#.#", "###"],
  "9": ["###", "#.#", "###", "..#", "###"],
};
/** Number ink: goal-frame white, its shade step on the shirt's shadow band. */
export const REAR_NUMBER_INK = ["#BFCCCF", "#F3F6F5"] as const;

/** Stamps the digits centred on column boundary `cx`, top row `y0`, onto shirt-back pixels only. */
function stampRearDigits(out: PixelBuffer, lab: NpcLabelMap, cx: number, y0: number, bucket: KeeperSizeBucket, num: number): void {
  const digits = String(Math.max(0, Math.min(99, Math.round(num))));
  const k = bucket >= 96 ? 2 : 1;
  const gap = k;
  const width = digits.length * 3 * k + (digits.length - 1) * gap;
  const x0 = Math.round(cx - width / 2);
  for (let d = 0; d < digits.length; d += 1) {
    const glyph = REAR_DIGITS_3X5[digits[d]!]!;
    for (let gy = 0; gy < 5 * k; gy += 1) {
      for (let gx = 0; gx < 3 * k; gx += 1) {
        if (glyph[Math.floor(gy / k)]![Math.floor(gx / k)] !== "#") continue;
        const x = x0 + d * (3 * k + gap) + gx;
        const y = y0 + gy;
        if (x < 0 || y < 0 || x >= lab.w || y >= lab.h) continue;
        const i = y * lab.w + x;
        if (lab.mat[i] !== MAT_SHIRT) continue;
        out.setPixel(x, y, REAR_NUMBER_INK[lab.band[i]! === 0 ? 0 : 1]);
      }
    }
  }
}

function stampRearShirtNumber(out: PixelBuffer, lab: NpcLabelMap, base: RearBase, bucket: KeeperSizeBucket, num: number): void {
  const { s } = base.rig;
  const shC: Joint = [(s.shL[0] + s.shR[0]) / 2, (s.shL[1] + s.shR[1]) / 2];
  const cx = base.frame.axPx + shC[0] * base.S;
  stampRearDigits(out, lab, cx, Math.round(base.groundY - shC[1] * base.S + base.S * 0.06), bucket, num);
}

/** Palette of an outfield rear view: tone / hair / team kit, face material kept as skin (nape, ears). */
function rearPalette(role: PaletteRole, opts: Pick<NpcSpriteBuildOptions, "skinToneIdx" | "kit" | "hairToneIdx">): RolePalette {
  const kit = opts.kit && role === "defender" ? buildNpcKitRamps(opts.kit) : null;
  return {
    ...paletteFor(role, opts.skinToneIdx ?? 0),
    ...(kit ? { shirt: kit.shirt, sock: kit.sock, shorts: kit.shorts } : {}),
    ...(opts.hairToneIdx !== undefined ? { hair: HAIR_TONES[opts.hairToneIdx] } : {}),
  };
}

/** Scene-only outfield poses use the same keeper material IDs as the pass/shot sheets. */
export function buildSceneNpcBuffer(
  sheet: PixelBuffer, rect: readonly [x: number, y: number, w: number, h: number], ax: number,
  bucket: KeeperSizeBucket, theme: ThemeId, opts: NpcSpriteBuildOptions,
): NpcSpriteBufferEntry {
  const role = paletteRoleOf(opts.roleOverride ?? "defender");
  const [x, y, w, h] = rect;
  const frame = preparedFrame(["scene", sheetId(sheet), x, y, w, h, ax, bucket].join("|"), () => {
    const cell = new PixelBuffer(w, h);
    cell.blitFrom(sheet, x, y, w, h, 0, 0);
    const lab = labelKeeperFrame(cell, "UPRIGHT");
    shrinkGloves(cell, lab, gloveShrinkPasses(bucket));
    return { lab, axPx: ax, cls: "UPRIGHT" };
  });
  const back = opts.back === true;
  const out = recolorFrame(frame.lab, rearPalette(role, opts), back);
  applyRoleDetails(out, frame, role, theme, bucket, back);
  return finalizeSpriteBuffer(out, ax);
}

/**
 * Rear-view shot pose (PB05c S8, #2 first shooter): npc-shoot.png cell through the usual label ->
 * recolour -> details -> crop pipeline. Always rear art, so `back` / `rearView` are irrelevant and it
 * can never be asked for a face. Without the sheet the procedural rear run / set stance stands in.
 */
function buildNpcShootSpriteBuffer(
  pose: NpcShootPoseId,
  bucket: KeeperSizeBucket,
  theme: ThemeId,
  source: NpcKeeperSheetSource | null,
  opts: NpcSpriteBuildOptions,
): NpcSpriteBufferEntry {
  const frameId = pose.slice("def_".length) as NpcShootFrame;
  const baked = Boolean(source?.npcShootSheet && npcShootCell(frameId, bucket));
  if (!baked && bucket > 20) {
    const standIn = pose === "def_shoot_plant" || pose === "def_shoot_swing" ? "def_close_run_0" : "def_ready";
    return buildNpcRearViewSpriteBuffer(standIn, bucket, theme, opts);
  }
  const frame = preparedFrame(["shoot", baked ? sheetId(source) : 0, frameId, bucket].join("|"), () => {
    const base = acquireBaseFrame(baked ? source : null, frameId, bucket);
    const lab = labelKeeperFrame(base.buf, base.cls);
    shrinkGloves(base.buf, lab, gloveShrinkPasses(bucket));
    // Same hair clumps as the procedural rear heads, laid on the baked cap.
    const hair = bucket >= 44 ? materialBounds(lab, [MAT_HAIR]) : null;
    if (hair) {
      const [hx, hy] = [(hair.minX + hair.maxX + 1) / 2, (hair.minY + hair.maxY + 1) / 2];
      const [rx, ry] = [(hair.maxX - hair.minX + 1) / 2, (hair.maxY - hair.minY + 1) / 2];
      for (let i = 0; i < lab.w * lab.h; i += 1) {
        if (lab.mat[i] !== MAT_HAIR) continue;
        const x = i % lab.w;
        lab.band[i] = rearHairBand((x + 0.5 - hx) / rx, ((i - x) / lab.w + 0.5 - hy) / ry, rearHairClumps(bucket));
      }
    }
    return { lab, axPx: base.axPx, cls: "UPRIGHT" };
  });
  const role = paletteRoleOf(opts.roleOverride ?? getNpcRoleForPose(pose));
  const out = recolorFrame(frame.lab, rearPalette(role, opts), false);
  applyRoleDetails(out, frame, role, theme, bucket, false);
  if (opts.shirtNumber !== undefined && bucket >= 96) {
    const { nx, ny } = NPC_SHOOT_NUMBER_B96[frameId];
    const pad = framePad(bucket);
    stampRearDigits(out, frame.lab, nx + pad, ny + pad, bucket, opts.shirtNumber);
  }
  return finalizeSpriteBuffer(out, frame.axPx);
}

/**
 * Rear-view outfield NPC (opt-in): the procedural back view goes through the same label →
 * role/kit recolour → role details → crop pipeline as every NPC, with the face material (nape,
 * ears, neck) kept as skin. Teammates pass `kit`; rivals omit it and get the slate kit.
 */
export function buildNpcRearViewSpriteBuffer(
  pose: NpcProceduralRearPoseId,
  bucket: KeeperSizeBucket,
  theme: ThemeId,
  opts: Pick<NpcSpriteBuildOptions, "skinToneIdx" | "roleOverride" | "kit" | "hairToneIdx" | "shirtNumber"> = {}
): NpcSpriteBufferEntry {
  const base = rearBaseFrame(pose, bucket);
  const frame = preparedFrame(["rear", pose, bucket].join("|"), () => ({
    lab: labelKeeperFrame(base.frame.buf, base.frame.cls), axPx: base.frame.axPx, cls: "UPRIGHT",
  }));
  const role = paletteRoleOf(opts.roleOverride ?? getNpcRoleForPose(pose));
  const out = recolorFrame(frame.lab, rearPalette(role, opts), false);
  applyRoleDetails(out, frame, role, theme, bucket, false);
  if (opts.shirtNumber !== undefined && bucket >= 96) stampRearShirtNumber(out, frame.lab, base, bucket, opts.shirtNumber);
  return finalizeSpriteBuffer(out, base.frame.axPx);
}

// ---------------------------------------------------------------------------------------------
// Fixed-size actors: pigeon/robin, drone (code-drawn, 3–4 band ramps + #0E1528 selective outline)
// ---------------------------------------------------------------------------------------------

const PIGEON_LARGE: Readonly<Record<"idle_0" | "idle_1" | "flap_0" | "flap_1", readonly string[]>> = {
  idle_0: [
    "......kkk..",
    ".....kLLLk.",
    ".....kLeLYk",
    "..kkkkNNLk.",
    ".kBBBBNNBk.",
    "kDBWWWBBBk.",
    ".kDDDDDDk..",
    "...F..F....",
  ],
  idle_1: [
    "...........",
    "......kkk..",
    ".....kLLLk.",
    "..kkkkLeLYk",
    ".kBBBBNNBk.",
    "kDBWWWBBBk.",
    ".kDDDDDDk..",
    "...F..F....",
  ],
  flap_0: [
    "...kk......",
    "..kWLk.....",
    "...kWLk..k.",
    "kk.kkBBkkLk",
    "kDkBBBBNLYk",
    ".kDDBBBNLk.",
    "..kkkkkkk..",
    "...........",
  ],
  flap_1: [
    "...........",
    "...........",
    ".........k.",
    "kk.kkkkNkLk",
    "kDkBBBBNLYk",
    ".kDDBWLBkk.",
    "..kkkWLk...",
    "....kWk....",
  ],
};

const PIGEON_SMALL: Readonly<Record<"idle_0" | "idle_1" | "flap_0" | "flap_1", readonly string[]>> = {
  idle_0: ["....kk.", "..kkLLY", ".kBWNk.", "kDDDDk.", "..F.F.."],
  idle_1: [".......", "....kk.", ".kkkLLY", "kDBWNk.", "..F.F.."],
  flap_0: ["..kk...", ".kWLk..", "kkBBNLY", "kDDDDk.", ".kkkk.."],
  flap_1: [".......", ".....k.", "kkkBNLY", "kDDWLk.", "..kWk.."],
};

const DRONE_LARGE: readonly string[] = [
  "RRRRR...RRRRR",
  "..k.......k..",
  ".kkkkkkkkkkk.",
  ".kLLLLLLLLLk.",
  ".kMMMMbMMMMk.",
  "..kkDDDDDkk..",
  ".....kGk.....",
];
const DRONE_LARGE_ALT_ROTOR = ".RRR.....RRR.";
const DRONE_SMALL: readonly string[] = ["RRR...RRR", ".kkkkkkk.", ".kLLbLLk.", "..kDDDk..", "...kGk..."];
const DRONE_SMALL_ALT_ROTOR = ".RR...RR.";

function pigeonPalette(theme: ThemeId): Record<string, string> {
  if (theme === "christmas") {
    // Robin: hair_dark back, xmas_candy_crimson breast.
    return {
      k: OUTLINE_HEX,
      D: MATCHDAY_RAMPS.hair_dark[1],
      B: MATCHDAY_RAMPS.hair_dark[2],
      W: "#5C5A44",
      N: CHRISTMAS_RAMPS.xmas_candy_crimson[2],
      L: MATCHDAY_RAMPS.hair_dark[2],
      e: "#F9FBFB",
      Y: MATCHDAY_RAMPS.goal_frame_white[1],
      F: MATCHDAY_RAMPS.goal_frame_white[0],
    };
  }
  return {
    k: OUTLINE_HEX,
    D: MATCHDAY_RAMPS.stand_concrete[2],
    B: MATCHDAY_RAMPS.stand_concrete[3],
    W: MATCHDAY_RAMPS.pitch_line_chalk[1],
    N: MATCHDAY_RAMPS.crowd_cool[2],
    L: MATCHDAY_RAMPS.stand_concrete[4],
    e: MATCHDAY_RAMPS.floodlight_beam[4],
    Y: MATCHDAY_RAMPS.goal_frame_white[2],
    F: MATCHDAY_RAMPS.crowd_home_coral[2],
  };
}

function dronePalette(theme: ThemeId, alt: boolean): Record<string, string> {
  const blink =
    theme === "christmas"
      ? alt
        ? CHRISTMAS_RAMPS.xmas_fairy_pine[0]
        : CHRISTMAS_RAMPS.xmas_fairy_crimson[0]
      : alt
        ? MATCHDAY_RAMPS.floodlight_beam[4]
        : STAGE_TIER_HEX[theme].screamer;
  return {
    k: OUTLINE_HEX,
    R: MATCHDAY_RAMPS.goal_net[2],
    L: MATCHDAY_RAMPS.goal_frame_white[2],
    M: MATCHDAY_RAMPS.goal_frame_white[1],
    D: MATCHDAY_RAMPS.goal_frame_white[0],
    G: CHRISTMAS_RAMPS.xmas_fairy_frost[0],
    b: blink,
  };
}

function buildFixedTemplate(pose: NpcFixedPoseId, theme: ThemeId, size: NpcFixedSizeClass): PixelBuffer {
  if (pose.startsWith("pigeon_")) {
    const key = pose.slice("pigeon_".length) as "idle_0" | "idle_1" | "flap_0" | "flap_1";
    return paintTemplate((size === "small" ? PIGEON_SMALL : PIGEON_LARGE)[key], pigeonPalette(theme));
  }
  const rows = size === "small" ? DRONE_SMALL : DRONE_LARGE;
  const alt = pose === "drone_hover_1";
  const r = alt ? [size === "small" ? DRONE_SMALL_ALT_ROTOR : DRONE_LARGE_ALT_ROTOR, ...rows.slice(1)] : [...rows];
  if (pose === "drone_tilt") {
    // Bank right: right half drops 1 px.
    const flat = paintTemplate(r, dronePalette(theme, false));
    const out = new PixelBuffer(flat.width, flat.height + 1);
    const half = Math.ceil(flat.width / 2);
    out.blitFrom(flat, 0, 0, half, flat.height, 0, 0);
    out.blitFrom(flat, half, 0, flat.width - half, flat.height, half, 1);
    return out;
  }
  return paintTemplate(r, dronePalette(theme, alt));
}

/** Pure builder for pigeon/robin, drone and (legacy) cat poses. */
export function buildNpcFixedSpriteBuffer(
  pose: NpcFixedPoseId,
  theme: ThemeId,
  size: NpcFixedSizeClass
): NpcSpriteBufferEntry {
  const buf = pose.startsWith("cat_")
    ? drawStadiumCatBuffer(pose as "cat_trot_0" | "cat_trot_1" | "cat_sit" | "cat_look" | "cat_blink", theme)
    : buildFixedTemplate(pose, theme, size);
  return finalizeSpriteBuffer(buf, buf.width / 2);
}

// ---------------------------------------------------------------------------------------------
// Stadium cat — UNCHANGED legacy art (restyle pending user decision E3)
// ---------------------------------------------------------------------------------------------

const CAT_TABBY = [
  "#3A1F1A",
  "#7A3E22",
  "#C46A2B",
  "#E8A04A",
  "#F5D58A",
] as const;

function drawStadiumCatBuffer(
  pose: "cat_trot_0" | "cat_trot_1" | "cat_sit" | "cat_look" | "cat_blink",
  theme: ThemeId
): PixelBuffer {
  const buf = new PixelBuffer(32, 20);
  const isWinter = theme === "christmas";
  const outline = CAT_TABBY[0];
  const dark = CAT_TABBY[1];
  const mid = CAT_TABBY[2];
  const light = CAT_TABBY[3];
  const chest = MATCHDAY_RAMPS.ball_classic[3];
  const eye = STAGE_TIER_HEX[theme].inside_box;
  const scarf = CHRISTMAS_RAMPS.xmas_candy_crimson[2];

  if (pose === "cat_trot_0" || pose === "cat_trot_1") {
    const step = pose === "cat_trot_1" ? 2 : 0;
    // Tail raised on right
    buf.fillRect(23, 5, 3, 8, outline);
    buf.fillRect(24, 6, 1, 6, mid);
    // Body
    buf.fillRect(8, 9, 16, 7, outline);
    buf.fillRect(9, 10, 14, 5, mid);
    buf.fillRect(11, 10, 2, 3, dark);
    buf.fillRect(15, 10, 2, 3, dark);
    buf.fillRect(19, 10, 2, 3, dark);
    buf.fillRect(9, 13, 5, 2, chest);
    // Legs
    buf.fillRect(9 + step, 15, 3, 5, outline);
    buf.fillRect(10 + step, 15, 1, 4, light);
    buf.fillRect(19 - step, 15, 3, 5, outline);
    buf.fillRect(20 - step, 15, 1, 4, light);
    // Head facing left
    buf.fillRect(3, 6, 7, 7, outline);
    buf.fillRect(4, 7, 5, 5, light);
    buf.fillRect(4, 4, 2, 3, outline);
    buf.fillRect(8, 4, 2, 3, outline);
    buf.setPixel(5, 9, eye);
    if (isWinter) {
      buf.fillRect(7, 11, 4, 2, scarf);
    }
  } else {
    // Sitting / looking at camera
    buf.fillRect(11, 9, 10, 10, outline);
    buf.fillRect(12, 10, 8, 8, mid);
    buf.fillRect(14, 12, 4, 6, chest);
    // Tail curled
    buf.fillRect(20, 14, 5, 4, outline);
    buf.fillRect(21, 15, 3, 2, dark);
    // Head
    buf.fillRect(11, 3, 10, 8, outline);
    buf.fillRect(12, 4, 8, 6, light);
    buf.fillRect(11, 1, 3, 3, outline);
    buf.fillRect(18, 1, 3, 3, outline);
    if (pose !== "cat_blink") {
      buf.setPixel(14, 6, eye);
      buf.setPixel(17, 6, eye);
    } else {
      buf.fillRect(13, 6, 2, 1, outline);
      buf.fillRect(17, 6, 2, 1, outline);
    }
    if (isWinter) {
      buf.fillRect(12, 10, 8, 2, scarf);
    }
  }
  return buf;
}

// ---------------------------------------------------------------------------------------------
// Shock icons & props (13×13 / 12×12 canvases kept for the controller's existing anchors)
// ---------------------------------------------------------------------------------------------

const ICON_GLYPHS: Readonly<Record<Exclude<ShockIconId, "dazed">, readonly string[]>> = {
  bang: [
    ".kkk.",
    "kLLMk",
    "kLLMk",
    "kAAAk",
    ".kMk.",
    ".kSk.",
    "..k..",
    ".....",
    ".kkk.",
    ".kLk.",
    ".kkk.",
  ],
  double_bang: [
    ".kkk..kkk..",
    "kLLMkkLLMk.",
    "kLLMkkLLMk.",
    "kAAAkkAAAk.",
    ".kMk..kMk..",
    ".kSk..kSk..",
    "..k....k...",
    "...........",
    ".kkk..kkk..",
    ".kLk..kLk..",
    ".kkk..kkk..",
  ],
  question: [
    ".kkkkk.",
    "kLLLLMk",
    "kLkkkMk",
    ".k..kMk",
    "...kLSk",
    "..kLMk.",
    "..kAAk.",
    "..kkkk.",
    ".......",
    "..kLk..",
    "..kkk..",
  ],
  sweat: ["..k..", ".kLk.", "kLBBk", "kBBDk", ".kkk."],
};

function iconPalette(theme: ThemeId, accent: string): Record<string, string> {
  const winter = theme === "christmas";
  return {
    k: OUTLINE_HEX,
    L: winter ? CHRISTMAS_RAMPS.xmas_snowflake[2] : MATCHDAY_RAMPS.floodlight_beam[4],
    M: winter ? CHRISTMAS_RAMPS.xmas_snowflake[1] : MATCHDAY_RAMPS.floodlight_beam[3],
    S: winter ? CHRISTMAS_RAMPS.xmas_snowflake[0] : MATCHDAY_RAMPS.floodlight_beam[1],
    A: accent,
    B: CHRISTMAS_RAMPS.xmas_fairy_frost[0],
    D: MATCHDAY_RAMPS.crowd_cool[2],
  };
}

function stampIntoCanvas(glyph: PixelBuffer, w: number, h: number, dyUp: number): PixelBuffer {
  const out = new PixelBuffer(w, h);
  const x = Math.floor((w - glyph.width) / 2);
  const y = h - glyph.height - dyUp;
  out.blitFrom(glyph, 0, 0, glyph.width, glyph.height, x, y);
  return out;
}

function drawShockIconPair(id: ShockIconId, theme: ThemeId): readonly [Texture, Texture] {
  if (id === "dazed") {
    const star = paintTemplate([".Y.", "YLY", ".Y."], {
      Y: MATCHDAY_RAMPS.floodlight_beam[2],
      L: MATCHDAY_RAMPS.floodlight_beam[4],
    });
    const make = (phase: 0 | 1): Texture => {
      const out = new PixelBuffer(13, 13);
      const ring = paintTemplate([".kkkkkkk.", "k.......k", ".kkkkkkk."], { k: MATCHDAY_RAMPS.goal_frame_white[0] });
      out.blitFrom(ring, 0, 0, ring.width, ring.height, 2, 8);
      const spots = phase === 0 ? [[1, 6], [5, 9], [9, 6]] : [[3, 9], [7, 6], [10, 9]];
      for (const [sx, sy] of spots) out.blitFrom(star, 0, 0, 3, 3, sx!, sy! - 1);
      return out.toTexture();
    };
    return [make(0), make(1)];
  }
  const accent =
    id === "double_bang" ? STAGE_TIER_HEX[theme].half_field : id === "question" ? STAGE_TIER_HEX[theme].outside_box : STAGE_TIER_HEX[theme].screamer;
  const glyph = paintTemplate(ICON_GLYPHS[id], iconPalette(theme, accent));
  if (id === "sweat") {
    return [stampIntoCanvas(glyph, 13, 13, 4).toTexture(), stampIntoCanvas(glyph, 13, 13, 2).toTexture()];
  }
  return [stampIntoCanvas(glyph, 13, 13, 0).toTexture(), stampIntoCanvas(glyph, 13, 13, 1).toTexture()];
}

function drawPropPair(kind: PropKind, theme: ThemeId): readonly [Texture, Texture] {
  const winter = theme === "christmas";
  const make = (phase: 0 | 1): Texture => {
    const buf = new PixelBuffer(12, 12);
    if (kind === "bottle") {
      if (winter) {
        // Cocoa mug: upright with steam / tipped over with a cocoa splash.
        if (phase === 0) {
          paintBox(buf, 3, 5, 5, 5, MUG_BODY);
          buf.fillRect(9, 6, 1, 3, OUTLINE_HEX);
          buf.fillRect(4, 5, 3, 1, "#6B3A24");
          buf.fillRect(4, 1, 1, 2, CHRISTMAS_RAMPS.xmas_snowflake[1]);
          buf.fillRect(6, 2, 1, 2, CHRISTMAS_RAMPS.xmas_snowflake[1]);
        } else {
          paintBox(buf, 2, 6, 6, 4, MUG_BODY);
          buf.fillRect(8, 9, 3, 1, "#6B3A24");
        }
      } else if (phase === 0) {
        paintBox(buf, 5, 2, 3, 8, BOTTLE_BODY);
        buf.fillRect(5, 2, 3, 1, MATCHDAY_RAMPS.keeper_kit_teal[3]);
        buf.fillRect(5, 6, 3, 1, MATCHDAY_RAMPS.keeper_kit_teal[2]);
      } else {
        paintBox(buf, 2, 6, 8, 3, BOTTLE_BODY);
        buf.fillRect(9, 6, 1, 3, MATCHDAY_RAMPS.keeper_kit_teal[3]);
        buf.fillRect(5, 6, 1, 3, MATCHDAY_RAMPS.keeper_kit_teal[2]);
      }
    } else if (kind === "yellow_card") {
      const tones: Tones3 = [MATCHDAY_RAMPS.floodlight_beam[1], MATCHDAY_RAMPS.floodlight_beam[2], MATCHDAY_RAMPS.floodlight_beam[3]];
      if (phase === 0) paintBox(buf, 4, 3, 4, 6, tones);
      else paintBox(buf, 5, 3, 2, 6, tones);
    } else {
      // Camera flash glint (a light source: no outline).
      const core = MATCHDAY_RAMPS.floodlight_beam[4];
      const rim = MATCHDAY_RAMPS.floodlight_beam[3];
      const ray = MATCHDAY_RAMPS.floodlight_beam[2];
      const r = phase === 0 ? 3 : 5;
      buf.fillRect(6 - r, 5, r * 2, 2, ray);
      buf.fillRect(5, 6 - r, 2, r * 2, ray);
      buf.fillRect(4, 4, 4, 4, rim);
      buf.fillRect(5, 5, 2, 2, core);
    }
    return buf.toTexture();
  };
  return [make(0), make(1)];
}

// ---------------------------------------------------------------------------------------------
// Unchanged legacy surfaces (keeper cam backdrop, LED banners, dust, confetti)
// ---------------------------------------------------------------------------------------------

function drawKeeperCamBackdrop(theme: ThemeId): Texture {
  const buf = new PixelBuffer(120, 76);
  const isWinter = theme === "christmas";
  const bg = isWinter
    ? CHRISTMAS_RAMPS.xmas_night_sky[1]
    : MATCHDAY_RAMPS.night_sky[1];
  const turf = isWinter
    ? CHRISTMAS_RAMPS.xmas_snow_pitch[2]
    : MATCHDAY_RAMPS.turf[2];
  const border = STAGE_TIER_HEX[theme].half_field;
  const inner = MATCHDAY_RAMPS.night_sky[0];
  const post = MATCHDAY_RAMPS.goal_frame_white[3];

  buf.fillRect(0, 0, 120, 76, border);
  buf.fillRect(2, 2, 116, 72, inner);
  // Title strip (9px tall)
  buf.fillRect(3, 3, 114, 9, bg);
  // Sky & turf inside viewport
  buf.fillRect(3, 13, 114, 24, bg);
  buf.fillRect(3, 37, 114, 36, turf);
  // Goal post & net lines
  buf.fillRect(14, 18, 92, 2, post);
  buf.fillRect(14, 18, 2, 34, post);
  buf.fillRect(104, 18, 2, 34, post);
  for (let x = 22; x < 104; x += 8) {
    buf.fillRect(x, 20, 1, 30, MATCHDAY_RAMPS.goal_frame_white[1]);
  }
  return buf.toTexture();
}

function buildReactionLedBanner(text: string, hex: string, theme: ThemeId): Texture {
  const buf = new PixelBuffer(640, 14);
  const bg =
    theme === "christmas"
      ? CHRISTMAS_RAMPS.xmas_night_sky[0]
      : MATCHDAY_RAMPS.night_sky[0];
  const rim =
    theme === "christmas" ? CHRISTMAS_RAMPS.xmas_candy_crimson[2] : hex;
  const fill = theme === "christmas" ? "#FAAC38" : hex;
  buf.fillRect(0, 0, 640, 14, bg);
  buf.fillRect(0, 0, 640, 1, rim);
  buf.fillRect(0, 13, 640, 1, rim);

  // Crisp pixel blocks repeating across LED strip so it reads clearly at 640x360
  const glyphs = text.length;
  const stride = Math.max(48, glyphs * 6 + 18);
  for (let bx = 12; bx < 620; bx += stride) {
    for (let i = 0; i < glyphs; i += 1) {
      const ch = text[i]!;
      if (ch === " ") continue;
      const gx = bx + i * 5;
      buf.fillRect(gx, 4, 3, 6, fill);
      if (ch === "!") {
        buf.fillRect(gx + 1, 8, 1, 1, bg);
      } else {
        buf.setPixel(gx + 1, 6, bg);
      }
    }
  }
  return buf.toTexture();
}

function buildDustPuffTextures(theme: ThemeId): readonly Texture[] {
  const isWinter = theme === "christmas";
  const core = isWinter
    ? CHRISTMAS_RAMPS.xmas_snow_pitch[4]
    : MATCHDAY_RAMPS.turf[5];
  const rim = isWinter
    ? CHRISTMAS_RAMPS.xmas_snow_pitch[5]
    : MATCHDAY_RAMPS.pitch_line_chalk[1];

  return [0, 1, 2].map((frame) => {
    const w = 5 + frame * 2;
    const h = frame === 0 ? 3 : 4;
    const buf = new PixelBuffer(w, h);
    buf.fillRect(1, 0, w - 2, h, rim);
    buf.fillRect(0, 1, w, h - 1, core);
    return buf.toTexture();
  });
}

function buildConfettiTextures(): readonly [Texture, Texture] {
  const hBuf = new PixelBuffer(2, 1);
  hBuf.fillRect(0, 0, 2, 1, "#FFFFFF");
  const vBuf = new PixelBuffer(1, 2);
  vBuf.fillRect(0, 0, 1, 2, "#FFFFFF");
  return [hBuf.toTexture(), vBuf.toTexture()];
}

// ---------------------------------------------------------------------------------------------
// Atlas
// ---------------------------------------------------------------------------------------------

/** Pads a sprite so its feet point lands exactly on anchor (0.5, 1) (legacy fields). */
function centreOnAnchor(entry: NpcSpriteBufferEntry): PixelBuffer {
  const left = entry.anchorPxX;
  const right = entry.buffer.width - entry.anchorPxX;
  const half = Math.max(left, right);
  const out = new PixelBuffer(half * 2, entry.buffer.height);
  out.blitFrom(entry.buffer, 0, 0, entry.buffer.width, entry.buffer.height, half - left, 0);
  return out;
}

const LEGACY_BUCKET: KeeperSizeBucket = 44;

const ATLAS_INTERNALS = Symbol("gimmickAtlasInternals");

interface AtlasInternals {
  readonly owned: Set<Texture>;
  readonly markDestroyed: () => void;
}


export function buildGimmickTextureAtlas(
  theme: ThemeId,
  optionAKeeperSource: NpcKeeperSheetSource | null = null
): GimmickTextureAtlas {
  const owned = new Set<Texture>();
  const track = (tex: Texture): Texture => {
    owned.add(tex);
    return tex;
  };
  const toEntry = (e: NpcSpriteBufferEntry): NpcSpriteTextureEntry => ({
    texture: track(e.buffer.toTexture()),
    anchorX: e.anchorX,
    anchorY: e.anchorY,
    headTopOffsetPx: e.headTopOffsetPx,
  });

  const npcCache = new Map<string, NpcSpriteTextureEntry>();
  const keeperCache = new Map<string, NpcSpriteTextureEntry>();
  const fixedCache = new Map<string, NpcSpriteTextureEntry>();
  let destroyed = false;
  const assertAlive = (): void => {
    if (destroyed) throw new Error("GimmickTextureAtlas used after destroyGimmickTextureAtlas()");
  };

  const getNpcFixedTexture = (
    pose: NpcPoseId,
    opts?: { readonly pxPerM?: number }
  ): NpcSpriteTextureEntry => {
    assertAlive();
    if (!isNpcFixedSizePose(pose)) return getNpcTexture(pose, LEGACY_BUCKET);
    const size: NpcFixedSizeClass =
      opts?.pxPerM !== undefined && opts.pxPerM < NPC_FIXED_SMALL_BELOW_PX_PER_M && !pose.startsWith("cat_")
        ? "small"
        : "large";
    const key = `${pose}|${size}`;
    const hit = fixedCache.get(key);
    if (hit) return hit;
    const entry = toEntry(buildNpcFixedSpriteBuffer(pose, theme, size));
    fixedCache.set(key, entry);
    return entry;
  };

  const getNpcTexture = (
    pose: NpcPoseId,
    bucket: KeeperSizeBucket,
    opts?: { readonly skinToneIdx?: NpcSkinToneIdx }
  ): NpcSpriteTextureEntry => {
    assertAlive();
    if (isNpcFixedSizePose(pose)) return getNpcFixedTexture(pose);
    const tone = opts?.skinToneIdx ?? 0;
    const key = `${pose}|${bucket}|${tone}`;
    const hit = npcCache.get(key);
    if (hit) return hit;
    const entry = toEntry(buildNpcSpriteBuffer(pose, bucket, theme, optionAKeeperSource, { skinToneIdx: tone }));
    npcCache.set(key, entry);
    return entry;
  };

  const getKeeperGimmickTexture = (
    pose: KeeperGimmickPoseId,
    bucket: KeeperSizeBucket,
    hybrid = false,
  ): NpcSpriteTextureEntry => {
    assertAlive();
    const smallDrink = hybrid && pose === "drink_0" && bucket <= 20;
    const key = `${pose}|${bucket}${smallDrink ? "|drink" : ""}`;
    const hit = keeperCache.get(key);
    if (hit) return hit;
    const entry = toEntry(buildKeeperGimmickSpriteBuffer(pose, bucket, theme, optionAKeeperSource, hybrid));
    keeperCache.set(key, entry);
    return entry;
  };

  // Legacy single-size records (controller compiles and renders unchanged until it is rewired).
  const npcByPose = {} as Record<NpcPoseId, Texture>;
  for (const pose of NPC_HUMAN_POSES) {
    const e = buildNpcSpriteBuffer(pose, LEGACY_BUCKET, theme, optionAKeeperSource);
    npcByPose[pose] = track(centreOnAnchor(e).toTexture());
  }
  for (const pose of NPC_FIXED_POSES) {
    npcByPose[pose] = getNpcFixedTexture(pose).texture;
  }
  const keeperGimmickByPose = {} as Record<KeeperGimmickPoseId, Texture>;
  for (const pose of NPC_KEEPER_GIMMICK_POSES) {
    const e = buildKeeperGimmickSpriteBuffer(pose, LEGACY_BUCKET, theme, optionAKeeperSource);
    keeperGimmickByPose[pose] = track(centreOnAnchor(e).toTexture());
  }

  const pair = (p: readonly [Texture, Texture]): readonly [Texture, Texture] => {
    track(p[0]);
    track(p[1]);
    return p;
  };
  const [confettiTexH, confettiTexV] = buildConfettiTextures();

  const atlas: GimmickTextureAtlas & { readonly [ATLAS_INTERNALS]: AtlasInternals } = {
    npcByPose,
    keeperGimmickByPose,
    getNpcTexture,
    getKeeperGimmickTexture,
    getNpcFixedTexture,
    icons: {
      bang: pair(drawShockIconPair("bang", theme)),
      double_bang: pair(drawShockIconPair("double_bang", theme)),
      question: pair(drawShockIconPair("question", theme)),
      dazed: pair(drawShockIconPair("dazed", theme)),
      sweat: pair(drawShockIconPair("sweat", theme)),
    },
    props: {
      bottle: pair(drawPropPair("bottle", theme)),
      yellow_card: pair(drawPropPair("yellow_card", theme)),
      flash_glint: pair(drawPropPair("flash_glint", theme)),
    },
    keeperCamBackdrop: track(drawKeeperCamBackdrop(theme)),
    ledTopBins: track(buildReactionLedBanner("TOP BINS!", STAGE_TIER_HEX[theme].outside_box, theme)),
    ledWhatAHit: track(buildReactionLedBanner("WHAT A HIT!", STAGE_TIER_HEX[theme].outside_box, theme)),
    dustPuff: buildDustPuffTextures(theme).map(track),
    confettiTexH: track(confettiTexH),
    confettiTexV: track(confettiTexV),
    [ATLAS_INTERNALS]: {
      owned,
      markDestroyed: () => {
        destroyed = true;
        npcCache.clear();
        keeperCache.clear();
        fixedCache.clear();
      },
    },
  };
  return atlas;
}

/** Number of textures currently owned by an atlas (tests / leak checks). */
export function countGimmickAtlasTextures(atlas: GimmickTextureAtlas): number {
  const internals = (atlas as Partial<Record<typeof ATLAS_INTERNALS, AtlasInternals>>)[ATLAS_INTERNALS];
  return internals ? internals.owned.size : 0;
}

/** Destroys every texture the atlas created (eager and lazily cached) exactly once. */
export function destroyGimmickTextureAtlas(atlas: GimmickTextureAtlas | null): void {
  if (!atlas) return;
  const internals = (atlas as Partial<Record<typeof ATLAS_INTERNALS, AtlasInternals>>)[ATLAS_INTERNALS];
  if (!internals) return;
  for (const tex of internals.owned) tex.destroy(true);
  internals.owned.clear();
  internals.markDestroyed();
}

/** Keeper size buckets an NPC texture may be requested at (re-exported for integrators/tests). */
export const NPC_SIZE_BUCKETS: readonly KeeperSizeBucket[] = KEEPER_SIZE_BUCKETS;

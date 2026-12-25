import * as THREE from "three";
import { KNEE_SLIDE_FRAMES, type KneeSlideFrame, type KneeSlideLayout } from "../../src/engine/stage/kneeSlide";
import { BACKFLIP_COLS, BACKFLIP_POSES, BACKFLIP_ROWS } from "../../src/engine/stage/backflip";
import { NPC_PASS_BUCKETS, NPC_PASS_FRAMES, NPC_PASS_SHEET_HEIGHT, NPC_PASS_SHEET_WIDTH, npcPassCell } from "../../src/engine/stage/npcPass";
import { NPC_SHOOT_FRAMES, NPC_SHOOT_SHEET_HEIGHT, NPC_SHOOT_SHEET_WIDTH, npcShootCell } from "../../src/engine/stage/npcShoot";
import {
  STRIKER_FULL_HEIGHT_PX,
  STRIKER_SMALL_AX,
  STRIKER_SMALL_AY,
  STRIKER_SMALL_CELL,
  STRIKER_SMALL_FRAMES,
  STRIKER_SMALL_HEIGHT_PX,
  STRIKER_SMALL_SCALE,
  STRIKER_SMALL_SHEET_HEIGHT,
  STRIKER_SMALL_SHEET_WIDTH,
  type StrikerSmallFrame,
  type StrikerSmallFrameMeta,
  type StrikerSmallManifest,
} from "../../src/engine/stage/strikerSmall";
import { STRIKER_CAM_GAP_M } from "../../src/engine/stage/backViewCamera";
import {
  OPTION_A_OUTLINE_HEX,
  OPTION_A_SMEAR_RAMPS,
  OPTION_A_STRIKER_PALETTE_HEXES,
  applyPixelSquashAnchored,
  cleanAndReapplyOutline,
  compositeGhostBehind,
  drawPixelSmearCrescent,
  flipPixelBufferHorizontal,
  measureOpaqueBounds,
  packRgbKey,
  packedRgbToHex,
  type SmearCrescentPalette,
} from "../../src/engine/stage/optionAPixelOps";
import { CAMERA_HEIGHT_M, type KeeperSizeBucket } from "../../src/engine/stage/pitchProjection";
import { PixelBuffer } from "../../src/engine/stage/pixelArtFactory";
import { hexToRgb } from "../../src/engine/stage/stagePalette";
import {
  LAB_BONE_NAMES,
  evaluateGroundPosAtTime,
  evaluatePoseAtTime,
  type LabRigPose,
} from "../../src/prototypes/animation-lab/labChoreography";
import {
  MAT_ID,
  PALETTE_RAMPS,
  applyRigPoseWithIk,
  buildCharacterRig,
  buildGradientMap,
  createSyncedLabThreeCamera,
  projectPointWithThreeCamera,
  type CharacterRigInstance,
  type MatIdValue,
} from "../../src/prototypes/animation-lab/optionBThreeRig";
import { addSignatureProps, attachMascotHead, mascotRamps, type AttachedMascotHead, type MascotHead } from "./mascotHeads";
import { SIGNATURE_HEIGHTS, SIGNATURE_POSES, type SignaturePoses, type SignatureSkin } from "./signaturePoses";
import poses13 from "./poses13";
import poses14 from "./poses14";
import poses15 from "./poses15";

import type { LabSkinId } from "../../src/prototypes/animation-lab/types";
import {
  KEEPER_BAKE_SPECS,
  NPC_PASS_BAKE_SPECS,
  NPC_SHOOT_BAKE_SPECS,
  OPTION_A_KEEPER_FRAME_IDS,
  OPTION_A_KEEPER_SMALL_BUCKET_FRAME_IDS,
  OPTION_A_STRIKER_FRAME_IDS,
  OPTION_A_UPRIGHT_NUMBER_FRAMES,
  STRIKER_BAKE_SPECS,
  authoredToRigPose,
  parsePoseRow,
  getOptionAKeeperFrameClass,
  getOptionAStrikerFrameClass,
  resolveStrikerFramePose,
  strikerFrameSpec,
  slerpRigPoses,
  type AuthoredPoseDef,
  type StrikerBakeFrameId,
  type CrescentSpec,
  type OptionAKeeperFrameId,
  type OptionAStrikerFrameId,
  type StrikerFrameBakeSpec,
} from "./poseTables";

const STRIKER_SPEC_LOOKUP = new Map<OptionAStrikerFrameId, StrikerFrameBakeSpec>(
  STRIKER_BAKE_SPECS.map((s) => [s.id, s])
);

const SS = 4; // 4x supersample per spec §1.1 step 3
/**
 * Back number as a jersey decal (docs/pb04-animation-revision-spec.md §H). A frame shows the
 * number when, on BOTH bodies, backDot >= NUMBER_SHOW_BACK_DOT (0.15, back within ~81° of the
 * camera), |torso roll| <= NUMBER_MAX_ROLL_DEG and the decal mask covers >= NUMBER_MIN_COVERAGE
 * of the two-digit rect.
 *
 * Visibility has two geometric tiers:
 * - Full tier (backDot >= NUMBER_FULL_BACK_DOT = 0.37, back within ~68°): every digit stays
 *   >= 75 % legible.
 * - Partial tier (0.15 <= backDot < 0.37, upright side-on follow-throughs `wrap_follow`,
 *   `lean_back_strike`, `volley_follow`): the number stays stamped and clipped to `numberMask`
 *   even when a digit is partly cut off by the torso edge or sleeve, eliminating mid-clip hides.
 *
 * Each threshold has a dead band the baker refuses to place any frame in (hysteresis by
 * construction: no frame is ambiguous, so visibility cannot flicker between neighbouring poses).
 */
const NUMBER_SHOW_BACK_DOT = 0.15;
const NUMBER_SHOW_BACK_DOT_DEAD_BAND = [0.05, 0.19] as const;
/** Dead band around the 0.37 full-tier / partial-tier boundary (back within ~68°). */
const NUMBER_FULL_BACK_DOT_DEAD_BAND = [0.355, 0.385] as const;
const NUMBER_MAX_ROLL_DEG = 90;
const NUMBER_ROLL_DEAD_BAND = [75, 100] as const;
const NUMBER_MIN_COVERAGE = 0.35;
const NUMBER_COVERAGE_DEAD_BAND = [0.15, 0.45] as const;
/** 1 px shear (top four glyph rows lean with the torso) from this screen roll on. */
const NUMBER_SHEAR_ROLL_DEG = 26;
/** Condensed 6-px digits once the shirt back is foreshortened below this projected width. */
const NUMBER_NARROW_WIDTH_SCALE = 0.815;
/** Max sideways settle of the number off the tracked chest probe on held / rolled frames. */
const NUMBER_SETTLE_MAX_PX = 6;
/** Decal mask window around (nx, ny): 23 px wide (2 digits + outline + slack), ny-5 .. ny+10. */
const NUMBER_MASK_HALF_W = 11;
const NUMBER_MASK_W = NUMBER_MASK_HALF_W * 2 + 1;
const NUMBER_MASK_ABOVE = 5;
const NUMBER_MASK_H = NUMBER_MASK_ABOVE + 9 + 2;
const DEFAULT_CELL = 176;
const STRIKER_COLS = 8;
const KEEPER_COLS = 8;
const ORTHO_CAM_DIST_M = 7.0;
const ORTHO_NEAR_M = 2.0;
const ORTHO_FAR_M = 12.0;
const ORTHO_DEPTH_SPAN_M = ORTHO_FAR_M - ORTHO_NEAR_M;
const PITCH_RAD = Math.atan(CAMERA_HEIGHT_M / STRIKER_CAM_GAP_M);

// Keeper palette ramps: EVERY hex strictly from public/art/sprites/keeper-frontview.png!
const KEEPER_PALETTE_RAMPS: Readonly<Record<MatIdValue, readonly [string, string, string, string]>> = {
  [MAT_ID.KIT_CORAL]: ["#205358", "#256F6F", "#2FA18F", "#4AA58F"],
  [MAT_ID.SHORTS_NAVY]: ["#1C1D2B", "#212630", "#32333A", "#393C42"],
  [MAT_ID.SKIN]: ["#A47A59", "#CC7F48", "#E6AF83", "#F2BF94"],
  [MAT_ID.HAIR]: ["#1F202D", "#473A37", "#735340", "#9A5E3A"],
  [MAT_ID.SOCK_WHITE]: ["#236164", "#287975", "#2E9185", "#48897A"],
  [MAT_ID.BOOTS_DARK]: ["#1C1D2B", "#272831", "#394347", "#4D4C4A"],
  [MAT_ID.COLLAR_TRIM]: ["#24686A", "#2B847C", "#2EA28F", "#4AA58F"],
  [MAT_ID.BEAR_FUR]: ["#473A37", "#735340", "#9A5E3A", "#CC7F48"],
  [MAT_ID.BEAR_MUZZLE]: ["#735340", "#9A5E3A", "#CC7F48", "#F2BF94"],
  [MAT_ID.BEAR_NOSE_CLAW]: ["#1C1D2B", "#212630", "#272831", "#32333A"],
  [MAT_ID.NUMBER_INK]: ["#F2BF94", "#F2BF94", "#F2BF94", "#F2BF94"],
  [MAT_ID.NUMBER_OUTLINE]: ["#0E1528", "#0E1528", "#0E1528", "#0E1528"],
  [MAT_ID.SMEAR_RIBBON]: ["#9A5E3A", "#CC7F48", "#E49548", "#F2BF94"],
  [MAT_ID.SOCK_CORAL]: ["#24686A", "#2B847C", "#2F998A", "#4AA58F"],
  [MAT_ID.KEEPER_GLOVE]: ["#9A5E3A", "#CC7F48", "#E49548", "#F2BF94"],
};

const KEEPER_SMEAR_PALETTE: SmearCrescentPalette = {
  leadHex: "#F2BF94",
  midHex: "#E49548",
  tailHex: "#CC7F48",
};

interface KeeperBucketBakeConfig {
  readonly bucket: KeeperSizeBucket;
  readonly cellW: number;
  readonly cellH: number;
  readonly ax: number;
  readonly ay: number;
  readonly frames: readonly OptionAKeeperFrameId[];
}

const KEEPER_BUCKET_CONFIGS: readonly KeeperBucketBakeConfig[] = [
  { bucket: 96, cellW: 144, cellH: 112, ax: 72, ay: 98, frames: OPTION_A_KEEPER_FRAME_IDS },
  { bucket: 68, cellW: 102, cellH: 80, ax: 51, ay: 70, frames: OPTION_A_KEEPER_FRAME_IDS },
  { bucket: 44, cellW: 66, cellH: 52, ax: 33, ay: 45, frames: OPTION_A_KEEPER_FRAME_IDS },
  { bucket: 30, cellW: 46, cellH: 38, ax: 23, ay: 32, frames: OPTION_A_KEEPER_FRAME_IDS },
  // 28 px tall (was 24): the 24-frame small set adds jump_reach (arms up) and wide-stance
  // push/recover frames that cannot keep the 2 px clip guard inside 24 rows.
  { bucket: 20, cellW: 30, cellH: 28, ax: 15, ay: 23, frames: OPTION_A_KEEPER_SMALL_BUCKET_FRAME_IDS },
  { bucket: 14, cellW: 22, cellH: 20, ax: 11, ay: 16, frames: OPTION_A_KEEPER_SMALL_BUCKET_FRAME_IDS },
];

/**
 * Jersey-back decal mask around the number (cell coordinates). Bit (x, y) is set when the final
 * pixel is a jersey hex AND belongs to the torso (spine/chest) shirt in the torso ID pass, so
 * sleeves, arms and anything else in front of the back occlude the stamped number.
 * `rows[r]` is a big-endian hex bitfield, leftmost pixel = most significant bit of a w-bit word.
 */
export interface BakedNumberMask {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly rows: readonly string[];
}

export interface BakedFrameMeta {
  readonly i: number;
  readonly rect: readonly [x: number, y: number, w: number, h: number];
  readonly nx: number;
  readonly ny: number;
  readonly showNumber: boolean;
  /** Chest back-normal · to-camera (1 = back squarely to camera, < 0 = chest faces camera). */
  readonly backDot: number;
  /** Projected width of the chest's left-right axis relative to square-on (1 = no yaw). */
  readonly numberWidthScale: number;
  /** Screen-space roll of the torso up axis in degrees (0 upright, ±180 inverted). */
  readonly torsoRollDeg: number;
  /** Top four glyph rows shift this many px (+ = right) so the number leans with the torso. */
  readonly numberShear: -1 | 0 | 1;
  /** Stamp the condensed 6-px digits (chest yawed so the back panel is foreshortened). */
  readonly numberNarrow: boolean;
  readonly numberMask: BakedNumberMask;
  readonly stripeX: number;
  readonly contact: { readonly cx: number; readonly cy: number } | null;
  readonly squash: readonly [number, number];
  readonly bbox: readonly [minX: number, minY: number, maxX: number, maxY: number];
  readonly cls: "LOCO" | "AIR" | "HOLD";
}

export interface BakedKeeperBucketMeta {
  readonly cellW: number;
  readonly cellH: number;
  readonly y0: number;
  readonly ax: number;
  readonly ay: number;
  readonly frames: readonly OptionAKeeperFrameId[];
  readonly rects: Readonly<Record<string, readonly [number, number, number, number]>>;
  readonly bboxes: Readonly<Record<string, readonly [number, number, number, number]>>;
  readonly cls: Readonly<Record<string, string>>;
}

export interface OptionAAtlasManifest {
  readonly version: 1;
  readonly kneeSlide: KneeSlideLayout;
  readonly bakePxPerM: number;
  readonly labStrikerPixelHeight: number;
  readonly cell: number;
  readonly cols: number;
  readonly striker: {
    readonly image: "striker-option-a-sheet.png";
    readonly ax: number;
    readonly ay: number;
    readonly frames: Readonly<Record<OptionAStrikerFrameId, BakedFrameMeta>>;
  };
  readonly bear: {
    readonly image: "bear-option-a-sheet.png";
    readonly ax: number;
    readonly ay: number;
    readonly frames: Readonly<Record<OptionAStrikerFrameId, BakedFrameMeta>>;
  };
  readonly keeper: {
    readonly image: "keeper-option-a-sheet.png";
    readonly cols: number;
    readonly buckets: Readonly<Record<string, BakedKeeperBucketMeta>>;
  };
}

export interface BakePayload {
  readonly manifest: OptionAAtlasManifest;
  readonly backflipRgbaBase64: string;
  readonly backflipWidth: number;
  readonly kneeSlideRgbaBase64: string;
  readonly kneeSlideWidth: number;
  readonly strikerRgbaBase64: string;
  readonly strikerWidth: number;
  readonly strikerHeight: number;
  readonly bearRgbaBase64: string;
  readonly bearWidth: number;
  readonly bearHeight: number;
  readonly keeperRgbaBase64: string;
  readonly keeperWidth: number;
  readonly keeperHeight: number;
  /** npc-pass.png (src/engine/stage/npcPass.ts layout); bboxes per bucket and frame. */
  readonly npcPassRgbaBase64: string;
  readonly npcPassWidth: number;
  readonly npcPassBboxes: Readonly<Record<string, Readonly<Record<string, readonly [number, number, number, number]>>>>;
  /** npc-shoot.png (src/engine/stage/npcShoot.ts layout) + [chest, right boot] b96 probes per frame. */
  readonly npcShootRgbaBase64: string;
  readonly npcShootWidth: number;
  readonly npcShootBboxes: BakePayload["npcPassBboxes"];
  readonly npcShootProbesB96: Readonly<Record<string, readonly number[]>>;
  /** striker-small.png / .json (src/engine/stage/strikerSmall.ts layout). */
  readonly strikerSmallRgbaBase64: string;
  readonly strikerSmallWidth: number;
  readonly strikerSmallManifest: StrikerSmallManifest;
  readonly diagnostics: {
    readonly humanIdleHeightPx: number;
    readonly bearIdleHeightPx: number;
    readonly humanIdleNy: number;
    readonly bearIdleNy: number;
    readonly humanNumberOffsetPx: number;
    readonly bearNumberOffsetPx: number;
    readonly keeperSetHeadDropPx: number;
    readonly keeperSetWidthGainPx: number;
    readonly solvedHeaderContactLiftPx: number;
    readonly solvedBicycleContactLiftPx: number;
    readonly showNumberFramesHuman: readonly string[];
    readonly showNumberFramesBear: readonly string[];
    /** id: [backDot, widthScale, humanCoverage, bearCoverage] (coverage of the 2-digit rect by the decal mask). */
    readonly numberFrames: Readonly<Record<string, readonly [number, number, number, number]>>;
  };
}

function createBakeGbufMaterial(
  matId: MatIdValue,
  gradientMap: THREE.DataTexture
): THREE.MeshToonMaterial {
  const mat = new THREE.MeshToonMaterial({
    color: 0xffffff,
    gradientMap,
  });
  mat.customProgramCacheKey = () => "krillion_option_a_baker_gbuf_v1";
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uMatId = { value: matId };
    shader.fragmentShader =
      `uniform float uMatId;\n` +
      shader.fragmentShader.replace(
        "#include <dithering_fragment>",
        `
        float krRaw = clamp(reflectedLight.directDiffuse.r, 0.0, 1.0);
        float krBand = krRaw < 0.25 ? 0.0 : (krRaw < 0.75 ? 1.0 : 2.0);
        gl_FragColor = vec4(uMatId / 255.0, krBand / 255.0, clamp(gl_FragCoord.z, 0.0, 1.0), 1.0);
        `
      );
  };
  return mat;
}

interface SupersampledGbuf {
  readonly width: number;
  readonly height: number;
  /** Top-down RGBA: R=matId, G=band, B=depthByte, A=0|255 */
  readonly rgba: Uint8Array;
}

interface DownsampledIdGrid {
  readonly width: number;
  readonly height: number;
  readonly matId: Uint8Array;
  readonly band: Uint8Array;
  readonly depthM: Float32Array;
}

function downsampleGbufByMode(
  gbuf: SupersampledGbuf,
  dstW: number,
  dstH: number,
  scaleX = SS,
  scaleY = SS,
  srcCenterX?: number,
  srcAnchorY?: number,
  dstAnchorX?: number,
  dstAnchorY?: number
): DownsampledIdGrid {
  const matId = new Uint8Array(dstW * dstH);
  const band = new Uint8Array(dstW * dstH);
  const depthM = new Float32Array(dstW * dstH);

  const useAnchorMap =
    srcCenterX !== undefined &&
    srcAnchorY !== undefined &&
    dstAnchorX !== undefined &&
    dstAnchorY !== undefined;

  const counts = new Uint16Array(64); // 16 matIds * 4 bands
  const minDepth = new Float32Array(64);

  for (let dy = 0; dy < dstH; dy += 1) {
    for (let dx = 0; dx < dstW; dx += 1) {
      let sx0: number;
      let sx1: number;
      let sy0: number;
      let sy1: number;
      if (useAnchorMap) {
        sx0 = Math.floor(srcCenterX + (dx - dstAnchorX) * scaleX);
        sx1 = Math.ceil(srcCenterX + (dx + 1 - dstAnchorX) * scaleX);
        sy0 = Math.floor(srcAnchorY + (dy - dstAnchorY) * scaleY);
        sy1 = Math.ceil(srcAnchorY + (dy + 1 - dstAnchorY) * scaleY);
      } else {
        sx0 = dx * scaleX;
        sx1 = sx0 + scaleX;
        sy0 = dy * scaleY;
        sy1 = sy0 + scaleY;
      }

      counts.fill(0);
      minDepth.fill(999);
      let totalSamples = 0;
      let opaqueSamples = 0;

      for (let sy = sy0; sy < sy1; sy += 1) {
        if (sy < 0 || sy >= gbuf.height) {
          totalSamples += Math.max(0, sx1 - sx0);
          continue;
        }
        for (let sx = sx0; sx < sx1; sx += 1) {
          totalSamples += 1;
          if (sx < 0 || sx >= gbuf.width) continue;
          const idx = (sy * gbuf.width + sx) * 4;
          const a = gbuf.rgba[idx + 3] ?? 0;
          if (a < 128) continue;
          const m = gbuf.rgba[idx] ?? 0;
          if (m === 0 || m >= 16) continue;
          const b = Math.min(3, gbuf.rgba[idx + 1] ?? 0);
          const dNorm = (gbuf.rgba[idx + 2] ?? 0) / 255;
          const dMeters = ORTHO_NEAR_M + dNorm * ORTHO_DEPTH_SPAN_M;
          const key = (m << 2) | b;
          counts[key] = (counts[key] ?? 0) + 1;
          if (dMeters < minDepth[key]!) {
            minDepth[key] = dMeters;
          }
          opaqueSamples += 1;
        }
      }

      // Coverage < 50% (8/16 for 4x4) -> transparent
      if (totalSamples === 0 || opaqueSamples * 2 < totalSamples) {
        continue;
      }

      let bestKey = 0;
      let bestCount = -1;
      for (let k = 4; k < 64; k += 1) {
        const c = counts[k] ?? 0;
        if (c > bestCount) {
          bestCount = c;
          bestKey = k;
        }
      }

      const outIdx = dy * dstW + dx;
      matId[outIdx] = bestKey >> 2;
      band[outIdx] = bestKey & 3;
      depthM[outIdx] = minDepth[bestKey]!;
    }
  }

  return { width: dstW, height: dstH, matId, band, depthM };
}

function resolveIdGridToPixelBuffer(
  grid: DownsampledIdGrid,
  ramps: Readonly<Record<MatIdValue, readonly [string, string, string, string]>>
): PixelBuffer {
  const { width: w, height: h, matId, band, depthM } = grid;
  const out = new PixelBuffer(w, h);

  const rampRgbs = new Map<number, readonly { r: number; g: number; b: number }[]>();
  for (const [idStr, hexes] of Object.entries(ramps)) {
    rampRgbs.set(Number(idStr), hexes.map(hexToRgb));
  }

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = y * w + x;
      const m = matId[i]!;
      if (m === 0) continue;

      let b = band[i]!;
      const dc = depthM[i]!;

      // Inner depth line: >= 0.10m closer neighbor with different material -> own shadow band (0)
      let innerEdge = false;
      const neighbors: readonly [number, number][] = [
        [x, y - 1],
        [x, y + 1],
        [x + 1, y],
        [x - 1, y],
      ];
      for (const [nx, ny] of neighbors) {
        if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
        const ni = ny * w + nx;
        const nm = matId[ni]!;
        if (nm !== 0 && nm !== m && dc - depthM[ni]! >= 0.1) {
          innerEdge = true;
          break;
        }
      }

      if (innerEdge) {
        b = 0;
      } else if (b >= 2) {
        // Light-side rim: left or top neighbor transparent -> rim band (3)
        const leftEmpty = x === 0 || matId[y * w + (x - 1)] === 0;
        const topEmpty = y === 0 || matId[(y - 1) * w + x] === 0;
        if (leftEmpty || topEmpty) {
          b = 3;
        }
      }

      const rgbRamp = rampRgbs.get(m);
      if (!rgbRamp) {
        throw new Error(`Missing palette ramp for MAT_ID=${m}`);
      }
      const rgb = rgbRamp[Math.min(3, Math.max(0, b))]!;
      out.setRgba(x, y, rgb.r, rgb.g, rgb.b, 255);
    }
  }

  return out;
}

function uint8ArrayToBase64(bytes: Uint8Array | Uint8ClampedArray): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    const slice = bytes.subarray(i, Math.min(bytes.length, i + chunk));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

class OptionABakerSession {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly gradientMap: THREE.DataTexture;
  private readonly materials: Record<MatIdValue, THREE.MeshToonMaterial>;
  private readonly humanRig: CharacterRigInstance;
  private readonly bearRig: CharacterRigInstance;
  private readonly keeperRig: CharacterRigInstance;
  private readonly orthoCam: THREE.OrthographicCamera;
  /** Colours of the striker sheets; a mascot session swaps the skin and head colours. */
  private readonly ramps: typeof PALETTE_RAMPS;
  private readonly paletteHexes: ReadonlySet<string>;
  private readonly mascot: AttachedMascotHead | null;

  /** With a mascot head only the human row of each striker sheet is baked; the bear row stays empty. */
  constructor(private readonly head: MascotHead | null = null) {
    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    });
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.setPixelRatio(1);
    this.renderer.setClearColor(0x000000, 0);

    this.scene = new THREE.Scene();
    // Exact lab directional light: normalize(-0.62, 0.74, -0.26), intensity PI, zero ambient!
    const dirLight = new THREE.DirectionalLight(0xffffff, Math.PI);
    const lightDir = new THREE.Vector3(-0.62, 0.74, -0.26).normalize();
    dirLight.position.copy(lightDir).multiplyScalar(30);
    this.scene.add(dirLight);

    this.gradientMap = buildGradientMap();
    const materials = {} as Record<MatIdValue, THREE.MeshToonMaterial>;
    for (const id of Object.values(MAT_ID)) {
      materials[id] = createBakeGbufMaterial(id, this.gradientMap);
    }
    this.materials = materials;

    this.humanRig = buildCharacterRig("human_10", this.materials, {
      useSockCoralMat: true,
      includeBackNumberDecal: false,
    });
    this.bearRig = buildCharacterRig("bear_9", this.materials, {
      useSockCoralMat: true,
      includeBackNumberDecal: false,
      cleanBearSilhouette: true,
    });
    this.keeperRig = buildCharacterRig("human_10", this.materials, {
      useSockCoralMat: true,
      includeBackNumberDecal: false,
      isKeeper: true,
    });

    this.mascot = head ? attachMascotHead(this.humanRig, head, this.materials) : null;
    this.ramps = head ? mascotRamps(head) : PALETTE_RAMPS;
    this.paletteHexes = head
      ? new Set([...OPTION_A_STRIKER_PALETTE_HEXES, ...Object.values(this.ramps).flat()])
      : OPTION_A_STRIKER_PALETTE_HEXES;

    this.humanRig.root.visible = false;
    this.bearRig.root.visible = false;
    this.keeperRig.root.visible = false;
    this.scene.add(this.humanRig.root, this.bearRig.root, this.keeperRig.root);

    this.orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, ORTHO_NEAR_M, ORTHO_FAR_M);
    this.orthoCam.position.set(
      0,
      Math.sin(PITCH_RAD) * ORTHO_CAM_DIST_M,
      Math.cos(PITCH_RAD) * ORTHO_CAM_DIST_M
    );
    this.orthoCam.lookAt(0, 0, 0);
    this.orthoCam.updateMatrixWorld(true);
  }

  /** Runs a measurement with the ordinary human head, so horns and ears never move or resize a frame. */
  private plainHead<T>(fn: () => T): T {
    return this.mascot ? this.mascot.withPlainHead(fn) : fn();
  }

  /** Opaque bounds a pose has with the ordinary head (before outline and squash). */
  private plainBounds(rig: CharacterRigInstance, cell: number, outlined = false) {
    return this.plainHead(() => {
      const buf = resolveIdGridToPixelBuffer(
        downsampleGbufByMode(this.renderRigToSupersampledGbuf(rig, cell, cell), cell, cell),
        this.ramps
      );
      if (outlined) cleanAndReapplyOutline(buf);
      return measureOpaqueBounds(buf);
    });
  }

  /** `applyPixelSquashAnchored` whose stretch is measured on the ordinary head (same result without a mascot). */
  private squash(rig: CharacterRigInstance, src: PixelBuffer, deltaW: number, deltaH: number): PixelBuffer {
    if (!this.mascot || (deltaW === 0 && deltaH === 0)) return applyPixelSquashAnchored(src, deltaW, deltaH);
    const b = this.plainBounds(rig, src.width);
    const srcW = b.maxX - b.minX + 1;
    const srcH = b.maxY - b.minY + 1;
    const dstW = Math.max(8, srcW + deltaW);
    const dstH = Math.max(8, srcH + deltaH);
    const dstMinX = Math.round((b.minX + b.maxX) * 0.5 - dstW * 0.5);
    const dstMinY = b.maxY - dstH + 1;
    const out = new PixelBuffer(src.width, src.height);
    for (let y = 0; y < out.height; y += 1) {
      const sy = b.minY + Math.floor(((y - dstMinY) * srcH) / dstH);
      for (let x = 0; x < out.width; x += 1) {
        const sx = b.minX + Math.floor(((x - dstMinX) * srcW) / dstW);
        if (sx < 0 || sy < 0 || sx >= src.width || sy >= src.height) continue;
        const [r, g, bl, a] = src.getRgba(sx, sy);
        if (a >= 128) out.setRgba(x, y, r, g, bl, 255);
      }
    }
    return out;
  }

  private get strikerBodies(): readonly CharacterRigInstance[] {
    return this.head ? [this.humanRig] : [this.humanRig, this.bearRig];
  }

  private configureOrthoCamera(
    cellW: number,
    cellH: number,
    ax: number,
    ay: number,
    pxPerM: number
  ): void {
    this.orthoCam.left = -ax / pxPerM;
    this.orthoCam.right = (cellW - ax) / pxPerM;
    this.orthoCam.top = ay / pxPerM;
    this.orthoCam.bottom = -(cellH - ay) / pxPerM;
    this.orthoCam.near = ORTHO_NEAR_M;
    this.orthoCam.far = ORTHO_FAR_M;
    this.orthoCam.updateProjectionMatrix();
    this.orthoCam.updateMatrixWorld(true);
  }

  private projectObjectToCell(
    obj: THREE.Object3D,
    cellW: number,
    cellH: number
  ): { readonly x: number; readonly y: number } {
    const v = new THREE.Vector3();
    obj.getWorldPosition(v);
    v.project(this.orthoCam);
    return {
      x: (v.x + 1) * 0.5 * cellW,
      y: (1 - v.y) * 0.5 * cellH,
    };
  }

  private applyPoseClampedToGround(
    rig: CharacterRigInstance,
    pose: LabRigPose,
    labContext?: { readonly action: "curler" | "bicycle"; readonly tMs: number }
  ): void {
    if (labContext && pose.ikWeight > 0.001 && pose.ikTarget) {
      const ground = evaluateGroundPosAtTime(labContext.action, labContext.tMs);
      applyRigPoseWithIk(rig, pose, ground.xM, ground.zM, labContext.action);
      // Preserve IK-solved thighR/shinR local quaternions, recenter root at (0,0,0),
      // and clamp pelvisDy <= 0 (positive lift is NEVER baked per §1.1 step 1).
      rig.root.position.set(0, 0, 0);
      rig.bones.pelvis.position.set(0, rig.pelvisRestY + Math.min(pose.pelvisDy, 0), 0);
      rig.root.updateMatrixWorld(true);
      return;
    }

    rig.root.position.set(0, 0, 0);
    rig.bones.pelvis.position.set(0, rig.pelvisRestY + Math.min(pose.pelvisDy, 0), 0);
    for (const name of LAB_BONE_NAMES) {
      const q = pose.rotations[name];
      rig.bones[name].quaternion.set(q[0], q[1], q[2], q[3]);
    }
    rig.root.updateMatrixWorld(true);
  }

  private renderRigToSupersampledGbuf(
    rig: CharacterRigInstance,
    cellW: number,
    cellH: number
  ): SupersampledGbuf {
    this.humanRig.root.visible = rig === this.humanRig;
    this.bearRig.root.visible = rig === this.bearRig;
    this.keeperRig.root.visible = rig === this.keeperRig;

    const ssW = cellW * SS;
    const ssH = cellH * SS;
    const target = new THREE.WebGLRenderTarget(ssW, ssH, {
      samples: 0,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      generateMipmaps: false,
      depthBuffer: true,
      stencilBuffer: false,
    });

    this.renderer.setSize(ssW, ssH, false);
    this.renderer.setRenderTarget(target);
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.clear(true, true, false);
    this.renderer.render(this.scene, this.orthoCam);

    const raw = new Uint8Array(ssW * ssH * 4);
    this.renderer.readRenderTargetPixels(target, 0, 0, ssW, ssH, raw);
    target.dispose();

    // Flip bottom-up WebGL readback to top-down pixel coordinates
    const rgba = new Uint8Array(ssW * ssH * 4);
    const rowBytes = ssW * 4;
    for (let y = 0; y < ssH; y += 1) {
      rgba.set(raw.subarray((ssH - 1 - y) * rowBytes, (ssH - y) * rowBytes), y * rowBytes);
    }

    return { width: ssW, height: ssH, rgba };
  }

  private measureLabStrikerPixelHeight(): number {
    const labCam = createSyncedLabThreeCamera();
    const idlePose = resolveStrikerFramePose("idle_0", "human_10").pose;
    const groundZ = 21.2;
    labCam.position.set(0, CAMERA_HEIGHT_M, groundZ + STRIKER_CAM_GAP_M);
    labCam.lookAt(0, CAMERA_HEIGHT_M, groundZ + STRIKER_CAM_GAP_M - 1);
    labCam.updateMatrixWorld(true);

    this.humanRig.root.position.set(0, 0, groundZ);
    this.humanRig.bones.pelvis.position.set(
      0,
      this.humanRig.pelvisRestY + Math.min(idlePose.pelvisDy, 0),
      0
    );
    for (const name of LAB_BONE_NAMES) {
      const q = idlePose.rotations[name];
      this.humanRig.bones[name].quaternion.set(q[0], q[1], q[2], q[3]);
    }
    this.humanRig.root.updateMatrixWorld(true);

    const crownW = new THREE.Vector3();
    const soleW = new THREE.Vector3();
    this.humanRig.crownProbe.getWorldPosition(crownW);
    this.humanRig.leftSoleProbe.getWorldPosition(soleW);

    const crownP = projectPointWithThreeCamera({ xM: crownW.x, yM: crownW.y, zM: crownW.z }, labCam);
    const soleP = projectPointWithThreeCamera({ xM: soleW.x, yM: soleW.y, zM: soleW.z }, labCam);
    return Math.max(1, soleP.screenY - crownP.screenY);
  }

  private calibrateBakePxPerM(cell: number, ax: number, ay: number): number {
    const idlePose = resolveStrikerFramePose("idle_0", "human_10").pose;
    let lo = 50;
    let hi = 90;
    let bestPxPerM = 66;
    let bestErr = Infinity;

    for (let iter = 0; iter < 18; iter += 1) {
      const mid = (lo + hi) * 0.5;
      this.configureOrthoCamera(cell, cell, ax, ay, mid);
      this.applyPoseClampedToGround(this.humanRig, idlePose);
      const gbuf = this.renderRigToSupersampledGbuf(this.humanRig, cell, cell);
      const grid = downsampleGbufByMode(gbuf, cell, cell);
      const buf = resolveIdGridToPixelBuffer(grid, this.ramps);
      cleanAndReapplyOutline(buf);
      const bounds = measureOpaqueBounds(buf);
      const h = bounds.hasPixels ? bounds.maxY - bounds.minY + 1 : 0;
      const err = Math.abs(h - 116);
      if (err < bestErr) {
        bestErr = err;
        bestPxPerM = mid;
      }
      if (h === 116) {
        return Number(mid.toFixed(4));
      }
      if (h < 116) lo = mid;
      else hi = mid;
    }
    return Number(bestPxPerM.toFixed(4));
  }

  private calibrateKeeperMasterPxPerM(cellW: number, cellH: number, ax: number, ay: number): number {
    // Target keeper ready_0 opaque height = 84 px (matching public/art/sprites/keeper-frontview.png figH=84 inside 96px!)
    const readySpec = KEEPER_BAKE_SPECS.find((s) => s.id === "ready_0")!;
    if (readySpec.source.kind !== "authored") {
      throw new Error("Expected ready_0 to be authored");
    }
    const readyPose = authoredToRigPose(readySpec.source.pose);
    let lo = 36;
    let hi = 70;
    let bestPxPerM = 48;
    let bestErr = Infinity;

    for (let iter = 0; iter < 18; iter += 1) {
      const mid = (lo + hi) * 0.5;
      this.configureOrthoCamera(cellW, cellH, ax, ay, mid);
      this.applyPoseClampedToGround(this.keeperRig, readyPose);
      const gbuf = this.renderRigToSupersampledGbuf(this.keeperRig, cellW, cellH);
      const grid = downsampleGbufByMode(gbuf, cellW, cellH);
      const buf = resolveIdGridToPixelBuffer(grid, KEEPER_PALETTE_RAMPS);
      cleanAndReapplyOutline(buf);
      const bounds = measureOpaqueBounds(buf);
      const h = bounds.hasPixels ? bounds.maxY - bounds.minY + 1 : 0;
      const err = Math.abs(h - 84);
      if (err < bestErr) {
        bestErr = err;
        bestPxPerM = mid;
      }
      if (h === 84) {
        return Number(mid.toFixed(4));
      }
      if (h < 84) lo = mid;
      else hi = mid;
    }
    return Number(bestPxPerM.toFixed(4));
  }

  private checkJerseyRect(
    buf: PixelBuffer,
    nx: number,
    ny: number,
    jerseyPacked: ReadonlySet<number>
  ): { readonly jerseyCount: number; readonly total: number; readonly panelWidth: number } {
    const x0 = Math.round(nx - 15 / 2) - 1; // 17px wide (15 + 1px outline each side)
    const y0 = Math.round(ny) - 1; // 11px tall (9 + 1px outline each side)
    let jerseyCount = 0;
    const total = 17 * 11;
    for (let dy = 0; dy < 11; dy += 1) {
      const py = y0 + dy;
      for (let dx = 0; dx < 17; dx += 1) {
        const px = x0 + dx;
        if (px < 0 || px >= buf.width || py < 0 || py >= buf.height) continue;
        const [r, g, b, a] = buf.getRgba(px, py);
        if (a >= 128 && jerseyPacked.has(packRgbKey(r, g, b))) {
          jerseyCount += 1;
        }
      }
    }

    // Measure contiguous jersey width across mid-chest row
    const midY = Math.max(0, Math.min(buf.height - 1, Math.round(ny + 4)));
    let panelWidth = 0;
    const startX = Math.max(0, Math.min(buf.width - 1, Math.round(nx)));
    const [sr, sg, sb, sa] = buf.getRgba(startX, midY);
    if (sa >= 128 && jerseyPacked.has(packRgbKey(sr, sg, sb))) {
      panelWidth = 1;
      for (let lx = startX - 1; lx >= 0; lx -= 1) {
        const [r, g, b, a] = buf.getRgba(lx, midY);
        if (a >= 128 && jerseyPacked.has(packRgbKey(r, g, b))) panelWidth += 1;
        else break;
      }
      for (let rx = startX + 1; rx < buf.width; rx += 1) {
        const [r, g, b, a] = buf.getRgba(rx, midY);
        if (a >= 128 && jerseyPacked.has(packRgbKey(r, g, b))) panelWidth += 1;
        else break;
      }
    }

    return { jerseyCount, total, panelWidth };
  }

  private clipViolations: string[] = [];

  private assertClipGuard(
    buf: PixelBuffer,
    label: string,
    margin = 2
  ): readonly [number, number, number, number] {
    const b = measureOpaqueBounds(buf);
    if (!b.hasPixels) {
      throw new Error(`Blank frame detected: ${label}`);
    }
    if (
      b.minX < margin ||
      b.minY < margin ||
      b.maxX > buf.width - 1 - margin ||
      b.maxY > buf.height - 1 - margin
    ) {
      this.clipViolations.push(
        `${label}: bbox=[${b.minX},${b.minY},${b.maxX},${b.maxY}] in ${buf.width}x${buf.height}`
      );
    }
    return [b.minX, b.minY, b.maxX, b.maxY];
  }

  private assertStrictPalette(
    buf: PixelBuffer,
    allowedHexes: ReadonlySet<string>,
    label: string
  ): void {
    const allowedPacked = new Set([...allowedHexes].map((h) => {
      const rgb = hexToRgb(h);
      return packRgbKey(rgb.r, rgb.g, rgb.b);
    }));
    const data = buf.data;
    for (let y = 0; y < buf.height; y += 1) {
      for (let x = 0; x < buf.width; x += 1) {
        const idx = (y * buf.width + x) * 4;
        const a = data[idx + 3] ?? 0;
        if (a !== 0 && a !== 255) {
          throw new Error(`Non-binary alpha ${a} at (${x},${y}) in ${label}`);
        }
        if (a === 255) {
          const packed = packRgbKey(data[idx]!, data[idx + 1]!, data[idx + 2]!);
          if (!allowedPacked.has(packed)) {
            throw new Error(
              `Off-palette pixel ${packedRgbToHex(packed)} at (${x},${y}) in ${label}`
            );
          }
        }
      }
    }
  }

  /**
   * Topmost jersey row at column `cx` (first row starting 3 consecutive jersey pixels), taken
   * as the median over columns cx-1..cx+1. This landmark is rigid with the torso, so the back
   * number rides it with one constant per-body offset (Task 2).
   */
  private measureJerseyTop(
    buf: PixelBuffer,
    cx: number,
    jerseyPacked: ReadonlySet<number>
  ): number | null {
    const isJersey = (x: number, y: number): boolean => {
      if (x < 0 || x >= buf.width || y < 0 || y >= buf.height) return false;
      const [r, g, b, a] = buf.getRgba(x, y);
      return a >= 128 && jerseyPacked.has(packRgbKey(r, g, b));
    };
    const tops: number[] = [];
    for (let x = cx - 1; x <= cx + 1; x += 1) {
      for (let y = 0; y < buf.height - 2; y += 1) {
        if (isJersey(x, y) && isJersey(x, y + 1) && isJersey(x, y + 2)) {
          tops.push(y);
          break;
        }
      }
    }
    if (tops.length === 0) return null;
    tops.sort((a, b) => a - b);
    return tops[Math.floor(tops.length / 2)]!;
  }

  /** Same landmark as `measureJerseyTop`, read from the jersey-back decal mask. */
  private measureMaskTop(mask: Uint8Array, cell: number, cx: number): number | null {
    const on = (x: number, y: number): boolean =>
      x >= 0 && x < cell && y >= 0 && y < cell && mask[y * cell + x] === 1;
    const tops: number[] = [];
    for (let x = cx - 1; x <= cx + 1; x += 1) {
      for (let y = 0; y < cell - 2; y += 1) {
        if (on(x, y) && on(x, y + 1) && on(x, y + 2)) {
          tops.push(y);
          break;
        }
      }
    }
    if (tops.length === 0) return null;
    tops.sort((a, b) => a - b);
    return tops[Math.floor(tops.length / 2)]!;
  }

  private minSoleWorldY(rig: CharacterRigInstance): number {
    const v = new THREE.Vector3();
    let minY = Infinity;
    for (const probe of [rig.leftSoleProbe, rig.rightSoleProbe]) {
      probe.getWorldPosition(v);
      if (v.y < minY) minY = v.y;
    }
    return minY;
  }

  /**
   * Torso ID pass: re-renders the posed rig with only the spine/chest jersey meshes swapped to a
   * spare material ID (NUMBER_INK, unused in the bake). Every other mesh still renders, so arms,
   * sleeves, head and legs keep occluding the shirt back. Returns a cell-sized 0/1 mask after the
   * same pixel squash as the body pass (the opaque footprint is identical, so the squash maps match).
   */
  private renderTorsoMask(
    rig: CharacterRigInstance,
    cell: number,
    dW: number,
    dH: number
  ): Uint8Array {
    const torsoMat = this.materials[MAT_ID.NUMBER_INK];
    const saved = rig.torsoJerseyMeshes.map((m) => m.material);
    for (const m of rig.torsoJerseyMeshes) m.material = torsoMat;
    let grid: DownsampledIdGrid;
    try {
      grid = downsampleGbufByMode(this.renderRigToSupersampledGbuf(rig, cell, cell), cell, cell);
    } finally {
      rig.torsoJerseyMeshes.forEach((m, k) => {
        m.material = saved[k]!;
      });
    }
    let buf = new PixelBuffer(cell, cell);
    for (let i = 0; i < cell * cell; i += 1) {
      const m = grid.matId[i]!;
      if (m === 0) continue;
      const torso = m === MAT_ID.NUMBER_INK;
      buf.setRgba(i % cell, Math.floor(i / cell), torso ? 255 : 1, 0, torso ? 255 : 1, 255);
    }
    if (dW !== 0 || dH !== 0) buf = this.squash(rig, buf, dW, dH);
    const mask = new Uint8Array(cell * cell);
    for (let i = 0; i < cell * cell; i += 1) {
      mask[i] = buf.data[i * 4] === 255 && buf.data[i * 4 + 3] === 255 ? 1 : 0;
    }
    return mask;
  }

  private applyStrikerPose(
    rig: CharacterRigInstance,
    pose: LabRigPose,
    labCtx: { readonly action: "curler" | "bicycle"; readonly tMs: number } | undefined,
    groundShiftM: number
  ): void {
    this.applyPoseClampedToGround(rig, pose, labCtx);
    if (groundShiftM !== 0) {
      rig.root.position.y += groundShiftM;
      rig.root.updateMatrixWorld(true);
    }
  }

  /** A side view makes the backward turn and the knee tuck legible at native size.
   * Rotate the entire articulated rig around the pelvis, then register the flight
   * cells to a common visual centre. The runtime supplies the ballistic lift.
   */
  private bakeBackflip(cell: number, ax: number, ay: number, pxPerM: number): PixelBuffer {
    const sheet = new PixelBuffer(BACKFLIP_COLS * cell, 2 * BACKFLIP_ROWS * cell);
    this.configureOrthoCamera(cell, cell, ax, ay, pxPerM);
    for (const [body, rig] of this.strikerBodies.entries()) {
      BACKFLIP_POSES.forEach(([ms, angle], index) => {
        const planted = ms < 117 || ms >= 450;
        const tuck = Math.max(0, Math.min(1, (angle - 10) / 90, (350 - angle) / 92));
        const load = ms === 0 || ms === 450;
        const thigh = load ? 55 : 4 + tuck * 108;
        const knee = load ? -95 : -8 - tuck * 121;
        const arm = ms === 0 ? -62 : ms >= 433 ? 58 : 155 - tuck * 117;
        const elbow = 10 + tuck * 52;
        const spine = load ? -25 : -12 * tuck;
        const pose = parsePoseRow(
          `0 | ${angle},-78,0 ${spine} ${spine / 2} ${load ? 16 : -18 * tuck} |` +
          ` ${arm},0,-14 ${elbow} ${arm - 8},0,14 ${elbow} |` +
          ` ${thigh},0,-6 ${knee} ${load ? 40 : 0} | ${thigh - 6},0,6 ${knee} ${load ? 46 : 0}`
        );
        this.applyPoseClampedToGround(rig, authoredToRigPose(pose));
        const grid = downsampleGbufByMode(this.renderRigToSupersampledGbuf(rig, cell, cell), cell, cell);
        const pixels = resolveIdGridToPixelBuffer(grid, this.ramps);
        cleanAndReapplyOutline(pixels);
        const bounds = measureOpaqueBounds(pixels);
        if (!bounds.hasPixels || bounds.minY < 2 || bounds.maxY >= cell - 2 ||
            bounds.minX < 2 || bounds.maxX >= cell - 2) throw new Error(`Clipped backflip ${body}/${index}`);
        const centre = this.mascot ? this.plainBounds(rig, cell, true) : bounds;
        const dx = ax - Math.round((centre.minX + centre.maxX) / 2);
        const dy = planted || ms === 117 || ms === 433
          ? ay + 5 - centre.maxY
          : ay - 52 - Math.round((centre.minY + centre.maxY) / 2);
        const x = (index % BACKFLIP_COLS) * cell;
        const y = (body * BACKFLIP_ROWS + Math.floor(index / BACKFLIP_COLS)) * cell;
        sheet.blitFrom(pixels, -dx, -dy, cell, cell, x, y);
      });
    }
    return sheet;
  }

  private bakeKneeSlide(cell: number, ax: number, ay: number, pxPerM: number) {
    // Rightward three-quarter rear view. On contact the thighs come forward,
    // shins fold behind and boots clear the grass. Keep both knees fixed through
    // the lean and recovery, then bring one boot under the hip before standing.
    const kneel = "24,0,-10 -135,-10,0 -70 | 24,0,10 -135,10,0 -70";
    const stand = "4,0,-9 -8 4 | 4,0,9 -8 4";
    const rows: Record<KneeSlideFrame, string> = {
      load: "0 | 0,-24,0 -12 -6 12 | -30,0,-38 38 -30,0,38 38 | 52,0,-9 -109 -23 | 46,0,9 -108 -20",
      drop: "0 | 0,-32,0 -4 -2 8 | -22,0,-47 24 -22,0,47 24 | 37,0,-10 -124 -48 | 37,0,10 -124 -48",
      touch: `0 | 0,-38,0 3 4 2 | -14,0,-56 15 -14,0,56 15 | ${kneel}`,
      lean_a: `0 | 0,-38,0 20 12 -8 | -9,0,-87 12 -8,0,99 12 | ${kneel}`,
      lean_b: `0 | 0,-38,0 21 13 -8 | -9,0,-91 14 -8,0,103 14 | ${kneel}`,
      stop: `0 | 0,-38,0 9 6 -6 | 0,0,-70 25 0,0,70 25 | ${kneel}`,
      plant: "0 | 0,-26,0 -9 -5 12 | 8,0,-56 65 8,0,56 65 | 14,0,-9 -123 -69 | 80,0,12 -95 15",
      rise: "0 | 0,-14,0 -4 0 6 | 4,0,-88 0,0,-54 4,0,88 0,0,54 | 10,0,-9 -66 48 | 58,0,10 -87 29",
      arms_up: `0 | 0,-6,0 4 4 -3 | 0,0,-128 0,0,-38 0,0,128 0,0,38 | ${stand}`,
      breath: `0 | 0,-6,0 5 5 -4 | 0,0,-126 0,0,-38 0,0,126 0,0,38 | ${stand}`,
    };
    this.configureOrthoCamera(cell, cell, ax, ay, pxPerM);
    const sheet = new PixelBuffer(KNEE_SLIDE_FRAMES.length * cell, 2 * cell);
    const layout = { striker: {}, bear: {} } as KneeSlideLayout;
    for (const [body, rig] of this.strikerBodies.entries()) {
      KNEE_SLIDE_FRAMES.forEach((id, index) => {
        this.applyPoseClampedToGround(rig, authoredToRigPose(parsePoseRow(rows[id])));
        const grid = downsampleGbufByMode(this.renderRigToSupersampledGbuf(rig, cell, cell), cell, cell);
        const pixels = resolveIdGridToPixelBuffer(grid, this.ramps);
        cleanAndReapplyOutline(pixels);
        const label = `knee slide ${body}/${id}`;
        const bounds = this.assertClipGuard(pixels, label, 2);
        const left = this.projectObjectToCell(rig.bones.shinL, cell, cell);
        const right = this.projectObjectToCell(rig.bones.shinR, cell, cell);
        const onKnees = id === "touch" || id === "lean_a" || id === "lean_b" || id === "stop";
        const dx = onKnees ? ax - Math.round((left.x + right.x) / 2) : 0;
        const dy = ay + 5 - bounds[3];
        if (bounds[0] + dx < 2 || bounds[2] + dx >= cell - 2 || bounds[1] + dy < 2) {
          throw new Error(`Clipped ${label}`);
        }
        sheet.blitFrom(pixels, -dx, -dy, cell, cell, index * cell, body * cell);

        // Centre the decal on the visible back panel, clear of the head and sleeves.
        const mask = this.renderTorsoMask(rig, cell, 0, 0);
        const chest = this.projectObjectToCell(rig.chestBackProbe, cell, cell);
        const cx = Math.round(chest.x);
        const top = this.measureMaskTop(mask, cell, cx);
        if (top === null) throw new Error(`No jersey on ${label}`);
        const halfWidth = onKnees ? 7 : 8;
        let best = -Infinity, nx = cx, ny = top;
        for (let y = top + 1; y <= top + 6; y++) for (let x = cx - 6; x <= cx + 6; x++) {
          let score = -Math.abs(x - cx) - Math.abs(y - top - 3);
          for (let j = y - 1; j <= y + 9; j++) for (let i = x - halfWidth; i <= x + halfWidth; i++) {
            if (!mask[j * cell + i]) score -= 10;
          }
          if (score > best) { best = score; nx = x; ny = y; }
        }
        const maskRows: string[] = [];
        for (let y = ny - 1; y <= ny + 9; y++) {
          let bits = 0;
          for (let x = nx - halfWidth; x <= nx + halfWidth; x++) {
            bits = (bits << 1) | mask[y * cell + x]!;
          }
          maskRows.push(bits.toString(16));
        }
        layout[body === 0 ? "striker" : "bear"][id] = {
          nx: nx + dx, ny: ny + dy, numberNarrow: onKnees,
          numberMask: { x: nx + dx - halfWidth, y: ny + dy - 1, w: 2 * halfWidth + 1, h: 11, rows: maskRows },
          knees: [Math.round(left.x) + dx - ax, Math.round(right.x) + dx - ax],
        };
      });
    }
    return { sheet, layout };
  }

  private bakeStrikerBody(
    skin: LabSkinId,
    cell: number,
    ax: number,
    ay: number,
    bakePxPerM: number,
    labScale: number
  ): {
    readonly sheet: PixelBuffer;
    readonly frames: Record<OptionAStrikerFrameId, BakedFrameMeta>;
    readonly idleHeightPx: number;
    readonly idleNy: number;
    readonly numberOffsetPx: number;
    readonly coverageById: ReadonlyMap<OptionAStrikerFrameId, number>;
  } {
    const rig = skin === "bear_9" ? this.bearRig : this.humanRig;
    const bodyLabel = skin === "bear_9" ? "bear" : "striker";
    const rows = Math.ceil(OPTION_A_STRIKER_FRAME_IDS.length / STRIKER_COLS);
    const sheet = new PixelBuffer(STRIKER_COLS * cell, rows * cell);
    const frames = {} as Record<OptionAStrikerFrameId, BakedFrameMeta>;

    const jerseyPacked = new Set(
      this.ramps[MAT_ID.KIT_CORAL].map((h) => {
        const c = hexToRgb(h);
        return packRgbKey(c.r, c.g, c.b);
      })
    );
    const smearPacked = new Set(
      OPTION_A_SMEAR_RAMPS.map((h) => {
        const c = hexToRgb(h);
        return packRgbKey(c.r, c.g, c.b);
      })
    );
    const toCamDir = this.orthoCam.position.clone().normalize();
    const chestBackNormalLocal = new THREE.Vector3(0, 0, 1);
    const camRight = new THREE.Vector3().setFromMatrixColumn(this.orthoCam.matrixWorld, 0).normalize();
    const camUp = new THREE.Vector3().setFromMatrixColumn(this.orthoCam.matrixWorld, 1).normalize();

    this.configureOrthoCamera(cell, cell, ax, ay, bakePxPerM);

    // Sole reference for grounded revision frames: idle_0's lowest sole height.
    this.applyPoseClampedToGround(rig, resolveStrikerFramePose("idle_0", skin).pose);
    const idleSoleY = this.minSoleWorldY(rig);

    interface BodyPass {
      readonly spec: StrikerFrameBakeSpec;
      readonly index: number;
      readonly resolved: ReturnType<typeof resolveStrikerFramePose>;
      readonly labCtx?: { readonly action: "curler" | "bicycle"; readonly tMs: number };
      readonly groundShiftM: number;
      readonly bodyBuf: PixelBuffer;
      readonly probeNx: number;
      readonly backFacing: boolean;
      readonly mappedContact: { x: number; y: number } | null;
      readonly mappedForehead: { x: number; y: number };
      readonly jerseyTop: number | null;
      readonly backDot: number;
      readonly widthScale: number;
      readonly rollDeg: number;
      readonly torsoMask: Uint8Array;
    }

    // ---- Pass A: pose, ground, render, squash, landmarks -------------------------------------
    const passes: BodyPass[] = [];
    OPTION_A_STRIKER_FRAME_IDS.forEach((id, index) => {
      const spec = STRIKER_SPEC_LOOKUP.get(id);
      if (!spec) throw new Error(`Missing striker bake spec for ${id}`);
      const resolved = resolveStrikerFramePose(spec.id, skin);
      const labCtx =
        resolved.labAction !== undefined && resolved.labTMs !== undefined
          ? { action: resolved.labAction, tMs: resolved.labTMs }
          : undefined;

      let groundShiftM = 0;
      if (spec.ground) {
        this.applyPoseClampedToGround(rig, resolved.pose, labCtx);
        groundShiftM = idleSoleY - this.minSoleWorldY(rig);
      }
      this.applyStrikerPose(rig, resolved.pose, labCtx, groundShiftM);

      const chestCenterPt = this.projectObjectToCell(rig.chestBackProbe, cell, cell);
      let contactPt: { x: number; y: number } | null = null;
      if (spec.contactProbe === "boot_r") {
        contactPt = this.projectObjectToCell(rig.bootStrikeProbe, cell, cell);
      } else if (spec.contactProbe === "boot_l") {
        contactPt = this.projectObjectToCell(rig.leftBootStrikeProbe, cell, cell);
      } else if (spec.contactProbe === "forehead") {
        contactPt = this.projectObjectToCell(rig.foreheadProbe, cell, cell);
      }
      const foreheadPt = this.projectObjectToCell(rig.foreheadProbe, cell, cell);

      const chestWorldNormal = chestBackNormalLocal
        .clone()
        .transformDirection(rig.bones.chest.matrixWorld)
        .normalize();
      const backDot = chestWorldNormal.dot(toCamDir);
      const backFacing = backDot >= 0.6;
      // Foreshortening of the shirt back: projected length of the chest's left-right axis on the
      // camera image plane (roll only rotates it, yaw and side-bend shorten it).
      const chestXWorld = new THREE.Vector3(1, 0, 0)
        .transformDirection(rig.bones.chest.matrixWorld)
        .normalize();
      const widthScale = Math.hypot(chestXWorld.dot(camRight), chestXWorld.dot(camUp));
      // Screen-space roll of the torso's up axis (0 = upright, ±180 = inverted). Upright pixel
      // digits cannot follow a rolled shirt, so strongly rolled frames hide the number.
      const chestYWorld = new THREE.Vector3(0, 1, 0)
        .transformDirection(rig.bones.chest.matrixWorld)
        .normalize();
      const rollDeg =
        (Math.atan2(chestYWorld.dot(camRight), chestYWorld.dot(camUp)) * 180) / Math.PI;

      const gbuf = this.renderRigToSupersampledGbuf(rig, cell, cell);
      const grid = downsampleGbufByMode(gbuf, cell, cell);
      let bodyBuf = resolveIdGridToPixelBuffer(grid, this.ramps);

      for (let py = 0; py < cell; py += 1) {
        for (let px = 0; px < cell; px += 1) {
          const [r, g, b, a] = bodyBuf.getRgba(px, py);
          if (a >= 128 && smearPacked.has(packRgbKey(r, g, b))) {
            throw new Error(`Smear hex leaked inside body of ${bodyLabel}:${spec.id}`);
          }
        }
      }

      const preSquashBounds = this.mascot ? this.plainBounds(rig, cell) : measureOpaqueBounds(bodyBuf);
      const [dW, dH] = spec.squash;
      const mapPointThroughSquash = (pt: { x: number; y: number }): { x: number; y: number } => {
        if ((dW === 0 && dH === 0) || !preSquashBounds.hasPixels) return pt;
        const srcW = preSquashBounds.maxX - preSquashBounds.minX + 1;
        const srcH = preSquashBounds.maxY - preSquashBounds.minY + 1;
        const dstW = Math.max(8, srcW + dW);
        const dstH = Math.max(8, srcH + dH);
        const cx = (preSquashBounds.minX + preSquashBounds.maxX) * 0.5;
        const dstMinX = Math.round(cx - dstW * 0.5);
        const dstMinY = preSquashBounds.maxY - dstH + 1;
        return {
          x: dstMinX + ((pt.x - preSquashBounds.minX) * dstW) / srcW,
          y: dstMinY + ((pt.y - preSquashBounds.minY) * dstH) / srcH,
        };
      };
      if (dW !== 0 || dH !== 0) {
        bodyBuf = this.squash(rig, bodyBuf, dW, dH);
      }

      const probeNx = Math.round(mapPointThroughSquash(chestCenterPt).x);
      const torsoMask = this.renderTorsoMask(rig, cell, dW, dH);
      passes.push({
        spec,
        index,
        resolved,
        labCtx,
        groundShiftM,
        bodyBuf,
        probeNx,
        backFacing,
        mappedContact: contactPt ? mapPointThroughSquash(contactPt) : null,
        mappedForehead: mapPointThroughSquash(foreheadPt),
        jerseyTop: backFacing ? this.measureJerseyTop(bodyBuf, probeNx, jerseyPacked) : null,
        backDot,
        widthScale,
        rollDeg,
        torsoMask,
      });
    });

    // ---- Number offset: one constant per body, chosen so every upright idle / run / sprint /
    // walk / chop frame gets a fully covered 17x11 panel with the number riding the jersey top.
    const targetIdleNy = skin === "bear_9" ? ay - 83 : ay - 82;
    const passById = new Map(passes.map((p) => [p.spec.id, p]));
    const idlePass = passById.get("idle_0")!;
    if (idlePass.jerseyTop === null) {
      throw new Error(`${bodyLabel}: idle_0 has no measurable jersey top`);
    }
    const baseOffset = targetIdleNy - idlePass.jerseyTop;
    const uprightPasses = OPTION_A_UPRIGHT_NUMBER_FRAMES.map((id) => passById.get(id)!);
    const fitsAt = (p: BodyPass, nx: number, ny: number): boolean => {
      const check = this.checkJerseyRect(p.bodyBuf, nx, ny, jerseyPacked);
      return check.jerseyCount === check.total;
    };
    /** Upright frames may slide the panel horizontally (never vertically) to stay on the jersey. */
    const uprightNx = (p: BodyPass, ny: number): number | null => {
      for (const dx of [0, -1, 1, -2, 2]) {
        if (fitsAt(p, p.probeNx + dx, ny)) return p.probeNx + dx;
      }
      return null;
    };
    let numberOffsetPx: number | null = null;
    let bestFailures: string[] = [];
    for (const d of [0, 1, -1, 2, -2]) {
      const off = baseOffset + d;
      const failures = uprightPasses
        .filter((p) => p.jerseyTop === null || uprightNx(p, p.jerseyTop + off) === null)
        .map((p) => p.spec.id);
      if (failures.length === 0) {
        numberOffsetPx = off;
        break;
      }
      if (bestFailures.length === 0 || failures.length < bestFailures.length) bestFailures = failures;
    }
    if (numberOffsetPx === null) {
      throw new Error(
        `${bodyLabel}: no constant number offset fits every upright frame (failing: ${bestFailures.join(", ")})`
      );
    }
    const uprightIds = new Set<OptionAStrikerFrameId>(OPTION_A_UPRIGHT_NUMBER_FRAMES);

    let idleHeightPx = 0;
    let idleNy = 0;
    const coverageById = new Map<OptionAStrikerFrameId, number>();

    // ---- Pass B: number placement, ghosts, crescents, outline, assertions ----------------------
    for (const p of passes) {
      const { spec, resolved, bodyBuf, mappedContact, mappedForehead } = p;
      const [dW, dH] = spec.squash;
      let nx = p.probeNx;
      let ny: number = p.jerseyTop !== null ? p.jerseyTop + numberOffsetPx : Math.round(ay - 82);
      const stripeX = p.probeNx;
      const upright = uprightIds.has(spec.id);

      if (upright) {
        const fitNx = uprightNx(p, ny);
        if (fitNx === null) {
          throw new Error(`${bodyLabel}:${spec.id} lost its number panel after offset selection`);
        }
        nx = fitNx;
      }

      const working = bodyBuf.clone();
      if (spec.smear) {
        const renderGhostBuf = (
          ghostPose: LabRigPose,
          ghostLabCtx?: { action: "curler" | "bicycle"; tMs: number }
        ) => {
          this.applyStrikerPose(rig, ghostPose, ghostLabCtx, p.groundShiftM);
          const gGbuf = this.renderRigToSupersampledGbuf(rig, cell, cell);
          const gGrid = downsampleGbufByMode(gGbuf, cell, cell);
          let gBuf = resolveIdGridToPixelBuffer(gGrid, this.ramps);
          if (dW !== 0 || dH !== 0) {
            gBuf = this.squash(rig, gBuf, dW, dH);
          }
          return gBuf;
        };

        if (spec.smear.kind === "lab_times") {
          const nearPose = evaluatePoseAtTime(spec.smear.action, spec.smear.nearMs, skin, false);
          const farPose = evaluatePoseAtTime(spec.smear.action, spec.smear.farMs, skin, false);
          const ghostNear = renderGhostBuf(nearPose, { action: spec.smear.action, tMs: spec.smear.nearMs });
          const ghostFar = renderGhostBuf(farPose, { action: spec.smear.action, tMs: spec.smear.farMs });
          compositeGhostBehind(working, ghostNear, "#ECA82C", 11);
          compositeGhostBehind(working, ghostFar, "#B7701F", 7);
        } else {
          const prevPose = resolveStrikerFramePose(spec.smear.prevFrameId, skin).pose;
          const nearPose = slerpRigPoses(prevPose, resolved.pose, 0.7);
          const farPose = slerpRigPoses(prevPose, resolved.pose, 0.4);
          const ghostNear = renderGhostBuf(nearPose);
          const ghostFar = renderGhostBuf(farPose);
          compositeGhostBehind(working, ghostNear, "#ECA82C", 11);
          compositeGhostBehind(working, ghostFar, "#B7701F", 7);
        }

        const drawCrescent = (c: CrescentSpec) => {
          const k = c.scaleFromLab ? labScale : 1;
          let px = ax;
          let py = ay;
          if (c.pivot === "contact" && mappedContact) {
            px = mappedContact.x;
            py = mappedContact.y;
          } else if (c.pivot === "forehead") {
            px = mappedForehead.x;
            py = mappedForehead.y;
          }
          drawPixelSmearCrescent(
            working,
            px + c.dx * k,
            py + c.dy * k,
            c.radius * k,
            c.startDeg,
            c.endDeg,
            Math.max(1, Math.round(c.thickness * (c.scaleFromLab ? Math.min(1.15, k) : 1))),
            undefined,
            { behindOnly: c.behindOnly }
          );
        };
        for (const crescent of spec.smear.crescents) {
          drawCrescent(crescent);
        }
      }

      cleanAndReapplyOutline(working);

      const bbox = this.assertClipGuard(working, `${bodyLabel}:${spec.id}`, 2);
      this.assertStrictPalette(working, this.paletteHexes, `${bodyLabel}:${spec.id}`);

      // Jersey-back decal mask on the FINAL cell: torso shirt in the ID pass AND still a jersey
      // hex after squash, ghosts, crescents and outline.
      const backMask = new Uint8Array(cell * cell);
      for (let i = 0; i < cell * cell; i += 1) {
        if (!p.torsoMask[i]) continue;
        const [r, g, b, a] = working.getRgba(i % cell, Math.floor(i / cell));
        if (a >= 128 && jerseyPacked.has(packRgbKey(r, g, b))) backMask[i] = 1;
      }
      const numberNarrow = p.widthScale < NUMBER_NARROW_WIDTH_SCALE;
      const rectW = numberNarrow ? 15 : 17;
      const coverageAt = (cx: number, top: number): number => {
        const x0 = Math.round(cx - (rectW - 2) / 2) - 1;
        let n = 0;
        for (let dy = -1; dy <= 9; dy += 1) {
          for (let dx = 0; dx < rectW; dx += 1) {
            const x = x0 + dx;
            const y = top + dy;
            if (x >= 0 && x < cell && y >= 0 && y < cell && backMask[y * cell + x]) n += 1;
          }
        }
        return n / (rectW * 11);
      };

      if (upright) {
        const finalCheck = this.checkJerseyRect(working, nx, ny, jerseyPacked);
        if (finalCheck.jerseyCount < finalCheck.total) {
          throw new Error(`${bodyLabel}:${spec.id} number panel was covered after outline/ghosts`);
        }
      } else {
        // Every other frame rides the same landmark (top of the torso shirt at the tracked chest
        // probe column, measured on the decal mask so sleeves/forearms never count as "top") with
        // the same constant offset, then settles at most 2 px sideways onto the most visible back.
        // Each sideways candidate measures its own landmark, so the offset holds exactly at the
        // column the number is stamped on. The settle maximises the WORSE of the two digit boxes
        // (then total coverage, then the smallest shift), so a yawed back never keeps one digit
        // and loses the other ("10" reading as "1"). Up to NUMBER_SETTLE_MAX_PX either way.
        const dw = numberNarrow ? 6 : 7;
        const digitBoxCoverage = (cx: number, top: number): number => {
          const startX = Math.round(cx - (2 * dw + 1) / 2);
          let worst = 1;
          for (let d = 0; d < 2; d += 1) {
            let n = 0;
            for (let gy = 0; gy < 9; gy += 1) {
              for (let gx = 0; gx < dw; gx += 1) {
                const x = startX + d * (dw + 1) + gx;
                const y = top + gy;
                if (x >= 0 && x < cell && y >= 0 && y < cell && backMask[y * cell + x]) n += 1;
              }
            }
            worst = Math.min(worst, n / (dw * 9));
          }
          return worst;
        };
        let bestDigit = -1;
        let bestRect = -1;
        // dy 0 first, then +1 (still within the ±1 px landmark tolerance) so a head can be cleared.
        for (let candidate = 0; candidate <= 4 * NUMBER_SETTLE_MAX_PX + 1; candidate += 1) {
          const k = candidate % (2 * NUMBER_SETTLE_MAX_PX + 1);
          const dy = candidate > 2 * NUMBER_SETTLE_MAX_PX ? 1 : 0;
          const dx = k === 0 ? 0 : (k % 2 === 1 ? -1 : 1) * Math.ceil(k / 2);
          const cx = p.probeNx + dx;
          const maskTop = this.measureMaskTop(backMask, cell, cx);
          const cy = (maskTop !== null ? maskTop + numberOffsetPx : Math.round(ay - 82)) + dy;
          const digit = digitBoxCoverage(cx, cy);
          const rect = coverageAt(cx, cy);
          if (digit > bestDigit + 1e-9 || (Math.abs(digit - bestDigit) <= 1e-9 && rect > bestRect + 1e-9)) {
            bestDigit = digit;
            bestRect = rect;
            nx = cx;
            ny = cy;
          }
        }
      }
      const coverage = coverageAt(nx, ny);
      const maskX = nx - NUMBER_MASK_HALF_W;
      const maskY = ny - NUMBER_MASK_ABOVE;
      const rows: string[] = [];
      for (let ry = 0; ry < NUMBER_MASK_H; ry += 1) {
        let bits = 0n;
        for (let rx = 0; rx < NUMBER_MASK_W; rx += 1) {
          const x = maskX + rx;
          const y = maskY + ry;
          const on = x >= 0 && x < cell && y >= 0 && y < cell && backMask[y * cell + x] === 1;
          bits = (bits << 1n) | (on ? 1n : 0n);
        }
        rows.push(bits.toString(16).padStart(Math.ceil(NUMBER_MASK_W / 4), "0"));
      }
      const numberMask: BakedNumberMask = { x: maskX, y: maskY, w: NUMBER_MASK_W, h: NUMBER_MASK_H, rows };
      coverageById.set(spec.id, coverage);
      // Task 2 baker assertion: on the final cell, upright frames keep the constant offset.
      if (uprightIds.has(spec.id)) {
        const finalTop = this.measureJerseyTop(working, nx, jerseyPacked);
        if (finalTop === null || ny - finalTop !== numberOffsetPx) {
          throw new Error(
            `${bodyLabel}:${spec.id} number offset ${finalTop === null ? "n/a" : ny - finalTop} != ${numberOffsetPx}`
          );
        }
      }

      if (spec.id === "idle_0") {
        idleHeightPx = bbox[3] - bbox[1] + 1;
        idleNy = ny;
      }

      const col = p.index % STRIKER_COLS;
      const row = Math.floor(p.index / STRIKER_COLS);
      const cellX = col * cell;
      const cellY = row * cell;
      sheet.blitFrom(working, 0, 0, cell, cell, cellX, cellY);

      frames[spec.id] = {
        i: p.index,
        rect: [cellX, cellY, cell, cell],
        nx,
        ny,
        // Provisional; runBake() makes the joint striker/bear decision.
        showNumber: p.backDot >= NUMBER_SHOW_BACK_DOT,
        numberShear:
          Math.abs(p.rollDeg) >= NUMBER_SHEAR_ROLL_DEG && Math.abs(p.rollDeg) <= NUMBER_MAX_ROLL_DEG
            ? p.rollDeg > 0
              ? 1
              : -1
            : 0,
        backDot: Number(p.backDot.toFixed(3)),
        numberWidthScale: Number(p.widthScale.toFixed(3)),
        torsoRollDeg: Number(p.rollDeg.toFixed(1)),
        numberNarrow,
        numberMask,
        stripeX,
        contact: mappedContact
          ? { cx: Math.round(mappedContact.x), cy: Math.round(mappedContact.y) }
          : null,
        squash: spec.squash,
        bbox,
        cls: getOptionAStrikerFrameClass(spec.id),
      };
    }

    return { sheet, frames, idleHeightPx, idleNy, numberOffsetPx, coverageById };
  }

  private bakeKeeperSheet(
    allowedKeeperHexes: ReadonlySet<string>
  ): {
    readonly sheet: PixelBuffer;
    readonly buckets: Record<string, BakedKeeperBucketMeta>;
    readonly setHeadDropPx: number;
    readonly setWidthGainPx: number;
  } {
    const masterCfg = KEEPER_BUCKET_CONFIGS[0]!; // 96 bucket: 144x112
    const masterPxPerM = this.calibrateKeeperMasterPxPerM(
      masterCfg.cellW,
      masterCfg.cellH,
      masterCfg.ax,
      masterCfg.ay
    );
    this.configureOrthoCamera(
      masterCfg.cellW,
      masterCfg.cellH,
      masterCfg.ax,
      masterCfg.ay,
      masterPxPerM
    );

    const probeBounds = () => {
      const probeGbuf = this.renderRigToSupersampledGbuf(this.keeperRig, masterCfg.cellW, masterCfg.cellH);
      const probeGrid = downsampleGbufByMode(probeGbuf, masterCfg.cellW, masterCfg.cellH);
      return measureOpaqueBounds(resolveIdGridToPixelBuffer(probeGrid, KEEPER_PALETTE_RAMPS));
    };

    // ready_0's lowest row is the feet line every new standing / kneeling frame is grounded to.
    const readySpec = KEEPER_BAKE_SPECS.find((s) => s.id === "ready_0")!;
    if (readySpec.source.kind !== "authored") throw new Error("Expected ready_0 to be authored");
    this.applyPoseClampedToGround(this.keeperRig, authoredToRigPose(readySpec.source.pose));
    const readyBounds = probeBounds();
    const feetRow = readyBounds.maxY;

    // 1. Render master 4x supersampled G-buffers for every authored keeper frame
    const masterGbufs = new Map<OptionAKeeperFrameId, SupersampledGbuf>();
    const masterGlovePts = new Map<OptionAKeeperFrameId, { l: { x: number; y: number }; r: { x: number; y: number } }>();

    for (const spec of KEEPER_BAKE_SPECS) {
      if (spec.source.kind !== "authored") continue;
      const pose = authoredToRigPose(spec.source.pose);
      this.applyPoseClampedToGround(this.keeperRig, pose);
      if (spec.placement) {
        const pb = probeBounds();
        if (pb.hasPixels) {
          if (spec.placement === "center" || spec.placement === "lying") {
            // Center the stretched body inside 144x112 with >= 2px margin on all 4 sides.
            const midX = (pb.minX + pb.maxX) * 0.5;
            this.keeperRig.root.position.x = (masterCfg.ax - midX) / masterPxPerM;
          }
          const targetRow =
            spec.placement === "lying" ? masterCfg.ay - 2 : spec.placement === "feet" ? feetRow : null;
          if (targetRow !== null) {
            const dyPx = pb.maxY - targetRow;
            this.keeperRig.root.position.y = dyPx / masterPxPerM / Math.cos(PITCH_RAD);
          }
          this.keeperRig.root.updateMatrixWorld(true);
        }
      }

      const gbuf = this.renderRigToSupersampledGbuf(
        this.keeperRig,
        masterCfg.cellW,
        masterCfg.cellH
      );
      masterGbufs.set(spec.id, gbuf);
      masterGlovePts.set(spec.id, {
        l: this.projectObjectToCell(this.keeperRig.gloveLProbe, masterCfg.cellW, masterCfg.cellH),
        r: this.projectObjectToCell(this.keeperRig.gloveRProbe, masterCfg.cellW, masterCfg.cellH),
      });
    }

    // Compute stacked sheet dimensions
    const sheetW = KEEPER_COLS * masterCfg.cellW; // 8 * 144 = 1152
    let totalH = 0;
    const y0ByBucket = new Map<KeeperSizeBucket, number>();
    for (const cfg of KEEPER_BUCKET_CONFIGS) {
      y0ByBucket.set(cfg.bucket, totalH);
      const rows = Math.ceil(cfg.frames.length / KEEPER_COLS);
      totalH += rows * cfg.cellH;
    }

    if (sheetW > 2048 || totalH > 2048) {
      throw new Error(`Keeper sheet exceeds 2048px budget: ${sheetW}x${totalH}`);
    }

    const sheet = new PixelBuffer(sheetW, totalH);
    const buckets: Record<string, BakedKeeperBucketMeta> = {};
    let setHeadDropPx = 0;
    let setWidthGainPx = 0;

    for (const cfg of KEEPER_BUCKET_CONFIGS) {
      const y0 = y0ByBucket.get(cfg.bucket)!;
      const ratio = cfg.bucket / 96;
      const ssScale = SS / ratio;
      const srcCenterX = masterCfg.ax * SS;
      const srcAnchorY = masterCfg.ay * SS;

      const bakedBuffers = new Map<OptionAKeeperFrameId, PixelBuffer>();
      const rects: Record<string, readonly [number, number, number, number]> = {};
      const bboxes: Record<string, readonly [number, number, number, number]> = {};
      const cls: Record<string, string> = {};

      // Bake authored frames needed by this bucket first (mirrors need their _l source).
      const needed = new Set<OptionAKeeperFrameId>(cfg.frames);
      for (const frameId of cfg.frames) {
        const spec = KEEPER_BAKE_SPECS.find((s) => s.id === frameId)!;
        if (spec.source.kind === "pixel_mirror") needed.add(spec.source.of);
      }
      for (const spec of KEEPER_BAKE_SPECS) {
        if (spec.source.kind !== "authored" || !needed.has(spec.id)) continue;
        const frameId = spec.id;
        const gbuf = masterGbufs.get(frameId)!;
        const grid =
          cfg.bucket === 96
            ? downsampleGbufByMode(gbuf, cfg.cellW, cfg.cellH)
            : downsampleGbufByMode(
                gbuf,
                cfg.cellW,
                cfg.cellH,
                ssScale,
                ssScale,
                srcCenterX,
                srcAnchorY,
                cfg.ax,
                cfg.ay
              );
        const buf = resolveIdGridToPixelBuffer(grid, KEEPER_PALETTE_RAMPS);

        // Glove crescents (dive_high_l, parry_low_l) for buckets >= 30 where they read cleanly
        if (spec.crescent && cfg.bucket >= 30) {
          const gloves = masterGlovePts.get(frameId)!;
          const masterGlove = spec.crescent.pivot === "glove_r" ? gloves.r : gloves.l;
          const gx = cfg.ax + (masterGlove.x - masterCfg.ax) * ratio;
          const gy = cfg.ay + (masterGlove.y - masterCfg.ay) * ratio;
          drawPixelSmearCrescent(
            buf,
            gx + spec.crescent.dx * ratio,
            gy + spec.crescent.dy * ratio,
            Math.max(4, spec.crescent.radius * ratio),
            spec.crescent.startDeg,
            spec.crescent.endDeg,
            Math.max(1, Math.round(spec.crescent.thickness * ratio)),
            KEEPER_SMEAR_PALETTE
          );
        }

        cleanAndReapplyOutline(buf);
        this.assertClipGuard(buf, `keeper:${cfg.bucket}:${frameId}`, 2);
        this.assertStrictPalette(buf, allowedKeeperHexes, `keeper:${cfg.bucket}:${frameId}`);
        bakedBuffers.set(frameId, buf);
      }

      // Bake pixel-mirrored _r frames
      for (const frameId of cfg.frames) {
        const spec = KEEPER_BAKE_SPECS.find((s) => s.id === frameId)!;
        if (spec.source.kind !== "pixel_mirror") continue;
        const leftBuf = bakedBuffers.get(spec.source.of);
        if (!leftBuf) {
          throw new Error(`Missing left keeper frame ${spec.source.of} for mirror ${frameId}`);
        }
        const mirrored = flipPixelBufferHorizontal(leftBuf);
        this.assertClipGuard(mirrored, `keeper:${cfg.bucket}:${frameId}`, 2);
        this.assertStrictPalette(mirrored, allowedKeeperHexes, `keeper:${cfg.bucket}:${frameId}`);
        bakedBuffers.set(frameId, mirrored);
      }

      for (let i = 0; i < cfg.frames.length; i += 1) {
        const frameId = cfg.frames[i]!;
        const buf = bakedBuffers.get(frameId)!;
        const col = i % KEEPER_COLS;
        const row = Math.floor(i / KEEPER_COLS);
        const rx = col * cfg.cellW;
        const ry = y0 + row * cfg.cellH;
        sheet.blitFrom(buf, 0, 0, cfg.cellW, cfg.cellH, rx, ry);
        rects[frameId] = [rx, ry, cfg.cellW, cfg.cellH];
        const b = measureOpaqueBounds(buf);
        bboxes[frameId] = [b.minX, b.minY, b.maxX, b.maxY];
        cls[frameId] = getOptionAKeeperFrameClass(frameId);
      }

      if (cfg.bucket === 96) {
        const ready = bboxes.ready_0!;
        const set = bboxes.set!;
        setHeadDropPx = set[1] - ready[1];
        setWidthGainPx = set[2] - set[0] - (ready[2] - ready[0]);
      }

      buckets[String(cfg.bucket)] = {
        cellW: cfg.cellW,
        cellH: cfg.cellH,
        y0,
        ax: cfg.ax,
        ay: cfg.ay,
        frames: cfg.frames,
        rects,
        bboxes,
        cls,
      };
    }

    return { sheet, buckets, setHeadDropPx, setWidthGainPx };
  }

  /**
   * Joint striker/bear back-number visibility (§H): the same boolean is written to both bodies,
   * so the two rigs always agree frame by frame. Throws when any frame lands in a dead band.
   */
  private decideBackNumberVisibility(
    human: { frames: Record<OptionAStrikerFrameId, BakedFrameMeta>; coverageById: ReadonlyMap<OptionAStrikerFrameId, number> },
    bear: { frames: Record<OptionAStrikerFrameId, BakedFrameMeta>; coverageById: ReadonlyMap<OptionAStrikerFrameId, number> }
  ): void {
    const inBand = (v: number, band: readonly [number, number]) => v > band[0] && v < band[1];
    const ambiguous: string[] = [];
    for (const id of OPTION_A_STRIKER_FRAME_IDS) {
      const h = human.frames[id];
      const b = bear.frames[id];
      const dot = Math.min(h.backDot, b.backDot);
      const roll = Math.max(Math.abs(h.torsoRollDeg), Math.abs(b.torsoRollDeg));
      const coverage = Math.min(human.coverageById.get(id) ?? 0, bear.coverageById.get(id) ?? 0);
      if (
        inBand(dot, NUMBER_SHOW_BACK_DOT_DEAD_BAND) ||
        inBand(dot, NUMBER_FULL_BACK_DOT_DEAD_BAND)
      ) {
        ambiguous.push(`${id} backDot=${dot.toFixed(3)}`);
      }
      if (dot >= NUMBER_SHOW_BACK_DOT) {
        if (inBand(roll, NUMBER_ROLL_DEAD_BAND)) ambiguous.push(`${id} roll=${roll.toFixed(1)}`);
        if (roll <= NUMBER_MAX_ROLL_DEG && inBand(coverage, NUMBER_COVERAGE_DEAD_BAND)) {
          ambiguous.push(`${id} coverage=${coverage.toFixed(2)}`);
        }
      }
      const show =
        dot >= NUMBER_SHOW_BACK_DOT && roll <= NUMBER_MAX_ROLL_DEG && coverage >= NUMBER_MIN_COVERAGE;
      human.frames[id] = { ...h, showNumber: show };
      bear.frames[id] = { ...b, showNumber: show };
    }
    if (ambiguous.length > 0) {
      throw new Error(`Back number visibility is ambiguous (dead band) for: ${ambiguous.join(", ")}`);
    }
  }

  /**
   * npc-pass.png (owner request 2026-12-20): the outfield-NPC passing poses on the keeper rig, keeper
   * palette and keeper bucket cells, grounded on ready_0's feet row like every new standing keeper
   * frame. Runs after every other bake, so the shipped sheets and manifest stay byte-identical.
   */
  private bakeNpcPassSheet(allowedKeeperHexes: ReadonlySet<string>) {
    return this.bakeNpcPoseSheet(allowedKeeperHexes, "npc_pass", NPC_PASS_BAKE_SPECS, NPC_PASS_FRAMES, npcPassCell, NPC_PASS_SHEET_WIDTH, NPC_PASS_SHEET_HEIGHT);
  }

  /** npc-shoot.png (PB05c S8): the rear-view shot poses, baked by the very same routine. */
  private bakeNpcShootSheet(allowedKeeperHexes: ReadonlySet<string>) {
    return this.bakeNpcPoseSheet(allowedKeeperHexes, "npc_shoot", NPC_SHOOT_BAKE_SPECS, NPC_SHOOT_FRAMES, npcShootCell, NPC_SHOOT_SHEET_WIDTH, NPC_SHOOT_SHEET_HEIGHT);
  }

  private bakeNpcPoseSheet<F extends string>(
    allowedKeeperHexes: ReadonlySet<string>,
    label: string,
    specs: readonly { readonly id: F; readonly pose: AuthoredPoseDef }[],
    frames: readonly F[],
    cellOf: (frame: F, bucket: KeeperSizeBucket) => { readonly rect: readonly [number, number, number, number] } | null,
    sheetWidth: number,
    sheetHeight: number,
  ): {
    readonly sheet: PixelBuffer;
    readonly bboxes: Record<string, Record<string, readonly [number, number, number, number]>>;
    /** [chestX, chestY, rightBootX, rightBootY] in the b96 cell. */
    readonly probesB96: Record<string, readonly number[]>;
  } {
    const master = NPC_PASS_BUCKETS[0]!;
    const masterPxPerM = this.calibrateKeeperMasterPxPerM(master.cellW, master.cellH, master.ax, master.ay);
    this.configureOrthoCamera(master.cellW, master.cellH, master.ax, master.ay, masterPxPerM);
    const probeBounds = () => {
      const g = this.renderRigToSupersampledGbuf(this.keeperRig, master.cellW, master.cellH);
      return measureOpaqueBounds(resolveIdGridToPixelBuffer(downsampleGbufByMode(g, master.cellW, master.cellH), KEEPER_PALETTE_RAMPS));
    };
    const readySpec = KEEPER_BAKE_SPECS.find((s) => s.id === "ready_0")!;
    if (readySpec.source.kind !== "authored") throw new Error("Expected ready_0 to be authored");
    this.applyPoseClampedToGround(this.keeperRig, authoredToRigPose(readySpec.source.pose));
    const feetRow = probeBounds().maxY;

    const masters = new Map<string, SupersampledGbuf>();
    const probesB96: Record<string, readonly number[]> = {};
    for (const spec of specs) {
      this.applyPoseClampedToGround(this.keeperRig, authoredToRigPose(spec.pose));
      const pb = probeBounds();
      if (pb.hasPixels) {
        this.keeperRig.root.position.y = (pb.maxY - feetRow) / masterPxPerM / Math.cos(PITCH_RAD);
        this.keeperRig.root.updateMatrixWorld(true);
      }
      const chest = this.projectObjectToCell(this.keeperRig.chestBackProbe, master.cellW, master.cellH);
      const boot = this.projectObjectToCell(this.keeperRig.bootStrikeProbe, master.cellW, master.cellH);
      probesB96[spec.id] = [chest.x, chest.y, boot.x, boot.y].map((v) => Number(v.toFixed(1)));
      masters.set(spec.id, this.renderRigToSupersampledGbuf(this.keeperRig, master.cellW, master.cellH));
    }

    const sheet = new PixelBuffer(sheetWidth, sheetHeight);
    const bboxes: Record<string, Record<string, readonly [number, number, number, number]>> = {};
    const before = this.clipViolations.length;
    for (const cfg of NPC_PASS_BUCKETS) {
      const ratio = cfg.bucket / 96;
      const ssScale = SS / ratio;
      bboxes[String(cfg.bucket)] = {};
      for (const frame of frames) {
        const gbuf = masters.get(frame)!;
        const grid = cfg.bucket === 96
          ? downsampleGbufByMode(gbuf, cfg.cellW, cfg.cellH)
          : downsampleGbufByMode(gbuf, cfg.cellW, cfg.cellH, ssScale, ssScale, master.ax * SS, master.ay * SS, cfg.ax, cfg.ay);
        const buf = resolveIdGridToPixelBuffer(grid, KEEPER_PALETTE_RAMPS);
        cleanAndReapplyOutline(buf);
        this.assertClipGuard(buf, `${label}:${cfg.bucket}:${frame}`, 2);
        this.assertStrictPalette(buf, allowedKeeperHexes, `${label}:${cfg.bucket}:${frame}`);
        const cell = cellOf(frame, cfg.bucket)!;
        sheet.blitFrom(buf, 0, 0, cfg.cellW, cfg.cellH, cell.rect[0], cell.rect[1]);
        const b = measureOpaqueBounds(buf);
        bboxes[String(cfg.bucket)]![frame] = [b.minX, b.minY, b.maxX, b.maxY];
      }
    }
    if (this.clipViolations.length > before) {
      throw new Error(`${label} clip guard failed:\n  ${this.clipViolations.slice(before).join("\n  ")}`);
    }
    return { sheet, bboxes, probesB96 };
  }

  /**
   * striker-small.png (PB05c S8, #3): the frames `STRIKER_SMALL_FRAMES`, re-rendered natively at
   * `STRIKER_SMALL_HEIGHT_PX` for both rigs. Same poses, grounding, key light, ramps and 1 px
   * outline as the 116 px sheet; squash pixels and the number offset are scaled, digits are 5x7.
   */
  private bakeStrikerSmallSheet(
    fullPxPerM: number,
    fullNumberOffsetPx: { readonly human: number; readonly bear: number },
  ): { readonly sheet: PixelBuffer; readonly manifest: StrikerSmallManifest } {
    const cell = STRIKER_SMALL_CELL;
    const ax = STRIKER_SMALL_AX;
    const ay = STRIKER_SMALL_AY;
    const jerseyPacked = new Set(this.ramps[MAT_ID.KIT_CORAL].map((h) => {
      const c = hexToRgb(h);
      return packRgbKey(c.r, c.g, c.b);
    }));
    const render = (rig: CharacterRigInstance) =>
      resolveIdGridToPixelBuffer(downsampleGbufByMode(this.renderRigToSupersampledGbuf(rig, cell, cell), cell, cell), this.ramps);

    // Exact upright height: nearest px/m to the plain ratio whose outlined idle_0 is the target.
    const idlePose = resolveStrikerFramePose("idle_0", "human_10").pose;
    const idleHeight = (pxPerM: number): number => this.plainHead(() => {
      this.configureOrthoCamera(cell, cell, ax, ay, pxPerM);
      this.applyPoseClampedToGround(this.humanRig, idlePose);
      const buf = render(this.humanRig);
      cleanAndReapplyOutline(buf);
      const b = measureOpaqueBounds(buf);
      return b.maxY - b.minY + 1;
    });
    const ratioPxPerM = fullPxPerM * STRIKER_SMALL_HEIGHT_PX / STRIKER_FULL_HEIGHT_PX;
    let pxPerM: number | null = null;
    for (let k = 0; k <= 40 && pxPerM === null; k += 1) {
      const candidate = Number((ratioPxPerM + (k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2) * 0.1).toFixed(4));
      if (idleHeight(candidate) === STRIKER_SMALL_HEIGHT_PX) pxPerM = candidate;
    }
    if (pxPerM === null) throw new Error("striker_small: idle_0 cannot be calibrated");
    this.configureOrthoCamera(cell, cell, ax, ay, pxPerM);

    const sheet = new PixelBuffer(STRIKER_SMALL_SHEET_WIDTH, STRIKER_SMALL_SHEET_HEIGHT);
    const before = this.clipViolations.length;
    const bakeBody = (skin: LabSkinId, rowY: number, numberOffsetPx: number) => {
      const rig = skin === "bear_9" ? this.bearRig : this.humanRig;
      this.applyPoseClampedToGround(rig, resolveStrikerFramePose("idle_0", skin).pose);
      const idleSoleY = this.minSoleWorldY(rig);
      const metas = {} as Record<StrikerSmallFrame, StrikerSmallFrameMeta>;
      STRIKER_SMALL_FRAMES.forEach((id, index) => {
        const label = `striker_small:${skin}:${id}`;
        const spec = strikerFrameSpec(id);
        if (spec.smear) throw new Error(`${label}: smear frames are not supported`);
        const resolved = resolveStrikerFramePose(id, skin);
        const labCtx = resolved.labAction !== undefined && resolved.labTMs !== undefined
          ? { action: resolved.labAction, tMs: resolved.labTMs }
          : undefined;
        let groundShiftM = 0;
        if (spec.ground) {
          this.applyPoseClampedToGround(rig, resolved.pose, labCtx);
          groundShiftM = idleSoleY - this.minSoleWorldY(rig);
        }
        this.applyStrikerPose(rig, resolved.pose, labCtx, groundShiftM);

        const probeX = Math.round(this.projectObjectToCell(rig.chestBackProbe, cell, cell).x);
        const boot = spec.contactProbe === "boot_r" ? rig.bootStrikeProbe : spec.contactProbe === "boot_l" ? rig.leftBootStrikeProbe : null;
        const contact = boot ? this.projectObjectToCell(boot, cell, cell) : null;
        const backDot = new THREE.Vector3(0, 0, 1)
          .transformDirection(rig.bones.chest.matrixWorld)
          .normalize()
          .dot(this.orthoCam.position.clone().normalize());

        const dW = Math.round(spec.squash[0] * STRIKER_SMALL_SCALE);
        const dH = Math.round(spec.squash[1] * STRIKER_SMALL_SCALE);
        let buf = render(rig);
        if (dW !== 0 || dH !== 0) buf = this.squash(rig, buf, dW, dH);
        const torso = this.renderTorsoMask(rig, cell, dW, dH);
        cleanAndReapplyOutline(buf);
        const bbox = this.assertClipGuard(buf, label, 2);
        this.assertStrictPalette(buf, this.paletteHexes, label);

        const back = new Uint8Array(cell * cell);
        for (let i = 0; i < back.length; i += 1) {
          const [r, g, b, a] = buf.getRgba(i % cell, Math.floor(i / cell));
          if (torso[i] && a >= 128 && jerseyPacked.has(packRgbKey(r, g, b))) back[i] = 1;
        }

        // Number: rides the jersey top at the chest probe column, then settles by at most 2 px
        // sideways / 1 px down onto the spot where the outlined two-digit panel is most covered:
        // 13x9 for the 5x7 pair, 11x9 for the condensed 4x7 pair on a foreshortened back.
        const showNumber = backDot >= NUMBER_SHOW_BACK_DOT;
        const offset = Math.round(numberOffsetPx * STRIKER_SMALL_SCALE);
        const settle = (pairW: number) => {
          let spot = { nx: probeX, ny: ay - Math.round(82 * STRIKER_SMALL_SCALE), coverage: -1 };
          for (const dy of [0, 1]) {
            for (const dx of [0, -1, 1, -2, 2]) {
              const top = this.measureMaskTop(back, cell, probeX + dx);
              if (top === null) continue;
              const y0 = top + offset + dy;
              const x0 = Math.round(probeX + dx - pairW / 2) - 1;
              let n = 0;
              for (let y = y0 - 1; y < y0 + 8; y += 1) for (let x = x0; x < x0 + pairW + 2; x += 1) n += back[y * cell + x] ?? 0;
              const coverage = n / ((pairW + 2) * 9);
              if (coverage > spot.coverage) spot = { nx: probeX + dx, ny: y0, coverage };
            }
          }
          return spot;
        };
        const full = settle(11);
        const numberNarrow = showNumber && full.coverage < 0.9;
        const { nx, ny, coverage } = numberNarrow ? settle(9) : full;
        if (showNumber && coverage < 0.9) throw new Error(`${label}: number panel coverage ${coverage.toFixed(2)} < 0.9`);
        const maskX = nx - NUMBER_MASK_HALF_W;
        const maskY = ny - NUMBER_MASK_ABOVE;
        const rows: string[] = [];
        for (let y = maskY; y < maskY + NUMBER_MASK_H; y += 1) {
          let bits = 0n;
          for (let x = maskX; x < maskX + NUMBER_MASK_W; x += 1) bits = (bits << 1n) | (back[y * cell + x] ? 1n : 0n);
          rows.push(bits.toString(16).padStart(Math.ceil(NUMBER_MASK_W / 4), "0"));
        }

        sheet.blitFrom(buf, 0, 0, cell, cell, index * cell, rowY);
        metas[id] = {
          rect: [index * cell, rowY, cell, cell],
          bbox,
          nx,
          ny,
          showNumber,
          numberShear: 0,
          numberNarrow,
          numberMask: { x: maskX, y: maskY, w: NUMBER_MASK_W, h: NUMBER_MASK_H, rows },
          stripeX: probeX,
          contact: contact ? { cx: Math.round(contact.x), cy: Math.round(contact.y) } : null,
        };
      });
      return metas;
    };
    const striker = bakeBody("human_10", 0, fullNumberOffsetPx.human);
    const bear = this.head ? striker : bakeBody("bear_9", cell, fullNumberOffsetPx.bear);
    if (this.clipViolations.length > before) {
      throw new Error(`striker_small clip guard failed:\n  ${this.clipViolations.slice(before).join("\n  ")}`);
    }
    return { sheet, manifest: { version: 1, heightPx: STRIKER_SMALL_HEIGHT_PX, bakePxPerM: pxPerM, striker, bear } };
  }

  runBake(keeperSampledHexes: readonly string[]): BakePayload {
    const cell = DEFAULT_CELL;
    const ax = cell / 2; // 88
    const ay = cell - 26; // 150: leaves 26px below ground anchor for downward boot crescents & +Z back-stride boots while preserving >=6px top margin for arms-up poses

    const labStrikerPixelHeight = this.measureLabStrikerPixelHeight();
    const bakePxPerM = this.calibrateBakePxPerM(cell, ax, ay);
    const labScale = 116 / labStrikerPixelHeight;

    const human = this.bakeStrikerBody("human_10", cell, ax, ay, bakePxPerM, labScale);
    const bear = this.bakeStrikerBody("bear_9", cell, ax, ay, bakePxPerM, labScale);
    this.decideBackNumberVisibility(human, bear);

    // §6.5 assertions: human idle height = 116 px, bear idle height = 118 ± 4 px, idle_0 ny within ±2
    if (human.idleHeightPx !== 116) {
      throw new Error(`Assertion §6.5 failed: human idle height=${human.idleHeightPx}, expected 116`);
    }
    if (Math.abs(bear.idleHeightPx - 118) > 4) {
      throw new Error(`Assertion §6.5 failed: bear idle height=${bear.idleHeightPx}, expected 118 ± 4`);
    }
    if (Math.abs(human.idleNy - (ay - 82)) > 2) {
      throw new Error(`Assertion §6.5 failed: human idle_0 ny=${human.idleNy}, expected ${ay - 82} ± 2`);
    }
    if (Math.abs(bear.idleNy - (ay - 83)) > 2) {
      throw new Error(`Assertion §6.5 failed: bear idle_0 ny=${bear.idleNy}, expected ${ay - 83} ± 2`);
    }

    // §6.3 sock twin hex presence check
    const sockTwinPacked = new Set(
      this.ramps[MAT_ID.SOCK_CORAL].map((h) => {
        const c = hexToRgb(h);
        return packRgbKey(c.r, c.g, c.b);
      })
    );
    let humanSockPixels = 0;
    for (let i = 0; i < human.sheet.data.length; i += 4) {
      if ((human.sheet.data[i + 3] ?? 0) === 255) {
        if (sockTwinPacked.has(packRgbKey(human.sheet.data[i]!, human.sheet.data[i + 1]!, human.sheet.data[i + 2]!))) {
          humanSockPixels += 1;
        }
      }
    }
    if (humanSockPixels === 0) {
      throw new Error("Assertion §6.3 failed: zero SOCK_CORAL twin pixels found in human sheet");
    }

    const allowedKeeperHexes = new Set<string>([
      ...keeperSampledHexes.map((h) => h.toUpperCase()),
      OPTION_A_OUTLINE_HEX,
    ]);
    const keeper = this.bakeKeeperSheet(allowedKeeperHexes);
    // §E.2 / G.3 measurable check: `set` must read lower and wider than `ready_0` from the front.
    if (keeper.setHeadDropPx < 8) {
      throw new Error(`Keeper set head drop ${keeper.setHeadDropPx}px < 8px vs ready_0 (bucket 96)`);
    }

    if (this.clipViolations.length > 0) {
      throw new Error(
        `Clip guard failed on ${this.clipViolations.length} frames:\n  ` +
          this.clipViolations.join("\n  ")
      );
    }

    // Compute solved contact lifts for header & bicycle (§4.2 diagnostics)
    const STRIKER_PX_PER_M = 400 / STRIKER_CAM_GAP_M;
    const headerContact = human.frames.header_strike_smear.contact!;
    const bicycleContact = human.frames.bicycle_contact.contact!;
    // Ball contact yM: header = 1.05m, bicycle = 1.90m (from RAW_BACKVIEW_TIMELINES)
    const solvedHeaderContactLiftPx = Math.round(1.05 * STRIKER_PX_PER_M - (ay - headerContact.cy));
    const solvedBicycleContactLiftPx = Math.round(1.9 * STRIKER_PX_PER_M - (ay - bicycleContact.cy));

    const slide = this.bakeKneeSlide(cell, ax, ay, bakePxPerM);
    const manifest: OptionAAtlasManifest = {
      version: 1,
      kneeSlide: slide.layout,
      bakePxPerM,
      labStrikerPixelHeight,
      cell,
      cols: STRIKER_COLS,
      striker: {
        image: "striker-option-a-sheet.png",
        ax,
        ay,
        frames: human.frames,
      },
      bear: {
        image: "bear-option-a-sheet.png",
        ax,
        ay,
        frames: bear.frames,
      },
      keeper: {
        image: "keeper-option-a-sheet.png",
        cols: KEEPER_COLS,
        buckets: keeper.buckets,
      },
    };

    const showNumberFramesHuman = Object.entries(human.frames)
      .filter(([, f]) => f.showNumber)
      .map(([id]) => id);
    const showNumberFramesBear = Object.entries(bear.frames)
      .filter(([, f]) => f.showNumber)
      .map(([id]) => id);

    const backflipRgbaBase64 = uint8ArrayToBase64(this.bakeBackflip(cell, ax, ay, bakePxPerM).data);
    // Last: the NPC pass sheet re-poses the keeper rig after every shipped sheet is baked.
    const npcPass = this.bakeNpcPassSheet(allowedKeeperHexes);
    const npcShoot = this.bakeNpcShootSheet(allowedKeeperHexes);
    const strikerSmall = this.bakeStrikerSmallSheet(bakePxPerM, { human: human.numberOffsetPx, bear: bear.numberOffsetPx });
    return {
      manifest,
      kneeSlideWidth: slide.sheet.width,
      kneeSlideRgbaBase64: uint8ArrayToBase64(slide.sheet.data),
      backflipWidth: BACKFLIP_COLS * cell,
      backflipRgbaBase64,
      npcPassRgbaBase64: uint8ArrayToBase64(npcPass.sheet.data),
      npcPassWidth: npcPass.sheet.width,
      npcPassBboxes: npcPass.bboxes,
      npcShootRgbaBase64: uint8ArrayToBase64(npcShoot.sheet.data),
      npcShootWidth: npcShoot.sheet.width,
      npcShootBboxes: npcShoot.bboxes,
      npcShootProbesB96: npcShoot.probesB96,
      strikerSmallRgbaBase64: uint8ArrayToBase64(strikerSmall.sheet.data),
      strikerSmallWidth: strikerSmall.sheet.width,
      strikerSmallManifest: strikerSmall.manifest,
      strikerRgbaBase64: uint8ArrayToBase64(human.sheet.data),
      strikerWidth: human.sheet.width,
      strikerHeight: human.sheet.height,
      bearRgbaBase64: uint8ArrayToBase64(bear.sheet.data),
      bearWidth: bear.sheet.width,
      bearHeight: bear.sheet.height,
      keeperRgbaBase64: uint8ArrayToBase64(keeper.sheet.data),
      keeperWidth: keeper.sheet.width,
      keeperHeight: keeper.sheet.height,
      diagnostics: {
        humanIdleHeightPx: human.idleHeightPx,
        bearIdleHeightPx: bear.idleHeightPx,
        humanIdleNy: human.idleNy,
        bearIdleNy: bear.idleNy,
        humanNumberOffsetPx: human.numberOffsetPx,
        bearNumberOffsetPx: bear.numberOffsetPx,
        keeperSetHeadDropPx: keeper.setHeadDropPx,
        keeperSetWidthGainPx: keeper.setWidthGainPx,
        solvedHeaderContactLiftPx,
        solvedBicycleContactLiftPx,
        showNumberFramesHuman,
        showNumberFramesBear,
        numberFrames: Object.fromEntries(
          OPTION_A_STRIKER_FRAME_IDS.map((id) => [
            id,
            [
              human.frames[id].backDot,
              human.frames[id].torsoRollDeg,
              Number((human.coverageById.get(id) ?? 0).toFixed(2)),
              Number((bear.coverageById.get(id) ?? 0).toFixed(2)),
            ] as const,
          ])
        ),
      },
    };
  }

  /** The striker sheets of one mascot head, laid out exactly like the shipped ones (bear rows empty). */
  bakeMascot() {
    const cell = DEFAULT_CELL;
    const ax = cell / 2;
    const ay = cell - 26;
    const [labHeight, pxPerM] = this.plainHead(() => [this.measureLabStrikerPixelHeight(), this.calibrateBakePxPerM(cell, ax, ay)]);
    const main = this.bakeStrikerBody("human_10", cell, ax, ay, pxPerM, 116 / labHeight);
    const out = {
      "striker-option-a-sheet": main.sheet,
      "knee-slide": this.bakeKneeSlide(cell, ax, ay, pxPerM).sheet,
      backflip: this.bakeBackflip(cell, ax, ay, pxPerM),
      "striker-small": this.bakeStrikerSmallSheet(pxPerM, { human: main.numberOffsetPx, bear: main.numberOffsetPx }).sheet,
    };
    if (this.clipViolations.length) throw new Error(`Mascot clip guard:\n  ${this.clipViolations.join("\n  ")}`);
    return {
      frames: main.frames,
      sheets: Object.fromEntries(
        Object.entries(out).map(([name, sheet]) => [name, { w: sheet.width, rgba: uint8ArrayToBase64(sheet.data) }])
      ),
    };
  }

  /** Striker cells of the scene and signature sheets: one row per height and body, one column per pose. */
  private bakeStrikerCells({ ids, heights, fullPxPerM, skins, place, warn }: {
    ids: readonly string[];
    heights: readonly number[];
    fullPxPerM: number;
    skins: readonly LabSkinId[];
    place: (rig: CharacterRigInstance, skin: LabSkinId, id: string, sole: number, pxPerM: number) => void;
    warn: string[];
  }) {
    const cell = 176,
      ax = 88,
      ay = 150;
    const jersey = new Set(
      this.ramps[MAT_ID.KIT_CORAL].map((h) => {
        const c = hexToRgb(h);
        return packRgbKey(c.r, c.g, c.b);
      })
    );
    const sSheet = new PixelBuffer(ids.length * cell, heights.length * skins.length * cell);
    const sMeta: Record<string, unknown> = {};
    heights.forEach((height, hi) => {
      const scale = height / 116;
      const ppm = fullPxPerM * scale;
      this.configureOrthoCamera(cell, cell, ax, ay, ppm);
      skins.forEach((skin, si) => {
        if (skin === "bear_9" && this.head) return;
        const rig = skin === "bear_9" ? this.bearRig : this.humanRig;
        this.applyPoseClampedToGround(rig, resolveStrikerFramePose("idle_0", skin).pose);
        const sole = this.minSoleWorldY(rig);
        ids.forEach((id, i) => {
          place(rig, skin, id, sole, ppm);
          const buf = resolveIdGridToPixelBuffer(
            downsampleGbufByMode(this.renderRigToSupersampledGbuf(rig, cell, cell), cell, cell),
            this.ramps
          );
          const backDot = new THREE.Vector3(0, 0, 1)
            .transformDirection(rig.bones.chest.matrixWorld)
            .normalize()
            .dot(this.orthoCam.position.clone().normalize());
          const probeX = Math.round(this.projectObjectToCell(rig.chestBackProbe, cell, cell).x);
          const torso = this.renderTorsoMask(rig, cell, 0, 0);
          cleanAndReapplyOutline(buf);
          const b = measureOpaqueBounds(buf);
          if (b.minX < 2 || b.minY < 2 || b.maxX > cell - 3) warn.push(`clip striker ${id} ${height}`);
          const back = new Uint8Array(cell * cell);
          for (let k = 0; k < back.length; k += 1) {
            const [r, g, bb, a] = buf.getRgba(k % cell, Math.floor(k / cell));
            if (torso[k] && a >= 128 && jersey.has(packRgbKey(r, g, bb))) back[k] = 1;
          }
          const full = height === 116;
          const dw = full ? 17 : 11,
            dh = full ? 9 : 7;
          const pair = height === 56 ? 9 : dw;
          const top = this.measureMaskTop(back, cell, probeX);
          const nx = probeX,
            ny = (top ?? 60) + Math.max(1, Math.round(3 * scale));
          let n = 0;
          for (let y = ny; y < ny + dh; y += 1)
            for (let x = nx - (pair >> 1); x <= nx + (pair >> 1); x += 1) n += back[y * cell + x] ?? 0;
          const cov = n / ((2 * (pair >> 1) + 1) * dh);
          const showNumber = backDot >= NUMBER_SHOW_BACK_DOT && cov > 0.75;
          const mx = nx - NUMBER_MASK_HALF_W,
            my = ny - NUMBER_MASK_ABOVE;
          const rows: string[] = [];
          for (let y = my; y < my + NUMBER_MASK_H; y += 1) {
            let bits = 0n;
            for (let x = mx; x < mx + NUMBER_MASK_W; x += 1) bits = (bits << 1n) | (back[y * cell + x] ? 1n : 0n);
            rows.push(bits.toString(16).padStart(Math.ceil(NUMBER_MASK_W / 4), "0"));
          }
          const y0 = (hi * skins.length + si) * cell;
          sSheet.blitFrom(buf, 0, 0, cell, cell, i * cell, y0);
          const pt = (o: THREE.Object3D) => {
            const v = this.projectObjectToCell(o, cell, cell);
            return [Math.round(v.x - ax), Math.round(v.y - ay)];
          };
          sMeta[`${skin === "bear_9" ? "bear" : "striker"}:${height}:${id}`] = {
            rect: [i * cell, y0, cell, cell],
            bbox: [b.minX, b.minY, b.maxX, b.maxY],
            nx,
            ny,
            showNumber,
            numberShear: 0,
            numberNarrow: height === 56 || cov < 0.9,
            numberMask: { x: mx, y: my, w: NUMBER_MASK_W, h: NUMBER_MASK_H, rows },
            stripeX: probeX,
            contact: null,
            gl: pt(rig.gloveLProbe),
            gr: pt(rig.gloveRProbe),
            head: pt(rig.foreheadProbe),
            front: backDot < 0,
          };
        });
      });
    });
    return { sheet: sSheet, meta: sMeta };
  }

  /**
   * PB07: a skin's own celebration poses at every size a clip draws them. Whatever touches the grass
   * (boots, knees, belly) stands on the row of the boots.
   */
  bakeSignature(owner: SignatureSkin, poses: SignaturePoses) {
    const skin: LabSkinId = owner === "bear" ? "bear_9" : "human_10";
    addSignatureProps(owner === "bear" ? this.bearRig : this.humanRig, owner, this.materials);
    const warn: string[] = [];
    const own = new Map(poses.map(([id, pose, look]) => [id, { pose, look }]));
    const fullPxPerM = this.plainHead(() =>
      this.calibrateBakePxPerM(DEFAULT_CELL, DEFAULT_CELL / 2, DEFAULT_CELL - 26)
    );
    const { sheet, meta } = this.bakeStrikerCells({
      ids: poses.map(([id]) => id),
      heights: SIGNATURE_HEIGHTS,
      fullPxPerM,
      skins: [skin],
      place: (rig, _skin, id, _sole, pxPerM) => {
        this.applyPoseClampedToGround(rig, resolveStrikerFramePose("idle_0", skin).pose);
        const feet = this.plainBounds(rig, DEFAULT_CELL).maxY;
        const { pose, look } = own.get(id)!;
        this.applyPoseClampedToGround(rig, authoredToRigPose(pose));
        if (look) {
          const [pitch, yaw, roll] = look.map(THREE.MathUtils.degToRad) as [number, number, number];
          const world = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, "YXZ"));
          rig.bones.head.quaternion.copy(rig.bones.chest.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(world));
          rig.root.updateMatrixWorld(true);
        }
        rig.root.position.y += (this.plainBounds(rig, DEFAULT_CELL).maxY - feet) / pxPerM / Math.cos(PITCH_RAD);
        rig.root.updateMatrixWorld(true);
      },
      warn,
    });
    // A head turned on its own decides whether we see the face; such a body never shows its back squarely.
    for (const [key, cell] of Object.entries(meta) as [string, { front: boolean; showNumber: boolean }][]) {
      const look = own.get(key.split(":")[2]!)!.look;
      if (look) Object.assign(cell, { front: Math.abs(look[1]) > 90, showNumber: false });
    }
    return { w: sheet.width, rgba: uint8ArrayToBase64(sheet.data), meta, warn };
  }

  /** Isolated scene sheets. The shared atlas always bakes in its own session. */
  bakeScene(
    {
      keeper: authored,
      reuseKeeper = [],
      keeperBuckets = [96, 68, 56, 44, 36, 30],
      striker,
      reuse,
      heights,
    }: ScenePoses,
    keeperHexes: readonly string[]
  ) {
    const out: Record<string, unknown> = {};
    const fullPxPerM = this.plainHead(() =>
      this.calibrateBakePxPerM(DEFAULT_CELL, DEFAULT_CELL / 2, DEFAULT_CELL - 26)
    );
    const warn: string[] = [];
    const keeper: [string, AuthoredPoseDef, boolean][] = authored.map(([id, pose]) => [id, pose, false]);
    for (const id of reuseKeeper) {
      const frame = KEEPER_BAKE_SPECS.find((f) => f.id === id)!;
      const source = frame.source;
      const base = source.kind === "pixel_mirror" ? KEEPER_BAKE_SPECS.find((f) => f.id === source.of)!.source : source;
      if (base.kind !== "authored") throw new Error("Expected authored keeper frame " + id);
      keeper.push([id, base.pose, source.kind === "pixel_mirror"]);
    }
    if (!keeper.length || (!striker.length && !reuse.length) || !heights.length)
      throw new Error("Scene requires both sheets");
    // Keeper
    const M = { cellW: 176, cellH: 160, ax: 88, ay: 128 };
    const base = this.calibrateKeeperMasterPxPerM(144, 112, 72, 98);
    const kSheet = new PixelBuffer(keeper.length * M.cellW, keeperBuckets.length * M.cellH);
    const kMeta: Record<string, Record<string, unknown>> = {};
    const allowed = new Set<string>([...keeperHexes.map((h) => h.toUpperCase()), OPTION_A_OUTLINE_HEX]);
    keeperBuckets.forEach((bucket, row) => {
      const ppm = (base * bucket) / 96;
      this.configureOrthoCamera(M.cellW, M.cellH, M.ax, M.ay, ppm);
      const shot = () =>
        resolveIdGridToPixelBuffer(
          downsampleGbufByMode(this.renderRigToSupersampledGbuf(this.keeperRig, M.cellW, M.cellH), M.cellW, M.cellH),
          KEEPER_PALETTE_RAMPS
        );
      const readySpec = KEEPER_BAKE_SPECS.find((s) => s.id === "ready_0")!;
      if (readySpec.source.kind !== "authored") throw new Error("ready_0");
      this.applyPoseClampedToGround(this.keeperRig, authoredToRigPose(readySpec.source.pose));
      const feet = measureOpaqueBounds(shot()).maxY;
      keeper.forEach(([id, pose, mirror], i) => {
        this.applyPoseClampedToGround(this.keeperRig, authoredToRigPose(pose));
        const pb = measureOpaqueBounds(shot());
        this.keeperRig.root.position.y = (pb.maxY - feet) / ppm / Math.cos(PITCH_RAD);
        this.keeperRig.root.updateMatrixWorld(true);
        const buf = mirror ? flipPixelBufferHorizontal(shot()) : shot();
        cleanAndReapplyOutline(buf);
        this.assertStrictPalette(buf, allowed, `keeper:${bucket}:${id}`);
        const b = measureOpaqueBounds(buf);
        if (b.minX < 2 || b.minY < 2 || b.maxX > M.cellW - 3 || b.maxY > M.cellH - 3)
          warn.push(`clip keeper ${id} ${bucket}`);
        kSheet.blitFrom(buf, 0, 0, M.cellW, M.cellH, i * M.cellW, row * M.cellH);
        const pt = (o: THREE.Object3D) => {
          const v = this.projectObjectToCell(o, M.cellW, M.cellH);
          return [Math.round((mirror ? M.cellW - 1 - v.x : v.x) - M.ax), Math.round(v.y - M.ay)];
        };
        (kMeta[id] ??= {})[String(bucket)] = {
          rect: [i * M.cellW, row * M.cellH, M.cellW, M.cellH],
          bbox: [b.minX, b.minY, b.maxX, b.maxY],
          feet: feet + 1 - M.ay,
          gl: pt(this.keeperRig.gloveLProbe),
          gr: pt(this.keeperRig.gloveRProbe),
          head: pt(this.keeperRig.foreheadProbe),
        };
      });
    });
    out.keeper = { w: kSheet.width, rgba: uint8ArrayToBase64(kSheet.data), meta: { cell: M, frames: kMeta } };
    // Striker
    const own = new Map(striker);
    const { sheet: sSheet, meta: sMeta } = this.bakeStrikerCells({
      ids: [...reuse, ...striker.map(([id]) => id)],
      heights,
      fullPxPerM,
      skins: ["human_10", "bear_9"],
      place: (rig, skin, id, sole) => {
        const mine = own.get(id);
        const spec = mine ? null : strikerFrameSpec(id as StrikerBakeFrameId);
        const pose = mine ? authoredToRigPose(mine) : resolveStrikerFramePose(id as StrikerBakeFrameId, skin).pose;
        this.applyPoseClampedToGround(rig, pose);
        const shift = mine || spec!.ground ? sole - this.minSoleWorldY(rig) : 0;
        this.applyStrikerPose(rig, pose, undefined, shift);
      },
      warn,
    });
    out.striker = { w: sSheet.width, rgba: uint8ArrayToBase64(sSheet.data), meta: sMeta };
    out.warn = warn;
    return out;
  }

  dispose(): void {
    for (const rig of [this.humanRig, this.bearRig, this.keeperRig]) {
      for (const d of rig.disposables) d.dispose();
    }
    for (const mat of Object.values(this.materials)) mat.dispose();
    this.gradientMap.dispose();
    this.renderer.dispose();
  }
}

type ScenePoses = {
  reuseKeeper?: readonly OptionAKeeperFrameId[];
  keeperBuckets?: readonly number[];
  keeper: readonly (readonly [string, AuthoredPoseDef])[];
  striker: readonly (readonly [string, AuthoredPoseDef])[];
  reuse: readonly StrikerBakeFrameId[];
  heights: readonly number[];
};
const scenePoses: Record<number, ScenePoses | null> = { 13: poses13, 14: poses14, 15: poses15 };
window.__bakeMascot = (head) => {
  const session = new OptionABakerSession(head);
  try {
    return session.bakeMascot();
  } finally {
    session.dispose();
  }
};
window.__bakeSignature = (skin) => {
  const poses = SIGNATURE_POSES[skin];
  if (!poses) return null;
  const session = new OptionABakerSession(skin === "playmaker" || skin === "bear" ? null : skin);
  try {
    return session.bakeSignature(skin, poses);
  } finally {
    session.dispose();
  }
};
window.__bakeScene = (id, palette, head = null) => {
  const poses = scenePoses[id];
  if (!poses) return null;
  const session = new OptionABakerSession(head);
  try {
    return session.bakeScene(poses, palette);
  } finally {
    session.dispose();
  }
};

declare global {
  interface Window {
    __bakeScene: (id: number, palette: string[], head?: MascotHead | null) => unknown;
    __bakeMascot: (head: MascotHead) => unknown;
    __bakeSignature: (skin: SignatureSkin) => unknown;
    __optionABakerReady?: boolean;
    __bakeOptionA?: (keeperSampledHexes: string[]) => BakePayload;
  }
}

window.__bakeOptionA = (keeperSampledHexes: string[]) => {
  const statusEl = document.getElementById("status");
  if (statusEl) statusEl.textContent = "Baking Option A sheets...";
  const session = new OptionABakerSession();
  try {
    const result = session.runBake(keeperSampledHexes);
    if (statusEl) {
      statusEl.textContent = `Bake complete: striker=${result.strikerWidth}x${result.strikerHeight}, bear=${result.bearWidth}x${result.bearHeight}, keeper=${result.keeperWidth}x${result.keeperHeight}`;
    }
    return result;
  } finally {
    session.dispose();
  }
};
window.__optionABakerReady = true;
const statusEl = document.getElementById("status");
if (statusEl) statusEl.textContent = "Option A baker ready.";

import * as THREE from "three";
import {
  CAMERA_HEIGHT_M,
  FOCAL_LENGTH_PX,
  HORIZON_Y,
  NEAR_PLANE_M,
  VIEWPORT_HEIGHT,
  VIEWPORT_WIDTH,
  type BackViewCamera,
  type PitchPoint,
} from "@/engine/stage/pitchProjection";
import { PIXEL_FONT_7X9 } from "@/engine/stage/pixelArtFactory";
import { hexToRgb } from "@/engine/stage/stagePalette";
import {
  LAB_BONE_NAMES,
  evaluateGroundPosAtTime,
  evaluatePoseAtTime,
  type LabBoneName,
  type LabChoreographySample,
  type LabRigPose,
} from "./labChoreography";
import {
  LAB_LOGICAL_HEIGHT,
  LAB_LOGICAL_WIDTH,
  type LabSkinId,
} from "./types";

export const LAB_THREE_NEAR_M = NEAR_PLANE_M; // 0.5
export const LAB_THREE_FAR_M = 150;
export const LAB_THREE_FOV_DEG =
  (2 * Math.atan((VIEWPORT_HEIGHT * 0.5) / FOCAL_LENGTH_PX) * 180) / Math.PI;
export const LAB_THREE_VIEW_OFFSET_Y = VIEWPORT_HEIGHT * 0.5 - HORIZON_Y; // 4

// Exact Material IDs indexed into the 4x16 RGBA palette ramp texture
export const MAT_ID = {
  KIT_CORAL: 1,
  SHORTS_NAVY: 2,
  SKIN: 3,
  HAIR: 4,
  SOCK_WHITE: 5,
  BOOTS_DARK: 6,
  COLLAR_TRIM: 7,
  BEAR_FUR: 8,
  BEAR_MUZZLE: 9,
  BEAR_NOSE_CLAW: 10,
  NUMBER_INK: 11,
  NUMBER_OUTLINE: 12,
  SMEAR_RIBBON: 13,
  SOCK_CORAL: 14,
  KEEPER_GLOVE: 15,
} as const;

export type MatIdValue = (typeof MAT_ID)[keyof typeof MAT_ID];

/**
 * 64-bit indexed-color ramps: [shadow, mid, lit, rim] per material ID.
 * Row 0 unused; rows 1..15 correspond to MAT_ID.
 */
export const PALETTE_RAMPS: Readonly<Record<MatIdValue, readonly [string, string, string, string]>> = {
  [MAT_ID.KIT_CORAL]: ["#541A28", "#B42C1D", "#E84C3D", "#F49A6A"],
  [MAT_ID.SHORTS_NAVY]: ["#0E0E1A", "#1B1E3E", "#293A5F", "#476886"],
  [MAT_ID.SKIN]: ["#8E4D48", "#BF785B", "#D2B08C", "#E6DEC8"],
  [MAT_ID.HAIR]: ["#120D0D", "#231915", "#3A2B22", "#584838"],
  [MAT_ID.SOCK_WHITE]: ["#7B8296", "#BFC6CE", "#EAECEB", "#F9F9F6"],
  [MAT_ID.BOOTS_DARK]: ["#0B0B0E", "#1F222D", "#384047", "#5A656E"],
  [MAT_ID.COLLAR_TRIM]: ["#8A8E9E", "#DEDBC4", "#F4F2E8", "#FFFFFF"],
  // Grizzly bear warm brown fur ramp (#2A1A1C #4A2A22 #6E3F2A #94603A #B58A55 #D2B47E)
  [MAT_ID.BEAR_FUR]: ["#4A2A22", "#6E3F2A", "#94603A", "#D2B47E"],
  [MAT_ID.BEAR_MUZZLE]: ["#6E3F2A", "#94603A", "#B58A55", "#D2B47E"],
  [MAT_ID.BEAR_NOSE_CLAW]: ["#1A1014", "#2A1A1C", "#3E2826", "#5D423A"],
  [MAT_ID.NUMBER_INK]: ["#DFDCCA", "#F5F5EE", "#F9F9F6", "#FFFFFF"],
  [MAT_ID.NUMBER_OUTLINE]: ["#0E1528", "#0E1528", "#0E1528", "#16203A"],
  [MAT_ID.SMEAR_RIBBON]: ["#CF7842", "#E89852", "#DEDBC4", "#DEDBC4"],
  // Distinct twin hexes (1 LSB off KIT_CORAL) so socks recolor without ever receiving stripes
  [MAT_ID.SOCK_CORAL]: ["#541A29", "#B42C1E", "#E84C3E", "#F49A6B"],
  // Keeper gloves (sampled from keeper-frontview.png)
  [MAT_ID.KEEPER_GLOVE]: ["#9A5E3A", "#CC7F48", "#E49548", "#F2BF94"],
};

const RAMP_TEX_WIDTH = 4;
const RAMP_TEX_HEIGHT = 16;

/**
 * Creates a Three.js PerspectiveCamera with 0.00px drift against `projectPitch()`.
 */
export function createSyncedLabThreeCamera(): THREE.PerspectiveCamera {
  const cam = new THREE.PerspectiveCamera(
    LAB_THREE_FOV_DEG,
    VIEWPORT_WIDTH / VIEWPORT_HEIGHT,
    LAB_THREE_NEAR_M,
    LAB_THREE_FAR_M
  );
  cam.setViewOffset(
    VIEWPORT_WIDTH,
    VIEWPORT_HEIGHT,
    0,
    LAB_THREE_VIEW_OFFSET_Y,
    VIEWPORT_WIDTH,
    VIEWPORT_HEIGHT
  );
  cam.position.set(0, CAMERA_HEIGHT_M, 28.9);
  cam.lookAt(0, CAMERA_HEIGHT_M, 27.9);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  return cam;
}

export function syncLabThreeCamera(
  threeCam: THREE.PerspectiveCamera,
  stageCam: Pick<BackViewCamera, "camX" | "camY" | "camZ">
): void {
  threeCam.position.set(stageCam.camX, stageCam.camY, stageCam.camZ);
  threeCam.lookAt(stageCam.camX, stageCam.camY, stageCam.camZ - 1);
  threeCam.updateMatrixWorld(true);
}

/**
 * Projects a world point in pitch metres using the synced Three.js camera
 * to exact 640x360 pixel coordinates (used by diagnostics & unit tests).
 */
export function projectPointWithThreeCamera(
  point: PitchPoint,
  threeCam: THREE.PerspectiveCamera
): { readonly screenX: number; readonly screenY: number; readonly ndcZ: number } {
  const v = new THREE.Vector3(point.xM, point.yM, point.zM);
  v.project(threeCam);
  return {
    screenX: Math.round((v.x + 1) * 0.5 * VIEWPORT_WIDTH),
    screenY: Math.round((1 - v.y) * 0.5 * VIEWPORT_HEIGHT),
    ndcZ: v.z,
  };
}

// ============================================================================
// Procedural Lathe / Sphere Stylized Geometry Builders (ZERO BoxGeometry!)
// ============================================================================

function createTaperCapsuleGeometry(
  radiusBottom: number,
  radiusTop: number,
  height: number,
  radialSegments = 10,
  midBulge = 1.0
): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  const capBottom = Math.min(radiusBottom * 0.65, height * 0.22);
  const capTop = Math.min(radiusTop * 0.65, height * 0.22);
  const bodyStart = capBottom;
  const bodyEnd = Math.max(bodyStart + 0.01, height - capTop);

  // Bottom rounded cap (lathe axis is Y, starting at y=0)
  pts.push(new THREE.Vector2(0.001, 0));
  pts.push(new THREE.Vector2(radiusBottom * 0.68, capBottom * 0.28));
  pts.push(new THREE.Vector2(radiusBottom * 0.96, capBottom * 0.72));
  pts.push(new THREE.Vector2(radiusBottom, bodyStart));

  // Mid athletic profile
  const midY = (bodyStart + bodyEnd) * 0.5;
  const midR = (radiusBottom + radiusTop) * 0.5 * midBulge;
  pts.push(new THREE.Vector2(midR, midY));

  // Top rounded cap
  pts.push(new THREE.Vector2(radiusTop, bodyEnd));
  pts.push(new THREE.Vector2(radiusTop * 0.94, height - capTop * 0.68));
  pts.push(new THREE.Vector2(radiusTop * 0.62, height - capTop * 0.24));
  pts.push(new THREE.Vector2(0.001, height));

  const geom = new THREE.LatheGeometry(pts, radialSegments);
  geom.computeVertexNormals();
  return geom;
}

function createBootGeometry(scale = 1.0): THREE.LatheGeometry {
  // Sculpted stylized 1.25x arcade cleat oriented along -Z (pointing toward goal)
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.055 * scale, 0.02 * scale),
    new THREE.Vector2(0.072 * scale, 0.08 * scale),
    new THREE.Vector2(0.075 * scale, 0.16 * scale),
    new THREE.Vector2(0.068 * scale, 0.24 * scale),
    new THREE.Vector2(0.048 * scale, 0.29 * scale),
    new THREE.Vector2(0.001, 0.31 * scale),
  ];
  const geom = new THREE.LatheGeometry(pts, 10);
  // Rotate so length runs from heel (+Z) toward toe (-Z) and flatten sole slightly
  geom.rotateX(-Math.PI / 2);
  geom.scale(1.0, 0.72, 1.0);
  geom.translate(0, -0.025 * scale, 0.07 * scale);
  geom.computeVertexNormals();
  return geom;
}

function createFurTuftGeometry(width: number, length: number): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(width, length * 0.22),
    new THREE.Vector2(width * 0.7, length * 0.62),
    new THREE.Vector2(0.001, length),
  ];
  const geom = new THREE.LatheGeometry(pts, 7);
  geom.computeVertexNormals();
  return geom;
}

// ============================================================================
// Indexed-Color G-Buffer Toon Materials + 17x11 Back-Number Decal Texture
// ============================================================================

export function buildGradientMap(): THREE.DataTexture {
  const data = new Uint8Array([
    0, 0, 0, 255,
    128, 128, 128, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildPaletteRampTexture(): THREE.DataTexture {
  const data = new Uint8Array(RAMP_TEX_WIDTH * RAMP_TEX_HEIGHT * 4);
  for (const [idStr, ramp] of Object.entries(PALETTE_RAMPS)) {
    const id = Number(idStr);
    for (let col = 0; col < 4; col += 1) {
      const rgb = hexToRgb(ramp[col]!);
      const idx = (id * RAMP_TEX_WIDTH + col) * 4;
      data[idx] = rgb.r;
      data[idx + 1] = rgb.g;
      data[idx + 2] = rgb.b;
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(
    data,
    RAMP_TEX_WIDTH,
    RAMP_TEX_HEIGHT,
    THREE.RGBAFormat
  );
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createIndexedToonMaterial(
  matId: MatIdValue,
  gradientMap: THREE.DataTexture
): THREE.MeshToonMaterial {
  const mat = new THREE.MeshToonMaterial({
    color: 0xffffff,
    gradientMap,
  });
  mat.customProgramCacheKey = () => "krillion_lab_gbuf_toon_v1";
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uMatId = { value: matId };
    shader.fragmentShader =
      `uniform float uMatId;\n` +
      shader.fragmentShader.replace(
        "#include <dithering_fragment>",
        `
        float krRaw = clamp(reflectedLight.directDiffuse.r, 0.0, 1.0);
        float krBand = krRaw < 0.25 ? 0.0 : (krRaw < 0.75 ? 1.0 : 2.0);
        gl_FragColor = vec4(uMatId / 255.0, krBand / 255.0, 0.0, 1.0);
        `
      );
  };
  return mat;
}

/**
 * Builds a crisp 17x11 pixel-bitmap texture in G-buffer ID-space for `#10` or `#9`
 * directly from PIXEL_FONT_7X9 (with 1px NUMBER_OUTLINE border around ink).
 */
function buildBackNumberIdTexture(digits: string): THREE.DataTexture {
  const w = 17;
  const h = 11;
  const clean = digits.replace(/[^0-9]/g, "").slice(0, 2);
  const digitW = 7;
  const digitH = 9;
  const gap = 1;
  const totalW = clean.length * digitW + Math.max(0, clean.length - 1) * gap;
  const offsetX = Math.floor((w - totalW) / 2);
  const offsetY = 1;

  const mask = new Uint8Array(w * h);
  for (let i = 0; i < clean.length; i += 1) {
    const glyph = PIXEL_FONT_7X9[clean[i] ?? "0"];
    if (!glyph) continue;
    const ox = offsetX + i * (digitW + gap);
    for (let gy = 0; gy < digitH; gy += 1) {
      const row = glyph[gy]!;
      for (let gx = 0; gx < digitW; gx += 1) {
        if (row[gx] === "#") {
          const px = ox + gx;
          const py = offsetY + gy;
          if (px >= 0 && px < w && py >= 0 && py < h) {
            mask[py * w + px] = 1;
          }
        }
      }
    }
  }

  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    // Flip Y for DataTexture (row 0 = bottom in WebGL UV space)
    const dstRow = h - 1 - y;
    for (let x = 0; x < w; x += 1) {
      const idx = (dstRow * w + x) * 4;
      if (mask[y * w + x] === 1) {
        data[idx] = MAT_ID.NUMBER_INK;
        data[idx + 1] = 2; // lit band
        data[idx + 2] = 0;
        data[idx + 3] = 255;
        continue;
      }
      let touchesInk = false;
      for (let ny = -1; ny <= 1 && !touchesInk; ny += 1) {
        for (let nx = -1; nx <= 1; nx += 1) {
          const tx = x + nx;
          const ty = y + ny;
          if (tx >= 0 && tx < w && ty >= 0 && ty < h && mask[ty * w + tx] === 1) {
            touchesInk = true;
            break;
          }
        }
      }
      if (touchesInk) {
        data[idx] = MAT_ID.NUMBER_OUTLINE;
        data[idx + 1] = 0;
        data[idx + 2] = 0;
        data[idx + 3] = 255;
      }
    }
  }

  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// ============================================================================
// Post-Pass Indexed-Color + 1px Outer Outline + Inner Depth Line + Light Rim
// ============================================================================

const POST_PASS_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const POST_PASS_FRAGMENT = /* glsl */ `
precision highp float;

uniform sampler2D tGbuf;
uniform sampler2D tDepth;
uniform sampler2D tRamp;
uniform vec2 uTexel;
uniform float uNear;
uniform float uFar;
uniform float uImpactFlash;

varying vec2 vUv;

float linearizeDepth(float d) {
  float zNdc = d * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / (uFar + uNear - zNdc * (uFar - uNear));
}

vec3 sampleRamp(float matId, float band) {
  float u = (clamp(band, 0.0, 3.0) + 0.5) / 4.0;
  float v = (clamp(matId, 0.0, 15.0) + 0.5) / 16.0;
  return texture2D(tRamp, vec2(u, v)).rgb;
}

bool isDecalOrSmear(float matId) {
  return matId >= 10.5;
}

void main() {
  vec4 c = texture2D(tGbuf, vUv);

  vec2 uvN = vUv + vec2(0.0, uTexel.y);
  vec2 uvS = vUv - vec2(0.0, uTexel.y);
  vec2 uvE = vUv + vec2(uTexel.x, 0.0);
  vec2 uvW = vUv - vec2(uTexel.x, 0.0);

  vec4 n = texture2D(tGbuf, uvN);
  vec4 s = texture2D(tGbuf, uvS);
  vec4 e = texture2D(tGbuf, uvE);
  vec4 w = texture2D(tGbuf, uvW);

  // 1. Exact 1px crisp dark navy outer silhouette outline (#0E1528)
  if (c.a < 0.5) {
    float neighborAlpha = max(max(n.a, s.a), max(e.a, w.a));
    if (neighborAlpha > 0.5) {
      gl_FragColor = vec4(14.0 / 255.0, 21.0 / 255.0, 40.0 / 255.0, 1.0);
      return;
    }
    gl_FragColor = vec4(0.0);
    return;
  }

  float matId = floor(c.r * 255.0 + 0.5);
  float band = floor(c.g * 255.0 + 0.5);

  // Optional 2-tone anime impact frame override on bicycle smash
  if (uImpactFlash > 0.5) {
    if (band >= 1.5 || w.a < 0.5 || n.a < 0.5) {
      gl_FragColor = vec4(250.0 / 255.0, 250.0 / 255.0, 224.0 / 255.0, 1.0);
    } else {
      gl_FragColor = vec4(14.0 / 255.0, 21.0 / 255.0, 40.0 / 255.0, 1.0);
    }
    return;
  }

  // 2. Inner depth line: >= 0.10m closer neighbor with a different material ID -> own shadow band
  if (!isDecalOrSmear(matId)) {
    float dc = linearizeDepth(texture2D(tDepth, vUv).r);
    float idN = floor(n.r * 255.0 + 0.5);
    float idS = floor(s.r * 255.0 + 0.5);
    float idE = floor(e.r * 255.0 + 0.5);
    float idW = floor(w.r * 255.0 + 0.5);

    bool innerEdge = false;
    if (n.a > 0.5 && !isDecalOrSmear(idN) && abs(idN - matId) > 0.5) {
      if ((dc - linearizeDepth(texture2D(tDepth, uvN).r)) >= 0.10) innerEdge = true;
    }
    if (!innerEdge && s.a > 0.5 && !isDecalOrSmear(idS) && abs(idS - matId) > 0.5) {
      if ((dc - linearizeDepth(texture2D(tDepth, uvS).r)) >= 0.10) innerEdge = true;
    }
    if (!innerEdge && e.a > 0.5 && !isDecalOrSmear(idE) && abs(idE - matId) > 0.5) {
      if ((dc - linearizeDepth(texture2D(tDepth, uvE).r)) >= 0.10) innerEdge = true;
    }
    if (!innerEdge && w.a > 0.5 && !isDecalOrSmear(idW) && abs(idW - matId) > 0.5) {
      if ((dc - linearizeDepth(texture2D(tDepth, uvW).r)) >= 0.10) innerEdge = true;
    }
    if (innerEdge) {
      gl_FragColor = vec4(sampleRamp(matId, 0.0), 1.0);
      return;
    }
  }

  // 3. Light-side rim: band == 2 and left (-x) or top (+y in UV) neighbor is transparent
  if (band >= 1.5 && !isDecalOrSmear(matId) && (w.a < 0.5 || n.a < 0.5)) {
    gl_FragColor = vec4(sampleRamp(matId, 3.0), 1.0);
    return;
  }

  // 4. Exact indexed palette lookup
  gl_FragColor = vec4(sampleRamp(matId, band), 1.0);
}
`;

// ============================================================================
// 14-Bone Stylized Character Rig Builder (Human #10 & Grizzly Bear #9)
// ============================================================================

export interface CharacterRigInstance {
  readonly skin: LabSkinId;
  readonly root: THREE.Group;
  readonly bones: Readonly<Record<LabBoneName, THREE.Group>>;
  readonly crownProbe: THREE.Object3D;
  readonly foreheadProbe: THREE.Object3D;
  readonly chestBackProbe: THREE.Object3D;
  readonly chestBackTopProbe: THREE.Object3D;
  readonly bootStrikeProbe: THREE.Object3D;
  readonly leftBootStrikeProbe: THREE.Object3D;
  readonly leftSoleProbe: THREE.Object3D;
  readonly rightSoleProbe: THREE.Object3D;
  readonly gloveLProbe: THREE.Object3D;
  readonly gloveRProbe: THREE.Object3D;
  /** Torso (spine + chest) jersey meshes: the shirt back the number decal lives on. */
  readonly torsoJerseyMeshes: readonly THREE.Mesh[];
  readonly pelvisRestY: number;
  readonly thighLength: number;
  readonly shinLength: number;
  readonly disposables: Array<{ dispose(): void }>;
}

export interface BuildCharacterRigOptions {
  /** Use distinct SOCK_CORAL mat ID on sock trim torus (required for Option A bake). */
  readonly useSockCoralMat?: boolean;
  /** Include 3D back-number decal mesh (true for lab Option B; false for Option A bake). */
  readonly includeBackNumberDecal?: boolean;
  /** Add padded goalkeeper glove spheres + long sleeves (baker-only keeper sheet). */
  readonly isKeeper?: boolean;
  /**
   * Option A bear silhouette (baker-only): smooth 20-segment surfaces, sleeves that cover the
   * shoulder joints, a fur neck instead of the shoulder hump, no fur-tuft spikes and the tail
   * tucked inside the shorts. The lab's Option B bear keeps the original geometry.
   */
  readonly cleanBearSilhouette?: boolean;
}

export function buildCharacterRig(
  skin: LabSkinId,
  materials: Readonly<Record<MatIdValue, THREE.MeshToonMaterial>>,
  options: BuildCharacterRigOptions = {}
): CharacterRigInstance {
  const isBear = skin === "bear_9";
  const isKeeper = options.isKeeper === true;
  const useSockCoralMat = options.useSockCoralMat === true;
  const includeBackNumberDecal = options.includeBackNumberDecal !== false;
  const cleanBear = isBear && options.cleanBearSilhouette === true;
  /** Radial / sphere segment count: doubled for the clean bear so silhouettes stay round at bake size. */
  const seg = (n: number): number => (cleanBear ? n * 2 : n);
  const disposables: Array<{ dispose(): void }> = [];

  const track = <T extends { dispose(): void }>(obj: T): T => {
    disposables.push(obj);
    return obj;
  };

  const addMesh = (
    parent: THREE.Object3D,
    geom: THREE.BufferGeometry,
    mat: THREE.Material,
    pos?: readonly [number, number, number],
    rot?: readonly [number, number, number],
    scale?: readonly [number, number, number]
  ): THREE.Mesh => {
    track(geom);
    const m = new THREE.Mesh(geom, mat);
    if (pos) m.position.set(pos[0], pos[1], pos[2]);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    if (scale) m.scale.set(scale[0], scale[1], scale[2]);
    parent.add(m);
    return m;
  };

  const root = new THREE.Group();
  const bones = {} as Record<LabBoneName, THREE.Group>;
  for (const name of LAB_BONE_NAMES) {
    const g = new THREE.Group();
    g.name = name;
    bones[name] = g;
  }

  // Rest geometry calibrated for 1.85m standing height (96px at 7.7m!)
  const pelvisRestY = 0.95;
  const thighLength = 0.43;
  const shinLength = 0.41;

  bones.pelvis.position.set(0, pelvisRestY, 0);
  root.add(bones.pelvis);

  bones.spine.position.set(0, 0.13, 0);
  bones.pelvis.add(bones.spine);

  bones.chest.position.set(0, 0.21, 0);
  bones.spine.add(bones.chest);

  bones.head.position.set(0, isBear ? 0.25 : 0.26, 0);
  bones.chest.add(bones.head);

  const shoulderX = isBear ? 0.26 : 0.21;
  bones.upperArmL.position.set(-shoulderX, 0.19, 0);
  bones.upperArmR.position.set(shoulderX, 0.19, 0);
  bones.chest.add(bones.upperArmL, bones.upperArmR);

  const upperArmLen = isBear ? 0.27 : 0.28;
  bones.foreArmL.position.set(0, -upperArmLen, 0);
  bones.foreArmR.position.set(0, -upperArmLen, 0);
  bones.upperArmL.add(bones.foreArmL);
  bones.upperArmR.add(bones.foreArmR);

  const hipX = isBear ? 0.13 : 0.105;
  bones.thighL.position.set(-hipX, -0.04, 0);
  bones.thighR.position.set(hipX, -0.04, 0);
  bones.pelvis.add(bones.thighL, bones.thighR);

  bones.shinL.position.set(0, -thighLength, 0);
  bones.shinR.position.set(0, -thighLength, 0);
  bones.thighL.add(bones.shinL);
  bones.thighR.add(bones.shinR);

  bones.footL.position.set(0, -shinLength, 0);
  bones.footR.position.set(0, -shinLength, 0);
  bones.shinL.add(bones.footL);
  bones.shinR.add(bones.footR);

  // Materials shorthand
  const mKit = materials[MAT_ID.KIT_CORAL];
  const mSockTrim = useSockCoralMat ? materials[MAT_ID.SOCK_CORAL] : mKit;
  const mShorts = materials[MAT_ID.SHORTS_NAVY];
  const mSkin = isBear ? materials[MAT_ID.BEAR_FUR] : materials[MAT_ID.SKIN];
  const mHair = materials[MAT_ID.HAIR];
  const mSock = materials[MAT_ID.SOCK_WHITE];
  const mBoot = materials[MAT_ID.BOOTS_DARK];
  const mCollar = materials[MAT_ID.COLLAR_TRIM];
  const mFur = materials[MAT_ID.BEAR_FUR];
  const mMuzzle = materials[MAT_ID.BEAR_MUZZLE];
  const mClaw = materials[MAT_ID.BEAR_NOSE_CLAW];
  const mGlove = materials[MAT_ID.KEEPER_GLOVE];

  // --- PELVIS / SHORTS ---
  addMesh(
    bones.pelvis,
    createTaperCapsuleGeometry(isBear ? 0.19 : 0.155, isBear ? 0.21 : 0.145, 0.2, seg(10), 1.05),
    mShorts,
    [0, -0.08, 0],
    undefined,
    [1.1, 1.0, isBear ? 0.95 : 0.82]
  );

  // Stubby round bear tail on back of pelvis (+Z). The clean bear tucks it inside the shorts.
  if (isBear && !cleanBear) {
    addMesh(
      bones.pelvis,
      new THREE.SphereGeometry(0.065, 10, 8),
      mFur,
      [0, -0.01, 0.19]
    );
  }

  // --- SPINE / LOWER JERSEY ---
  // Clean bear: one continuous barrel (chest bottom >= spine top) so no stacked shading bands.
  const torsoJerseyMeshes: THREE.Mesh[] = [];
  torsoJerseyMeshes.push(addMesh(
    bones.spine,
    cleanBear
      ? createTaperCapsuleGeometry(0.2, 0.236, 0.31, seg(10), 1.0)
      : createTaperCapsuleGeometry(isBear ? 0.19 : 0.135, isBear ? 0.23 : 0.165, 0.24, 10, 1.04),
    mKit,
    [0, -0.03, 0],
    undefined,
    [1.08, 1.0, isBear ? 0.94 : 0.78]
  ));

  // --- CHEST / V-TORSO OR BARREL BEAR TORSO ---
  torsoJerseyMeshes.push(addMesh(
    bones.chest,
    cleanBear
      ? createTaperCapsuleGeometry(0.235, 0.24, 0.28, seg(10), 1.02)
      : createTaperCapsuleGeometry(isBear ? 0.21 : 0.155, isBear ? 0.245 : 0.205, 0.28, 10, 1.06),
    mKit,
    [0, -0.04, 0],
    undefined,
    [1.12, 1.0, isBear ? 0.92 : 0.74]
  ));

  // Neck collar torus
  addMesh(
    bones.chest,
    new THREE.TorusGeometry(isBear ? 0.125 : 0.095, 0.022, seg(6), seg(12)),
    mCollar,
    [0, 0.235, 0],
    [Math.PI / 2, 0, 0]
  );

  // Clean bear: a readable fur neck rising through the collar into the head (replaces the hump).
  if (cleanBear) {
    addMesh(bones.chest, createTaperCapsuleGeometry(0.1, 0.095, 0.16, seg(10)), mFur, [0, 0.17, 0.0]);
  }

  // Bear broad furry shoulder hump + 2 shoulder tufts
  if (isBear && !cleanBear) {
    addMesh(
      bones.chest,
      new THREE.SphereGeometry(0.18, 10, 8),
      mFur,
      [0, 0.22, 0.04],
      undefined,
      [1.32, 0.72, 0.95]
    );
    // Shoulder hump fur tufts (2 of 6)
    addMesh(
      bones.chest,
      createFurTuftGeometry(0.032, 0.085),
      mFur,
      [-0.2, 0.26, 0.08],
      [0.35, 0, 0.65]
    );
    addMesh(
      bones.chest,
      createFurTuftGeometry(0.032, 0.085),
      mFur,
      [0.2, 0.26, 0.08],
      [0.35, 0, -0.65]
    );
  }

  // --- CRISP 17x11 PIXEL-BITMAP BACK NUMBER PLANE (#10 human / #9 bear) ---
  if (includeBackNumberDecal) {
    const numTex = track(buildBackNumberIdTexture(isBear ? "9" : "10"));
    const numMat = track(
      new THREE.MeshBasicMaterial({
        map: numTex,
        alphaTest: 0.5,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      })
    );
    // 17x11 px at ~51.948 px/m => ~0.33m x 0.21m; bear #9 sits 2px (~0.04m) lower!
    addMesh(
      bones.chest,
      new THREE.PlaneGeometry(0.32, 0.205),
      numMat,
      [0, isBear ? 0.035 : 0.075, isBear ? 0.225 : 0.158]
    );
  }

  // --- HEAD ---
  if (!isBear) {
    // Athletic cartoon head (~1/6.5 body height = 0.28m)
    addMesh(
      bones.head,
      createTaperCapsuleGeometry(0.048, 0.052, 0.08, 8),
      mSkin,
      [0, -0.02, 0]
    );
    addMesh(
      bones.head,
      new THREE.SphereGeometry(0.132, 12, 10),
      mSkin,
      [0, 0.145, 0],
      undefined,
      [0.95, 1.08, 0.96]
    );
    // Stylized sculpted hair clumps (back & crown silhouette, not a bald sphere!)
    addMesh(
      bones.head,
      new THREE.SphereGeometry(0.138, 12, 10),
      mHair,
      [0, 0.175, 0.025],
      undefined,
      [0.98, 0.96, 1.02]
    );
    addMesh(
      bones.head,
      new THREE.SphereGeometry(0.085, 10, 8),
      mHair,
      [-0.065, 0.22, 0.03],
      undefined,
      [1.0, 0.82, 1.1]
    );
    addMesh(
      bones.head,
      new THREE.SphereGeometry(0.085, 10, 8),
      mHair,
      [0.065, 0.215, 0.02],
      undefined,
      [1.0, 0.82, 1.1]
    );
    addMesh(
      bones.head,
      createFurTuftGeometry(0.052, 0.1),
      mHair,
      [0.02, 0.255, -0.02],
      [-0.5, 0, -0.35]
    );
    // Ears
    addMesh(bones.head, new THREE.SphereGeometry(0.03, 8, 6), mSkin, [-0.125, 0.14, 0]);
    addMesh(bones.head, new THREE.SphereGeometry(0.03, 8, 6), mSkin, [0.125, 0.14, 0]);
  } else {
    // Grizzly Bear head: furry skull, rounded muzzle + dark nose, round ears with inner disc.
    // The clean bear's head sits 0.03 m higher so the fur neck reads between collar and skull.
    const headLift = cleanBear ? 0.03 : 0;
    addMesh(
      bones.head,
      new THREE.SphereGeometry(0.155, seg(12), seg(10)),
      mFur,
      [0, 0.14 + headLift, 0],
      undefined,
      [1.08, 0.98, 1.04]
    );
    // Rounded muzzle pointing forward (-Z)
    addMesh(
      bones.head,
      new THREE.SphereGeometry(0.078, seg(10), seg(8)),
      mMuzzle,
      [0, 0.1 + headLift, -0.135],
      undefined,
      [1.08, 0.85, 1.05]
    );
    // Dark bear nose
    addMesh(
      bones.head,
      new THREE.SphereGeometry(0.034, 8, 6),
      mClaw,
      [0, 0.122 + headLift, -0.205],
      undefined,
      [1.2, 0.85, 0.9]
    );
    // Left & Right round bear ears + lighter inner ear discs
    for (const side of [-1, 1] as const) {
      addMesh(
        bones.head,
        new THREE.SphereGeometry(0.058, seg(10), seg(8)),
        mFur,
        [side * 0.135, 0.265 + headLift, 0.01],
        undefined,
        [1.0, 1.0, 0.65]
      );
      addMesh(
        bones.head,
        new THREE.SphereGeometry(0.034, 8, 6),
        mMuzzle,
        [side * 0.135, 0.265 + headLift, -0.022],
        undefined,
        [1.0, 1.0, 0.45]
      );
    }
  }

  // --- ARMS (Upper Arm + Sleeve + Elbow Joint + Forearm + Stylized 1.25x Hand/Paw) ---
  for (const side of [-1, 1] as const) {
    const upper = side < 0 ? bones.upperArmL : bones.upperArmR;
    const fore = side < 0 ? bones.foreArmL : bones.foreArmR;

    // Shoulder cap & jersey sleeve
    addMesh(
      upper,
      new THREE.SphereGeometry(isBear ? 0.095 : 0.075, seg(10), seg(8)),
      mKit,
      [0, 0, 0]
    );
    // Clean bear: a longer sleeve whose top radius matches the shoulder cap (no fur joint ball
    // pokes through) and whose cuff stays wider than the fur bicep under it.
    addMesh(
      upper,
      cleanBear
        ? createTaperCapsuleGeometry(0.084, 0.095, 0.21, seg(10))
        : createTaperCapsuleGeometry(isBear ? 0.075 : 0.056, isBear ? 0.09 : 0.072, 0.16, 10),
      mKit,
      cleanBear ? [0, -0.2, 0] : [0, -0.15, 0]
    );
    // Lower bicep (skin or bear fur; long-sleeve kit for goalkeeper)
    addMesh(
      upper,
      createTaperCapsuleGeometry(isBear ? 0.068 : 0.048, isBear ? 0.074 : 0.054, 0.15, seg(10)),
      isKeeper ? mKit : mSkin,
      [0, -upperArmLen, 0]
    );
    // Elbow joint cap
    addMesh(
      fore,
      new THREE.SphereGeometry(cleanBear ? 0.062 : isBear ? 0.066 : 0.047, seg(10), seg(8)),
      isKeeper ? mKit : mSkin,
      [0, 0, 0]
    );
    // Bear elbow fur tufts (2 of 6)
    if (isBear && !cleanBear) {
      addMesh(
        fore,
        createFurTuftGeometry(0.026, 0.072),
        mFur,
        [side * 0.055, -0.02, 0.04],
        [0.4, 0, -side * 0.8]
      );
    }
    // Forearm
    const foreLen = isBear ? 0.23 : 0.24;
    addMesh(
      fore,
      createTaperCapsuleGeometry(isBear ? 0.056 : 0.04, cleanBear ? 0.062 : isBear ? 0.066 : 0.048, foreLen, seg(10)),
      isKeeper ? mKit : mSkin,
      [0, -foreLen, 0]
    );
    // Stylized 1.25x hand / bear paw / goalkeeper padded glove
    const handY = -foreLen - 0.04;
    addMesh(
      fore,
      new THREE.SphereGeometry(isKeeper ? 0.085 : isBear ? 0.072 : 0.056, seg(10), seg(8)),
      isKeeper ? mGlove : mSkin,
      [0, handY, -0.01],
      undefined,
      isKeeper ? [1.18, 1.28, 0.92] : [1.05, 1.15, 0.85]
    );
    if (isBear && !cleanBear) {
      for (const cIdx of [-1, 0, 1] as const) {
        addMesh(
          fore,
          createFurTuftGeometry(0.012, 0.042),
          mClaw,
          [cIdx * 0.024, handY - 0.055, -0.028],
          [Math.PI, 0, 0]
        );
      }
    }
  }

  // --- LEGS (Shorts Leg + Thigh + Knee + Calf + Sock Band + Stylized 1.25x Cleats) ---
  for (const side of [-1, 1] as const) {
    const thigh = side < 0 ? bones.thighL : bones.thighR;
    const shin = side < 0 ? bones.shinL : bones.shinR;
    const foot = side < 0 ? bones.footL : bones.footR;

    // Hip joint & shorts cuff
    addMesh(
      thigh,
      new THREE.SphereGeometry(isBear ? 0.115 : 0.095, seg(10), seg(8)),
      mShorts,
      [0, 0, 0]
    );
    addMesh(
      thigh,
      createTaperCapsuleGeometry(isBear ? 0.105 : 0.086, isBear ? 0.115 : 0.096, 0.24, seg(10)),
      mShorts,
      [0, -0.23, 0]
    );
    // Lower thigh (skin / bear fur)
    addMesh(
      thigh,
      createTaperCapsuleGeometry(isBear ? 0.082 : 0.065, isBear ? 0.096 : 0.078, 0.22, seg(10)),
      mSkin,
      [0, -thighLength, 0]
    );
    // Knee cap
    addMesh(
      shin,
      new THREE.SphereGeometry(isBear ? 0.08 : 0.063, seg(10), seg(8)),
      mSkin,
      [0, 0, 0]
    );
    // Upper calf (skin / bear fur) + sock
    addMesh(
      shin,
      createTaperCapsuleGeometry(isBear ? 0.075 : 0.06, isBear ? 0.082 : 0.065, 0.12, seg(10)),
      mSkin,
      [0, -0.11, 0]
    );
    // Sock coral-trim band torus (uses distinct SOCK_CORAL twin during Option A bake)
    addMesh(
      shin,
      new THREE.TorusGeometry(isBear ? 0.076 : 0.062, 0.016, seg(6), seg(12)),
      mSockTrim,
      [0, -0.115, 0],
      [Math.PI / 2, 0, 0]
    );
    // White athletic sock calf
    addMesh(
      shin,
      createTaperCapsuleGeometry(isBear ? 0.06 : 0.048, isBear ? 0.076 : 0.064, 0.31, seg(10), 1.08),
      mSock,
      [0, -shinLength, 0]
    );
    // Bear calf fur tufts (2 of 6)
    if (isBear && !cleanBear) {
      addMesh(
        shin,
        createFurTuftGeometry(0.028, 0.075),
        mFur,
        [side * 0.068, -0.08, 0.045],
        [0.45, 0, -side * 0.7]
      );
    }
    // Ankle joint cap & 1.25x stylized boot
    addMesh(
      foot,
      new THREE.SphereGeometry(isBear ? 0.06 : 0.05, seg(10), seg(8)),
      mBoot,
      [0, -0.01, 0]
    );
    addMesh(
      foot,
      createBootGeometry(isBear ? 1.32 : 1.22),
      mBoot,
      [0, -0.015, 0]
    );
  }

  // Diagnostic & IK measurement probes
  const crownProbe = new THREE.Object3D();
  crownProbe.position.set(0, isBear ? 0.30 : 0.295, 0);
  bones.head.add(crownProbe);

  const foreheadProbe = new THREE.Object3D();
  foreheadProbe.position.set(0, 0.19, -0.13);
  bones.head.add(foreheadProbe);

  const chestBackProbe = new THREE.Object3D();
  chestBackProbe.position.set(0, isBear ? 0.035 : 0.075, isBear ? 0.225 : 0.158);
  bones.chest.add(chestBackProbe);

  const chestBackTopProbe = new THREE.Object3D();
  // Anchored so idle_0 ny lands at ay - 82 (human) / ay - 83 (bear)
  chestBackTopProbe.position.set(0, isBear ? 0.155 : 0.145, isBear ? 0.225 : 0.158);
  bones.chest.add(chestBackTopProbe);

  const bootStrikeProbe = new THREE.Object3D();
  bootStrikeProbe.position.set(0, -0.04, -0.12);
  bones.footR.add(bootStrikeProbe);

  const leftBootStrikeProbe = new THREE.Object3D();
  leftBootStrikeProbe.position.set(0, -0.04, -0.12);
  bones.footL.add(leftBootStrikeProbe);

  const leftSoleProbe = new THREE.Object3D();
  leftSoleProbe.position.set(0, -0.07, 0);
  bones.footL.add(leftSoleProbe);

  const rightSoleProbe = new THREE.Object3D();
  rightSoleProbe.position.set(0, -0.07, 0);
  bones.footR.add(rightSoleProbe);

  const gloveLProbe = new THREE.Object3D();
  gloveLProbe.position.set(0, -(isBear ? 0.23 : 0.24) - 0.04, -0.01);
  bones.foreArmL.add(gloveLProbe);

  const gloveRProbe = new THREE.Object3D();
  gloveRProbe.position.set(0, -(isBear ? 0.23 : 0.24) - 0.04, -0.01);
  bones.foreArmR.add(gloveRProbe);

  return {
    skin,
    root,
    bones,
    crownProbe,
    foreheadProbe,
    chestBackProbe,
    chestBackTopProbe,
    bootStrikeProbe,
    leftBootStrikeProbe,
    leftSoleProbe,
    rightSoleProbe,
    gloveLProbe,
    gloveRProbe,
    torsoJerseyMeshes,
    pelvisRestY,
    thighLength,
    shinLength,
    disposables,
  };
}

// ============================================================================
// Curved 3D Smear Ribbon (Rendered in G-Buffer pass with matId = 13)
// ============================================================================

const SMEAR_SEGMENTS = 7;

interface SmearRibbonMesh {
  readonly mesh: THREE.Mesh;
  readonly geometry: THREE.BufferGeometry;
  readonly material: THREE.ShaderMaterial;
  readonly positions: Float32Array;
}

function createSmearRibbonMesh(): SmearRibbonMesh {
  const vertexCount = SMEAR_SEGMENTS * 2;
  const positions = new Float32Array(vertexCount * 3);
  const bands = new Float32Array(vertexCount);
  const indices: number[] = [];

  for (let i = 0; i < SMEAR_SEGMENTS; i += 1) {
    const u = i / (SMEAR_SEGMENTS - 1); // 0 = boot tip, 1 = tail
    const band = u < 0.35 ? 2.0 : u < 0.7 ? 1.0 : 0.0;
    bands[i * 2] = band;
    bands[i * 2 + 1] = band;
    if (i < SMEAR_SEGMENTS - 1) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aBand", new THREE.BufferAttribute(bands, 1));
  geometry.setIndex(indices);

  const material = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    depthTest: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute float aBand;
      varying float vBand;
      void main() {
        vBand = aBand;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying float vBand;
      void main() {
        gl_FragColor = vec4(${MAT_ID.SMEAR_RIBBON}.0 / 255.0, floor(vBand + 0.5) / 255.0, 0.0, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.visible = false;
  mesh.frustumCulled = false;
  return { mesh, geometry, material, positions };
}

// ============================================================================
// Analytic 2-Bone IK Snap for Kicking Right Leg (within < 0.03m of ball!)
// ============================================================================

const _vHip = new THREE.Vector3();
const _vTarget = new THREE.Vector3();
const _vToTarget = new THREE.Vector3();
const _vDir = new THREE.Vector3();
const _vPole = new THREE.Vector3();
const _vBend = new THREE.Vector3();
const _vThighDirW = new THREE.Vector3();
const _vKneeW = new THREE.Vector3();
const _vShinDirW = new THREE.Vector3();
const _vLocalDir = new THREE.Vector3();
const _vDown = new THREE.Vector3(0, -1, 0);
const _qParentWorld = new THREE.Quaternion();
const _qParentInv = new THREE.Quaternion();
const _qTargetLocal = new THREE.Quaternion();

export function applyRigPoseWithIk(
  rig: CharacterRigInstance,
  pose: LabRigPose,
  groundX: number,
  groundZ: number,
  action: "curler" | "bicycle"
): void {
  rig.root.position.set(groundX, 0, groundZ);
  rig.bones.pelvis.position.set(0, rig.pelvisRestY + pose.pelvisDy, 0);

  for (const name of LAB_BONE_NAMES) {
    const q = pose.rotations[name];
    rig.bones[name].quaternion.set(q[0], q[1], q[2], q[3]);
  }
  rig.root.updateMatrixWorld(true);

  if (pose.ikWeight <= 0.001 || !pose.ikTarget) {
    return;
  }

  const L1 = rig.thighLength;
  const L2 = rig.shinLength + 0.04; // shin + boot strike surface
  const maxReach = L1 + L2 - 0.015;

  _vTarget.set(pose.ikTarget.xM, pose.ikTarget.yM, pose.ikTarget.zM);
  rig.bones.thighR.getWorldPosition(_vHip);
  _vToTarget.subVectors(_vTarget, _vHip);
  let dist = _vToTarget.length();

  // If slightly beyond natural leg length, shift root smoothly by the shortfall so boot contacts cleanly
  if (dist > maxReach) {
    const shortfall = Math.min(0.45, dist - maxReach);
    _vDir.copy(_vToTarget).normalize();
    rig.root.position.addScaledVector(_vDir, shortfall * pose.ikWeight);
    rig.root.updateMatrixWorld(true);
    rig.bones.thighR.getWorldPosition(_vHip);
    _vToTarget.subVectors(_vTarget, _vHip);
    dist = _vToTarget.length();
  }

  if (dist < 0.08) {
    return;
  }

  const d = Math.min(dist, maxReach);
  const cosAlpha = Math.max(
    -1,
    Math.min(1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d))
  );
  const alpha = Math.acos(cosAlpha);

  _vDir.copy(_vToTarget).normalize();
  if (action === "curler") {
    _vPole.set(0.28, 0.35, -0.9).normalize();
  } else {
    _vPole.set(0.1, 0.55, 0.82).normalize();
  }
  // Project pole orthogonal to hip->target direction
  _vBend.copy(_vPole).addScaledVector(_vDir, -_vPole.dot(_vDir));
  if (_vBend.lengthSq() < 1e-5) {
    _vBend.set(0, 1, 0).addScaledVector(_vDir, -_vDir.y);
  }
  _vBend.normalize();

  // Thigh world direction from hip to knee
  _vThighDirW
    .copy(_vDir)
    .multiplyScalar(Math.cos(alpha))
    .addScaledVector(_vBend, Math.sin(alpha))
    .normalize();
  _vKneeW.copy(_vHip).addScaledVector(_vThighDirW, L1);
  _vShinDirW.subVectors(_vTarget, _vKneeW).normalize();

  // Apply thighR rotation in pelvis local space
  rig.bones.pelvis.getWorldQuaternion(_qParentWorld);
  _qParentInv.copy(_qParentWorld).invert();
  _vLocalDir.copy(_vThighDirW).applyQuaternion(_qParentInv).normalize();
  _qTargetLocal.setFromUnitVectors(_vDown, _vLocalDir);
  rig.bones.thighR.quaternion.slerp(_qTargetLocal, pose.ikWeight);
  rig.bones.thighR.updateMatrixWorld(true);

  // Apply shinR rotation in thighR local space
  rig.bones.thighR.getWorldQuaternion(_qParentWorld);
  _qParentInv.copy(_qParentWorld).invert();
  _vLocalDir.copy(_vShinDirW).applyQuaternion(_qParentInv).normalize();
  _qTargetLocal.setFromUnitVectors(_vDown, _vLocalDir);
  rig.bones.shinR.quaternion.slerp(_qTargetLocal, pose.ikWeight);

  rig.root.updateMatrixWorld(true);
}

// ============================================================================
// Singleton Offscreen Three.js Renderer Engine (Max 1 WebGL context!)
// ============================================================================

export interface OptionBRenderMetrics {
  readonly strikerPixelHeight: number;
  readonly feetRowPx: number;
  readonly bootScreenX: number;
  readonly bootScreenY: number;
  readonly ikDistanceM: number;
}

export class OptionBThreeRigEngine {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera: THREE.PerspectiveCamera;
  private readonly scene: THREE.Scene;
  private readonly gbufTarget: THREE.WebGLRenderTarget;
  private readonly postScene: THREE.Scene;
  private readonly postCamera: THREE.OrthographicCamera;
  private readonly postMaterial: THREE.ShaderMaterial;
  private readonly gradientMap: THREE.DataTexture;
  private readonly rampTex: THREE.DataTexture;
  private readonly materials: Record<MatIdValue, THREE.MeshToonMaterial>;
  private readonly rigs: Record<LabSkinId, CharacterRigInstance>;
  private readonly smearRibbon: SmearRibbonMesh;
  private readonly readBuffer = new Uint8Array(LAB_LOGICAL_WIDTH * LAB_LOGICAL_HEIGHT * 4);
  private disposed = false;

  constructor() {
    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    });
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(LAB_LOGICAL_WIDTH, LAB_LOGICAL_HEIGHT, false);
    this.renderer.setClearColor(0x000000, 0);

    this.camera = createSyncedLabThreeCamera();
    this.scene = new THREE.Scene();

    // Single white directional light at normalize(-0.62, 0.74, -0.26), intensity PI, NO ambient/hemisphere!
    const dirLight = new THREE.DirectionalLight(0xffffff, Math.PI);
    const lightDir = new THREE.Vector3(-0.62, 0.74, -0.26).normalize();
    dirLight.position.copy(lightDir).multiplyScalar(30);
    this.scene.add(dirLight);

    // G-buffer RenderTarget with NearestFilter + DepthTexture (0 MSAA samples)
    const depthTexture = new THREE.DepthTexture(LAB_LOGICAL_WIDTH, LAB_LOGICAL_HEIGHT);
    depthTexture.type = THREE.UnsignedIntType;
    depthTexture.minFilter = THREE.NearestFilter;
    depthTexture.magFilter = THREE.NearestFilter;

    this.gbufTarget = new THREE.WebGLRenderTarget(
      LAB_LOGICAL_WIDTH,
      LAB_LOGICAL_HEIGHT,
      {
        samples: 0,
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
        generateMipmaps: false,
        depthBuffer: true,
        stencilBuffer: false,
        depthTexture,
      }
    );

    this.gradientMap = buildGradientMap();
    this.rampTex = buildPaletteRampTexture();

    const materials = {} as Record<MatIdValue, THREE.MeshToonMaterial>;
    for (const id of Object.values(MAT_ID)) {
      materials[id] = createIndexedToonMaterial(id, this.gradientMap);
    }
    this.materials = materials;

    this.rigs = {
      human_10: buildCharacterRig("human_10", this.materials),
      bear_9: buildCharacterRig("bear_9", this.materials),
    };
    this.rigs.human_10.root.visible = true;
    this.rigs.bear_9.root.visible = false;
    this.scene.add(this.rigs.human_10.root, this.rigs.bear_9.root);

    this.smearRibbon = createSmearRibbonMesh();
    this.scene.add(this.smearRibbon.mesh);

    // Full-screen post-pass scene
    this.postScene = new THREE.Scene();
    this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.postMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tGbuf: { value: this.gbufTarget.texture },
        tDepth: { value: this.gbufTarget.depthTexture },
        tRamp: { value: this.rampTex },
        uTexel: { value: new THREE.Vector2(1 / LAB_LOGICAL_WIDTH, 1 / LAB_LOGICAL_HEIGHT) },
        uNear: { value: LAB_THREE_NEAR_M },
        uFar: { value: LAB_THREE_FAR_M },
        uImpactFlash: { value: 0.0 },
      },
      vertexShader: POST_PASS_VERTEX,
      fragmentShader: POST_PASS_FRAGMENT,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.postMaterial);
    this.postScene.add(quad);
  }

  get domElement(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  private updateSmearRibbon(
    rig: CharacterRigInstance,
    sample: LabChoreographySample
  ): void {
    const { pose, action, skin, effectivePoseTimeMs, camera } = sample;
    if (!pose.smearActive || pose.smearStrength <= 0.01 || camera.reducedMotion) {
      this.smearRibbon.mesh.visible = false;
      return;
    }

    // Sample 7 arc positions trailing behind the kicking boot
    const stepMs = action === "bicycle" ? 16 : 13;
    const pts: THREE.Vector3[] = [];
    const probe = new THREE.Vector3();
    for (let i = 0; i < SMEAR_SEGMENTS; i += 1) {
      const tSample = Math.max(0, effectivePoseTimeMs - i * stepMs);
      const pastPose = evaluatePoseAtTime(action, tSample, skin, camera.reducedMotion);
      const pastGround = evaluateGroundPosAtTime(action, tSample);
      applyRigPoseWithIk(rig, pastPose, pastGround.xM, pastGround.zM, action);
      rig.bootStrikeProbe.getWorldPosition(probe);
      pts.push(probe.clone());
    }

    // Restore current pose
    applyRigPoseWithIk(
      rig,
      pose,
      sample.groundPos.xM,
      sample.groundPos.zM,
      action
    );

    const posArr = this.smearRibbon.positions;
    const baseHalfW = (action === "bicycle" ? 0.22 : 0.17) * pose.smearStrength;
    const camPos = this.camera.position;
    const tangent = new THREE.Vector3();
    const toCam = new THREE.Vector3();
    const sideVec = new THREE.Vector3();

    for (let i = 0; i < SMEAR_SEGMENTS; i += 1) {
      const p = pts[i]!;
      const pPrev = pts[Math.max(0, i - 1)]!;
      const pNext = pts[Math.min(SMEAR_SEGMENTS - 1, i + 1)]!;
      tangent.subVectors(pPrev, pNext);
      if (tangent.lengthSq() < 1e-6) {
        tangent.set(1, 0, 0);
      } else {
        tangent.normalize();
      }
      toCam.subVectors(camPos, p).normalize();
      sideVec.crossVectors(tangent, toCam);
      if (sideVec.lengthSq() < 1e-6) {
        sideVec.set(0, 1, 0);
      } else {
        sideVec.normalize();
      }
      const u = i / (SMEAR_SEGMENTS - 1);
      const halfW = baseHalfW * Math.pow(1 - u, 1.35);

      const vi = i * 6;
      posArr[vi] = p.x + sideVec.x * halfW;
      posArr[vi + 1] = p.y + sideVec.y * halfW;
      posArr[vi + 2] = p.z + sideVec.z * halfW;
      posArr[vi + 3] = p.x - sideVec.x * halfW;
      posArr[vi + 4] = p.y - sideVec.y * halfW;
      posArr[vi + 5] = p.z - sideVec.z * halfW;
    }

    const posAttr = this.smearRibbon.geometry.getAttribute("position") as THREE.BufferAttribute;
    posAttr.needsUpdate = true;
    this.smearRibbon.mesh.visible = true;
  }

  /**
   * Renders the posed 3D cel-shaded pixel rig into `this.domElement` (640x360)
   * and returns exact projected metrics (crown height, feet row, boot screen pos).
   */
  renderSample(
    sample: LabChoreographySample,
    options: { readonly includeSmear?: boolean; readonly includeImpactFlash?: boolean } = {}
  ): OptionBRenderMetrics {
    if (this.disposed) {
      return {
        strikerPixelHeight: 96,
        feetRowPx: 327,
        bootScreenX: 320,
        bootScreenY: 320,
        ikDistanceM: 0,
      };
    }

    syncLabThreeCamera(this.camera, sample.camera);

    const activeRig = this.rigs[sample.skin];
    this.rigs.human_10.root.visible = sample.skin === "human_10";
    this.rigs.bear_9.root.visible = sample.skin === "bear_9";

    applyRigPoseWithIk(
      activeRig,
      sample.pose,
      sample.groundPos.xM,
      sample.groundPos.zM,
      sample.action
    );

    if (options.includeSmear !== false) {
      this.updateSmearRibbon(activeRig, sample);
    } else {
      this.smearRibbon.mesh.visible = false;
    }

    // Pass 1: Indexed-color G-buffer + Depth
    this.renderer.setRenderTarget(this.gbufTarget);
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.clear(true, true, false);
    this.renderer.render(this.scene, this.camera);

    // Pass 2: Full-screen 64-bit outline + inner depth line + rim post-pass
    this.postMaterial.uniforms.uImpactFlash!.value =
      options.includeImpactFlash !== false && sample.pose.impactFlashActive ? 1.0 : 0.0;
    this.renderer.setRenderTarget(null);
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.clear(true, false, false);
    this.renderer.render(this.postScene, this.postCamera);

    // Measure projected crown, soles, and boot strike distance
    const crownW = new THREE.Vector3();
    const soleLW = new THREE.Vector3();
    const soleRW = new THREE.Vector3();
    const bootW = new THREE.Vector3();
    activeRig.crownProbe.getWorldPosition(crownW);
    activeRig.leftSoleProbe.getWorldPosition(soleLW);
    activeRig.rightSoleProbe.getWorldPosition(soleRW);
    activeRig.bootStrikeProbe.getWorldPosition(bootW);

    const crownP = projectPointWithThreeCamera(
      { xM: crownW.x, yM: crownW.y, zM: crownW.z },
      this.camera
    );
    const soleLP = projectPointWithThreeCamera(
      { xM: soleLW.x, yM: soleLW.y, zM: soleLW.z },
      this.camera
    );
    const soleRP = projectPointWithThreeCamera(
      { xM: soleRW.x, yM: soleRW.y, zM: soleRW.z },
      this.camera
    );
    const bootP = projectPointWithThreeCamera(
      { xM: bootW.x, yM: bootW.y, zM: bootW.z },
      this.camera
    );

    const topRow = Math.min(crownP.screenY, soleLP.screenY, soleRP.screenY);
    const bottomRow = Math.max(crownP.screenY, soleLP.screenY, soleRP.screenY);
    const ikDistanceM = sample.pose.ikTarget
      ? Math.hypot(
          bootW.x - sample.pose.ikTarget.xM,
          bootW.y - sample.pose.ikTarget.yM,
          bootW.z - sample.pose.ikTarget.zM
        )
      : 0;

    return {
      strikerPixelHeight: Math.max(1, bottomRow - topRow),
      feetRowPx: bottomRow,
      bootScreenX: bootP.screenX,
      bootScreenY: bootP.screenY,
      ikDistanceM,
    };
  }

  /**
   * Captures the just-rendered 640x360 frame into a top-down RGBA Uint8ClampedArray
   * (used once per keyframe by Option A baker!).
   */
  readRenderedRgbaTopDown(): Uint8ClampedArray {
    const gl = this.renderer.getContext();
    gl.readPixels(
      0,
      0,
      LAB_LOGICAL_WIDTH,
      LAB_LOGICAL_HEIGHT,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      this.readBuffer
    );
    const out = new Uint8ClampedArray(LAB_LOGICAL_WIDTH * LAB_LOGICAL_HEIGHT * 4);
    const rowBytes = LAB_LOGICAL_WIDTH * 4;
    for (let y = 0; y < LAB_LOGICAL_HEIGHT; y += 1) {
      const srcOffset = (LAB_LOGICAL_HEIGHT - 1 - y) * rowBytes;
      const dstOffset = y * rowBytes;
      out.set(this.readBuffer.subarray(srcOffset, srcOffset + rowBytes), dstOffset);
    }
    return out;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const rig of Object.values(this.rigs)) {
      for (const d of rig.disposables) {
        d.dispose();
      }
    }
    for (const mat of Object.values(this.materials)) {
      mat.dispose();
    }
    this.smearRibbon.geometry.dispose();
    this.smearRibbon.material.dispose();
    this.gradientMap.dispose();
    this.rampTex.dispose();
    this.gbufTarget.depthTexture?.dispose();
    this.gbufTarget.dispose();
    this.postMaterial.dispose();
    this.renderer.dispose();
  }
}

let sharedEngine: OptionBThreeRigEngine | null = null;
let sharedRefCount = 0;

/**
 * Acquires the singleton offscreen Three.js Option B rig engine (max 1 WebGL context).
 */
export function acquireSharedOptionBEngine(): OptionBThreeRigEngine {
  if (!sharedEngine) {
    sharedEngine = new OptionBThreeRigEngine();
  }
  sharedRefCount += 1;
  return sharedEngine;
}

export function releaseSharedOptionBEngine(): void {
  sharedRefCount = Math.max(0, sharedRefCount - 1);
  if (sharedRefCount === 0 && sharedEngine) {
    sharedEngine.dispose();
    sharedEngine = null;
  }
}

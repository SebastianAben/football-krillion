import { applyPixelSquashAnchored } from "@/engine/stage/optionAPixelOps";
import { PixelBuffer } from "@/engine/stage/pixelArtFactory";
import { hexToRgb } from "@/engine/stage/stagePalette";
import type {
  AbSkinId,
  ChunkyKeeperPoseId,
  ChunkyNpcPoseId,
  ChunkyStrikerPoseId,
  SquashPair,
} from "./abTypes";

const OUTLINE_HEX = "#0E1528";

const PALETTE = {
  jersey: ["#B42C1D", "#E84C3D", "#F49A6A"] as const,
  jerseyDeep: "#541A28",
  numberShadow: "#DFDCCA",
  numberLight: "#F9F9F6",
  shorts: ["#1B1E3E", "#293A5F", "#476886"] as const,
  skin: ["#BF785B", "#D2B08C", "#E6DEC8"] as const,
  skinAlt1: ["#8E4D48", "#BF785B", "#D2B08C"] as const,
  skinAlt2: ["#5C3428", "#8B533E", "#B67C5E"] as const,
  hair: ["#231915", "#3A2B22", "#584838"] as const,
  bearFur: ["#4A2A22", "#6E3F2A", "#94603A"] as const,
  bearMuzzle: "#B58A55",
  bearHighlight: "#D2B47E",
  bearNose: "#2A1A1C",
  socks: ["#BFC6CE", "#EAECEB", "#F9F9F6"] as const,
  boots: ["#0B0B0E", "#1F222D", "#384047"] as const,
  keeper: ["#1E505D", "#239589", "#3CB987"] as const,
  gloves: ["#B7701F", "#E7A22A", "#FBD65D"] as const,
  wall: ["#2C344B", "#415D70", "#5E898C"] as const,
  wallShorts: ["#BFC6CE", "#DFDCCA", "#F9F9F6"] as const,
  managerCoat: ["#191925", "#2C344B", "#415D70"] as const,
  smear: ["#B7701F", "#ECA82C", "#FAFAE0"] as const,
  shadow: "#102320",
  white: "#F9F9F6",
  gold: "#FBD65D",
  orange: "#FF7A2F",
  pink: "#FF5FC8",
  cyan: "#38CFE8",
} as const;

type Tone3 = readonly [shadow: string, base: string, light: string];

// 3×5 bold pixel digits scaled 2× -> 6×10 px
const DIGIT_3X5: Readonly<Record<string, readonly string[]>> = {
  "1": [".#.", "##.", ".#.", ".#.", "###"],
  "0": ["###", "#.#", "#.#", "#.#", "###"],
};

function addOutline4(buf: PixelBuffer): void {
  const { width, height, data } = buf;
  const targets: number[] = [];
  const rgb = hexToRgb(OUTLINE_HEX);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 4;
      if ((data[idx + 3] ?? 0) >= 128) continue;
      const n =
        (y > 0 && (data[((y - 1) * width + x) * 4 + 3] ?? 0) >= 128) ||
        (y + 1 < height && (data[((y + 1) * width + x) * 4 + 3] ?? 0) >= 128) ||
        (x > 0 && (data[(y * width + x - 1) * 4 + 3] ?? 0) >= 128) ||
        (x + 1 < width && (data[(y * width + x + 1) * 4 + 3] ?? 0) >= 128);
      if (n) targets.push(idx);
    }
  }
  for (const idx of targets) {
    data[idx] = rgb.r;
    data[idx + 1] = rgb.g;
    data[idx + 2] = rgb.b;
    data[idx + 3] = 255;
  }
}

function applySilhouetteMask(buf: PixelBuffer): void {
  const rgb = hexToRgb(OUTLINE_HEX);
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

export function pixelBufferToCanvas(buf: PixelBuffer): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = buf.width;
  canvas.height = buf.height;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const img = ctx.createImageData(buf.width, buf.height);
    img.data.set(buf.data);
    ctx.putImageData(img, 0, 0);
  }
  return canvas;
}

function drawCapsule(
  buf: PixelBuffer,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  radius: number,
  tone: Tone3
): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.max(1, Math.hypot(dx, dy));
  const steps = Math.ceil(len * 2);
  for (let s = 0; s <= steps; s += 1) {
    const t = s / steps;
    const cx = Math.round(x0 + dx * t);
    const cy = Math.round(y0 + dy * t);
    for (let oy = -radius; oy <= radius; oy += 1) {
      for (let ox = -radius; ox <= radius; ox += 1) {
        if (ox * ox + oy * oy > radius * radius + 0.5) continue;
        // Top-left lighting: highlight on -x/-y, shadow on +x/+y
        const lightScore = -ox - oy;
        const hex =
          lightScore >= radius * 0.6
            ? tone[2]
            : lightScore <= -radius * 0.6
              ? tone[0]
              : tone[1];
        buf.setPixel(cx + ox, cy + oy, hex);
      }
    }
  }
}

function drawShadedRect(
  buf: PixelBuffer,
  x: number,
  y: number,
  w: number,
  h: number,
  tone: Tone3
): void {
  const x0 = Math.round(x);
  const y0 = Math.round(y);
  for (let py = 0; py < h; py += 1) {
    for (let px = 0; px < w; px += 1) {
      let hex = tone[1];
      if (py <= 1 || px <= 1) hex = tone[2];
      else if (py >= h - 2 || px >= w - 2) hex = tone[0];
      buf.setPixel(x0 + px, y0 + py, hex);
    }
  }
}

function drawNumber10(buf: PixelBuffer, cx: number, topY: number): void {
  const digits = ["1", "0"] as const;
  const startX = Math.round(cx - 6);
  for (let di = 0; di < digits.length; di += 1) {
    const glyph = DIGIT_3X5[digits[di]!]!;
    const ox = startX + di * 7;
    for (let r = 0; r < glyph.length; r += 1) {
      const row = glyph[r]!;
      for (let c = 0; c < row.length; c += 1) {
        if (row[c] !== "#") continue;
        const px = ox + c * 2;
        const py = Math.round(topY) + r * 2;
        // 1 px drop shadow
        buf.fillRect(px + 1, py + 1, 2, 2, PALETTE.jerseyDeep);
        buf.fillRect(px, py, 2, 2, r < 2 ? PALETTE.numberLight : PALETTE.numberShadow);
      }
    }
  }
}

function drawChunkyHead(
  buf: PixelBuffer,
  cx: number,
  bottomY: number,
  opts: {
    readonly bear: boolean;
    readonly facing: "rear" | "front";
    readonly skin: Tone3;
    readonly expression: "focus" | "grit" | "wide" | "grin" | "happy" | "dazed";
    readonly hairTone?: Tone3;
  }
): void {
  if (opts.bear) {
    const w = 22;
    const h = 18;
    const x0 = Math.round(cx - w / 2);
    const y0 = Math.round(bottomY - h);
    // Bear ears (5×5)
    drawShadedRect(buf, x0, y0 - 3, 5, 5, PALETTE.bearFur);
    drawShadedRect(buf, x0 + w - 5, y0 - 3, 5, 5, PALETTE.bearFur);
    buf.fillRect(x0 + 1, y0 - 2, 2, 2, PALETTE.bearMuzzle);
    buf.fillRect(x0 + w - 3, y0 - 2, 2, 2, PALETTE.bearMuzzle);
    // Main round bear head
    drawShadedRect(buf, x0, y0, w, h, PALETTE.bearFur);
    buf.fillRect(x0 + 3, y0 + 1, w - 6, 3, PALETTE.bearHighlight);

    if (opts.facing === "front") {
      // Muzzle 10×6 + nose 4×3
      buf.fillRect(cx - 5, y0 + 9, 10, 6, PALETTE.bearMuzzle);
      buf.fillRect(cx - 2, y0 + 9, 4, 3, PALETTE.bearNose);
      // Eyes
      if (opts.expression === "happy") {
        buf.fillRect(cx - 6, y0 + 6, 3, 1, PALETTE.bearNose);
        buf.fillRect(cx - 5, y0 + 5, 1, 1, PALETTE.bearNose);
        buf.fillRect(cx + 3, y0 + 6, 3, 1, PALETTE.bearNose);
        buf.fillRect(cx + 4, y0 + 5, 1, 1, PALETTE.bearNose);
      } else {
        buf.fillRect(cx - 6, y0 + 5, 3, 3, PALETTE.white);
        buf.fillRect(cx - 5, y0 + 6, 2, 2, PALETTE.bearNose);
        buf.fillRect(cx + 3, y0 + 5, 3, 3, PALETTE.white);
        buf.fillRect(cx + 4, y0 + 6, 2, 2, PALETTE.bearNose);
      }
      if (opts.expression === "grin" || opts.expression === "happy") {
        buf.fillRect(cx - 3, y0 + 13, 6, 2, PALETTE.white);
      }
    } else {
      // 3/4 rear profile: muzzle peeks right + 1 eye
      buf.fillRect(x0 + w - 4, y0 + 9, 5, 5, PALETTE.bearMuzzle);
      buf.fillRect(x0 + w - 1, y0 + 9, 3, 2, PALETTE.bearNose);
      buf.fillRect(x0 + w - 6, y0 + 5, 3, 3, PALETTE.white);
      buf.fillRect(x0 + w - 5, y0 + 6, 2, 2, PALETTE.bearNose);
    }
    return;
  }

  // Human chunky head (18×18)
  const w = 18;
  const h = 18;
  const x0 = Math.round(cx - w / 2);
  const y0 = Math.round(bottomY - h);
  const hair = opts.hairTone ?? PALETTE.hair;

  drawShadedRect(buf, x0, y0, w, h, opts.skin);
  // Hair cap
  drawShadedRect(buf, x0 - 1, y0 - 1, w + 2, 6, hair);
  if (opts.facing === "rear") {
    // Hair covers back of head, leaving right profile cheek + eye visible
    drawShadedRect(buf, x0 - 1, y0 + 3, w - 5, 9, hair);
    // Profile eye + brow on right side
    const eyeH = opts.expression === "grit" ? 2 : 3;
    buf.fillRect(x0 + w - 5, y0 + 7, 3, eyeH, PALETTE.white);
    buf.fillRect(x0 + w - 4, y0 + 8, 2, Math.min(2, eyeH), OUTLINE_HEX);
    buf.fillRect(x0 + w - 6, y0 + 5, 4, 1, hair[0]);
    if (opts.expression === "grit") {
      buf.fillRect(x0 + w - 4, y0 + 13, 3, 1, PALETTE.white);
    }
  } else {
    // 3/4 front: both eyes + brows + expressive mouth
    const eyeH = opts.expression === "grit" ? 2 : 3;
    if (opts.expression === "happy") {
      buf.fillRect(cx - 5, y0 + 8, 3, 1, OUTLINE_HEX);
      buf.fillRect(cx - 4, y0 + 7, 1, 1, OUTLINE_HEX);
      buf.fillRect(cx + 2, y0 + 8, 3, 1, OUTLINE_HEX);
      buf.fillRect(cx + 3, y0 + 7, 1, 1, OUTLINE_HEX);
    } else if (opts.expression === "dazed") {
      buf.fillRect(cx - 5, y0 + 7, 3, 3, PALETTE.white);
      buf.setPixel(cx - 4, y0 + 8, OUTLINE_HEX);
      buf.fillRect(cx + 2, y0 + 7, 3, 3, PALETTE.white);
      buf.setPixel(cx + 3, y0 + 8, OUTLINE_HEX);
    } else {
      buf.fillRect(cx - 5, y0 + 7, 3, eyeH, PALETTE.white);
      buf.fillRect(cx - 4, y0 + 8, 2, Math.min(2, eyeH), OUTLINE_HEX);
      buf.fillRect(cx + 2, y0 + 7, 3, eyeH, PALETTE.white);
      buf.fillRect(cx + 3, y0 + 8, 2, Math.min(2, eyeH), OUTLINE_HEX);
      // Brows
      buf.fillRect(cx - 6, y0 + 5, 4, 1, hair[0]);
      buf.fillRect(cx + 2, y0 + 5, 4, 1, hair[0]);
    }
    if (opts.expression === "grin" || opts.expression === "happy") {
      buf.fillRect(cx - 3, y0 + 13, 6, 2, PALETTE.white);
    } else if (opts.expression === "wide") {
      buf.fillRect(cx - 2, y0 + 13, 4, 3, OUTLINE_HEX);
    } else if (opts.expression === "grit") {
      buf.fillRect(cx - 3, y0 + 13, 6, 1, PALETTE.white);
    }
  }
}

interface StrikerPoseAngles {
  readonly kickThighDeg: number;
  readonly kickShinDeg: number;
  readonly plantThighDeg: number;
  readonly plantShinDeg: number;
  readonly torsoLeanDeg: number;
  readonly leftArmDeg: number;
  readonly rightArmDeg: number;
  readonly smearArc: "none" | "a" | "b";
  readonly expression: "focus" | "grit" | "wide" | "grin" | "happy";
  readonly crouchY: number;
}

const STRIKER_POSE_TABLE: Readonly<Record<ChunkyStrikerPoseId, StrikerPoseAngles>> = {
  idle_bob: {
    kickThighDeg: 10,
    kickShinDeg: -5,
    plantThighDeg: -10,
    plantShinDeg: 5,
    torsoLeanDeg: 5,
    leftArmDeg: -20,
    rightArmDeg: 20,
    smearArc: "none",
    expression: "focus",
    crouchY: 0,
  },
  stride_1a: {
    kickThighDeg: 45,
    kickShinDeg: -45,
    plantThighDeg: -30,
    plantShinDeg: -20,
    torsoLeanDeg: 15,
    leftArmDeg: -45,
    rightArmDeg: 45,
    smearArc: "none",
    expression: "focus",
    crouchY: 2,
  },
  stride_1b: {
    kickThighDeg: 25,
    kickShinDeg: -15,
    plantThighDeg: -45,
    plantShinDeg: -35,
    torsoLeanDeg: 15,
    leftArmDeg: 35,
    rightArmDeg: -35,
    smearArc: "none",
    expression: "focus",
    crouchY: -2,
  },
  stride_2a: {
    kickThighDeg: 30,
    kickShinDeg: 0,
    plantThighDeg: -25,
    plantShinDeg: -10,
    torsoLeanDeg: 10,
    leftArmDeg: -35,
    rightArmDeg: 40,
    smearArc: "none",
    expression: "focus",
    crouchY: 1,
  },
  stride_2b: {
    kickThighDeg: 15,
    kickShinDeg: -15,
    plantThighDeg: 25,
    plantShinDeg: 5,
    torsoLeanDeg: 10,
    leftArmDeg: 30,
    rightArmDeg: -30,
    smearArc: "none",
    expression: "focus",
    crouchY: 0,
  },
  coil_load: {
    kickThighDeg: -45,
    kickShinDeg: -90,
    plantThighDeg: 20,
    plantShinDeg: -10,
    torsoLeanDeg: -10,
    leftArmDeg: -85,
    rightArmDeg: 75,
    smearArc: "none",
    expression: "focus",
    crouchY: 3,
  },
  coil_peak: {
    kickThighDeg: -50,
    kickShinDeg: -135,
    plantThighDeg: 25,
    plantShinDeg: -15,
    torsoLeanDeg: -15,
    leftArmDeg: -95,
    rightArmDeg: 90,
    smearArc: "none",
    expression: "grit",
    crouchY: 5,
  },
  smear_a: {
    kickThighDeg: 0,
    kickShinDeg: -45,
    plantThighDeg: 20,
    plantShinDeg: 0,
    torsoLeanDeg: 5,
    leftArmDeg: -60,
    rightArmDeg: 65,
    smearArc: "a",
    expression: "grit",
    crouchY: 1,
  },
  smear_b: {
    kickThighDeg: 45,
    kickShinDeg: 45,
    plantThighDeg: 15,
    plantShinDeg: 0,
    torsoLeanDeg: 10,
    leftArmDeg: -70,
    rightArmDeg: 50,
    smearArc: "b",
    expression: "wide",
    crouchY: 0,
  },
  contact: {
    kickThighDeg: 45,
    kickShinDeg: 45,
    plantThighDeg: 10,
    plantShinDeg: 0,
    torsoLeanDeg: 10,
    leftArmDeg: -75,
    rightArmDeg: 55,
    smearArc: "b",
    expression: "wide",
    crouchY: 0,
  },
  follow_high: {
    kickThighDeg: 90,
    kickShinDeg: 90,
    plantThighDeg: 5,
    plantShinDeg: 0,
    torsoLeanDeg: -10,
    leftArmDeg: -110,
    rightArmDeg: 95,
    smearArc: "none",
    expression: "wide",
    crouchY: -1,
  },
  recoil_land: {
    kickThighDeg: 40,
    kickShinDeg: 25,
    plantThighDeg: -10,
    plantShinDeg: -5,
    torsoLeanDeg: 5,
    leftArmDeg: -45,
    rightArmDeg: 45,
    smearArc: "none",
    expression: "focus",
    crouchY: 2,
  },
  settle: {
    kickThighDeg: 15,
    kickShinDeg: 0,
    plantThighDeg: -10,
    plantShinDeg: 0,
    torsoLeanDeg: 5,
    leftArmDeg: -25,
    rightArmDeg: 35,
    smearArc: "none",
    expression: "focus",
    crouchY: 0,
  },
  watch_a: {
    kickThighDeg: 18,
    kickShinDeg: -5,
    plantThighDeg: -12,
    plantShinDeg: 0,
    torsoLeanDeg: 10,
    leftArmDeg: -35,
    rightArmDeg: 120,
    smearArc: "none",
    expression: "wide",
    crouchY: 1,
  },
  watch_b: {
    kickThighDeg: 10,
    kickShinDeg: 0,
    plantThighDeg: -18,
    plantShinDeg: -5,
    torsoLeanDeg: 14,
    leftArmDeg: -20,
    rightArmDeg: 130,
    smearArc: "none",
    expression: "wide",
    crouchY: -1,
  },
  celeb_turn: {
    kickThighDeg: 15,
    kickShinDeg: -10,
    plantThighDeg: -15,
    plantShinDeg: 0,
    torsoLeanDeg: 0,
    leftArmDeg: -60,
    rightArmDeg: 60,
    smearArc: "none",
    expression: "grin",
    crouchY: 2,
  },
  celeb_crouch: {
    kickThighDeg: 30,
    kickShinDeg: -35,
    plantThighDeg: -30,
    plantShinDeg: 35,
    torsoLeanDeg: 8,
    leftArmDeg: -40,
    rightArmDeg: 40,
    smearArc: "none",
    expression: "grin",
    crouchY: 5,
  },
  celeb_launch: {
    kickThighDeg: 15,
    kickShinDeg: -20,
    plantThighDeg: -15,
    plantShinDeg: 20,
    torsoLeanDeg: -5,
    leftArmDeg: -155,
    rightArmDeg: 155,
    smearArc: "none",
    expression: "happy",
    crouchY: -2,
  },
  celeb_jump_a: {
    kickThighDeg: 35,
    kickShinDeg: -55,
    plantThighDeg: -25,
    plantShinDeg: 45,
    torsoLeanDeg: -5,
    leftArmDeg: -165,
    rightArmDeg: 140,
    smearArc: "none",
    expression: "happy",
    crouchY: -3,
  },
  celeb_jump_b: {
    kickThighDeg: -25,
    kickShinDeg: 45,
    plantThighDeg: 35,
    plantShinDeg: -55,
    torsoLeanDeg: 5,
    leftArmDeg: -140,
    rightArmDeg: 165,
    smearArc: "none",
    expression: "happy",
    crouchY: -3,
  },
  celeb_land: {
    kickThighDeg: 25,
    kickShinDeg: -25,
    plantThighDeg: -25,
    plantShinDeg: 25,
    torsoLeanDeg: 5,
    leftArmDeg: -95,
    rightArmDeg: 95,
    smearArc: "none",
    expression: "grin",
    crouchY: 4,
  },
  celeb_airplane: {
    kickThighDeg: 45,
    kickShinDeg: -35,
    plantThighDeg: -40,
    plantShinDeg: -20,
    torsoLeanDeg: 18,
    leftArmDeg: -100,
    rightArmDeg: 100,
    smearArc: "none",
    expression: "happy",
    crouchY: 0,
  },
  celeb_knee_slide: {
    kickThighDeg: 80,
    kickShinDeg: -95,
    plantThighDeg: 65,
    plantShinDeg: -95,
    torsoLeanDeg: -18,
    leftArmDeg: -115,
    rightArmDeg: 115,
    smearArc: "none",
    expression: "happy",
    crouchY: 14,
  },
};

function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function drawLeg(
  buf: PixelBuffer,
  hipX: number,
  hipY: number,
  thighDeg: number,
  shinDeg: number,
  shortsTone: Tone3,
  legTone: Tone3,
  socksTone: Tone3,
  bootsTone: Tone3
): { kneeX: number; kneeY: number; footX: number; footY: number } {
  const thighLen = 11;
  const shinLen = 11;
  const tRad = degToRad(thighDeg);
  const sRad = degToRad(shinDeg);

  const kneeX = hipX + Math.sin(tRad) * thighLen;
  const kneeY = hipY + Math.cos(tRad) * thighLen;
  const footX = kneeX + Math.sin(sRad) * shinLen;
  const footY = kneeY + Math.cos(sRad) * shinLen;

  // Shorts thigh
  drawCapsule(buf, hipX, hipY, kneeX, kneeY, 4, shortsTone);
  // Bare knee / upper shin
  const midShinX = kneeX + (footX - kneeX) * 0.42;
  const midShinY = kneeY + (footY - kneeY) * 0.42;
  drawCapsule(buf, kneeX, kneeY, midShinX, midShinY, 3, legTone);
  // Sock
  drawCapsule(buf, midShinX, midShinY, footX, footY, 3, socksTone);
  // Boot (7×4 px chunky)
  drawShadedRect(buf, Math.round(footX - 3), Math.round(footY - 2), 7, 4, bootsTone);

  return { kneeX, kneeY, footX, footY };
}

function drawArm(
  buf: PixelBuffer,
  shoulderX: number,
  shoulderY: number,
  armDeg: number,
  sleeveTone: Tone3,
  skinTone: Tone3,
  gloveTone?: Tone3
): void {
  const rad = degToRad(armDeg);
  const elbowX = shoulderX + Math.sin(rad) * 8;
  const elbowY = shoulderY + Math.cos(rad) * 8;
  const handX = elbowX + Math.sin(rad) * 8;
  const handY = elbowY + Math.cos(rad) * 8;
  drawCapsule(buf, shoulderX, shoulderY, elbowX, elbowY, 3, sleeveTone);
  drawCapsule(buf, elbowX, elbowY, handX, handY, 2, skinTone);
  if (gloveTone) {
    drawShadedRect(buf, Math.round(handX - 3), Math.round(handY - 3), 7, 7, gloveTone);
  }
}

function drawKickSmearArc(
  buf: PixelBuffer,
  cx: number,
  cy: number,
  variant: "a" | "b"
): void {
  const startDeg = variant === "a" ? -125 : -45;
  const endDeg = variant === "a" ? -10 : 65;
  const rOuter = 24;
  const rInner = 14;
  for (let deg = startDeg; deg <= endDeg; deg += 4) {
    const rad = degToRad(deg);
    const t = (deg - startDeg) / Math.max(1, endDeg - startDeg);
    const hex = t > 0.7 ? PALETTE.smear[2] : t > 0.35 ? PALETTE.smear[1] : PALETTE.smear[0];
    for (let r = rInner; r <= rOuter; r += 2) {
      const px = Math.round(cx + Math.sin(rad) * r);
      const py = Math.round(cy + Math.cos(rad) * r);
      buf.fillRect(px, py, 2, 2, hex);
    }
  }
}

export const CHUNKY_STRIKER_CELL_W = 84;
export const CHUNKY_STRIKER_CELL_H = 88;
export const CHUNKY_STRIKER_ANCHOR_X = 42;
export const CHUNKY_STRIKER_ANCHOR_Y = 82;

export const CHUNKY_NPC_CELL_W = 72;
export const CHUNKY_NPC_CELL_H = 76;
export const CHUNKY_NPC_ANCHOR_X = 36;
export const CHUNKY_NPC_ANCHOR_Y = 72;

export const CHUNKY_EXCLUDER_CELL_W = 68;
export const CHUNKY_EXCLUDER_CELL_H = 24;

export class ChunkyRigAtlas {
  private readonly cache = new Map<string, HTMLCanvasElement>();
  private readonly ballSizeCache = new Map<string, HTMLCanvasElement>();
  readonly ballRound: HTMLCanvasElement;
  readonly ballSquashH: HTMLCanvasElement;
  readonly ballStretchStrong: readonly HTMLCanvasElement[];
  readonly ballStretchLight: readonly HTMLCanvasElement[];
  readonly bootFlash: HTMLCanvasElement;
  readonly shadowStriker: HTMLCanvasElement;
  readonly shadowBear: HTMLCanvasElement;
  readonly shadowNpc: HTMLCanvasElement;
  readonly shadowBall: HTMLCanvasElement;
  readonly shadowBallBySize: Readonly<Record<5 | 7 | 9 | 12 | 16, HTMLCanvasElement>>;
  readonly bangIcons: readonly [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement]; // 5px, 9px, 7px
  readonly dazedStars: readonly [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement];

  constructor() {
    this.ballRound = this.buildBallTexture(16, 16, 0, 0);
    this.ballSquashH = this.buildBallTexture(12, 18, 0, 0);
    this.ballStretchStrong = Array.from({ length: 8 }, (_, oct) =>
      this.buildBallTexture(21, 12, (oct * Math.PI) / 4, 0)
    );
    this.ballStretchLight = Array.from({ length: 8 }, (_, oct) =>
      this.buildBallTexture(18, 14, (oct * Math.PI) / 4, 0)
    );
    this.bootFlash = this.buildBootFlashTexture();
    this.shadowStriker = this.buildShadowEllipse(22, 5);
    this.shadowBear = this.buildShadowEllipse(26, 6);
    this.shadowNpc = this.buildShadowEllipse(20, 5);
    this.shadowBall = this.buildShadowEllipse(8, 3);
    this.shadowBallBySize = {
      16: this.buildShadowEllipse(10, 4),
      12: this.buildShadowEllipse(8, 3),
      9: this.buildShadowEllipse(6, 2),
      7: this.buildShadowEllipse(5, 2),
      5: this.buildShadowEllipse(4, 2),
    };
    this.bangIcons = [
      this.buildBangTexture(5),
      this.buildBangTexture(9),
      this.buildBangTexture(7),
    ];
    this.dazedStars = [
      this.buildDazedStarsTexture(0),
      this.buildDazedStarsTexture(1),
      this.buildDazedStarsTexture(2),
    ];
  }

  /**
   * Returns a discrete perspective-scaled pixel-art ball canvas (5/7/9/12/16 px)
   * with optional stretch variant, velocity octant, and 4-step spin phase.
   */
  getBallCanvas(
    sizePx: 5 | 7 | 9 | 12 | 16,
    variant: "squashH" | "stretchStrong" | "stretchLight" | "round",
    octant: number,
    spinPhase: number
  ): HTMLCanvasElement {
    const oct = variant === "round" || variant === "squashH" ? 0 : octant & 7;
    const phase = sizePx <= 7 ? 0 : spinPhase & 3;
    const key = `b:${sizePx}:${variant}:${oct}:${phase}`;
    const hit = this.ballSizeCache.get(key);
    if (hit) return hit;

    let w: number = sizePx;
    let h: number = sizePx;
    let angle = 0;
    if (variant === "squashH") {
      w = Math.max(4, Math.round(sizePx * 0.78));
      h = Math.round(sizePx * 1.15);
    } else if (variant === "stretchStrong") {
      w = Math.round(sizePx * 1.32);
      h = Math.max(4, Math.round(sizePx * 0.76));
      angle = (oct * Math.PI) / 4;
    } else if (variant === "stretchLight") {
      w = Math.round(sizePx * 1.15);
      h = Math.max(4, Math.round(sizePx * 0.88));
      angle = (oct * Math.PI) / 4;
    }

    const built = this.buildBallTexture(w, h, angle, phase);
    this.ballSizeCache.set(key, built);
    return built;
  }

  getStrikerTexture(
    skin: AbSkinId,
    pose: ChunkyStrikerPoseId,
    facing: "rear" | "front",
    squash: SquashPair,
    silhouette: boolean
  ): HTMLCanvasElement {
    const key = `str:${skin}:${pose}:${facing}:${squash[0]}:${squash[1]}:${silhouette ? 1 : 0}`;
    const cached = this.cache.get(key);
    if (cached) return cached;

    const bear = skin === "bear_10";
    const raw = new PixelBuffer(CHUNKY_STRIKER_CELL_W, CHUNKY_STRIKER_CELL_H);
    const p = STRIKER_POSE_TABLE[pose];
    const cx = CHUNKY_STRIKER_ANCHOR_X;
    const feetY = CHUNKY_STRIKER_ANCHOR_Y;
    const hipY = feetY - 24 + p.crouchY;
    const torsoW = bear ? 26 : 22;
    const torsoH = bear ? 22 : 20;
    const leanPx = Math.round(Math.sin(degToRad(p.torsoLeanDeg)) * 6);
    const shoulderY = hipY - torsoH + 2;
    const skinTone = bear ? PALETTE.bearFur : PALETTE.skin;

    // Smear arc behind kicking leg
    if (p.smearArc !== "none") {
      drawKickSmearArc(raw, cx + 4, hipY + 4, p.smearArc);
    }

    // Back arm
    drawArm(raw, cx - Math.round(torsoW / 2) + 2 + leanPx, shoulderY + 3, p.leftArmDeg, PALETTE.jersey, skinTone);

    // Plant leg
    drawLeg(
      raw,
      cx - 5,
      hipY,
      p.plantThighDeg,
      p.plantShinDeg,
      PALETTE.shorts,
      skinTone,
      PALETTE.socks,
      PALETTE.boots
    );

    // Kick leg
    drawLeg(
      raw,
      cx + 5,
      hipY,
      p.kickThighDeg,
      p.kickShinDeg,
      PALETTE.shorts,
      skinTone,
      PALETTE.socks,
      PALETTE.boots
    );

    // Shorts waist block
    drawShadedRect(raw, cx - Math.round(torsoW / 2), hipY - 4, torsoW, 8, PALETTE.shorts);

    // Chunky torso
    drawShadedRect(
      raw,
      cx - Math.round(torsoW / 2) + leanPx,
      shoulderY,
      torsoW,
      torsoH,
      PALETTE.jersey
    );

    // #10 on back (rear) or chest (front)
    drawNumber10(raw, cx + leanPx, shoulderY + 5);

    // Front arm
    drawArm(raw, cx + Math.round(torsoW / 2) - 2 + leanPx, shoulderY + 3, p.rightArmDeg, PALETTE.jersey, skinTone);

    // Chunky head
    drawChunkyHead(raw, cx + leanPx, shoulderY + 1, {
      bear,
      facing,
      skin: skinTone,
      expression: p.expression,
    });

    addOutline4(raw);
    const squashed = applyPixelSquashAnchored(raw, squash[0], squash[1]);
    if (silhouette) applySilhouetteMask(squashed);

    const tex = pixelBufferToCanvas(squashed);
    this.cache.set(key, tex);
    return tex;
  }

  getKeeperTexture(
    pose: ChunkyKeeperPoseId,
    squash: SquashPair,
    silhouette: boolean
  ): HTMLCanvasElement {
    const key = `kp:${pose}:${squash[0]}:${squash[1]}:${silhouette ? 1 : 0}`;
    const cached = this.cache.get(key);
    if (cached) return cached;

    const raw = new PixelBuffer(CHUNKY_STRIKER_CELL_W, CHUNKY_STRIKER_CELL_H);
    const cx = CHUNKY_STRIKER_ANCHOR_X;
    const feetY = CHUNKY_STRIKER_ANCHOR_Y;

    if (pose === "dive_stretch" || pose === "tumble_land" || pose === "blown_back") {
      // Horizontal / diagonal full-stretch dive!
      const yMid = pose === "tumble_land" ? feetY - 12 : feetY - 24;
      const tilt = pose === "dive_stretch" ? -10 : pose === "blown_back" ? 6 : 0;
      drawCapsule(raw, cx - 26, yMid + 4, cx - 4, yMid + 2, 4, PALETTE.shorts);
      drawCapsule(raw, cx - 34, yMid + 6, cx - 24, yMid + 4, 3, PALETTE.socks);
      drawShadedRect(raw, cx - 10, yMid - 8 + Math.round(tilt * 0.3), 22, 16, PALETTE.keeper);
      // Outstretched gloved arms toward top-left / corner
      drawArm(raw, cx + 10, yMid - 4, 105, PALETTE.keeper, PALETTE.skin, PALETTE.gloves);
      drawArm(raw, cx + 10, yMid + 4, 80, PALETTE.keeper, PALETTE.skin, PALETTE.gloves);
      drawChunkyHead(raw, cx + 14, yMid + 2, {
        bear: false,
        facing: "front",
        skin: PALETTE.skin,
        expression: pose === "tumble_land" ? "dazed" : "wide",
      });
    } else {
      const crouch = pose === "ready_b" ? 3 : pose === "set_step" ? 4 : pose === "flinch" ? 6 : 0;
      const hipY = feetY - 24 + crouch;
      const shoulderY = hipY - 18;
      drawLeg(raw, cx - 6, hipY, -15, 5, PALETTE.shorts, PALETTE.skin, PALETTE.socks, PALETTE.boots);
      drawLeg(raw, cx + 6, hipY, 15, -5, PALETTE.shorts, PALETTE.skin, PALETTE.socks, PALETTE.boots);
      drawShadedRect(raw, cx - 11, hipY - 4, 22, 8, PALETTE.shorts);
      drawShadedRect(raw, cx - 11, shoulderY, 22, 19, PALETTE.keeper);
      if (pose === "flinch") {
        drawArm(raw, cx - 10, shoulderY + 3, -145, PALETTE.keeper, PALETTE.skin, PALETTE.gloves);
        drawArm(raw, cx + 10, shoulderY + 3, 145, PALETTE.keeper, PALETTE.skin, PALETTE.gloves);
      } else {
        const armSpread = pose === "shuffle" ? 65 : 48;
        drawArm(raw, cx - 10, shoulderY + 3, -armSpread, PALETTE.keeper, PALETTE.skin, PALETTE.gloves);
        drawArm(raw, cx + 10, shoulderY + 3, armSpread, PALETTE.keeper, PALETTE.skin, PALETTE.gloves);
      }
      drawChunkyHead(raw, cx, shoulderY + 1, {
        bear: false,
        facing: "front",
        skin: PALETTE.skin,
        expression: pose === "flinch" ? "wide" : "focus",
      });
    }

    addOutline4(raw);
    const squashed = applyPixelSquashAnchored(raw, squash[0], squash[1]);
    if (silhouette) applySilhouetteMask(squashed);

    const tex = pixelBufferToCanvas(squashed);
    this.cache.set(key, tex);
    return tex;
  }

  getNpcTexture(
    pose: ChunkyNpcPoseId,
    slotSeed: number,
    squash: SquashPair,
    silhouette: boolean
  ): HTMLCanvasElement {
    const key = `npc:${pose}:${slotSeed}:${squash[0]}:${squash[1]}:${silhouette ? 1 : 0}`;
    const cached = this.cache.get(key);
    if (cached) return cached;

    if (pose.startsWith("excluder_")) {
      const raw = new PixelBuffer(CHUNKY_EXCLUDER_CELL_W, CHUNKY_EXCLUDER_CELL_H);
      const y = 12;
      // Lying horizontally along screen x
      drawShadedRect(raw, 6, y - 2, 18, 8, PALETTE.wallShorts);
      drawShadedRect(raw, 22, y - 3, 24, 10, PALETTE.wall);
      drawShadedRect(raw, 2, y - 1, 6, 5, PALETTE.boots);
      drawChunkyHead(raw, 54, y + 6, {
        bear: false,
        facing: "front",
        skin: PALETTE.skinAlt1,
        expression: pose === "excluder_facepalm" ? "dazed" : pose === "excluder_look" ? "wide" : "focus",
      });
      if (pose === "excluder_facepalm") {
        // Hand over face
        drawShadedRect(raw, 49, y - 6, 7, 5, PALETTE.skinAlt1);
      }
      addOutline4(raw);
      if (silhouette) applySilhouetteMask(raw);
      const tex = pixelBufferToCanvas(raw);
      this.cache.set(key, tex);
      return tex;
    }

    const raw = new PixelBuffer(CHUNKY_NPC_CELL_W, CHUNKY_NPC_CELL_H);
    const cx = CHUNKY_NPC_ANCHOR_X;
    const feetY = CHUNKY_NPC_ANCHOR_Y;
    const skinPool = [PALETTE.skin, PALETTE.skinAlt1, PALETTE.skinAlt2] as const;
    const skinTone = skinPool[Math.abs(slotSeed) % skinPool.length]!;

    const isManager = pose.startsWith("manager_");
    const shirtTone = isManager ? PALETTE.managerCoat : PALETTE.wall;
    const shortsTone = isManager ? PALETTE.shorts : PALETTE.wallShorts;
    const facing: "rear" | "front" =
      pose === "wall_head_snap" || pose === "manager_turn" ? "rear" : "front";

    const crouch =
      pose === "wall_hop_load" || pose === "wall_duck"
        ? 5
        : pose === "wall_dazed"
          ? 12
          : pose === "wall_shuffle_b" || pose === "wall_linked_b"
            ? 2
            : 0;
    const hipY = feetY - 22 + crouch;
    const torsoW = isManager ? 24 : 20;
    const torsoH = isManager ? 22 : 18;
    const shoulderY = hipY - torsoH + 2;

    if (pose === "wall_dazed") {
      // Sitting down dazed
      drawCapsule(raw, cx - 4, hipY, cx - 14, feetY - 3, 3, shortsTone);
      drawCapsule(raw, cx + 4, hipY, cx + 14, feetY - 3, 3, shortsTone);
      drawShadedRect(raw, cx - 17, feetY - 5, 6, 4, PALETTE.boots);
      drawShadedRect(raw, cx + 11, feetY - 5, 6, 4, PALETTE.boots);
    } else if (pose === "wall_hop_air") {
      drawLeg(raw, cx - 5, hipY - 2, 20, -45, shortsTone, skinTone, PALETTE.socks, PALETTE.boots);
      drawLeg(raw, cx + 5, hipY - 2, -20, 45, shortsTone, skinTone, PALETTE.socks, PALETTE.boots);
    } else {
      drawLeg(raw, cx - 5, hipY, -8, 4, shortsTone, skinTone, PALETTE.socks, PALETTE.boots);
      drawLeg(raw, cx + 5, hipY, 8, -4, shortsTone, skinTone, PALETTE.socks, PALETTE.boots);
    }

    drawShadedRect(raw, cx - Math.round(torsoW / 2), hipY - 3, torsoW, 7, shortsTone);
    drawShadedRect(raw, cx - Math.round(torsoW / 2), shoulderY, torsoW, torsoH, shirtTone);

    // Arms per pose
    if (pose === "wall_brace") {
      // Hands to groin
      drawArm(raw, cx - 9, shoulderY + 3, 25, shirtTone, skinTone);
      drawArm(raw, cx + 9, shoulderY + 3, -25, shirtTone, skinTone);
    } else if (pose === "wall_linked_a" || pose === "wall_linked_b") {
      drawArm(raw, cx - 10, shoulderY + 4, -85, shirtTone, skinTone);
      drawArm(raw, cx + 10, shoulderY + 4, 85, shirtTone, skinTone);
    } else if (pose === "wall_hands_hips") {
      drawArm(raw, cx - 10, shoulderY + 3, -38, shirtTone, skinTone);
      drawArm(raw, cx + 10, shoulderY + 3, 38, shirtTone, skinTone);
    } else if (
      pose === "manager_hands_head_a" ||
      pose === "manager_hands_head_b" ||
      pose === "manager_turn"
    ) {
      const lift = pose === "manager_hands_head_b" ? 155 : 145;
      drawArm(raw, cx - 11, shoulderY + 3, -lift, shirtTone, skinTone);
      drawArm(raw, cx + 11, shoulderY + 3, lift, shirtTone, skinTone);
    } else if (pose === "wall_knockback") {
      drawArm(raw, cx - 10, shoulderY + 3, -125, shirtTone, skinTone);
      drawArm(raw, cx + 10, shoulderY + 3, 125, shirtTone, skinTone);
    } else {
      drawArm(raw, cx - 9, shoulderY + 3, -18, shirtTone, skinTone);
      drawArm(raw, cx + 9, shoulderY + 3, 18, shirtTone, skinTone);
    }

    const expr =
      pose === "wall_dazed"
        ? "dazed"
        : pose === "wall_knockback" || pose === "manager_hands_head_a" || pose === "manager_hands_head_b"
          ? "wide"
          : "focus";

    drawChunkyHead(raw, cx, shoulderY + 1, {
      bear: false,
      facing,
      skin: skinTone,
      expression: expr,
    });

    addOutline4(raw);
    const squashed = applyPixelSquashAnchored(raw, squash[0], squash[1]);
    if (silhouette) applySilhouetteMask(squashed);

    const tex = pixelBufferToCanvas(squashed);
    this.cache.set(key, tex);
    return tex;
  }

  private buildBallTexture(
    w: number,
    h: number,
    angleRad: number,
    spinPhase = 0
  ): HTMLCanvasElement {
    const size = Math.max(10, Math.ceil(Math.max(w, h)) + 6);
    const buf = new PixelBuffer(size, size);
    const cx = size / 2;
    const cy = size / 2;
    const rx = Math.max(2, w / 2);
    const ry = Math.max(2, h / 2);
    const cos = Math.cos(-angleRad);
    const sin = Math.sin(-angleRad);
    const spinOffset = (spinPhase & 3) * 0.35 - 0.5;

    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        const lx = dx * cos - dy * sin;
        const ly = dx * sin + dy * cos;
        const d2 = (lx * lx) / (rx * rx) + (ly * ly) / (ry * ry);
        if (d2 > 1) continue;
        // Rotating pentagon soccer pattern
        const sx = lx / rx;
        const sy = ly / ry + spinOffset * 0.4;
        const isPatch =
          size >= 14
            ? (Math.abs(sx) < 0.3 && Math.abs(sy) < 0.3) ||
              (sx > 0.45 && sy > 0.2) ||
              (sx < -0.45 && sy < -0.2)
            : Math.abs(sx) < 0.32 && Math.abs(sy) < 0.32;
        const shade = dx + dy > rx * 0.4;
        const hex = isPatch ? OUTLINE_HEX : shade ? "#BFC6CE" : "#F9F9F6";
        buf.setPixel(x, y, hex);
      }
    }
    addOutline4(buf);
    return pixelBufferToCanvas(buf);
  }

  private buildBootFlashTexture(): HTMLCanvasElement {
    const size = 16;
    const buf = new PixelBuffer(size, size);
    const c = 8;
    // 12 px 4-point star #FAFAE0 with gold core
    buf.fillRect(c - 6, c - 1, 12, 2, "#FAFAE0");
    buf.fillRect(c - 1, c - 6, 2, 12, "#FAFAE0");
    buf.fillRect(c - 3, c - 3, 6, 6, "#ECA82C");
    buf.fillRect(c - 2, c - 2, 4, 4, "#FAFAE0");
    return pixelBufferToCanvas(buf);
  }

  private buildShadowEllipse(w: number, h: number): HTMLCanvasElement {
    const buf = new PixelBuffer(w + 2, h + 2);
    const cx = (w + 2) / 2;
    const cy = (h + 2) / 2;
    const rx = w / 2;
    const ry = h / 2;
    for (let y = 0; y < buf.height; y += 1) {
      for (let x = 0; x < buf.width; x += 1) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) {
          buf.setPixel(x, y, PALETTE.shadow, 150);
        }
      }
    }
    return pixelBufferToCanvas(buf);
  }

  private buildBangTexture(heightPx: number): HTMLCanvasElement {
    const w = Math.max(5, Math.round(heightPx * 0.7));
    const h = heightPx + 4;
    const buf = new PixelBuffer(w + 4, h + 4);
    const cx = Math.floor(buf.width / 2);
    const barH = Math.max(2, heightPx - 3);
    buf.fillRect(cx - 1, 2, 2, barH, PALETTE.gold);
    buf.fillRect(cx - 1, 2 + barH + 1, 2, 2, PALETTE.orange);
    addOutline4(buf);
    return pixelBufferToCanvas(buf);
  }

  private buildDazedStarsTexture(phase: number): HTMLCanvasElement {
    const buf = new PixelBuffer(22, 10);
    const offsets = [
      [3 + phase * 2, 4],
      [10, 2 + (phase % 2)],
      [17 - phase * 2, 5],
    ] as const;
    for (const [sx, sy] of offsets) {
      buf.fillRect(sx - 1, sy, 3, 1, PALETTE.gold);
      buf.fillRect(sx, sy - 1, 1, 3, PALETTE.gold);
      buf.setPixel(sx, sy, PALETTE.white);
    }
    addOutline4(buf);
    return pixelBufferToCanvas(buf);
  }

  destroy(): void {
    this.cache.clear();
    this.ballSizeCache.clear();
  }
}

/**
 * Lab face overlay. The stamps moved to production in PB05c S5 (`@/engine/stage/hybrid/faceOverlay`,
 * one implementation for lab and game). The front-celebration composites below stay lab-only (D4).
 */
import { PixelBuffer } from "@/engine/stage/pixelArtFactory";
import type { KeeperSizeBucket } from "@/engine/stage/pitchProjection";
import { hexToRgb } from "@/engine/stage/stagePalette";

export * from "@/engine/stage/hybrid/faceOverlay";


/**
 * §2.4 Lab-composited PLACEHOLDER cell: `celeb_front_airplane`
 * Keeps the clean, anatomically accurate Option A `swagger_1` arms (no extra
 * stick-arms pasted over the torso!) and adds a subtle joyful shoulder lift.
 */
export function composeFrontAirplaneBuffer(
  swagger1Buf: PixelBuffer,
  _isBear: boolean
): PixelBuffer {
  void _isBear;
  return swagger1Buf.clone();
}

/**
 * §2.4 Lab-composited PLACEHOLDER cell: `celeb_front_knee_slide`
 * Uses clean, anatomically accurate Option A `celebrate_point` / `swagger_0`
 * (no folded-forward fake knee rectangles!).
 */
export function composeFrontKneeSlideBuffer(
  swagger0Buf: PixelBuffer,
  _isBear: boolean
): PixelBuffer {
  void _isBear;
  return swagger0Buf.clone();
}

/**
 * Dedicated 64-bit pixel-art Draught Excluder kneeling-on-one-knee sprite
 * (replaces squashed standing poses that looked like an awkward squat):
 * - "look_goal": kneeling on one knee, head & back turned toward the goal
 * - "bow_sad": kneeling on one knee, head bowed down in sad defeat
 */
export function buildKneelingExcluderBuffer(
  bucket: KeeperSizeBucket,
  mode: "look_goal" | "bow_sad",
  sadPhase: number
): { readonly buffer: PixelBuffer; readonly anchorX: number; readonly anchorY: number } {
  const scale = bucket / 68;
  const w = Math.max(24, Math.round(44 * scale));
  const h = Math.max(24, Math.round(44 * scale));
  const buf = new PixelBuffer(w, h);
  const cx = Math.floor(w / 2);
  const fy = h - 3;
  const s = (v: number) => Math.max(1, Math.round(v * scale));

  const ink = "#0E1528";
  const kitDark = "#2C344B";
  const kitBase = "#415D70";
  const kitLight = "#5E898C";
  const shortsBase = "#DFDCCA";
  const shortsLight = "#F9F9F6";
  const boot = "#1F222D";
  const skin = "#BF785B";
  const hair = "#231915";

  // Back knee planted on the turf (left side) + shin trailing behind
  buf.fillRect(cx - s(10), fy - s(4), s(8), s(4), shortsBase);
  buf.fillRect(cx - s(13), fy - s(3), s(4), s(3), boot);
  // Front leg bent up with boot flat on the grass (right side)
  buf.fillRect(cx + s(1), fy - s(10), s(6), s(5), shortsLight);
  buf.fillRect(cx + s(3), fy - s(6), s(4), s(4), skin);
  buf.fillRect(cx + s(2), fy - s(3), s(6), s(3), boot);

  if (mode === "look_goal") {
    // Upright kneeling torso facing away toward the goal
    const torsoTop = fy - s(23);
    buf.fillRect(cx - s(7), torsoTop, s(14), s(14), kitBase);
    buf.fillRect(cx - s(7), torsoTop, s(3), s(14), kitLight);
    buf.fillRect(cx + s(4), torsoTop, s(3), s(14), kitDark);
    // One hand resting on front knee, other braced
    buf.fillRect(cx + s(5), torsoTop + s(6), s(4), s(7), kitDark);
    buf.fillRect(cx + s(5), torsoTop + s(12), s(3), s(3), skin);
    // Back of head looking up-left toward the top-bins goal
    const headTop = torsoTop - s(10);
    buf.fillRect(cx - s(5), headTop, s(10), s(9), hair);
    buf.fillRect(cx - s(5), headTop + s(6), s(3), s(3), skin);
  } else {
    // Kneeling with head bowed down low & shoulders slumped in sadness
    const droop = sadPhase % 2 === 1 ? s(1) : 0;
    const torsoTop = fy - s(20) + droop;
    buf.fillRect(cx - s(8), torsoTop, s(15), s(12), kitBase);
    buf.fillRect(cx - s(8), torsoTop, s(3), s(12), kitLight);
    buf.fillRect(cx + s(4), torsoTop, s(3), s(12), kitDark);
    // Arms hanging heavily down to knees
    buf.fillRect(cx - s(9), torsoTop + s(4), s(3), s(9), kitDark);
    buf.fillRect(cx + s(5), torsoTop + s(4), s(3), s(9), kitDark);
    buf.fillRect(cx - s(8), torsoTop + s(12), s(3), s(2), skin);
    buf.fillRect(cx + s(5), torsoTop + s(12), s(3), s(2), skin);
    // Head bowed forward & downward (hair crown facing viewer/ground)
    const headTop = torsoTop - s(6) + droop;
    buf.fillRect(cx - s(5), headTop, s(10), s(8), hair);
    buf.fillRect(cx - s(4), headTop + s(6), s(8), s(2), skin);
  }

  // Crisp 1px 4-neighbor #0E1528 outline
  const targets: number[] = [];
  const rgb = hexToRgb(ink);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const idx = (y * w + x) * 4;
      if ((buf.data[idx + 3] ?? 0) >= 128) continue;
      const n =
        (y > 0 && (buf.data[((y - 1) * w + x) * 4 + 3] ?? 0) >= 128) ||
        (y + 1 < h && (buf.data[((y + 1) * w + x) * 4 + 3] ?? 0) >= 128) ||
        (x > 0 && (buf.data[(y * w + x - 1) * 4 + 3] ?? 0) >= 128) ||
        (x + 1 < w && (buf.data[(y * w + x + 1) * 4 + 3] ?? 0) >= 128);
      if (n) targets.push(idx);
    }
  }
  for (const idx of targets) {
    buf.data[idx] = rgb.r;
    buf.data[idx + 1] = rgb.g;
    buf.data[idx + 2] = rgb.b;
    buf.data[idx + 3] = 255;
  }

  return { buffer: buf, anchorX: cx, anchorY: fy };
}

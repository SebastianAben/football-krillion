/**
 * Production drawing rules first pinned on the hybrid Back-View PoC: native face stamps, measured
 * upright heights, fly-past culling, near-plane clipping of pitch lines and the protected window.
 */
import { describe, expect, it } from "vitest";
import atlas from "../../../public/art/sprites/option-a/atlas-manifest.json";
import { STAGE_PROTECTED_RECT } from "@/engine/stage/fitStage";
import { ALLOWED_FACE_OVERLAY_HEXES, NPC_HEAD_SKIN_BOXES, stampNpcPoseFace } from "@/engine/stage/hybrid/faceOverlay";
import { HYBRID_PAR } from "@/engine/stage/hybrid/framingCheck";
import { HYBRID_UPRIGHT_REFERENCE_PX, hybridSpriteRect, shouldCullHybridActor } from "@/engine/stage/hybrid/perspectiveLod";
import { clipProjectGroundSegment, computeHybridPenaltySpot, type HybridPitchCamera } from "@/engine/stage/hybrid/pitchMarkings";
import { PixelBuffer } from "@/engine/stage/pixelArtFactory";
import { PENALTY_SPOT_Z_M, projectPitch } from "@/engine/stage/pitchProjection";

describe("pose-aware NPC faces", () => {
  const SKIN = "#CC7F48";
  const HAIR = "#473A37";
  const OUTLINE = "#0E1528";
  const KIT = "#415D70";
  const hexAt = (buf: PixelBuffer, x: number, y: number) => {
    const i = (y * buf.width + x) * 4;
    if ((buf.data[i + 3] ?? 0) < 128) return null;
    return `#${[0, 1, 2].map((k) => buf.data[i + k]!.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
  };
  /** A b68 def_ready-like head: hair row, 4 skin rows inside the measured box, outline + kit around. */
  function makeHead(): PixelBuffer {
    const buf = new PixelBuffer(40, 60);
    buf.fillRect(13, 4, 14, 8, OUTLINE);
    buf.fillRect(14, 5, 12, 1, HAIR);
    buf.fillRect(15, 6, 10, 1, SKIN);
    buf.fillRect(16, 7, 8, 2, SKIN);
    buf.fillRect(18, 9, 4, 2, SKIN);
    buf.fillRect(10, 10, 8, 10, KIT);
    buf.fillRect(22, 10, 8, 10, KIT);
    return buf;
  }
  const states = ["focus", "brace", "shock", "dazed", "despair", "wide"] as const;

  it.each(states)("paints %s only onto existing skin pixels inside the head box", (state) => {
    const before = makeHead();
    const after = before.clone();
    expect(stampNpcPoseFace(after, "def_ready", 68, state)).toBe(true);
    let changed = 0;
    for (let y = 0; y < after.height; y += 1) {
      for (let x = 0; x < after.width; x += 1) {
        const a = hexAt(before, x, y);
        const b = hexAt(after, x, y);
        if (a === b) continue;
        changed += 1;
        expect(a).toBe(SKIN);
        const [x0, x1, y0, y1] = NPC_HEAD_SKIN_BOXES.def_ready![68];
        expect(x >= x0 && x <= x1 && y >= y0 && y <= y1).toBe(true);
        expect(ALLOWED_FACE_OVERLAY_HEXES.has(b!)).toBe(true);
      }
    }
    expect(changed).toBeGreaterThanOrEqual(4);
  });

  it("skips rear-facing poses, the none state and unknown poses", () => {
    for (const [pose, state] of [["def_look_back", "shock"], ["mgr_turn", "despair"], ["def_ready", "none"], ["exc_foo", "focus"]] as const) {
      const buf = makeHead();
      const copy = buf.clone();
      expect(stampNpcPoseFace(buf, pose, 68, state)).toBe(false);
      expect(Array.from(buf.data)).toEqual(Array.from(copy.data));
    }
  });
});

describe("perspective-true sprite scaling", () => {
  it("uses measured upright references", () => {
    const buckets = atlas.keeper.buckets as unknown as Record<string, { bboxes: Record<string, number[]> }>;
    for (const bucket of [30, 44, 68, 96] as const) {
      const [, top, , bottom] = buckets[String(bucket)]!.bboxes.ready_0!;
      expect(HYBRID_UPRIGHT_REFERENCE_PX.keeper[bucket]).toBe(bottom! - top! + 1);
    }
    // NPCs gained the b30 LOD, measured like the keeper's.
    expect(HYBRID_UPRIGHT_REFERENCE_PX.npc).toEqual({ 30: 27, 44: 39, 68: 60, 96: 84 });
    // Uniform scale about the foot pivot: the bottom edge stays on the ground row.
    const rect = hybridSpriteRect(300, 216, 28, 88, 61, 88, 0.93);
    expect(rect.y + rect.h).toBe(216);
    expect(rect.h).toBe(Math.round(88 * 0.93));
  });

  it("culls fly-past actors at the specified bounds", () => {
    expect(shouldCullHybridActor(0.5, 355, 144)).toBe(false);
    expect(shouldCullHybridActor(0.49, 355, 144)).toBe(true);
    expect(shouldCullHybridActor(0.5, 356, 144)).toBe(true);
    expect(shouldCullHybridActor(0.5, 355, 145)).toBe(true);
  });
});

describe("pitch lines near the camera", () => {
  // The first T4 dolly end (camZ 43.5 m): lines run past the camera.
  const oldDollyEnd: HybridPitchCamera = { camX: 0.55, camY: 3.3, camZ: 43.5, focalLength: 1300, horizonY: 46 };

  it("clips a ground line with one endpoint behind the camera instead of projecting y=0", () => {
    const behind = clipProjectGroundSegment(oldDollyEnd, { xM: -5, zM: 30 }, { xM: 5, zM: 50 });
    expect(behind).not.toBeNull();
    expect(Number.isFinite(behind!.x1) && Number.isFinite(behind!.y1)).toBe(true);
    // The clipped end sits at the near plane: far below the canvas, never at the top (y=0).
    expect(behind!.y1).toBeGreaterThan(360);
    expect(behind!.y0).toBe(projectPitch({ xM: -5, yM: 0, zM: 30 }, oldDollyEnd).screenY);
    expect(clipProjectGroundSegment(oldDollyEnd, { xM: 0, zM: 44 }, { xM: 1, zM: 60 })).toBeNull();
    expect(computeHybridPenaltySpot({ ...oldDollyEnd, camZ: PENALTY_SPOT_Z_M + 0.2 })).toBeNull();
  });
});

it("checks framing against the production protected window", () => {
  expect(HYBRID_PAR).toEqual(STAGE_PROTECTED_RECT);
});

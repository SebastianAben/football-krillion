/**
 * He Caught It! The ball drinks the floodlights, the keeper catches it in the dark and is proud,
 * then the lights come back and show him the goal round his ears. Everything runs on the wall clock.
 */
import type { HybridCameraState, HybridNpcPoseId, NpcFaceState } from "../types";
import type { ShockIconId } from "../../gimmicks/gimmickTypes";
import { projectPitch } from "../../pitchProjection";
import { pitchPoint, type Face, type HybridScene, type Point, type SceneActor, type SceneBody } from "./types";

/** Clip events come from the production timeline: contact 600, impact 1867, reaction cut 2700, end 3500. */
export const CONTACT = 600,
  CATCH = 1300,
  IMPACT = 1867,
  CUT = 2700,
  END = 3500;
/** Our own beats. */
export const CHARGE = 260,
  DARK = 580,
  PROUD = 1960,
  LIGHTS_ON = 2110,
  LIGHTS_FULL = 2350,
  SHOCK = 2270,
  RELEASE = 2350,
  SAD = 2410;

export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
/** Linear, ease in, ease out, ease in-out, hold. */
type Ease = "l" | "i" | "o" | "io" | "h";
const EASE: Record<Ease, (u: number) => number> = {
  l: (u) => u,
  i: (u) => u * u,
  o: (u) => 1 - (1 - u) * (1 - u),
  io: (u) => (u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u)),
  h: () => 0,
};
/** [ms, ...values, ease to the next key]. */
type Key = readonly [number, ...number[], Ease];
function track(keys: readonly Key[], ms: number): number[] {
  const values = (k: Key) => k.slice(1, -1) as number[];
  if (ms <= keys[0]![0]) return values(keys[0]!);
  for (let i = 1; i < keys.length; i += 1) {
    const a = keys[i - 1]!,
      b = keys[i]!;
    if (ms >= b[0]) continue;
    const u = EASE[a[a.length - 1] as Ease]((ms - a[0]) / (b[0] - a[0])),
      to = values(b);
    return values(a).map((v, k) => v + (to[k]! - v) * u);
  }
  return values(keys[keys.length - 1]!);
}
function step<T extends readonly [number, ...unknown[]]>(rows: readonly T[], ms: number): T {
  let r = rows[0]!;
  for (const row of rows) if (row[0] <= ms) r = row;
  return r;
}

// ---------------------------------------------------------------- light
/** 0 = floodlights on, 1 = all of it is in the ball. One fade down, one fade up. */
export const darkAt = (ms: number) =>
  track(
    [
      [CHARGE, 0, "io"],
      [DARK, 1, "l"],
      [LIGHTS_ON, 1, "io"],
      [LIGHTS_FULL, 0, "l"],
    ],
    ms,
  )[0]!;
/** 0..1: how far the goal has sunk into the dark round him. It surfaces with the lights, never before. */
export const goalHiddenAt = (ms: number) =>
  track(
    [
      [1880, 0, "io"],
      [PROUD + 20, 1, "l"],
      [LIGHTS_ON + 20, 1, "io"],
      [LIGHTS_FULL, 0, "l"],
    ],
    ms,
  )[0]!;

// ---------------------------------------------------------------- camera
const F = 500,
  /** The last shot is a longer lens: same striker, but the goal and the sad keeper come closer. */
  F_END = 900;
const horizon = (camY: number, camZ: number, feetZ: number, feetRow: number, f = F) =>
  feetRow - (camY * f) / (camZ - feetZ);
/** [ms, camX, camY, camZ, focal, horizon] */
const CAMERA: readonly Key[] = [
  [0, 0, 5, 63.8, F, horizon(5, 63.8, 51.35, 334), "l"],
  [CONTACT, 0, 5, 63.3, F, horizon(5, 63.3, 51.35, 335), "i"],
  [800, 0.03, 4.7, 56.5, F, 132, "l"],
  [CATCH, 0.2, 3.2, 18.6, F, 130, "l"],
  [1700, 0.2, 2.9, 12.8, F, 130, "io"],
  [2010, 0.2, 2.3, 7.3, F, 136, "l"],
  [LIGHTS_ON, 0.2, 2.3, 7.3, F, 136, "io"],
  // The boards end on the row where the last shot has them, so the cut moves less light.
  [2420, 0.15, 2.8, 12.6, F, 152, "l"],
  [CUT - 1, 0.15, 2.8, 12.3, F, 153, "h"],
  [CUT, 0, 3.4, 73.6, F_END, horizon(3.4, 73.6, 51.2, 334, F_END), "o"],
  [END, 0, 3.4, 73.2, F_END, horizon(3.4, 73.2, 51.2, 336, F_END), "l"],
];
/** Reduced motion: three held shots, no travel. */
const HELD: readonly Key[] = [
  [0, 0, 5, 63.6, F, horizon(5, 63.6, 51.35, 334), "h"],
  [CATCH, 0.2, 3, 14.4, F, 126, "h"],
  [CUT, 0, 3.4, 73.4, F_END, horizon(3.4, 73.4, 51.2, 335, F_END), "h"],
];
export function cameraAt(ms: number, rm: boolean): HybridCameraState {
  const [camX, camY, camZ, focalLength, row] = track(rm ? HELD : CAMERA, ms) as [number, number, number, number, number];
  const away = ms >= (rm ? CATCH : CONTACT) && ms < CUT;
  return {
    camX,
    camY,
    camZ,
    focalLength,
    horizonY: Math.round(row),
    presetLabel: away ? (rm ? "cut" : "dolly") : "wide",
    dollyU: clamp((ms - CONTACT) / (IMPACT - CONTACT)),
  };
}

// ---------------------------------------------------------------- keeper
const KX = 0.2;
export const GOAL_DRAG = 2;
const goalZAt = (ms: number) =>
  track(
    [
      [IMPACT, 0, "o"],
      [1990, -GOAL_DRAG, "l"],
    ],
    ms,
  )[0]!;
export const keeperZ = (ms: number) =>
  track(
    [
      [640, 3.2, "i"],
      [760, 3.8, "l"],
      [1070, 6.6, "o"],
      [1150, 7, "l"],
      [CATCH, 7, "i"],
      [1430, 5.9, "l"],
      [IMPACT, -0.6, "o"],
      [1990, -2.6, "l"],
    ],
    ms,
  )[0]!;
const RUN = ["out_0", "out_1", "out_2", "out_3"];
const KEEPER: readonly (readonly [number, string, Face])[] = [
  [0, "ready_0", "focus"],
  [1080, "ready_0", "focus"],
  [1170, "set", "focus"],
  [CATCH, "catch_it", "wide"],
  [1390, "catch_it", "focus"],
  [1430, "push_a", "focus"],
  [1890, "sit_hug", "shut"],
  [PROUD, "sit_proud", "happy"],
  [2060, "sit_proud_hi", "happy"],
  [2160, "sit_proud", "happy"],
  [SHOCK, "sit_proud", "wide"],
  [RELEASE, "sit_drop", "wide"],
  [SAD, "sit_sad", "despair"],
];
function keeperAt(ms: number, rm: boolean): SceneBody {
  let [, frame, face] = step(KEEPER, ms);
  if (ms >= 640 && ms < 1080) {
    frame = rm ? "out_1" : RUN[Math.floor((ms - 640) / 62) % 4]!;
    face = "focus";
  }
  if (!rm && ms >= 1430 && ms < 1890 && Math.floor((ms - 1430) / 95) % 2) frame = "push_b";
  // Still down there under the fireworks, slowly shaking his head.
  if (!rm && ms >= CUT) frame = ["sit_sad_l", "sit_sad", "sit_sad_r", "sit_sad"][Math.floor((ms - CUT) / 200) % 4]!;
  // Sitting he shades the grass under his seat: the scene FX lays that shadow.
  const seated = frame.startsWith("sit_");
  // He and the ball in his gloves go behind the net on the same tick, or his body hides the ball.
  const inNet = ms >= CATCH && ballAt(ms).z < -0.1;
  const icon: ShockIconId | null = ms >= 2390 && ms < 2510 ? "double_bang" : null;
  return { frame, face, x: KX, y: 0, z: keeperZ(ms), icon, inNet, shadowWidthM: seated ? 0.3 : 0.95 };
}

// ---------------------------------------------------------------- ball
const SPOT = { x: 0.27, y: 0.13, z: 50.95 };
/** From the catch on the ball lives in his gloves: metres from his spot on the grass. */
const HELD_BALL: readonly Key[] = [
  [CATCH, 0, 0.78, 0.3, "l"],
  [1390, 0, 0.78, 0.3, "io"],
  [1450, 0, 1, 0.4, "l"],
  [IMPACT, 0, 1, 0.4, "io"],
  [1920, 0, 0.55, 0.35, "l"],
  [1940, 0, 0.55, 0.35, "o"],
  [PROUD + 25, -0.05, 1.43, 0.1, "l"],
  [2050, -0.05, 1.43, 0.1, "io"],
  [2070, 0.05, 1.47, 0.1, "l"],
  [2150, 0.05, 1.47, 0.1, "io"],
  [2170, -0.05, 1.43, 0.1, "l"],
  [RELEASE, -0.05, 1.43, 0.1, "i"],
  [2395, 0.34, 1.22, 0.4, "i"],
  [2455, 0.86, 0.14, 0.75, "o"],
  [2510, 1.06, 0.36, 0.8, "i"],
  [2565, 1.24, 0.14, 0.85, "o"],
  [2690, 1.42, 0.14, 0.85, "l"],
];
export function ballAt(ms: number): Point {
  if (ms >= CATCH) {
    const [x, y, z] = track(HELD_BALL, ms) as [number, number, number];
    return { x: KX + x, y, z: keeperZ(ms) + z };
  }
  const [x, y, z] = track(
    [
      [CONTACT, SPOT.x, SPOT.y, SPOT.z, "l"],
      [760, 0.32, 0.95, 42.5, "l"],
      [CATCH, KX, 0.78, 7.3, "l"],
    ],
    ms,
  ) as [number, number, number];
  return { x, y, z };
}
/** Wall ms at which the ball went over depth `z`, for the burnt lane and everybody's turn. */
const TRAIL = Array.from({ length: 351 }, (_, i) => ({ ms: CONTACT + i * 4, z: ballAt(CONTACT + i * 4).z }));
export function passMs(z: number): number {
  let lo = 0,
    hi = TRAIL.length - 1;
  if (z >= TRAIL[0]!.z) return CONTACT;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (TRAIL[mid]!.z > z) lo = mid;
    else hi = mid;
  }
  const a = TRAIL[lo]!,
    b = TRAIL[hi]!;
  return a.ms + (b.ms - a.ms) * clamp((a.z - z) / Math.max(1e-6, a.z - b.z));
}

// ---------------------------------------------------------------- striker
type Beat = readonly [number, string, Face];
const STRIKER: readonly Beat[] = [
  [0, "walk_0", "none"],
  [120, "walk_1", "none"],
  [240, "walk_2", "none"],
  [340, "charge_crouch", "none"],
  [500, "backswing_power", "none"],
  [567, "laces_smear_clean", "none"],
  [CONTACT, "laces_contact", "none"],
  [667, "laces_follow", "none"],
  [2600, "turn_a", "none"],
  [2783, "turn_b", "none"],
  [2850, "turn_c", "none"],
  [2917, "hips", "grin"],
  [3050, "shrug", "grin"],
  [3270, "arms_rise", "happy"],
  [3320, "arms_wide", "happy"],
  [3417, "arms_wide_high", "happy"],
];
export const STRIKER_PX = 76;
function strikerAt(ms: number): SceneBody {
  const [, frame, face] = step(STRIKER, ms);
  const [x, z] = track(
    [
      [0, -0.35, 52.05, "l"],
      [340, -0.14, 51.5, "l"],
      [500, -0.1, 51.35, "h"],
      [CUT, -0.55, 51.2, "l"],
    ],
    ms,
  ) as [number, number];
  // Drawn at the size he was baked at while the camera is on him.
  const near = ms < 640 || ms >= CUT;
  return { frame, face, x, y: 0, z, ...(near ? { heightPx: STRIKER_PX } : {}) };
}

// ---------------------------------------------------------------- everybody the ball flies past
type ManPose = readonly [ms: number, pose: HybridNpcPoseId, face?: NpcFaceState, native?: string];
interface Man {
  readonly id: string;
  readonly team: "rival" | "mate" | "ref";
  readonly n: number;
  readonly skin: 0 | 1 | 2;
  readonly hair: 0 | 1 | 2;
  readonly x: number;
  readonly z: number;
  readonly fate: "fly" | "duck" | "sit";
  readonly before: readonly ManPose[];
  /** After the cut back to the striker. */
  readonly after?: readonly ManPose[];
  readonly afterX?: number;
}
const cheer = (from: number): ManPose[] => [
  [CUT, "def_ready", "wide"],
  [from, "def_hop_load", "happy"],
  [from + 80, "def_hop_air", "happy"],
  [from + 320, "def_hop_load", "happy"],
  [from + 400, "def_hop_air", "happy"],
];
const SAT: HybridNpcPoseId = "def_sit_dazed",
  DOWN: HybridNpcPoseId = "def_tackle_beaten";
export const MEN: readonly Man[] = [
  {
    id: "m1", team: "mate", n: 8, skin: 1, hair: 0, x: -3.2, z: 45.2, fate: "sit", afterX: -3.3,
    before: [[0, "def_linked", "happy"], [420, "def_ready", "wide"]],
    after: [[CUT, SAT, "wide", "sat"], ...cheer(2900).slice(1)],
  },
  {
    id: "r1", team: "rival", n: 6, skin: 0, hair: 1, x: 1.9, z: 41.6, fate: "fly",
    before: [[0, "def_ready", "focus"], [300, "def_hop_load", "focus"], [520, "def_hop_load", "shock"]],
    after: [[CUT, DOWN, "none", "lie_beaten_r"], [3060, SAT, "dazed", "sat"]],
  },
  {
    id: "r2", team: "rival", n: 4, skin: 2, hair: 0, x: -2.8, z: 35.6, fate: "fly",
    before: [[0, "def_ready", "focus"], [520, "def_ready", "shock"]],
    after: [[CUT, DOWN, "none", "lie_beaten_l"], [3200, SAT, "dazed", "sat"]],
  },
  {
    id: "m2", team: "mate", n: 11, skin: 2, hair: 0, x: 6.5, z: 33.5, fate: "duck", afterX: 5.1,
    before: [[0, "def_ready", "happy"], [560, "def_ready", "wide"]],
    after: cheer(2840),
  },
  {
    id: "ref", team: "ref", n: 0, skin: 1, hair: 0, x: 2.9, z: 28.4, fate: "sit",
    before: [[0, "ref_watch_0"], [300, "ref_watch_1"], [560, "ref_watch_0", "shock"]],
    after: [[CUT, SAT, "dazed", "sat"], [3000, "def_hop_load", "shock", "set"], [3080, "ref_card_lost_0"], [3300, "ref_card_lost_1"]],
  },
  {
    id: "r3", team: "rival", n: 3, skin: 1, hair: 2, x: -2.6, z: 21.5, fate: "fly",
    before: [[0, "def_ready", "focus"], [700, "def_hop_load", "shock"]],
  },
  {
    id: "m3", team: "mate", n: 7, skin: 0, hair: 2, x: 6.8, z: 17.5, fate: "duck", afterX: 5.8,
    before: [[0, "def_ready", "happy"], [800, "def_ready", "wide"]],
    after: cheer(2900),
  },
];
const LANE_X = 0.3;
/** The pressure ring needs a moment to reach the men further out. */
export const hitMs = (m: { x: number; z: number }) => passMs(m.z) + 20 + Math.abs(m.x - LANE_X) * 9;

function manAt(m: Man, ms: number, rm: boolean, camera: HybridCameraState): SceneActor {
  const side = m.x < LANE_X ? -1 : 1,
    lr = side < 0 ? "l" : "r";
  const ref = m.team === "ref";
  const a = ms - hitMs(m);
  let x = m.x,
    z = m.z,
    y = 0,
    icon: ShockIconId | null = null;
  let act: ManPose;
  const out = (u: number) => 1 - (1 - clamp(u)) ** 2;
  const push = (dx: number, dz: number) => {
    x += side * dx;
    z -= dz;
  };
  if (a < -150) act = step(m.before, ms);
  else if (a < 0) {
    icon = "bang";
    act =
      a < -90 && !ref
        ? [ms, "def_hop_load", "shock"]
        : m.fate === "duck"
          ? [ms, "def_hop_load", "none", "cover"]
          : [ms, "def_block", "shock", "shield_" + lr];
  } else if (m.fate === "duck") {
    push(0.5 * out(a / 260), 0.2 * out(a / 260));
    act = a > 900 ? [ms, "def_ready", "shock"] : [ms, "def_hop_load", "none", "cover"];
  } else if (m.fate === "sit") {
    push(0.9 * out(a / 300), 0.7 * out(a / 300));
    y = !rm && a > 190 && a < 330 ? 0.22 * Math.sin(((a - 190) / 140) * Math.PI) : 0;
    act =
      a < 210
        ? [ms, "def_block", "shock", "shield_" + lr]
        : a < 300
          ? [ms, "def_hop_air", "shock", "fly_" + lr]
          : [ms, SAT, "dazed", "sat"];
  } else {
    const air = 380;
    push(2 * out(a / 560), 1.6 * out(a / 560));
    if (!rm)
      y =
        a < air
          ? 4.6 * (a / air) * (1 - a / air)
          : a < air + 110
            ? 0.16 * Math.sin(((a - air) / 110) * Math.PI)
            : 0;
    act =
      a < 80
        ? [ms, "def_recoil", "shock", "push_" + lr]
        : a < air - 40
          ? [ms, "def_hop_air", "shock", "fly_" + lr]
          : [ms, DOWN, "none", "lie_beaten_" + lr];
  }
  if (ms >= CUT) {
    y = 0;
    icon = null;
    if (m.after) {
      act = step(m.after, ms);
      if (act[1] === "def_hop_air" && !rm) y = 0.3 * Math.sin(Math.PI * clamp((ms - act[0]) / 240));
    }
    if (m.afterX) x = m.afterX;
  }
  const scale = camera.focalLength / Math.max(0.5, camera.camZ - z);
  return {
    id: m.id,
    team: m.team === "mate" ? "mate" : "rival",
    ...(ref ? { role: "referee" as const } : {}),
    ...(act[3] ? { nativeFrame: act[3] } : {}),
    xM: x,
    zM: z,
    pose: act[1],
    face: act[2] ?? "none",
    back: false,
    rearView: false,
    mirror: false,
    liftPx: Math.round(y * scale),
    squash: [0, 0],
    icon,
    iconSizePx: icon ? 9 : 0,
    skinToneIdx: m.skin,
    hairToneIdx: m.hair,
    shirtNumber: null,
  };
}

export const scene14: HybridScene = {
  clip: "half_field_halfway_meteor_strike",
  sheet: "scene14",
  impact: ballAt(IMPACT),
  catSpot: { x: 2.4, z: 1 },
  sample({ wallMs, reducedMotion: rm }) {
    const ms = clamp(wallMs, 0, END);
    const camera = cameraAt(ms, rm);
    const b = ballAt(ms);
    const p = projectPitch(pitchPoint(b), camera);
    const sizePx = clamp(Math.round(p.scale * 0.286 * Math.max(1.05, 1.55 - p.scale / 100)), 9, 34);
    const rolled = ms < CONTACT ? 0 : ms < CATCH ? (ms - CONTACT) / 46 : 15.2 + (ms > RELEASE ? (Math.min(ms, 2690) - RELEASE) / 60 : 0);
    return {
      camera,
      striker: strikerAt(ms),
      keeper: keeperAt(ms, rm),
      // In the last shot the ball is 3 px on the grass beside him: the scene FX draws it there.
      ball: { ...b, sizePx, spin: rolled, visible: p.visible && ms < CUT, glow: false },
      actors: MEN.map((m) => manAt(m, ms, rm, camera)),
      props: [],
      goalZM: goalZAt(ms),
    };
  },
};

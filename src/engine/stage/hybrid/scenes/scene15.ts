/** The Selfie. One lens on a tripod: on the grass only people and the ball move. Runs on the wall clock. */
import type { HybridCameraState, HybridNpcPoseId, HybridRigKind, NpcFaceState } from "../types";
import type { Face, HybridScene, Point, SceneActor, SceneBody } from "./types";

export const CONTACT = 700,
  FLIGHT = 767,
  IMPACT = 2267,
  FLASH = 2433,
  PHOTO = 3000,
  END = 3500;

// ---------------------------------------------------------------- helpers
type Keys = readonly (readonly number[])[];
type Ease = "l" | "o" | "i" | "io";
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const EASE: Record<Ease, (t: number) => number> = {
  l: (t) => t,
  o: (t) => 1 - (1 - t) ** 2,
  i: (t) => t * t,
  io: (t) => t * t * (3 - 2 * t),
};
/** [ms, ...values], one ease per gap. */
function path(keys: Keys, ms: number, ease: readonly Ease[] = []): number[] {
  const i = keys.findIndex((k) => ms < k[0]!);
  if (i === 0) return keys[0]!.slice(1);
  if (i < 0) return keys.at(-1)!.slice(1);
  const a = keys[i - 1]!,
    b = keys[i]!,
    u = EASE[ease[i - 1] ?? "l"]((ms - a[0]!) / (b[0]! - a[0]!));
  return a.slice(1).map((v, j) => v + (b[j + 1]! - v) * u);
}
function step<T extends readonly [number, ...unknown[]]>(rows: readonly T[], ms: number): T {
  let row = rows[0]!;
  for (const r of rows) if (ms >= r[0] - 0.5) row = r;
  return row;
}

// ---------------------------------------------------------------- camera
/** 14 px/m on the goal line (row 169), 48 px/m on the centre spot. */
const GOAL_PX = 14,
  SPOT_PX = 48,
  STAND_Z = 52.75,
  BACK = (GOAL_PX * STAND_Z) / (SPOT_PX - GOAL_PX);
const CAMERA: HybridCameraState = {
  camX: 0.45,
  camY: 4.2,
  camZ: STAND_Z + BACK,
  focalLength: SPOT_PX * BACK,
  horizonY: 169 - 4.2 * GOAL_PX,
  presetLabel: "wide",
  dollyU: 0,
};
/** Grass point under a canvas pixel. */
function groundAt(col: number, row: number) {
  const scale = (row - CAMERA.horizonY) / CAMERA.camY;
  return { x: CAMERA.camX + (col - 320) / scale, z: CAMERA.camZ - CAMERA.focalLength / scale };
}

// ---------------------------------------------------------------- ball
const SPOT = [0, 0.11, 52.5] as const;
/** [ms, x, y, z] from the boot to the net, then down the net and one bounce. */
const FLIGHT_KEYS: Keys = [
  [FLIGHT, ...SPOT],
  [1000, -0.6, 1.5, 43],
  [1320, -1.7, 3.7, 31],
  [1680, -2.5, 7.0, 17],
  [IMPACT, -2.4, 1.75, -1.9],
];
const NET_KEYS: Keys = [
  [IMPACT, -2.4, 1.75, -1.9],
  [2330, -2.4, 1.7, -2.15],
  [2480, -2.42, 1.45, -2.05],
  [2650, -2.45, 0.11, -1.9],
  [2730, -2.48, 0.38, -1.88],
  [2810, -2.52, 0.11, -1.85],
  [3000, -2.62, 0.11, -1.8],
];
/** Smooth curve through the flight keys (C1 at the joins, natural ends). */
function flight(ms: number): number[] {
  const k = FLIGHT_KEYS,
    i = Math.max(1, k.findIndex((r) => ms < r[0]!)),
    a = k[i - 1]!,
    b = k[i]!,
    p = k[i - 2],
    n = k[i + 1],
    dt = b[0]! - a[0]!,
    u = (ms - a[0]!) / dt;
  return [1, 2, 3].map((j) => {
    const slope = (q: readonly number[], r: readonly number[]) => (r[j]! - q[j]!) / (r[0]! - q[0]!);
    const s = slope(a, b),
      m0 = p ? slope(p, b) : 1.5 * s - 0.5 * slope(a, n!),
      m1 = n ? slope(a, n) : 1.5 * s - 0.5 * slope(p!, b);
    const u2 = u * u,
      u3 = u2 * u;
    return (
      (2 * u3 - 3 * u2 + 1) * a[j]! +
      (u3 - 2 * u2 + u) * dt * m0 +
      (-2 * u3 + 3 * u2) * b[j]! +
      (u3 - u2) * dt * m1
    );
  });
}
export function ballAt(ms: number): Point {
  const [x, y, z] = (ms <= FLIGHT ? SPOT : ms < IMPACT ? flight(ms) : path(NET_KEYS, ms)) as [number, number, number];
  return { x, y, z };
}

// ---------------------------------------------------------------- striker
/** Canvas pixel of his ground point at the kick. */
const STAND = [337, 312] as const;
type Offsets = Record<string, readonly [number, number]>;
/**
 * Pixel offset of each frame that keeps the standing boot on one spot of grass, measured on the boot
 * probes of the baked poses (left boot down k0-k3, right k4-k6, left k7-n_follow, right from n_cross).
 */
const LOCK: Record<HybridRigKind, Offsets> = {
  striker: {
    k0: [-3, 26], k1: [-3, 23], k2: [-6, 21], k3: [-5, 18], k4: [-6, 14], k5: [-5, 11], k6: [-3, 9], k7: [-6, 2],
    n_load: [-4, -3], n_load2: [-2, -2], n_hit: [0, 0], n_follow: [2, 1], n_cross: [-14, 0], n_side: [-12, -2],
    n_front: [-16, -3], p_reach: [-15, -3], p_pull: [-17, -5], p_lift: [-15, -5], p_pose: [-16, -5],
    p_vee: [-15, -4], p_vee1: [-15, -5],
  },
  bear: {
    k0: [-3, 26], k1: [-3, 24], k2: [-6, 21], k3: [-5, 18], k4: [-6, 14], k5: [-5, 11], k6: [-2, 9], k7: [-6, 2],
    n_load: [-4, -3], n_load2: [-2, -3], n_hit: [0, 0], n_follow: [2, 1], n_cross: [-14, 0], n_side: [-11, -2],
    n_front: [-15, -2], p_reach: [-13, -2], p_pull: [-15, -4], p_lift: [-13, -4], p_pose: [-14, -4],
    p_vee: [-13, -3], p_vee1: [-13, -4],
  },
};
/** [ms, frame, face, eyes]. The faces are drawn by the scene effects. */
const ACTING: readonly (readonly [number, string, Face, (-1 | 0 | 1)?])[] = [
  ...["k0", "k1", "k2", "k3", "k4", "k5", "k6", "k7"].map((f, i) => [Math.round(i * 58.4), f, "none"] as const),
  // He strikes it with his back to us; the face comes round with the hop.
  [467, "n_load", "none"],
  [600, "n_load2", "none"],
  [683, "n_hit", "none"],
  [817, "n_follow", "none"],
  [950, "n_cross", "grin"],
  [1033, "n_side", "grin"],
  [1100, "n_front", "grin", -1],
  [1183, "p_reach", "focus"],
  [1350, "p_pull", "focus", 1],
  [1467, "p_lift", "focus", 1],
  [1583, "p_pose", "grin", 1],
  [1900, "p_vee", "grin", 1],
  [2183, "p_vee1", "happy", 1],
  [2667, "p_vee", "happy", 1],
  [2800, "p_lift", "grin", 1],
  [2900, "p_pull", "happy", 1],
];
const HOP = [917, 1034] as const;
function strikerAt(ms: number, rig: HybridRigKind) {
  const [, frame, face, lookDir = 0] = step(ACTING, ms),
    lock = LOCK[rig];
  let [dx, dy] = lock[frame]!,
    y = 0;
  if (ms >= HOP[0] && ms <= HOP[1]) {
    const u = (ms - HOP[0]) / (HOP[1] - HOP[0]),
      from = lock.n_follow!,
      to = lock.n_side!;
    dx = Math.round(from[0] + (to[0] - from[0]) * u);
    dy = Math.round(from[1] + (to[1] - from[1]) * u);
    y = (4 * Math.sin(Math.PI * u)) / SPOT_PX;
  }
  return { frame, face, lookDir, heightPx: 92, ...groundAt(STAND[0] + dx, STAND[1] + dy), y };
}

// ---------------------------------------------------------------- keeper
const KEEPER_KEYS: Keys = [
  [0, 0.5, 4.2, 0],
  [1050, 0.5, 4.2, 0],
  [1950, 0.9, 1.0, 0],
  [2070, 0.75, 0.9, 0],
  [2185, 0.3, 0.8, 0.5],
  [2300, -0.15, 0.7, 0],
  [2520, -0.45, 0.7, 0],
];
const KEEPER_ACTS: readonly (readonly [number, string])[] = [
  [0, "ready_0"],
  [250, "ready_1"],
  [500, "ready_0"],
  [750, "watch_up"],
  ...Array.from({ length: 9 }, (_, i) => [1050 + i * 110, i % 2 ? "backpedal_1" : "backpedal_0"] as const),
  [1950, "push_l"],
  [2070, "dive_high_l"],
  [2300, "land_slide_l"],
  [2620, "lie_beaten_l"],
];
/** Reads it late, leaves the grass for 0.23 s, lands short and slides on his chest. */
function keeperAt(ms: number): SceneBody {
  const [x, z, y] = path(KEEPER_KEYS, ms, ["l", "io", "l", "o", "i", "o"]) as [number, number, number];
  const frame = step(KEEPER_ACTS, ms)[1];
  return { frame, x, y, z, face: "none", heightPx: 28, shadowWidthM: ms >= 2070 ? 1.6 : 0.72 };
}

// ---------------------------------------------------------------- squad
type Act = readonly [ms: number, pose: HybridNpcPoseId, back?: boolean, face?: NpcFaceState];
interface Plan {
  readonly id: string;
  readonly team: "rival" | "mate";
  readonly n: number | null;
  readonly skin: 0 | 1 | 2;
  readonly hair: 0 | 1 | 2;
  readonly at: Keys;
  readonly ease?: readonly Ease[];
  readonly acts: readonly Act[];
  /** Start, count and gap of the celebration hops. */
  readonly hops?: readonly [number, number, number];
}
const run = (from: number, to: number, back: boolean, face?: NpcFaceState): Act[] =>
  Array.from({ length: Math.ceil((to - from - 1) / 100) }, (_, i) => [
    from + i * 100,
    i % 2 ? "def_close_run_1" : "def_close_run_0",
    back,
    face,
  ]);
const heads = (from: number): Act[] => [
  [from, "mgr_hands_head_0", false, "shock"],
  ...Array.from({ length: 5 }, (_, i): Act => [
    from + 300 + i * 280,
    i % 2 ? "mgr_hands_head_0" : "mgr_hands_head_1",
    false,
    i < 2 ? "shock" : "despair",
  ]),
];
const hopActs = ([from, n, gap]: readonly [number, number, number]): Act[] => [
  ...Array.from({ length: n }, (_, i): Act[] => [
    [from + i * gap, "def_hop_air", false, "happy"],
    [from + (i + 1) * gap - 50, "def_hop_load", false, "happy"],
  ]).flat(),
  [from + n * gap + 60, "def_hands_hips", false, "happy"],
];
const PLANS: readonly Plan[] = [
  {
    id: "t5_ref", team: "rival", n: null, skin: 1, hair: 1,
    at: [[0, -1.6, 32.3], [1500, -1.6, 32.3], [1900, -2.35, 34]], ease: ["l", "o"],
    acts: [
      [0, "ref_watch_0"], [500, "ref_watch_1"], [1000, "ref_watch_0"], [1290, "ref_duck"], [1500, "ref_blast_0"],
      [1590, "ref_blast_1"], [1680, "ref_blast_0"], [1770, "ref_blast_1"], [1900, "ref_card_lost_1"],
      [2267, "ref_card_lost_0"], [2700, "ref_card_lost_1"], [3000, "ref_card_lost_0"],
    ],
  },
  {
    // Charges from inside the phone frame, stops short, kicks nothing.
    id: "t5_r4", team: "rival", n: 4, skin: 2, hair: 0,
    at: [[0, 3.6, 43.2], [600, 3.2, 45.9], [760, 3.15, 46.1]], ease: ["l", "o"],
    acts: [
      ...run(0, 600, false, "focus"), [600, "def_ready", false, "brace"], [833, "def_recoil", false, "shock"],
      [1050, "def_look_back", true], ...heads(2317),
    ],
  },
  {
    id: "t5_r5", team: "rival", n: 5, skin: 0, hair: 1,
    at: [[0, -3.1, 36.4], [640, -3.1, 38.6], [800, -3.1, 38.8]], ease: ["l", "o"],
    acts: [
      ...run(50, 640, false, "focus"), [640, "def_ready", false, "focus"], [1083, "def_look_back", true], ...heads(2400),
    ],
  },
  {
    id: "t5_r8", team: "rival", n: 8, skin: 1, hair: 2,
    at: [[0, 2.0, 33]],
    acts: [[0, "def_ready", false, "focus"], [1250, "def_look_back", true], ...heads(2350)],
  },
  {
    id: "t5_m11", team: "mate", n: 11, skin: 1, hair: 0,
    at: [[0, -3.5, 27.5], [1450, -4.4, 21.5]],
    acts: [
      ...run(0, 1450, true), [1450, "def_look_back", true], [2350, "def_hop_air", false, "happy"],
      [2600, "def_hop_load", false, "happy"], [2660, "def_hands_hips", false, "happy"],
    ],
    hops: [2350, 1, 250],
  },
  {
    id: "t5_m9", team: "mate", n: 9, skin: 0, hair: 2,
    at: [[0, 3.9, 35], [1400, 4.3, 27.5]],
    acts: [...run(0, 1400, true), [1400, "def_look_back", true], ...hopActs([2350, 4, 270])],
    hops: [2350, 4, 270],
  },
  {
    // Sees the phone, sprints over to be in the picture.
    id: "t5_m7", team: "mate", n: 7, skin: 2, hair: 1,
    at: [[0, -2.0, 49.8], [1250, -2.0, 49.8], [1850, -0.72, 52.3]], ease: ["l", "io"],
    acts: [
      [0, "def_ready", true], [833, "def_look_back", true], [1250, "def_ready", false, "shock"],
      ...run(1330, 1850, false, "happy"), [1850, "def_hands_hips", false, "happy"],
      [2200, "def_hop_load", false, "happy"], [2250, "def_hop_air", false, "happy"],
      [2530, "def_hop_load", false, "happy"], [2620, "def_hands_hips", false, "happy"],
      [2750, "def_hop_load", false, "happy"], [2800, "def_hop_air", false, "happy"],
      [3070, "def_hop_load", false, "happy"], [3150, "def_hands_hips", false, "happy"],
    ],
    hops: [2250, 2, 275],
  },
];
/** #7 rests between his two jumps. */
const SECOND_JUMP = 2800;
function hopLift(plan: Plan, ms: number): number {
  if (!plan.hops) return 0;
  const [from, n, gap] = plan.hops;
  const jump = (start: number) => {
    const u = (ms - start) / gap;
    return u > 0 && u < 1 ? 4 * u * (1 - u) : 0;
  };
  if (plan.id === "t5_m7") return 0.2 * (jump(from) + jump(SECOND_JUMP));
  return 0.4 * Math.max(0, ...Array.from({ length: n }, (_, i) => jump(from + i * gap)));
}
function actorsAt(ms: number): SceneActor[] {
  return PLANS.map((plan) => {
    const [x, z] = path(plan.at, ms, plan.ease) as [number, number];
    const [, pose, back = false, face = "none"] = step(plan.acts, ms);
    const referee = plan.id === "t5_ref";
    return {
      id: plan.id,
      team: plan.team,
      role: referee ? "referee" : undefined,
      xM: x,
      zM: z,
      pose,
      back,
      mirror: false,
      liftPx: Math.round((hopLift(plan, ms) * CAMERA.focalLength) / (CAMERA.camZ - z)),
      squash: [0, 0],
      face,
      icon: null,
      iconSizePx: 0,
      skinToneIdx: plan.skin,
      hairToneIdx: plan.hair,
      rearView: back,
      shirtNumber: back ? plan.n : null,
    };
  });
}

export const scene15: HybridScene = {
  clip: "half_field_no_look_rabona_wonder",
  sheet: "scene15",
  impact: { x: -2.4, y: 1.75, z: -1.9 },
  catSpot: { x: 2.3, z: 52.2 },
  // Taken while he studies his phone, so the picture is ready before the card needs it.
  still: { atMs: FLASH, fromMs: 2900 },
  sample({ wallMs, rig }) {
    const ms = clamp(wallMs, 0, END);
    const ball = ballAt(ms);
    const scale = CAMERA.focalLength / (CAMERA.camZ - ball.z);
    return {
      camera: CAMERA,
      striker: strikerAt(ms, rig),
      keeper: keeperAt(ms),
      ball: {
        ...ball,
        sizePx: Math.round(7.9 + scale / 12),
        visible: true,
        spin: ms < FLIGHT ? 0 : -(Math.min(ms, 2650) - FLIGHT) / 60,
      },
      actors: actorsAt(ms),
      props: [],
    };
  },
};

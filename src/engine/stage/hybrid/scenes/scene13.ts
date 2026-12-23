/** Kejar Bola. The drone and acting run on the production wall clock, including hit-stops. */
import type { HybridCameraState, NpcFaceState, HybridNpcPoseId } from "../types";
import type { ShockIconId } from "../../gimmicks/gimmickTypes";
import { projectPitch } from "../../pitchProjection";
import { pitchPoint, type Face, type HybridScene, type SceneActor, type SceneBody, type Point } from "./types";
interface Keeper extends SceneBody {
  bottle?: number;
}
interface Bottle extends Point {
  rot: number;
}

export const CONTACT = 500,
  FLIGHT = 567,
  APEX = 1340,
  IMPACT = 2067,
  END = 3400;

// ---------------------------------------------------------------- helpers
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
const smooth = (u: number) => {
  const c = clamp(u);
  return c * c * (3 - 2 * c);
};
type Keys = readonly (readonly number[])[];
/** Monotone cubic through [ms, ...values]: no overshoot, no stop at every key. */
function curve(keys: Keys, ms: number): number[] {
  const n = keys.length;
  if (ms <= keys[0]![0]!) return keys[0]!.slice(1);
  if (ms >= keys[n - 1]![0]!) return keys[n - 1]!.slice(1);
  let i = 0;
  while (ms >= keys[i + 1]![0]!) i += 1;
  const a = keys[i]!,
    b = keys[i + 1]!,
    h = b[0]! - a[0]!,
    u = (ms - a[0]!) / h;
  const slope = (j: number, c: number) => {
    if (j <= 0 || j >= n - 1) return 0;
    const p = keys[j - 1]!,
      q = keys[j]!,
      r = keys[j + 1]!;
    const d0 = (q[c]! - p[c]!) / (q[0]! - p[0]!),
      d1 = (r[c]! - q[c]!) / (r[0]! - q[0]!);
    return d0 * d1 <= 0 ? 0 : (2 * d0 * d1) / (d0 + d1);
  };
  return a.slice(1).map((v, k) => {
    const c = k + 1,
      m0 = slope(i, c) * h,
      m1 = slope(i + 1, c) * h,
      w = b[c]!;
    const u2 = u * u,
      u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * v + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * w + (u3 - u2) * m1;
  });
}
/** Straight line between keys. */
function line(keys: Keys, ms: number): number[] {
  if (ms <= keys[0]![0]!) return keys[0]!.slice(1);
  for (let i = 1; i < keys.length; i += 1) {
    const a = keys[i - 1]!,
      b = keys[i]!;
    if (ms < b[0]!) return a.slice(1).map((v, k) => lerp(v, b[k + 1]!, (ms - a[0]!) / (b[0]! - a[0]!)));
  }
  return keys[keys.length - 1]!.slice(1);
}
function step<T>(list: readonly (readonly [number, T])[], ms: number): T {
  let v = list[0]![1];
  for (const [t, x] of list) if (ms >= t) v = x;
  return v;
}
const cyc = (names: readonly string[], ms: number, from: number, per: number) =>
  names[((Math.floor((ms - from) / per) % names.length) + names.length) % names.length]!;

// ---------------------------------------------------------------- camera
/** [ms, camZ, goal px per metre, goal-line row, camera height, goal centre screen x] */
const OPEN = [102, 13.7, 112, 10, 326] as const;
const CAMERA: Keys = [
  [0, ...OPEN],
  [470, 99, 14.1, 112, 10, 326],
  [760, 68, 16.6, 128, 10.8, 328],
  [900, 55.5, 19.3, 141, 11.6, 328],
  [1000, 47.5, 21.2, 150, 12.4, 328],
  [1150, 39.5, 23.8, 162, 12.2, 324],
  [1340, 33.5, 27, 175, 11.8, 317],
  [2067, 29.5, 31, 214, 8, 312],
  [2450, 28.6, 32, 216, 7.6, 312],
  [2860, 68, 16, 140, 7.5, 326],
  [3030, 75.5, 13.6, 122, 6.3, 330],
  [3400, 73.5, 14, 122, 6, 330],
];
const HOLD = [137, 26.1, 152, 10.5, 336] as const;

function cameraAt(ms: number, reducedMotion: boolean): HybridCameraState {
  const [camZ, gs, row, camY, gx] = (reducedMotion ? HOLD : curve(CAMERA, ms)) as [
    number,
    number,
    number,
    number,
    number,
  ];
  return {
    camX: -(gx - 320) / gs,
    camY,
    camZ,
    focalLength: gs * camZ,
    horizonY: Math.round(row - camY * gs),
    presetLabel: reducedMotion || ms < CONTACT || ms >= 3030 ? "wide" : "dolly",
    dollyU: clamp((ms - CONTACT) / (IMPACT - CONTACT)),
  };
}

// ---------------------------------------------------------------- ball
const SPOT = { x: 0, y: 0.14, z: 52.5 };
interface Lob {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly h: number;
  readonly drag: number;
  readonly bulge: number;
  readonly end: number;
}
const LOB = { x: -0.85, y: 0.35, z: -2, h: 8.4, drag: 1.15, bulge: 0.5, end: IMPACT };
/** Parabola through both ends with its top `h` above the ground. */
function lob(l: Lob, ms: number): { x: number; y: number; z: number } {
  const u = clamp((ms - FLIGHT) / (l.end - FLIGHT));
  const rise = Math.sqrt(l.h - SPOT.y),
    fall = Math.sqrt(l.h - l.y),
    top = rise / (rise + fall);
  const v = (u - top) / top;
  const y = l.h - (l.h - SPOT.y) * v * v;
  const s = 1 - (1 - u) ** l.drag;
  return { x: lerp(SPOT.x, l.x, u) - l.bulge * Math.sin(Math.PI * u), y, z: lerp(SPOT.z, l.z, s) };
}
/** After the net: drops, one small bounce, rolls. */
function netDrop(from: { x: number; y: number; z: number }, ms: number) {
  const t = (ms - IMPACT) / 1000;
  const y =
    t < 0.1
      ? from.y
      : Math.max(
          0.14,
          t < 0.32 ? from.y - 6 * (t - 0.1) ** 2 : 0.14 + 0.16 * Math.max(0, 1 - ((t - 0.42) / 0.1) ** 2),
        );
  return {
    x: from.x + 0.25 * smooth(t / 0.9),
    y,
    z: from.z + (t < 0.1 ? -0.2 * smooth(t / 0.1) : -0.2 + 0.7 * smooth((t - 0.1) / 0.8)),
  };
}

/** Reduced motion holds one camera: a lower lob keeps the ball inside it. */
function ballAt(ms: number, rm: boolean) {
  const l = rm ? { ...LOB, h: 5.8 } : LOB;
  const spin =
    ms < FLIGHT ? 0 : ms < l.end ? -(ms - FLIGHT) / 46 : -(l.end - FLIGHT) / 46 - 3 * smooth((ms - l.end) / 700);
  if (ms < FLIGHT) return { ...SPOT, spin: 0, trail: 0 };
  if (ms < l.end) return { ...lob(l, ms), spin, trail: 1 };
  return { ...netDrop(lob(l, l.end), ms), spin, trail: 0 };
}
export const ballPath = (ms: number, rm: boolean) => lob(rm ? { ...LOB, h: 5.8 } : LOB, ms);

// ---------------------------------------------------------------- striker
const S0 = { x: -0.5, z: 54.4 },
  S1 = { x: -0.24, z: 53.0 };
const LEAD: readonly (readonly [number, string])[] = [
  [0, "idle_0"],
  [130, "look_up"],
  [230, "run_0"],
  [300, "run_1"],
  [365, "run_2"],
  [430, "stab_cock"],
  [490, "chip_contact"],
  [585, "chip_follow"],
];
function strikerLead(ms: number): SceneBody {
  const from = 230;
  const [x, z] = line(
    [
      [from, S0.x, S0.z],
      [480, S1.x, S1.z],
      [600, S1.x, S1.z],
      [720, S1.x + 0.06, S1.z - 0.35],
    ],
    ms,
  ) as [number, number];
  return { frame: step(LEAD, ms), x, z, y: 0, face: "none" };
}
function strikerAt(ms: number): SceneBody {
  if (ms < 740) return strikerLead(ms);
  const x = S1.x + 0.06,
    z = S1.z - 0.35;
  // Off camera while the drone is away (or watching, in reduced motion); he walks, then opens his arms to us.
  if (ms < 2300)
    return {
      frame: step<string>(
        [
          [740, "look_up"],
          [1340, "shade"],
        ],
        ms,
      ),
      x,
      z,
      y: 0,
      face: "none",
    };
  const frame = step<string>(
    [
      [2300, "turn_side"],
      [2420, "t_front"],
      [2520, "stand_f"],
      [2700, "arms_rise"],
      [2800, "arms_wide"],
      [2960, "arms_wide_high"],
      [3130, "arms_wide"],
      [3260, "arms_wide_high"],
    ],
    ms,
  );
  return {
    frame,
    x,
    z,
    y: 0,
    face: step<Face>(
      [
        [2300, "none"],
        [2520, "grin"],
        [2800, "happy"],
      ],
      ms,
    ),
  };
}

// ---------------------------------------------------------------- keeper
const FLEE = ["flee_0", "flee_1", "flee_2", "flee_3"];
const KX = 0.95;
/** He stands off his line and drinks. */
function drinking(ms: number, z: number, until: number): Keeper {
  if (ms < until) {
    const b = Math.floor(ms / 260) % 2 === 1;
    return { frame: b ? "drink_b" : "drink_a", x: KX, z, y: 0, face: b ? "shut" : "calm", bottle: b ? 138 : 118 };
  }
  return { frame: "squint", x: KX, z, y: 0, face: "focus", bottle: 0, icon: ms > until + 40 ? "question" : null };
}
function keeperAt(ms: number): Keeper {
  const z0 = 7;
  if (ms < APEX) return drinking(ms, z0, 1080);
  const panic: ShockIconId | null = ms < APEX + 330 ? "double_bang" : null;
  const jump = (from: number, to: number, h: number) => {
    const u = clamp((ms - from) / (to - from));
    return h * 4 * u * (1 - u);
  };
  if (ms < 1450) return { frame: "gasp", x: KX, z: z0, y: jump(APEX, 1450, 0.25), face: "wide", icon: panic };
  if (ms < 1510) return { frame: "turn_run", x: KX, z: z0 - 0.15, y: 0, face: "none", icon: panic };
  if (ms < 1880) {
    const [x, z] = line(
      [
        [1510, KX, z0 - 0.15],
        [1880, 0.5, 1.75],
      ],
      ms,
    ) as [number, number];
    return {
      frame: ms > 1690 && ms < 1790 ? "flee_look" : cyc(FLEE, ms, 1510, 58),
      x,
      z,
      y: 0,
      face: "none",
      icon: panic,
    };
  }
  const land = 0.35;
  if (ms < 2190) {
    // The last leap, fingers short: slow while the goal goes in.
    const [x, y, z] = line(
      [
        [1880, 0.5, 0, 1.75],
        [1975, 0.46, 0.55, 1.3],
        [IMPACT, 0.42, 0.62, 0.95],
        [2110, 0.4, 0.5, 0.8],
        [2190, 0.38, 0, land],
      ],
      ms,
    ) as [number, number, number];
    return {
      frame: ms < 1975 ? "leap_back" : ms < 2125 ? "leap_flat" : "catch_fall",
      x,
      y,
      z,
      face: ms < 2125 ? "none" : "shut",
    };
  }
  const bonk = 2370;
  const hop = ms < 2280 ? 0.16 * Math.sin((Math.PI * (ms - 2190)) / 90) : 0;
  const frame = step<string>(
    [
      [2190, "sit_flop"],
      [2280, "sit_look"],
      [bonk, "sit_flop"],
      [2600, "sit_head"],
    ],
    ms,
  );
  return {
    frame,
    x: 0.38,
    y: Math.max(0, hop),
    z: land,
    face: ms < 2280 ? "shut" : ms < bonk ? "despair" : ms < 2600 ? "shut" : "despair",
    icon: ms >= bonk ? "dazed" : null,
  };
}

// ---------------------------------------------------------------- bottles
function bottlesAt(ms: number): Bottle[] {
  const out: Bottle[] = [];
  if (ms < APEX) return out;
  const t = (ms - APEX) / 1000;
  // Thrown up in panic; comes down on its owner at 2370.
  const T = 1.03,
    h0 = 1.75,
    h1 = 1.15,
    g = 15;
  if (t < T) {
    const v = (h1 - h0 + 0.5 * g * T * T) / T;
    out.push({
      x: lerp(KX - 0.35, 0.38, t / T) + 1.1 * Math.sin((Math.PI * t) / T),
      y: h0 + v * t - 0.5 * g * t * t,
      z: lerp(6.9, 0.4, t / T),
      rot: t * 1300,
    });
  } else {
    const w = t - T,
      u = clamp(w / 0.34);
    out.push({
      x: 0.38 + 0.75 * u,
      y: 0.12 + (1.1 - 0.12) * Math.max(0, 1 - u * u) + 0.4 * 4 * u * (1 - u) * 0.6,
      z: 0.4 + 0.5 * u,
      rot: u < 1 ? 1339 + w * 900 : 90,
    });
  }
  return out;
}

// ---------------------------------------------------------------- squad
interface Plan {
  readonly id: string;
  readonly team: "rival" | "mate";
  readonly n: number;
  readonly at: Keys;
  /** [ms, idle pose, seen from behind, face, icon, icon px] */
  readonly acts: readonly (readonly [number, HybridNpcPoseId, boolean, NpcFaceState, (ShockIconId | null)?])[];
  readonly hopFrom?: number;
  readonly mirror?: boolean;
}
const RIVAL_WATCH = (from: number): Plan["acts"] => [
  [0, "def_ready", false, "focus"],
  [from, "def_ready", false, "shock", "bang"],
  [from + 190, "def_look_back", true, "none"],
  [IMPACT + 120, "def_hands_hips", false, "despair"],
];
function squad(): Plan[] {
  const m = (p: Partial<Plan> & Pick<Plan, "id" | "n" | "at">): Plan => ({
    team: "mate",
    acts: [
      [0, "def_ready", true, "none"],
      [620, "def_look_back", true, "none"],
      [IMPACT + 60, "def_hop_air", false, "happy"],
    ],
    hopFrom: IMPACT + 60,
    ...p,
  });
  const r = (p: Partial<Plan> & Pick<Plan, "id" | "n" | "at">, w: number): Plan => ({
    team: "rival",
    acts: RIVAL_WATCH(w),
    ...p,
  });
  const near = [
    [-4.4, 54.4, -2.9, 50.8],
    [4.3, 55.2, 2.5, 49.6],
  ];
  const mates: Plan[] = near.map(([x0, z0, x1, z1], i) =>
    m({
      id: `m${i}`,
      n: i ? 7 : 8,
      at: [
        [0, x0!, z0!],
        [1150 + i * 160, x0!, z0!],
        [1800 + i * 160, x1!, z1!],
      ],
    }),
  );
  mates.push(
    m({
      id: "m2",
      n: 4,
      at: [
        [0, -2.3, 58.4],
        [760, -2.3, 58.4],
        [1500, -1.8, 50],
        [2060, -1.5, 42.5],
      ],
    }),
  );
  const back = [
    [-2.6, 30, 910, -2.9, 19, 2150],
    [-4.9, 40.3, 720, -5.8, 27, 2300],
    [5.2, 39.6, 690, 5.7, 22, 2300],
  ];
  const rivals: Plan[] = back.map(([x0, z0, t0, x1, z1, t1], i) =>
    r(
      {
        id: `r${i}`,
        n: [5, 3, 2][i]!,
        at: [
          [0, x0!, z0!],
          [t0! + 230, x0!, z0!],
          [t1!, x1!, z1!],
        ],
      },
      t0!,
    ),
  );
  return [...mates, ...rivals];
}
const plans = squad();
function actorsAt(ms: number): SceneActor[] {
  return plans.map((p, i) => {
    const [x, z] = curve(p.at, ms) as [number, number];
    const [x2, z2] = curve(p.at, ms + 8) as [number, number];
    const speed = Math.hypot(x2 - x, z2 - z) / 0.008;
    const act = step(
      p.acts.map((a) => [a[0], a] as const),
      ms,
    );
    const since = ms - act[0];
    const moving = speed > 0.6;
    const pose: HybridNpcPoseId = moving
      ? Math.floor(ms / 95 + i) % 2
        ? "def_close_run_1"
        : "def_close_run_0"
      : act[1];
    let lift = 0,
      still = pose;
    if (!moving && p.hopFrom !== undefined && ms >= p.hopFrom) {
      const per = [330, 410, 370][i % 3]!,
        u = ((ms - p.hopFrom + i * 130) % per) / per;
      const up = Math.sin(Math.PI * Math.min(1, u / 0.72));
      lift = u < 0.72 ? Math.round(9 * up) : 0;
      still = lift > 0 ? "def_hop_air" : "def_hop_load";
    }
    const icon = act[4] ?? null;
    const rear = moving || act[2];
    return {
      id: p.id,
      team: p.team,
      xM: x,
      zM: z,
      pose: still,
      back: rear,
      mirror: !rear && i % 2 === 1,
      liftPx: lift,
      face: act[3],
      icon: icon && since < 330 ? icon : null,
      iconSizePx: since < 60 ? 5 : since < 160 ? 9 : 7,
      squash: [0, 0],
      skinToneIdx: (i % 3) as 0 | 1 | 2,
      hairToneIdx: ((i + 1) % 3) as 0 | 1 | 2,
      rearView: rear,
      shirtNumber: rear ? p.n : null,
    };
  });
}

export const scene13: HybridScene = {
  clip: "half_field_center_circle_lob",
  sheet: "scene13",
  impact: LOB,
  sample({ wallMs, reducedMotion: rm }) {
    const ms = clamp(wallMs, 0, END);
    const camera = cameraAt(ms, rm);
    const { bottle, ...keeper } = keeperAt(ms);
    const b = ballAt(ms, rm);
    const p = projectPitch(pitchPoint(b), camera);
    const sizePx = clamp(Math.round(p.scale * 0.286 * Math.max(1.05, 1.9 - p.scale / 100)), 8, 34);
    return {
      camera,
      striker: strikerAt(ms),
      keeper: {
        ...keeper,
        shadowWidthM: keeper.frame.startsWith("sit") || keeper.frame === "catch_fall" ? 1.15 : 0.72,
      },
      ball: { ...b, sizePx, visible: p.visible, glow: b.trail > 0 && sizePx < 20 },
      actors: actorsAt(ms),
      props:
        bottle === undefined
          ? bottlesAt(ms).map((b) => ({ ...b, kind: "bottle" }))
          : [{ ...keeper, kind: "held", rot: bottle }],
    };
  },
};

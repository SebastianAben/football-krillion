import type { GoalAnimationId } from "@/contracts/game";
import {
  getOptionAStrikerFrameClass,
  type OptionAStrikerFrameClass,
  type OptionAStrikerFrameId,
} from "./optionAFrameIds";

/**
 * Authored per-clip run-up beat lists (revision spec §C.1–§C.4).
 *
 * One table drives both the striker's ground position (`backViewTimeline.ts`, distance
 * driven: LOCO/AIR windows advance `moveM` metres along the approach path, HOLD windows
 * never move) and the Option A frame windows (`optionAFrameTimeline.ts`).
 *
 * Every list is contiguous over [0, reactionAtMs) (or the full clip for the walk-in,
 * whose `celebrate_point` hold replaces the generic reaction). Times are timeline ms.
 */

export interface OptionABeat {
  readonly frame: OptionAStrikerFrameId;
  readonly startMs: number;
  readonly endMs: number;
  readonly cls: OptionAStrikerFrameClass;
  /** Metres advanced along the approach path during this window (0 for HOLD). */
  readonly moveM: number;
  readonly isContactWindow?: boolean;
  /** Front-facing walk-in point that replaces the generic reaction windows. */
  readonly isReactionOverride?: boolean;
}

export interface ApproachOffset {
  /** Metres relative to `strikerContact` (x right, z toward the camera). */
  readonly dxM: number;
  readonly dzM: number;
}

export interface OptionAClipBeats {
  readonly vocab: string;
  /** Approach polyline from t = 0 to contact; the last key is always (0, 0). */
  readonly approach: readonly ApproachOffset[];
  readonly beats: readonly OptionABeat[];
  readonly contactFrame: OptionAStrikerFrameId;
  /** When true, `beats` already covers [0, durationMs) and no reaction windows are appended. */
  readonly coversReaction?: boolean;
}

type BeatRow =
  | readonly [frame: OptionAStrikerFrameId, startMs: number, endMs: number]
  | readonly [frame: OptionAStrikerFrameId, startMs: number, endMs: number, moveM: number]
  | readonly [
      frame: OptionAStrikerFrameId,
      startMs: number,
      endMs: number,
      moveM: number,
      flag: "contact" | "reaction",
    ];

function beats(rows: readonly BeatRow[]): OptionABeat[] {
  return rows.map((row) => {
    const [frame, startMs, endMs] = row;
    const moveM = row.length >= 4 ? row[3]! : 0;
    const flag = row.length === 5 ? row[4] : undefined;
    const cls = getOptionAStrikerFrameClass(frame);
    return {
      frame,
      startMs,
      endMs,
      // HOLD frames are pinned to zero motion; LOCO/AIR keep their authored distance.
      cls,
      moveM: cls === "HOLD" ? 0 : moveM,
      ...(flag === "contact" ? { isContactWindow: true } : {}),
      ...(flag === "reaction" ? { isReactionOverride: true } : {}),
    };
  });
}

function straight(dxM: number, dzM: number): ApproachOffset[] {
  return [
    { dxM, dzM },
    { dxM: 0, dzM: 0 },
  ];
}

function offsets(keys: readonly (readonly [number, number])[]): ApproachOffset[] {
  return keys.map(([dxM, dzM]) => ({ dxM, dzM }));
}

/** Walk-in polyline from §B.2, expressed relative to `strikerContact` (0.75, 0.85). */
const WALK_IN_CONTACT = { xM: 0.75, zM: 0.85 } as const;
const WALK_IN_POLYLINE: readonly (readonly [number, number])[] = [
  [0.1, 3.29],
  [0.33, 1.81],
  [0.27, 1.71],
  [0.63, 1.44],
  [0.75, 0.85],
];

export const WALK_IN_STRIKER_CONTACT = WALK_IN_CONTACT;

export const OPTION_A_CLIP_BEATS: { readonly [Id in GoalAnimationId]: OptionAClipBeats } = {
  tap_in_back_post: {
    vocab: "DART",
    approach: straight(-1.5, 2.6),
    contactFrame: "sidefoot_contact",
    beats: beats([
      ["sprint_2", 0, 100, 0.8],
      ["sprint_3", 100, 200, 0.8],
      ["sprint_0", 200, 300, 0.8],
      ["dart_lunge", 300, 417, 0.6],
      ["sidefoot_contact", 417, 582, 0, "contact"],
      ["sidefoot_follow", 582, 880],
    ]),
  },
  tap_in_rebound_poach: {
    vocab: "POUNCE",
    approach: straight(-0.18, 1.83),
    contactFrame: "sidefoot_contact",
    beats: beats([
      ["poach_ready", 0, 350],
      ["chop_0", 350, 433, 0.12],
      ["chop_1", 433, 533, 0.12],
      ["sprint_1", 533, 633, 0.8],
      ["sprint_2", 633, 750, 0.8],
      ["sidefoot_contact", 750, 915, 0, "contact"],
      ["sidefoot_follow", 915, 1213],
    ]),
  },
  tap_in_goal_line_walk_in: {
    vocab: "STROLL",
    approach: offsets(
      WALK_IN_POLYLINE.map(([x, z]) => [x - WALK_IN_CONTACT.xM, z - WALK_IN_CONTACT.zM] as const)
    ),
    contactFrame: "toe_tap",
    coversReaction: true,
    beats: beats([
      ["run_1", 0, 117, 0.5],
      ["carry_tap", 117, 233, 0.5],
      ["run_3", 233, 350, 0.5],
      ["chop_1", 350, 450, 0.12],
      ["run_0", 450, 533, 0.45],
      ["touch_round", 533, 650],
      ["walk_2", 650, 850, 0.3],
      ["walk_3", 850, 1017, 0.3],
      ["sole_roll", 1017, 1100],
      ["toe_tap", 1100, 1183, 0, "contact"],
      ["celebrate_point", 1183, 1900, 0, "reaction"],
    ]),
  },
  inside_box_near_post_drive: {
    vocab: "STAB",
    approach: straight(0, 0.24),
    contactFrame: "stab_contact",
    beats: beats([
      ["idle_1", 0, 150],
      ["chop_1", 150, 250, 0.12],
      ["chop_0", 250, 333, 0.12],
      ["stab_cock", 333, 450],
      ["stab_contact", 450, 532, 0, "contact"],
      ["stab_follow", 532, 830],
    ]),
  },
  inside_box_penalty_finesse: {
    vocab: "STUTTER",
    approach: straight(-0.74, 0.99),
    contactFrame: "sidefoot_contact",
    beats: beats([
      ["run_1", 0, 117, 0.5],
      ["run_2", 117, 233, 0.5],
      ["chop_0", 233, 300, 0.12],
      ["chop_1", 300, 367, 0.12],
      ["idle_1", 367, 417],
      ["sidefoot_contact", 417, 582, 0, "contact"],
      ["sidefoot_follow", 582, 980],
    ]),
  },
  inside_box_acrobatic_header_chip: {
    vocab: "ACCEL",
    approach: straight(-0.95, 2.53),
    contactFrame: "header_strike_smear_clean",
    beats: beats([
      ["run_2", 0, 117, 0.5],
      ["run_3", 117, 217, 0.5],
      ["sprint_0", 217, 300, 0.8],
      ["header_launch", 300, 520, 0.6],
      ["header_strike_smear", 520, 600, 0.3],
      ["header_strike_smear_clean", 600, 1030, 0, "contact"],
    ]),
  },
  outside_box_top_bins_curler: {
    vocab: "ARC",
    approach: offsets([
      [-1.25, 0.85],
      [-0.8, 0.62],
      [-0.36, 0.4],
      [0, 0],
    ]),
    contactFrame: "contact_instep",
    // moveM matches each arc segment so the run-up stays distance exact (§C.1 1 % rule).
    beats: beats([
      ["run_0", 0, 117, 0.5054],
      ["run_1", 117, 233, 0.4919],
      ["run_2", 233, 350, 0.5381],
      ["windup_34", 350, 470],
      ["smear_instep", 470, 550],
      ["contact_instep", 550, 600, 0, "contact"],
      ["wrap_follow", 600, 1330],
    ]),
  },
  outside_box_dipping_knuckleball: {
    vocab: "STANCE",
    approach: straight(0, 1.12),
    contactFrame: "knuckle_contact",
    beats: beats([
      ["knuckle_stance", 0, 167],
      ["chop_0", 167, 233, 0.12],
      ["run_2", 233, 350, 0.5],
      ["run_3", 350, 467, 0.5],
      ["stab_cock", 467, 550],
      ["knuckle_contact", 550, 720, 0, "contact"],
      ["knuckle_freeze", 720, 1380],
    ]),
  },
  outside_box_edge_half_volley: {
    vocab: "SETTLE",
    approach: straight(-0.1, 0.83),
    contactFrame: "volley_smear_clean",
    beats: beats([
      ["walk_2", 0, 167, 0.3],
      ["walk_3", 167, 333, 0.3],
      ["chop_0", 333, 417, 0.12],
      ["chop_1", 417, 500, 0.12],
      ["chest_control", 500, 650],
      ["idle_1", 650, 720],
      ["volley_smear", 720, 800],
      ["volley_smear_clean", 800, 850, 0, "contact"],
      ["volley_follow", 850, 1480],
    ]),
  },
  screamer_30_yard_thunderbastard: {
    vocab: "SPRINT",
    approach: straight(-0.6, 3.85),
    contactFrame: "laces_contact",
    beats: beats([
      ["sprint_0", 0, 100, 0.8],
      ["sprint_1", 100, 200, 0.8],
      ["sprint_2", 200, 300, 0.8],
      ["sprint_3", 300, 400, 0.8],
      ["bound_air", 400, 500, 0.7],
      ["backswing_power", 500, 617],
      ["laces_smear", 617, 700],
      ["laces_contact", 700, 750, 0, "contact"],
      ["laces_follow", 750, 1650],
    ]),
  },
  screamer_bicycle_scorpion_kick: {
    vocab: "SCISSOR",
    approach: straight(0, 0),
    contactFrame: "bicycle_contact",
    beats: beats([
      ["bicycle_shift", 0, 280],
      ["bicycle_load", 280, 560],
      ["bicycle_smear", 560, 800, 0],
      ["bicycle_contact", 800, 1133, 0, "contact"],
      ["bicycle_land", 1133, 1650],
    ]),
  },
  screamer_banana_trivela_rocket: {
    vocab: "SWAG",
    approach: straight(0.55, 0.95),
    contactFrame: "trivela_smear_clean",
    beats: beats([
      ["walk_0", 0, 183, 0.3],
      ["walk_1", 183, 350, 0.3],
      ["run_2", 350, 450, 0.5],
      ["trivela_windup", 450, 570],
      ["trivela_smear", 570, 650],
      ["trivela_smear_clean", 650, 700, 0, "contact"],
      ["trivela_follow", 700, 1800],
    ]),
  },
  half_field_center_circle_lob: {
    vocab: "LOOKUP",
    approach: straight(-0.15, 0.99),
    contactFrame: "chip_contact",
    beats: beats([
      ["look_up", 0, 183],
      ["run_0", 183, 283, 0.5],
      ["run_1", 283, 383, 0.5],
      ["stab_cock", 383, 500],
      ["chip_contact", 500, 567, 0, "contact"],
      ["chip_follow", 567, 2900],
    ]),
  },
  half_field_halfway_meteor_strike: {
    vocab: "CHARGE",
    approach: straight(0, 0.6),
    contactFrame: "laces_contact",
    beats: beats([
      ["walk_0", 0, 150, 0.3],
      ["walk_1", 150, 300, 0.3],
      ["charge_crouch", 300, 533],
      ["laces_smear_clean", 533, 600],
      ["laces_contact", 600, 667, 0, "contact"],
      ["laces_follow", 667, 2700],
    ]),
  },
  half_field_no_look_rabona_wonder: {
    vocab: "CROSS",
    approach: straight(0.8, 0.41),
    contactFrame: "rabona_cross_smear_clean",
    beats: beats([
      ["walk_0", 0, 167, 0.3],
      ["walk_1", 167, 333, 0.3],
      ["walk_2", 333, 500, 0.3],
      ["rabona_cross_load", 500, 620],
      ["rabona_cross_smear", 620, 700],
      ["rabona_cross_smear_clean", 700, 767, 0, "contact"],
      ["rabona_follow", 767, 3000],
    ]),
  },
  miss_fingertip_save: {
    vocab: "POWER",
    approach: straight(-0.2, 1.59),
    contactFrame: "laces_contact",
    beats: beats([
      ["sprint_1", 0, 100, 0.8],
      ["sprint_2", 100, 200, 0.8],
      ["backswing_power", 200, 333],
      ["laces_smear", 333, 400],
      ["laces_contact", 400, 482, 0, "contact"],
      ["laces_follow", 482, 1000],
    ]),
  },
  miss_hit_the_woodwork: {
    vocab: "CUT",
    approach: straight(0.08, 0.09),
    contactFrame: "contact_instep",
    beats: beats([
      ["cut_drag", 0, 133],
      ["chop_1", 133, 200, 0.12],
      ["windup_34", 200, 333],
      ["smear_instep", 333, 400],
      ["contact_instep", 400, 482, 0, "contact"],
      ["wrap_follow", 482, 920],
    ]),
  },
  miss_skied_over_the_bar: {
    vocab: "SNATCH",
    approach: straight(-0.1, 1.5),
    contactFrame: "lean_back_strike",
    beats: beats([
      ["run_2", 0, 100, 0.5],
      ["run_3", 100, 183, 0.5],
      ["hurry_lean_back", 183, 350, 0.5],
      ["laces_smear_clean", 350, 400],
      ["lean_back_strike", 400, 1000, 0, "contact"],
    ]),
  },
};

/** Silent ball touches (stage `touch` event, revision decision Q2), timeline ms before contact. */
export const OPTION_A_BALL_TOUCH_MS: Readonly<Partial<Record<GoalAnimationId, readonly number[]>>> = {
  tap_in_goal_line_walk_in: [150, 550],
  miss_hit_the_woodwork: [50],
};

export function getApproachPathLengthM(approach: readonly ApproachOffset[]): number {
  let len = 0;
  for (let i = 1; i < approach.length; i += 1) {
    const a = approach[i - 1]!;
    const b = approach[i]!;
    len += Math.hypot(b.dxM - a.dxM, b.dzM - a.dzM);
  }
  return len;
}

export function getTotalBeatMoveM(clip: OptionAClipBeats): number {
  return clip.beats.reduce((sum, b) => sum + b.moveM, 0);
}

/** Distance advanced along the approach path at (freeze-aware) pose time `tMs`. */
export function computeBeatDistanceM(clip: OptionAClipBeats, tMs: number): number {
  let dist = 0;
  for (const beat of clip.beats) {
    if (beat.moveM === 0) continue;
    if (tMs >= beat.endMs) {
      dist += beat.moveM;
    } else if (tMs > beat.startMs) {
      dist += (beat.moveM * (tMs - beat.startMs)) / (beat.endMs - beat.startMs);
    }
  }
  return dist;
}

/**
 * Samples the approach polyline at `distM` (clamped), returning the offset relative to
 * `strikerContact`. Distances are rescaled so the total beat distance lands exactly on
 * the contact point even when the authored segment lengths differ by < 1 %.
 */
export function sampleApproachOffset(clip: OptionAClipBeats, distM: number): ApproachOffset {
  const keys = clip.approach;
  const pathLen = getApproachPathLengthM(keys);
  const total = getTotalBeatMoveM(clip);
  if (pathLen <= 1e-9 || total <= 1e-9) return keys.at(-1)!;
  let remaining = Math.max(0, Math.min(total, distM)) * (pathLen / total);
  for (let i = 1; i < keys.length; i += 1) {
    const a = keys[i - 1]!;
    const b = keys[i]!;
    const seg = Math.hypot(b.dxM - a.dxM, b.dzM - a.dzM);
    if (remaining <= seg || i === keys.length - 1) {
      const u = seg <= 1e-9 ? 1 : Math.min(1, remaining / seg);
      return { dxM: a.dxM + (b.dxM - a.dxM) * u, dzM: a.dzM + (b.dzM - a.dzM) * u };
    }
    remaining -= seg;
  }
  return keys.at(-1)!;
}

import {
  GOAL_ANIMATIONS,
  type CameraPreset,
  type GoalAnimationId,
  type GoalOutcome,
} from "@/contracts/game";
import {
  DEFAULT_CAMERA_X,
  STAGE_WORLD_ANCHORS,
  type CameraFraming,
  type CameraZoom,
} from "./cameraController";

export type AnimationPhase = "anticipation" | "strike" | "flight" | "impact" | "celebration";
export type StrikerPose =
  | "idle" | "run" | "windup" | "strike" | "acrobatic" | "celebrate"
  | "sidefoot" | "chest_control" | "volley" | "trivela" | "rabona"
  | "lean_back" | "header_dive" | "aura_charge" | "dejected";
type ActiveStrikerPose = Exclude<StrikerPose, "celebrate" | "dejected">;
export type KeeperPose =
  | "ready"
  | "set"
  | "dive_low"
  | "dive_high"
  | "dive_fall"
  | "dive_land"
  | "parry"
  | "save"
  | "rush"
  | "beaten"
  | "recover";
export type TrailStyle = "none" | "chalk_streak" | "cyan_ribbon" | "grey_ribbon" | "blaze" | "krillion_comet";
export type NetPreset = "soft" | "firm" | "rip" | "blast" | "legend" | "brush" | "none";
export type ChristmasSpecialFx = "none" | "net_snow_shake" | "snowburst" | "aurora_sleigh";

type Position = readonly [worldX: number, worldY: number];
// worldY is the visible center. Add elevationPx to find the height of the shadow.
type BallPoint = readonly [worldX: number, worldY: number, elevationPx?: number];
type BallLeg<End extends number = number> = readonly [end: End, to: BallPoint, via?: BallPoint];
// Legs start at the previous endpoint. "end" is a fraction of the enclosing time interval.
type BallRoute = readonly [...BallLeg[], BallLeg<1>];

interface BallPath {
  readonly origin: BallPoint;
  readonly approach?: BallRoute;
  readonly flight: BallRoute;
  readonly aftermath: {
    readonly durationMs: number;
    readonly route: BallRoute;
    readonly hideAtEnd?: true;
  };
}

interface KeeperReaction {
  readonly startMs: number;
  readonly diveMs: number;
  readonly to: Position;
  readonly pose: "dive_low" | "dive_high";
  readonly rushUntilMs?: number;
  readonly recoverAtMs?: number;
  readonly afterImpact: "save" | "beaten" | "ready";
}

export interface AnimationTimeline {
  readonly id: GoalAnimationId;
  readonly outcome: GoalOutcome;
  readonly durationMs: number;
  readonly cameraPreset: CameraPreset;
  readonly strikerStartX: number;
  readonly strikerStartY: number;
  readonly runUp: Position;
  readonly strikePose: ActiveStrikerPose;
  readonly windupPose?: ActiveStrikerPose;
  readonly anticipationPose?: { readonly pose: ActiveStrikerPose; readonly fromMs: number; readonly untilMs: number };
  readonly cameraStartX?: number;
  readonly cameraFollowRate?: CameraFraming["cameraFollowRate"];
  readonly cameraHoldUntilMs?: number;
  readonly cameraLookAheadExtraPx?: number;
  readonly lookAway?: true;
  readonly impactZoom?: 2;
  readonly contactTimeMs: number;
  readonly impactAtMs: number;
  /** Compatibility field for the primary impact beat. */
  readonly netHitTimeMs: number;
  /** Main impact hit-stop in standard motion. */
  readonly freezeFrameMs: number;
  readonly strikeHitStopMs?: number;
  readonly strikeImpactFrameMs?: number;
  readonly parry?: { readonly atMs: number; readonly hitStopMs: number };
  readonly netPreset: NetPreset;
  readonly netDelayMs?: number;
  readonly slowMotionMs?: number;
  readonly shakeTrauma: number;
  readonly trailStyle: TrailStyle;
  readonly hasLightning?: true;
  readonly christmasSpecialFx: ChristmasSpecialFx;
  readonly keeperReaction: KeeperReaction | null;
  readonly ballPath: BallPath;
  readonly woodworkOnImpact?: true;
  readonly chargeAuraFromMs?: number;
  readonly fireworks?: true;
}

export interface AnimationSample extends CameraFraming {
  readonly phase: AnimationPhase;
  readonly striker: { readonly worldX: number; readonly worldY: number; readonly pose: StrikerPose; readonly facing: 1 | -1 };
  readonly keeper: { readonly worldX: number; readonly worldY: number; readonly pose: KeeperPose };
  readonly ball: {
    readonly worldX: number;
    readonly worldY: number;
    readonly elevationPx: number;
    readonly spinStep: number;
    readonly visible: boolean;
    readonly trailStyle: TrailStyle;
    readonly trailIntensity: number;
    readonly hasLightning: boolean;
  };
  readonly cameraFocusWorldX: number;
  readonly cameraZoom: CameraZoom;
  readonly netPreset: NetPreset;
  readonly netRipple: number;
  readonly isFreezeFrame: boolean;
  /** Latched at the impact time. Compare consecutive samples to emit once. */
  readonly impactTriggered: boolean;
  readonly completed: boolean;
  /** Impact cues are latched for frame-skip safety. Gate Christmas cues by the active theme. */
  readonly fxFlags: {
    readonly sparkBurst: boolean;
    readonly fireworks: boolean;
    readonly woodworkClang: boolean;
    readonly impactFrame: boolean;
    readonly christmasNetSnowShake: boolean;
    readonly christmasSnowburst: boolean;
    readonly christmasAuroraSleigh: boolean;
    readonly chargeAura: boolean;
    readonly staticBurst: boolean;
  };
}

type Choreography = Omit<
  AnimationTimeline,
  "id" | "outcome" | "durationMs" | "cameraPreset" | "impactAtMs" | "netHitTimeMs"
>;

function defineTimeline<Id extends GoalAnimationId>(
  id: Id,
  choreography: Choreography,
): AnimationTimeline & { readonly id: Id } {
  const { outcome, durationMs, cameraPreset, impactAtMs } = GOAL_ANIMATIONS[id];
  return { ...choreography, id, outcome, durationMs, cameraPreset, impactAtMs, netHitTimeMs: impactAtMs };
}

const { goal, goalkeeper, striker, ball } = STAGE_WORLD_ANCHORS;

export const ANIMATION_TIMELINES: { readonly [Id in GoalAnimationId]: AnimationTimeline & { readonly id: Id } } = {
  tap_in_back_post: defineTimeline("tap_in_back_post", {
    strikerStartX: 1720,
    strikerStartY: 283,
    runUp: [22, -6],
    strikePose: "sidefoot",
    contactTimeMs: 500,
    freezeFrameMs: 33,
    netPreset: "soft",
    shakeTrauma: 0,
    trailStyle: "none",
    christmasSpecialFx: "none",
    keeperReaction: { startMs: 415, diveMs: 270, to: [1762, 310], pose: "dive_low", afterImpact: "beaten" },
    ballPath: {
      origin: [1685, 325],
      approach: [[1, [1762, 273], [1727, 312, 6]]],
      flight: [[1, [1833, 270], [1800, 264, 8]]],
      aftermath: { durationMs: 390, route: [[1, [1840, 280], [1844, 278]]] },
    },
  }),
  tap_in_rebound_poach: defineTimeline("tap_in_rebound_poach", {
    strikerStartX: 1704,
    strikerStartY: 313,
    runUp: [26, -5],
    strikePose: "sidefoot",
    contactTimeMs: 833,
    freezeFrameMs: 33,
    netPreset: "soft",
    shakeTrauma: 0,
    trailStyle: "none",
    christmasSpecialFx: "none",
    parry: { atMs: 500, hitStopMs: 33 },
    keeperReaction: {
      startMs: 300, diveMs: 200, to: [1798, 301], pose: "dive_low", recoverAtMs: 1450, afterImpact: "beaten",
    },
    ballPath: {
      origin: [1688, 307],
      approach: [[0.625, [1802, 270, 30]], [1, [1750, 300], [1759, 259, 38]]],
      flight: [[1, [1837, 286], [1794, 295, 6]]],
      aftermath: { durationMs: 360, route: [[1, [1846, 289]]] },
    },
  }),
  tap_in_goal_line_walk_in: defineTimeline("tap_in_goal_line_walk_in", {
    strikerStartX: 1744,
    strikerStartY: 313,
    runUp: [35, -22],
    strikePose: "run",
    // Revision spec §B / §C.6: contact is the final toe-tap over the line (was 600).
    contactTimeMs: 1100,
    freezeFrameMs: 33,
    netPreset: "soft",
    shakeTrauma: 0,
    trailStyle: "none",
    christmasSpecialFx: "none",
    keeperReaction: { startMs: 200, rushUntilMs: 450, diveMs: 340, to: [1751, 319], pose: "dive_low", afterImpact: "beaten" },
    ballPath: {
      origin: [1764, 310],
      approach: [[0.38, [1772, 307]], [0.7, [1788, 291], [1775, 287]], [1, [1795, 287]]],
      flight: [[1, [1827, 283]]],
      aftermath: { durationMs: 430, route: [[1, [1841, 282]]] },
    },
  }),
  inside_box_near_post_drive: defineTimeline("inside_box_near_post_drive", {
    strikerStartX: 1700,
    strikerStartY: 321,
    runUp: [11, -3],
    strikePose: "strike",
    contactTimeMs: 450,
    freezeFrameMs: 50,
    netPreset: "firm",
    shakeTrauma: 0.35,
    trailStyle: "chalk_streak",
    christmasSpecialFx: "none",
    keeperReaction: { startMs: 530, diveMs: 70, to: [1772, 311], pose: "dive_low", afterImpact: "beaten" },
    ballPath: {
      origin: [1732, 313],
      flight: [[1, [1822, 298], [1770, 302, 6]]],
      aftermath: { durationMs: 460, route: [[1, [1841, 287], [1835, 287, 8]]] },
    },
  }),
  inside_box_penalty_finesse: defineTimeline("inside_box_penalty_finesse", {
    strikerStartX: 1690,
    strikerStartY: 309,
    runUp: [13, 0],
    strikePose: "sidefoot",
    contactTimeMs: 500,
    freezeFrameMs: 50,
    netPreset: "firm",
    shakeTrauma: 0.35,
    trailStyle: "chalk_streak",
    christmasSpecialFx: "none",
    keeperReaction: { startMs: 500, diveMs: 250, to: [1750, 319], pose: "dive_low", afterImpact: "beaten" },
    ballPath: {
      origin: [1713, 306],
      flight: [[1, [1839, 275], [1790, 242, 42]]],
      aftermath: { durationMs: 400, route: [[1, [1843, 280]]] },
    },
  }),
  inside_box_acrobatic_header_chip: defineTimeline("inside_box_acrobatic_header_chip", {
    strikerStartX: 1700,
    strikerStartY: 304,
    runUp: [19, -6],
    strikePose: "header_dive",
    windupPose: "header_dive",
    contactTimeMs: 600,
    strikeHitStopMs: 50,
    freezeFrameMs: 0,
    netPreset: "firm",
    shakeTrauma: 0.35,
    trailStyle: "chalk_streak",
    christmasSpecialFx: "none",
    keeperReaction: { startMs: 600, diveMs: 200, to: [1758, 304], pose: "dive_low", recoverAtMs: 1700, afterImpact: "beaten" },
    ballPath: {
      origin: [1620, 348, 20],
      approach: [[1, [1768, 266, 30], [1680, 246, 50]]],
      flight: [[1, [1822, 281, 15], [1794, 273, 24]]],
      aftermath: { durationMs: 380, route: [[1, [1840, 282]]] },
    },
  }),
  outside_box_top_bins_curler: defineTimeline("outside_box_top_bins_curler", {
    strikerStartX: 1542,
    cameraStartX: 1200,
    strikerStartY: 322,
    runUp: [24, -9],
    strikePose: "strike",
    contactTimeMs: 550,
    strikeHitStopMs: 50,
    freezeFrameMs: 67,
    netPreset: "rip",
    shakeTrauma: 0.5,
    trailStyle: "cyan_ribbon",
    christmasSpecialFx: "net_snow_shake",
    keeperReaction: { startMs: 882, diveMs: 300, to: [1773, 284], pose: "dive_high", afterImpact: "beaten" },
    ballPath: {
      origin: [1589, 309],
      flight: [[1, [1837, 209, 76], [1750, 155, 140]]],
      aftermath: { durationMs: 510, route: [[1, [1841, 280], [1845, 253, 30]]] },
    },
  }),
  outside_box_dipping_knuckleball: defineTimeline("outside_box_dipping_knuckleball", {
    strikerStartX: 1535,
    cameraStartX: 1200,
    strikerStartY: 301,
    runUp: [24, 1],
    strikePose: "strike",
    contactTimeMs: 550,
    strikeHitStopMs: 50,
    freezeFrameMs: 67,
    netPreset: "rip",
    shakeTrauma: 0.5,
    trailStyle: "cyan_ribbon",
    christmasSpecialFx: "net_snow_shake",
    keeperReaction: { startMs: 1000, diveMs: 245, to: [1790, 278], pose: "dive_high", afterImpact: "beaten" },
    ballPath: {
      origin: [1582, 298],
      flight: [
        [0.46, [1710, 179, 113], [1654, 174, 120]],
        [0.7, [1767, 191, 98], [1732, 180, 108]],
        [1, [1834, 249, 34], [1812, 177, 110]],
      ],
      aftermath: { durationMs: 380, route: [[1, [1840, 285]]] },
    },
  }),
  outside_box_edge_half_volley: defineTimeline("outside_box_edge_half_volley", {
    strikerStartX: 1592,
    cameraStartX: 1200,
    strikerStartY: 312,
    runUp: [21, 0],
    strikePose: "volley",
    anticipationPose: { pose: "chest_control", fromMs: 500, untilMs: 650 },
    contactTimeMs: 800,
    strikeHitStopMs: 50,
    freezeFrameMs: 67,
    netPreset: "rip",
    shakeTrauma: 0.5,
    trailStyle: "cyan_ribbon",
    christmasSpecialFx: "net_snow_shake",
    keeperReaction: { startMs: 900, diveMs: 200, to: [1788, 305], pose: "dive_low", afterImpact: "beaten" },
    ballPath: {
      origin: [1574, 236, 72],
      approach: [[0.42, [1619, 238, 70]], [1, [1637, 300, 8], [1632, 254, 55]]],
      flight: [[1, [1836, 244, 41], [1735, 221, 72]]],
      aftermath: { durationMs: 480, route: [[0.64, [1842, 282], [1846, 255, 28]], [1, [1832, 285]]] },
    },
  }),
  screamer_30_yard_thunderbastard: defineTimeline("screamer_30_yard_thunderbastard", {
    cameraStartX: 1120,
    strikerStartX: 1380,
    strikerStartY: 316,
    runUp: [31, -3],
    strikePose: "strike",
    contactTimeMs: 700,
    strikeHitStopMs: 50,
    freezeFrameMs: 117,
    netPreset: "blast",
    shakeTrauma: 0.85,
    trailStyle: "blaze",
    christmasSpecialFx: "snowburst",
    keeperReaction: { startMs: 950, diveMs: 140, to: [1792, 281], pose: "dive_high", afterImpact: "beaten" },
    woodworkOnImpact: true,
    netDelayMs: 200,
    ballPath: {
      origin: [1430, 309],
      flight: [[1, [1826, goal.crossbarY - 8, 105], [1617, 236, 70]]],
      aftermath: {
        durationMs: 550,
        route: [[0.3, [1837, 281], [1825, 214, 90]], [1, [1840, 283], [1848, 264, 25]]],
      },
    },
  }),
  screamer_bicycle_scorpion_kick: defineTimeline("screamer_bicycle_scorpion_kick", {
    cameraStartX: 1200,
    strikerStartX: 1600,
    strikerStartY: 308,
    runUp: [7, -5],
    strikePose: "acrobatic",
    windupPose: "acrobatic",
    contactTimeMs: 800,
    strikeHitStopMs: 100,
    strikeImpactFrameMs: 33,
    freezeFrameMs: 100,
    netPreset: "blast",
    shakeTrauma: 0.85,
    trailStyle: "blaze",
    christmasSpecialFx: "snowburst",
    keeperReaction: { startMs: 1000, diveMs: 133, to: [1764, 278], pose: "dive_high", afterImpact: "beaten" },
    ballPath: {
      origin: [1220, 218, 90],
      approach: [[1, [1606, 241, 64], [1550, 183, 120]]],
      flight: [[1, [1831, 233, 54], [1670, 176, 122]]],
      aftermath: { durationMs: 540, route: [[0.53, [1846, 260, 25]], [1, [1831, 287]]] },
    },
  }),
  screamer_banana_trivela_rocket: defineTimeline("screamer_banana_trivela_rocket", {
    cameraStartX: 1160,
    strikerStartX: 1500,
    strikerStartY: 344,
    runUp: [27, 0],
    strikePose: "trivela",
    contactTimeMs: 650,
    strikeHitStopMs: 50,
    freezeFrameMs: 117,
    netPreset: "blast",
    shakeTrauma: 0.85,
    trailStyle: "blaze",
    christmasSpecialFx: "snowburst",
    keeperReaction: { startMs: 1100, diveMs: 150, to: [1764, 290], pose: "dive_high", afterImpact: "beaten" },
    ballPath: {
      origin: [1520, 342],
      flight: [
        [0.52, [1643, 317, 10], [1535, 354, 0]],
        [1, [1839, 229, 59], [1776, 278, 35]],
      ],
      aftermath: { durationMs: 480, route: [[1, [1842, 280], [1850, 270, 10]]] },
    },
  }),
  half_field_center_circle_lob: defineTimeline("half_field_center_circle_lob", {
    strikerStartX: 200,
    slowMotionMs: 400,
    strikerStartY: 311,
    runUp: [25, -3],
    strikePose: "strike",
    contactTimeMs: 500,
    strikeHitStopMs: 67,
    freezeFrameMs: 150,
    netPreset: "legend",
    shakeTrauma: 1,
    trailStyle: "krillion_comet",
    christmasSpecialFx: "aurora_sleigh",
    keeperReaction: { startMs: 1780, diveMs: 420, to: [1794, 279], pose: "dive_high", afterImpact: "beaten" },
    ballPath: {
      origin: [214, 304],
      flight: [
        [0.49, [1020, 74, 224], [650, 96, 204]],
        [1, [1838, 235, 51], [1450, 83, 208]],
      ],
      aftermath: { durationMs: 580, route: [[1, [1841, 281], [1845, 257, 28]]] },
    },
  }),
  half_field_halfway_meteor_strike: defineTimeline("half_field_halfway_meteor_strike", {
    strikerStartX: 190,
    slowMotionMs: 300,
    cameraFollowRate: 7,
    cameraLookAheadExtraPx: 40,
    hasLightning: true,
    strikerStartY: 319,
    runUp: [30, -8],
    strikePose: "strike",
    contactTimeMs: 600,
    strikeHitStopMs: 34,
    strikeImpactFrameMs: 33,
    freezeFrameMs: 150,
    netPreset: "legend",
    shakeTrauma: 1,
    trailStyle: "krillion_comet",
    christmasSpecialFx: "aurora_sleigh",
    keeperReaction: { startMs: 1750, diveMs: 117, to: [1778, 278], pose: "dive_high", afterImpact: "beaten" },
    chargeAuraFromMs: 435,
    fireworks: true,
    ballPath: {
      origin: [210, 307],
      flight: [[1, [1832, 223, 64], [882, 181, 111]]],
      aftermath: { durationMs: 545, route: [[0.5, [1847, 264, 21]], [1, [1835, 287]]] },
    },
  }),
  half_field_no_look_rabona_wonder: defineTimeline("half_field_no_look_rabona_wonder", {
    strikerStartX: 196,
    slowMotionMs: 300,
    cameraFollowRate: 8,
    cameraHoldUntilMs: 1067,
    strikerStartY: 299,
    runUp: [12, -1],
    strikePose: "rabona",
    windupPose: "rabona",
    lookAway: true,
    impactZoom: 2,
    contactTimeMs: 700,
    strikeHitStopMs: 67,
    freezeFrameMs: 150,
    netPreset: "legend",
    shakeTrauma: 1,
    trailStyle: "krillion_comet",
    christmasSpecialFx: "aurora_sleigh",
    keeperReaction: { startMs: 2100, diveMs: 167, to: [1758, 294], pose: "dive_high", afterImpact: "beaten" },
    ballPath: {
      origin: [220, 294],
      flight: [
        [0.38, [857, 126, 172], [498, 142, 155]],
        [0.74, [1456, 117, 173], [1120, 80, 215]],
        [1, [1839, 259, 25], [1740, 166, 119]],
      ],
      aftermath: { durationMs: 485, route: [[1, [1845, 280], [1845, 271, 9]]] },
    },
  }),
  miss_fingertip_save: defineTimeline("miss_fingertip_save", {
    strikerStartX: striker.worldX,
    strikerStartY: striker.worldY,
    runUp: [13, -3],
    strikePose: "strike",
    contactTimeMs: 400,
    freezeFrameMs: 83,
    netPreset: "brush",
    netDelayMs: 200,
    shakeTrauma: 0.3,
    trailStyle: "grey_ribbon",
    christmasSpecialFx: "none",
    keeperReaction: { startMs: 450, diveMs: 200, to: [1790, 282], pose: "dive_high", afterImpact: "save", recoverAtMs: 1300 },
    ballPath: {
      origin: [ball.worldX, ball.worldY],
      flight: [[1, [1836, 197, 90], [1740, 236, 64]]],
      aftermath: { durationMs: 267, route: [[1, [1924, 118], [1888, 170, 109]]], hideAtEnd: true },
    },
  }),
  miss_hit_the_woodwork: defineTimeline("miss_hit_the_woodwork", {
    strikerStartX: striker.worldX,
    strikerStartY: striker.worldY,
    runUp: [21, 0],
    strikePose: "strike",
    contactTimeMs: 400,
    freezeFrameMs: 100,
    netPreset: "none",
    shakeTrauma: 0.5,
    trailStyle: "chalk_streak",
    christmasSpecialFx: "none",
    keeperReaction: { startMs: 450, diveMs: 170, to: [1784, 300], pose: "dive_low", afterImpact: "ready", recoverAtMs: 1100 },
    woodworkOnImpact: true,
    ballPath: {
      origin: [ball.worldX, ball.worldY],
      flight: [[1, [goal.frontPost.worldX, 250, 54], [1753, 211, 90]]],
      aftermath: {
        durationMs: 645,
        route: [[0.64, [1667, 317], [1730, 207, 104]], [1, [1616, 335], [1639, 320, 15]]],
        hideAtEnd: true,
      },
    },
  }),
  miss_skied_over_the_bar: defineTimeline("miss_skied_over_the_bar", {
    strikerStartX: striker.worldX,
    strikerStartY: striker.worldY,
    runUp: [16, 0],
    strikePose: "lean_back",
    windupPose: "lean_back",
    contactTimeMs: 400,
    freezeFrameMs: 0,
    netPreset: "none",
    shakeTrauma: 0,
    trailStyle: "chalk_streak",
    christmasSpecialFx: "none",
    keeperReaction: null,
    ballPath: {
      origin: [ball.worldX, ball.worldY],
      flight: [[0.5, [1828, 150, 154], [1744, 170, 130]], [1, [1880, 104, 178], [1855, 111, 180]]],
      aftermath: { durationMs: 0, route: [[1, [1880, 104, 178]]], hideAtEnd: true },
    },
  }),
};

const STRIKE_POSE_MS = 82;
const IMPACT_POSE_MS = 180;
const BALL_SPIN_STEP_MS = 1000 / 12;
const REDUCED_HIT_STOP_CAP_MS = 83;
const NET_SETTLE_MS: Record<NetPreset, number> = {
  soft: 300, firm: 400, rip: 500, blast: 650, legend: 800, brush: 200, none: 0,
};

function clampUnit(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function lerp(from: number, to: number, progress: number): number {
  return from + (to - from) * progress;
}

function smoothstep(progress: number): number {
  return progress * progress * (3 - 2 * progress);
}

function routeEnd(origin: BallPoint, route?: BallRoute): BallPoint {
  return route?.at(-1)?.[1] ?? origin;
}

function sampleBallRoute(origin: BallPoint, route: BallRoute, progress: number): BallPoint {
  let start = 0;
  let from = origin;
  for (const [end, to, via] of route) {
    if (progress <= end) {
      const t = (progress - start) / (end - start);
      if (!via) {
        return [lerp(from[0], to[0], t), lerp(from[1], to[1], t), lerp(from[2] ?? 0, to[2] ?? 0, t)];
      }
      return [
        lerp(lerp(from[0], via[0], t), lerp(via[0], to[0], t), t),
        lerp(lerp(from[1], via[1], t), lerp(via[1], to[1], t), t),
        lerp(lerp(from[2] ?? 0, via[2] ?? 0, t), lerp(via[2] ?? 0, to[2] ?? 0, t), t),
      ];
    }
    start = end;
    from = to;
  }
  return from;
}

function sampleKeeper(
  reaction: KeeperReaction | null,
  elapsedMs: number,
  contactTimeMs: number,
  impactTriggered: boolean,
  parrying: boolean,
): AnimationSample["keeper"] {
  if (!reaction || elapsedMs < reaction.startMs) {
    const pose = elapsedMs >= Math.max(1, contactTimeMs - 200) && !impactTriggered
      ? "set"
      : "ready";
    return { ...goalkeeper, pose };
  }

  const progress = clampUnit((elapsedMs - reaction.startMs) / reaction.diveMs);
  let pose: KeeperPose = reaction.pose;
  if (reaction.recoverAtMs !== undefined && elapsedMs >= reaction.recoverAtMs) {
    pose = "recover";
  } else if (impactTriggered) {
    pose = reaction.afterImpact;
  } else if (parrying) {
    pose = "parry";
  } else if (reaction.rushUntilMs !== undefined && elapsedMs < reaction.rushUntilMs) {
    pose = "rush";
  }
  return {
    worldX: Math.round(lerp(goalkeeper.worldX, reaction.to[0], progress)),
    worldY: Math.round(lerp(goalkeeper.worldY, reaction.to[1], progress)),
    pose,
  };
}

function sampleCamera(
  timeline: AnimationTimeline,
  timeMs: number,
  ballWorldX: number,
  flightStartMs: number,
  reducedMotion: boolean,
  isImpactStop: boolean,
): Pick<AnimationSample, "cameraFocusWorldX" | "cameraX" | "cameraFollowRate" | "cameraZoom"> {
  const { cameraPreset, impactAtMs } = timeline;
  const cameraZoom = !reducedMotion && isImpactStop ? timeline.impactZoom ?? 1 : 1;
  let cameraX: number | undefined;
  let cameraFocusWorldX = ballWorldX;
  if (cameraPreset === "full_pitch_pan") {
    if (reducedMotion) {
      cameraX = timeMs < impactAtMs - 300 ? 0 : DEFAULT_CAMERA_X;
    } else if (timeMs < (timeline.cameraHoldUntilMs ?? flightStartMs)) {
      cameraX = 0;
    } else if (timeMs >= impactAtMs) {
      cameraX = DEFAULT_CAMERA_X;
    }
    cameraFocusWorldX += timeline.cameraLookAheadExtraPx ?? 0;
  } else if (cameraPreset === "penalty_arc") {
    const settle = (1 - clampUnit(timeMs / 300)) ** 2;
    cameraX = reducedMotion ? DEFAULT_CAMERA_X : DEFAULT_CAMERA_X - Math.round(16 * settle);
  } else if (cameraPreset === "close_box") {
    cameraX = DEFAULT_CAMERA_X;
  } else if (timeline.cameraStartX !== undefined) {
    if (timeMs < flightStartMs) {
      cameraX = timeline.cameraStartX;
    }
    cameraFocusWorldX = Math.max(ballWorldX, timeline.cameraStartX + 400);
    if (timeMs >= impactAtMs) {
      cameraFocusWorldX = DEFAULT_CAMERA_X + 400;
    }
  }
  return { cameraFocusWorldX, cameraX, cameraFollowRate: timeline.cameraFollowRate, cameraZoom };
}

export function sampleAnimationTimeline(
  animationId: GoalAnimationId,
  elapsedMs: number,
  reducedMotion = false,
): AnimationSample {
  const timeline = ANIMATION_TIMELINES[animationId];
  const {
    durationMs, contactTimeMs, impactAtMs, freezeFrameMs, ballPath,
    christmasSpecialFx, parry, netPreset, netDelayMs = 0,
    strikeHitStopMs = 0, strikeImpactFrameMs = 0,
  } = timeline;

  const timeMs = Math.max(0, Math.min(durationMs, elapsedMs));
  const isGoal = timeline.outcome !== "miss";
  const impactTriggered = timeMs >= impactAtMs;
  const hitStopCap = reducedMotion ? REDUCED_HIT_STOP_CAP_MS : Infinity;
  const strikeSpanMs = strikeHitStopMs + strikeImpactFrameMs;
  const activeStrikeStopMs = Math.min(hitStopCap, strikeSpanMs);
  const activeImpactStopMs = Math.min(hitStopCap, freezeFrameMs);
  const parryElapsedMs = parry ? Math.max(0, Math.min(parry.hitStopMs, timeMs - parry.atMs)) : 0;
  const isParrying = parry !== undefined && timeMs >= parry.atMs && timeMs < parry.atMs + parry.hitStopMs;
  const isStrikeStop = timeMs >= contactTimeMs && timeMs < contactTimeMs + activeStrikeStopMs;
  const isImpactStop = impactTriggered && timeMs < impactAtMs + activeImpactStopMs;

  // Keep the whole strike beat when reduced motion replaces part of its stop with a pose hold.
  const flightStartMs = contactTimeMs + strikeSpanMs;
  const aftermathStartMs = impactAtMs + activeImpactStopMs;
  const isStrikeHold = timeMs >= contactTimeMs && timeMs < flightStartMs;
  const poseTimeMs = isImpactStop ? impactAtMs
    : isStrikeHold ? contactTimeMs
      : isParrying ? parry.atMs : timeMs;
  const windup = clampUnit(poseTimeMs / contactTimeMs);
  const flightProgress = clampUnit((timeMs - flightStartMs) / (impactAtMs - flightStartMs));
  const aftermathDurationMs = ballPath.aftermath.durationMs;
  const aftermathProgress = !impactTriggered ? 0 : aftermathDurationMs === 0
    ? 1
    : clampUnit((timeMs - aftermathStartMs) / aftermathDurationMs);

  let phase: AnimationPhase = "anticipation";
  if (impactTriggered) {
    phase = isGoal && timeMs >= impactAtMs + IMPACT_POSE_MS ? "celebration" : "impact";
  } else if (timeMs >= contactTimeMs) {
    phase = timeMs === contactTimeMs || timeMs < flightStartMs ? "strike" : "flight";
  }

  let strikerPose: StrikerPose = "idle";
  if (phase === "anticipation") {
    if (timeline.chargeAuraFromMs !== undefined && timeMs >= timeline.chargeAuraFromMs) {
      strikerPose = "aura_charge";
    } else if (timeline.anticipationPose &&
      poseTimeMs >= timeline.anticipationPose.fromMs && poseTimeMs < timeline.anticipationPose.untilMs) {
      strikerPose = timeline.anticipationPose.pose;
    } else if (windup >= 0.72) {
      strikerPose = timeline.windupPose ?? "windup";
    } else if (windup >= 0.12) {
      strikerPose = "run";
    }
  } else if (phase === "strike" || (phase === "flight" && timeMs < contactTimeMs + STRIKE_POSE_MS)) {
    strikerPose = timeline.strikePose;
  } else if (isImpactStop) {
    strikerPose = timeline.strikePose;
  } else if (phase === "celebration") {
    strikerPose = "celebrate";
  } else if (!isGoal && impactTriggered) {
    strikerPose = "dejected";
  }

  const strikePoint = routeEnd(ballPath.origin, ballPath.approach);
  let center = ballPath.origin;
  if (impactTriggered) {
    center = sampleBallRoute(routeEnd(strikePoint, ballPath.flight), ballPath.aftermath.route, aftermathProgress);
  } else if (timeMs >= contactTimeMs) {
    center = sampleBallRoute(strikePoint, ballPath.flight, flightProgress);
  } else if (ballPath.approach) {
    const approachProgress = (timeMs - parryElapsedMs) / (contactTimeMs - (parry?.hitStopMs ?? 0));
    center = sampleBallRoute(ballPath.origin, ballPath.approach, approachProgress);
  }

  const visible = !ballPath.aftermath.hideAtEnd || aftermathProgress < 1;
  const spinTimeMs = timeMs < contactTimeMs
    ? (ballPath.approach ? timeMs - parryElapsedMs : 0)
    : (ballPath.approach ? contactTimeMs - parryElapsedMs : 0)
      + Math.max(0, Math.min(timeMs, impactAtMs) - flightStartMs)
      + aftermathProgress * aftermathDurationMs;
  const trailIntensity = timeMs < contactTimeMs || timeline.trailStyle === "none"
    ? 0
    : impactTriggered
      ? 1 - aftermathProgress
      : lerp(0.2, 1, flightProgress);
  const worldX = Math.round(center[0]);
  const runProgress = smoothstep(windup);
  const netElapsedMs = timeMs - Math.max(aftermathStartMs, impactAtMs + netDelayMs);
  const slowMotionMs = (timeline.slowMotionMs ?? 0) * (reducedMotion ? 0.5 : 1);
  const netMotionMs = netElapsedMs - Math.min(slowMotionMs, Math.max(0, netElapsedMs)) * 0.65;

  return {
    phase,
    striker: {
      worldX: Math.round(timeline.strikerStartX + timeline.runUp[0] * runProgress),
      worldY: Math.round(timeline.strikerStartY + timeline.runUp[1] * runProgress),
      pose: strikerPose,
      facing: timeline.lookAway && timeMs < flightStartMs ? -1 : 1,
    },
    keeper: sampleKeeper(timeline.keeperReaction, poseTimeMs, contactTimeMs, impactTriggered, isParrying),
    ball: {
      worldX,
      worldY: Math.round(center[1]),
      elevationPx: Math.round(center[2] ?? 0),
      spinStep: Math.floor(spinTimeMs / BALL_SPIN_STEP_MS) % 4,
      visible,
      trailStyle: timeline.trailStyle,
      trailIntensity,
      hasLightning: !reducedMotion && phase === "flight" && timeline.hasLightning === true,
    },
    ...sampleCamera(timeline, timeMs, worldX, flightStartMs, reducedMotion, isImpactStop),
    netPreset,
    netRipple: netPreset !== "none" && netElapsedMs >= 0 && timeMs < durationMs
      ? (1 - clampUnit(netMotionMs / NET_SETTLE_MS[netPreset])) ** 2 * (reducedMotion ? 0.5 : 1)
      : 0,
    isFreezeFrame: isParrying || isStrikeStop || isImpactStop,
    impactTriggered,
    completed: timeMs === durationMs,
    fxFlags: {
      sparkBurst: impactTriggered && (isGoal || timeline.shakeTrauma > 0),
      fireworks: impactTriggered && !reducedMotion && timeline.fireworks === true,
      woodworkClang: impactTriggered && timeline.woodworkOnImpact === true,
      impactFrame: !reducedMotion && timeMs >= contactTimeMs && timeMs < contactTimeMs + strikeImpactFrameMs,
      christmasNetSnowShake: impactTriggered && christmasSpecialFx === "net_snow_shake",
      christmasSnowburst: impactTriggered && !reducedMotion && christmasSpecialFx === "snowburst",
      christmasAuroraSleigh: impactTriggered && !reducedMotion && christmasSpecialFx === "aurora_sleigh",
      chargeAura: timeline.chargeAuraFromMs !== undefined && timeMs >= timeline.chargeAuraFromMs && phase !== "flight" && !impactTriggered,
      staticBurst: impactTriggered && reducedMotion && (timeline.outcome === "screamer" || timeline.outcome === "half_field"),
    },
  };
}

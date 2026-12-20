import type { GoalAnimationId } from "@/contracts/game";
import type { StageCueId } from "@/contracts/stage";
import { NEAR_PLANE_M, type PitchPoint } from "../pitchProjection";
import {
  findBallApexMs,
  findBallCrossingMs,
  getGimmickForAnimation,
  rollStadiumCatCameo,
  type BallFlightSampler,
} from "./gimmickSolver";
import {
  MAX_GIMMICK_ACTORS,
  MAX_GIMMICK_CUES,
  MAX_GIMMICK_PROPS,
  type GimmickActorState,
  type GimmickId,
  type GimmickPropState,
  type GimmickSample,
  type NpcPoseId,
  type NpcRole,
  type PropKind,
  type ShockIconId,
} from "./gimmickTypes";

export interface ResolvedGimmickTimings {
  readonly gimmickId: GimmickId;
  readonly animationId: GoalAnimationId;
  readonly contactTimeMs: number;
  readonly flightStartMs: number;
  readonly impactAtMs: number;
  readonly freezeMs: number;
  readonly reactionCutAtMs: number;
  readonly durationMs: number;
  /** Crossing time & position at primary NPC plane (wall or referee or bar). */
  readonly tPassMs: number;
  readonly passPoint: PitchPoint;
  /** Ball apex time (used by Off-His-Line lob keeper). */
  readonly apexMs: number;
  /** Hop apex for Tier 3 free-kick wall, solved for ≥ 0.10m clearance. */
  readonly wallHopApexM: number;
  readonly wallShiftXM: number;
}

export function resolveGimmickTimings(
  animationId: GoalAnimationId,
  contactTimeMs: number,
  flightStartMs: number,
  impactAtMs: number,
  freezeMs: number,
  reactionCutAtMs: number,
  durationMs: number,
  flight: BallFlightSampler
): ResolvedGimmickTimings | null {
  const gimmickId = getGimmickForAnimation(animationId);
  if (!gimmickId) {
    return null;
  }

  let planeZ = 11.35;
  if (gimmickId === "t3_closing_pair") planeZ = 12.2;
  else if (gimmickId === "t4_linked_wall") planeZ = 19.85;
  else if (gimmickId === "t4_pigeons_flash") planeZ = 6.0;
  else if (gimmickId === "t4_drone_flash") planeZ = 2.0;
  else if (gimmickId === "t5_off_his_line") planeZ = 2.0;
  else if (gimmickId === "t5_wind_blast") planeZ = 30.0;

  const tPassMs = findBallCrossingMs(flight, planeZ);
  const passPoint = flight.sampleAtMs(tPassMs);
  const apexMs = findBallApexMs(flight);

  // Clearance solver for Tier 3 curler wall (§B.1.1): ballY - (1.85 + hopApex) >= 0.10
  let wallHopApexM = 0.3;
  let wallShiftXM = 0;
  if (gimmickId === "t3_free_kick_wall") {
    const maxHop = Math.max(0, passPoint.yM - 1.95);
    wallHopApexM = Math.min(0.3, maxHop);
    if (passPoint.yM < 1.95) {
      wallShiftXM = -0.26;
    }
  }

  return {
    gimmickId,
    animationId,
    contactTimeMs,
    flightStartMs,
    impactAtMs,
    freezeMs,
    reactionCutAtMs,
    durationMs,
    tPassMs,
    passPoint,
    apexMs,
    wallHopApexM,
    wallShiftXM,
  };
}

export function createGimmickSampleScratch(): GimmickSample {
  const actors: GimmickActorState[] = [];
  for (let i = 0; i < MAX_GIMMICK_ACTORS; i += 1) {
    actors.push({
      active: false,
      role: "defender",
      pose: "def_ready",
      xM: 0,
      yM: 0,
      zM: 0,
      mirror: false,
      skinToneIdx: (i % 3) as 0 | 1 | 2,
      icon: null,
      iconElapsedMs: 0,
      behindGoal: false,
    });
  }
  const props: GimmickPropState[] = [];
  for (let i = 0; i < MAX_GIMMICK_PROPS; i += 1) {
    props.push({
      active: false,
      kind: "bottle",
      xM: 0,
      yM: 0,
      zM: 0,
      frame: 0,
    });
  }
  const cues: Array<{ key: string; cueId: StageCueId }> = [];
  for (let i = 0; i < MAX_GIMMICK_CUES; i += 1) {
    cues.push({ key: "", cueId: "wall_gasp" });
  }
  return {
    gimmickId: null,
    catActive: false,
    actorCount: 0,
    actors,
    propCount: 0,
    props,
    keeperOverride: {
      active: false,
      pose: "drink_0",
      position: { xM: 0, yM: 0, zM: 0.8 },
      inNet: false,
      icon: null,
      iconElapsedMs: 0,
    },
    keeperCam: {
      active: false,
      wipeStep: 3,
      keeperPose: "drink_0",
      showPanicIcon: false,
    },
    ledOverrideText: null,
    fireworksEnabled: false,
    confettiActive: false,
    cueCount: 0,
    cues,
  };
}

function resetSample(out: GimmickSample): void {
  out.gimmickId = null;
  out.catActive = false;
  out.actorCount = 0;
  for (let i = 0; i < MAX_GIMMICK_ACTORS; i += 1) {
    out.actors[i]!.active = false;
  }
  out.propCount = 0;
  for (let i = 0; i < MAX_GIMMICK_PROPS; i += 1) {
    out.props[i]!.active = false;
  }
  out.keeperOverride.active = false;
  out.keeperOverride.inNet = false;
  out.keeperOverride.icon = null;
  out.keeperOverride.iconElapsedMs = 0;
  out.keeperCam.active = false;
  out.keeperCam.showPanicIcon = false;
  out.ledOverrideText = null;
  out.fireworksEnabled = false;
  out.confettiActive = false;
  out.cueCount = 0;
}

function pushActor(
  out: GimmickSample,
  role: NpcRole,
  pose: NpcPoseId,
  xM: number,
  yM: number,
  zM: number,
  options: {
    mirror?: boolean;
    skinToneIdx?: 0 | 1 | 2;
    icon?: ShockIconId | null;
    iconElapsedMs?: number;
    behindGoal?: boolean;
  } = {}
): void {
  if (out.actorCount >= MAX_GIMMICK_ACTORS) return;
  const slot = out.actors[out.actorCount]!;
  slot.active = true;
  slot.role = role;
  slot.pose = pose;
  slot.xM = xM;
  slot.yM = yM;
  slot.zM = zM;
  slot.mirror = options.mirror ?? false;
  slot.skinToneIdx = options.skinToneIdx ?? ((out.actorCount % 3) as 0 | 1 | 2);
  slot.icon = options.icon ?? null;
  slot.iconElapsedMs = options.iconElapsedMs ?? 0;
  slot.behindGoal = options.behindGoal ?? zM < 0;
  out.actorCount += 1;
}

function pushProp(
  out: GimmickSample,
  kind: PropKind,
  xM: number,
  yM: number,
  zM: number,
  frame: 0 | 1 = 0
): void {
  if (out.propCount >= MAX_GIMMICK_PROPS) return;
  const slot = out.props[out.propCount]!;
  slot.active = true;
  slot.kind = kind;
  slot.xM = xM;
  slot.yM = yM;
  slot.zM = zM;
  slot.frame = frame;
  out.propCount += 1;
}

function pushCue(out: GimmickSample, key: string, cueId: StageCueId): void {
  if (out.cueCount >= MAX_GIMMICK_CUES) return;
  const slot = out.cues[out.cueCount]!;
  slot.key = key;
  slot.cueId = cueId;
  out.cueCount += 1;
}

function easeOutQuad(t: number): number {
  const u = Math.max(0, Math.min(1, t));
  return 1 - (1 - u) * (1 - u);
}

function easeOutCubic(t: number): number {
  const u = Math.max(0, Math.min(1, t));
  return 1 - (1 - u) * (1 - u) * (1 - u);
}

/**
 * Zero-allocation pure sampler for PB05b Tier 3–5 NPC gimmicks & Stadium Cat (§B.1–§B.4).
 * Writes directly into caller-owned `out` scratch struct.
 */
export function sampleGimmicks(
  plan: ResolvedGimmickTimings | null,
  wallMs: number,
  animClockMs: number,
  camZ: number,
  reducedMotion: boolean,
  cosmeticSeed: number,
  forceCatCameo: boolean,
  disableGimmicks: boolean,
  out: GimmickSample
): void {
  resetSample(out);
  if (!plan || disableGimmicks) {
    return;
  }

  out.gimmickId = plan.gimmickId;
  const t = animClockMs;
  const tPass = plan.tPassMs;
  const impactPost = plan.impactAtMs + plan.freezeMs;

  switch (plan.gimmickId) {
    case "t3_free_kick_wall": {
      const bx = plan.passPoint.xM + plan.wallShiftXM;
      const wallZ = 11.35;
      const wallOffsets = [-1.56, -1.04, -0.52, 0.0];
      out.ledOverrideText = wallMs >= plan.impactAtMs ? "TOP BINS!" : null;

      if (t >= tPass) {
        pushCue(out, "t3_wall_gasp", "wall_gasp");
      }

      for (let i = 0; i < wallOffsets.length; i += 1) {
        const xM = bx + wallOffsets[i]!;
        let pose: NpcPoseId = "def_ready";
        let yM = 0;
        let icon: ShockIconId | null = null;
        let iconElapsed = 0;

        if (t < tPass - 150) {
          pose = "def_ready";
        } else if (t < tPass - 100) {
          pose = "def_hop_load";
        } else if (t < tPass + 100) {
          pose = reducedMotion ? "def_hop_load" : "def_hop_air";
          const u = (t - (tPass - 100)) / 200;
          yM = reducedMotion ? 0 : plan.wallHopApexM * 4 * u * (1 - u);
        } else if (t < tPass + 150) {
          pose = "def_hop_load";
        } else if (t >= plan.reactionCutAtMs && (i === 1 || i === 2)) {
          pose = "def_hands_hips";
        } else {
          pose = "def_look_back";
        }

        const iconStart = tPass + i * (reducedMotion ? 0 : 17);
        if (t >= iconStart && t < iconStart + 300) {
          icon = "bang";
          iconElapsed = t - iconStart;
        }
        if (t >= tPass + i * 17 && pose === "def_hop_air") {
          pose = "def_look_back";
        }

        pushActor(out, "defender", pose, xM, yM, wallZ, {
          skinToneIdx: (i % 3) as 0 | 1 | 2,
          icon,
          iconElapsedMs: iconElapsed,
        });
      }

      // Draught excluder lying behind the wall
      const excX = bx + 0.15;
      let excPose: NpcPoseId = "exc_lie";
      let excIcon: ShockIconId | null = null;
      let excIconMs = 0;
      if (t >= impactPost) {
        excPose = "exc_facepalm";
      } else if (t >= tPass + 34) {
        excPose = "exc_look";
        if (t < tPass + 334) {
          excIcon = "bang";
          excIconMs = t - (tPass + 34);
        }
      }
      pushActor(out, "excluder", excPose, excX, 0, 10.45, {
        skinToneIdx: 1,
        icon: excIcon,
        iconElapsedMs: excIconMs,
      });
      break;
    }

    case "t3_closing_pair": {
      if (t >= tPass) {
        pushCue(out, "t3_split_gasp", "wall_gasp");
      }
      // D1 & D2 closing in
      const closeU = Math.min(1, Math.max(0, t / Math.max(1, plan.contactTimeMs)));
      const steppedU = Math.floor(closeU * 6) / 6;
      const runFrame: NpcPoseId =
        Math.floor(t / 133) % 2 === 0 ? "def_close_run_0" : "def_close_run_1";

      for (let i = 0; i < 2; i += 1) {
        const isLeft = i === 0;
        const xM = isLeft
          ? -1.35 + 0.1 * steppedU
          : 1.55 - 0.1 * steppedU;
        const zM = 13.4 - 1.2 * steppedU;
        let pose: NpcPoseId = runFrame;
        let icon: ShockIconId | null = null;
        let iconMs = 0;

        if (t >= plan.reactionCutAtMs && isLeft) {
          pose = "def_hands_hips";
        } else if (t >= tPass + i * 17) {
          pose = "def_look_back";
          if (t < tPass + i * 17 + 300) {
            icon = "bang";
            iconMs = t - (tPass + i * 17);
          }
        } else if (t >= plan.contactTimeMs) {
          pose = "def_block";
        }
        pushActor(out, "defender", pose, xM, 0, zM, {
          mirror: !isLeft,
          skinToneIdx: i as 0 | 1,
          icon,
          iconElapsedMs: iconMs,
        });
      }

      // D3 late slider
      let d3X = 3.1;
      let d3Z = 14.6;
      let d3Pose: NpcPoseId = "def_ready";
      let d3Icon: ShockIconId | null = null;
      let d3IconMs = 0;
      if (t >= 820 && t < 1000) {
        const u = easeOutQuad((t - 820) / 180);
        d3X = reducedMotion ? 2.4 : 3.1 - 0.7 * u;
        d3Z = reducedMotion ? 13.6 : 14.6 - 1.0 * u;
        d3Pose = "def_slide";
      } else if (t >= 1000) {
        d3X = 2.4;
        d3Z = 13.6;
        d3Pose = "def_sprawl";
        if (t >= plan.reactionCutAtMs && t < plan.reactionCutAtMs + 600) {
          d3Icon = "dazed";
          d3IconMs = t - plan.reactionCutAtMs;
        } else if (t >= tPass + 34 && t < tPass + 334) {
          d3Icon = "bang";
          d3IconMs = t - (tPass + 34);
        }
      }
      pushActor(out, "defender", d3Pose, d3X, 0, d3Z, {
        skinToneIdx: 2,
        icon: d3Icon,
        iconElapsedMs: d3IconMs,
      });
      break;
    }

    case "t3_led_cameraman": {
      out.ledOverrideText = wallMs >= plan.impactAtMs ? "WHAT A HIT!" : null;
      let camPose: NpcPoseId = "cam_idle";
      let icon: ShockIconId | null = null;
      let iconMs = 0;
      if (t >= plan.impactAtMs) {
        camPose = "cam_fall";
        pushCue(out, "t3_cam_bump", "camera_bump");
      } else if (t >= plan.impactAtMs - 100) {
        camPose = "cam_flinch";
        icon = "bang";
        iconMs = t - (plan.impactAtMs - 100);
      }
      pushActor(out, "cameraman", camPose, -2.2, 0, -3.4, {
        behindGoal: true,
        icon,
        iconElapsedMs: iconMs,
      });
      break;
    }

    case "t4_linked_wall": {
      const wallZ = 19.85;
      const depth = camZ - wallZ;
      const inReaction = wallMs >= plan.reactionCutAtMs;
      const gx = plan.passPoint.xM;
      const offsets = [-1.45, -0.97, -0.49, 0.49, 0.97, 1.45];

      if (t >= tPass) {
        pushCue(out, "t4_wall_gasp", "wall_gasp");
      }

      // The renderer knows the actual viewport and actor bounds during a fly-past.
      if (depth >= NEAR_PLANE_M) {
        for (let i = 0; i < offsets.length; i += 1) {
          const isGapEdge = i === 2 || i === 3;
          const outwardSign = i < 3 ? -1 : 1;
          let xM = gx + offsets[i]!;
          let pose: NpcPoseId = "def_linked";
          let icon: ShockIconId | null = null;
          let iconMs = 0;

          if (inReaction) {
            if (isGapEdge) {
              xM += outwardSign * 0.25;
              pose = "def_sprawl";
              icon = "dazed";
              iconMs = wallMs - plan.reactionCutAtMs;
            } else {
              pose = "def_look_back";
            }
          } else if (t >= tPass) {
            if (isGapEdge) {
              const u = easeOutCubic(Math.min(1, (t - tPass) / 100));
              xM += reducedMotion ? 0 : outwardSign * 0.25 * u;
              pose = "def_recoil";
            } else {
              pose = "def_look_back";
            }
            const distFromGap = isGapEdge ? 0 : i === 1 || i === 4 ? 1 : 2;
            const iconStart = tPass + distFromGap * (reducedMotion ? 0 : 17);
            if (t >= iconStart && t < iconStart + 300) {
              icon = "bang";
              iconMs = t - iconStart;
            }
          }

          pushActor(out, "defender", pose, xM, 0, wallZ, {
            skinToneIdx: (i % 3) as 0 | 1 | 2,
            icon,
            iconElapsedMs: iconMs,
          });
        }
      }

      // Rival manager staging cheat in reaction shot (§B.2.1)
      if (inReaction) {
        const reactMs = wallMs - plan.reactionCutAtMs;
        const holdStep = reducedMotion ? 250 : 150;
        const mgrPose: NpcPoseId =
          reactMs >= 600
            ? "mgr_turn"
            : Math.floor(reactMs / holdStep) % 2 === 0
              ? "mgr_hands_head_0"
              : "mgr_hands_head_1";
        pushActor(out, "manager", mgrPose, 1.9, 0, 27.5, {
          skinToneIdx: 0,
          icon: reactMs < 550 ? "sweat" : null,
          iconElapsedMs: reactMs,
        });
      }
      break;
    }

    case "t4_pigeons_flash": {
      const inReaction = wallMs >= plan.reactionCutAtMs;
      if (!inReaction) {
        // 5 pigeons perched on crossbar, scattering outward on ball approach
        const pigeonXs = [1.15, 1.55, 2.05, 2.75, 3.2];
        const scatterStart = tPass + 20;
        if (t >= scatterStart) {
          pushCue(out, "t4_bird_flutter", "bird_flutter");
        }
        for (let i = 0; i < pigeonXs.length; i += 1) {
          const baseX = pigeonXs[i]!;
          let xM = baseX;
          let yM = 2.47;
          let zM = 0;
          let pose: NpcPoseId =
            Math.floor((t + i * 90) / 250) % 2 === 0
              ? "pigeon_idle_0"
              : "pigeon_idle_1";
          let icon: ShockIconId | null = null;
          let iconMs = 0;

          if (t >= scatterStart) {
            const flySec = (t - scatterStart) / 1000;
            const speedMul = reducedMotion ? 0.5 : 1;
            const outDir = baseX < 2.2 ? -1 : 1;
            const vx = outDir * (3.2 + (i % 3) * 0.8) * speedMul;
            const vy = (1.6 + (i % 2) * 0.7) * speedMul;
            xM = baseX + vx * flySec;
            yM = 2.47 + vy * flySec;
            zM = -0.5 * flySec;
            pose =
              Math.floor(t / (reducedMotion ? 166 : 83)) % 2 === 0
                ? "pigeon_flap_0"
                : "pigeon_flap_1";
          } else if (t >= tPass && (i === 1 || i === 2)) {
            icon = "bang";
            iconMs = t - tPass;
          }

          if (t < scatterStart + 700) {
            pushActor(out, "pigeon", pose, xM, yM, zM, {
              mirror: baseX < 2.2,
              icon,
              iconElapsedMs: iconMs,
            });
          }
        }

        // 3 behind-goal photographers with staggered flashes
        const photoCoords: readonly [number, number, number][] = [
          [-5.4, -0.8, 0],
          [2.6, -3.6, 100],
          [5.6, -0.6, 220],
        ];
        for (let i = 0; i < photoCoords.length; i += 1) {
          const [px, pz, delay] = photoCoords[i]!;
          const flashStart = impactPost + delay;
          const isFlashing = wallMs >= flashStart && wallMs < flashStart + 90;
          if (wallMs >= flashStart) {
            pushCue(out, `t4_photo_${i}`, "shutter_flash");
          }
          pushActor(
            out,
            "photographer",
            isFlashing ? "photo_shoot" : "photo_ready",
            px,
            0,
            pz,
            { behindGoal: true, mirror: px > 0 }
          );
          if (isFlashing) {
            pushProp(
              out,
              "flash_glint",
              px,
              0.9,
              pz + 0.1,
              wallMs - flashStart < 45 ? 0 : 1
            );
          }
        }
      }
      break;
    }

    case "t4_drone_flash": {
      const inReaction = wallMs >= plan.reactionCutAtMs;
      if (!inReaction) {
        const dartStart = tPass + 13;
        let dx = 1.6;
        let dy = 3.2;
        let pose: NpcPoseId =
          Math.floor(t / 67) % 2 === 0 ? "drone_hover_0" : "drone_hover_1";
        let icon: ShockIconId | null = null;
        let iconMs = 0;

        if (t >= dartStart) {
          const sec = (t - dartStart) / 1000;
          const speedMul = reducedMotion ? 0.5 : 1;
          dx = 1.6 + 5.0 * speedMul * sec;
          dy = 3.2 + 1.0 * speedMul * sec;
          pose = "drone_tilt";
          pushCue(out, "t4_drone_whir", "drone_whir");
        } else if (t >= tPass - 33) {
          icon = "bang";
          iconMs = Math.max(0, t - (tPass - 33));
        }

        if (t < dartStart + 600) {
          pushActor(out, "drone", pose, dx, dy, -0.4, {
            behindGoal: true,
            icon,
            iconElapsedMs: iconMs,
          });
        }

        // Photographers L / B / R
        const photoCoords: readonly [number, number, number][] = [
          [-5.4, -0.8, 0],
          [2.6, -3.6, 100],
          [5.6, -0.6, 220],
        ];
        for (let i = 0; i < photoCoords.length; i += 1) {
          const [px, pz, delay] = photoCoords[i]!;
          const flashStart = impactPost + delay;
          const isFlashing = wallMs >= flashStart && wallMs < flashStart + 90;
          if (wallMs >= flashStart) {
            pushCue(out, `t4_drone_photo_${i}`, "shutter_flash");
          }
          pushActor(
            out,
            "photographer",
            isFlashing ? "photo_shoot" : "photo_ready",
            px,
            0,
            pz,
            { behindGoal: true, mirror: px > 0 }
          );
          if (isFlashing) {
            pushProp(
              out,
              "flash_glint",
              px,
              0.9,
              pz + 0.1,
              wallMs - flashStart < 45 ? 0 : 1
            );
          }
        }
      }
      break;
    }

    case "t5_off_his_line": {
      const apex = plan.apexMs;
      const sprintStart = apex + 100;
      const tumbleStart = Math.max(sprintStart + 100, plan.impactAtMs - 152);
      const landMs = impactPost;

      out.keeperOverride.active = true;
      let kPose: GimmickSample["keeperOverride"]["pose"] = "drink_0";
      let kx = 0.6;
      let ky = 0;
      let kz = 4.5;
      let kIcon: ShockIconId | null = null;
      let kIconMs = 0;

      if (t < apex) {
        kPose = Math.floor(t / 400) % 2 === 0 ? "drink_0" : "drink_1";
      } else if (t < sprintStart) {
        kPose = "panic_turn";
        kIcon = "double_bang";
        kIconMs = t - apex;
        pushCue(out, "t5_bottle_drop", "bottle_drop");
        pushCue(out, "t5_panic_slide", "panic_slide");
      } else if (t < tumbleStart) {
        const u = (t - sprintStart) / Math.max(1, tumbleStart - sprintStart);
        const steps = 6;
        const su = Math.floor(u * steps) / steps;
        kx = 0.6 - 0.15 * su;
        kz = 4.5 - 3.9 * su;
        kPose = Math.floor(t / 83) % 2 === 0 ? "sprint_back_0" : "sprint_back_1";
        if (t < apex + 500) {
          kIcon = "double_bang";
          kIconMs = t - apex;
        }
      } else if (wallMs < landMs) {
        const u = Math.min(1, (wallMs - tumbleStart) / Math.max(1, landMs - tumbleStart));
        kx = 0.45 - 0.05 * u;
        kz = 0.6 - 1.8 * u;
        ky = 0.5 * 4 * u * (1 - u);
        kPose = "tumble_net";
      } else {
        kx = 0.4;
        kz = -1.2;
        ky = 0;
        kPose = Math.floor((wallMs - landMs) / 250) % 2 === 0 ? "tangled_net_0" : "tangled_net_1";
      }

      out.keeperOverride.pose = kPose;
      out.keeperOverride.position = { xM: kx, yM: ky, zM: kz };
      out.keeperOverride.inNet = kz < -0.15;
      out.keeperOverride.icon = kIcon;
      out.keeperOverride.iconElapsedMs = kIconMs;

      // Dropped water bottle / cocoa mug prop
      if (t >= apex) {
        const dropSec = Math.min(1.0, (t - apex) / 1000);
        let by = Math.max(0, 0.9 - 4.9 * dropSec * dropSec);
        if (!reducedMotion && dropSec > 0.43 && dropSec < 0.72) {
          const bu = (dropSec - 0.43) / 0.29;
          by = 0.15 * 4 * bu * (1 - bu);
        }
        const bx = 0.75 + Math.min(0.3, dropSec * 0.4);
        pushProp(out, "bottle", bx, by, 4.5, by > 0.05 ? 0 : 1);
      }

      // KEEPER CAM cut-in (150ms -> 1450ms, closed >= 600ms before impact)
      const camClose = Math.min(1450, plan.impactAtMs - 600);
      if (wallMs >= 150 && wallMs <= camClose) {
        out.keeperCam.active = true;
        out.keeperCam.keeperPose = kPose;
        out.keeperCam.showPanicIcon = t >= apex;
        if (reducedMotion) {
          out.keeperCam.wipeStep = 3;
        } else if (wallMs < 184) {
          out.keeperCam.wipeStep = 1;
        } else if (wallMs < 217) {
          out.keeperCam.wipeStep = 2;
        } else if (wallMs > camClose - 34) {
          out.keeperCam.wipeStep = 1;
        } else if (wallMs > camClose - 67) {
          out.keeperCam.wipeStep = 2;
        } else {
          out.keeperCam.wipeStep = 3;
        }
      }
      break;
    }

    case "t5_wind_blast": {
      const isMeteor = plan.animationId === "half_field_halfway_meteor_strike";
      const refX = isMeteor ? 1.1 : -0.2;
      const refZ = 30.0;
      const refDepth = camZ - refZ;
      const inReaction = wallMs >= plan.reactionCutAtMs;

      out.fireworksEnabled = true;
      out.confettiActive = wallMs >= plan.impactAtMs + 300;

      if (t >= tPass - 50) {
        pushCue(out, "t5_wind_whoosh", "wind_whoosh");
      }

      // Keep the referee through the fly-past, including the overscan pitch.
      if (refDepth >= NEAR_PLANE_M) {
        let refPose: NpcPoseId =
          Math.floor(t / 500) % 2 === 0 ? "ref_watch_0" : "ref_watch_1";
        let refIcon: ShockIconId | null = null;
        let refIconMs = 0;

        if (inReaction && isMeteor) {
          refPose =
            Math.floor(wallMs / 250) % 2 === 0
              ? "ref_card_lost_0"
              : "ref_card_lost_1";
          refIcon = "question";
          refIconMs = wallMs - plan.reactionCutAtMs;
        } else if (t >= tPass - 33 && t < tPass + 400) {
          if (!isMeteor && t < tPass + 120) {
            refPose = "ref_duck";
          } else {
            refPose =
              reducedMotion || Math.floor(t / 83) % 2 === 0
                ? "ref_blast_0"
                : "ref_blast_1";
          }
        }

        pushActor(out, "referee", refPose, refX, 0, refZ, {
          skinToneIdx: 1,
          icon: refIcon,
          iconElapsedMs: refIconMs,
        });

        // Flying yellow card on Meteor
        if (isMeteor && t >= tPass && t < tPass + 700 && !inReaction) {
          const sec = (t - tPass) / 1000;
          const cy = reducedMotion ? 0 : 1.1 + 2.0 * sec - 3.5 * sec * sec;
          const cz = reducedMotion ? refZ - 0.5 : refZ - 6.0 * sec;
          if (cy >= 0) {
            pushProp(
              out,
              "yellow_card",
              refX + 0.15,
              cy,
              cz,
              Math.floor(t / 50) % 2 === 0 ? 0 : 1
            );
          }
        }
      }

      // Meteor keeper override: blown back into the net
      if (isMeteor && t >= 1700) {
        out.keeperOverride.active = true;
        if (t < 1800) {
          out.keeperOverride.pose = "brace_wind";
          out.keeperOverride.position = { xM: 0.35, yM: 0, zM: 0.8 };
          out.keeperOverride.inNet = false;
        } else if (wallMs < impactPost + 83) {
          const u = Math.min(1, (wallMs - 1800) / Math.max(1, impactPost + 83 - 1800));
          const kx = 0.35 - 0.25 * u;
          const kz = reducedMotion ? -1.5 : 0.8 - 2.3 * u;
          const ky = reducedMotion ? 0 : 0.6 * 4 * u * (1 - u);
          out.keeperOverride.pose = reducedMotion ? "tangled_net_0" : "blown_back";
          out.keeperOverride.position = { xM: kx, yM: ky, zM: kz };
          out.keeperOverride.inNet = kz < -0.15;
        } else {
          out.keeperOverride.pose =
            Math.floor(wallMs / 250) % 2 === 0 ? "tangled_net_0" : "tangled_net_1";
          out.keeperOverride.position = { xM: 0.1, yM: 0, zM: -1.5 };
          out.keeperOverride.inNet = true;
        }
      }
      break;
    }
  }

  // Stadium Cat Easter egg overlay on any Half Field Shot (§B.3.3)
  const catRolled = rollStadiumCatCameo(
    plan.animationId,
    cosmeticSeed,
    forceCatCameo
  );
  if (catRolled && wallMs >= impactPost && wallMs < plan.reactionCutAtMs) {
    out.catActive = true;
    const catMs = wallMs - impactPost;
    const trotDur = 500;
    let catX = 2.6;
    let catPose: NpcPoseId = "cat_trot_0";
    if (catMs < trotDur) {
      const u = catMs / trotDur;
      catX = 2.6 - 0.8 * u;
      const stepMs = reducedMotion ? 166 : 83;
      catPose = Math.floor(catMs / stepMs) % 2 === 0 ? "cat_trot_0" : "cat_trot_1";
    } else {
      catX = 1.8;
      const sitMs = catMs - trotDur;
      if (sitMs < 80) {
        catPose = "cat_sit";
        pushCue(out, "t5_cat_chirp", "cat_chirp");
      } else if (sitMs >= 200 && sitMs < 260) {
        catPose = "cat_blink";
      } else {
        catPose = "cat_look";
      }
    }
    pushActor(out, "cat", catPose, catX, 0, 8.0, { mirror: false });
  }
}

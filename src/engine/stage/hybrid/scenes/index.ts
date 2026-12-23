import { computeAnimClockMs, type BackViewAnimationTimeline, type StrikerRigKind } from "../../backViewTimeline";
import type { GoalAnimationId } from "@/contracts/game";
import { scene13 } from "./scene13";
import { scene14 } from "./scene14";
import { scene15 } from "./scene15";
import type { HybridScene } from "./types";

export const HYBRID_SCENES: Partial<Record<GoalAnimationId, HybridScene>> = {};
for (const scene of [scene13, scene14, scene15]) {
  if (scene) HYBRID_SCENES[scene.clip] = scene;
}

export function sampleScene(
  scene: HybridScene,
  timeline: BackViewAnimationTimeline,
  elapsedMs: number,
  rig: StrikerRigKind,
  reducedMotion: boolean,
) {
  const wallMs = Math.min(timeline.durationMs, Math.max(0, elapsedMs));
  const clock = { wallMs, animMs: computeAnimClockMs(timeline, wallMs, reducedMotion), rig, reducedMotion };
  const frame = scene.sample(clock);
  if (!Number.isInteger(frame.ball.sizePx) || frame.ball.sizePx < 8 || frame.ball.sizePx > 34)
    throw new Error("Scene ball must be 8..34 px");
  return { ...clock, frame, impact: scene.impact };
}
export type SceneSample = ReturnType<typeof sampleScene>;

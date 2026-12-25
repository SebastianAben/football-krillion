/**
 * Who needs a shirt number in a clip (pure): the squad, the gimmick's defenders (free-kick wall,
 * closing pair) and the actors of the #13-#15 scenes. Referees, photographers and other gimmick
 * people wear none. The order is fixed, so the allocator's answer is too.
 */
import type { GoalAnimationId } from "@/contracts/game";
import { HYBRID_CLIP_SQUADS } from "./clips";
import { createHybridGimmickContext, sampleHybridGimmickHumans } from "./gimmickActors";
import { evaluateHybridClipCamera, getHybridBackViewTimeline, resolveHybridCameraPreset } from "./cameraPresets";
import { resolveHybridClipAnchors } from "./clipAnchors";
import { HYBRID_SCENES, sampleScene } from "./scenes";
import type { HybridSquadTeam } from "./types";

export interface ShirtNumberRoster {
  readonly mates: readonly string[];
  readonly rivals: readonly string[];
}

const cache = new Map<string, ShirtNumberRoster>();

/** `scene`: false when a #13-#15 clip falls back to its ordinary preset (its art did not load). */
export function shirtNumberRoster(clip: GoalAnimationId, scene = HYBRID_SCENES[clip] !== undefined): ShirtNumberRoster {
  const key = `${clip}|${scene}`;
  let roster = cache.get(key);
  if (!roster) {
    const actors = scene ? sceneActors(clip) : squadActors(clip);
    const ids = (team: HybridSquadTeam) => actors.filter((a) => a.team === team).map((a) => a.id);
    roster = { mates: ids("mate"), rivals: ids("rival") };
    cache.set(key, roster);
  }
  return roster;
}

interface Numbered {
  readonly id: string;
  readonly team: HybridSquadTeam;
}

function sceneActors(clip: GoalAnimationId): readonly Numbered[] {
  const timeline = getHybridBackViewTimeline(clip, "striker");
  return sampleScene(HYBRID_SCENES[clip]!, timeline, 0, "striker", false).frame.actors.filter((a) => !a.role);
}

function squadActors(clip: GoalAnimationId): readonly Numbered[] {
  const spec = HYBRID_CLIP_SQUADS[clip];
  if (!spec) return [];
  const squad = spec.actors.filter((a) => !a.offFrame);
  if (spec.gimmick?.mode !== "drawn") return squad;
  const timeline = getHybridBackViewTimeline(clip, "striker");
  const camera = evaluateHybridClipCamera(
    resolveHybridCameraPreset(timeline), timeline, resolveHybridClipAnchors(timeline, false), "striker", 0, "hold_wide",
  );
  const context = createHybridGimmickContext(timeline, spec.gimmick);
  const humans = sampleHybridGimmickHumans(context, 0, 0, camera.camZ, false, 0, camera);
  return [...squad, ...humans.filter((a) => a.role === "defender")];
}

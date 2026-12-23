import type { GoalAnimationId } from "@/contracts/game";
import { loadImageToPixelBufferRaw, type OptionAFrameMeta } from "../../optionAAtlas";
import type { PixelBuffer } from "../../pixelArtFactory";
import { HYBRID_SCENES } from "../../hybrid/scenes";
import type { Geometry, Cell } from "../../hybrid/scenes/geometry";
import type { SceneFxFactory } from "./types";
import { createScene13Fx } from "./scene13";
import { createScene14Fx } from "./scene14";
import { createScene15Fx } from "./scene15";

export const sceneEffects: Record<string, SceneFxFactory | null> = {
  scene13: createScene13Fx,
  scene14: createScene14Fx,
  scene15: createScene15Fx,
};
type StrikerCell = Cell &
  Pick<OptionAFrameMeta, "stripeX" | "showNumber" | "numberShear" | "numberNarrow" | "nx" | "ny" | "numberMask"> & {
    front: boolean;
  };
export interface SceneSheets extends Geometry {
  striker: Record<string, StrikerCell>;
  keeperSheet: PixelBuffer;
  strikerSheet: PixelBuffer;
}
export type SceneLibrary = Partial<Record<GoalAnimationId, SceneSheets>>;

export const isSceneClip = (clip: GoalAnimationId): boolean => HYBRID_SCENES[clip] !== undefined;

/** Load only for enabled directors. A missing pair leaves the entire clip on its ordinary preset. */
export async function loadSceneLibrary(enabled: (clip: GoalAnimationId) => boolean): Promise<SceneLibrary> {
  const library: SceneLibrary = {};
  await Promise.all(
    Object.values(HYBRID_SCENES).map(async ({ clip, sheet }) => {
      if (!enabled(clip)) return;
      const url = "/art/sprites/option-a/" + sheet + "-";
      try {
        const [keeperSheet, strikerSheet, keeper, striker] = await Promise.all([
          loadImageToPixelBufferRaw(url + "keeper.png"),
          loadImageToPixelBufferRaw(url + "striker.png"),
          fetch(url + "keeper.json").then((r) => r.json()),
          fetch(url + "striker.json").then((r) => r.json()),
        ]);
        if (!keeperSheet || !strikerSheet || !keeper?.frames || !keeper.cell || !striker) return;
        const heights = [...new Set(Object.keys(striker).map((k) => Number(k.split(":")[1])))];
        if (heights.length && heights.every(Number.isFinite))
          library[clip] = { keeperSheet, strikerSheet, keeper, striker, heights };
      } catch {
        /* Optional art. Never fail the base atlas. */
      }
    }),
  );
  return library;
}

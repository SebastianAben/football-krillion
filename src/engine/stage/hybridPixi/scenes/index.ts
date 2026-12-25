import type { GoalAnimationId } from "@/contracts/game";
import { loadImageToPixelBufferRaw } from "../../optionAAtlas";
import type { PixelBuffer } from "../../pixelArtFactory";
import { HYBRID_SCENES } from "../../hybrid/scenes";
import type { Geometry } from "../../hybrid/scenes/geometry";
import type { SignatureCell, SignatureSheet } from "../../signatureSheet";
import type { SceneFxFactory } from "./types";
import { createScene13Fx } from "./scene13";
import { createScene14Fx } from "./scene14";
import { createScene15Fx } from "./scene15";

export const sceneEffects: Record<string, SceneFxFactory | null> = {
  scene13: createScene13Fx,
  scene14: createScene14Fx,
  scene15: createScene15Fx,
};
/** `sheet` is set for a pose from the skin's own signature sheet. */
export type StrikerCell = Omit<SignatureCell, "sheet"> & { readonly sheet?: PixelBuffer };
export interface SceneSheets extends Geometry {
  /** Sheet name, e.g. "scene13". */
  id: string;
  striker: Record<string, StrikerCell>;
  keeperSheet: PixelBuffer;
  strikerSheet: PixelBuffer;
}
export type SceneLibrary = Partial<Record<GoalAnimationId, SceneSheets>>;

export const isSceneClip = (clip: GoalAnimationId): boolean => HYBRID_SCENES[clip] !== undefined;

/** The scenes with other striker pictures, by sheet name (a mascot head), and the skin's signature poses. */
export function dressScenes(
  base: SceneLibrary,
  sheets: Readonly<Record<string, PixelBuffer>> | undefined,
  signature?: SignatureSheet | null,
): SceneLibrary {
  if (!sheets && !signature) return base;
  return Object.fromEntries(
    Object.entries(base).map(([clip, scene]) => [clip, {
      ...scene,
      strikerSheet: sheets?.[scene.id] ?? scene.strikerSheet,
      striker: signature ? { ...scene.striker, ...signature.cells } : scene.striker,
    }]),
  );
}

/** Load only for enabled directors. A missing pair leaves the entire clip on its ordinary preset. */
export async function loadSceneLibrary(): Promise<SceneLibrary> {
  const library: SceneLibrary = {};
  await Promise.all(
    Object.values(HYBRID_SCENES).map(async ({ clip, sheet }) => {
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
          library[clip] = { id: sheet, keeperSheet, strikerSheet, keeper, striker, heights };
      } catch {
        /* Optional art. Never fail the base atlas. */
      }
    }),
  );
  return library;
}

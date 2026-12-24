import type { Container, Sprite, Texture } from "pixi.js";
import type { ThemeId } from "@/contracts/game";
import type { ModularSpriteRigSpec } from "@/contracts/skins";
import type { HybridRendererHost } from "../hybridRenderer";
import type { KeeperKit } from "../../keeperKit";
import type { SceneClock, SceneFrame } from "../../hybrid/scenes/types";
import type { placeBody } from "../../hybrid/scenes/geometry";
import type { PixelBuffer } from "../../pixelArtFactory";

export interface SceneDraw extends SceneClock {
  frame: SceneFrame;
  rigSpec: ModularSpriteRigSpec | null;
  keeperKit?: KeeperKit;
  theme: ThemeId;
  /** Clip clock that keeps running after `wallMs` stops on the last frame. */
  fxMs?: number;
}
export interface SceneFxContext extends SceneDraw {
  keeper: ReturnType<typeof placeBody>;
  striker: ReturnType<typeof placeBody>;
  ballSprite: Sprite | null;
  keeperSprite: Sprite | null;
  strikerSprite: Sprite | null;
}
export interface SceneTools {
  host: HybridRendererHost;
  texture(key: string, build: () => PixelBuffer): Texture;
  sprite(layer: Container, texture: Texture, x: number, y: number, z: number, scale?: number): Sprite;
  shadow(x: number, z: number, y: number, widthM: number, cam: SceneFrame["camera"]): void;
}
export type SceneFxFactory = (tools: SceneTools) => {
  apply(context: SceneFxContext): void;
  /** Called once per clip with the world drawn at `HybridScene.still.atMs`. */
  still?(context: SceneFxContext): void;
  destroy(): void;
};

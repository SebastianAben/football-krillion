import type { ThemeId } from "@/contracts/game";
import { HORIZON_Y, VIEWPORT_HEIGHT, VIEWPORT_WIDTH } from "./pitchProjection";

export type ArtAssetPath = `/art/${string}.png`;

interface StadiumAsset {
  readonly path: ArtAssetPath;
  readonly width: number;
  readonly height: number;
  readonly optional: true;
  readonly fallback: "procedural";
}

interface ActorFrame {
  readonly frameWidth: number;
  readonly frameHeight: number;
  readonly anchor: { readonly x: number; readonly y: number };
}

interface StageActorAssets extends ActorFrame {
  readonly path: ArtAssetPath;
  readonly optional: true;
  readonly fallback: "PLACEHOLDER_ART";
  readonly atlas: { readonly path: ArtAssetPath; readonly dataPath: `/art/${string}.json` };
  readonly acrobaticFrame?: ActorFrame;
  readonly layers: {
    readonly body: "atlas";
    readonly head_mascot: "neck";
    readonly jersey_number: readonly ["numberBack", "numberFront"];
  };
}

export interface StageThemeAssets {
  readonly background: StadiumAsset;
  readonly planes: Readonly<Record<"p0" | "p1" | "p2" | "p3" | "p4" | "p6", StadiumAsset>>;
  readonly aurora?: StadiumAsset;
  readonly striker: StageActorAssets;
  readonly goalkeeper: StageActorAssets;
}

function stadiumAsset(path: ArtAssetPath, width: number, height: number): StadiumAsset {
  return { path, width, height, optional: true, fallback: "procedural" };
}

const layers = {
  body: "atlas",
  head_mascot: "neck",
  jersey_number: ["numberBack", "numberFront"],
} as const;

const striker: StageActorAssets = {
  path: "/art/sprites/striker-default.png",
  optional: true,
  fallback: "PLACEHOLDER_ART",
  frameWidth: 96,
  frameHeight: 112,
  anchor: { x: 48, y: 108 },
  atlas: { path: "/art/sprites/striker.png", dataPath: "/art/sprites/striker.json" },
  acrobaticFrame: { frameWidth: 128, frameHeight: 128, anchor: { x: 64, y: 124 } },
  layers,
};

const goalkeeper: StageActorAssets = {
  path: "/art/sprites/goalkeeper-default.png",
  optional: true,
  fallback: "PLACEHOLDER_ART",
  frameWidth: 128,
  frameHeight: 112,
  anchor: { x: 64, y: 108 },
  atlas: { path: "/art/sprites/keeper.png", dataPath: "/art/sprites/keeper.json" },
  layers,
};

function stadiumTheme(theme: ThemeId): StageThemeAssets {
  const root = `/art/stadiums/${theme}` as const;
  return {
    background: stadiumAsset(`${root}-bg.png`, VIEWPORT_WIDTH, VIEWPORT_HEIGHT),
    planes: {
      p0: stadiumAsset(`${root}/p0-sky.png`, 640, 88),
      p1: stadiumAsset(`${root}/p1-towers.png`, 960, 119),
      p2: stadiumAsset(`${root}/p2-stands.png`, 1280, 156),
      p3: stadiumAsset(`${root}/p3-boards.png`, 1728, 22),
      p4: stadiumAsset(`${root}/p4-pitch.png`, 1920, 172),
      p6: stadiumAsset(`${root}/p6-beams.png`, VIEWPORT_WIDTH, VIEWPORT_HEIGHT),
    },
    ...(theme === "christmas" ? { aurora: stadiumAsset(`${root}/p0-aurora.png`, 640, 96) } : {}),
    striker,
    goalkeeper,
  };
}

// The composite is the loading poster. The scene uses the individual planes.
export const STAGE_ASSET_MANIFEST: Readonly<Record<ThemeId, StageThemeAssets>> = {
  matchday: stadiumTheme("matchday"),
  christmas: stadiumTheme("christmas"),
};

export function resolveStageAssetPaths(theme: ThemeId): StageThemeAssets {
  return STAGE_ASSET_MANIFEST[theme];
}

export function isValidArtAssetPath(path: string): path is ArtAssetPath {
  return /^\/art\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.png$/.test(path);
}

interface BackViewActorAsset extends ActorFrame {
  readonly path: ArtAssetPath;
  readonly optional: true;
  readonly fallback: "PLACEHOLDER_ART";
}

export const BACKVIEW_STAGE_ASSETS = {
  backdrops: {
    matchday: stadiumAsset("/art/stadiums/matchday-backview-backdrop.png", VIEWPORT_WIDTH, HORIZON_Y),
    christmas: stadiumAsset("/art/stadiums/christmas-backview-backdrop.png", VIEWPORT_WIDTH, HORIZON_Y),
  },
  striker: {
    path: "/art/sprites/striker-backview.png",
    frameWidth: 96,
    frameHeight: 128,
    anchor: { x: 48, y: 124 },
    optional: true,
    fallback: "PLACEHOLDER_ART",
  },
  bear: {
    path: "/art/sprites/bear-backview.png",
    frameWidth: 112,
    frameHeight: 128,
    anchor: { x: 56, y: 124 },
    optional: true,
    fallback: "PLACEHOLDER_ART",
  },
  keeper: {
    path: "/art/sprites/keeper-frontview.png",
    frameWidth: 96,
    frameHeight: 96,
    anchor: { x: 48, y: 92 },
    optional: true,
    fallback: "PLACEHOLDER_ART",
  },
} as const satisfies {
  readonly backdrops: Readonly<Record<ThemeId, StadiumAsset>>;
  readonly striker: BackViewActorAsset;
  readonly bear: BackViewActorAsset;
  readonly keeper: BackViewActorAsset;
};

export const OPTION_A_STAGE_ASSETS = {
  manifestPath: "/art/sprites/option-a/atlas-manifest.json",
  strikerSheetPath: "/art/sprites/option-a/striker-option-a-sheet.png",
  bearSheetPath: "/art/sprites/option-a/bear-option-a-sheet.png",
  keeperSheetPath: "/art/sprites/option-a/keeper-option-a-sheet.png",
} as const;

/**
 * PB06 skin layers (pure): the one place that reads the layer ids of a skin's rig. Everything that
 * draws a skin asks this file which body, head, pattern and effect it wears, so a new skin only has
 * to name its layers.
 */
import type { ModularSpriteRigSpec } from "@/contracts/skins";

export type SkinBody = "human" | "stout";
/** Heads that go on the ordinary human figure. */
export type MascotHead = "imp" | "wildcat" | "sky_seven" | "penguin" | "samba_star" | "cool_blue" | "gorilla" | "dino_blast"
  | "blue_lion" | "royal_guard" | "boxer_imp" | "red_heron";
export type SkinHead = "human" | "bear" | MascotHead;
export type JerseyPattern = "plain" | "stripes";
export type SkinFx = "epic_spark" | "legendary_gold_trail" | "mythic_prism";

const BODIES: Readonly<Record<string, SkinBody>> = {
  body_human_striker: "human",
  body_mascot_agile: "human",
  body_animal_stout: "stout",
};
const HEADS: Readonly<Record<string, SkinHead>> = {
  head_human_playmaker: "human",
  bear_grizzly: "bear",
  head_red_imp: "imp",
  head_wildcat_crossover: "wildcat",
  head_human_sky_seven: "sky_seven",
  head_penguin: "penguin",
  head_human_samba_star: "samba_star",
  head_human_cool_blue: "cool_blue",
  head_gorilla: "gorilla",
  head_dino_blast: "dino_blast",
  head_blue_lion: "blue_lion",
  head_royal_guard: "royal_guard",
  head_boxer_imp: "boxer_imp",
  head_red_heron: "red_heron",
};
const PATTERNS: Readonly<Record<string, JerseyPattern>> = {
  jersey_classic_v1: "plain",
  jersey_crimson_home: "plain",
  jersey_stripes_sky_white: "stripes",
  jersey_blaugrana_stripes: "stripes",
};
const FX: Readonly<Record<string, SkinFx>> = {
  fx_epic_spark: "epic_spark",
  fx_legendary_gold_trail: "legendary_gold_trail",
  fx_mythic_prism: "mythic_prism",
};

export interface SkinAppearance {
  readonly body: SkinBody;
  readonly head: SkinHead;
  readonly pattern: JerseyPattern;
  readonly fx: SkinFx | null;
  /** Key into the signature registry; null = generic celebrations only. */
  readonly celebrationFamily: string | null;
}

/** An unknown id falls back to the plain human player; `unknownSkinLayers` finds it in tests. */
export function resolveSkinAppearance(rig: ModularSpriteRigSpec | null): SkinAppearance {
  return {
    body: BODIES[rig?.bodyLayer ?? ""] ?? "human",
    head: HEADS[rig?.headMascotLayer ?? ""] ?? "human",
    pattern: PATTERNS[rig?.jerseyLayer ?? ""] ?? "plain",
    fx: FX[rig?.fxLayer ?? ""] ?? null,
    celebrationFamily: rig?.celebrationFamily ?? null,
  };
}

/** Layer ids of a rig that no table knows. Every shipped skin must return an empty list. */
export function unknownSkinLayers(rig: ModularSpriteRigSpec): readonly string[] {
  return [
    ...(rig.bodyLayer in BODIES ? [] : [rig.bodyLayer]),
    ...(rig.headMascotLayer in HEADS ? [] : [rig.headMascotLayer]),
    ...(rig.jerseyLayer in PATTERNS ? [] : [rig.jerseyLayer]),
    ...(rig.fxLayer === null || rig.fxLayer in FX ? [] : [rig.fxLayer]),
  ];
}

/** A beak is the skin's mouth, so its faces are eyes only. */
export const isBeakHead = (head: SkinHead): boolean => head === "penguin" || head === "red_heron";
export const hasBeak = (rig: ModularSpriteRigSpec | null): boolean => isBeakHead(resolveSkinAppearance(rig).head);

/** The two body builds have their own baked sheets, shadows and rig measurements. */
export function isBearRig(rig: ModularSpriteRigSpec | null): boolean {
  return resolveSkinAppearance(rig).body === "stout";
}

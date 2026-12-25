import type { SignatureCelebrationId } from "@/contracts/celebrations";
import type { PityState, SkinCategory, SkinDefinition } from "@/contracts/skins";
import { GACHA_PITY_CONFIG } from "@/contracts/skins";
import { SIGNATURE_REGISTRY } from "@/engine/stage/signatureRegistry";

export const CATEGORY_LABELS: Readonly<Record<SkinCategory, string>> = {
  direct_player: "Player",
  animal_jersey: "Animal",
  team_entity: "Club",
  mascot_player_jersey: "Crossover",
};

const titled = (id: SignatureCelebrationId) =>
  id.split("_").map((word) => word[0]!.toUpperCase() + word.slice(1)).join(" ");

/** "Belly Slide", or null for a skin with the ordinary celebrations. */
export function celebrationName(skin: SkinDefinition): string | null {
  const hook = SIGNATURE_REGISTRY.get(skin.rig.celebrationFamily ?? "");
  return hook ? titled(hook.celebrationId) : null;
}

export const NO_PULLS: PityState = {
  pullsSinceLastEpicOrHigher: 0,
  pullsSinceLastLegendaryOrHigher: 0,
  totalPulls: 0,
};

/** Pulls until each promise is kept: 1 means the next pull. */
export function pullsLeft(pity: PityState): { readonly epic: number; readonly legendary: number } {
  const left = (threshold: number, since: number) => Math.max(1, threshold - since);
  return {
    epic: left(GACHA_PITY_CONFIG.epicGuaranteeThreshold, pity.pullsSinceLastEpicOrHigher),
    legendary: left(GACHA_PITY_CONFIG.legendaryHardPityThreshold, pity.pullsSinceLastLegendaryOrHigher),
  };
}

export const amount = (n: number) => n.toLocaleString("en-US");

export function createRequestId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  // Over plain HTTP on a local network only getRandomValues exists.
  const hex = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte, i) =>
    (i === 6 ? (byte & 0x0f) | 0x40 : i === 8 ? (byte & 0x3f) | 0x80 : byte).toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

/** PB07: the shipped roster is complete, and every skin owns one celebration with its own poses. */
import { describe, expect, it } from "vitest";
import { SIGNATURE_REGISTRY } from "@/engine/stage/signatureRegistry";
import { SHIPPED_SIGNATURES } from "@/engine/stage/signatureSheet";
import { resolveSkinAppearance, unknownSkinLayers } from "@/engine/stage/skinAppearance";
import { SKIN_ROSTER } from "@/repositories/local/skinRoster";

describe("PB07 roster", () => {
  it("has the 14 approved skins in the approved rarities", () => {
    expect(SKIN_ROSTER.map((s) => `${s.name} ${s.rarity}`).sort()).toEqual([
      "Bear #10 R", "Blue Lion #8 C", "Boxer Imp #10 SR", "Cool Blue #20 R", "Crimson Imp #7 SSR", "Dino Blast #12 C",
      "Gorilla #9 C", "Penguin #14 C", "Playmaker #10 SR", "Red Heron #11 SSR", "Royal Guard #5 R", "Samba Star #10 SR",
      "Sky Seven #7 SSR", "Wildcat #19 UR",
    ]);
    expect(new Set(SKIN_ROSTER.map((s) => s.id)).size).toBe(14);
  });

  it.each(SKIN_ROSTER.map((s) => [s.name, s] as const))("%s: known layers, own celebration, name fits the sign", (_, skin) => {
    expect(unknownSkinLayers(skin.rig)).toEqual([]);
    expect(SIGNATURE_REGISTRY.has(skin.rig.celebrationFamily!)).toBe(true);
    expect(SHIPPED_SIGNATURES).toContain(resolveSkinAppearance(skin.rig).head);
    expect(skin.name.replace(/[ #]/g, "").length).toBeLessThanOrEqual(12);
  });

  it("shares no celebration between two skins", () => {
    const ids = SKIN_ROSTER.map((s) => SIGNATURE_REGISTRY.get(s.rig.celebrationFamily!)!.celebrationId);
    expect(new Set(ids).size).toBe(SKIN_ROSTER.length);
  });
});

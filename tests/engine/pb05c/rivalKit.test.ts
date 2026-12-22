import { describe, expect, it } from "vitest";
import { kitColourDistance, kitNeedsDarkNumber, pickRivalKit, RIVAL_KIT_MIN_DISTANCE, RIVAL_KITS } from "@/engine/stage/hybrid/rivalKit";
import { SYNTHETIC_FIXTURE_SKINS } from "@/repositories/local/syntheticFixtures";

const gapTo = (team: readonly string[]) =>
  Math.min(...team.map((hex) => kitColourDistance(pickRivalKit(team).primaryHex, hex)));
const channel = (v: number) => v.toString(16).padStart(2, "0");

describe("rival kit clash guard", () => {
  it.each([
    [["#75AADB", "#FFFFFF"], "red"], // sky / white stripes
    [["#1E88E5"], "red"], // blue
    [["#FFFFFF"], "red"],
    [["#111111"], "red"],
    [["#DA291C"], "yellow"], // red
    [["#A50044", "#004D98"], "yellow"], // garnet / blue stripes
    [["#E84C3D"], "yellow"], // no skin equipped
    [["#DA291C", "#F2C21B"], "blue"], // red / yellow stripes
  ])("team %j meets rivals in %s", (team, id) => {
    expect(pickRivalKit(team).id).toBe(id);
  });

  it("keeps every shipped skin and every single-colour shirt clear of the rivals", () => {
    for (const { rig } of SYNTHETIC_FIXTURE_SKINS) {
      expect(gapTo([rig.jerseyPrimaryHex, rig.jerseySecondaryHex])).toBeGreaterThanOrEqual(RIVAL_KIT_MIN_DISTANCE);
    }
    for (let r = 0; r <= 255; r += 17) for (let g = 0; g <= 255; g += 17) for (let b = 0; b <= 255; b += 17) {
      const hex = `#${channel(r)}${channel(g)}${channel(b)}`;
      expect(gapTo([hex]), hex).toBeGreaterThanOrEqual(RIVAL_KIT_MIN_DISTANCE);
    }
  });

  it("keeps the rivals clear of the teal keeper and the turf", () => {
    for (const kit of RIVAL_KITS) for (const hex of ["#2FA18F", "#256F6F", "#206437", "#2A8331"]) {
      expect(kitColourDistance(kit.primaryHex, hex), `${kit.id} ${hex}`).toBeGreaterThanOrEqual(0.16);
    }
  });

  it("inks numbers dark only on light shirts", () => {
    expect(["#F2C21B", "#FFFFFF"].map(kitNeedsDarkNumber)).toEqual([true, true]);
    expect(["#D7263D", "#2456C8", "#75AADB", "#DA291C"].map(kitNeedsDarkNumber)).toEqual([false, false, false, false]);
  });
});

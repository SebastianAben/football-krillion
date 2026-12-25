/** PB06 / PRD §5.1a: every NPC shirt number, for every clip and every number a skin can wear. */
import { describe, expect, it } from "vitest";
import { GOAL_ANIMATION_LIST, type GoalAnimationId } from "@/contracts/game";
import { HYBRID_CLIP_SQUADS } from "@/engine/stage/hybrid/clips";
import {
  evaluateHybridClipCamera,
  getHybridBackViewTimeline,
  resolveHybridCameraPreset,
} from "@/engine/stage/hybrid/cameraPresets";
import { hybridClipTickTimesMs, resolveHybridClipAnchors } from "@/engine/stage/hybrid/clipAnchors";
import { createHybridGimmickContext, sampleHybridGimmickHumans } from "@/engine/stage/hybrid/gimmickActors";
import { HYBRID_SCENES, sampleScene } from "@/engine/stage/hybrid/scenes";
import { shirtNumberRoster } from "@/engine/stage/hybrid/shirtNumberRoster";
import { allocateShirtNumbers, KEEPER_SHIRT_NUMBER } from "@/engine/stage/hybrid/shirtNumbers";
import { createHybridSquadContext, sampleHybridSquadActors } from "@/engine/stage/hybrid/squadSampler";

const CLIPS = GOAL_ANIMATION_LIST.map((a) => a.id);
const EVERY_SKIN_NUMBER = [null, ...Array.from({ length: 99 }, (_, i) => i + 1)];

function allocate(clip: GoalAnimationId, strikerNumber: number | null, keeperNumber: number | null = KEEPER_SHIRT_NUMBER) {
  const { mates, rivals } = shirtNumberRoster(clip);
  const numbers = allocateShirtNumbers({ clip, strikerNumber, keeperNumber, mates, rivals });
  const of = (ids: readonly string[]) => ids.map((id) => numbers.get(id)!);
  return { mates: of(mates), rivals: of(rivals), numbers };
}

describe("PB06 shirt-number allocator", () => {
  it.each(CLIPS)("%s: no double number in a team, for any number the skin wears", (clip) => {
    for (const skin of EVERY_SKIN_NUMBER) {
      const { mates, rivals } = allocate(clip, skin);
      for (const n of [...mates, ...rivals]) {
        expect(Number.isInteger(n) && n >= 2 && n <= 99, `#${skin} ${n}`).toBe(true);
      }
      const strikersTeam = [skin, KEEPER_SHIRT_NUMBER === skin ? null : KEEPER_SHIRT_NUMBER, ...mates];
      expect(new Set(strikersTeam).size, `#${skin} mates ${mates}`).toBe(strikersTeam.length);
      expect(new Set([KEEPER_SHIRT_NUMBER, ...rivals]).size, `#${skin} rivals ${rivals}`).toBe(rivals.length + 1);
    }
  });

  it("keeps clear of a keeper with an unusual number", () => {
    for (const clip of CLIPS) {
      for (const keeper of [5, 8, 13, 25]) {
        const { mates, rivals } = allocate(clip, 10, keeper);
        expect([...mates, ...rivals]).not.toContain(keeper);
      }
    }
  });

  it("gives the same clip and skin the same numbers, and other clips or skins other ones", () => {
    const all = (skin: number) => CLIPS.map((clip) => [...allocate(clip, skin).numbers]);
    expect(all(10)).toEqual(all(10));
    expect(all(10)).not.toEqual(all(7));
    const mates = (clip: GoalAnimationId) => allocate(clip, 10).mates;
    expect(mates("inside_box_near_post_drive")).not.toEqual(mates("inside_box_penalty_finesse"));
  });

  it("does not renumber anybody when a player joins at the end of the list", () => {
    const input = { clip: "tap_in_back_post", strikerNumber: 10, keeperNumber: 1, rivals: [] } as const;
    const three = allocateShirtNumbers({ ...input, mates: ["a", "b", "c"] });
    const four = allocateShirtNumbers({ ...input, mates: ["a", "b", "c", "d"] });
    for (const id of ["a", "b", "c"]) expect(four.get(id)).toBe(three.get(id));
  });

  it("looks like football: mostly classic numbers for the position, nothing above 30", () => {
    let classic = 0;
    let total = 0;
    for (const clip of CLIPS) {
      for (const skin of EVERY_SKIN_NUMBER) {
        const { mates, rivals } = allocate(clip, skin);
        expect(Math.max(...mates, ...rivals)).toBeLessThanOrEqual(30);
        classic += mates.filter((n) => n >= 7 && n <= 11).length + rivals.filter((n) => n <= 8).length;
        total += mates.length + rivals.length;
      }
    }
    expect(classic / total).toBeGreaterThan(0.55);
    expect(classic / total).toBeLessThan(0.85);
  });

  it("fills a whole team and says so when the numbers run out", () => {
    const ids = Array.from({ length: 97 }, (_, i) => `m${i}`);
    const input = { clip: "tap_in_back_post", strikerNumber: 10, keeperNumber: 1, rivals: [] } as const;
    const numbers = allocateShirtNumbers({ ...input, mates: ids });
    expect(new Set(numbers.values()).size).toBe(97);
    expect(() => allocateShirtNumbers({ ...input, mates: [...ids, "one_too_many"] })).toThrow(/No shirt number left/);
    expect(() => allocateShirtNumbers({ ...input, mates: ["a", "a"] })).toThrow(/Duplicate actor id/);
  });
});

describe("PB06 shirt-number roster", () => {
  it.each(CLIPS)("%s: everybody ever seen from behind has a number", (clip) => {
    const roster = shirtNumberRoster(clip);
    for (const reducedMotion of [false, true]) {
      const timeline = getHybridBackViewTimeline(clip, "striker");
      const scene = HYBRID_SCENES[clip];
      const spec = HYBRID_CLIP_SQUADS[clip];
      const anchors = resolveHybridClipAnchors(timeline, reducedMotion);
      const preset = resolveHybridCameraPreset(timeline);
      const squad = spec ? createHybridSquadContext(spec, timeline, reducedMotion) : null;
      const gimmicks = createHybridGimmickContext(timeline, spec?.gimmick ?? null);
      let rear = 0;
      for (const t of [0, ...hybridClipTickTimesMs(timeline.durationMs)]) {
        const camera = evaluateHybridClipCamera(preset, timeline, anchors, "striker", t, "hold_wide");
        const actors = scene
          ? sampleScene(scene, timeline, t, "striker", reducedMotion).frame.actors
          : [
              ...(squad ? sampleHybridSquadActors(squad, t, camera) : []),
              ...sampleHybridGimmickHumans(gimmicks, t, t, camera.camZ, reducedMotion, 0, camera),
            ];
        for (const actor of actors) {
          if (!actor.rearView || ("role" in actor && actor.role && actor.role !== "defender")) continue;
          rear += 1;
          expect(actor.team === "mate" ? roster.mates : roster.rivals, `${actor.id}@${t}`).toContain(actor.id);
        }
      }
      // #14 never shows a back: everybody is knocked down facing us.
      if (clip !== "half_field_halfway_meteor_strike") expect(rear).toBeGreaterThan(0);
    }
  });
});

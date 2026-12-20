/**
 * PB05c S1 guard: the pure lab samplers `sampleHybrid` and `sampleHybridSquad` must produce
 * bit-identical output before and after the shared-module extraction into
 * `src/engine/stage/hybrid/`. The literals below were captured from the tree BEFORE the move
 * (main @ e2a826d, 18 Dec 2026) and must never be regenerated to make a refactor pass.
 */
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { AB_TICK_MS, getClipBeats } from "@/prototypes/animation-lab/arcadeAB/abClock";
import type { AbClipId, AbSkinId } from "@/prototypes/animation-lab/arcadeAB/abTypes";
import { sampleHybrid } from "@/prototypes/animation-lab/arcadeAB/hybridChoreography";
import { evaluateHybridCamera } from "@/prototypes/animation-lab/arcadeAB/hybridFraming";
import { sampleHybridSquad } from "@/prototypes/animation-lab/arcadeAB/hybridSquad";

const CLIPS: readonly AbClipId[] = ["ab_curler_wall", "ab_thunder_linked"];
const SKINS: readonly AbSkinId[] = ["human_10", "bear_10"];

/** 10 fixed integer ticks per clip: start, run-up, contact, flight, impact, post, last frame. */
function hashTicks(clip: AbClipId, reducedMotion: boolean): readonly number[] {
  const beats = getClipBeats(clip, reducedMotion);
  const contact = Math.round(beats.leadB / AB_TICK_MS);
  const impact = Math.round(beats.impactMs / AB_TICK_MS);
  const last = Math.floor(beats.durationMs / AB_TICK_MS);
  return [
    0,
    Math.floor(contact / 4),
    contact,
    contact + 3,
    Math.floor((contact + impact) / 2),
    impact,
    impact + 5,
    impact + 20,
    Math.floor((impact + last) / 2),
    last,
  ];
}

function sha256(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function hashCase(clip: AbClipId, skin: AbSkinId, reducedMotion: boolean) {
  const ticks = hashTicks(clip, reducedMotion);
  const hybrid = ticks.map((tick) => sampleHybrid(tick * AB_TICK_MS, clip, skin, reducedMotion));
  const squad = ticks.map((tick) =>
    sampleHybridSquad(tick * AB_TICK_MS, clip, reducedMotion, evaluateHybridCamera(clip, tick * AB_TICK_MS, reducedMotion)),
  );
  return { ticks, sampleHybrid: sha256(hybrid), sampleHybridSquad: sha256(squad) };
}

/** Captured before the S1 move. Key: `${clip}|${skin}|rm=${0|1}`. */
const EXPECTED: Readonly<Record<string, { readonly sampleHybrid: string; readonly sampleHybridSquad: string }>> = {
  "ab_curler_wall|human_10|rm=0": {
    sampleHybrid: "be86c7eddd36bfdace7cb4702c66c108140c041f6af62076a8b4b90f1354f58b",
    sampleHybridSquad: "e2a01318d9eb89af128835ab74d2983daa47ea51e83c8a0acd245b5dd21307a3",
  },
  "ab_curler_wall|human_10|rm=1": {
    sampleHybrid: "459db7e98b2a7c2bec890670b2297295668e80526ec99efc9e5d0cc9791cc2a6",
    sampleHybridSquad: "fd80098e24e0f302a4aa609eddb8ddbcd53e4c34b39f22cde0d5da06682b9c66",
  },
  "ab_curler_wall|bear_10|rm=0": {
    sampleHybrid: "b0af7ca3ffff44224949926ff698a6636ab7dd635276749fe6b2e9fee868b43a",
    sampleHybridSquad: "e2a01318d9eb89af128835ab74d2983daa47ea51e83c8a0acd245b5dd21307a3",
  },
  "ab_curler_wall|bear_10|rm=1": {
    sampleHybrid: "4024b357186658790747cc2eb549a12496bf582934aaf87056abef721c826677",
    sampleHybridSquad: "fd80098e24e0f302a4aa609eddb8ddbcd53e4c34b39f22cde0d5da06682b9c66",
  },
  "ab_thunder_linked|human_10|rm=0": {
    sampleHybrid: "3d0684ed5dc6e995c0135f5fb43a131efc298c66e97fa0386e676e18775acc28",
    sampleHybridSquad: "91c69703601955f09f842ee83d8deb8da6e017ffd3f68339cc6c201701308484",
  },
  "ab_thunder_linked|human_10|rm=1": {
    sampleHybrid: "2a7c43ebf81191d3df800cfa5be8992cc55caeb6296b1da81925e44f20ce5a1d",
    sampleHybridSquad: "7d766e2da5e80e85d199064f55b2205b42e11194fbb0f82cbb4c2090684d5135",
  },
  "ab_thunder_linked|bear_10|rm=0": {
    sampleHybrid: "3d0684ed5dc6e995c0135f5fb43a131efc298c66e97fa0386e676e18775acc28",
    sampleHybridSquad: "91c69703601955f09f842ee83d8deb8da6e017ffd3f68339cc6c201701308484",
  },
  "ab_thunder_linked|bear_10|rm=1": {
    sampleHybrid: "2a7c43ebf81191d3df800cfa5be8992cc55caeb6296b1da81925e44f20ce5a1d",
    sampleHybridSquad: "7d766e2da5e80e85d199064f55b2205b42e11194fbb0f82cbb4c2090684d5135",
  },
};

describe("PB05c S1: pure hybrid sampler hashes are unchanged by the module extraction", () => {
  for (const clip of CLIPS) {
    for (const skin of SKINS) {
      for (const reducedMotion of [false, true]) {
        const key = `${clip}|${skin}|rm=${reducedMotion ? 1 : 0}`;
        it(`${key}: 10 ticks hash identically`, () => {
          const actual = hashCase(clip, skin, reducedMotion);
          expect(actual.ticks).toHaveLength(10);
          expect(new Set(actual.ticks).size).toBe(10);
          expect({ sampleHybrid: actual.sampleHybrid, sampleHybridSquad: actual.sampleHybridSquad }).toEqual(EXPECTED[key]);
        });
      }
    }
  }
});

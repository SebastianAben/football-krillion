# PB06 Spec: Modular Skin Rig, Shirt Numbers and Signature Hook

> **Status:** the owner approved all five decisions (§9) on 25 Dec 2026. S1–S8 are built; the mascot heads are on since the owner approved the images. §10 records where the build differs from this plan.
> **Sources:** PRD §5, §5.1a, F04, §10; `.agent/implementationPhases.md` PB06/PB07; `docs/pb05c-hybrid-production-migration-spec.md`.
> **Not here:** the skin roster and the content of each celebration (PB07).

## 1. What exists today

| Part | State | Gap |
| --- | --- | --- |
| Body animation | Baked Option A sheets for two bodies, human and bear, for every clip | None for these bodies |
| Head / mascot | Baked into the body | Crimson Imp and Wildcat are drawn as an ordinary human in all production clips (`pb06-proof/heads-today.png`). The Locker Room code has the same two-body limit |
| Jersey | Colours recoloured at runtime, number from the skin | Stripes and bear body are found by searching for words in free strings |
| NPC numbers | Hardcoded per clip, wall and scene; drawn only at `b96` | No allocator, no numbers at `b44`/`b68` |
| Effects layer | `fxLayer` exists in the skin data | Read only by the old fallback path |
| Signature | Types, `resolveCelebration` and the registry check exist | The stage controller passes no skin family or registry, and nothing draws a `signature` plan |

## 2. Layers

Bottom to top. All layers share one frame id, one anchor and one integer position, so a new skin needs no per-clip work.

1. **Body**: `human` or `stout`, animated, without a head.
2. **Head**: one patch per head and frame, baked from the same 3D pose as the body.
3. **Jersey**: runtime recolour by material (shirt, pattern, shorts, socks).
4. **Number**: native pixels, never scaled, never mirrored.
5. **Face**: existing expression overlay, chosen by head style instead of `isBear`.
6. **Effects**: optional hook, drawn by the stage FX layer.

**Head bake.** The baker renders each frame twice: full figure, and body without head. The head patch is the difference, occlusion by arms and shoulders included. Body + patch must give back today's human and bear sheets byte for byte; that is the gate for this slice. Scale is locked to the body so ears or horns cannot shrink a player. Coverage: main sheet, knee slide, backflip, the small #3 sheet, the #13–#15 scene sheets and the Locker Room.

Teammates stay human and wear the striker's kit. Rival kits keep today's rule.

## 3. Skin data contract

`ModularSpriteRigSpec` stays valid. One resolver turns it into typed data, and all other code reads only the result:

```ts
interface SkinAppearance {
  body: "human" | "stout";
  head: HeadId;                 // "playmaker" | "bear" | "imp" | "wildcat" | PB07 additions
  kit: { primary: Hex; secondary: Hex; pattern: "plain" | "stripes"; shorts: Hex; socks: Hex };
  skinTone: Ramp; hair: Ramp;   // defaults are today's colours
  number: number | null;        // 1-99
  fx: FxId | null;
  celebrationFamily: string | null;
}
```

- An unknown layer id fails a test for bundled skins. At runtime it falls back to the human head and logs once in development.
- `celebrationFamily` is a new optional field on `SkinDefinition`. `SET_SKIN` carries it.

## 4. Shirt numbers

**Allocator (written: `hybrid/shirtNumbers.ts`, `shirtNumberRoster.ts`).**
- Mates get 2–99 without the striker's number and the keeper's (1). Rivals are unique in their own team and may share numbers with mates.
- The seed is clip + striker number only, so a replay always shows the same numbers.
- About 70 % classic numbers (mates 7–11, rivals 2–6 and 8), about 30 % squad numbers 12–30. Higher numbers appear only when these run out.
- The roster covers the squad, the #7 wall, the #9 closing pair and the #13–#15 scene actors.

**Digits (mini font written: `hybrid/shirtDigits.ts`).**

| Bucket | Digits |
| --- | --- |
| `b14`–`b30` | none |
| `b44` | 3×5 |
| `b68` | 4×7 (decision 1) |
| `b96` | full digits, unchanged |

The existing ink rule stays: white, dark on light shirts. No outline, because it fills the whole back at `b44`.
The striker's number already comes from the skin and keeps its own fonts.

**Replaces:** `placeholderShirtNumbers`, `gimmick.shirtNumbers`, the scene actors' `n` and `SCENE_SPARE_NUMBER`.

## 5. Signature Celebration hook

`SET_SKIN` → `celebrationFamily` → `resolveCelebration({ skinFamily, registry })` → `sampleSignature(plan, elapsedMs)` → striker pose, position offset and FX events, through the same path as the generic celebrations.

- An empty registry must give exactly today's picture. PB07 fills the registry.
- Every frame id is checked against every body sheet when the registry loads, so a signature cannot point at a missing pose.
- *Air Spin Leap* stays exclusive to `homage_ronaldo` (existing check).
- Reduced motion and skip follow the generic rules.
- **Duration conflict to settle in S5:** the hook type allows 800–1500 ms, the generic epilogue is capped at 1000 ms (`CELEBRATION_EPILOGUE_MAX_MS`). S5 measures each clip before it picks a limit.
- **Screamer (#10–#12):** the signature replaces the backflip or power roar.
- **Half Field (#13–#15):** the celebration is part of the authored scene; decision 4 sets where a signature may enter.

## 6. Clips that change

Measured on the prototype in Chrome at 1280×800 and 390×844: Playmaker #10, one seed, 75 samples per clip (every 4th frame). A repeat run without the change differed by 0 pixels, except #15, which already varies slightly between runs (at most 2 pixels on desktop, 504 on phone).

| Change | Clips |
| --- | --- |
| NPC numbers | 17 of 18. Only #14 showed no difference |
| 4×7 instead of 3×5 at `b68` | desktop: all except #3 and #14; phone: #4–#13 and #15–#18 |
| Imp and Wildcat heads | all 18, only for those two skins |
| Signature | none in PB06 (empty registry) |

Player positions, cameras, kits and timing do not change. Images: `pb06-proof/numbers-before-after-desktop.png`, `numbers-before-after-phone.png`, `digits-b68-3x5-vs-4x7.png`.

## 7. Tests

- **Allocator (passing):** 18 clips × no number and 1–99: no duplicates per team, never the striker's or keeper's number on a mate, same input same output.
- **Digits (passing for 3×5):** every pair differs by at least two pixels, except 0/8 (one pixel, the middle bar); 0–99 give 100 different pictures. The same for 4×7 if chosen.
- **S3:** glyph at every bucket, whole number inside the back panel at scales 0.80–1.25, never mirrored; drawn numbers equal allocated numbers in every clip.
- **S4–S5:** pixel-identical output for the four current skins with an empty registry; a test-only signature plays in #10–#12.
- **S6:** human and bear compose back byte for byte; every head has every frame; C1–C12 rerun for the new heads.
- Golden and hash literals are not edited. If one would have to change, stop and report.

Tests to update in S3 because they describe the placeholder rule (no golden or hash): `hybridRenderer`, `hybridSkinLifecycle`, `npcSquadArt`, `hybridClipModel`, `hybridConstraintHarness`, `npcShootPoses`.

## 8. Order of work

| Slice | Content | Visible change |
| --- | --- | --- |
| S1 | Allocator, roster, tests | none, **done** |
| S2 | 3×5 digits, tests | none, **done** |
| S3 | Wire numbers into all clips, remove placeholders | yes, **done** |
| S4 | Typed skin appearance | none, **done** |
| S5 | Signature hook, empty registry | none, **done** |
| S6 | Head layer in the baker, stage and Locker Room | yes, **done** |
| S7 | Effects hook | none, **done** |
| S8 | Lab preview and full visual check on phone and desktop sizes | none, **done** |

## 9. Decisions for the owner

All recommended options approved on 25 Dec 2026.

1. **Digits at `b68`:** 3×5 as in the PRD, or **4×7 (recommended)**. 3×5 looks small there and doubles in height when the player reaches `b96`. 4×7 needs a one-line PRD §5.1a change.
2. **Number style and look:** **football-like (recommended)** or any number 2–99; and approval of the before/after images.
3. **Heads:** make Imp and Wildcat show their own heads in the clips (**recommended**: PB07 needs it for every mascot), images first.
4. **Signature in Half Field:** **replace only the closing arms-wide pose in #13 and #14, keep the #15 selfie (recommended)**, or keep all three scenes as they are.
5. **Effects:** **hook only, nothing visible (recommended)**, or design effects now.

## 10. As built

- **Heads are full sheets, not patches.** A mascot is the ordinary human figure with another head and its own skin colours, baked into sheets with the human layout (`scripts/bake-option-a.mjs --head imp|wildcat`, `scripts/locker/bake.mjs imp|wildcat`). Runtime only swaps the pictures (`mascotHeads.ts`), so frame boxes and number spots are shared and the human and bear sheets are not touched. If any sheet of a head is missing, the skin stays human.
- **Switch:** `SHIPPED_MASCOT_HEADS` in `src/engine/stage/mascotHeads.ts` lists the heads whose sheets ship: `imp` and `wildcat`.
- **Number spots:** a wide head could cover the edge of a back number, so digits landed on fur (1–20 px in a few poses). `scripts/option-a-baker/keepNumbersClear.mjs` puts the shirt pixels back; it is the last step of a `--head` bake.
- **C1–C12 with the taller figure (horns +8 px, ears +6 px at most):** all green for both heads, except the Imp in #9: wall and striker cover 25.1 % of the goal at the first tick, limit 25.0 % (`pb06-proof/imp-clip9-exception.png`). `mascotSheets.test.ts` pins it.
- **Skin data:** `celebrationFamily` sits on the rig. `resolveSkinAppearance` is the one reader of layer ids; unknown ids fail a test through `unknownSkinLayers`.
- **Effects:** `src/engine/stage/skinFx.ts`, an empty table. #13–#15 draw the striker inside their scene and do not call it.
- **Face on the arm-up pose (owner approved, applied):** `celebrate_point` had no eyes or mouth since PB05c, because the raised fist was taken for the top of the head. All skins, #1, #4–#6 and #10–#12. The director now knows which celebration pose the host drew, which also removes face fragments that hung in the air for a few frames as a celebration began (#4, #7, #10, #11).
- **Cheek reveal removed (owner approved):** during the run-up and shot in #1, #2, #4–#12 and #16–#18 it drew an eye beside the head, on a boot or on a hand, because `detectFaceAnchor` takes the widest part of the upper body for the head (`pb06-proof/floating-eye-before-after.png`). Rear poses now show the back of the head only. This replaces the cheek reveal of the PB05c spec.

# PB05c Spec: Hybrid Back-View Production Migration (18 clips)

> **Purpose:** move the Hybrid Back-View look the owner approved in `/animation-lab` into the real game, for all 18 production clips (5 goal tiers × 3 variants + 3 miss/save). The look covers perspective cameras per distance, near-plane-clipped pitch markings, open-play squads with teammates in the striker's kit, rear-view NPC art, phone-safe framing inside `STAGE_PROTECTED_RECT`, and near-miss reactions.
> **Scope:** design and spec only. No production code changes in this document. It builds on `docs/pb05b-hybrid-backview-poc-spec.md` (the "PoC spec"), `docs/pb05a-fullscreen-stage-ui-spec.md` and `docs/pb05b-arcade-motion-gimmicks-celebrations-spec.md`, and refers to them by section instead of restating them.
> **Executor:** an implementation agent working slice by slice (§7). Every slice ends green on `pnpm typecheck && pnpm lint && pnpm test`. Visual slices also need the browser checklist (§7.3).

### Value labels used in this document

| Label | Meaning |
| --- | --- |
| **MEASURED** | Computed from the current code on 18 Dec 2026, using real `getBackViewTimeline`, `projectPitch`, the atlas manifest and the lab samplers (method in Appendix B). |
| **LAB-TUNED** | A value the owner saw and approved in `/animation-lab`. It is carried over and translated, not re-invented. |
| **SEED** | A starting value derived by the formulas in §2. The slice's constraint tests and a lab review must confirm it before it ships. |
| **TBD** | Unknown or needs an owner decision. Never ship a TBD value as if it were final. |

### Baseline (MEASURED, 18 Dec 2026, `main` @ `e2a826d` + uncommitted trivia changes from another agent)

`pnpm test`: **43 files, 940/940 tests passed** (13.4 s). The handoff mentions both 933 and 935. 940 is the number to diff against. The working tree also holds unrelated uncommitted changes (`.agent/*`, `tests/server/*`, `docs/pb03a-batch-plan.md`, `docs/trivia-curation-guide.md`) owned by another agent. PB05c slices must not touch them.

---

## 0. Decisions the owner must make first

The lab drifted from the production contract in several places. The default below is the one this spec is written against. Each item is repeated as an open question in §9.

| ID | Topic | Lab (approved look) | Production / PRD today | **Default in this spec** |
| --- | --- | --- | --- | --- |
| **D1** | Shot distances | T3 ball z 27.65 m, T4 ball z 35.4 m ("35-yard") | T3 contact z 21 (PRD "±22 m"), T4 z 29.5 (PRD "30-Yard") | **Production/PRD distances.** Keep the lab's *screen composition* (goal-mouth size, horizon, camera height, striker size) by re-solving the lens (§2.1). |
| **D2** | Clip timing and ball paths | T3 impact 990 ms, duration 2400 ms. T4 impact 827 ms, ball into the top-right corner | T3 impact 1150 ms, duration 2300 ms. T4 impact 1000 ms, bar-down with a rebound (PRD §4.2 "kena mistar bawah") | **Production timeline stays the source of truth** for beats, ball paths, keeper plans and `GOAL_ANIMATIONS`. `useMatchFlow.ts:926-955` fallback timers, the `STAGE_IMPACT` HUD release and audio cues all read it. |
| **D3** | T4 Thunderbastard gimmick | Open play, 7 rivals + 5 teammates, no wall, manager hidden (`manager.visible: false`) | `t4_linked_wall`: 6-man linked wall + manager (PRD §4.3 locks this) | **Open play** (owner decision recorded in handoff §0j). Needs a PRD §4.3 text update. Manager cameo is TBD (Q2). |
| **D4** | Celebrations | T3 front-facing airplane composite. T4 strut + fist pump | PRD §4.4 / `celebrationPlan.ts`: T3 `knee_slide`, T4 `acrobatic_backflip` / `power_roar` + Tier 4 smash zoom | **Production tier mapping.** Port only the lab's face overlay and squad celebrations onto it. |
| **D5** | NPC resampling | Perspective-true nearest-neighbour draw at 0.80–1.25× of the bucket art | PRD §3.1 / F02: "no blur/mixels". PRD §5.1a: native 3×5 digits at b44–b68 | **Allow resampling as a declared exception** for NPC bodies only. Shirt numbers and faces are drawn at native scale on top (§4.6). |
| **D6** | Reduced motion | Holds the wide shot | PB05b §A.4.1 uses a safe-gap cut on goals. Misses stay locked. | **Owner Q5** selected `hold_wide`. The lab and tests also exercise `cut`. |

---

## 0a. Owner decisions (2026-12-18 through 2026-12-23)

| ID / Q | Decision |
| --- | --- |
| D1 | **Production/PRD distances** for now (T3 21 m, T4 29.5 m). The owner may switch to the lab distances later, so keep distances data-driven per clip. |
| D2 | **Production timing and ball paths** (T4 bar-down + rebound). |
| D3 | **Open play** replaces the linked wall; **no manager cameo**. PRD §4.3 updated. |
| D4 | **PRD §4.4 tier mapping**, but the owner asks that the celebration animations be **refined** (feel/polish pass during the waves). |
| D5 / Q6 | **Allowed:** NPC body resampling 0.80–1.25×; numbers and faces native. PRD §3.1 updated with the exception. |
| D6 / Q5 | Reduced motion **holds the wide shot** (`hold_wide`). |
| Q7 | T1 **1.2× striker + run-up tracking** accepted. |
| Q8 | Penalty-Spot Finesse = **open play** from the spot. |
| Q9 | **Production stadium backdrops** (Christmas compatible). |
| Q10 | (2026-12-24) **Hard cut** from the idle camera to the clip lens. The blend option is removed from the code and the lab. |
| Q11 | Reference phone for 60 FPS: **iPhone 13**. |
| Q12 | **Yes:** near misses for #4 near-post drive and #12 trivela. |
| Q13 | **Looser ceiling** for keeper coverage (12.8 % at t=0 / 21.5 % mean post-strike). |
| Q13a | (2026-12-19) **Free-kick wall exception approved:** the regulated wall may cover the lower goal mouth (#7 pinned at 31.0 % t0 / 35.2 % mean, measured 30.97 / 35.12 %). Owner: "it is a perspective game". The 12.8 / 21.5 % ceiling still applies to squad + striker + Excluder; pins may not grow. Apply the same pinned-deviation mechanism to other wall clips (e.g. Tier 3 free kicks) with measured values. |
| D2a | (2026-12-20, revised same day) **Hybrid curl override (owner 20 Dec 2026): right-footed INSIDE-FOOT curler.** The production curl (`path("curl", 3.4, 1.8)`, `backViewTimeline.ts:522`) already bends #7 the right way (out to the right of the straight line, back left into the top-right corner) but far too weakly: from the hybrid back camera it reads as a straight diagonal (screen offset right of the straight line max 29 px, 3 px past the corner on screen) and its world x never comes back (+0.33 m in the last 150 ms). Approved: the hybrid path gets its own lateral profile for curl clips in `src/engine/stage/hybrid/ballTrack.ts` (`HYBRID_CURL_OVERRIDES`, `sampleHybridBallFlight`), used by the drawn ball, the C4 sweep and the camera helpers. It AMPLIFIES the production direction. Only **x** changes, on warped flight progress t with entry-plane progress tIn = (z0 − 1.0)/(z0 − zT) (entry plane 1.0 m in front of the goal line; z is linear in t): `x = xLegacy(t) + 2.0 m·K(s) + (xIn − xLegacy(tIn))·s³` for t < tIn (s = t/tIn), then `x = xT + 0.02 m·(1 − t)/(1 − tIn)` to impact. K(s) = s^a(1 − s)/(p^a(1 − p)), a = p/(1 − p), p = 0.72, is a late-skewed 0–1 bump that ends on the entry plane; xIn = xT + 0.02 m (`{ bulgeM: 2.0, peakS: 0.72, entryZM: 1.0, entryM: 0.02 }`). **Shape (MEASURED, striker = bear):** the ball sets off right of the straight line (never left of it; screen offset up to 80 px right, production 29 px), passes the wall plane at x 3.04 m, i.e. **over the wall's uncovered RIGHT side** (0.60 m clear of slot 3's hop reach; wall x 0.19–1.75), and is outside the far post for 839–1071 ms (world max x 4.89 m at 960 ms, 65 % of the flight). It then hooks back LEFT: world x falls monotonically 1.46 m into the target. It crosses the goal line at x 3.439, y 2.14, under the bar. Ball surface to post surface (post on its drawn axis x 3.66, 0.12 m thick) is at least 0.051 m (production 0.090 m). On screen the peak is at 903 ms, 55 px right of the corner, and the ball moves right-to-left from there to impact (−44 px over the last 150 ms). The hook ends 1 m in front of the line on purpose. Ending it at impact left the ball ~0.5 m outside the post at z = 0 (side netting). Ending it on the goal line swept the ball through the post in the last 0.3 m (−0.026 m clearance). Perspective squeezes the far half of the flight into ~10 px of screen height, so on screen the return leg runs only a few px below the outgoing leg: the hook reads as a sideways hairpin near the crossbar, not a tall loop. The bulge is PAR-bound (C1b ball margin 4.5 px; bulge 2.4 m overflows). **Height:** the owner said the current height ("~1 m at the wall, passing the uncovered right side") "still feels natural". The height profile is unchanged (y 2.29 m at the wall plane, as in production). y and z are bit-identical, as are start, target and the contact / flightStart / impact times, so the C12 golden events and every depth crossing are unchanged. `backViewTimeline` and the legacy director are untouched. **Keeper:** the hook comes in from the far-post side, away from the dive (x 2.6, "fingertips short at the apex"). The ball meets the keeper box no earlier and no deeper than the production ball (first overlap 1102 ms vs production 1085 ms; both −6.1 px deepest at ~1145 ms, fingertips at the corner). **Wall:** the plan and hop cap stay on the production flight (capped slots 2–3). Pinned wall coverage is unchanged and does not depend on the ball path: worst 30.69 % t0 / 34.66 % mean post-kick vs the 31 % / 35.1 % pin. **Rejected (owner, 20 Dec 2026): "the curl looks like a trivela."** The first version (`x0 + (xLegacy − x0)·smootherstep((t − 0.30)/0.55) − 0.60 m·A(t/0.85)`) drifted 0.60 m LEFT first, round the wall's left end, then broke right into the corner. For a right-footer (contact x −1.4, ball −1.04, run-up from the ball's left) that is an outside-of-the-boot shape. `hybridCurlOverride.test.ts` keeps it as a negative control that must fail the inside-foot predicates (initial left drift; final segment left-to-right). **#12** stays on the production path: its banana already reads (sagitta 70 px, 78 % of lateral travel in the last 40 % of flight time). Tests: `tests/engine/pb05c/hybridCurlOverride.test.ts`. |
| #10 framing | (2026-12-20) The #10 `screamer_30_yard_thunderbastard` late celebration framing (goal cropped at ~2620 ms) **stays as is** (owner). |
| Q13b | (2026-12-20) **#8 approved**. The owner approved the rig-scoped C2 striker mechanism and the bear-only 22.2 % post-kick ceiling (S4 measured 22.14 % vs Q13 21.5 %). The raised S6 lens measures 20.50 % and needs no pin. Both rigs use Q13. |
| Q13c | (2026-12-20) **#9 approved**. The production `t3_closing_pair` keeps its positioning. C1 permits the late slider 9.0 px outside the phone crop until his slide. C2 inclusive limits are 25.0 % at start and 30.7 % mean post-kick. The new C3 pin permits up to 8.32 px of target overlap for the closing-pair gimmick alone. Squad players retain 0 px. |
| D2b | (2026-12-20; poses, the 2.34 m drift, the post step and the 30.66 % figure superseded by D2c) **#9 teammate pass-in (owner request: "#9 sebaiknya ada animasi passing dari teman, jadi bola tidak jatuh dari langit tiba-tiba").** Hybrid path only, pre-contact approach only, same mechanism as D2a: `HYBRID_APPROACH_OVERRIDES` / `sampleHybridBallApproach` in `hybrid/ballTrack.ts`, used by the drawn ball (`sampleHybridClipFrame`), the C4 sweep and the C1b check. The squad teammate `t3v_layoff` starts at (2.52, 16.8), clear of the goal-mouth screen columns, steps onto the ball resting at (1.95, 17.8) by 150 ms, loads (`def_hop_load`, 153-237 ms), chips it at **270 ms** (`def_block` mirrored, kicking knee up, 237-470 ms) and drifts back to (2.34, 17.2) by 700 ms; he faces the striker (front art) until contact. Ball: rest at his boot (0.40 m toward the camera, 0.15 m to his right), then x/z linear to `ballStart`, y a parabola with apex 1.6 m, landing still falling (> 4 m/s down) on `ballStart` at contact 800 ms. Contact time/point, strike hold, the D2 drive to (1.6, 1.3, -2.2), the C12 golden events and the legacy director are unchanged; the #9 lens drops its `entryMs` 408 (the ball is in shot from t = 0). Harness (MEASURED): all C1-C12 green; passer C1 margin 0.1 px, C4 passer gap 0.14 m, C2 gate t0 0 % / mean 1.8-2.5 %, closing-pair pin 24.91 % / 30.66 % (was 24.99 / 30.68), C3 pin unchanged 8.32 px. #9 stays out of `HYBRID_CLIPS` until the owner reviews it in the lab. Tests: `tests/engine/pb05c/hybridPassIn.test.ts`. |
| D2c | (2026-12-20, owner follow-up on D2b) **#9 pass-in polish, hybrid only.** (1) **Dedicated chip poses** `def_pass_plant` / `def_pass_swing` / `def_pass_contact` / `def_pass_follow`: baked by the Option A baker on the keeper rig in the keeper palette and keeper bucket cells (14-96) into the new `public/art/sprites/option-a/npc-pass.png` (layout `src/engine/stage/npcPass.ts`, poses `NPC_PASS_BAKE_SPECS` in `poseTables.ts`, right foot toward screen left, never mirrored). The baker runs it after every other sheet; a re-bake leaves the five shipped sheets and `atlas-manifest.json` byte-identical (verified). Recoloured per skin tone / hair tone / kit like every NPC pose, face stamped. Timing around the 270 ms release: plant -117, swing -67, contact -17, follow +67..+217 ms. (2) **Celebration restored**: after the goal the passer runs up toward the striker facing the camera (post + 60 -> post + 820 to (1.5, 20.2)) and jumps beside him from post + 820, the same timing the pre-pass-in lay-off had. MEASURED: an earlier or more central jump lifts him into the goal mouth and breaks the closing-pair C2 pin (bear 30.8-32.6 % vs 30.7 %, central jumps also break C3), so the jump stays late. (3) **Striker lead-in** (`hybrid/strikerLeadIn.ts`, applied through `HybridDirector.strikerFrame`): `chest_control` 500-650 + `idle_1` 650-720 become `look_up` 500-617 (eye on the chip at its apex) + `windup_34` 617-720 (set and plant); `volley_smear` 720-800 and contact 800 unchanged. Frame id only: lift, mirror, overlays and events are production, the legacy director still plays the chest trap, and no stage event reads the striker frame (C12 unchanged). Harness (MEASURED): all green; closing-pair pin 24.91 % / 30.68 % (bear, normal motion; pin 25.0 / 30.7), passer C1 margin 0.1 px, C4 0.14 m. |
| S6 rollout | (2026-12-20) **All 6 Wave A clips (#7–#12) live** after owner approval of the raised #8 camera and #9 pass-in polish (D2c). Remaining 12 clips stay legacy until Waves B–D (S7–S9). All 18 use hybrid by S12. |
| S8 lens | (2026-12-23) **#1 and #2 move to a 55.5 px/m plant** (f 307.19 / gap 5.535 m and f 280.86 / gap 5.060 m), replacing the production lens of Q7. Boot contact and finish stay on the S4 world track. |
| D2d | (2026-12-23) **#1 square pass and #2 parried shot**, hybrid only (`HYBRID_APPROACH_OVERRIDES`). #1: `t1b_square` passes at 167 ms. #2: `t1p_shooter` shoots at 233 ms with the rear poses `def_shoot_*` (`npc-shoot.png`); `parryAt` puts the parry on the keeper's gloves (1.42, 1.5, 0.9) at the production 500 ms. |
| #3 concept | (2026-12-22, approved 2026-12-23) **"The Wait"**, chosen by the owner from three GIF concepts after two rejected stagings: knock past the keeper (150), dead stop on the line (550), turn, hands on hips, shrug as #5 slides in late, backheel (1100), over the line (1300). Hybrid only: `hybrid/stagingOverrides.ts`, `hybrid/clipActing.ts`, native 78 px `striker-small` sheet, own camera push-in. All event times stay production. |
| Rival kit | (2026-12-22) **Approved.** Rivals wear red, yellow or blue, picked against the equipped skin (§5.3). |
| Q13d | (2026-12-23) **#3 C2 striker pin approved**: 15.4 % at t0 (exceeds Q13 only in reduced motion) and 44.1 % mean post-kick, both rigs. The striker waits and celebrates on the goal line. The squad alone stays under Q13. |
| S8 rollout | (2026-12-23) **#1–#3 live.** 15 clips hybrid; only #13–#15 (S9) remain legacy. |
| Keeper landing face | (2026-12-23) **Approved** for the 11 live clips: `land_slide_l/r` get measured head boxes, so the face no longer lands on a glove (b68/b96) or thigh (b44). |
| S9 concepts | (2026-12-23) **#13 A "Kejar Bola", #14 C "He Caught It!" plus a stadium blackout, #15 C "The Selfie" with a calmer camera** (the owner found the prototype camera slightly odd). PRD §4.3 updated. #14 may cut straight to the goal under reduced motion (exception to D6). |
| S9 pins | (2026-12-23) **Approved**: the measured C1, C1b and C5 limits of #13–#15 in `tests/engine/pb05c/scene13.test.ts`, `scene14.test.ts` and `scene15.test.ts`. #13 trims side players on phones (up to 47 px, 100 px in reduced motion) and leaves the striker off screen for about 2 s. #14 and #15 only exceed the frame as listed there. |
| S9 rollout | (2026-12-23) **#13–#15 live.** All 18 clips are hybrid. The legacy director stays as fallback until S12. |
| S11 profile | (2026-12-23) Desktop proxy, 4× CPU, 390×844, fresh page per clip: clip start 148 → 49 ms on average (worst 66), frames over 16.7 ms across 18 clips 144 → 9 (worst 35 ms), none on a replay. At most 106 NPC keys, 1.2 MB of NPC textures and 14 draw calls per frame, so atlas pages and `renderer.prepare` (§6.1) were skipped. **Open gap:** no iPhone 13 profile yet. |
| S12 cutover | (2026-12-24, owner approved) The legacy director, the rollout switch and the lab Canvas2D pipeline are removed. `HybridDirector` runs every clip. See the S12 note under §1.5. **Kept on purpose:** the old actor sheets as a fallback when the Option A atlas fails to load, the host's NPC drawing for people behind the goal (cameraman, photographers), and the early Option A/B comparison in the lab. |

Model routing override (owner, 2026-12-22): Read "gemini-neon" in §7 as `antigravity/gemini-4-neon` or `codex/gpt-6.3-astra` (engine) and Design/visual as `claudeAgent/claude-opus-5-6`. Light slices may go to `codex/gpt-6.2-sol` after planning by gpt-6.3-astra (medium).

## 1. Inventory and module boundaries

### 1.1 Production pipeline today (what renders the 18 clips)

| Module | Lines | Role today | Fate in PB05c |
| --- | ---: | --- | --- |
| `src/engine/stage/stadiumStageController.ts` | 4360 | PixiJS v8 host: lifecycle, `StageCommand`s, PB05a windowed overscan, layers/pools, theme, snow, striker/keeper/ball/NPC sprites, celebrations, gimmicks, `stage_cue`/`touch` events | **Keep as host.** Extract the per-clip "sample + apply" path behind a `ClipDirector` interface (§1.5). The legacy apply code is deleted in S12. |
| `backViewTimeline.ts` | 2014 | 18 raw choreographies (distances, ball path, keeper plan, camera cue), per-rig framing solver (`framingCamX`, lateral-run clamp), `sampleBackViewAnimation` | **Keep: source of truth for beats, ball, keeper, distances (D1/D2).** Generalise the camera parts: `sampleCameraDepth`, `contactBallStart`, `STRIKER_PX_PER_M` and the framing solver take a `CameraPreset` instead of the hard-coded f 400 / gap 7.7 m. |
| `backViewCamera.ts` | 115 | `createBackViewCamera` (f 400, camY 2.9, horizon 176), dolly Z sampler, trauma/shake caps | **Keep shake/trauma.** Camera construction moves into `hybrid/cameraPresets.ts`. The idle camera stays on `createBackViewCamera` (§5.2). |
| `pitchProjection.ts` | 112 | `projectPitch`, IFAB constants, `selectKeeperSizeBucket`, `selectBallSizePx` | **Reuse as-is.** The lab already uses it. `selectKeeperSizeBucket` stays only for the idle keeper and legacy code until S12. |
| `fitStage.ts` | 647 | PAR/APR/GSR rects, `computeStageCoverFit`, anchors `y160…y356` | **Reuse unchanged** if D-idle holds (§5.2). The PAR rect itself does not change. |
| `pixelArtFactory.ts` | 2815 | `PixelBuffer`, 7×9 digits, CPU pitch renderer `renderBackViewPitchBuffer` (640×184 from `HORIZON_Y`), goal/net renderer, backdrop compose, theme textures | **Generalise.** The pitch buffer must start at `cam.horizonY` (variable 137–176) and use the hybrid near-plane-clipped markings and turf bands. Goal/net stays. |
| `netLattice.ts` | 750 | Damped-spring net, 6 presets | **Reuse.** The lab's simple bulge is not ported. Production nets are richer. |
| `celebrationPlan.ts` + `contracts/celebrations.ts` | 427 | Tier → generic celebration, signature registry (PB06/07), epilogue ≤ 1000 ms, smash zoom | **Reuse unchanged (D4).** It supplies `startMs`, which becomes the squad `post` anchor. |
| `optionA*` (atlas, frame ids, frame timeline, beats, pixel ops) | ~2600 | Striker/bear 75 frames, keeper 32 frames (24 in b14/b20), recolor, squash, small-bucket keeper fallback | **Reuse.** The hybrid renderer draws the same frames. `resolveKeeperFrameForBucket` is how T5 draws a 14–15 px keeper (§2.3). |
| `gimmicks/sampleGimmicks.ts`, `gimmickSolver.ts`, `gimmickTypes.ts` | ~1130 | 8 gimmicks keyed by `GIMMICK_BY_ANIMATION`, positions in production metres, `findBallCrossingMs` | **Reuse.** Gimmick positions stay valid because D1 keeps production distances. `t4_linked_wall` is retired if D3 holds. Gimmick humans are drawn by the hybrid NPC path (perspective-true LOD). |
| `gimmicks/npcSpriteFactory.ts` | 2938 | NPC art at 6 buckets, kit/hair/back/`rearView`/`shirtNumber` options (additive), fixed-size birds/drone/cat | **Reuse.** The `rearView` and kit options the lab added are already in this production file. |
| `cameraController.ts` | 190 | `sampleCameraShake`, trauma decay | **Reuse.** |
| `animationTimeline.ts`, `articulatedPixelRig.ts`, `cameraPreset` strings in `GOAL_ANIMATIONS` | — | Legacy front-view / PB01 data still referenced by contracts and tests | **Out of scope.** Do not delete in PB05c. |

### 1.2 Lab pipeline (`src/prototypes/animation-lab/arcadeAB/`)

| Lab file | What it holds | Fate | Target |
| --- | --- | --- | --- |
| `hybridFraming.ts` | Wide/dolly cameras (2 clips), perspective-true LOD (`selectHybridArtBucket`, `hybridDrawScale`, `hybridSpriteRect`), measured upright heights, keeper anchor, cull rule, depth key, PAR check | **Split.** Generic parts are **ported**. Clip constants stay in the lab until S12. | `hybrid/perspectiveLod.ts`, `hybrid/depthOrder.ts`, `hybrid/framingCheck.ts` |
| `hybridPitchMarkings.ts` | Near-plane-clipped turf bands and IFAB lines, pure | **Port as-is** (already pure, production imports only) | `hybrid/pitchMarkings.ts` |
| `hybridSquadLayout.ts` | T3/T4 squad specs, body volumes, ball radius, near-miss window, kit helper | **Generalise** into the data-driven spec (§4). Lab specs become 2 of 18 clip specs. | `hybrid/squadTypes.ts`, `hybrid/npcBodyVolumes.ts`, `hybrid/clips/*.ts` |
| `hybridSquad.ts` | Squad sampler (legs, reactions, flinch, post beats, rear-view rule), clearance calc | **Generalise** to production anchors and a multi-segment ball track | `hybrid/squadSampler.ts`, `hybrid/ballClearance.ts` |
| `abSolver.ts` | Bézier ball paths for the 2 lab clips, lane clearance | **Delete in S12.** Production ball paths win (D2). The lane-clearance idea moves into `ballClearance.ts`. | — |
| `hybridChoreography.ts` | Striker/keeper/wall/FX sampler for 2 clips | **Delete in S12.** Production `sampleBackViewAnimation` + `sampleGimmicks` + `celebrationPlan` supply these. Only the face-state schedule (focus/grit/wide/grin/happy) is ported. | `hybrid/faceSchedule.ts` |
| `faceOverlay.ts` | Striker front/cheek-reveal faces, NPC/keeper pose faces by bucket, front celebration composites | **Port** the face stamps. Keep `composeFront*` in the lab (D4). | `hybrid/faceOverlay.ts` |
| `hybridBackViewController.ts` | Canvas2D renderer (0 WebGL), caches, prewarm, debug overlay, phone-crop overlay | **Replace** with a PixiJS renderer (§1.5). Its debug overlay and phone crop are re-implemented as a Pixi debug layer used by the lab tab. Delete the Canvas2D controller in S12. | `hybrid/hybridRenderer.ts`, `hybrid/debugOverlay.ts` |
| `chunkyRig.ts` (`ChunkyRigAtlas`) | Prototype B rig. The hybrid uses only its FX builders: `bangIcons`, `dazedStars`, `bootFlash`, `shadowNpc`, `shadowBallBySize`, `getBallCanvas` | **Extract only those builders** as `PixelBuffer` builders. The Prototype B rig is never imported by production. | `hybrid/fxSprites.ts` |
| `obliqueProjection.ts` | Prototype B projection. Hybrid uses only `computeScreenVelocityOctant` | **Move the one helper**, leave the rest in the lab | `hybrid/screenMath.ts` |
| `abClock.ts`, `easing.ts` | 60 Hz tick, RM hit-stop cap 83 ms, easing | **Port easing** (pure). The production RM cap already exists (`REDUCED_HIT_STOP_CAP_MS = 83`). | `hybrid/easing.ts` |
| `abTypes.ts` | `AbClipId` union (2 clips), sample shapes | **Replace** with types keyed by `GoalAnimationId` | `hybrid/types.ts` |
| `npcSpriteFactory.ts` (`rearView`) | Already production code | Reuse | — |

**Import traps to fix during the move (MEASURED from imports):**
- `hybridFraming.ts` imports `public/art/sprites/option-a/atlas-manifest.json` directly. Production modules must take the manifest from `loadOptionAAtlasSources()` or a typed manifest module.
- `abClock.ts` imports `AB_CLIP_DURATION_MS` from `../types`. That is a lab type.
- `HYBRID_REACTION_DELAY_MS = 350` is duplicated in `hybridSquad.ts` to avoid an import cycle. In production the reaction anchor comes from the timeline's `reactionCutAtMs`, so the constant disappears.
- The striker rigs are hard-coded (`HYBRID_STRIKER_RIGS`, both #10). Production reads `state.equippedRig`.

### 1.3 Hard-coded geometry that blocks a variable camera (MEASURED, grep)

| Location | Hard-code | Needed change |
| --- | --- | --- |
| `stadiumStageController.ts:961`, `:1055`, `:3304` | `HORIZON_Y` (176) for pitch sprite position, pitch height, ball-ground test | Use `cam.horizonY` per frame. Size the pitch buffer for the smallest horizon in the preset table (SEED min 137). |
| `pixelArtFactory.ts:58` (`BACKVIEW_PITCH_HEIGHT = 360 − 176`), `:1483`, `:1609` | Pitch buffer origin and backdrop height fixed at 176 | Pitch buffer origin = `min horizonY` over presets. Backdrop anchoring changes (next row). |
| Backdrop PNGs (`matchday-backview-backdrop.png`, `christmas-backview-backdrop.png`, 640×176) + `computeBackdropOffsetY` (0/1/2 px by camZ) | Skyline pinned to rows 0–175 | Anchor the PNG's bottom edge to the **projected ad-board top row** (board at z −4.5 m, 0.9 m tall, as the lab does) and fill the sky above. Keep the PNGs (needed for PB14 Christmas). The lab's procedural stands are not ported (Q9). |
| `backViewTimeline.ts` `contactBallStart` | Boot px → metres via `STRIKER_PX_PER_M = 400/7.7` and `FOCAL_LENGTH_PX` | Pass the clip's `CameraPreset`. Boot offset in metres = `bootDxPx / (f/gap)` at the striker's depth. |
| `backViewTimeline.ts` `sampleCameraDepth` (`lockZM = strikerZ + 7.7`, camera tracks the striker during run-up) | f 400, gap 7.7, tracking | The preset selects `track_striker_z`, `track_plant_scale` or `static` (§2.3). |
| `backViewTimeline.ts` framing solver (`KEEPER_CELL_DIMS`, `estimateKeeperScreenBBox`, `STRIKER_PAR_MIN_X/MAX_X`) | Nominal bucket cells, f 400 | Re-run against `CameraPreset` and the measured heights from `perspectiveLod`. |
| `stadiumStageController.ts:3434` | NPC cull `depthM < 6.5 \|\| > 66.9` | Lab cull rule: head top ≥ 356, depth < 0.5 m, or true height > 144 px. |
| `MAX_GIMMICK_ACTORS = 8` (on-pitch pool 8, behind-goal pool 8, icons 8) | Too small for 13–14 squad NPCs + gimmick humans | Pools sized from the budget in §6.1. |

### 1.4 Target module layout and boundary rules

```
src/engine/stage/hybrid/            pure production modules
  types.ts                          CameraPreset, HybridCameraState, HybridFieldActorSample
  cameraPresets.ts                  HYBRID_LENS_INTENTS, resolveHybridCameraPreset, evaluateHybridClipCamera
  clipAnchors.ts, constraintHarness.ts, framingCheck.ts
  perspectiveLod.ts, depthOrder.ts, pitchMarkings.ts
  ballTrack.ts, ballClearance.ts, npcBodyVolumes.ts
  squadTypes.ts, squadSampler.ts, gimmickActors.ts
  clips/index.ts                    HYBRID_CLIP_SQUADS registry
  clips/outsideBoxTopBinsCurler.ts, clips/outsideBoxDippingKnuckleball.ts
  clips/outsideBoxEdgeHalfVolley.ts, clips/screamerThunderbastard.ts
  clips/screamerBicycleScorpionKick.ts, clips/screamerBananaTrivelaRocket.ts
  faceSchedule.ts, faceOverlay.ts, screenMath.ts, easing.ts
  clipDirector.ts, hybridRollout.ts
src/engine/stage/hybridPixi/        PixiJS presentation
  hybridDirector.ts, hybridRenderer.ts, hybridPitch.ts
  fxSprites.ts, debugOverlay.ts, shirtNumberLayer.ts
src/engine/stage/hybridBallLook.ts  far-ball and trail helpers
```

Rules:
1. `src/engine/**`, `src/components/**`, `src/app/**` (except `src/app/animation-lab/**`) must never import from `src/prototypes/**`. Enforce it with an ESLint `no-restricted-imports` pattern next to the existing OA-1 Three.js ban in `eslint.config.mjs`, plus a test that greps imports (the same pattern as the lab-boundary checks in `arcadeFeelLab.test.ts`).
2. The lab may import from `src/engine/stage/hybrid/**`. After S1 the lab hybrid view uses the shared modules, so lab and production stay one implementation.
3. Pure modules (`types`, `cameraPresets`, `framingCheck`, `perspectiveLod`, `pitchMarkings`, `ballTrack`, `ballClearance`, `squad*`, `clips/*`, `faceSchedule`) must not import `pixi.js` or touch the DOM. Test: import each in a `node` environment.
4. No Three.js anywhere in `hybrid/**` (the OA-1 rule already covers `src/engine/stage/**`).

### 1.5 Integration architecture

- **Renderer: PixiJS, not Canvas2D.** Production is PixiJS v8. The lab's Canvas2D controller existed to avoid WebGL-context limits next to other lab panels. In production the hybrid renderer draws into the existing `worldContainer` layers with sprites whose textures come from `PixelBuffer.toTexture()`, `scaleMode: 'nearest'` (pixijs skill: scene-sprite, performance).
  - **Perspective-true size:** set the sprite's `width`/`height` to the once-rounded `hybridSpriteRect` and its position to the rounded rect origin. The lab's "each edge rounded exactly once" rule is kept.
  - **Mirroring:** front art mirrors with `scale.x = −1`. Rear art and number overlays must never do so (§4.5 C6).
  - **Batching:** squad textures are packed into per-clip atlas pages (§6.2) so the batch stays under the 16-source limit.
- **Since S12:** the seam below is history. `StadiumStageController.clipDirector` is the `HybridDirector` during a clip and its celebration, and `null` at rest. `HYBRID_CLIPS`, `hybridClips`, `hybridRollout` and `/?debug=1&hybrid=all` no longer exist. `/?debug=1&hybridOverlay=1` still draws the framing guides. The lab files in §1.2 are deleted.
- **`ClipDirector` seam inside `StadiumStageController`:**
  ```ts
  interface ClipDirector {
    readonly kind: "legacy" | "hybrid";
    begin(clip: GoalAnimationId, rig: StrikerRigKind, seed: number, rm: boolean): void;
    sample(elapsedMs: number): BackViewAnimationSample;
    apply(sample: BackViewAnimationSample, elapsedMs: number, context: ClipApplyContext): void;
    skipToEpilogueEnd(): void;                            // RESET_STAGE / advance from reveal_holding
    end(): void;
  }
  ```
  `StadiumStageController` emits events and picks `LegacyBackViewDirector` or `HybridDirector` per `PLAY_ANIMATION`. The live set `HYBRID_CLIPS` contains all 18 clips since S9. The QA override `/?debug=1&hybrid=all` forces every clip. Tests can inject an empty `hybridRollout` to exercise the legacy director. S12 removes the legacy director.
- **Event and timing contract (unchanged):** `STAGE_IMPACT` at `GOAL_ANIMATIONS[id].impactAtMs`, kick contact at `contactTimeMs`, completion at `durationMs`, `touch` events, `stage_cue` keys, celebration epilogue ≤ 1000 ms and instant skip. `useMatchFlow` keeps calling `getBackViewTimeline` for its fallback timers. Test: for every clip and rig, the hybrid director emits the same event sequence and timestamps as the legacy director (golden list).
- **Lab as staging:** the lab gets an "Hybrid Production" tab that mounts the real `HybridDirector` + `hybridRenderer` (PixiJS, like `ProductionClipInspector`), with the lab controls (scrubber, 0.35×, human/bear, reduced motion, phone crop, silhouette, debug overlay) for all 18 clips. The owner can approve individual clips for `HYBRID_CLIPS` during a wave.

---

## 2. Camera presets

### 2.1 Derivation rule (from the two LAB-TUNED lenses)

Both lab lenses share one property (MEASURED): the striker's plant point projects at **≈ 59.5 px/m**, so the 1:1 striker art (≈ 110–116 px) is also perspective-true.
- T3: f 952 / gap 16 m = 59.5
- T4: f 506 / gap 8.5 m = 59.5

Distance contrast then comes from the lens and the goal-mouth scale `s_g = f / camZ` (px/m at the goal line):
- T3: 21.76 (goal 159 px, LAB-TUNED)
- T4: 11.5 (goal 84 px, LAB-TUNED)

Given a production contact depth `z_c` (from `backViewTimeline`, D1) and a target `s_g`:

```
f   = s_g · z_c / (1 − s_g / 59.46)        lens
gap = f / 59.46                            camera-to-striker distance
camZ = z_c + gap
goalLineRow = 165 + 2.44 · s_g             crossbar (3 px stroke) top at row ≥ 162, inside the PAR top 160
camY = (feetRow − goalLineRow) / (59.46 − s_g),  feetRow = 340 (lab: T3 343, T4 337)
horizonY = feetRow − camY · 59.46
```

With the lab's own `s_g` this reproduces the lab's screen composition within ±3 px. Goal-mouth size, horizon, camera height and striker size match. Only the intermediate ground compresses, because the striker now stands nearer the goal. T3 check: SEED camY 3.23 / horizon 148 vs LAB-TUNED 3.3 / 147. The goal line lands at row 218 vs the lab's 218.8.

**Feasibility limit (MEASURED).** With the striker perspective-true and the goal (+ 6 px stroke) ≤ 266 px inside the 272 px PAR width, the camera gap must satisfy `gap ≤ 1.572 · z_c`. The rule therefore **fails for every T1 clip**:

| Clip | z_c (m) | max gap (m) | max f | HFOV needed |
| --- | ---: | ---: | ---: | ---: |
| `tap_in_back_post` | 3.5 | 5.50 | 327 | 88.7° |
| `tap_in_rebound_poach` | 3.2 | 5.03 | 299 | 93.9° |
| `tap_in_goal_line_walk_in` | 0.85 | 1.34 | 79 | 152° |

All other clips have ample room (T2 max HFOV 33°, T3 18.5°, T4 13°, T5 7.6°, miss 22°). **T1 therefore keeps the production lens with a declared hero cheat** (§2.3, Q7).

### 2.2 Preset data shape

```ts
interface CameraPreset {
  readonly family: "t1_prod_track" | "t2_box" | "t3_edge" | "t4_long" | "t5_halfway" | "miss_edge";
  readonly wide: { camX: number; camY: number; gapM: number; focalLength: number; horizonY: number };
  readonly follow: "static" | "track_striker_z" | "track_plant_scale";
  readonly strikerScale: 1 | 1.2;
  readonly dolly?: {                                   // starts at flightStartMs (+ delay), ends at impactAtMs
    readonly endGoalScaleRatio: number;                // goal px at end ÷ goal px at wide
    readonly pushFraction: number;                     // ΔcamZ ÷ wide camZ
    readonly endCamY: number; readonly endHorizonY: number; readonly endCamX: number;
    readonly ease: "easeInOutCubic" | { pow: number }; // keep production curvePow where set
    readonly startDelayMs?: number; readonly holdUntilMs?: number;
  };
  readonly reactionCutAtMs?: number;                   // copied from the production timeline (contract with gimmick timings)
  readonly perRig?: Partial<Record<StrikerRigKind, { camX: number }>>; // framing solver output
}
```

`camZ` is always derived (`z_c + gapM`) so a distance change in `backViewTimeline` cannot silently desync the camera. The director reads `reducedMotionPolicy` only under reduced motion (D6).
- Production uses `hold_wide` throughout, including any run-up tracking in the wide preset.
- The alternate `cut` policy switches dolly goals to the end lens once both the PB05b ball gap and remaining flight crop are safe. It returns to wide at the reaction cut. Misses and static shots stay wide.

### 2.3 Per-clip camera table (18 clips)

Distances and production cues are MEASURED. T3 rows are measured at contact. Other hybrid wide values are SEED from §2.1 with the `s_g` shown. "Goal px" is the goal-mouth width at the wide shot. Keeper sizes are true heights at z 0.8 m (z 4.5 m for the lob keeper).

| # | Clip | z_c (m) | Production cue today | Hybrid wide preset | Goal px | Keeper true px → art | Motion | RM |
| ---: | --- | ---: | --- | --- | ---: | --- | --- | --- |
| 1 | `tap_in_back_post` | 3.5 | lock, f 400, camZ = strikerZ + 7.7 (tracks) | **Superseded by "S8 lens" (§0a)**: f 307.19, gap 5.535, tracks striker z. Was the production lens | 212 (MEASURED) | 57 → b68 ×0.95 | static height, tracks run-up | same |
| 2 | `tap_in_rebound_poach` | 3.2 | same | **S8 lens (§0a)**: f 280.86, gap 5.060 | 230 (MEASURED) | 62 → b68 ×1.03 | same | same |
| 3 | `tap_in_goal_line_walk_in` | 0.85 | same, `fixedFraming` | **Superseded by "#3 concept" (§0a)**: own higher lens with a push-in. Was the production lens, goal 266 px | 266 (MEASURED) | 73 → b96 ×0.86 | same | same |
| 4 | `inside_box_near_post_drive` | 11.6 | lock | `t2_box`, s_g 27.3: f 586 (HFOV 57°), gap 9.86, camY 3.37, horizon 140 | 200 | 52.5 → b68 ×0.88 | static | same |
| 5 | `inside_box_penalty_finesse` | 11.5 | lock | `t2_box`: f 581, gap 9.78, camY 3.37, horizon 140 | 200 | 52.5 → b68 ×0.88 | static | same |
| 6 | `inside_box_acrobatic_header_chip` | 11.7 | lock | `t2_box`: f 591, gap 9.95, camY 3.37, horizon 140 | 200 | 52.5 → b68 ×0.87 | static | same |
| 7 | `outside_box_top_bins_curler` | 21 | lock | `t3_edge`, s_g 21.9, f 764.18, gap 13.89, camY 3.327, horizon 150, plant 55 px/m | 160 | 41 → b44 ×1.06 | static | same |
| 8 | `outside_box_dipping_knuckleball` | 21 | lock | `t3_edge`, s_g 21.76, f 914.34, gap 21.02, camX −0.52, camY 3.308, horizon 190, plant 43.5 px/m | 159 | 41 → b44 ×1.05 | static | same |
| 9 | `outside_box_edge_half_volley` | 21 | lock | `t3_edge`, s_g 21.76, f 720.71, gap 12.12, camX 0, camY 2.915, horizon 158, plant 59.46 px/m | 160 | 41 → b44 ×1.06 | `track_plant_scale` until contact, incoming ball enters at 408 ms | same |
| 10 | `screamer_30_yard_thunderbastard` | 29.5 | dolly → camZ 18, cut 1650 | `t4_long`, **s_g 11.5 LAB-TUNED**: f 421 (HFOV 74.5°), gap 7.07, camY 3.06, horizon 158. Dolly SEED: goal ×1.46, push 13.6 %, end camY 2.7, horizon 160 (LAB-TUNED ratios). End camX drifts toward the **production** impact point (0.6, 2.38, 0) under D2, not the lab's top-right corner | 84 → ~123 | 21.8 → b30 ×0.81 | dolly over flight, cut back at 1650 | D6 |
| 11 | `screamer_bicycle_scorpion_kick` | 29.6 | dolly → 18, delay 100, cut 1650 | `t4_long`: f 422, gap 7.10, same dolly, `startDelayMs 100` | 84 → ~123 | 21.7 → b30 ×0.81 | dolly | D6 |
| 12 | `screamer_banana_trivela_rocket` | 29.8 | dolly → 18, cut 1800; production `framingCamX −0.9` | `t4_long`: f 425, gap 7.15, same dolly. camX re-solved (curl −6 m) | 84 → ~123 | 21.7 → b30 ×0.81 | dolly | D6 |
| 13 | `half_field_center_circle_lob` | 51.5 | dolly → 16, pow 1.6, cut 2900; keeper starts z 4.5 | `t5_halfway`, s_g 7.65: f 452 (HFOV 70.6°), gap 7.6, camY 3.02, horizon 161. Dolly end SEED ≈ production end framing (goal ≈ 183–206 px) | 56 → ~190 | 15.3 → **b20 via the production small-bucket fallback** (b30 would be ×0.57) | long dolly, keep pow 1.6 | D6 |
| 14 | `half_field_halfway_meteor_strike` | 51.6 | dolly → 16, pow 1.2, cut 2700 | `t5_halfway`: f 453, gap 7.62 | 56 → ~190 | 14.3 → b14/b20 fallback | dolly pow 1.2 | D6 |
| 15 | `half_field_no_look_rabona_wonder` | 51.4 | dolly → 16, pow 1.6, hold 1067, cut 3000, **mirror** | `t5_halfway`: f 451, gap 7.59, `holdUntilMs 1067` | 56 → ~190 | 14.3 → b14/b20 fallback | dolly | D6 |
| 16 | `miss_fingertip_save` | 17.5 | dolly → 20.5, cut 1000 | `miss_edge`, s_g 23.9: f 700 (HFOV 49°), gap 11.77, camY 3.28, horizon 145. Dolly SEED goal ×1.30 (production ratio 110 → 143 px) | 175 → ~228 | 45.5 → b68 ×0.76 | dolly | locked (as today) |
| 17 | `miss_hit_the_woodwork` | 17.5 | dolly → 20.5, cut 920 | `miss_edge`, same | 175 → ~228 | 45.5 → b68 ×0.76 | dolly | locked |
| 18 | `miss_skied_over_the_bar` | 17.5 | lock | `miss_edge`, static. The ball must leave over the bar: the solver checks the ball stays inside the canvas until it exits the top edge (TBD whether it may cross the PAR top) | 175 | 45.5 → b68 ×0.76 | static | same |

Notes:
- **#8 raised lens (S6, 2026-12-20).** S4 used f 720.71, gap 12.12, camX 0, camY 0.952 and horizon 274. The longer lens fits the 4.2 m apex with 2.5 px to spare. Ball centre to goal-line separation at contact grows from 27 to 64 px. The plant shifts laterally by less than 4 cm to preserve the native boot offsets and both S4 world-space ball starts. The striker art stays 1:1. The seven players are staggered around the box and add zero mouth coverage.
- **T2, T5 and miss `s_g` are design choices, not stats.** They keep goal size decreasing with distance: 266/230/212 → 200 → 175 → 159 → 84 → 56 px. Each needs owner approval in the lab.
- **Keeper LOD rule (lab):** never upscale keeper art by more than 10 %. Below b30, use the production 24-frame small buckets through `resolveKeeperFrameForBucket` (exists and is tested) instead of downscaling b30 by about 0.55×, which drops outline rows.
- **NPC LOD at T5 wide:** NPCs at the referee's depth (z ≈ 30 m) project ≈ 18–20 px. The lab NPC set starts at b30. PB05c extends the NPC set to b14/b20. Acceptance: every pose used at T5 builds at b14/b20 (test). If a pose cannot, the spec for that actor must keep it ≥ 24 px (TBD per pose).
- **T1 tracking:** with a static camera the hero cheat grows as the striker runs in (×1.5–1.6 at contact, MEASURED). Tracking keeps it at the production ×1.2. Q7 asks the owner to confirm.
- **Production `framingCamX`** (MEASURED non-zero: near-post drive human 0.6 / bear −1.0; penalty finesse −0.45 / −1.0; curler −0.05; banana −0.9) is re-solved per preset and rig in S4. Do not copy the f 400 values.

### 2.4 Idle / answering camera and the clip transition

- **Idle camera unchanged:** `createBackViewCamera(rm, 25.2)`, f 400, camY 2.9, horizon 176, striker at z 17.5. PB05a's APR (256–384 × 178–230), the `y183`/`y222` anchors and the `fitStageCover` tests (19/19) stay valid with zero change.
  - The idle frame keeps the legacy pitch and backdrop. The APR is unaffected.
  - Test: idle crossbar row 183 and goal-line row 222 (MEASURED today) are unchanged.
- **Idle → clip:** today the camera already cuts from idle camZ 25.2 to `strikerStart + 7.7` on `PLAY_ANIMATION`, while the MatchDock collapses (`reveal_awaiting_impact`). The hybrid keeps a hard cut to the clip's wide preset at t = 0. A 200 ms lens blend was considered and rejected by the owner (Q10, 2026-12-24): it adds motion before the strike. Under reduced motion it is always a cut.
- **Clip → idle:** unchanged (`RESET_STAGE` / epilogue end → idle camera).

### 2.5 Pending framing items carried forward (not re-decided here)

- Handoff §0i (1): the 18-yard box front corner is off-canvas. The striker is ~95 px wide.
- Handoff §0i (2): the 116 px striker keeps drawing for ~100 ms as it exits the bottom during the T4 dolly.
- Handoff §0m (1): the T4 centre-back high line. At ≤ 0.3 m from the ball, a head touches the keeper's boot box by 1–4 px mid-dolly.
- Handoff §0n (3): numbers drawn only at b96 in the lab.

They are **known, owner-visible deviations**. Any approved C1 overflow belongs in the clip’s `framingExceptions` with a measured limit per rig (§4.5).

---

## 3. Per-clip plan (all 18)

Counts and layout types are **SEED design proposals** within the §6.1 budget. Distances, gimmicks, celebrations and approach origins are **MEASURED** from the production tables. Squad anchors use §4.2.

| # | Clip | Squad layout type | Rivals + mates (SEED) | Derived actors (from `approach.from`) | Near-miss | PB05b gimmick (unchanged id) | Celebration (production) | Status |
| ---: | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `tap_in_back_post` | `scramble_six_yard` | 3 R + 2 M | Crosser at (−12, 3.2): off-frame, not drawn (ball enters from off-frame, as today) | No | — | `fist_pump` → mates `arms_up`/`jump`, rivals `hands_hips` | SEED |
| 2 | `tap_in_rebound_poach` | `scramble_six_yard` | 3 R + 2 M | First shooter (teammate) at (−3.5, 8.5): drawn only if the solver keeps him inside the PAR, otherwise off-frame | No | — | `fist_pump` | SEED |
| 3 | `tap_in_goal_line_walk_in` | `breakaway` (keeper rounded) | 1 R chasing from behind + 1 M trailing | — | No | — | none (authored `celebrate_point`) → mates `arms_up` | SEED |
| 4 | `inside_box_near_post_drive` | `box_open_play` | 4 R + 3 M | — | **Yes** (Q12), low drive | — | `fist_pump` | SEED |
| 5 | `inside_box_penalty_finesse` | `box_open_play` (Q8) | 4 R + 3 M | — | No | — | `fist_pump` | SEED, Q8 |
| 6 | `inside_box_acrobatic_header_chip` | `cross_into_box` | 4 R + 3 M | Visible right-side crosser `t2h_far` (hybrid only, §4.3) | No | — | `fist_pump` | SEED |
| 7 | `outside_box_top_bins_curler` | `free_kick_wall` | Wall 4 + Excluder (gimmick) + 4 R + 4 M (**LAB-TUNED composition**, re-authored at production depth: wall z 11.35 = ball − 9.15 m IFAB) | — | Over-the-wall clearance ≥ 0.10 m (existing `wallHopApexM` solver) | `t3_free_kick_wall` | `knee_slide` | Live |
| 8 | `outside_box_dipping_knuckleball` | `edge_open_play` | 4 R + 3 M | — | No | `t3_led_cameraman` (behind goal, GSR rules) | `knee_slide` | Live |
| 9 | `outside_box_edge_half_volley` | `second_ball` (closing pair) | Closing pair + 1 (gimmick) + 2 R + 3 M | Teammate `t3v_layoff` chips ball from (1.95, 17.8) at 270 ms (D2b/D2c) | No | `t3_closing_pair` | `knee_slide` | Live |
| 10 | `screamer_30_yard_thunderbastard` | `open_play_long` | 7 R + 5 M (**LAB-TUNED**), re-authored for z_c 29.5 | — | **Yes**: right centre-back, window [0.15, 0.30] m (lab 0.206 m) | Open play, no manager (D3) | `acrobatic_backflip` + smash zoom | Live |
| 11 | `screamer_bicycle_scorpion_kick` | `cross_at_edge` | 4 R + 3 M | Crosser on the right of (8, 3, 28): off-frame | No | `t4_pigeons_flash` (5 pigeons + 3 photographers) | `power_roar` + smash zoom | Live |
| 12 | `screamer_banana_trivela_rocket` | `open_play_long` (left channel) | 5 R + 4 M | — | **Yes** (Q12), outside the shoulder of `t4t_closer`, 0.15–0.30 m | `t4_drone_flash` (drone + 3 photographers) | `power_roar` + smash zoom | Live |
| 13 | `half_field_center_circle_lob` | `halfway` | 3 R + 3 M around the centre circle | — | No | `t5_off_his_line` (keeper override, bottle prop) + 12.5 % cat | `cold_shrug_arms_wide` | SEED |
| 14 | `half_field_halfway_meteor_strike` | `halfway` | 3 R + 3 M | — | Referee wind blast (existing gimmick; the ball passes the referee plane z 30) | `t5_wind_blast` + cat | `cold_shrug_arms_wide` | SEED |
| 15 | `half_field_no_look_rabona_wonder` | `halfway` (mirrored clip) | 3 R + 3 M | — | Referee wind blast | `t5_wind_blast` + cat | `cold_shrug_arms_wide` | SEED |
| 16 | `miss_fingertip_save` | `edge_open_play` | 4 R + 3 M | — | No | — | none. Post beat by outcome: rivals `relief` (new, SEED pose `def_hands_hips` + face `happy`), mates `hands_head` | SEED |
| 17 | `miss_hit_the_woodwork` | `edge_open_play` | 4 R + 3 M | — | Rebound to (−18, 9) must clear every body ≥ 0.10 m (sweep covers the rebound) | — | none (same post rule) | SEED |
| 18 | `miss_skied_over_the_bar` | `edge_open_play` | 4 R + 3 M | — | No | — | none (same post rule) | SEED |

How gimmicks and celebrations attach (all clips):
- **Gimmick actors** keep their `sampleGimmicks` positions and timings (valid because D1 keeps production depths). They are drawn through the hybrid NPC path: perspective-true LOD, rear-view rule, faces, depth key. They count against the human budget.
- **Fixed-size actors** (birds, drone, cat) keep `getNpcFixedTexture`.
- **Keeper overrides** (`t5_*`) keep the override path, with the keeper LOD rule from §2.3.
- `KEEPER CAM`, LED text and fireworks are screen-space and unchanged.
- **Celebrations:** `celebrationPlan.resolveCelebration` → `startMs` drives the squad `post` anchor.
  - Teammates celebrate (`jump` / `arms_up`, staggered `postDelayMs`) and rivals slump (`hands_hips` / `hands_head` / `stare`).
  - On a miss the roles invert (rivals relieved, mates frustrated).
  - Smash zoom (Tier 4) and the epilogue skip are unchanged. The squad freezes on the frame it holds when `skipToEpilogueEnd()` fires.
- **Faces (lab, approved):**
  - Striker: `focus → grit (coil) → wide (contact) → grin/happy (celebration)`, plus cheek reveal tracking the ball. Bear variant via `isBear`.
  - Keeper/NPCs: pose faces by bucket. None at ≤ b20, none on rear art, none in silhouette.

---

## 4. Data-driven squad spec (generalising `hybridSquadLayout`)

### 4.1 Types

```ts
type SquadLayoutType =
  | "scramble_six_yard" | "breakaway" | "box_open_play" | "penalty_setup" | "cross_into_box"
  | "free_kick_wall" | "edge_open_play" | "second_ball" | "open_play_long" | "cross_at_edge" | "halfway";

type SquadAnchor = "start" | "contact" | "flight" | "impact" | "impactEnd" | "cut" | "post";
type SquadTime = readonly [anchor: SquadAnchor, offsetMs: number];

interface SquadActorSpec {
  readonly id: string;                      // stable, seeds caches and the number slot
  readonly team: "rival" | "mate";
  readonly role: string;                    // human-readable, used in debug labels
  readonly skinToneIdx: 0 | 1 | 2; readonly hairToneIdx: 0 | 1 | 2;
  readonly start: readonly [xM: number, zM: number];
  readonly legs: readonly { from: SquadTime; to: SquadTime; xM: number; zM: number }[];
  readonly idle: "def_ready" | "def_block" | "def_hands_hips";
  readonly reaction: "turn" | "duck" | "block" | "watch" | "flinch";
  readonly icon: boolean;                   // at most 3 per clip (icon-collision rule)
  readonly post: { goal: SquadPost; miss: SquadPost };   // outcome-aware (misses invert roles)
  readonly postDelayMs: number;
  readonly mirrorIdle: boolean;             // front art only; ignored whenever rear art is drawn
  readonly bobPhase: 0 | 1 | 2 | 3;
  readonly numberSlot: number | null;       // index into the team's number list; NOT a shirt number (§4.6)
  readonly offFrame?: true;                 // derived actor (crosser) that must never be drawn
}

interface ClipSquadSpec {
  readonly clip: GoalAnimationId;
  readonly layout: SquadLayoutType;
  readonly actors: readonly SquadActorSpec[];
  readonly nearMiss?: { readonly actorId: string; readonly minM: 0.15; readonly maxM: 0.30 };
  readonly framingExceptions?: readonly FramingException[]; // §4.5 C1 per actor and rig
  readonly pinnedDeviations?: readonly PinnedDeviation[]; // §4.5 C2, C3, C7
}
```

`ClipSquadSpec` is pure data in `hybrid/clips/*.ts`, one export per `GoalAnimationId`. A `Record<GoalAnimationId, ClipSquadSpec>` makes a missing clip a compile error.

### 4.2 Anchor mapping (lab → production timeline)

| Lab anchor | Production source | Notes |
| --- | --- | --- |
| `start` | 0 | |
| `c` (contact) | `timeline.contactTimeMs` | |
| `f` (flight) | `timeline.flightStartMs` = contact + strike hit-stop + impact frame | |
| `i` (impact) | `timeline.impactAtMs` (= `GOAL_ANIMATIONS` contract) | |
| `iEnd` | `impactAtMs` + the active impact hit-stop (RM-capped at 83 ms) | Read it from the same code path `computeAnimClockMs` uses. Do not re-derive it from `freezeFrameMs` by hand. |
| `post` | Goal: `celebrationPlan.startMs`. Miss: `impactAtMs + impactRecoveryMs` | Replaces the lab's `i + 350` / `iEnd`. |
| new `cut` | `timeline.camera.reactionCutAtMs` | Squad legs that must land before the cut back to wide. |

Hit-stop freezing uses the production `animClockMs` (the squad samples `animClockMs`, not wall time), so the squad freezes with the striker and keeper.

### 4.3 Ball track and crossing times

`ballTrack.sampleBallTrack(timeline, ms)` concatenates the existing production samplers:
1. Approach (`sampleBallApproach`, including `via`, `approachFromBallStart`).
2. Flight (`sampleBallFlight`, warped).
3. After-impact (`sampleBallAfterImpact`, including `rebound.via` and `hideAtEnd`).

Flight sampling on the hybrid path goes through `sampleHybridBallFlight` (D2a: lateral-only curl override for the clips in `HYBRID_CURL_OVERRIDES`, today #7; y/z, endpoints and times are production values, so crossing times are unchanged). The pre-contact approach goes through `sampleHybridBallApproach` (D2b: teammate pass-in for the clips in `HYBRID_APPROACH_OVERRIDES`, #9 and the S7 lab revision of #6). The flight sampler and C12 events remain unchanged for both.

**S7 lab review, 22 Dec 2026.** #6 shows the ball at the right winger’s boot from 0 ms. The unmirrored pass poses release it leftward at 200 ms from (1.38, 0.11, 11.13) m. The arc peaks at 2.24 m and descends to the original header at (−0.85, 1.05, 11.2) m at 600 ms. The clean diving pose replaces the orange smear from 550 ms until contact to keep the ball visible. The passer runs in and raises his arms after the goal. Legacy keeps its off-frame delivery.

Crossing times reuse `findBallCrossingMs` per monotonic segment. Reactions trigger on the first crossing of the actor's depth by the flight segment. Clearance sweeps cover **all** segments, including:
- `miss_hit_the_woodwork` rebound to (−18, 9)
- `tap_in_rebound_poach` parry
- the cross approaches of #1, #6, #11

### 4.4 Lab specs re-authored, not shifted

The lab T3/T4 layouts sit at lab depths (ball 27.65 / 35.4). They are re-authored at production depth with two tools:
- **Screen-preserving remap (seed only):** for a camera change `(f, camZ) → (f', camZ')` with the goal fixed at z 0, the remap `z' = (f'/f) · z` keeps every ground point's screen row and size identical, because `s_g` is preserved. T3: factor 0.757. T4: factor 0.832.
  - Use it to seed **unregulated** positions (open-play squad, markers).
- **Regulated distances are authored explicitly:** the wall stays 9.15 m from the ball (production `t3_free_kick_wall` at z 11.35). Penalty-setup players stay ≥ 9.15 m from the spot and outside the box. Do not remap these.
  - Consequence (MEASURED, T3): the wall draws at ~61 px instead of the lab's ~70 px, and its feet move up ~15 px. The lab re-check (S6) covers it.

### 4.5 Constraints enforced by tests

Each clip runs on both rigs with normal motion, reduced motion holding wide, and reduced motion using the alternate cut. The policy has no effect with normal motion. Framing is sampled at 60 Hz plus exact beat boundaries. C4 uses a separate 1 ms sweep.

**Approved exceptions** are per clip. `framingExceptions` stores C1 `maxPx` by rig. `pinnedDeviations` stores the constraint, target, optional rig, maximum and reason. The harness also checks the ordinary limits on the remaining actors.

- C1 for #9 allows only `gimmick_defender_2` up to 9.0 px before the slide (both rigs).
- C2 targets `wall` (#7) and `closing_pair` (#9) cap inclusive coverage with `max.t0` and `max.meanPostKick` as fractions. The rest of the cast stays under Q13. A `striker` pin can name a single `rig` and defaults omitted limits to Q13. #8 retired its bear pin after reframing (Q13b).
- C3 for #9 measures `closing_pair` separately, including its slider. `max.overlapPx` is 8.32. All other actors retain the zero-overlap limit.
- C7 for #7 caps total icons with `gimmick_icons` and `max.count` of 6. The squad limit stays 3.

**Owner approved — S7 C1 only (22 Dec 2026).** #4–#6 retain 55.5 px/m at the plant. Four squad players remain inside the phone crop with the scorer and keeper. The harness checks each named `wideSupport` box including motion and shake on every tick in its side lane (left x 0–184, right x 456–640, both y 160–356). No icons, passer or near-miss actor qualify. Caps below are maximum PAR overflow in px (human / bear), rounded up to tenths. C2–C12 keep their thresholds. These clips are live (owner approved 2026-12-22).

| Clip | Left full-back | Left runner | Right wing |
| --- | --- | --- | --- |
| #4 | `t2d_cover` 81.4 / 82.4 | `t2d_forward` 151.2 / 152.5 | `t2d_overlap` 132.1 / 130.1 |
| #5 | `t2f_screen` 84.2 / 80.2 | `t2f_forward` 156.8 / 151.8 | `t2f_wide` 127.8 / 131.8 |
| #6 | `t2h_marker` 82.5 / 82.5 | `t2h_near` 167.6 / 167.6 | `t2h_late` 145.6 / 145.6 |

**Owner approved — S8 (22–23 Dec 2026).** Same `wideSupport` rule for #1 and #2, same caps for both rigs (px): #1 `t1b_press` 88.3, `t1b_overlap` 168.4, `t1b_cover` 87.7, `t1b_marker` 174.0; #2 `t1p_sweep` 78.8, `t1p_chaser` 164.7, `t1p_press` 87.6, `t1p_wing` 178.4. #3 needs none, all four men stay in the phone crop; it has the C2 `striker` pin of Q13d.

| ID | Constraint | Threshold | Source |
| --- | --- | --- | --- |
| **C1** | PAR / phone-safe containment: every drawn actor box (renderer-exact size, including squash, lift, icons, camera punch + shake shift) inside `STAGE_PROTECTED_RECT` on **wide-shot and post-cut ticks**. During a dolly, actors may leave only through a canvas edge as a fly-past: no mid-frame pop, culled only by the C5 cull rule. **Exception, T4 thunderbastard only (#10):** full squad containment through its dolly too, because that is what the owner approved. | 0 px overflow, except `framingExceptions` (measured magnitude, ≤ value) | Lab §0m: 12/12 players, worst margin 2 px. Note: the lab's `checkHybridFraming` skips actors in the dolly window and checks only goal/ball/keeper there, so squad containment during a dolly was shown only for the 6 m T4 push. The long T5 (≈ 59 → 16 m) and miss dollies fly through the squad by design. |
| **C1b** | Goal frame (3 px stroke + outline), ball, keeper inside the PAR, including during the dolly | 0 px | Lab `dollyOverflowPx` |
| **C1c** | `offFrame` actors never drawn. No actor partially exits the canvas edge unless declared | 0 | New |
| **C2** | Keeper sightline: goal-mouth occlusion by squad/wall/striker boxes | t0 ≤ 12.8 % and mean post-kick ≤ 21.5 % (lab's *old* layout values, as a ceiling); target lab's new 9.1 % / 18.2 %. **Q13 approved** | Lab §0m measured |
| **C3** | Target-corner sightline: no actor box overlaps the impact point ± ball radius ± net-ring box from `impact − 150 ms` to clip end | 0 px | Lab §0m: 0 px (old 7 px × 28 ticks) |
| **C4** | No ball–body collision: 1 ms sweep of the ball sphere (r 0.11 m) vs pose body volumes (`npcBodyVolumes`, measured on b68 art) over approach + flight + rebound | gap ≥ 0.10 m for all actors; the `nearMiss` actor ∈ [0.15, 0.30] m | Lab: 0.206 m near miss, others ≥ 0.475 m |
| **C5** | LOD buckets: bucket = nearest-log vs **measured opaque height** (b14 14, b20 19, b30 27, b44 39, b68 60, b96 84 px); NPC draw scale ∈ [0.80, 1.25]; keeper never > 1.10 (uses small buckets below b30); hysteresis ≥ 0.08 log-error or 300 ms; no swap during hit-stop; drawn height = true height ± 1 px (+ squash) | as stated | Lab rule; atlas MEASURED |
| **C6** | No-mirror rule for rear art and numbers: any actor with `rearView` → sprite `scale.x > 0` and texture key without mirror; number overlay never mirrored | 0 violations, asserted on the **Pixi sprite** (renderer test with a stub texture factory) and on the sample | PRD §5.1a, lab §0m/0n |
| **C7** | Budget: humans drawn (squad + wall + gimmick humans + referee) ≤ 14; fixed-size actors ≤ 8; icons visible ≤ 3 | as stated | Lab `HYBRID_MAX_NPCS_PER_CLIP = 14` |
| **C8** | Determinism: same clip + rig + seed + RM → identical sample hash at 10 fixed ticks | equal | PRD §5.1a determinism |
| **C9** | Depth order: painter's key = depth key (z cm, ball +10, icon +15); ball never hidden behind a figure at equal depth | | Lab `hybridDepthKey` |
| **C10** | Icon non-overlap during the dolly and wide shots | `dollyIconsOverlap = false` | Lab |
| **C11** | Reactions after the crossing: no `turn`/`duck` before `crossMs − 70 ms`; flinch window `[−34, +120]` ms | as stated | Lab `FLINCH_*` |
| **C12** | Event parity with the legacy director (contact/impact/complete/touch/stage_cue times) | identical | §1.5 |

### 4.6 Shirt-number layer hook (PRD §5.1a, allocator is PB06)

```ts
interface ShirtNumberSource {                    // PB06 implements the real allocator
  numbersFor(input: {
    clip: GoalAnimationId; seed: number;
    strikerNumber: number | null; keeperNumber: number | null;
    mates: readonly string[]; rivals: readonly string[];     // actor ids in spec order
  }): ReadonlyMap<string, number | null>;
}
interface ShirtNumberGlyphs {                     // PB06: 3×5 mini font b44–b68, full digits b96
  glyphFor(bucket: KeeperSizeBucket, n: number): PixelBuffer | null;   // null = no number at this bucket
}
```

- PB05c ships `PlaceholderNumberSource`. It returns the spec's placeholder numbers by `numberSlot`, so the lab composition is preserved.
  - It must skip the equipped skin's `jerseyNumber` for teammates.
  - The two shipped rigs are #10. The lab's T4 winger is #7, which would collide with a future Ronaldo-homage #7 skin. Avoiding that collision for every skin is the reason the hook takes the skin number as input.
- PB05c ships `B96OnlyGlyphs`, matching lab behaviour: digits only at b96, 2 px strokes.
- **Native-scale overlay:** the number is a separate child sprite drawn at scale 1 (never resampled), positioned on the resampled torso's back-panel anchor and never mirrored. This is how D5 coexists with PRD §5.1a. The body may be resampled; the digits never are. Faces follow the same rule from b44 up.
- Tests in PB05c:
  - The overlay is never mirrored (C6).
  - No digits at b14–b68 (current glyph set).
  - Placeholder teammates never equal the equipped skin's number for both shipped rigs.
  - Rivals are unique within their team per clip.
- PB06 swaps in the real source and glyph set, and adds the full uniqueness test over every roster number (PB07 acceptance).

---

## 5. Pending production fixes

### 5.1 NPC LOD bucket bug in production (verified, with a correction)

- **Correction:** the "×1.8 double scale" in the handoff and the PoC spec §0 lived in the deleted lab Prototype A controller. Production `resolveStableNpcBucket` (`stadiumStageController.ts:2805`) uses `selectKeeperSizeBucket(scale · 1.8/1.9)`, which is not double-scaled.
- **What production actually does (MEASURED, sweep of true NPC heights 10–130 px).** Item 1 is a real defect. Items 2 and 3 are PB05b design choices (bucket-snapped 1:1 draw, depth cull) that the hybrid LOD rule changes. Item 4 follows from 2.
  1. **Nominal vs real art height (defect).** Buckets are chosen by comparing the true height with the *label* (14/20/30/44/68/96). The opaque art is 14/19/27/39/60/84 px, 0.875–1.0× the label. b30–b96 are measured on the keeper atlas bbox, which the NPC art matches (lab test). b14/b20 are keeper-derived: the rear-view table lists 12/18 px for `def_ready`.
  2. **Drawn 1:1** (`sprite.scale.set(±1, 1)`, design choice), so the on-screen size is quantised to the bucket.
     - Size error: **−35 % to +40 %**.
     - Each swap pops by up to **+54 %**: b44 (39 px) → b68 (60 px) at a true height of 54.75 px.
     - Swaps occur at true heights 16.75, 24.5, 36.5, 54.75 and 81 px. In a dolly every NPC crosses several of them.
  3. **Hard cull at depth < 6.5 m or > 66.9 m (design choice).** NPCs pop out instead of flying past the camera.
  4. Shadows use `keeperShadows.byBucket[bucket]`, so they inherit the quantisation.
- **Fix (slice S2, ships before the hybrid director). Gated on Q6 / D5**, because it changes the live game:
  - **D5 accepted (resampling):** use `perspectiveLod` from S1 in the current controller. That means bucket by measured height, sprite `width`/`height` = perspective-true rounded rect, the lab cull rule, and shadows scaled by the same draw scale. S2 starts with a failing test asserting C5 (|drawn − true| ≤ 1 px, draw scale ∈ [0.80, 1.25]) against the current resolver path, so the repro is recorded before the fix.
  - **D5 rejected (no resampling):** bucket by measured opaque height (fixes item 1) with hysteresis, keep the 1:1 draw, and adopt the lab cull rule. The failing test then asserts bucket choice by measured height (|ln(art/true)| minimal) and that swaps are not reversed within 300 ms. Pops get smaller (no nominal bias) but remain.
- The production keeper's use of b14/b20 on T4/T5 is **not** a bug: `resolveKeeperFrameForBucket` maps the missing frames (`ready_1`, `save_stretch_*`, `parry*`, `smother_*`) inside their orientation class.

### 5.2 PB05a PAR adjustments

The handoff made these conditional on adopting the hybrid `camY`. With the default idle camera unchanged (§2.4):

| Item | Change |
| --- | --- |
| `STAGE_PROTECTED_RECT` (184–456 × 160–356) | **None.** All hybrid presets are validated against it (C1). |
| `STAGE_ANSWERING_RECT`, anchors `y160…y356`, `computeStageCoverFit`, `fitStageCover.test.ts` | **None** (idle camera unchanged). Add a regression test that the idle crossbar/goal-line rows stay 183/222. |
| `STAGE_GIMMICK_SAFE_RECT` | Behind-goal gimmick actors (cameraman, photographers, pigeons, drone) keep GSR. **On-pitch humans must satisfy the PAR** (stricter than today, matching the lab). |
| Banner heights / p2–p3 constraints | **None.** The banner rule is computed on the PAR. |
| `HORIZON_Y` hard-codes (§1.3) | Required: the pitch sprite moves to `cam.horizonY`, and the pitch buffer grows to cover the smallest preset horizon (SEED 137). |
| Backdrop | Anchor to the projected ad-board row (§1.3). Sky fill above the PNG for tall-lens presets. |
| If the owner later wants hybrid composition in the lobby too | That re-derives the APR and anchors (PoC spec D7). Out of PB05c, TBD. |

### 5.3 Bear skin path (teammates stay human in the striker's kit)

| Item | Requirement |
| --- | --- |
| Rig detection | `isBearRig(state.equippedRig)` → `StrikerRigKind` "bear" → bear atlas, bear face stamps (`isBear`), bear shadow, per-rig `camX` from the re-run framing solver (bear's wider band, PB05b §0f). |
| Teammate kit | `NpcKitOverride.primaryHex = equippedRig.jerseyPrimaryHex` (never hard-coded red). `shortsHex` stays default until PB06 kit layers. Teammates are **always human**, also for `animal_jersey`, `team_entity` and `mascot_player_jersey` skins. |
| Kit clash guard (new) | If the striker kit's hue/lightness is within a threshold of the rival slate kit or the keeper kit, rivals switch to an alternate kit. **Implemented and approved 22 Dec 2026:** `hybrid/rivalKit.ts` always replaces slate with the first of red / yellow / blue at least 0.22 OKLab away from every team shirt colour. The keeper stays teal; a teal skin against the keeper is still open. |
| `SET_SKIN` lifecycle | Hybrid caches are keyed by rig + kit hex. `SET_SKIN` mid-clip or while paused rebuilds striker and teammate textures without `Texture.EMPTY` frames. Extend `bearVisibilityFixes.test.ts` to the hybrid director. |
| Celebration mirroring | Front-facing frames are never mirrored (existing rule). The rear-art no-mirror rule (C6) is independent of the striker. |
| Browser path | Equip Bear via the **Locker Room**. Handoff §0 line 238 records that a localStorage injection failed earlier. QA all 18 clips with Bear, including teammates in the bear's kit colour. |

---

## 6. Performance budget and PB06 plug-in points

### 6.1 Budget (target: 60 FPS on a mid-range phone, device TBD — Q11)

| Item | Budget | Basis |
| --- | --- | --- |
| Frame | 16.7 ms total. Stage `apply()` (sample + sprite writes) target ≤ 4 ms on the reference phone | **TBD**: no device profile exists yet (PB05 device test still open). Measure in S11 with the Performance panel at 4× CPU throttle as a desktop proxy, then on the device. |
| Human NPCs drawn | ≤ 14 per clip (C7) | Lab budget; max simultaneous MEASURED 13 (T3) / 12 (T4) |
| Fixed-size actors | ≤ 8 (5 pigeons + drone + cat, worst case) | `t4_pigeons_flash` |
| Sprite pools | on-pitch humans 16, behind-goal 8, icons 8, shadows 24 | Budget + headroom; replaces `MAX_GIMMICK_ACTORS = 8` for on-pitch humans |
| NPC texture keys per clip per skin | ≤ 128 (cap); MEASURED lab key counts **73–76 (T3), 70–101 (T4)** | Key = pose × bucket × tone × squash × face × mirror × kit × facing × hair × number |
| NPC texture memory | ≤ 8 MB GPU per active clip (**TBD**, verify on device) | Upper bound if every key were 128×128 RGBA: 101 × 64 KB ≈ 6.5 MB; real crops are smaller |
| Batching | Pack each clip's NPC textures into ≤ 2 atlas pages (1024×1024) at prewarm → ≤ 16 texture sources per batch | pixijs skill: batches break above `maxBatchableTextures` (typically 16) |
| Prewarm | Build all keys for the next clip during `reveal_awaiting_impact` in ≤ 2 ms idle chunks (lab `prewarmSquad` pattern). Upload with `renderer.prepare` (`import "pixi.js/prepare"`) to avoid first-render hitches | Lab prewarm; pixijs performance |
| Eviction | LRU by clip; evict the previous clip's pages after the epilogue, spread over frames (≤ 5 destroys/frame) | pixijs teardown guidance |
| Pitch buffer | CPU scanline redraw only when the camera changed this tick (static presets redraw once) | Production already flushes the pitch per frame; dolly clips redraw every tick |
| WebGL contexts | 1 (the stage). Lab tab mounts 1 Pixi app at a time | Lab currently 0 WebGL in hybrid |

### 6.2 How the 4 skin categories plug in (PB06, not implemented here)

- **Striker:** the hybrid renderer asks a `StrikerAppearance` for each frame (today: Option A atlas + recolor + back-number decal from `ModularSpriteRigSpec`). PB06's layered rig (body / head-mascot / jersey / number / fx) replaces the provider. No camera or squad code changes.
- **Teammates:** `TeamKit` is derived from the skin, a strict subset (primary, secondary, shorts, sock, pattern id) that `npcSpriteFactory` paints on **human** NPCs. PB05c passes only `primaryHex`.
- **Rivals:** kit chosen by the clash guard (§5.3).
- **Numbers:** `ShirtNumberSource` + `ShirtNumberGlyphs` (§4.6).
- **Signature celebrations:** already routed by `celebrationPlan` (`SignatureCelebrationRegistry`). The hybrid director only consumes `CelebrationSample`.
- **Ranked integrity is untouched:** skins are cosmetic in the stage. No gameplay value flows through any of these hooks.

---

## 7. Implementation slices

### 7.1 Slices

PM model assignment follows `.agent/rules.md` §9:
- **Design** → Claude Opus 5.6 (`claudeAgent/claude-opus-5-6`)
- **Complex engine** (PixiJS, camera, core state) → `antigravity/gemini-4-neon`
- **Easy engineering** (adapters, tests, config) → `codex/gpt-6.2-sol` (medium/high)
- **Very easy** → Sonnet / `codex` low

| Slice | Content | Kind | Suggested owner | Acceptance (all: typecheck, lint 0 warnings, full test suite ≥ 940 + new) |
| --- | --- | --- | --- | --- |
| **S0** Guard rails | ESLint ban on `src/prototypes/**` from production. Boundary test. Pure-module-in-node test. Golden event list per clip (C12 baseline), built from the **pure sources**, not a headless Pixi run: timeline `contactTimeMs`/`impactAtMs`/`durationMs`, `touchesMs`, `sampleGimmicks` cue keys, `sampleGenericCelebration` cue keys. Record baseline 940. | engine/config | codex medium | Lint fails on a deliberate bad import (then removed). Golden list covers 18 clips × 2 rigs × RM. |
| **S1** Extract shared pure modules | Move per §1.2 into `src/engine/stage/hybrid/`. Lab rewired to import them. No behaviour change. | engine refactor | gemini-neon (or codex high) | Existing `hybridBackViewPoc` and `hybridSquad` tests pass unchanged (moved, not edited). Hash of the pure `sampleHybrid` + `sampleHybridSquad` outputs at 10 fixed ticks per clip unchanged before/after. jsdom has no 2D canvas, so no canvas hash in vitest. Plus a browser screenshot comparison of the lab at the same ticks. |
| **S2** Production NPC LOD fix (**gated on Q6/D5**) | §5.1, starting with its failing test, in the variant D5 selects. Applies to the **legacy** director (ships independently). | engine (PixiJS) | gemini-neon | §5.1 test green. 9 gimmick clips browser-checked at 1280×800 and 390×844: no nominal-bias pops (D5 rejected) or no size pops (D5 accepted) during dollies, 0 console errors. |
| **S3** Clip spec model + ball track + constraint harness | `types`, `squadTypes`, `ballTrack`, `ballClearance`, `squadSampler` on production anchors; C1–C12 harness runnable per clip. T3 curler + T4 thunder specs re-authored at production depth (§4.4). | engine/logic | gemini-neon | Harness green for #7 and #10 (both rigs, RM, both RM policies). Near miss #10 ∈ [0.15, 0.30] m. Sweep covers the rebound for #10. |
| **S4** Camera presets ×18 + framing solver | `cameraPresets.ts` from §2.3 seeds; `contactBallStart` and framing solver take presets; per-rig `camX`; RM policy switch; idle unchanged test (183/222). | engine (camera) | gemini-neon | C1b green for all 18 clips (goal/ball/keeper, wide + dolly). Measured goal px within ±2 px of the table, or the table is updated with the reason. |
| **S5** Pixi hybrid renderer + director + lab tab | `hybridRenderer`, `hybridDirector`, `fxSprites`, `faceOverlay`, `debugOverlay`, number hook (placeholder); variable-horizon pitch buffer + clipped markings; backdrop anchoring; `ClipDirector` seam with an empty `HYBRID_CLIPS`; "Hybrid Production" lab tab for all 18 clips. | **frontend-heavy** (PixiJS + lab UI) | gemini-neon (renderer), codex high (lab tab UI) | C6 on Pixi sprites. Event parity C12 for #7/#10 under `?debug=1&hybrid=all`. Lab tab: 18 clips × human/bear, 0 console errors, 0 WebGL leaks after 20 tab switches. |
| **S6** Wave A: T3 ×3 + T4 ×3 | Specs #8, #9, #11, #12 with gimmicks and celebrations. #7 and #10–12 are live. #8 and #9 await owner review of the raised #8 camera. | engine + visual | gemini-neon; Opus for visual review notes | C1–C12 green for 6 clips. Record approval per clip and complete browser QA §7.3. |
| **S7** Wave B: T2 ×3 + misses ×3 | Specs #4–#6, #16–#18 (penalty per Q8); outcome-aware post beats | engine + visual | gemini-neon (codex for specs/tests) | Same as S6 for 6 clips. |
| **S8** Wave C: T1 ×3 | Production lens with tracking + hero cheat; scramble/breakaway specs; derived shooter for #2 | engine + visual | gemini-neon | Same; walk-in goal ≤ PAR with 0 px overflow, or a declared exception. |
| **S9** Wave D: T5 ×3 | Long dollies; keeper small-bucket path; NPC b14/b20 set; `t5_off_his_line` / `t5_wind_blast` / cat on the hybrid path | engine + visual | gemini-neon | Same; every T5 pose builds at b14/b20 (test). |
| **S10** Bear path + kit clash + SET_SKIN | §5.3 | engine + frontend QA | codex high (tests), gemini-neon (lifecycle) | Extended `bearVisibilityFixes` green on hybrid; Locker Room browser QA: Bear on all 18 clips. |
| **S11** Performance pass | Atlas pages, prewarm + `prepare`, LRU, pool sizes; profile | engine perf | gemini-neon; Sonnet for profiling runs | ≤ 128 keys/clip test. Profile notes recorded (desktop 4× throttle + device). 60 FPS on the reference phone or a filed gap. |
| **S12** Cutover + deletion | Remove `LegacyBackViewDirector` and dead apply paths, lab Canvas2D hybrid controller, `abSolver`, `hybridChoreography`, `ChunkyRig` use by hybrid, lab-only constants; update `.agent/` and PRD §4.3 (if D3) | engine cleanup + docs | codex high | `rg "prototypes/animation-lab" src/engine src/components` empty. Full suite green. Final browser QA. |

S2 (once Q6 is answered) and S3 can run in parallel after S1. D1–D4 and D6 must be answered before S3/S4 author clip data. S4 depends on S3 (ball track). S5 depends on S1 + S4. Waves depend on S5. S10 can run alongside S6.

### 7.2 Phase-end rule

PB05c is a Phase 1 extension. After S12 the PM runs the rules §9.7 3-agent bug search (once for PB05c, not per slice) before Phase 2.

### 7.3 Browser QA checklist (each wave + final; desktop 1280×800 and phone 390×844, Chrome; real device when available)

1. `/?debug=1` → debug drawer → play each clip in the wave, human and Bear (Bear equipped through the Locker Room).
2. Phone crop (debug overlay boxes):
   - Goal frame, ball and keeper stay inside the PAR guides for the whole clip.
   - Every on-pitch player stays inside on wide and post-cut shots (whole clip for #10).
   - During other dollies, players leave only through a canvas edge.
3. Distance read: T1 → T5 goal mouth visibly shrinks; pitch stripes are continuous at every dolly position (no single green slab, regression of handoff §0i).
4. Rear art: teammates facing the goal show backs (hair, nape, number at b96) in the striker's kit; rivals turned to watch show rear art in slate; no mirrored numbers.
5. Near miss (#10): the centre-back flinches 2 ticks early, ducks, shock icon, then turns; the ball visibly misses.
6. No NPC size pops during dollies; nobody vanishes before reaching the canvas edge.
7. Faces: striker focus/grit/wide/grin by beat; keeper/NPC faces only from b44 up; none on rear art.
8. Gimmicks of the wave play as in PB05b (wall hop, LED text, pigeons/photographer flash, drone, keeper drink/panic, referee blast, cat when forced).
9. Celebrations: tier mapping unchanged; teammates celebrate, rivals slump (inverted on misses); smash zoom on T4; skip to next prompt kills the epilogue instantly.
10. Reduced motion (OS setting): camera follows the chosen RM policy; no bob/hop loops; hit-stops ≤ 83 ms.
11. HUD: score/pips release exactly on `STAGE_IMPACT`; MatchDock collapse/fade unchanged; `RevealPill` timing unchanged.
12. Christmas theme toggle: backdrop anchoring and markings correct on the snow pitch.
13. Console: 0 errors/warnings; DevTools Performance (4× CPU throttle): no long frames > 16.7 ms during clips after the first prewarm; record the worst frame.
14. Tab-switch / pause (`SET_PAUSED`) mid-clip and resume: no frozen or empty sprites.

---

## 8. Risks

| Risk | Impact | Mitigation |
| --- | --- | --- |
| D1 changes the approved look's intermediate ground (wall ~61 px vs ~70 px, markings nearer) | Owner may feel T3/T4 "changed" | Screen-preserving lens solve (§2.1), lab re-check in S6 before rollout |
| Non-integer nearest resampling shimmers on moving NPCs | "Mixels" complaint (PRD F02) | Draw scale bounded to [0.80, 1.25]; numbers/faces native; owner decision D5; fall back to bucket-snapped size per clip if rejected |
| T1 hero cheat (×1.2, more if static) | Striker looks oversized next to keeper | Keep production tracking; owner decision Q7 |
| T5 wide keeper 14–15 px | Keeper unreadable before the dolly | Small-bucket frames + the dolly brings it to ≥ b44 by impact (check in S9) |
| Pitch buffer CPU redraw every tick on dolly clips | Frame time on phones | Redraw only on camera change; measure in S11 |
| Many small NPC textures | Draw calls / memory | Atlas pages, key cap, LRU (§6.1) |
| Event drift between legacy and hybrid directors | HUD score release or audio off-beat | C12 golden parity test |
| Scope (18 clips) | Long tail of framing exceptions | Waves gated by owner approval; exception allow-list with measured magnitudes |
| Unrelated uncommitted work in the tree (trivia) | Accidental edits or commits | Slices touch only their files; never stage `.agent/`/`tests/server/` changes from others |
| PRD §4.3 still says 6-man linked wall for T4 | Spec/PRD conflict | D3 owner confirmation, then a PRD text update in S12 |

---

## 9. Open questions for the owner

1. **Distances (D1):** use the production/PRD distances (T3 21 m, T4 29.5 m) while keeping the approved screen composition, or adopt the lab distances (27.65 m / 35.4 m, which makes T4 a "35-yard" shot)? Recommended: production.
2. **T4 gimmick (D3):** confirm open play replaces the 6-man linked wall in PRD §4.3. Should the rival manager's hands-on-head cameo return (hidden in the lab) if it fits the PAR?
3. **Timing and ball path (D2):** keep production beats (T3 impact 1150 ms, T4 1000 ms, T4 bar-down + rebound), or move to the lab's (990/827 ms, T4 top-right corner)? Recommended: production.
4. **Celebrations (D4):** keep PRD §4.4 (T3 knee slide, T4 backflip/roar + smash zoom), or adopt the lab's T3 airplane / T4 strut? Recommended: PRD.
5. **Reduced motion (D6)** was resolved as `hold_wide` in §0a.
6. **Resampling (D5):** accept 0.80–1.25× nearest resampling of NPC bodies (as seen in the lab) as a declared exception to "no mixels", with numbers and faces always native?
7. **T1 hero cheat:** OK to keep the production lens (striker 1.2× true size) with camera tracking during the run-up? A perspective-true tap-in is geometrically impossible with the goal inside the phone crop (§2.1).
8. **Penalty-Spot Finesse:** stage it as a penalty kick (players outside the box/arc), or as open play from the spot?
9. **Backdrop:** keep the production 640×176 PNG stands (anchored to the projected ad boards, needed for Christmas), or port the lab's procedural stands?
10. **Idle → clip transition:** hard cut (current behaviour), or a ~200 ms lens blend?
11. **Reference phone for 60 FPS:** which device is "mid-range" for sign-off? (PB05 physical-device test is still open.)
12. **Near misses** for #4 and #12 were approved in §0a.
13. **Keeper sightline thresholds (C2):** accept the lab's measured values (t0 ≤ 9.1 %, mean post-kick ≤ 18.2 %) as the bar, or the looser old-layout ceiling (12.8 % / 21.5 %)?

---

## Appendix A: Ready-to-paste PB05c entry for `.agent/implementationPhases.md` (not applied; PM to paste)

```markdown
### `PB05c` — Migrasi Hybrid Back-View ke 18 Klip Produksi
- **Status:** `planned`
- **Dependency:** `PB05a`, `PB05b`, approval visual Hybrid Back-View di `/animation-lab` (§0h–§0o), keputusan pengguna D1–D6 di `docs/pb05c-hybrid-production-migration-spec.md` §0/§9.
- **Skill Prioritas:** `pixijs`, `camera-systems`, `game-feel`, `codixel`, `pixelcore`, `test-driven-development`, `chrome-browser`.
- **Deliverable:** modul bersama `src/engine/stage/hybrid/*` (preset kamera 18 klip, LOD perspektif, marking ter-clip near-plane, spesifikasi squad per klip berbasis data, ball track + sweep clearance, hook layer nomor punggung), renderer PixiJS hybrid di balik `ClipDirector` dengan rollout per klip, perbaikan bug LOD NPC produksi (ukuran terkuantisasi −35 %…+40 %, lompatan swap +54 %, cull 6,5 m), jalur skin Beruang + rekan setim manusia ber-kit striker, tab lab "Hybrid Production", lalu penghapusan pipeline lama.
- **Verifikasi target:** constraint C1–C12 per klip × rig × RM, paritas event dengan director lama, `pnpm typecheck`/`lint`/`test`/`build`, QA browser §7.3 per wave dengan approval pengguna, profil 60 FPS di HP referensi.
```

## Appendix B: Measurement method (reproducible)

The MEASURED values come from a throwaway vitest file run against the real modules. It used `getBackViewTimeline(id, rig)`, `projectPitch`, `selectKeeperSizeBucket`, `GIMMICK_BY_ANIMATION`, `GENERIC_CELEBRATION_BY_ANIMATION`, the lab's `selectHybridArtBucket` / `sampleHybrid`, and `atlas-manifest.json` bounding boxes. The files lived in the session scratchpad and are not part of the repo. S3/S4 should turn the same computations into permanent tests (`cameraPresets.test.ts`, `perspectiveLod.test.ts`) so the tables in §2.3 and §5.1 are pinned by CI.

Raw production values (human rig unless noted, camera = production f 400 / camY 2.9 / horizon 176 at clip start):

| Clip | contact z / x | strikerStart z | camZ0 | framingCamX (human / bear) | goal px (bar row / line row) | keeper bucket (true px) | contact / flight / impact / duration ms |
| --- | --- | ---: | ---: | --- | --- | --- | --- |
| tap_in_back_post | 3.5 / 1.15 | 6.10 | 13.80 | 0 | 212 (189 / 260) | b68 (56.9) | 500 / 500 / 700 / 1800 |
| tap_in_rebound_poach | 3.2 / −1.1 | 5.03 | 12.73 | 0 | 230 (190 / 267) | b68 (62.0) | 833 / 833 / 1033 / 1800 |
| tap_in_goal_line_walk_in | 0.85 / 0.75 | 3.29 | 10.99 | 0 | 266 (193 / 282) | b68 (72.6) | 1100 / 1100 / 1300 / 1900 |
| inside_box_near_post_drive | 11.6 / 0.75 | 11.84 | 19.54 | 0.6 / −1.0 | 150 (185 / 235) | b44 (39.5) | 450 / 450 / 650 / 2000 |
| inside_box_penalty_finesse | 11.5 / −0.8 | 12.49 | 20.19 | −0.45 / −1.0 | 145 (185 / 233) | b44 (38.2) | 500 / 500 / 800 / 2000 |
| inside_box_acrobatic_header_chip | 11.7 / −0.9 | 14.23 | 21.93 | 0 | 134 (184 / 229) | b30 (35.0) | 600 / 650 / 850 / 2100 |
| outside_box_top_bins_curler | 21 / −1.4 | 21.85 | 29.55 | −0.05 | 99 (182 / 215) | b30 (25.7) | 550 / 600 / 1150 / 2300 |
| outside_box_dipping_knuckleball | 21 / 1.4 | 22.12 | 29.82 | 0 | 98 (182 / 215) | b30 (25.5) | 550 / 600 / 1200 / 2300 |
| outside_box_edge_half_volley | 21 / −1.2 | 21.83 | 29.53 | 0 | 100 (182 / 215) | b30 (25.8) | 800 / 850 / 1300 / 2400 |
| screamer_30_yard_thunderbastard | 29.5 / −0.9 | 33.35 | 41.05 | 0 | 72 (180 / 204) | b20 (18.4) | 700 / 750 / 1000 / 2700 |
| screamer_bicycle_scorpion_kick | 29.6 / −0.8 | 29.60 | 37.30 | 0 | 78 (181 / 207) | b20 (20.3) | 800 / 933 / 1133 / 2800 |
| screamer_banana_trivela_rocket | 29.8 / −3.3 | 30.75 | 38.45 | −0.9 | 76 (181 / 206) | b20 (19.7) | 650 / 700 / 1250 / 2700 |
| half_field_center_circle_lob | 51.5 / −1.1 | 52.49 | 60.19 | 0 | 48 (179 / 195) | b14 (13.3, keeper z 4.5) | 500 / 567 / 2067 / 3400 |
| half_field_halfway_meteor_strike | 51.6 / −1.3 | 52.20 | 59.90 | 0 | 48 (179 / 195) | b14 (12.5) | 600 / 667 / 1867 / 3500 |
| half_field_no_look_rabona_wonder | 51.4 / 1.3 | 51.81 | 59.51 | 0 | 50 (179 / 195) | b14 (12.6) | 700 / 767 / 2267 / 3500 |
| miss_fingertip_save | 17.5 / −1.2 | 19.09 | 26.79 | 0 | 110 (183 / 219) | b30 (28.5) | 400 / 400 / 700 / 1700 |
| miss_hit_the_woodwork | 17.5 / 1.3 | 17.59 | 25.29 | 0 | 116 (183 / 222) | b30 (30.2) | 400 / 400 / 620 / 1700 |
| miss_skied_over_the_bar | 17.5 / −1.1 | 19.00 | 26.70 | 0 | 110 (183 / 219) | b30 (28.6) | 400 / 400 / 1000 / 1700 |

Lab clip facts (MEASURED from `abClock.ts`, `abSolver.ts`, `hybridFraming.ts`, `hybridSquadLayout.ts`):
- **T3 (`ab_curler_wall`):** lead 420 + contact hit-stop 50 + flight 520 → impact 990 ms; duration 2400 ms. Wide camera camX 0, camY 3.3, camZ 43.75, f 952, horizon 147.
- **T4 (`ab_thunder_linked`):** lead 460 + 67 + 300 → impact 827 ms; duration 2700 ms. Wide camera camY 3.05, camZ 44.0, f 506, horizon 156. Dolly end camX 0.45, camY 2.7, camZ 38.0, f 640, horizon 160. Reaction cut i + 350 ms.
- **Squads:** T3 = wall 4 + Excluder + 4 rivals + 4 mates (13). T4 = 7 rivals + 5 mates (12). Near miss `t4_cb_right` 0.206 m (handoff §0m).

# PB05b Spec: Cohesive Pixel-Arcade Motion, Rare-Goal NPC Gimmicks & Generic Tiered Celebrations

> Phase 1 extension. Depends on `PB04` (Option A Back-View stage, 18 clips), `PB05a` (full-screen stage + floating prompt). Feeds `PB06` (modular rig + Signature Celebration hook) and `PB07` (per-skin signatures).
> Contract: `.agent/PRD.md` v1.2 §3.1 (pixel-arcade motion cohesion), §4.2 (15 + 3 clips), §4.3 (Tier 3–5 NPC gimmicks), §4.4 (tiered celebrations), §9 `F02`, §11.
> Skills applied: `game-feel` (trauma² shake, hit-stop that survives overlaps, eased tweens, squash & stretch that returns to rest, WCAG 2.3.1 flash cap), `camera-systems` (shake as an additive offset on top of framing; frame-rate-independent sampling; clamp the view), `pixelcore` (motion in whole px and held steps on a fixed 1/60 s tick; clusters not speckle; every figure ≥ 14 px of the frame and acting; seeded rng, never `Math.random`), `codixel` (hue-shifted ramps, `selout`-style outlines from the sprite's own ramp, reference-first for complex subjects, preview-before-game-files approval gate), `game-development` (2D web games, audio priority hierarchy), plus `pixijs` (v8.23 `ParticleContainer`) and `ui-sound-design` for Part D.
> This spec **adds on top of** the Option A baked sheets, the back-number decal system (§H of the revision spec), the distance-driven run-up (§C.1) and the keeper phase model (§D.1). Nothing here replaces them.
> All player-facing strings are English and exact when in `code`. Anything marked **PLACEHOLDER** or listed in §E needs the product owner's sign-off.

---

## 0. Verified repo facts this spec builds on (read 12 Dec 2026)

Numbers in this section were **measured**, not estimated: a throwaway vitest script (scratchpad, not committed) imported `getBackViewTimeline` / `sampleBackViewAnimation` / `projectPitch` and sampled every Tier 1–5 clip (human rig) at 1 ms resolution during flight and at 60 Hz for shake.

### 0.1 Engine facts

| Fact | Where |
| --- | --- |
| Logical stage `640×360`, `HORIZON_Y = 176`, `FOCAL_LENGTH_PX = 400`, `CAMERA_HEIGHT_M = 2.9`, `NEAR_PLANE_M = 0.5`. Visible half-width at depth `d` is `320 / (400/d) = 0.8·d` m. | `pitchProjection.ts` |
| Both present modes rasterize the scene at **640×360**: `integer` mode draws into a 640×360 backbuffer upscaled by CSS `pixelated`; `sharp` mode renders `sceneRoot` into a 640×360 `RenderTexture` (`scaleMode: "nearest"`) and scales the present sprite. Any fractional actor scale is therefore resolved by nearest sampling on the 640 grid (uneven row/column drop or duplication). | `fitStage.ts`, `stadiumStageController.ts` `applyPresentPipeline` |
| Every actor is drawn at `scale.set(1, 1)` (code comment: "strict scale ±1, zero fractional sprite scaling"). The only zoom is an **integer 2×** on `worldContainer` (Rabona impact, `impactZoom: 2`). | `stadiumStageController.ts` §4, §5 |
| The striker is **not depth-scaled**: the lock camera sits `STRIKER_CAM_GAP_M = 7.7` m behind him, so his sprite (≈116 px tall, Option A cell 176², anchor `ax 88 / ay 150`) always has its feet at screen **y = 327**. | `backViewCamera.ts`, measured |
| Striker squash & stretch already exists **only as baked per-frame constants** (`squash: [dW, dH]` in `poseTables.ts`, applied by `applyPixelSquashAnchored`, feet-anchored nearest remap). Non-zero today: `idle_1`, `run_0`, `run_2` `[1,−1]`; `windup_34`, `trivela_windup`, `header_launch` `[2,−3]`; `rabona_cross_smear` `[1,−2]`; `bicycle_load` `[2,−4]`; `celebrate_jump` `[−2,3]`; `dejected_slump` `[1,−2]`; `sprint_0/2`, `chop_0/1` `[1,−2]`; `sprint_1/3` `[−1,2]`. `applyPixelSquashAnchored` is exported from `src/engine/stage/optionAPixelOps.ts`. | `scripts/option-a-baker/poseTables.ts`, `optionAPixelOps.ts` |
| Ball LODs are 16/12/9/7/5 px. Sizes ≥ 9 own pre-baked `squashH` (rx 1.18 / ry 0.82) and `squashV`; they are shown for **1 tick (16.7 ms)** at contact, parry and impact. | `pixelArtFactory.ts` `bySize`, controller `resolveBallTexture` |
| Ball flight samples a quadratic Bézier with **linear `t`** from `flightStartMs` to `impactAtMs` (constant speed along the chord; `dip` shapes only `y`). | `backViewTimeline.ts` `sampleBallFlight`, `sampleArc` |
| Run-up ground position is **distance-driven and linear inside each beat window** (`computeBeatDistanceM`), so no treadmill and no glide by construction. | `optionABeats.ts` |
| Keeper tracks interpolate linearly; dive lateral travel is linear in `u` with a symmetric parabola for height; post-landing slide is `easeOutQuad` 180 ms / 0.35 m. | `backViewTimeline.ts` `sampleKeeperState` |
| Shake = `trauma²`, `MAX_SHAKE_X = 8`, `MAX_SHAKE_Y = 6`, `TRAUMA_DECAY_PER_SEC = 1.6`, summed sines at 1.7/2.3 × 30 rad/s, rounded to integers, decayed on **unscaled** time. Reduced motion zeroes shake and zoom. | `cameraController.ts`, `backViewCamera.ts` |
| Reduced-motion hit-stop cap `REDUCED_HIT_STOP_CAP_MS = 83`. | `backViewTimeline.ts` |
| Draw order is static: sky → backdrop → pitch → shadows → goal back net → ball-behind-goal → goal front → keeper → ball-in-front → striker → world FX → screen overlays. | `buildSceneGraph` |
| A perimeter LED band already exists: `ledPulseSprite` (640×14 at screen `y = 162 + backdropOffsetY`), built by `buildLedPulseBanner(text, hex)` with the 3×5 font (A–Z, 0–9, `!`, space), pulsing 250 ms on / 250 ms off / 250 ms on. Today it says `SCREAMER!` / `HALF FIELD SHOT!`. Since 2026-12-24 it stands behind the goal and every player, and the text repeats along the whole board. | `pixelArtFactory.ts`, controller §8b |
| Fireworks exist as two screen-space rings (`spawnFireworkRing`, 420 ms) gated on `timeline.fireworks` (Meteor only) and off in reduced motion. | controller |
| `fxParticles` are plain objects pushed per spawn (`this.fxParticles.push({...})`); world FX are redrawn with `Graphics`. | controller `stepFxParticles`, `renderWorldAndScreenFx` |
| On `sample.completed` the controller calls `resetActorsToRest()` and emits `complete`. The UI then moves `reveal_playing → reveal_holding` (`revealHoldMs 2000`, `skipGuardMs 400`). `advancePrompt` dispatches `RESET_STAGE` **only** from `reveal_playing`. | controller §3j, `useMatchFlow.ts`, `timing.ts` |
| `StagePlaybackPhase` already contains `"celebrating"` (unused by the controller). `completeStageAnimation` sets the phase to `idle`. `SET_PHASE` is dispatched **only** from `matchReducer.ts`, for `preview` (match start, next prompt), `answering` and `summary`. Nothing dispatches a stage command between `complete` and the next advance. | `contracts/stage.ts`, `stageState.ts`, `engine/match/matchReducer.ts` |
| The reduced-motion dolly cut (`sampleCameraDepth`) computes its safe cut time assuming ball depth is **linear in time** (`safeMs = lerp(flightStartMs, impactAtMs, t)`). | `backViewTimeline.ts` |
| Stage → UI events: `touch` · `contact` · `impact` · `complete`. Sound for `touch` is accepted only during `reveal_awaiting_impact` / `reveal_playing`. | controller, `useMatchFlow.ts` |
| Animation rng: `createSeededRng(animationSequence * 7919 + 42)` per clip. No per-match cosmetic seed reaches the stage. | controller `startGoalAnimation` |
| `durationMs` / `GOAL_ANIMATIONS` are used on the server only to pick an animation id, not for timing. | `serverTriviaService.ts` |
| Option A sheets: striker & bear `1408×1760` (8 cols × 10 rows of 176², **75 frames, 5 free cells**); keeper `1152×1272` (bucketed). | `public/art/sprites/option-a/*` |
| **PB05a forward contract** (`docs/pb05a-fullscreen-stage-ui-spec.md` §1, §10), in logical px of the 640×360 core: **PAR** x 184–456 · y 160–356 is always visible and never covered by chrome during `reveal_*`. **GSR** x 96–544 · y 64–356 is for landscape set dressing. Gags that must read **on phones** stay inside x 184–456. Sky gags avoid the **banner centre column x 220–420, rows 0–160** during `reveal_*` (the banner arrives at impact). Celebrations stay inside the PAR. Screen-space effects use the fit **window**, not the 640×360 core. | `pb05a-fullscreen-stage-ui-spec.md` |
| PixiJS **8.23.0** ships `ParticleContainer` + `Particle` (`dynamicProperties: { position, rotation, uvs, color, vertex }`). | `package.json`, `node_modules/pixi.js` |
| Sound engine: 4 buses, `VOICE_CAP = 14`, per-cue `{ bus, priority, cooldownMs, maxInstances }`, lower-priority voice stealing. | `soundEngine.ts` |

### 0.2 Measured clip ledger (Tier 1–5, human rig; bear identical in timing)

`c` contact · `f` flight start · `i` impact · `r` reaction (lock: `i + 180`; dolly: `reactionCutAtMs`) · `d` duration. Peak shake is the largest `|shakeOffset|` in px over the clip.

| Clip | c / f / i / r / d (ms) | Camera | camZ @ c → @ i | Peak shake x/y px |
| --- | --- | --- | --- | --- |
| `tap_in_back_post` | 500 / 500 / 700 / 880 / 1800 | lock | 11.2 | 0 / 0 |
| `tap_in_rebound_poach` | 833 / 833 / 1033 / 1213 / 1800 | lock | 10.9 | 0 / 0 |
| `tap_in_goal_line_walk_in` | 1100 / 1100 / 1300 / 1480 / 1900 | lock | 8.55 | 0 / 0 |
| `inside_box_near_post_drive` | 450 / 450 / 650 / 830 / 2000 | lock | 19.3 | 1 / 1 |
| `inside_box_penalty_finesse` | 500 / 500 / 800 / 980 / 2000 | lock | 19.2 | 1 / 0 |
| `inside_box_acrobatic_header_chip` | 600 / 650 / 850 / 1030 / 2100 | lock | 19.4 | 1 / 1 |
| `outside_box_top_bins_curler` | 550 / 600 / 1150 / 1330 / 2300 | lock | 28.7 | 1 / 1 |
| `outside_box_dipping_knuckleball` | 550 / 600 / 1200 / 1380 / 2300 | lock | 28.7 | 1 / 1 |
| `outside_box_edge_half_volley` | 800 / 850 / 1300 / 1480 / 2400 | lock | 28.7 | 2 / 1 |
| `screamer_30_yard_thunderbastard` | 700 / 750 / 1000 / 1650 / 2700 | dolly → 18 (pow 1) | 37.2 → 18.0 | 5 / 3 |
| `screamer_bicycle_scorpion_kick` | 800 / 933 / 1133 / 1650 / 2800 | dolly → 18 (pow 1, +100 delay) | 37.3 → 18.0 | 5 / 4 |
| `screamer_banana_trivela_rocket` | 650 / 700 / 1250 / 1800 / 2700 | dolly → 18 (pow 1) | 37.5 → 18.0 | 5 / 4 |
| `half_field_center_circle_lob` | 500 / 567 / 2067 / 2900 / 3400 | dolly → 16 (pow 1.6) | 59.2 → 16.0 | 6 / 5 |
| `half_field_halfway_meteor_strike` | 600 / 667 / 1867 / 2700 / 3500 | dolly → 16 (pow 1.2) | 59.3 → 16.0 | 7 / 5 |
| `half_field_no_look_rabona_wonder` | 700 / 767 / 2267 / 3000 / 3500 | dolly → 16 (pow 1.6, hold to 1067) | 59.1 → 16.0 | 6 / 5 |

Reaction time left inside each clip (`d − r`): 920 · 587 · 420 (walk-in point already authored) · 1170 · 1020 · 1070 · 970 · 920 · 920 · 1050 · 1150 · 900 · **500** · 800 · **500** ms.

### 0.3 Measured ball crossings used for NPC placement

| Clip | NPC plane z (m) | t (ms) | Ball (x, y) m | camZ | depth → px/m |
| --- | --- | --- | --- | --- | --- |
| curler | 11.35 (wall, 9.15 m from ball) | 837 | (1.77, 2.29) | 28.70 | 17.35 → 23.1 |
| knuckleball | 11.35 | 842 | (0.73, 3.91) | 28.70 | 17.35 → 23.1 |
| half-volley | 11.35 | 1032 | (0.15, **0.88**) | 28.70 | 17.35 → 23.1 |
| thunderbastard | 19.85 (wall, 9.15 m from ball) | 829 | (−0.35, **1.02**) | 31.13 | 11.28 → 35.5 |
| bicycle | 2.0 (approach to bar) | 1107 | (2.01, 2.13) | 23.02 | 21.0 → 19.0 |
| trivela | 2.0 | 1177 | (0.81, 2.01) | 20.59 | 18.6 → 21.5 |
| meteor | 30.0 (referee plane) | 1143 | (−0.22, 2.29) | 45.02 | 15.0 → 26.6 |
| rabona | 30.0 | 1358 | (−0.58, 4.98) | 54.63 | 24.6 → 16.2 |
| lob | 2.0 (over keeper) | 1949 | (0.34, 3.23) | 21.31 | 19.3 → 20.7 |

Consequences baked into Part B: the half-volley ball (0.88 m at the wall plane) **cannot clear** a wall, so that clip gets a split defensive pair instead; the thunderbastard ball passes at waist height (1.02 m), which is exactly the "punch through a narrow gap" read the PRD asks for.

### 0.4 Hard invariants for every change in this spec

1. `contactTimeMs`, `flightStartMs`, `impactAtMs`, `durationMs`, `reactionCutAtMs`, keeper `pushAtMs`/`airMs`/`to`, `ballStart`, `ballTarget` stay **byte-identical** for all 18 clips. The SFX ledger, keeper windows and the framing solver (`measureMaxDiveOverlap`) depend on them.
   - **Baseline:** the working tree at the time of this spec, not `f45d063` (the stage files carry uncommitted PB04/PB05 fixes). Before any PB05b code lands, the implementer snapshots the §0.2 ledger plus the keeper plans into `tests/fixtures/pb05b-timing-baseline.json`, and V-AM1 compares against it.
   - **Tests that change on purpose** are **re-baselined to the new contract**, never deleted or loosened (`rules.md` §6). Candidates (grep for `OPTION_A_CLIP_BEATS`, `celebrate_jump`, `computeLateralRun`, `buildReactionWindows`, `shakeTrauma`, `reactionCut`, `lateral`, `celebrate_point`, `fireworks`): `tests/engine/pb04AnimationRevision.test.ts`, `cameraAndTimeline.test.ts`, `backViewProjectionAndTimeline.test.ts`, `optionAProductionStage.test.ts`, `articulatedPixelRig.test.ts`, `tests/components/stadiumStageLifecycle.test.tsx`.
   - The intended changes are: the A.3 beat windows, Tap In / Outside `shakeTrauma` (A.6.1), the removed lateral run and the reaction `camX` rule (C.2), and celebrations replacing `buildReactionWindows` (C.2). Each re-baselined assertion is listed in the PR description with its old value, new value and spec section.
2. No actor, NPC, prop or icon sprite ever gets a fractional `scale`. Allowed scales: `±1` on sprites, `1` or `2` on `worldContainer`. All squash & stretch is **integer-pixel variant textures** chosen per tick.
3. Positions are integers on the 640 grid (`projectPitch` already rounds). Motion advances in whole px, in held steps on the 60 Hz sim tick.
4. Everything new samples the **freeze-aware clocks** (`computeAnimClockMs` for bodies, the keeper clock for keeper overrides), so NPCs freeze with the hit-stop like the keeper. Shake, flash timers and UI decay on unscaled time (game-feel rule).
5. Reduced motion keeps every gimmick's *information* (who reacts, what the LED says, that the cat is there) and drops its *motion amplitude*: no shake, no zoom, no punch, hit-stop ≤ 83 ms, no fireworks bursts, flashes replaced by a steady tint (detail per gimmick in Part B).
6. Gimmicks and celebrations are cosmetic and identical in Daily, Casual and Ranked. They never read or influence score, timer, rarity or skin bonus (Ranked integrity, PRD §6.1).

---

## Part A — Cohesive Pixel-Arcade Motion Overhaul

### A.1 Diagnosis: why the motion reads stiff or "forced realistic"

Measured from the beat tables and samplers above; each item names the mechanism, not a taste.

| # | Symptom on screen | Mechanism in code |
| --- | --- | --- |
| D1 | **Mannequin holds.** After contact the striker freezes in one pose for a long time. | Follow-through windows are single HOLD frames: `wrap_follow` 730 ms (curler), `knuckle_freeze` 660 ms, `volley_follow` 630 ms, `laces_follow` 900 ms (thunderbastard), `trivela_follow` 1100 ms, `chip_follow` 2333 ms, `rabona_follow` 2233 ms. In lock clips (Tier 1–3) the whole hold is on screen. Pixel art at 116 px with zero secondary motion reads as a paused video. |
| D2 | **Metronome run-ups.** Every stride takes the same time, then a sudden stop. | Stride frames are 100–117 ms each with equal `moveM`, linear inside the window. The run never accelerates into the plant foot, so the windup has no "load". |
| D3 | **Anticipation does not read.** The windup is no longer than a stride. | `stab_cock` 117 ms, `windup_34` 120 ms, `backswing_power` 117 ms, `trivela_windup` 120 ms: the windup is the same length as the stride before it, so the eye does not register it as a separate beat. |
| D4 | **Squash is static, never timed.** | Baked `[dW, dH]` is constant across a whole window. There is no compress → stretch → settle sequence over the anticipation, contact and landing ticks. |
| D5 | **Ball is a constant-speed bead.** | Linear `t` along the chord; no launch burst, no apex hang on lobs; squash shown for 1 tick (invisible at 60 Hz); sizes 5/7 never deform; no stretch along velocity. |
| D6 | **Keeper is a sliding cut-out.** | Linear tracks and linear lateral dive travel with a textbook parabola: physically plausible, but at 14–68 px it reads as gliding. No read beat before the push. The beaten keeper lands dead. |
| D7 | **Camera juice is symmetric and quiet below Tier 4.** | Shake comes from summed sines on both axes regardless of where the ball goes. Tier 1 has 0 px, Tiers 2–3 peak at 1–2 px. Contact has no punch except a small trauma impulse on 3 clips. |

The fix is not more realism. It is held poses with timed integer-pixel squash, accents on the beats that matter (plant, contact, impact, landing), and stillness everywhere else.

### A.2 Shared mechanism: Envelope Variant Cache (EVC) for integer squash & stretch

**What it is.** Each striker or bear frame can have up to four extra **envelope variants**: integer-pixel squash or stretch on top of the baked frame. They are generated once, when `OptionAStrikerTextureCache.getOrBuild(rig, mirror)` builds a skin, and selected per tick by the frame selector. Nothing is scaled on the GPU.

**Build order (per frame, per variant), in `optionAAtlas.ts`:**

1. Take the **raw** cell (pre-recolor, pre-number) from the sheet.
2. `applyPixelSquashAnchored(raw, dW, dH)`, the same function the baker uses. It keeps the feet row (`bounds.maxY`) fixed and the horizontal centre fixed. Then call **`cleanAndReapplyOutline`** (already exported from `optionAPixelOps.ts`). The baked cell already carries its 1 px outline, and a nearest remap would double or drop outline rows; the baker avoids this by squashing *before* outlining.
3. Map `nx`, `ny`, `stripeX` and the `numberMask` through the same remap (`mapPointThroughSquash`, ported from `baker.ts` into `optionAPixelOps.ts`; the mask is remapped nearest-neighbour).
4. Run the existing `recolorOptionAFrameBuffer` path on the squashed buffer, with the remapped landmarks. **Digits are stamped after the squash, at their native 7×9 / 6×9 size**, so a squash never drops a row out of the back number. Decal clip, mirror and shear rules stay as they are (§H).
5. Pack all variants of one `(rig, mirror)` into **one** `PixelBuffer` strip, cropped to opaque bounds + 2 px, and upload it **once** as a single texture with sub-frame rects. Estimate: about 22 frames × ≤ 3 variants × about 70×132 px × 4 B ≈ 2.4 MB per rig and mirror. Only the frames listed in A.3 get variants.

**Variant vocabulary (relative to the baked frame, in px):**

| Key | `[dW, dH]` | Use |
| --- | --- | --- |
| `c1` | `[+1, −1]` | settle / breath bob |
| `c3` | `[+2, −3]` | anticipation sink, landing squash |
| `s2` | `[−1, +2]` | follow-through snap |
| `s3` | `[−1, +3]` | contact stretch |

**Limits (tested, see V-AM2):** total `|dH|` (baked plus envelope) ≤ 6 px (about 5 % of 116 px), `|dW|` ≤ 3 px; feet row identical to the base frame; on frames where the number is shown, every digit keeps ≥ 0.75 ink (same threshold as §H); no variant on the 11 `FRONT_FACING_OPTION_A_FRAMES` except `celebrate_*` landings. **Auto-downgrade:** when baked + envelope would break a limit, the envelope steps down (`c3 → c1`, `s3 → s2`) at build time. This applies to `windup_34` and `trivela_windup` (baked `[2,−3]`), `flip_crouch` (`[2,−4]`) and `flip_land` (`[2,−3]`), which all get `c1` wherever a table says `c3`. The test asserts the limits on the final variant, not on the table.

**Selection.** `OptionAFrameWindow` gains an optional `envelope?: readonly EnvelopeKey[]` timeline: `{ key, fromMs, toMs }` offsets relative to the window start, read on the freeze-aware clock. During a hit-stop the active variant **stays** on screen: a frozen stretched contact pose is the impact frame. `selectOptionAFrame` returns `envelopeKey | null`; the controller swaps `strikerSprite.texture` to the variant sub-texture. `scale` stays `(1, 1)`.

Reduced motion: envelopes are skipped entirely (base frames only). This matches the existing rule that reduced motion keeps poses and drops motion.

### A.3 Striker: beat-level retiming (contact time unchanged)

The fix keeps the distance model (§C.1). **No easing inside LOCO windows**, because that desyncs feet from frames. Snappiness comes from:

- **(a) Retiming stride windows** so the last two strides are shorter. Per-stride `moveM` is unchanged, so ground speed rises into the plant: acceleration with zero skate.
- **(b) Giving the saved milliseconds to the windup HOLD**, which grows from 83–120 ms to **117–153 ms**. That makes it clearly longer than the last stride (83–100 ms), so the eye reads it as its own beat.
- **(c) Envelopes on the anticipation, contact and follow ticks.**

Every row below keeps its clip's contact window start exactly. A test sums the windows and asserts the contact start (V-AM3).

| Clip (vocab) | Change to `OPTION_A_CLIP_BEATS` (ms, half-open) | Envelope timeline |
| --- | --- | --- |
| *(originals for every retimed row are in `optionABeats.ts`; only the listed windows move)* | | |
| curler (ARC) | `run_0` 0–125 · `run_1` 125–225 · `run_2` 225–317 · `windup_34` **317–470** (153 ms) · `smear_instep` 470–550 · contact 550–600 · follow 600–1330 | windup: `c3` last 50 ms (sink) · contact: `s3` whole window · follow: `s2` first 33 ms, then `c1` breath at +250/+500 ms for 50 ms each |
| knuckleball (STANCE) | `knuckle_stance` 0–200 · `chop_0` 200–250 · `run_2` 250–350 · `run_3` 350–433 · `stab_cock` **433–550** (83 → 117 ms; was `knuckle_stance` 0–167 · `chop_0` 167–233 · `run_2` 233–350 · `run_3` 350–467 · `stab_cock` 467–550) | stance: `c1` at 120–200 (a breath before the go) · contact `s3` · `knuckle_freeze` `c1` breath every 250 ms |
| half-volley (SETTLE) | unchanged windows (the chest control is the anticipation) | `chest_control`: `c3` first 50 ms (cushion) · contact `s3` · follow `s2` 33 ms then breath |
| thunderbastard (SPRINT) | `sprint_0` 0–110 · `sprint_1` 110–210 · `sprint_2` 210–300 · `sprint_3` 300–383 · `bound_air` 383–483 · `backswing_power` **483–617** (134 ms) | `bound_air` `s2` (lift) · backswing `c3` last 50 ms · contact `s3` · follow `s2` then breath |
| trivela (SWAG) | `walk_0` 0–175 · `walk_1` 175–330 · `run_2` 330–430 · `trivela_windup` **430–570** (140 ms) | windup `c3` last 50 ms · contact `s3` · follow breath |
| bicycle (SCISSOR) | unchanged (the shift and load already read) | `bicycle_land`: `c3` first 50 ms (only frame where the body is upright again) |
| near-post drive (STAB) | `idle_1` 0–133 · `chop_1` 133–233 · `chop_0` 233–316 · `stab_cock` **316–450** (134 ms) | cock `c3` last 50 ms · contact `s3` |
| penalty finesse (STUTTER) | unchanged (the stutter pause `idle_1` 367–417 is the anticipation) | `idle_1` `c1` · contact `s3` |
| header / chip (ACCEL) | unchanged | `header_launch` already `[2,−3]` baked, add `s2` on the first 33 ms of `header_strike_smear` |
| lob (LOOKUP) | `look_up` 0–200 · `run_0` 200–283 · `run_1` 283–366 · `stab_cock` **366–500** (134 ms) | cock `c3` last 50 ms · contact `s3` · follow: see A.3.1 |
| meteor (CHARGE) | unchanged (`charge_crouch` 233 ms is already a long anticipation) | crouch `c3` from 150 ms (sink deepens as the aura builds) · contact `s3` |
| rabona (CROSS) | unchanged | load `c3` last 50 ms · contact `s3` |
| tap-ins, misses | unchanged windows | contact `s3` on every contact window, follow `s2` 33 ms |

Because `moveM` per window is unchanged, `computeBeatDistanceM` still lands exactly on `strikerContact`. The 1 % path-length rule of §C.1 stays green.

#### A.3.1 Breaking the mannequin hold (D1)

- **Lock clips (Tier 1–3).** Every follow HOLD longer than 350 ms gets a **breath cycle**: `c1` for 3 ticks every 250 ms, starting 250 ms into the hold. It is a 1 px body bob in held steps (pixelcore: whole px, held steps). It stops the moment the celebration starts.
- **Dolly clips (Tier 4–5).** The striker leaves the frame during the dolly (measured `screenX/Y = 0,0` at impact), so the visible part of the hold is about 150–400 ms. They get the same breath cycle. No new frames.

#### A.3.2 Foot-plant dust puffs

- **Event.** The first tick of a **plant window**: the windup HOLD (`windup_34`, `stab_cock`, `backswing_power`, `trivela_windup`, `rabona_cross_load`, `charge_crouch`) and the final two LOCO strides of every run-up.
- **Sprite.** 3-frame puff, held 2 ticks per frame (6 ticks total): 5×3 → 7×4 → 9×4 px, 2 tones, clusters only.
  - Matchday: `turf[5] #79AD52` core, `pitch_line_chalk[1] #C7CDBC` rim.
  - Christmas: reuse the existing `snowPuffSmall` frames.
- **Position.** Plant foot = anchor `(ax ± 6, ay)` in cell space, with the side from the frame's support foot (baker landmark `supportFoot: "l" | "r"`, new manifest field). Drawn on the ground layer, behind the striker.
- **Rule.** At most 2 puffs alive at once. Reduced motion: no puffs.

### A.4 Ball: expressive arcade flight (endpoints and impact time unchanged)

#### A.4.1 Time warp per path type

`sampleBallFlight` replaces linear `t` with `w(t)`: monotonic, `w(0) = 0`, `w(1) = 1`. It is applied **only** to the flight segment (`flightStartMs → impactAtMs`), never to approach or rebound waypoints (the parry and walk-in timings stay exact).

| `ballPath.type` | `w(t)` | Read |
| --- | --- | --- |
| `roll` | `1 − (1 − t)^1.35` | Pop off the boot, friction into the net |
| `drive` | `0.7·t + 0.3·(1 − (1 − t)²)` | Starts at 1.3× chord speed, arrives at 0.7×: punch off the boot |
| `curl` | the drive warp for position, **plus** the lateral term `2(1−t)t·curveXM` evaluated at `t' = t^1.25` | The bend comes late (arcade curler signature); the endpoint is exact because the curve term is 0 at both ends |
| `lob`, `skied` | `t + h·sin(2πt)/(2π)`, `h = 0.30` (lob) / `0.22` (skied) | 1.3× speed at both ends, 0.7× at the apex: **hang time** |
| `dip` | unchanged shape (already front-loaded), plus `h = 0.15` hang around the existing peak | Knuckle hang, then a crisp drop |

- **Keeper safety.** Goals: the keeper is beaten and the save geometry is irrelevant. Misses: `miss_fingertip_save` and `miss_hit_the_woodwork` meet the keeper or the post exactly at `impactAtMs`, where `w(1) = 1`. Mid-flight positions change, so V-AM1 re-runs the existing save/woodwork contact tests.
- **Reduced-motion dolly cut.** `sampleCameraDepth` assumes linear ball depth (§0.1). Under the lob warp (`h = 0.30`), linear t 0.808 maps to w 0.764: the ball would be at z 10.37 when the camera cuts to z 16, a **5.63 m gap against `REDUCED_MOTION_DOLLY_BALL_GAP_M = 8`** (measured for the lob and the rabona; the drive and curl warps run ahead of linear and stay safe). So `safeMs` becomes `findBallCrossingMs(timeline, endZM − REDUCED_MOTION_DOLLY_BALL_GAP_M)` on the **warped** sampler, snapped up to the 60 Hz tick. No other flight-progress consumer assumes linear depth: `trailT` (`flightProgress`) is cosmetic intensity only.
- **NPC placement** (Part B) **must be recomputed after the warp.** Gimmick authoring never hard-codes a crossing time: it calls the solver `findBallCrossingMs(timeline, zM)` (binary search on the warped sampler at timeline-build time, cached with the timeline). The numbers in §0.3 are the pre-warp nominal values. Re-measure them in the implementation PR and paste them into the test fixtures.

#### A.4.2 Squash & stretch along velocity (pre-baked, integer)

New ball LOD textures, built in `buildBallLodTextures` next to `squashH` / `squashV`:

| LOD | `stretch1` (major +, minor −) | `stretch2` | Orientations |
| --- | --- | --- | --- |
| 16 | 18×15 | 20×14 | 4 (0°, 45°, 90°, 135°); mirror covers the rest |
| 12 | 14×11 | 16×10 | 4 |
| 9 | 11×8 | — | 4 |
| 7 | 8×6 | — | 2 (0°, 90°) |
| 5 | none (a 1 px change would read as a different ball) | — | — |

Diagonal stretches are drawn as stepped ellipses in code with the ball ramp. No rotation sampling, so no mixels.

- **Orientation.** The projected screen velocity over the last 2 ticks, quantized to the nearest orientation.
- **Launch (first 5 ticks after `flightStartMs`).** `stretch2` for 2 ticks, then `stretch1` for 3 ticks, then the roll frames.
- **Sustained.** Tier ≥ 4 keeps `stretch1` while screen speed ≥ 9 px/tick.
- **Impact compression.** On net, woodwork, glove or turf contact, show `squashH` / `squashV` (axis perpendicular to the impact normal) for the **whole impact freeze** plus 2 ticks (today it is 1 tick). On the 12/16 LODs a 1-tick `squash2` (rx 1.28 / ry 0.72) leads the freeze for Tier ≥ 4.
- **Apex (lob/skied).** 2 ticks of `squashV`-lite (rx 0.9 / ry 1.1) at the apex tick. This is the "hang" cue.

#### A.4.3 Tier-scaled trail and speedlines

The existing `trailStyle` per tier is kept as is. Speedlines are added:

| Tier | Count | Length | Life | Colour |
| --- | --- | --- | --- | --- |
| 1 | 0 | — | — | — |
| 2 | 0 | — | — | — |
| 3 | 2 | 4–6 px | first 150 ms of flight | `STAGE_TIER_HEX.outside_box` |
| 4 | 4 | 6–9 px | first 200 ms + 100 ms before impact | `STAGE_TIER_HEX.screamer` |
| 5 | 6 | 8–12 px | first 250 ms + 150 ms before impact | `STAGE_TIER_HEX.half_field` + white core |

- 1 px lines parallel to the screen velocity, spawned at the ball's tail offset ±3–6 px perpendicular, moving backwards 2 px/tick.
- Drawn from a pre-allocated pool of 1×N sprites (N ∈ {4, 6, 8, 12}). No `Graphics` rebuild.
- Reduced motion: none.

### A.5 Keeper: snappy, readable, bouncy

| Beat | Spec | Clips |
| --- | --- | --- |
| **Read** (split-step) | At `contactTimeMs`: `y −1 px` for 2 ticks, then a 1 px squash variant of the current frame for 2 ticks. Keeper EVC variants: `c1` only, built per bucket ≥ 30. Buckets 14/20 move 1 px in y without a squash. | all 18 |
| **`!` micro-telegraph** | At the keeper's push start (or at `impactAt − 200 ms` for `stand_beaten` / `watch` plans), a fixed-pixel shock icon pops above the head (Shock Icon System, B.0.4). Shown for 18 ticks. | goals Tier ≥ 3 and `miss_fingertip_save` (save "!") |
| **Dive launch** | Lateral travel in the air: `travel = 0.12 + 0.88·(1 − (1 − u)^2.2)` (explosive launch, stretched reach). The same chord, so `measureMaxDiveOverlap` sees the same set of positions. Height stays `apexYM·4u(1−u)`. | goal clips only. Miss clips keep linear travel so the fingertip contact stays exact. |
| **Track snap** | Shuffles and backpedals: travel sampled at held 83 ms steps (`floor(u·steps)/steps` with steps = `round(trackDurMs / 83)`). Each step moves 0.25 m, matching `KEEPER_TRACK_STEP_M`, so the frame alternation and the step land together (no glide). | all |
| **Defeat bounce** | Goal dives: at `land`, add one vertical hop `0.10·4v(1−v)` m over 150 ms (`v` across the window) **before** the existing 0.35 m `easeOutQuad` slide. The `land_slide` frame holds through the hop. | goal clips with `aftermath: lie` |
| **Net tumble** | Tier 5 keeper overrides (B.3). | lob, meteor |

### A.6 Camera & juice

#### A.6.1 Per-tier shake caps and direction

`MAX_SHAKE_X = 8` and `MAX_SHAKE_Y = 6` stay as the trauma² scale. A per-tier **clamp** on the final integer offset is added, along with a direction:

| Tier | Contact impulse (new / existing) | Impact trauma (existing → new) | **Peak cap px** (`|x|`, `|y|`) | Measured today x/y |
| --- | --- | --- | --- | --- |
| Tap In | — | 0 → **0.30** | **1, 1** | 0 / 0 |
| Inside the Box | — | 0.35 (keep) | **2, 1** | 1 / 1 |
| Outside the Box | **0.20** (new) | 0.50 → **0.62** | **3, 2** | 1–2 / 1 |
| Screamer | 0.30–0.40 (keep) | 0.85 (keep) | **5, 4** | 5 / 3–4 |
| Half Field | 0.50 meteor (keep) | 1.0 (keep) | **6, 5** | 6–7 / 5 |
| Miss | keep | keep | **3, 2** | — |

- The Half Field cap brings the Meteor's measured 7 px down to 6, as the brief asks.
- **Directional shake.** `sampleCameraShake` gains an optional unit vector `dir` (screen space): `offset = round(dir·A·s(t) + perp(dir)·0.35·A·s(t·1.35))`, with `A = trauma²·cap` and `s(t) = sin(30·1.7·t)`.
  - Impact `dir` = the normalized projected ball velocity over the last 3 flight ticks. The net "kicks away" along the shot.
  - Contact `dir = (0, −1)`: a vertical punch.
- Shake still decays on unscaled time (it keeps moving during the freeze, per game-feel), and is composed **after** framing (camera-systems).

#### A.6.2 Micro punch-in on contact (pixel-safe)

A fractional `worldContainer` scale is banned (invariant 2). The punch is a **focal-length punch through `projectPitch`**: everything projected (pitch lines, goal, net lattice, keeper, ball, NPCs, shadows) is re-projected with `focalLength × k`. The pivot is the horizon at the striker's column.

| Tier | `k` peak | Shape (ticks @ 60 Hz) |
| --- | --- | --- |
| 1 | — (none) | — |
| 2 | 1.015 | 2 in (`easeOutQuad`) · 4 out |
| 3 | 1.025 | 2 in · 5 out |
| 4 | 1.035 | 3 in · 6 out (`easeOutBack`, 4 % overshoot clamped to `k ≥ 1`) |
| 5 | 1.05 | 3 in · 7 out (`easeOutBack`) |

- **Striker** stays fixed: he is the screen anchor, his sprite and shadow do not move. This is the deliberate staging cheat that makes the world "lunge at" the kick.
- **Backdrop bitmap** does not scale. The horizon is the pivot, so its seam stays exact.
- **Keeper and NPC size buckets** are frozen for the punch duration (hysteresis override), so no bucket flips mid-punch. **Ball LOD** is frozen too.
- **Starts** at `flightStartMs + 2 ticks` (33 ms), **not** at `contactTimeMs`. During `[contactTimeMs, flightStartMs]` the ball is pinned to the boot. A horizon-pivot punch would slide the projected ball, its shadow and the contact spark off the boot by `(k − 1)·136` px (about 2 px at Tier 2, about 7 px at Tier 5), exactly on the frozen contact frame. Contact itself is sold by the hit-stop, the `s3` stretch and the edge flash. The punch lands as the ball launches, and it evolves on unscaled time (camera juice, not body motion).
- **Tier 4–5 impact:** the existing integer 2× (`impactZoom`) remains the only "big" zoom (Rabona today; Part C adds the Tier 4 roar zoom).
- **Reduced motion:** no punch.

**Cost.** The pitch `DynamicPixelSurface` already redraws (and re-uploads) every frame during dollies. On **lock clips** the pitch is static today, so the punch **adds** 6–10 frames of pitch redraw and upload per goal. That is the one sanctioned exception to D.2's "0 uploads during playback" rule. V-AM8 measures it. **Fallback** if a lock-clip frame exceeds 16.7 ms on the 390 px profile: drop the punch on lock clips (Tier 1–3) and keep it on dolly clips, where the redraw is already being paid.

#### A.6.3 Hit-stop table (existing values kept, documented)

| Tier | Strike hit-stop (ms) | Impact freeze (ms) | Notes |
| --- | --- | --- | --- |
| Tap In | 0 | 33 | |
| Inside the Box | 0 / 0 / 50 (header) | 50 / 50 / 0 | |
| Outside the Box | 50 | 67 | |
| Screamer | 50 / 100 (+33 impact frame) / 50 | 117 / 100 / 117 | |
| Half Field | 67 / 34 (+33) / 67 | 150 | |
| Reduced motion | ≤ 83 | ≤ 83 | existing cap |

All values stay ≤ 150 ms (game-feel). Overlapping stops keep the existing freeze-aware clock math. NPC and gimmick clocks inherit it (invariant 4).

#### A.6.4 Flash & vignette accents (pixel-pure, photosensitivity-safe)

- **Contact edge flash (Tier ≥ 3).** A 2 px border frame around the PB05a **fit window** (not the 640×360 core), in `STAGE_TIER_HEX[tier]`, held for 1 tick. Small area, not a full-screen flash.
- **Impact vignette (Tier 4–5).** A texture baked per fit-window size (rebuilt on `setFitMode`, never per frame): a Bayer-4×4 ordered-dither ring of `night_sky[0]` (Christmas: `xmas_night_sky[0]`), with two density steps (dense 4 ticks → sparse 4 ticks → off). No alpha gradients; the dither *is* the falloff.
- **Existing 2-tone impact frame** (bicycle, meteor) unchanged.
- **Budget.** At most 3 bright flashes per rolling second across all sources, enforced by a shared `FlashBudget` (WCAG 2.3.1). Photographer flashes (B.2) count as small-area and are capped separately.
- **Reduced motion.** No edge flash. The vignette shows the sparse step for 8 ticks with no pulse. The impact frame is already off.

---

## Part B — Original Rare-Goal NPC Gimmicks (Tier 3–5)

Every gimmick here is original to Football Krillion. There is no vehicle-parked-in-front-of-goal gag or anything derived from it.

### B.0 Shared systems

#### B.0.1 Architecture (pure data → pure sampler → controller)

| Module (new) | Responsibility |
| --- | --- |
| `src/engine/stage/gimmicks/gimmickTypes.ts` | `GimmickId`, `NpcRole`, `NpcFrameId`, `PropId`, `ShockIconId`, `StageCueId` (Part D) |
| `src/engine/stage/gimmicks/gimmickPlans.ts` | Per-clip authored plans: NPC actors (role, world `(x, z)`, facing), time windows **expressed relative to `contactTimeMs`, `impactAtMs` or a solver event** (`ballCrossesZ(z)`, `ballApex`), props, icons, LED text, cues. Resolved once per `(animationId, rigKind)` and cached next to `getBackViewTimeline`. |
| `src/engine/stage/gimmicks/gimmickSolver.ts` | `findBallCrossingMs(timeline, zM)`, `findBallApexMs(timeline)`, wall-slot placement (B.1), clearance checks. Runs at plan-resolve time, never per frame. |
| `src/engine/stage/gimmicks/sampleGimmicks.ts` | `sampleGimmicks(plan, timeMs, animClockMs, camera, reducedMotion, seedFlags) → GimmickSample` (fixed-size arrays of NPC states: frame id, world point, bucket, visible, icon state). Pure and allocation-free: writes into a caller-owned scratch struct. |
| `src/engine/stage/gimmicks/npcAtlas.ts` | Loads `npc-option-a-sheet.png` and its manifest section, builds per-bucket textures and theme variants (built on theme or skin rebuild, never per frame). |
| `stadiumStageController.ts` | Owns pooled NPC/prop/icon sprites (preallocated at boot: 8 NPC, 6 prop, 8 icon, 1 `KEEPER CAM` cut-in), the new layers (B.0.3), and applies `GimmickSample` once per rAF. |

Gimmick choice is a **fixed function of `animationId`** (B.4), so it is deterministic and unit-testable. The only random element is the Stadium Cat roll (B.3.3), seeded per prompt.

#### B.0.2 NPC sprite production (Option A pipeline, approval-gated)

- **Human NPCs** (rival defenders, referee, rival manager, cameraman, photographers) and the **new keeper frames** are posed on the existing lab rig and baked by the existing baker (`scripts/option-a-baker`). They use new pose tables `npcPoseTables.ts` and the same outline, hue-ramp and `selout` rules as the keeper.
  - Output: `public/art/sprites/option-a/npc-option-a-sheet.png`, plus an `npc` section in `atlas-manifest.json` with per-bucket `cellW/cellH`, `ax/ay`, `headTop` landmark (for icons) and `supportFoot`.
  - Cell dimensions reuse `KEEPER_CELL_DIMS` per bucket (`14:[24,18] · 20:[32,24] · 30:[48,36] · 44:[64,52] · 68:[96,80] · 96:[128,112]`), so the keeper atlas loader and `selectKeeperSizeBucket` generalize. Add `selectHumanSizeBucket(scale, heightM, previous)`; the keeper keeps `heightM = 1.9`.
- **Simple objects drawn in code** (codixel §1 "simple object"): pigeons/robins, camera drone, water bottle, cocoa mug, yellow card, camera rig, LED texts, shock icons, confetti, dust, grass/snow spray, feathers.
- **Stadium Cat is a complex subject** (codixel §1). Before any pixels are drawn, the PM asks the user for a reference image or explicit consent to draw it from scratch (open decision E3).
- **Approval gate (codixel "preview first", revision spec §E.5).** Before game files are baked, `docs/pb05b-proof/` holds one proof sheet per role (all frames × all buckets × both themes, 1× and 4×) and a GIF per gimmick beat. No sheet is baked into `public/` before the user approves the proof.
- **Readability floor (pixelcore rule 10).** Every NPC that performs a gag is ≥ 14 px in its long dimension *when the gag plays*. Measured sizes are in each gimmick table. Two exceptions are drawn at a fixed minimum sprite and listed explicitly: pigeons (16×9 in flight) and the drone (16×8).

**Kit and palette harmonization** (all ramps are existing `stagePalette.ts` ramps unless marked NEW):

| Role | Matchday ramps | Winter Krillion additions |
| --- | --- | --- |
| Rival defender | shirt `crowd_cool` (#191925 → #5E898C), shorts `goal_frame_white`, socks `crowd_cool[1]`, skin `skin_tone_a/b/c` rotated per slot (seeded), hair `hair_dark` | 2 px snow cap on hair and shoulders `xmas_snow_pitch[5] #F2F7F7`; breath puff (2×2, `xmas_snowflake[1]`) every 500 ms in held steps |
| Referee | kit `board_casing` (#0D0D11 → #31393F), trim + card `floodlight_beam[2] #FBD65D`, whistle `goal_frame_white[3]` | snow swirl particles in the wind blast |
| Rival manager | long coat `stand_concrete`, scarf `crowd_cool[2]` | beanie `xmas_candy_crimson` |
| Cameraman / photographers | hi-vis bib `keeper_gloves[1] #E7A22A` over `stand_concrete` jacket, camera body `board_casing` | beanie `xmas_candy_crimson`, 1 px snow on lens hood |
| Keeper gimmick frames | existing `keeper_kit_teal` + `keeper_gloves` | water bottle becomes a cocoa mug (`xmas_candy_crimson` + steam 1×2 puffs) |
| Pigeons → Robins (Winter) | `stand_concrete[2..4]` body, `pitch_line_chalk[2]` wing bar | robin: `hair_dark` back, `xmas_candy_crimson[2]` breast |
| Drone | `board_casing` body, rotor blink `STAGE_TIER_HEX.screamer` | rotor blink alternates `xmas_fairy_crimson[0]` / `xmas_fairy_pine[0]` |
| Stadium Cat | **NEW** `cat_tabby`: `#3A1F1A #7A3E22 #C46A2B #E8A04A #F5D58A` (hue-shifted, codixel `hueRamp` hue≈28°), chest `ball_classic[3]`, eye `STAGE_TIER_HEX.inside_box` | 2 px red scarf `xmas_candy_crimson[2]` |

The rival kit is deliberately cool slate. It never collides with the coral striker kit, the teal keeper kit or any tier colour, so the wall reads as "them" at 1×.

#### B.0.3 Depth sorting (100 % from world z)

Today's static order cannot place a ball that curls over a wall at z = 11.35. New layer order (labels in `buildSceneGraph`):

```
sky → backdrop → pitch → shadows
→ npcBehindGoalLayer   (sortable; NPCs with zM < 0: cameraman behind the net, byline photographers)
→ goalBackSprite
→ inNetBand            (sortable; ballBehindGoalLayer + keeper when keeper.zM < −0.15)
→ goalFrontSprite
→ depthBandLayer       (sortable; keeper when zM ≥ −0.15, ballInFrontLayer, on-pitch NPCs, props, icons, cat)
→ strikerLayer → worldFx → screen overlays (+ `KEEPER CAM` cut-in, B.0.5)
```

- `zIndex = Math.round(zM × 100)` (nearer to the camera means larger `zM`, so it is drawn later). Icons take `owner.zIndex + 1`. A prop in hand is baked into the frame; a dropped prop has its own z.
- Pixi v8 re-sorts only when a `zIndex` changes. With fewer than 20 children per band, the cost is negligible (V-AM8 measures it).
- **Keeper in the net** (Tier 5 tumble and blow-back) is reparented to `inNetBand` once `zM < −0.15`, so the crossbar and posts correctly overdraw him. The existing `setBallBehindGoal` logic moves into the same band.
- **Invariant tested every tick (V-AM5):** every on-pitch NPC has `zM < striker.zM − 1`. The striker layer stays on top without sorting.
- **Shadows.** NPCs use the existing contact-shadow textures by bucket, on `shadowsLayer` (ground), and lift with the hop (shadow stays on the ground, sprite rises in whole px).

#### B.0.4 Shock Icon System (fixed-pixel, never depth-scaled)

| Icon | Size (px) | Pop (held steps, no scaling) | Hold | Use |
| --- | --- | --- | --- | --- |
| `!` | 5×11 (1 px outline) | compact 3×7 for 2 ticks → full 5×11 at −1 px y for 2 ticks → rest | 18 ticks | defender, excluder, cameraman, keeper, drone |
| `!!` | 11×11 | as above | 30 ticks | Off-His-Line keeper |
| `?` | 7×11 | as above | 24 ticks | referee after the card vanishes |
| `dazed` | 3 stars of 3×3, orbiting a 9×3 ellipse | 4-position orbit, 6 ticks per position | loop | knocked-back defenders in the reaction shot |
| `sweat` | 3×5 drop | falls 1 px every 4 ticks for 12 ticks | — | rival manager |

- Palette: fill `floodlight_beam[4] #FAFAE0`, outline `night_sky[0] #08080F`, inner accent row `STAGE_TIER_HEX[tier]`. Winter: fill `xmas_snowflake[2] #F9FBFB`, outline `xmas_night_sky[0]`.
- Anchor: the NPC frame's `headTop` landmark − 3 px, integer.
- **Stagger rule (choreography):** a row of NPCs fires icons left → right with 17 ms (1 tick) steps between neighbours, so a wall reads as one ripple rather than six simultaneous pops.
- Reduced motion: the full glyph appears directly (no compact step), the same hold, no stagger offset > 2 ticks.

#### B.0.5 Staging cheats (declared) and the Keeper Cam cut-in

The Back-View frame shows `0.8·depth` m of half-width, so the real touchline (x = ±34 m) would need depth ≥ 42.5 m and is **never** in frame. Two gags therefore use declared cheats:

1. **Rival manager (Tier 4):** staged **on screen in the reaction shot**, standing at the near edge of the play area in his long coat (B.2.1). It reads as "the touchline" through costume and pose, not geometry. This also satisfies the PB05a rule that a near-touchline coach stages inside x 184–456. A corner inset was rejected: phones crop everything outside x 184–456, and after impact the banner owns the top centre.
2. **Drinking keeper (Tier 5 lob):** at the clip start he is 14–15 px tall (measured: bucket 14 at camZ 59.2), so the gag cannot read in the main view. It plays in a **`KEEPER CAM` cut-in** *before* impact, while the banner band is still free:
   - **Frame:** 120×76 px at screen `(332, 68)` → x 332–452, y 68–144. That is inside the phone band (≤ 456), below the HUD (GSR top 64), above the LED band (162), and **right of the lob's ball column**: the ball rises through rows 68–144 at x ≈ 293–305 around 750–950 ms and never exceeds x 317 while the cut-in is open. A left-side placement would hide the rising ball. The main-view keeper (x 324–341, rows ≥ 197) stays below it.
   - 2 px border in `STAGE_TIER_HEX.half_field`, 1 px inner `night_sky[0]`, 9 px title strip `KEEPER CAM` in the 3×5 font.
   - **Content:** a pre-baked 116×58 goal-mouth crop backdrop plus the keeper at bucket 44, in its own `Container` with a rect mask (stencil `Graphics` built once). **It renders the same keeper-override sampler state** as the main view, so the two never disagree.
   - **Open/close:** 3-step horizontal wipe (⅓ → ⅔ → full, 2 ticks each). Reduced motion: hard cut.
   - Lifetime 150 → 1450 ms, always closed ≥ 600 ms before impact.

### B.1 Tier 3 — *Outside the Box* (50 pts) · lock camera, camZ 28.7

#### B.1.1 `t3_free_kick_wall` — Living Wall + Draught Excluder (`outside_box_top_bins_curler`)

| Actor | World `(x, z)` m | Facing | Measured on screen | Bucket |
| --- | --- | --- | --- | --- |
| Wall D1…D4 | `x = bx − 1.56, −1.04, −0.52, 0.00`; nominal **0.21, 0.73, 1.25, 1.77** · z **11.35** (9.15 m from the ball at 20.5) | camera (they face the striker) | feet y 243, x 325 → 361, 43 px tall | 44 |
| Draught Excluder | lying along x, centre `x = D4.x + 0.15` (nominal 1.92) · z **10.45** (0.9 m behind the wall) · length 1.8 m | side, head toward +x | y ≈ 240, 8 px tall × 39 px; mostly hidden behind the wall's shins, feet stick out about 20 px past D4 | 44 (lying cells) |
| LED accent | screen band y 162 | — | `TOP BINS!` | — |

`bx` = ball x at the wall plane from `findBallCrossingMs(timeline, 11.35)` **after** the A.4.1 warp (nominal pre-warp 1.77, y 2.29). The ball passes over D4's head.

**Clearance rule** (solver, asserted): `ballY(wall) − (1.85 + hopLift(tPass)) ≥ 0.10` m. Nominal 2.29 − 2.15 = 0.14 m (3 px at 23 px/m). If the warp lowers the ball, the hop apex shrinks first (`hopApex = min(0.30, ballY − 1.95)`), then the wall slides 0.26 m toward −x. The wall never lets the ball pass through a body.

| Time | Wall D1–D4 | Excluder | Icons / LED / cue |
| --- | --- | --- | --- |
| 0 → `tPass − 150` | `def_ready` (hands crossed low, 2-frame shuffle every 400 ms, held) | `exc_lie` | — |
| `tPass − 150` → `−100` | `def_hop_load` (crouch) | — | — |
| `tPass − 100` → `+100` | `def_hop_air`; lift `0.30·4u(1−u)` m in whole px (7 px peak); shadows stay on the turf | revealed through the gap under the lifted legs (the gag) | cue `wall_gasp` at `tPass` |
| `tPass + 17·k` (k = 0…3) | `def_look_back` (back of head, shoulders turning) | `exc_look` (head lifts and turns back) at `tPass + 34` | `!` on D1…D4 and the excluder, staggered |
| `tPass + 100` → `+150` | `def_hop_load` as the landing squash | — | — |
| `impactAt` | hold `def_look_back` | `exc_facepalm` at `impactAt + freeze` | LED `TOP BINS!` pulse (existing 250/250/250 ms pattern) |
| reaction → end | D2/D3 `def_hands_hips`, D1/D4 hold look-back | hold | — |

Nominal `tPass` = 837 ms. Tick-level frames are quantized to 17 ms.

**Winter:** snow caps, breath puffs, and the excluder leaves a 1 px snow "angel" smear when he face-palms. LED text `#FAAC38` with a `#C32427` rim.
**Reduced motion:** no hop lift (the load frame swaps only), icons as B.0.4, steady LED text for 750 ms without pulse.

#### B.1.2 `t3_closing_pair` — Split Wall of Three (`outside_box_edge_half_volley`)

Measured: the half-volley is at **0.88 m** at the 11.35 m plane, so it cannot clear a wall. This clip uses the same "Living Wall" family (3 defenders, PRD allows 3–4), staged as a late split: the ball threads between them.

| Actor | World `(x, z)` m | Measured | Bucket |
| --- | --- | --- | --- |
| D1 | **(−1.25, 12.2)**, closing in from (−1.35, 13.4) | x 290, feet y 246, 45 px | 44 |
| D2 | **(1.45, 12.2)**, closing in from (1.55, 13.4) | x 355, feet y 246, 45 px | 44 |
| D3 (late slider) | slides (3.10, 14.6) → **(2.40, 13.6)** | x ≈ 391, feet y 255, 50 px | 44 |

**Clearance rule:** at the 12.2 m plane, `|ballX − Dn.x| − 0.25 − 0.14 ≥ 0.6` m for D1 and D2 (nominal ball x ≈ 0.06 → 0.92 m and 1.00 m).

| Time | D1 / D2 | D3 | Icons / cue |
| --- | --- | --- | --- |
| 0 → 800 (contact) | `def_close_run_0/1`: distance-driven like the striker (1.2 m over 6 held strides of 133 ms, no glide) | `def_ready` | — |
| 800 → `tPass` | `def_block` (leg out toward the ball line, mirrored per side) | 820 → 1000 `def_slide` (0.9 m, easeOutQuad, turf spray ×6) | — |
| `tPass + 17·k` | `def_look_back` | `def_sprawl` at 1000 | `!` D1, D2, D3; cue `wall_gasp` |
| reaction → end | D1 `def_hands_hips`, D2 hold | hold sprawl + `dazed` for 600 ms | — |

Nominal `tPass` (z = 12.2) ≈ 1015 ms.
**Winter / reduced motion:** as B.1.1. D3's slide becomes a 2-frame swap with no travel under reduced motion.

#### B.1.3 `t3_led_cameraman` — LED Board + Behind-Goal Cameraman (`outside_box_dipping_knuckleball`)

| Actor | World `(x, z)` m | Measured | Bucket |
| --- | --- | --- | --- |
| Cameraman | **(−2.2, −3.4)**, behind the back net (net depth 2.2 m), facing the pitch | x ≈ 293, feet y 212, 22 px, seen through the net lattice | 20 / 30 |
| LED | screen band y 162 | `WHAT A HIT!` | — |

The knuckleball dips into the net at `(−0.45, 0.92, −2.2)`. The net preset (`rip`) bulges toward the cameraman.

| Time | Cameraman | Icons / LED / cue |
| --- | --- | --- |
| 0 → `impactAt − 100` | `cam_idle` (camera on shoulder; 1 px lens bob every 500 ms) | — |
| `impactAt − 100` → `impactAt` | `cam_flinch` (leans back, camera raised) | `!` at `impactAt − 100` |
| `impactAt` (+freeze) | `cam_fall` (sits down hard, camera tipped up) | cue `camera_bump` (shares the `shutter_flash` recipe, Part D) |
| `impactAt + freeze` → +1000 | hold `cam_fall` | LED `WHAT A HIT!` pulse |

Nominal impact = 1200 ms.
**Winter:** beanie, snow on the lens hood, and the fall throws a 6-flake puff.
**Reduced motion:** frame swaps only, steady LED.

### B.2 Tier 4 — *Screamer* (75 pts) · dolly to camZ 18, reaction cut back to the striker

#### B.2.1 `t4_linked_wall` — "6-Bek Berangkulan" + Rival Manager (`screamer_30_yard_thunderbastard`)

| Actor | World `(x, z)` m | Measured | Bucket |
| --- | --- | --- | --- |
| D1…D6, arms linked over the neighbours' shoulders | gap centre `gx = ballX(19.85)` (nominal **−0.35**, ball y 1.02, waist height); `x = gx ∓ 0.49, ∓ 0.97, ∓ 1.45` (nominal **−1.80, −1.32, −0.84 \| 0.14, 0.62, 1.10**) · z **19.85** (just outside the 18-yard box) | contact (camZ 37.2): 43 px, feet y 243 · pass (829 ms, camZ 31.1): **66 px**, feet y 279 · reaction shot (camZ 37.2): 43 px | 44 / 68 / 96 (fly-over subset) |
| Rival manager (staging cheat, B.0.5) | reaction shot only: **(1.9, 27.5)**, between the striker (z 29.5) and the wall | reaction camera (camZ 37.2, reaction `camX` = −0.675 per C.2): x ≈ 426, feet y 296, **74 px** (verified with the scratch sampler). Inside the phone band. | 68 |

**Gap rule:** inner shoulders at `gx ± 0.27` (body half-width 0.22 + linked-arm overlap); ball radius 0.14 m → clearance 0.13 m each side. Asserted post-warp. The linked arms are part of each sprite (±0.24 m reach) and overlap the neighbour by 2–4 px. Draw order inside the row is by x distance from the gap, so the gap-side arms are drawn on top and the gap stays visibly open.

**Fly-over:** the dolly (19.2 m in 250 ms ≈ 77 m/s) passes over the wall.
- Bucket 96 is the largest. NPCs hard-cull when `depthM < 6.5` (needed height 114 px, drawn 96, ratio 1.19 ≤ 1.3).
- Nominal cull ≈ 891 ms. The feet are already below y 360, so the wall exits through the bottom of the frame, which is geometrically correct because the camera at 2.9 m passes over 1.85 m heads.
- At 900 ms (depth 5.8, 127 px needed) the wall is already culled.

| Time | D1, D2, D5, D6 | D3, D4 (gap) | Rival manager | Icons / cue |
| --- | --- | --- | --- | --- |
| 0 → `tPass` | `def_linked` (2-frame sway, 300 ms, held) | `def_linked` | not spawned | — |
| `tPass` (829) | `def_look_back` | `def_recoil` + 0.25 m outward knock-back, easeOutCubic over 100 ms | — | cue `wall_gasp`; `!` ×6 from the gap outward, 1-tick stagger |
| ≈ 891 | culled (fly-over) | culled | — | — |
| reaction cut 1650 | `def_look_back` hold | `def_sprawl` (sitting on the turf) + `dazed` | spawned: `mgr_hands_head_0/1`, 150 ms loop, + `sweat` | — |
| 1650 + 600 → end | hold | hold | `mgr_turn` (turns away, one hand still on head) | — |

The manager stands right of frame and the backflip plays left of centre, so the composition balances and nothing overlaps (V-AM5).
**Winter:** snow caps and breath. The knock-back throws a 10-flake spray from each gap defender's feet. Manager wears the beanie.
**Reduced motion:** no knock-back travel, `def_recoil` frame only. The manager's loop runs at 250 ms holds.

#### B.2.2 `t4_pigeons_flash` — Crossbar Pigeons + Photographer Flashes (`screamer_bicycle_scorpion_kick`)

| Actor | World `(x, y, z)` m | Measured at impact (camZ 18) | Size |
| --- | --- | --- | --- |
| Pigeons P1…P5, perched on the crossbar top | x **1.15, 1.55, 2.05, 2.75, 3.20** · y 2.47 · z 0 | about 7 px tall perched → fixed min sprite **12×9** perched / **16×9** flight | fixed |
| Photographer L (kneeling) | (−5.4, 0, −0.8) | x 205, feet y 238, 23 px | 20 / 30 |
| Photographer R (kneeling) | (5.6, 0, −0.6) | x 440, feet y 238, 24 px | 20 / 30 |
| Photographer B (standing, behind net) | (2.6, 0, −3.6) | x 368, feet y 230, 32 px | 30 |

The ball goes under the bar into `(2.40, 1.90, −2.2)`.

| Time | Pigeons | Photographers | Cue |
| --- | --- | --- | --- |
| 0 → `ballCrossesZ(6)` (≈1081) | `pigeon_idle` (head-bob 2-frame, 250 ms, seeded phase) | `photo_ready` (lens up) | — |
| ≈1081 | P2, P3 get `!` | — | — |
| ≈1100 → +700 | take-off: `pigeon_flap_0/1` every 4 ticks; seeded velocities, **always outward from the goal centre** (`vx = sign(x − 2.2)·(3.0–5.0)`, `vy +(1.5–2.5)`, `vz −0.5` m/s), gravity off; 3 feather particles (2×1 px) drift down at 0.6 m/s; culled off-screen **or** when the bbox enters the banner centre column (x 220–420, rows < 160) after impact (PB05a §10) | — | cue `bird_flutter` |
| `impactAt + freeze` (1233), +100, +220 | — | `photo_shoot`: lens glint 5×5 star (`goal_frame_white[3]` core, `floodlight_beam[2]` rim) 2 ticks + 9×9 dithered bloom 2 ticks; L → B → R order | cue `shutter_flash` ×3 (cooldown, Part D) |
| reaction cut | — | gone from view | — |

**Winter:** pigeons become **robins** (same sprite, recoloured). Photographers wear beanies.
**Reduced motion:** pigeons lift in 2 held steps at half speed. Flashes are replaced by a steady 3×3 glint for 6 ticks (no bloom). At most 1 flash glint per photographer.

#### B.2.3 `t4_drone_flash` — Camera Drone + Photographer Flashes (`screamer_banana_trivela_rocket`)

| Actor | World `(x, y, z)` m | Measured | Size |
| --- | --- | --- | --- |
| Camera drone | (1.6, **3.2**, −0.4), hovering just above the crossbar (2.44 m) | 10–11 px at 1177–1250 ms → fixed min sprite **16×8**; screen row ≈ 169 at impact (camZ 18). Below the banner band (rows 0–160), unlike a higher hover (4.4 m would sit at row 143, inside the banner centre column). | fixed |
| Photographers L / R / B | as B.2.2 | as B.2.2 | 20 / 30 |

| Time | Drone | Photographers | Cue |
| --- | --- | --- | --- |
| 0 → `ballCrossesZ(2)` (≈1177) | `drone_hover_0/1` (rotor blink every 4 ticks; 1 px vertical bob every 500 ms) | `photo_ready` | — |
| ≈1177 | `!` | — | — |
| ≈1190 → +600 | `drone_tilt` (banked 1-frame) darting mostly sideways `(+5.0, +1.0)` m/s with a 1 px held wobble every 3 ticks; culled off-screen or when its bbox enters the banner centre column after impact | — | cue `drone_whir` (Part D) |
| `impactAt + freeze` (1367), +100, +220 | — | `photo_shoot` as B.2.2 | `shutter_flash` ×3 |

**Winter:** rotor lights alternate crimson and pine.
**Reduced motion:** the drone leaves in 2 held steps, glints as B.2.2.

### B.3 Tier 5 — *Half Field Shot / One in a Krillion* (100 pts) · dolly to camZ 16

#### B.3.1 `t5_off_his_line` — Keeper Drinking, Panic, Net Tumble (`half_field_center_circle_lob`)

This is a **keeper-plan override** (`gimmickKeeperOverride`) evaluated on the keeper clock. The base timeline in `backViewTimeline.ts` is **unchanged**; the override replaces `sampleKeeperState` output only while this gimmick is active. It gets its own tests (V-AM5) and its own framing check against `measureMaxDiveOverlap`. The keeper start stays at the base plan's **(0.6, 4.5)**, which is already off his line, so framing does not move.

| Time (wall ms; keeper-clock rule applies after impact) | Keeper | Props / cut-in / icons | Cue |
| --- | --- | --- | --- |
| 0 → `apex` (nominal 1317, `findBallApexMs` post-warp) | `drink_0` (bottle tipped to mouth) / `drink_1` (lowered, wiping mouth), 400 ms held alternation, at (0.6, 4.5) | `KEEPER CAM` cut-in open 150 → 1450 (B.0.5); it shows the drinking and the `!!` panic beat at bucket 44 | — |
| `apex` → +100 | `panic_turn` | `!!` (main view, fixed px), bottle dropped: prop spawns at the hand landmark, falls 0.9 m under 9.8 m/s², bounces once (0.15 m), rolls 0.3 m in held 2 px steps | cue `bottle_drop` + `panic_slide` (Part D) |
| +100 → `impactAt − 152` (≈1915) | `sprint_back_0/1` (**back view**), 6 strides × 83 ms, 0.65 m each, distance-driven from (0.6, 4.5) to (0.45, 0.6) | cut-in already closed (1450) | — |
| ≈1915 → land (`impactAt` + freeze on the wall clock = 2217) | `tumble_net`: headfirst dive, apex 0.5 m, to **(0.40, −1.2)**; reparented to `inNetBand` once `zM < −0.15` | the ball drops in over him (ball z −2.2 is behind him, so it is drawn behind) | — |
| land → end | `tangled_net` (legs in the net; 2-frame leg kick every 250 ms) | — | — |

Measured readability on the main view: keeper 19 px at 1350 ms (camZ 43.9), 28 px at 1700, 40 px at 1900, about 45 px in the net at impact. The panic `!!` (11 px, fixed) reads from the start. The drink gag lives in the `KEEPER CAM` cut-in.

**Winter:** the water bottle becomes a cocoa mug with steam puffs. The dropped mug spills a 3 px brown splash.
**Reduced motion:** the cut-in hard-cuts. The sprint is distance-driven at the same speed (it is information), the tumble arc stays (it carries the ball-over-keeper read). No bottle bounce, just drop and rest.

#### B.3.2 `t5_wind_blast` — Referee Wind Blast + Keeper Blown Back + Krillion Fireworks (`half_field_halfway_meteor_strike`, `half_field_no_look_rabona_wonder`)

| Clip | Referee `(x, z)` m | Ball at the ref plane (z 30) | Measured | Keeper |
| --- | --- | --- | --- | --- |
| Meteor | **(1.1, 30.0)** | 1143 ms, (−0.22, 2.29): passes 1.32 m to his right at head height | contact 25 px (camZ 59.3); pass **48 px** (camZ 45.0); culled at depth < 6.5 (≈1371 ms); reaction shot 25 px | **override: blown back** |
| Rabona | **(−0.2, 30.0)** | 1358 ms, (−0.58, 4.98): passes over him | 25–29 px (bucket 30) | base plan unchanged (dive) |

**Referee timeline (relative to `tPass = ballCrossesZ(30)`):**

| Time | Meteor ref | Rabona ref | Props / cue |
| --- | --- | --- | --- |
| 0 → `tPass − 33` | `ref_watch` (whistle at chest; 2-frame weight shift, 500 ms) | `ref_watch` | — |
| `tPass − 33` → +400 | `ref_blast_0/1`, 50 ms flutter (hair streaming, lanyard and whistle flapping, arm shielding the face) | `ref_duck` (crouch, hand on head) then `ref_blast_0/1` for 250 ms | cue `wind_whoosh` at `tPass − 50` |
| `tPass` | yellow card prop (fixed 4×5 px) flies from the shirt pocket: `v = (0, +2.0, −6.0)` m/s, 2-frame tumble (face/edge) every 3 ticks, culled after 700 ms or off-screen | — | — |
| reaction shot | `ref_card_lost` (patting pockets, 250 ms loop) + `?` | `ref_watch` | — |

**Meteor keeper override (keeper clock):**
- Keep the base shuffle track (900–1300 → x 0.35).
- Replace the `dive_high` with: `brace_wind` 1700–1800 (forearms crossed in front of the face), then `blown_back` from (0.35, 0.8) to **(0.10, −1.5)**, apex 0.6 m. Push at authored 1800, land at authored 1950, which is 2100 on the wall clock after the 150 ms impact freeze.
- Then `tangled_net`, reparented to `inNetBand`.
- The ball enters at x 1.30, which is 27 px right of the keeper at depth 17.5, so there is no overlap.

**Krillion fireworks & confetti (both clips):**
- Fireworks: the existing ring system extended to 4 slots, firing 3 bursts at `impactAt + freeze`, +180 and +360 ms at sky `(196, 48)`, `(446, 40)`, `(204, 88)` (4th slot `(436, 92)` is used by the C.3 volley). All are **outside the banner centre column x 220–420** and inside the phone band x 184–456 (PB05a §10); the existing slots `(186, 44)` / `(454, 56)` already follow this. Each burst is a ring plus 8 crackle sparks of 1 px.
  - Matchday: `#FF5FC8` / `#38CFE8` / `#FBD65D`.
  - Winter: `xmas_fairy_crimson[0]` / `xmas_fairy_gold[0]` / `xmas_fairy_pine[0]`.
  - Today `fireworks: true` is set only on the meteor; the rabona gets the same flag through the gimmick plan, not by editing `ANIMATION_TIMELINES`.
- Confetti rain: starts at `impactAt + 300` and continues through the celebration (Part C).

**Winter:** a snow swirl of 16 flakes streams along the ball path past the referee, and the existing `aurora_sleigh` FX stays. Since 2026-12-24 Santa crosses the visible window once during the celebration, just under the score bar (hidden where only grass shows there), and the aurora flash lights the stands behind the goal and the players.
**Reduced motion:**
- Referee: `ref_blast_0` held, no flutter alternation, card shown resting on the turf (no flight).
- Keeper: blown back as a 2-frame swap (`brace_wind` → `tangled_net`) with no arc.
- No fireworks (existing rule). Confetti at 30 % density, no sway.

#### B.3.3 `t5_stadium_cat` — Easter Egg Pitch Invader (overlay on any Half Field Shot)

- **Roll:** `catCameo = forceCat || (fnv1a32(cosmeticSeed + ":cat") % 8 === 0)`, which is **12.5 %**, deterministic per prompt. `cosmeticSeed` is a new optional field on `PLAY_ANIMATION` (`contracts/stage.ts`: `readonly cosmeticSeed?: number`; cosmetic only, never sent to the server). The shell sets `fnv1a32(\`${matchId}:${promptIndex}\`)`. If it is absent, `animationSequence` is used. Never `Math.random` (pixelcore rule 10).
- **Debug:** `?debug=1&cat=1` forces it. `/animation-lab` gets a "Force cat cameo" toggle. `?gimmicks=0` disables all gimmicks for A/B checks.
- **Staging:** the goal-view hold `[impactAt + freeze, reactionCutAtMs)`, which is 683 / 683 / 583 ms for lob / meteor / rabona.
  - Camera at z 16. The literal 16.5 m box line is *behind* the camera at that moment, so the cat walks the **front edge of the six-yard-box/penalty-spot zone at z = 8.0** (depth 8 → 50 px/m).
  - It trots from x **+2.6 → +1.8** (screen x 450 → 410), feet y 321. That is inside the PAR and the phone band, below the goal line (row 249 at camZ 16; all cat numbers verified with the scratch sampler), and clear of the ball and keeper in the net.
  - **Size: 26×15 px** (body 0.5 m, shoulder 0.3 m). Long dimension ≥ 14 px.
- **Beats:** `cat_trot_0…3` held 83 ms, 1.6 m/s, distance-driven (no skate), for 500 ms. Then `cat_sit`. Then `cat_look` (head to camera) with a 1-frame blink at +200 ms, held to the cut. Cue `cat_chirp` at sit.
- **Safe area:** PB05a guarantees no chrome over the PAR during `reveal_*`. V-AM5 still checks the cat rect against the reveal pill rect at 1280×800 and 390 px.
- **Winter:** red scarf. **Reduced motion:** trot cycle at 6 fps (166 ms holds), same path.

### B.4 Gimmick assignment (fixed per clip)

| Animation | Primary gimmick | Accent |
| --- | --- | --- |
| `outside_box_top_bins_curler` | `t3_free_kick_wall` | LED `TOP BINS!` |
| `outside_box_edge_half_volley` | `t3_closing_pair` | — |
| `outside_box_dipping_knuckleball` | `t3_led_cameraman` | LED `WHAT A HIT!` |
| `screamer_30_yard_thunderbastard` | `t4_linked_wall` | rival manager in the reaction shot (staging cheat); existing LED `SCREAMER!` |
| `screamer_bicycle_scorpion_kick` | `t4_pigeons_flash` | existing LED `SCREAMER!` |
| `screamer_banana_trivela_rocket` | `t4_drone_flash` | existing LED `SCREAMER!` |
| `half_field_center_circle_lob` | `t5_off_his_line` | `KEEPER CAM`; seeded `t5_stadium_cat` |
| `half_field_halfway_meteor_strike` | `t5_wind_blast` (keeper blown back) | fireworks + confetti; seeded cat |
| `half_field_no_look_rabona_wonder` | `t5_wind_blast` (ref duck; keeper base dive) | fireworks + confetti; seeded cat |
| Tier 1–2, misses | none | — |

Both PRD gimmick sets per tier are covered: Tier 3 A on 2 clips and B on 1; Tier 4 A on 1 and B (pigeons/drone variants) on 2; Tier 5 A, B ×2 and C seeded. The Mythic `1× Rarity Upgrade` (Casual) plays the upgraded clip, so it gets that clip's gimmick. That is purely visual.

### B.5 New sprite inventory (for the proof sheets)

| Sheet / role | Frames | Buckets | Number decal |
| --- | --- | --- | --- |
| Rival defender | `def_ready`, `def_hop_load`, `def_hop_air`, `def_look_back`, `def_linked`, `def_recoil`, `def_sprawl`, `def_hands_hips`, `def_close_run_0/1`, `def_block`, `def_slide` (12; mirrored where sided) | 44, 68 · 96 for `def_linked`, `def_recoil` only | none (plain backs, rival numbers omitted at this size) |
| Draught excluder | `exc_lie`, `exc_look`, `exc_facepalm` (3) | 44 (lying cells 64×20) | — |
| Referee | `ref_watch_0/1`, `ref_blast_0/1`, `ref_duck`, `ref_card_lost_0/1` (7) | 20, 30, 44 | — |
| Rival manager | `mgr_hands_head_0/1`, `mgr_turn` (3) | 68 (reaction shot only) | — |
| Cameraman | `cam_idle`, `cam_flinch`, `cam_fall` (3) | 20, 30 | — |
| Photographer | `photo_ready`, `photo_shoot` (2 + standing variant 2) | 14, 20, 30 | — |
| **Keeper sheet additions** | `drink_0/1`, `panic_turn`, `sprint_back_0/1`, `tumble_net`, `tangled_net_0/1`, `brace_wind`, `blown_back` (10) | drink: 14, 20 + 44 (inset) · panic / sprint: 20, 30, 44 · tumble / tangled / brace / blown: 44, 68 | keeper has no back number |
| Code-drawn | pigeon/robin (idle 2, flap 2), drone (hover 2, tilt 1), bottle/mug (2), card (2), camera rig (part of NPC frames), feathers, LED texts `TOP BINS!` / `WHAT A HIT!` (via `buildLedPulseBanner`), shock icons (B.0.4) | fixed | — |
| Stadium Cat | `cat_trot_0…3`, `cat_sit`, `cat_look`, `cat_blink` (7) | single size, cell 32×20 | — |

---

## Part C — Generic Tiered Post-Goal Celebrations (PB05b) & Signature Hook (PB06/PB07)

### C.1 Assignment and IP guard rails

| Tier | Clips | `GenericCelebrationId` | Facing / number | Camera |
| --- | --- | --- | --- | --- |
| Tap In, Inside the Box | 5 of 6 (all except the walk-in) | `fist_pump` | back view, number shown | lock |
| Tap In walk-in | `tap_in_goal_line_walk_in` | **none**: its authored `celebrate_point` (contact + 83 ms → end, `coversReaction`) *is* its celebration | front | lock |
| Outside the Box | all 3 | `knee_slide` | ¾ back, number per the §H rule | lock (follows striker z, unchanged) |
| Screamer | thunderbastard | `acrobatic_backflip` | back view; inverted tuck frames hide the number | reaction shot + 2× smash zoom |
| Screamer | bicycle, trivela | `power_roar` | front-facing, number hidden | reaction shot + 2× smash zoom |
| Half Field | all 3 (rabona keeps 2 swagger steps as its lead-in) | `cold_shrug_arms_wide` | front-facing | reaction shot; confetti + fireworks |

**Silhouette rules that keep generic celebrations clear of Phase 2 signatures** (PRD §4.4; open decision E2):

- `cold_shrug_arms_wide`: arms **wide and low**, palms up, shoulders raised, deadpan face, no arm crossing, no shiver loop. It must not read as the PB07 *Shivering Shrug* homage (arms crossed, rubbing shoulders, shivering).
- `power_roar`: arms **down and back**, fists clenched at hip height, chest out, head tilted back. It must not read as the PB07 *Grizzly Roar* (arms raised, claws out, bear stance).
- `acrobatic_backflip`: rotation only about the lateral axis; the landing is a two-arm "V". No 180° yaw spin and no arms-down stamp landing, so it never resembles *Air Spin Leap*.
- `fist_pump`: one arm, closed fist. Never two index fingers to the sky (*Skyward Point* is a PB07 homage).

### C.2 Timing model (overlaps `reveal_playing`, spills into `reveal_holding`, always skippable)

`celebrationStartMs`:
- lock clips: `impactAtMs + STATIC_REACTION_DELAY_MS` (unchanged reaction time);
- dolly clips: `reactionCutAtMs` (the cut hides the turn to camera);
- rabona: `reactionCutAtMs` with a 334 ms swagger lead-in counted inside the celebration.

The celebration **replaces** the generic reaction windows built by `buildReactionWindows` (celebrate_jump → lateral run → celebrate_point, or run → point after a dolly). The existing 1.5 m lateral run is removed for goals and replaced by the celebration's own lateral offset (knee slide only). Tests that assert the old lateral-run positions are updated in the same PR. Ball, keeper and contact timing are untouched.

**Keeping celebrations inside the PAR (PB05a §10):**
- **Reaction-shot framing (dolly clips).** At `reactionCutAtMs` the camera cuts back to the striker with `camX = clamp(0.75·striker.xM, −3, 3)` instead of 0. Today the trivela striker lands at screen x 149 (and 71 after the old lateral run), outside the PAR. With the rule (verified with the scratch sampler) the strikers land at x 308 · 310 · 277 (Screamer: thunderbastard, bicycle, trivela) and 306 · 303 · 337 (Half Field: lob, meteor, rabona). It is a hard cut, so no pan is visible. `framingCamX` before the cut is unchanged.
- **Knee slide direction.** The slide travels **toward screen centre**: `σ = sign(320 − strikerScreenX)`. The total travel (0.6 + 0.15 + 1.2 = 1.95 m ≈ 101 px at the striker gap) is clamped so the feet stay within x 214–426, which is the PAR minus the sprite half-width. Example: curler striker at x 247 → slides right to x ≈ 348.
- **Backflip lift** apex 47 px puts the head at row ≈ 164 (≥ 160). **Smash zoom** frames the striker fully (C.3.1).

**Epilogue for clips whose celebration outlives `durationMs`.** `complete` still fires at `durationMs`, so UI flow, the watchdog and every existing timing stay identical. Instead of `resetActorsToRest()`, the controller enters an epilogue that plays the rest of the celebration:

```
CLIP PLAYING ──complete (unchanged ms)──▶ CELEBRATION_EPILOGUE (≤ CELEBRATION_EPILOGUE_MAX_MS = 1000)
       │                                          │ elapsed ≥ end      ──▶ resetActorsToRest() → idle
       │                                          │ RESET_STAGE · SET_PHASE(preview|answering|summary|idle) · PLAY_ANIMATION · SET_SKIN ·
       │                                          │ SET_THEME · SET_REDUCED_MOTION · tab hidden · context lost · destroy
       │                                          └──────────────────▶ resetActorsToRest() on the SAME tick (no tween)
       └─ advance during reveal_playing → RESET_STAGE (existing) → rest
```

- During the epilogue: `state.phase = "celebrating"` (the existing union member) and `getPlayback()` returns `{ status: "idle" }`. The `useMatchFlow` watchdog only runs in `reveal_awaiting_impact | reveal_playing`, so it never sees the epilogue.
- **Which commands cut it (verified dispatch sites, §0.1).** `SET_PHASE` comes only from `matchReducer.ts`, for `preview` (next prompt or new match), `answering` and `summary`. Nothing is dispatched between `complete` and the player's advance, so nothing can kill the 600–900 ms Half Field epilogue early.
  - These phases cut the epilogue: `preview`, `answering`, `summary`, `idle`.
  - A `SET_PHASE("celebrating")` (no dispatcher today) is **ignored** while the epilogue runs. The reducer must not overwrite `phase: "celebrating"` with it, and must not restart anything.
  - `SET_PAUSED` (match menu open) **freezes** the epilogue with the ticker; it does not cut it.
  - The epilogue sets `phase` *after* `completeStageAnimation` has set `idle`, in the same tick.
- The world is sampled frozen at `durationMs` (camera, keeper, ball, NPC end states). Only the striker (celebration sampler), confetti, fireworks, icons and cues advance. Epilogue ticks still use the fixed 60 Hz accumulator.
- **`useMatchFlow.advancePrompt` change:** dispatch `RESET_STAGE` from `reveal_holding` as well (today only from `reveal_playing`). Skip is then explicit, not dependent on `SET_PHASE` semantics. `skipGuardMs` (400) is unchanged.
- PB05a: the floating prompt card stays collapsed through the epilogue and re-expands on the next `preview`.

**Measured fit (celebration length → epilogue needed):**

| Tier | Celebration length (ms) | In-clip time left (ms) | Epilogue (ms) |
| --- | --- | --- | --- |
| Tap In / Inside (fist pump) | 900 | 587–1170 | 0–313 (rebound poach only) |
| Outside (knee slide) | 970 | 920–970 | 0–50 |
| Screamer (roar / backflip) | 1000 | 900–1150 | 0–100 |
| Half Field (shrug) | 1400 | 500 / 800 / 500 | **900 / 600 / 900** |

### C.3 Beat sheets (ms from `celebrationStartMs`, 60 Hz quantized)

`lift` uses the existing `liftKeys` → `liftPx = round(STRIKER_PX_PER_M · liftM)` path. Envelopes are EVC keys (A.2).

**`fist_pump` (900 ms)**

| ms | Frame | Lift / envelope | FX / cue |
| --- | --- | --- | --- |
| 0–83 | `fist_pump_load` | `c3` | cue `cheer_swell` (tier gain) |
| 83–250 | `fist_pump_up` | lift `0.12·4u(1−u)` m (6 px peak) | — |
| 250–333 | `fist_pump_load` | `c3` first 50 ms (landing) | dust puff ×1 |
| 333–500 | `fist_pump_up` | lift as above | — |
| 500–583 | `fist_pump_load` | `c3` | dust puff ×1 |
| 583–900 | `fist_pump_up` | breath `c1` every 250 ms | — |

**`knee_slide` (970 ms)**: direction `σ = sign(320 − strikerScreenX)` (toward centre, PAR-clamped, C.2), lateral only (the striker is not depth-scaled).

| ms | Frame | Motion | FX / cue |
| --- | --- | --- | --- |
| 0–166 | `run_0` → `run_1` (2 strides) | 0.6 m lateral, distance-driven | — |
| 166–250 | `slide_drop` | 0.15 m, `c3` | cue `turf_slide` |
| 250–670 | `slide_glide` (static kneeling pose, so easing the translation is correct here; friction, no feet) | 1.2 m lateral, `easeOutCubic` | spray: 3 particles every 2 ticks from the knee landmark; turf `turf[3..5]` or snow `xmas_snow_pitch[4..5]`; life 250 ms, gravity 9.8 m/s² (projected) |
| 670–970 | `slide_arms_up` | breath `c1` | cue `cheer_swell` |

Mirrored frames are used when `σ < 0` (they join `getMirroredOptionAFrameIds()` automatically through the schedule's `mirrorBase`).

**`acrobatic_backflip` (1000 ms, thunderbastard)**

| ms | Frame | Motion | FX / cue / camera |
| --- | --- | --- | --- |
| 0–117 | `flip_crouch` | `c3` | — |
| 117–284 | `flip_tuck_0` (inverted ≈135°, number hidden) | lift arc apex **0.9 m** (47 px), parabola over 117–450 | — |
| 284–450 | `flip_tuck_1` (inverted ≈225°, number hidden) | — | — |
| 450–533 | `flip_land` | `c3` first 50 ms | dust ×2; cue `cheer_swell` |
| 533–1000 | `arms_v` | — | **2× smash zoom** 533–1000 (C.3.1) |

**`power_roar` (1000 ms, bicycle, trivela)**

| ms | Frame | Envelope | FX / cue / camera |
| --- | --- | --- | --- |
| 0–250 | `roar_load` (front, hunched) | `c3` last 50 ms | — |
| 250–750 | `roar_peak` | `s2` first 33 ms | **2× smash zoom** + 1-tick edge flash + 0.3 trauma (cap 4 px under the zoom); cue `cheer_swell` |
| 750–1000 | `roar_peak` | breath `c1` | zoom off (hard cut back to 1×) |

**`cold_shrug_arms_wide` (1400 ms; rabona: `swagger_0` 0–167, `swagger_1` 167–334, then the same sequence compressed into 334–1400)**

| ms | Frame | FX / cue |
| --- | --- | --- |
| 0–233 | `shrug_wide` (shoulders up) | confetti rain starts (if not already running from B.3.2); fireworks volley (3 rings, 0 / 180 / 466 ms; since 2026-12-24 placed below the score bar and above the boards, so phones see them) |
| 233–466 | `shrug_settle` | cue `cheer_swell` (T5 gain) |
| 466–700 | `shrug_wide` | — |
| 700–1400 | `shrug_settle` + breath `c1` | `firework_pop` ×3 follow the rings |

#### C.3.1 Tier 4 smash zoom (pixel-safe)

- Uses the existing integer `worldContainer.scale = 2` path. It is centred on the striker's chest (`screenY = 327 − 70`) instead of the ball: `offset = round(windowCentre − chest × 2) + shake × 2`. `windowCentre` is the centre of the PB05a fit window, which is (320, 180) when the full core is visible.
- Measured fit: striker feet land at y 320 and head at y ≈ 88, so the whole striker stays in frame.
- A hard cut in and a hard cut out. This is a "smash zoom" beat, not a tween; fractional zoom is banned (invariant 2).
- Reduced motion: no zoom, no flash, no trauma.

#### C.3.2 Confetti (Tier 5) and fireworks

- **Confetti:** one `ParticleContainer` (pixi 8.23, `dynamicProperties: { position: true, color: true, uvs: true }`), capacity **160**, preallocated `Particle`s on two textures (2×1 and 1×2 px).
  - Spawn 12 per 100 ms across the **fit window** `x ∈ [window.x + 4, window.x + window.w − 4]`, `y = window.y − 4` (PB05a §10: screen-space effects use the window, not the 640×360 core).
  - Fall 40–70 px/s, seeded per particle.
  - Flutter = swap texture between 2×1 and 1×2 every 6–10 ticks (held steps).
  - Sway ±1 px every 8 ticks. Positions rounded.
  - Matchday: `#FF5FC8 #38CFE8 #FBD65D #F3F6F5 #8BE04E`. Winter: fairy gold, crimson, pine, frost + `#F9FBFB`.
  - Stops spawning at celebration end; particles live ≤ 1200 ms.
- **Fireworks:** the existing ring system (`spawnFireworkRing`) generalized to N slots with a fixed array of 4. No per-spawn object allocation.
- **Reduced motion:** confetti at 30 % (cap 48), no flutter, 30 px/s; no fireworks.

### C.4 New frames (striker **and** bear sheets; same pose tables)

| Frame | Pose | Baked squash | Facing | `showNumber` rule |
| --- | --- | --- | --- | --- |
| `fist_pump_load` | knees bent, right fist at hip | `[1, −2]` | back | §H 2-tier rule (expected full) |
| `fist_pump_up` | right arm straight up, fist closed, left arm down | `[−1, 2]` | back | full |
| `slide_drop` | dropping to the knees, ¾ back (yaw 30° toward σ) | `[1, −2]` | ¾ back | §H rule (expected partial or full) |
| `slide_glide` | on the knees, torso leaning back, arms spread | `[0, 0]` | ¾ back | §H rule |
| `slide_arms_up` | kneeling upright, both fists up | `[0, 0]` | ¾ back | §H rule |
| `flip_crouch` | deep crouch, arms back | `[2, −4]` | back | full |
| `flip_tuck_0` | tucked, inverted ≈135° | `[0, 0]` | inverted | hidden; add to `FRONT_FACING_OPTION_A_FRAMES` (inverted class, like `bicycle_smear`) |
| `flip_tuck_1` | tucked, inverted ≈225° | `[0, 0]` | inverted | hidden (as above) |
| `flip_land` | landing crouch | `[2, −3]` | back | full |
| `arms_v` | standing, both arms up in a V | `[−1, 2]` | back | full |
| `roar_load` | front, hunched, fists at hips | `[1, −2]` | front | hidden (front-facing list) |
| `roar_peak` | front, chest out, head back, arms down and back | `[0, 1]` | front | hidden |
| `shrug_wide` | front, arms wide and low, palms up, shoulders raised | `[0, 0]` | front | hidden |
| `shrug_settle` | front, shoulders down, arms still wide | `[0, 0]` | front | hidden |

- **Sheet growth:** 75 + 14 = 89 frames, so 12 rows. Striker and bear sheets grow from `1408×1760` to **`1408×2112`**.
- The baker's dead-band rules (§H) must stay green: no new frame inside `backDot (0.355, 0.385)`, `roll (75°, 100°)` or coverage `(0.15, 0.45)`. The baker already fails hard on that.
- **Proof gate:** `docs/pb05b-proof/proof-celebrations-{human,bear}.png` plus GIFs per celebration. They must be approved before baking (codixel; revision spec §E.5).
- **PB06 note:** these frames are authored as **base-body rig poses**, so PB06's layered rig inherits them for every skin.

### C.5 Signature Celebration hook (types only in PB05b; registry stays empty until PB07)

```ts
// src/contracts/celebrations.ts (new)
import type { GoalAnimationId, GoalTier } from "./game";

export const GENERIC_CELEBRATION_IDS = [
  "fist_pump",
  "knee_slide",
  "acrobatic_backflip",
  "power_roar",
  "cold_shrug_arms_wide",
] as const;
export type GenericCelebrationId = (typeof GENERIC_CELEBRATION_IDS)[number];

/**
 * Reserved signature ids. PB05b declares them; nothing registers them until PB07.
 * `air_spin_leap` is the Ronaldo-homage "Siuu"-style leap and is EXCLUSIVE to that skin family.
 */
export const SIGNATURE_CELEBRATION_IDS = [
  "air_spin_leap",
  "skyward_point",
  "samba_shimmy",
  "shivering_shrug",
  "grizzly_roar",
  "trident_salute",
] as const; // PB07 may append; never remove
export type SignatureCelebrationId = (typeof SIGNATURE_CELEBRATION_IDS)[number];

export type CelebrationId = GenericCelebrationId | SignatureCelebrationId;

/** Compile-time guard: generic and signature ids can never overlap. */
type AssertDisjoint<A, B> = [Extract<A, B>] extends [never] ? true : never;
export const CELEBRATION_ID_SETS_DISJOINT: AssertDisjoint<GenericCelebrationId, SignatureCelebrationId> = true;

/** Ownership of exclusive signatures (PRD §4.4: Air Spin Leap only for the Ronaldo homage skin). */
export const AIR_SPIN_LEAP_OWNER_FAMILY = "homage_ronaldo" as const; // PLACEHOLDER id, PB07 confirms

export type SignatureTier = Extract<GoalTier, "screamer" | "half_field">;
export type GoalAnimationIdForGoal = Exclude<GoalAnimationId, `miss_${string}`>;

export interface SignatureCelebrationHook {
  readonly celebrationId: SignatureCelebrationId;
  /** Exactly one skin family may own an exclusive signature. */
  readonly ownerSkinFamily: string;
  readonly exclusive: true;
  readonly tiers: readonly SignatureTier[];
  /** PB06 base-body rig frame ids (validated against the rig manifest at load). */
  readonly frames: readonly string[];
  /** 800–1500 ms, same skippability and epilogue rules as generic celebrations. */
  readonly durationMs: number;
}

/** Keyed by skin family. Empty in PB05b. */
export type SignatureCelebrationRegistry = ReadonlyMap<string, SignatureCelebrationHook>;

export interface CelebrationPlan {
  readonly id: CelebrationId;
  readonly source: "generic" | "signature";
  readonly startMs: number;
  readonly durationMs: number;
  readonly leadIn?: "swagger";
}

// src/engine/stage/celebrationPlan.ts (new)
/** The VALUE type is GenericCelebrationId, so assigning "air_spin_leap" here is a compile error. */
export const GENERIC_CELEBRATION_BY_ANIMATION: Readonly<
  Record<GoalAnimationIdForGoal, GenericCelebrationId | null>
> = {
  tap_in_back_post: "fist_pump",
  tap_in_rebound_poach: "fist_pump",
  tap_in_goal_line_walk_in: null, // authored celebrate_point is its celebration
  inside_box_near_post_drive: "fist_pump",
  inside_box_penalty_finesse: "fist_pump",
  inside_box_acrobatic_header_chip: "fist_pump",
  outside_box_top_bins_curler: "knee_slide",
  outside_box_dipping_knuckleball: "knee_slide",
  outside_box_edge_half_volley: "knee_slide",
  screamer_30_yard_thunderbastard: "acrobatic_backflip",
  screamer_bicycle_scorpion_kick: "power_roar",
  screamer_banana_trivela_rocket: "power_roar",
  half_field_center_circle_lob: "cold_shrug_arms_wide",
  half_field_halfway_meteor_strike: "cold_shrug_arms_wide",
  half_field_no_look_rabona_wonder: "cold_shrug_arms_wide",
};

export function resolveCelebration(input: {
  readonly animationId: GoalAnimationIdForGoal;
  readonly tier: GoalTier;
  readonly skinFamily: string | null;
  readonly registry: SignatureCelebrationRegistry; // pass EMPTY_SIGNATURE_REGISTRY in PB05b
}): CelebrationPlan | null;
// 1. If skinFamily has a hook whose tiers include `tier` → signature plan.
// 2. Else GENERIC_CELEBRATION_BY_ANIMATION[animationId] (null → keep the clip's authored reaction).

export function validateSignatureRegistry(registry: SignatureCelebrationRegistry): void;
// Throws if: an exclusive id is owned by more than one family; `air_spin_leap` is owned by any family
// other than AIR_SPIN_LEAP_OWNER_FAMILY; a hook's tiers include a non-signature tier; durationMs ∉ [800, 1500].
```

**Rules:**
- Signatures fire only on Tier 4–5 goals, in every mode (cosmetic, 0 score effect, Ranked-safe).
- If a signature exists for the equipped skin, it **replaces** the generic celebration for that goal. Otherwise the generic table applies.
- PB06 wires `skinFamily` from `ModularSpriteRigSpec`. PB07 registers hooks and calls `validateSignatureRegistry` at boot (dev throws, prod logs and falls back to generic).

---

## Part D — Audio, Performance & Verification

### D.1 New procedural cues (`soundEngine.ts`)

Stage → UI wiring:
1. `StageAnimationEvent.type` gains `"cue"` with `cue: StageCueId` and `atMs`. Each cue is emitted **once from the sim clock** (like `touch`), during the clip and the epilogue.
2. `useMatchFlow` forwards it as `{ type: "stage_cue", cue }` when the beat is `reveal_awaiting_impact | reveal_playing | reveal_holding` (holding is needed for epilogue cues).
3. `playMatchSoundEvent` maps it through `STAGE_CUE_SOUND: Record<StageCueId, SoundId>` and passes `{ theme, tier }`.

All new cues sit at priority ≤ 3, so they can never steal `kick_*` (4–5), `net_swish` (4) or `goal_fanfare` (5).

| `SoundId` | Bus | Prio | Cooldown ms | Max | Recipe (attack · body · tail), gain floor 0.001 |
| --- | --- | --- | --- | --- | --- |
| `wall_gasp` | crowd | 2 | 600 | 1 | pink noise band-pass 600→900 Hz, 40 ms attack, 350 ms decay + two detuned triangles 220/277 Hz with 5 Hz vibrato ("ooh") |
| `shutter_flash` | sfx | 1 | 90 | 2 | two white-noise ticks (4 ms, high-pass 3 kHz) 25 ms apart + 6 kHz sine blip 15 ms. Variant `camera_bump`: 90 Hz sine thump 60 ms + 1.8 kHz band-passed clack 20 ms |
| `bird_flutter` | sfx | 1 | 800 | 1 | pink noise band-pass 2.2 kHz, square LFO AM at 18–24 Hz (seeded), 3 stuttered bursts over 450 ms |
| `drone_whir` | sfx | 1 | 800 | 1 | saw 180 + 360 Hz, low-pass 1.2 kHz, pitch glide 180→260 Hz over 500 ms, fade |
| `bottle_drop` | sfx | 2 | 500 | 1 | triangle 520→380 Hz "tok" 70 ms + bounce repeat at +450 ms −8 dB. Winter mug: sine 1.9 k + 2.7 k partials, 120 ms clink |
| `panic_slide` | sfx | 2 | 800 | 1 | slide-whistle sine 1400→500 Hz over 280 ms, 7 Hz vibrato |
| `wind_whoosh` | sfx | 3 | 600 | 1 | white noise through a band-pass sweep 400→2400→600 Hz, 500 ms; Winter adds a 6 kHz shimmer layer at −12 dB |
| `firework_pop` | sfx | 2 | 150 | 3 | 25 ms noise burst, low-pass 2 kHz + 8 seeded crackle ticks (3 ms, high-pass 5 kHz) over 300 ms |
| `turf_slide` | sfx | 2 | 600 | 1 | pink noise low-pass 900 Hz, 420 ms, gain follows the slide's easeOutCubic. Winter: high-pass 1.5 kHz granular crunch |
| `cheer_swell` | crowd | 3 | 1200 | 1 | pink noise band-pass 500–1500 Hz, 300 ms swell, 900 ms release; gain by tier T1/T2 0.35 · T3 0.55 · T4 0.75 · T5 0.9; T4–5 add a second band layer (1.8–3 kHz) |
| `cat_chirp` | sfx | 1 | 2000 | 1 | sine glides 700→1100 Hz (90 ms) then 900→1300 Hz (70 ms): a "mrrp" |

**Voice budget at the worst moment** (Tier 5 impact plus celebration start): `net_swish` 1 + `goal_fanfare` 1 + `firework_pop` ≤ 3 + `cheer_swell` 1 + `wind_whoosh` 1 + `cat_chirp` 1 = **8 ≤ `VOICE_CAP` 14**.
Mute, unlock and singleton rules are unchanged. Reduced motion does not mute anything; fewer flashes simply produce fewer shutter cues.

### D.2 Performance budget

| Budget | Target | How it is held |
| --- | --- | --- |
| Frame rate | 60 FPS steady on desktop Chrome and a 390 px mobile viewport (physical-device pass is still open from PB05) | the fixed 60 Hz sim stays; visuals apply once per rAF |
| Per-tick allocations | **0** in steady state (no `new`, closures, array growth or object spread inside `stepSimulationTick` / `applyAnimationSampleVisuals` for gimmick, celebration, particle or icon code) | `sampleGimmicks` and `sampleCelebration` write into caller-owned scratch structs. Fixed pools: NPC 8, props 6, icons 8, speedlines 12 sprites; confetti `ParticleContainer` 160; spray/dust/feather `ParticleContainer` 48. The existing `fxParticles.push` path migrates to a pool in the same PR. |
| Texture uploads during playback | **0** new uploads after `PLAY_ANIMATION`, except the existing dynamic pitch surface during dollies and its 6–10 frame redraw for the focal punch on lock clips (A.6.2, with fallback) | NPC atlas, EVC strips, ball stretch LODs, LED banners, vignette, the cut-in backdrop and the icon atlas are built on boot, theme rebuild or skin rebuild only |
| Draw calls | ≤ +6 versus PB04 worst case | single NPC sheet; icons and props share one atlas; two particle containers |
| GPU memory (new) | ≤ 8 MB | EVC ≈ 2.4 MB per (rig, mirror) built lazily; NPC sheet < 1.5 MB; striker/bear sheets +352 px rows |
| Sorting | ≤ 20 children per sortable band; re-sort only when a `zIndex` changes | B.0.3 |
| Reset / destroy | `RESET_STAGE` hides and returns every pooled object within the same tick. `destroy()` and theme/skin rebuilds destroy every texture they created. | texture-count baseline test after 20 PLAY/RESET cycles and after destroy (V-AM8) |

### D.3 Verification matrix

New test files go under `tests/engine/` and `tests/contracts/`. Names are proposals; the behaviours listed are the contract.

| ID | Checks | How |
| --- | --- | --- |
| **V-AM1** Timing invariants | For all 18 clips, both rigs: `contactTimeMs`, `flightStartMs`, `impactAtMs`, `durationMs`, `reactionCutAtMs`, keeper `pushAtMs`/`airMs`/`to`, `ballStart`, `ballTarget` are byte-identical to the **pre-PB05b snapshot fixture** `tests/fixtures/pb05b-timing-baseline.json` (§0.4; not `f45d063`). Ball position at `impactAtMs` equals `ballTarget`. Fingertip-save and woodwork contact tests still pass under the A.4.1 warp. **Reduced-motion dolly cut:** at the cut tick the warped ball is ≥ `REDUCED_MOTION_DOLLY_BALL_GAP_M` (8 m) beyond `endZM` for every dolly clip, lob and rabona included (A.4.1). Full suite green, with the §0.4 re-baselined assertions listed in the PR (none deleted or loosened). | unit (`pb05bMotionInvariants.test.ts`) + full `pnpm test` |
| **V-AM2** Pixel integrity | Every actor/NPC/prop/icon sprite has `scale ∈ {(1,1), (−1,1)}` on every tick of every clip; `worldContainer.scale ∈ {1, 2}`; all positions are integers. EVC variants: feet row equals the base, `|dH| ≤ 6` and `|dW| ≤ 3` total, digits keep ≥ 0.75 ink on every shown-number variant (#10 / #7 / #19, normal and mirror), no variant on a front-facing frame except `celebrate_*` landings; every EVC variant (striker, bear, keeper) has a closed outline exactly 1 px wide after `cleanAndReapplyOutline`. **Ball-to-boot offset stays 0 px** throughout `[contactTimeMs, flightStartMs]` (the focal punch starts at `flightStartMs + 2 ticks`, A.6.2). | unit with a mocked Pixi graph (existing lifecycle test pattern) + EVC buffer tests |
| **V-AM3** Motion cohesion | Retimed beat lists are contiguous and keep the contact window start. The per-clip `moveM` sum is unchanged, so the §C.1 1 % rule holds. Each retimed clip's anticipation HOLD is ≥ 117 ms (≥ 134 ms where A.3 says so). No lock-clip HOLD > 350 ms lacks the breath envelope. Every `w(t)` is monotonic with `w(0) = 0` and `w(1) = 1`. Keeper goal-dive chord set is identical (so `measureMaxDiveOverlap` is unchanged). | unit |
| **V-AM4** Juice caps & accessibility | Per-tier peak shake px ≤ the A.6.1 caps (sampled at 60 Hz). Hit-stops ≤ 150 ms (RM ≤ 83). `FlashBudget` never allows > 3 bright flashes per rolling second. Reduced motion: shake 0, zoom 1, focal punch off, no fireworks, no edge flash, envelopes off, and the RM dolly cut uses the warped `safeMs` (gap ≥ 8 m). Shake returns to exactly 0 within `1 / 1.6 s` of the last impulse. | unit; plus a Playwright pass with `prefers-reduced-motion: reduce` |
| **V-AM5** NPC placement & depth | Every tick of every gimmick clip, both rigs: (a) the ball draws behind an NPC iff `ball.zM < npc.zM`, and the keeper is in `inNetBand` iff `zM < −0.15`; (b) wall clearance ≥ 0.10 m (B.1.1), split gaps ≥ 0.6 m (B.1.2), linked-wall gap clearance ≥ 0.13 m (B.2.1), all **post-warp**; (c) every visible gag NPC has `screenX ∈ [8, 632]` and long dimension ≥ 14 px while its gag plays; (d) drawn/needed bucket ratio ∈ [0.77, 1.3] and cull at depth < 6.5 m; (e) every NPC `zM < striker.zM − 1`; (f) keeper overrides keep `measureMaxDiveOverlap` within the existing limit; (g) PB05a §10 rects: phone-critical gags (walls, keeper panic, referee, manager, cat) stay inside x 184–456; set dressing inside the GSR; nothing in the banner centre column (x 220–420, rows 0–160) between impact and the end of `reveal_*`; celebrations (feet, lift, slide) inside the PAR; the `KEEPER CAM` cut-in never overlaps the ball's screen bbox; the cat rect avoids the reveal pill at 1280×800 and 390 px. | unit + visual QA |
| **V-AM6** Gimmick determinism & themes | `B.4` table exact. The cat roll over 10 000 seeds is 12.5 % ± 1 %. The same seed gives identical `GimmickSample` sequences. `?cat=1` and `?gimmicks=0` work. Every gimmick resolves Matchday and Winter textures (no missing frame). Gimmicks never read mode, score or skin bonus (static import check: `gimmicks/*` imports nothing from `server/`, `repositories/` or scoring). | unit |
| **V-AM7** Celebrations & hook | `GENERIC_CELEBRATION_BY_ANIMATION` exact. The epilogue is ≤ 1000 ms and ends in rest. Each of the 8 cut triggers in C.2 returns the stage to rest **on the same tick**. `complete` fires at the unchanged `durationMs`. Advancing from `reveal_holding` dispatches `RESET_STAGE`. Type test: `// @ts-expect-error` assigning `"air_spin_leap"` to `GenericCelebrationId`. Runtime: no generic value is a signature id. `validateSignatureRegistry` rejects `air_spin_leap` for any family except `AIR_SPIN_LEAP_OWNER_FAMILY` and rejects duplicate owners. | unit + `tests/contracts/celebrationHook.test.ts` + `pnpm typecheck` |
| **V-AM8** Performance & lifecycle | 0 allocations per tick in steady state (instrumented counter around the tick in a test build). 0 texture uploads after `PLAY_ANIMATION`, except the pitch surface during dollies and the lock-clip focal punch (A.6.2). If a lock-clip punch frame exceeds 16.7 ms at 390 px, apply the A.6.2 fallback and log it. Texture count returns to baseline after 20 PLAY/RESET cycles, after theme toggles mid-epilogue and after `destroy()`. Chrome desktop and 390 px: 60 FPS in the `/?debug=1` HUD across all 18 clips, normal and reduced motion, both themes. Proof sheets approved. | unit + manual QA (honestly logged; "not run" stays "not run") |

**Regression gate (Phase 1 extension, `implementationPhases.md`):** `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, `git diff --check`, then visual QA at desktop and 390 px before `PB06` starts.

### D.4 Suggested implementation order (routing per `.agent/rules.md` §9)

1. **Proof sheets** (design gate): celebrations, NPC roles, keeper additions, cat. Get user approval. No game files before that.
2. **Engine core** (`antigravity/gemini-4-neon`): EVC + beat retiming + ball warp/stretch + keeper curves (Part A), new layers and depth bands, gimmick plans/solver/sampler, keeper overrides, epilogue state machine, smash zoom, focal punch.
3. **Helpers** (`codex/gpt-6.2-sol`, `medium`): sound recipes and cue table, particle pools, icon atlas, LED banners, `celebrations.ts` contract + registry validator, `useMatchFlow` cue routing and the `reveal_holding` reset.
4. **Bake** the approved sheets, run V-AM1…V-AM8, then PM review and the visual QA log in `sessionHandoff.md`.

---

## E. Open decisions for the user (do not assume)

| ID | Decision | Recommendation |
| --- | --- | --- |
| E1 | The Back-View frame cannot show the touchline, and the clip-start keeper is 14–15 px tall. So the rival manager is an **on-screen staging cheat in the reaction shot** (reads as touchline by costume), and the drinking keeper plays in a pre-impact **`KEEPER CAM` cut-in**. A corner "Touchline Cam" inset was rejected because phones crop it and the banner owns the top centre after impact (PB05a §10). | Accept both |
| E2 | Generic `cold_shrug_arms_wide` and `power_roar` silhouettes (C.1) are drawn to stay distinct from the PB07 *Shivering Shrug* and *Grizzly Roar* homages. Confirm, or rename/re-pose. | Confirm with the proof sheet |
| E3 | Stadium Cat: provide a reference image (codixel rule for complex subjects), or approve drawing it from scratch at 26×15 px. | A reference (any licence-safe cat photo or sketch) |
| E4 | Cat probability: **12.5 % (1 in 8)** for clean integer seeding, versus exactly 12 %. | 1 in 8 |
| E5 | Tap In gets a 1 px impact shake (today 0) and Outside the Box rises from about 1–2 px to a 3 px cap. | Accept (brief: 0–1 px Tap In → 6 px Half Field) |
| E6 | The walk-in keeps its authored `celebrate_point` instead of a generic Fist Pump. The rabona keeps 2 swagger steps before the Cold Shrug. | Keep (both are clip identity) |
| E7 | The half-volley uses a **split three-man wall** instead of a jump wall, because the measured ball height (0.88 m) cannot clear one. | Accept |
| E8 | Each `screamer` celebration adds a 2× smash zoom on the reaction shot (PRD "camera zoom-in"). This is the second use of the integer zoom after the Rabona impact. | Accept |

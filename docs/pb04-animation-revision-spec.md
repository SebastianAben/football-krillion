# PB04 — Animation Revision Spec (walk-in, run-up vocabulary, keeper audit)

| Attribute | Value |
| --- | --- |
| Status | Implemented 12 December 2026 with the user decisions on Q1–Q5 (all approved). Proof sheets: `docs/pb04-revision-proof/`. Deviations from the starting values are listed in `.agent/sessionHandoff.md` §0. |
| Date | 12 December 2026 |
| Builds on | `docs/pb04-option-a-keyframes-spec.md` (atlas, palette, bake pipeline, OA-1..7), `docs/pb04-backview-stage-spec.md` (projection), `docs/pb04-animation-polish-spec.md` |
| Code in scope | `src/engine/stage/backViewTimeline.ts`, `optionAFrameTimeline.ts`, `animationTimeline.ts` (walk-in only), `stadiumStageController.ts` (keeper frame select), `scripts/option-a-baker/poseTables.ts` |
| Runtime | PixiJS v8 only. No three.js outside `src/prototypes/**` and the offline baker (OA-1 unchanged). |
| Kit support | Unchanged. Exact-hex jersey/sock recolor, 7×9 number stamped after the mirror, `showNumber` measured by the baker. |

## How the evidence was gathered

- **Frame-exact data.** A throwaway vitest script sampled `sampleBackViewAnimation`, `selectOptionAFrame` and `selectOptionAKeeperFrame` every 1/60 s for all 18 clips on both rigs. A Python compositor then drew the real atlas cells at the projected positions. **Every ms below is timeline ms from these samplers.** "Contact" uses `contactTimeMs`. "Impact" uses `impactAtMs`.
- **Browser check.** `/?debug=1` was captured in Chrome via Playwright (desktop WebGL, Christmas theme). The captures matched the compositor pose for pose. Browser capture timing ran about 2× fast relative to the timeline, so no browser timestamps are quoted.
- **Clean-up.** All scratch files were kept outside the repo.

Ground-slide conversion used throughout:

- Camera height 2.9 m, gap 7.7 m, f = 400.
- At the striker's feet, 1 m lateral = **51.9 px** and 1 m in depth = **19.6 px**.
- The camera z-locks to the striker (`lockZM = striker.z + 7.7`), so running forward does not move the sprite on screen. It shows only as ground scroll and as the ball and goal growing.

---

## A. Diagnosis

### A.1 Goal-line walk-in (`tap_in_goal_line_walk_in`, c 600, i 1300, r 1480, dur 1900)

| # | Finding | Evidence |
|---|---|---|
| W1 | **The striker runs in place for 800 ms.** After contact the striker position freezes at `strikerContact`, because `runPosition = lerp(start, contact, poseTime / c)`. Meanwhile the frames keep cycling. | Windows `RUN@83 [0,600) · run_0 [600,682) · RUN@125 [682,1480)`. `spos` is constant at (1.4, 3.2) from 600 to 1900. |
| W2 | **The ball rolls in on its own.** One `roll` segment carries the ball 3.0 m from (1.0, 2.7) to (0.5, −0.3) at about 4.3 m/s. Nobody walks it in. | `ballPath: roll`. Flight runs [600, 1300]. |
| W3 | **The contact touch has no pose.** The "touch" is a held `run_0` frame for 82 ms: a mid-stride freeze with the left boot nudging. A special case (`leadBootDx −25 / −22`) fakes the boot-to-ball contact. | `resolveGroundedBallStart`, `optionAFrameTimeline.ts` walk-in case |
| W4 | **The keeper dives at nothing.** The keeper commits at 450, 150 ms *before* contact, toward x −0.7, while the striker runs to x +1.4. The dive spans 0.45 m lateral with **450 ms of airtime** (capped at max) at bucket 96. That reads as a slow float. | Keeper: `rush_0 [0,450) · dive_low_l [450,834) · save_stretch_l [833,984) · land_slide_l [983,1134) · beaten [1133,…)` |
| W5 | **The keeper stands back up before the goal.** `beaten` is a *standing* frame. The keeper is upright beside the ball at 1133, before it crosses at 1300. It looks like the keeper watches the ball roll past their feet. | Same sequence. See also K1. |
| W6 | **Run-up tempo is wrong.** RUN@83 is a 6 Hz step rate, faster than an elite sprint (≈4.5–5 Hz). After contact the cadence drops to RUN@125 with zero displacement. | — |

### A.2 Run-up sameness (all 18 clips, human rig; bear identical)

Here, "footfalls" counts run-cycle frame changes before contact. Glide is ground displacement during a held, non-cycle frame.

| Clip | c | Pre-contact sequence (collapsed) | Footfalls | Run-cycle distance | m / footfall | Held-frame glide |
|---|---:|---|---:|---:|---:|---|
| tap_in_back_post | 500 | RUN×6 › sidefoot_contact | 6 | 0.73 m | 0.12 | 3 px |
| tap_in_rebound_poach | 833 | RUN×6 › sidefoot_contact | 6 | 0.98 m | 0.16 | 2 px |
| tap_in_goal_line_walk_in | 600 | RUN×8 | 8 | 2.74 m | 0.34 | then 800 ms treadmill |
| inside_box_near_post_drive | 450 | RUN×2 › **windup_34 › smear_instep** | 2 | 0.11 m | 0.06 | windup 7 px |
| inside_box_penalty_finesse | 500 | RUN×3 › **windup_34** | 3 | 0.49 m | 0.16 | **windup 22 px** |
| inside_box_acrobatic_header_chip | 600 | RUN×4 › header_launch › header_strike_smear | 4 | 0.37 m | 0.09 | launch 10 px |
| outside_box_top_bins_curler | 550 | RUN×3 › **windup_34 › smear_instep** | 3 | 0.21 m | 0.07 | windup 15 px |
| outside_box_dipping_knuckleball | 550 | RUN×3 › **windup_34 › smear_instep** | 3 | 0.12 m | 0.04 | windup 6 px |
| outside_box_edge_half_volley | 800 | RUN×6 › chest_control › idle_1 › volley_smear | 6 | 0.19 m | 0.03 | — |
| screamer_30_yard_thunderbastard | 700 | RUN×5 › **windup_34 › smear_instep** | 5 | 0.57 m | 0.11 | windup 9 px |
| screamer_bicycle_scorpion_kick | 800 | bicycle_load (560 ms hold) › bicycle_smear | 0 | — | — | — |
| screamer_banana_trivela_rocket | 650 | RUN×4 › trivela_windup › trivela_smear | 4 | 0.25 m | 0.06 | windup 8 px |
| half_field_center_circle_lob | 500 | RUN×2 › **windup_34 › smear_instep** | 2 | 0.03 m | 0.01 | 3 px |
| half_field_halfway_meteor_strike | 600 | RUN×3 › **windup_34 › smear_instep** | 3 | **0.00 m** | 0.00 | — |
| half_field_no_look_rabona_wonder | 700 | RUN×5 › **windup_34** › rabona_cross_smear | 5 | **0.00 m** | 0.00 | — |
| miss_fingertip_save | 400 | RUN×1 › **windup_34 › smear_instep** | 1 | 0.05 m | 0.05 | windup 9 px |
| miss_hit_the_woodwork | 400 | RUN×1 › **windup_34 › smear_instep** | 1 | 0.05 m | 0.05 | windup 9 px |
| miss_skied_over_the_bar | 400 | RUN×1 › **windup_34 › smear_instep** | 1 | 0.05 m | 0.05 | windup 9 px |

What the table shows:

- **R1. Nine clips share one identical pre-contact sequence:** near-post, curler, knuckleball, thunderbastard, lob, meteor and all three misses. Each runs `RUN › windup_34 [c−350, c−80) › smear_instep [c−80, c) › contact_instep`. Only the number of RUN frames differs (1–5). The four Screamer and Half-Field drives also share `wrap_follow`. Rabona and finesse use the same windup.
- **R2. `windup_34` is held for 267–284 ms in 11 of 18 clips.** Seen from behind it reads as a knee-raise on one leg, not a backswing (sheet cell `windup_34`). The pose is baked from the lab curler at 420 ms. Back-view foreshortening hides the sagittal backswing.
- **R3. The run-ups are treadmills.** Real strides are 1.0–2.0 m per step. These clips cover 0.00–0.16 m per footfall. Meteor and rabona cover 0.00 m over 3–5 run frames. The approach distance from `strikerStart` to `strikerContact` is 0.0–1.2 m in 15 of 18 clips.
- **R4. The striker glides on one leg.** Position interpolates linearly over [0, c], so the striker keeps sliding through the windup hold. The worst case is penalty finesse at 22 px lateral.
- **R5. The run frames barely read as running.** `run_0..3` differ mainly in the feet, with tiny arm swing and no visible bob or heel kick. At 6 Hz they look like a jog in place.
- **R6. The knuckleball follow-through is a frozen jog.** It holds `run_1`, a mid-jog frame, for 660 ms ([720, 1380)).

### A.3 Keeper audit: every action in all 18 clips (from the samplers)

| Clip | Keeper frame sequence (ms) | What reads wrong |
|---|---|---|
| back_post | ready_0 [0,250) · set [250,400) · dive_low_l [400,667) · save_stretch_l [667,750) · land_slide_l [750,900) · **beaten [900,…)** | Dives the wrong way 100 ms before contact. The dive frame shows grounded at launch (K2). The keeper stands up at 900 (K1). |
| rebound_poach | set [150,300) · dive_low_r [300,500) · **parry [500,534)** · dive_low_r [533,550) · save_stretch_r · land_slide_r · **beaten [783,…)** | The upright, arms-up `parry` pops into an airborne low dive for 33 ms: horizontal → vertical → horizontal (K4). The keeper is standing at the second shot. |
| walk_in | rush_0 [0,450) · dive_low_l [450,834) · … · **beaten [1133,…)** | W4 and W5. |
| near_post | ready_0 [0,384) · set [383,534) · dive_low_r [533,717) · … · **beaten [917,…)** | **Grounded skate:** the keeper reaches target x at 600, before takeoff at 613. That is 65 px of skating flat on the turf, with a peak of **33 px in one tick** (K2). |
| finesse | set [350,500) · dive_low_l [500,767) · … · **beaten [1000,…)** | Wrong-way guess at contact is fine. Grounded launch: 32 px of skate (K2), then K1. |
| header | set [500,650) · dive_low_l [650,850) · … · beaten | 0.8 m wrong-way "low dive" against a 0.9 m-high ball. Reads as a stumble. |
| curler | **ready_1 at contact 550** · set [733,884) · dive_high_r [883,950) · save_stretch_r · … · beaten | Idle bob during the strike; `set` is tied to the dive cue rather than to the strike (K3). The lateral x eases out by 1050 while the keeper is still rising, then the keeper hovers about 200 ms (K5). |
| knuckleball | **ready at contact**, set [900,1050) · dive_high_r [1050,…) | Idle for 350 ms of flight. A horizontal layout dive moving **0.3 m** looks like a floating plank (K6). |
| half_volley | **ready at contact 800**, set [950,1100) · dive_high_r … | Idle for 300 ms of flight (K3). |
| thunderbastard | ready at contact · set [800,950) · dive_high_r [950,…) | Takeoff at 1033 comes **after impact at 1000**, so the keeper is grounded at impact. Plank dive of 0.2 m (K6). After the dolly cut, `beaten → ready_0` (K7). |
| bicycle | ready at contact 800 · set [850,1000) · dive_high_r … · beaten → **ready_0 at cut 1650** | K3 and K7. |
| trivela | set [700,850) · **rush_0 [867,1100)** · dive_high_r … · ready_0 at cut | `rush_0` (a forward sprint pose) is used for a pure *lateral* move, so the keeper moonwalks sideways at 31 px/tick (K8). Also K7. |
| lob | ready_0 [0,1150) · set · **ready_0 [1300,1667)** · rush_0 [1667,1850) · dive_high_l … · beaten | The keeper backpedals z 4.5 → 1.2 in `ready_0`, because the bucket-20 fallback maps `rush → ready_0`. Then the keeper backpedals in a forward-run pose: a moonwalk (K8). The "dive" covers **0.06 m** lateral, a plank at center. The lob drops onto a standing keeper (K1). |
| meteor | ready_0 until 1500 (contact 600) · set [1600,1750) · dive_high_r … · ready_0 at cut | 1000 ms idle bob while a 50 m rocket is in flight (K3). Also K7. |
| rabona | ready_0 until 1950 (contact 700) · set · dive_high_l … · ready_0 at cut | 1250 ms idle (K3). Also K7. |
| fingertip_save | set [300,450) · dive_high_r [450,517) · save_stretch_r [517,884) · land_slide_r [883,1234) · **recover [1233,…)** · ready_0 | The save apex is well timed. The keeper still skates grounded for 37 px (K2). Lying pops straight to upright `recover` with no get-up (K1). |
| woodwork | set [300,450) · dive_low_l [450,634) · land_slide_l · **recover [1033,…)** | A low dive at a 1.2 m-high ball, covering 1 m with 150 ms of air: a hop. Also K1. |
| skied | ready_0 / ready_1 bob for the entire clip | The keeper never reacts to the strike or the ball going over (K3). |

Systemic keeper defects:

- **K1. Lying → standing pop.** In all 15 goals, `land_slide → beaten` swaps a lying body for a standing, turned body 150 ms after landing. `beaten` is authored standing (`pelvis yaw 150`). On misses, `land_slide → recover` pops the same way.
- **K2. No push-off.** For the 83 ms launch (`KEEPER_LAUNCH_MS`), the horizontal dive frame is shown at yM = 0 while x already eases. The keeper looks like they fall flat, then levitate.
- **K3. `set` is tied to the dive cue, not the strike** (`setAt = cue.startMs − 150`). In 11 of 18 clips the keeper is still in the idle `ready` bob at contact. The `set` pose also reads the same as `ready` from the front, because the knee bend is sagittal and foreshortened (sheet cells `ready_0` and `set`).
- **K4. Upright `parry` inside an airborne low dive** (rebound poach).
- **K5. Lateral x is decoupled from the air arc.** `easeOutCubic` over [diveStart, reachesTarget] puts about 70 % of the travel in the first third of the window, independent of the parabola over [airStart, land]. The result is a zip, then a hover, or a grounded skate when the target time comes before takeoff.
- **K6. Layout dives for tiny lateral moves.** These clips use a full horizontal dive for 0.06–0.8 m of lateral travel: lob 0.06, thunderbastard 0.2, knuckleball 0.3, walk-in 0.45, rebound 0.5 and header 0.8.
- **K7. Small-bucket fallback breaks the aftermath.** In buckets 14 and 20, `beaten → ready_0` (and `rush`, `recover` likewise). After every dolly reaction cut (thunderbastard, bicycle, trivela, lob, meteor, rabona) the keeper stands in the ready stance after conceding.
- **K8. Wrong locomotion pose.** `rush_0` (a forward run) is used for lateral shuffles (trivela) and for backpedalling (lob).

Out of scope, noted for later:

- The rabona reaction (`swagger_0/1 @167` over [3000, 3500)) cycles a walk with no displacement.
- `dejected_*` holds are long but read acceptably.

---

## B. Goal-line walk-in redesign

**Intent.** The striker is through on goal. A shoulder-dip feint sends the keeper to ground on the wrong side. The striker takes it round with the outside of the right foot, strolls toward the line, stops the ball under the sole, toe-taps it over, and turns to the camera pointing *before* it crosses. The goal should feel calm, cheeky and certain.

**Timing decision.** Contact moves **600 → 1100**: contact now means the final toe-tap over the line. Impact (1300), reaction (1480) and duration (1900) do not change.

- **Why move contact.** All the walking now happens before contact, which the engine already supports: striker path keys and ball `approach.via` waypoints. With contact at 600 the redesign would need a new post-contact striker path and multi-touch ball flight, and the ball would still have to cover 3 m alone.
- **Effect on audio.** SFX and banner are driven by the stage `contact` and `impact` events, so they move with the event automatically. Only the kick SFX shifts, from 600 to 1100.
- **Silent touches.** The two dribble touches (150 and 550) emit no event (open question Q2).
- **Fallback if Q1 is rejected.** Keep c = 600 and add a `postContactCarry` striker path plus a two-segment post-contact ball path. The beats below still apply, with contact moved to `touch_round`.

### B.1 Beat sheet (lock camera, both rigs)

| ms | Striker frame (class, metres moved) | Ball (pitch m, y 0.11) | Keeper | Camera |
|---|---|---|---|---|
| 0–117 | `run_1` (LOCO 0.50) | (0.25, 2.85), rolling with the striker | `set` at (0, 0.8) | lock, z 11.0 |
| 117–233 | `carry_tap` (LOCO 0.50). **Touch A at 150**, silent. | Pushed to (0.42, 1.55) by 433, slowing | `set` → `rush_0` at 150 (moves toward the camera) | follows striker z |
| 233–350 | `run_3` (LOCO 0.50) | rolling | `rush_0` to (−0.15, 1.15) by 383 | |
| 350–450 | `chop_1` **feint**: shoulder dip, torso leans screen-left (LOCO 0.12) | (0.42, 1.55) → (0.58, 1.30) by 550 | `push_l` [383, 450): reacts 33 ms after the feint | |
| 450–533 | `run_0` sidestep right (LOCO 0.45) | | `smother_l` airborne [450, 533), apex 0.15 m, to (−0.80, 1.20) | |
| 533–650 | `touch_round` (HOLD). **Touch B at 550**: outside-right push past the keeper. | (0.58, 1.30) → (0.80, 0.40) by 1017, decelerating | `land_slide_l` [533, 700) (LYING; grounded, so not a HORIZONTAL frame) | |
| 650–850 | `walk_2` (LOCO 0.30) | rolling slowly | `lie_beaten_l` [700, 1000): head turns to follow the striker | |
| 850–1017 | `walk_3` (LOCO 0.30) | arrives under the sole at 1017 | | |
| 1017–1100 | `sole_roll` (HOLD): sole on the ball, chest up, right arm half-raised | static at (0.80, 0.40) = `ballStart` | `get_up_l` [1000, 1133) | |
| **1100** | **`toe_tap` contact** [1100, 1183) (HOLD) | Flight: roll to `ballTarget` (0.55, 0.11, −0.25), 0.65 m in 200 ms | `kneel_beaten` [1133, 1900): on knees, head turned to the net | z 8.55 |
| 1183–1900 | `celebrate_point` (front-facing): turns and points to the camera before the ball crosses | **impact 1300** | | Reaction 1480: **no lateral run and no `celebrate_jump`** for this clip. The point pose is held. |

### B.2 Geometry and engine changes

- **Striker path.** A polyline in pitch metres, distance-driven (§C.1):

  `(0.10, 3.29) → (0.33, 1.81)` [1.50 m: run_1, carry_tap, run_3] `→ (0.27, 1.71)` [feint 0.12] `→ (0.63, 1.44)` [sidestep 0.45] `→ (0.75, 0.85)` [walk 0.60].

  `strikerContact` becomes (0.75, 0.85), changed from (1.40, 3.20).
- **Ball start.** `ballStart = contactBallStart(strikerContact, false, camX, 0.45, toe_tap.contact.cx − ax)`. Delete the `leadBootDx` special case in `resolveGroundedBallStart`. The `approach.via` waypoints must end exactly at `ballStart` at 1017.
- **Keeper cue.** Start (0, 0.8). Smother lands at (−0.80, 1.20). The keeper's body is screen-left of the striker's path, so the two never overlap even though the keeper layer draws under the striker layer. Keeper and striker bboxes must not intersect over [450, 1900) (test F6).
- **Keeper size.** At camera z 8.55 the keeper (z 1.2) projects about 103 px tall, which selects bucket 96 (about 7 % undersize, acceptable). The keeper's ground y is about 334 px, fully on screen.
- **Ball check.** The roll from 1100 to 1300 moves at about 3.3 m/s and crosses z = 0 at about 1225.
- **Ball deceleration.** `sampleWaypoints` interpolates linearly, so every "slowing" or "decelerating" leg needs 2–3 intermediate waypoints with shrinking spacing (or an ease-out option on `BallWaypoint`).
- **Binding rig for F6f.** The bear's shoulder band (±28 px) is wider than the human's (±20 px), so the bear is the case that limits F6f clearance. If the bear overlaps, push the keeper's landing x to −0.95.

---

## C. Run-up vocabulary and assignment

### C.1 Motion model (replaces linear `runPosition` and RUN@n cycles)

Every clip gets one authored **beat list**: `[{ frame, startMs, endMs, cls, moveM }]`, contiguous over [0, c). Contact and post-contact windows follow §4 of the keyframes spec, except where this spec changes them.

- **Frame classes.** `cls` is a property of each beat window, defaulting to the frame's class. Every existing frame gets a class too:
  - **LOCO** advances the striker `moveM` metres linearly within the window. Existing LOCO frames: `run_*`.
  - **AIR** moves `moveM` metres while the Shared Lift is applied. Existing AIR frames: `header_launch`, `header_strike_smear`, `bicycle_smear`.
  - **HOLD** moves 0 m. All other existing frames are HOLD.
- **Header lift.** Its Shared Lift must start when `header_launch` starts, so the first lift key moves from `c − 150` to `c − 300`. Otherwise the AIR window glides on the ground for about 150 ms, which is the same 10 px defect diagnosed in A.2. The contact lift at c stays solved as before.
- **Position.** `pos(t) = path.atDistance(Σ moveM up to t)`. The path is a polyline of `approachOffsets`, given relative to `strikerContact` so the framing solver's x-nudge carries over. Assert that the sum of `moveM` equals the path length within 1 %.
- **Effect.** No treadmill and zero glide by construction. Frames are explicit per window; there are no fixed-ms cycles before contact.
- **Single source.** Put the table in a new `src/engine/stage/optionABeats.ts`. Both `backViewTimeline.ts` (striker position and legacy `pose` mapping) and `optionAFrameTimeline.ts` (frame windows) consume it.

Tempo classes (frame duration → metres per frame):

| Class | Frames | Frame ms | m / frame | Speed |
|---|---|---|---|---|
| Sprint | `sprint_0..3` | 83–117 (100 nominal) | 0.80 | about 8 m/s |
| Jog | `run_0..3` (re-authored), `carry_tap`, `hurry_lean_back` | 83–117 (`hurry_lean_back` 167: a deliberately heavy, stumbling last stride) | 0.50 | about 4.3 m/s |
| Walk | `walk_0..3` | 150–200 | 0.30 | about 1.5–2 m/s |
| Chop (stutter) | `chop_0/1` | 67–100 | 0.12 | — |
| Bound / lunge | `bound_air`, `dart_lunge` | 100–117 | 0.60–0.70 | AIR or LOCO |

### C.2 Vocabulary

| Code | Name | Reads as | Signature frames |
|---|---|---|---|
| DART | Dart and stretch | Urgent dart across to a cross | sprint › `dart_lunge` |
| POUNCE | React and pounce | Waits, reads the parry, explodes | `poach_ready` hold › chop › sprint |
| STROLL | Feint and stroll | Cheeky 1v1 (§B) | jog › feint › `touch_round` › walk › `sole_roll` |
| STAB | One-step stab | Crisp, no backlift | idle › chop › `stab_cock` (no smear) |
| STUTTER | Penalty stutter | Composed, a pause before the strike | jog › chop › chop › `idle_1` pause |
| ACCEL | Accelerate into dive | Rhythm speeding up 117 → 100 → 83 ms | jog › jog › sprint › `header_launch` |
| ARC | Curved arc from the left | Bends in from 45°, about 65 px drift right | 3 jog frames on an arc › short `windup_34` |
| STANCE | Power stance | Wide inverted-V legs, straight-on, then stab and stop | `knuckle_stance` › chop › jog › `stab_cock` › `knuckle_freeze` |
| SETTLE | Adjust under a dropping ball | Walk, chop, chest | walk › chop › `chest_control` |
| SPRINT | Long sprint and bound | Enters at full speed, long airborne last stride, huge backswing | sprint ×4 › `bound_air` › `backswing_power` |
| SWAG | Swagger diagonal from the right | Two slow walks, one jog, cocked knee | walk › walk › jog › `trivela_windup` |
| LOOKUP | Look up and chip | Stops, spots the keeper off the line, two steps, chip | `look_up` › jog › `stab_cock` › `chip_contact` |
| CHARGE | Heavy steps and charge | Two heavy walks, aura crouch, explode | walk › walk › `charge_crouch` |
| CROSS | Lateral stroll across | Walks across behind the ball, crossover load | walk ×3 › `rabona_cross_load` |
| POWER | Short power drive | Two sprint strides, backswing, laces | sprint ×2 › `backswing_power` › laces |
| CUT | Cut inside | Sole drag across, chop, curl | `cut_drag` › chop › `windup_34` |
| SNATCH | Hurried and off balance | Leaning back from the last stride | jog ×2 › `hurry_lean_back` › `lean_back_strike` |
| SCISSOR | Back-to-goal setup (bicycle) | Weight shift, then load | `bicycle_shift` › `bicycle_load` |

### C.3 Assignment: all 18 clips

- Offsets are in metres relative to `strikerContact` (x right, z toward the camera). The path runs straight unless keys are given.
- "Plant" is the support foot. "Surface" is the striking part of the right foot.
- **c, f, i, r and duration are unchanged except the walk-in** (§C.4).

| # | Clip | Vocab | Path / offset at t = 0 | Strides, tempo | Lean | Plant · surface | Contact frame · follow | Dur | c (old → new) | i |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | tap_in_back_post | DART | (−1.50, +2.60): diagonal dart right, about 78 px drift | 3 sprint @100 + lunge | strong forward, then stretch right | L · R inside | sidefoot_contact · sidefoot_follow | 1800 | 500 | 700 |
| 2 | tap_in_rebound_poach | POUNCE | (−0.18, +1.83) | hold 350, 2 chop @67–100, 2 sprint @100–117 | upright, then forward | L · R inside | sidefoot_contact · sidefoot_follow | 1800 | 833 | 1033 |
| 3 | tap_in_goal_line_walk_in | STROLL | §B polyline | 3 jog @117, feint, sidestep, 2 walk @167–200 | upright and relaxed | L · R toe (sole stop) | **toe_tap** · celebrate_point | 1900 | **600 → 1100** | 1300 |
| 4 | inside_box_near_post_drive | STAB | (0, +0.24) | 2 chop @83–100 | slight forward | L · R laces (compact) | **stab_contact · stab_follow** | 2000 | 450 | 650 |
| 5 | inside_box_penalty_finesse | STUTTER | (−0.74, +0.99), 37° from the left | 2 jog @117, 2 chop @67, 50 ms pause | upright | L · R inside | sidefoot_contact · sidefoot_follow | 2000 | 500 | 800 |
| 6 | inside_box_acrobatic_header_chip | ACCEL | (−0.95, +2.53), from the cross side | jog 117, 100; sprint 83; AIR 0.6 + 0.3 | rising into the dive | — · forehead | header_strike_smear_clean | 2100 | 600 | 850 |
| 7 | outside_box_top_bins_curler | ARC | keys (−1.25, +0.85) → (−0.80, +0.62) → (−0.36, +0.40) → (0, 0) | 3 jog @117 | opening 3/4 | L · R instep | contact_instep · wrap_follow | 2300 | 550 | 1150 |
| 8 | outside_box_dipping_knuckleball | STANCE | (0, +1.12), dead straight | hold 167, chop 67, 2 jog @117 | bolt upright | L · R laces (straight) | **knuckle_contact · knuckle_freeze** | 2300 | 550 | 1200 |
| 9 | outside_box_edge_half_volley | SETTLE | (−0.10, +0.83) | 2 walk @167, 2 chop @83 | upright, then over the ball | L · R laces (volley) | volley_smear_clean · volley_follow | 2400 | 800 | 1300 |
| 10 | screamer_30_yard_thunderbastard | SPRINT | (−0.60, +3.85) | 4 sprint @100 + bound (AIR 0.7) | max forward | L · R laces | **laces_contact · laces_follow** | 2700 | 700 | 1000 |
| 11 | screamer_bicycle_scorpion_kick | SCISSOR | 0 (unchanged) | — | — | — · R laces overhead | bicycle_contact · bicycle_land | 2800 | 800 | 1133 |
| 12 | screamer_banana_trivela_rocket | SWAG | (+0.55, +0.95), from the right | 2 walk @167–183, 1 jog @100 | slight back, then across | L · R outside | trivela_smear_clean · trivela_follow | 2700 | 650 | 1250 |
| 13 | half_field_center_circle_lob | LOOKUP | (−0.15, +0.99) | hold 183, 2 jog @100 | upright, head up | L · R under-ball chip | **chip_contact · chip_follow** | 3400 | 500 | 2067 |
| 14 | half_field_halfway_meteor_strike | CHARGE | (0, +0.60) | 2 walk @150 + crouch hold 233 (aura) | low crouch, then explode | L · R laces | **laces_contact · laces_follow** | 3500 | 600 | 1867 |
| 15 | half_field_no_look_rabona_wonder | CROSS | (+0.80, +0.41) world (pre-mirror authoring is mirrored) | 3 walk @167 | casual | L · R behind standing leg | rabona_cross_smear_clean · rabona_follow | 3500 | 700 | 2267 |
| 16 | miss_fingertip_save | POWER | (−0.20, +1.59) | 2 sprint @100 | forward | L · R laces | **laces_contact · laces_follow** | 1700 | 400 | 700 |
| 17 | miss_hit_the_woodwork | CUT | (+0.08, +0.09) plus ball drag (§C.5) | sole-drag hold, 1 chop | lateral lean left | L · R instep (curl) | contact_instep · wrap_follow | 1700 | 400 | 620 |
| 18 | miss_skied_over_the_bar | SNATCH | (−0.10, +1.50) | 2 jog @100, hurried stride 167 | **backward** from 183 ms | L · R laces, scuffed | lean_back_strike | 1700 | 400 | 1000 |

### C.4 Frame windows per clip (ms, half-open; replaces the §4.3 pre-reaction column of the keyframes spec)

Reaction windows stay as today unless noted.

1. **back_post.** sprint_2 [0,100) · sprint_3 [100,200) · sprint_0 [200,300) · dart_lunge [300,417) · sidefoot_contact [417,582) · sidefoot_follow [582,880)
2. **rebound_poach.** poach_ready [0,350) · chop_0 [350,433) · chop_1 [433,533) · sprint_1 [533,633) · sprint_2 [633,750) · sidefoot_contact [750,915) · sidefoot_follow [915,1213)
3. **walk_in.** As in §B.1.
   - Reaction override: celebrate_point [1183,1900).
   - The contact window is [1100,1183).
4. **near_post.** idle_1 [0,150) · chop_1 [150,250) · chop_0 [250,333) · stab_cock [333,450) · stab_contact [450,532) · stab_follow [532,830)
5. **finesse.** run_1 [0,117) · run_2 [117,233) · chop_0 [233,300) · chop_1 [300,367) · idle_1 [367,417) · sidefoot_contact [417,582) · sidefoot_follow [582,980)
6. **header.** run_2 [0,117) · run_3 [117,217) · sprint_0 [217,300) · header_launch [300,520) · header_strike_smear [520,600) · header_strike_smear_clean [600,1030)
   - Lift keys are unchanged.
7. **curler.** run_0 [0,117) · run_1 [117,233) · run_2 [233,350) · windup_34 [350,470) · smear_instep [470,550) · contact_instep [550,600) · wrap_follow [600,1330)
8. **knuckleball.** knuckle_stance [0,167) · chop_0 [167,233) · run_2 [233,350) · run_3 [350,467) · stab_cock [467,550) · knuckle_contact [550,720) · knuckle_freeze [720,1380)
9. **half_volley.** walk_2 [0,167) · walk_3 [167,333) · chop_0 [333,417) · chop_1 [417,500) · chest_control [500,650) · idle_1 [650,720) · volley_smear [720,800) · volley_smear_clean [800,850) · volley_follow [850,1480)
10. **thunderbastard.** sprint_0 [0,100) · sprint_1 [100,200) · sprint_2 [200,300) · sprint_3 [300,400) · bound_air [400,500) · backswing_power [500,617) · laces_smear [617,700) · laces_contact [700,750) · laces_follow [750,1650)
    - Lift: (400, 0) (450, 0.10) (500, 0).
11. **bicycle.** bicycle_shift [0,280) · bicycle_load [280,560) · bicycle_smear [560,800) · bicycle_contact [800,1133) · bicycle_land [1133,1650)
12. **trivela.** walk_0 [0,183) · walk_1 [183,350) · run_2 [350,450) · trivela_windup [450,570) · trivela_smear [570,650) · trivela_smear_clean [650,700) · trivela_follow [700,1800)
13. **lob.** look_up [0,183) · run_0 [183,283) · run_1 [283,383) · stab_cock [383,500) · chip_contact [500,567) · chip_follow [567,2900)
14. **meteor.** walk_0 [0,150) · walk_1 [150,300) · charge_crouch [300,533) · **laces_smear_clean** [533,600) · laces_contact [600,667) · laces_follow [667,2700)
    - AURA [435,600) is unchanged.
    - Use the clean frame because `laces_smear` ghosts are baked from `backswing_power`, a pose this clip never shows.
15. **rabona** (mirrored). walk_0 [0,167) · walk_1 [167,333) · walk_2 [333,500) · rabona_cross_load [500,620) · rabona_cross_smear [620,700) · rabona_cross_smear_clean [700,767) · rabona_follow [767,3000)
16. **fingertip.** sprint_1 [0,100) · sprint_2 [100,200) · backswing_power [200,333) · laces_smear [333,400) · laces_contact [400,482) · laces_follow [482,1000)
17. **woodwork.** cut_drag [0,133) · chop_1 [133,200) · windup_34 [200,333) · smear_instep [333,400) · contact_instep [400,482) · wrap_follow [482,920)
18. **skied.** run_2 [0,100) · run_3 [100,183) · hurry_lean_back [183,350) · **laces_smear_clean** [350,400) · lean_back_strike [400,1000)
    - Clean frame for the same ghost reason as meteor. A forward-leaning trail would contradict the lean-back body.

**FLASH**, **AURA** and **TAIL** windows are unchanged in this spec. TAIL is part of the approved Option A look; whether laces, stab and chip shots should drop it is open question Q5.

### C.5 Other choreography edits (pre-contact only; no c/i change)

- **`strikerStart`.** Becomes `strikerContact + offset` from §C.3 for every clip. `camera.startZM` derives from it, so re-check the backdrop offset per clip (risk G.3).
- **Rebound poach.** `approach.from` changes from (−0.9, 0.11, 3.8) to (−3.5, 0.11, 8.5). The first shot now comes from off-frame instead of launching at the striker's feet with no kick. `parry.atMs` 500 is unchanged.
- **Woodwork.** New `approach` with `from = ballStart + (0.45, 0, 0.05)` and `via [{ atMs: 133, to: ballStart }]`. The ball follows the sole drag.
- **Walk-in.** §B.2.
- **Ball size before contact (engine change).** `sampleResolvedTimeline` hard-codes `ballSizePx = 16` while `timeMs <= contactTimeMs`. That only worked because the ball sat about 0.5 m ahead of the striker. With the new approaches it starts up to 4.35 m ahead (thunderbastard) and travels ahead during the walk-in dribble. Use `selectBallSizePx(projected.scale)` before contact as well, keeping 16 px only when the ball is within 0.6 m of `ballStart`. Test: at t = 0, ball size is within one bucket of `selectBallSizePx`.

### C.6 Contact and impact timing ledger (for SFX and banner)

| Clip | contactTimeMs | flightStartMs | impactAtMs | reactionAtMs | durationMs |
|---|---|---|---|---|---|
| tap_in_goal_line_walk_in | **600 → 1100** | **600 → 1100** | 1300 (=) | 1480 (=) | 1900 (=) |
| All other 17 clips | unchanged | unchanged | unchanged | unchanged | unchanged |

- **Where the edit goes.** Change only `ANIMATION_TIMELINES.tap_in_goal_line_walk_in.contactTimeMs` in `animationTimeline.ts`. The contract (`src/contracts/game.ts`) is untouched.
- **Audio.** It stays event-locked through the existing stage `contact`, `impact` and `complete` callbacks.
- **Tests to update.** Any test pinning walk-in `contactTimeMs = 600`.

---

## D. Keeper fixes

### D.1 Engine model (replaces `KeeperCue` `startMs`/`dive`/`reachesTargetAtMs` semantics)

`keeper.phases`, in order:

1. **`setAtMs`.** The keeper holds `ready` before this time and `set` after. Default is `c − 120` (aligned with the striker's plant). The keeper is never in `ready_*` during [c − 120, c].
2. **`track?`.** `{ kind: shuffle | backpedal | rush, to, startMs, endMs }`. This is a distance-driven 2-frame cycle (`shuffle_x/set` or `backpedal_0/1`, 0.25 m per frame; `rush_0` with a 1 px bob). It must match the direction of travel: lateral → shuffle, away from the camera → backpedal, toward the camera → rush.
3. **`action`.** One of:
   - `dive_low`
   - `dive_high`
   - `jump` (vertical; `jump_reach`)
   - `smother`
   - `watch` (`watch_up`)
   - `none`

   Parameters: `D` (push start), `airMs`, `apexYM`, `to`.
   - **Push [D, D + 83):** frame `push_*`, yM = 0, x and z travel 12 % of the way.
   - **Air [D + 83, L):** x and z run **linear** from 12 % to 100 % (ballistic). yM = apex · 4u(1 − u).
   - **Jump:** uses `set` as the load frame for [D, D + 67), then `jump_reach`. Smother: `push_*` for [D, D + 67).
   - **Clock.** All phases (x, z, yM and frame choice) are evaluated on the freeze-aware clock `computeAnimClockMs`. During hit-stop and the impact freeze the keeper is frozen in all axes. Today x uses the frozen `poseTimeMs` while yM uses wall time, which mismatches. Every D, L and aftermath ms in D.2 is on this clock; the wall-clock landing is L + freeze length whenever L > i.
   - Lateral under 0.6 m on a high ball → `jump`. Short-range 1v1 at the feet → `smother`.
4. **`aftermath`.** One of:
   - `lie`: `land_slide` 150 ms → `lie_beaten` until the end, including after the dolly cut.
   - `stand_beaten`: jump landing → `beaten`. This is the only standing aftermath and is allowed only after `jump`.
   - `kneel`: `get_up` → `kneel_beaten`.
   - `recover`: `land_slide` → `get_up_*` 150 ms → `recover` 150–250 ms → `ready`. Used for misses.

   The existing post-landing turf slide (0.35 m, 180 ms, easeOutQuad) stays for dives only.

**Orientation classes** (bake metadata):

| Class | Frames |
|---|---|
| UPRIGHT | ready_*, set, shuffle_*, backpedal_*, rush_0, recover, beaten, watch_up |
| LOW | push_*, get_up_*, kneel_beaten |
| VERT_AIR | jump_reach, parry |
| HORIZONTAL | dive_*, save_stretch_*, parry_low_*, smother_* |
| LYING | land_slide_*, lie_beaten_* |

**Transition rules:**

- **Allowed:** UPRIGHT ↔ LOW, LOW → HORIZONTAL, HORIZONTAL → LYING, LYING → LOW, UPRIGHT → VERT_AIR → UPRIGHT.
- **Forbidden:** UPRIGHT ↔ HORIZONTAL, LYING → UPRIGHT, HORIZONTAL ↔ VERT_AIR.

### D.2 Corrected beat sheet: all 18 clips

- D − f is the reaction delay from flight start; a negative value means a deliberate pre-commit.
- L is the landing time.
- In every goal clip with a dive or jump, the keeper is airborne at impact.

| Clip | set | track | action: D (D − f), air, apex, to x | L | aftermath | Notes |
|---|---|---|---|---|---|---|
| back_post | 300 | shuffle_l [0,300) to x −0.7 (follows the cross) | dive_low_r: 580 (+80), 250, 0.25, +0.5 | 913 | lie | Caught at the near post, lunges back late |
| rebound | 0 | — | dive_low_r: 250 (react to the 1st shot), 284, 0.30, start x −0.3 → +0.5; **parry_low_r [483,533)** | 617 | kneel: get_up_r [767,917) · kneel_beaten | A scrambling keeper is still rising at the second shot (833) |
| walk_in | 0 | rush [150,383) | smother_l: 383 (feint + 33), 83, 0.15, (−0.8, 1.2) | 533 | lie [700,1000) · get_up_l · kneel_beaten 1133 | §B |
| near_post | 330 | — | dive_low_r: 530 (+80), 250, 0.25, +2.3 (start −0.6) | 863 | lie | Beaten for pace; u = 0.15 at impact |
| finesse | 380 | — | dive_low_l: **450 (−50, pre-commit)**, 300, 0.35, −2.4 | 833 | lie | Sent the wrong way. The only allowed D < c. |
| header | 480 | — | dive_high_r: 710 (+60), 300, 0.60, +1.6 | 1093 | lie | Replaces the wrong-way 0.8 m stumble |
| curler | 430 | shuffle_r [600,800) to x +0.35 | dive_high_r: 820 (+220), 400, 0.80, +2.6 | 1303 | lie | Fingertips short at the apex (u = 0.62) |
| knuckleball | 430 | — | **jump**: 980 (+380), 350, 0.45, +0.15 | 1397 | stand_beaten | Reads it high; the ball dips under the arms |
| half_volley | 680 | — | dive_high_r: 1030 (+180), 350, 0.70, +1.3 | 1463 | lie | |
| thunderbastard | 580 | — | **jump**: 850 (+100), 250, 0.35, +0.2 | 1167 | stand_beaten | Deliberately late flinch; airborne at impact (u = 0.33) |
| bicycle | 600 | — | dive_high_r: 960 (+27), 350, 0.75, +1.5 | 1393 | lie | |
| trivela | 530 | shuffle_l [700,950) to x −0.5 (follows the initial line) | dive_high_r: 1000 (+300), 350, 0.80, +2.2 | 1433 | lie | Wrong-footed by the bend |
| lob | 380 (off the line, z 4.5) | backpedal [700,1750) to (0.5, 1.4) | **jump**: 1750 (+1183), 400, 0.60, z drifts 1.4 → 1.1 | 2217 | stand_beaten | Over the fingertips |
| meteor | 480 | shuffle_r [900,1300) to x +0.35 | dive_high_r: 1640 (+973), 350, 0.75, +1.2 | 2073 | lie | |
| rabona | 580 | shuffle_l [1000,1500) to x −0.4 | dive_high_l: 2030 (+1263), 350, 0.75, −2.2 | 2463 | lie | |
| fingertip | 280 | — | dive_high_r: 450 (+50), 334, 1.00, +2.6; save_stretch_r [650,750) | 867 | recover: lie to 1150 · get_up_r [1150,1300) · recover [1300,1450) · ready | Apex on the touch is kept |
| woodwork | 280 | — | dive_high_l (mid): 440 (+40), 300, 0.50, −2.3 | 823 | recover: get_up_l [973,1123) · recover [1123,1373) · ready | Was a 1 m low hop at a 1.2 m ball |
| skied | 280 | — | **watch** [433,1000): head follows the ball up | — | recover [1000,1150) · ready | Was idle for the whole clip |

### D.3 Small-bucket set (buckets 14 and 20)

The small set grows from 8 to **24** frames (3 rows each):

`ready_0, set, shuffle_l, shuffle_r, backpedal_0, backpedal_1, rush_0, push_l, push_r, jump_reach, dive_low_l, dive_low_r, dive_high_l, dive_high_r, land_slide_l, land_slide_r, lie_beaten_l, lie_beaten_r, beaten, kneel_beaten, get_up_l, get_up_r, recover, watch_up`

Fallbacks must stay within the same orientation class:

| Frame | Falls back to |
|---|---|
| ready_1 | ready_0 |
| save_stretch_* | dive_high_* |
| parry_low_* | dive_low_* |
| parry | jump_reach |
| smother_* | land_slide_* |

`beaten → ready_0` is removed.

---

## E. Keyframe inventory changes (Option A sheets)

Unchanged from the keyframes spec:

- Bake pipeline §1.1, palette §2.2 (no new hexes), recolor §2.3, `nx`/`ny`/`showNumber`/`stripeX` baker-measured, clip guard §6.
- Every striker frame is baked for **both human and bear**.
- Euler YXZ degrees, with the sign conventions of `poseTables.ts`:
  - torso +X leans back
  - thigh +X swings toward the goal
  - shin −X flexes the knee (heel back)
  - L limb −Z and R limb +Z abduct outward
  - head chin-up uses −X, as in `dejected_hands_head`
- Row format: `pDy | pelvis spine chest head | uaL faL uaR faR | thL shL ftL | thR shR ftR`. An omitted bone is `[0,0,0]`. A single number means `[n,0,0]`.

**Back-view authoring rule.** Sagittal motion foreshortens from behind, and from the front for the keeper. Sell every pose through the frontal plane:

- heel kick-up (boot sole visible)
- elbow abduction ±18–24°
- pelvis/torso roll ±4–8°
- stance width (thigh Z)
- `pDy` drop for crouches

### E.1 Striker and bear: 36 new + 2 re-authored (39 → 75 frames, 10 rows × 8, sheet 1408 × 1760)

| id | Class | Source / starting pose | Notes |
|---|---|---|---|
| run_0 *(re-authored, was lab src)* | LOCO | −0.03 \| −5,0,−3 −10 −4 8 \| −34,0,−20 70 34,0,20 70 \| 8,0,−3 −16 4 \| −20,0,4 −80 −14 | Jog contact with heel kick. Squash (1, −1). `contactProbe` dropped. |
| run_1 *(re-authored)* | LOCO | 0 \| −5 −10 −4 8 \| 0,0,−18 70 0,0,18 70 \| −24,0,−4 −70 −10 \| 30,0,4 −50 0 | Passing frame, highest point. run_2/3 stay mirrors. |
| sprint_0 | LOCO | −0.04 \| −10,0,−4 −16 −8 14 \| −50,0,−24 70 50,0,20 90 \| 10,0,−4 −20 6 \| −30,0,6 −115 −20 | Sole visible high. Squash (1, −2). |
| sprint_1 | LOCO | 0 \| −10 −16 −8 14 \| 10,0,−18 80 −10,0,18 80 \| −40,0,−4 −90 −10 \| 50,0,4 −80 0 | Flight. Stretch (−1, +2). |
| sprint_2 / sprint_3 | LOCO | mirror(sprint_0) / mirror(sprint_1) | |
| walk_0 | LOCO | 0 \| 0,0,−2 −2 0 4 \| −16,0,−10 20 16,0,10 20 \| 18,0,−2 −6 10 \| −16,0,2 −24 −20 | Heel strike L |
| walk_1 | LOCO | 0 \| 0,0,2 0 4 4 \| 0,0,−10 16 0,0,10 16 \| 0,0,−2 −4 0 \| 14,0,2 −44 −6 | Passing |
| walk_2 / walk_3 | LOCO | mirror(walk_0) / mirror(walk_1) | |
| chop_0 | LOCO | −0.08 \| −6,0,4 −12,0,6 −6 10 \| −10,0,−34 40 10,0,34 40 \| 24,0,−6 −40 10 \| 4,0,6 −36 −6 | Leans screen-right. Squash (1, −2). |
| chop_1 | LOCO | mirror(chop_0) | Leans screen-left; this is the walk-in feint frame |
| poach_ready | HOLD | −0.07 \| −8 −12 −6 −6 \| −6,0,−30 40 −6,0,30 40 \| 22,0,−10 −38 14 \| 18,0,10 −34 14 | On the toes, alert |
| dart_lunge | LOCO 0.6 | −0.10 \| −10,−10,8 −8,0,6 −4,0,4 6,0,−6 \| −20,0,−60 30 30,0,40 20 \| 30,0,−6 −30 10 \| −20,0,30 −40 −10 | Long stretch stride to the right |
| knuckle_stance | HOLD | −0.02 \| 0 2 4 −4 \| 0,0,−18 10 0,0,18 10 \| 0,0,−18 −2 0 \| 0,0,18 −2 0 | Wide inverted-V. Must read at 1×. |
| look_up | HOLD | 0 \| 0 0 4 −22 \| −4,0,−12 14 −4,0,12 14 \| 2,0,−6 −4 0 \| 10,0,6 −14 6 | Chin up |
| charge_crouch | HOLD | −0.22 \| −20 −20 −10 20 \| −70,0,−20 20 −70,0,20 20 \| 50,0,−10 −90 20 \| 30,0,10 −80 10 | Squash (2, −4). AURA overlay. |
| cut_drag | HOLD | −0.04 \| −4,−10,−6 −6,0,−4 −2 8 \| 0,0,−40 30 10,0,30 30 \| 6,0,−6 −20 6 \| 20,−20,−20 −30 30 | R sole on the ball; the ball moves, the body does not |
| backswing_power | HOLD | −0.06 \| −6,−14,−6 −12,−6,−4 −6,−6,0 10,6,0 \| 20,0,−70 20 −40,0,40 30 \| 16,0,−8 −24 10 \| −40,0,10 −120 −30 | **Key frame:** boot sole near hip height behind. Squash (2, −3). |
| bound_air | AIR 0.7 | 0 \| −12 −14 −6 12 \| 30,0,−40 40 −30,0,40 40 \| 40,0,−4 −60 0 \| −36,0,6 −70 −10 | Lift 0.10 m |
| stab_cock | HOLD | −0.03 \| −4,−6,−2 −8 −4 8 \| 0,0,−44 30 −10,0,30 30 \| 10,0,−6 −16 6 \| −12,0,6 −90 −20 | Compact; foot at knee height |
| rabona_cross_load | HOLD | −0.06 \| −4,20,−4 −8,10,−2 −6,12,0 12,−20,0 \| 10,0,−60 30 20,0,50 30 \| 14,4,−4 −20 6 \| −20,−14,−30 −90 −20 | `rabona_cross_smear` re-bakes its ghosts with `prevFrameId: rabona_cross_load` |
| hurry_lean_back | LOCO 0.5 | −0.02 \| 10 14 8 −10 \| 40,0,−60 30 20,0,70 40 \| 20,0,−4 −20 8 \| −20,0,4 −70 −10 | Torso already back |
| laces_smear | HOLD | −0.06 \| −8,−10,−6 −14,−4,−4 −8,−4,0 12,4,0 \| 20,0,−80 20 −20,0,50 30 \| 10,0,−8 −20 6 \| 20,0,4 −60 −40 | Smear `slerp_prev` from `backswing_power`. Crescent: contact pivot, r20, −20..120°, t4. |
| laces_smear_clean | — | `clean_of` laces_smear | Used in reduced motion |
| laces_contact | HOLD | −0.05 \| −10,−8,−4 −16,−4,−2 −8,−4,0 14,4,0 \| 20,0,−84 16 −24,0,56 30 \| 8,0,−8 −18 6 \| 40,0,2 −20 −50 | Knee over the ball, toe down. `contactProbe: boot_r`. |
| laces_follow | HOLD | −0.04 \| −12,−6,0 −14 −6 12 \| 30,0,−70 20 −30,0,60 20 \| −40,0,−4 −80 −20 \| 14,0,4 −20 6 | Hop-through: lands on the R foot, L leg trails high |
| stab_contact | HOLD | −0.04 \| −6,−6,−2 −10 −6 10 \| 0,0,−50 30 −10,0,36 30 \| 10,0,−6 −16 6 \| 26,0,4 −30 −30 | `contactProbe: boot_r` |
| stab_follow | HOLD | −0.02 \| −4,−4,0 −6 −2 8 \| 0,0,−36 30 0,0,28 30 \| 6,0,−6 −12 4 \| 30,0,4 −50 −10 | Short check |
| knuckle_contact | HOLD | −0.03 \| 0 −2 0 10 \| −10,0,−50 20 −10,0,50 20 \| 8,0,−8 −10 6 \| 34,0,0 −8 −50 | Torso vertical. `contactProbe: boot_r`. |
| knuckle_freeze | HOLD | −0.02 \| 4 4 4 0 \| 0,0,−70 10 0,0,70 10 \| 4,0,−8 −8 4 \| 40,0,2 −6 −40 | Stab and stop; arms wide. Replaces the `run_1` follow. |
| chip_contact | HOLD | −0.05 \| 6,−6,−2 8 4 4 \| 10,0,−56 30 0,0,44 30 \| 12,0,−6 −20 8 \| 22,0,4 −34 10 | Foot under the ball (toe up). `contactProbe: boot_r`. |
| chip_follow | HOLD | 0 \| 6 6 4 −18 \| 0,0,−36 20 0,0,30 20 \| 6,0,−6 −8 4 \| 44,0,4 −20 6 | Head up, watching the lob |
| touch_round | HOLD | −0.05 \| −4,10,−8 −6,6,−6 −4,4,−2 8,−6,4 \| 0,0,−46 30 10,0,30 30 \| 8,0,−8 −18 6 \| 10,30,20 −24 0,−40,0 | Outside-right push. `contactProbe: boot_r` (ball position only, no event). |
| carry_tap | LOCO 0.5 | −0.02 \| −5,−6,0 −10 −4 10 \| 30,0,−22 60 −30,0,22 60 \| −20,0,−4 −70 −10 \| 20,−30,4 −20 0,60,0 | Inside-foot nudge mid-stride |
| sole_roll | HOLD | 0 \| 0 2 6 −8 \| 0,0,−30 20 0,0,60 10 \| 0,0,−4 −2 0 \| 24,0,4 −40 30 | Sole on top of the ball |
| toe_tap | HOLD | 0 \| 2 2 6 −10 \| 0,0,−30 20 60,0,40 30 \| 0,0,−4 −2 0 \| 30,0,4 −20 −20 | **Walk-in contact frame.** `contactProbe: boot_r`. |
| bicycle_shift | HOLD | lab `bicycle` at tMs 250 (evaluated pose) | Front-facing: add it to `FRONT_FACING_OPTION_A_FRAMES` |

- **Reused unchanged:** idle_0/1, run_2/3 (re-mirrored), windup_34, smear_instep(_clean), contact_instep, wrap_follow, sidefoot_*, trivela_*, rabona_follow, chest_control, volley_*, lean_back_strike, header_*, bicycle_load/smear/contact/land, celebrate_*, swagger_*, dejected_*.
- **Unused after this change:** none. `windup_34` remains in the curler and woodwork only.

### E.2 Keeper: 17 new + 2 re-authored (15 → 32 frames per large bucket, 24 in small buckets)

| id | Class | Starting pose (front-facing, pelvis yaw 180) | Notes |
|---|---|---|---|
| set *(re-authored)* | UPRIGHT | −0.24 \| 0,180,0 −24 −10 18 \| −30,0,−50 50 −30,0,50 50 \| 30,0,−26 −64 22 \| 30,0,26 −64 22 | Must be ≥ 8 px lower at the head than `ready_0` (bucket 96) and ≥ 6 px wider at the knees |
| dive_low_l *(re-authored)* | HORIZONTAL | 0 \| 0,180,−84 0,0,−6 0,0,−4 0,0,−8 \| −10,0,−170 0 20,0,−150 0 \| 0,0,−4 −20 0 \| 0,0,14 −20 0 | Both arms reach past the head along the turf. **No vertical arm** (the current frame has one). `_r` = pixel mirror. |
| push_l / push_r | LOW | −0.20 \| 0,180,−24 −10,0,−8 −6,0,−6 0,0,−10 \| 0,0,−120 20 −10,0,−60 30 \| 50,0,−30 −90 20 \| 10,0,10 −10 0 / mirror | Launch load: about 30° tilt, near leg deep, far leg driving |
| shuffle_l / shuffle_r | UPRIGHT | −0.18 \| 0,180,0 −18 −8 14 \| −20,0,−56 44 −20,0,56 44 \| 20,0,−34 −40 14 \| 26,0,10 −56 18 / mirror | Side-step; cycles with `set` |
| backpedal_0 / backpedal_1 | UPRIGHT | −0.06 \| 0,180,0 8 6 −24 \| 40,0,−50 30 20,0,40 30 \| −20,0,−8 −30 10 \| 24,0,8 −50 10 / pixel mirror | Head up at the lob |
| jump_reach | VERT_AIR | 0 \| 0,180,0 6 6 −14 \| 160,0,−18 10 160,0,18 10 \| 18,0,−8 −40 −20 \| 4,0,8 −20 −20 | Feet off the ground via yM; toes pointed; asymmetric knees |
| parry_low_l / parry_low_r | HORIZONTAL | dive_low_l with the top arm wrist-flicked up: uaR 0,0,−140 faR −40 / mirror | Glove crescent r12. Replaces the upright `parry` in the rebound. |
| smother_l / smother_r | HORIZONTAL | 0 \| 0,180,−86 20,0,−4 10,0,−2 0,0,−6 \| 20,0,−170 0 40,0,−150 0 \| 20,0,−6 −30 0 \| 30,0,10 −50 0 / mirror | Long barrier; knees bent toward the striker |
| lie_beaten_l / lie_beaten_r | LYING | −0.42 \| 0,180,−90 0,0,−2 0 30,30,−4 \| 0,0,−160 40 30,0,−30 60 \| 10,0,−6 −30 0 \| 20,0,10 −50 0 / mirror | Arms relaxed, not stretched (distinct from `land_slide`); head lifted toward the net |
| get_up_l / get_up_r | LOW | −0.45 \| 0,180,−18 −30,0,−6 −14 10 \| 30,0,−20 −10 30,0,20 −10 \| 90,0,−14 −100 20 \| 60,0,10 −120 20 / mirror | Push up to the knees |
| kneel_beaten | LOW | −0.48 \| 0,160,0 −6 −4 −10,50,0 \| −10,0,−20 20 −10,0,20 20 \| 90,0,−10 −95 10 \| 90,0,10 −95 10 | On the knees, head turned to the net |
| watch_up | UPRIGHT | 0 \| 0,180,0 10 8 −30 \| −6,0,−14 10 −6,0,14 10 \| 4,0,−6 −6 2 \| 4,0,6 −6 2 | Skied miss |

- **Reused:** ready_0/1, rush_0, dive_high_l/r, save_stretch_l/r, land_slide_l/r, recover, beaten (now only after `jump`), parry (lab regression only; no clip uses it).
- **Sheet:** keeper buckets 96/68/44/30 hold 4 rows of 8; buckets 20/14 hold 3 rows. Total height 448 + 320 + 208 + 152 + 72 + 60 = **1260 px**, width 1152.
- **LOD:** the per-bucket mode-downsample and re-outline from §5 of the keyframes spec are unchanged.

### E.3 Reduced motion

- Smear frames swap to their `_clean` siblings: `laces_smear → laces_smear_clean`, plus all existing pairs.
- TAIL, FLASH and AURA are off. The RM hit-stop cap (83 ms) is unchanged.
- Shared Lift (including `bound_air`) and keeper yM arcs stay on, because they carry the meaning.
- Keeper glove crescents (`dive_high_*`, `parry_low_*`) stay baked. Do not add new crescents.

### E.4 Code touch-points

- **One frame-ID list.** Create `src/engine/stage/optionAFrameIds.ts` and import it from both `optionAFrameTimeline.ts` and `scripts/option-a-baker/poseTables.ts`. This removes today's duplicate lists.
- **Baker metadata.** The baker writes `cls` (LOCO/AIR/HOLD for the striker; orientation class for the keeper) into the atlas, so tests can read it.
- **Keeper selection.** `selectOptionAKeeperFrame` now takes keeper phase output, not `KeeperPose` plus a clock. Keep `KeeperPose` for the legacy rig path.
- **Keeper side.** Side comes from the direction of travel of the current phase, not from `keeper.to − keeper.start` (the back post shuffles left, then dives right).

### E.5 Approval gate (codixel rule)

Before the final bake:

1. Pose every new and re-authored frame in `/animation-lab`.
2. Export **one** proof sheet per body (human, bear and keeper bucket 96). Show each new frame next to the frame it replaces, plus a strip of each clip's pre-contact beats.
3. Get user sign-off.

Only then integrate. Re-bake, then re-run OA-2..OA-4.

---

## F. Acceptance criteria and tests

The tests sample `sampleBackViewAnimation` and `selectOptionAFrame` every 1/60 s for all 18 clips on **both rigs**. The checks below are vitest assertions unless marked.

| ID | Criterion | Threshold |
|---|---|---|
| F1 | Run-up uniqueness | The collapsed pre-contact frame-ID sequence is unique across the 18 clips. The tuple (last 2 distinct pre-contact frames + contact frame) occurs in ≤ 2 clips. `windup_34` appears in ≤ 2 clips. |
| F2 | No treadmill | Every LOCO/AIR window moves the striker within ±10 % of its `moveM`. Every LOCO frame lands in its class band: sprint 0.64–0.96, jog 0.40–0.60, walk 0.24–0.36, chop 0.08–0.16 m. No LOCO window moves less than 0.05 m. |
| F3 | No foot glide | During every HOLD window, striker world displacement is ≤ 0.02 m, i.e. **≤ 1 px** at 51.9 / 19.6 px per m. |
| F4 | Tempo | LOCO frame durations fall within the §C.1 class ranges (the only listed exception is `hurry_lean_back` at 167 ms) and are multiples of 1/60 s (±1 ms). No pre-contact HOLD runs longer than 200 ms, except `poach_ready`, `charge_crouch`, `bicycle_shift`, `bicycle_load` and `look_up` (≤ 350 ms). |
| F5 | Timing ledger | c, f, i, r and duration match §C.6. The contact frame is active at `contactTimeMs`. The `contact` and `impact` stage events fire exactly once at those times; extend `stadiumStageLifecycle.test.tsx` for the walk-in at 1100. |
| F6a | Keeper class transitions | No forbidden orientation-class transition in any bucket, including 14 and 20 after the dolly cut. |
| F6b | No ground skate | A HORIZONTAL frame is never shown with yM < 0.02. Keeper lateral screen speed is ≤ 4 px/tick while grounded. During air, \|x − linear(animClock)\| ≤ 0.05 m, measured on the `computeAnimClockMs` clock, so x and yM are both flat across freezes. |
| F6c | Airborne at impact | In every goal clip with a dive or jump (all except walk-in and rebound), keeper yM > 0.05 at `impactAtMs`. |
| F6d | Set before the shot | The keeper is never in `ready_*` during [c − 120, c]. A push start before c is allowed only in finesse. |
| F6e | Aftermath | After any goal landing, the keeper stays LYING or LOW, or `beaten` only after `jump`, until the clip ends. |
| F6f | Walk-in layering | Striker and keeper screen bboxes are disjoint over [450, 1900), using the atlas `bbox` values. |
| F7 | Bake | OA-2..OA-4 pass. The striker and bear sheets are ≤ 1408 × 1760; the keeper sheet is ≤ 1152 × 1260; every sheet is ≤ 2048 px per side. Amend OA-7 and `tests/engine/optionAProductionStage.test.ts` (today pinned at ≤ 1408 × 880 and 39 frames) to 75 striker frames and 32/24 keeper frames. |
| F8 | Determinism | Two bakes produce identical pixels (OA-7). |
| F9 | Visual QA (manual) | Re-run the offline compositor strips plus the `/?debug=1` capture on desktop and at 360 px width. The user approves the proof sheet (E.5). |

---

## G. Implementation order and risks

### G.1 Order

1. **Data and engine first, with placeholder frames.**
   - Add `optionAFrameIds.ts`, `optionABeats.ts`, the distance-driven striker path, and per-clip `strikerStart` offsets.
   - Map the new IDs to their nearest existing frames temporarily.
   - Get F2–F5 green.
2. **Keeper phase model.** Add the `keeper.phases` model, orientation classes and the new fallback map. Map placeholders: `lie_beaten → land_slide`, `push → set`, `jump_reach → parry`. Get F6 green.
3. **Walk-in.** Make the walk-in choreography change and move c to 1100; update the timeline tests. Confirm in the browser that the kick SFX and banner stay locked to the events.
4. **Poses.** Author the poses in the lab, export the proof sheets and get user approval (E.5).
5. **Bake.** Bake the human, bear and keeper sheets, update the atlas, and run F7/F8 plus the existing OA tests.
6. **QA.** Browser QA on desktop and mobile. The PM updates `.agent/sessionHandoff.md` and `implementationPhases.md`.

### G.2 Constraints

- PixiJS-only runtime: OA-1's ESLint ban stays.
- Palette-swap jersey and number: no new palette entries; the number is stamped after the mirror. Rabona mirroring uses the existing pixel-flip path.

### G.3 Risks

- **Opening framing.** Longer approaches move `camera.startZM` back by up to 3.9 m (thunderbastard). Verify `computeBackdropOffsetY` alignment, the transition from the idle stage pose to t = 0, and the framing solver's dive-overlap pass (≤ 0.3) for every clip.
- **Foreshortened poses.** Starting Euler values may not read once baked. Tune them in the lab; E.5 is the safety net. The measurable checks are the `set` vs `ready` head and knee deltas, and the `backswing_power` sole-height requirement.
- **Bear clipping.** Bear proportions can push `backswing_power` and `laces_follow` heels into the cell's 2 px guard ring. The baker fails loudly; retune per body rather than enlarging the cell.
- **Texture size.** The new striker sheet height of 1760 px is within the 2048 mobile cap. Do not add frames beyond 88 per body.
- **Walk-in.** The keeper layer draws under the striker layer; the design relies on screen-space separation (F6f). If the path is retuned, check F6f before reaching for z-sorting.
- **Test churn.** Tests that pin walk-in c = 600, 39 frames, the 1408 × 880 sheet, `run_0` as the walk-in contact frame, or RUN@83 windows need updating. That is expected; do not weaken unrelated assertions.

### G.4 Open questions for the user

- **Q1.** May the walk-in's contact (kick SFX) move from 600 to 1100, onto the final toe-tap? Impact, banner and duration stay where they are.
- **Q2.** Should the two silent dribble touches in the walk-in (150, 550) and the woodwork sole drag get a soft touch SFX? That would need a new optional stage event.
- **Q3.** Is the cheeky no-look turn-and-point before the ball crosses the line the right tone for the walk-in?
- **Q4.** Thunderbastard, knuckleball and lob switch from lateral dives to a vertical jump and standing `beaten`. Are you happy with that, given those shots go near the keeper's body line?
- **Q5.** Should the curl ribbon (TAIL) be dropped from shots that don't curl: near-post stab, thunderbastard, lob, meteor and fingertip? This spec keeps it, because it was part of the approved look.

## H. Back number as a jersey decal + clean bear silhouette (playtest fix, 12 December 2026)

Playtest feedback: (1) the bear "looks a bit broken" next to the human; (2) "the number 10 sometimes disappears during animations ... as if it isn't one unit with the jersey".

### H.1 Diagnosis

- **Number.** `showNumber` was all-or-nothing per frame and required `backDot >= 0.6` **and** a 100 %-jersey 17×11 rect. Any sleeve, raised arm, head or smear ghost overlapping one pixel of the rect removed the whole number. Before the fix 32/75 striker and 31/75 bear frames hid it. Measured `backDot` shows only 9 of them face away (`swagger_*`, `dejected_*`, `celebrate_point`, `bicycle_shift/load/land`, all ≤ −0.55). The rest are back-facing (`windup_34` 0.67, `sidefoot_contact` 0.90, `trivela_windup` 0.79, `chest_control` 0.55, `wrap_follow` 0.21 …). The two bodies disagreed on `windup_34`, `sidefoot_contact` and `trivela_windup`. Sampled every tick over all 18 clips (both rigs, normal + reduced motion) this produced **32 visible→hidden→visible pops in 7 clips** and 100/5088 ticks where striker and bear disagreed.
- **Bear.** Rig geometry, not recolor (fur and kit are distinct exact hexes; OA-4 keeps fur untouched): a fur shoulder-hump sphere (r 0.18, ×1.32 wide) covering the collar → brown wedge, no neck; a 0.065 m tail sphere 0.075 m proud of the shorts → blob; fur-tuft cones at shoulders/elbows/calves and claw cones → 1 px spikes and knobs; chest-bottom radius smaller than spine-top radius → a stacked shading groove; 10-segment lathes/spheres → faceted silhouettes at bake size.

### H.2 Bear (baker-only rig option `cleanBearSilhouette`)

No tail (tucked inside the shorts), no hump/tufts/claws, a fur neck (r 0.10) rising through the collar with the head 0.03 m higher, a 0.21 m sleeve whose top radius matches the shoulder cap, a 0.062 m elbow (≤ adjacent capsules), one continuous torso barrel (spine 0.20→0.236 over 0.31 m, chest 0.235→0.24), and 20-segment surfaces. Same concept, palette, cell, anchors, frame ids, timings and `_clean` variants. Bear idle height 116 px (spec 118 ± 4), idle `ny = ay − 83`. The lab's Option B bear and the striker/keeper sheets are unchanged (striker and keeper PNGs byte-identical).

### H.3 Number decal

Baker, per frame and body:

- `backDot` (chest back-normal · to-camera), `torsoRollDeg` (screen roll of the chest up axis), `numberWidthScale` (projected width of the chest left-right axis).
- A **torso ID pass**: the spine/chest jersey meshes are re-rendered with a spare material id while everything else still renders and occludes. The decal mask is `torso ID ∧ final pixel is a jersey hex` (after squash, ghosts, crescents and outline), stored as `numberMask` (23 × 16 window at `(nx − 11, ny − 5)`, big-endian hex rows).
- Position: upright bob frames keep Task 2 unchanged (jersey top + constant offset, hard guard). Every other frame uses the same landmark measured on the decal mask (sleeves never count as the shirt top) at the stamped column, then settles up to 6 px sideways (and 0/+1 px down) to maximise the worse of the two digit boxes, so a yawed back never keeps one digit and loses the other.
- `numberNarrow` (condensed hand-authored 6×9 digits) when `numberWidthScale < 0.815`; `numberShear` ±1 px (top four glyph rows lean with the torso) when 26° ≤ |roll| ≤ 90°.

Visibility (`showNumber`, **identical for striker and bear**): `min backDot ≥ 0.15` (back within ~81° of the camera) ∧ `max |roll| ≤ 90°` ∧ `min decal coverage of the two-digit rect ≥ 0.35`. Visibility has two geometric tiers separated at `backDot = 0.37` (back within ~68°):

- **Full-visibility tier (`backDot ≥ 0.37`):** 61/75 frames. Every digit keeps ≥ 0.79 of its glyph ink (#10 and #19), enforced at ≥ 0.75 by test.
- **Partial-visibility tier (`0.15 ≤ backDot < 0.37`, `|roll| ≤ 90°`, `coverage ≥ 0.35`):** the three upright side-on follow-throughs (`wrap_follow` 0.209, `lean_back_strike` 0.318, `volley_follow` 0.348). Per user decision (12 December 2026), these frames stamp the number with `showNumber = true` clipped by `numberMask` (same style, `nx`/`ny`/`narrow`/`shear` logic) even when a digit is partly cut off by the torso edge or sleeve (measured worst unmirrored digit 0.60–0.76 on #10/#19), eliminating the curler/half-volley/skied mid-clip hide.
- **Hidden (`backDot < 0.15` ∨ `|roll| > 90°` ∨ `coverage < 0.35`):** 11/75 frames for both bodies — exactly `FRONT_FACING_OPTION_A_FRAMES`: the 8 genuinely front-facing frames (`swagger_0/1`, `dejected_slump`, `dejected_hands_head`, `celebrate_point`, `bicycle_shift`, `bicycle_load`, `bicycle_land`, all `backDot ≤ −0.55`) and the 3 inverted bicycle frames (`bicycle_smear`, `bicycle_smear_clean` roll −109.1°, `bicycle_contact` −140.3°).

Each threshold has a dead band no frame may fall in — show backDot (0.05, 0.19), full-tier backDot (0.355, 0.385), roll (75°, 100°), coverage (0.15, 0.45) — and the baker throws otherwise. Because no pose is ambiguous, visibility cannot flicker between neighbouring frames (hysteresis by construction, enforced by the clip test). Result: 0 striker/bear disagreements and **0 visible→hidden→visible pops** across all 18 clips, both rigs, normal and reduced motion.

Runtime (`recolorOptionAFrameBuffer`, PixiJS only): stamps crisp digits after the mirror, clipped ink **and** outline to the decal mask (mask flipped with the pixels on mirrored frames, digits unflipped, shear negated). Any jersey number 1–2 digits and palette-swap kits are supported. Cost: ~30 ms per full 75-frame sheet with or without the number.

Known look: on full-tier frames arms, head or the torso edge may nibble the number, while each digit keeps ≥ 0.79 of its glyph ink (#10 and #19), so a "10" never reads as "1". On the three partial-tier side-on follow-throughs (`wrap_follow`, `volley_follow`, `lean_back_strike`) a digit may be partly clipped by the shirt-back mask while keeping visible ink for every digit.

### H.4 Tests

`tests/engine/pb04AnimationRevision.test.ts`: §H (two-tier rule + dead bands + body agreement; all upright back-facing/side-on frames visible, only the 11 `FRONT_FACING_OPTION_A_FRAMES` hidden; zero visible→hidden→visible pops in any clip/rig/reduced-motion; every stamped pixel lands on a raw jersey pixel for #10/#7/#19, mirrored and not; every digit of #10/#19 keeps ≥ 0.75 of its ink on every full-tier frame and > 0 ink on the documented partial tier, mirrored for the rabona frames; condensed glyphs distinct) and bear silhouette sanity (no tail blob, no fur wedged into the shirt, no more spikes than the human, collar visible and neck narrower than head). The Task 2 "other frames within 1 px" check now reads the landmark from the decal mask. Proofs: `docs/pb04-revision-proof/proof-number-{human,bear,variants}.png`, `proof-bear-before-after.png` (`scripts/option-a-number-proof.mjs`).

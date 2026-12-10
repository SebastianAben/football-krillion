# PB04 Animation Polish Spec: Back-View Kinematics, Grounding, Contact & Keeper Lifecycle

| Attribute | Value |
| --- | --- |
| Scope | Fixes the "gerakannya masih terasa aneh" report on the PB04 Back-View stage. Covers pose sequencing, depth foreshortening, auto-grounding, boot-to-ball contact, the overhead-scissor kick, the keeper dive lifecycle, reaction transitions and lateral framing. |
| Status | Draft v1.0 (10 December 2026). It amends `docs/pb04-backview-stage-spec.md` §2.8–§2.9 (striker and bear rig) and §3 (choreography), and is additive everywhere else. `.agent/` wins on any conflict. |
| Implementer | `antigravity/gemini-4-neon` |
| Inputs | 58 Playwright WebGL frames: contact sheets 1–2, `bear_inside_box-0700ms`, `detail_bicycle-0825…1025ms`, `detail_tap-0500…0550ms`, `detail_save-0725…1025ms`, plus the per-clip PNGs. Source read: `articulatedPixelRig.ts`, `stadiumStageController.ts`, `backViewTimeline.ts`, `pixelArtFactory.ts`, `animationTimeline.ts`, `pitchProjection.ts`, `backViewCamera.ts`, and the source PNGs in `public/art/sprites/`. |
| Skills applied | `game-feel` (anticipation, then contact, then follow-through; hit-stop freezes the pose but does not replay it; juice tiers; nothing runs longer than about 150 ms frozen), `game-development/2d-games` (sprite pivots, z-order layering, 8–24 fps frame sequences, "every pixel should communicate"), `pixelcore` and `codixel` (whole-pixel output, no fractional sprite scale, no mixels) |
| Deliverable boundary | Design spec only. No `src/`, `tests/` or `.agent/` file was created or changed. Nothing was committed. |

### Verification log (what was actually run, and what was not)

| Check | Method | Result |
| --- | --- | --- |
| Visual defects | Read both contact sheets and 20 single frames at full resolution, with 2–4× nearest-neighbour crops of the bicycle, save, tap-in and bear frames | The defects are listed in §1. Every one has a frame reference. |
| Striker pose sequence, all 18 clips | Scratch vitest probe that imports the real `sampleBackViewAnimation` and samples it at 1 ms steps (outside the repo, in the session scratchpad) | **16 of 18 clips re-enter `strikePose` at `impactAtMs`.** For example, curler: `strike@550 → strike_follow@632 → strike@1150 → strike_follow@1217`. Only `inside_box_acrobatic_header_chip` and `miss_skied_over_the_bar` are clean. Full log in Appendix A. |
| Ball vs striker at `contactTimeMs` | Same probe, using projected screen deltas | The ball sits at **dx +20…+32 px, dy −13…−20 px** from the striker anchor. It is on the **left** (−27…−32 px) in `tap_in_back_post`, `outside_box_dipping_knuckleball` and `miss_hit_the_woodwork`. |
| Right-boot position in contact frames | Probe that composes only `rightLeg` from the **real** `striker-backview.png` and `bear-backview.png` (decoded to raw RGBA) | Human boot centre x: `strike[0]` **+1.4 px**, `strike[1]` **−3.9 px**, `idle[0]` **+24.1 px**. The contact pose drags the boot about 20–25 px **away** from the ball. |
| Planted-boot grounding | Same probe, lowest opaque row of each half, for all 43 striker and 43 bear frames | The art's rest row is **123**. Composed frames land anywhere from **113 to 127**. Values ≥124 mean the boot sank, and 127 means it is cut by the 128-px buffer. **37 of 86 frames have opaque pixels on the buffer edge**, which means they are clipped. |
| Shorts hem rows | Pixel dump of the source PNGs | Human: crotch split at y78, shorts hem at **≈y86**. Bear: split at y85, hem at **≈y92**. The current leg segments start at y75 and y83, so 8–11 rows of shorts rotate with the leg. |
| Browser render of the fixes, typecheck, unit tests | — | **Not run.** None of the changes exist yet. §7 lists the checks that must pass. |

Coverage: Playwright captured 7 of the 18 clips. Fixes for `rabona`, `trivela`, `volley`, `header_dive`, `chest_control` and the walk-in were **inferred from code and the probe, not observed in frames**. They are marked *(inferred)*.

---

## 0. Decisions

### 0.1 Decisions made in this spec (design authority)

| ID | Decision | Why |
| --- | --- | --- |
| AP-D1 | One-shot poses are indexed by a **freeze-aware timeline clock**, not by "time since this pose key was entered". | Re-entering a pose key resets the clock, which replays the swing (§1, F1). |
| AP-D2 | Limbs gain a **sagittal pitch**, rendered as a signed `scaleY` along the limb axis. In-plane (lateral) rotation is capped. | The camera is behind the player, so a football swing is mostly *depth* motion. Rotating parts in the image plane can only produce scissor and starfish shapes (F3). |
| AP-D3 | The shorts belong to the **pelvis (torso)** segment. Legs start at the shorts hem. Thighs always paint *before* the torso. | This removes the torn-shorts seam for both rigs (F4). |
| AP-D4 | Every composed frame is **auto-grounded**: the planted boot's lowest row is forced to `feetY − 1`. Airborne frames declare `airOffsetPx`. | The art's boot rests on row 123 and `feetY` = 124. Today, frames float or sink by up to ±10 px with a fixed shadow (F2). |
| AP-D5 | **The ball is placed at the boot.** The boot is not bent to reach the ball. Contact frames put the kicking boot centre at a fixed cell point. `ballStart` is derived from that point. | It keeps the anatomy sane and makes contact exact by construction (F6). |
| AP-D6 | The bicycle clip becomes a **side-on overhead scissor kick**. Body roll stays at or below 84°, the kicking leg whips over the top, and a smear arc follows the boot. | With back-view art only, a true bicycle kick shows the player's *front*. The current −150° roll reads as a flipped cardboard cutout (F5). |
| AP-D7 | No fake "turn to camera". `turn` is removed, and reactions stay back-view with transition frames. | The `view: "front"` flag is never read by the renderer. Every "front" texture is built from the back-view PNG (F8). |
| AP-D8 | The keeper gets a **world-space height arc** (`yM`), eased x movement, `dive_fall` and `dive_land` frames, and a slide. No airborne texture is held longer than 250 ms. | Today one texture hovers for up to 451 ms (F7). |
| AP-D9 | Lateral readability comes from a **per-clip constant `camX`**, solved from parallax. A striker `xM` nudge is the fallback. This supersedes the "`camX` is 0 in every row" line of PB04 backview-spec D-BV-3. The backdrop still gets no horizontal shift. | Moving the camera keeps `lateralRun`'s `Math.sign(xM)` and every authored ball path intact (F9). |

### 0.2 Needs user/PM confirmation (do not assume)

| ID | Question | Default if not answered |
| --- | --- | --- |
| AP-Q1 | **AP-D6**: is a side-on overhead scissor kick an acceptable reading of `screamer_bicycle_scorpion_kick`? The alternative is commissioning **front-view striker art** (a new PNG plus a codixel pipeline pass) for a true bicycle kick. | Implement the scissor kick and keep the clip id and copy unchanged. |
| AP-Q2 | AP-D6 moves the bicycle cross to the **right** side (`approach.from` x −8 → +8). | Accept it. Reason: the kicking boot ends top-right. |
| AP-Q3 | Three existing assertions encode the current behaviour (§7.3). `.agent/rules.md` §6 forbids weakening assertions to make tests pass, so the user must approve rewriting them as semantic checks. | Do not edit them until the user approves. Report them as expected failures. |

---

## 1. Diagnosis: every defect, its frame evidence and its root cause

| # | What the user sees | Frame evidence | Root cause (code) | Fix |
| --- | --- | --- | --- | --- |
| **F1** | **Double swing.** The striker finishes the kick, stands, then swings again while the ball is already near the goal. | Curler: 750 ms shows follow frame `strike[1]`, 1050 ms shows the recoil `strike[2]`, and 1300 ms shows **`strike[1]` again**. | `backViewTimeline.ts` `sampleStrikerPose`: `if (isImpactHold \|\| …) return timeline.strikePose`. At `impactAtMs` the pose key flips back to `strike`. The controller (`resolveStrikerTexture`) sees a new key and resets `strikerPoseEnteredMs`. `strike_follow` then restarts at `strike[1]` once the impact hold (67 ms) ends. The probe confirms this in 16 of 18 clips. Bicycle: `acrobatic@1133` re-shows the inverted frame during the impact hold. | §2.1 |
| **F1b** | **Wrong first frame after contact** *(inferred for trivela and volley; observed for tap-in)*. | Tap-in at 500–550 ms: the leg is still back after the ball has gone. | `sidefoot[0]`, `trivela[0]` and `volley[0]` are **backswing** poses, but the controller shows index 0 for the first 65 ms *after* contact. Tap-in has no strike hit-stop, so the ball leaves while the foot is still cocked. | §2.1, §2.5 |
| **F1c** | **Every strike follows through like an instep drive.** | Tap-in (sidefoot) at 750 ms shows the instep `strike[1]`. | `strike_follow` always returns `strike[1]` or `strike[2]`, except for the bicycle. Sidefoot, trivela, rabona, volley and the walk-in `run` all pop into the instep frames. | §2.1 table |
| **F2** | **Floating or sinking boots with a fixed shadow.** | Bear 700 ms: boots hover above the shadow. Run frames: both boots up 2–10 px while the shadow stays full size. | Leg rotation lifts the foot by `L(1−cos θ)`. `bodyOffsetY` and `legOffsetY` move the feet too, and nothing re-grounds the result. Measured planted rows run from 113 to 127 against a rest row of 123. The shadow is always centred on the cell (`screenX`), not on the boots. | §2.3 |
| **F2b** | **Clipped limbs.** | Arms overhead, `dejected`, the bicycle. | The striker composes into the **unpadded 96×128 (bear 112×128) cell**. 37 of 86 frames touch the edge, for example `acrobatic[1]` top = 0, `celebrate[1]` top = 0, and `windup[1]` and `dejected[1]` at the bottom = 127. | §2.3 |
| **F3** | **Sideways scissor and starfish limbs.** Backswings flare outward, the kick crosses inward, and arms flap like wings. | Curler 750 ms and 1300 ms: legs crossed in an "X" with arms spread wide. Bear 700 ms. | The rig rotates parts **only in the image plane**. A back-view swing is depth motion, so `windup[1]` puts the boot at +32.6 px (outward) and `strike[0]` at +1.4 px (crossed). Arms use lateral abduction from 34° to 74° for run and strike balance, which makes "chicken wings". Run legs swing ±26° sideways. | §2.2, §2.4 |
| **F4** | **Torn shorts and hips** (bear especially). Jagged navy fragments at the hip seam. | `bear_inside_box-0700ms.png`, crop of the left hip. | Legs are segmented from `legMinY − hipOverlap` (human y75, bear y83). The shorts hem is at y86 (human) and y92 (bear), so 8–11 rows of shorts rotate with each thigh while the rest stays on the torso. The strike, sidefoot, trivela, volley and acrobatic `zOrder` arrays also paint the kicking leg **after** the torso, so the rotated shorts chunk lands on top of the pelvis. | §2.2.3 |
| **F5** | **Cardboard bicycle kick.** A flat sprite flipped about 150° with the head at the bottom, starfish arms, no back number, and boots cut off on landing. | `detail_bicycle-0875ms` and `-0925ms`: inverted figure. `-0975ms`: boots hidden by the letterbox. | `acrobatic[1]` uses `bodyAngleDeg: −150`. Landing: the camera dolly starts at `flightStartMs` (933 ms) and pushes the striker off the bottom while the 12 px screamer letterbox covers the boots. | §2.6 |
| **F6** | **The boot never meets the ball.** | `detail_tap-0525ms`: the ball is about 55 px left of the kicking (right) boot. Half-field lob, 500 ms contact: the boot swings left, away from the ball at +23 px. | (a) The contact pose moves the boot to the body centreline (+1.4 px). (b) Three clips put `ballStart` on the left of a right-footed striker: tap-in −32 px, knuckleball −27 px, woodwork −27 px. | §2.5 |
| **F7** | **The keeper freezes horizontally in mid-air.** | `detail_save-0725…1025ms`: **six captures with an identical pose**. Tap-in at 600–1450 ms: horizontal at waist height above its own shadow, and it never lands. | `sampleKeeper` interpolates **x only, linearly**, and `yM` is always 0. The pose rotates about the waist pivot, so a ±75–84° body hangs at waist height. `save` is a single frame held from 700 to 1151 ms (451 ms). `beaten` (±84°) is held to the end. There is no fall, land or slide frame. | §2.7 |
| **F8** | **Abrupt pops into the celebration and the dejected pose**, and skating. | Tap-in 1050 → 1450 ms: arms snap overhead and the striker glides sideways with the arms up. | The sequence is `strike_follow[2]` → `turn` (an 83 ms head *roll*, since no front art exists) → `celebrate[0]` with arms at 122°. Dejected: `strike_follow` → arms 102° with forearms at 130° in one frame. `lateralRun` slides the striker 1.5 m while the in-place jump loop plays. | §2.8 |
| **F9** | **The striker hides the keeper's dive.** | Inside the Box at 550–700 ms. Bear at 700 ms: the keeper is behind the bear's head and raised arm. | Probe: at impact the keeper anchor is only **+13 px** (near-post drive) and **−10 px** (penalty finesse) from the striker anchor. Both share the screen band y≈195–239 with the striker's head and shoulders. | §2.9 |

---

## 2. Fix specification

### 2.1 Pose clock, one-shot table and follow-through sets (`backViewTimeline.ts`, `stadiumStageController.ts`)

**2.1.1 Remove the re-entry.** In `sampleStrikerPose`, replace

```ts
if (isImpactHold || timeMs < Math.max(flightStartMs, contactTimeMs + 82)) return timeline.strikePose;
```

with

```ts
if (timeMs < Math.max(flightStartMs, contactTimeMs + 82)) return timeline.strikePose;
```

The impact hold freezes whatever pose is active. Freezing happens through the clock (2.1.2), never by changing the key.

**2.1.2 A freeze-aware animation clock.** Add this to the sample:

```ts
/** Monotonic ms that stops during strike hit-stop, impact hold and parry hold. */
animClockMs: number;
striker: { …; poseClockMs: number };   // animClockMs − animClock at which this pose segment began
keeper:  { …; poseClockMs: number };
```

- `animClockMs = timeMs − elapsedInside([contactTimeMs, contactTimeMs+strikeStopMs)) − elapsedInside([impactAtMs, impactAtMs+impactStopMs)) − elapsedInside(parry window)`.
- `poseClockMs` is computed **inside the timeline** from fixed segment starts: the first `timeMs` at which the sampled pose equals the current pose for this segment. It is deterministic for any `elapsedMs`, so scrubbing and tests match the browser.
- The controller **deletes** `lastStrikerPose`, `strikerPoseEnteredMs`, `lastKeeperPose` and `keeperPoseEnteredMs`, and indexes frames only from `sample.*.poseClockMs`.

**2.1.3 Monotonic latch (belt and braces), ranked by phase, not by pose key.** Key-based ranking would break real clips: the walk-in legitimately goes `windup_hold → run` because its `strikePose` is `run`, and `chest_control`, `aura_charge`, `lean_back` and the pre-contact `header_dive`/`acrobatic` have no natural key rank. Instead, `sampleStrikerPose` returns `{ pose, phase }`, where `phase` is the **branch** that produced the pose:

```text
anticipation (timeMs < contactTimeMs)  <  strike (contact branch)  <  follow (strike_follow / walk_front hold)  <  reaction (reacting branch)
```

Once phase *p* has been returned, an earlier phase is never returned again in the same clip. Pose keys may repeat *within* a phase (for example `run` in the walk-in's anticipation and strike phases). The acceptance test is in §7.1-T1.

**2.1.4 Clamped one-shot vs looping table.** For one-shot poses, `index = first i where poseClockMs < cumDur[i]`, otherwise `last`. They **never** use modulo. Looping poses use `floor(poseClockMs / dur) % n`.

| Pose key | Mode | Frames (ms each; `∞` = hold last) | Notes |
| --- | --- | --- | --- |
| `idle` | loop | 4 × 167 | Reduced motion: frames 0 and 2, 333 ms each. |
| `run` | loop | 4 × 83 | Legs come from §2.4.2. |
| `windup` | one-shot | 83, ∞ | → `windup_hold` shows the last frame. |
| `windup_hold` | one-shot | ∞ | Last windup frame. |
| `strike` | one-shot | contact frame, held for `max(82, strikeHitStop)` | Index 0 **is the contact frame** (F1b). |
| `sidefoot` / `trivela` / `volley` / `rabona` / `chest_control` | one-shot | contact frame, ∞ | Same rule. Any backswing frame moves into `windup` (it plays in the last 65 ms before contact). |
| `strike_follow` | one-shot | `FOLLOW_SET[strikePose]`: 168 ms follow, then ∞ settle | See 2.1.5. |
| `header_dive` | one-shot | 2 frames: takeoff until `contactTimeMs`, then the stretch held to land | *(inferred)* |
| `acrobatic` | one-shot | 7 frames, keyed to `contactTimeMs` (§2.6) | The windup and strike keys share one clock **anchored at `contactTimeMs`**. |
| `aura_charge` | loop | 2 × 83 | |
| `celebrate_rise` (new) | one-shot | 83, 83 | Then the run or jump loop (§2.8). |
| `celebrate_run` (new) | loop | 4 × 100 | Used while `lateralRun` is progressing. |
| `celebrate_front` | loop | 4 × 83 | In-place jump loop. Renamed in the docs only; the key stays. |
| `dejected_front` | one-shot | 100, 100, ∞ | |
| `walk_front` | loop | 4 × 100 | |
| keeper `ready` | loop | 4 × 167 | |
| keeper `set` | one-shot | ∞ | |
| keeper `rush` | loop | 4 × 83 | |
| keeper `dive_low` / `dive_high` | one-shot | launch 83, then the stretch and fall split by the height arc (§2.7) | Never more than 250 ms per airborne texture. |
| keeper `save` / `parry` | one-shot | apex window only (§2.7) | |
| keeper `dive_land` (new) | one-shot | 150 | |
| keeper `beaten` | one-shot | 300 (head down), ∞ (head up) | |
| keeper `recover` | one-shot | 250, then the key changes to `ready` | |

**2.1.5 Follow-through set per strike type.** Replace the hard-coded `strike[1]`/`strike[2]`:

```ts
const FOLLOW_SET: Record<StrikePoseKey, readonly [follow: Texture, settle: Texture]> = {
  strike: [strike.follow, strike.settle], sidefoot: [sidefoot.follow, strike.settle],
  trivela: [trivela.follow, trivela.settle], rabona: [rabona.follow, rabona.settle],
  volley: [volley.follow, strike.settle], header_dive: [headerDive.stretch, headerDive.land],
  acrobatic: [acrobatic.A4, acrobatic.A6], run: [run[1], run[1]] /* walk-in nudge (inferred) */,
};
```

Mirrored clips (`timeline.mirror`) use the `*Mirrored` variants, which are built with `flipX: true` the same way `rabonaMirrored` is built today.

### 2.2 Rig upgrade: depth foreshortening and clean segmentation (`articulatedPixelRig.ts`)

#### 2.2.1 New pose fields (all optional, default 0)

```ts
/** Sagittal pitch of a segment from straight-down, degrees. + = the far end swings
 *  toward the goal (away from camera); − = toward the camera (heel kick, sole visible). */
leftThighPitchDeg, leftShinPitchDeg, rightThighPitchDeg, rightShinPitchDeg,
leftUpperArmPitchDeg, leftForearmPitchDeg, rightUpperArmPitchDeg, rightForearmPitchDeg;
/** Grounding contract (§2.3). */
support?: "left" | "right" | "both" | "air" | "body";   // default "both"
airOffsetPx?: number;                                   // default 0; >0 lifts the lowest support pixel
```

Shin and forearm pitch are **absolute**, not relative to the parent segment. This makes the tables in §2.4 easy to read and check.

#### 2.2.2 Foreshortening maths: one formula, derived from the real camera

The camera is `CAMERA_HEIGHT_M` = 2.9 m above the turf and `STRIKER_CAM_GAP_M` = 7.7 m behind the striker. A limb that swings by pitch *p* changes its screen height by two effects:

- foreshortening, `cos p`
- perspective rise. A point that moves Δz away from the camera rises on screen by `(camY − jointHeight)/depth` per metre, relative to a vertical metre. So **K depends on the joint's height below the camera**:

```text
K(joint) = (CAMERA_HEIGHT_M − jointHeightM) / STRIKER_CAM_GAP_M,   jointHeightM = (feetY − pivot.y) / STRIKER_PX_PER_M
```

From the rig pivots (human; the bear is within ±0.02):

| Segment | Pivot (joint) | Height | K |
| --- | --- | --- | --- |
| Thigh | hip y78 | 0.89 m | **0.26** |
| Shin | knee y98 | 0.50 m | **0.31** |
| Upper arm | shoulder y36 | 1.69 m | **0.16** |
| Forearm | elbow y54 | 1.35 m | **0.20** |
| Keeper (all) | — | — | **0**: front-on, all motion is in the image plane |

```ts
export function pitchScaleY(pitchDeg: number, k: number): number {
  const p = degToRad(pitchDeg);
  let s = Math.cos(p) - k * Math.sin(p);
  s = Math.max(-1, Math.min(1, s));               // never upscale: no duplicated texel rows, so no mixels
  if (Math.abs(s) < 0.2) s = s < 0 ? -0.2 : 0.2;  // never a 0-px sliver; sign keeps the direction
  return s;
}
```

Compute K once per segment in `segmentActorBuffer` and store it on the segments.

Worked values:
- Thigh (K 0.26): `+30° → 0.74`, `+65° → 0.2` (clamped), `−20° → 1.0` (clamped).
- Shin (K 0.31): `+20° → 0.83`, `−135° → −0.49` (the shin points **up** from the knee, so the sole shows), `−150° → −0.71`.

The pose tables in §2.4 were chosen with these values. Every claim of the form "`scaleY` ≈ x" below uses the per-segment K.

**`blitPartRotatedNearest` changes.** Add the parameter `scaleY = 1`. In the inverse map, rotate the destination offset by −θ to limb-local `(lx, ly)`, then sample `src = (pivot.x + lx, pivot.y + ly / scaleY)` with `Math.round`. The forward bounding box scales the corners by `scaleY` before rotating them. A negative `scaleY` mirrors the segment about its joint, which is intended. Alpha stays binary and the palette stays exact.

**Joint chaining.** `kneeDst = hipDst + R(lateralθ) · (Δx_knee, Δy_knee · thighScaleY)`. The shin is then blitted at `kneeDst` with `shinScaleY` and the lateral angle `θ_thigh + θ_knee`. Elbows work the same way. When a pitch field is set, the sub-part path (thigh and shin split) is always used, even if the lateral knee angle is 0.

#### 2.2.3 Segmentation: the shorts belong to the pelvis (fixes F4)

**Hem detection.** It runs once per rig, inside `segmentActorBuffer`.

1. `crotchY` = the first row ≥ `waistPivot.y` where the opaque span splits into two runs (human 78, bear 85).
2. `shortsPalette` = the set of RGB values in rows `[crotchY−4, crotchY−1]` within ±12 px of the hip pivots.
3. `hemY` (per leg) = the first row ≥ `crotchY` where fewer than 50% of that leg band's opaque pixels are in `shortsPalette`. Expected: **human ≈86, bear ≈92**. Use these as constants when detection fails, which also covers the mock buffers in tests.

**New cuts.**

- `torsoMaxY := max(hemY_L, hemY_R)`. The torso keeps the whole shorts, including both leg openings.
- `legMinY := hemY − 2`. That is 2 px of overlap, and those rows are hidden because the torso paints over them.
- Hip pivots are unchanged (human y78, bear y86), so the swing arc is anatomically right. The visible thigh simply starts under the hem.
- Remove the `isLowerLegEdge` cuff trim. It existed only to hide the old tear.

**Paint order rule.** It replaces the hand-written `zOrder` arrays and is built per frame:

1. Limbs with pitch > +15° (away from camera), sorted from the most positive pitch down.
2. Thighs, **always**, before the torso. The shorts hem covers the thigh tops in every pose.
3. Shins with pitch ≥ −30°.
4. Upper arms with pitch > +20°: they reach forward and hide behind the back.
5. **torso**, then **head**
6. Shins with pitch < −30°: heel kicks, sole toward camera.
7. The remaining arms: forearms after their upper arms.

The only manual override is `rabona`. There the right leg paints before the left leg, because it crosses *behind* the plant leg.

**Lateral angle limits.** These are the hard caps from the tear analysis. A dev build asserts them at bake time.

| Segment | Human | Bear | Exempt |
| --- | --- | --- | --- |
| Thigh lateral (`*LegDeg`) on a planted leg | ±8° | ±6° | — |
| Thigh lateral on a swing leg | ±12° | ±8° | `acrobatic` A2–A5, `header_dive` stretch, keeper |
| Knee lateral (`*KneeDeg`) | ±20° | ±14° | same |
| Leg translate (`*LegOffsetX`) | ±10 px | ±8 px | Only when the thigh paints before the torso. |
| Upper-arm abduction, non-celebration | ≤ 60° | ≤ 50° | Celebrations, dejected and acrobatic |
| Forearm lateral bend | ≤ 35° | ≤ 25° | same |

#### 2.2.4 Padded canvas (fixes F2b)

Compose into a padded buffer and anchor through metadata:

| Rig | Source cell | Pose canvas | `canvasOffset` | Anchor (x, y) |
| --- | --- | --- | --- | --- |
| Striker | 96×128 | **144×176** | (24, 40) | (72, 164) |
| Bear | 112×128 | **160×176** | (24, 40) | (80, 164) |

`StrikerRigTextures` (`pixelArtFactory.ts`) gains `anchorX`, `anchorY` and `frameMeta`. The controller sets `strikerSprite.anchor.set(anchorX/canvasW, anchorY/canvasH)` instead of `feetY/cellHeight`. The fallback buffer path gets the same padding. The keeper path already pads (`canvasOffsetY = 16`) and is unchanged.

### 2.3 Auto-grounding rule and contact shadow (`articulatedPixelRig.ts`, `pixelArtFactory.ts`, controller)

**The art fact.** In both source PNGs the boot's lowest opaque row is **123**. Row 124 (`feetY`) is empty and is the turf line. So the grounding target is `anchorY − 1`, not `anchorY`. Snapping to 124 would sink every pose by 1 px.

**`groundPose(out, meta, pose)`.** It runs at the end of `composeArticulatedPose`, before the back number is stamped.

1. During blits, record per segment the destination `maxY` and the x-span of the opaque pixels on that row. To do this, `blitPartRotatedNearest` takes an optional `stats` out-param.
2. Pick the support rows:
   - `left` / `right`: the lowest row of that shin (or whole leg).
   - `both`: `max(lowL, lowR)`. The other boot may sit up to 2 px higher; if it sits more than 2 px higher, it is a pose error and dev builds warn.
   - `air`: `max(lowL, lowR)` (the lowest boot).
   - `body`: the lowest opaque pixel of the whole figure, for lying and landing frames.
3. `target = anchorY − 1 − (pose.airOffsetPx ?? 0)`, and `dy = target − supportRow`.
4. **Clamp** `dy` to ±8 px. In dev builds, `|dy| > 8` throws at bake time. It means the pose numbers are wrong, not the grounding.
5. Shift the whole buffer by `dy` as an integer row copy, then stamp the back number at its rotated torso anchor + `dy`.
6. Emit:

```ts
interface ComposedPoseMeta {
  readonly groundDy: number;
  readonly support: "left" | "right" | "both" | "air" | "body";
  readonly airOffsetPx: number;
  /** Shadow centre x relative to anchorX: the support boot(s)' bottom-row centre; pelvis x when airborne. */
  readonly groundContactDx: number;
  /** Kicking-boot bbox centre relative to (anchorX, anchorY), or null. */
  readonly kickBoot: { readonly dx: number; readonly dy: number } | null;
  readonly bbox: { readonly minX: number; readonly minY: number; readonly maxX: number; readonly maxY: number };
}
```

`fillInteriorPinholes` runs after the shift.

**Shadow** (controller, striker and keeper):

- Striker shadow x = `screenX + meta.groundContactDx`. Negate the offset for `*Mirrored` textures.
- Choose the shadow by `airOffsetPx`, using pre-baked integer textures so no sprite is ever fractionally scaled:

| airOffsetPx | Human shadow | Bear shadow |
| --- | --- | --- |
| 0–3 | 34×5 (today's) | 46×6 |
| 4–11 | 26×4 | 36×5 |
| ≥ 12 | 18×3 | 26×4 |

The shadow y stays on the turf anchor. **The sprite rises; the shadow never moves up.**

### 2.4 Back-view pose tables (human striker; the bear rules follow)

**How to read the tables.**

- `abd` = outward abduction in degrees. Write it as `leftArmDeg = +abd` and `rightArmDeg = −abd`, and the same for the legs (`leftLegDeg = +abd`, `rightLegDeg = −abd`). A negative `abd` crosses inward.
- `bend` = an inward lateral forearm or knee bend. Write it as `leftForearmDeg = −bend`, `rightForearmDeg = +bend`, `leftKneeDeg = −bend`, `rightKneeDeg = +bend`.
- Pitches are the absolute values from §2.2.1.
- Body, torso and head fields keep their current meaning.
- Any field not listed is 0.

The striker is right-footed (`R` = the kicking leg).

#### 2.4.1 `idle`: tucked elbows and locked boots (loop 4 × 167 ms, support `both`, air 0)

| f | torsoOffsetY | headTilt | L arm abd / foreArmPitch | R arm abd / foreArmPitch | Legs |
| --- | --- | --- | --- | --- | --- |
| 0 | 0 | 0 | 6 / +20 | 6 / +20 | abd 2/2, pitch 0 |
| 1 | −1 | −1 | 7 / +24 | 7 / +24 | unchanged |
| 2 | −1 | 0 | 7 / +22 | 6 / +22 | unchanged |
| 3 | 0 | +1 | 6 / +20 | 7 / +20 | unchanged |

- Breathing goes through `torsoOffsetY`. The shoulders, arms and head ride on the torso pivot, so the boots never move.
- A forearm pitch of +20 to +24 shortens the forearm by 1–2 px, so the hands sit slightly forward. That is a relaxed hang with no chicken wing.

#### 2.4.2 `run`: knee lift and heel flick instead of sideways scissors (loop 4 × 83 ms)

| f | support / air | torsoLean | L arm abd · upperPitch · forePitch | R arm abd · upperPitch · forePitch | L leg abd · thigh · shin | R leg abd · thigh · shin |
| --- | --- | --- | --- | --- | --- | --- |
| 0 (L stance) | left / 0 | −3 | 10 · −35 · +55 | 8 · +40 · +100 | 2 · +10 · +5 | −2 · −20 · **−135** |
| 1 (flight) | air / 2 | 0 | 9 · 0 · +60 | 9 · 0 · +60 | 2 · −5 · −60 | 2 · +25 · +5 |
| 2 (R stance) | right / 0 | +3 | 8 · +40 · +100 | 10 · −35 · +55 | −2 · −20 · **−135** | 2 · +10 · +5 |
| 3 (flight) | air / 2 | 0 | 9 · 0 · +60 | 9 · 0 · +60 | 2 · +25 · +5 | 2 · −5 · −60 |

The −135° shin is the classic back-view read: `pitchScaleY(−135, K 0.31) = −0.49`, so the boot sole flicks up behind the knee, painted after the torso. Arms pump in depth: the forward arm (+40°) mostly hides behind the back, and the back arm (−35°) shows its elbow. Lateral motion stays at 10° or less.

#### 2.4.3 `windup`: plant and cock (one-shot: w0 83 ms, then w1 held)

| f | support | body / torso / head | L arm abd · upper · fore | R arm abd · upper · fore | L leg (plant) abd · thigh · shin | R leg abd · thigh · shin |
| --- | --- | --- | --- | --- | --- | --- |
| w0 | left | offY +1 · lean −5 · tilt −4, headOffY +1 | 35 · +10 · +20 (bend 10) | 14 · −25 · +15 | 5 · +12 · +4 | −3 · −28 · −140 |
| w1 | left | offY +2 · lean −8 · tilt −6, headOffY +1 | 50 · +15 · +25 | 18 · −35 · +10 | 6 · +15 · +6 | −2 · −38 · **−150** |

The kicking leg loads *toward the camera* (shin `scaleY` −0.71: the heel is up and the sole is visible) instead of flaring sideways. The current `windup[1]` puts the boot 32.6 px outward.

#### 2.4.4 `strike`: instep drive (one-shot)

| Frame | Clock | support / air | body · torso · head | L arm | R arm | L leg (plant) | R leg (kick) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **contact** | `[0, max(82, hitStop))` | left / 0 | offX +1 · lean +6 · tilt −6, headOffY +1 | 55 · −10 · +10 (bend 15) | 20 · −40 · +20 | 6 · +14 · +6 | **−3 · +30 · +20** |
| follow | flightStart → +168 | air / 2 | offX +2 · lean +4 · tilt −2 | 60 · −20 · 0 | 22 · −55 · +10 | 5 · +6 · +2 | −8 · **+65 · +50** |
| settle | ∞ | both / 0 | lean +2 | 30 · 0 · +20 | 16 · −20 · +20 | 5 · 0 · 0 | 2 · +20 · +10 |

- **Contact constraint.** The kicking boot bbox centre must be at `kickBoot = (+22 ± 3, −14 ± 3)` px from the anchor. The `abd −3` value is a starting point; tune it until the bake-time assert passes. The natural stance boot is at +24.1, so only a small inward angle is needed.
- **Follow.** `pitchScaleY(+65) = 0.2`, so the thigh and shin collapse under the shorts. The leg has gone *through toward the goal*, which is exactly how a finished instep drive looks from behind. The smear arc (§2.5.3) sells the swing.

#### 2.4.5 Other strike types

All of these are one-shot, with the contact frame at index 0.

| Pose | Contact frame (changes from strike-contact) | Follow frame | Settle |
| --- | --- | --- | --- |
| `sidefoot` | R leg −6 · +18 · +12; lean −2; L arm 40; R arm 18 · −20 | R leg −10 · +40 · +30; lean +3 | strike settle |
| `trivela` *(inferred)* | lean −10, head +4; L arm 60 · −15; R arm 10 · −40; R leg **−12** · +25 · +25, R knee bend −10 (outward) | R leg **+12** (whip outward) · +55 · +45; lean −12; air 2 | strike settle with lean −4 |
| `rabona` *(inferred)* | R leg −12 · +30 · +25 with `rightLegOffsetX −10`, painted **before** the L leg; `headOffsetX −2`, headTilt +6 (no-look); lean −6; L arm 50; R arm 30 · −30 | R leg −8, offX −8 · +55 · +45; air 2 | strike settle |
| `volley` *(inferred; edge half-volley contact dy −13)* | strike contact with lean −6, `bodyAngleDeg −6`, R leg −3 · +40 · +30 | strike follow | strike settle |
| `chest_control` *(inferred)* | 2 frames: torsoLean −6 (chest out), arms abd 40 · fore +30, legs thigh +8 · shin −10 (soft knees), support both | — | — |
| `header_dive` *(inferred)* | Keep the current in-plane values (a screen-plane dive is valid). Add `support: "air"` with airOffsetPx 6 → 14, then a `land` frame at support `body`. | | |

Each contact frame has the same `kickBoot` target as 2.4.4, mirrored for `*Mirrored`.

#### 2.4.6 Celebration and dejected sets

See §2.8 for the timing. Field order: arms are `abd · upperPitch · forePitch` (bend), legs are `abd · thigh · shin`.

| Frame | support / air | Arms | Legs | Other |
| --- | --- | --- | --- | --- |
| `celebrate_rise` r0 | both / 0 | 55/55 · +10 · bend 30 | 3/3 · +10 · −8 | bodyOffY +2 (dip) |
| `celebrate_rise` r1 | air / 4 | 110/110 · bend 10 | 3/3 · +5 · −30 | |
| `celebrate_run` c0–c3 | as `run` f0–f3 | 145/145 · bend −10 (fists out) | **legs from `run` f0–f3** | torsoLean ±2 |
| `celebrate_front` j0 | air / 9 | 150/150 · bend −10 | 2/2 · +5 · −45 | |
| j1 | air / 4 | 148/146 | 2/2 · +5 · −30 | |
| j2 | both / 0 | 142/142 | 2/2 · +12 · −10 | bodyOffY +2 |
| j3 | both / 0 | 146/148 | 2/2 · 0 · 0 | |
| `dejected` d0 (drop) | both / 0 | 4/4 · 0 · 0 | 3/3 · 0 · 0 | torsoOffY +1, headOffY +2 |
| d1 (raise) | both / 0 | 70/70 · −20 · bend 70 | same | torsoOffY +1, headOffY +2 |
| d2 (hands on head, hold) | both / 0 | `leftArmDeg 112, leftForearmDeg 125` (right arm mirrored), upperPitch −25 | same | torsoOffY +2, headOffY +3 |

Constraint for d2: both forearm tips must sit inside the head bbox, within 3 px of the head-top row. Tune the forearm angle until the assert passes; the starting values come from today's `dejected` (102/130), which lands correctly in the frames.

#### 2.4.7 Bear rules (applied to every table above)

- Lateral caps from §2.2.3: thigh lateral at most 8° on a swing leg and 6° when planted, knee at most 14°, translate at most 8 px.
- Upper-arm abduction × 0.8 in strikes, with a maximum of 50°. That fixes the horizontal "chicken wing" upper arms in `bear_inside_box-0700ms`. Celebrations are not scaled.
- Pitches are the **same** as for the human. Foreshortening is a camera effect, not an anatomical one.
- Contact `kickBoot` target: **(+22 ± 3, −14 ± 3)**, the same as the human, so the timeline stays rig-agnostic. The bear's natural boot is at +19.3, so its contact abduction starts at **+3** (slightly outward).

### 2.5 Boot-to-ball contact (`backViewTimeline.ts`, `pixelArtFactory.ts`, controller FX)

#### 2.5.1 Placement rule (AP-D5)

Add these constants to `backViewTimeline.ts`, and assert them at texture bake time against `frameMeta.kickBoot`:

```ts
export const STRIKER_PX_PER_M = FOCAL_LENGTH_PX / STRIKER_CAM_GAP_M;          // 51.95
export const CONTACT_BOOT_PX = { dx: 22, dy: -14 } as const;                  // both rigs (§2.4.4, §2.4.7)
export function contactBallStart(
  strikerContact: PitchPoint, mirror: boolean, camX: number, ballZOffsetM = 0.5,
): PitchPoint {
  const zM = strikerContact.zM - ballZOffsetM;
  const sS = STRIKER_PX_PER_M;                                       // striker depth 7.7 m (lock camera at contact)
  const sB = FOCAL_LENGTH_PX / (STRIKER_CAM_GAP_M + ballZOffsetM);   // 48.78 at 8.2 m
  const dx = (mirror ? -1 : 1) * CONTACT_BOOT_PX.dx;
  // Exact back-projection: the ball's screen x = the striker anchor's screen x + dx.
  // (xS + dx/sB is NOT enough: the depth difference adds xS·(sS/sB − 1) ≈ 0.065·xS m of parallax, ~7 px at xS = 2.4.)
  const xM = camX + ((strikerContact.xM - camX) * sS + dx) / sB;
  return { xM, yM: BALL_REST_Y_M, zM };
}
```

`ballStart` now depends on `framingCamX` (§2.9), which depends on the rig. Compute it in the same per-rig timeline build step.

With the camera locked at `strikerContact.zM + 7.7` and the ball 0.5 m deeper, the ball's turf row lands **−14/−15 px** above the striker feet line. That already matches the `CONTACT_BOOT_PX.dy` target, which is why the target was chosen.

**Re-author every grounded `ballStart`** (`approach` paths still end at `ballStart`, so they follow automatically):

| Clip | Current ball dx at contact | New `ballStart` from `contactBallStart(…, camX = 0)` |
| --- | --- | --- |
| `tap_in_back_post` | **−32 px** (wrong side) | xM **≈ 3.01** (was 1.9), zM 3.0 |
| `outside_box_dipping_knuckleball` | **−27 px** | xM **≈ 1.94** (was 0.95) |
| `miss_hit_the_woodwork` | **−27 px** | xM **≈ 1.84** (was 0.85) |
| `tap_in_goal_line_walk_in` *(inferred)* | −28 px, `strikePose: run` | Nudge with the leading boot of `run` f0 at contact: dx = that frame's `kickBoot`. |
| `half_field_no_look_rabona_wonder` | −24 px, mirrored | Keep it mirrored, use `contactBallStart(…, true)`, and check that it matches within ±3 px. |
| All other grounded clips | +20…+32 px | Recompute with the formula. Shifts should be small; T4 is the gate. |
| Airborne contacts (bicycle, header, half-volley) | — | Keep the authored `ballStart`. **Tune the pose's `airOffsetPx` and leg** until `kickBoot` equals the ball's projected centre ±3 px (bicycle target: dx +12, dy −102). |

Moving a `ballStart` changes the flight start, not the target, so the existing goal-mouth crossing tests still apply.

#### 2.5.2 Contact timing

The contact frame is visible on the **same tick** as `contactTimeMs` (2.1.4). Where `strikeHitStopMs` is 0 (tap-ins), the contact frame is still held for at least 82 ms of pose clock while the ball is already moving. That is intended: the eye reads "boot on ball, ball leaving".

#### 2.5.3 Kick swoosh and impact spark VFX (controller FX layer)

- **Swoosh arc.** On the windup → contact frame change, and again on contact → follow, draw a 2-px crescent along the kicking boot path in screen space. Use the previous frame's `kickBoot` → the current frame's `kickBoot`, bowed 6 px *away* from the body centreline.
  - Colours: white core `#F4F8FF`, outer pixel in the outcome tier colour (`getStageOutcomeHex`), a 1-px dithered tail on alternate pixels.
  - Lifetime: 3 ticks (50 ms), integer positions only.
  - Acrobatic: a 3-segment arc chain across A2 → A3 → A4.
- **Impact spark.** At `contactTimeMs`, draw a 7×7 four-ray pixel star centred on the ball at the boot point (core `#FFFFFF`, rays in the tier colour) for 2 ticks, plus 6 single-pixel debris in a 120° fan pointing toward the goal, for 4 ticks.
  - This is the game-feel **medium** tier: 6–12 particles, no extra shake beyond the existing `strikeTrauma`.
- **Reduced motion.** The swoosh becomes a single static 1-tick arc, and the spark shows its core only, with no debris.
- **Flash budget.** The spark is not a full-screen flash, so the impact-frame flash rules (at most 3 per second) are unchanged.

### 2.6 Overhead scissor kick: `screamer_bicycle_scorpion_kick` (AP-D6)

**Read from behind.** The body rolls sideways, at most 84°, with the head toward the left. The right side of the body comes to the top, and the right (kicking) leg whips over the top to meet a cross arriving from the right. The kick happens in the image plane, so in-plane rotation is the *correct* tool here. The `bodyAngleDeg −150` flip is gone.

**Choreography change (AP-Q2).** `approach.from: point(+8, 3, 28)` replaces `point(−8, 3, 28)`. `ballStart` stays at about `(−0.6, 1.9, 29.2)`; tune it per 2.5.1.

**Frames.** One-shot. C = `contactTimeMs` = 800, flight start = 933.

| Frame | Window | support / air | bodyAngle | torso / head | L arm abd · bend | R arm abd · bend | L leg abd · knee bend | R leg abd · knee bend |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 load | C−224 → C−150 | both / 0 | 0 | offY +3 · lean −4 · tilt −8 | 25 · 0 (fore pitch +40) | 25 · 0 (fore +40) | 4 · thigh +20, shin −10 | 4 · thigh +20, shin −10 |
| A1 spring | C−150 → C−83 | air / 10 | −18 | lean −6 · tilt +10 | 40 · 20 | 75 · 0 | 4 · thigh +10 | −10 · thigh −20, shin −120 |
| A2 layout | C−83 → C | air / 22 | −50 | lean −6 · tilt +14 | 100 · 10 | 30 · upper −20 | 30 · 30 | −60 · 50 |
| **A3 contact** | C → 933 (hit-stop) | air / 28 | −72 | lean −4 · tilt +18 | 110 · 15 | 20 · 60 (tucked) | 28 · 25 | **−100 · 6** (straight, over the top) |
| A4 follow | 933 → 1033 | air / 16 | −80 | lean −2 · tilt +12 | 120 · 10 (reaching for turf) | 10 · 40 | 10 · 35 | −75 · 25 |
| A5 land | 1033 → 1173 | **body** / 0 | −84 | lean −2 | 95 · 40 (forearm planted) | 10 · 40 | −20 · 40 | 10 · 40 |
| A6 rise | 1173 → reaction | body / 0 | −20 | offY +8 · lean −10 | 60 · 50 (push up) | 20 · 30 | −6 · 50 | 14 · 30 |

- `hideBackNumber` is true for A2–A5 (|bodyAngle| ≥ 45°). An upright digit stamp on a rolled torso looks pasted on. The number disappears during the fast A1 → A2 motion, so the change does not read as a pop.
- **Anti-cardboard invariants** (bake-time asserts):
  - |bodyAngle| ≤ 84°.
  - The head's centre row is never more than 6 px below the pelvis centre row.
  - The kicking boot is the topmost opaque cluster in A3.
  - No opaque pixel touches the padded canvas edge.
- **Smear.** A 3-segment swoosh chain over A2 → A3 → A4 (§2.5.3), plus the existing impact-frame silhouette flash at C.
- **Landing visibility (F5).** In `sampleBackViewAnimation`:
  - **Do not reuse `holdUntilMs`.** `sampleStrikerPose` returns `walk_front` while `timeMs < camera.holdUntilMs`, a branch that exists for the no-look rabona. Reusing it would replace A4 with `walk_front`.
  - Add a camera-only field: `CameraCue` gains `dollyStartDelayMs?: number`. It is read only by `sampleCameraDepth`, where the progress start becomes `max(flightStartMs + (dollyStartDelayMs ?? 0), holdUntilMs ?? flightStartMs)`.
  - Set `dollyStartDelayMs: 100` on this clip, so A4 is framed before the dolly starts. The dolly then runs from 1033 to `impactAtMs`.
  - Also gate the `walk_front` branch on `id === "half_field_no_look_rabona_wonder"`, so a future `holdUntilMs` elsewhere cannot hijack the pose.
  - Add the general rule for every dolly clip: `striker.visible = false` once `projected.screenY − 1 ≥ VIEWPORT_HEIGHT − letterboxPx`, meaning the boots' bottom row has reached the letterbox edge. The figure leaves as one clean cut and is never sliced by the bar.
- Remove the special case `if (anim.animationId === "screamer_bicycle_scorpion_kick") return tex.acrobatic[2]` from the controller. The `FOLLOW_SET` covers it.

### 2.7 Goalkeeper dive lifecycle (`backViewTimeline.ts` `sampleKeeper`, `animationTimeline.ts` `KeeperPose`, `articulatedPixelRig.ts` `KEEPER_POSE_CYCLES`)

**New keeper poses** (extend the `KeeperPose` union and the controller switch):

| Pose | Frame source | Notes |
| --- | --- | --- |
| `dive_low` / `dive_high` | launch = `*[0]` (existing), stretch = `*[1]` (existing) | Launch is grounded on both feet (support `both`). Stretch is support `air`. |
| `dive_fall` (new) | low: bodyAngle ±82, arms abd −10 vs stretch, knees bend 20. High: bodyAngle ±70, the same arm drop | Support `air`. |
| `dive_land` (new) | bodyAngle ±88 (low) / ±86 (high), arms extended along the turf, legs trailing with knees bent 15 | Support **`body`**: auto-grounded, so the body rests *on* the turf instead of at waist height. |
| `beaten` | existing ±84, now support `body`, plus a head-up variant (`headTilt` ∓8) | |
| `save` / `parry` | existing | Shown in the apex window only. |
| `recover` | existing kneel, support `body` | |

**Timing and space.** Let `D` = the dive start (`cue.dive.atMs`, otherwise `cue.startMs` when the action is a dive) and `R = cue.reachesTargetAtMs ?? impactAtMs`.

```text
launch  : [D, D+83)                 pose dive_*[0], yM 0, x from start
air     : [D+83, L)                 L = goal/miss-past:   max(R, impactAtMs) + (high ? 100 : 50)
                                         save/brush/parry: 2·impactAtMs − (D+83)   (apex lands exactly on the touch)
                                     L − (D+83) ≥ 150 ms (extend L if shorter)
height  : yM(t) = apex · 4u(1−u),  u = (t − (D+83)) / (L − (D+83));  apex low 0.30 m, high 0.80 m, save 1.00 m
x       : easeOutCubic(start → to) over [D, R]; then +0.35 m slide along the dive direction over [L, L+180) easeOutQuad
frames  : u < 0.65 → stretch (or save/parry when |u − 0.5| ≤ 0.15 on a save clip), u ≥ 0.65 → dive_fall
          if a single airborne frame would exceed 250 ms, alternate stretch ↔ stretch_reach (arms +6° abd) every 167 ms
land    : [L, L+150) dive_land
after   : goal → beaten (head down 300 ms, then head up, hold);  miss/save → recover [L+350, L+600) → ready
```

**Shadow.** Project the keeper shadow at `{ xM, yM: 0, zM }`. Pick the shadow by height, using integer pre-baked textures per LOD bucket: `yM < 0.15` → the full shadow, `< 0.5` → 75% width, otherwise 50% width. This replaces the current behaviour, where the shadow is positioned at the sprite anchor.

**Worked timings.** These were checked against the current cues.

| Clip | D | R | L | Air window | Visible beats |
| --- | --- | --- | --- | --- | --- |
| `tap_in_back_post` (dive_low) | 400 | 700 | 750 | 483–750 | stretch 483–657 → fall 657–750 (the ball passes at 700) → land 750–900 → beaten |
| `miss_fingertip_save` (dive_high, save) | 450 | 650 | **867** | 533–867 | stretch → **save 650–750 (apex at 700 = the touch)** → fall 750–867 → land 867–1017 → recover 1217–1467 → ready |
| `inside_box_near_post_drive` (dive_low) | 530 | 600 | 763 (extended to the 150 ms minimum) | 613–763 | stretch → fall → land → beaten |

The existing tests asserting `keeper.pose === "save"` at 700 ms still hold.

### 2.8 Reaction transitions: no pops, no skating (`backViewTimeline.ts`)

Replace the `reacting` branch of `sampleStrikerPose`:

```text
goal, lock camera : [reactionAt, +166)  celebrate_rise (r0, r1)
                    then celebrate_run while lateralRun progress < 1, else celebrate_front (jump loop)
goal, dolly cut   : the cut lands on celebrate_run f0 (a hard cut is allowed to start mid-cycle; nothing pops on-screen)
miss              : dejected_front d0 → d1 → d2 (100, 100, hold)
no-look rabona    : walk_front (unchanged)
```

- Delete the `turn` pose and `TURN_MS` (AP-D7). `lateralRun` starts at `reactionAt + 166`, so the striker runs with real stepping legs and never glides during the jump loop.
- The settle frame (§2.4.4) is the bridge into both reactions. Every boundary is a pose-to-pose change of ≤ 60° per limb per 83 ms frame. A bake-time test asserts this for each authored transition pair.

### 2.9 Lateral framing (`backViewTimeline.ts`, `backViewCamera.ts`)

**Mechanism (AP-D9).** `createBackViewCamera` gains a `camX` parameter. Each timeline gets `framingCamX`, which is constant for the whole clip (lock, dolly and reaction cut). Changing `camX` by *c* moves the striker by `−c·51.95` px and the keeper by `−c·s_K` px, so their **relative** shift is `c·(51.95 − s_K)`. At a keeper scale of 21.6 px/m that is **30.4 px per metre**. The goal and lines shift by `−c·s_K`, which is ordinary parallax.

Existing support for this:
- The projection is already tested for `camX ∈ {−1.5, 0, 2}`.
- The controller already includes `camX` in its pitch and goal re-projection keys (`stadiumStageController.ts:990`, `syncDynamicPitchAndGoal`), so the lines, posts and net follow without extra plumbing.

The backdrop keeps **no horizontal parallax**, as PB04 backview-spec §2.2.3 (D-BV-3) already requires. **This spec supersedes D-BV-3's sentence "`camX` is 0 in every row"** for the clips where the solver returns c ≠ 0. A horizontal backdrop shift of up to ±1 m × (backdrop scale) is not introduced.

**Solver.** It runs per clip and per rig, at timeline build. The timeline now takes `rigKind` and caches the result per kind.

1. Over the window `[keeper.D, impactAtMs + 400]`, sample at 60 Hz:
   - the keeper's projected bbox: `anchor ± (bucketCellW/2) × (bucketCellH)`, rotated extents taken from `frameMeta.bbox`
   - the striker's occluder: the composed frame `bbox` rows that fall inside the keeper's screen y-band
2. Find the smallest |c| for which **overlap area / keeper bbox area ≤ 0.30** on every tick. Search *c* from 0 in steps of 0.05 m, over the range [−1.0, +1.0] m.
3. If |c| would exceed 1.0 m, set `c = ±1.0` and nudge `strikerContact.xM` and `strikerStart.xM` by up to ±0.6 m. `ballStart` must follow through `contactBallStart`, and `ballTarget` stays the same. Do not let the nudge flip `sign(xM)`, because `lateralRun` uses it.

**Expected results.** These are hand-computed from the probe offsets, using source-art head and shoulder half-widths (human head ±6 and shoulders ±16–18 in the y-band; bear head ±13 and shoulders ±23–25) and a keeper body half-length of 26 px at bucket 44. **The solver is the source of truth.**

| Clip | Keeper vs striker at impact (now) | Human `framingCamX` | Bear `framingCamX` |
| --- | --- | --- | --- |
| `inside_box_near_post_drive` (dives right) | +13 px | ≈ **+0.5 m** | ≈ **+0.75 m** |
| `inside_box_penalty_finesse` (dives left) | −10 px | ≈ **−0.6 m** | ≈ **−0.85 m** |
| `inside_box_acrobatic_header_chip` | +30 px | solver | solver |
| Tap-ins, outside box, screamers, half-field, misses | ≥ 57 px, or a different y-band | 0 expected | 0 expected |

The arm caps in §2.4.7 (bear strike arms at most 50°) keep the raised strike arm out of the keeper band. The current 58–70° arms are part of why the bear covers the keeper in the 700 ms frame.

---

## 3. File-by-file change list

| File | Changes |
| --- | --- |
| `src/engine/stage/articulatedPixelRig.ts` | Add the pitch fields and `support`/`airOffsetPx` (§2.2.1). `pitchScaleY` with `scaleY` support in `blitPartRotatedNearest`, plus a `stats` out-param. Joint chaining with scale. Hem detection and new torso and leg cuts, removing `isLowerLegEdge`. The auto z-order. `groundPose` and `ComposedPoseMeta` (compose returns `{ buffer, meta }`, or add `composeArticulatedPoseWithMeta` so old callers keep working). Rewrite every `STRIKER_POSE_CYCLES` entry per §2.4 and §2.6. New keeper frames: `diveFall*`, `diveLand*`, `beaten*` head-up, `stretchReach*`. Bake-time angle-limit asserts (dev only). |
| `src/engine/stage/pixelArtFactory.ts` | Padded pose canvas and anchors (§2.2.4). `StrikerRigTextures` gains `anchorX`, `anchorY`, `frameMeta` and the new sets (`celebrateRise`, `celebrateRun`, `*Mirrored` follow sets, the acrobatic set of 7). Air-sized shadow textures for both rigs and for each keeper bucket. Keeper auto-ground at full resolution before the LOD downscale. `kickBoot` asserts against `CONTACT_BOOT_PX`. |
| `src/engine/stage/backViewTimeline.ts` | Remove `isImpactHold` from `sampleStrikerPose`. `animClockMs` and `poseClockMs`. `sampleStrikerPose` returns `{ pose, phase }` and applies the phase latch. Gate `walk_front` to the no-look rabona. New reaction branch and removal of `turn`. `contactBallStart(…, camX)` and re-authored `ballStart`s. Bicycle `approach.from`. `CameraCue.dollyStartDelayMs`, read in `sampleCameraDepth`; **not** `holdUntilMs`. The striker cull at the letterbox edge. Keeper height arc, eased x, slide and new poses. The `framingCamX` solver input `rigKind`; build and cache the timeline per rig. |
| `src/engine/stage/animationTimeline.ts` | `KeeperPose` union adds `dive_fall`, `dive_land` (and `stretch_reach` if it is exposed as a key). The `StrikerPose`-derived `BackViewStrikerPose` adds `celebrate_rise` and `celebrate_run` and drops `turn`. The legacy side-view sampler keeps compiling, so make its switches exhaustive. |
| `src/engine/stage/backViewCamera.ts` | `createBackViewCamera(reducedMotion, camZ, prevBackdrop, camX = 0)`. |
| `src/engine/stage/stadiumStageController.ts` | Delete the pose-entry bookkeeping. Index by `poseClockMs` from the §2.1.4 table. `FOLLOW_SET`. Remove the bicycle special case. Sprite anchor from texture metadata. Shadow x from `groundContactDx`, size by `airOffsetPx` and keeper `yM`. Swoosh and impact-spark FX. `camX` re-projection is already keyed (`syncDynamicPitchAndGoal`, line 990), so it only needs a non-zero `camX` to arrive in the sampled camera. The idle (no-animation) path must use the same `camX` as frame 0 of the next clip, or set it to 0 between clips, so the goal does not jump at clip start. |

---

## 4. Implementation order (each step independently shippable and testable)

1. **F1 only:** remove `isImpactHold`, add `poseClockMs`, and switch the controller to the clamped table. This is the smallest change that removes the double swing. Run T1.
2. Padded canvas, auto-grounding and shadow metadata (F2, F2b). Run T2 and T3.
3. Hem segmentation and auto z-order (F4).
4. Pitch and foreshortening in the rig, then the pose tables in §2.4 (F3), then `FOLLOW_SET` (F1c).
5. Contact placement and VFX (F6). Run T4.
6. Keeper lifecycle (F7). Run T5.
7. Reaction transitions (F8). Run T6.
8. Overhead scissor kick (F5). Run T7.
9. Framing solver (F9). Run T8.
10. Browser QA (§7.4) with the same Playwright capture script, plus all 11 clips that were not captured.

---

## 5. Motion and feel targets (game-feel checklist)

| Beat | Target |
| --- | --- |
| Anticipation | The windup cocks *toward the camera* for 83–150 ms before contact. Sole visible: yes. |
| Contact | The boot and ball coincide (±3 px) on the contact tick. Spark for 2 ticks. The hit-stop freezes the contact pose, it does not replay it. |
| Follow-through | The leg disappears *into depth* (`scaleY` ≤ 0.35), the arms counter-swing, and a 2 px hop appears only on power strikes. |
| Settle | ≤ 2 px of body drop. Both boots grounded. Shadow re-centred. |
| Keeper | Push, rise, apex, fall, land, slide. Every airborne frame lasts 250 ms or less. The body is *on* the turf at rest. |
| Reaction | Rise over 166 ms, then a run with stepping legs or a jump loop. No single-frame pose change above 60° per limb. |
| Frozen time | No freeze longer than the existing hit-stop values (≤ 150 ms). |

---

## 6. Risks and mitigations

| Risk | Mitigation |
| --- | --- |
| `scaleY` < 1 drops texel rows, which can break a 1-px outline on a short limb. | `|scaleY| ≥ 0.2` clamp. Run `fillInteriorPinholes` after grounding. If an outline gap appears in browser QA, add a 1-px outline re-trace pass using the segment's darkest palette colour. That pass is optional; only build it if QA shows the gap. |
| A negative `scaleY` mirrors the boot vertically, so the sole sits on top. | Intended. A back-view heel flick shows the sole. Confirm visually in QA B-AP-3. |
| Hem detection picks the wrong row on recoloured jerseys. | Detection runs on the **recoloured** buffer, and shorts are recoloured separately from jerseys. Fall back to the constants 86/92 if no row qualifies. |
| A `framingCamX` shift moves the goal off-centre by 11–18 px. | It stays within the safe frame. Check the PB04 backview-spec BV-checks for goal visibility on the 4 inside-box clips. |
| Re-authored `ballStart`s change existing trajectory tests. | The targets don't change. Tests that pin `ballStart` coordinates need updating (§7.3). |

---

## 7. Acceptance

### 7.1 New unit tests (`tests/engine/…`)

| ID | Test |
| --- | --- |
| T1 | **No pose re-entry.** For all 18 clips, at 1 ms steps, the striker **phase** (`anticipation < strike < follow < reaction`, §2.1.3) never decreases, and `strikePose` is never returned once the follow phase has started. Within a phase the pose key may repeat (walk-in `run`). For one-shot poses, `poseClockMs` never decreases while the key is unchanged. The same holds with `reducedMotion = true`. |
| T2 | **Grounding.** For every composed striker and bear frame with support ≠ `air`/`body`, the planted boot's lowest opaque row is `anchorY − 1`. For `air` it is `anchorY − 1 − airOffsetPx`. No opaque pixel lies on the padded canvas edge. |
| T3 | **Hip seam.** For every frame, the torso's shorts rows (crotch to hem) are pixel-identical to the idle frame after the torso transform. In other words, no leg segment writes shorts-palette pixels below the waist line outside the torso mask. |
| T4 | **Ball meets boot.** For every grounded-contact clip, at `contactTimeMs`, `|ball.projected − (striker.projected + kickBoot)| ≤ 3 px` on both axes, for each rig and for `camX = framingCamX`. |
| T5 | **Keeper airtime.** Wherever `keeper.position.yM > 0`, no single (pose, frame) pair lasts more than 250 ms. `yM` returns to 0 within `L`. Land, then a grounded pose follows, for every diving clip. |
| T6 | **Smooth reactions.** For every limb angle at each pose-to-pose boundary during the reaction, the change is ≤ 60°. `lateralRun > 0` implies the pose is `celebrate_run`. |
| T7 | **Scissor-kick invariants.** \|bodyAngle\| ≤ 84°. The head is not more than 6 px below the pelvis. In A3 the kick boot is the topmost cluster. The striker is either fully above the letterbox or culled. |
| T8 | **Framing.** During the dive window, keeper-bbox overlap with the striker occluder is ≤ 30% for every clip, for both rigs. |

### 7.2 Bake-time dev asserts

Angle limits (§2.2.3), `|groundDy| ≤ 8`, the `kickBoot` target ±3 px, and the transition delta ≤ 60°.

### 7.3 Existing assertions that encode current behaviour (AP-Q3: needs user approval to rewrite, do not weaken silently)

| File:line | Assertion | Why it conflicts | Proposed semantic replacement |
| --- | --- | --- | --- |
| `tests/engine/articulatedPixelRig.test.ts:237` | `countPixelDiff(idle0, idle2) > 150` | The new idle keeps the boots locked and breathes by 1 px, so the diff will likely drop below 150. The test rewards excessive idle motion. | "idle frames differ (> 40 px) **and** the planted boot rows are identical across all idle frames". |
| `tests/engine/articulatedPixelRig.test.ts:238` | `countPixelDiff(run0, run2) > 600` | Foreshortened legs change fewer pixels than ±26° sideways swings. | "run0 and run2 are mirror-symmetric in leg pitch, and the swing-leg sole cluster is above the knee". Keep a diff floor only once it has been measured. |
| `tests/engine/articulatedPixelRig.test.ts:243` | `countPixelDiff(bicycle1, idle0) > 1000` referencing `acrobatic[1]` | The acrobatic set is re-indexed to 7 frames (A0–A6). | Point at A3, and assert the T7 invariants. |

`tests/engine/backViewProjectionAndTimeline.test.ts:212` (`keeper.pose === "save"` at 700) and `tests/engine/cameraAndTimeline.test.ts:306/340` (legacy side-view sampler) **remain valid** under this spec. Any `ballStart`-pinned trajectory assertion must be updated to the new coordinates, and those diffs need to be listed in the PR.

### 7.4 Browser QA (real WebGL, Playwright capture plus manual by eye)

| ID | Check | Pass |
| --- | --- | --- |
| B-AP-1 | Curler at 700–1400 ms, every 25 ms | Exactly one swing. The follow and settle frames never repeat. |
| B-AP-2 | All clips, contact tick ± 1 | The boot visibly touches the ball, and the spark is centred on the ball. |
| B-AP-3 | Idle, run, windup, at 4× zoom | No sideways scissor. The heel flick shows the sole. The boots sit on the shadow. |
| B-AP-4 | Bear on Inside the Box at 700 ms | Shorts intact. Upper arms not horizontal. The keeper's dive is ≥ 70% visible. |
| B-AP-5 | Bicycle at 700–1200 ms | Reads as a sideways overhead scissor. Never upside-down. The smear follows the boot. The boots are never cut by the letterbox. |
| B-AP-6 | Fingertip save and tap-in keeper | Rise, apex, fall, land, slide. No identical airborne capture across more than 250 ms. The body rests on the turf. |
| B-AP-7 | Goal and miss reactions | A gradual rise into the celebration with stepping legs while running, and a staged drop into hands-on-head. No 1-frame snap. |
| B-AP-8 | Reduced motion, all of the above | No re-entry. The static swoosh and spark core are shown. Framing is identical. |
| B-AP-9 | 60 FPS on desktop, mobile viewport 390×844 | No frame-time regression from metadata or FX (all baked at load). |

---

## Appendix A: Probe output (current code, before any fix)

Each row lists the striker pose segments and keeper pose segments as `pose@ms`. It was sampled with the real `sampleBackViewAnimation`.

```text
tap_in_back_post               idle@0 run@60 windup@360 windup_hold@460 sidefoot@500 strike_follow@582 sidefoot@700 strike_follow@733 turn@880 celebrate_front@963
                               keeper: ready@0 set@250 dive_low@400 beaten@700
inside_box_near_post_drive     … strike@450 strike_follow@532 strike@650 strike_follow@700 turn@830 celebrate_front@913
                               keeper: ready@0 set@380 dive_low@530 beaten@650        (keeper − striker at impact: +13 px)
inside_box_penalty_finesse     … sidefoot@500 strike_follow@582 sidefoot@800 strike_follow@850 …   (keeper − striker: −10 px)
outside_box_top_bins_curler    … strike@550 strike_follow@632 strike@1150 strike_follow@1217 turn@1330 celebrate_front@1413
screamer_bicycle_scorpion_kick … acrobatic@576 strike_follow@933 acrobatic@1133 strike_follow@1233 celebrate_front@1650
half_field_center_circle_lob   … strike@500 strike_follow@582 strike@2067 strike_follow@2217 celebrate_front@2900
miss_fingertip_save            … strike@400 strike_follow@482 strike@700 strike_follow@783 dejected_front@1000
                               keeper: ready@0 set@300 dive_high@450 save@700 recover@1151      (save held 451 ms)
re-entry: 16/18 clips (clean: inside_box_acrobatic_header_chip, miss_skied_over_the_bar)
ball dx at contact (px): +20…+32, except tap_in_back_post −32, knuckleball −27, woodwork −27, walk-in −28, rabona −24 (mirrored)
```

Measured from the real art: planted-boot lowest rows run from 113 to 127, against 123 at rest. 37 of 86 composed frames touch the canvas edge. Right-boot centre x: `strike[0]` +1.4, `strike[1]` −3.9, `windup[1]` +32.6, `idle[0]` +24.1 (bear: +1.9 / −2.3 / +26.6 / +19.3).

# PB05b-Lab Spec: Hybrid Back-View Arcade PoC (A-Art + Faces + B-Animation)

> **Purpose:** the product owner picked **Back-View + Prototype B's snappy, comic timing + Prototype A's 64-bit Option A art + expressive faces**. This PoC adds that as the right panel of `Arcade Feel A/B`, so the owner can compare it with the current Prototype A on the same contact-aligned clock.
> **Scope:** `/animation-lab` only. No production stage, server or contract changes. Builds on `docs/pb05b-animation-lab-prototypes-spec.md` (the "A/B spec"), which this doc references by section rather than restating.
> **Honesty:** every screen coordinate below was computed with the real `projectPitch` math (`screenX = 320 + (xM − camX)·400/d`, `screenY = horizonY + (camY − yM)·400/d`, `d = camZ − zM`). Sprite extents were measured from `public/art/sprites/option-a/atlas-manifest.json` and the sheets. Poses, timings and squash values are **PLACEHOLDER**, to be tuned live with the debug overlay. No art has been authored yet.

---

## 0. Why Prototype A piles up at contact (measured)

| Cause (current `backViewArcadeController.ts`) | Evidence | Hybrid fix |
| --- | --- | --- |
| **NPC bucket double-scaled:** `selectKeeperSizeBucket(proj.scale * 1.8)`, but the function already multiplies by 1.9 | Clip-1 wall at d 16.45 → scale 24.3 → 24.3·1.8·1.9 = 83 px → bucket **96** (should be **44**). Keeper picks 44 (should be 30) | Call `selectKeeperSizeBucket(proj.scale, prev)` |
| Camera too low (`camY 1.55`, `horizonY 176`; production uses `CAMERA_HEIGHT_M 2.9`, so the lab A camera is lower than production) | Ground rows squeeze together: goal 163–198, wall feet 214, striker feet 280 | `camY 4.2`, `horizonY 156` (§1) |
| Striker, ball, wall and keeper all on the centre line (`camX 0`, striker xM −0.55, wall −0.3…+1.56, keeper 0) | Striker head (y ≈ 165) overlaps the wall bodies and the goal | `camX` offset for parallax, wall and keeper staged on opposite sides |
| Ball stretch always uses octant 6; speedlines always vertical | `ballStretchStrong[6]`, `moveTo(x, y+6)` | Use the real screen-velocity octant; speedlines trail opposite to velocity |

The left panel stays **as-is** (it is the "current A" reference). The fixes apply only to the Hybrid panel.

---

## 1. Sightline & framing (Back-View, all values from `projectPitch`)

**Shared framing rules:** `focalLength 400`, **`horizonY 156`** (A uses 176), **`camY 4.2`**. Ball spot depth = 9.6 m (`camZ = spotZ + 9.6`). The striker's Option A sprite has a fixed size: 115 px tall, anchor `(88, 150)`, `bbox` x −44…+31 (contact frame), so it appears 1.4× world scale at d 9.15 (declared **hero cheat H1**). The sky, stands and turf fills must use `cam.horizonY`, not the `HORIZON_Y` constant (`drawBackViewPitchAndGoal` hard-codes it today). The vertical PAR is y **160–356** (PB05a §3).

### 1.1 Clip 1: Top-Bins Curler (T3) + 4-man wall + Draught Excluder — camera `(camX 1.0, camY 4.2, camZ 30.1)`

| Actor | World `(xM, yM, zM)` | Screen (feet / point) | Size | Clearance check |
| --- | --- | --- | --- | --- |
| Striker run-up start | (−0.95, 0, 21.5) | (229, 351) | 115 px sprite | left edge 185 ≥ 184 ✓ |
| Striker plant / contact | (−0.60, 0, 20.65) | (252, 334); head top 216 | 115 px | head band x 238–266 |
| Ball spot | (0, 0.11, 20.5) | (278, 326) | 12 px | contact boot is at +26…+31 px ✓ |
| Wall ×4 (spacing 0.60) | x 1.15 / 1.75 / 2.35 / 2.95, z 11.35 | x 323 / 336 / 349 / 362, feet y 246 | bucket 44 (figure 39 px) | extents 314–371; 48 px clear of the striker's head |
| Draught Excluder (lying, head end at the left) | head (0.25, 0, 10.65), body to x 2.45 | head (305, 242) | bucket 44, lying | head peeks out 4 px left of slot 0's feet |
| Keeper set (shading left) | (−0.9, 0, 0.8) | (294, 213) | bucket 30 | 12 px left of slot 0 (≥ 8 px, so a hopping slot-0 head stays clear); 20 px right of the striker's head |
| Goal mouth / bar / line | ±3.66, h 2.44, z 0 | x 258–355, bar y 179, line y 212 | — | — |
| Ball P0 / P1 / P2 | (0, 0.11, 20.5) / **(4.2, 4.3, 10.9)** / (−2.95, 2.05, −0.6) | path x 269–333; impact (269, 184) | — | crosses the wall plane at s 0.46, **xM 1.47 (over slot 0–1), yM 2.59** |

**Hop budget:** 2.59 − 0.10 clearance − 1.83 wall height (39 px / 21.3 px/m) = 0.66 m, so the **hop peak goes from 7 px to 12 px** (0.56 m; geometric clearance 0.18 m). This is the "high hop" gag.

### 1.2 Clip 2: 30-Yard Thunderbastard (T4) + 6-man linked wall + Rival Manager — wide camera `(1.2, 4.2, 37.1)`

| Actor | World | Screen | Size | Check |
| --- | --- | --- | --- | --- |
| Striker start / plant | (−0.75, 0, 28.5) / (−0.60, 0, 27.65) | (229, 351) / (244, 334) | 115 px | start left edge 185 ✓ |
| Ball spot | (0, 0.11, 27.5) | (270, 326) | 12 px | — |
| Linked wall ×6, z 18.35 | x −0.80 / −0.25 / 0.30 ‖ 1.80 / 2.35 / 2.90 | x 277 / 289 / 301 ‖ 333 / 345 / 356, feet y 246 | bucket 44 | slot 0 is 10 px clear of the striker's head |
| Gap (inner pair 0.30 ‖ 1.80) | body edges ≈ 0.72 ‖ 1.38 m | clear 310–324 px (14 px) | ball 7 px | ball crosses at **xM 1.07, yM 0.88** (waist ✓); edge clearance 0.24 / 0.20 m ≥ 0.13 ✓ |
| Keeper set (**framed in the gap**) | (0.91, 0, 0.8) | (317, 202) | bucket 20 | feet 202 are above the wall head tops (207) ✓ |
| Rival Manager (**staging cheat M1:** pulled to the wall's depth) | (4.4, 0, 19.7) | (394, 253) | bucket 44 | inside PAR ✓ |
| Goal | — | x 268–347, bar 175, line 201 | — | — |
| Ball P0 / P1 / P2 | (0, 0.11, 27.5) / **(1.85, 1.45, 13.0)** / (2.65, 1.95, −0.6) | impact (335, 180) in the wide framing | — | — |

**Clip-2 dolly (replaces A's static camera):** from `f` to `i`, the camera interpolates `(1.2, 4.2, 37.1) → (0.6, 2.6, 16.0)` with `easeInOutCubic(u)`. Positions are float; projections are rounded per tick. In the end framing the goal spans x 214–396 with the bar at y 160, the keeper is at (328, 224) at **bucket 44** (so its face reads), and the impact lands at (369, 172). **Fly-past, no pop:** actors are culled only when their head top is ≥ 356, their depth is < 0.5 m, or their true height is > 1.5 × 96 px. The striker slides off the bottom by u ≈ 0.3 (camZ 34.8). The wall grows to bucket 96 (feet y 322 at u 0.5) and then leaves the bottom. The striker's clip-2 watch-loop face is therefore off-screen. **Reaction cut** at `i+350`: a hard cut back to the wide camera for the dazed pair, the manager and the striker's celebration. Reduced motion: no dolly; hard cut to the end framing at `f`.

### 1.3 Framing asserts (lab test + live overlay)
**Static-camera windows only** (clip 1: plant → `D`; clip 2: plant → `f`, and reaction cut → `D`): `minGap(striker head band, any NPC/keeper box) ≥ 4 px` · `minGap(keeper, wall heads) ≥ 8 px` (clip 1) · `minGap(gag actor, non-gag neighbour) ≥ 4 px` (dazed pair, Excluder, `!` slots) · clip-2 gap clear ≥ ball px + 6 · every actor box inside **x 184–456, y 160–356** (the run-up start may touch x 184). **During the clip-2 dolly:** ball, keeper and goal stay inside the PAR · `!` icons never overlap · ball clearance on the **eased** path (`abSolver`, new P1 values) ≥ 0.10 m (clip 1) and gap ≥ 0.13 m with waist 0.8–1.2 m (clip 2).

---

## 2. Expressive faces & front-facing celebration

### 2.1 What the Option A sheets already give us (measured)
- Facing comes from the manifest's `backDot`. **Rear (≥ 0.9):** `idle_0`, `sprint_*`, `backswing_power`, `smear_instep`, `laces_*`, `look_up`. **3/4 rear (0.5–0.9):** `windup_34` 0.674, `contact_instep` 0.756, `celebrate_jump` 0.802. **Near-profile (0–0.5):** `wrap_follow` 0.209. **Front (< 0):** `celebrate_point` −0.983, `swagger_0/1` −0.923, `dejected_hands_head` −0.993.
- The front cells have **blank faces**: `swagger_0` has skin `#BF785B/#8E4D48` with no eyes or mouth. The bear has muzzle `#3E2826` and nose `#2A1A1C/#1A1014`, but no eyes. Faces are therefore an **overlay**, not new bodies.
- Human head ≈ **20×18 px** incl. outline; face skin is 9 rows tall under the fringe. Bear head ≈ **26×18 px**. Keeper-sheet heads (used for NPCs): b30 **6×5**, b44 **8×6**, b68 **12×9**, b96 **16×13** px incl. outline.

### 2.2 Face anchor (no hand-placed tables)
`faceOverlay.ts` auto-detects per `(skin, frameId, mirror)` and caches the result. It uses the same rule as `npcSpriteFactory`: **face = skin component touching hair**, read from the recoloured, pre-squash cell. Anchor `fx` = centre column of the face bbox and `fy` = top skin row. The bear's anchor is the muzzle bbox (`#3E2826 ∪ #2A1A1C`) with `fy = muzzleTop − 4`. The overlay is stamped **before** `applyPixelSquashAnchored`, so squash carries the face with it. Silhouette mode skips the overlay.

### 2.3 Striker / Bear recipes (offsets from `(fx, fy)`, Option A hexes only)
Ink `#0E1528` · eye white `#F9F9F6` · brow: human `#120D0D`, bear `#4A2A22` · mouth `#3C1628` · teeth `#F9F9F6` · blush `#F49A6A` · bear eye glint `#F4F2E8`.

| State | Used in | Eyes (L at x −5…−4, R at x +3…+4) | Brows (y +1) | Mouth (y +6, centred) |
| --- | --- | --- | --- | --- |
| `focus` | run-up (front/profile only) | 2×2: white inner column + ink outer column | 3×1 flat | 3×1 `#8E4D48` |
| `grit` | coil | 2×1 squint, ink | 3×1, inner pixel 1 lower | 4×2: teeth row over `#3C1628` |
| `wide` | watch loop | 2×3: white 2×2 + 1 px pupil shifted toward the ball's screen x | 3×1 raised to y 0 | 2×2 `#3C1628` "o" |
| `grin` | turn, crouch | 2×2 | 3×1 flat | 6×2 teeth row over `#3C1628`; corners +1 up |
| `happy` | jump, airplane, slide | `^ ^`: 3 px chevrons (−1,+1)(0,0)(+1,+1), ink | none | 6×3 open; top row teeth; 1 px blush at x ±6, y +4 |

**Bear:** same layout. Eyes are 2×2 `#1A1014` with a 1 px `#F4F2E8` glint (no whites). The mouth goes inside the muzzle under the nose, and `grin` adds 1 px `#F4F2E8` fangs at both corners.

**3/4 and profile glance on rear frames (cheek reveal).** For `backDot` 0.5–0.95 during the coil and watch loop, repaint the near-side 4 columns (3/4) or 7 columns (profile) of the head's hair as skin using the 3-band `skin_tone_a` (`#8E4D48 / #BF785B / #D2B08C`; bear fur `#4A2A22 / #6E3F2A / #94603A`). Then stamp **one** eye (`grit` 2×1 / `wide` 1×2 + pupil), a 2×1 brow and a 1 px ear notch. The near side is the side the ball is on (`sign(ballScreenX − sx)`), so the head visibly **tracks the ball**. At `backDot ≥ 0.95` (pure rear), the cheek reveal is only allowed during the watch loop.

### 2.4 Front-facing celebration cells (Option A proportions; no 3.5-head rig)

| Beat | PoC source cell (exists) | Overlay / new cell |
| --- | --- | --- |
| `celeb_turn` (2 ticks) | tick 1 `wrap_follow` (profile, cheek reveal 7 cols, `grin`) → tick 2 `swagger_0` (front) | — |
| crouch / land | `swagger_0` + squash | `grin` |
| jump + double fist pump | `celebrate_point` (front, one arm up), mirrored at the pump beats (`isCelebrationMirrorableFrame`) | `happy`. **NEW lab cell** `celeb_front_pump` (both fists up) is optional polish |
| T3 airplane | **NEW lab cell** `celeb_front_airplane`: `swagger_1` body + both arms out (kit ramp `#B42C1D / #E84C3D / #F49A6A`, outline re-applied by `optionAPixelOps`) | `happy` |
| T4 knee slide | **NEW lab cell** `celeb_front_knee_slide`: `swagger_0` torso over kneeling legs, arms out | `happy` |

New cells are code-composited in the lab from existing cell pixels, marked **PLACEHOLDER**, and must pass a codixel preview/approval before any production sheet changes.

### 2.5 Face LOD for NPCs (keeper-sheet heads, interior px)

| Bucket | Interior | What is drawn (ink `#0E1528`, mouth `#3C1628`, blank `#F9F9F6`) |
| --- | --- | --- |
| ≤ 20 | — | **No face.** Pose plus `!`/`@` icons carry the read (clip-2 keeper before the dolly) |
| 30 | 4×3 | 1 px eyes at cols 0 and 3, row 0. `shock`: 2×1 mouth at row 2. Nothing else (clip-1 keeper) |
| 44 | 6×4 | 1 px eyes at cols 1 and 4, row 1. Brow 1 px only for `brace/wince` (inner pixel, row 0) and `despair` (outer pixel). Mouth: `focus` 2×1 `#8E4D48`; `wince` 4×1 alternating ink; `shock` 2×2 O; `dazed` = blank eyes + 3×1 wobble line (`@` stars carry it). Wall, Excluder, Manager, clip-2 keeper at dolly end |
| 68 / 96 | 10×7 / 14×11 | Full set: 2×2 eyes, 3×1 tilted brows, `X` eyes 3×3, swirl 3×3 (ring plus centre pixel), O-mouth 3×3 |

**Gag-beat bucket bump (default ON, debug toggle to turn it off):** a declared ≤ 1.5× readability cheat. NPCs go 44 → 68 only on post-pass gag beats where the 68 box still passes §1.3: the **Excluder** from `exc_look` onward (clip 1) and the **Manager** after the reaction cut (clip 2). The clip-2 dazed pair and the wall stay at 44, because their 68 boxes break the 4 px neighbour gap (measured gaps: 1 px and 3 px).

NPC states: wall `focus` → `brace` (from `c−180`) → `shock` (head-snap) → `dazed` (clip-2 inner pair). Excluder `focus` → `wide` (look) → face hidden (facepalm). Manager `despair`. Keeper `focus` → `shock` at `i` → `dazed` (tumble/blown back).

---

## 3. Hybrid choreography (B timing on A art)

**Clock:** the Hybrid panel reuses **Prototype B's beats unchanged** (`RAW_CLIP_BEATS.*B`: lead 420/460, contact hit-stop 50/67, flight 520/300, impact hit-stop 67/83). It renders with `mapping.localBQuantized`, so `abClock.ts` needs no change, and contact aligns with A at the shared `C`.

**Squash scaling:** B's `[dW,dH]` values were authored for the 64 px rig. Multiply them by **×1.8 for the 115 px striker** and **×0.6 for bucket-44 NPCs**, rounded to integers, always returning to `[0,0]`.

### 3.1 Striker: B pose → Option A frame (times as in A/B spec §4.3)

| B pose | Frame (T4 in brackets) | `[dW,dH]` | Face |
| --- | --- | --- | --- |
| stride 1a/1b/2a/2b | `sprint_0…3` (diagonal path start → plant, §1) | `[2,−4]` ↔ `[−2,4]` | rear, none |
| coil_load / **coil_peak** | `windup_34` [`backswing_power`] | `[4,−5]` → **`[5,−9]`** [T4 `[6,−11]`] | 3/4 cheek reveal, `grit` |
| smear_a / smear_b | `smear_instep` [`laces_smear`] (baked gold smear), 2 ticks + 1 tick | `[−2,4]` / `[−4,5]` | — |
| contact (world frozen) | `contact_instep` [`laces_contact`] + boot flash | `[−4,5]` | 3/4 `wide` |
| follow_high / recoil / settle | `wrap_follow` [`laces_follow`] → `idle_1` | `[−2,4]` → `[2,−4]` → `[0,0]` | profile `grit` → none |
| watch_a ↔ watch_b (83 ms) | `look_up` ↔ `idle_1`, 1 px lean toward ball x | `[2,−2]` / `[0,0]` | cheek reveal tracks ball, `wide`; brows rise in the last 150 ms |
| celeb_turn → crouch → launch → jump (apex **40 px**, bear +2) → land | §2.4 | crouch `[4,−5]`, launch `[−4,7]`, air `[0,0]`, land `[5,−5]` | `grin` → `happy` |
| T3 airplane (clip 1) | `celeb_front_airplane`, path (252,334) → (226,342) → (240,350) → (276,346) → (296,338) at ≈1.8 px/tick; clamp x 214–300 (head stays left of wall slot 0), feet ≤ 350 | `[0,0]`, 1-tick bank `[2,−2]` at turns | `happy` |
| T4 knee slide (clip 2) | starts at the reaction cut (`i+350`): turn → jump → slide (244,334) → (222,350), 0.9 → 0 px/tick ease-out | land `[5,−5]` | `happy` |

In Back-View, "toward the camera" means moving down the screen, and the bottom of the PAR leaves only about 16 px. So the read comes from the **2-tick front turn plus a 16 px downward drift**, not from distance travelled.

### 3.2 Ball, contact, camera
- Ball as in A/B spec §4.4 with the §1 P0–P2 and the same easing. Stretch variants use the **real screen-velocity octant**. Speedlines (3/tick, first 45 %) are drawn **opposite to screen velocity**. T4 adds a 2 px `#FF7A2F` trail of the last 4 positions.
- Contact: hit-stop plus a 12 px 4-point boot-flash star `#FAFAE0`. Camera punch 4 px (T4 6 px): world offset `= −N·d̂`, where `d̂` = screen direction ball spot → impact (clip 1 ≈ (−0.06, −1)). Returns to 0 over 100 ms `easeOutCubic`, rounded per tick. Impact shake trauma +0.4 / +0.6 on the existing trauma² model.

### 3.3 NPC, keeper & FX beats (B §4.5 timing; Back-View geometry)

| Beat | Clip 1 (wall + Excluder) | Clip 2 (linked wall + Manager) | Keeper |
| --- | --- | --- | --- |
| start → `c−180` | `def_ready` shuffle (±1 px x, 300 ms) | `def_linked` sway ±1 px | `ready_0/1`, 2 px bounce |
| `c−180 → c` | brace: `def_ready` `[1,−1]`, face `brace` | brace `[1,−1]` | `set` `[1,−1]` |
| `tPass−100 → +100` | `def_hop_load` `[1,−2]` 1 tick → `def_hop_air`, **peak 12 px**, **2-tick apex hold**, stagger 17 ms from slot 0 outward | inner pair `def_recoil`, knock-back 0.4 m outward (≈ 8.5 px) over 100 ms `easeOutCubic` + 1-tick mirror "spin"; outer 4 duck `def_linked` `[1,−2]` | clip 1: `shuffle_l` toward x −1.2 |
| `tPass+17·k` | `def_look_back` head-snap + `!` 5 → 9 → 7 px (above head + lift + 4) | `!` ×6 from the gap outward | — |
| `i−200 → i` | Excluder `exc_look` from `tPass+34` (face `wide`) | — | clip 1: `dive_high_l` → `save_stretch_l` to x −2.3, h 1.9 (glove 6 px short of the ball), launch `[−1,2]` · clip 2: `parry` flinch at `i−100` |
| `i → +hitstop` | net bulge 6 px | net bulge 8 px (dolly framing) | frozen, face `shock` |
| `+0 → +80` | spring 6 → −2 → 0 px | 8 → −3 → 0 px | — |
| `+0 → +300` | `exc_facepalm` at +67; wall lands `[1,−1]`; slots 1–2 `def_hands_hips` at +300 | (off-screen in the dolly) inner pair sit dazed | clip 1: `land_slide_l` → `lie_beaten_l` at +250, 2 px bounce, `[2,−2]` · clip 2: `beaten`, blown back 0.5 m into the net (≈ 12 px up the screen) → `lie_beaten_r`, face `dazed` |
| reaction cut `i+350` (clip 2) | — | **re-staged on the cut:** slots 1 and 4 step out 0.25 m (x −0.50 / 2.60 → screen 284 / 350). The inner pair sit shoulder-to-shoulder in the gap at (0.80, 19.6) / (1.40, 19.6) → (311, 252) / (325, 252), so the neighbour gaps are 8 / 6 px. They sit dazed via a new lab NPC recipe `def_sit_dazed` built on keeper base `kneel_beaten` (`def_sprawl` is a lying pose on `lie_beaten_l`, so it doesn't work), PLACEHOLDER, + `@` stars (3 frames × 100 ms, orbit r 6 px); manager `mgr_hands_head_0/1` 150 ms loop, `mgr_turn` at cut +667 | — |
| `+0 → +600` | confetti **36**, seeded, `#FF5FC8 / #38CFE8 / #FBD65D`, gravity 0.12 px/tick² | confetti **48** + **2 T4 firework rings** (existing 420 ms) at the impact point; confetti is a screen-space layer that survives the cut | — |

**Net bulge in Back-View:** the net moves away from the camera, so lattice points within r 14 / 18 px of the impact shift **up and radially outward** (falloff `(1 − r/R)²`), plus a 2-tick 1 px `#F3F6F5` ring. Draw order sorts by `zM` (ball +10). The clip-2 inner pair draws behind the ball for `tPass ± 50`.

**Reduced motion:** A/B spec §5, plus no dolly (hard cut), no airplane path (the pose is held in place) and 12 confetti particles.

---

## 4. Lab integration (`ArcadeABView.tsx`)

- Add a right-panel toggle `rightPanel: "hybrid" | "oblique"`, rendered as a segmented control labelled **`Hybrid Back-View PoC`** (default) and **`3/4 Oblique B`**. The B mount effect keys on `rightPanel`: destroy the current handle, then mount `mountHybridBackViewStage` or `mountObliqueStage`. Both expose the same `{ render(localMs, state), destroy }` handle and are fed `localBQuantized`.
- Header labels: **Left = Current Prototype A**; **Right = Hybrid Back-View PoC (A-Art + Faces + B-Animation)** or `3/4 Oblique B`. Scorecard scores are kept per right-panel variant. The scrubber's `iB` tick reads the Hybrid impact.
- Existing controls drive both panels unchanged: Human `#10` ↔ Bear `#10`, Silhouette (face overlay off), Phone Crop (add the **y 160–356** band to the x 184–456 dim), Debug Overlay, 0.35×, Reduced Motion.
- A note under the panels: *"Left-panel NPCs are oversized by a bucket bug (§0). Score the motion and the art, not the size."*
- Hybrid debug overlay adds: actor boxes, live `minGap px` (red < 4), the face state per actor (`grit / wide / …`), camera preset (`wide` / `dolly u` / `cut`), NPC bucket per actor, `tPass` clearance, and `PAR overflow x/y px`.

**Files (lab-only):**

| File | Contents |
| --- | --- |
| `arcadeAB/hybridFraming.ts` | §1 camera presets, actor world positions, dolly interpolation, cull, pure `checkFraming()` asserts |
| `arcadeAB/hybridChoreography.ts` | `sampleHybrid(localMs, clip, skin, rm)`: B beat timing → §3 frame/squash/face/NPC sample (`AbSampleHybrid` in `abTypes.ts`) |
| `arcadeAB/faceOverlay.ts` | §2.2 anchor detection, §2.3 and §2.5 recipes, cheek reveal, lab cells from §2.4 |
| `arcadeAB/hybridBackViewController.ts` | 2D-canvas panel forked from `backViewArcadeController.ts`, with the bucket fix, `cam.horizonY` fills, octant stretch, net lattice bulge, confetti/rings |
| `abSolver.ts` (edit) | Hybrid P1 values + eased-path clearance asserts |
| `ArcadeABView.tsx`, `abTypes.ts`, `index.ts` (edit) | Toggle, types, exports |

**Acceptance:**
- **H1:** the toggle swaps the right panel without reloading, and A and the Hybrid stay contact-aligned (|Δ| ≤ 1 tick).
- **H2:** `checkFraming()` (§1.3 windows, including the gag-actor vs neighbour rule) passes for both clips × both skins at every tick.
- **H3:** clearance asserts pass: clip 1 ≥ 0.10 m with the 12 px hop; clip 2 waist 0.8–1.2 m and gap ≥ 0.13 m.
- **H4:** every face pixel uses a hex listed in §2.3 or §2.5. Faces are absent in silhouette mode and at bucket ≤ 20.
- **H5:** the 2-tick front turn is visible at 0.35× for both skins.
- **H6:** squash values are integers and return to `[0,0]`; longest pose hold ≤ 250 ms.
- **H7:** unit tests cover `hybridFraming` gaps, `faceOverlay` anchor detection on `swagger_0` **and** `celebrate_point` (human and bear, mirrored and unmirrored; the bear muzzle rule is unverified on `celebrate_point`), and recipe palettes.

---

## 5. Open decisions (product owner)

| # | Decision | Recommendation |
| --- | --- | --- |
| D1 | Hero cheat H1: the striker draws 1.4× world scale at d 9.15 | Accept. The alternative (d ≈ 6.3) brings back the pile-up |
| D2 | Faces at bucket 44 are 1 px eyes. §2.5 bumps only the Excluder and Manager to 68 by default | Keep that default. If the owner wants `X`/swirl eyes on the dazed pair, they have to be re-staged wider (costs wall realism) |
| D3 | Staging cheat M1: the manager stands at the wall's depth (4.4 m wide), not on the real touchline | Accept, so the manager stays inside the phone PAR |
| D4 | Clip-2 dolly + reaction cut means the striker's celebration starts at `i+350` instead of `i+83` | Accept. Impact, keeper and fireworks fill `i → i+350` |
| D5 | Three new lab cells (`celeb_front_airplane`, `celeb_front_knee_slide`, optional `celeb_front_pump`) plus the NPC recipe `def_sit_dazed` | Composite them in the lab and get a codixel approval before any production sheet changes |
| D6 | The A panel keeps its bucket double-scale bug | Keep it for an honest "current" comparison, and fix it in production after the verdict |
| D7 | Adopting the Hybrid framing (`camY 4.2`, `horizonY 156`) in production | It forces re-deriving the PB05a APR (idle camZ 25.2, bar 183, line 222), the PAR cue lines and the 640×176 backdrop offset. Decide after the A/B verdict |

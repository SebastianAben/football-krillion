# PB05b-Lab Spec: "Arcade Feel A/B" Animation Lab Prototypes

> **Purpose:** a throwaway prototype comparison to run **before** the full 18-clip overhaul. It lets the product owner decide in about 30 seconds which direction feels smooth, funny and non-awkward.
> **Scope:** `/animation-lab` only, as a new tab `Arcade Feel A/B`. No production stage code changes and no server or contract changes.
> **Depends on:** `docs/pb05b-arcade-motion-gimmicks-celebrations-spec.md` (NPC rigs and gags §B.1.1 / §B.2.1, rival palette §B.0.2), `docs/pb04-option-a-keyframes-spec.md` (Option A sheets, palette, smear rules), `docs/pb05a-fullscreen-stage-ui-spec.md` (PAR / GSR rects).
> **Skills applied:** `game-feel` (hit-stop, punch, squash returns to rest, trauma² shake), `pixelcore` (whole-px motion on a 1/60 s tick, held steps, seeded rng), `codixel` (3-tone ramps, 1 px selout outline, preview-before-game-files gate), `choreograph` (stagger, one read at a time), `camera-systems` (punch/pan as additive pixel-snapped offsets).
> **Honesty note:** `topbinz.io` was **not measured**. Every number below is a design target from this spec, not a copy of a reference. Every Prototype B layout and pose value is **PLACEHOLDER**, to be tuned live in the lab with the debug overlay (§7).

---

## 0. Diagnosis: why the current clips feel awkward (measured in PB05b §0.2)

| Source of awkwardness | Today | Fix (both prototypes) |
| --- | --- | --- |
| Long run-up before anything happens | contact at 550–800 ms after clip start | contact ≤ 460 ms after start; first strong pose by 120 ms |
| Frozen follow-through ("mannequin") | follow-through frame held until impact, then `celebrate_*` | spring recoil, then a live "body-english" watch loop, then an instant celebration |
| Linear ball `t` (constant chord speed) | `sampleBallFlight` linear | eased launch: fast off the boot, then settles into the corner |
| Contact has no weight | 1-tick ball squash only | hit-stop + boot flash + directional camera punch |
| Uniform 12 fps holds | `stepped_12` | mixed holds authored in ticks: smears 1–2 ticks, key poses 3–6 ticks |
| 6.5-head rig at 12 fps (uncanny) | Option A sheets | Prototype B only: 3.5-head chunky rig |

---

## 1. Lab shell and contract deltas (`src/prototypes/animation-lab/` only)

### 1.1 New tab
`AnimationLabView` header gets a third view-mode button, `Arcade Feel A/B`, next to `Side-by-Side` and `A/B Blink`. The tab mounts **two** `640×360` panels (left = A, right = B, stacked under 900 px viewport width) and one shared control bar.

### 1.2 Controls (shared, both panels driven from one clock)

| Control | Values | Default |
| --- | --- | --- |
| Clip | `Top-Bins Curler (T3)` · `30-Yard Thunderbastard (T4)` | Curler |
| Skin | `Human #10` ↔ `Bear #10` | Human |
| Play / Pause | `Space` | paused at frame 0 |
| Speed | `1×` · `0.35×` (slow-mo) | 1× |
| Scrubber | 0 → clip duration, 1 ms resolution; arrow keys step 1 tick (16.7 ms) | — |
| Loop | on / off | on |
| Silhouette | on / off: every actor drawn as flat `#0E1528`, background kept (motion-only judging, §6.2) | off |
| Phone crop | on / off: dims outside x 184–456 (PAR) on both panels | off |
| Debug overlay | on / off: anchors, wall plane, ball path, tick counter, `c`/`i` markers | off |
| Reduced motion | on / off | off |

**Sync rule: align at contact, not at t = 0.** Each prototype clip has its own lead-in (`lead = c − start`). The shared clock runs `T ∈ [0, D]` with `C = max(leadA, leadB)`. Panel X shows its local time `tX = T − (C − leadX)`, and before its own start it holds its first frame (idle bob). The scrubber draws a gold tick at `C` (contact, shared) plus one impact tick per panel (`iA`, `iB`, coloured `#38CFE8` / `#FF7A2F`).

### 1.3 Type deltas (`types.ts`)
```ts
export type LabActionId = "curler" | "bicycle" | "ab_curler_wall" | "ab_thunder_linked";
export type LabSkinId = "human_10" | "bear_9" | "bear_10";       // bear_10: see §8 D1
export type LabSpeedMultiplier = 0.25 | 0.35 | 0.5 | 1;
export type LabCadenceMode = "stepped_12" | "smooth_60" | "arcade_ticks"; // arcade_ticks = per-pose tick holds (§1.4)
export const AB_CLIP_DURATION_MS = { ab_curler_wall: 2400, ab_thunder_linked: 2700 } as const;
```
`LAB_DURATION_MS = 2200` stays for the existing tabs. The A/B tab reads `AB_CLIP_DURATION_MS`.

### 1.4 Cadence (applies to A and B equally)
Both prototypes use `arcade_ticks`. Actor **positions** update every tick in whole px. **Pose frames** change only on authored tick boundaries (tables below give ms, quantized to 17 ms). The lab keeps a `stepped_12` toggle on the A panel only, so the old feel can be shown for contrast.

### 1.5 Squash and stretch rule (engine-compatible)
The engine enforces scale ±1 (no fractional sprite scale), and squash is **only** baked `[dW, dH]` via `applyPixelSquashAnchored` (feet-anchored nearest remap). Both prototypes follow it: every squash below is an integer `[dW, dH]` px pair applied to the current frame, feet-anchored, and always returning to `[0, 0]`. No `scale.x/y` tweens. The ball uses pre-baked stretch variants (§4.3), never a runtime scale.

---

## 2. Shared clip beats (offsets from contact `c`, ms)

`c` = boot contact · `f` = flight start (end of contact hit-stop) · `tPass` = ball crosses the wall plane (**solver output, never hard-coded**) · `i` = impact (net). Every timestamp in §3–§4 is relative to `c` or to these markers.

| Beat | Clip 1 Curler (T3) A / B | Clip 2 Thunderbastard (T4) A / B |
| --- | --- | --- |
| Clip start (lead) | `c−240` / `c−420` | `c−240` / `c−460` |
| Contact hit-stop | 33 / 50 | 50 / 67 |
| `f` | `c+33` / `c+50` | `c+50` / `c+67` |
| Flight duration | 420 / 520 | 250 / 300 |
| `i` | `c+453` / `c+570` | `c+300` / `c+367` |
| Impact hit-stop | 50 / 67 | 67 / 83 (= reduced-motion cap) |
| First celebration pose | `i+50` / `i+67` | `i+67` / `i+83` |
| Shared clock `C` / `D` | 420 / 2400 | 460 / 2700 |

LED texts are reused unchanged: `TOP BINS!` (clip 1), `SCREAMER!` (clip 2), with the existing 250/250/250 ms pulse at `i` + hit-stop.

---

## 3. Prototype A: Snappy Back-View Arcade

Same Back-View stage, camera, Option A striker/bear sheets, keeper bucket sheets and PB05b NPC sprites (`t3_free_kick_wall`, `t4_linked_wall`). Only **timing, squash, ball easing and FX** change. Implemented as a lab-only choreography (`arcadeAB/choreographyA.ts`) that drives the existing lab controller. It never edits `optionABeats.ts`.

### 3.1 Striker / bear (both clips; clip-2 deltas in brackets)

| Local time | Frame (Option A id) | `[dW,dH]` | Ground motion |
| --- | --- | --- | --- |
| `c−240 → c−210` | `sprint_0` | `[1,−2]` | stride 1 push: 0.0 → 0.3 m |
| `c−210 → c−180` | `sprint_1` | `[−1,2]` | airborne: 0.3 → 0.65 m |
| `c−180 → c−150` | `sprint_2` | `[1,−2]` | stride 2 push: 0.65 → 0.95 m |
| `c−150 → c−120` | `sprint_3` | `[−1,2]` | airborne, plant foot reaching: 0.95 → 1.2 m |
| `c−120 → c−67` | `windup_34` [T4 `backswing_power`] | `[2,−3]` | plant, slide 0.1 m (ease-out) |
| `c−67 → c−17` | same frame | **`[2,−4]`** (coil peak) [T4 `[3,−5]`] | hold |
| `c−17 → c` | `smear_instep` [T4 `laces_smear`] | `[−1,2]` | — |
| `c → f` | `contact_instep` [T4 `laces_contact`], **world frozen** (hit-stop) | `[−2,3]` | — |
| `f → f+33` | `wrap_follow` [T4 `laces_follow`] | `[−1,2]` | 0.15 m carry |
| `f+33 → f+67` | same | `[1,−2]` | — |
| `f+67 → f+100` | same | `[−1,1]` | — |
| `f+100 → f+120` | same | `[0,0]` (spring settled: 120 ms total) | — |
| `f+120 → i` | **build-up loop:** `watch_up` ↔ `idle_1` alternating every 83 ms, a 1 px lean toward the ball's screen x per tick (body english), and squash growing toward the jump | `[1,−1]` → `[2,−2]` in the last 83 ms | — |
| `i → i+hitstop` | frozen | — | — |
| `+0 → +50` | `celebrate_jump` crouch | `[2,−3]` | — |
| `+50 → +67` | `celebrate_jump` launch | `[−2,3]` | lift starts |
| `+67 → +317` | `celebrate_jump` (air), fist pump: mirror-flip at `+150` and `+233` (`isCelebrationMirrorableFrame`) | `[0,0]` | lift `24·4u(1−u)` px, whole px |
| `+317 → +367` | land | `[2,−2]` | — |
| `+367 → D` | existing tier celebration (PB05b §C), started 0 ms late | — | — |

This loop is a deliberate deviation from "recoil → celebration" (§8 D6). The ball is still in flight, and celebrating before `i` would spoil the reveal. The loop has to read as wind-up for the jump, not as idle. No pose may be held longer than 250 ms between `c−360` and `D`, except the deliberate impact freeze. The overlay's dead-hold counter (§6.3) enforces this.

### 3.2 Ball
- Contact: `squashH` for 1 tick, then the launch stretch variant (§4.3) for ticks 2–3 after `f`.
- `t` easing replaces linear `t`: curler `tE = 1 − (1 − u)^1.6`, thunderbastard `tE = 1 − (1 − u)^1.25`, where `u = (t − f) / flight`.
- **Reduced-motion dolly caveat (clip 2):** `sampleCameraDepth` computes its safe cut assuming depth is linear in `t`. The lab must invert the easing (`u = 1 − (1 − tE)^(1/1.25)`) to find `safeMs`. Flag for production.
- Speedlines: 3 lines per tick for the first 45 % of flight, 1 px, 10–16 px long, trailing the ball, life 3 ticks. Colour `#FAFAE0`; T4 alternates `#FF7A2F`.

### 3.3 Camera juice (additive integer offsets on top of framing)
- Contact punch: 3 px [T4 5 px] along the screen-space shot direction for 2 ticks, then back to 0 over 100 ms `easeOutCubic`, rounded per tick.
- Impact shake: trauma +0.35 [T4 +0.55] on the existing `trauma²` model. Clip 2 keeps the existing dolly; the reaction cut moves from `i+650` to **`i+350`**.

### 3.4 NPC gags (reuse PB05b frames, retimed)
- **Clip 1 (4-man wall + Draught Excluder, §B.1.1):** `def_hop_load` at `tPass−117` (1 tick earlier per slot left→right) → `def_hop_air` `tPass−83 → tPass+83`, peak lift 7 px (unchanged; 9 px = 0.39 m would break the 0.10 m clearance at ball y 2.29), plus a **2-tick hold at the apex**, which is where the comedy comes from → **head-snap** `def_look_back` at `tPass+17·k` → `!` pop at `tPass+17·k` in 3 sizes: 5 px (1 tick) → 9 px (2 ticks) → 7 px (held 300 ms) → land squash `def_hop_load` `tPass+83 → +133`. Excluder: `exc_look` at `tPass+34`, `exc_facepalm` at `i+hitstop`.
- **Clearance (re-asserted for the new timing, not inherited):** solver `findBallCrossingMs(timeline, 11.35)` on the **eased** path; require `ballY(tPass) − (1.85 + hopLift(tPass)) ≥ 0.10 m`. Easing changes *when* the ball crosses, not *how high* (path geometry is unchanged), so expect about 0.14 m again, but assert it rather than assume it. If it fails, raise the curler control-point height in 0.05 m steps first, then shrink the hop.
- **Clip 2 (6-man linked wall + rival manager, §B.2.1):** gap at `ballX(19.85)` on the eased path, waist-height pass; require ≥ 0.13 m clearance each side. `def_recoil` + 0.35 m knock-back over 100 ms `easeOutCubic`. Rival manager `mgr_hands_head_0/1` (150 ms loop) at the reaction cut, `mgr_turn` 600 ms later.

---

## 4. Prototype B: 3/4 Oblique Chunky 64-Bit Arcade

### 4.1 Oblique broadcast projection (new, parallel; **not** `projectPitch`)
Staged metres: `f` forward from the ball spot toward goal, `l` lateral (+ = toward the camera side), `h` height.
```
sx = 200 + 16.5·f + 8·l
sy = 316 −  9.0·f + 10·l − 36·h            // 36 px per staged metre of height; no depth scaling
```
Distances are staged (compressed ×0.707 for clip 1) so the whole duel fits the frame.

| Element | Staged position | Screen (px) |
| --- | --- | --- |
| Ball spot | f 0, l 0 | (200, 316) |
| Striker idle feet | f −2.4, l +0.6 | (165, 344) |
| Wall (clip 1, 4 men) | f 6.5 · **staging cheat W1:** slots laid along screen **x only** (a near-constant `sy` row facing the camera), 22 px apart: feet x = 274, 296, 318, 340 at sy 258 (row 0) / 256 (staggered ±2 px for life) | head centres 22 px apart |
| Draught Excluder | f 7.3, l 0, lying along `l` | ≈ (320, 250), 60×14 px |
| Goal line centre | f 14.5, l 0 | (439, 186) |
| Posts / crossbar | l ±3.66, h 0 → 2.44 | (410, 149) & (468, 222); bar 88 px above |
| Net back plane | f 15.5 | +16.5, −9 px from the mouth |
| Keeper set | f 14.0, l 0 | (431, 190) |
| Clip-1 target (top bins) | f 14.5, l −3.2, h 2.2 | (414, 74) |

Clip 2 stages a longer shot: ball spot at f 0, goal line at f 20, linked wall at f 6.3, gap centred on the solver's `ballL(tPass)` (nominal l +0.16, h 0.98) → gap screen x ≈ 305 (pre-pan). **W1 again:** six defenders in a screen-x row at sy 260, neighbours 20 px apart (linked arms overlap), and a 26 px clear gap between the inner pair's body edges (ball 16 px + 5 px each side; bodies 24 px wide). Feet x = 240, 260, 280 | 330, 350, 370; the gap pair draws **behind** the ball while it passes through (ball sorted to front for `tPass ± 50`). Keeper set at f 19.5, l 0 (pre-pan (518, 141), post-pan (427, 191)). The world container **pans** along `F = (16.5, −9)` px/m by 5.5 m, i.e. (−91, +50) px, from `f` to `i` with `easeInOutCubic`, rounded per tick. The goal therefore lands on the same screen spot as in clip 1. Rival manager stands on the touchline at f 8, l +7 → (388, 314) for the whole clip, inside the PAR.

**Screen-space readability check (asserted):** adjacent wall head centres ≥ 18 px apart; clip-2 gap ≥ 22 px; `!` icons never overlap.

**Draw order:** by `sy` of the feet (shadow row), ball sorted by its ground-shadow `sy`, net back plane always behind the keeper.

**PAR check:** from the coil onward the striker (ball spot x 200), the wall gag and the manager sit inside x 184–456. The first run-up stride starts at x 165, outside the PAR. Goal and keeper (x 410–484) poke past the PAR's right edge by 28 px. Flagged as §8 D3.

### 4.2 Chunky character spec (PLACEHOLDER rig, drawn in code, `npcSpriteFactory` style)

| Actor | Height | Heads | Head | Shoulders | Notes |
| --- | --- | --- | --- | --- | --- |
| Human striker `#10` | 64 px | 3.5 | 18×18 | 26 px | eyes 3×3 white + 2×2 pupil, 1 px brow that tilts per pose |
| Grizzly striker `#10` | 70 px | 3.2 | 22×20 incl. 5×5 ears | 32 px | muzzle 10×6, nose 4×3, claw tips on boots |
| Keeper | 64 px | 3.5 | 18×18 | 26 px | gloves 7×7 |
| Wall defenders | 60 px | 3.4 | 18×18 | 24 px | seeded skin rotation per slot |
| Rival manager | 64 px | 3.5 | 18×18 | 28 px (coat) | — |
| Draught Excluder | 60×14 lying | — | — | — | — |

All ≥ 14 px (PB05b V-AM5 c). Bone lengths (human, px): shin 12 · thigh 12 · foot 7×4 · torso 20×20 · upper arm 9 · forearm 9 · hip at feet −26 · shoulder at −46. Limbs are pre-drawn at **8 angles** (45° steps) plus 2 smear variants. There is no runtime rotation; poses pick the nearest angle per bone.

**Palette (existing hexes only):**

| Part | Shadow / base / light (3-tone) | Deep accent |
| --- | --- | --- |
| Outline (all actors) | `#0E1528`, 1 px, 4-neighbour | — |
| Jersey coral | `#B42C1D` / `#E84C3D` / `#F49A6A` | `#541A28` (occlusion only) |
| Number `#10` (bold 3×5 font ×2 = 6×10 px; back in rear poses, chest in front poses) | `#DFDCCA` / `#F9F9F6` | 1 px `#541A28` drop |
| Shorts | `#1B1E3E` / `#293A5F` / `#476886` | `#0E0E1A` |
| Skin (human) | `#BF785B` / `#D2B08C` / `#E6DEC8` | `#8E4D48` |
| Hair | `#231915` / `#3A2B22` / `#584838` | `#120D0D` |
| Bear fur / muzzle / nose | `#4A2A22` / `#6E3F2A` / `#94603A`, highlight `#D2B47E` · `#B58A55` · `#2A1A1C` | `#1A1014` |
| Socks / boots | `#BFC6CE` / `#EAECEB` / `#F9F9F6` · `#0B0B0E` / `#1F222D` / `#384047` | — |
| Keeper | `#1E505D` / `#239589` / `#3CB987`, gloves `#E7A22A` | `#121F2B` |
| Wall / rival | `crowd_cool` `#2C344B` / `#415D70` / `#5E898C`, shorts `goal_frame_white` | `#191925` |
| Contact shadow | ellipse 22×5 px (bear 26×6) `#102320`, shrinks 2 px per 6 px of lift | — |
| Smear | `#FAFAE0` / `#ECA82C` / `#B7701F` (fixed) | — |
| Pitch | `turf` `#1A4231` / `#206437` / `#2A8331` mow stripes along `F`, lines `#EDEDE8` | — |

### 4.3 Striker keyframes (offsets from `c`; human. Bear: same times, +2 px lift on jumps)

Angles: thigh/shin measured from vertical (+ = forward toward goal). Torso lean is + forward.
**Facing:** the striker faces up-right, away from the camera. From the run-up through the build-up loop the sprite is **3/4 rear**: `#10` on the back (6×10 px), face in profile with 1 eye and 1 brow, so the face column below shows that profile eye. From the celebration crouch (`i+hitstop`) the sprite turns to **3/4 front** (one 2-tick turn frame): chest `#10`, both eyes. Keeper and wall face the camera (3/4 front) until their head-snap, which turns them to 3/4 rear.

| Time | Pose | Kick thigh / shin | Torso | Arms | Face | `[dW,dH]` |
| --- | --- | --- | --- | --- | --- | --- |
| `c−420 → c−330` (T4 `c−460 → c−350`) | stride 1 (2 frames, 45 ms each; T4 55 ms) | +45 / −45 | +15 | pump opposite | focus brows | `[1,−2]` → `[−1,2]` |
| `c−330 → c−240` (T4 `c−350 → c−240`) | stride 2, plant reach | +30 / 0 | +10 | pump | focus | `[1,−2]` → `[−1,2]` |
| `c−240 → c−150` | **coil** load: plant foot down, kick leg cocked | −45 / −90 | −10 | wide, 0°/90° | eyes narrow 3×2 | `[2,−3]` |
| `c−150 → c−60` | coil peak (180 ms coil total) | −45 / −135 | −15 | wide | gritted teeth 1 px | **`[3,−5]`** (T4 `[3,−6]`) |
| `c−60 → c−30` | smear A (leg arc, 3-tone smear fill) | 0 / −45 | +5 | swing | — | `[−1,2]` |
| `c−30 → c` | smear B (boot through ball) | +45 / +45 | +10 | swing | — | `[−2,3]` |
| `c → f` | contact, **world frozen**; boot flash: 12 px 4-point star `#FAFAE0` | +45 / +45 | +10 | — | eyes wide | `[−2,3]` |
| `f → f+40` | follow-through high | +90 / +90 | −10 | flail balance | — | `[−1,2]` |
| `f+40 → f+80` | recoil land | +45 / +45 | +5 | — | — | `[1,−2]` |
| `f+80 → f+120` | settle | +15 / 0 | +5 | — | — | `[0,0]` |
| `f+120 → i` | watch loop: hop-step + lean toward the ball (2 frames, 83 ms each); head tracks ball (3 head angles) | — | ±1 px sway | one arm points | eyebrows rise as the ball nears goal | `[1,−1]` / `[0,0]` |
| `i → i+hitstop` | frozen | | | | | |
| `+0 → +50` | crouch | | | | big grin | `[2,−3]` |
| `+50 → +67` | launch | | | arms up | | `[−2,4]` |
| `+67 → +350` | jump + double fist pump (frames swap at +150, +250), apex 28 px | | | | eyes `^ ^` | `[0,0]` |
| `+350 → +400` | land | | | | | `[3,−3]` |
| `+400 → D` | T3: airplane run toward the lower-right, 1.8 px/tick · T4: knee slide 0.9 → 0 px/tick ease-out + both arms out | | | | | `[0,0]` |

### 4.4 Ball (B)
- 3D quadratic Bézier in `(f, l, h)`, sampled with an eased `t`:
  - **Clip 1:** P0 (0,0,0.11) · P1 (7.5, +3.0, 4.2) · P2 (14.5, −3.2, 2.2); `tE = 1 − (1 − u)^1.5`. The curl bulges toward +l and bends back to the far top corner.
  - **Clip 2:** P0 (0,0,0.11) · P1 (9, −0.3, 1.6) · P2 (20, +2.6, 2.0); `tE = 1 − (1 − u)^1.2` (rising rocket).
- Ground shadow at `h = 0`, 8×3 px `#102320`, always drawn. This keeps height readable in the oblique view.
- **Pre-baked stretch variants** (16 px ball, 8 directions × 2 strengths: `1.35/0.75`, `1.15/0.88`). Strong for ticks 1–2 after `f`, light for ticks 3–4, round after that, light again for the last 2 ticks before `i`. Direction is snapped to the screen velocity octant.
- Speedlines as in §3.2, plus T4 adds a 2 px `#FF7A2F` trail of the last 4 ball positions.
- **Nominal check (hand-computed from the Béziers, path only):** clip 1 crosses the wall plane at s ≈ 0.44, h 2.53, l +0.86, which clears a 2.20 m hop apex by 0.33 m. Clip 2 crosses at s ≈ 0.33, h 0.98, l +0.16.
- **Clearance (B, staged units):** clip 1 requires `h(tPass) − (1.70 + hopLift) ≥ 0.10`. Clip 2 requires `0.8 ≤ h(tPass) ≤ 1.2` (waist) and gap edge clearance ≥ 0.13 m. Both are asserted every load. If either fails, the solver adjusts P1 (h first, then l), never the NPCs' slot positions.

### 4.5 NPCs, keeper, FX (offsets from markers)

| Time | Clip 1: 4-man wall + Excluder | Clip 2: 6-man linked wall + rival manager | Keeper (both) |
| --- | --- | --- | --- |
| start → `c−180` | 2-frame shuffle, 300 ms holds | `def_linked` sway, 300 ms | ready bounce, 2 px, 250 ms |
| `c−180 → c` | brace: hands to groin, `[1,−2]` | linked brace, `[1,−2]` | set step, `[1,−1]` |
| `f → tPass−100` | eyes track the ball (pupil shift 1 px) | eyes track | read: shuffle 0.3 m toward the ball side |
| `tPass−100 → tPass+100` | hop, peak **18 px** (0.5 m), load `[2,−3]` 1 tick before, stagger 17 ms per slot from the nearest slot outward | gap pair: knock-back 0.4 m outward over 100 ms `easeOutCubic` + spin 1 frame; outer 4: duck `[2,−4]` | — |
| `tPass+17·k` | head-snap toward goal (2 frames) + `!` pop 5 → 9 → 7 px | `!` ×6 from the gap outward | — |
| `i−200 → i` | — | — | clip 1: full-stretch dive to l −3.0, h 1.9; launch `[−2,4]`, glove 6 px short of the ball at `i` · clip 2: flinch (arms over face) at `i−100`, no dive |
| `i → i+hitstop` | **net bulge:** net lattice pushed 6 px back at the impact point, radial falloff 14 px; frozen | same, 8 px / 18 px | frozen at full stretch |
| `+0 → +80` | net springs back: 6 → −2 → 0 px | 8 → −3 → 0 px | — |
| `+0 → +300` | Excluder `exc_facepalm` at `+67`; wall lands `[2,−2]`, D2/D3 hands-on-hips at `+300` | gap pair sits down dazed (`@` stars, 3 frames, 100 ms); manager hands-on-head loop 150 ms | clip 1: tumble, lands `[3,−3]` at `+250`, 2 px bounce · clip 2: blown back 0.5 m into the net |
| `+0 → +600` | confetti burst: 36 particles, seeded rng, colours `#FF5FC8` / `#38CFE8` / `#FBD65D`, gravity 0.12 px/tick² | 48 particles + 2 firework rings (existing 420 ms) | — |
| `+667` | — | manager turns away, hand still on head | — |
| contact / impact camera | punch 4 px (T4 6 px) along `F` for 2 ticks, back over 100 ms · shake trauma +0.4 (T4 +0.6) | | |

---

## 5. Reduced motion (both panels)
Hit-stops capped at 83 ms. No camera punch, shake, pan easing (clip-2 pan becomes a hard cut at `f`) or net spring overshoot. Confetti drops to 12 static-fall particles. Squash pairs and pose holds are kept: they are frames, not motion of the viewport.

---

## 6. Evaluation: 30-second protocol and criteria

### 6.1 Protocol (the lab prints it under the panels)
1. Clip 1 at 1× twice (≈ 5 s). 2. Clip 1 at 0.35× once (≈ 7 s). 3. Clip 2 at 1× twice (≈ 5.5 s). 4. Toggle **Silhouette**, clip 2 at 1× once (≈ 3 s). 5. Toggle **Bear #10**, clip 1 at 1× once (≈ 2.5 s). 6. Score.

### 6.2 Scorecard (1–5 per prototype; motion is scored apart from art polish)

| # | Criterion | What a 5 looks like |
| --- | --- | --- |
| M1 | **Snap**: start → kick | You feel the coil, then the kick lands on the beat; no "waiting" |
| M2 | **Weight** at contact and net | Hit-stop + punch + bulge read as one hard thud |
| M3 | **No dead frames** | Never a statue; the striker is always reacting |
| M4 | **Funny** | Wall hop / head-snap / `!` / Excluder / manager get a smile at 1× |
| M5 | **Readable** (silhouette + phone crop) | Ball path and gag read even as silhouettes inside x 184–456 |
| A1 | **Appeal** (art, scored separately) | Characters look like *ours*, charming at 1× |

Decision rule: **B wins only if its M1–M5 sum beats A's by ≥ 4 points**, because B costs a full art rebuild. Anything less, A wins. A1 is a note, not a vote. A B win leads to a codixel reference-and-approval pass before any production art. An A win means the overhaul is a retiming pass on the existing 18 clips.

### 6.3 Live objective readouts (debug overlay, per panel)
`lead→contact ms` · `longest pose hold (ms, excl. hit-stops)` (target ≤ 250) · `i → first celebration pose ms` (target ≤ 83) · `max actor jump px/tick` (target ≤ 12, flags popping) · `tPass clearance m` (green ≥ threshold, red otherwise) · `PAR overflow px`.

---

## 7. Files (all new, lab-only)

| File | Contents |
| --- | --- |
| `src/prototypes/animation-lab/arcadeAB/ArcadeABView.tsx` | Tab UI, shared clock, contact-aligned sync, scrubber markers, scorecard |
| `arcadeAB/abClock.ts` | `T → tA / tB` mapping, speed, tick quantization; pure, unit-testable |
| `arcadeAB/choreographyA.ts` | §3 tables as data; drives the existing lab controller |
| `arcadeAB/obliqueProjection.ts` | §4.1 mapping + inverse for the debug overlay |
| `arcadeAB/chunkyRig.ts` | §4.2 bones, 8-angle limb parts, pose → pixel buffer (code-drawn, seeded) |
| `arcadeAB/choreographyB.ts` | §4.3–4.5 tables as data |
| `arcadeAB/obliqueStageController.ts` | PixiJS 8 panel: 640×360 backbuffer, `nearest`, integer-px offsets |
| `arcadeAB/abSolver.ts` | `tPass`, clearance asserts, P1 auto-adjust (§3.4, §4.4) |
| `arcadeAB/easing.ts` | `easeOutPow(p)`, `easeOutCubic`, `easeInOutCubic`, `invertEaseOutPow` |

Existing files touched: `types.ts` (§1.3), `AnimationLabView.tsx` (one button + mount), `index.ts` (export).

**Acceptance (lab):** AC1 the tab mounts both panels, and Play / Pause / 0.35× / scrubber / skin toggle drive both in sync. AC2 contact frames coincide on the shared clock (|Δ| ≤ 1 tick). AC3 every squash is an integer pair returning to `[0,0]`, with no fractional sprite scale. AC4 clearance asserts pass for both clips × both skins × both prototypes. AC5 the longest-hold readout is ≤ 250 ms on both panels. AC6 reduced motion follows §5. AC7 unit tests cover `abClock`, `obliqueProjection` round-trip, easing inverses and the solver asserts.

---

## 8. Open decisions (product owner)

| # | Decision | Recommendation |
| --- | --- | --- |
| D1 | The lab skin today is `bear_9`; the brief says Bear `#10` | Add `bear_10` (A: the revision spec §H.3 decal already measures #10 legibility, so **verify** that the lab can stamp `10` on the bear sheet; B: drawn `#10`). Keep `bear_9` for old tabs |
| D2 | B characters are code-drawn **PLACEHOLDER**; A uses polished baked sheets | Accept for the lab; Silhouette mode and the M/A score split keep it fair |
| D3 | B's goal/keeper overflow the phone PAR by ~28 px | Accept in the lab; if B wins, re-stage with `l` axis 6 px/m or a goal-follow pan |
| D4 | B's staged distance compression (×0.707) and clip-2 pan are staging cheats | Accept; arcade read beats metric truth |
| D5 | A shortens all run-ups to 240 ms, which would replace the distance-driven beats (`optionABeats.ts`) in production | Decide only after the A/B verdict |
| D6 | A plays a build-up loop between recoil and `i` instead of celebrating at once (§3.1) | Accept: celebrating before the net would spoil the reveal |
| D7 | **W1** staging cheat: B's walls are laid along screen x, not along the oblique `l` axis (which collapsed them to 4–11 px spacing) | Accept: readability beats geometry |

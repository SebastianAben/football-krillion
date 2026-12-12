# PB04 — Option A Production Keyframe Sprite System (Spec)

Status: **approved direction** (Option A from `/animation-lab`). Owner: Art Direction / Animation.
Implementer: `gemini-4-neon`. Scope: replace the pin-rotated cutout rig (`articulatedPixelRig.ts`)
in the real PB04 back-view stage with **pre-baked multi-pose 2D keyframe sprite sheets** for all
**15 goal + 3 miss** `GoalAnimationId`s, human and bear bodies, plus a front-facing keeper sheet.

Sources of truth this spec builds on (read before coding):
`src/engine/stage/backViewTimeline.ts` (choreography, reaction logic), `src/engine/stage/animationTimeline.ts`
(`contactTimeMs`, `strikeHitStopMs`, `strikeImpactFrameMs`, `STRIKE_POSE_MS = 82`),
`src/prototypes/animation-lab/labChoreography.ts` (approved bone keyframes, Euler YXZ),
`src/prototypes/animation-lab/optionASpriteFrames.ts` (approved squash / ghost / crescent / outline recipe),
`src/prototypes/animation-lab/optionBThreeRig.ts` (14-bone rig builder + `PALETTE_RAMPS`),
`src/engine/stage/pixelArtFactory.ts` (`recolorStrikerFromPng`, `resolveBackNumberColors`, `drawPixelDigits7x9Outlined`).

---

## 1. Architecture: offline bake, zero-Three.js runtime

```
OFFLINE (dev only, never shipped)                      RUNTIME (PixiJS v8 only)
scripts/option-a-baker/                                 src/engine/stage/optionASheet.ts        (new)
  baker.html + baker.ts  (Vite dev server, vite is      src/engine/stage/optionAFrameTimeline.ts (new)
  already a devDependency)                                ├─ load PNG + JSON via Assets
  ├─ reuses buildCharacterRig() (optionBThreeRig.ts:479, ├─ exact-hex kit recolor (§2.3) per kit
  │  module-private today: export it; no new rig)         ├─ stamp 7×9 number at (nx,ny) AFTER any mirror
  ├─ poses from §3 tables → material-ID pass             ├─ Texture slices, source.scaleMode='nearest'
  ├─ quantize → squash → ghosts → crescent → outline     └─ frame chosen by §4 windows + Shared Lift
  └─ writes public/art/sprites/option-a/*.png + .json
scripts/bake-option-a.mjs → headless Chromium (Playwright) opens baker.html, saves outputs, exits non-zero on any §6 assertion.
```

Rules:
- `three` stays where it is in `package.json` (the lab still uses it). It must **never** be imported from
  `src/engine/stage/**`, `src/components/**`, or `src/app/**` (enforced in OA-1).
- Playwright is **not** currently a dependency. Add it as a devDependency; pin the exact version found via
  `npm view playwright version` at implementation time (do not guess a version in code or docs).
- Bake is deterministic: no `Math.random`, fixed render size, fixed pose tables. Re-running the bake on
  an unchanged tree must produce byte-identical PNG pixel data (OA-7).
- Output files (committed as static assets, only when the user asks to commit):

| File | Content |
|---|---|
| `public/art/sprites/option-a/striker-option-a-sheet.png` | human body, all frames §3 |
| `public/art/sprites/option-a/bear-option-a-sheet.png` | grizzly body, same frame ids/order |
| `public/art/sprites/option-a/keeper-option-a-sheet.png` | 6 bucket grids (8 cols each) stacked vertically (§5) |
| `public/art/sprites/option-a/option-a-atlas.json` | metadata for all three sheets (§2.4) |

### 1.1 Bake pipeline per frame (exact order)

1. **Pose** the lab rig with the §3 row. For `src` rows, bake from the lab's *evaluated* pose at that tMs
   (`evaluatePoseAtTime(action, tMs, skin, false)`, i.e. after the right-boot IK snap, **per skin**), not the raw keyframe table. Euler degrees `[X pitch, Y yaw, Z roll]`, order **YXZ**, same sign
   convention as `labChoreography.ts` (+X thigh = swings toward goal; +X torso = leans back; +Z roll abducts
   a limb toward +X / screen-right). `pelvisDy` baked = `min(pelvisDy, 0)` only (crouches). Positive lift is
   **never baked**; it is applied at runtime by the Shared Lift curve (§4.2). This prevents double lift.
2. **Camera**: orthographic, looking toward −Z from behind the striker, pitched down by
   `atan(camHeightM / STRIKER_CAM_GAP_M)` using the constants already in `backViewCamera.ts`/`pitchProjection.ts`
   (read them; do not invent a height). Scale `BAKE_PX_PER_M = 116 / restHeightM(human idle_0)`, so the human
   idle silhouette is exactly **116 px** tall like the current `striker-backview.png` (opaque rows 8..124).
   Bear uses the same `BAKE_PX_PER_M`; sanity: bear idle height must land at 118 ± 4 px.
3. **Material-ID pass** at 4× supersample: each pixel = `(MAT_ID, lightBand 0..3)` using the lab's toon
   ramp lookup (no lighting blend). Downsample 4×4 → 1 by **mode** of `(MAT_ID, band)` (never average:
   averaging creates off-palette colors). Coverage < 8/16 → transparent. Result is binary alpha `{0,255}`.
4. **Resolve to palette** via §2.2 (jersey and socks use their *distinct* reserved coral twins).
5. **Squash/stretch** (`applyPixelSquashAnchored` port): nearest-neighbor, anchored on the feet row, deltas
   `(dW, dH)` from §3.
6. **Smear ghosts** (smear frames only): render the rig at two interpolated poses between the listed
   `prev` frame and this frame (quaternion slerp, as `evaluatePoseAtTime` does) at **u = 0.70 (near)** and
   **u = 0.40 (far)**. Composite *behind* the body: near tint `#ECA82C` Bayer threshold `11`, far tint
   `#B7701F` threshold `7` (`compositeGhostBehind` port). For the 4 approved lab frames use the lab's
   exact ghost times instead (curler: key−26 / key−56 ms; bicycle: key−34 / key−68 ms).
   Lab crescent radii/offsets were tuned at the lab's measured `strikerPixelHeight` (optionBThreeRig.ts:1407);
   multiply every copied radius/offset by `116 / labStrikerPixelHeight` (read it from the lab diagnostics, don't assume).
7. **Crescent arcs** (`drawPixelSmearCrescent` port, 44 steps, Bayer tail taper for u < 0.28): colors
   `u > 0.72 → #FAFAE0`, `u > 0.42 → #ECA82C`, else **`#B7701F`** (production replaces the lab's `#E84C3D`
   tail so no smear pixel is ever kit-recolored). Pivot = contact point `(cx, cy)` of the frame (§2.4).
8. **Outline**: `cleanAndReapplyOutline` port — strip exterior `#0E1528`, re-add exact 1 px 4-neighbor `#0E1528`.
9. **Clip guard** (§6): any opaque pixel in the outer 2 px ring of the cell → bake fails with the frame id.
10. Every `*_smear` frame also emits an auto **`*_smear_clean`** sibling: same pose, skip steps 6–7.
    Used for the contact hold after the smear, and for reduced motion.

## 2. Sheet format, palette, recolor, numbers

### 2.1 Cell and anchors
- **Uniform cell 176 × 176 px**, grid 8 columns, row-major in §3 order. Rationale: at 116 px body height,
  arms-up (`celebrate_jump`, `dejected_hands_head`) reaches ~146 px and the horizontal bicycle/header bodies
  reach ~150 px wide before ghosts; 144 clips. The baker measures the max opaque bbox over **both** bodies
  and all frames; if it fits with ≥ 4 px margin inside 160, it may emit `cell: 160` instead — the chosen value
  is written to the atlas and the runtime reads it (never hard-code).
- **Ground anchor `(ax, ay)` = rig root projected to the ground**, constant for all frames of a body:
  `ax = cell/2`, `ay = cell − 12`. Never the planted foot (alternating feet would pop between run frames).
  Runtime sets `sprite.anchor = (ax/cell, ay/cell)` and places it at the projected striker ground point.

### 2.2 Palette (indexed, 64-bit look). Every opaque atlas pixel must be one of these hexes (OA-2).
| Group | Hexes |
|---|---|
| Outline | `#0E1528` |
| **Jersey coral (swappable)** | `#541A28 #B42C1D #E84C3D #F49A6A` (lab `KIT_CORAL`) |
| **Sock coral twin (swappable, never striped)** | `#541A29 #B42C1E #E84C3E #F49A6B` (visually identical, distinct hex) |
| Shorts navy | `#0E0E1A #1B1E3E #293A5F #476886` |
| Skin / hair | `#8E4D48 #BF785B #D2B08C #E6DEC8` / `#120D0D #231915 #3A2B22 #584838` |
| Sock white / boots | `#7B8296 #BFC6CE #EAECEB #F9F9F6` / `#0B0B0E #1F222D #384047 #5A656E` |
| Collar trim | `#8A8E9E #DEDBC4 #F4F2E8 #FFFFFF` |
| Bear fur / muzzle / nose-claw | `#4A2A22 #6E3F2A #94603A #D2B47E` / `#B58A55` / `#1A1014 #2A1A1C #3E2826 #5D423A` |
| Smear (fixed, never recolored) | `#FAFAE0 #ECA82C #B7701F #CF7842` |
Keeper sheet palette = the exact opaque colors currently in `keeper-frontview.png` (31 RGBA values incl. transparent) + `#0E1528` (sample them in the
baker; keeper kit is not recolored in this PBI).

### 2.3 Runtime kit recolor (`optionASheet.ts` — do NOT reuse `recolorStrikerFromPng` for these sheets)
Verified: none of the four lab coral hexes passes `isBackViewCoralJerseyPixel` (e.g. `#E84C3D` has g−b = 15),
and its `y < 23` / `y 24..73` rules only hold for the upright 128 px sprite. So recolor by **exact hex lookup**:
```ts
const JERSEY = { "#541A28": 0, "#B42C1D": 1, "#E84C3D": 2, "#F49A6A": 3 } as const; // → buildHueShiftedKitRamp index
const SOCKS  = { "#541A29": 0, "#B42C1E": 1, "#E84C3E": 2, "#F49A6B": 3 } as const; // ramp[4] (rim) unused
// jersey pixel → striped ? secondaryRamp[i] : primaryRamp[i]; sock pixel → primaryRamp[i]; everything else untouched.
const striped = isStripedKit(rig) && ((((x - frame.stripeX) >> 2) % 2 + 2) % 2) === 1; // 4 px stripes registered to the chest
```
`isStripedKit` = the existing `jerseyLayer.includes("stripe" | "blaugrana")` test. Argentina/Barça/Brazil/solid kits all go
through `buildHueShiftedKitRamp(primary/secondary)` exactly as production does today. Then `enforceBinaryAlpha`.
Cache key: `(body, kitId, jerseyNumber, mirrored)`; build lazily, destroy on kit change.

### 2.4 Atlas JSON schema (`option-a-atlas.json`)
```jsonc
{ "version": 1, "bakePxPerM": 69.5, "cell": 176, "cols": 8,
  "striker": { "image": "striker-option-a-sheet.png", "ax": 88, "ay": 164,
    "frames": { "idle_0": { "i": 0, "nx": 88, "ny": 82, "showNumber": true, "stripeX": 88,
                             "contact": null, "squash": [0, 0], "bbox": [57, 48, 119, 164] }, "...": {} } },
  "bear":    { "...same ids/order..." },
  "keeper":  { "image": "keeper-option-a-sheet.png", "buckets": { "96": { "cellW": 144, "cellH": 112, "y0": 0, "ax": 72, "ay": 104, "frames": ["ready_0", "..."] } } } }
```
(`bakePxPerM`, `nx/ny/bbox` above are illustrative; the baker writes the measured values.)
- **`nx, ny`**: baker output, never hand-typed. `nx` = projected chest-back center x; `ny` = top row of the
  7×9 glyph = projection of the chest point at the same body height production uses. Sanity for `idle_0`:
  `ny = ay − 82` (human) / `ay − 83` (bear) ± 2, matching production's `topY 42/41` against feet row 124.
- **`showNumber`** = chest back-normal · toCamera ≥ **0.60** AND projected back panel ≥ 17 px wide AND ≥ 85 %
  of the **17×11** glyph-plus-outline rect (two digits: 7+1+7 px + 1 px outline each side, per
  `stampPixelDigits7x9Outlined`) is jersey material in the ID pass (arms not covering it). Front-facing
  frames (yaw 180: all bicycle, `celebrate_point`, `swagger_*`, `dejected_*`) are therefore `false`.
- **`stripeX`**: always defined (= `nx`), so stripes register on 3/4 and front frames too. Mirrored: `stripeX' = cell − 1 − stripeX`.
- **`contact {cx, cy}`**: boot/head/instep pixel for contact frames; replaces the single
  `CONTACT_BOOT_PX {22,−14}`. Runtime passes `bootDxPx = cx − ax` to `contactBallStart()`, and the ball
  start y offset is `cy − ay` (+ Shared Lift at `contactTimeMs`).
- **Mirror** (`half_field_no_look_rabona_wonder`, `mirror: true`): runtime builds a mirrored texture by
  flipping *pixels* (never `sprite.scale.x = −1`), with `nx' = cell − 1 − nx`, `cx' = cell − 1 − cx`, `ax` unchanged
  (centered), then stamps the number at `nx'` so digits stay unflipped. Stamp with
  `drawPixelDigits7x9Outlined(nx, ny, String(n), ink, outline)` and the existing `resolveBackNumberColors`.

## 3. Striker & bear keyframe inventory (33 authored + 6 auto `_clean` = 39 frames in 40 cells, 5 rows)

The brief's "~20–24" cannot cover every production pose (`lean_back`, `run` strike, `walk_front`,
`celebrate_*`, `dejected_front`); coverage wins. **Do not trim this list.** Bear uses identical rows
(its rig proportions differ, poses do not). `src` = copy verbatim from `labChoreography.ts`; `NEW` =
authored here, tune visually in `/animation-lab` before bake (same sign convention).
Row format: `pDy | pelvis spine chest head | uaL faL uaR faR | thL shL ftL | thR shR ftR`. Omitted bone = `[0,0,0]`.
`mirror(x)` = swap L/R bones and negate Y and Z of every bone.

```
#  id                   sq(dW,dH) src / pose
0  idle_0               0,0   NEW -0.04 | -4,0,0  -8,0,0  -4,0,0  6,0,0 | -6,0,-14 30,0,0 -6,0,14 30,0,0 | 12,0,-6 -22,0,0 8,0,0 | 12,0,6 -22,0,0 8,0,0
1  idle_1               1,-1  NEW -0.06 | -4,0,0 -10,0,0  -4,0,0  8,0,0 | -6,0,-14 32,0,0 -6,0,14 32,0,0 | 14,0,-6 -26,0,0 9,0,0 | 14,0,6 -26,0,0 9,0,0
2  run_0                0,0   src CURLER tMs 0 (contact-stride)
3  run_1                0,0   NEW  0.00 | -4,0,0 -10,0,0  -6,0,0  8,0,0 | 4,0,-16 50,0,0 4,0,16 50,0,0 | -4,0,-4 -60,0,0 -10,0,0 | 6,0,4 -14,0,0 4,0,0
4  run_2                0,0   mirror(run_0)
5  run_3                0,0   mirror(run_1)
6  windup_34            2,-3  src CURLER tMs 420 (lab C2 squash)
7  smear_instep         0,0   src CURLER tMs 500; ghosts per lab; crescent (cx-4,cy-4,r22,-40..125,t4)+(cx-2,cy-6,r16,-25..110,t2)
8  contact_instep       0,0   src CURLER tMs 550; contact = right boot
9  wrap_follow          0,0   src CURLER tMs 750
10 sidefoot_contact     0,0   NEW -0.05 | -2,14,6 -6,6,4 -4,8,2 14,-6,0 | 8,0,-40 24,0,0 -16,0,36 30,0,0 | 10,-4,-10 -20,0,0 6,0,0 | 30,-40,-6 -18,0,0 0,-60,0
11 sidefoot_follow      0,0   NEW -0.02 | 0,18,6 -4,8,4 -2,10,2 10,-8,0 | 10,0,-34 24,0,0 -10,0,30 30,0,0 | 6,-4,-8 -16,0,0 4,0,0 | 44,-36,-10 -10,0,0 0,-56,0
12 trivela_windup       2,-3  NEW -0.10 | -6,16,-8 -12,8,-4 -8,12,-2 14,-20,4 | -30,0,-40 40,0,0 20,0,56 28,0,0 | 22,-6,8 -30,0,0 8,0,0 | -50,12,-6 -70,0,0 -20,0,0
13 trivela_smear        0,0   NEW -0.06 | -2,-6,-14 -6,-6,-10 -4,-8,-6 8,10,10 | -20,0,-50 32,0,0 12,0,70 20,0,0 | 16,6,14 -22,0,0 6,0,0 | 26,-4,-10 -40,0,0 -20,40,0   prev=trivela_windup; crescent mirrored (r22, 55..220)
14 trivela_follow       0,0   NEW  0.00 | 4,-26,-14 4,-14,-8 4,-18,-6 8,30,8 | -10,0,-62 24,0,0 10,0,76 22,0,0 | 6,10,10 -12,0,0 -6,0,0 | 50,-10,24 -14,0,0 -30,44,0
15 rabona_cross_smear   1,-2  NEW -0.08 | -4,-18,-6 -10,-8,-4 -6,-12,-2 12,22,0 | 30,0,-60 30,0,0 -20,0,48 36,0,0 | 18,4,-6 -24,0,0 6,0,0 | 10,-10,-38 -58,0,0 -20,0,0   prev=windup_34; crescent (r20, 160..20) behind standing leg
16 rabona_follow        0,0   NEW  0.00 | 2,-30,-8 0,-14,-4 2,-16,-2 6,34,0 | 40,0,-70 24,0,0 -10,0,56 30,0,0 | 10,6,-4 -18,0,0 4,0,0 | 48,-8,-44 -16,0,0 -26,0,0
17 chest_control        0,-1  NEW -0.02 | 6,0,0 14,0,0 16,0,0 -8,0,0 | 30,0,-50 30,0,0 30,0,50 30,0,0 | 8,0,-6 -18,0,0 6,0,0 | 10,0,6 -20,0,0 6,0,0
18 volley_smear         0,0   NEW  0.00 | 4,10,24 -2,8,16 0,10,10 8,-14,-12 | 20,0,-82 20,0,0 -10,0,60 30,0,0 | 10,-6,-18 -20,0,0 4,0,0 | 58,10,34 -30,0,0 -24,0,0   prev=chest_control; crescent (r24, -60..90)
19 volley_follow        0,0   NEW  0.00 | 10,30,30 10,14,18 10,18,12 4,-30,-14 | 24,0,-86 18,0,0 -4,0,64 26,0,0 | 4,-10,-20 -14,0,0 -6,0,0 | 82,22,10 -8,0,0 -30,0,0
20 lean_back_strike     0,0   NEW -0.02 | 14,10,10 18,6,6 16,8,4 -10,-10,-6 | 40,0,-70 24,0,0 30,0,60 24,0,0 | 10,-4,-12 -22,0,0 6,0,0 | 74,10,-8 -6,0,0 -34,10,0
21 header_launch        2,-3  NEW -0.12 | -24,-8,0 -20,0,0 -14,0,0 26,0,0 | -40,0,-20 40,0,0 -40,0,20 40,0,0 | 40,0,-6 -70,0,0 20,0,0 | -10,0,6 -50,0,0 -10,0,0
22 header_strike_smear  0,0   NEW  0.00 | -78,-6,-10 -6,0,0 -4,0,0 60,0,0 | 150,0,-30 10,0,0 150,0,30 10,0,0 | -8,0,-8 -20,0,0 -30,0,0 | -14,0,8 -30,0,0 -30,0,0   prev=header_launch; contact = forehead; crescent (r18 around head, -120..0)
23 bicycle_load         2,-4  src BICYCLE tMs 450 (lab K1, yaw 180, front-facing)
24 bicycle_smear        0,0   src BICYCLE tMs 720 (lab K2); ghosts key-34/-68; crescents (ax,ay-64,r34,-150..-15,t4)+(ax+4,ay-58,r26,20..155,t3)
25 bicycle_contact      0,0   src BICYCLE tMs 800 (lab K3); contact = right boot overhead
26 bicycle_land         0,0   src BICYCLE tMs 1133 (lab K4)
27 celebrate_jump       -2,3  NEW  0.00 | 4,0,0 6,0,0 6,0,0 -14,0,0 | 164,0,-24 10,0,0 164,0,24 10,0,0 | -6,0,-6 -50,0,0 -20,0,0 | 20,0,6 -80,0,0 -10,0,0
28 celebrate_point      0,0   NEW  0.00 | 0,180,0 4,0,0 6,0,0 -16,0,0 | -10,0,-20 20,0,0 170,0,14 0,0,0 | 4,0,-6 -6,0,0 2,0,0 | 4,0,6 -6,0,0 2,0,0
29 swagger_0            0,0   NEW  0.00 | 0,180,0 -2,0,0 0,0,0 -6,0,0 | 12,0,-10 20,0,0 -12,0,10 20,0,0 | 16,0,-4 -10,0,0 4,0,0 | -12,0,4 -24,0,0 -6,0,0
30 swagger_1            0,0   mirror(swagger_0)
31 dejected_slump       1,-2  NEW -0.06 | 0,180,0 -18,0,0 -14,0,0 30,0,0 | -4,0,-6 6,0,0 -4,0,6 6,0,0 | 6,0,-4 -14,0,0 6,0,0 | 6,0,4 -14,0,0 6,0,0
32 dejected_hands_head  0,0   NEW  0.00 | 0,180,0 6,0,0 8,0,0 -20,0,0 | 150,0,-60 110,0,0 150,0,60 110,0,0 | 2,0,-4 -4,0,0 2,0,0 | 2,0,4 -4,0,0 2,0,0
33..38 auto _clean: smear_instep, trivela_smear, rabona_cross_smear, volley_smear, header_strike_smear, bicycle_smear (39 = empty)
```
Contact frames that must carry `contact {cx,cy}`: `contact_instep`, `sidefoot_contact`, `trivela_smear(_clean)`,
`rabona_cross_smear(_clean)`, `volley_smear(_clean)`, `lean_back_strike`, `header_strike_smear(_clean)`,
`bicycle_contact`, `run_0` (walk-in poke). Baker computes them from the boot/forehead bone tip projection.

Production pose → frame map (every `BackViewStrikerPose`): `idle → idle_0/1`; `run → run_0..3`; `windup`/`windup_hold →
windup_34`; `strike → smear_instep → contact_instep`; `strike_follow → wrap_follow`; `sidefoot → sidefoot_*`;
`trivela → trivela_*`; `rabona → rabona_*`; `chest_control → chest_control`; `volley → volley_*`; `lean_back → windup_34 / lean_back_strike`;
`header_dive → header_*`; `acrobatic → bicycle_*`; `aura_charge → windup_34 + aura overlay`; `celebrate_rise → celebrate_jump`;
`celebrate_run → run_0..3 @83 ms` (production keeps the back-view lateral run; verify facing in `stadiumStageController.ts`
before bake and keep this mapping); `celebrate_front → celebrate_point`; `dejected_front → dejected_slump → dejected_hands_head`;
`walk_front → swagger_0/1`.

## 4. All 18 animations: frame windows (timeline ms)

### 4.1 Rules
- Windows are in the **same timeline ms as `contactTimeMs`/`impactAtMs`** (wall clock of the timeline, half-open `[a,b)`).
  Hit-stop holds are naturally covered because the contact frame spans `[c, f)` with
  `f = c + strikeHitStopMs + strikeImpactFrameMs` (bicycle: 800+100+33 = 933 ✓ matches the lab hold).
- Reaction start `r` = dolly `reactionCutAtMs`, else `impactAtMs + 180` for goals (`STATIC_REACTION_DELAY_MS`), `impactAtMs` for misses
  (`backViewTimeline.ts:1336-1339`). Reaction frames after `r`:
  - **lock goal**: `celebrate_jump [r, r+166)` → `run_0..3 @83` while `lateralRunProgress < 1` → `celebrate_point`.
  - **dolly goal**: `run_0..3 @83` while running → `celebrate_point`.
  - **rabona**: `swagger_0/1 @167` from `r`. **miss**: `dejected_slump [r, r+300)` → `dejected_hands_head`.
- `RUN@n` = cycle `run_0..run_3` stepping every `n` ms from window start (12 fps feel at 83).
- Overlays (fixed palette, separate sprite above the striker, never recolored): **TAIL** = wrap ribbon
  (`buildCurlerWrapTailCanvas` recipe, pivot = contact frame `cx,cy`; mirrored for trivela/rabona); **FLASH** = 2-tone
  impact variant of the *current recolored* frame (luma > 145 `#FAFAE0`, > 90 `#FF7A2F`, else `#0E1528`), window
  `[c, c+33)`, sprite-layer only, does not change hit-stop; **AURA** = existing charge-aura FX.
- `RM` (reduced motion): `*_smear → *_smear_clean`; TAIL/FLASH/AURA off; lift curves unchanged.

### 4.2 Shared Lift
Vertical offset applied to the whole striker sprite: `liftPx = round(STRIKER_PX_PER_M × liftM(t))` (51.948 px/m, the ball's
projection scale, so contact stays glued). Piecewise-linear keys `(ms, m)`, integer px every tick, 0 outside keys.
Only airborne windows lift; grounded frames keep feet on `ay`.
- **Freeze rule**: lift is flat across `[c, f)` and `[i, i + freezeFrameMs)`; RUN cycles and lift evaluate on the
  freeze-aware clock `computeAnimClockMs` (as production's `poseClockFrom` does), so nothing steps during hit-stop, parry
  stop or impact freeze. Window *boundaries* stay in wall-clock ms. Under RM the contact window ends at
  `c + min(REDUCED_HIT_STOP_CAP_MS (83), f − c)`.
- **Contact lift is solved, not authored**: `liftPx(c) = ballScreenY(c) − (cy − ay)` for header and bicycle (ball yM is
  world-authored at 51.948 px/m, the sprite at ~69.5 px/m). The bake prints it; the listed `m` values at `c` are targets.
  If the solved value is negative or > 1.2× the target, retune the contact pose in the lab — never move the ball.

### 4.3 Table (c = contact, f = flight start, i = impact, r = reaction)

| # | id (c / f / i / r) | Frame sequence | Lift keys (ms,m) | Overlays |
|---|---|---|---|---|
| 1 | `tap_in_back_post` 500/500/700/880 | RUN@83 [0,417) · sidefoot_contact [417,582) · sidefoot_follow [582,880) · lock goal | — | — |
| 2 | `tap_in_rebound_poach` 833/833/1033/1213 | RUN@125 [0,750) · sidefoot_contact [750,915) · sidefoot_follow [915,1213) · lock goal | — | — |
| 3 | `tap_in_goal_line_walk_in` 600/600/1300/1480 | RUN@83 [0,600) · run_0 hold [600,682) · RUN@125 [682,1480) · lock goal | — | — |
| 4 | `inside_box_near_post_drive` 450/450/650/830 | RUN@83 [0,100) · windup_34 [100,370) · smear_instep [370,450) · contact_instep [450,532) · wrap_follow [532,830) · lock goal | — | TAIL [532,700) |
| 5 | `inside_box_penalty_finesse` 500/500/800/980 | RUN@83 [0,220) · windup_34 [220,500) · sidefoot_contact [500,582) · sidefoot_follow [582,980) · lock goal | — | TAIL r14 [582,700) |
| 6 | `inside_box_acrobatic_header_chip` 600/650/850/1030 | RUN@83 [0,300) · header_launch [300,520) · header_strike_smear [520,600) · header_strike_smear_clean [600,1030) · lock goal | (450,0)(560,0.22)(600,0.12)(650,0.12)(700,0.05)(850,0) | — |
| 7 | `outside_box_top_bins_curler` 550/600/1150/1330 | RUN@83 [0,200) · windup_34 [200,470) · smear_instep [470,550) · contact_instep [550,600) · wrap_follow [600,1330) · lock goal | — | TAIL [600,850) |
| 8 | `outside_box_dipping_knuckleball` 550/600/1200/1380 | RUN@83 [0,200) · windup_34 [200,470) · smear_instep [470,550) · contact_instep [550,720) · run_1 [720,1380) · lock goal | — | — |
| 9 | `outside_box_edge_half_volley` 800/850/1300/1480 | RUN@83 [0,500) · chest_control [500,650) · idle_1 [650,720) · volley_smear [720,800) · volley_smear_clean [800,850) · volley_follow [850,1480) · lock goal | (720,0)(800,0.06)(850,0.06)(950,0) | — |
| 10 | `screamer_30_yard_thunderbastard` 700/750/1000/1650 | RUN@83 [0,350) · windup_34 [350,620) · smear_instep [620,700) · contact_instep [700,750) · wrap_follow [750,1650) · dolly goal | — | FLASH [700,733) · TAIL [750,1000) |
| 11 | `screamer_bicycle_scorpion_kick` 800/933/1133/1650 | bicycle_load [0,560) · bicycle_smear [560,800) · bicycle_contact [800,1133) · bicycle_land [1133,1650) · dolly goal | (560,0)(600,0.30)(720,0.48)(800,0.46)(933,0.46)(1050,0.08)(1133,0) | FLASH [800,833) |
| 12 | `screamer_banana_trivela_rocket` 650/700/1250/1800 | RUN@83 [0,300) · trivela_windup [300,570) · trivela_smear [570,650) · trivela_smear_clean [650,700) · trivela_follow [700,1800) · dolly goal | — | FLASH [650,683) · TAIL⇄ [700,950) |
| 13 | `half_field_center_circle_lob` 500/567/2067/2900 | RUN@83 [0,150) · windup_34 [150,420) · smear_instep [420,500) · contact_instep [500,567) · wrap_follow [567,2900) · dolly goal | — | FLASH [500,533) · TAIL [567,820) |
| 14 | `half_field_halfway_meteor_strike` 600/667/1867/2700 | RUN@83 [0,250) · windup_34 [250,520) · smear_instep [520,600) · contact_instep [600,667) · wrap_follow [667,2700) · dolly goal | — | AURA [435,600) · FLASH [600,633) · TAIL [667,920) |
| 15 | `half_field_no_look_rabona_wonder` 700/767/2267/3000 **mirror** | RUN@83 [0,350) · windup_34 [350,620) · rabona_cross_smear [620,700) · rabona_cross_smear_clean [700,767) · rabona_follow [767,3000) · swagger | — | FLASH [700,733) · TAIL⇄ [767,1020) |
| 16 | `miss_fingertip_save` 400/400/700/1000 | RUN@83 [0,50) · windup_34 [50,320) · smear_instep [320,400) · contact_instep [400,482) · wrap_follow [482,1000) · miss | — | TAIL [482,650) |
| 17 | `miss_hit_the_woodwork` 400/400/620/920 | RUN@83 [0,50) · windup_34 [50,320) · smear_instep [320,400) · contact_instep [400,482) · wrap_follow [482,920) · miss | — | TAIL [482,620) |
| 18 | `miss_skied_over_the_bar` 400/400/1000/1000 | RUN@83 [0,50) · windup_34 [50,320) · smear_instep [320,400) · lean_back_strike [400,1000) · miss | — | — |

Notes: values `c/f/i/r` above are derived from current `animationTimeline.ts`/`backViewTimeline.ts`; the runtime must compute
them from the timeline (never copy these literals into code), and a unit test asserts the windows stay contiguous and
cover `[0, durationMs)`. FLASH on all 6 Screamer/Half-Field rows is the user's request; production's existing
`impactFrame` flag (bicycle, meteor only) is unchanged. The lab drew K3's flash at 900–933; production uses `[c, c+33)`.

## 5. Goalkeeper Option A sheet (`keeper-option-a-sheet.png`)

Front-facing (rig yaw 180), 15 frames; `_r` frames are baked by pixel-mirroring `_l` (keeper has no number, so flip is safe).
Add glove spheres (`KEEPER_GLOVE` material) to the baker rig only. Same Euler YXZ convention; `_l` = dives toward screen-left.

```
id               pDy  | pelvis spine chest head | uaL faL uaR faR | thL shL ftL | thR shR ftR
ready_0         -0.08 | 0,180,0 -12,0,0 -6,0,0 10,0,0 | -20,0,-40 40,0,0 -20,0,40 40,0,0 | 24,0,-14 -40,0,0 14,0,0 | 24,0,14 -40,0,0 14,0,0
ready_1         -0.10 | same as ready_0 with thighs 28, shins -46 (breath)
set             -0.14 | 0,180,0 -18,0,0 -8,0,0 14,0,0 | -10,0,-60 30,0,0 -10,0,60 30,0,0 | 34,0,-18 -56,0,0 20,0,0 | 34,0,18 -56,0,0 20,0,0
rush_0          -0.06 | -10,180,0 -14,0,0 -6,0,0 12,0,0 | -30,0,-50 40,0,0 -30,0,50 40,0,0 | 40,0,-10 -50,0,0 10,0,0 | -14,0,10 -30,0,0 -6,0,0
dive_low_l       0.00 | 0,180,-72 0,0,-8 0,0,-6 0,0,-10 | 10,0,-120 0,0,0 10,0,-150 0,0,0 | 0,0,-10 -10,0,0 0,0,0 | 0,0,30 -20,0,0 0,0,0
dive_high_l      0.00 | 0,180,-58 0,0,-10 0,0,-8 -6,0,-12 | 0,0,-160 0,0,0 0,0,-170 0,0,0 | 0,0,-6 -8,0,0 0,0,0 | 0,0,24 -30,0,0 0,0,0   glove crescent (r16)
save_stretch_l   0.00 | 0,180,-84 0,0,-6 0,0,-4 0,0,-8 | 0,0,-170 0,0,0 0,0,-176 0,0,0 | 0,0,-4 -4,0,0 0,0,0 | 0,0,18 -10,0,0 0,0,0
parry           -0.04 | 0,180,0 8,0,0 6,0,0 -10,0,0 | 150,0,-30 20,0,0 150,0,30 20,0,0 | 10,0,-10 -16,0,0 4,0,0 | 10,0,10 -16,0,0 4,0,0
land_slide_l    -0.40 | 0,180,-88 0,0,-4 0,0,-2 10,0,-6 | 0,0,-150 30,0,0 20,0,-60 40,0,0 | 20,0,-6 -40,0,0 0,0,0 | 10,0,12 -30,0,0 0,0,0
recover         -0.10 | 0,180,-10 -20,0,0 -10,0,0 20,0,0 | -30,0,-30 60,0,0 -30,0,30 60,0,0 | 40,0,-10 -70,0,0 20,0,0 | 20,0,10 -40,0,0 10,0,0
beaten           0.00 | 0,150,0 -6,0,0 -4,0,0 -10,40,0 | -4,0,-12 10,0,0 -4,0,12 10,0,0 | 4,0,-4 -6,0,0 2,0,0 | 4,0,4 -6,0,0 2,0,0
(+ mirrored: dive_low_r, dive_high_r, save_stretch_r, land_slide_r)   all rows NEW — tune in lab
```
`KeeperPose` map: `ready → ready_0/1 @400`; `set → set`; `rush → rush_0` (±1 px bob @125); `dive_low → dive_low_*`;
`dive_high → dive_high_* [0,66)` then `save_stretch_*`; `dive_fall → save_stretch_*`; `save → save_stretch_*`; `parry → parry`;
`dive_land → land_slide_*`; `beaten → beaten`; `recover → recover`. Side from screen-x sign of `keeper.to − keeper.start`.

**Size buckets** (`KEEPER_SIZE_BUCKETS = [14, 20, 30, 44, 68, 96]`): master bake at **96** (matches current `keeper-frontview.png`
96 px). Cell per bucket = `round(144·b/96) × round(112·b/96)` rounded to even → 96: 144×112, 68: 102×80, 44: 66×52,
30: 46×36, 20: 30×24, 14: 22×16; anchor `(cellW/2, cellH − round(8·b/96))`. Downsample the **material-ID buffer** by mode
(never RGB), resolve palette, then re-apply the 1 px `#0E1528` outline per bucket. Buckets 20 and 14 bake only
`ready_0, set, dive_low_l/r, dive_high_l/r, land_slide_l/r` (8 frames); other poses map to their nearest
(`rush/ready_1/recover/beaten → ready_0`, `save_stretch/parry → dive_high`). Each bucket is an 8-column grid (96 bucket: 2 rows → 1152×224); grids stack vertically; `y0` per bucket in atlas.
Every sheet must be ≤ 2048 px in both dimensions (mobile WebGL max texture size).
Bucket selection stays `selectKeeperSizeBucket()` (hysteresis unchanged).

## 6. Bake-time assertions (script fails non-zero)
1. Clip guard: no opaque pixel (body, ghosts, crescents) in the outer 2 px of any cell, all bodies/buckets.
2. Alpha ∈ {0, 255}; every opaque pixel ∈ §2.2 palette (keeper: its sampled palette).
3. Sock twin hexes come from a new baker-only `MAT_ID.SOCK_CORAL` on the sock-trim torus (lab uses `mKit` there,
   optionBThreeRig.ts ~880); jersey twin only from `KIT_CORAL`; smear hexes never inside the body.
4. Every `showNumber: true` frame: the 17×11 two-digit glyph rect at `(nx, ny)` lies fully inside jersey pixels.
5. `idle_0` `ny` within ±2 of `ay − 82` (human) / `ay − 83` (bear); human idle height = 116 px; bear 118 ± 4.

## 7. Acceptance criteria

- **OA-1 Zero Three.js at runtime.** `grep -rE "from ['\"]three" src/engine/stage src/components src/app` returns nothing, and
  ESLint `no-restricted-imports` bans `three` in those paths (`src/prototypes/**` stays exempt; only `src/app/animation-lab`
  may reach it via the prototype). `next build` client chunks for the match route `/` (`src/app/page.tsx`) contain no `three` module.
- **OA-2 Palette & alpha integrity.** A vitest decodes every atlas PNG (node `zlib` inflate, PNG filters 0–4) and asserts alpha
  ∈ {0,255} and every opaque pixel ∈ §2.2 palette; after runtime recolor, every opaque pixel ∈ palette ∪ the kit's two
  `buildHueShiftedKitRamp` ramps ∪ number ink/outline. Twin hexes differ by 1 LSB, so `optionASheet.ts` also runs a
  dev-mode assert that every opaque browser-decoded pixel hits the palette lookup (a decode color shift must fail loudly).
- **OA-3 Zero clipped limbs.** §6.1 passes for human, bear and all 6 keeper buckets; and a stage test sampling all 18
  animations every 16 ms asserts the selected frame's `bbox` (+ lift) stays inside its cell and the striker never leaves the
  640×360 viewport during strike windows.
- **OA-4 Kit recolor + number readability.** For kits solid, vertical stripes, Argentina, Brazil, Barça and numbers `#10 #7 #19 #9`:
  every `showNumber` frame shows the digits unflipped (including mirrored rabona), glyph pixels intact, contrast via
  `resolveBackNumberColors`; socks recolored but never striped; skin, hair, bear fur, shorts, smear pixels unchanged.
- **OA-5 Timing fidelity.** For all 18 ids, `selectOptionAFrame(id, t)` windows are contiguous over `[0, durationMs)`, the contact
  frame is active at `t = contactTimeMs` and covers all of `[contactTimeMs, flightStartMs)`, reaction frames start at production's `reactionAtMs`, and at
  `t = contactTimeMs` the ball start equals the frame's `contact` point + lift within ±1 px (header/bicycle via solved lift, §4.2).
- **OA-6 Mode/feel.** Smear frames visible only in their windows; RM swaps to `_clean` and disables TAIL/FLASH/AURA; FLASH appears
  for exactly 33 ms on the 6 Screamer/Half-Field ids. Pure cosmetics: no scoring or Casual/Ranked behavior touched.
- **OA-7 Determinism & budget.** Two consecutive bakes produce identical pixel data; each striker sheet ≤ 1408×880, keeper sheet
  grids, every sheet ≤ 2048 px per side; no texture rebuild per frame (recolor cache hit after first build); `/animation-lab` Option A view
  can load the production atlas for side-by-side approval before swap-in.

## 8. Implementation order for `gemini-4-neon`
1. Port lab helpers (squash, ghost, crescent, outline, flash) into a shared, Three-free `src/engine/stage/optionAPixelOps.ts`.
2. Build `scripts/option-a-baker/` reusing the lab rig; add §3/§5 pose tables as data; implement §1.1 and §6.
3. Bake, open the sheets with the user in `/animation-lab` (codixel rule: show every new pose sheet before integrating).
4. Add `optionASheet.ts` (load, recolor, number, mirror cache) and `optionAFrameTimeline.ts` (§4, computed from timelines).
5. Swap `stadiumStageController.ts` striker/keeper rendering to Option A behind one constant; keep the cutout rig until OA-1..7 pass.
6. Tests for OA-1..OA-7; update `.agent/sessionHandoff.md` and `.agent/implementationPhases.md` at the end of that session.

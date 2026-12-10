# PB04 Spec: 64-Bit Hi-Bit Stage (640×360), Real Art Pipeline & 18 Goal/Miss Animations

| Attribute | Value |
| --- | --- |
| Scope | `PB04` design authority: hi-bit art direction at **640×360**, real PNG asset manifest and production pipeline, `fitStage` policy, camera/game-feel system, storyboards for all 18 `GoalAnimationId`s, browser visual QA (`B-1`…`B-8`) |
| Status | Draft v1.0 (10 December 2026). **Extends and partly supersedes** `docs/design-system.md` §4 (supersession list in §0.3). `.agent/` wins on any conflict. |
| Inputs | User browser review of the PB01/PB02 stage (rejected as "not 64-bit"); user style reference image (diagonal light-shaft pixel illustration); `.agent/PRD.md` §3, §4.2, §7; `src/contracts/game.ts`; PM-locked coordinate system (restated in §1) |
| Skills applied | `codixel` (reference → pixelate → rig pipeline, hue-shifted ramps, banded dither, selout + rim, edge checks, preview-first gate), `pixelcore` (planes, palette budget, emissives, whole-pixel motion, seeded variation), `game-feel` (trauma² shake, hit-stop on real time, tiers, flash limit), `camera-systems` (frame-rate-independent follow, look-ahead, clamp the view, hard-cut + reset), `game-development/2d-games` (atlases, anticipation/follow-through, guest-viewport teardown), `pixijs` v8 API names checked against `node_modules/pixi.js` **8.23.0** |
| Language | English. All stage copy in English. |
| Deliverable boundary | Design spec only. No `src/`, `tests/`, `.agent/` or asset files were changed. Every asset in §3 is **not yet produced**. |

### Verification log (what was actually run, and what was not)

| Check | Method | Result |
| --- | --- | --- |
| 640×360 fit on the 12 reference viewports | Node script, same stage-box model as design-system §4.2 | Integer-only puts every phone ≤412 px wide at **N=1 → 213–244 CSS px wide (55–59%)**. That is a regression from 320×180 (82–89%). See §4.1 and decision **D-1**. |
| 6-tone hue-shifted ramps | `codixel` `P.hueRampFrom(existingRamp, n, { shift: 28 })` | Ramps in §2.6. The default `shift: 60` pushed skin and coral highlights into yellow-green (`#D4D4A6`, `#CACA87`), so I used 28°. Hue drift printed per step. |
| Lit-turf / lit-snow values | Per-channel mix of gamma-encoded sRGB values (not linear light) of ramp step +1 with `floodlight_beam` step 3 `#FBD65D` at 12% | Values in §2.5 |
| Pixi v8 spritesheet per-frame anchor | Read `node_modules/pixi.js/lib/spritesheet/Spritesheet.{d.ts,mjs}` | Frame `anchor` maps to `Texture.defaultAnchor`, and `sourceSize`/`spriteSourceSize` trimming is supported. Different `sourceSize` per frame is allowed. |
| Pixi v8 render-to-texture | `RenderTexture.create(options)` and `renderer.render({ container, target })` present in the installed type definitions | Used in the §4.2 sketch. Not compiled. |
| Current `fitStage` | Read `src/engine/stage/fitStage.ts` | Integer-only `computeIntegerStageFit` with input-focus freeze. §4.2 extends it, without rewriting. |
| In-flight engineering files (`src/engine/stage/animationTimeline.ts`, `assetManifest.ts`, `cameraController.ts`, `tests/engine/cameraAndTimeline.test.ts`) | Read-only comparison. These files belong to the parallel engineering worker; this spec did not create or edit them. | 11 mismatches, listed in §10 as PM decisions |
| Browser render of any of this | Not run | **Not verified.** No PB04 art or code exists yet. `B-1`…`B-8` (§8) must be run in a real browser before PB04 is `done`. |
| Rejected screenshot analysis | Visual read of the user's screenshot | Findings in §0.1. Measured by eye, not by pixel sampling. |

---

## 0. Decisions, supersessions & change requests

### 0.1 What the user rejected, and the rule that fixes each defect

| Defect seen in the PB02 screenshot | Root cause | Fix (where) |
| --- | --- | --- |
| Figures read as 8-bit boxes | 44 px figures assembled from `fillRect` rectangles: no anatomy, no clusters, no selout, 2–3 tones per material | Real authored sprites at **96 px** tall in a 96×112 cell, with 5–6-tone ramps, selout, rim light, and face/hair/fold recipes (§2.3). `fillRect` actors are banned (§2.8). |
| Whole stage looks chunky on desktop | 320×180 upscaled ×4–×6 | 640×360 logical (§1), scaled by the policy in §4 |
| Keeper clipped into net/posts | Keeper anchor 2 px from the front post, plus no goal layer split | Keeper anchor (500,300), 32 px in front of the post, with a ≥10 px body clearance rule. Goal split into `goal_back` / `goal_front` layers with explicit z rules (§1.4). |
| Two huge flat white light blobs on the snow | Winter stripes sat on snow steps 3/4, and the +1 "pool" pushed them to near-white `#F2F7F7` across dithered ellipses. Coverage was about 40% of the pitch. | Stripes drop one step, lit areas are capped at +1 step with a warm tint, the top step is reserved for glints (≤3% of pitch pixels), and pools become **diagonal parallelogram shafts** with one hard edge (§2.5) |
| Vertical mowing stripes fight the oblique goal | Stripes drawn orthographic, goal drawn oblique | Stripes run parallel to the goal line along the depth axis (§1.3) |

### 0.2 Decisions requiring PM/user confirmation

| ID | Decision | Recommendation | Why it needs sign-off |
| --- | --- | --- | --- |
| **D-1** | Scaling on phones/tablets where integer N under-fills | **Hybrid:** integer N everywhere it fills ≥85% of the box or DPR < 2. Otherwise use **sharp-bilinear** (nearest ×K pre-scale, then one browser bilinear downsample). §4. | Amends design-system §4.2 "integer only, never fractional" and touches PRD F02 "no blur". Under sharp mode, each art-pixel edge carries at most a 1-device-pixel blend band (≤0.5 CSS px at DPR ≥2). Integer-only means a 55–59%-wide stage on most phones. |
| **D-2** | Background format | **Layered plane strips** per theme (§3.2). The single `matchday-bg.png` / `christmas-bg.png` become the composite review master and loading poster. | The PM brief named one PNG, but one flat PNG removes the P0–P3 parallax that the Half Field pan depends on. |
| **D-3** | `inside_box_acrobatic_header_chip` | One canonical storyboard: the **diving header** (§7.6). The chip motif already lives in `half_field_center_circle_lob`. | The PRD allows "header **or** chip". A second sub-variant would double the art. |
| **D-4** | Christmas FX for `outside_box` (`supportsChristmasFx: true` in the contract, but the PRD defines nothing) | `net_snow_shake`: snow drops off the net roof at impact (§5.8) | It's a new effect that the PRD doesn't mention |
| **D-5** | Asset production route | Style frame first, then AI-assisted concept at 4× → codixel pixel-grid recovery → palette lock → hand pass → user preview approval (§3.4). Alternative: commission a pixel artist using §2 and §3 as the brief. | Cost, licensing and tool choice belong to the user. The `codixel` skill requires the user to approve a preview before any game file is made. |

### 0.3 Supersessions of `docs/design-system.md`

| design-system section | Superseded by |
| --- | --- |
| §4.2 320×180 resolution and the fit table | §1 and §4 (640×360 + D-1 policy) |
| §4.3 "integer only, never fractional" | §4.2 (hybrid, pending D-1) |
| §4.4 world 960×180, key positions, vertical stripes | §1 (PM-locked 1920×360 world), §1.3 stripes on the depth axis |
| §4.6 "Light pools: dithered ellipse +1 step" | §2.5 parallelogram shafts, +1 step cap, warm tint, coverage caps |
| §4.7 64×64 cell, 44 px figure, 3×5 digits | §2.3 and §3.3 (96×112 cell, 96 px figure, 5×7 digits) |
| §4.9 snow stripes on steps 3/4 | §2.5 (steps 2/3) |
| §5.3 shake ±3/±4 px | §5.4: ±6/±8 px in 640 units (the same physical amplitude) |

Everything else in design-system §4 stays in force: planes, Bayer matrix, banned list, flash safety, and the Christmas ramps except the snow stripe steps.

### 0.4 Contract change requests (engineering decides; `src/` not edited here)

| ID | Change | Reason |
| --- | --- | --- |
| CCR-1 | Add `impactAtMs: number` (and optionally `strikeAtMs`) to `GoalAnimationMetadata`, using the values in the §6 master table | The PB02 goal banner must enter on the stage impact frame. Right now nothing in the contract carries that time. |
| CCR-2 | `DEFAULT_STAGE_VIEWPORT_CONFIG` → `640×360`. Add `scaleMode: "integer" \| "sharp"` to `StageFitResult`. `maxDevicePixelRatio` stops driving the fit. | §4 |
| CCR-3 | Stage emits events `strike`, `impact`, `settled` (for example via an `onStageEvent` callback) | So the DOM banner, audio (PB05) and focus moves sync to the stage, not to timers |
| CCR-4 (optional) | Back-post offset `(+33, −22)` instead of `(+32, −22)` | A 3:2 stair is a clean pixel-art line. 32:22 (16:11) gives an irregular stair on every depth-axis line (posts, goal line, stripes, box lines). If it stays locked, draw those lines with pixel-perfect Bresenham and accept the irregular stair. |

---

## 1. Locked coordinate system (PM, shared with the engineering worker)

### 1.1 Viewport, world, bands

| Item | Value |
| --- | --- |
| Logical viewport | **640 × 360** |
| World (attacking half) | **1920 × 360**. Halfway line `worldX 192`, penalty-box edge `1660`, goal line `1796`. Default `cameraX 1280` shows world `1280..1920`. Camera range is `[0, 1280]`. |
| Screen ↔ world | `screenX = worldX − cameraX` (pitch plane, parallax 1.0). `y` is shared. |
| Bands | Sky/aurora `0..87` · roof & floodlight towers `0..118` · upper/lower stands & crowd `88..165` · perimeter LED boards `166..187` · pitch `188..359` (far touchline `y 196`) |

### 1.2 Fixed actors (default camera 1280)

| Actor | Anchor | Notes |
| --- | --- | --- |
| Goal | Front post base **(532, 304)**, back post base **(564, 282)**, crossbar 108 px → front bar `y 196`, back bar `y 174` | Net box depth: back stanchions at **+40 px x** from each post base. Roof net slopes down 22 px to the back frame. |
| Goalkeeper | Feet **(500, 300)** | Ready-pose body silhouette ≤ ±20 px around x 500 (x 480..520), so ≥10 px clear of the post. Dives may overlap the frame visually (the keeper is on the field side, §1.4). |
| Striker | Feet **(268, 312)**, cell 96×112 | 96 px standing figure (§2.3) |
| Ball | **(292, 308)**, 12×12 drawn in a 16×16 cell | Centre anchor |

### 1.3 Derived geometry used by every storyboard

- **Depth axis** `d = (32, −22)` per goal width (7.32 m). Every across-pitch line (goal line, six-yard box, box edge, halfway line, mowing stripes) runs parallel to `d`. Touchlines are horizontal.
- **Goal-mouth coordinates.** `M(u, v) = (532 + 32u, 304 − 22u − 108v)` at camera 1280, with `u` 0 = near post → 1 = far post and `v` 0 = ground → 1 = crossbar. Ground point `G(u) = M(u, 0)`. Back-net point `B(u, v) = (572 + 32u, 304 − 22u − 86v)`.
- **Goal line as a function of y** (use this, not a constant, for crossing tests): `goalLineScreenX(y) = 532 + (304 − y) · 32/22`. It reads ≈ `516` at `y 315`. The locked `worldX 1796` is the line's x on the striker lane (y ≈ 315). Box edge `1660` and halfway `192` are read on the same lane and run parallel.
- **Horizontal scale (deliberate stylization).** The near-goal zone uses ≈ **8.2 px/m** (box depth 136 px = 16.5 m). The default striker spot (world 1548) is ≈30 m out. The halfway line (1604 px from goal) is about 3.7× its real distance at that scale. The midfield is a fast-pan corridor, not a measured pitch. Storyboards quote screen/world px, never metres.
- **Mowing stripes** are 40 px wide (measured along x), alternating two ramp steps, parallel to `d`, constant across the 1920 world.

### 1.4 Layer & z-order rules (P5 actor plane)

Back to front:

1. `goal_back`: back post, back crossbar, back stanchions, back net, roof net, far side net
2. **ball while `inside the goal`** (ball ground point past `goalLineScreenX(y)`)
3. `goal_front`: front post, front crossbar, near side net
4. **keeper** (always on the field side of the line)
5. striker / ball on the field, y-sorted by feet / ground point
6. P6 light, P7 near FX

This removes the screenshot's clipping: the keeper never sorts behind the frame, and a scored ball always sits behind the near side-net mesh.

---

## 2. Hi-bit art direction (the "64-bit" standard)

### 2.1 The target, in one paragraph

The user's reference image defines the bar. It shows a fine pixel grid in which every material has 5–6 hue-shifted tones laid out as **large deliberate clusters**. A single crisp **diagonal light shaft** has one razor edge and lifts what it touches by about one value step; it never bleaches it. Selective outlines stay inside the sprite's own ramp, and anatomy reads at 1× (eyes, hair clumps, fabric folds, knees). The floor carries a crisp, darkened mirror reflection. Our stage adopts those rules, adapted to a night stadium at 640×360. The difference in scale is real: the reference figure is about 250 px tall and ours is 96 px, so faces get 1–2 px features. Detail must come from **cluster quality**, not pixel count.

### 2.2 Craft standards (all art, both themes)

| Rule | Standard | Check |
| --- | --- | --- |
| Ramps | 5–6 tones per material, hue-shifted (shadows → blue/violet, highlights → warm), saturation peaks mid-ramp, highlights well short of white on mid-tone materials | §2.6 values; `B-5` |
| Clusters | Tone areas ≥ 3 px in every direction except deliberate 1 px lines (hair strands, folds, seams). No pillow shading. Each tone patch traces to a named cause (form, fold, cast shadow, rim). | `P.edgeCheck`, review |
| Lines | 1 px lines pixel-perfect (no L-corners), fixed colour one ramp step darker than surroundings | `P.pixelPerfect` |
| Outlines | Selective outline on actors only: lit side = mid ramp step, shadow side = darkest step, **never pure black**. World art has no outlines. | `P.selout(P.rimLight(buf, ramp), lit, shade, { dir: [-1, -1] })` |
| Key light | Upper-left floodlight. Lit planes face top-left, cast shadow falls bottom-right. | One-light review |
| Rim light | 1 px on the right/back edge from the right tower, in ramp step n−2 | Rim on own edge pixels (codixel check) |
| Dither | 4×4 Bayer **only** in ≤2 px strips at band boundaries (shaft falloff edge, sky bands, aurora edges, knee/thigh terminator inside a shaft). Never across flat fields. | `B-4` |
| Alpha | Sprites are 1-bit alpha (0 or 255). The only semi-transparency is additive P6 beams and see-through FX smoke/snow puffs (≤3 alpha steps). | `B-5` |
| Texel density | 1 art px = 1 logical px for everything on the stage. No sprite `scale` other than ±1. The final present pass (§4) is the only scaling. | `B-1` |

### 2.3 Character standard: 96×112 cell, 96 px figure

| Part | Striker (keeper same unless noted) |
| --- | --- |
| Height & proportion | **96 px** standing (keeper **98 px**), feet at cell y 108, crown at y 12. 6.5 heads; head 15×16 px including hair. Heroic stylization: the figure is ≈0.9× the 108 px crossbar (real ≈0.74×). |
| Face (3/4 right-facing) | Eye: 1×2 px iris in `hair_dark` step 0 + 1 px catch-light on the lit side. Brow: 3 px line, one step darker than hair base. Nose: 1 px shadow on the shadow side + 1 px lit tip. Mouth: 2–3 px in skin step 1 (open 2×2 for effort/celebrate). Ear: 2×3 px, skin steps 2/3. Jaw: 1 px shadow line in skin step 1. |
| Hair | 3–4 named clumps with 1 px strand lines, highlight band (hair step 3) on top-left clumps, rim (hair step 4) on the back-right edge, 1–2 px fringe tips breaking the silhouette |
| Neck & collar | Neck 4 px wide in skin step 1 (shadowed by the jaw). Crew or V collar with 1 px trim in kit secondary. |
| Jersey | 5–6-tone kit ramp. 3 fold lines (shoulder → opposite hip diagonals) one step darker, sleeve hem 1 px, crest zone 3×3 px **abstract shape only** (no club crest). Back number **5×7 px digits**, two digits + 1 px gap = 11×7. Front chest number 3×5 px. Numbers are a separate layer (mirroring). |
| Arms & hands | Upper arm 5 px, forearm 4 px. Hands 3×4 px clusters with a 1 px thumb. Keeper gloves 5×5 px in `keeper_gloves`, cuff 1 px. |
| Shorts | 1 fold line, 1 px side stripe, hem shadow 1 px |
| Legs | Thigh 6 px, calf 5 px, knee read as a 1 px terminator shift (plus a 2 px Bayer strip when a light shaft crosses it) |
| Socks & boots | Sock band stripe 2 px, shin-pad bulge 1 px. Boots 7 px long, 1 px lace highlight, sole line in `boots_dark` step 0 |
| Silhouette | Gap between arms and torso ≥ 2 px in idle (negative space reads at 1×). No 1 px nubs (`P.edgeCheck`). |
| Colours per sprite | 24–48 (`P.colorCount`, no colour over 50% of the sprite) |
| Contact shadow | Flat ellipse 2 px tall in turf/snow step 0, stance width + 2 px. Shrinks 2 px per 8 px of root height (drawn frames). |
| Wet reflection (Night only) | Mirrored actor (`scale.y = −1`) through a reflection LUT (each colour → turf step 1/2 blend), max 14 px tall, 2 px Bayer fade at the bottom. Crisp, not row-striped. Off in Winter and under Reduce motion. |

### 2.4 Stadium standard (backgrounds)

| Plane | Content standard |
| --- | --- |
| P0 sky (0..87) | 5 flat bands of `night_sky`, 2 px Bayer strips between them. ≤ 30 single-pixel stars in clusters of 1–3 (seeded). Winter: aurora curtain y 4..48, columns shift 1 px per 250 ms. |
| P1 roof & towers (0..118) | Roof truss silhouette in `stand_concrete` 0–2. Lattice towers with 1 px diagonal bracing. Lamp heads 28×14 px of 4×2 emissive lamps (`floodlight_beam` 3–4 cores, step 1 housings). Fairy lights (Winter) along the roof edge every 6 px. |
| P2 stands (88..165) | Two tiers with a concourse gap. Crowd as **seeded clusters**: head 3×3 + shoulders 5×2 per fan, 30% detail / 70% calm, no stamped repeats. Home colours `crowd_home_coral`, away/neutral `crowd_cool`. Two crowd states (calm / arms-up) for celebrations. Stairway aisles every 96–140 px (irregular). |
| P3 boards (166..187) | Casing in `board_casing`. Face `led_board_off`. LED text drawn at runtime (bitmap pixel font, cap 7 px). Boards glow a 1 px strip onto the pitch edge at y 188. |
| P4 pitch (188..359) | Stripes parallel to `d` (§1.3). Chalk lines 1 px (2 px at the nearside y > 330), `pitch_line_chalk`. Box, six-yard box, D, penalty spot, halfway line, centre circle (sheared ellipse). Baked world-fixed **lit footprints** (§2.5). Subtle low-frequency turf variation from `P.fbm` on areas > 16 px only. Winter: snow on the pitch, darker trampled goalmouth patch showing turf steps 1–2, boot-print trails seeded. |

### 2.5 Light: diagonal shafts instead of blobs

1. **Footprints are parallelograms on the ground**, baked into `p4-pitch.png` at **world-fixed** positions (parallax 1.0), so they stay correct under every camera. The lit edge (toward the lamp) is a **hard** edge. The falloff edge carries a **2 px Bayer strip**. Ellipses and radial falloff are banned.
2. **Lift cap.** A lit pixel = its base step **+1**, warm-tinted 12% toward `#FBD65D`. A lit pixel is never +2, and lit areas never use the ramp's top step.
3. **Top step reserved** for glints (mowing crest every 3rd stripe edge, ball/post specular, footprint rims, snow sparkle). ≤ 3% of pitch pixels.
4. **Coverage caps.** Key shaft ≤ 16% of the default-frame pitch area. All lit footprints visible in one frame ≤ 24%.
5. **Default-frame placement (camera 1280).** Key shaft from the left lamp, footprint top edge `y 232, x 168..300`, bottom edge `y 359, x 232..372` (≈15.7% of the pitch). It lights the striker and ball like the reference lights the figure's legs. Fill shaft from the right lamp near the goal: top `y 214, x 470..540`, bottom `y 300, x 430..500` (≈5.5%). It catches the keeper's edge and rim-lights the posts. Midfield gets two more world-fixed footprints for the pan (world x 300..460 and 820..980).
6. **In-air beams (P6)** are screen-space trapezoids from the lamp heads to the top of each footprint, 3 bands at alpha 0.06 / 0.10 / 0.14, `blendMode = "add"`, clipped at the footprint top edge. They show **only when `cameraX === 1280`**. They fade out in 3 held steps (150 ms) when the camera leaves, hide instantly on a cut, and fade back in after settle. (Lamp heads move at parallax 0.25 and footprints at 1.0, so a beam is only geometrically true at the default framing.)
7. **Actor shaft lighting (should-have).** A palette-LUT filter on the actor container swaps actor pixels inside the footprint mask to their +1 ramp step, with a 2 px Bayer terminator. This gives the reference's "light across the legs" look. Fallback if the filter misses the PB04 budget: baked key light + rim only.

| Surface | Base stripes (steps) | Lit (+1, warm 12%) | Top step (glints only) |
| --- | --- | --- | --- |
| Night turf `turf` | 2 `#206437` / 3 `#2A8331` | `#438D36` / `#62A141` | 5 `#79AD52` |
| Winter snow `xmas_snow_pitch` | **2 `#7599BD` / 3 `#9EC2D1`** (was 3/4) | `#A9C4C3` / `#D0DFD2` | 5 `#F2F7F7` |

### 2.6 Actor ramps (6-tone hi-bit, generated)

Generated with `P.hueRampFrom(<design-system §4.8 ramp>, n, { shift: 28 })`. They replace the §4.8 actor ramps. World ramps (§4.8 / §4.9) are unchanged except the snow stripe steps.

| Ramp | n | Shadow → highlight | Hue drift |
| --- | :---: | --- | --- |
| `skin_tone_a` (placeholder) | 6 | `#894D51` `#AB5E53` `#BF8368` `#CCA885` `#D4C5A6` `#DEDBC4` | 356°→8°→19°→30°→40°→53° |
| `skin_tone_b` (placeholder) | 6 | `#543135` `#6F3F3A` `#8D5641` `#A6764D` `#B09668` `#B7AE85` | 353°→6°→17°→28°→38°→49° |
| `skin_tone_c` (placeholder) | 6 | `#25181A` `#3A2322` `#51332A` `#654935` `#756144` `#837954` | 351°→3°→14°→25°→36°→47° |
| `striker_kit_coral` (placeholder) | 6 | `#391925` `#61242F` `#8E2A2A` `#B64E35` `#C3835B` `#CAAD87` | 338°→349°→0°→12°→23°→34° |
| `keeper_kit_teal` | 6 | `#142129` `#21454D` `#2A7575` `#379986` `#4EB38D` `#77BB94` | 203°→191°→180°→168°→157°→146° |
| `hair_dark` | 5 | `#110E0E` `#1F1917` `#2D2520` `#38342B` `#444237` | 0°→15°→23°→42°→51° |
| `striker_shorts_navy` | 5 | `#0F0F19` `#1A1A32` `#222C4E` `#324862` `#446574` | 240°→240°→226°→213°→199° |
| `keeper_gloves` | 4 | `#78433B` `#B17241` `#C8B069` `#D0D09F` | 8°→26°→45°→60° |
| `boots_dark` | 4 | `#0C0C0D` `#1A1B21` `#2A2D33` `#3B4244` | 240°→231°→220°→193° |
| `ball_classic` | 5 | `#5A5A68` `#7A7F91` `#A0A9B3` `#C9D0D2` `#F1F3F3` | 240°→227°→212°→193°→180° |

Winter ball stays `xmas_hivis_ball` (design-system §4.9) with its mandatory `#9C2B0C` selout.

### 2.7 Palette budget (recomputed)

| Group | Budget | Notes |
| --- | --- | --- |
| World, Theme A (P0–P4 + lit variants) | ≤ 96 | §4.8 world ramps (≈62) + lit-tint variants + crowd accents |
| World, Theme B (replaces A's world, not added) | ≤ 112 | §4.9 + lit snow + fairy emissives |
| Actors (striker, keeper, ball, goal, number ink, net) | ≤ 64 | §2.6 ramps = 51, + `goal_frame_white` 4 + `goal_net` 3 + `jersey_number_ink` 3 = 61 |
| FX (tier colours, blaze, comet, snow, fireworks) | ≤ 40 | Reuses tier hexes (design-system §2.4) |
| **Per-theme scene total** | **≤ 216** | Under pixelcore's 256 ceiling, with headroom for PB07 skins via palette swap |

Every PNG must quantize to the manifest palette (`B-5`). Any new ramp is generated with `P.hueRamp`/`P.hueRampFrom` and added here.

### 2.8 Banned on the stage (additions to design-system §4.11)

`fillRect`/`Graphics` rectangles as characters, goal, or ball · ellipse or radial light pools · lit values above +1 step · white or near-white floods · semi-transparent sprite edges (halo) · AI-generated "pixel art" placed without grid recovery and palette lock · real crests, sponsor marks, real stadium likeness, or trademarked seasonal characters (no red-nosed reindeer).

---

## 3. Real asset manifest & production pipeline

### 3.1 Manifest (`public/art/`)

Status of every row: **not yet produced**. All PNGs are RGBA 8-bit, non-interlaced, `nearest` sampling, with no colour profile chunk (strip `iCCP`/`gAMA` so browsers don't colour-shift).

| Path | Size (px) | Content | Runtime use |
| --- | --- | --- | --- |
| `stadiums/matchday-bg.png` | 640×360 | Composite of P0–P4 at camera 1280, **no goal, no actors, no ball, no in-air beams**, horizon at `y 188` | Art-review master, loading poster, `B-*` reference. Not used for parallax (D-2). |
| `stadiums/christmas-bg.png` | 640×360 | Winter composite: snowy pitch with visible mowing pattern, fairy lights, pine trees at stand corners, subtle aurora. No flat white areas. | Same |
| `stadiums/matchday/p0-sky.png` | 640×88 | Night sky bands + stars | P0, parallax 0 |
| `stadiums/matchday/p1-towers.png` | 960×119 | Roof truss + 4 floodlight towers (lamp heads at default-frame screen x ≈ 18–46 and 594–622, y 22–36), transparent elsewhere | P1, parallax 0.25 |
| `stadiums/matchday/p2-stands.png` | 1280×156 | Two stacked states (calm `y 0..77`, arms-up `y 78..155`) of the y 88..165 band | P2, parallax 0.5 |
| `stadiums/matchday/p3-boards.png` | 1728×22 | Board casings + dark faces (text at runtime) | P3, parallax 0.85 |
| `stadiums/matchday/p4-pitch.png` | 1920×172 | Pitch y 188..359 with stripes on `d`, all chalk lines, baked lit footprints (§2.5) | P4, parallax 1.0 |
| `stadiums/matchday/p6-beams.png` | 640×360 | 3-band in-air beam trapezoids, additive, screen-space | P6, shown only at camera 1280 |
| `stadiums/christmas/*` | same set | Winter versions, plus `p0-aurora.png` 640×96 (two 640×48 states: base, +1 step) | Theme swap |
| `sprites/striker.png` + `.json` | packed atlas | §3.3 striker frames | P5 |
| `sprites/keeper.png` + `.json` | packed atlas | §3.3 keeper frames | P5 |
| `sprites/ball.png` + `.json` | 16×16 cells | §3.3 ball frames (classic + hi-vis via palette-swapped second strip) | P5 |
| `sprites/goal.png` + `.json` | `goal_back`, `goal_front`, `goal_front_xmas` (candy-cane posts) | Frame only. The **net is a runtime lattice** (§5.6). | P5 |
| `sprites/fx.png` + `.json` | mixed cells | Snow puff, post spark, aura rings, lightning strands, firework sparks, sleigh silhouette, static reduced-motion bursts per tier, impact-frame silhouettes are generated at runtime (not in the atlas) | P7 |

Atlas format: Pixi v8 `SpritesheetData` (TexturePacker "hash" JSON). Frame names are `<actor>/<pose>_<nn>`. Animations are listed in `animations`. The power-of-two atlas limit is 2048×2048 per page.

### 3.2 Why layered strips (D-2)

Strip width = `640 + ceil(1280 × parallax)`, so the strip exactly covers camera 0..1280: P0 640 · P1 960 · P2 1280 · P3 1728 · P4 1920. Height = band height. Each plane offset = `−Math.round(cameraX × parallax)`, so the planes move rigidly and stay aligned. A single 640×360 or 1920×360 bitmap cannot parallax. The Half Field pan would then slide the stands at pitch speed and read flat.

### 3.3 Sprite frame catalogue

The PM's 10 key poses are the **PB04 MVP set (bold)**. The remaining frames are needed by the 18 storyboards in §7. "×n" = drawn frames.

**Striker.** `sourceSize` 96×112, anchor (48,108) → `{ x: 0.5, y: 0.9643 }`. Frames marked † use an **acrobatic cell** `sourceSize` 128×128 with anchor (64,124) → `{ x: 0.5, y: 0.96875 }`. Trimmed frames are fine (Pixi keeps `orig` = `sourceSize`).

| Pose | Frames | Used by |
| --- | :---: | --- |
| **`idle_1`, `idle_2`** | 2 | All (breathing loop, 2 fps) |
| `run` | ×4 | Run-ups, walk-in, rebound, celebrations |
| **`windup`** | 1 (+`windup_hold` variant with a deeper lean for Screamer anticipation) | All shots |
| **`strike`** (laces contact) | 1 + `strike_follow` ×1 | Drives, curlers, knuckle, thunderbastard, misses |
| `sidefoot` | 1 | Tap-ins, penalty finesse |
| `chest_control` | 1 | Edge half-volley |
| `volley` | 1 | Edge half-volley |
| `trivela` | 1 | Banana trivela |
| `rabona` | ×2 (crossed windup, contact with head turned away) | No-look rabona |
| `lean_back` | 1 | Skied over the bar |
| `header_dive` † | ×2 (launch, horizontal contact) | Acrobatic header |
| **`acrobatic`** † | ×3 (takeoff, inverted contact, landing on back) | Bicycle/scorpion |
| `aura_charge` | 1 (crouched power pose; FX added at runtime) | Meteor strike |
| **`celebrate`** † | ×2 (arms-out run, knee-slide fist / arms raised) | All goals |
| `dejected` | 1 (hands on head) | All misses |

**Keeper.** `sourceSize` 128×112, anchor (64,108) → `{ x: 0.5, y: 0.9643 }`.

| Pose | Frames | Used by |
| --- | :---: | --- |
| **`ready`** | ×2 (bounce on toes) | Idle, all |
| `set` | 1 (crouched, weight forward) | All shots |
| **`dive_low`** | ×2 (launch, full stretch at ground) | Near-post, finesse, rebound, walk-in smother |
| **`dive_high`** | ×2 (launch, full stretch toward the top corner; fingertips end ≤ 2 px above the crossbar line) | Curlers, knuckle, screamers, half field |
| **`save`** | 1 (fingertip contact, wrist bent) | Fingertip save |
| `parry` | 1 (two-hand punch-away) | Rebound poach |
| `rush` | ×2 (sprinting out) | Walk-in, center-circle lob (backpedal = reversed) |
| `beaten` | 1 (on the ground, head turned to the net) | All goals |
| `recover` | 1 (kneeling up) | Misses |

**Ball** (16×16 cells, centre anchor): `roll_0…7` (8 drawn rotations at 45°) · `squash_h` (14×10) · `squash_v` (10×14) · `depth_10`, `depth_8`, `depth_6` (smaller drawn balls for the skied miss only) · `knuckle_a`, `knuckle_b` (seam-on, seam-off). Classic and hi-vis are palette swaps of the same frames.

**Total drawn frames:** striker ≈ 28 · keeper ≈ 14 · ball 15 (×2 palettes) · goal 3 · FX ≈ 30. PB06 later splits the striker body into rig layers. PB04 sheets are authored so `jersey_number` and `head_mascot` sockets (`neck`, `numberBack`, `numberFront`, `footL/R`, `ball`) are recorded per frame in the JSON now (design-system §4.7 metadata, scaled to the 96 cell).

### 3.4 Production pipeline (D-5)

Follows the `codixel` method: start from an image, pixelate, rig, animate, and show each step. Nothing enters `public/art/` until the user approves a preview.

| Step | What | Tooling / rule |
| --- | --- | --- |
| 0. Style frame | One 640×360 composite mock (bg + striker idle + keeper ready + goal + ball + key shaft) in both themes, put next to the user's reference image on one `P.sheet` | **User approval gate #1.** The user's reference is a **style target only**. It looks like third-party art, so never trace, sample or palette-pick from it. |
| 1. Concept at 4× | Generate or paint at exactly 4× target (bg strips 2560×352 / 3840×688 etc.; character poses 384×448 on flat `#FF00FF`) as **flat cel-shaded illustration**, not "pixel art" | Prompts in §3.5. Same character sheet + seed for every pose. |
| 2. Background removal | `P.removeBg(buf, { color: magenta, tol: 48, erode: 1 })` **before** downscaling, so no magenta/halo survives | Halo check `B-5` |
| 3. Pixel-grid recovery | If the source is painted: `P.quantize` at full size → `P.resize(buf, w, { mode: true })` to 1×, which keeps eyes as pixels instead of grey smears. If the source is fake pixel art: detect the effective pixel pitch (edge-run histogram), then sample cell centres. **Never** bilinear-downscale. | |
| 4. Palette lock | `P.quantize(buf, n, { palette: <§2.6 + world ramps>, dither: true })` → `P.cleanup({ tol: 20 })` → `P.smoothEdge` | Off-palette count must be 0 |
| 5. Hand pass | Eyes, brows, hair strands (`P.pixelPerfect`), folds, number layer, contact points. Then `P.selout(P.rimLight(buf, ramp), lit, shade)`. | Review at 1× and 4× |
| 6. Rig & animate | `P.Rig` on the **full-size** image, then pixelize each frame with the **first frame's palette** (codixel consistency rule). Numbered frame sheet + GIF. | **User approval gate #2** per actor |
| 7. Automated checks | `P.edgeCheck` = 0 nubs/strips/holes · `P.colorCount` no colour > 50% · palette conformity script · alpha ∈ {0,255} | `B-2`, `B-5` |
| 8. Pack | `P.pack(frames)` → PNG + Pixi JSON (`frames[*].sourceSize`, `spriteSourceSize`, `anchor`, sockets) | Engineering loads via `Assets` |
| 9. Commit | Only on explicit user instruction (`.agent/rules.md` §8) | |

**Engineering is not blocked.** Until approved art lands, the engine may use **greybox sprites at the exact cell sizes and anchors**, labelled `PLACEHOLDER_ART` in their filenames. These are never shipped and never `fillRect` characters drawn in code.

### 3.5 Prompt guidelines (for whichever image tool the user approves)

**Shared positive suffix:** `flat cel-shaded illustration, hard clean edges, 5–6 tones per material, hue-shifted shadows (cool blue-violet) and highlights (warm yellow), one key light from the upper left, limited palette, no gradients, no texture noise, crisp`

**Shared negative:** `photorealistic, 3D render, blur, bloom, soft glow, lens flare, gradient sky, film grain, noise, vignette, anti-aliased fuzzy edges, text, letters, numbers, logos, crests, sponsor marks, watermark, signature, real stadium, real club kit, white oval light spots, pixel art`

(The negative "pixel art" is intentional: a painted source pixelates cleanly, while fake pixel art breaks the grid.)

| Asset | Prompt body |
| --- | --- |
| Matchday background (4×) | `Side-on elevated broadcast view of a fictional night football stadium, attacking half, no goal and no people on the pitch. Pitch top edge exactly at 52% of image height. Two-tier stands packed with a generic crowd in coral and cool blue-grey, steel roof truss, lattice floodlight towers at far left and far right with warm lamp heads. Two crisp diagonal light shafts from the upper-left tower falling across the pitch as sharp-edged parallelograms with one hard edge. Dark navy night sky with a few stars. Blank dark advertising boards. Mowing stripes parallel to a slanted goal line.` |
| Christmas background (4×) | Matchday prompt + `light blue-grey snow covering the pitch with the mowing pattern still visible, darker trampled patch near the goalmouth, warm fairy-light strings in gold, crimson, pine green and frost blue along the roof edge and board tops, small pine trees at the stand corners, faint green-to-violet aurora curtain high in the sky. Snow never pure white.` |
| Striker pose (4×, 384×448) | `Full-body fictional adult footballer, 3/4 view facing right, athletic, 6.5 heads tall, short dark hair in clear clumps, plain coral-red jersey with blank number area, navy shorts, coral socks with one stripe, dark boots, pose: <pose description from §3.3>, centred on flat magenta #FF00FF background, feet at 96% of image height, no ground shadow, thin warm rim light on the right edge.` |
| Keeper pose (4×, 512×448) | Same, with `teal long-sleeved goalkeeper kit, orange-gold gloves, pose: <pose>`. Dive poses keep fingertips inside the canvas. |

Licensing: confirm that the chosen tool's terms allow commercial use of its output, and record the tool, model and date beside each source file in `art-src/` (outside `public/`).

---

## 4. `fitStage` for 640×360

### 4.1 The numbers (computed, D-1)

Stage box model from design-system §4.2. `s` = largest real scale that fits. "Mode" = recommended policy.

| Viewport @ DPR | Box (CSS) | Integer-only: N → CSS (width used) | `s` (device px per art px) | **Recommended mode → CSS size** |
| --- | --- | --- | :---: | --- |
| 360×780 Android @3 | 360×265 | ×1 → 213×120 (59%) | 1.69 | **sharp K=2 → 360×203** |
| 360×800 Android @2 | 360×272 | ×1 → 320×180 (89%) | 1.13 | integer ×1 → 320×180 |
| 390×844 iPhone @3 | 390×287 | ×1 → 213×120 (55%) | 1.83 | **sharp K=2 → 390×219** |
| 412×915 Pixel @2.625 | 412×311 | ×1 → 244×137 (59%) | 1.69 | **sharp K=2 → 412×232** |
| 430×932 iPhone Max @3 | 430×317 | ×2 → 427×240 (99%) | 2.02 | integer ×2 → 427×240 |
| 768×1024 iPad @2 | 720×461 | ×2 → 640×360 (89%) | 2.25 | integer ×2 → 640×360 |
| 1024×768 iPad landscape @2 | 592×656 | ×1 → 320×180 (54%) | 1.85 | **sharp K=2 → 592×333** |
| 1280×720 laptop @1 | 848×608 | ×1 → 640×360 (75%) | 1.32 | integer ×1 (DPR 1 never sharp) |
| 1366×768 laptop @1 | 934×656 | ×1 → 640×360 (69%) | 1.46 | integer ×1 |
| 1440×900 MacBook @2 | 948×788 | ×2 → 640×360 (68%) | 2.96 | **sharp K=3 → 948×533** |
| 1920×1080 @1 | 1428×968 | ×2 → 1280×720 (90%) | 2.23 | integer ×2 |
| 2560×1440 @1 | 2068×1328 | ×3 → 1920×1080 (93%) | 3.23 | integer ×3 |

**Options considered:**

| Option | Result | Verdict |
| --- | --- | --- |
| A. Integer only | Phones ≤412 px get a 55–59%-wide stage, smaller than the rejected 320×180 stage | Rejected: it undoes the purpose of PB04 on the primary platform |
| B. Fractional nearest | Art pixels alternate 1 and 2 device px wide, a pattern that **shimmers** during pans and shakes | Rejected |
| C. **Sharp-bilinear (recommended)** | Uniform art pixels. ≤1 device px blend band per pixel edge, used only at DPR ≥ 2, where it is ≤0.5 CSS px and below normal viewing acuity. DPR-1 screens stay integer. | Recommended, pending sign-off |
| D. Integer ×2 with a horizontal crop window | 540–585 logical px visible on phones, and the stage grows to 240 CSS px tall | Rejected: it crops the striker–goal composition and costs vertical budget |

### 4.2 Policy & sketch (for the engineering worker)

```ts
// Extends src/engine/stage/fitStage.ts. Pure; unit-testable with the §4.1 table.
export type StageScaleMode = "integer" | "sharp";
const LW = 640, LH = 360, SHARP_MIN_DPR = 2, INTEGER_MIN_FILL = 0.85;

export function computeStageFit(boxW: number, boxH: number, dpr: number) {
  const bw = boxW * dpr, bh = boxH * dpr;
  const s = Math.min(bw / LW, bh / LH);           // exact fit, device px per art px
  const n = Math.max(1, Math.floor(s));
  const mode: StageScaleMode = dpr >= SHARP_MIN_DPR && s > 1 && n / s < INTEGER_MIN_FILL ? "sharp" : "integer";
  const k = mode === "sharp" ? Math.ceil(s) : n;  // nearest pre-scale factor
  const devW = mode === "sharp" ? Math.floor(LW * s) : LW * n;
  const devH = mode === "sharp" ? Math.floor(LH * s) : LH * n;
  return { mode, k, backbufferW: mode === "sharp" ? LW * k : LW, backbufferH: mode === "sharp" ? LH * k : LH,
           cssW: devW / dpr, cssH: devH / dpr,
           marginLeftCss: Math.round((bw - devW) / 2) / dpr, marginTopCss: Math.round((bh - devH) / 2) / dpr };
}
```

- **Integer mode:** unchanged from today. Canvas back buffer 640×360, CSS `image-rendering: pixelated`.
- **Sharp mode:** render the scene **at 1×** into `RenderTexture.create({ width: 640, height: 360 })` (nearest), then draw one present sprite scaled by `k` (nearest) into a canvas back buffer of `640k × 360k`. CSS sizes it to `cssW × cssH` with `image-rendering: auto` (one bilinear downsample by the browser). Rendering the scene at 1× first means `Graphics`/`Text` can never rasterize finer than the art grid. Call `renderer.resize` when the mode or `k` changes.
- Keep existing behaviour: re-run on shell `ResizeObserver` + DPR `matchMedia`, **freeze while a text input is focused**, never use `visualViewport`.
- Shake and camera offsets apply **inside** the 1× scene (whole logical px), never to the present sprite.

### 4.3 Mobile vertical budget (re-run against PB02)

| Case | PB02 assumed | With 640×360 | Result |
| --- | --- | --- | --- |
| 390×844, keyboard open (≈460 usable) | 40 + **180** + 8 + 142 + 8 + 52 + 8 = 438 | 40 + **219** + … = **477** (+17 over) | Allowed by PB02 §D5: the stage slides under the sticky HUD while answering, and the binding constraint HUD + prompt + input = 258 px still fits. At lock-in, `blur()` + `scrollTo(0)` restores the full stage for the goal. |
| 360×780 @3, keyboard open (≈410 usable) | +28 over (already scrolling) | stage 203 → **+51 over** | Same rule. Decorative while answering. |
| 390×844, keyboard closed | 734 ≤ 844 | **773 ≤ 844** | No scroll |

The PB02 banner size rule (D6) keeps working off `onFitChange` → `cssW`.

---

## 5. Animation system conventions (shared by all 18)

### 5.1 Clock

- Fixed **60 Hz simulation step** (accumulator), so a replay is identical on 60/120/144 Hz displays. 1 tick = 16.67 ms. All ms values in this spec are tick multiples, rounded.
- Pose frames hold **5 ticks (83 ms, 12 fps)** by default. Anticipation holds may be 6–8 ticks. An impact pose holds through its hit-stop.
- `durationMs` from `game.ts` is **wall time including hit-stops and slow-mo**. The beat tables in §7 sum exactly to it.
- `impactAtMs` (CCR-1) is **invariant across motion modes**. Reduced motion changes content inside beats, never beat boundaries. **Time-preservation rule:** any time that Reduce motion removes (hit-stop capped at 83 ms, impact frames, punch-in, shortened slow-mo) is turned into a held pose **in the same beat** when it falls before impact, and added to beat C when it falls after impact. Example: the bicycle kick strike (33 + 100 ms) becomes 83 ms of hit-stop + a 50 ms pose hold, so impact stays at 1133 ms.
- Each animation starts with a **0 ms broadcast cut** from the idle frame to its set-up (camera, striker, keeper, ball). Replays read naturally as cuts, and the cut resets camera smoothing (`camera-systems`: hard-cut + reset).

### 5.2 Beats

**A**nticipation → **S**trike → **F**light → **I**mpact / net → **C**elebration (or reaction for misses). Banner (PB02) enters at `impactAtMs`. Misses use the same beats, with I = save / woodwork / landing in the stand.

### 5.3 Ball model

- Ground point `g(t)` on the pitch plane + height `h(t)`. Screen y = `g.y − h`. Contact shadow at `g` (shrinks with `h`).
- Path types: `roll` (h = 0) · `drive` (straight `g`, `h` near-linear to target, ≤ +6 px bulge) · `curl` (`g` is a quadratic Bézier with control `c`, `h` arc) · `dip` (rises to apex, gravity ×2.5 after the drop point) · `lob` (parabola, apex `H`).
- Positions accumulate in floats and are **rounded on assignment**. Rotation frame advance every `max(1, round(6 − speed/250))` ticks (speed in px/s).
- 1 tick `squash_h`/`squash_v` on each contact.

### 5.4 Screen shake (`game-feel`)

- Trauma model: `shake = trauma² · strength`. Offset = `(round(8·shake·sin(1.7τ)), round(6·shake·sin(2.3τ)))` logical px, with `τ += realDt · 30`. Max **±8 × ±6 px** (= design-system ±4/±3 at 320).
- Decay **1.6 / s on real time**, so it keeps decaying through hit-stop. Hits add trauma (clamped to 1); they don't reset it. Snap the offset to 0 when trauma reaches 0.
- Applied to the scene root inside the 1× render, after the camera offset. The DOM never shakes.
- Peak px by trauma: 0.3 → 1/1 · 0.35 → 1/1 · 0.5 → 2/2 · 0.6 → 3/2 · 0.85 → 6/4 · 1.0 → 8/6.
- Player setting "Screen shake 0–100%" = `strength`. Reduce motion forces 0.

### 5.5 Hit-stop

- Freezes the **animation clock** (sim accumulator paused). Shake, DOM banner and audio keep running.
- One stop per distinct impact. An overlapping request extends the stop, and only the newest owner restores (`game-feel` pattern 2).
- Cap 150 ms. Reduce motion caps it at 83 ms.

### 5.6 Net lattice (runtime, pixel-honest)

- Nodes every 4 px on the back net, roof net and near side net. Each node is a damped spring `x'' = −k(x − x0) − c·x'`.
- Impact at `B(u,v)` pushes nodes within radius `R` by `A·(1 − dist/R)²` along +x (into the net), plus a `−0.3A` roof sag.
- Strands are drawn as **pixel-perfect 1 px lines between rounded node positions** in `goal_net`. Recompute only while |velocity| > 0.05 px/tick, then snap to rest.
- Presets below. Slow-mo divides the step `dt`.

| Preset | A (px) | R (px) | f (Hz) | ζ | Settles in |
| --- | :---: | :---: | :---: | :---: | --- |
| `soft` (tap-in) | 2 | 8 | 6 | 0.35 | ~300 ms |
| `firm` (inside box) | 4 | 10 | 6 | 0.3 | ~400 ms |
| `rip` (outside box) | 6 | 12 | 5 | 0.28 | ~500 ms |
| `blast` (screamer) | 9 | 16 | 4.5 | 0.25 | ~650 ms, + roof shake |
| `legend` (half field) | 12 | 20 | 4 | 0.22 | ~800 ms (real time, with slow-mo) |
| `brush` (fingertip roof touch) | 2 | 6 | 7 | 0.4 | ~200 ms |

### 5.7 Ball trails (banded, no alpha gradients)

| Tier | Trail | Spec |
| --- | --- | --- |
| `tap_in` | none | Roll frames only |
| `inside_box` | `chalk_streak` | 3 ghost samples every 2 ticks, 1 px line, `pitch_line_chalk` steps 2→0, ≤16 px long |
| `outside_box` | `cyan_ribbon` | 6 samples, width 2→1 px, Strike Cyan `#38CFE8` (Winter `#5ED6F0`) core, then 2 darker hue-shifted steps. Follows the curl. |
| `screamer` | `blaze` | 10 samples, width 4→1 px, `floodlight_beam` 4→1 then Blaze `#FF7A2F` tail. 1 px embers (seeded, ≤6) fall 2 px/tick. |
| `half_field` | `krillion_comet` | 14 samples, width 5→1 px, Krillion Pink `#FF5FC8` with a `#FAFAE0` 2 px core. 3 px plus-shaped sparkles every 6th sample. The meteor adds 1 px lightning strands (2 drawn variants). |
| `miss` | per shot | Fingertip: `cyan_ribbon`-weight but in `--fk-text-muted` grey. Woodwork / skied: `chalk_streak`. |

Trail samples are integer-snapped. Width steps are drawn frames or per-sample stamps.

### 5.8 FX catalogue

| FX id | Theme | Trigger | Spec |
| --- | --- | --- | --- |
| `snow_puff` | Winter, ambient (all 18) | Every boot–ball contact, landing, dive on snow | 4 frames 16×12, ≤3 alpha steps, snow ramp. Not gated by `supportsChristmasFx` (it's theme ambience, not a special goal FX). |
| `net_snow_shake` (D-4) | Winter, `outside_box` | Impact | 16 flakes (1×1 / 2×2) fall from the roof net and crossbar, gravity 240 px/s², 600 ms |
| `snowburst` | Winter, `screamer` | Impact | 28 particles radial from the impact point, 60–140 px/s, gravity 240 px/s², 600 ms, `xmas_snowflake` near/mid |
| `fireworks_red_gold` | Winter, `screamer` | Impact +100 ms and +500 ms | 2 bursts in the sky band y 30–70, 16-spark rings, radius 14→22 px over 5 held steps, `xmas_fairy_crimson` + `xmas_fairy_gold`. Each burst < 2% of stage area. |
| `aurora_flash` | Winter, `half_field` | Impact | Aurora strip swaps to its +1 state, held 700 ms, then back. A single step change, not a strobe. |
| `sleigh_silhouette` | Winter, `half_field` | Strike | 56×20 px generic sleigh + 4 reindeer, `xmas_night_sky` step 0 with 1 px `xmas_snowflake` far rim. P0 sky y 22–34 (2 px arc), x 660 → −60, 300 px/s (5 px/tick), whole px. No red nose. |
| `led_pulse` | Matchday | Impact (screamer, half field) | LED boards flash tier colour text `SCREAMER!` / `HALF FIELD!` twice (2 pulses in 1 s) |
| `crowd_up` | Both | Impact (all goals) | P2 swaps to the arms-up state for 600 ms (screamer/half: 1200 ms with 2 swaps) |
| `meteor_fireworks` | Both | Meteor impact +150 ms / +550 ms | Like `fireworks_red_gold`, in Krillion Pink + gold (Matchday) or crimson + gold (Winter) |
| `impact_frame` | Both | Bicycle, meteor contact | 2 ticks (33 ms) of 2-tone render: scene → `night_sky` step 0, actors + ball → tier colour silhouettes. Counts as **1 flash**. |
| `post_spark` | Both | Woodwork | 4 frames 8×8, `goal_frame_white` steps 2–3 |
| `static_burst_<tier>` | Both | Reduce motion replacement | 48×48 tier-coloured burst sprite held 600 ms |

**Flash budget (WCAG 2.3.1):** ≤ 3 flashes per rolling second on any animation. Each full-stage flash (impact frame) covers < 25% of luminance-changing area, or it counts toward the 2/s cap for full-screen flashes in design-system §5.3.

### 5.9 Camera presets (`camera-systems`)

Camera moves in x only. `cameraX` is rounded to whole px each tick. Follow uses `1 − exp(−rate·dt)` with fixed `dt = 1/60` (deterministic), and the target is clamped to `[0, 1280]` (clamp the view, not the centre).

| Preset | Start `cameraX` | Behaviour | Letterbox | Reduce motion |
| --- | --- | --- | --- | --- |
| `close_box` | 1280 | Static | none | Same |
| `penalty_arc` | 1264 | Settles to 1280 during A (ease-out over 300 ms, 16 px) | none | Static 1280 |
| `long_range` | per anim (1180–1200) | Follows the ball: target = `ball.worldX − 400`, rate 8, ends at 1280 | none | Static 1280 |
| `dramatic_shake` | per anim (1120–1200) | Like `long_range` (rate 10), + 12 px letterbox bars sliding in during F (3 held steps), + trauma shake at impacts | 12 px | Static 1280, bars instant |
| `full_pitch_pan` | 0 | Follows the ball with look-ahead: target = `ball.worldX − 320 + 160`, rate 6, clamped to 1280. Average pan ≈ 850–1330 px/s (14–22 px/tick). P6 beams hidden. | 16 px (24 px + 2× punch-in for the rabona impact) | **Cut**: 2-tick hold on the start framing, hard cut to 1280 at the start of beat I − 300 ms |

The **2× punch-in** (rabona only) is an integer nearest upscale of a 320×180 crop around the ball, held only during the 150 ms hit-stop. It's uniform across the whole frame, so it introduces no mixels. Off under Reduce motion.

---

## 6. Master table: all 18 animations

`impactAtMs` = start of beat I (CCR-1). Hit-stop values are ticks rounded to ms. Shake peak px from §5.4.

| # | `GoalAnimationId` | ms | Camera | Strike hit-stop | Impact hit-stop | Trauma (peak px) | Trail | Net | Slow-mo | `impactAtMs` | Xmas FX |
| :-: | --- | :-: | --- | :-: | :-: | :-: | --- | --- | --- | :-: | --- |
| 1 | `tap_in_back_post` | 1800 | `close_box` | – | 33 | 0 (0) | none | `soft` | – | 700 | – (false) |
| 2 | `tap_in_rebound_poach` | 1800 | `close_box` | 33 (parry) | 33 | 0 (0) | none | `soft` | – | 1033 | – (false) |
| 3 | `tap_in_goal_line_walk_in` | 1900 | `close_box` | – | 33 | 0 (0) | none | `soft` | – | 1300 | – (false) |
| 4 | `inside_box_near_post_drive` | 2000 | `penalty_arc` | – | 50 | 0.35 (1) | `chalk_streak` | `firm` | – | 650 | – (false) |
| 5 | `inside_box_penalty_finesse` | 2000 | `penalty_arc` | – | 50 | 0.35 (1) | `chalk_streak` | `firm` | – | 800 | – (false) |
| 6 | `inside_box_acrobatic_header_chip` | 2100 | `penalty_arc` | 50 (head) | – | 0.35 (1) | `chalk_streak` | `firm` | – | 850 | – (false) |
| 7 | `outside_box_top_bins_curler` | 2300 | `long_range` | 50 | 67 | 0.5 (2) | `cyan_ribbon` | `rip` | – | 1150 | `net_snow_shake` |
| 8 | `outside_box_dipping_knuckleball` | 2300 | `long_range` | 50 | 67 | 0.5 (2) | `cyan_ribbon` | `rip` | – | 1200 | `net_snow_shake` |
| 9 | `outside_box_edge_half_volley` | 2400 | `long_range` | 50 | 67 | 0.5 (2) | `cyan_ribbon` | `rip` | – | 1300 | `net_snow_shake` |
| 10 | `screamer_30_yard_thunderbastard` | 2700 | `dramatic_shake` | 50 | 117 (bar) | 0.85 (6) | `blaze` | `blast` | – | 1000 | `snowburst` + fireworks |
| 11 | `screamer_bicycle_scorpion_kick` | 2800 | `dramatic_shake` | 33 impact frame + 100 | 100 | 0.85 (6) | `blaze` | `blast` | – | 1133 | `snowburst` + fireworks |
| 12 | `screamer_banana_trivela_rocket` | 2700 | `dramatic_shake` | 50 | 117 | 0.85 (6) | `blaze` | `blast` | – | 1250 | `snowburst` + fireworks |
| 13 | `half_field_center_circle_lob` | 3400 | `full_pitch_pan` | 67 | 150 | 1.0 (8) | `krillion_comet` | `legend` | 0.35× for 400 ms | 2067 | `aurora_flash` + `sleigh_silhouette` |
| 14 | `half_field_halfway_meteor_strike` | 3500 | `full_pitch_pan` | 67 (incl. 33 impact frame) | 150 | 1.0 (8) | `krillion_comet` + lightning | `legend` | 0.35× for 300 ms | 1867 | `aurora_flash` + `sleigh_silhouette` |
| 15 | `half_field_no_look_rabona_wonder` | 3500 | `full_pitch_pan` | 67 | 150 + 2× punch-in | 1.0 (8) | `krillion_comet` | `legend` | 0.35× for 300 ms | 2267 | `aurora_flash` + `sleigh_silhouette` |
| 16 | `miss_fingertip_save` | 1700 | `penalty_arc` | – | 83 (glove) | 0.3 (1) | grey ribbon | `brush` | – | 700 | – (false) |
| 17 | `miss_hit_the_woodwork` | 1700 | `penalty_arc` | – | 100 (post) | 0.5 (2) | `chalk_streak` | none | – | 620 | – (false) |
| 18 | `miss_skied_over_the_bar` | 1700 | `penalty_arc` | – | – | 0 (0) | `chalk_streak` | none | – | 1000 | – (false) |

**Global Reduce-motion equivalents** (design-system §5.4 + §5.9): shake 0 · pans become cuts at the same timestamps · glides become static 1280 · hit-stop ≤ 83 ms · impact frames and the punch-in removed · trails ≤ 3 samples, no embers or lightning · net amplitude ×0.5 · slow-mo kept at 50% length, with the saved time added to C · fireworks / meteor bursts / `led_pulse` / aurora transition → `static_burst_<tier>` held 600 ms · sleigh omitted · `crowd_up` single swap · wet reflections off. `impactAtMs` unchanged.

---

## 7. Storyboards

Coordinates are screen px at the stated camera. `M`, `G`, `B` are from §1.3. Each beat table sums to `durationMs`.

### Tier 1: Tap In (`close_box`, no shake, 33 ms net-touch stop, `soft` net)

#### 7.1 `tap_in_back_post` (1800 ms)

Set-up cut: camera 1280. Striker (440, 274) facing right, far side of the box. Keeper (504, 300) cheating toward the near post. Ball enters off-frame from the bottom (360, 368) as a low cross from an implied teammate.

| Beat | ms | Striker | Keeper | Ball | Camera / FX |
| --- | --- | --- | --- | --- | --- |
| A | 0–500 | `idle_2` 83 → `run`×4 to (484, 279) | `ready` → `set` at 250 → `dive_low` launch toward the near post at 400 (wrong side) | `roll` (360,368) → (496,281), ≈310 px/s | – |
| S | 500 | `sidefoot` | `dive_low` stretch | 1 tick `squash_h`; `snow_puff` (Winter) | – |
| F | 500–700 | Holds `sidefoot` | Sliding on the ground | `roll` → `G(0.85)` (559, 285), crosses the line ≈ 690 | – |
| I | 700–733 | Hold | `beaten` | Hit-stop 33. Ball → behind `goal_front`, continues to `B(0.85,0.03)` (599, 283) | Net `soft` at the back-low zone |
| C | 733–1800 | `celebrate`_1 (point to the sky) at 900, `celebrate`_2 at 1250 | `beaten` → `recover` at 1400 | Rests in the net, 4 px roll | `crowd_up` 600 ms |

Reduce motion: identical except `crowd_up` single swap (no shake/pan to remove).

#### 7.2 `tap_in_rebound_poach` (1800 ms)

Set-up cut: camera 1280. Striker (420, 308), ball (436, 307), keeper (500, 300).

| Beat | ms | Striker | Keeper | Ball | Camera / FX |
| --- | --- | --- | --- | --- | --- |
| A | 0–300 | `windup` (hold 6 ticks) | `set` | – | – |
| S1 | 300 | `strike` → `strike_follow` | `dive_low` launch | `drive` → toward `M(0.3,0.3)` (542,265) | `chalk_streak` off (tier 1) |
| F1 | 300–500 | `strike_follow` | `parry` at 466 | Meets the glove at (522, 270) at 500 | – |
| Parry | 500–533 | Hold | `parry` | Hit-stop 33. `squash_v`. | – |
| F2 | 533–833 | `run`×2 to (456, 302) | Falls to `beaten` (on the ground) | Rebound arc `lob` H=18 → lands (470, 300) | `snow_puff` on landing |
| S2+F3 | 833–1033 | `sidefoot` poke at 833 | `beaten` (scrambling) | `roll` → `G(0.6)` (551, 291) | – |
| I | 1033–1066 | Hold | Hold | Hit-stop 33. Behind `goal_front`. | Net `soft` |
| C | 1066–1800 | `celebrate`_1 at 1150 (arms out) | `recover` at 1450 | Settles | `crowd_up` |

#### 7.3 `tap_in_goal_line_walk_in` (1900 ms)

Set-up cut: camera 1280. Striker (400, 304) with ball (414, 304). Keeper (500, 300).

| Beat | ms | Striker | Keeper | Ball | Camera / FX |
| --- | --- | --- | --- | --- | --- |
| A | 0–600 | `run`×4 dribble to (440, 318) (drops 14 px toward camera to go round the keeper) | `rush`×2 to (452, 304) at 300 → `dive_low` at the feet 450 (smothers air) | Touched ahead every 2nd run frame | `snow_puff` on the dive (Winter) |
| F | 600–1300 | `run` slowed to 8 fps, round to (514, 298) → `idle_1` stance at 1150 | `beaten`, head turning | `roll` slow (≈110 px/s) → `G(0.4)` (545, 295) | Camera static (the comedy is the calm) |
| I | 1300–1333 | Hold (casual) | Hold | Hit-stop 33 as the ball crosses the line → behind `goal_front` | Net `soft`, A = 1.5 (gentle) |
| C | 1333–1900 | Turns to camera, `celebrate`_2 (arms raised) at 1500 | `recover` | Stops at `B(0.4,0)` | `crowd_up` |

### Tier 2: Inside the Box (`penalty_arc`, 50 ms stop, trauma 0.35, `chalk_streak`, `firm` net)

#### 7.4 `inside_box_near_post_drive` (2000 ms)

Set-up cut: camera 1264 → settles to 1280 over 0–300. Final-frame positions: striker (392, 312), ball (408, 310), keeper (500, 300).

| Beat | ms | Striker | Keeper | Ball | Camera / FX |
| --- | --- | --- | --- | --- | --- |
| A | 0–450 | `idle_1` → `run`×2 (6 px) → `windup` at 283 (hold 7 ticks) | `ready` → `set` at 300 | – | Camera settle 0–300 |
| S | 450 | `strike` | Hold `set` (late) | `squash_h`, `drive` begins | `snow_puff` |
| F | 450–650 | `strike_follow` | `dive_low` launch 530 → stretch 600 (glove misses by 6 px) | `drive` → `M(0.12,0.1)` (536, 291), ≈700 px/s | `chalk_streak` |
| I | 650–700 | Hold | Hold stretch | Hit-stop 50. Behind `goal_front` → `B(0.12,0.1)` | Trauma +0.35, net `firm` at near-low |
| C | 700–2000 | `celebrate`_1 run toward camera (y +16 over 600 ms), `celebrate`_2 at 1500 | `beaten` 750 → `recover` 1600 | In the net | `crowd_up` |

#### 7.5 `inside_box_penalty_finesse` (2000 ms)

Set-up cut: camera 1264 → 1280. Striker (410, 302), ball on the spot (425, 301), keeper (500, 300).

| Beat | ms | Striker | Keeper | Ball | Camera / FX |
| --- | --- | --- | --- | --- | --- |
| A | 0–500 | `run`×2 short approach (8 px) → `windup` 333 (hold 10 ticks: composure) | `ready` → `set` | – | Settle |
| S | 500 | `sidefoot` | Commits: `dive_low` toward the **near** post | `curl` begins | – |
| F | 500–800 | Holds `sidefoot` (watches) | Full stretch to the wrong side (512, 306) | `curl` → `M(0.88,0.08)` (560, 276), control `c` (500, 314), `h` ≤ 8 | `chalk_streak` |
| I | 800–850 | Hold | `beaten` | Hit-stop 50. Behind `goal_front` → far-low net | Trauma +0.35, net `firm` far-low |
| C | 850–2000 | Calm `celebrate`_2 (arms raised) 950 | Rolls over to look | Settles | `crowd_up` |

#### 7.6 `inside_box_acrobatic_header_chip` (2100 ms, diving header per D-3)

Set-up cut: camera 1264 → 1280. Striker (420, 296). Keeper (500, 300). Ball enters as a cross off-frame from the bottom-left (340, 368), `h` 20 → 34.

| Beat | ms | Striker | Keeper | Ball | Camera / FX |
| --- | --- | --- | --- | --- | --- |
| A | 0–600 | `run`×3 to (452, 294) → `header_dive`_1 launch at 450 (root rises 10 px) | `set` → shifts 4 px toward the near post | Cross arc to the contact point (488, 266) (`g` (488, 296), h 30) | – |
| S | 600–650 | `header_dive`_2 horizontal contact | Late `dive_low` launch | Hit-stop 50 on head contact. `squash_h`. | Trauma +0.35 |
| F | 650–850 | Body flies 10 px forward, starts falling | `dive_low` stretch | `drive` → `M(0.3,0.15)` (542, 281) | `chalk_streak` |
| I | 850 | Lands on the belly (root to the ground) | `beaten` | Behind `goal_front` → net | Net `firm` mid-low. `snow_puff` belly slide 6 px. |
| C | 850–2100 | Slide 6 px → up on the knees → `celebrate`_2 at 1400 | `recover` 1700 | Settles | `crowd_up` |

### Tier 3: Outside the Box (`long_range`, contact 50 + net 67 ms, trauma 0.5, `cyan_ribbon`, `rip` net, Winter `net_snow_shake`)

#### 7.7 `outside_box_top_bins_curler` (2300 ms)

Set-up cut: camera 1200. Striker world 1520 (screen 320), ball world 1544. Keeper default (world 1780).

| Beat | ms | Striker | Keeper | Ball | Camera / FX |
| --- | --- | --- | --- | --- | --- |
| A | 0–550 | `run`×3 (12 px) → `windup` 300 (hold 7 ticks) | `ready` | – | Static 1200 |
| S | 550–600 | `strike` | `set` | Hit-stop 50. `squash_h`. | `snow_puff` |
| F | 600–1150 | `strike_follow` → watches | `dive_high` launch 880 → stretch 1050, fingers 8 px short | `curl` → `M(0.88,0.88)` (560, 190 @1280), `c` = world (1700, 334), `h` apex 104 at 80% | Follow → 1280. `cyan_ribbon`. |
| I | 1150–1217 | Hold | Hold stretch | Hit-stop 67. Into the top-far net corner. | Trauma +0.5, net `rip` top-far. Winter: `net_snow_shake`. |
| C | 1217–2300 | `celebrate`_1 (knee-slide, 24 px forward) 1350, `celebrate`_2 1800 | Lands `beaten` 1300 | Drops inside the net | `crowd_up` |

#### 7.8 `outside_box_dipping_knuckleball` (2300 ms)

Set-up cut: camera 1200. Striker world 1500 (screen 300), ball world 1524.

| Beat | ms | Striker | Keeper | Ball | Camera / FX |
| --- | --- | --- | --- | --- | --- |
| A | 0–550 | `run`×4 straight run-up (16 px) → `windup` 383 | `ready` | – | – |
| S | 550–600 | `strike` (laces, locked ankle) | `set` | Hit-stop 50 | – |
| F | 600–1200 | `strike_follow` | Reads it high, `dive_high` late at 1050, stops short of the bar | `dip`: apex h 120 at 60%, then gravity ×2.5 → `M(0.5,0.92)` (548, 194). **Knuckle**: `knuckle_a/b` swap every 6 ticks (no spin) + seeded ±1 px wobble at 8 Hz. | Follow → 1280. `cyan_ribbon` kinks with the wobble. |
| I | 1200–1267 | Hold | Hold | Hit-stop 67. Under the bar into the roof net. | Trauma +0.5, net `rip` top-centre + roof sag. Winter: `net_snow_shake`. |
| C | 1267–2300 | `celebrate`_1 1350 → `celebrate`_2 1850 | `beaten` (sits, palms up) | Drops | `crowd_up` |

#### 7.9 `outside_box_edge_half_volley` (2400 ms)

Set-up cut: camera 1200. Striker world 1560 (screen 360). Ball enters from the top-left as a lofted clearance (world 1440, `h` 140).

| Beat | ms | Striker | Keeper | Ball | Camera / FX |
| --- | --- | --- | --- | --- | --- |
| A1 | 0–500 | `idle_1` → steps under the ball (4 px) | `ready` | `lob` descending to the chest point (world 1574, h 52) | – |
| A2 | 500–800 | `chest_control` 500–650 → `windup` 650 | `set` | Chest pop h +10 → drops to h 0 at 800 (bounce point world 1586) | `snow_puff` on the bounce |
| S | 800–850 | `volley` | Hold | Hit-stop 50 at the half-volley. `squash_h`. | – |
| F | 850–1300 | Follow-through, lands | `dive_high` launch 1100 | `drive` (slight rise) → `M(0.6,0.55)` (551, 231) | Follow → 1280. `cyan_ribbon`. |
| I | 1300–1367 | Hold | Stretch, beaten | Hit-stop 67 | Trauma +0.5, net `rip` mid. Winter: `net_snow_shake`. |
| C | 1367–2400 | `celebrate`_1 1500, `celebrate`_2 1950 | `beaten` | Settles | `crowd_up` |

### Tier 4: Screamer (`dramatic_shake`, trauma 0.85, `blaze`, `blast` net, Winter `snowburst` + red-gold fireworks, Matchday `led_pulse`)

#### 7.10 `screamer_30_yard_thunderbastard` (2700 ms)

Set-up cut: camera 1120. Striker world 1380 (screen 260), ball world 1430 (≈30 yd). Keeper default.

| Beat | ms | Striker | Keeper | Ball | Camera / FX |
| --- | --- | --- | --- | --- | --- |
| A | 0–700 | `run`×4 ×1.5 cycles (50 px) → `windup_hold` 550 (hold 9 ticks, the deepest lean) | `ready` → `set` 600 | – | Letterbox 12 px slides in (3 steps) during 500–700 |
| S | 700–750 | `strike` | Hold | Hit-stop 50. `squash_h`. | Trauma +0.3 (1 px kick) |
| F | 750–1000 | `strike_follow` | Barely moves (`dive_high` launch at 950) | `drive` → crossbar underside `M(0.45,0.98)` (546, 188 @1280), ≈1580 px/s (26 px/tick) | Camera follows hard (rate 10) → 1280. `blaze` + embers. |
| I | 1000–1117 | Hold | Hold | Hit-stop **117** at the bar. `squash_v`. | Trauma +0.85 (6/4 px). Crossbar sprite y ±1 px for 300 ms. `post_spark`. |
| C | 1117–2700 | `celebrate`_1 (sprint toward camera) 1250, `celebrate`_2 1900 | `beaten` 1200 | 1117–1250 drops down behind the line → bounce at `G(0.45)` → into the back net `B(0.45,0.3)` | Net `blast` at 1200. Winter: `snowburst` at the bar + fireworks +100/+500. Matchday: `led_pulse`. `crowd_up` ×2. |

#### 7.11 `screamer_bicycle_scorpion_kick` (2800 ms)

Set-up cut: camera 1200. Striker world 1600 (screen 400), back to goal (facing left: mirrored, number layer swapped). Ball enters from the left edge in the air (world 1220, h 90), descending.

| Beat | ms | Striker | Keeper | Ball | Camera / FX |
| --- | --- | --- | --- | --- | --- |
| A | 0–800 | `idle_1` (watching the ball) → `acrobatic`_1 takeoff at 600, root rises 0 → 34 px by 800 | `set` | `lob` to the contact point (world 1606, h 64) at 800 | Letterbox in 600–800. Camera eases to 1240. |
| S | 800–933 | `acrobatic`_2 inverted contact | Hold | `impact_frame` 33 ms (2-tone) + hit-stop 100 | Trauma +0.4 |
| F | 933–1133 | Hangs 2 ticks, then falls (`acrobatic`_3) | `dive_high` launch 1000 | `drive` → `M(0.75,0.7)` (556, 212), ≈1300 px/s | Follow → 1280. `blaze`. |
| I | 1133–1233 | Lands on the back (root to the ground) 1150 | Stretch, beaten | Hit-stop 100 | Trauma +0.85, net `blast` upper-far. `snow_puff` on the landing. |
| C | 1233–2800 | Sits up 1400 → `celebrate`_2 roar (on the knees) 1700 | `beaten` | Settles | Winter: `snowburst` + fireworks. Matchday: `led_pulse`. `crowd_up` ×2. |

#### 7.12 `screamer_banana_trivela_rocket` (2700 ms)

Set-up cut: camera 1160. Striker wide on the nearside world 1500, **y 344** (screen 340, 344). Ball world 1520, y 342.

| Beat | ms | Striker | Keeper | Ball | Camera / FX |
| --- | --- | --- | --- | --- | --- |
| A | 0–650 | `run`×4 (cutting inside, 20 px, y −6) → `windup` 450 | `ready`, shuffles 4 px toward the near post (expects a cross) | – | Letterbox in 450–650 |
| S | 650–700 | `trivela` (outside of the boot, body wrapped) | Hold | Hit-stop 50 | – |
| F | 700–1250 | Holds `trivela` (admires) | Late scramble to the far side, `dive_high` 1100 | `curl`: `g` heads **away** toward the far touchline, `c` = world (1760, 214), then swerves back → `M(0.95,0.6)` (562, 218), h apex 76. The S-bend reads in y. | Follow → 1280. `blaze` traces the bend. |
| I | 1250–1367 | Hold | Beaten at full stretch | Hit-stop 117 | Trauma +0.85, net `blast` far-upper |
| C | 1367–2700 | Arms-out `celebrate`_1 1450 → `celebrate`_2 2000 | `beaten` | Settles | Winter: `snowburst` + fireworks. Matchday: `led_pulse`. `crowd_up` ×2. |

### Tier 5: Half Field Shot (`full_pitch_pan`, trauma 1.0, `krillion_comet`, `legend` net, slow-mo, Winter `aurora_flash` + `sleigh_silhouette`)

Pan math: the camera travels 0 → 1280 (1280 px) during F. At 1200–1500 ms that averages 853–1067 px/s (14–18 px/tick), peaking ≈22 px/tick. P0 sky doesn't move. P1 moves ≤ 6 px/tick, P2 ≤ 11. Every plane offset is integer, so the layers stay locked together.

#### 7.13 `half_field_center_circle_lob` (3400 ms)

Set-up cut: camera 0. Striker world 200 (screen 200, on the halfway line inside the centre circle), ball world 214. Keeper **off his line** at world 1700 (screen 420 once the camera reaches 1280).

| Beat | ms | Striker | Keeper | Ball | Camera / FX |
| --- | --- | --- | --- | --- | --- |
| A | 0–500 | `idle_2` (looks up, spots the keeper) → `windup` 333 | Off-screen | – | Letterbox 16 px in. P6 beams hidden. |
| S | 500–567 | `strike` (scooped) | – | Hit-stop 67. `squash_h`. | Winter: sleigh enters the sky (x 660) |
| F | 567–2067 | `strike_follow`, leaves frame | Visible from ≈1500: `rush` reversed (backpedal) 16 px → `dive_high` 1850 (too late) | `lob` world 214 → `M(0.5,0.85)` world (1828, 201), apex **H 190** (screen y 118, over the stands) at 45%. `roll` frames slow down at the apex. | Follow with look-ahead +160 → 1280 (arrives ≈1850). `krillion_comet` (14). |
| I | 2067–2217 | – | Stretch | Hit-stop 150 under the bar | Trauma +1.0 (8/6 px). Winter: `aurora_flash`. Matchday: `meteor_fireworks`-style burst in pink-gold. |
| Slow | 2217–2617 | – | Falls (slowed) | Net bulge at 0.35× | Net `legend` |
| C | 2617–3400 | Off-screen (no cut back to him): the frame holds at 1280 on the bulging net, keeper and crowd | `beaten` | Drops in the net | `crowd_up` ×2, `led_pulse` (Matchday). Sleigh exits left ≈2900. |

Reduce motion: hold 2 ticks at camera 0 after S, then **cut** to 1280 at 1767 (I − 300). The ball is shown arriving over the last 300 ms. `static_burst_half_field` replaces the aurora transition and fireworks. Slow-mo 200 ms, plus 200 ms added to C.

#### 7.14 `half_field_halfway_meteor_strike` (3500 ms)

Set-up cut: camera 0. Striker world 190, ball world 210.

| Beat | ms | Striker | Keeper | Ball | Camera / FX |
| --- | --- | --- | --- | --- | --- |
| A | 0–600 | `aura_charge`: 3 pink aura ring pulses (FX 64×64, 200 ms each, held steps) → `windup_hold` 450 | Off-screen | Ball glows: palette swap to tier pink 1 step at 400 | Letterbox 16 px. Ring pulses are small-area, not flashes. |
| S | 600–667 | `strike` | – | `impact_frame` 33 + hit-stop 34 (67 total) | Trauma +0.5 |
| F | 667–1867 | Off-frame quickly | Visible ≈1500, `set` → `dive_high` 1750 | `drive` (meteor: flat, slight rise) world 210 → `M(0.65,0.6)` (553, 225 @1280), ≈1340 px/s | Follow with look-ahead +200, rate 7 (≈22 px/tick peak). `krillion_comet` + lightning strands (2 drawn variants, swap every 4 ticks). |
| I | 1867–2017 | – | Stretch, beaten | Hit-stop 150 | Trauma +1.0. Fireworks at +150 / +550 (`meteor_fireworks`). Winter: `aurora_flash`. |
| Slow | 2017–2317 | – | Falls | Net bulge 0.35× | Net `legend` + roof shake |
| C | 2317–3500 | (Off-screen) | `beaten` | Smoke wisp from the net (3-alpha-step puff, 600 ms) | `crowd_up` ×2. `led_pulse`. Sleigh exits. |

Flash audit: impact frame (1) + firework 1 (2) within one second; firework 2 at +550 falls in the next window. Passes the ≤3/s limit.

#### 7.15 `half_field_no_look_rabona_wonder` (3500 ms)

Set-up cut: camera 0. Striker world 196, ball world 220.

| Beat | ms | Striker | Keeper | Ball | Camera / FX |
| --- | --- | --- | --- | --- | --- |
| A | 0–700 | `run`×2 → `rabona`_1 (legs crossed, head turned toward the camera: the no-look) hold 8 ticks | Off-screen | – | Letterbox 16 px |
| S | 700–767 | `rabona`_2 contact, head still turned away | – | Hit-stop 67 | – |
| Hold | 767–1067 | **Camera holds on the striker**: he walks off (`run` at 8 fps, back to goal), raising one finger | – | Ball keeps flying (exits the frame right ≈1000) | The gag: he already knows |
| F | 1067–2267 | Off-screen | `dive_high` 2100 | `lob` (low arc, H 120) → `M(0.85,0.75)` (559, 204 @1280). Total ball flight 767–2267. | Camera catches up: rate 8, look-ahead +160. `krillion_comet`. |
| I | 2267–2417 | – | Beaten | Hit-stop 150 | **2× punch-in** on the ball + letterbox 24 px. Trauma +1.0. Winter: `aurora_flash`. |
| Slow | 2417–2717 | – | – | Net bulge 0.35× | Net `legend` |
| C | 2717–3500 | – | `beaten` | Settles | `crowd_up` ×2, `led_pulse` (legendary banner from PB02 runs over this) |

Reduce motion: no hold-pan. Cut to 1280 at 1967. No punch-in. Letterbox appears instantly.

### Misses (`penalty_arc`, all from the default striker spot)

Set-up for all three: camera 1264 → 1280. Striker (268, 312), ball (292, 308), keeper (500, 300). C beats show `dejected` (striker) and relief (keeper). The miss banner (`SAVED!` / `OFF THE WOODWORK!` / `OVER THE BAR!`) enters at `impactAtMs`. No crowd_up. Instead an "ooh" = P2 calm state with a 1 px crowd dip for 300 ms.

#### 7.16 `miss_fingertip_save` (1700 ms)

| Beat | ms | Striker | Keeper | Ball | Camera / FX |
| --- | --- | --- | --- | --- | --- |
| A | 0–400 | `run`×2 (8 px) → `windup` 250 | `ready` → `set` | – | Settle |
| S | 400 | `strike` | Reads it | `drive` begins | – |
| F | 400–700 | `strike_follow` | `dive_high` launch 450 → full stretch 650 | `drive` → `M(0.88,0.85)` (560, 193), ≈880 px/s | Grey ribbon |
| I | 700–783 | Hold | `save` (fingertip contact at (556, 197)) | Hit-stop 83. `squash_v`. | Trauma +0.3 (1 px) |
| C | 783–1700 | `dejected` at 900 | Lands 900 → `recover` 1300 → `ready` 1550 | Deflects up-right over the bar → brushes the roof net (`brush`) → exits frame top-right ≈1050 | `snow_puff` on the keeper landing |

#### 7.17 `miss_hit_the_woodwork` (1700 ms)

| Beat | ms | Striker | Keeper | Ball | Camera / FX |
| --- | --- | --- | --- | --- | --- |
| A | 0–400 | `run`×2 → `windup` | `set` | – | Settle |
| S | 400 | `strike` | – | `drive` | – |
| F | 400–620 | `strike_follow` | `dive_low` (beaten) | `drive` → front post (532, 250) | `chalk_streak` |
| I | 620–720 | Hold | Hold | Hit-stop 100. `squash_v`. | Trauma +0.5 (2 px). Front post sprite x ±1 px every 2 ticks for 250 ms. `post_spark`. |
| C | 720–1700 | Both hands on the head (`dejected`) 850 | `recover` 1100 → relief | Rebounds `lob` H 30 back to (440, 334) → rolls out of the frame bottom-left by 1300 | "ooh" crowd dip |

#### 7.18 `miss_skied_over_the_bar` (1700 ms)

| Beat | ms | Striker | Keeper | Ball | Camera / FX |
| --- | --- | --- | --- | --- | --- |
| A | 0–400 | `run`×2 → `lean_back` windup 250 | `set` | – | Settle |
| S | 400 | `strike` with `lean_back` body | Watches it go up | `lob` steep | – |
| F | 400–1000 | `strike_follow` → `dejected` 850 | `ready` (relieved) | Rises past (548, 150) at 700 (above the bar) → into the upper stand (600, 104) at 1000. Ball frames step 12 → `depth_10` (760) → `depth_8` (880) → `depth_6` (960). | `chalk_streak` |
| I | 1000 | – | – | Lands among the crowd. 3 crowd heads pop up 1 px for 2 ticks. | No hit-stop, no shake |
| C | 1000–1700 | `dejected` | `idle` | – | "ooh" crowd dip |

---

## 8. Browser visual QA checklist (`B-1`…`B-8`)

Run on desktop (1280×720 @1, 1920×1080 @1, 1440×900 @2) and mobile (360×780 @3, 390×844 @3, 430×932 @3 in DevTools device mode + **one real phone**). Record the device, mode (`integer`/`sharp`), N/K, screenshots and numbers in `.agent/sessionHandoff.md`. A check that wasn't run is reported as **not run**, never as passed.

| ID | Check | Pass criteria | How |
| --- | --- | --- | --- |
| **B-1** | Pixel grid integrity | Back buffer reads 640×360 (integer) or 640K×360K (sharp). Integer: a 400% screenshot shows uniform N×N blocks. Sharp: uniform blocks with ≤1 device px soft edge, no alternating 1/2-px columns, no shimmer during the Half Field pan. `devicePixelContentBoxSize` matches the expected device size. | DevTools + zoomed screenshots; pan recording |
| **B-2** | Hi-bit detail density | Striker 96 px and keeper 98 px measured standing. At 1×, visible: two eye pixels + brow, ≥3 hair clumps with strand lines, collar trim, ≥2 jersey folds, readable 5×7 back number, sock stripe, boot highlight. No `fillRect` or `Graphics` actors in the scene graph. 24–48 colours per actor sprite, ≥5 tones of each main ramp in use. | Pixel inspection; `P.colorCount`; scene-graph dump |
| **B-3** | Composition & clearance | Keeper ready-pose silhouette ≥10 px clear of the front post (x ≤ 520). A scored ball renders **behind** `goal_front`. Keeper never sorts behind the frame. Horizon at exactly y 188. No actor or goal baked into any background PNG. | Screenshot at camera 1280; z-order dump on goal frames |
| **B-4** | Lighting: no blobs | Lit pitch pixels ≤ base +1 step. Top ramp step ≤ 3% of pitch pixels. Key footprint ≤ 16% and all footprints ≤ 24% of the pitch. Footprints are parallelograms with one hard edge + a 2 px Bayer edge. No ellipses. Beams visible only at camera 1280. Winter pitch has no area > 600 px² in `#F2F7F7`. | Histogram script over a 640×360 canvas capture, both themes |
| **B-5** | Palette, halo & mixels | 0 off-palette pixels in every `public/art` PNG versus the §2 manifest. Sprite alpha ∈ {0, 255}. No magenta or light fringe on sprite edges. No sprite `scale` ∉ {1, −1}. No rotation except 90° steps. | Node palette/alpha script; scene-graph assert |
| **B-6** | Motion & timing | Each animation lasts `durationMs` ±1 tick. `impact` event fires at `impactAtMs` ±17 ms and the PB02 banner enters on it. All positions are integers each tick. After every animation time scale = 1, trauma = 0, shake offset = 0, net at rest. 60 FPS sustained through all 18 on a mid-range phone (`app.ticker.FPS` sampled, device recorded). Variant picker never repeats consecutively within a match. | Unit test on the timeline data + browser run of all 18 |
| **B-7** | Christmas theme | Snow stripes on steps 2/3 with visible mowing. Hi-vis ball always carries its `#9C2B0C` edge. `supportsChristmasFx: false` animations show only ambient `snow_puff`. Outside box → `net_snow_shake`, Screamer → `snowburst` + fireworks, Half Field → `aurora_flash` + sleigh. Sleigh has no red nose. Candy-cane posts present. | Toggle theme; play one per tier |
| **B-8** | Reduce motion & flash safety | With Reduce motion on: shake 0, no pans (cuts at the stated timestamps), no impact frames or punch-in, static bursts instead of fireworks/aurora transition, sleigh omitted, `impactAtMs` unchanged. In every mode: ≤3 flashes per rolling second (frame-luminance sampling). | `data-motion="reduce"` + OS setting; luminance-delta script on a recording |

---

## 9. Hand-off notes

**To the engineering worker (`antigravity/gemini-4-neon`, `codex/gpt-6.2-sol`):**

- Implement §4.2 as a pure function first and unit-test it against the §4.1 table, then the sharp present pass.
- Encode the §6 master table and the §7 beat tables as **data** (one timeline object per `GoalAnimationId`), not hand-coded tweens. That makes `B-6` testable headless.
- The net lattice (§5.6), trails (§5.7) and FX (§5.8) are runtime systems. Characters, backgrounds and the goal frame are atlas sprites.
- Build against `PLACEHOLDER_ART` greyboxes at the exact cells and anchors until the user approves the art.

**To the PM:**

- Decide D-1…D-5, CCR-1…CCR-4 and the R-1…R-11 conflicts with the in-flight engineering files (§10) before the engineering worker locks `fitStage`, the timeline table and the asset loader. R-1 (fractional 1.08 zoom) is a pixel-honesty violation, not a preference.
- PB04 cannot be marked `done` until `B-1`…`B-8` are run in a browser and the user has approved the style frame (pipeline step 0).
- `docs/design-system.md` §4 needs a pointer to this file once D-1 is decided.

**Open (not decided here):** final skin palettes (PB07) · bloom pass for emissives (PB14) · audio cues per beat (PB05 uses the CCR-3 events) · whether the Matchday Half Field Shot also gets a non-seasonal sky FX beyond fireworks.

---

## 10. Reconciliation with in-flight engineering files

The parallel engineering worker created these files while this spec was being written: `src/engine/stage/animationTimeline.ts`, `src/engine/stage/assetManifest.ts`, `src/engine/stage/cameraController.ts`, `tests/engine/cameraAndTimeline.test.ts`. They are **not** this spec's work, and this spec did not edit them. A read-only comparison found the mismatches below. Neither side has been silently conformed to the other. Each row is a **PM decision**. One source of truth (a single timeline data table) must win before art and tuning start.

**Agreements.** World 1920×360, viewport 640×360, default camera 1280, `[0, 1280]` clamp, anchors (keeper world 1780 = screen 500, striker 1548, ball 1572, front post 1812/304, back post 1844/282, crossbar 196), exponential follow rounded to whole px, trauma² shake with 1.6/s decay, integer plane offsets `round(cameraX × parallax)`, impact latched as an event, and Reduce motion cutting the full-pitch pan.

| # | Topic | Engineering files | This spec | Recommendation |
| :-: | --- | --- | --- | --- |
| R-1 | **Non-integer zoom** | `anticipationZoom: 1.08` on the rabona, interpolated as `cameraZoom` | Sprite/scene scale ≠ integer is banned. The rabona uses an **integer 2×** punch-in, only during the 150 ms impact stop (§5.9). | **Remove 1.08.** A fractional zoom resamples the whole frame into mixels, which is the exact defect class F02 and the user's review reject. |
| R-2 | Background asset path & format | One `/art/stadium/matchday.png` and `/art/stadium/christmas.png` at 640×360 | `public/art/stadiums/...` layered strips (P0–P4, P6) + the composite master (D-2, §3.1) | Decide D-2 first. If layered, rename to the §3.1 paths. If a single image is kept, accept a flat (non-parallax) Half Field pan. |
| R-3 | Actor asset structure | Per actor `body` / `head_mascot` / `jersey_number` layer PNGs (PB06-style rig), both at 96×112 | PB04 packed atlases + Pixi JSON (anchors, sockets). Keeper cell **128×112**, acrobatic striker cell 128×128. Rig layers split in PB06. | Keep the engineering layer keys (they are forward-compatible), but load them from atlases with per-frame `anchor`/`sourceSize`. **Raise the keeper cell to 128×112**: full-stretch dives don't fit 96 px wide. |
| R-4 | Missing art fallback | `fallback: "procedural"` | Greybox sprites at the exact cells, labelled `PLACEHOLDER_ART`, never `fillRect` characters (§3.4, §2.8) | Procedural fallback is fine for world planes. For actors it would reintroduce the rejected box figures, so use greybox sprites. |
| R-5 | Impact times | `netHitTimeMs`: 830, 990, 1080, 825, 1080, 1170, 1200, 1260, 1135, 1210, 1400, 1325, 2290, 2170, 2380, 990, 930, 1010 | `impactAtMs` (§6): 700, 1033, 1300, 650, 800, 850, 1150, 1200, 1300, 1000, 1133, 1250, 2067, 1867, 2267, 700, 620, 1000 | Pick one table. Either works if the beats re-sum to `durationMs`. This spec's values come from the beat budget in §7 (anticipation ≈ 25–30% of the duration, celebration long enough for the PB02 banner). Promote the winner to the contract (CCR-1). |
| R-6 | Hit-stop | `freezeFrameMs` 0 for tiers 1–3 and two misses; 45–80 ms for Screamer / Half Field; woodwork 45 | 33 (tap) / 50 (inside) / 50 + 67 (outside) / 50 + 100–117 (screamer) / 67 + 150 (half) / 83–100 (misses) | This spec's ladder follows `game-feel` tiers. Under 50 ms the impact barely registers at 60 Hz (≤3 ticks), so the rarity escalation the PRD sells goes flat. |
| R-7 | Shake amplitude | `MAX_SHAKE` 12 × 8 px. Trauma e.g. thunderbastard 0.9 → ≈10 px, center-circle lob 0.58 | Max **8 × 6** px (= design-system ±4/±3 at 320, same physical size). Half Field 1.0, Screamer 0.85. | Use 8 × 6, or the Half Field ceiling becomes 1.5× what the design system approved. Ordering also needs fixing: the engineering table shakes a Screamer harder than a Half Field. Rarity must escalate. |
| R-8 | Camera presets | Focus x: `long_range` 1560 → camera 1240; `dramatic_shake` 1540 → camera 1220. Follow rate 11 for all. | Per-animation start 1180–1200 / 1120–1200, rates 6–10 by preset (§5.9) | Either is workable. This spec's wider starts show the 30-yard run-up. Rate 11 on the full pitch pan may outrun the ball's look-ahead. Check `B-6` visually. |
| R-9 | Trail vocabulary & mapping | `crisp_streak`, `curve_ribbon`, `fire_comet`, `lightning_meteor`. Finesse = `curve_ribbon`, lob & rabona = `curve_ribbon` | `chalk_streak`, `cyan_ribbon`, `blaze`, `krillion_comet` (+ lightning), one per tier (§5.7) | Map the names 1:1, but keep **one trail per tier**. A Half Field Shot sharing the Outside-Box ribbon breaks the "rarity is heat" pillar (design-system §1.1). |
| R-10 | Christmas FX for `outside_box` | `"none"` | `net_snow_shake` (D-4), because the contract says `supportsChristmasFx: true` | Decide D-4. If "none", change the contract flag to `false` so data and contract agree. |
| R-11 | Pose vocabulary | Striker 6 poses, keeper 5 poses | Striker ≈28 frames across 15 poses, keeper ≈14 across 9 (§3.3) | The engine's 6/5 match the PM's MVP key-pose list. The 18 storyboards need the superset (sidefoot, chest_control, volley, trivela, rabona, lean_back, header_dive, aura_charge, dejected; keeper set, parry, rush, recover). Extend the union types before the art is packed. |

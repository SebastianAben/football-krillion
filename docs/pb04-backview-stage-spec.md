# PB04 Back-View Stage Spec: Behind-the-Striker Perspective, Unified 3D Projection & 18 Animations

| Attribute | Value |
| --- | --- |
| Scope | `PB04` redesign of the stage camera from side view to **back view**: the camera stands behind the striker and looks straight down the pitch at the goal and keeper. One 3D pitch → 640×360 projection drives the chalk lines, stripes, goal, keeper, striker, ball, trails and FX. Covers 5 tier framings, the backdrop PNG contract, pixel-integrity rules, the real-bear skin, and 3D choreography for all 18 `GoalAnimationId`s. |
| Status | Draft v1.0 (10 December 2026). **Supersedes** parts of `docs/pb04-64bit-stage-animations-spec.md` (listed in §0.3) and **reuses** the rest. `.agent/` wins on any conflict. |
| Inputs | User feedback on the PB04 live browser test (asks for back view, back numbers, goal flush on the goal line, 5 unmistakable distances, real bear); `docs/pb04-64bit-stage-animations-spec.md`; `src/contracts/game.ts`; `src/contracts/stage.ts`; `src/contracts/skins.ts`; verified timing data in `src/engine/stage/animationTimeline.ts` (read-only) |
| Skills applied | `camera-systems` (deterministic camera, clamp the view, hard-cut + reset), `game-feel` (trauma² shake, hit-stop on real time, reused unchanged), `pixelcore` (whole-pixel motion, cluster rules, planes; law 1: no resampling), `codixel` (art pipeline and preview gates, reused from PB04 §3.4) |
| Language | English (stage copy and this spec) |
| Deliverable boundary | Design spec only. No `src/`, `tests/`, `.agent/` or asset file was created or changed. Nothing was committed. |

### Verification log (what was actually run, and what was not)

| Check | Method | Result |
| --- | --- | --- |
| Goal posts flush on the goal line | Node script, using the §1.3 function. Sweep: `camZ` 9 → 62 m in 0.01 m steps × `camX` ∈ {−1.5, −0.5, 0, 0.7, 2} × both posts | **53,010 samples, 0 mismatches.** The post base row always equals the goal-line row. |
| 18 choreography rows (§3) | Same script (Appendix A). It checks the set-up frame, then **every 60 Hz tick** from start to impact: striker feet on screen, cue lines on screen, striker and keeper boxes not overlapping, the ball not hidden behind the striker for more than 2 ticks, the ball never culled or off the top, the target point visible, and the keeper's (pose, LOD) pair existing in §2.7 | **0/18 rows with issues in all 4 modes**: normal motion and Reduce motion, each with the human and the bear (§2.9) silhouette |
| Goal-line crossing | Bisection on each ball path for `zM = 0` | All 15 goals cross inside the mouth (`|x| < 3.55`, `0 < y < 2.33`). The exception is `screamer_30_yard_thunderbastard`, which hits the bar underside at `y 2.38` as designed. Skied miss crosses at `y 5.46`. |
| Light-shaft coverage (§2.5) | Pixel count of the projected footprint quads over the pitch area at 6 framings | Key shaft 5.5–15.8%, all shafts 15.6–16.6% (caps: 16% and 24%) |
| Current backdrop PNGs | Visual read of `public/art/stadiums/{matchday,christmas}-bg.png` (640×360). Measured by eye, not by pixel sampling. | **Neither meets §2.2.** Both are side-angle composites with baked chalk lines (penalty box, centre circle) and boards at about y 195–208. They must be regenerated. |
| Timing values | Read `animationTimeline.ts`: `contactTimeMs`, hit-stops, trauma, trail, net, slow-mo, Christmas FX | Copied verbatim into §3.2. They match PB04 spec §6. |
| Browser render, engine code, typecheck, tests | — | **Not run.** None of this exists yet. BV-1…BV-9 (§4) must be run in a real browser before PB04 is `done`. |

The exact script that produced these results is reproduced in **Appendix A** (`node bv_final.mjs`, Node 20+, no dependencies), so engineering can port it into `tests/engine/`.

---

## 0. Decisions, deviations & supersessions

### 0.1 What changes and why

| User request | Design answer | Where |
| --- | --- | --- |
| Camera behind the striker, looking at the goal and keeper | Level pinhole camera at eye height 2.9 m, horizon row 176, goal centred (`camX = 0`) | §1 |
| Back number front-and-centre | Back-view striker sprite at a **fixed 7.7 m camera gap**, so it is always 96 px tall with a bold 7×9 back number | §1.6, §2.8 |
| Goal posts 100% flush on the goal line | Posts, lines, keeper, striker and ball all use one `projectPitch()` with one rounding path. Flush holds by construction and is a unit invariant. | §1.3, §1.5 |
| Pitch lines must not be baked | The PNG covers rows 0–175 only. Pixi draws every stripe and chalk line from pitch metres. | §2.2–§2.4 |
| 5 distances unmistakable | Five fixed framings. The goal mouth is 244 / 148 / 102 / 78 / 50 px wide at set-up, and each tier has its own visible cue line. | §1.7 |
| Real bear in a jersey | Full-body grizzly replacement (`body_animal_stout`), with no human head or ears | §2.9 |

### 0.2 Decisions requiring PM/user confirmation

| ID | Decision | Recommendation | Why it needs sign-off |
| --- | --- | --- | --- |
| **D-BV-1** | Camera–striker gap is fixed at **7.7 m**, so a few start values move slightly off the brief | Accept. Idle framing `camZ 25.2` (brief: 24). Half-field start `camZ 59.1–59.3` (brief: 58). Every other start is inside the brief's range. | Sprites never scale (§1.4), so the striker is only the right size at one depth. At the brief's `camZ 24` with the striker at 17.5 m, the gap is 6.5 m: geometry wants a 114 px striker, the feet land at y 354 on the frame edge, and the 18-yard cue line is lost. At `camZ 58` the halfway line projects to y 387 (off-frame), so "centre circle under his feet" fails. |
| **D-BV-2** | `inside_box` cannot show the 18-yard line | Use **penalty spot just ahead of the boots + the whole 6-yard box + a 148 px mouth** as the cue (§1.7) | The nearest visible ground is `d_min = K/184 = 6.3 m` from the camera, while the striker stands 7.7 m away. Any line more than 1.4 m behind the striker is below the frame. Alternative: put the striker at `zM 15.0–15.3` with the line just behind his heels (y ≈ 352). That reads as "just inside the box", not "around the penalty spot". |
| **D-BV-3** | Backdrop vertical parallax | **On, limited to integer 0 / 1 / 2 px downward steps** (§2.2.3). Fall back to "locked" if any seam artifact shows up in BV-4. | The brief asks for subtle parallax. Scaling the PNG is banned (mixels), and an upward shift would open a gap at the seam. A downward drop is seam-safe. |
| **D-BV-4** | Dolly camera for Screamer, Half Field and misses | **Scripted power curve** `camZ(u) = from + (to − from)·u^p` (§1.8). This replaces the exponential follow in PB04 §5.9. | It guarantees `camZ = 18 / 16 m` exactly at `impactAtMs`, so the keeper is at LOD M on impact. Exponential follow lagged to `camZ 25–28` in the 250–330 ms screamer flights (script result). |
| **D-BV-5** | Reaction cuts | Dolly tiers and misses **hard-cut back to the scorer framing** in beat C (§3.3) | The camera flies past the striker, who drops out of the frame bottom (§1.6). Celebrating and `dejected` reactions need him back, and he can't be shown at another size. |
| **D-BV-6** | Keeper LOD art budget | 6 drawn LODs: 3 full pose sets + 3 subsets (§2.7) | 59 keeper frames in place of 14. The alternative is 3 LODs with ±25% size error, which breaks the keeper-to-crossbar ratio. |
| **D-BV-7** | Ball size | Hero scale **1.3×** (drawn as a 0.29 m ball), 5 drawn frames `16/12/9/7/5`, never smaller than 5 px | At true size the ball is 1.5 px at Half Field distance and disappears |

### 0.3 Supersessions of `docs/pb04-64bit-stage-animations-spec.md`

| PB04 section | Status |
| --- | --- |
| §1 Locked coordinate system (1920×360 world, `cameraX 0..1280`, anchors, depth axis `d = (32, −22)`, `M/G/B` goal coordinates, z-order) | **Superseded** by §1 and §2.1 here |
| §2.3 Character standard (3/4 front view, face recipe) | **Superseded** by §2.8 (back view) and §2.7 (front-facing keeper). Ramps in §2.6 are kept. |
| §2.4 Stadium planes P0–P4, §3.2 layered strips (D-2) | **Superseded** by §2.2 (one backdrop + overlays + meta) and §2.3 (runtime pitch) |
| §2.5 items 1, 5 and 6 (baked world-fixed footprints, px positions, beams at `cameraX 1280`) | **Superseded** by §2.5. Items 2, 3, 4 and 7 (lift cap, top step, coverage caps, actor LUT) are **kept**. |
| §3.1 manifest rows for planes and sprites, §3.3 frame catalogue, §3.5 background and striker prompts | **Superseded** by §2.2, §2.7–§2.9 |
| §5.3 ball model in px | **Superseded** by §3.1 (metres) |
| §5.6 net node geometry in px | **Superseded** by §2.6.3. The spring presets table is **kept**. |
| §5.9 camera presets | **Superseded** by §1.8 |
| §7 storyboard coordinates | **Superseded** by §3. Beat timing is **kept**. |
| §2.2 craft rules, §2.6 ramps, §2.8 banned list, §3.4 pipeline, **§4 `fitStage` (hybrid integer / sharp-bilinear)**, §5.1 clock, §5.2 beats, **§5.4 shake (±8×6)**, **§5.5 hit-stop**, **§5.7 trails**, **§5.8 FX catalogue**, §6 timing columns | **Kept**, with the back-view adaptations noted in §2.10–§2.11 |
| §2.3 wet reflections | **Dropped.** They don't read from behind and they'd cost a second actor pass. |

### 0.4 Contract & engine change requests (engineering decides; nothing edited here)

| ID | Change | Reason |
| --- | --- | --- |
| CCR-BV-1 | Retire the side-view world: `WORLD_WIDTH`, `STAGE_WORLD_ANCHORS`, `cameraX` clamp, `computePlaneOffsetX` (`cameraController.ts`), and `GOAL_GEOMETRY`, `goalLineWorldX`, `isBallInsideGoal` (`netLattice.ts`). Replace them with pitch metres + `projectPitch` (§1.3). | One projection for everything (the root cause of the distance bug) |
| CCR-BV-2 | Timeline rows carry 3D data: `strikerStart`, `strikerContact`, `ballStart`, `ballPath { type, apexYM, curveXM }`, `ballTarget`, `keeper { start, to, action }`, `camera { xM, startZM, endZM, mode, curvePow, holdUntilMs?, reactionCutAtMs? }`. **Timing fields stay unchanged.** | §3 data. `CameraPreset` alone can't express framings (`penalty_arc` covers both inside-box goals and misses, at different depths). |
| CCR-BV-3 | Replace `AnimationSample.striker.facing: 1 \| −1` with `view: "back" \| "front"` plus `mirror: boolean`. Add striker poses `turn`, `celebrate_front`, `dejected_front`, `walk_front`, and front-facing `acrobatic`. | Back-view strikes, front-view reactions (§2.8) |
| CCR-BV-4 | Back-view striker cell **96×128**, anchor `(48,124)` → `{ x: 0.5, y: 0.96875 }`. The existing 96×112 isn't a legal `ModularSpriteRigSpec.frameHeight` (`64 \| 96 \| 128`). | Contract fit + headroom for bear ears and front-facing acrobatics |
| CCR-BV-5 | Bear: when `bodyLayer` is an animal body (`body_animal_stout`), load a **full-body atlas** and ignore `headMascotLayer` as an overlay. Remove the ears-on-human branch at `src/engine/stage/pixelArtFactory.ts:833`. | User clarification: a real bear, not a human with ears |
| CCR-BV-6 | Stage events `strike` / `impact` / `settled` (PB04 CCR-3) also carry `reactionCut` | The DOM banner must not re-animate on the hard cut |

---

## 1. Unified 3D → 2D back-view projection (640×360)

### 1.1 Pitch coordinate system (metres)

| Axis | Meaning | Key values |
| --- | --- | --- |
| `xM` | Lateral, from the goal centre. + is screen-right from the striker's view. | Touchlines ±34 (68 m pitch). Posts at **±3.66** (goal width 7.32). 6-yard box sides ±9.16. 18-yard box sides ±20.16. |
| `yM` | Height above the grass | Crossbar **2.44**. Ball centre at rest 0.11 (radius). Skied threshold 5.5. |
| `zM` | Distance in front of the goal line, toward the camera | Goal line **0**. Net back **−2.2**. 6-yard line **5.5**. Penalty spot **11**. 18-yard line **16.5**. Top of the D **20.15** (circle r 9.15 about the spot). Screamer zone 28–32. Centre-circle far edge **43.35**. Halfway line & centre spot **52.5**. |

The goal is a box: front frame at `z 0`, flat roof at `y 2.44` from `z 0` to `−2.2`, back stanchions at `(±3.66, 0..2.44, −2.2)`. The goal geometry follows the Laws of the Game. The 68 m width and the 5.5 m stripe width are stylization choices, not claims about any real stadium.

### 1.2 Camera model (all constants are integers or exact decimals)

| Constant | Value | Meaning |
| --- | --- | --- |
| `F` (focalLength) | **400 px** | Projected size = `F × metres / depth` |
| `CAM_Y` (eye height) | **2.9 m** | Constant in every framing (no crane). 0.46 m above the crossbar, so the roof shows as a thin sliver and the bar sits a few px below the boards. |
| `HORIZON_Y` | **176** | True vanishing row (level camera, lens-shift model) **and** the first row Pixi owns (§2.2) |
| `CENTER_X` | **320** | Principal column |
| `K = F·CAM_Y` | **1160** | Ground row ↔ depth constant |
| `NEAR` | **0.5 m** | Points closer than this are culled; segments are clipped |
| `camX` | **0 m in all 18 rows** | The goal stays centred, the keeper sits at column 320, and the striker gets his own lateral offset. That separates striker, keeper and ball path on screen. |
| `GAP` | **7.7 m** | `camZ − strikerZ` whenever the striker is on screen. At this depth a 1.85 m striker projects to 96 px. |

### 1.3 The one projection function

```ts
// src/engine/stage/backView.ts (proposed). Pure, unit-testable, the ONLY projection in the stage.
export const BV = { F: 400, CAM_Y: 2.9, HORIZON_Y: 176, CENTER_X: 320, NEAR: 0.5 } as const;
export const BV_K = BV.F * BV.CAM_Y; // 1160

export interface PitchPoint { readonly xM: number; readonly yM: number; readonly zM: number }
export interface BackViewCamera { readonly xM: number; readonly yM: number; readonly zM: number }
export interface ProjectedPoint {
  readonly screenX: number;          // integer
  readonly screenY: number;          // integer
  readonly perspectiveScale: number; // px per metre at this depth (NOT a sprite scale, see §1.4)
  readonly depthM: number;
}

export function projectPitch(p: PitchPoint, cam: BackViewCamera): ProjectedPoint | null {
  const depthM = cam.zM - p.zM;                 // the camera looks toward −z
  if (depthM < BV.NEAR) return null;            // culled (§1.5)
  const s = BV.F / depthM;
  return {
    screenX: Math.round(BV.CENTER_X + (p.xM - cam.xM) * s),
    screenY: Math.round(BV.HORIZON_Y + (cam.yM - p.yM) * s),
    perspectiveScale: s,
    depthM,
  };
}
```

**Signature rule.** The brief used both `projectPitch(xM, zM, yM)` and `projectPoint(xM, yM, zM)`. This spec keeps **one** object-parameter function, `projectPitch({ xM, yM, zM }, cam)`, so argument order can't be swapped. Every renderer goes through it: chalk lines, stripes (via the closed forms below, which are algebraically identical), posts, net nodes, keeper, striker, ball, shadows, trails and FX anchors. **One rounding path:** `Math.round` on the final screen coordinate, never on intermediate values.

**Closed forms for scanline work** (same maths, no per-pixel division by `projectPitch`):

- Ground row of depth `d`: `row = round(176 + 1160 / d)`
- Depth of ground row `y > 176`: `d(y) = 1160 / (y − 176)`, so `zM(y) = camZ − 1160 / (y − 176)`
- Lateral px per metre on ground row `y`: `(y − 176) / 2.9`, so `screenX = 320 + (xM − camX) · (y − 176) / 2.9`
- Nearest visible ground: `d_min = 1160 / 184 = 6.30 m`. A cue line must be at most **1.4 m behind the striker** (`GAP − d_min`) to appear below his feet.

### 1.4 `perspectiveScale` is never a sprite scale

`perspectiveScale` exists **only** to pick a drawn LOD frame and to size runtime-drawn 1 px geometry. Assigning it, or any non-integer value, to `sprite.scale`, a container scale, or a filter resample is **banned**. It's the same defect class as PB04 R-1 (fractional zoom → mixels). Scene-graph assert: every sprite `scale ∈ {1, −1}` on every frame, including during dollies. The only scaled image is the final present pass (PB04 §4) and the integer 2× punch-in (PB04 §5.9).

| Element | Size rule |
| --- | --- |
| Striker | Fixed drawn size (96 px figure) because `GAP` is fixed. Only the feet anchor is projected. |
| Keeper | Drawn LOD chosen from projected height `760 / depth` (§2.7) |
| Ball | Drawn LOD chosen from projected diameter `114.4 / depth` (§2.10) |
| Posts / crossbar | Stroke `w = max(1, round(48 / depth))` px (0.12 m bars) |
| Chalk lines | 1 px, with the near-weight rule in §2.4 |
| Net strands | 1 px between projected nodes. Plane drawn as dither when node spacing < 3 px (§2.6.3). |

### 1.5 Invariants (unit tests, `tests/engine/backView.test.ts`)

1. **Flush.** For any camera, `projectPitch({±3.66, 0, 0}).screenY === projectPitch({x, 0, 0}).screenY` for every `x`, and the post's bottom pixel row is drawn on that row (§2.6.1). Sweep it as in the verification log.
2. **Horizontal lines are horizontal.** `screenY` doesn't depend on `xM`.
3. **Ordering.** For ground points, a larger `zM` (closer) gives a larger `screenY`. Example at `camZ 25.2`: goal line 222 < 6-yard 235 < spot 258 < 18-yard 309.
4. **Near cull.** `depthM < 0.5` returns `null`. A line or arc segment is clipped **in 3D** at `zM = camZ − 0.5` before projection, never after. That avoids sign-flipped garbage when the half-field dolly passes the centre circle and the striker.
5. **No sprite scale** other than ±1 (§1.4).
6. **Striker gap.** Whenever the striker is on screen and not in a dolly flight, `camZ − strikerZ = 7.7 ± 0.05`.

### 1.6 Striker on screen

- At `GAP 7.7` the striker's feet are always at **y 327**, his crown at y 231, and his column is `320 + 400·xS/7.7` (51.9 px per metre).
- Run-ups move the striker in `z` by ≤ 1.2 m. The camera **dollies with him 1:1** (`lock` mode), so he never changes size.
- In dolly shots the camera keeps moving after the strike. The striker is **not** scaled up; his feet row rises past 360 and he slides out of the frame bottom. The script measured the exit 100–630 ms after contact (§3). He's culled when the sprite top passes y 360 or `depth < NEAR`.
- He returns only through a **reaction cut** (D-BV-5) to the scorer framing (`camZ = strikerZ + 7.7`).

### 1.7 Framings: idle + 5 tiers (set-up frame values from the script)

| Framing | Striker `zM` | `camZ` start → impact | Goal mouth (px) | Goal line / bar row | Keeper (proj → LOD) | Cue lines visible (row) | Distance read |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Idle / penalty arc** (between prompts) | 17.5 | 25.2 static | 116 (262–378) | 222 / 183 | 31 → S 30 | 6-yd 235 · spot 258 · **18-yd 309** (in front of the boots, inside the D) | "On the arc" |
| **`tap_in`** | 4.3 → 2.8–3.5 | **12.0** → 10.5–11.2 | **244** (198–442) | 273 / 191 | 68 → L 68 (XL 96 on the rush) | **6-yd 354** (behind his heels: he's inside it) | Huge looming goalmouth |
| **`inside_box`** | 12.2–12.3 → 11.5–11.7 | **19.9–20.0** → 19.2–19.4 | **148** (247–393) | 234 / 185 | 40 → M 44 | **Spot 305** (just ahead of the boots) · 6-yd 256 | Penalty-spot range (D-BV-2) |
| **`outside_box`** | 21.2–21.3 → 21.0 | **28.9–29.0** → 28.7 | **102** (270–370) | 216 / 182 | 27 → S 30 | **D arc 307–309 and 18-yd 269–270, both ahead of him** | Clearly outside box and D |
| **`screamer`** | 29.6–30.7 → 29.5–29.8 | **37.3–38.4** → **18.0** dolly | **78** (281–359) | 207 / 181 | 21 → XS 20, then M 44 at impact | 18-yd 229–232 · D 240–244 (far ahead) | 30 yards out, then a rocket dolly |
| **`half_field`** | 51.4–51.6 | **59.1–59.3** → **16.0** dolly | **50** (295–345) | 196 / 179 | 13 → XXS 14, then M 44 at impact | **Halfway line 347–352 (under/behind the feet)** · **centre-circle far arc 249** | Kick-off spot, distant goal, full sweep |

Mouth width alone gives a 4.9× ladder (244 → 50 px), and every tier owns a different cue line. Those are the two "unmistakable distance" signals.

### 1.8 Camera behaviours (replace PB04 §5.9)

| Mode | Rule | Used by |
| --- | --- | --- |
| `lock` | `camZ = strikerZ + 7.7` every tick (follows run-ups 1:1). `camX = 0`. | Tap In, Inside Box, Outside Box, idle, `miss_skied_over_the_bar` |
| `dolly` | Before `flightStart` (= contact + strike hit-stop): `lock`. From `max(flightStart, holdUntilMs)` to `impactAtMs`: `camZ = from + (to − from)·u^p`, where `u` is linear time progress and `from` is the lock depth at contact. After impact: hold at `to`. | Screamer (`p 1.0`), Half Field (`p 1.6` for lobs, `1.2` for the meteor), misses 16–17 (`p 1.0`, `to 20.5`) |
| `hold` | Inside `dolly`, `holdUntilMs` keeps the camera at the lock depth | Rabona gag (holds to 1067 ms) |
| `reactionCut` | 0 ms hard cut to the scorer framing (`camZ = strikerContactZ + 7.7`) with smoothing state reset (`camera-systems`: hard-cut + reset). Times in §3.3. | Screamer, Half Field, misses 16–17 |

- **Why `p 1.6` for lobs:** the ball must stay on screen at its apex. At `p 1.0` the lob apex reaches screen y −42. At `p 1.6` the camera is 19.4 m behind the ball at mid-flight, so a 9.5 m apex sits near y 40. The script confirmed 0 off-top ticks.
- **Camera stays ahead of the ball:** at least 8.1 m from it in every row (script: `minBallGap 8.1–9.3 m`), so the ball never comes nearer than its 16 px frame implies.
- **`camZ` is a float.** Only projected outputs are rounded. Shake (PB04 §5.4, ±8×6 px trauma²) and letterbox bars apply after projection, to the whole scene root, so they can't break the flush invariant.
- **`CameraPreset` mapping (no type change):** `close_box` → `lock` (6-yard framing); `penalty_arc` → `lock` (spot framing for inside-box goals) or `lock` + `dolly` to 20.5 + `reactionCut` (misses); `long_range` → `lock` (edge framing); `dramatic_shake` → `dolly` + 12 px letterbox + trauma; `full_pitch_pan` → `dolly` + 16 px letterbox (24 px + integer 2× punch-in on the rabona impact).
- **Reduce motion:** `lock` is unchanged. `dolly` holds the set-up framing, then hard-cuts to `to` at the **first tick at which the ball is ≥ 8 m ahead of the end camera**. A fixed offset such as `impactAtMs − 200` would cut in front of the ball in rows 10–11 and cull it for 50–80 ms. Computed cut times (script): row 10 **917**, row 11 **1067**, row 12 **1050**, row 13 **1800**, row 14 **1667**, row 15 **2000** ms. Misses skip the push-in and stay at the set-up framing. `impactAtMs` never moves (PB04 §5.1 time-preservation rule).

---

## 2. Back-view composition & pixel integrity

### 2.1 Layer stack & draw order (back to front)

| # | Layer | Source |
| :-: | --- | --- |
| 1 | Backdrop rows 0–175 (+ crowd / aurora overlays, LED text in board faces) | PNG (§2.2) |
| 2 | In-air beams (additive, 3 bands), **only while the camera is static** | Runtime |
| 3 | Pitch scanlines: stripes + apron, from row `176 + s` (§2.2.3) | Runtime (§2.3) |
| 4 | Ground light footprints (+1 lift) | Runtime (§2.5) |
| 5 | Chalk lines, spots, arcs | Runtime (§2.4) |
| 6 | Contact shadows (striker, keeper, ball) | Runtime |
| 7 | **Depth-sorted actor list**, `zM` ascending (farthest first). Ties break in this order: net back/sides/roof + back frame → ball when `z < 0` → front frame (posts + crossbar) → keeper → ball when `z ≥ 0` → striker. A ball's trail draws immediately before its ball. | Atlases + runtime |
| 8 | Optional actor shaft-LUT (PB04 §2.5.7) | Filter |
| 9 | Near FX (snow puffs at the striker, embers, impact frame) | Atlas |
| 10 | Letterbox bars, then integer 2× punch-in, then the present pass (PB04 §4) | Post |

`camX = 0` and `|x|` stays under 3.66 for the camera, so the camera is always laterally inside the goal box. Both side nets are therefore always **behind** a ball that is inside the goal, and the rule above needs no special cases. The keeper (`z 0.8`) always sorts in front of the frame. A ball rebounding off the post (`z ≥ 0`) sorts in front of the frame.

### 2.2 Backdrop PNG contract (AI-generated + quantized, then hand-checked)

#### 2.2.1 Authoring contract

| Item | Contract |
| --- | --- |
| Files | `public/art/stadiums/matchday-bg.png`, `christmas-bg.png`. Paths kept. **640×360** RGBA, 1-bit alpha (opaque), no `iCCP`/`gAMA`. |
| Rows 0–175 | **The backdrop.** Night sky (Christmas: aurora curtain), roof truss, floodlight towers with lamp heads, a **2-tier end stand directly behind the goal, seen face-on** (rows horizontal, centred on x 320), concourse gap, seeded crowd clusters, pine trees at the stand corners (Christmas), fairy lights along the roof edge and board tops (Christmas) |
| Rows 162–175 | **Perimeter LED boards**, full width, faces dark `led_board_off`, casing `board_casing`. **Row 175 is the boards' bottom edge.** Row 176 is the horizon and belongs to Pixi. |
| Rows 176–359 | Plain flat apron colour (`turf` step 1 / `xmas_snow_pitch` step 1): **zero lines, zero goal, zero actors, zero light pools**. Ignored at runtime (Pixi overdraws). Kept so the file still works as a loading poster. |
| In-air light shafts | Allowed **only above row 150**, each ending in a 2 px Bayer fade, so they never contradict the runtime ground footprints |
| Banned | Baked chalk lines, baked goal, baked actors, flat white snow areas > 600 px², real crests, sponsors, or stadium likenesses (PB04 §2.8) |

#### 2.2.2 Sidecar files

| File | Content |
| --- | --- |
| `{theme}-bg.meta.json` | `{ "horizonRow": 176, "boardRect": { "y": 162, "h": 14 }, "boardFaces": [{ "x", "w" }…], "lampHeads": [{ "x", "y" }…], "crowdRect": { "x", "y", "w", "h" }, "auroraRect"?: {…}, "skyTopHex": "#…" }`. Coordinates are measured on the approved PNG, never guessed. |
| `{theme}-crowd-up.png` | `crowdRect`-sized overlay, arms-up state (needed for `crowd_up`) |
| `christmas-aurora-up.png` | `auroraRect`-sized overlay, aurora +1 step (needed for `aurora_flash`) |
| LED text | Drawn at runtime into `boardFaces` (bitmap pixel font, 7 px caps) for `led_pulse` |

#### 2.2.3 Backdrop parallax (D-BV-3)

- **Never scaled** (non-integer resampling = mixels).
- **Horizontal:** none. `camX` is 0 in every row.
- **Vertical, downward only:** drop `s = camZ < 15 ? 2 : camZ < 30 ? 1 : 0` px, with 0.5 m hysteresis. Backdrop row `r` draws at `y = r + s`. Rows `0..s−1` are filled with `skyTopHex`. The pitch scan starts at row `176 + s`, so the boards' bottom edge and the first pitch row always touch.
- An upward shift is **banned**: it would leave a gap between the boards and the horizon. That is the seam defect the user reported.

### 2.3 Pitch scanline renderer (stripes, apron)

- For each row `y` in `[177 + s, 359]`: `zM(y) = camZ − 1160/(y − 176)`.
- **Mowing stripes run across the pitch** (horizontal bands), each **5.5 m** deep. Index `k = floor(zM / 5.5)`, colour by `k` parity. The boundaries sit exactly on the goal line, 6-yard line, penalty-spot depth and 18-yard line, so those lines land on stripe edges and the distance read gets stronger.
- **Behind the goal:** one stripe band (`zM ∈ [−5.5, 0)`), then flat **apron** to the boards.
- **Minimum band height 2 rows:** a band whose projected height `1160·5.5/d²` is under 2 rows, and every band beyond it, render as apron tone. This stops 1-row stripe flicker during dollies (bands near the goal fall under 2 rows when `d` > 56 m).
- **Lateral:** `|xM| > 34` (beyond the touchlines) is side apron (one step darker than the stripes). Per-row span is `320 ± (34 ∓ camX)·(y − 176)/2.9`.

| Theme | Stripe A / B | Apron | Notes |
| --- | --- | --- | --- |
| Matchday (lush emerald) | `turf` 2 `#206437` / 3 `#2A8331` | `turf` 1 `#1A4231` | Top step `#79AD52` reserved for glints (≤ 3% of pitch px) |
| Christmas (cool slate-blue snow) | `xmas_snow_pitch` 2 `#7599BD` / 3 `#9EC2D1` | `xmas_snow_pitch` 1 `#566C9F` | Never `#F2F7F7` outside glints. Darker trampled goalmouth patch (`zM ∈ [0, 5.5]`, `|xM| ≤ 5`) one step down, edge 2 px Bayer. **No flat white blobs.** |

### 2.4 Chalk lines (all projected, all 1 px crisp)

| Line | 3D geometry | Draw rule |
| --- | --- | --- |
| Goal line | `z 0`, `x −34..34` | Row `round(176 + 1160/camZ)`. Same row as the post bases (invariant 1). |
| 6-yard box | Front `z 5.5`, `x ±9.16`. Sides `x ±9.16`, `z 0..5.5`. | Front: 1 row. Sides: pixel-perfect Bresenham between projected ends. |
| Penalty spot | Disc r 0.11 at `(0, 0, 11)` | Ellipse: 2×1 px when `s < 12`, 3×1 when `s < 25`, else 4×2 |
| 18-yard box | Front `z 16.5`, `x ±20.16`. Sides `x ±20.16`, `z 0..16.5`. | As the 6-yard box |
| Penalty arc (D) | Circle centre `(0, 11)`, r 9.15, only the part with `z ≥ 16.5` (top at 20.15) | Sampled every 2° in 3D, near-clipped, projected, joined with pixel-perfect lines. Duplicate points dropped. |
| Halfway line | `z 52.5`, full width | 1 row |
| Centre circle + spot | Centre `(0, 52.5)`, r 9.15 (far edge 43.35) | As the D. Spot as the penalty spot. |
| Touchlines | `x ±34`, `z −5.5..∞` (clipped at near) | Bresenham. Usually off-frame except at Half Field set-up. |

- **Colour:** `pitch_line_chalk` step 2 `#EDEDE8` where `depth ≤ 30 m`, step 1 `#C7CDBC` beyond (cuts far-line sparkle). Christmas adds a 1 px `xmas_snow_pitch` step 1 shadow row under each horizontal line so chalk separates from the pale snow stripe.
- **Near weight:** horizontal lines get 2 rows where `1160·0.12/d² ≥ 1.5` (`d ≤ 9.6 m`; for example the 6-yard line at Tap In). Receding lines get a second px in chalk step 1 where `48/d ≥ 3` (`d ≤ 16 m`).
- **Crowding:** at long range lines converge (at `camZ 59.2`: goal 196, 6-yd 198, spot 200, box 203, D 206). If two horizontal lines fall under 2 rows apart, draw only the higher priority one: goal line > 18-yd > 6-yd > halfway > D > centre circle > spots.

### 2.5 Floodlight shafts (diagonal, never blobs)

| Footprint | Ground parallelogram `(xM, zM)` corners | Lights |
| --- | --- | --- |
| Key (left tower) | `(−6.2, 4) (−4.0, 4) (0.6, 24) (−2.4, 24)` | A diagonal band from the far-left goal area to the near striker lane. At `z 17.5` it spans `x −3.6..−0.9`, so the idle striker is lit. |
| Fill (right tower) | `(2.6, −2) (4.4, −2) (1.6, 7) (−0.2, 7)` | Right goalmouth, rim on the right post and keeper |

- Footprints are **pitch-fixed**: projected every frame with `projectPitch`, so they stay correct through every dolly.
- A lit px = its stripe step **+1**, warm 12% (`#438D36` / `#62A141`; snow `#A9C4C3` / `#D0DFD2`; PB04 §2.5 table). The edge toward the lamp is **hard**. The opposite long edge carries a 2 px Bayer strip. No ellipses, no +2 steps.
- **Coverage measured (script):** key 5.5–15.8%, total 15.6–16.6% across the idle, 6-yard, spot, edge, 18 m and 16 m framings. That is under the 16% / 24% caps.
- **In-air beams:** 3 additive trapezoid bands (alpha 0.06 / 0.10 / 0.14) from the PNG's `lampHeads` to the projected far edge of the footprint. Shown only while the camera is static. They fade out in 3 held steps (150 ms) when a dolly starts, hide instantly on a cut, and return after the cut settles.

### 2.6 Goal (runtime-drawn from 3D, no goal in any PNG)

#### 2.6.1 Frame

- Bar stroke `w = max(1, round(48/camZ))`: 4 px at 12 m, 2 px at 20–29 m, 1 px at 37 m and beyond.
- **Left post** columns `[sxL − w + 1, sxL]`. **Right post** columns `[sxR, sxR + w − 1]`. `sx` is the projected inner edge at `x ∓3.66`, so the mouth is exactly the 7.32 m opening.
- **Post rows** run from the crossbar's top row to **the goal-line row (inclusive)**. The bottom pixel of each post is on the goal line in every frame (invariant 1).
- **Crossbar** rows `[barRow − w + 1, barRow]`, where `barRow = projectPitch({x, 2.44, 0}).screenY`.
- **Back frame** (1 px, `goal_frame_white` step 1): stanchions at `(±3.66, 0..2.44, −2.2)`, ground bars, roof edges.
- Lit side `goal_frame_white` step 3, shadow side step 1. One step-0 shadow row at the post base on the turf.
- **Christmas candy-cane:** alternate `goal_frame_white` 3 and `xmas_candy_crimson` 2 in **0.25 m bands** (`max(2, round(0.25·s))` px): rows on the posts, columns on the crossbar. When `w ≥ 3`, offset the bands 1 px per column to suggest the spiral. Applied to both front and back frames.

#### 2.6.2 Thickness and roof read

From 2.9 m the flat roof shows as a sliver above the bar: 2 px at Tap In (rows 189–191), 0–1 px at long range. The roof-net bulge on top-corner goals is visible there.

#### 2.6.3 Damped-spring pixel net lattice

| Item | Rule |
| --- | --- |
| Rest nodes | 3D, **every 0.25 m**: back plane 30×10, each side net 9×10, roof 30×9. Projected every frame, so the net stays glued to the frame through dollies. |
| Strands | 1 px pixel-perfect lines between rounded projected nodes. Back `goal_net` step 1, sides step 0, roof edge highlight step 2. |
| Far fallback | If projected node spacing `100/depth` is under **3 px** (`depth > 33 m`), draw each net plane as a static 25% Bayer tint of `goal_net` step 0 with no strands. Switch back at 3.3 px (hysteresis). |
| Impulse | **Screen space.** A push "into the net" is nearly invisible from behind, so the ripple is drawn as a 2D displacement. Nodes within `R_eff` of the projected impact point `P` move **toward P** (contraction reads as "pushed away from the viewer") by `A_eff·(1 − dist/R_eff)²`. Roof nodes get an extra `−0.3·A_eff` (upward bulge). Side-net hits push those nodes outward in x. |
| Scaling | `A_eff = A · mouthPx/150`, `R_eff = R · mouthPx/150`, using the PB04 §5.6 presets (`soft` 2/8 … `legend` 12/20, with unchanged `f`, `ζ` and settle times). `mouthPx` is the projected post-to-post width at impact. |
| Settle | Damped spring on the fixed 60 Hz step. Snap to rest when |v| < 0.05 px/tick. Slow-mo divides `dt`. |
| Ball in net | After a goal impact the ball travels 0.3 m past the contact plane and drops one LOD, then falls (gravity 9.8 m/s² in 3D) to rest at the back of the net |

### 2.7 Goalkeeper: front-facing, LOD-drawn

Feet at `zM 0.8` (in front of the goal line). Front view, facing the camera. Projected height is `760 / (camZ − zK)`.

- The keeper's feet are only 1–7 px below the goal line (1.5 px at idle, 7 px at Tap In). Geometry can't give more at 0.8 m. "Clearly in front" comes from draw order (the keeper always occludes the line and posts) plus his contact shadow.

| LOD | Figure px | Cell | Anchor (feet, under the pelvis) | Poses | Picked when (`h_proj`, log-nearest) |
| --- | :-: | --- | --- | --- | --- |
| XL | 96 | 128×112 | (64,108) | `ready`, `set`, `rush`×2, `dive_low`×2, `beaten`, `recover` | > 80.8 (rush / rebound at Tap In) |
| L | 68 | 96×80 | (48,76) | **Full set** | 54.7–80.8 (Tap In) |
| M | 44 | 64×52 | (32,49) | **Full set** | 36.3–54.7 (Inside Box, Screamer & Half Field impacts, miss impacts) |
| S | 30 | 48×36 | (24,34) | **Full set** | 24.5–36.3 (idle, Outside Box) |
| XS | 20 | 32×24 | (16,23) | `ready`×2, `set`, `rush`×2, `dive_high`×2 | 16.7–24.5 (Screamer set-up; Reduce-motion holds) |
| XXS | 14 | 24×18 | (12,17) | `ready`×2, `set`, `rush`×2 | < 16.7 (Half Field set-up; row 13 backpedal under Reduce motion) |

- **Full set (front-facing):** `ready`×2, `set`, `dive_low`×2, `dive_high`×2 (lateral full stretch; fingertips may reach the bar row, never above it + 1 px), `save`, `parry`, `rush`×2, `beaten`, `recover` = 13 frames.
- **Hysteresis:** switch only when the new LOD's log error beats the current one by ≥ 0.08.
- **Anti-pop:** a swap that **reverses** the previous swap's direction (A → B → A) must wait ≥ 300 ms. Same-direction swaps during a dolly are free; they read as discrete zoom steps. Script swap times: rows 10–12 swap twice and rows 13–15 three times during the dolly, with no reversals.
- **Kit:** `keeper_kit_teal` 6-tone, `keeper_gloves`, 3×5 front number at L and XL only.
- In normal motion every dive happens at L, M or S. Under Reduce motion the camera holds the far framing longer, so row 11's dive plays at XS and row 13's backpedal at XXS. That's why those subsets include `dive_high` and `rush`.

### 2.8 Back-view striker (human)

| Item | Standard |
| --- | --- |
| Cell / figure | **96×128**, feet at y 124, anchor `{ x: 0.5, y: 0.96875 }` (CCR-BV-4). Figure **96 px** (crown y 28). Acrobatic and front-facing frames use 128×128 with anchor (64,124). |
| Read from behind | Back of the head: 3–4 hair clumps with strand lines and a crown highlight. Ears 2×3 px at the sides. Neck shadow. Collar back with 1 px trim. Two shoulder-blade folds and a spine crease. Sleeve hems. Elbows. Shorts with one fold. Sock band. **Boot heels and soles** visible on lifted feet. |
| **Back number** | **Bold 7×9 px digits**, 2 px strokes, glyphs in §5.2. Two digits + 1 px gap = 15×9, plus a 1 px outline in kit step 0, so the block is **17×11**, centred between the shoulder blades (cell y 50–60). Ink `jersey_number_ink`. A separate layer, **never mirrored** (when the body flips for left-footed frames, the number re-renders unflipped). Name bar above: optional, 3×5 font, max 8 chars. |
| Front (reactions) | `turn` (3/4), `celebrate_front`×2, `dejected_front`, `walk_front`×2 (rabona gag), front-facing `acrobatic`×3 (bicycle: he faces the camera). Front chest number **5×7**. Face recipe from PB04 §2.3 (front variant). |
| Back poses | `idle`×2, `run`×4, `windup`, `windup_hold`, `strike`, `strike_follow`, `sidefoot`, `chest_control`, `volley`, `trivela`, `rabona`×2, `lean_back`, `header_dive`×2 (3/4 back), `aura_charge` |
| Mirroring | Allowed (`scale.x = −1`) for left/right-foot variants. The number layer is exempt. |
| Ramps / colours | PB04 §2.6 ramps, 24–48 colours per frame, selout + rim (PB04 §2.2) |

### 2.9 Skin: real grizzly bear in a player jersey (`body_animal_stout`)

The user's clarification is binding: **a real brown/grizzly bear wearing a football jersey.** It is not a human with bear ears. The current ears-on-human code path (`pixelArtFactory.ts:833`) is replaced by a **full-body atlas** with the same frame list as §2.8 (CCR-BV-5).

| Part | Back view (96×128 cell, 96 px tall including ears) |
| --- | --- |
| Silhouette | **The grizzly shoulder hump** (the bear's signature mass) rising above the jersey collar. Broad rounded head (18–20 px wide from behind) with **two small round ears** (3×3 px, set wide). Thick neck merging into the hump. Barrel torso 40 px wide (human: 28). Short heavy legs. It reads as a bear by silhouette alone at 1×. |
| Fur | Ramp `bear_fur_grizzly` (placeholder; regenerate with `P.hueRampFrom` on the approved concept): `#2A1A1C #4A2A22 #6E3F2A #94603A #B58A55 #D2B47E`. The two top steps are the **grizzled tips** on the hump, head and shoulders, in 1–2 px clusters (never speckle). Fur clusters break the outline in 1 px tufts at the elbows, the hump and the backs of the legs. |
| Jersey | The team jersey stretched over the barrel torso. Sleeves end at the upper arm, with fur below. Seams pull diagonally from the hump. Same kit ramps as the human. |
| **Back number** | Same 7×9 bold block, centred on the broad back, **2 px lower** than on the human to clear the hump. Must read at 1× (BV-8). |
| Shorts / legs / feet | Shorts over thick haunches, then furred lower legs. **No boots.** Large paws with 4 cream claw pixels (`#D8CCB0`, 1 px each) per foot, and pads (`#1A1416`) visible on lifted feet. |
| Front frames | Snout (4×3 px muzzle in fur steps 3–4), 1 px nose `#1A1416`, 1 px eyes with catch-light, round ears. `celebrate_front`_2 = open-mouth roar (2×3 px mouth, 1 px fangs). **No human face, hair or ears.** |
| Occlusion | The bear is wider: head ±10, torso ±20, legs ±14 px. The §3 rows were verified against this silhouette (0/18 issues). |
| Integrity | Cosmetic only. Ranked bonus stays 0 (`.agent/rules.md` §5). Casual bonus is unchanged by this spec. |

Other animal skins follow the same rule: full-body replacement, back-view silhouette readable at 1×, 7×9 number on the back.

### 2.10 Ball

- **Drawn LOD frames only:** diameters **16 → 12 → 9 → 7 → 5 px**, picked from `p = 114.4 / depth` (0.22 m × hero 1.3 × 400).
- **Pinned at 16 px until contact.** In `lock` mode the camera dollies with the striker while the ball waits, so its depth shrinks during the run-up (row 10: 9.4 → 8.2 m, i.e. 12 → 16 px). The ball would visibly grow. LOD selection starts at contact, initialised at 16.
  - Thresholds: 16 when `d < 8.26`, 12 when `< 11.0`, 9 when `< 14.4`, 7 when `< 19.3`, else 5.
  - 0.3 m hysteresis. **Never below 5 px.**
- Each LOD has 8 roll rotations (the 5 px frame has 2). Classic and Hi-Vis Orange are palette swaps. Hi-Vis keeps its `#9C2B0C` selout at every LOD.
- **Contact shadow:** at `projectPitch({x, 0, z})`, width = LOD diameter, 1–2 rows, `turf` / snow step 0. It shrinks by 1 px per metre of height, minimum 2 px.
- **Knuckleball:** `knuckle_a` / `knuckle_b` swap every 6 ticks, plus a seeded ±0.15 m lateral wobble at 8 Hz (≈ ±1–2 px on screen).
- **Impact squash:** 1 tick `squash_h` / `squash_v` at the current LOD (drawn variants for LODs 16, 12 and 9; none at 7 and 5).

### 2.11 Trails, FX, shake, hit-stop (reused, back-view adaptations)

| System | Back-view rule |
| --- | --- |
| Trails (PB04 §5.7) | Samples are stored **in 3D** and re-projected every frame (they stay glued through dollies). Width = `min(spec width, floor(LOD/2))`. Tier mapping unchanged: none / `chalk_streak` / `cyan_ribbon` / `blaze` / `krillion_comet` (+ lightning), grey ribbon for the fingertip save. |
| Shake (PB04 §5.4) | Unchanged: trauma², max **±8 × ±6 px**, 1.6/s real-time decay, applied after projection to the scene root. The DOM never shakes. |
| Hit-stop (PB04 §5.5) | Unchanged: freezes the animation clock (camera curve included). Shake, banner and audio keep running. Cap 150 ms, Reduce motion 83 ms. |
| `snow_puff` | At projected contact points. Use `snow_puff_s` (8×6) where `depth > 14 m` (keeper dives at the M and S LODs). |
| `net_snow_shake` | 16 flakes spawn at projected crossbar and roof-node points, screen-space gravity 240 px/s², 600 ms |
| `snowburst` | Radial from the projected impact point, unchanged |
| `fireworks_red_gold`, `meteor_fireworks` | Sky band y 30–70, unchanged (the new backdrop keeps sky there) |
| `aurora_flash` | Swap in the `christmas-aurora-up.png` overlay for 700 ms, then swap back |
| `sleigh_silhouette` | Sky y 22–34, x 660 → −60, unchanged, no red nose |
| `crowd_up` / "ooh" dip | `{theme}-crowd-up.png` overlay swap / 1 px dip of the `crowdRect` |
| `led_pulse` | Tier-colour text in the `boardFaces` rects |
| `impact_frame`, `post_spark`, `static_burst_<tier>` | Unchanged. `post_spark` sits at the projected contact point on the post. |

---

## 3. 3D choreography: all 18 animations

### 3.1 Ball path model (pitch metres)

- **Ground track:** a quadratic Bézier from `ballStart (x, z)` to `ballTarget (x, z)`, with its control point at the chord midpoint + `curveX` laterally (+ = right).
- **Height:**
  - `roll`: `y = 0.11`.
  - `drive` / `curl`: linear from start to target + `4·(apexY − max(y0, yT))·t(1 − t)` bulge.
  - `lob` / `skied`: the same formula with a large apex.
  - `dip`: ease-out rise to `apexY` at `t 0.55`, then quadratic drop to `yT`.
- `t` is linear in flight time, from `flightStart` (contact + strike hit-stop) to `impactAtMs`. `ballTarget` is the point the ball reaches **at `impactAtMs`**: net contact (`z −2.2` back net, `−0.8` to `−1.2` side net), the bar, the glove, or the stand.
- The goal-line crossing comes 1–4 ticks earlier and is listed in the notes.

### 3.2 Master table

Coordinates are `(xM, zM)` or `(xM, yM, zM)`. "Striker" means start → contact position. The camera column shows start → impact `camZ`; `camX` is 0 in every row. Screen check columns come from the script and are the set-up framing unless marked.

**Spatial (new):**

| # | `GoalAnimationId` | Striker start → contact | `ballStart` | Path · `apexY` · `curveX` | `ballTarget` @ impact | Keeper start → action | `camZ` mode | Screen check |
| :-: | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `tap_in_back_post` | (1.6, 4.3) → (2.4, 3.5) | (1.9, 0.11, 3.05) after a ground cross from (−12, 0.11, 3.2) | roll · 0.11 · 0 | **(3.1, 0.12, −2.2)** back-low, far side | (0, 0.8) → `dive_low` to the near post (−2.2) at 400, wrong side | 12.0 → 11.2 `lock` | Striker x 403, mouth 198–442, 6-yd row 354. Impact target (413, 259), ball 16 → 9, keeper L. |
| 2 | `tap_in_rebound_poach` | (−1.3, 4.3) → (−1.1, 3.0) | First shot from (−0.9, 0.11, 3.8) to the parry at (0.5, 0.5, 0.9). Rebound lands at (−0.75, 0.11, 2.55) = poke start. | roll · 0.2 · 0 (rebound arc apex 0.9) | **(1.7, 0.15, −2.2)** | (0, 0.8) → `parry` at (0.5, 0.9) at 500 → `beaten` | 12.0 → 10.7 `lock` | Striker x 252. Target (368, 264), keeper L. |
| 3 | `tap_in_goal_line_walk_in` | (−1.2, 4.3) dribble → sidestep to (1.4, 2.8) | (0.95, 0.11, 2.4) at the final touch | roll (slow ≈ 3.8 m/s) · 0.11 · 0 | **(0.5, 0.11, −0.3)** just over the line | (0, 0.8) → `rush` to (−0.7, 2.3) by 300 → `dive_low` at the feet 450 → `beaten` | 12.0 → 10.5 `lock` | Keeper L → XL at 600. Target (339, 279). |
| 4 | `inside_box_near_post_drive` | (0.8, 12.2) → (0.75, 11.6) | (1.2, 0.11, 11.1) | drive · 0.5 · 0 | **(3.5, 0.3, −1.2)** inside of the near-post side net. Crosses the line at x 3.28, y 0.35. | **(−0.6, 0.8)** cheating far → late `dive_low` to (2.4) at 530–600, gloves short | 19.9 → 19.3 `lock` | Keeper x 307, striker x 362. Target (388, 227), keeper M. |
| 5 | `inside_box_penalty_finesse` | (−1.6, 12.3) → (−0.8, 11.5) | **(−0.4, 0.11, 11.0) on the spot** | curl · 0.45 · −0.6 | **(3.15, 0.3, −2.2)** far-low corner | (0, 0.8) → commits `dive_low` to the wrong side (−2.4) at 500 | 20.0 → 19.2 `lock` | Spot row 305 at the boots. Target (379, 225). |
| 6 | `inside_box_acrobatic_header_chip` (diving header, PB04 D-3) | (−1.4, 12.3) → (−0.9, 11.7), dives | Cross from (−9, 2.2, 13) to the head contact at (−0.85, 1.05, 11.2) at 600 | drive · 1.1 · 0 | **(1.9, 0.9, −2.2)** mid | (0, 0.8) → shifts (−0.8) → late `dive_low` | 20.0 → 19.4 `lock` | Target (355, 213), ball 12 → 5 |
| 7 | `outside_box_top_bins_curler` | (−2.0, 21.2) → (−1.4, 21.0) | (−0.95, 0.11, 20.5) | curl · 3.4 · **+1.8** | **(3.45, 2.01, −0.8)** top corner, inside the side net. Crosses at x 3.41, y 2.14. | (0, 0.8) → `dive_high` to (2.4) at 880–1050, fingers short | 28.9 → 28.7 `lock` | D row 309 and box row 270 **ahead** of him. Target (367, 188), keeper S. |
| 8 | `outside_box_dipping_knuckleball` | (1.6, 21.3) → (1.4, 21.0) | (0.95, 0.11, 20.5) | **dip** · 4.2 · 0, knuckle wobble | **(−0.45, 0.92, −2.2)**. Drops late: crosses under the bar at y 2.18. | (0, 0.8) → reads it high, late `dive_high` (0.3) at 1050 | 29.0 → 28.7 `lock` | Target (314, 202) |
| 9 | `outside_box_edge_half_volley` | (−1.3, 21.3) → (−1.2, 21.0) | Lofted clearance from (−0.6, 9.0, 27.0) (enters from the top) → chest at (−1.1, 1.35, 20.9) at 500 → bounce at (−0.75, 0.11, 20.6) at 800 | drive · 1.6 · 0 | **(1.6, 1.3, −2.2)** mid-right | (0, 0.8) → `dive_high` (1.0) at 1100 | 29.0 → 28.7 `lock` | Target (341, 197) |
| 10 | `screamer_30_yard_thunderbastard` | (−1.0, 30.7) → (−0.9, 29.5) | (−0.45, 0.11, 29.0) | drive · 2.6 · 0 | **Bar underside (0.6, 2.38, 0)** at 1000. Then drops, bounces at (0.65, 0.11, −0.6) and hits the net at (0.7, 0.9, −2.2) at 1200 (`netDelayMs` 200). | (0, 0.8) → barely moves, `dive_high` (0.2) at 950 | **38.4 → 18.0** `dolly p1.0` | Keeper XS → M. Striker exits at 800. Target (333, 188). |
| 11 | `screamer_bicycle_scorpion_kick` | (−0.8, 29.6), **facing the camera**, front `acrobatic`×3 | Cross from (−8, 3.0, 28) → overhead contact at **(−0.6, 1.9, 29.2)** at 800 | drive · 2.4 · 0 | **(2.4, 1.9, −2.2)** upper far | (0, 0.8) → `dive_high` (1.2) at 1000 | **37.3 → 18.0** `dolly p1.0` | Striker exits at 983. Target (365, 194).† |
| 12 | `screamer_banana_trivela_rocket` | (−3.6, 30.3) → (−3.3, 29.8), wide left, cutting in | (−2.85, 0.11, 29.3) | curl · 3.0 · **−6.0** (heads away left, then swerves right) | **(3.0, 1.5, −2.2)** far upper | (0, 0.8) → late scramble (`rush` from 850), `dive_high` (2.2) at 1100 | **38.0 → 18.0** `dolly p1.0` | Striker x 133. Target (379, 204). |
| 13 | `half_field_center_circle_lob` | (−1.2, 51.5) → (−1.1, 51.5) | (−0.7, 0.11, 51.0) | **lob · 9.5** · 0 | **(0.45, 0.74, −2.2)**. Drops under the bar at y 2.10. | **(0.6, 4.5) off his line** → `rush` reversed (backpedal) to (0.5, 1.2) → `dive_high` at 1850, too late | **59.2 → 16.0** `dolly p1.6` | Halfway row 349 behind the feet, circle far arc 249. Ball on screen at the apex. Keeper XXS → M. |
| 14 | `half_field_halfway_meteor_strike` | (−1.3, 51.6) `aura_charge` | (−0.85, 0.11, 51.1) | drive · 3.2 · 0 (flat meteor) | **(1.3, 1.5, −2.2)** | (0, 0.8) → `set` → `dive_high` (0.9) at 1750 | **59.3 → 16.0** `dolly p1.2` | Target (349, 207) |
| 15 | `half_field_no_look_rabona_wonder` | (1.3, 51.4) `rabona`×2 → `walk_front`, raising a finger | (0.9, 0.11, 50.9) | lob · 6.0 · 0 | **(−2.9, 1.45, −2.2)** far top-left. Crosses at y 2.12. | (0, 0.8) → `dive_high` (−2.0) at 2100 | **59.1 hold to 1067 → 16.0** `dolly p1.6` | Striker exits at 1333 (after the gag). Target (256, 208). |
| 16 | `miss_fingertip_save` | (−1.3, 18.1) → (−1.2, 17.5) | (−0.8, 0.11, 17.0) | drive · 2.4 · 0 | **Glove (3.0, 2.15, 0.8)** at 700 → deflects over: roof brush at (3.3, 2.44, −1.0) at 900 (`netDelayMs` 200) → exits (3.6, 3.6, −4) | (0, 0.8) → `dive_high` (2.6) at 450–650 → `save` | 25.8 → **20.5** `dolly p1.0` → reaction cut | Keeper M at impact. Target (381, 191). |
| 17 | `miss_hit_the_woodwork` | (1.4, 18.1) → (1.3, 17.5) | (0.85, 0.11, 17.0) | drive · 1.4 · 0 | **Left post inner face (−3.6, 1.2, 0)** at 620 → rebound lob (apex 0.6) to (−2.0, 0.11, 6.0) → rolls out of frame left | (0, 0.8) → `dive_low` (−1.0), beaten | 25.8 → **20.5** `dolly p1.0` → reaction cut | Target (250, 210), `post_spark` there |
| 18 | `miss_skied_over_the_bar` | (−1.2, 18.1) → (−1.1, 17.5) `lean_back` | (−0.7, 0.11, 17.0) | skied · 8.6 · 0 | **Into the stand (0.4, 8.6, −10)** at 1000 → screen (325, 111) inside the crowd band. Crosses the goal plane at **y 5.46** (over the bar). Ball LOD 16 → 12 → 9 → 7 → 5 on the way. | (0, 0.8) → `ready`, watches it go | 25.8 → 25.2 `lock` | No cut needed |

† The 60 Hz sampler's last tick before 1133 ms reads `camZ 19.6`. The curve gives exactly 18.0 at `impactAtMs`.

Rows 1–3 are inside the 6-yard box, 4–6 are around the penalty spot, 7–9 are behind the D, 10–12 are 29.5–29.8 m out, and 13–15 are at the halfway line.

**Timing (copied verbatim from `src/engine/stage/animationTimeline.ts`; do not change):**

| # | `durationMs` | contact | `impactAtMs` | Strike stop | Impact stop | Trauma (peak px) | Trail | Net | Slow-mo | Christmas FX (Winter only) |
| :-: | :-: | :-: | :-: | :-: | :-: | :-: | --- | --- | --- | --- |
| 1 | 1800 | 500 | 700 | – | 33 | 0 (0) | none | `soft` | – | – |
| 2 | 1800 | 833 | 1033 | parry 33 @ 500 | 33 | 0 (0) | none | `soft` | – | – |
| 3 | 1900 | 600 | 1300 | – | 33 | 0 (0) | none | `soft` | – | – |
| 4 | 2000 | 450 | 650 | – | 50 | 0.35 (1) | `chalk_streak` | `firm` | – | – |
| 5 | 2000 | 500 | 800 | – | 50 | 0.35 (1) | `chalk_streak` | `firm` | – | – |
| 6 | 2100 | 600 | 850 | 50 (head) | 0 | 0.35 (1) | `chalk_streak` | `firm` | – | – |
| 7 | 2300 | 550 | 1150 | 50 | 67 | 0.5 (2) | `cyan_ribbon` | `rip` | – | `net_snow_shake` |
| 8 | 2300 | 550 | 1200 | 50 | 67 | 0.5 (2) | `cyan_ribbon` | `rip` | – | `net_snow_shake` |
| 9 | 2400 | 800 | 1300 | 50 | 67 | 0.5 (2) | `cyan_ribbon` | `rip` | – | `net_snow_shake` |
| 10 | 2700 | 700 | 1000 | 50 | 117 (bar) | 0.85 (6) | `blaze` | `blast` (+200 ms) | – | `snowburst` + fireworks |
| 11 | 2800 | 800 | 1133 | 33 impact frame + 100 | 100 | 0.85 (6) | `blaze` | `blast` | – | `snowburst` + fireworks |
| 12 | 2700 | 650 | 1250 | 50 | 117 | 0.85 (6) | `blaze` | `blast` | – | `snowburst` + fireworks |
| 13 | 3400 | 500 | 2067 | 67 | 150 | 1.0 (8) | `krillion_comet` | `legend` | 400 ms @ 0.35× | `aurora_flash` + `sleigh_silhouette` |
| 14 | 3500 | 600 | 1867 | 33 impact frame + 34 | 150 | 1.0 (8) | `krillion_comet` + lightning | `legend` | 300 ms @ 0.35× | `aurora_flash` + `sleigh_silhouette` |
| 15 | 3500 | 700 | 2267 | 67 | 150 + 2× punch-in | 1.0 (8) | `krillion_comet` | `legend` | 300 ms @ 0.35× | `aurora_flash` + `sleigh_silhouette` |
| 16 | 1700 | 400 | 700 | – | 83 (glove) | 0.3 (1) | grey ribbon | `brush` (+200 ms) | – | – |
| 17 | 1700 | 400 | 620 | – | 100 (post) | 0.5 (2) | `chalk_streak` | none | – | – |
| 18 | 1700 | 400 | 1000 | – | 0 | 0 (0) | `chalk_streak` | none | – | – |

`snow_puff` stays ambient in Winter for all 18 (not gated by `supportsChristmasFx`). Matchday Screamer and Half Field keep `led_pulse`. All goals keep `crowd_up` (×2 swaps for Screamer and Half Field). Misses keep the "ooh" dip. Letterbox: 12 px (Screamer), 16 px (Half Field), 24 px on the rabona impact.

### 3.3 Beat notes (only what changes in back view)

**Celebrations at constant depth.**
- The old "run toward the camera" celebrations would now run under the camera.
- **Static tiers (1–9):** at C, the striker plays `turn` (83 ms), then `celebrate_front`_1 with a lateral run of 1.5 m toward the nearer touchline (the camera stays locked to his depth, so he keeps his size), then `celebrate_front`_2. A knee slide is lateral only.
- The bear uses the same timing with the roar on `_2`.

**Reaction cuts (D-BV-5),** 0 ms hard cut to `camZ = contactZ + 7.7`, after which the striker is in `celebrate_front` / `dejected_front`:

| # | Cut at (ms) | Why then |
| :-: | :-: | --- |
| 10 | 1650 | 450 ms after the net hit (1200 ms), so the `blast` bulge peak is seen first |
| 11 | 1650 | 417 ms after the impact stop |
| 12 | 1800 | After the impact stop + 433 ms net bulge |
| 13 | 2900 | After slow-mo (2217–2617) + 283 ms of crowd |
| 14 | 2700 | After slow-mo (2017–2317) + smoke wisp |
| 15 | 3000 | After slow-mo (2417–2717). The striker is already in `walk_front` with a raised finger: the gag pays off. |
| 16 | 1000 | 217 ms after the save stop: `dejected_front`, keeper relief in the background (S LOD) |
| 17 | 920 | 200 ms after the post stop, while the rebound rolls out |

The PB02 banner enters at `impactAtMs` and **must not re-animate on the cut** (CCR-BV-6). Under Reduce motion the cut is kept (a cut is not motion), with no dolly before it.

**Per tier:**
- **Tap In (1–3).** The cross in row 1 and the rush in row 3 start off-frame or at the frame edge. The keeper at L/XL fills the mouth, and the small gap he leaves is the whole joke. No shake.
- **Inside Box (4–6).** In row 5 the ball sits on the painted penalty spot (row 305). The `chalk_streak` trail runs up the screen toward the mouth.
- **Outside Box (7–9).** The D arc and the 18-yard line both sit **between** striker and goal in every frame. The curler (row 7) bows right, then hooks into the top corner. Row 9's clearance drops in from the top of the frame (it starts above and behind the camera).
- **Screamer (10–12).** Letterbox slides in during A. After contact the camera rides 8–9 m behind the ball (`dolly p1.0`), the striker drops out of the frame bottom, the keeper swaps XS → S → M, and impact lands at `camZ 18`. Row 10's bar shakes ±1 px for 300 ms with `post_spark` at the projected contact point.
- **Half Field (13–15).** The set-up shows the halfway line under/behind the boots, the centre-circle arc ahead, and a 50 px goal. The sweep passes over the centre circle; near-clipping (§1.5.4) is mandatory. Pitch stripes flow down the screen as the speed cue. Row 15 holds on the rabona gag for 300 ms (the ball shrinks 16 → 5 px as it flies away), then the dolly catches up. The 2× punch-in at impact is an integer crop.
- **Misses (16–18).** Rows 16 and 17 push in 25.8 → 20.5 so the save and the clang read at keeper LOD M. Row 18 stays locked: the skied ball climbs over the bar (y 5.46 at the goal plane), shrinks through all 5 LODs, and vanishes into the crowd band. Three crowd heads pop 1 px for 2 ticks.

---

## 4. Browser QA additions (extend PB04 §8; B-3 horizon is now 176, not 188)

Run on desktop (1280×720 @1, 1920×1080 @1, 1440×900 @2) and mobile (360×780 @3, 390×844 @3, 430×932 @3 + one real phone). Record each result in `.agent/sessionHandoff.md`. A check that wasn't run is reported as **not run**.

| ID | Check | Pass criteria |
| --- | --- | --- |
| **BV-1** | Flush | At all 6 framings and on every tick of rows 10–15, both posts' bottom pixel rows equal the goal-line row (screenshot + unit sweep) |
| **BV-2** | Distance ladder | Set-up mouth widths 244 / 148 / 102 / 78 / 50 px (±2). The cue lines in §1.7 visible at the listed rows (±1). A tester shown 5 unlabeled set-up frames sorts them correctly. |
| **BV-3** | No scaled sprites | Scene-graph assert: every sprite `scale ∈ {±1}` through all 18 rows. No `perspectiveScale` reaches a transform. |
| **BV-4** | Backdrop seam | PNG rows 0–175 are pixel-identical on stage (offset `s`). No baked line or goal anywhere. Boards' bottom edge always touches the first pitch row, including at every `s` step during the Half Field sweep. |
| **BV-5** | Stripes & lines | No stripe band under 2 rows. No 1-row flicker on the far apron during dollies (frame-diff). Chalk lines 1 px (2 px only per §2.4). No line closer than 2 rows to another. |
| **BV-6** | Ball visibility | The ball is never hidden behind the striker for more than 2 ticks after contact + 60 ms, for **both** human and bear skins. The ball LOD sequence matches §2.10. Never under 5 px. |
| **BV-7** | LOD stability | No keeper or ball LOD reversal (A → B → A) within 300 ms. Same-direction swaps during dollies are allowed. The ball shows 16 px from set-up to contact. |
| **BV-8** | Bear | Full-body bear: no human head, hair, face or ears pixels. Hump and round ears read at 1×. 7×9 back number legible. Claws on the feet. |
| **BV-9** | Near clipping | Recording of rows 13–15: no stray lines, flipped arcs or sprite flashes when the camera passes the centre circle and the striker |

PB04 B-1, B-2 (actor counts now per §2.7/§2.8), B-4 (footprints per §2.5), B-5, B-6, B-7 (candy-cane per §2.6.1) and B-8 stay in force.

---

## 5. Hand-off

### 5.1 To engineering (`antigravity/gemini-4-neon` for engine/camera; `codex/gpt-6.2-sol` for tests/utilities)

1. Implement §1.3 `projectPitch` plus the §1.5 invariants **first**, as pure functions with tests. Port the scratchpad checks: the flush sweep, per-row on-screen and occlusion checks against the 3-box striker silhouette (human: head ±7 / torso ±14 / legs ±10 px; bear: ±10 / ±20 / ±14), goal-line bisection, and shaft coverage.
2. Encode §3.2 as **data** (one row per `GoalAnimationId`, CCR-BV-2). Keep the timing fields byte-identical to the current table.
3. Build the pitch scanline renderer, chalk lines and runtime goal/net (§2.3–§2.6) before any art lands. They need no assets, so the flush and distance read can be verified in a browser immediately.
4. Use `PLACEHOLDER_ART` greyboxes at the §2.7–§2.9 cells and anchors until the user approves art (PB04 §3.4 gates).

### 5.2 Back-number glyphs (7×9, 2 px strokes, `#` = ink)

```
0        1        2        3        4        5        6        7        8        9
.#####.  ...##..  .#####.  .#####.  ....##.  #######  ..####.  #######  .#####.  .#####.
##...##  ..###..  ##...##  ##...##  ...###.  ##.....  .##....  .....##  ##...##  ##...##
##...##  .####..  .....##  .....##  ..####.  ##.....  ##.....  ....##.  ##...##  ##...##
##...##  ...##..  ....##.  ..####.  .##.##.  ######.  ######.  ....##.  .#####.  ##...##
##...##  ...##..  ...##..  .....##  ##..##.  .....##  ##...##  ...##..  ##...##  .######
##...##  ...##..  ..##...  .....##  #######  .....##  ##...##  ...##..  ##...##  .....##
##...##  ...##..  .##....  .....##  ....##.  .....##  ##...##  ..##...  ##...##  .....##
##...##  ...##..  ##.....  ##...##  ....##.  ##...##  ##...##  ..##...  ##...##  ....##.
.#####.  .######  #######  .#####.  ....##.  .#####.  .#####.  ..##...  .#####.  .####..
```

`#10` → `1` + 1 px gap + `0` = 15×9. Add the 1 px kit-step-0 outline → 17×11.

### 5.3 To the PM

- Decide D-BV-1 … D-BV-7 and CCR-BV-1 … CCR-BV-6 before engineering locks the timeline data and the asset manifest.
- The backdrop PNGs must be regenerated to §2.2. The current files fail it (baked lines, side angle, boards at about y 195–208).
- New art to commission or generate through the codixel gates:
  - back-view striker set (+ front reactions);
  - full-body bear set;
  - keeper LOD sets (§2.7);
  - ball LODs;
  - two overlays per theme + the meta JSON.
- PB04 can't be `done` until BV-1 … BV-9 and the kept B-checks are run in a browser and the user approves a back-view style frame (idle framing, both themes, human and bear).

**Open (not decided here):** whether other animal skins (PB07) get their own silhouettes or share the stout body · audio cue timing on reaction cuts (PB05) · idle framing stays fully static (no breathing dolly), so the striker size never drifts.

---

## Appendix A: verification script (exactly as run)

It produced every number marked "script" in this spec. Output summary: `FLUSH: 53010 samples, 0 mismatches` and `rows with issues: 0/18` across normal + Reduce motion × human + bear. Limitations: the striker and bear silhouettes are 3-box approximations, the keeper box is `0.3 × LOD` wide, and keeper motion is linear between start and target. Browser checks BV-1…BV-9 are still required.

```js
// Back-view verification for docs/pb04-backview-stage-spec.md (node bv_final.mjs). Pure, no deps.
const F = 400, CAM_Y = 2.9, H = 176, CX = 320, NEAR = 0.5, GAP = 7.7, K = F * CAM_Y, TICK = 1000 / 60;
const project = (p, cam) => { const d = cam.z - p.z; if (d < NEAR) return null;
  return { sx: Math.round(CX + F * (p.x - cam.x) / d), sy: Math.round(H + F * (cam.y - p.y) / d), d }; };
const L = (a, b, t) => a + (b - a) * t;
// ---- LOD pickers with log-hysteresis 0.08
const KEEPER_LODS = { XL: 96, L: 68, M: 44, S: 30, XS: 20, XXS: 14 };
const KEEPER_POSES = { XL: ['ready','set','rush','dive_low','beaten','recover'], L: 'FULL', M: 'FULL', S: 'FULL',
  XS: ['ready','set','rush','dive_high'], XXS: ['ready','set','rush'] };
const nearestLod = (h, table, cur) => { let best = cur, be = cur ? Math.abs(Math.log(h / table[cur])) : 1e9;
  for (const [k, v] of Object.entries(table)) { const e = Math.abs(Math.log(h / v)); if (e < be - (cur ? 0.08 : 0)) { best = k; be = e; } } return best; };
const BALL = { 16: 16, 12: 12, 9: 9, 7: 7, 5: 5 };
// ---- striker silhouettes (head, torso, legs half-widths; rows from crown)
const SIL = { human: [[0, 16, 7], [16, 52, 14], [52, 96, 10]], bear: [[0, 18, 10], [18, 56, 20], [56, 96, 14]] };
const hitsStriker = (px, py, r, sx, feet, sil) => sil.some(([a, b, hw]) =>
  py + r >= feet - 96 + a && py - r <= feet - 96 + b && Math.abs(px - sx) <= hw + r);
// ---- rows: S0,Sc (x,z) · B0 (x,z[,y]) · path · T (x,y,z) · cam · keeper {s,to,act,at,dive?} · cue lines · stops
const R = [
 ['tap_in_back_post',1800,500,700,0,[1.6,4.3],[2.4,3.5],[1.9,3.05],'roll',0.11,0,[3.1,0.12,-2.2],{s:12.0,e:11.2,m:'lock'},{s:[0,0.8],to:[-2.2,0.8],act:'dive_low',at:400},[['six',5.5]]],
 ['tap_in_rebound_poach',1800,833,1033,0,[-1.3,4.3],[-1.1,3.0],[-0.75,2.55],'roll',0.2,0,[1.7,0.15,-2.2],{s:12.0,e:10.7,m:'lock'},{s:[0,0.8],to:[0.5,0.9],act:'dive_low',at:300},[['six',5.5]]],
 ['tap_in_goal_line_walk_in',1900,600,1300,0,[-1.2,4.3],[1.4,2.8],[0.95,2.4],'roll',0.11,0,[0.5,0.11,-0.3],{s:12.0,e:10.5,m:'lock'},{s:[0,0.8],to:[-0.7,2.3],act:'rush',at:0,dive:['dive_low',450]},[['six',5.5]]],
 ['inside_box_near_post_drive',2000,450,650,0,[0.8,12.2],[0.75,11.6],[1.2,11.1],'drive',0.5,0,[3.5,0.3,-1.2],{s:19.9,e:19.3,m:'lock'},{s:[-0.6,0.8],to:[2.4,0.8],act:'dive_low',at:530},[['spot',11],['six',5.5]]],
 ['inside_box_penalty_finesse',2000,500,800,0,[-1.6,12.3],[-0.8,11.5],[-0.4,11.0],'curl',0.45,-0.6,[3.15,0.3,-2.2],{s:20.0,e:19.2,m:'lock'},{s:[0,0.8],to:[-2.4,0.8],act:'dive_low',at:500},[['spot',11],['six',5.5]]],
 ['inside_box_acrobatic_header_chip',2100,600,850,50,[-1.4,12.3],[-0.9,11.7],[-0.85,11.2,1.05],'drive',1.1,0,[1.9,0.9,-2.2],{s:20.0,e:19.4,m:'lock'},{s:[0,0.8],to:[-0.8,0.8],act:'dive_low',at:650},[['spot',11],['six',5.5]]],
 ['outside_box_top_bins_curler',2300,550,1150,50,[-2.0,21.2],[-1.4,21.0],[-0.95,20.5],'curl',3.4,1.8,[3.45,2.01,-0.8],{s:28.9,e:28.7,m:'lock'},{s:[0,0.8],to:[2.4,0.8],act:'dive_high',at:880},[['D',20.15],['box',16.5]]],
 ['outside_box_dipping_knuckleball',2300,550,1200,50,[1.6,21.3],[1.4,21.0],[0.95,20.5],'dip',4.2,0,[-0.45,0.92,-2.2],{s:29.0,e:28.7,m:'lock'},{s:[0,0.8],to:[0.3,0.8],act:'dive_high',at:1050},[['D',20.15],['box',16.5]]],
 ['outside_box_edge_half_volley',2400,800,1300,50,[-1.3,21.3],[-1.2,21.0],[-0.75,20.6],'drive',1.6,0,[1.6,1.3,-2.2],{s:29.0,e:28.7,m:'lock'},{s:[0,0.8],to:[1.0,0.8],act:'dive_high',at:1100},[['D',20.15],['box',16.5]]],
 ['screamer_30_yard_thunderbastard',2700,700,1000,50,[-1.0,30.7],[-0.9,29.5],[-0.45,29.0],'drive',2.6,0,[0.6,2.38,0],{s:38.4,e:18,m:'dolly',p:1.0},{s:[0,0.8],to:[0.2,0.8],act:'dive_high',at:950},[['box',16.5],['D',20.15]]],
 ['screamer_bicycle_scorpion_kick',2800,800,1133,133,[-0.8,29.6],[-0.8,29.6],[-0.6,29.2,1.9],'drive',2.4,0,[2.4,1.9,-2.2],{s:37.3,e:18,m:'dolly',p:1.0},{s:[0,0.8],to:[1.2,0.8],act:'dive_high',at:1000},[['box',16.5],['D',20.15]]],
 ['screamer_banana_trivela_rocket',2700,650,1250,50,[-3.6,30.3],[-3.3,29.8],[-2.85,29.3],'curl',3.0,-6.0,[3.0,1.5,-2.2],{s:38.0,e:18,m:'dolly',p:1.0},{s:[0,0.8],to:[2.2,0.8],act:'rush',at:850,dive:['dive_high',1100]},[['box',16.5],['D',20.15]]],
 ['half_field_center_circle_lob',3400,500,2067,67,[-1.2,51.5],[-1.1,51.5],[-0.7,51.0],'lob',9.5,0,[0.45,0.74,-2.2],{s:59.2,e:16,m:'dolly',p:1.6},{s:[0.6,4.5],to:[0.5,1.2],act:'rush',at:1300,dive:['dive_high',1850]},[['half',52.5],['ccFar',43.35]]],
 ['half_field_halfway_meteor_strike',3500,600,1867,67,[-1.3,51.6],[-1.3,51.6],[-0.85,51.1],'drive',3.2,0,[1.3,1.5,-2.2],{s:59.3,e:16,m:'dolly',p:1.2},{s:[0,0.8],to:[0.9,0.8],act:'dive_high',at:1750},[['half',52.5],['ccFar',43.35]]],
 ['half_field_no_look_rabona_wonder',3500,700,2267,67,[1.3,51.4],[1.3,51.4],[0.9,50.9],'lob',6.0,0,[-2.9,1.45,-2.2],{s:59.1,e:16,m:'dolly',p:1.6,hold:1067},{s:[0,0.8],to:[-2.0,0.8],act:'dive_high',at:2100},[['half',52.5],['ccFar',43.35]]],
 ['miss_fingertip_save',1700,400,700,0,[-1.3,18.1],[-1.2,17.5],[-0.8,17.0],'drive',2.4,0,[3.0,2.15,0.8],{s:25.8,e:20.5,m:'dolly',p:1.0,miss:1},{s:[0,0.8],to:[2.6,0.8],act:'dive_high',at:450},[['box',16.5]]],
 ['miss_hit_the_woodwork',1700,400,620,0,[1.4,18.1],[1.3,17.5],[0.85,17.0],'drive',1.4,0,[-3.6,1.2,0],{s:25.8,e:20.5,m:'dolly',p:1.0,miss:1},{s:[0,0.8],to:[-1.0,0.8],act:'dive_low',at:450},[['box',16.5]]],
 ['miss_skied_over_the_bar',1700,400,1000,0,[-1.2,18.1],[-1.1,17.5],[-0.7,17.0],'skied',8.6,0,[0.4,8.6,-10],{s:25.8,e:25.2,m:'lock'},{s:[0,0.8],to:[0,0.8],act:'ready',at:9999},[['box',16.5]]],
].map(([id,dur,c,i,stop,S0,Sc,B0,type,apex,curve,T,cam,kp,cue]) => ({id,dur,c,i,stop,S0,Sc,B0,type,apex,curve,T,cam,kp,cue}));
function ballAt(r, t) { const [bx, bz, by0 = 0.11] = r.B0, [tx, ty, tz] = r.T;
  const cx = (bx + tx) / 2 + r.curve, cz = (bz + tz) / 2;
  const x = (1 - t) ** 2 * bx + 2 * (1 - t) * t * cx + t * t * tx, z = (1 - t) ** 2 * bz + 2 * (1 - t) * t * cz + t * t * tz;
  let y; if (r.type === 'roll') y = L(by0, ty, t);
  else if (r.type === 'dip') { const tp = 0.55; y = t < tp ? L(by0, r.apex, 1 - (1 - t / tp) ** 2) : L(r.apex, ty, ((t - tp) / (1 - tp)) ** 2); }
  else y = L(by0, ty, t) + 4 * Math.max(0, r.apex - Math.max(by0, ty)) * t * (1 - t);
  return { x, y, z }; }
function keeperPose(k, ms, r) { if (ms >= r.i) return r.id.startsWith('miss') ? (r.id.includes('fingertip') ? 'save' : 'recover') : 'beaten';
  if (k.dive && ms >= k.dive[1]) return k.dive[0]; if (ms >= k.at) return k.act; if (ms >= k.at - 150) return 'set'; return 'ready'; }
function keeperPos(k, ms, r) { const a = k.act === 'ready' ? 0 : Math.min(1, Math.max(0, (ms - k.at) / Math.max(1, r.i - k.at)));
  return { x: L(k.s[0], k.to[0], a), y: 0, z: L(k.s[1], k.to[1], a) }; }
function simulate(r, sil, reduced) {
  const msgs = [], gap0 = r.cam.s - r.S0[1]; const flightStart = r.c + r.stop, dur = r.i - flightStart;
  const fromZ = r.Sc[1] + gap0; let cutMs = null;
  if (reduced && r.cam.m === 'dolly' && !r.cam.miss) { // first tick the ball is >= 8 m ahead of the end camera
    for (let ms = flightStart; ms <= r.i; ms += TICK) { const t = (ms - flightStart) / dur; if (r.cam.e - ballAt(r, t).z >= 8) { cutMs = Math.ceil(ms / TICK) * TICK; break; } } }
  const swapLog = []; let lastDir = 0, kLod = null, bLod = '16', occ = 0, maxOcc = 0, offTop = 0, minGap = 1e9, lodSwaps = [], exitMs = null, last = null;
  for (let ms = 0; ms <= r.i + 0.01; ms += TICK) {
    const a = Math.min(1, ms / r.c); const sX = L(r.S0[0], r.Sc[0], a), sZ = L(r.S0[1], r.Sc[1], a);
    let camZ = sZ + gap0;
    if (r.cam.m === 'dolly' && ms >= flightStart) {
      if (reduced) camZ = r.cam.miss ? fromZ : (cutMs !== null && ms >= cutMs ? r.cam.e : fromZ);
      else { const d0 = Math.max(flightStart, r.cam.hold ?? 0); const u = ms < d0 ? 0 : Math.min(1, (ms - d0) / (r.i - d0)); camZ = fromZ + (r.cam.e - fromZ) * u ** r.cam.p; } }
    const cam = { x: 0, y: CAM_Y, z: camZ };
    // keeper LOD + pose coverage
    const kp = project(keeperPos(r.kp, ms, r), cam); if (kp) { const nl = nearestLod(F * 1.9 / kp.d, KEEPER_LODS, kLod);
      // anti-pop: a swap that REVERSES the previous swap direction must wait >= 300 ms; monotonic swaps (dolly) are free
      const order = Object.keys(KEEPER_LODS), dir = kLod ? Math.sign(order.indexOf(nl) - order.indexOf(kLod)) : 0;
      const reversal = dir !== 0 && lastDir !== 0 && dir !== lastDir && ms - lodSwaps.at(-1) < 300;
      if (nl !== kLod && !reversal) { lodSwaps.push(ms); if (kLod) lastDir = dir; kLod = nl; } const pose = keeperPose(r.kp, ms, r); const set = KEEPER_POSES[kLod];
      if (set !== 'FULL' && !set.includes(pose)) msgs.push(`keeper pose ${pose} @${Math.round(ms)}ms missing at LOD ${kLod}`); }
    const sp = project({ x: sX, y: 0, z: sZ }, cam); const strikerOn = sp && sp.sy - 96 < 360;
    if (!strikerOn && exitMs === null && ms > r.c) exitMs = Math.round(ms);
    if (ms < flightStart) continue;
    const t = Math.min(1, (ms - flightStart) / dur), b = ballAt(r, t), bp = project(b, cam);
    if (!bp) { msgs.push(`ball culled @${Math.round(ms)}ms`); continue; }
    minGap = Math.min(minGap, camZ - b.z); if (bp.sy < 0 && r.type !== 'skied') offTop++;
    if (ms >= r.c) bLod = nearestLod(F * 0.22 * 1.3 / bp.d, BALL, bLod); // pinned at 16 before contact
    const behind = b.z < sZ; if (behind && strikerOn && ms - flightStart > 60 && hitsStriker(bp.sx, bp.sy, +bLod / 2, sp.sx, sp.sy, sil)) { occ++; maxOcc = Math.max(maxOcc, occ); } else occ = 0;
    last = { camZ, bp, sp, strikerOn };
  }
  if (maxOcc > 2) msgs.push(`ball hidden ${maxOcc} ticks`); if (offTop) msgs.push(`ball off top ${offTop} ticks`);
  swapLog.push(...lodSwaps.slice(1).map(Math.round));
  if (last.strikerOn && hitsStriker(last.bp.sx, last.bp.sy, 1, last.sp.sx, last.sp.sy, sil)) msgs.push('target hidden by striker');
  if (last.bp.sx < 0 || last.bp.sx > 639) msgs.push('target off-screen');
  return { swaps: swapLog, msgs: [...new Set(msgs)], cutMs: cutMs && Math.round(cutMs), minGap, exitMs, camZ: last.camZ, target: [last.bp.sx, last.bp.sy], kLod, bLod };
}
// ---- 1. flush invariant
let n = 0, bad = 0; for (let cz = 9; cz <= 62; cz += 0.01) for (const cx of [-1.5, -0.5, 0, 0.7, 2]) {
  const cam = { x: cx, y: CAM_Y, z: cz }, gl = project({ x: 0, y: 0, z: 0 }, cam).sy;
  for (const px of [-3.66, 3.66]) { n++; if (project({ x: px, y: 0, z: 0 }, cam).sy !== gl) bad++; } }
console.log(`FLUSH: ${n} samples, ${bad} mismatches`);
// ---- 2. per row: set-up checks + 3 simulations
let issues = 0;
for (const r of R) { const cam = { x: 0, y: CAM_Y, z: r.cam.s }, msgs = [];
  if (Math.abs(r.cam.s - r.S0[1] - GAP) > 0.05) msgs.push('gap != 7.7');
  const st = project({ x: r.S0[0], y: 0, z: r.S0[1] }, cam), kp = project({ x: r.kp.s[0], y: 0, z: r.kp.s[1] }, cam);
  if (st.sy > 352) msgs.push('striker feet off-screen');
  for (const [nm, z] of r.cue) { const p = project({ x: 0, y: 0, z }, cam); if (!p || p.sy > 358) msgs.push(`cue ${nm} hidden`); }
  const kl = nearestLod(F * 1.9 / kp.d, KEEPER_LODS, null);
  for (const [name, sil] of Object.entries(SIL)) { const hw = name === 'bear' ? 32 : 24;
    if (Math.abs(st.sx - kp.sx) < hw + Math.round(0.3 * KEEPER_LODS[kl]) && st.sy - 96 < kp.sy) msgs.push(`${name}/keeper overlap at set-up`); }
  const N = simulate(r, SIL.human, false), B = simulate(r, SIL.bear, false), RM = simulate(r, SIL.human, true), RMB = simulate(r, SIL.bear, true);
  const all = [...msgs, ...N.msgs.map(m => 'normal: ' + m), ...B.msgs.map(m => 'bear: ' + m), ...RM.msgs.map(m => 'reduced: ' + m), ...RMB.msgs.map(m => 'reduced+bear: ' + m)];
  // goal-line crossing
  let cross = 'contact before line'; if (r.T[2] <= 0) { let lo = 0, hi = 1; for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (ballAt(r, m).z > 0) lo = m; else hi = m; }
    const b = ballAt(r, hi); cross = `x${b.x.toFixed(2)} y${b.y.toFixed(2)}`;
    if (!r.id.startsWith('miss') && !r.id.includes('thunder') && !(Math.abs(b.x) < 3.55 && b.y > 0 && b.y < 2.33)) all.push('crosses outside mouth'); }
  if (all.length) issues++;
  console.log(`${r.id.padEnd(34)} setup striker x${st.sx} keeper ${kl} | impact camZ ${N.camZ.toFixed(1)} target (${N.target}) keeper ${N.kLod} ball ${N.bLod}px | minGap ${N.minGap.toFixed(1)} | exit ${N.exitMs ?? '-'} | keeper swaps @${N.swaps.join('/') || '-'} | RM cut ${RM.cutMs ?? '-'} | cross ${cross}${all.length ? '\n   !! ' + all.join('; ') : ''}`);
}
console.log(`rows with issues: ${issues}/${R.length}`);
```

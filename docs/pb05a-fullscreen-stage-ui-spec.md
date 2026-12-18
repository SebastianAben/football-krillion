# PB05a Spec: Full-Screen Stadium Viewport & Floating Bottom-Centre Prompt UI

| Attribute | Value |
| --- | --- |
| Status | Design spec, ready for engineering. No code has been written for PB05a. |
| Date | 12 December 2026 |
| PBI | `PB05a` (`.agent/implementationPhases.md`), acceptance `F03` (`.agent/PRD.md` §9), layout decision PRD §3.2 / §11 (12 Dec 2026) |
| Builds on | `docs/design-system.md` (tokens, §3.3–3.4 shell, §5 motion), `docs/pb02-match-ui-spec.md` (beats, focus, copy), `docs/pb04-backview-stage-spec.md` (§1.7 framings, horizon 176), `docs/pb05-daily-casual-audio-spec.md` |
| Supersedes | design-system §3.3 rows "Shell" and the z-index line, design-system §3.4 (the hybrid split shell and its mobile budget), pb02 §1.3 layout, pb02 §1.7 "suggestions open below on desktop" |
| Skills applied | `game-ui-ux` (anchors, safe areas, one scaling policy, screen stack, event-driven HUD), `emil-design-eng` + `animate` (frequency gate, transform/opacity only, custom curves, reduced motion ships with the motion), `choreograph` (cast, relationships, one entrance per container), `pixijs` (nearest, present pipeline) |
| Engineering owners (rules §9) | Stage fit + Pixi windowed overscan: **critical**, `antigravity/gemini-4-neon`. Shell layering, dock, HUD, hooks, CSS: `codex/gpt-6.2-sol` (high) or Gemini. PM reviews everything. |

## Verification log (what was actually run, and what was not)

| Check | How | Result |
| --- | --- | --- |
| Fit algorithm §2 over 19 viewport/DPR cases | Throwaway Node script in the session scratchpad (outside the repo). It implements §2.3–§2.6 exactly. It was run twice: first with a "striker feet clear of the dock" constraint, then with the final §2.5 P3 ("the minimum suggestion list clears the idle goal"). | Table in §2.7 (final run). Every case keeps the protected action rect fully visible. The only miss is the 844×390 landscape phone (banner band does not fit, handled in §7.1). One case pillarboxes (32:9). Versus the first run, the final P3 cuts the top-row crop on desktop (1280×800: 57 → 23 rows), and 1440×900@1 becomes integer instead of sharp. |
| Stage geometry used | Read from `docs/pb04-backview-stage-spec.md` §1.7 and `src/engine/stage/pitchProjection.ts` (`HORIZON_Y = 176`, `VIEWPORT 640×360`) | Idle goal mouth x 262–378, bar row 183, goal line 222. Widest mouth (Tap In) x 198–442. Striker feet row 327 (+shadow ≈ 333). Distance cue lines down to row 354. |
| Backdrop content in cropped rows | Looked at `public/art/stadiums/matchday-backview-backdrop.png` (640×176) | Floodlight lamp heads sit at about y 15–45 near x 25–65 and 575–615, and the roof truss at about y 50–100. Top crops of 13–35 rows (most landscape cases) keep the roof. Crops of 88–132 rows (1440×900@1, ultrawide) lose the lamp heads and part of the roof, but on those viewports the lamps are also outside the horizontal window or under the HUD. |
| PAR vs per-tick clip extents | **Not validated.** The PAR comes from set-up framings and cue lines only. | Possible exits: curler/trivela ball paths, the Tap In keeper rush (XL 96 px), and the skied-miss apex against top crops. `V-FS1` adds a sampler sub-check (§9). |
| Score/pips timing | Read `src/engine/match/matchReducer.ts` (lines ~396, ~481) and `useMatchFlow.ts` `shots` / `answerSubstate` | `baseScore` and `results` (which drive the HUD pips) update **at the verdict**, before impact. `answerSubstate` returns the verdict during `reveal_awaiting_impact`. Both spoil the shot today, and §4.2 / §8.1 rows 6a–6b fix them. |
| Keyboard heights | **Assumed**, not measured: iOS portrait ≈ 336 px (keyboard + accessory bar), Android Gboard ≈ 280 px, iPad ≈ 400 px | The algorithm reads the real `visualViewport` at runtime. The §2.7 keyboard columns are estimates for review only. |
| Safe-area insets | Tables assume `env(safe-area-inset-*) = 0`. That is a normal Safari or Chrome tab and Playwright device emulation. | In standalone PWA mode on a notched iPhone, add 47 px at the top and 34 px at the bottom. Every formula adds `env()` explicitly. |
| Browser / device rendering | **Not run.** This is a spec. | `V-FS1`…`V-FS8` (§9) define the checks. |

---

## 0. Decisions at a glance

| # | Decision | Why |
| --- | --- | --- |
| D1 | **One persistent stage layer.** `PixelStadiumStage` is mounted once as a `position: fixed; inset: 0` layer behind everything, for lobby, match, summary and every tab. Chrome switches through a `data-shell-mode` attribute. It is never re-parented. | Re-parenting reboots WebGL and reloads atlases (PB04 lifecycle). It also means kickoff causes **zero refit**: the lobby and the match use the same fit. |
| D2 | **Scale comes from a protected rect, not "cover" or "contain".** Scale = largest value that keeps the **Protected Action Rect** (PAR, logical x 184–456, y 160–356) visible between the HUD and the reveal pill. It is capped at horizontal cover in landscape and widened to a target view width in portrait (§2). | Cover crops the goal on phones, and contain leaves black boxes everywhere. The PAR is the part that has to stay visible. |
| D3 | **Never bleed sideways. Bleed downward with real pitch.** The sides are always cropped (pillarbox only beyond about 2.6:1). Below row 359, Pixi renders **projected pitch overscan** through the same `projectPitch` path. No DOM colour slabs. | The backdrop is 640 px wide and scaling it is banned. Turf continuing toward the camera reads as a lower broadcast angle. A flat band would be the "black box" the brief rules out, and it would seam against scrolling mowing stripes. |
| D4 | **Goal-high composition.** The goal sits in the upper part of the screen. The frame is placed so that the dock **plus its minimum suggestion list** stays below the idle goal line. The near-pitch overscan carries the dock. | This keeps the goal mouth and keeper visible while typing on every viewport (PRD §3.2). The trade-off is explicit: while answering, the dock covers the striker's legs on desktop (feet 620 vs dock top 560 at 1280×800), and an open list also covers his back number. During the reveal the dock is gone, so the striker, number and celebration are fully visible. |
| D5 | **Integer first, sharp second.** Use whole device-pixel scales when they satisfy every constraint. Otherwise use the existing sharp present path (integer prescale k, browser bilinear downsample). At DPR 1 this is a documented, deliberate soft fallback. | Integer mode renders at 1× with CSS `pixelated`: crispest and cheapest. Sharp mode never produces mixels. |
| D6 | **No backdrop blur.** The HUD, dock and pill use the solid `--fk-scrim` / `--fk-dock-bg` plates with a hard 3 px plinth. | Blurring a canvas that animates at 60 fps recomposites every frame on mobile. It also breaks the brand's "hard plinth, no blurred shadow" rule (design-system §1.3). |
| D7 | **The dock collapses at `reveal_awaiting_impact`, and verdict colour first appears at impact.** The input exits in its neutral locked style. The stage tells the result first, then the pill confirms it. | It keeps the shot as the reveal, and the full pitch is clear for the run-up, NPC gimmicks and celebration (PRD §3.2). |
| D8 | **Suggestions always open upward** on every breakpoint. Visible rows are capped by the distance from the card top to the idle goal line. If even 2 rows don't fit, a **keyboard lift** (transform only) raises the stage. | The list can never clip off-screen, and the goal mouth stays visible while typing (PRD §3.2). |

---

## 1. Layer model & shell modes

### 1.1 Layer stack (replaces design-system §3.3 z-index line)

| z | Token | Layer | Contents | Pointer |
| --- | --- | --- | --- | --- |
| 0 | `--z-stage` | **Stage layer** (`fixed inset-0`, overflow hidden) | Pixi canvas, pillarbox bezel (32:9 only), interim bezel band (§2.9) | none (canvas is `aria-hidden`; the layer keeps `role="img"`) |
| 10 | `--z-stage-overlay` | Stage overlays (`fixed inset-0`, `pointer-events: none`) | `StageBanner`, `KickOffPlate`, `EquippedStrikerPlate` (desktop variant, `pointer-events: auto` on itself), debug safe-zone overlay | children opt in |
| 15 | `--z-page` | Page layer | Locker Room, Gacha, Leaderboard pages (opaque `--fk-bg-base`, own scroll) | auto |
| 20 | `--z-hud` | Top bar | Match HUD **or** nav bar (same container, §3) | auto |
| 25 | `--z-dock` | Floating panels | Match dock (prompt + input + upward list), reveal pill, lobby panel, Full Time panel | auto |
| 40 | `--z-nav` | Mobile bottom tab bar | Out of match only | auto |
| 45 | `--z-debug` | Debug drawer | `?debug=1` only | auto |
| 50 | `--z-sheet` | Sheets / modals | `MatchMenuSheet`, `ShareSheet`, `ReportMissingAnswerSheet` | auto, focus-trapped |
| 60 | `--z-toast` | Toast | During a match it moves to the **top**, under the HUD (§7.4) | none |

The suggestion list lives inside the dock's stacking context. It never reaches the HUD because rows are capped (§5.4), so it needs no z-index of its own.

### 1.2 Shell modes (`data-shell-mode` on the shell root)

| Mode | When (`activeTab`, `ui.beat`) | Stage | Top bar | Floating panel | Bottom nav |
| --- | --- | --- | --- | --- | --- |
| `lobby` | Play tab, `lobby` / `starting` | Live, idle framing | Nav variant | Lobby panel (§6.1) | Mobile: visible |
| `match` | `preview` … `finishing` | Live | Match HUD | Dock / reveal pill | Hidden |
| `summary` | `summary` | Live, idle framing | Nav variant | Full Time panel (§6.2) | Mobile: visible |
| `page` | Locker Room / Gacha / Leaderboard, out of match | **Paused** (`SET_PAUSED true` on enter, `false` on leave). Covered by the page layer. | Nav variant | — | Mobile: visible |

**Rules**

- Mode changes **never** remount or refit the stage. The fit inputs (§2.2) are the same in every mode, so `lobby → match` keeps the identical canvas, window and scale.
- Only the top screen of the stack takes input (`game-ui-ux`). The dock is `inert` while a sheet is open.
- `page` mode pauses the stage only outside a match. During a match the tabs are unreachable because the nav is hidden.
- The document never scrolls. `html, body { height: 100%; overflow: hidden; overscroll-behavior: none; }`, and the shell root is `position: fixed; inset: 0`. Pages and panels scroll internally with `overscroll-behavior: contain`.

---

## 2. Full-screen stage fit (`computeStageCoverFit`)

### 2.1 Logical zones (stage pixels, core frame 640×360)

| Zone | Rect (x, y) | Source | Rule |
| --- | --- | --- | --- |
| **PAR**: Protected Action Rect | x **184–456**, y **160–356** | Widest goal mouth (Tap In 198–442) + 14 px. LED board top 162. Striker feet 327 + shadow. Distance cue lines to 354 (6-yd at Tap In, halfway line at Half Field). | Always fully visible. During `reveal_*` beats nothing may cover it, except the banner above row 160. |
| **APR**: Answering Protect Rect | x 256–384, y 178–230 | Idle framing (`camZ 25.2`): mouth 262–378, bar 183, goal line 222, keeper feet + shadow ≈ 229 | Visible while typing. The suggestion list and the dock stay below row 230, with the §5.5 fallbacks. |
| Banner band | rows 0–160 (above the LED boards) | Backdrop sky, roof, stands | Stage-anchored text plates may sit here. The banner's bottom edge is ≤ y(row 160) − 4. |
| **GSR**: Gimmick Safe Rect | x 96–544, y 64–356 | Forward contract for PB05b | NPC gimmicks that must read on **landscape** stay inside the GSR. Gimmicks that must read on **phones** stay inside x 184–456 (§10). |
| Overscan | rows < 0 (sky), rows ≥ 360 (pitch) | Pixi-rendered (§2.8) | Sky overscan is never needed in the §2.7 table, but it stays supported. |

The PB04 invariants are untouched: core coordinates, horizon 176, posts flush on the goal line, sprite sizes and every camera behaviour. The fit only chooses **which window** of the world is shown and at what scale.

### 2.2 Inputs (all CSS px)

| Input | Base (<768) | md (768–1023) | lg (1024–1439) | xl (≥1440) | Notes |
| --- | --- | --- | --- | --- | --- |
| `W × H` | stage layer box | ← | ← | ← | Layout viewport (`100vw × 100dvh`). **Frozen while a text input is focused on a coarse pointer** (existing `prefersSoftKeyboard` rule). |
| `hudBottom` | `safeTop + 48` | `safeTop + 12 + 56` | `safeTop + 12 + 56` | `safeTop + 16 + 56` | Compact HUD (40) is only used for the keyboard check (§5.5). It never refits. |
| `pillReserve` | `safeBottom + 12 + 60 + 8` | `safeBottom + 16 + 64 + 8` | `safeBottom + 24 + 64 + 8` | ← | Gap + pill height + 8 clearance |
| `dockReserve` | `safeBottom + 12 + 236` | `safeBottom + 16 + 224` | `safeBottom + 24 + 216` | ← | Gap + typical answering card height (2-line prompt + rules + input) |
| Banner height by k | k2 70 · k3 92 · k4 114 | ← | ← | ← | From `StageBanner` paddings + Jersey 10 line heights |
| Short landscape | `W > H && H < 560` uses the **Base** column (compact chrome) | | | | Landscape phones |

The same values exist in TS as `STAGE_LAYOUT_INSETS` in `src/ui/tokens.ts` and in CSS as custom properties (§8.2). `V-FS1` asserts that the two stay equal.

### 2.3 Scale

```
sCover  = W / 640                               // horizontal cover: no side gap
sMax    = min( W / (272 + 16),                  // PAR width + 8 px margin per side
               (H − hudBottom − 4 − pillReserve) / 196 )   // PAR height between HUD and pill
vTarget = landscape ? 640 : clamp(W × 0.55, 304, 448)      // portrait: show PAR (+margin) on phones, GSR on tablets
s0      = min( max(sCover, W / vTarget), sMax ) // pillarbox only if s0 < sCover
if (s0 < sCover && (sCover − s0) × 640 ≤ 4) s0 = sCover   // never pillarbox for a ≤ 2 px/side sliver
```

### 2.4 Pixel mode (device scale `D = s × dpr`)

Build candidates in order, then pick the first that passes the most of the §2.5 priorities (P1+P2+P3 at full banner k, then P1+P2+P3, then P1+P2, then P1):

1. `D` is already an integer → **integer**.
2. Landscape, no pillarbox: `ceil(D)` → **integer** if `ceil(D)/D ≤ 1.15` **or** the visible width `W/(ceil(D)/dpr) ≥ 464` (GSR + margin). `floor` is never allowed here because it opens side gaps.
3. Portrait or pillarbox: `floor(D)` → integer if `floor(D)/D ≥ 0.85` (shows more width; must stay ≥ `sCover` unless pillarboxed). Then `ceil(D)` → integer if `≤ 1.15×`.
4. Always last: **sharp** at exact `D`, prescale `k = ceil(D)`, capped so that `window.width × k ≤ 4096` and `k ≤ 6`.

| Mode | Back buffer | Canvas CSS | `image-rendering` | Cost |
| --- | --- | --- | --- | --- |
| integer | window at **1×** | `window × D / dpr` | `pixelated` | Lowest. Exact whole device pixels per art pixel. |
| sharp | window × k (RenderTexture 1× → present sprite ×k) | `window × D / dpr` | `auto` (bilinear downsample) | Existing PB04 path. At most one blended device column per art edge. |

**DPR 1 decision (explicit).** Integer is used whenever any integer candidate satisfies P1–P3, even when it crops more. For 1440×900@1 that means integer 3 with 88 top rows and 80 columns per side cropped, instead of a 2.25× sharp downsample. Otherwise the sharp downsample runs even at DPR 1 (slightly soft edges, no gap, no mixels). The "crisper but more cropped" bias is logged as O6. The current `fitStage` rule ("sharp only at DPR ≥ 2") is replaced for the full-screen stage only. The lab keeps the old `computeStageFit`.

### 2.5 Vertical placement (`y0` = CSS y of logical row 0; may be negative)

| Priority | Constraint | Kind |
| --- | --- | --- |
| P1 | PAR top ≥ `hudBottom + 4` **and** PAR bottom (row 356) ≤ `H − pillReserve` | Hard. It defines `sMax`, so it always holds. |
| P2 | Banner fits: `y0 + 160·s ≥ hudBottom + 8 + bannerH(k) + 4` | Strong. On failure, step the banner k down (4 → 3 → 2) before giving up. |
| P3 | The dock and its **minimum** upward list clear the idle goal: `y0 + 230·s ≤ H − dockReserve − 6 − (minRows·44 + 8)`, with `minRows` = 2 (phone) / 3 (md+) | Soft. On failure, place as high as P2 allows to minimise overlap. Phones with an open keyboard get the extra §5.5 lift. |
| P4 | No sky overscan: `y0 ≤ 0` | Preference (landscape) |

```
lower = max(P1-top bound, P2 bound)
upper = min(P1-bottom bound, P3 bound, 0)
portrait  → y0 = lower                       // goal-high: protects the goal when the keyboard opens
landscape → y0 = upper ≥ lower ? upper : lower   // lowest position that still clears the dock
y0 is snapped to device pixels (round(y0 × dpr) / dpr)
```

### 2.6 Visible window & canvas placement

```
window.x = pillarbox ? 0 : floor((640 − W/s) / 2)          // symmetric side crop
window.y = floor(−y0 / s)                                   // > 0 → top rows cropped
window.w = pillarbox ? 640 : ceil(W / s) (+1 if the crop is odd)
window.h = ceil(H / s) + 1
canvas CSS left/top = device-pixel-snapped offsets so window pixel (0,0) lands at the computed spot
```

The canvas is **exactly viewport-sized (± one art pixel)**. No negative-margin giant canvas is used, and only visible pixels render. `StageFitResult` publishes these anchors for the DOM (§8.3): `y(160)`, `y(176)`, `y(183)`, `y(222)`, `y(230)`, `y(333)`, `y(356)`, and the CSS x of PAR left/right.

### 2.7 Resolved fit table (script output, final run; `V-FS1` fixtures)

`win` = visible logical window (x, y, w×h). `crop↑` = core rows cropped at the top. `pitch↓` = overscan rows rendered below row 359. All y values are CSS px from the viewport top. `P2` = banner band fits. `P3` = dock + minimum list clear the idle goal. `rows` = upward suggestion rows without a keyboard.

| Viewport | bp | Mode | s (CSS/art px) | k | win | crop↑ | pitch↓ | banner bottom | bar (idle) | goal line (idle) | feet | cue row 356 | dock top | pill top | banner k | P2 | P3 | rows |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1280×800 @1/@2 | lg | integer | 2 | 1 | 0, 23, 640×400 | 23 | 63 | 190 | 320 | 398 | 620 | 666 | 560 | 712 | 4 | ✓ | ✓ | 3 |
| 1440×900 @1 | xl | integer | 3 | 1 | 80, 88, 480×300 | 88 | 28 | 194 | 285 | 402 | 735 | 804 | 660 | 812 | 4 | ✓ | ✓ | 5 |
| 1440×900 @2 | xl | integer | 2.5 | 1 | 32, 34, 576×360 | 34 | 35 | 194 | 372 | 469 | 747 | 804 | 660 | 812 | 4 | ✓ | ✓ | 3 |
| 1920×1080 @1/@2 | xl | integer | 3 | 1 | 0, 28, 640×360 | 28 | 28 | 194 | 465 | 582 | 915 | 984 | 840 | 992 | 4 | ✓ | ✓ | 5 |
| 2560×1080 @1 | xl | integer | 4 | 1 | 0, 110, 640×270 | 110 | 20 | 194 | 292 | 448 | 892 | 984 | 840 | 992 | 4 | ✓ | ✓ | 6 |
| 3440×1440 @1 | xl | sharp | 5.375 | 6 | 0, 106, 640×268 | 105 | 14 | 194 | 415 | 624 | 1221 | 1345 | 1200 | 1352 | 4 | ✓ | ✓ | 6 |
| 5120×1440 @1 (32:9) | xl | integer | 6 | 1 | **pillar 640 px/side** | 132 | 12 | 150 | 306 | 540 | 1206 | 1344 | 1200 | 1352 | 2 | ✓ | ✓ | 6 |
| 1024×768 @2 | lg | integer | 2 | 1 | 64, 39, 512×384 | 39 | 63 | 190 | 288 | 366 | 588 | 634 | 528 | 680 | 4 | ✓ | ✓ | 3 |
| 1180×820 @2 (tablet land.) | lg | integer | 2 | 1 | 25, 13, 590×410 | 13 | 63 | 190 | 340 | 418 | 640 | 686 | 580 | 732 | 4 | ✓ | ✓ | 3 |
| 820×1180 @2 (tablet port.) | md | integer | 2 | 1 | 115, 63, 410×590 | 63 | 293 | 190 | 240 | 318 | 540 | 586 | 940 | 1100 | 4 | ✓ | ✓ | 6 |
| 768×1024 @2 | md | integer | 2 | 1 | 128, 63, 384×512 | 63 | 215 | 190 | 240 | 318 | 540 | 586 | 784 | 944 | 4 | ✓ | ✓ | 6 |
| 844×390 @3 (phone land.) | base-short | sharp | 1.319 | 4 | 0, 121, 640×296 (cover, sliver snap) | 120 | 57 | (126) | 82 | 134 | 280 | 310 | 142 | 318 | 2 | **✗** | ✗ | 2 |
| **390×844 @3** | base | integer | 1.333 | 1 | 174, 62, 293×633 | 62 | 336 | 126 | 161 | 213 | 361 | 391 | 596 | 772 | 2 | ✓ | ✓ | 4 |
| **360×640 @2/@3** | base | sharp | 1.184 | 3/4 | 168, 50, 304×540 | 50 | 231 | 126 | 157 | 203 | 335 | 362 | 392 | 568 | 2 | ✓ | ✓ | 3 |
| 430×932 @3 | base | integer | 1.333 | 1 | 159, 46, 323×699 | 46 | 385 | 148 | 183 | 235 | 383 | 413 | 684 | 860 | 3 | ✓ | ✓ | 4 |
| 375×667 @2 | base | sharp | 1.234 | 3 | 168, 55, 304×541 | 54 | 236 | 126 | 158 | 206 | 343 | 372 | 419 | 595 | 2 | ✓ | ✓ | 4 |

**Reading the table**

- **Desktop 1280×800.**
  - The whole stadium width is visible at an exact 2× (4× on Retina).
  - Only 23 sky rows are cropped, so the roof truss stays.
  - The banner ends at 190, 130 px above the idle crossbar.
  - The dock top (560) plus a 3-row list (414) stays below the goal line (398).
  - While answering, the dock covers the striker's legs (feet 620). The back number (about rows 244–256 → 442–466 px) is visible until the list opens.
  - The reveal pill (712) sits on near-pitch turf below the deepest cue line (666).
- **Mobile 390×844.** Integer 4 device px per art px. The view is x 174–467, which contains the PAR. The goal is high (bar 161, line 213), the striker's feet sit at 361, and turf runs below to the dock (596).
- **Top crop.**
  - 13–63 rows on most viewports: sky and roof edge only, lamp heads partly kept.
  - 88–132 rows on 1440×900@1 and the ultrawides. That loses the lamp heads, which on those viewports are outside the horizontal window or under the HUD anyway.
  - The crop comes from cover (ultrawide) or from integer snapping (1440@1). See O6.
- **844×390 landscape phone.** P2 fails, so a banner would cover the idle crossbar (banner 56–126 vs bar 82). Per §7.1 the banner is **suppressed** when `constraints.p2` is false, and the pill carries the tier chip. P3 fails too: the dock covers the goal while answering (O1). The reveal clears the PAR (pill top 318 ≥ cue 310).
- **32:9:** pillarboxed. That is the only bezel case.
- Overscan never needs sky rows. The maximum pitch overscan is 385 rows (430×932), so `OB_MAX = 400` (+16 for shake).

### 2.8 Pixi windowed overscan (engine contract; critical scope, Gemini)

1. `setFitMode(fit)` receives `fit.window`. `renderer.resize(window.w·kBuf, window.h·kBuf, 1)`. The sharp RenderTexture is `window.w × window.h`. Then `sceneRoot.position.set(−window.x, −window.y)`.
2. **Pitch overscan** (`window.y + window.h > 360`): extend the projected pitch rows from 360 to `window.y + window.h` with the same `projectPitch`, mowing-stripe parity (5.5 m bands) and chalk rules (PB04 §2.3). Lines that fall there, such as the D arc at idle row 406, are drawn. The surface lives **inside `worldContainer`**, so shake, trauma and the 2× rabona punch-in apply to it. Redraw only on camera-z change, at the same cadence as the core pitch. Budget ≤ 1.5 ms per redraw on a mid-range Android (measure, don't assume).
3. **Sky overscan** (`window.y < 0`): extend `skyTopFillGraphics` upward with `skyTopHex`. It is already seam-safe (PB04 §2.2.3).
4. Hard-coded `STAGE_LOGICAL_HEIGHT` / `360` uses that must become window-relative:
   - `renderer.resize` and the RenderTexture size (controller lines ~478, ~794–805).
   - The letterbox bars, which now draw at the **window's** top and bottom edges. Drawn at row 344 today, they would cut across the middle of a phone screen.
   - The snow wrap (`p.y >= STAGE_LOGICAL_HEIGHT`), which now wraps inside the window rows.
   - The striker and ball cull during dolly, now "sprite top passes the window bottom".
   - The punch-in centre math (~line 2373), which keeps the same world point.
5. **Every pitch-plane layer continues past row 359**, not just stripes and chalk. Each one would otherwise end on a hard line at row 359:
   - Light-shaft footprint quads.
   - Pitch dither.
   - Wet reflections.
   - Christmas `xmas_snow_pitch` stripes and the 1 px snow-shadow rows under chalk lines.
   - Contact shadows, which follow their actors and need no extra work.

   `V-FS7` checks each layer across the 359/360 boundary.
6. **Snow count scales with window area** (`count = base × window.w·window.h / (640·360)`, same density), and the wrap uses the window rows.
7. **Dolly exit and cull (engine decision, stated here):**
   - In dolly shots PB04 lets the unscaled striker slide out of the frame bottom and culls him at row 360. With overscan, the frame bottom is now the window bottom (230–385 rows lower on phones).
   - **Rule: cull at the window bottom (no mid-screen pop).** The cull test becomes `sprite top ≥ window.y + window.height`.
   - Fallback if the longer unscaled slide reads wrong in the `V-FS7` recording: keep the slide, but **hard-cut to the ball-follow framing** once his feet pass row `360 + 24`, a `camera-systems` hard cut plus smoothing reset. That moves the cut earlier, and the impact time stays the same (PB04 time-preservation rule).
   - The engine owner picks the variant from the recording and logs it.
8. The core frame still renders identically. A `V-FS7` pixel test compares rows 0–359 of the core frame against the current renderer for 3 clips.

### 2.9 Interim behaviour until §2.8 lands (designed, not silent)

If the controller does not yet support windowed overscan, the fit still computes `s` and `y0`, but the canvas shows the 640×360 core only. The space below row 359 then becomes a **bezel band**: `--fk-bg-base` with a 1 px `--fk-border-subtle` top line. It is the existing design-system bezel language, read as the cabinet base, and the dock floats on it. This is acceptable for an internal build only. **`F03` is not met until §2.8 ships** (§11, O2).

### 2.10 Refit triggers

- **Refit on:** `ResizeObserver` (stage layer), DPR change (`matchMedia(resolution)`), orientation change, and `focusout` (existing).
- **Never refit while a text input is focused on a coarse pointer.** The keyboard is handled by the transform-only lift (§5.5).
- **Viewport meta:** add `interactiveWidget: "resizes-visual"` to the `viewport` export in `src/app/layout.tsx`. This is explicit documentation of the browser default. `resizes-content` is **banned** because it would shrink `100dvh` and refit the stage on Android.

---

## 3. Top floating HUD bar

### 3.1 Geometry

| | Base (<768) | md (768–1023) | lg (1024–1439) | xl (≥1440) |
| --- | --- | --- | --- | --- |
| Shape | Full-bleed bar, no chamfer | Floating `notch-panel` | ← | ← |
| Top | `env(safe-area-inset-top)` | `safeTop + 12` | `safeTop + 12` | `safeTop + 16` |
| Side inset | 0 (content `px-3` + `safe-left/right`) | 12 | 12 | 16, `max-width: 1440px`, centred |
| Height | **48** (40 compact while the soft keyboard is open) | 56 | 56 | 56 |
| Surface | `--fk-hud-bg` (= `--fk-scrim`, 0.88). 1 px bottom border `--fk-border-subtle`. | **Two elements.** An outer unclipped wrapper carries the position and the hard plinth `filter: var(--fk-plinth-shadow)`. An inner `notch-panel` surface carries the `clip-path`, background and 1 px border. CSS applies `filter` before `clip-path` on the same element, so a shadow on the clipped element itself would be clipped away. | ← | ← |
| z | 20 | ← | ← | ← |

The compact switch (48 → 40) is an instant height change with no animation. It never moves the stage, because the stage is not laid out against the HUD.

### 3.2 Content (match variant)

| Slot | Element | Spec |
| --- | --- | --- |
| Left | Menu button | 44×44 icon button (compact 36×44). It opens `MatchMenuSheet`. On md+ it is an icon + `Menu` label at the far right instead. |
| Left | Wordmark | `FOOTBALL KRILLION`, Jersey 10 display-2, `--fk-gold`, **xl only** (≥1440; also lg ≥1280 when space allows, see the collapse table) |
| Left | **Mode badge** | `DAILY` / `CASUAL` / `RANKED` chip (existing `MODE_DISPLAY_META`), display-1, 2 px notch, tinted 14% |
| Centre | **7-pip shot progress** | `HeatColumn` × 7 (`hud` on base, `hudLg` on md+), with `aria-label` per shot (existing `describeShot`) |
| Centre | Progress text | `3/7` (display-1, base) / `Prompt 3/7` (text-sm, md+) |
| Right | **Scoreboard** | md+: `Base score` label (text-xs) + value (Jersey display-2, `--fk-gold`, `tabular-nums`). Base: value only (display-1). Casual with an active skin: emerald `+18 Skin bonus` pill (base: `+18` with `aria-label="Skin bonus 18"`). Daily and Ranked never render the pill (PRD §5.5 integrity). |
| Right | **Krill Coins** | `KrillIcon` 16 px + `tabular` display-1 in `--fk-krill`, notch-chip. The value doesn't change during a match because coins are awarded at Full Time. |
| Right | Theme / Audio / Motion | Existing 44 px toggles (`Snowflake`, `Volume2/VolumeX`, `Wind`) |

### 3.3 Responsive collapse (dropped first → last; dropped items move into `MatchMenuSheet`)

| Width | Hidden | Visible |
| --- | --- | --- |
| ≥ 1280 | — | everything |
| 1024–1279 | Wordmark | badge, pips, `Prompt n/7`, Base label + score, bonus, coins, theme, sound, motion, Menu |
| 768–1023 | + Motion, Theme, Sound (→ menu) | badge, pips, `Prompt n/7`, score (no `Base score` label), bonus, coins, Menu |
| 420–767 | (base layout) | Menu, badge, pips, `n/7`, score, bonus, coins |
| 375–419 | + coins (→ menu row "Krill Coins 1,240") | Menu, badge, pips, `n/7`, score, bonus |
| < 375 | + `n/7` text. The pips still carry progress: the current pip is outlined, and the `<ul aria-label="Shots">` keeps per-shot labels. | Menu, badge, pips, score, bonus |

At 360 px the base row measures about 313 px of 360 (12 + 44 + 8 + badge 70 + 8 + pips 74 + score 28 + 6 + bonus 51 + 12). **Never hidden:** Menu, mode badge, pips, score. `V-FS5` asserts no horizontal overflow at 360/375/390/430/768/1024/1280/1440.

### 3.4 Nav variant (lobby / summary / page)

Same container, height and surface. Content: wordmark (base: display-1), md+ tab buttons (`Play`, `Locker Room`, `Gacha`, `Leaderboard`), coins, theme, sound, motion (lg+). Switching variants is a 160 ms **opacity crossfade** of the contents only. The bar itself does not move (§4.2, Decoration).

### 3.5 Event-driven updates

The HUD re-renders only on `prompt_advanced`, `score_changed` (impact) and `mode`/`skinBonusActive` changes. It never re-renders on clock ticks (the existing shell fix). Score and bonus update at **impact** (`reveal_playing`), never at lock-in, so the HUD doesn't spoil the shot (D7).

---

## 4. Floating bottom-centre dock

### 4.1 Geometry

| | Base | md | lg | xl |
| --- | --- | --- | --- | --- |
| Anchor | Outer wrapper `.match-dock`: `position: fixed; left: 50%; transform: translateX(-50%)` (the static transform carries the centring, and the motion translate goes on the inner `.match-dock__motion` element) | ← | ← | ← |
| Bottom | `calc(max(env(safe-area-inset-bottom), var(--fk-kb-inset)) + 12px)`. The keyboard covers the home-indicator area, so this is `max`, not a sum. | `… + 16px` | `… + 24px` | ← |
| Width | `calc(100vw − 24px − safe-left − safe-right)` | `min(560px, 100vw − 48px)` | `min(640px, …)` | `min(680px, …)` |
| Max height | `calc(var(--fk-vv-height) − var(--fk-hud-bottom-now) − 16px)`. `--fk-hud-bottom-now` = `--fk-hud-bottom`, or the compact value (`safeTop + inset + 40px`) while `isKeyboardOpen`, set on the shell root by `useKeyboardSafeLayout`. The prompt text is never truncated, and if the content exceeds this, the prompt section scrolls internally. | ← | ← | ← |
| Surface | `.match-dock__surface`: `notch-panel`, `--fk-dock-bg` (`color-mix(in srgb, var(--fk-bg-surface) 94%, transparent)`), 1 px `--fk-border-subtle`. The plinth `filter` sits on the unclipped `.match-dock__motion` element (as the HUD). | ← | ← | ← |
| z | 25 | ← | ← | ← |

**DOM structure.** The list must **not** sit inside the clipped surface, because `clip-path` would cut it away.

```
.match-dock                 fixed, centring transform, bottom/width rules   (no clip, no filter)
└─ .match-dock__motion      data-state transitions (opacity/translate) + filter: var(--fk-plinth-shadow)
   ├─ [role=listbox]        upward list: position absolute; bottom: calc(100% + 6px); inset-x: 0
   │                        its own notch-panel surface (clipped by itself only)
   └─ .match-dock__surface  notch-panel (clip-path) + background + border
      ├─ PromptCard (embedded: meta row · prompt · rules · hint)
      ├─ countdown bar (bottom edge of the prompt section)
      ├─ 8 px gap
      ├─ input row: input + Lock in, 52 px (lg+ 48)
      └─ slow / retry / error lines
```

The list and the surface are siblings inside the motion element, so they enter and exit together, and the prompt and its answer read as one floating object. The reveal pill uses the same three-level wrapper/motion/surface pattern.

**Typing-compact mode** (soft keyboard open, `isKeyboardOpen`):

- The category chip and `Prompt n/7` text hide (both repeated in the HUD).
- The meta row height becomes 24 px.
- Paddings change from `pt-2.5 pb-2` to `pt-2 pb-1.5`.
- The prompt text, rules and hint stay. The target height is about 160–170 px.
- This is an instant class swap with no animation, because it rides on the OS keyboard motion.

### 4.2 Beat-by-beat (`ui.beat` → dock)

| Beat | Dock | Reveal pill | Stage overlay | Focus / input |
| --- | --- | --- | --- | --- |
| `lobby`, `starting` | absent | absent | Desktop `EquippedStrikerPlate` | Lobby panel |
| `preview` | **visible**: preview ring, empty bar, input disabled | — | — | Prompt heading (existing pb02 §2.6) |
| `answering_typing` | visible: countdown, input ready, list opens upward | — | `KickOffPlate` 440 ms at start | Desktop: input auto-focus; coarse: none until tap (existing) |
| `answering_submitting` | visible: input locked (`Locked in`, neutral border), `Checking…` after 600 ms | — | — | Unchanged; Enter-bleed guard (existing) |
| **`reveal_awaiting_impact`** | **COLLAPSED**: exit 160 ms (§4.3). `inert`, `aria-hidden`, `pointer-events: none` from the first frame. The list unmounts instantly. **No verdict anywhere during the exit.** `answerSubstate` stays `"locked"` (neutral border, lock icon), `PromptCard` stays in its answering phase with the frozen clock (no ✓ Goal / ✕ No goal), and the HUD score and pips hold their pre-shot values (§8.1 rows 6a–6b). | — | none: pitch 100% clear for run-up, flight, keeper and NPC gimmicks | Coarse: blur input + `scrollTo(0)` (existing). Desktop: focus moves to the hidden focus sink `#fk-shot-sink` (`tabIndex -1`, sr-only "Shot in progress") **before** `inert` applies |
| `reveal_playing` (impact) | collapsed | **enters** 120 ms after impact (§4.3); points count up; hold bar empty. The HUD score and current pip update **now** (displayed values release at `STAGE_IMPACT`). | `StageBanner` at impact (existing) | `Next` button (existing) |
| `reveal_holding` | collapsed | Hold bar fills linearly over the remaining 2000 ms; paused while the menu is open or the tab is hidden (existing hold slice) | Banner held | `Next` |
| `reveal_*` → `preview` (advance) | **enters** with the next prompt (§4.3) | exits 140 ms | Banner exits 160 ms (existing) | Prompt heading |
| `finishing` → `summary` | absent | exits 140 ms | — | Full Time heading |
| Timeout (`TIMED_OUT`) | `Time's up` shows in the meta row for the duration of the exit, then the same collapse | Pill: `Time's up · No goal` | Miss clip | as above |

The dock stays **mounted** while collapsed, which keeps state and measurements stable. It unmounts only outside a match.

### 4.3 Motion & choreography (`animate` + `choreograph`)

**Gate.** The dock appears 7× per match, which is the "tens of times a day" tier: fast and subtle, transform + opacity only, no stagger inside it. The kickoff and impact moments are rarer and carry the delight, on the stage.

| Event | Element | Role | Starts | Duration | Motion | Easing | Relationship |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Kickoff (`lobby → preview`) | Lobby panel | Support (leaving) | 0 | 160 ms | opacity 1→0 + translate 12 px toward its own edge (desktop right, mobile down). Leaves layout immediately. | `--ease-out` | Together with the bar crossfade |
| | Top bar contents | Decoration | 0 | 160 ms | opacity crossfade only | `ease` | Together |
| | **Dock** | Lead | 80 ms | 220 ms | opacity 0→1 + `translateY(16px → 0)` | `--ease-out` | Overlaps the panel exit, total 300 ms |
| Lock-in → `reveal_awaiting_impact` | **Dock** | Lead (leaving) | 0 (beat change) | 160 ms | opacity 1→0 + `translateY(0 → 16px)`; `--fk-kb-inset` is **frozen** at its current value for the exit so it doesn't chase the closing keyboard | `--ease-out` | Fully gone before the run-up's contact frame (≥ 600 ms in every clip) |
| Impact → `reveal_playing` | Banner | Lead UI | impact | 220 ms | existing: scale .94→1 + opacity | `--ease-out` | Synced to the impact frame |
| | **Reveal pill** | Support | impact + 120 ms | 200 ms | opacity 0→1 + `translateY(8px → 0)` | `--ease-out` | Overlaps the banner. The banner lands first, then the pill. |
| | Points count-up | Support | pill start | 400 ms | numeric, `tabular-nums` (existing) | — | — |
| | Skin bonus chip | Decoration | after count-up | 160 ms | opacity (existing) | `ease` | Sequence (cause → effect) |
| `reveal_holding` | Hold bar | Decoration | `holdStartedAtPerfMs` | remaining ms | `scaleX`, origin left | `linear` | Constant progress |
| Advance → `preview` | Pill | Leaving | 0 | 140 ms | opacity + `translateY(8px)` | `--ease-out` | Separate fixed elements, so no layout coupling |
| | **Dock** | Lead | 60 ms | 220 ms | opacity + `translateY(16px → 0)` | `--ease-out` | Crossfade-overlap in the same place |
| Keyboard open/close | Stage lift (§5.5) | Static otherwise | vv resize | 200 ms | `translate3d(0, −lift, 0)` | `--ease-out` | Follows the OS keyboard. It isn't an independent animation. |
| Last prompt → summary | Full Time panel | Lead | 0 | 160 ms | **opacity only**, because its rows keep the existing 40 ms stagger (one entrance layer per container) | `ease` | — |

**What doesn't move, and why**

- **HUD bar container.** It is persistent chrome, and moving it every prompt would pull the eye off the stage.
- **The suggestion list after its first open per prompt.** Filtering and arrow-key changes are keyboard-driven and high frequency (existing rule).
- **The countdown bar appearing at kickoff.** The instant change is the message (design-system §5.3).
- **The stage canvas on mode changes.** No refit, no zoom, no pan.
- **Typing-compact and HUD-compact swaps.** They ride the OS keyboard animation.

**Interruption**

- All dock and pill motion uses CSS **transitions** on a `data-state` attribute, not keyframes, so they retarget. Rapid `Next` → lock-in sequences can't stack.
- Skip during the pill's entrance is allowed after the existing 400 ms skip guard.

**Reduced motion** (`prefers-reduced-motion` **or** `data-motion="reduce"`, existing `.motion-move` gate):

- Every translate becomes 0.
- Dock exit 120 ms opacity. Dock enter 160 ms opacity. Pill 120 ms opacity. Banner opacity only (existing).
- Keyboard lift **instant** (0 ms).
- Lobby panel opacity only.
- The hold bar is unchanged, because it is information.
- `data-motion="full"` forces full motion even when the OS asks for reduced (existing semantics).

**Feel check (can't be judged from code).** Record at 0.25× around the lock-in → contact window. The dock must be fully transparent before the striker's plant foot lands. If it isn't, cut the exit to 140 ms rather than delaying the stage. Then scrub the impact frame: the banner should read as arriving *with* the ball and the pill *after* it. If they read as simultaneous, raise the pill offset to 160 ms.

### 4.4 Reveal pill (refactor of `RevealPanel` → `RevealPill`)

| | Base | md+ |
| --- | --- | --- |
| Size | width = dock width, **height 60** | width `min(600px, dock width)`, **height 64** |
| Layout | `grid-cols-[1fr_auto]`, padding 8/12 | padding 10/16 |
| Left, line 1 (20 px) | `GoalPips` sm · tier chip (display-1, tier colour, 14% tint; misses use muted) · `+80` (display-1, tabular) · Casual `+12 skin bonus` chip | same + UR `✦ Upgraded from …` chip (Casual) |
| Left, line 2 (16 px, text-xs → md+ text-sm, truncates with `title`) | Goal: `Mbappé · Picked by 2.1% of players` (pick rate **omitted** when null). Wrong: `"Mbape" — not on the list`. Timeout: `Time's up`. Base puts the UR chip text at the start of this line. | same |
| Right | `Next prompt` / `Full time` button, `btn-primary`, 44 px tall, min-width 112 | 48 px, min-width 160, label + `⏎` hint glyph on fine pointers |
| Hold progress | **3 px bar on the pill's bottom edge** (inside the notch), `--fk-gold`, `scaleX` linear from the existing `holdStartScale`. It replaces the 2 px underline inside the button and matches the countdown bar on the prompt card's edge. | same |
| Border | 1 px in the **outcome colour** (`GOAL_OUTCOME_TOKENS`), `--fk-border-strong` for a miss, the same colour language as the banner | same |
| Placement | Bottom anchor = dock anchor. Its top must be ≥ CSS y of row 356 (P1 guarantees it: e.g. 712 vs 666 at 1280×800, 772 vs 391 at 390×844). | — |

Copy, ARIA and the anti-spoiler rules are unchanged from pb02 §3.4 and pb05 §1.5. The pill is a `role="group"` with `aria-label="Shot result"`. `MatchAnnouncer` still announces the verdict at impact.

---

## 5. Upward autocomplete & keyboard-safe layout

### 5.1 Direction

The list always opens **upward**, on desktop and mobile. `placement: "below"` is **removed**. Rows render with `flex-col-reverse`, so the best suggestion sits nearest the input (existing). `ArrowUp` moves away from the input visually, toward lower-ranked suggestions, and `ArrowDown` moves back toward the best one. The active row keeps the shared gold left bar. `aria-activedescendant` semantics are unchanged.

### 5.2 Visual

- `notch-panel`, `--fk-scrim` background (existing upward style), 1 px `--fk-border-strong`, `p-1`.
- 44 px rows, `max-height = rows × 44 + 8`, `overflow-y: auto`, `overscroll-behavior: contain`.
- First open per prompt only: opacity + `translateY(4px → 0)` 160 ms `--ease-out`, `transform-origin: bottom` (existing `.motion-move`).

### 5.3 Runtime variables (written by `useKeyboardSafeLayout`, replacing `useVisualViewportRows`)

| Variable | Formula | Used by |
| --- | --- | --- |
| `--fk-kb-inset` | `max(0, innerHeight − (vv.offsetTop + vv.height))`: the distance from the layout-viewport bottom to the visual-viewport bottom, when `isKeyboardOpen`, else 0 | Dock and pill `bottom` (with `max()` against the safe area, §4.1) |
| `--fk-vv-top` | `vv.offsetTop` (iOS pans the visual viewport to reveal a focused input) | `translateY(var(--fk-vv-top))` on the **top bar** and the in-match **toast**, and folded into the stage transform below |
| `--fk-vv-height` | `vv.height` | Dock max-height |
| `--fk-hud-bottom-now` | `--fk-hud-bottom`, or the compact value while `isKeyboardOpen` | Dock max-height |
| `--fk-stage-lift` | §5.5 | Stage layer + stage-overlay layer: `transform: translate3d(0, calc(var(--fk-vv-top) − var(--fk-stage-lift)), 0)` |

**One model, no double counting.**
- Nothing transforms the shell root. A transform there would become the containing block for every `fixed` descendant, including sheets and the toast.
- Each pinned layer gets `translateY(vv.offsetTop)`: the top bar, the toast, and the stage plus overlays together with the lift.
- The dock stays in the layout viewport and is lifted by `--fk-kb-inset`, which already accounts for `offsetTop`.
- Sheets open only after the input has blurred, so the keyboard is closed. They need no correction.
| `isKeyboardOpen` | `innerHeight − vv.height > 120` **and** a text input is focused | Compact HUD + dock |

Listen to `visualViewport` `resize` + `scroll` and window `resize`. Write the CSS variables **once per animation frame** (rAF-coalesced) on the shell root. Set React state only when `isKeyboardOpen`, `placement` or `maxVisibleRows` change (existing equality guard).

### 5.4 Row budget

```
guardY      = fit.anchors.y230 − lift            // idle goal line + keeper shadow, CSS px
dockTop     = dock.getBoundingClientRect().top   // measured: real card height, typing-compact if open
avail       = dockTop − 6 − guardY
rows        = floor((avail − 8) / 44)
minRows     = phone ? 2 : 3;   maxRows = phone ? 4 : 6
rows        = clamp(rows, minRows, maxRows)       // min wins → may overlap the APR, see §5.5
```

Without a keyboard, the rows are 3 on 1280×800, 3 on 1440×900@2, 5 on 1920×1080, 4 on 390×844 and 3 on 360×640 (§2.7). The ≥1024 "below, 6 rows" branch is deleted.

### 5.5 Keyboard lift (phones and tablets with a soft keyboard)

When the keyboard opens and `rowsFit < 2`:

```
need    = guardY_rest − (dockTop − 6 − (2·44 + 8))
maxLift = fit.anchors.y178 − (hudCompactBottom + 4)   // crossbar zone never goes under the HUD
lift    = clamp(need, 0, maxLift);  if (lift < 12) lift = 0   // ignore sub-12 px jiggle
```

`lift` is applied through the §5.3 stage transform on the stage layer **and** the stage-overlay layer, never as a refit. It returns to 0 when the keyboard closes. That happens at lock-in, so the 200 ms glide overlaps the dock exit and the run-up. Under reduced motion it is instant.

Fallback order when even the lift can't clear 2 rows:

1. Accept an overlap of the goal-line band of ≤ 32 px. The crossbar, posts and keeper's upper body must stay visible.
2. Otherwise switch to `placement: "above-input"`. The list overlays the prompt section **inside** the dock (existing fallback), never the goal.

**Estimated keyboard outcomes** (keyboard heights assumed, see the verification log):

| Viewport | vv height | Dock top (compact) | Rows | Lift | Goal-line overlap | Bar y after lift |
| --- | --- | --- | --- | --- | --- | --- |
| 390×844 | 508 | 332 | **2** | 0 | 0 | 161 |
| 430×932 | 586 | 410 | **3** | 0 | 0 | 183 |
| 360×640 | 360 | 184 | **2** | 107 | 24 | 50 (HUD compact ends 40) |
| 375×667 | 367 | 191 | **2** | 108 | 19 | 50 |
| 820×1180 | 780 | 604 | **4** | 0 | 0 | 240 |
| 768×1024 | 624 | 448 | **2** | 0 | 0 | 240 |

On ≤ 667 px-tall phones the bottom ~20 px of the goal-line band is covered while typing. The crossbar, posts and keeper stay visible. This is the agreed compromise, logged as O3.

### 5.6 iOS / Android specifics

- `position: fixed; bottom: 0` alone stays under the iOS keyboard, so the dock bottom **must** include `--fk-kb-inset`.
- `interactive-widget=resizes-visual` (§2.10) gives the same model on Chrome Android: only the visual viewport shrinks.
- Programmatic focus uses `preventScroll: true` (existing). On blur at lock-in (coarse), `window.scrollTo({ top: 0, behavior: "instant" })` stays.
- Input font size stays ≥ 16 px to prevent the iOS zoom (design-system §3.2).

---

## 6. Lobby, summary, pages & debug relative to the full-screen stage

### 6.1 Lobby: the full-screen stadium as an "attract" backdrop

- The stage shows the idle framing, live (floodlights, crowd).
- **Desktop / tablet landscape (≥1024):** floating **right panel**.
  - Top `hudBottom + 16`, right 16 (xl 24) + `safe-right`.
  - Width 360 (1024–1279) / 400 (1280–1439) / 420 (≥1440).
  - Max height `calc(100dvh − hudBottom − 40px)`, internal scroll, a sticky `Kick off` footer.
  - Same `--fk-dock-bg` notch panel.
  - Its left edge stays right of the idle goal's right post: 856 px vs 756 at 1280×800, and 648 vs 628 at 1024×768.
- **Phones and tablet portrait (<1024 or portrait):** bottom **lobby sheet**.
  - Anchored above the bottom nav (`bottom: 64px + safeBottom`), centred, width as the dock.
  - `max-height: calc(100dvh − var(--fk-stage-y333) − 64px − safeBottom − 8px)`, so the striker and goal stay visible above it. If the content is taller, it scrolls internally and `Kick off` is a sticky footer.
- **Kickoff choreography:** §4.3. The stage does nothing.

### 6.2 Full Time (summary)

- **Desktop:** centred floating panel, `max-width: 560px`, top `hudBottom + 24`, `max-height: calc(100dvh − hudBottom − 48px)`, internal scroll.
- **Phones:** full-width panel from `hudBottom + 8` to `bottom: 64px + safeBottom + 8`, internal scroll.
- The stage stays live behind a `--fk-bg-base` 40% dim layer **inside the panel's backdrop element**, not over the canvas, so the stage layer is never restyled.
- Entrance: §4.3 (opacity 160 ms + existing row stagger).

### 6.3 Pages (Locker Room, Gacha, Leaderboard)

- An opaque `--fk-bg-base` page layer (z 15) with its own scroll container and the existing content, max-width 720 (md) / 1200 (lg+).
- The stage is paused while covered (§1.2).
- A future Locker Room live preview (PB08) may open a window onto the stage. Out of scope here.

### 6.4 `?debug=1`

- The sandbox moves out of the layout flow into a **floating debug drawer** (z 45). It is never a parent of the stage.
- **Collapsed:** a `DEBUG ▸` notch-chip at `top: hudBottom + 8`, `left: 12 + safe-left`.
- **Expanded:**
  - lg+: 380 px panel, `max-height: calc(100dvh − hudBottom − 24px)`, internal scroll.
  - Base: bottom sheet up to 60dvh.
  - Expanded state is persisted with `localStorage` inside try/catch, default collapsed.
- **Contents:** the existing telemetry and 18-clip inspector, plus:
  - **Fit readout:** mode, `s`, `D`, `kBuf`, window, crop↑, pitch↓, P2/P3 flags, banner k, lift.
  - **`Safe zones` toggle:** draws the PAR (gold 1 px), APR (emerald), banner band (frost), dock reserve and pill reserve (danger) at z 10 from the published anchors. This is the main tool for the `V-FS6` visual QA.
- `debugBanner` keeps rendering through the stage-overlay layer (existing). The stage itself is unaffected by opening the drawer.

---

## 7. Stage overlays & other chrome placement

### 7.1 `StageBanner`

- **Position:** `fixed`, centred, `top: var(--fk-hud-bottom) + 8px` (md+ `+ 12px`).
- **k:** `fit.bannerK`, which comes from the **visible** width `min(W, 640·s)`, **not** `fit.cssWidth`. Under cropping, `cssWidth` is the canvas width, so phones would get an overflowing k=4. If P2 failed, the fit already stepped k down.
- **Check:** `bottom ≤ fit.anchors.y160 − 4`.
- **Suppression:** if `fit.constraints.p2` is false even at k=2 (in the table, only the 844×390 short-landscape case), the banner **does not render**. The reveal pill already carries the tier chip and points, and `MatchAnnouncer` announces the result. A banner over the crossbar at impact would hide the goal.

| Viewport | Banner | Crossbar (idle) |
| --- | --- | --- |
| 1280×800 | 76–190 | 320 |
| 390×844 | 56–126 | 161 |

Overlap with Tap In framing's closer bar (row 191): still clear because P2 uses row 160.

### 7.2 `KickOffPlate`

Same anchor as the banner (`top: hudBottom + 8`), display-2 chip. It shows for 440 ms at the start of answering, while the dock is at the bottom, so there is no collision by construction.

### 7.3 `EquippedStrikerPlate` (lobby only)

| Variant | When | Placement |
| --- | --- | --- |
| **Stage-left** | `parLeftX − 32 ≥ 200` (desktop / tablet landscape) | `fixed; left: 16px (xl 24) + safe-left; top: fit.anchors.y333 − plateHeight` (bottom aligned with the striker's feet). `max-width: parLeftX − 32` (1280×800 → 336; 1024×768 → 208; 1440×900@2 → 348). Never overlaps the PAR or the right lobby panel. |
| **In-panel** | Otherwise (phones, tablet portrait: 820×1180 `parLeftX` = 138) | The first row of the lobby sheet, full width, same content. It is not a stage overlay, so it can't collide with the striker. |

### 7.4 Toast

In `match` mode the toast moves to `top: calc(var(--fk-hud-bottom) + 8px)`. At the bottom today, it would collide with the dock and pill. Out of match it stays above the bottom nav (existing).

### 7.5 Collision matrix (must hold; `V-FS6` asserts it from DOM rects + published anchors)

| A \ B | HUD | Dock (answering) | Reveal pill | PAR (reveal beats) | APR (typing) |
| --- | --- | --- | --- | --- | --- |
| Banner | top ≥ hudBottom + 8 | n/a (different beats) | ✓ disjoint | only above row 160 | n/a |
| KickOffPlate | top ≥ hudBottom + 8 | disjoint (top vs bottom) | n/a | above row 160 | above row 178 |
| Striker plate (stage-left) | below HUD | n/a (lobby) | n/a | right edge ≤ parLeftX − 16 | n/a |
| Suggestion list | top ≥ hudBottom (rows cap) | part of the dock | n/a | n/a | bottom ≤ guardY, with the §5.5 tolerance |
| Dock | — | — | not simultaneous | **collapsed** in reveal beats | top ≥ guardY + list |
| Pill | — | — | — | top ≥ y356 | n/a |

---

## 8. Engineering checklist (file by file)

### 8.1 Files

| # | File | Change | Owner |
| --- | --- | --- | --- |
| 1 | `src/contracts/stage.ts` | Add `StageViewportWindow { x; y; width; height }` and `StageLayoutInsets`. Extend the fit contract (§8.3). No `StageCommand` changes. `SET_PAUSED` is reused for page mode. | Gemini |
| 2 | `src/engine/stage/fitStage.ts` | Add a pure `computeStageCoverFit(input): StageCoverFitResult` (§2.3–2.6) and `applyStageCoverFit(canvas, result)` (CSS size, snapped left/top, `image-rendering`). Keep `computeStageFit` for the lab. Keep `isTextInputFocused` and `prefersSoftKeyboard`. | Gemini |
| 3 | `src/engine/stage/stadiumStageController.ts` | `setFitMode` accepts a window. Add windowed overscan (§2.8): renderer/RT size, `sceneRoot` offset, pitch overscan surface in `worldContainer`, sky fill extension, window-relative letterbox, snow wrap, cull and punch-in. | **Gemini (critical)** |
| 4 | `src/components/stage/PixelStadiumStage.tsx` | The root becomes `fixed inset-0 overflow-hidden bg-canvas` (drop `aspect-video`, the `max-h-*` caps and the border). Add props `layoutInsets: StageLayoutInsets` and `liftPx: number`. Publish the anchors through `onFitChange`. The overlay slot moves out (the shell renders the overlay layer as a sibling, z 10). Keep the boot, error and retry plates centred in the visible window. | Gemini |
| 5 | `src/components/shell/FootballKrillionShell.tsx` | Restructure into the §1.1 layers with **the stage element at a stable tree position** in every mode. Add `data-shell-mode`. Set the root to `fixed inset-0`. Write the anchor CSS variables from `fitResult`. Pass `fitResult.bannerK`. Remove the grid split and the `<aside>`. Render the debug drawer. Send `SET_PAUSED` in page mode. | Codex / Gemini |
| 6 | `src/components/match/MatchScreen.tsx` | Split rendering into `MatchDock` (preview → awaiting impact) and `RevealPill` (`reveal_playing`/`holding`). Lobby and FullTime render inside their floating panels. Add the hidden focus sink `#fk-shot-sink` and move focus there before collapse. Feed `useKeyboardSafeLayout`. **`promptPhase` mapping:** `reveal_awaiting_impact` → `"answering"` with the frozen clock (today it maps to `"reveal"` and shows ✓ Goal / ✕ No goal during the exit). | Codex |
| 6a | `src/components/match/useMatchFlow.ts` | `answerSubstate`: `reveal_awaiting_impact` → `"locked"`, and the verdict substates (`correct`/`wrong`/`timeout`) only from `reveal_playing` on. Add **displayed HUD values**: `hudShots`, `hudBaseScore`, `hudSkinBonusScore`. They are identical to `shots` / `engine.baseScore` / `engine.skinBonusScore` except that the current prompt's result is withheld until `STAGE_IMPACT` (release on `reveal_playing`; also release on `STAGE_COMPLETE`, quit and the timeout fallback, so they can never stick). | Codex |
| 6b | `src/components/shell/FootballKrillionShell.tsx` (HUD props) | Pass `hudShots`/`hudBaseScore`/`hudSkinBonusScore` to the HUD instead of the raw engine values. | Codex |
| 7 | **new** `src/components/match/MatchDock.tsx` | Fixed bottom-centre panel. `data-state="open" \| "collapsed"`. `inert` + `aria-hidden` when collapsed. Typing-compact class. Freezes `--fk-kb-inset` during the exit. | Codex |
| 8 | `src/components/match/RevealPanel.tsx` → `RevealPill.tsx` | Two-line pill (§4.4). Hold bar on the bottom edge. Outcome-colour border. The same props plus `variant` are kept, so existing tests can migrate. | Codex |
| 9 | `src/components/match/PromptCard.tsx` | New `chrome: "panel" \| "embedded"` prop (embedded = no border or background, used inside the dock) and `compact: boolean` (hides the category chip and `Prompt n/7`, tighter paddings). Content rules unchanged. | Codex |
| 10 | `src/components/match/AnswerCombobox.tsx` | Remove the `"below"` branch. Placement is `"above-card" \| "above-input"`. Anchor the list to the dock top through `bottom: calc(100% + 6px)` of the dock, not the input row. | Codex |
| 11 | `src/components/match/useVisualViewportRows.ts` → `useKeyboardSafeLayout.ts` | §5.3–5.5. Inputs: dock ref, `fit.anchors`, `hudBottom`/compact, breakpoint. Output: `{ isKeyboardOpen, placement, maxVisibleRows, liftPx }` plus the CSS variables. Delete the ≥1024 → `below` branch and the HUD-bottom-based row math. | Codex |
| 12 | `src/components/match/MatchHud.tsx` | Floating bar geometry (§3.1). Add the Krill Coins slot and the collapse table (§3.3). Make it a variant of a shared `TopBar` container with the nav variant (§3.4). Compact prop driven by `isKeyboardOpen`. | Codex |
| 13 | `src/components/match/MatchMenuSheet.tsx` | Add the rows that the HUD collapse removes: Krill Coins (read-only), Theme, Sound, Motion (Theme/Sound/Motion partly exist; confirm all three render at <1024). | Codex |
| 14 | `src/components/match/StageBanner.tsx`, `KickOffPlate.tsx` | `position: fixed` within the overlay layer, `top: var(--fk-hud-bottom) + 8/12`. Take `bannerK` (StageBanner) instead of `stageCssWidth`. | Codex |
| 15 | `src/components/match/bannerFit.ts` | `bannerKForStage(visibleWidth, maxHeight?)` with the height budget step-down (§2.5 P2). The docstring states that the argument is the **visible** width. | Codex |
| 16 | `src/components/match/EquippedStrikerPlate.tsx` | `variant: "stage-left" \| "panel"` (§7.3). The stage-left variant uses the anchors. | Codex |
| 17 | `src/components/match/PlayLobby.tsx`, `FullTimeCard.tsx` | Content unchanged. Wrapped by new `FloatingPanel` placements (§6.1–6.2) in the shell. Sticky `Kick off` footer. | Codex |
| 18 | `src/components/ui/Toast.tsx` | Top placement in a match (§7.4). | Codex |
| 19 | `src/app/globals.css` | Tokens (§8.2). `html, body` scroll lock. `.match-dock` / `.reveal-pill` state transitions + reduced-motion overrides. | Codex |
| 20 | `src/ui/tokens.ts` | `STAGE_LAYOUT_INSETS` per breakpoint (the TS mirror of §2.2), `Z_LAYERS`, `PAR`/`APR` rect constants (or in `src/engine/stage` if the engine needs them; one source only). | Codex |
| 21 | `src/app/layout.tsx` | `viewport.interactiveWidget = "resizes-visual"`. | Codex |
| 22 | `src/components/match/index.ts` | Export the renamed and new components and hooks. | Codex |
| 23 | `docs/design-system.md` | §3.3: replace the Shell column and the z-index line with a pointer here. §3.4: mark as superseded by this spec for the match/lobby layout. Add the new tokens to §2.8/§5.1. | Design (after implementation) |
| 24 | `docs/pb02-match-ui-spec.md` | Superseded notes on §1.3, §1.7 (desktop below), §2.4 (verdict edge before impact). | Design |

### 8.2 CSS tokens (`src/app/globals.css`)

```css
:root {
  /* layers */
  --z-stage: 0; --z-stage-overlay: 10; --z-page: 15; --z-hud: 20; --z-dock: 25;
  --z-nav: 40; --z-debug: 45; --z-sheet: 50; --z-toast: 60;
  /* HUD */
  --fk-hud-h: 48px; --fk-hud-h-compact: 40px; --fk-hud-inset: 0px;
  --fk-hud-bottom: calc(env(safe-area-inset-top) + var(--fk-hud-inset) + var(--fk-hud-h));
  --fk-hud-bg: var(--fk-scrim);
  /* dock + pill */
  --fk-dock-gap: 12px; --fk-dock-max-w: 100%; --fk-dock-gutter: 12px;
  --fk-dock-card-budget: 236px; --fk-pill-h: 60px;
  --fk-dock-bg: color-mix(in srgb, var(--fk-bg-surface) 94%, transparent);
  --fk-plinth-shadow: drop-shadow(0 3px 0 rgb(0 0 0 / 0.5));   /* hard, 0 blur */
  /* motion */
  --dur-dock-in: 220ms; --dur-dock-out: 160ms; --dur-pill-in: 200ms; --dur-pill-out: 140ms; --dur-lift: 200ms;
  /* runtime (written by JS; defaults keep SSR sane) */
  --fk-kb-inset: 0px; --fk-vv-top: 0px; --fk-vv-height: 100dvh; --fk-stage-lift: 0px;
  --fk-hud-bottom-now: var(--fk-hud-bottom);
  --fk-stage-y160: 0px; --fk-stage-y230: 0px; --fk-stage-y333: 0px; --fk-stage-y356: 0px;
  --fk-stage-par-left: 0px; --fk-stage-par-right: 0px;
}
@media (min-width: 768px)  { :root { --fk-hud-h: 56px; --fk-hud-inset: 12px; --fk-dock-gap: 16px;
  --fk-dock-max-w: 560px; --fk-dock-gutter: 24px; --fk-dock-card-budget: 224px; --fk-pill-h: 64px; } }
@media (min-width: 1024px) { :root { --fk-dock-gap: 24px; --fk-dock-max-w: 640px; --fk-dock-card-budget: 216px; } }
@media (min-width: 1440px) { :root { --fk-hud-inset: 16px; --fk-dock-max-w: 680px; } }
@media (orientation: landscape) and (max-height: 559px) { :root { /* short landscape = base chrome */
  --fk-hud-h: 48px; --fk-hud-inset: 0px; --fk-dock-gap: 12px; --fk-pill-h: 60px; --fk-dock-card-budget: 236px; } }
@media (prefers-contrast: more) { :root { --fk-dock-bg: var(--fk-bg-surface); } } /* --fk-scrim already goes solid */
```

The `--fk-stage-*` runtime variables are written **only on refit** (rare). `--fk-kb-inset`, `--fk-vv-*` and `--fk-stage-lift` are written once per rAF while the keyboard animates. Per the `emil-design-eng` performance note, the lift is applied as a `transform` on the two layer elements directly, not inherited by many children.

### 8.3 Interface deltas

```ts
// src/contracts/stage.ts
export interface StageViewportWindow { readonly x: number; readonly y: number; readonly width: number; readonly height: number }
export interface StageLayoutInsets {
  readonly hudBottom: number; readonly hudCompactBottom: number;
  readonly pillReserve: number; readonly dockReserve: number;
  readonly bannerHeights: Readonly<Record<2 | 3 | 4, number>>;
}

// src/engine/stage/fitStage.ts
export interface StageCoverFitInput {
  readonly viewportWidth: number; readonly viewportHeight: number; readonly dpr: number;
  readonly insets: StageLayoutInsets;
}
export interface StageCoverFitResult extends StageFitResult {   // keeps mode/scaleFactor/css* fields
  readonly window: StageViewportWindow;
  readonly cssScale: number;            // s
  readonly devicePerArtPx: number;      // D
  readonly pillarboxCss: number;        // 0 except ≥ ~2.6:1
  readonly bannerK: 2 | 3 | 4;
  readonly constraints: { readonly p2: boolean; readonly p3: boolean };
  readonly anchors: {                   // CSS px from the viewport top / left, before lift
    readonly y160: number; readonly y176: number; readonly y178: number; readonly y183: number;
    readonly y222: number; readonly y230: number; readonly y333: number; readonly y356: number;
    readonly parLeftX: number; readonly parRightX: number;
  };
}

// PixelStadiumStage
interface PixelStadiumStageProps { /* + */ readonly layoutInsets: StageLayoutInsets; readonly liftPx: number;
  readonly onFitChange?: (fit: StageCoverFitResult) => void; /* overlay prop removed */ }

// MatchHud (→ TopBar match variant)
interface MatchHudProps { /* + */ readonly krillCoins: number; /* compact now driven by isKeyboardOpen */ }

// AnswerCombobox
type SuggestionPlacement = "above-card" | "above-input";   // "below" removed

// useKeyboardSafeLayout
function useKeyboardSafeLayout(args: {
  dockRef: RefObject<HTMLElement | null>; anchors: StageCoverFitResult["anchors"] | null;
  insets: StageLayoutInsets; isPhone: boolean;
}): { isKeyboardOpen: boolean; placement: SuggestionPlacement; maxVisibleRows: number; liftPx: number };

// StageBanner / KickOffPlate
interface StageBannerProps { readonly outcome: GoalOutcome; readonly animationId: GoalAnimationId;
  readonly bannerK: 2 | 3 | 4; readonly visible: boolean }          // stageCssWidth removed
interface KickOffPlateProps { readonly visible: boolean }

// EquippedStrikerPlate
interface EquippedStrikerPlateProps { /* + */ readonly variant: "stage-left" | "panel"; readonly maxWidthPx?: number }
```

---

## 9. Verification matrix (`V-FS1`…`V-FS8`)

Each check is either **automated** (vitest / Playwright in CI-able form) or **manual** (real device, logged honestly in `.agent/sessionHandoff.md`). A spec does not make anything pass. Report "not run" where that is the truth.

| ID | What | How | Pass criteria |
| --- | --- | --- | --- |
| **V-FS1** | Fit math | `tests/engine/fitStageCover.test.ts` (new): table-driven over every §2.7 row (viewport, DPR, insets = 0) | For each case: mode, `s` (±0.001), `kBuf`, window (±1 art px) and `bannerK` match. PAR ⊂ window. PAR top ≥ hudBottom + 4. y356 ≤ H − pillReserve. No side gap unless `pillarboxCss > 0` (only 5120×1440). `window.width·kBuf ≤ 4096`. `p2 === false` and `p3 === false` only for 844×390. No pillarbox for the 844×390 sliver (snap rule). An extra test: the `STAGE_LAYOUT_INSETS` TS values equal the `globals.css` custom properties (parse the file). **Clip-extent sub-check:** sample all 18 clips at 60 Hz with the PB04 samplers (`sampleBackViewAnimation`, keeper/striker frame selectors) and, for every fixture, assert that the ball, keeper and striker boxes stay inside the window. Allowed exits: the skied-miss apex above the window top, and the dolly exits of §2.8 item 7. Any other exit means the PAR must grow. |
| **V-FS2** | One stage mount, no refit at kickoff | `tests/components/stadiumStageLifecycle.test.tsx` (extend): mock the controller and drive lobby → match (all beats) → summary → Locker Room → Play | `init` is called once and `destroy` never. `setFitMode` call count unchanged across `lobby → preview` (same input object). The stage root keeps `position: fixed` with `inset: 0` in every mode. `SET_PAUSED true` in page mode and `false` on return. |
| **V-FS3** | Dock beat contract | `tests/components/matchUiAcceptance.test.tsx` (migrate the `placement="below"` usages at lines ~278 and ~345) + new beat test | Preview/answering: `[data-testid=match-dock][data-state=open]`. `reveal_awaiting_impact`: `data-state=collapsed`, `inert`, `aria-hidden="true"`, no `border-emerald`/`border-danger` class on the input, no ✓ Goal / ✕ No goal text in the prompt card, HUD score and current pip unchanged, focus on `#fk-shot-sink` (desktop). `reveal_playing`/`holding`: the pill is rendered and `Next` is focused. The hold bar's `transition-duration` equals `remainingMs`. Advance: dock open + pill gone. The HUD score and pips change exactly at `STAGE_IMPACT` (and release on the timeout/stage-complete fallbacks). |
| **V-FS4** | Upward list and keyboard-safe rows | `tests/components/useKeyboardSafeLayout.test.tsx` (new), mocked `visualViewport` + anchors | `placement` is never `below`. Desktop rows ∈ [3, 6], phone rows ∈ [2, 4]. The 1280×800 fixture gives 3 rows. 390×844 + kb 336 → 2 rows, lift 0. 360×640 + kb 280 → 2 rows, lift 107 ± 2, `y178 − lift ≥ hudCompactBottom + 4`. Sub-12 px lift → 0. **iOS pan case:** with `vv.offsetTop = 120`, `--fk-kb-inset` = `innerHeight − (120 + vv.height)` and the dock's bottom edge equals the visual-viewport bottom − gap (± 1 px). The top bar and stage carry `translateY(120px)`. The shell root has no transform. The list DOM uses `flex-col-reverse`. Option ids and `aria-activedescendant` are unchanged. |
| **V-FS5** | HUD collapse, no overflow | Component test for slot presence per width class + **Playwright** at 360, 375, 390, 430, 768, 1024, 1280, 1440 widths in Daily, Casual (bonus) and Ranked | The §3.3 table holds. Menu, mode badge, pips and score are always visible. `document.documentElement.scrollWidth ≤ innerWidth`. HUD height 48/56 (40 with the keyboard mock). Ranked and Daily never render a skin bonus pill. |
| **V-FS6** | Overlay placement and collision matrix | **Playwright** at 1280×800@1, 1440×900@2, 390×844@3, 360×640@3 with `?debug=1&zones=1` screenshots (debug overlay on) + DOM-rect asserts against the published anchors | Every §7.5 cell holds. Banner: top ≥ hudBottom + 8, bottom ≤ y160 − 4. Pill top ≥ y356 in `reveal_*`. Desktop answering: dock top − (3·44 + 8 + 6) ≥ y230 when `p3`. The stage-left striker plate's right edge ≤ parLeftX − 16. The toast in a match sits below the HUD. Screenshots are stored outside the repo, and the paths are logged. |
| **V-FS7** | Pixel integrity and overscan seam | **Playwright** canvas readback (`preserveDrawingBuffer` only in the debug build) + a vitest pixel test on the controller's offscreen render | Integer mode: canvas CSS size = `window × D / dpr` exactly, `image-rendering: pixelated`, and a sampled hard sprite edge has 0 intermediate colours. Sharp mode: ≤ 1 blended device column per art edge. The core rows 0–359 match the pre-PB05a render for 3 clips (idle, `tap_in`, `half_field` impact frame). Rows 359/360 show continuity for **every** pitch-plane layer (stripes, chalk, light shafts, dither, wet reflections, Christmas snow stripes and snow-shadow rows), with no seam during a dolly. The snow particle count scales with the window area. Letterbox bars sit at the window edges. 60 fps target on desktop Chrome with the FPS meter in the debug drawer (logged, not asserted in CI). |
| **V-FS8** | Reduced motion and real keyboard | Playwright `emulateMedia({ reducedMotion: 'reduce' })` **and** `data-motion="reduce"`, plus **manual** device runs: iPhone (Safari, physical; Tailscale URL from the handoff), an Android Chrome phone, an iPad | Reduced: computed `transform` on the dock, pill and lobby panel is `none` for the whole transition, opacity durations ≤ 160 ms, lift duration 0. `data-motion="full"` restores motion. **Manual:** with the keyboard open the crossbar and posts stay visible, the HUD stays pinned (no iOS pan drift), the dock sits flush above the keyboard, no stage refit occurs (canvas size is stable in the debug readout), the dock is gone before the striker's contact frame, and the pill never covers the striker's feet during a celebration. Log the results honestly. |

---

## 10. Forward contract for PB05b (NPC gimmicks & celebrations)

- Gimmicks that must read on **phones** (the defender wall, keeper water-bottle panic, referee wind gust, coach holding his head if it's at the near touchline) stage inside **x 184–456**.
- Wide set dressing (the LED board reaction, cameraman, photographer flashes) may sit in the GSR (x 96–544). On phones it is partly cropped, so it must not carry meaning alone.
- Sky gimmicks (drone, birds, Krillion fireworks) avoid the banner band's centre column `x 220–420, rows 0–160` during `reveal_*`, or play before impact, since the banner arrives at impact.
- Celebrations stay inside the PAR. A knee slide must not travel below row 356 or outside x 184–456 at the scorer framing.
- Any new screen-space effect respects the **window**, not the 640×360 core (letterbox, flashes, confetti emitters).

---

## 11. Open decisions (interim behaviour ships; PO to confirm)

| ID | Question | Interim behaviour | Recommendation |
| --- | --- | --- | --- |
| O1 | **Landscape phones (H < 560).** A bottom-centre dock covers most of the stage while answering (§2.7: dock top 142 of 390), and the banner band doesn't fit. | Ship as specified (bottom-centre, compact chrome, banner suppressed per §7.1). The reveal clears the PAR: pill top 318 ≥ cue 310. | Accept for MVP. If playtests complain, a short-landscape variant could dock the card at the right half. That deviates from "bottom-centre", so it is the PO's call. |
| O2 | **Pixi overscan (§2.8) lands after the DOM work.** | Interim bezel band (§2.9), internal builds only. | Treat `F03` as **not met** until §2.8 ships. Engine owner Gemini (critical). |
| O3 | **≤ 667 px-tall phones with the keyboard open:** the suggestion list covers ~20 px of the goal-line band (§5.5). | Ship. The crossbar, posts and keeper stay visible. | Accept. The alternative, hiding the prompt text while typing, breaks "never truncate the prompt". |
| O4 | **While answering, the dock covers the striker's legs on every landscape viewport** (D4: e.g. feet 620 vs dock top 560 at 1280×800), and an open list also covers his back number. | Ship. The goal mouth and keeper stay visible while typing. | Accept. During the reveal the dock is collapsed, so the striker, number and celebration are fully visible. The alternative, placing the frame by the feet, crops 2–3× more backdrop and pushes 1440×900@1 and 1024×768 into soft sharp mode. |
| O5 | **Translucent HUD/dock vs solid.** This spec uses the 0.88 scrim and a 94% dock with no blur (D6). | Ship solid. | Revisit only if the PO wants a "glass" look, and then on desktop only, with fine pointer, `backdrop-filter: blur(≤8px)` and a measured GPU cost. |
| O6 | **Crisp vs view at DPR 1.** The fit prefers an integer scale even when it crops more. 1440×900@1 shows x 80–560 and crops 88 top rows (lamp heads) instead of a soft 2.25× sharp view of the full width. | Ship integer-first. | Accept. DPR-1 monitors at 1440×900 are uncommon, and a soft pixel-art stage is the more visible defect. Flip the candidate order (sharp before ceil-integer at DPR 1) if the PO prefers the wider view. |

---

## 12. Originality note (PRD §3.2)

The only borrowed ideas are ergonomic: one prompt in focus, an obvious timer, instant input and an instant score. Everything visual comes from `docs/design-system.md`:

- The chamfered cabinet panels.
- Hard 3 px plinths.
- Jersey 10 numerals on the pixel grid.
- The heat-scale tier colours.
- A goal-high back-view composition where the floating console sits on near-pitch turf.
- The outcome-coloured reveal pill with its hold bar on the edge, matching the countdown bar.

No layout, palette, asset or copy is taken from any other product. Reviewers judge this screen against the design system and this spec, not against an external site.

# Football Krillion: Visual Design System & 64-Bit Stadium Stage Spec

| Attribute | Value |
| --- | --- |
| Scope | `PB01` design authority: UI tokens, typography, layout shell, PixiJS v8 stage resolution, starter-stadium palette, motion |
| Status | Draft v1.0 (10 December 2026). Authoritative for `PB01`; extended (not replaced) by `PB02`, `PB04`, `PB06`, `PB14` |
| Product contract | `.agent/PRD.md` §3 (art direction & original UI), §4.2 (goal tiers), §5.2 (skin rarity), §7 (Christmas theme). If this file conflicts with `.agent/`, `.agent/` wins. |
| Skills applied | `emil-design-eng` (motion, press states, reduced motion), `game-ui-ux` (HUD layout, safe areas, scaling, contrast, focus), `codixel` (hue-shifted ramps, banded dither, rig, edge rules), `pixelcore` (planes, palette budget, whole-pixel motion, emissive accents), `pixijs` (v8 API names). `design-taste-frontend` deliberately **not** applied to the in-game HUD (`.agent/rules.md` §3). |
| Language | All UI copy and terminology in **English**. |

### Verification log (what was actually run, and what was not)

| Check | Method | Result |
| --- | --- | --- |
| WCAG contrast of every text/surface token pair, both themes | Node script, sRGB linearization (0.04045 threshold), WCAG 2.x formula | 259 pairs computed; all text tokens ≥ 4.5:1 on all four surfaces. `xmas-pine` and `xmas-crimson` fail as text, so they are **fill-only** by rule (§2.6). Full table in §2.7. |
| Google Fonts availability | `fonts.googleapis.com/css2` request per family | `Jersey 10` and `Barlow Semi Condensed` exist and serve `latin` + `latin-ext` subsets |
| Tabular figures | `fontTools` GSUB feature scan of the served TTFs | `Jersey 10`: has `tnum`. `Barlow Semi Condensed`: has `tnum`. (Default digit widths vary in both, so `tabular-nums` is **required**.) |
| Pixel grid of display font | `fontTools` glyph-coordinate GCD | `Jersey 10`: 1 font pixel = 75 units at 1400 UPM, cap height = 10 font pixels |
| Stage ramps are hue-shifted | Generated with `codixel` `P.hueRamp`; hue per step printed | Every ramp listed in §4.8 shows a monotonic hue drift (shadows → cool, highlights → warm) |
| PixiJS v8 option names | Cross-checked against the installed `pixijs` skill references and the scaffold's `node_modules/pixi.js` **8.23.0** type definitions | `TextureSource.defaultOptions`, `roundPixels`, `antialias`, `preference`, `blendMode = "add"` confirmed. No `pixelArt` option exists in the skill reference, so none is used. |
| `next/font/google` exports | Scaffold's `next` **16.5.1** font type definitions | `Jersey_10` (weight `'400'`, subsets `latin`/`latin-ext`) and `Barlow_Semi_Condensed` (weights 100–900, subsets incl. `latin-ext`) exist with the options used in §3.1. Not compiled. |
| Tinted chip fills (§3.5) | Same script, `color-mix(in srgb)` reproduced as gamma-space sRGB mix | All 32 token-on-own-tint pairs ≥ 4.5:1 (min 4.70). |
| Alignment with parallel scaffold (`src/contracts/*`) | Read-only grep | `GoalTier`, `SkinRarity` keys match this doc. `ThemeId` is `"matchday" \| "christmas"`, adopted here as `data-theme` values. **Conflict:** the scaffold's stage default is 480×270; this doc sets 320×180 (§4.2). |
| Visual/browser render of tokens or stage | Not run | **Not verified.** No app exists yet. Must be verified in the browser during `PB01`/`PB04` (desktop + mobile viewport). |

---

## 1. Brand & visual direction: "Floodlight Hi-Bit Arcade"

### 1.1 Concept

Football Krillion is a **night match under the floodlights, seen through an arcade cabinet**. The stadium stage is the hero: lit, layered, alive hi-bit pixel art. The DOM UI around it is a tactile, high-contrast arcade-sports console built for one thumb.

Four pillars:

1. **The stage is the scoreboard.** Every correct answer becomes a goal on the pitch. UI chrome stays quiet and dark so the floodlit stage carries the emotion.
2. **Rarity is heat.** The five goal tiers climb a heat scale (chalk steel → turf lime → strike cyan → blaze orange → Krillion pink). The rarer the answer, the hotter the colour, the louder the stage.
3. **Arcade tactility.** Buttons sit on a hard pixel plinth and physically press down. Panels have chamfered "cabinet" corners. Numbers use a pixel athletic face with tabular digits, so the clock never jitters.
4. **Pixel honesty.** One art pixel equals one logical stage pixel, scaled only by whole numbers. No blurred upscales, no mixed pixel sizes, no smooth gradients on the stage.

### 1.2 Originality guardrails (PRD §3.2)

- The only things borrowed from fast trivia games are **ergonomics**: one prompt at a time, an obvious timer, fast input, instant score feedback. Layout, palette, typography, iconography, copy and art are defined here from first principles.
- We do not reference, sample, trace or describe any other product's screens, colours or assets. Reviewers judge new UI against **this document**, not against any external site.
- Club and player likenesses follow the PRD's stylized pixel homage rule: no official crests, wordmarks or kit sponsor marks.

### 1.3 Brand signature elements

| Element | Spec |
| --- | --- |
| Wordmark | `FOOTBALL KRILLION` set in Jersey 10 at k=2 (37.333px) in `--fk-gold`, with a 2px hard drop shadow in `--fk-bg-base`. Never stretched, never outlined. |
| Krill motif | A 12×12 px pixel krill (coral ramp, §4.8) is the **Krill Coins** icon and the loading spinner sprite. Accent token `--fk-krill` `#FF7A6B`. |
| Cabinet corner | Panels and primary cards use a 6px 45° chamfer on the top-left and bottom-right corners (`clip-path`, §3.6). Chips use a 2px chamfer. Nothing else is chamfered. |
| Hard plinth | Pressable controls show a 3px solid "plinth" under the face (a pseudo-element, never a blurred shadow). |
| Scanline-free | No CRT scanlines or curvature filters. The pixel look comes from the art, not from a filter over it. |

### 1.4 Voice & English UI glossary

Short, sporty and confident. Sentence case for body copy. UPPERCASE only for display moments (goal banners, mode chips).

| Concept | UI copy (exact) |
| --- | --- |
| Primary navigation | `Play` · `Locker Room` · `Gacha` · `Leaderboard` |
| Modes | `DAILY` · `CASUAL` · `RANKED` (chips); `Daily Challenge`, `Casual Mode`, `Ranked Mode` (titles) |
| Match progress | `Prompt 3/7` (long), `3/7` (HUD) |
| Phases | `Get ready…` (3s preview), `Kick off!` (timer starts), `Time's up` (timeout) |
| Score | `Base score`, `Skin bonus` (Casual only), `Total` |
| Ranked skin note | `Cosmetic only · no bonus in Ranked` |
| Goal banners | `TAP IN!` · `INSIDE THE BOX!` · `OUTSIDE THE BOX!` · `SCREAMER!` · `HALF FIELD SHOT!` |
| Miss banners | `SAVED!` · `OFF THE WOODWORK!` · `OVER THE BAR!` |
| Currency | `Krill Coins` · `Gacha Tickets` · `Jersey Shards` |
| Rarity names | `Common (C)` · `Rare (R)` · `Epic (SR)` · `Legendary (SSR)` · `Mythic (UR)` |
| Input placeholder | `Type a name…` |
| Lock-in | `Lock in` (button), `Locked in` (state) |
| Summary | `Full time`, `Share result`, `Play again` |
| Settings | `Winter Krillion theme`, `Sound`, `Reduce motion` (`System` / `On` / `Off`) |

---

## 2. Design tokens

### 2.1 Architecture

Three layers. Components consume layer 2 (via Tailwind utilities), never raw hex.

1. **Theme values**: CSS custom properties `--fk-*` declared per theme on `:root[data-theme="…"]`.
2. **Tailwind v4 mapping**: `@theme inline { --color-*: var(--fk-*) }`, so utilities such as `bg-surface` resolve at runtime and swap when `data-theme` changes. Plain `@theme` would bake the values in at build time and break theme switching. That is why `inline` is required here.
3. **Domain maps (TS)**: `GoalTier` / `SkinRarity` / countdown-state enums map to CSS variables in one module (e.g. `src/ui/tokens.ts`). Enum keys keep snake_case (`tap_in`); CSS names are kebab-case (`--color-tier-tap-in`).

Theme selection:

- `<html data-theme="matchday">` (Theme A, default) or `<html data-theme="christmas">` (Theme B). These values are the scaffold's `ThemeId` union (`src/contracts/game.ts`: `"matchday" | "christmas"`), so the attribute takes the domain value directly with no mapping layer.
- Winter Krillion is the **default during December** when the player has not chosen a theme (PRD §7). An explicit choice persists in a cookie (`fk_theme`, value = `ThemeId`) and is mirrored to the preferences repository, so the server renders the correct `data-theme` and there is no flash of the wrong theme. `localStorage` is not used for this because it cannot be read during SSR.
- Both themes are dark (`color-scheme: dark`). There is no light theme: the product is a night match.
- `@media (prefers-contrast: more)` swaps `--fk-border-subtle` → `--fk-border-strong` and makes the stage scrim fully opaque (`--fk-scrim` → solid `--fk-bg-base`).

### 2.2 Theme A: Matchday Night (default)

| Role | Token | Hex | Use |
| --- | --- | --- | --- |
| Background L0 | `--fk-bg-base` | `#070B14` | Page canvas, stage bezel/letterbox |
| Background L1 | `--fk-bg-surface` | `#0D1322` | Panels, nav bars, HUD |
| Background L2 | `--fk-bg-raised` | `#141C30` | Cards, input field, list rows |
| Background L3 | `--fk-bg-overlay` | `#1C2640` | Hover/selected rows, popovers, sheets |
| Border subtle | `--fk-border-subtle` | `#27324C` | Dividers, decorative panel edges |
| Border strong | `--fk-border-strong` | `#6878A0` | Input edges, chip outlines, focusable boundaries (≥3:1) |
| Text primary | `--fk-text-primary` | `#F2F5FA` | Prompts, scores, body |
| Text secondary | `--fk-text-secondary` | `#B6C0D4` | Labels, supporting copy |
| Text muted | `--fk-text-muted` | `#8D99B3` | Meta, timestamps, disabled-ish hints (never gameplay-critical) |
| Floodlight Gold | `--fk-gold` | `#FFC83D` | Primary CTA fill, wordmark, active nav, score highlights |
| Gold ink | `--fk-gold-ink` | `#1A1300` | Text/icons on gold fills |
| Pitch Emerald | `--fk-emerald` | `#2FD27F` | Secondary accent, success, `CASUAL` chip, correct-answer state |
| Emerald ink | `--fk-emerald-ink` | `#03140B` | Text/icons on emerald fills |
| Danger | `--fk-danger` | `#FF5A6A` | Errors, wrong answer, destructive actions |
| Focus | `--fk-focus` | `#6FE3FF` | `:focus-visible` ring (2px + 2px offset) |
| Krill | `--fk-krill` | `#FF7A6B` | Krill Coins icon and amounts accent |
| Stage scrim | `--fk-scrim` | `rgb(9 14 27 / 0.88)` | Backplate for any DOM text drawn over the live stage |

### 2.3 Theme B: Winter Krillion (Christmas seasonal)

Pine-night surfaces, snow text, a gold primary (kept from Theme A so the primary action never moves in the player's head), and crimson, pine and frost as festive accents.

| Role | Token | Hex | Notes |
| --- | --- | --- | --- |
| Background L0 | `--fk-bg-base` | `#05110F` | Deep pine night |
| Background L1 | `--fk-bg-surface` | `#0A1C18` | |
| Background L2 | `--fk-bg-raised` | `#102822` | |
| Background L3 | `--fk-bg-overlay` | `#17352D` | |
| Border subtle | `--fk-border-subtle` | `#1F3D35` | |
| Border strong | `--fk-border-strong` | `#5C8A7C` | ≥3:1 on all surfaces |
| Text primary | `--fk-text-primary` | `#F3F8F6` | Snow |
| Text secondary | `--fk-text-secondary` | `#BCD4CC` | |
| Text muted | `--fk-text-muted` | `#8FAEA3` | |
| Festive Gold (primary) | `--fk-gold` | `#F2C14E` | Primary CTA fill |
| Gold ink | `--fk-gold-ink` | `#1A1200` | |
| Pitch Emerald | `--fk-emerald` | `#3BCB7E` | |
| Emerald ink | `--fk-emerald-ink` | `#03140B` | |
| Christmas Pine (fill) | `--fk-pine` | `#1F7A4D` | **Fill only.** Carries `--fk-text-primary` ink (4.96:1). |
| Pine (text) | `--fk-pine-text` | `#5FE09A` | Pine-coloured text and icons |
| Christmas Crimson (fill) | `--fk-crimson` | `#C8102E` | **Fill only.** Carries `--fk-crimson-ink`. Crimson fills always get a 1px `--fk-crimson-text` edge, because the fill itself is under 3:1 against dark surfaces. |
| Crimson ink | `--fk-crimson-ink` | `#FFFFFF` | Text on crimson fills (5.88:1) |
| Crimson (text) | `--fk-crimson-text` | `#FF6B7D` | Crimson-coloured text and icons |
| Frost | `--fk-frost` | `#A8ECFF` | Festive highlights, focus ring |
| Festive Gold accent | `--fk-festive-gold` | `#F2C14E` | Ornament / star accents (same value as primary gold) |
| Danger | `--fk-danger` | `#FF6B7D` | |
| Focus | `--fk-focus` | `#A8ECFF` | |
| Krill | `--fk-krill` | `#FF7A6B` | |
| Stage scrim | `--fk-scrim` | `rgb(6 19 15 / 0.88)` | |

In Theme A the Christmas tokens (`--fk-pine*`, `--fk-crimson*`, `--fk-frost`, `--fk-festive-gold`) hold the same values as Theme B, so the theme-toggle preview chip renders correctly. They are not used in other Theme A components.

### 2.4 Goal tier colours (PRD §4.2)

A heat scale, never a rarity scale. Every tier pairs colour with a **pip count** and the **banner label**, so colour is never the only signal (`game-ui-ux`: colour-blind safety).

| Enum | Label | Pts | Pips | Night hex | Winter hex | Ink on fill |
| --- | --- | :---: | :---: | --- | --- | --- |
| `tap_in` | `TAP IN!` | 10 | ●○○○○ | `#A9B8CC` Chalk Steel | `#B4C7D0` | `--fk-bg-base` |
| `inside_box` | `INSIDE THE BOX!` | 25 | ●●○○○ | `#8BE04E` Turf Lime | `#8BE04E` | `--fk-bg-base` |
| `outside_box` | `OUTSIDE THE BOX!` | 50 | ●●●○○ | `#38CFE8` Strike Cyan | `#5ED6F0` | `--fk-bg-base` |
| `screamer` | `SCREAMER!` | 75 | ●●●●○ | `#FF7A2F` Blaze | `#FF8A3D` | `--fk-bg-base` |
| `half_field` | `HALF FIELD SHOT!` | 100 | ●●●●● | `#FF5FC8` Krillion Pink | `#FF6FD0` | `--fk-bg-base` |
| `miss` | `SAVED!` etc. | 0 | ○○○○○ | uses `--fk-text-muted` | uses `--fk-text-muted` | n/a |

Pips are 6×6 px pixel balls (filled = tier colour, empty = `--fk-border-strong` outline).

### 2.5 Skin rarity colours (PRD §5.2)

Hue families follow the PRD (C grey/white, R blue, SR purple, SSR gold, UR rainbow/festive). Each rarity also has a **frame glyph**, and the letter code is always printed.

| Enum | Name | Glyph | Night hex | Winter hex | Frame treatment |
| --- | --- | :---: | --- | --- | --- |
| `C` | Common | ■ square | `#B9C2D0` | `#C0CCCA` | 1px solid frame |
| `R` | Rare | ◆ diamond | `#4DA3FF` | `#5AAEFF` | 2px solid frame |
| `SR` | Epic | ▲ triangle | `#B886FF` | `#BF92FF` | 2px frame + 1px inner bevel |
| `SSR` | Legendary | ★ star | `#FFB627` | `#F2C14E` | 2px frame + corner studs (4×4 px) |
| `UR` | Mythic | ✦ prism | `#FF8AE2` (solid fallback) | `#FF95E6` | 2px **gradient** frame `--fk-rarity-ur-gradient` + stepped colour-cycle (§5.5) |

`--fk-rarity-ur-gradient: linear-gradient(90deg, #FF8AE2, #FFC83D, #8BE04E, #38CFE8, #B886FF)`. It is used for frames and chip fills only. UR **text** always uses the solid `--fk-rarity-ur`. Dark ink (`--fk-bg-base`) on the gradient passes at every stop (minimum 7.40:1 Night / 7.22:1 Winter, both at the violet stop).

SSR gold (`#FFB627`) is deliberately deeper and more orange than Floodlight Gold (`#FFC83D`), and it always carries the ★ glyph, so a Legendary frame never reads as a CTA.

### 2.6 Countdown states (25 s answer timer)

| State | Window | Night | Winter | Non-colour signal |
| --- | --- | --- | --- | --- |
| `safe` | 25.0 → 10.01 s | `#2FD27F` | `#5FE09A` | Solid bar |
| `warning` | 10.0 → 5.01 s | `#FFB224` | `#F2C14E` | Bar gains 2px notch ticks every second; `aria-live="polite"` announces "10 seconds" |
| `critical` | 5.0 → 0 s | `#FF5A6A` | `#FF6B7D` | Numeral switches to Jersey 10 k+1 size; hazard-stripe pattern on the bar; announces "5 seconds" |

The 3 s preview uses a separate **preview** treatment: a `--fk-text-secondary` ring that fills clockwise, with the label `Get ready…`. It is not part of the 25 s scale.

Fill-only rule: `--fk-pine` and `--fk-crimson` (Theme B) **must never be used as text or icon colour** on any `--fk-bg-*` surface (3.61:1 and below; see §2.7). Use the `-text` variants instead.

### 2.7 Contrast verification (computed, WCAG 2.x)

Text tokens on each surface (target 4.5:1 for text, 3:1 for non-text). ✗ marks a fail, and every fail is a fill-only token.

**Theme A: Matchday Night**

| Token | bg-base | bg-surface | bg-raised | bg-overlay |
|---|---|---|---|---|
| `text-primary` | 18.01 | 16.96 | 15.52 | 13.72 |
| `text-secondary` | 10.76 | 10.13 | 9.27 | 8.20 |
| `text-muted` | 6.88 | 6.48 | 5.93 | 5.24 |
| `gold` | 12.73 | 11.98 | 10.97 | 9.70 |
| `emerald` | 9.98 | 9.39 | 8.60 | 7.60 |
| `danger` | 6.49 | 6.11 | 5.59 | 4.94 |
| `krill` | 7.73 | 7.28 | 6.66 | 5.89 |
| `clock-safe` / `warning` / `critical` | 9.98 / 10.91 / 6.49 | 9.39 / 10.28 / 6.11 | 8.60 / 9.40 / 5.59 | 7.60 / 8.31 / 4.94 |
| `tier-tap-in` | 9.76 | 9.19 | 8.41 | 7.44 |
| `tier-inside-box` | 12.06 | 11.36 | 10.39 | 9.19 |
| `tier-outside-box` | 10.55 | 9.93 | 9.09 | 8.04 |
| `tier-screamer` | 7.57 | 7.13 | 6.52 | 5.77 |
| `tier-half-field` | 7.24 | 6.81 | 6.24 | 5.51 |
| `rarity-c` | 10.96 | 10.31 | 9.44 | 8.35 |
| `rarity-r` | 7.50 | 7.06 | 6.46 | 5.71 |
| `rarity-sr` | 7.40 | 6.96 | 6.37 | 5.63 |
| `rarity-ssr` | 11.22 | 10.56 | 9.67 | 8.55 |
| `rarity-ur` | 9.36 | 8.81 | 8.06 | 7.13 |
| `focus` (non-text, 3:1) | 13.22 | 12.45 | 11.39 | 10.07 |
| `border-strong` (non-text, 3:1) | 4.48 | 4.22 | 3.86 | 3.41 |

Ink pairs (Theme A): gold-ink on gold 11.94 · emerald-ink on emerald 9.60 · `bg-base` ink on every tier/rarity/clock fill 6.49–12.06 (all pass).

**Theme B: Winter Krillion**

| Token | bg-base | bg-surface | bg-raised | bg-overlay |
|---|---|---|---|---|
| `text-primary` | 17.89 | 16.41 | 14.51 | 12.36 |
| `text-secondary` | 12.28 | 11.26 | 9.96 | 8.48 |
| `text-muted` | 8.00 | 7.34 | 6.49 | 5.53 |
| `gold` / `festive-gold` | 11.44 | 10.50 | 9.28 | 7.90 |
| `emerald` | 9.17 | 8.41 | 7.44 | 6.33 |
| `danger` / `crimson-text` | 7.00 | 6.42 | 5.67 | 4.83 |
| `pine-text` | 11.54 | 10.58 | 9.35 | 7.97 |
| `frost` | 14.73 | 13.51 | 11.94 | 10.17 |
| `krill` | 7.54 | 6.92 | 6.12 | 5.21 |
| `clock-safe` / `warning` / `critical` | 11.54 / 11.44 / 7.00 | 10.58 / 10.50 / 6.42 | 9.35 / 9.28 / 5.67 | 7.97 / 7.90 / 4.83 |
| `tier-tap-in` | 10.99 | 10.08 | 8.91 | 7.59 |
| `tier-inside-box` | 11.77 | 10.80 | 9.54 | 8.13 |
| `tier-outside-box` | 11.30 | 10.36 | 9.16 | 7.80 |
| `tier-screamer` | 8.19 | 7.51 | 6.64 | 5.65 |
| `tier-half-field` | 7.72 | 7.08 | 6.26 | 5.33 |
| `rarity-c` | 11.64 | 10.68 | 9.44 | 8.04 |
| `rarity-r` | 8.17 | 7.49 | 6.62 | 5.64 |
| `rarity-sr` | 8.02 | 7.36 | 6.50 | 5.54 |
| `rarity-ssr` | 11.44 | 10.50 | 9.28 | 7.90 |
| `rarity-ur` | 9.78 | 8.97 | 7.93 | 6.75 |
| `pine` (fill-only) | 3.61 ✗ | 3.31 ✗ | 2.93 ✗ | 2.49 ✗ |
| `crimson` (fill-only) | 3.26 ✗ | 2.99 ✗ | 2.65 ✗ | 2.25 ✗ |
| `focus` (non-text, 3:1) | 14.73 | 13.51 | 11.94 | 10.17 |
| `border-strong` (non-text, 3:1) | 4.92 | 4.51 | 3.99 | 3.40 |

Ink pairs (Theme B): gold-ink on gold 11.07 · emerald-ink on emerald 9.05 · crimson-ink on crimson 5.88 · text-primary on pine 4.96 · `bg-base` ink on every tier/rarity/clock fill 7.00–11.77 (all pass).

**Tinted chips** (text in the full token colour on `color-mix(in srgb, token 14%, --fk-bg-raised)`, §3.5):

| Token on its own 14% tint | Night | Winter |
|---|---|---|
| `tier-tap-in` / `inside-box` / `outside-box` | 6.35 / 7.68 / 6.83 | 6.55 / 6.87 / 6.67 |
| `tier-screamer` / `half-field` | 5.34 / 5.14 | 5.31 / 5.12 |
| `rarity-c` / `r` / `sr` / `ssr` / `ur` | 7.02 / 5.12 / 5.07 / 7.26 / 6.27 | 6.82 / 5.12 / 5.11 / 6.86 / 6.13 |
| `clock-safe` / `warning` / `critical` | 6.61 / 7.14 / 4.70 | 6.73 / 6.86 / 4.75 |
| `gold` / `emerald` / `danger` | 8.04 / 6.61 / 4.70 | 6.86 / 5.62 / 4.75 |

All pass 4.5:1. The lowest are `danger` and `clock-critical` (4.70 / 4.75).

**Text over the live stage.** The canvas behind a DOM overlay changes every frame, so contrast cannot be verified against it directly. Every DOM text over the stage (goal banner, miss banner, preview prompt) sits on a `--fk-scrim` plate at 88% opacity. The worst case was computed with the plate over pure white (`#FFFFFF`) and over the floodlight core (`#FFF4CC`). The lowest result was `tier-half-field` at **5.20:1** (Night) and **5.56:1** (Winter), so every tier, gold, primary and secondary text passes. Text drawn **inside** the Pixi stage (LED boards, jersey numbers) is art, governed by §4.

### 2.8 `globals.css` (PB01 reference implementation)

```css
@import "tailwindcss";

/* ---------- Theme A: Matchday Night (default) ---------- */
:root,
:root[data-theme="matchday"] {
  color-scheme: dark;
  --fk-bg-base: #070B14;
  --fk-bg-surface: #0D1322;
  --fk-bg-raised: #141C30;
  --fk-bg-overlay: #1C2640;
  --fk-border-subtle: #27324C;
  --fk-border-strong: #6878A0;
  --fk-text-primary: #F2F5FA;
  --fk-text-secondary: #B6C0D4;
  --fk-text-muted: #8D99B3;
  --fk-gold: #FFC83D;
  --fk-gold-ink: #1A1300;
  --fk-emerald: #2FD27F;
  --fk-emerald-ink: #03140B;
  --fk-danger: #FF5A6A;
  --fk-focus: #6FE3FF;
  --fk-krill: #FF7A6B;
  --fk-scrim: rgb(9 14 27 / 0.88);
  /* Christmas accents (same values as Winter; used only by theme preview UI here) */
  --fk-pine: #1F7A4D;
  --fk-pine-text: #5FE09A;
  --fk-crimson: #C8102E;
  --fk-crimson-text: #FF6B7D;
  --fk-crimson-ink: #FFFFFF;
  --fk-frost: #A8ECFF;
  --fk-festive-gold: #F2C14E;
  /* Goal tiers */
  --fk-tier-tap-in: #A9B8CC;
  --fk-tier-inside-box: #8BE04E;
  --fk-tier-outside-box: #38CFE8;
  --fk-tier-screamer: #FF7A2F;
  --fk-tier-half-field: #FF5FC8;
  /* Skin rarity */
  --fk-rarity-c: #B9C2D0;
  --fk-rarity-r: #4DA3FF;
  --fk-rarity-sr: #B886FF;
  --fk-rarity-ssr: #FFB627;
  --fk-rarity-ur: #FF8AE2;
  --fk-rarity-ur-gradient: linear-gradient(90deg, #FF8AE2, #FFC83D, #8BE04E, #38CFE8, #B886FF);
  /* Countdown */
  --fk-clock-safe: #2FD27F;
  --fk-clock-warning: #FFB224;
  --fk-clock-critical: #FF5A6A;
}

/* ---------- Theme B: Winter Krillion ---------- */
:root[data-theme="christmas"] {
  --fk-bg-base: #05110F;
  --fk-bg-surface: #0A1C18;
  --fk-bg-raised: #102822;
  --fk-bg-overlay: #17352D;
  --fk-border-subtle: #1F3D35;
  --fk-border-strong: #5C8A7C;
  --fk-text-primary: #F3F8F6;
  --fk-text-secondary: #BCD4CC;
  --fk-text-muted: #8FAEA3;
  --fk-gold: #F2C14E;
  --fk-gold-ink: #1A1200;
  --fk-emerald: #3BCB7E;
  --fk-emerald-ink: #03140B;
  --fk-danger: #FF6B7D;
  --fk-focus: #A8ECFF;
  --fk-scrim: rgb(6 19 15 / 0.88);
  --fk-tier-tap-in: #B4C7D0;
  --fk-tier-outside-box: #5ED6F0;
  --fk-tier-screamer: #FF8A3D;
  --fk-tier-half-field: #FF6FD0;
  --fk-rarity-c: #C0CCCA;
  --fk-rarity-r: #5AAEFF;
  --fk-rarity-sr: #BF92FF;
  --fk-rarity-ssr: #F2C14E;
  --fk-rarity-ur: #FF95E6;
  --fk-clock-safe: #5FE09A;
  --fk-clock-warning: #F2C14E;
  --fk-clock-critical: #FF6B7D;
}

/* Selector must out-rank the theme blocks (0,2,0) and come after them. */
@media (prefers-contrast: more) {
  :root[data-theme] {
    --fk-border-subtle: var(--fk-border-strong);
    --fk-scrim: var(--fk-bg-base);
  }
}

/* ---------- Tailwind v4 mapping (inline = resolves at runtime per theme) ---------- */
@theme inline {
  --color-canvas: var(--fk-bg-base);   /* NOT --color-base: it would generate a `text-base` colour utility that collides with the 16px `--text-base` size */
  --color-surface: var(--fk-bg-surface);
  --color-raised: var(--fk-bg-raised);
  --color-overlay: var(--fk-bg-overlay);
  --color-line: var(--fk-border-subtle);
  --color-line-strong: var(--fk-border-strong);
  --color-fg: var(--fk-text-primary);
  --color-fg-secondary: var(--fk-text-secondary);
  --color-fg-muted: var(--fk-text-muted);
  --color-gold: var(--fk-gold);
  --color-gold-ink: var(--fk-gold-ink);
  --color-emerald: var(--fk-emerald);
  --color-emerald-ink: var(--fk-emerald-ink);
  --color-danger: var(--fk-danger);
  --color-focus: var(--fk-focus);
  --color-krill: var(--fk-krill);
  --color-scrim: var(--fk-scrim);
  --color-pine: var(--fk-pine);
  --color-pine-text: var(--fk-pine-text);
  --color-crimson: var(--fk-crimson);
  --color-crimson-text: var(--fk-crimson-text);
  --color-crimson-ink: var(--fk-crimson-ink);
  --color-frost: var(--fk-frost);
  --color-festive-gold: var(--fk-festive-gold);
  --color-tier-tap-in: var(--fk-tier-tap-in);
  --color-tier-inside-box: var(--fk-tier-inside-box);
  --color-tier-outside-box: var(--fk-tier-outside-box);
  --color-tier-screamer: var(--fk-tier-screamer);
  --color-tier-half-field: var(--fk-tier-half-field);
  --color-rarity-c: var(--fk-rarity-c);
  --color-rarity-r: var(--fk-rarity-r);
  --color-rarity-sr: var(--fk-rarity-sr);
  --color-rarity-ssr: var(--fk-rarity-ssr);
  --color-rarity-ur: var(--fk-rarity-ur);
  --color-clock-safe: var(--fk-clock-safe);
  --color-clock-warning: var(--fk-clock-warning);
  --color-clock-critical: var(--fk-clock-critical);

  /* Fonts (variables injected by next/font, §3.1) */
  --font-display: var(--font-jersey), ui-monospace, monospace;
  --font-sans: var(--font-barlow), ui-sans-serif, system-ui, sans-serif;

  /* Easing (§5.1) */
  --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
  --ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);
  --ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);
}

@theme {
  /* UI text scale (Barlow Semi Condensed) */
  --text-xs: 0.75rem;   --text-xs--line-height: 1rem;
  --text-sm: 0.875rem;  --text-sm--line-height: 1.25rem;
  --text-base: 1rem;    --text-base--line-height: 1.5rem;
  --text-lg: 1.125rem;  --text-lg--line-height: 1.625rem;
  --text-xl: 1.375rem;  --text-xl--line-height: 1.75rem;
  --text-2xl: 1.75rem;  --text-2xl--line-height: 2rem;
  /* Display scale (Jersey 10): integer multiples k of one font pixel = 18.667px; line box = 20px·k */
  --text-display-1: 18.6667px; --text-display-1--line-height: 20px;
  --text-display-2: 37.3333px; --text-display-2--line-height: 40px;
  --text-display-3: 56px;      --text-display-3--line-height: 60px;
  --text-display-4: 74.6667px; --text-display-4--line-height: 80px;
  /* Radii */
  --radius-chip: 2px;
  --radius-control: 6px;
  --radius-panel: 10px;
  /* Breakpoints (§3.3) */
  --breakpoint-sm: 30rem;   /* 480 */
  --breakpoint-md: 48rem;   /* 768 */
  --breakpoint-lg: 64rem;   /* 1024 */
  --breakpoint-xl: 90rem;   /* 1440 */
}

:root {
  --dur-press: 140ms;
  --dur-fast: 160ms;
  --dur-base: 220ms;
  --dur-sheet: 320ms;
  --notch-panel: 6px;
  --notch-chip: 2px;
  --plinth: 3px;
}

body {
  background: var(--fk-bg-base);
  color: var(--fk-text-primary);
  font-family: var(--font-sans);
}
.font-display { -webkit-font-smoothing: none; } /* crisp pixel edges in macOS WebKit/Blink; ignored elsewhere */
.tabular { font-variant-numeric: tabular-nums; }
```

TS domain map (`src/ui/tokens.ts`, sketch):

```ts
import type { GoalTier, SkinRarity } from "@/contracts"; // scaffold barrel (src/contracts/index.ts)

export const GOAL_TIER_COLOR = {
  tap_in: "var(--fk-tier-tap-in)",
  inside_box: "var(--fk-tier-inside-box)",
  outside_box: "var(--fk-tier-outside-box)",
  screamer: "var(--fk-tier-screamer)",
  half_field: "var(--fk-tier-half-field)",
} as const satisfies Record<GoalTier, string>;

export const RARITY_COLOR = {
  C: "var(--fk-rarity-c)", R: "var(--fk-rarity-r)", SR: "var(--fk-rarity-sr)",
  SSR: "var(--fk-rarity-ssr)", UR: "var(--fk-rarity-ur)",
} as const satisfies Record<SkinRarity, string>;

export type CountdownState = "safe" | "warning" | "critical";
export const countdownState = (msLeft: number): CountdownState =>
  msLeft > 10_000 ? "safe" : msLeft > 5_000 ? "warning" : "critical";
```

The Pixi stage reads the **same tier and rarity hex values** from a generated `stagePalette.ts` (numbers, e.g. `0xFF5FC8`). Never call `getComputedStyle` per frame.

---

## 3. Typography & layout grid

### 3.1 Font pairing (`next/font/google`)

| Role | Family | Why | Weights | Verified |
| --- | --- | --- | --- | --- |
| **Display / numerals**: arcade-sports | **Jersey 10** | A pixel athletic block face: reads as "kit number" and "arcade" at once. It has a real pixel grid (cap height = 10 font px) and supports `tnum`, so the same face drives the countdown and scores without jitter. | 400 (single) | Exists, `latin` + `latin-ext`, `tnum` present, diacritics (é, Ø, Ł, Š, ć, ğ) present |
| **UI / prompts / input** | **Barlow Semi Condensed** | Sporty grotesque with high x-height and open apertures. The semi-condensed width fits long player and club names on 360px screens. | 500, 600, 700 | Exists, `latin` + `latin-ext` + `vietnamese`, `tnum` present, same diacritics present |

Two families keep the font payload small. The third role in the brief (tabular score and countdown numerals) is filled by Jersey 10 with `tabular-nums` (display sizes) and Barlow Semi Condensed with `tabular-nums` (small numbers in lists and leaderboards).

```ts
// src/app/fonts.ts
import { Jersey_10, Barlow_Semi_Condensed } from "next/font/google";

export const jersey = Jersey_10({
  weight: "400",
  subsets: ["latin", "latin-ext"],
  variable: "--font-jersey",
  display: "swap",
});

export const barlow = Barlow_Semi_Condensed({
  weight: ["500", "600", "700"],
  subsets: ["latin", "latin-ext"],
  variable: "--font-barlow",
  display: "swap",
});
// <html className={`${jersey.variable} ${barlow.variable}`} data-theme=…>
```

The export names and option types were checked against the scaffold's `next@16.5.1` type definitions (`Jersey_10`: weight `'400'` only; `Barlow_Semi_Condensed`: weights 100–900). The snippet has not been compiled yet.

### 3.2 Type rules

| Use | Face | Size (mobile → desktop) | Notes |
| --- | --- | --- | --- |
| Goal / miss banner | Jersey 10 | display-3 (56px) → display-4 (74.667px) | UPPERCASE, tier colour, on scrim plate, 2px hard shadow `--fk-bg-base` |
| Countdown numeral | Jersey 10 `tabular-nums` | display-2 → display-3; **critical** state steps up one k | Integer k only |
| HUD score | Jersey 10 `tabular-nums` | display-1 (18.667px) → display-2 | |
| Mode chips, rarity codes, tier labels | Jersey 10 | display-1 | UPPERCASE |
| Prompt text | Barlow 600 | `text-lg` (18px) → `text-xl` (22px) | Max 2 lines on mobile; `text-wrap: balance` |
| Prompt constraints (era/season) | Barlow 500 | `text-sm` → `text-base` | `--fk-text-secondary` |
| Answer input | Barlow 600 | **16px minimum** (`text-base`) on every breakpoint | Below 16px, iOS Safari zooms on focus |
| Suggestions | Barlow 500 (name) + 500 `text-sm` (meta) | `text-base` | Matched substring in 700 |
| Body / settings | Barlow 500 | `text-base` | |
| Meta | Barlow 500 | `text-xs` / `text-sm` | Never for gameplay-critical info |

**Pixel-font grid rule.** One Jersey 10 font pixel = font-size × 75/1400. Only sizes where that is an integer number of CSS pixels are allowed: `k × 18.667px`, k ∈ {1, 2, 3, 4}, with line-height `20px × k` (ascent + descent = 20 font px). This lands each glyph pixel on whole device pixels at DPR 1, 2 and 3. Fractional DPRs (e.g. 2.625) soften slightly; accepted. Never scale display text with `transform: scale()` while it is at rest. The press feedback on buttons is the only scaled text, and it lasts 140 ms.

### 3.3 Breakpoints & grid

| Name | Range | Columns | Gutter / margin | Shell |
| --- | --- | --- | --- | --- |
| `base` (phone) | 0–767 | 4 | 12px gutter · 16px side margin (stage is full-bleed) | Stacked; bottom tab bar |
| `md` (tablet portrait) | 768–1023 | 8 | 16 · 24 | Stacked, content max 720px; bottom tab bar |
| `lg` (laptop / tablet landscape) | 1024–1439 | 12 | 24 · 24 | Split: stage column + 360px control panel; top tab bar |
| `xl` (desktop) | ≥1440 | 12 | 24 · 24 | Split: stage column + 420px control panel; max shell 1920px |

Spacing uses Tailwind's 4px scale. HUD heights: 48px (mobile, 40px compact while the keyboard is open) and 64px (desktop top bar, which includes the HUD).

Z-index scale: stage 0 · stage DOM overlays (banner, preview) 10 · HUD 20 · suggestion sheet 30 · nav 40 · modal/sheet 50 · toast 60.

### 3.4 Hybrid shell

```
MOBILE 390×844 (portrait, single thumb)            DESKTOP 1440×900
┌──────────────────────────────┐          ┌──────────────────────────────────────────────────────────┐
│ HUD  CASUAL 3/7  ⚽125 +18  ❄ 🔊│ 48     │ FOOTBALL KRILLION  Play LockerRoom Gacha Leaderboard  🪙 ❄ 🔊│ 64
├──────────────────────────────┤          ├─────────────────────────────────────┬────────────────────┤
│▓▓ STAGE 320×180 ×3 = 320×180 ▓│ 180     │                                     │ CASUAL · 3/7       │
│▓▓  (full-bleed, bezel L/R)   ▓│          │   STAGE 320×180 ×5 (dpr2)           │ Base 125 · +18 bonus│
├──────────────────────────────┤          │   = 800×450 CSS                     │────────────────────│
│ ████████████░░░░  17          │ 8+40    │   bezel fills the rest of column    │ PROMPT (22px)      │
│ Name a striker who scored …   │ ~64     │                                     │ constraints        │
│ Era: 2000–2010 · Premier Lg   │          │                                     │ ███████████░░ 17   │
│ ┌──────────────────────────┐ │          │                                     │ [ Type a name… ]   │
│ │ Type a name…        [Lock]│ │ 52      │                                     │ suggestions ×6     │
│ └──────────────────────────┘ │          │                                     │ [ Lock in ]        │
│ (suggestions sheet grows ↑)  │          └─────────────────────────────────────┴────────────────────┘
├──────────────────────────────┤
│ Play  Locker Room Gacha  Board│ 64+safe  ← hidden during a live match and while the input is focused
└──────────────────────────────┘
```

**Regions**

| Region | Mobile | Desktop | Behaviour |
| --- | --- | --- | --- |
| Top HUD bar | Mode chip · `3/7` + 7-segment progress · score (`Base` + Casual-only `Skin bonus` badge) · Krill Coins (collapses into menu <375px) · theme toggle · sound toggle | Merged into the 64px top bar; match HUD repeats at the head of the control panel | Driven by events (`score_changed`, `prompt_advanced`), not polled per frame |
| Pixel Stadium Viewport | Full-bleed strip, integer-scaled (§4.2), max ≈34% of viewport height | Left column, integer-scaled to the largest whole multiple that fits | Leftover space = stage **bezel** (`--fk-bg-base`, with a 1px `--fk-border-subtle` inner frame). Never stretched. |
| Trivia / Control Panel | Prompt card → countdown bar → input row | Right column (360/420px) | Owns the keyboard focus during a match |
| Navigation | Bottom tab bar: 4 tabs, 64px + `env(safe-area-inset-bottom)` | Top tab bar, centre | Tabs: `Play`, `Locker Room`, `Gacha`, `Leaderboard`. Hidden from kickoff of prompt 1 until `Full time`; replaced by a `Quit match` icon button in the HUD (with confirm sheet). |

**Mobile vertical budget with keyboard open** (390×844, iOS keyboard + accessory bar ≈ 336px, top safe area 47px → ≈ 460px usable):

| Item | Height |
| --- | --- |
| Compact HUD | 40 |
| Stage (×3 at DPR 3) | 180 |
| Prompt card (2 lines @18px + constraints) | 64 |
| Countdown bar (merged into prompt card bottom edge) | 6 |
| Input row | 52 |
| Gaps (3 × 8) | 24 |
| **Total** | **366** → about 94px free |

The suggestion sheet anchors to the **top edge of the input** and grows **upward over the lower stage** (max 4 rows × 44px, scrollable), so the input never moves. The goal animation plays only after lock-in, when the keyboard dismisses and the stage is fully visible again. Use `visualViewport` resize events (not `window.innerHeight`) to compute this.

**Ergonomics**

- Every tap target is ≥44×44 CSS px. Suggestion rows are 44px. The `Lock in` button is 52px tall and sits on the thumb side (right) of the input row.
- Insets: `padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)` on the shell; `viewport-fit=cover` in the viewport meta.
- Focus order during a match: input → suggestions (arrow keys) → `Lock in`. Focus starts on the input when the 25s timer starts and is trapped inside open sheets and modals (`game-ui-ux`).
- Screens form a **stack** (Match → Summary → Share sheet). Only the top screen takes input; closing a sheet returns focus to its trigger.

### 3.5 Component baselines

| Component | Spec |
| --- | --- |
| Primary button | `<button class="btn"><span class="btn-face">`: face fill `--fk-gold`, ink `--fk-gold-ink`, Barlow 700 UPPERCASE 16px, total height 52 (mobile) / 48 (desktop) including the 3px plinth, `--radius-control` (§5.2) |
| Secondary button | Fill `--fk-bg-raised`, 1px `--fk-border-strong`, text `--fk-text-primary` |
| Input | Fill `--fk-bg-raised`, 1px `--fk-border-strong` (4.48/3.86:1 ≥ 3:1), focus = 2px `--fk-focus` ring; correct = emerald edge + check icon; wrong = danger edge + ✕ icon + label |
| Chips (mode / rarity / tier) | Jersey 10 display-1, 2px notch, 1px coloured edge + tinted fill at 14% (`color-mix(in srgb, var(--tier) 14%, var(--fk-bg-raised))`) with text in the full token colour. Contrast computed for every tier/rarity/clock/accent token on its own tint: min 4.70:1 (§2.7). Do not raise the tint above 14% without re-running the check. |
| Panel / card | `--fk-bg-surface`, 1px `--fk-border-subtle`, 6px cabinet notch top-left and bottom-right |
| Countdown bar | 6px tall (mobile) / 8px (desktop), track `--fk-bg-overlay`, fill = state colour; numeral right-aligned |

### 3.6 Cabinet notch utility

```css
.notch-panel {
  clip-path: polygon(var(--notch-panel) 0, 100% 0, 100% calc(100% - var(--notch-panel)),
                     calc(100% - var(--notch-panel)) 100%, 0 100%, 0 var(--notch-panel));
}
```

Because `clip-path` clips `outline`, focus rings on notched elements are drawn on an unclipped wrapper.

---

## 4. 64-bit / hi-bit pixel art stadium stage (PixiJS v8)

### 4.1 Style target

Modern hi-bit: crisp pixel edges, figures readable by silhouette at 1×, kit colours and numbers legible, **hue-shifted multi-tone ramps** (shadows cool, highlights warm), **banded shading with 4×4 Bayer dither only in thin strips where bands meet**, volumetric floodlight cones, light pools and a dewy turf reflection. It is **not** blocky 8-bit: no 2-colour sprites, no 8×8 tiles as the visual unit, no pure-black outlines on world art.

Engine stance. The stage runs on **PixiJS v8 with pre-built, packed sprite textures** (`codixel` pipeline: reference → pixelate → rig → pack). From `pixelcore` we adopt the composition laws: depth planes, ramps and a palette budget, emissive accents that are few and real, clusters not speckle, whole-pixel held-step motion, deterministic seeded variation. We do **not** adopt pixelcore's own WebGL engine or its "no sprite sheets / computed light only" law, because the PRD fixes PixiJS + a modular sprite rig. Light on sprites is therefore **baked into hue-shifted ramps** (single key direction, §4.6), and only the floodlight cones, light pools and FX are separate additive layers.

### 4.2 Logical resolution: **320×180** (16:9)

**Decision: 320×180 logical pixels, integer scale only.** The alternatives were 384×216 and 480×270 (the value currently hard-coded in the scaffold's `DEFAULT_STAGE_VIEWPORT_CONFIG`, `src/contracts/stage.ts`). The fit table below decided it: N = largest whole number with 320·N ≤ available device px width and 180·N ≤ available device px height.

| Viewport @ DPR | Stage box (CSS) | **320×180**: N → CSS size (width used) | 384×216 | 480×270 |
| --- | --- | --- | --- | --- |
| 360×780 Android @3 | 360×265 | ×3 → 320×180 (89%) | ×2 → 256×144 (71%) | ×2 → 320×180 (89%) |
| 360×800 Android @2 | 360×272 | ×2 → 320×180 (89%) | ×1 → 192×108 (53%) | ×1 → 240×135 (67%) |
| 390×844 iPhone @3 | 390×287 | ×3 → 320×180 (82%) | ×3 → 384×216 (98%) | ×2 → 320×180 (82%) |
| 412×915 Pixel @2.625 | 412×311 | ×3 → 365.7×205.7 (89%) | ×2 → 292.6×164.6 (71%) | ×2 → 365.7×205.7 (89%) |
| 430×932 iPhone Max @3 | 430×317 | ×4 → 426.7×240 (99%) | ×3 → 384×216 (89%) | ×2 → 320×180 (74%) |
| 768×1024 iPad @2 | 720×461 | ×4 → 640×360 (89%) | ×3 → 576×324 (80%) | ×3 → 720×405 (100%) |
| 1024×768 iPad landscape @2 | 592×656 | ×3 → 480×270 (81%) | ×3 → 576×324 (97%) | ×2 → 480×270 (81%) |
| 1280×720 laptop @1 | 848×608 | ×2 → 640×360 (75%) | ×2 → 768×432 (91%) | ×1 → 480×270 (57%) |
| 1366×768 laptop @1 | 934×656 | ×2 → 640×360 (69%) | ×2 → 768×432 (82%) | ×1 → 480×270 (51%) |
| 1440×900 MacBook @2 | 948×788 | ×5 → 800×450 (84%) | ×4 → 768×432 (81%) | ×3 → 720×405 (76%) |
| 1920×1080 @1 | 1428×968 | ×4 → 1280×720 (90%) | ×3 → 1152×648 (81%) | ×2 → 960×540 (67%) |
| 2560×1440 @1 | 2068×1328 | ×6 → 1920×1080 (93%) | ×5 → 1920×1080 (93%) | ×4 → 1920×1080 (93%) |

(Stage box used **only to choose N**: full viewport width × 34% of the *layout* viewport height on phones; min(vw − 48, 720) × 45% on tablet portrait; vw − 72 − panel × (vh − 112) on split layouts.)

Why 320×180:

1. **Mobile is the primary platform** (single-thumb). 320 fills ≥82% of the width on every phone tested, including 360px Androids, where 384 drops to 53–71%. That is a tiny stage on the most common Android width.
2. **Exact multiples of common panels.** 1080p = ×6, 1440p = ×8, 4K = ×12, 720p = ×4.
3. **Vertical economy.** 180 CSS px at ×3 leaves room for prompt, input and suggestions with the keyboard open (§3.4). At 216 the budget overflows.
4. **Readability holds.** A 44px-tall figure is 24% of frame height, enough for a 3.5-head hi-bit body with a readable face or mascot head, a 2-digit back number (3×5 px digits) and kit colour blocks. 320×180 is also a proven native size for modern hi-bit platformers.
5. The trade-off is that 384 fills 1280/1366 laptops better (91% vs 75%). Desktop has spare space anyway, which the bezel absorbs.
6. **Against 480×270:** on DPR 3 phones it renders at the same CSS size as 320×180 (×2 vs ×3), but it falls to 67% on 360px DPR 2 Androids and to 51–67% on DPR 1 laptops and 1080p monitors. It also makes the 64×64 actor cell 16% of frame height instead of 24% (smaller, less readable figures for the same art) and raises the pixel area every goal animation must fill by 2.25×, across 18 animations × every skin. **The scaffold's 480×270 default must change to 320×180** (`maxDevicePixelRatio` also becomes irrelevant under the CSS-upscale method in §4.3).

**Stage box sizing.** The 34% / 45% figures are caps used to pick N, not the wrapper's height. The stage wrapper **hugs** `180·N/DPR` CSS px (plus the bezel), so no vertical bezel is wasted on phones. N is computed from the **layout viewport** (`100svh` / `ResizeObserver` on the shell), never from `visualViewport`, and it is **frozen while the answer input is focused**. Otherwise, opening the soft keyboard could drop the stage from ×3 to ×2 mid-prompt.

**Fallback policy: integer only, never fractional.** When the box leaves leftover space, it becomes the themed bezel. There is no sharp-bilinear or fractional mode, because F02 requires zero blur. If a box is under 320 device px (not realistic for supported devices), render ×1 and allow page scroll.

**PB04+ option (not PB01).** Horizontal "expand": logical width may grow to 384 while height stays 180, revealing more stands at the sides. All gameplay stays inside the 320×180 **safe core**.

### 4.3 Renderer setup & integer scaling (PB01)

The canvas back buffer is **exactly 320×180** (`resolution: 1`). The browser upscales the element with `image-rendering: pixelated`, so every art pixel is a perfect N×N device-pixel block, and no sub-logical-pixel position can ever be drawn.

```ts
import { Application, TextureSource } from "pixi.js";

TextureSource.defaultOptions.scaleMode = "nearest"; // before any texture loads

const app = new Application();
await app.init({
  width: 320,
  height: 180,
  resolution: 1,        // back buffer = logical size
  autoDensity: false,   // CSS size is set by our integer-fit code, not by Pixi
  antialias: false,
  roundPixels: true,
  background: "#070B14", // theme bg-base; swapped on theme change
  preference: "webgl",   // WebGL2 baseline; WebGPU evaluated in PB16
});
// Text inside the stage: new Text({ text, style, textureStyle: { scaleMode: "nearest" } }) — prefer bitmap pixel fonts.
```

```css
.stage-canvas { image-rendering: pixelated; display: block; }
```

```ts
// Integer fit, in device pixels. Re-run on shell ResizeObserver + DPR change (matchMedia `(resolution: Xdppx)`).
// Do NOT re-run on visualViewport resize, and skip while the answer input is focused (keyboard open).
function fitStage(canvas: HTMLCanvasElement, box: DOMRect, dpr = window.devicePixelRatio) {
  const n = Math.max(1, Math.min(Math.floor((box.width * dpr) / 320), Math.floor((box.height * dpr) / 180)));
  const devW = 320 * n, devH = 180 * n;
  canvas.style.width = `${devW / dpr}px`;
  canvas.style.height = `${devH / dpr}px`;
  // Snap the offset to whole device pixels so N×N blocks align with the physical grid.
  canvas.style.marginLeft = `${Math.round((box.width * dpr - devW) / 2) / dpr}px`;
  canvas.style.marginTop = `${Math.round((box.height * dpr - devH) / 2) / dpr}px`;
  return n;
}
```

Rules:

- All display-object positions are **integers** in logical px. Motion is computed in floats but **rounded before assignment** (`roundPixels` is a safety net, not the method).
- **No `scale` other than 1 or −1** (mirror) on any art sprite. Sizes change through drawn frames, never through scaling (no mixels).
- No rotation of pixel sprites except 90° steps. Spinning balls use drawn rotation frames.
- Each texture is loaded with `"nearest"` sampling (global default above; for assets loaded before that line runs, set `texture.source.scaleMode = "nearest"` on the result, per the `pixijs` skill).
- Filters on the stage (if any, e.g. a PB14 bloom) render at the logical resolution only.

### 4.4 World, camera & stage composition

**View.** An elevated sideline 3/4 broadcast angle, attacking left → right. Ground depth is expressed by **y** (lower = nearer the camera). Mowing stripes run vertically (perpendicular to the touchline) as orthographic columns, so they never converge. The goal is seen obliquely, with the front post nearer the camera and the back post offset up-right by the goal depth.

**World.** 960×180 logical px = attacking half (halfway line at world x = 96, goal line at world x = 896). The default camera shows world x 640–960 (final third + goal). The *Half Field Shot* camera pans from x = 0 to 640 in **whole-pixel steps** (`camera-systems`, `game-feel` in PB04).

**Default frame bands (320×180, camera at 640):**

| Band | y range | Share | Plane |
| --- | --- | --- | --- |
| Night sky (+ aurora in Winter) | 0–43 | 24% | P0 |
| Floodlight towers, roof edge | 0–60 (towers at x 8–20 and 300–312) | n/a | P1 |
| Stands + crowd (upper 44–67, lower 68–83) | 44–83 | 22% | P2 |
| Perimeter LED boards | 84–95 | 7% | P3 |
| Pitch (far touchline at y 100) | 96–179 | 47% | P4/P5 |

**Key positions (default frame, logical px):**

| Object | Position / size |
| --- | --- |
| Goal frame | Front post base (262, 150); crossbar height 52px; goal depth offset (+14, −10) to back post; net between posts as 1px mesh, every 3px |
| Goalkeeper | Feet anchor at (264, 150), facing left (toward striker) |
| Striker | Feet anchor at (150, 158), facing right |
| Ball (at rest) | 6×6 px, centre at (160, 156) |
| Penalty spot / box line | Spot at (214, 152); box front edge as a 1px chalk line at x ≈ 196 (camera-dependent) |

Stylized proportions: figure 44px stands against a 52px crossbar (≈1.18:1, against roughly 1.36:1 in real life). The goal is compressed slightly so it, the keeper and the striker fit one frame at 1×.

### 4.5 Planes (z-order, parallax, value range)

| Plane | Content | Parallax (× camera x) | Value range | Notes |
| --- | --- | --- | --- | --- |
| P0 Sky | Sky ramp bands, ≤20 lone star px, aurora (Winter) | 0.0 | darkest darks live here | Fixed; never scrolls |
| P1 Towers & roof | Floodlight towers, lamp heads (emissive), stand roof silhouette | 0.25 | dark + emissive accents | Lamp heads are the only emissive pixels outside FX |
| P2 Stands & crowd | Concrete tiers, seeded crowd clusters | 0.5 | low–mid | 70% calm / 30% detail; no stamped repeats |
| P3 LED boards | 12px boards, casing + scrolling pixel text | 0.85 | mid + emissive text | Text scrolls 1px every 2 ticks (30 px/s) |
| P4 Pitch ground | Turf stripes, chalk lines, light pools, contact shadows, reflections | 1.0 | mid–high | Lightest non-emissive values (lit turf) |
| P5 Actors | Goal back net → keeper / striker / ball (y-sorted) → goal front post | 1.0 | full ramps | y-sort by feet anchor |
| P6 Light | Floodlight cones (`blendMode = "add"`) | 0.5 | additive | Banded textures (§4.6) |
| P7 Near FX | Sparks, confetti, near snow, impact frames | 1.0 | full | Pixel-snapped |

Each plane's x offset = `Math.round(cameraX × parallax)`. Planes move rigidly, never per-sprite, so the layers stay aligned during pans.

### 4.6 Lighting, dither & reflection rules

- **Key light.** The dominant floodlight is the **upper-left tower** (camera-left, high). All sprite ramps are placed for that direction: lit side top-left, shadow bottom-right. A **1px rim** in the ramp's second-lightest step is baked on the right edge of characters for the opposite tower (`codixel` `P.rimLight` before `P.selout`).
- **Outlines.** Characters use **selective outlines** (`P.selout`): lit side = mid ramp step, shadow side = darkest ramp step. Never pure black. World art (stands, pitch) has no outlines.
- **Floodlight cones.** Each tower emits 2 cones, drawn as pre-baked textures with **3 bands** (floodlight ramp steps 1–3) at alpha 0.16 under `blendMode = "add"`. Band edges use a 2px Bayer strip. No smooth alpha gradients.
- **Light pools.** Under each cone, turf stripes shift **+1 ramp step** inside a dithered ellipse (2px Bayer edge). This is baked into the pitch texture, not computed live.
- **Bayer 4×4** threshold matrix (÷16): `[[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]]`. Allowed only in ≤2px strips at band boundaries (sky bands, cone edges, aurora edges, snow → turf transitions). Never across wide flat areas (`codixel` §3: wide-field dither reads as dotted rows).
- **Contact shadows.** Every actor has a 2px-tall flat ellipse in turf step 0, under the feet, 1px wider than the stance. It shrinks by 2px per 8px of jump height (drawn frames, no scaling).
- **Wet-turf reflection (Night only).** A vertically flipped copy of the actor's silhouette, max 10px tall, rendered as a **row-alternating mask** (every other row) in turf step +1. It is pixel-honest and needs no alpha. It is disabled in Winter (snow) and when Reduce motion is on (cosmetic only).
- **Emissive accents.** Lamp heads, LED text, fairy lights and FX cores. Each must have something to land on (a cone, a pool, a board glow strip). They are few and small (`pixelcore` law 8).

### 4.7 Character sprite & modular rig spec

| Property | Spec |
| --- | --- |
| Frame cell | **64×64** px for all stage actors (headroom for jumps, bicycle kicks and arms) |
| Figure height | **44px** standing (head 13 · torso 13 · legs 18 ≈ 3.5 heads); mascot heads may be up to 16px |
| Anchor | Feet centre at cell px **(32, 60)** → Pixi `anchor.set(0.5, 0.9375)` |
| Texel density | 1 art px = 1 stage px. No per-skin scaling. Big mascots are drawn bigger, never scaled. |
| Facing | Drawn: E (right), SE (3/4 front), NE (3/4 back), S (front), N (back). W/SW/NW are mirrors (`scale.x = −1`), which is why **jersey numbers are a separate layer** (mirrored digits would read backwards). |
| Frame rate | Animation runs in **held steps**: 12 fps (each frame held 5 ticks at 60 Hz). Impact frames may hold 2–4 extra ticks (freeze-frame, `game-feel`). |
| Showcase cell | Locker Room / Gacha reveal may use a separately drawn **96×128** hero portrait (PRD §3.1 upper bound) in its own canvas. It is never mixed into the 320×180 stage. |

**Modular layers** (PB01 defines the contract; PB06 implements the full rig):

| Layer | z (within actor) | Cell | Content | Attach |
| --- | :---: | --- | --- | --- |
| `body` | 0 | 64×64 | Shared animated base: limbs, torso, kit with **palette-swap slots** (`kit_primary` ×5, `kit_secondary` ×3, `shorts` ×4, `socks` ×3, `skin` ×4, `boots` ×3) | Root (anchor 32,60) |
| `jersey_number` | 1 | 9×7 per digit pair | Two 3×5 px digits + 1px gap, in `jersey_number_ink` (or dark ink on light kits); front (chest, 1 digit pair at 50% visibility: 2×3 px digits) and back variants | Per-frame `numberBack {x,y,visible}` / `numberFront {x,y,visible}` |
| `head_mascot` | 2 | 24×24 | Human head, generic animal, club entity or mascot head; one frame per facing (5) × expression (neutral, effort, celebrate) | Per-frame `neck {x,y}` + `facing`; head bob ±1px max |
| `fx` | 3 | 64×64 (or socket-relative) | Boot trails, aura, tier FX, UR seasonal FX | Per-frame sockets: `footL`, `footR`, `head`, `ball`, `chest` |

Per-frame metadata (JSON beside the packed sheet):

```json
{ "frame": "strike_curler_04", "duration": 5,
  "neck": { "x": 31, "y": 25 }, "facing": "se",
  "numberBack": { "x": 28, "y": 31, "visible": false },
  "numberFront": { "x": 30, "y": 30, "visible": true },
  "sockets": { "footR": { "x": 38, "y": 59 }, "ball": { "x": 41, "y": 58 } } }
```

Rules: layers share one ramp set per skin, so no colour from outside the skin's palette may appear. Seams between `body` and `head_mascot` overlap by 1px (`codixel` `joint`) so no gap opens in any frame. Check with `P.edgeCheck` (no nubs, strips or holes) and `P.colorCount` (no colour over 50% of a sprite).

**Readability floor at 1×:** silhouette identifiable at 44px. Ball ≥6×6 px at rest (5×5 / 4×4 drawn frames only for a distant lob). Every actor moves ≥2px per motion step (`pixelcore` law 10).

### 4.8 Hex ramps: PB01 starter stadium (Theme A)

Generated with `codixel` `P.hueRamp` (n steps, shadow → highlight). The hue column shows the drift. Labels marked **placeholder** are generic stand-ins until PB07 skins exist.

| Ramp | n | Shadow → midtone → highlight | Hue drift |
| --- | :---: | --- | --- |
| `night_sky` | 5 | `#08080F` → `#0E0E22` → `#131A36` → `#1D2C45` → `#294052` | 240°→240°→228°→218°→206° |
| `floodlight_beam` (emissive, additive) | 5 | `#B7701F` → `#ECA82C` → `#FBD65D` → `#F7EDA3` → `#FAFAE0` | 32°→39°→46°→53°→60° |
| `stand_concrete` | 5 | `#0F0F15` → `#1F1F2D` → `#2D2E46` → `#3F485C` → `#526370` | 240°→240°→238°→221°→206° |
| `crowd_cool` | 4 | `#191925` → `#2C344B` → `#415D70` → `#5E898C` | 240°→225°→204°→184° |
| `crowd_home_coral` (also Krill icon) | 4 | `#481E2E` → `#84262C` → `#B85736` → `#C29E70` | 337°→356°→15°→34° |
| `board_casing` | 3 | `#0D0D11` → `#1D202B` → `#31393F` | 240°→227°→206° |
| `led_board_off` | 2 | `#15161E` → `#262D35` | 233°→212° |
| `turf` (stripes alternate steps 2/3, pools +1) | 6 | `#102320` → `#1A4231` → `#206437` → `#2A8331` → `#4D9A3D` → `#79AD52` | 171°→155°→140°→125°→110°→94° |
| `pitch_line_chalk` | 3 | `#93A993` → `#C7CDBC` → `#EDEDE8` | 120°→81°→60° |
| `goal_frame_white` | 4 | `#5D5D79` → `#8A95A8` → `#BFCCCF` → `#F3F6F5` | 240°→218°→191°→160° |
| `goal_net` | 3 | `#7B7D8E` → `#A4ACB7` → `#D3D8D9` | 234°→215°→190° |
| `keeper_kit_teal` | 5 | `#121F2B` → `#1E505D` → `#239589` → `#3CB987` → `#70C289` | 209°→192°→174°→156°→138° |
| `keeper_gloves` | 3 | `#88372B` → `#E7A22A` → `#DDDD92` | 8°→38°→60° |
| `striker_kit_coral` (placeholder home kit) | 5 | `#3C1628` → `#741E2D` → `#B42C1D` → `#CF7842` → `#D1B680` | 332°→350°→6°→23°→40° |
| `striker_shorts_navy` | 4 | `#0E0E1A` → `#1B1E3E` → `#293A5F` → `#415E77` | 240°→235°→221°→208° |
| `jersey_number_ink` | 3 | `#BFAEA6` → `#DFDCCA` → `#F9F9F6` | 19°→51°→60° |
| `skin_tone_a` (placeholder) | 4 | `#8E4D48` → `#BF785B` → `#D2B08C` → `#E0D8C2` | 4°→17°→31°→44° |
| `skin_tone_b` (placeholder) | 4 | `#56302F` → `#874E3A` → `#B27D4D` → `#BAA982` | 2°→16°→29°→42° |
| `skin_tone_c` (placeholder) | 4 | `#261718` → `#4B2D25` → `#6D4F36` → `#867651` | 356°→13°→27°→42° |
| `hair_dark` | 3 | `#120D0D` → `#30241D` → `#474533` | 0°→22°→54° |
| `boots_dark` | 3 | `#0B0B0E` → `#1F222D` → `#384047` | 240°→227°→208° |
| `ball_classic` | 4 | `#58586A` → `#858C9E` → `#BBC5C9` → `#F1F3F3` | 240°→223°→197°→180° |

Stage readability checks (computed luminance contrast; hue contrast adds to these):

| Pair | Ratio | Rule applied |
| --- | --- | --- |
| Jersey number ink `#F9F9F6` on coral kit `#B42C1D` | 6.00 | Light numbers on dark/saturated kits |
| Number ink on keeper teal `#239589` | 3.47 | ≥3:1 for large graphics; passes |
| Classic ball mid `#BBC5C9` on turf mid `#2A8331` | 2.72 | Ball always shows its `#F1F3F3` highlight and `#58586A` shadow step, so the silhouette reads by both ends of its ramp |
| Keeper teal vs striker coral (mid steps) | 1.73 | Low luminance difference, so the two read by **hue opposition** (teal vs coral) plus silhouette: gold gloves and long sleeves on the keeper |

### 4.9 Christmas overrides (Theme B, PB01 preview + PB14 full)

| Ramp | n | Shadow → highlight | Hue drift | Use |
| --- | :---: | --- | --- | --- |
| `xmas_night_sky` | 5 | `#07070E` → `#0C111F` → `#111F32` → `#1A3240` → `#24454C` | 240°→224°→215°→202°→191° | Replaces `night_sky` |
| `xmas_aurora_green` | 5 | `#133134` → `#1B6A5E` → `#1BA76F` → `#34CB69` → `#71CB7A` | 185°→171°→156°→141°→126° | Aurora curtain, P0 y 4–36 |
| `xmas_aurora_violet_tail` | 3 | `#2A1A37` → `#762682` → `#AD529B` | 273°→292°→312° | Curtain top fringe |
| `xmas_snow_pitch` | 6 | `#454A72` → `#566C9F` → `#7599BD` → `#9EC2D1` → `#CAE0E2` → `#F2F7F7` | 233°→222°→210°→198°→185°→180° | Pitch: stripes alternate steps 3/4; pools +1; turf steps 1–2 peek through in the goalmouth and footprints |
| `xmas_hivis_ball` | 5 | `#63100D` → `#9C2B0C` → `#DB5B06` → `#EE9D2A` → `#EACB66` | 2°→13°→24°→35°→46° | Replaces `ball_classic` |
| `xmas_candy_crimson` | 4 | `#4D1931` → `#8D1A36` → `#C32427` → `#CA735E` | 332°→345°→359°→12° | Candy-cane stripes on posts and crossbar: 3px diagonal (45°) bands alternating with `goal_frame_white` |
| `xmas_pine_tree` | 4 | `#0C1818` → `#1A4235` → `#296B3F` → `#458745` | 180°→161°→140°→120° | Pixel Christmas trees at stand corners (P2) |
| `xmas_fairy_gold` (emissive) | 2 | `#FAAC38` → `#FDF4B9` | 36°→52° | Bulb core ↔ lit |
| `xmas_fairy_crimson` (emissive) | 2 | `#F91F52` → `#FC9F9C` | 346°→2° | |
| `xmas_fairy_pine` (emissive) | 2 | `#13EC78` → `#97F7AA` | 148°→132° | |
| `xmas_fairy_frost` (emissive) | 2 | `#47B2F5` → `#C5F6FC` | 203°→187° | |
| `xmas_snowflake` (far → near) | 3 | `#878FAB` → `#B9CCDA` → `#F9FBFB` | 227°→205°→180° | Falling snow by depth |

Why a hi-vis ball: the classic white ball against snow is **1.28:1** (computed), which is unreadable. The hi-vis orange mid step on snow is 2.0–3.5:1, and its 1px shadow-step edge (`#9C2B0C`) reaches **5.52:1**, so the ball always carries a selout edge in Winter. Orange against blue-white snow also gives strong hue opposition.

**Fairy lights.** 1px bulbs every 6px along the stand roof edge (P1) and board tops (P3), in the fixed colour order gold → crimson → pine → frost. Twinkle is a **2-state held swap** (core ↔ lit). Each bulb changes at most once per 600ms, with seeded phase. No drawn halos: a glow, if any, comes from an optional bloom pass decided in PB14.

**Falling pixel snow.** Three depth layers sharing **one wind** (a single slow sine, period 6s, amplitude 6px, applied to all layers scaled by depth):

| Layer | Size | Colour | Fall speed | Count | Reduce motion |
| --- | --- | --- | --- | --- | --- |
| Far (P0/P2) | 1×1 | `#878FAB` | 8 px/s | 60 | 15 |
| Mid (P4) | 1×1 | `#B9CCDA` | 14 px/s | 40 | 10 |
| Near (P7) | 2×2 | `#F9FBFB` | 24 px/s | 16 | 0 |

Positions are accumulated in floats and rounded on assignment. Flakes respawn with seeded rng (never `Math.random`, so goal replays stay deterministic).

**Night aurora.** The curtain columns shift 1px every 250ms (held). Bayer strips sit only on its top and bottom edges. It brightens one ramp step during a *Half Field Shot* (PRD §7).

### 4.10 Palette budget

Theme A starter stadium: **86 colours** across the ramps in §4.8. Theme B overrides add **43** (129 total), well under `pixelcore`'s 256-colour ceiling. Reserve ≥100 colours for skins and goal FX. Tier FX reuse the tier hex values from §2.4 (5 colours), so the UI and the stage share one heat language. Any new ramp must be generated with `P.hueRamp` / `P.hueRampFrom` and added here.

### 4.11 Banned on the stage

Non-integer scaling, sprite `scale` ≠ ±1, free rotation of pixel sprites, `linear` sampling, smooth alpha gradients, full-area dither, pure-black world outlines, sub-pixel motion, per-sprite private sine wobbles (use the shared wind/crowd drivers), stamped identical crowd clusters, `Math.random` in anything replayable, official club crests and wordmarks, sponsor marks.

### 4.12 PB01 stage acceptance (must be checked in a real browser)

1. Canvas back buffer reads 320×180; CSS size equals 320·N/DPR at the 12 viewports in §4.2 (Chrome DevTools device mode + one real phone).
2. Screenshot at 4× zoom shows uniform N×N pixel blocks: no blur, no mixels, no half-pixel seams. The `fitStage` offset rounding is relative to the stage box. Where `ResizeObserver` reports `devicePixelContentBoxSize`, compare it with `320·N × 180·N` to confirm exact device-pixel alignment (untested claim until this check runs).
3. Focusing the answer input on a phone (keyboard open) does not change N.
4. Starter stadium renders planes P0–P6 with the ramps in §4.8. The theme toggle swaps to §4.9 without reloading the page.
5. 60 FPS sustained for 30s on a mid-range phone with Winter snow enabled (`app.ticker.FPS` sampled; record the device and the numbers).
6. Reduce motion (§5.4) is honoured by the stage.

---

## 5. Micro-interaction & motion spec

### 5.1 Easing & duration tokens

| Token | Value | Use |
| --- | --- | --- |
| `--ease-out` | `cubic-bezier(0.23, 1, 0.32, 1)` | Enter/exit, press release, popovers, banners |
| `--ease-in-out` | `cubic-bezier(0.77, 0, 0.175, 1)` | On-screen movement (tab indicator, sheet resize) |
| `--ease-drawer` | `cubic-bezier(0.32, 0.72, 0, 1)` | Bottom sheets (settings, share, quit confirm) |
| `linear` | n/a | Countdown bar, progress fills, constant motion only |
| `--dur-press` | 140ms | Button / chip press |
| `--dur-fast` | 160ms | Hover colour, tooltip, suggestion sheet open |
| `--dur-base` | 220ms | Popovers, toasts, chip state changes |
| `--dur-sheet` | 320ms | Sheets and modals (exit: 200ms) |

`ease-in` is never used for UI. Every UI transition is ≤300ms, except celebratory moments (goal banner, gacha reveal), which are rare and allowed to be longer (`emil-design-eng` frequency rule).

### 5.2 Interaction states

```css
.btn {                    /* the <button>: hit area + static plinth; never transformed */
  position: relative;
  padding-bottom: var(--plinth);
  border-radius: var(--radius-control);
  background: color-mix(in srgb, var(--fk-bg-base) 60%, transparent); /* the plinth shows below the face */
}
.btn-face {               /* inner <span>: the coloured face that sinks */
  display: flex; align-items: center; justify-content: center;
  border-radius: inherit;
  transform: translateY(0);
  transition: transform var(--dur-press) var(--ease-out), background-color var(--dur-fast) ease;
}
.btn:active .btn-face { transform: translateY(var(--plinth)) scale(0.98); }   /* sinks onto the plinth */

@media (hover: hover) and (pointer: fine) {
  .btn-primary:hover .btn-face { background-color: color-mix(in srgb, var(--fk-gold) 88%, white); }
  .row:hover { background-color: var(--fk-bg-overlay); }
}

:focus-visible {
  outline: 2px solid var(--fk-focus);
  outline-offset: 2px;    /* the gap shows the surface, so the ring stays ≥10:1 even on gold buttons */
}
```

| Element | Hover (fine pointer only) | Press | Focus | Disabled |
| --- | --- | --- | --- | --- |
| Primary button | Face lightens 12% | Face `translateY(3px) scale(0.98)`, 140ms; plinth stays | 2px focus ring + 2px offset (on the `<button>`) | Face `--fk-bg-raised`, text `--fk-text-muted` (5.93:1 Night / 6.49:1 Winter), no plinth, no press |
| Tab (nav) | Text → primary | `scale(0.97)` | Ring | n/a |
| Suggestion row | Overlay fill | Overlay fill + `scale(0.99)` | Highlighted row = overlay fill + 2px gold left bar (keyboard **and** pointer share one "active" style) | n/a |
| Chip / toggle | Edge → strong | `scale(0.97)` | Ring | n/a |

Hover never moves layout or uses transforms on touch devices (`@media (hover: hover) and (pointer: fine)` gate).

### 5.3 Gameplay motion

| Moment | Spec |
| --- | --- |
| Preview → kickoff | The prompt card is already visible. At kickoff the countdown bar appears instantly (no animation), and focus moves to the input. Keyboard-driven, so not animated (`emil-design-eng`). |
| Countdown bar | `transform: scaleX()` with `transform-origin: left`, one `linear` transition per prompt, set from the **server deadline** (`transition-duration = deadline − now`). Re-synced on visibility change. The numeral updates once per second from `deadline − performance.now()`, with `tabular-nums`. |
| Countdown state change | Colour swaps instantly at 10s and 5s (no tween; the state change is the message). Critical adds the hazard stripe and the numeral size step. |
| Autocomplete | Suggestion sheet opens with opacity + `translateY(4px → 0)`, 160ms `--ease-out`, **only on the first open** per prompt. Arrow-key navigation and filtering re-renders are **not animated**. |
| Lock-in | Button press state → input locks (`Locked in`) → 0ms swap. Server verdict arrives → correct: emerald edge; wrong: danger edge + `SAVED!` path. |
| Goal banner (DOM over stage) | Plate + label enter with `opacity 0 → 1` and `scale(0.94 → 1)`, 220ms `--ease-out`, `transform-origin: center`. Points count up over 400ms (`tabular-nums`, steps of the tier value). Exit 160ms opacity only. Timed with the stage impact frame (PB04 choreography). Never scales from 0. |
| Summary card stagger | 7 goal rows stagger 40ms each, 220ms `--ease-out` (opacity + `translateY(8px)`). Interaction is never blocked during the stagger. |
| Sheets | `translateY(100%) → 0`, 320ms `--ease-drawer`; exit 200ms. Swipe-to-dismiss by velocity (> 0.11 px/ms) or distance. |
| Theme toggle | Colour tokens swap instantly. The stage cross-cuts on its next frame. No full-page crossfade. |
| Stage (PB04 reference) | Screen shake: integer px, max ±3px (Screamer), ±4px (Half Field), 200–350ms decay. Impact freeze 2–4 ticks. Half Field camera pan in whole px with `--ease-in-out`-shaped sampling. |

**Flash safety (always on, WCAG 2.3.1).** No stage or UI effect may flash more than **3 times per second**. Full-screen flashes (fireworks, meteor strike, LED board pulses) are capped at 2 per second and cover <25% of the stage area per flash.

### 5.4 Reduced motion (CSS + stage)

Source of truth: in-app setting `Reduce motion: System | On | Off` (default `System`). `On` writes `<html data-motion="reduce">`, `Off` writes `data-motion="full"`, and `System` leaves the attribute absent so the media query decides (the server cannot know the OS setting). The client resolves the same rule with `matchMedia` and passes a boolean to the Pixi stage (`SET_REDUCED_MOTION` in `src/contracts/stage.ts`).

```css
@media (prefers-reduced-motion: reduce) {
  :root:not([data-motion="full"]) .btn:active .btn-face,
  :root:not([data-motion="full"]) .motion-move { transform: none; }
}
:root[data-motion="reduce"] .btn:active .btn-face,
:root[data-motion="reduce"] .motion-move { transform: none; }
/* .motion-move components keep their opacity/colour transitions only */
```

| Surface | Full | Reduced |
| --- | --- | --- |
| Buttons | Press translate + scale | Colour/opacity feedback only (fill darkens 8% on `:active`) |
| Banners, sheets, popovers | Scale/translate + opacity | Opacity only (≤200ms) |
| Summary stagger | 40ms translate stagger | All rows fade together |
| Countdown bar | Linear scaleX | Unchanged. It is information, not decoration, and moves slowly. |
| Stage: screen shake | On | **Off** |
| Stage: camera pan (Half Field) | Whole-px pan | **Cut**: 2-frame hold on the start framing, then a hard cut to the goal framing |
| Stage: slow-mo net bulge | On | Kept, shortened 50% |
| Stage: snow / crowd bob / LED scroll | Full | Snow counts per §4.9; crowd bob off; LED text static |
| Stage: fireworks / meteor / aurora pulse | Full (flash-capped) | Replaced by a static tier-coloured burst sprite held 600ms; no flashes |
| Wet reflections | On | Off |

Reduced motion means **fewer and gentler** animations, not none: opacity and colour feedback that aid comprehension stay.

---

## 6. PB01 implementation checklist (design side)

1. `src/app/fonts.ts` with `Jersey_10` + `Barlow_Semi_Condensed` (§3.1). Run `pnpm typecheck` to confirm the snippet compiles.
2. `src/app/globals.css` from §2.8. `layout.tsx` sets `data-theme` from the `fk_theme` cookie (December default = `christmas`) and `data-motion` (only when the player chose On/Off).
3. `src/ui/tokens.ts` domain maps (§2.8) and `src/stage/stagePalette.ts` (numeric hex from §4.8/§4.9).
4. `StageViewport` client component: Pixi v8 init per §4.3, `fitStage` on shell ResizeObserver + DPR change (frozen while the input is focused), destroy on unmount (React StrictMode-safe). Update `DEFAULT_STAGE_VIEWPORT_CONFIG` to 320×180.
5. Starter stadium: planes P0–P6 drawn from the ramps (no skins yet; keeper and striker use placeholder kits).
6. Browser verification per §4.12. Record results honestly in `.agent/sessionHandoff.md`.

## 7. Open items (not decided here)

- Final product name and wordmark (PRD §11.1). `FOOTBALL KRILLION` is a working title.
- Optional bloom pass for fairy lights and emissives (PB14; mobile performance budget first).
- Horizontal stage "expand" to 384 width (PB04 option, §4.2).
- Real skin palettes (PB07). The skin ramps here are placeholders.
- Versions present in the scaffold when this was written: `next` 16.5.1, `pixi.js` 8.23.0, `tailwindcss` 4.3.5. `package.json` stays the source of truth; re-check the API names here if any of these change major version.

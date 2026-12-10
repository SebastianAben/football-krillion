# PB02 Match UI Spec: Shell, 7-Prompt Match Flow & Choreography

| Attribute | Value |
| --- | --- |
| Scope | `PB02`: Play lobby, active-match HUD, 3 s preview, 25 s answering, smart autocomplete, post-answer reveal, Full time summary, share, report, secondary-tab previews |
| Status | Draft v1.0 (10 December 2026). Developer-ready. **Extends** `docs/design-system.md` v1.0; every deviation is listed in §0.2 with its reason |
| Authority | `.agent/PRD.md` > `docs/design-system.md` > this file. If this file conflicts with either, they win and this file is the bug. |
| Skills applied | `emil-design-eng` (press states, frequency gate, interruptible transitions, asymmetric timing), `game-ui-ux` (screen stack, event-driven HUD, focus on open, colour-never-alone, safe areas), `animate` (build order: gate → purpose → tool → properties → curve), `choreograph` (Lead/Support/Decoration casting, one entrance per container, non-uniform stagger, interruption). `design-taste-frontend` deliberately **not** applied (in-game HUD, `.agent/rules.md` §3). |
| Language | 100% English UI copy. Identity: "Floodlight Hi-Bit Arcade" (design-system §1). Ergonomics only are borrowed from fast trivia games; no layout, palette, copy or asset is taken from any external product. |

### Verification log (what was actually run, and what was not)

| Check | Method | Result |
| --- | --- | --- |
| Banner and HUD string widths in Jersey 10 | Downloaded `Jersey 10` TTF (Google Fonts v4) and summed `hmtx` advance widths with `fontTools` 4.60.1 (no kerning, no letter-spacing). 1 font px = 1 CSS px at k=1 (design-system §3.2). | `OFF THE WOODWORK!` 124 · `OUTSIDE THE BOX!` 106 · `HALF FIELD SHOT!` 102 · `INSIDE THE BOX!` 95 · `OVER THE BAR!` 88 · `SCREAMER!` 67 · `TAP IN!` / `SAVED!` 42 · `TIME'S UP` 58 · `KICK OFF!` 54 · `FULL TIME` 58 · `CASUAL` 46 · `RANKED` 47 · `DAILY` 34 font px. Tabular digit = 8 font px. Drives §1.6 banner fit and §1.3 HUD width maths. |
| New contrast pairs (text on the 88% stage scrim, worst case over `#FFFFFF` and `#FFF4CC`) | Same WCAG 2.x script method as design-system §2.7 | Night / Winter minimum: `text-muted` 4.95 / 5.75 · `text-secondary` 7.74 / 8.82 · `emerald` 7.18 / 6.59 · `danger` 4.67 / 5.03 · `gold` 9.16 / 8.22 · rarity C/R/SR/SSR/UR ≥ 5.32 / 5.76. All ≥ 4.5:1. |
| Critical-pulse candidates | Same script | Dimmed critical bar fill (72% mix, the existing stripe colour) on the `bg-overlay` track = **2.87 / 2.80 (fails 3:1)**, so the pulse is **not** put on the bar (§1.5). Numeral pulse alternates `clock-critical` (6.11 / 6.42 on `bg-surface`) and `text-primary` (16.96 / 16.41). Both pass. |
| Alignment with `src/contracts/*` and the parallel engineering work | Read-only inspection (engineering wrote `src/engine/match/*` during this session; it is uncommitted and not yet reviewed by PM) | Conflicts and gaps are listed in §0.2 and §4.4. This spec **builds on** the engine module instead of duplicating it: `matchReducer.ts` (`MatchEngineState`, phases `idle / preview / answering / revealing / summary`), `normalize.ts` (`AutocompleteEntity`, `AutocompleteSuggestion` with `matchKind`, `matchedAlias`, `highlightRanges`, `aliasHighlightRanges`), `casualBonus.ts` (`getEffectiveAnswerDurationMs`, `hasAvailableMatchHint`), `shareResult.ts` (`formatMatchShareText`), `entityCatalog.ts` (synthetic catalog). Their behaviour was not executed by me. |
| Stage animation lifecycle | Read `src/engine/stage/stageState.ts`, `stadiumStageController.ts` | `PLAY_ANIMATION` sets phase `animating_goal` / `animating_miss`; completion returns to `idle` (or `paused`). The controller clamps playback to 1200–1800 ms, so `GOAL_ANIMATIONS[*].durationMs` is **not** the real duration. **No impact event exists.** |
| Browser render, iOS/Android keyboard behaviour, `visualViewport` numbers | Not run | **Not verified.** Device checks V-1 to V-8 in §5 are required before `PB02` can be marked `done`. |

---

## 0. Ground rules for this PB

### 0.1 Non-negotiables carried from the PRD

1. **Integrity of modes.** Skin bonus is visible and applied only in `CASUAL`. In `DAILY` and `RANKED`, the equipped skin is shown on the stage and labelled `Cosmetic only · no bonus in Ranked` / `No skin bonus in Daily`. No bonus pill, no Hint button and no `+Ns` extra-time chip ever renders outside Casual. The gate is `isSkinBonusActive(mode)` from `src/contracts/skins.ts`. UI code never re-implements that check.
2. **Anti-cheat (PRD §8).** The autocomplete catalog is **prompt-agnostic**: every player, club, manager, country or stadium the game knows, filtered at most by entity type. It is never filtered, ordered, badged or coloured by whether an entry is a valid answer. The client learns validity only from `AnswerEvaluationResult` after lock-in.
3. **The clock never pauses.** The 25 s deadline is server-authoritative. No mode offers a pause during preview or answering, because a pause would allow looking answers up. "Pause" in this PB means the **Match menu** sheet, which states that the clock keeps running (§1.3).
4. **No invented data.** `communityPickPercentage` can be `null` (the local adapter returns `null` for misses). The pick-rate line is then **hidden**, never estimated. All prompt text in this doc's mock-ups is placeholder copy, not trivia.

### 0.2 Deltas against `docs/design-system.md` and `src/contracts` (resolve before or during implementation)

| # | Source says | PB02 decision | Why |
| --- | --- | --- | --- |
| D1 | Brief names `--color-timer-safe/warning/critical` | Use the existing `--fk-clock-*` / `--color-clock-*` tokens and `COUNTDOWN_TOKENS` (`src/ui/tokens.ts`). No new timer tokens. | A parallel token set would be a fork (`animate` rule 3). |
| D2 | Brief offers `25.0` or `25s` | **Integer seconds, no unit:** `25` … `1`, `0` only at expiry. `Math.ceil(msLeft / 1000)`, tabular digits, 2-digit reserved width. | design-system §5.3 updates the numeral once per second, so a tenths digit would be dead weight. `ceil` guarantees `0` never shows while time remains. Screen readers get "17 seconds left" (§1.5). |
| D3 | design-system §5.3: colour swaps are instant; critical = hazard stripes + numeral steps up one k | Kept. **Added:** in `critical`, the numeral alternates `--fk-clock-critical` ↔ `--fk-text-primary` as a held step at **1 Hz** (500 ms each). Off under reduced motion. The bar itself never pulses. | Brief asks for a gentle ≤3 Hz pulse. 1 Hz is one flash per second, well under the 3/s WCAG 2.3.1 cap, on an element under 1% of the screen. Pulsing the bar fails 3:1 against the track (verification log). |
| D4 | design-system §5.3: countdown bar = `transform: scaleX()` | Countdown fill animates **`clip-path: inset(0 X% 0 0)`** with one `linear` transition (same deadline semantics). Per-second notch ticks live on the **track**, not on the fill. | `scaleX` squashes the `.clock-critical-stripes` pattern and the notch ticks as the bar shrinks. `clip-path` is the sanctioned 4th animatable property (`animate` §4), and the paint cost of a 6–8 px bar is trivial. |
| D5 | design-system §3.4: suggestion sheet anchors to the **input's** top edge | It anchors to the **prompt card's** top edge, so the prompt stays readable while choosing. It falls back to the input's top edge when fewer than 2 rows fit (§1.7). The input still never moves, and the sheet still grows upward over the stage, 4 rows max. | Anchored to the input, 4 rows (184 px) would cover the prompt the player is answering. |
| D6 | design-system §3.2: goal banner display-3 on mobile | **One k per stage width**, never per label: the largest k in {2, 3, 4} at which the *widest* banner (`OFF THE WOODWORK!`, 124 font px) fits the plate (§1.6). Result: k=2 on 320 and 366 px stages (phones), k=3 on 427 and 480 px, k=4 on ≥ 640 px. | At k=3, `OFF THE WOODWORK!` is 372 px and `HALF FIELD SHOT!` 306 px. Neither fits a 320 px stage. Sizing per label would make `TAP IN!` (k=3) louder than `HALF FIELD SHOT!` (k=2) and invert pillar 2, "rarity is heat". Heat stays in colour and pips; size is constant within a stage. |
| D13 | Brief: alias hint badge `Man Utd → Manchester United` | Canonical name on row line 1 + chip `via Man Utd` on line 2 (§1.7). | Repeating the canonical name costs ~120 px of a 312 px row at 360 px. |
| D14 | Brief: Hint button whenever the skin grants `match_hint` | Same Casual-only gate, plus `hintMetadataAvailable` and a **real** hint source. Locally that is the synthetic fixtures' `hintCountry` / `hintEra` via a local `requestHint`. The engine's fallback text (which only repeats category/era) is never used (§1.5). | A hint that repeats on-screen info would burn the once-per-match SSR perk for nothing. |
| D7 | Existing `PixelStadiumStage` banner uses `tracking-wide` on Jersey 10 | Display text uses `letter-spacing: 0`. | 0.025 em is a fractional pixel at every k and breaks the pixel-font grid rule (design-system §3.2). |
| D8 | design-system §3.4: a single `Quit match` icon button replaces nav during a match | The HUD button is **`Match menu`**. It opens a sheet holding Sound, Winter Krillion theme, Reduce motion and `Quit match` (with confirm). | At 360 px the in-match HUD cannot fit theme and sound toggles (§1.3 width maths). `Quit match` keeps its glossary label inside the sheet. |
| D9 | design-system §5.3: summary rows stagger 40 ms each | Non-uniform cadence: row delays **0, 40, 75, 105, 130, 150, 165 ms**. | `choreograph` rule 3 forbids uniform stagger. This starts at the documented 40 ms and tightens. Total ≤ 385 ms. |
| D10 | `src/contracts/game.ts` miss titles: `SAVED!`, `OFF THE BAR!`, `NO GOAL!`; `GOAL_OUTCOME_TOKENS.miss.label` = `SAVED!` for every miss | Banner title is resolved **per `animationId`**: `miss_fingertip_save` → `SAVED!`, `miss_hit_the_woodwork` → `OFF THE WOODWORK!`, `miss_skied_over_the_bar` → `OVER THE BAR!`. **Engineering fix required** in `GOAL_ANIMATIONS[...].bannerTitle`. | The design-system §1.4 glossary is the copy authority. The outcome token label is only a fallback. |
| D11 | Brief names a `cutoffNote` field | The field is `TriviaPromptPublic.eraConstraint: string \| null`. The era badge renders only when it is non-null and non-empty. | Contract truth. |
| D12 | PB01 shell shows an FPS / renderer telemetry strip and a tier-preview sandbox to players | Both move behind `?debug=1` (dev tools only). Players never see them. | They are test harnesses, not product UI. |

---

## 1. Screen states & responsive layout

### 1.1 Screen stack and state machine

Screens form a stack (`game-ui-ux`). Only the top layer takes input. A sheet pushes onto whatever screen is below it.

```
Tabs (Play | Locker Room | Gacha | Leaderboard)
 └─ Play
     ├─ Lobby                       (MatchPhase "idle")
     ├─ Match                       (nav hidden; HUD in match mode)
     │    preview → answering → reveal → (×7) → finishing
     │    └─ sheet: Match menu → confirm Quit match
     └─ Full time summary           (MatchPhase "summary"; nav returns)
          └─ sheets: Share result fallback · Report missing answer
```

UI state machine. Game truth stays in the engine's pure reducer `src/engine/match/matchReducer.ts` (`MatchEngineState.phase`: `idle / preview / answering / revealing / summary`). The **UI beats** below that the engine does not model (`starting`, `submitting`, the three reveal beats, `finishing`) live in a small pure UI reducer, `src/components/match/matchUiReducer.ts`. It is layered over `MatchEngineState` and unit-testable without React. Do not add these beats to the engine reducer; they are presentation timing, not game rules.

| UI state | Engine phase | Contract `MatchPhase` sent to the stage | Entered by | Left by |
| --- | --- | --- | --- | --- |
| `lobby` | `idle` | `idle` | app open, `Switch mode`, quit (`RESET_TO_LOBBY` / `ABORT_MATCH`) | Kick off pressed |
| `starting` | `idle` | `idle` | Kick off pressed (createMatch / pack fetch in flight) | engine `START_MATCH` → `preview` · error → `lobby` + toast |
| `preview` | `preview` | `preview` | `START_MATCH`, `ADVANCE_PROMPT` | engine `BEGIN_ANSWERING` at the preview deadline |
| `answering.typing` | `answering` | `answering` | `BEGIN_ANSWERING` | lock-in (UI → `submitting`) · deadline (`TIMEOUT_PROMPT`) |
| `answering.submitting` | `answering` | `answering` | lock-in; `evaluateAnswer` in flight | verdict → engine `SUBMIT_ANSWER` |
| `reveal.awaiting_impact` | `revealing` | `celebrating` | `SUBMIT_ANSWER` / `TIMEOUT_PROMPT` (stage `PLAY_ANIMATION` dispatched from `pendingStageCommand`) | stage impact |
| `reveal.playing` | `revealing` | `celebrating` | stage impact | stage complete · skip |
| `reveal.holding` | `revealing` | `celebrating` | stage complete | hold elapsed · skip → `ADVANCE_PROMPT` |
| `finishing` | `revealing` → `summary` | `celebrating` | advance after prompt 7 | summary persisted (`completeMatch`) |
| `summary` | `summary` | `summary` | engine `summary` | `Play again` → `starting` · `Switch mode` → `lobby` |

`answering.submitting` is a UI sub-state. Neither the contract nor the engine has a "locked in, waiting for the verdict" phase, and none is needed there. Stage commands are taken from `MatchEngineState.pendingStageCommand` / `stageCommandSeq` (dispatch once per new seq), so the UI never builds `PLAY_ANIMATION` itself.

**Clock source.** On receiving `MatchState`, convert server ISO times to the monotonic clock once: `perfDeadline = performance.now() + (Date.parse(iso) − serverNowEstimate)`, where `serverNowEstimate = Date.now() + clockOffset` (offset measured from the createMatch round trip). All countdowns read `performance.now()`. Never re-derive them from `Date.now()` per frame. Answer duration comes from the deadline (locally `MatchEngineState.phaseDeadlineAtMs` / `answerDurationMs`, which use `getEffectiveAnswerDurationMs`), **never a hard-coded 25 000**, because a Casual `extra_time_seconds` skin lengthens it. **Two clocks, on purpose:** the engine reducer turns `nowMs` into ISO timestamps (`new Date(nowMs).toISOString()` in `matchReducer.ts`), so it must receive **epoch ms** (`Date.now() + clockOffset`), never `performance.now()`. Display hooks (`useDeadlineClock`, bar, ring, hold) compute remaining time on `performance.now()` against a perf-space copy of the same deadline, taken once per phase. That keeps them immune to wall-clock jumps.

### 1.2 Pre-match lobby (Play tab)

**Purpose:** pick a mode, see your striker on the floodlit stage, kick off. Under 2 s from landing to `Kick off`.

```
MOBILE 390×844 (lobby, nav visible)                 DESKTOP ≥1024 (split; panel 360 / 420 at xl)
┌──────────────────────────────────────┐  48     ┌───────────────────────────────────────────────┬──────────────────┐
│ FOOTBALL KRILLION      🦐300  ❄  🔊  │         │ FOOTBALL KRILLION  Play Locker… Gacha Leader… │ 🦐300 ❄ 🔊 Motion│ 64
├──────────────────────────────────────┤         ├───────────────────────────────────────────────┼──────────────────┤
│        STAGE 320×180 (striker idle)  │ 180     │                                               │ Choose a mode    │
│ ┌──────────────────────────┐         │         │      STAGE ×N (striker idle, juggling)        │ ┌──────────────┐ │
│ │▲ SR  Playmaker #10   ›   │ plate   │         │  ┌────────────────────────────┐               │ │ DAILY  card  │ │
│ │Skin bonus +10%           │         │         │  │▲ SR Playmaker #10        › │ plate         │ ├──────────────┤ │
│ └──────────────────────────┘         │         │  │Skin bonus +10%             │               │ │ CASUAL card ●│ │
├──────────────────────────────────────┤         │  └────────────────────────────┘               │ ├──────────────┤ │
│ Choose a mode                        │ 24      │                                               │ │ RANKED card  │ │
│ ┌ DAILY ─ Daily Challenge ─────────┐ │ 88      │                                               │ └──────────────┘ │
│ │ Same 7 prompts for everyone today│ │         │                                               │ Practice build…  │
│ │ [No skin bonus]   Resets in 05:12│ │         │                                               │ [   KICK OFF   ] │
│ └──────────────────────────────────┘ │         └───────────────────────────────────────────────┴──────────────────┘
│ ┌ CASUAL ─ Casual Mode ──────────●─┐ │ 88
│ │ Unlimited matches. Your skin …   │ │
│ │ [Skin bonus +10%] [+10% Krill C.]│ │
│ └──────────────────────────────────┘ │
│ ┌ RANKED ─ Ranked Mode ────────────┐ │ 88
│ │ Pure skill. Weekly ladder.       │ │
│ │ [Cosmetic only · no bonus in R…] │ │
│ └──────────────────────────────────┘ │
│ Practice build: sample prompts …     │
├──────────────────────────────────────┤
│ [           KICK OFF              ]  │ 76 sticky CTA bar (52 btn + 12/12 pad)
├──────────────────────────────────────┤
│ Play  Locker Room  Gacha  Leaderboard│ 64 + safe-area
└──────────────────────────────────────┘
```

Vertical fit at 390×844: 48 + 180 + 12 + 24 + (3 × 88 + 2 × 8) + 20 + 76 + 98 ≈ **734 ≤ 844**, so there is no scroll. On a 360×780 Android (≈700 px layout viewport), the cards scroll under the sticky CTA bar. The CTA bar never scrolls away.

**Mode card** (`ModeCard`, a `role="radio"` inside `role="radiogroup" aria-label="Game mode"`):

| Part | Spec |
| --- | --- |
| Container | `--fk-bg-raised`, 1px `--fk-border-subtle`, `.notch-panel`, min-height 88, padding 12. **Selected:** 2px mode-accent edge, fill `tintedChipBackground(accent)`, an 8×8 px square "radio pip" top-right filled with the accent (outline-only when unselected). Colour is never the only signal: the pip and `aria-checked` carry it too. |
| Line 1 | Mode chip (Jersey 10 k=1, accent, tinted) + title, Barlow 600 `text-base`: `Daily Challenge` / `Casual Mode` / `Ranked Mode` |
| Line 2 | Barlow 500 `text-sm` `--fk-text-secondary`, one line on 312 px: Daily `Same 7 prompts for everyone today.` · Casual `Unlimited matches. Your skin boosts your score.` · Ranked `Pure skill. Weekly ladder, resets Monday 00:00 UTC.` |
| Badge row | Daily: neutral chip `No skin bonus` + meta `Resets in hh:mm:ss` (UTC midnight, tabular, ticks each second). Casual: emerald chips built from `resolveEffectiveSkinBonuses("casual", skin)`: `Skin bonus +10%`, `+10% Krill Coins`, `1× Hint per match`, `+2s answer time`, `1× Rarity Upgrade`. If no skin is equipped: `Equip a skin to earn a bonus`. Ranked: chip in the Ranked accent `Cosmetic only · no bonus in Ranked` (exact glossary string). |
| Accents | Daily `--fk-gold`, Casual `--fk-emerald`, Ranked `--fk-tier-outside-box` (as in the PB01 shell `MODE_META`) |
| Keyboard | Arrow keys move selection within the group (roving `tabIndex`). Space/Enter selects. Selection persists in preferences (`lastMode`). Default is `casual` on first visit. |
| Daily, already played today | Wired in PB05. Card shows `Played today · 245` and disables selection with `Come back in hh:mm:ss`. |

**Equipped striker plate** (`EquippedStrikerPlate`, DOM over the stage, bottom-left inset 8 px): `--fk-scrim` plate, `.notch-chip`. The whole plate is one `<button>` (≥44 px tall) labelled `Change striker` that opens the Locker Room tab. Line 1: rarity glyph + code in the rarity colour (`▲ SR`), name in `--fk-text-primary` Barlow 600 `text-sm` (with the `(SYNTHETIC_FIXTURE)` suffix stripped; a `Sample` micro-chip shows instead), chevron `›`. Line 2, by selected mode: Casual `Skin bonus +10%` (emerald) · Daily `No skin bonus in Daily` (muted) · Ranked `Cosmetic only · no bonus in Ranked` (secondary). Rarity colours on scrim pass ≥5.32:1 (verification log).

**Kick off CTA:** primary plinth `.btn.btn-primary`, full width on mobile, full panel width on desktop, 52 / 48 px, label `Kick off`, `aria-describedby` pointing at the selected card's title. On press: disable immediately (ref guard against a double tap). If `createMatch` takes >300 ms, swap the label for the 12×12 krill spinner + `Warming up…` without resizing the button. On failure: re-enable, toast `Couldn't start the match. Try again.`

**Practice-build footnote** (`text-xs`, muted, until PB10/PB11 land): `Practice build: prompts are sample data and scores stay on this device.`

### 1.3 Active match HUD

**Mobile (≤1023 px):** one 48 px row, compact 40 px while the soft keyboard is open. The bottom tab bar is **hidden** from `MATCH_CREATED` until `summary` (design-system §3.4).

```
┌────────────────────────────────────────────┐
│ [≡]  CASUAL   ▮▮▯▯▯▯▯ 3/7         125 [+18] │
└────────────────────────────────────────────┘
  44    chip      shot tracker            score + bonus pill
```

Width budget at 360 px (336 inside 12 px padding), from the measured font widths:

| Item | Width |
| --- | --- |
| `Match menu` icon button | 44 |
| Mode chip `RANKED` (47 + 2 × 6 padding + 2 border) | 61 |
| Shot tracker: 7 cols × 6 + 6 gaps × 3 | 60 |
| `3/7` (k=1, 20) + 6 gap | 26 |
| Base score, 3 tabular digits, k=1 | 24 |
| Skin bonus pill `+18` (k=1 19 + padding 8 + border 2) | 29 |
| Gaps (4 × 8) | 32 |
| **Total** | **276 ≤ 336** (60 spare) |

Theme (44) and sound (44) plus 2 gaps would add 104 and overflow, so during a match they move into the Match menu sheet (D8). Krill Coins balance is hidden during a match and returns at Full time.

**Desktop (≥1024 px):** the 64 px top bar keeps the wordmark left. The centre shows the match HUD (`CASUAL` chip · shot tracker at the `md` size · `Prompt 3/7` · `Base score 125` · `+18 Skin bonus`). The right keeps theme / sound / motion toggles plus a `Menu` button (icon + label) for the Match menu. Primary nav tabs are hidden for the match. Per design-system §3.4, the control panel head repeats `Prompt 3/7` with the category badge.

| Element | Spec |
| --- | --- |
| Mode chip | Jersey 10 k=1, `.notch-chip`, accent edge + 14% tint. Static for the whole match. |
| **Shot tracker** (`ShotTracker`) | 7 **heat columns**, an original "shot ladder". Mobile: 6 px wide, 5 steps × 3 px = 15 px tall. Desktop `md`: 8 px wide, 5 × 4 = 20 px, gap 4. **Upcoming:** 1px `--fk-border-strong` outline, empty. **Current:** 1px `--fk-gold` outline + 2px gold underline cursor (static, never blinks). **Goal:** steps filled from the bottom = tier pips (Tap In 1 … Half Field 5) in the tier colour; unfilled steps stay outlined. **Miss:** a 5×5 pixel `×` in `--fk-text-muted` at the bottom, drawn as an inline SVG with `shape-rendering: crispEdges`. Height + glyph mean colour is never the only signal. A11y: `role="list" aria-label="Shots"`, each `<li>` labelled e.g. `Prompt 2: Screamer, 75 points` / `Prompt 4: no goal` / `Prompt 5: current` / `Prompt 6: upcoming`. |
| Progress text | Mobile `3/7`, desktop `Prompt 3/7` (glossary). Jersey 10 k=1, tabular. |
| **Score readout** | Base score: Jersey 10 tabular, k=1 mobile / k=2 desktop, `--fk-gold`. Casual only: **skin bonus pill**, emerald on its 14% tint (6.57 / 5.63:1). Mobile shows `+18` (`aria-label="Skin bonus 18"`); desktop shows `+18 Skin bonus`. The pill renders at `+0` from kickoff of prompt 1 so its slot never appears mid-match. Daily / Ranked: no pill, no placeholder slot. Updates are event-driven (`score_changed` at impact, §2), never polled. |
| `Match menu` button | 44×44, lucide `Menu` icon, `aria-label="Match menu"`, `aria-haspopup="dialog"`. |

**Match menu sheet** (`MatchMenuSheet`): title `Match menu`. Status line, by state: preview/answering `The clock keeps running while this is open.` · reveal `Paused between prompts.` (the auto-advance hold is frozen while the sheet is open). Controls: `Sound` toggle · `Winter Krillion theme` toggle · `Reduce motion` segmented `System` / `On` / `Off`. Actions: `Back to match` (primary) · `Quit match` (secondary with `--fk-danger` text). `Quit match` swaps the sheet body to a confirm step: `Quit this match?` / `This match won't be saved.` / `Keep playing` (primary) · `Quit match` (danger). Per-mode quit consequences are an open decision (§6). On quit: `RESET_STAGE`, then the lobby, with nav back.

### 1.4 Phase A: 3-second preview (`Get ready…`)

Mobile match layout, keyboard closed (the same column serves all match phases; only the input-region contents change):

```
┌────────────────────────────────────────────┐ 48  HUD
│                                            │
│            STAGE 320×180 ×3                │ 180 striker places the ball
│                                            │
├────────────────────────────────────────────┤ 8
│ ┌PLAYER┐                          ◔ Get ready… │ 32  meta row: category · preview ring + label
│ <Placeholder prompt text, up to two lines │ 52  Barlow 600 18/26, text-wrap: balance
│  at 18px on a 312px measure>              │
│ [Era · <eraConstraint>]                   │ 24  era badge (hidden when null)
│ ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░ │ 6   empty track (bar not shown yet)
├────────────────────────────────────────────┤ 8
│ [🔒 Get ready…                ] [LOCK IN]  │ 52  input locked, Lock in disabled
└────────────────────────────────────────────┘
```

| Element | Spec |
| --- | --- |
| Prompt card | `PromptCard`: `--fk-bg-surface`, 1px `--fk-border-subtle`, `.notch-panel`, padding 10 / 12. `tabIndex={-1}` with a visually hidden heading `Prompt 3 of 7` so focus can land on it (§2.6). |
| Category badge | `CategoryBadge`: Jersey 10 k=1 UPPERCASE chip, neutral (`--fk-text-secondary` text, `--fk-border-strong` edge, `--fk-bg-raised` fill). Labels by `PromptCategory`: `PLAYER` `CLUB` `MANAGER` `COUNTRY` `TOURNAMENT` `TRANSFER` `RECORD` `TROPHY` `STADIUM` `FESTIVE` (`christmas_special`). Neutral on purpose: tier colours mean heat only (design-system §2.4). |
| Prompt text | Barlow 600, `text-lg` mobile / `text-xl` desktop, `--fk-text-primary`, `text-wrap: balance`. Editorial limit (PB03 content rule): ≤ 2 lines at 312 px ≈ 90 characters. Overflow fallback: `text-base` (16/24) up to 3 lines. Never truncated. |
| **Era badge** | `EraBadge`: renders only if `eraConstraint` is non-empty. Chip: Barlow 600 `text-sm`, `--fk-text-primary` on `--fk-bg-raised`, 1px `--fk-gold` left edge (3px) to read as a rule, prefix label `Era` in `--fk-text-secondary`: `Era · 2000–2010 seasons`. It wraps to 2 lines rather than truncate, because the constraint decides correctness. The card shows `eraConstraint` verbatim; PB03 owns its wording. |
| Preview indicator | `PreviewRing`: 20×20 SVG ring, 2px `--fk-text-secondary` stroke filling clockwise over the remaining preview time (`linear`), plus the label `Get ready…` (Barlow 600 `text-sm`, secondary), right-aligned in the meta row, in the slot the numeral will take. It is not part of the 25 s colour scale (design-system §2.6). |
| Input, locked | Visible lock: `--fk-border-subtle` edge, lucide `Lock` 16px icon left in `--fk-text-muted`, placeholder `Get ready…`, `caret-color: transparent`. **Not** `disabled` and **not** `readOnly`, because on iOS Safari both are expected to suppress the software keyboard (device check V-3). Use `aria-disabled="true"`, cancel `beforeinput` while locked, and reset `value` to `""` on `input`/`compositionend` as an IME guard. If V-3 shows `readOnly` does raise the keyboard on both iOS and Android, `readOnly` is the simpler equivalent. Purpose: a mobile player can **tap the field during preview** so the keyboard is already up at kickoff. |
| Lock in | Disabled style (design-system §5.2), `aria-disabled`. |
| Hint | Not available during preview (§1.5). |
| Stage | `SET_PHASE preview`. No DOM text over the stage during preview; the stage stays clean. |

### 1.5 Phase B: 25-second answering (`Kick off!`)

At `previewEndsAt` (**instant**, design-system §5.3):

- The ring and `Get ready…` are removed. The **numeral** `25` (or the actual remaining seconds; Casual extra time shows e.g. `27`) takes the slot. The countdown bar appears **full** in the card's bottom edge and starts its linear run.
- The input unlocks: edge to `--fk-border-strong`, lock icon removed, placeholder `Type a name…`, caret visible.
- Stage DOM plate **`KICK OFF!`** (Jersey 10 k=2, `--fk-gold`, on `--fk-scrim`, top-centre inset 8). Purpose: state indication for eyes on the stage. Timing in §2.3.
- Casual with `extra_time_seconds`: an emerald micro-chip `+2s skin bonus` sits left of the numeral for the whole prompt, so the bonus stays transparent.
- Desktop: `input.focus({ preventScroll: true })`. Mobile: no programmatic focus (§2.6).

```
│ ┌PLAYER┐                      [💡 Hint]  17 │ 32  numeral k=2 (40px line box clipped to 32: digit cap = 20px)
│ <prompt text>                              │
│ [Era · …]                                  │
│ ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓░░░░░░░░░░░░░░░░░ │ 6 (mobile) / 8 (desktop), clip-path linear
├────────────────────────────────────────────┤
│ [ Type a name…                ] [LOCK IN]  │
```

**Countdown bar** (`CountdownBar`):

| Property | Spec |
| --- | --- |
| Geometry | Track 6 px (mobile) / 8 px (desktop), `--fk-bg-overlay`, full card width, flush to the card's bottom edge. |
| Fill | A full-width layer; colour = `COUNTDOWN_TOKENS[state].colorVar`. Progress: `clip-path: inset(0 calc((1 - var(--p0)) * 100%) 0 0)` at mount, then one `transition: clip-path <msLeft>ms linear` to `inset(0 100% 0 0)` (D4). `--p0 = msLeft / totalAnswerMs`, set from the deadline, so a re-sync just re-mounts the transition. |
| States | `safe` (>10 s): solid. `warning` (10.0–5.01 s): colour swaps **instantly**; 2px notch ticks every 1 s drawn on the **track** (a static `repeating-linear-gradient` sized `100% / (totalAnswerMs/1000)`). `critical` (≤5.0 s): instant swap to critical; fill gets `.clock-critical-stripes` (static: stripes never scroll). |
| Re-sync | On `visibilitychange → visible`, `pageshow`, and after any long task (>250 ms drift between expected and actual), recompute `--p0` and restart the transition. |
| Freeze | On lock-in or timeout: compute `p = max(0, msLeft) / total` from the clock (not from computed style), set it inline with `transition: none`. The colour state freezes with it. |
| Reduced motion | Unchanged. It is information, not decoration (design-system §5.4). |

**Countdown numeral** (`CountdownNumeral`):

| Property | Spec |
| --- | --- |
| Value | `Math.ceil(msLeft / 1000)` clamped at ≥ 0. Updated by a `setTimeout` scheduled to the next whole-second boundary (`msLeft % 1000 || 1000`), not per frame. |
| Face | Jersey 10 `tabular-nums`, `font-variant-numeric: tabular-nums`, letter-spacing 0. Mobile k=2, desktop k=3. **Critical steps up one k** (mobile k=3, desktop k=4). |
| No layout shift | Fixed slot: width = 2 tabular digits at the critical k (mobile 48 px, desktop 64 px), right-aligned. Fixed line box: mobile 32 px, desktop 48 px. Digit cap height (10 font px × k) fits both sizes: 30 px ≤ 32 and 40 px ≤ 48. Overflow visible. |
| Colour | `COUNTDOWN_TOKENS[state].colorVar`. **Critical pulse (D3):** at each whole second the numeral shows `--fk-clock-critical`; at +500 ms it shows `--fk-text-primary`. Held steps (`steps(1)` / class toggle), no tween. Reduced motion: constant `--fk-clock-critical`. |
| A11y | The numeral is `aria-hidden`. A single polite live region (`MatchAnnouncer`, §2.7) announces `Kick off. 25 seconds.`, `10 seconds`, `5 seconds`, `Time's up`. The input's `aria-describedby` points to a hidden `"{n} seconds left"` text, refreshed every 5 s and on focus. |

**Hint button** (`HintButton`) renders only when **all** of these hold:
1. `hasAvailableMatchHint(mode, equippedSkin, hintUsed)` is true. This engine helper covers Casual-only, the skin's `match_hint` effect, and not-yet-used.
2. `prompt.hintMetadataAvailable === true`.
3. State is `answering.typing`.
4. A **real hint source** exists (see the defect below). PB02 has one locally: a local `requestHint` reads `hintCountry` / `hintEra` from the synthetic `TriviaPromptAnswerRecord`s, which are populated. It uses the answer with the **highest `pickCount`**, so the hint narrows the field without pointing at a rare answer. The badge carries the `Sample` micro-chip while the source is a fixture. Country vs era: prefer country; use era if the country is empty.

It is **absent** from the DOM in Daily and Ranked: not disabled, not greyed. Visual: secondary chip-button in the meta row, lucide `Lightbulb` 14px + `Hint`, 28 px tall with a 44×44 hit area (pseudo-element; nothing else interactive within it). On press it is replaced by a 16px spinner, then the engine's `USE_HINT` is dispatched with the fetched text. `MatchEngineState.activeHint.hintText` renders as a badge under the era badge, `Hint · <hintText>` (emerald edge, `--fk-text-primary`), e.g. `Hint · Country: <value>`. The button then disappears for the rest of the match.

**Design defect to fix before enabling (engineering):** when no `hintText` is passed, `matchReducer.ts` `buildFallbackHintText` returns `Category: … · Era: …`. That only repeats what the prompt card already shows, yet it still marks the once-per-match SSR perk as used. The UI always passes `hintText` from `requestHint`. If `requestHint` fails or returns nothing, **do not** dispatch `USE_HINT` (the perk stays unspent) and show the toast `Hint unavailable for this prompt.` The fallback must never be shown as a hint. Engineering should also make `USE_HINT` without `hintText` a no-op.

**Timeout.** At deadline + 0: input locks (`aria-disabled`, beforeinput guard), the suggestion list closes instantly, the numeral shows `0` in critical, and a label `Time's up` (Barlow 600 `text-sm`, `--fk-danger`) replaces the hint slot. Typed but un-locked text is **not** submitted (open decision O1). The client sends the timeout submission; the server's evaluation drives the miss animation, banner title per `animationId` (D10).

### 1.6 Phase C: post-answer reveal & goal banner

Two surfaces. The **stage banner** is short and visual (title + pips only, because the overlay is `pointer-events: none` and the mobile stage is about 180 px tall). The **reveal panel** sits in the control column and holds everything readable and clickable.

```
MOBILE (keyboard dismissed)
┌────────────────────────────────────────────┐
│ [≡]  CASUAL   ▮▮▮▯▯▯▯ 3/7         200 [+26] │  score counts up at impact
├────────────────────────────────────────────┤
│   ┌──────────────────────────────────┐     │
│   │            ● ● ● ● ○             │     │  stage banner on --fk-scrim
│   │           SCREAMER!              │     │  k fit rule below
│   └──────────────────────────────────┘     │
│         (goal animation plays)             │
├────────────────────────────────────────────┤
│ ┌PLAYER┐  <prompt text, still visible>     │  prompt card stays (meta row shows ✓ Goal / ✕ No goal)
├────────────────────────────────────────────┤
│ ✓ <matched canonical name>                 │  reveal panel replaces the input row
│ ●●●●○ SCREAMER · Bicycle / Scorpion Kick   │
│ +75 pts   [+11 skin bonus]                 │
│ Picked by 4.2% of players                  │  hidden when null
│ [ NEXT PROMPT ▁▁▁▁▁▁▁▁▁▁▁▁░░░░░░░ ]          │  hold progress underline
└────────────────────────────────────────────┘
```

**Stage banner** (`StageBanner`, rendered into a new `PixelStadiumStage` `overlay` slot, §3):

| Property | Spec |
| --- | --- |
| Plate | `--fk-scrim`, `.notch-panel`, 1px edge in the outcome colour (muted for misses), top-centre, inset 8 px (mobile) / 16 px (desktop), padding 8 / 16. |
| Pips | `GoalPips`: 5 × (6×6 px), filled = tier colour, empty = `--fk-border-strong` outline. Misses show 5 empty pips. |
| Title | Goals: `GOAL_TIER_TOKENS[tier].label`. **Misses: resolved per `animationId` (D10).** Jersey 10, `letter-spacing: 0` (D7), 2px hard shadow `--fk-bg-base`, colour = tier colour / `--fk-text-muted` for misses (≥ 4.95:1 on scrim). |
| **Size rule (D6)** | One k for **all** banners on a given stage: `k = clamp(floor((budget − 4) / 124), 2, 4)`, with `budget = stageCssWidth − 2·inset − 2·padding`. Inset is 8 below a 640 px stage and 16 from 640 px up; padding is 16. `124` = widest label in font px (`OFF THE WOODWORK!`); the 4 px absorbs kerning, which was not measured. Results: 320 → budget 272 → k=2 · 366 → 318 → k=2 · 427 → 379 → k=3 · 480 → 416 → k=3 · 640 → 576 → k=4 · ≥ 800 → k=4 (cap). Label widths for reference (font px): `TAP IN!` 42, `SAVED!` 42, `SCREAMER!` 67, `OVER THE BAR!` 88, `INSIDE THE BOX!` 95, `HALF FIELD SHOT!` 102, `OUTSIDE THE BOX!` 106, `OFF THE WOODWORK!` 124. Recompute only from the `onFitChange` stage width. Never `transform: scale()` the title at rest. |
| Live text | `aria-hidden`; the announcer speaks the result (§2.7). |

**UR rarity upgrade:** if `result.upgradedFromTier` is set, the reveal panel adds a UR-tinted chip `✦ Upgraded from INSIDE THE BOX` (tier label of the old tier, in `--fk-rarity-ur` on its 14% tint, 6.27 / 6.13:1). The stage banner shows the **upgraded** tier. The engine currently applies the upgrade **automatically** on the first eligible goal (`SUBMIT_ANSWER` treats an absent `useRarityUpgrade` as true). PB02 renders that behaviour with no arming control. Whether players should arm it themselves stays open (O3).

**Reveal panel** (`RevealPanel`). It replaces the input row in place: same container, so the prompt card above never moves.

| Row | Spec |
| --- | --- |
| Answer | Correct: lucide `Check` in `--fk-emerald` + `result.matchedCanonicalName` (Barlow 600 `text-base`). Wrong: `X` in `--fk-danger` + the raw input in quotes + `— not on the list` (`--fk-text-secondary`). Timeout: `No answer — time's up`. |
| Outcome | `GoalPips` + tier chip (Jersey k=1, tier colour on 14% tint; misses use a neutral chip with the miss title) + `·` + animation label (`GOAL_ANIMATIONS[id].label`, `--fk-text-secondary`). |
| Points | `+75 pts`: Jersey 10 k=2, tabular, `--fk-text-primary`; counts up over 400 ms in steps of the tier value (design-system §5.3). **Casual only:** a separate emerald pill `+11 skin bonus`, rendered after the base count finishes. It is never merged into the base figure. Misses: `+0 pts`, no pill. |
| Pick rate | `Picked by 4.2% of players`: one decimal; `Picked by under 0.1% of players` when 0 < p < 0.1. **Hidden when `communityPickPercentage` is `null`**, which always includes misses. |
| Next | `NextPromptButton`, primary plinth, full width: `Next prompt` (prompts 1–6) / `Full time` (prompt 7). A 2px `--fk-gold-ink` underline inside the face fills `linear` over the hold, so the auto-advance is visible. |

**Auto-advance:**
- It is driven by the stage lifecycle, **not** by `GOAL_ANIMATIONS[*].durationMs`, because the controller clamps playback (verification log).
- `STAGE_COMPLETE` fires when `onStateChange` reports the phase leaving `animating_goal` / `animating_miss`. **Hold = 2000 ms** after that, then advance.
- Fallback: if no completion arrives within `durationMs + 1000` of dispatch, synthesise `STAGE_COMPLETE`.
- The hold freezes while the Match menu is open or `document.hidden`, and resumes with its remaining time.
- **Skip:** click/tap `Next prompt`, or Enter/Space while it has focus. The button only exists from impact onwards, so the result can never be skipped unseen. Skipping during `reveal.playing` dispatches `RESET_STAGE` (exists today) and runs the exit (§2.4).
- **Enter-bleed guard:** a key-driven skip needs a *fresh* `keydown` (`!event.repeat`) whose `keyup` was not already consumed by lock-in, and ≥ 400 ms since impact. Pointer skips have the same 400 ms guard against double taps.

### 1.7 Smart autocomplete input & suggestions

**Field** (`AnswerCombobox`), ARIA 1.2 combobox with listbox popup:

```html
<input role="combobox" aria-autocomplete="list" aria-expanded={open}
       aria-controls="fk-suggestions" aria-activedescendant={activeId ?? undefined}
       type="text" inputmode="text" enterkeyhint="go"
       autocomplete="off" autocorrect="off" autocapitalize="words" spellcheck={false}
       placeholder="Type a name…" />
```

- `font-size: 16px` minimum on every breakpoint (Barlow 600 `text-base`), which prevents iOS focus zoom. Height 52 mobile / 48 desktop, `--fk-bg-raised`, 1px `--fk-border-strong`, `--radius-control`, 2px `--fk-focus` ring on `:focus-visible`.
- Right of it: `LockInButton` on the thumb side, primary plinth, label `Lock in`, gap 8.
- **Source.** `rankAutocompleteSuggestions(query, catalog, { limit: 8, category })` from `src/engine/match/normalize.ts`. `catalog` is the prompt-agnostic entity index (§0.1-2; locally `SYNTHETIC_ENTITY_CATALOG`, labelled sample). Pass `category` only when the prompt's category **is** an entity type (`player`, `club`, `manager`, `country`, `stadium`). For `tournament`, `transfer`, `record`, `trophy` and `christmas_special` the expected answer type is ambiguous, so pass no filter until the prompt declares one (contract gap §4.4).
- **Trigger.** Open the list at ≥1 non-space character (the engine returns nothing noisy for 1–2 chars, per its tests). Re-rank on every input event, synchronously for the local catalog. Debounce 120 ms if the catalog becomes remote.
- **Lock-in semantics (PRD §3.2).** Choosing a suggestion **locks in that answer** (submits `canonicalName` as `rawInput`). `Lock in` and Enter without an active row submit the raw typed text, and the server still fuzzy-matches it. Empty or whitespace input cannot be submitted.

**Row** (`SuggestionRow`, `role="option"`): 44 px tall, padding 0 12, two lines:

| Line | Spec |
| --- | --- |
| 1 | `entity.canonicalName`, Barlow 500 `text-base` `--fk-text-primary`. Characters inside `highlightRanges` (indices into `canonicalName`) render at **700** weight. For `matchKind` ending in `_alias`, the name is not highlighted; the alias chip uses `aliasHighlightRanges` (indices into `matchedAlias`). For `fuzzy_*`, no highlight. One line, ellipsis; the full name goes in `aria-label` and `title`. |
| 2 | `text-xs`, `--fk-text-secondary`: **alias chip** when `matchedAlias` is set, `via Man Utd` (Barlow 600, alias text 700, `--fk-bg-overlay` fill, 1px `--fk-border-strong`, `.notch-chip`), then `entity.subtitle` (e.g. `England · Premier League`), which disambiguates same-name players. The brief's `Man Utd → Manchester United` is expressed as canonical name on line 1 + `via Man Utd` on line 2, because repeating the canonical name would cost ~120 px of a 312 px row. |
| Active | Keyboard and pointer share one style (design-system §5.2): `--fk-bg-overlay` fill + 2px `--fk-gold` left bar, `aria-selected="true"`. |

**Mobile (keyboard open), upward sheet** (D5):
- **Anchor:** `position: absolute; bottom: 100%` of the **prompt card wrapper**, full column width, `z-index: 30`. It grows upward over the stage. The stage scale stays frozen while the input is focused (existing `freezeIfInputFocused`).
- **Backing:** `--fk-scrim` (88%), 1px `--fk-border-strong`, `.notch-panel`, padding 4. Rows read on the scrim at ≥ 7.74:1 secondary / ≥ 15:1 primary (verification log).
- **Order:** rank 1 sits **nearest the input** (bottom), via `flex-direction: column-reverse`. DOM order stays rank-ascending for screen readers. ArrowUp moves to the next rank (visually up), ArrowDown goes back.
- **Visible rows:** `rows = clamp(floor((cardTopInVisualViewport − hudBottom − 8) / 44), 2, 4)`. Recompute on `visualViewport` `resize` and `scroll`, but **never** use those events to refit the stage. More results scroll inside the sheet (`overscroll-behavior: contain`).
- **Fallback:** if fewer than 2 rows fit above the card, anchor to the **input's** top edge instead (covering the prompt card), as design-system §3.4 says.
- **Keyboard budget, re-run** with the PB02 additions (390×844, ≈460 px usable): compact HUD 40 + stage 180 + 8 + prompt card 142 (pad 10 + meta 32 + 4 + prompt 52 + 6 + era 24 + pad 8 + bar 6) + 8 + input 52 + 8 = **438 ≤ 460**. With the era badge wrapping to 2 lines: 458. On a 360×780 Android (≈410 px usable) the column overflows by ~28 px. That is allowed: the browser scrolls the focused input into view and the top of the stage slides under the sticky HUD. It is decorative during answering, and its scale is frozen. The binding constraint is **HUD + prompt card + input = 258 px**, which fits every supported phone, so the prompt and input are always visible together.
- On lock-in or timeout: `input.blur()` (the keyboard drops), then `window.scrollTo({ top: 0, behavior: "instant" })`, so the stage is fully visible for the goal.

**Desktop, anchored list:**
- Below the input (`top: 100% + 4px`), same width as the input + Lock in row.
- `--fk-bg-raised`, 1px `--fk-border-strong`, `.notch-panel`, **6 visible rows** (design-system §3.4 ASCII), limit 8, scroll beyond that.
- `transform-origin: top center`.

**Keyboard map (all breakpoints):**

| Key | List closed | List open |
| --- | --- | --- |
| `ArrowDown` | Opens list if the query has results; active = rank 1 | Next rank (mobile upward sheet: previous rank, see above); stops at the end, no wrap |
| `ArrowUp` | Nothing | Previous rank (mobile: next); from rank 1 → no active row (back to the text) |
| `Enter` | Lock in raw text (if non-empty) | Active row → lock in that entity; no active row → lock in raw text |
| `Escape` | Nothing (never clears typed text) | Close list, keep text, clear active |
| `Tab` | Moves to `Lock in` | Closes list, moves to `Lock in` |
| Printable key while focus is elsewhere (desktop, `answering.typing`) | Focus the input and insert the character ("type-to-answer") | n/a |

**Pointer rules:**
- Selection fires on `pointerup` only when the `pointerdown` was on the same row, travel was < 8 px, and the list did not scroll in between. Scrolling the sheet never locks in by accident.
- `pointerdown` on rows calls `preventDefault()` (mouse/pen), so the input keeps focus and the list stays open until the selection resolves.
- **List-shift guard:** ignore a `pointerup` that lands < 150 ms after the result set re-rendered. Rows that moved under the finger cannot be selected.

**Empty state:** at ≥ 3 chars with no results, the list shows one non-interactive line (not an option): `No match in the list. You can still lock in what you typed.` (`text-sm`, `--fk-text-secondary`). A debounced (400 ms) polite announcement reports the count: `4 suggestions`, or `No suggestions`.

**Lock-in states** (input + `LockInButton` together):

| State | Input | Lock in button |
| --- | --- | --- |
| `locked` (preview) | §1.4 | Disabled style, `aria-disabled` |
| `ready`, empty | Normal | Disabled style |
| `ready`, has text | Normal | Primary plinth `Lock in` |
| `submitting` | `aria-disabled`, beforeinput guard, krill spinner 12×12 right inside the field; after 600 ms add the helper line `Checking…` | Face `--fk-bg-raised`, lucide `Check` + `Locked in`, no plinth, not pressable |
| `correct` (at verdict) | 1px → 2px `--fk-emerald` edge + `Check` icon | `Locked in` |
| `wrong` (at verdict) | 2px `--fk-danger` edge + `X` icon | `Locked in` |
| `timeout` | 2px `--fk-danger` edge, `Time's up` label | Disabled |

Double fire (Enter + click, or two taps) is blocked by a `submittingRef` set synchronously before the async call.

### 1.8 Phase D: Full time (match summary card)

On `MATCH_COMPLETED`: the HUD returns to lobby mode (wordmark, Krill Coins, theme, sound), the bottom tab bar returns, and the stage goes to `SET_PHASE summary` (the striker celebrates if `correctCount > 0`). The summary card replaces the control panel / under-stage column and **scrolls** on mobile.

```
┌ FULL TIME ─────────────── CASUAL ┐   header: Jersey k=2 gold + mode chip (+ `Sample` tag in practice build)
│ Total                            │
│ 270                              │   Jersey 10 k=3 tabular, gold, count-up
│ Base score 245 · Skin bonus +25  │   Casual breakdown (emerald bonus) | Daily/Ranked: "Base score 245 / 700"
│ [🦐 +40 Krill Coins] [+1 Gacha Ticket]│ rewards (ticket chip only if > 0)
├──────────────────────────────────┤
│ ▮ ▮ ▮ ✕ ▮ ▮ ▮                     │   shot strip: 7 cells (number · heat column · points)
│ 1 2 3 4 5 6 7                     │
├──────────────────────────────────┤
│ 1  ●●○○○ INSIDE THE BOX  <answer> +25 ▾ │ shot list (disclosure rows, 56px)
│ 2  …                                    │
│ …                                       │
├──────────────────────────────────┤
│ [          SHARE RESULT          ]│   primary plinth
│ [ PLAY AGAIN ]   [ SWITCH MODE ]  │   secondary pair (Daily: "Play Casual" replaces "Play again")
│ Leaderboard rank arrives with accounts. │ muted note until PB12
│ Report missing answer             │   text button
└──────────────────────────────────┘
```

| Part | Spec |
| --- | --- |
| Header | `FULL TIME` (glossary `Full time` as display UPPERCASE), Jersey 10 k=2, `--fk-gold`. `tabIndex={-1}` focus target. Mode chip right. |
| Total | Label `Total` (Barlow 500 `text-sm`, secondary). Value Jersey 10 k=3 mobile / k=4 desktop, tabular, gold, counts up over 600 ms (rare celebratory moment). Casual: `Base score 245 · Skin bonus +25` with the bonus in emerald. Daily / Ranked: `Base score 245 / 700` (`maxBaseScore`). Ranked adds `Cosmetic only · no bonus in Ranked`. |
| Rewards | `KrillIcon` + `+40 Krill Coins` in `--fk-krill` on its 14% tint (5.40 / 4.99:1). Value is `summary.krillCoinsEarned` (economy TBD, PRD §11.3). `+N Gacha Ticket(s)` chip only if `gachaTicketsEarned > 0`. |
| **Shot strip** | `ShotStrip`: 7 equal cells (mobile `(312 − 6×4)/7 ≈ 41 px` wide, 64 px tall): prompt number (`text-xs`, muted), a heat column (same design as the HUD tracker at 2× size: 12 px wide, steps 5 × 5 px), points (`text-xs` tabular). Each cell is a `<button aria-controls="shot-row-N">` that expands row N and scrolls it into view (`block: "nearest"`, smooth only under full motion). Default expanded row: the **best shot** (highest points; ties → earliest), labelled `Best shot` in its expanded body. |
| **Shot list** | `ShotList` of 7 `ShotRow` disclosures (`<button aria-expanded>` header, 56 px). Collapsed: `#` · `GoalPips` · tier chip · your answer (ellipsis) · points right (`+75`; Casual adds `+11` in emerald after it). Expanded body: prompt text, era badge, `Your answer: …` (with `Matched: <canonical>` when different), animation label, pick rate (hidden when null), upgrade chip, and on misses a `Report missing answer` link prefilled with this prompt. |
| Actions | `Share result` (primary, full width) · `Play again` (secondary; same mode, straight to `starting`) · `Switch mode` (secondary; to the lobby with focus on the selected mode card). Daily: `Play again` is replaced by `Play Casual`. |
| Leaderboard | Until PB12: muted `Leaderboard rank arrives with accounts.` No fake rank. |

**Share result** (`ShareResultButton`):
1. Text = `formatMatchShareText(summary)` from `src/engine/match/shareResult.ts`. That is the **single source**; the UI never builds share text. Required properties (assert in tests): no prompt text, typed input or answer names, because Daily packs are shared by everyone that day; one symbol per shot in order (`GOAL_OUTCOME_SHARE_SYMBOLS`); Casual shows `Base + Skin bonus` separately; Daily/Ranked show `/ 700`. Copy alignment for engineering: use the glossary's sentence case (`Full time`, `Skin bonus`, `Base`). The current strings use `Full Time:` and `Skin Bonus`. Append a `{shareUrl}` line only once the domain is decided (PRD §11.1).
2. If `navigator.share` exists **and** the pointer is coarse: call it with `{ text }`. An `AbortError` (the user cancelled) is silent.
3. Otherwise `navigator.clipboard.writeText(text)` → toast `Result copied`.
4. If the clipboard is unavailable or rejects: open `ShareSheet`, titled `Share result`, with a read-only `<textarea>` preview (selected on open), a `Copy` button (retries the clipboard; on success, toast + close) and `Close`.

**Report missing answer** (`ReportMissingAnswerSheet`): title `Report missing answer`. Fields:
- `Prompt` (select of the 7 prompts as `Prompt 3 · <first 40 chars>`, prefilled from the row that opened it, else the first miss);
- `Answer you think should count` (text, 16 px, required);
- `Note (optional)` (textarea, 3 rows).

Actions: `Send report` (primary) · `Cancel`. On success: close + toast `Thanks — report saved`. PB02 interim copy under the form: `Reports are saved on this device until reporting goes live.` (contract gap §4.4).

### 1.9 Secondary tabs in PB02 (Locker Room, Gacha, Leaderboard)

Every control either works or is visibly disabled with a reason (`aria-disabled` + `aria-describedby` to the reason text). No dead links. The stage stays in place across tabs (hybrid shell); tab content swaps **instantly**. Roadmap labels use a muted chip `Roadmap` plus the sentence below. Internal PB IDs are dev-build honesty and must be removed before launch (PB16 checklist).

| Tab | Content | Roadmap line |
| --- | --- | --- |
| **Locker Room** | 2×2 grid of the 4 `SYNTHETIC_FIXTURE_SKINS` cards (rarity frame per design-system §2.5, glyph + code, clean name, category label, `#10` jersey). Tap = **equip** (real: persists via the preferences repo and the stage swaps rig live). The equipped card shows `Equipped`. Below the grid, the equipped skin's perks: `In Casual: +10% score bonus · +10% Krill Coins` / `In Daily and Ranked: cosmetic only`. `Sample skins` tag. | `Category filters, 96×128 portraits and animation previews arrive in PB08.` |
| **Gacha** | `Starter Mix` banner card (fixture). `Target drop rates` table from `SKIN_RARITY_DROP_RATES` (C 55% · R 27% · SR 12% · SSR 5% · UR 1%, labelled `Planned rates`). Pity tracker `Epic or better within 10 pulls: 0/10` and `Legendary within 50 pulls: 0/50` (static). `Pull ×1` / `Pull ×10` buttons disabled with the reason `Pulls open in PB08.` | `Full Gacha with pity, duplicates to Jersey Shards and the Shard Shop arrives in PB08.` (PRD wording; the brief's "crafting" is not a PRD feature.) |
| **Leaderboard** | Segmented control `Daily` · `Weekly Ranked` · `Global` (`role="tablist"`). Rows from the local repository fixtures (`Sample data` tag; names like `FixtureStriker01` as-is). Rank and score Barlow tabular; the current player is not faked into the list. Below: `Your recent matches (this device)` from `MatchRepository.listRecentMatches(5)`: real data, mode chip + total + date. | `Live rankings arrive with accounts in PB10–PB12.` |

---

## 2. Choreography & motion spec

All values come from the design-system tokens: `--ease-out`, `--ease-in-out`, `--ease-drawer`, `--dur-press` 140, `--dur-fast` 160, `--dur-base` 220, `--dur-sheet` 320. New **timing constants** (not CSS tokens) go in `src/components/match/timing.ts`:

```ts
export const MATCH_UI_TIMING = {
  kickoffPlateHoldMs: 440,     // KICK OFF! plate hold between 160ms in / 160ms out
  revealHoldMs: 2000,          // reading hold after stage completion
  skipGuardMs: 400,            // min time from impact before skip is honoured
  impactFallbackMs: 750,       // until the stage emits an impact event (§4.4)
  completeFallbackPadMs: 1000, // durationMs + pad → synthetic STAGE_COMPLETE
  pointsCountUpMs: 400,        // design-system §5.3
  totalCountUpMs: 600,         // Full time total
  checkingLabelDelayMs: 600,   // "Checking…" appears only on slow verdicts
  listShiftGuardMs: 150,
  toastMs: 2500,
  summaryRowDelaysMs: [0, 40, 75, 105, 130, 150, 165],
} as const;
```

**Frequency gate (`animate` step 1).** A match is ~7 prompts and a session may be several matches, so per-prompt surfaces are "tens of times a day" and get subtle-or-nothing motion. Full time and the goal banner are "rare/celebratory" and get the delight budget. Anything keyboard-triggered (suggestion navigation, Escape, Enter) is **not animated**.

### 2.1 Lobby → match (`Kick off`)

| Element | Role | Starts | Duration | Motion | Relationship |
| --- | --- | --- | --- | --- | --- |
| Kick off button | Feedback | 0 (press) | 140 | plinth press (§5.2) | — |
| Lobby panel content | Support (exit) | `MATCH_CREATED` (r) | 120 | opacity 1→0, taken out of flow at once (`position: absolute`) | Together with the prompt card entering (crossfade) |
| Prompt card content | **Lead** | r | 160 | opacity 0→1 + `translateY(6px→0)`, `--ease-out` | — |
| Bottom tab bar (mobile) | Support (exit) | r | 200 | `translateY(0→100%)`, `--ease-out` | Together; `position: fixed`, so no gap to close |
| HUD contents (lobby → match) | Decoration | r | 160 | opacity swap only | Together |
| Stage | Static (Pixi handles `SET_PHASE preview`) | — | — | — | — |

### 2.2 Prompt N preview (3 s)

| Element | Role | Starts | Duration | Motion |
| --- | --- | --- | --- | --- |
| Prompt text + category + era | **Lead** (one unit) | 0 | 160 | opacity + `translateY(4px→0)`; the three appear together (one entrance per container) |
| Preview ring | State | 0 | remaining preview ms | stroke fill, `linear` |
| Input lock styling | Static | — | — | instant |

From prompt 2 on, the previous prompt's content leaves in 120 ms opacity at the same instant (crossfade, `popLayout` semantics). The card container never animates.

### 2.3 Kickoff (preview → answering)

| Element | Role | Starts | Duration | Motion |
| --- | --- | --- | --- | --- |
| Ring → numeral, bar appears full | State | 0 | 0 | **instant** (design-system §5.3) |
| Countdown fill | State | 0 | msLeft | `clip-path` `linear` |
| Input edge (subtle → strong), lock icon out | State | 0 | 160 | `border-color` `ease`; icon removed instantly |
| `KICK OFF!` stage plate | Decoration | 0 | 160 in · 440 hold · 160 out | in: opacity + `scale(0.96→1)` `--ease-out`, origin centre; out: opacity only |
| Focus → input | — | 0 | — | desktop only, `preventScroll` |

### 2.4 Lock-in → verdict → impact → hold → next

| Element | Role | Starts | Duration | Motion | Relationship |
| --- | --- | --- | --- | --- | --- |
| Lock in press | Feedback | 0 | 140 | plinth press | — |
| Suggestion list | — | 0 | 0 | removed instantly (keyboard/selection triggered) | — |
| Input → `Locked in`, bar + numeral freeze | State | 0 | 0 | instant | Together |
| Mobile: blur + scroll to top | — | 0 | — | instant (the keyboard dismissal is the motion) | — |
| Input edge → emerald / danger | State (feedback) | verdict (v) | 160 | `border-color` `ease` | Cause → effect after lock-in |
| Stage `PLAY_ANIMATION` | — | v | stage-owned | Pixi | — |
| **Stage banner** | **Lead** | impact (i) | 220 in | opacity 0→1 + `scale(0.94→1)`, `--ease-out`, origin centre; never from 0 | Lands on the impact frame |
| Shot tracker column N | Support | i | 220 | `scaleY(0→1)`, origin bottom, `--ease-out` | Together with the banner (same moment) |
| HUD score | Support | i | 400 | tabular count-up in tier steps | Together |
| Reveal panel (replaces input row) | Support | i + 60 | 160 | opacity + `translateY(4px→0)`; the input row leaves in 120 ms opacity at i (crossfade) | Overlaps the banner by design: banner first, panel 60 ms behind |
| Points count-up in panel | Support | i + 60 | 400 | count-up | Together with the panel |
| Skin bonus pill | Decoration | i + 460 | 160 | opacity only | Sequence: lands as the base count settles (cause → effect: base, then bonus) |
| Pick-rate line | Support | with the panel | — | no own motion (carried by the panel) | Carry |
| Next prompt hold underline | State | stage complete (c) | 2000 | `scaleX` from left, `linear` (a progress fill, never distorted) | — |
| Banner exit | — | advance (a) | 160 | opacity only | Exits are simultaneous and shorter |
| Reveal panel → input row | — | a | 120 out / 160 in | crossfade (the next prompt's §2.2 entrance is the lead) | Together with the banner exit |

**Interruption:**
- Skip during `reveal.playing`: `RESET_STAGE`, then the banner exit and panel crossfade start from their current values (CSS **transitions**, not keyframes, so they retarget).
- Re-entrant advance is blocked by `advancingRef`.
- A verdict arriving after the deadline is simply rendered.
- Deadline hit while `submitting`: stay `Locked in`; the server decides within its 1.5 s tolerance.
- If `ANSWER_SUBMITTED` and `TIMED_OUT` race, the first event wins in the reducer (a pure reducer makes this testable).

### 2.5 Prompt 7 → Full time

| Element | Role | Starts | Duration | Motion |
| --- | --- | --- | --- | --- |
| Banner + reveal panel | exit | 0 | 120 | opacity |
| Summary header + Total block | **Lead** | `MATCH_COMPLETED` (m) | 220 | opacity + `translateY(8px→0)` |
| Total count-up | Lead (cont.) | m + 100 | 600 | tabular count-up, `--ease-out`-shaped sampling |
| Shot strip | Decoration | m | 220 | opacity only (together with the header) |
| Shot list rows 1–7 | Support | m + `summaryRowDelaysMs[i]` | 220 each | opacity + `translateY(8px→0)` (D9) |
| Actions (Share / Play again / Switch mode) | Support | m | 160 | opacity only; **clickable from m**; never waits for the stagger (`choreograph` rule 4) |
| Bottom tab bar (mobile) | Support | m | 220 | `translateY(100%→0)`, `--ease-out` |
| HUD (match → lobby) | Decoration | m | 160 | opacity swap |

The container does not animate (one entrance per container): only its children do.

### 2.6 Focus management

| Moment | Desktop (fine pointer) | Mobile (coarse pointer) |
| --- | --- | --- |
| App / lobby open | No focus steal | No focus steal |
| `MATCH_CREATED` / each preview start | Focus the prompt card (`tabIndex=-1`, `preventScroll`) so screen readers read it; the Kick off button vanishes, so focus must land somewhere | Same (a non-input focus raises no keyboard and causes no scroll) |
| Kickoff | `input.focus({ preventScroll: true })` | **No programmatic focus.** Programmatic focus from a timer does not raise the iOS keyboard and can cause scroll jumps. If the player tapped the field during preview, it is already focused and typing works at once (V-3, V-4). |
| Lock-in | Focus stays on `Locked in` until impact, then moves to `Next prompt` | `blur()` the input at lock-in; at impact focus `Next prompt` with `preventScroll` (a button raises no keyboard) |
| Timeout | Same as lock-in | Same |
| Full time | Focus the `FULL TIME` heading | Same, `preventScroll` |
| Sheet open | Focus its first control; trap Tab; `Escape` closes; everything behind is `inert` | Same; swipe-down also closes (velocity > 0.11 px/ms, design-system §5.3) |
| Sheet close | Return focus to the trigger. Match menu exception: if still `answering`, return to the **input** (desktop) | Return to the trigger (never re-focus the input, which would pop the keyboard unexpectedly) |
| `Switch mode` | Focus the selected mode card | Same |

### 2.7 Screen-reader announcements (`MatchAnnouncer`)

One visually hidden `aria-live="polite"` region owned by the match screen. Nothing else in the match is live, which avoids double speech.

| Event | Text |
| --- | --- |
| Preview start | `Prompt 3 of 7. Player. Get ready.` |
| Kickoff | `Kick off. 25 seconds.` (actual total) |
| 10 s / 5 s | `10 seconds` / `5 seconds` |
| Timeout | `Time's up` |
| Result at impact | `Screamer! 75 points, plus 11 skin bonus. Picked by 4.2% of players.` (omit the parts that don't apply) / `Saved! No goal.` |
| Full time | `Full time. Total 270.` |

### 2.8 Sheets, toasts, tabs

| Surface | Enter | Exit | Reduced motion |
| --- | --- | --- | --- |
| Bottom sheet (mobile, < 1024) | `translateY(100%→0)` 320 `--ease-drawer`; backdrop `--fk-scrim` opacity 0→1 220 | 200 `translateY(100%)` + backdrop fade | opacity only, ≤ 200 |
| Dialog (desktop ≥ 1024) | centred panel, opacity + `scale(0.96→1)` 220 `--ease-out` (modal: centred origin) | 160 opacity | opacity only |
| Toast | `translateY(8px→0)` + opacity 220 `--ease-out` (**transition**, retargets if re-fired) | 160 same path, reversed | opacity only |
| Tab switch | instant | instant | — |

Toast position: mobile above the tab bar (`bottom: 64px + safe-area + 12px`), or `bottom: 16px + safe-area` during a match; desktop bottom-centre 24 px. Auto-dismiss 2500 ms, paused while `document.hidden`.

### 2.9 Reduced motion (`data-motion` / `prefers-reduced-motion`, design-system §5.4)

| Surface | Full | Reduced |
| --- | --- | --- |
| Prompt content swap, reveal panel, summary header | opacity + small translate | opacity only, 160–200 ms |
| Stage banner, `KICK OFF!` plate | opacity + scale | opacity only |
| Shot tracker column fill | `scaleY` 220 | instant |
| Score / points / Total count-up | count-up | final value set at once |
| Summary row stagger | 7-step cadence | all rows fade together (200 ms) |
| Critical numeral pulse | 1 Hz held swap | off (constant critical colour) |
| Countdown bar, preview ring, Next-prompt hold underline | linear | **unchanged** (information) |
| Hazard stripes | static pattern | static pattern |
| Plinth press | translate + scale | colour darken 8% (existing CSS) |

Implementation: transform-based classes use the existing `.motion-move` pattern (transform suppressed under reduce), and JS count-ups read the resolved `effectiveReducedMotion` boolean already computed in the shell.

### 2.10 Feel check (cannot be judged from code)

Record on a real phone and scrub frame by frame:
1. Does the banner land **on** the ball hitting the net? Tune `impactFallbackMs` until the stage emits real impact events.
2. Does the 60 ms banner → panel offset read as one gesture or as two separate events?
3. Is the 2000 ms reading hold long enough to read `Picked by …` on prompt 1, and too long by prompt 7? (Candidate: 2000 → 1600 ms after the first prompt of a session. Decide after testing, not now.)
4. Does the 1 Hz critical numeral swap read as urgency without nagging?

---

## 3. Component architecture contract

### 3.1 File tree

```
src/engine/match/          // EXISTS (engineering): reuse, do not duplicate
  matchReducer.ts         // game truth: MatchEngineState, START_MATCH … RESET_TO_LOBBY, pendingStageCommand
  normalize.ts            // rankAutocompleteSuggestions, AutocompleteEntity, AutocompleteSuggestion
  casualBonus.ts          // getEffectiveAnswerDurationMs, hasAvailableMatchHint, score breakdown
  shareResult.ts          // formatMatchShareText (single share-text source)
  entityCatalog.ts        // SYNTHETIC_ENTITY_CATALOG (sample, prompt-agnostic)
  bannerFit.ts            // NEW: WIDEST_BANNER_FONT_PX = 124 + MISS_BANNER_TITLE_BY_ANIMATION + bannerKForStage(stageCssWidth) – pure
src/components/match/
  MatchScreen.tsx         // Play tab body: picks Lobby | MatchColumn | FullTimeCard from useMatchFlow
  matchUiReducer.ts       // pure UI beats over MatchEngineState (§1.1): starting, submitting, reveal beats, finishing
  useMatchFlow.ts         // engine reducer + UI reducer + effects (repos, timers, stage dispatch, visibility); single owner
  useDeadlineClock.ts     // second-aligned countdown from perf deadline → { seconds, msLeft, state }
  useVisualViewportRows.ts// suggestion rows budget (§1.7); never touches stage fit
  useEnterGuard.ts        // fresh-keydown + time guard for skip
  timing.ts               // MATCH_UI_TIMING
  MatchAnnouncer.tsx
  hud/MatchHud.tsx  hud/ModeChip.tsx  hud/ShotTracker.tsx  hud/ScoreReadout.tsx  hud/MatchMenuSheet.tsx
  lobby/PlayLobby.tsx  lobby/ModeCard.tsx  lobby/EquippedStrikerPlate.tsx  lobby/KickOffButton.tsx
  prompt/PromptCard.tsx  prompt/CategoryBadge.tsx  prompt/EraBadge.tsx  prompt/PreviewRing.tsx
  prompt/CountdownBar.tsx  prompt/CountdownNumeral.tsx  prompt/HintButton.tsx
  answer/AnswerCombobox.tsx  answer/SuggestionList.tsx  answer/SuggestionRow.tsx  answer/LockInButton.tsx
  reveal/StageBanner.tsx  reveal/KickOffPlate.tsx  reveal/RevealPanel.tsx  reveal/NextPromptButton.tsx
  summary/FullTimeCard.tsx  summary/ShotStrip.tsx  summary/ShotList.tsx  summary/ShotRow.tsx
  summary/ShareResultButton.tsx  summary/ShareSheet.tsx  summary/ReportMissingAnswerSheet.tsx
  shared/GoalPips.tsx  shared/HeatColumn.tsx   // HeatColumn reused by ShotTracker and ShotStrip
src/components/ui/
  Sheet.tsx               // bottom sheet <1024 / dialog ≥1024; focus trap, inert background, Escape, swipe
  Toast.tsx               // single toaster, transitions, paused on hidden
src/components/tabs/
  LockerRoomPreview.tsx  GachaPreview.tsx  LeaderboardPreview.tsx  RoadmapNote.tsx
```

**Shell integration:**
- `FootballKrillionShell` owns `useMatchFlow`, so its header can switch to `MatchHud` and hide nav while `flow.isInMatch`.
- It passes `flow` to `MatchScreen`.
- `PixelStadiumStage` gains `overlay?: ReactNode`, rendered in the existing z-10 layer. The current `overlayBanner` prop is removed once `StageBanner` replaces it.
- It also gains `onAnimationEvent?(e: { type: "impact" | "complete"; animationId: GoalAnimationId })`. Until the engine emits `impact`, `useMatchFlow` derives `complete` from `onStateChange` and uses `impactFallbackMs`.
- The PB01 sandbox (tier previewer, telemetry, `pb01-sandbox-input`) moves behind `?debug=1` (D12).

### 3.2 Props contracts

```ts
import type { GameMode, GoalAnimationId, GoalOutcome, GoalTier } from "@/contracts/game";
import type { AnswerEvaluationResult, MatchSummary, PromptCategory, TriviaPromptPublic } from "@/contracts/trivia";
import type { CasualSkinBonusEffect, SkinDefinition } from "@/contracts/skins";
import type { AutocompleteSuggestion } from "@/engine/match/normalize";

// ---------- shared ----------
export type ShotEntry =
  | { readonly status: "upcoming" }
  | { readonly status: "current" }
  | { readonly status: "goal"; readonly tier: GoalTier; readonly points: number }
  | { readonly status: "miss" };

export interface GoalPipsProps { readonly outcome: GoalOutcome; readonly size?: "sm" | "md" }      // 6px / 8px pips
export interface HeatColumnProps { readonly entry: ShotEntry; readonly size: "hud" | "hudLg" | "strip" }

// ---------- lobby ----------
export interface PlayLobbyProps {
  readonly selectedMode: GameMode;
  readonly onSelectMode: (mode: GameMode) => void;
  readonly equippedSkin: SkinDefinition | null;
  readonly dailyResetAtIso: string;            // next 00:00 UTC
  readonly isStarting: boolean;                // "starting" state
  readonly onKickOff: () => void;
  readonly onChangeStriker: () => void;        // → Locker Room tab
  readonly isPracticeBuild: boolean;           // shows the footnote
}
export interface ModeCardProps {
  readonly mode: GameMode;
  readonly selected: boolean;
  readonly onSelect: () => void;
  readonly casualPerks: readonly CasualSkinBonusEffect[]; // from resolveEffectiveSkinBonuses("casual", skin)
  readonly dailyResetAtIso?: string;
}
export interface EquippedStrikerPlateProps { readonly skin: SkinDefinition | null; readonly mode: GameMode; readonly onPress: () => void }

// ---------- HUD ----------
export interface MatchHudProps {
  readonly mode: GameMode;
  readonly promptIndex: number;                // 0-based
  readonly totalPrompts: number;               // MATCH_CONFIG.promptsPerMatch
  readonly shots: readonly ShotEntry[];        // length === totalPrompts
  readonly baseScore: number;
  readonly skinBonusScore: number;
  readonly skinBonusActive: boolean;           // isSkinBonusActive(mode)
  readonly compact: boolean;                   // 40px while keyboard open (mobile)
  readonly onOpenMenu: () => void;
}
export interface MatchMenuSheetProps {
  readonly open: boolean;
  readonly clockRunning: boolean;              // preview/answering → "The clock keeps running…"
  readonly onClose: () => void;
  readonly onQuitConfirmed: () => void;
  // sound / theme / motion handlers are the shell's existing callbacks
}

// ---------- prompt ----------
export type PromptPhase = "preview" | "answering" | "reveal";
export interface PromptCardProps {
  readonly prompt: TriviaPromptPublic;
  readonly promptIndex: number;
  readonly totalPrompts: number;
  readonly phase: PromptPhase;
  readonly hintText: string | null;             // MatchEngineState.activeHint?.hintText for this prompt
  readonly verdict: "correct" | "wrong" | "timeout" | null; // meta-row ✓ Goal / ✕ No goal in reveal
  readonly timerSlot: React.ReactNode;          // PreviewRing | CountdownNumeral (+ extra-time chip)
  readonly hintSlot: React.ReactNode | null;    // HintButton | "Time's up" label | null
  readonly bar: React.ReactNode;                // CountdownBar
  readonly headingRef: React.Ref<HTMLDivElement>;
}
export interface PreviewRingProps { readonly endsAtPerfMs: number; readonly durationMs: number }
export interface CountdownBarProps {
  readonly deadlinePerfMs: number;
  readonly totalMs: number;                    // from the deadline, includes Casual extra time
  readonly frozenMsLeft: number | null;        // set at lock-in / timeout
}
export interface CountdownNumeralProps {
  readonly deadlinePerfMs: number;
  readonly frozenMsLeft: number | null;
  readonly reducedMotion: boolean;             // disables the critical pulse
}
export interface HintButtonProps { readonly state: "available" | "loading"; readonly onRequest: () => void }
// Visibility (all four rules, §1.5) is decided by useMatchFlow; HintButton never re-checks mode.

// ---------- answer ----------
export type AnswerSubstate = "locked" | "ready" | "submitting" | "correct" | "wrong" | "timeout";
// AutocompleteSuggestion is imported from the engine: { entity, score, matchKind, matchedAlias?, highlightRanges, aliasHighlightRanges? }
export interface AnswerComboboxProps {
  readonly substate: AnswerSubstate;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly suggestions: readonly AutocompleteSuggestion[];
  readonly placement: "above-card" | "above-input" | "below"; // mobile normal / mobile fallback / desktop
  readonly maxVisibleRows: number;            // 2–4 mobile, 6 desktop
  readonly onSubmitSuggestion: (s: AutocompleteSuggestion) => void; // lock-in (PRD §3.2)
  readonly onSubmitRaw: (text: string) => void;
  readonly inputRef: React.Ref<HTMLInputElement>;
  readonly describedById: string;             // hidden "{n} seconds left"
}
export interface LockInButtonProps { readonly state: "disabled" | "ready" | "locked"; readonly onPress: () => void }

// ---------- reveal ----------
export interface StageBannerProps {
  readonly outcome: GoalOutcome;
  readonly animationId: GoalAnimationId;       // title resolved per animation (D10)
  readonly stageCssWidth: number;              // from onFitChange → bannerKForStage
  readonly visible: boolean;
}
export interface KickOffPlateProps { readonly visible: boolean; readonly stageCssWidth: number }
export interface RevealPanelProps {
  readonly result: AnswerEvaluationResult;
  readonly rawInput: string;
  readonly skinBonusActive: boolean;
  readonly isLastPrompt: boolean;
  readonly hold: { readonly startedAtPerfMs: number; readonly durationMs: number; readonly paused: boolean } | null;
  readonly onNext: () => void;
  readonly nextRef: React.Ref<HTMLButtonElement>;
}

// ---------- summary ----------
export interface FullTimeCardProps {
  readonly summary: MatchSummary;
  readonly prompts: readonly TriviaPromptPublic[];
  readonly rawInputs: readonly string[];        // what the player typed, per prompt
  readonly onShare: () => void;
  readonly onPlayAgain: () => void;             // Daily: renders "Play Casual" and switches mode
  readonly onSwitchMode: () => void;
  readonly onReport: (promptIndex: number | null) => void;
  readonly headingRef: React.Ref<HTMLHeadingElement>;
}
export interface ShotStripProps { readonly results: readonly AnswerEvaluationResult[]; readonly expandedIndex: number; readonly onSelect: (i: number) => void }
export interface ShotListProps extends ShotStripProps { readonly prompts: readonly TriviaPromptPublic[]; readonly rawInputs: readonly string[]; readonly skinBonusActive: boolean; readonly onReport: (i: number) => void }
export interface ShareSheetProps { readonly open: boolean; readonly text: string; readonly onClose: () => void; readonly onCopied: () => void }
export interface ReportMissingAnswerSheetProps {
  readonly open: boolean;
  readonly prompts: readonly TriviaPromptPublic[];
  readonly initialPromptIndex: number | null;
  readonly onSubmit: (r: { promptId: string; answer: string; note: string }) => Promise<void>;
  readonly onClose: () => void;
}
```

### 3.3 `useMatchFlow` responsibilities (single owner)

1. Runs the engine reducer (`matchReducer.ts`) for game truth and `matchUiReducer.ts` for UI beats. Calls repositories: the pack fetch / `createMatch`, `evaluateAnswer` → engine `SUBMIT_ANSWER`, `recordAnswerResult`, `completeMatch`; later `startNextPrompt` (gap).
2. Converts ISO deadlines to perf time once (§1.1) and feeds the engine `nowMs` from that clock.
3. Dispatches each new `pendingStageCommand` (by `stageCommandSeq`) to the stage, plus `RESET_STAGE` on skip/quit. It maps stage `onStateChange` exits from `animating_*` to "stage complete", and impact via `onAnimationEvent` or the fallback.
4. Owns timers (preview end, deadline, hold, fallbacks). Pauses the hold on `visibilitychange` and while the menu is open. Re-syncs on visible.
5. Exposes derived view data: `shots`, `answerSubstate`, `hintVisible` (the four rules), `placement` / `maxVisibleRows` (from `useVisualViewportRows`), `announcement`.
6. Guards: `submittingRef`, `advancingRef`, `kickoffRef`.

Unit-test targets (pure): `matchUiReducer` transitions and races (§2.4 interruption), `bannerKForStage` (320→2, 366→2, 427→3, 480→3, 640→4), miss title by `animationId`, share text from `formatMatchShareText` (no answers / prompt text ever present), hint visibility rules, the `ceil` numeral (`0` only at ≤ 0 ms).

### 3.4 Copy deck (exact strings)

| Key | String |
| --- | --- |
| Lobby heading | `Choose a mode` |
| CTA | `Kick off` · loading `Warming up…` |
| Practice note | `Practice build: prompts are sample data and scores stay on this device.` |
| Mode lines | see §1.2 |
| Phases | `Get ready…` · `KICK OFF!` (stage plate) · `Time's up` |
| Input | placeholder `Type a name…` (locked: `Get ready…`) · `Lock in` · `Locked in` · `Checking…` |
| Empty list | `No match in the list. You can still lock in what you typed.` |
| Alias chip | `via {alias}` |
| Extra time chip | `+{n}s skin bonus` |
| Hint | `Hint` · `Hint · Country: {v}` · `Hint · Era: {v}` |
| Reveal | `— not on the list` · `No answer — time's up` · `+{n} pts` · `+{n} skin bonus` · `Picked by {p}% of players` · `Picked by under 0.1% of players` · `Upgraded from {TIER}` · `Next prompt` · `Full time` |
| Menu | `Match menu` · `The clock keeps running while this is open.` · `Paused between prompts.` · `Back to match` · `Quit match` · `Quit this match?` · `This match won't be saved.` · `Keep playing` |
| Summary | `FULL TIME` · `Total` · `Base score` · `Skin bonus` · `Krill Coins` · `Best shot` · `Share result` · `Play again` · `Play Casual` · `Switch mode` · `Report missing answer` · `Leaderboard rank arrives with accounts.` |
| Share | `Result copied` · sheet `Share result` · `Copy` · `Close` |
| Report | `Report missing answer` · `Prompt` · `Answer you think should count` · `Note (optional)` · `Send report` · `Cancel` · `Thanks — report saved` · `Reports are saved on this device until reporting goes live.` |
| Errors | `Couldn't start the match. Try again.` · `Hint unavailable for this prompt.` · `Connection lost — retrying…` · `Couldn't reach the referee. Retry` |

---

## 4. States, errors & integration notes

### 4.1 Error and edge states

| Situation | Behaviour |
| --- | --- |
| `createMatch` fails | Back to the lobby, toast `Couldn't start the match. Try again.` |
| `evaluateAnswer` fails | Keep `Locked in`; inline `Connection lost — retrying…`; retry twice (300 ms, 900 ms); then `Couldn't reach the referee. Retry` (button). The server's deadline tolerance applies, and the client never re-opens the input. |
| Stage renderer error (WebGL) | The match still runs (DOM-only). The banner renders over the bezel; auto-advance uses the fallback timers. |
| Tab hidden during answering | Clock keeps running (server). On return: re-sync the bar; if past the deadline, go straight to the timeout flow. |
| Orientation change / resize mid-answer | Layout reflows; stage N stays frozen while the input is focused (existing). |
| Prompt text > 3 lines / era > 2 lines | Rendered in full; the column scrolls (§1.7 binding constraint). Reported to PB03 as a content-length violation. |

### 4.2 Theme and motion

- All colours are token-driven, so Winter Krillion needs no PB02-specific overrides.
- The theme toggle mid-match (Match menu) swaps tokens instantly and sends `SET_THEME` to the stage.
- The Christmas tokens `--fk-pine` / `--fk-crimson` are **not** used by any PB02 component (they are fill-only, design-system §2.6).

### 4.3 Sound hooks (implemented in PB05, named now)

`lock_in` (press) · `kickoff_whistle` (preview → answering) · `tick` (each second ≤ 5 s, matching the numeral pulse) · `time_up` · `goal_{tier}` / `miss` (at impact) · `full_time_whistle`. All are emitted from `useMatchFlow` events, never from components.

### 4.4 Contract gaps (engineering to add; PB02 UI degrades safely until they exist)

| Gap | Needed shape (suggestion) | PB02 behaviour until added |
| --- | --- | --- |
| Miss banner titles | Fix `GOAL_ANIMATIONS.miss_hit_the_woodwork.bannerTitle` → `OFF THE WOODWORK!`, `miss_skied_over_the_bar` → `OVER THE BAR!` | `bannerFit.ts` holds the glossary map keyed by `animationId` |
| Per-prompt deadlines | `MatchState.previewEndsAtIso`, `MatchState.answerDeadlineIso` (server-authoritative, includes extra time) | Derive from `promptStartedAtIso` + `MATCH_CONFIG` + the skin's `extra_time_seconds` |
| Advancing prompts | `MatchRepository.startNextPrompt(matchId): Promise<MatchState>` | Local reducer advances `currentPromptIndex` |
| Quit | `MatchRepository.quitMatch(matchId)` | Local discard |
| Hint source | `TriviaRepository.requestHint(matchId, promptId): Promise<{ kind: "country" \| "era"; value: string } \| null>` (server reads `hintCountry` / `hintEra` of the most-picked valid answer) | Local adapter implements it over the synthetic fixtures (§1.5 rule 4). The engine fallback text is never shown as a hint (§1.5 defect). |
| Report | `TriviaRepository.reportMissingAnswer({ matchId, promptId, answer, note })` | Saved to local storage under `fk_reports` |
| Production entity catalog | A prompt-agnostic catalog source behind a repository (the engine and the synthetic catalog exist) | `SYNTHETIC_ENTITY_CATALOG` (sample); free-text lock-in always works |
| Expected entity type | `TriviaPromptPublic.answerEntityType?: "player" \| "club" \| "manager" \| "country" \| "stadium" \| "any"` | No category filter |
| Stage impact / complete | `PixelStadiumStage` `onAnimationEvent` (impact emitted by the controller at the contact frame) | `complete` from `onStateChange`; impact = `impactFallbackMs` |

---

## 5. Acceptance checks for PB02 (design side)

Automated (Vitest + Testing Library, jsdom):

1. The reducer covers every transition in §1.1, including the `ANSWER_SUBMITTED` vs `TIMED_OUT` race and double-advance.
2. In `daily` and `ranked`, the DOM contains **no** skin-bonus pill, Hint button or extra-time chip, even with an SSR/UR skin equipped.
3. `formatMatchShareText` output never contains any prompt text, typed answer or canonical name.
4. Combobox ARIA: `aria-expanded`, `aria-activedescendant` and the key map in §1.7. Enter on an active row submits that entity. Escape never clears the text.
5. The pick-rate line is absent when `communityPickPercentage` is `null`.
6. The numeral shows `1` at 1 ms left and `0` only at ≤ 0.
7. The miss banner title follows `animationId` (three distinct titles).

Device / browser (must be run and logged honestly; none have been run yet):

| ID | Check |
| --- | --- |
| V-1 | 360×780 Android Chrome, 390×844 iPhone Safari, 430×932 iPhone, 1440×900 desktop: no horizontal scroll; HUD fits on one row (§1.3). |
| V-2 | The stage N never changes while the input is focused (keyboard open). |
| V-3 | iOS Safari + Android Chrome: tapping the **locked** input during preview raises the keyboard; no characters land before kickoff (IME included). Record whether `readOnly` would also raise it. |
| V-4 | At kickoff on mobile, no scroll jump; typing works immediately if the field was tapped during preview. |
| V-5 | The upward suggestion sheet shows 2–4 rows computed from `visualViewport`; the prompt text stays visible; scrolling the sheet never locks in. |
| V-6 | Lock-in drops the keyboard, scrolls to top, and the goal plays with the whole stage visible. |
| V-7 | Banner: on 320, 366, 427, 480 and 640 px stages every label renders on one line at the single k from §1.6 (including `OFF THE WOODWORK!` with real kerning), and `TAP IN!` is never larger than `HALF FIELD SHOT!`. |
| V-8 | Reduced motion (OS setting and in-app `On`): §2.9 table holds; the countdown bar still moves. |

---

## 6. Open decisions (need the product owner; PB02 ships the interim behaviour shown)

| # | Question | PB02 interim |
| --- | --- | --- |
| O1 | On timeout, is typed but not locked-in text submitted? | Not scored. The engine's `TIMEOUT_PROMPT` records the typed text as `normalizedInput` but always resolves `miss` (PRD: timeout = 0 pts). The reveal says `No answer — time's up` even if text was typed. |
| O2 | Quit consequences per mode: does a quit Daily count as played, is there a Ranked penalty? | Quit discards the match locally: `This match won't be saved.` |
| O3 | UR `1× Rarity Upgrade`: automatic on the first goal, or armed by the player? | Automatic (current engine default); the upgrade chip renders on the reveal and the summary row. No arming UI. |
| O4 | Can a Hint be used during the 3 s preview? | No, answering only. |
| O5 | Reveal accepted or top answers after the match (spoils Daily for others)? | Not shown. |
| O6 | Share URL / domain (PRD §11.1). | Share text omits the URL line. |
| O7 | Krill Coins reward values (PRD §11.3). | Displays `summary.krillCoinsEarned` as provided by the repository (fixture). |
| O8 | Reading hold after a goal: fixed 2000 ms, or shorter after prompt 1? | Fixed 2000 ms pending the feel check (§2.10). |
